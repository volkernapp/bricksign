import { ensureSchema, one, run, runResult } from "./db";

/**
 * Memoria de `Idempotency-Key`: guarda la respuesta de una petición para que un
 * reintento (tras un 429, un corte de red o un timeout) devuelva lo mismo en
 * vez de repetir la operación.
 *
 * La clave se busca por `scope` y `idem_key`, así que dos integradores pueden
 * usar el mismo texto sin chocar. Caduca a las 24 h: una clave reutilizada más
 * tarde estrena petición, y las filas viejas se borran al guardar una nueva.
 */

export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
/**
 * Plazo de una reserva sin respuesta. Si el proceso muere entre la reserva y
 * la respuesta, pasado este tiempo la clave se libera en vez de dar 409 hasta
 * el día siguiente. Una creación de contrato tarda mucho menos.
 */
export const IDEMPOTENCY_LEASE_MS = 60 * 1000;

export type IdempotencyClaim =
  | { kind: "new" }
  | { kind: "replay"; status: number; body: string }
  | { kind: "conflict" }
  | { kind: "in_flight" };

interface IdempotencyRow {
  request_hash: string;
  status: number;
  body: string;
  created_at: string;
}

/**
 * Reserva la clave antes de hacer el trabajo. Devuelve `new` si esta petición
 * la estrena, `replay` si ya hay una respuesta guardada, `conflict` si la misma
 * clave se usó con otro contenido y `in_flight` si otra petición aún la tiene.
 */
export async function claimIdempotency(input: {
  scope: string;
  key: string;
  requestHash: string;
  now?: number;
}): Promise<IdempotencyClaim> {
  await ensureSchema();
  const now = input.now ?? Date.now();
  const insert = () =>
    runResult(
      `INSERT INTO idempotency_keys (scope, idem_key, request_hash, status, body, created_at)
       VALUES (?, ?, ?, 0, '', ?)
       ON CONFLICT(scope, idem_key) DO NOTHING`,
      [input.scope, input.key, input.requestHash, new Date(now).toISOString()],
    );

  if (Number((await insert()).meta?.changes ?? 0) > 0) {
    // Limpieza barata: las claves fuera de plazo ya no sirven a nadie.
    await run(`DELETE FROM idempotency_keys WHERE created_at < ?`, [
      new Date(now - IDEMPOTENCY_TTL_MS).toISOString(),
    ]);
    return { kind: "new" };
  }

  const row = await one<IdempotencyRow>(
    `SELECT request_hash, status, body, created_at
       FROM idempotency_keys WHERE scope = ? AND idem_key = ?`,
    [input.scope, input.key],
  );
  if (!row) return { kind: "new" };

  /** Suelta la fila vieja y prueba a quedarse con la clave. */
  const recycle = async (): Promise<IdempotencyClaim> => {
    await run(
      `DELETE FROM idempotency_keys WHERE scope = ? AND idem_key = ? AND created_at = ?`,
      [input.scope, input.key, row.created_at],
    );
    const fresh = await insert();
    // Si otra petición se adelantó, la clave vuelve a estar en curso.
    return Number(fresh.meta?.changes ?? 0) > 0 ? { kind: "new" } : { kind: "in_flight" };
  };

  const age = now - Date.parse(row.created_at);
  if (age >= IDEMPOTENCY_TTL_MS) return recycle();
  if (!row.status && age >= IDEMPOTENCY_LEASE_MS) return recycle();

  if (row.request_hash !== input.requestHash) return { kind: "conflict" };
  if (!row.status) return { kind: "in_flight" };
  return { kind: "replay", status: row.status, body: row.body };
}

/** Guarda la respuesta, con su estado, para los reintentos. */
export async function completeIdempotency(input: {
  scope: string;
  key: string;
  status: number;
  body: string;
}): Promise<void> {
  await run(`UPDATE idempotency_keys SET status = ?, body = ? WHERE scope = ? AND idem_key = ?`, [
    input.status,
    input.body,
    input.scope,
    input.key,
  ]);
}
