import { all, ensureSchema, newId, nowIso, one, run } from "./db";
import { createVolkernLead, type VolkernLead } from "./volkern";

/**
 * Cola de leads del formulario Business. Si el CRM no acepta un lead, se guarda
 * y se reintenta con espera creciente. Una caída de Volkern no puede costar una
 * solicitud comercial.
 */

/** Espera de un reintento, según los intentos ya hechos. */
const BACKOFF_MS = [30_000, 300_000, 1_800_000, 7_200_000, 86_400_000];
/** Leads que se reintentan al vuelo con el tiempo que quede de una petición. */
const FLUSH_LIMIT = 3;
/** Filas y tiempo máximos de una pasada de la tarea programada. */
const TASK_LIMIT = 20;
const TASK_BUDGET_MS = 15_000;
/** Tiempo que el formulario puede dedicar a los leads ya guardados. */
export const LEAD_FLUSH_BUDGET_MS = 5_000;

interface LeadRow {
  id: string;
  payload: string;
  attempts: number;
}

function delayFor(attempts: number): number {
  return BACKOFF_MS[Math.min(Math.max(attempts - 1, 0), BACKOFF_MS.length - 1)];
}

/** Guarda el lead para entregarlo después. Si esto falla, el lead aún no está a salvo. */
export async function enqueueLead(lead: VolkernLead): Promise<void> {
  await ensureSchema();
  await run(
    `INSERT INTO lead_outbox (id, payload, attempts, next_attempt_at, created_at)
     VALUES (?, ?, 0, ?, ?)`,
    [newId("ldo"), JSON.stringify(lead), new Date(Date.now() + delayFor(1)).toISOString(), nowIso()],
  );
}

/** Un intento: si llega, la fila sale; si no, se queda con su próxima fecha. */
async function deliver(row: LeadRow): Promise<boolean> {
  let lead: VolkernLead;
  try {
    lead = JSON.parse(row.payload) as VolkernLead;
  } catch {
    // Un cuerpo ilegible no se puede entregar nunca: no bloquea la cola.
    await run(`DELETE FROM lead_outbox WHERE id = ?`, [row.id]);
    return false;
  }

  const result = await createVolkernLead(lead);
  if (result.ok) {
    await run(`DELETE FROM lead_outbox WHERE id = ?`, [row.id]);
    return true;
  }
  await run(
    `UPDATE lead_outbox SET attempts = attempts + 1, next_attempt_at = ?, last_error = ? WHERE id = ?`,
    [new Date(Date.now() + delayFor(row.attempts + 1)).toISOString(), result.error ?? null, row.id],
  );
  return false;
}

async function retryDue(limit: number, deadline: number): Promise<number> {
  await ensureSchema();
  const due = await all<LeadRow>(
    `SELECT id, payload, attempts FROM lead_outbox WHERE next_attempt_at <= ?
      ORDER BY next_attempt_at LIMIT ?`,
    [nowIso(), limit],
  );
  let delivered = 0;
  for (const row of due) {
    if (Date.now() >= deadline) break;
    if (await deliver(row)) delivered += 1;
  }
  return delivered;
}

/** Reintenta los leads que ya tocan, sin pasarse del tiempo que quede. */
export function flushLeadQueue(deadline: number): Promise<number> {
  return retryDue(FLUSH_LIMIT, deadline);
}

/** Pasada de la tarea programada: los leads guardados que ya tocan, sin límite de antigüedad. */
export async function retryPendingLeads(): Promise<{ delivered: number; pending: number }> {
  const delivered = await retryDue(TASK_LIMIT, Date.now() + TASK_BUDGET_MS);
  const left = await one<{ n: number }>(`SELECT COUNT(*) AS n FROM lead_outbox`);
  return { delivered, pending: Number(left?.n ?? 0) };
}
