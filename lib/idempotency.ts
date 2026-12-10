import { ensureSchema, nowIso, one, run, runResult } from "./db";

/**
 * Memoria de `Idempotency-Key`: guarda la respuesta de una petición para que un
 * reintento (tras un 429, un corte de red o un timeout) devuelva lo mismo en
 * vez de repetir la operación.
 *
 * La clave se busca por `scope` y `idem_key`, así que dos integradores pueden
 * usar el mismo texto sin chocar.
 */

export type IdempotencyClaim =
  | { kind: "new" }
  | { kind: "replay"; status: number; body: string }
  | { kind: "conflict" }
  | { kind: "in_flight" };

interface IdempotencyRow {
  request_hash: string;
  status: number;
  body: string;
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
}): Promise<IdempotencyClaim> {
  await ensureSchema();
  const inserted = await runResult(
    `INSERT INTO idempotency_keys (scope, idem_key, request_hash, status, body, created_at)
     VALUES (?, ?, ?, 0, '', ?)
     ON CONFLICT(scope, idem_key) DO NOTHING`,
    [input.scope, input.key, input.requestHash, nowIso()],
  );
  if (Number(inserted.meta?.changes ?? 0) > 0) return { kind: "new" };

  const row = await one<IdempotencyRow>(
    `SELECT request_hash, status, body FROM idempotency_keys WHERE scope = ? AND idem_key = ?`,
    [input.scope, input.key],
  );
  if (!row) return { kind: "new" };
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
