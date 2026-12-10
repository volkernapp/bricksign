import { json } from "./api-keys";
import { all, ensureSchema } from "./db";

/**
 * Límite de peticiones de `/v1` por clave y por minuto, en ventanas fijas.
 * La clave de plataforma atiende a todas las cuentas, así que su cupo es mayor
 * que el de una clave de cuenta. Cada clave tiene su propio contador.
 *
 * La tabla guarda una sola fila por clave: la ventana en curso y su cuenta. Al
 * empezar otra ventana el contador vuelve a 1. Una petición cuesta una consulta.
 */

export const RATE_LIMIT_WINDOW_MS = 60_000;
export const PLATFORM_RATE_LIMIT_PER_MINUTE = 600;
export const TENANT_RATE_LIMIT_PER_MINUTE = 60;

export type RateLimitKind = "platform" | "tenant";

export interface RateLimitState {
  limit: number;
  count: number;
  remaining: number;
  allowed: boolean;
  retryAfterSeconds: number;
  resetAt: string;
}

/** Suma una petición a la ventana del minuto en curso y dice si cabe. */
export async function consumeRateLimit(
  kind: RateLimitKind,
  keyId: string,
  now = Date.now(),
): Promise<RateLimitState> {
  await ensureSchema();
  const limit = kind === "platform" ? PLATFORM_RATE_LIMIT_PER_MINUTE : TENANT_RATE_LIMIT_PER_MINUTE;
  const windowStart = Math.floor(now / RATE_LIMIT_WINDOW_MS) * RATE_LIMIT_WINDOW_MS;
  const [row] = await all<{ count: number }>(
    `INSERT INTO api_rate_limits (kind, key_id, window_start, count) VALUES (?, ?, ?, 1)
     ON CONFLICT(kind, key_id) DO UPDATE SET
       count = CASE WHEN window_start = excluded.window_start THEN count + 1 ELSE 1 END,
       window_start = excluded.window_start
     RETURNING count`,
    [kind, keyId, windowStart],
  );
  const count = Number(row?.count ?? 1);
  const resetAt = windowStart + RATE_LIMIT_WINDOW_MS;

  return {
    limit,
    count,
    remaining: Math.max(limit - count, 0),
    allowed: count <= limit,
    retryAfterSeconds: Math.max(Math.ceil((resetAt - now) / 1000), 1),
    resetAt: new Date(resetAt).toISOString(),
  };
}

/** Cupo de la ventana en curso, para las respuestas correctas. */
export function rateLimitHeaders(state: RateLimitState): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(state.limit),
    "X-RateLimit-Remaining": String(state.remaining),
    "X-RateLimit-Reset": state.resetAt,
  };
}

/** El 429 de una clave que agotó su cupo, con las cabeceras y `Retry-After`. */
export function rateLimitExceeded(state: RateLimitState): Response {
  return json(
    {
      error: `Demasiadas peticiones: el límite es ${state.limit} por minuto.`,
      reintentar_en: state.retryAfterSeconds,
    },
    429,
    { ...rateLimitHeaders(state), "Retry-After": String(state.retryAfterSeconds) },
  );
}
