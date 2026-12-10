import { ensureSchema, newId, nowIso, one, run } from "./db";

/**
 * Cuentas propias: email y contraseña, sin depender de un proveedor externo.
 *
 * `users.id` es el `sub` que ya usan `memberships`, `admins` y la auditoría.
 * Cuando alguien entra con Freebuff se conserva su sub original, de modo que
 * los espacios de trabajo creados antes de este cambio siguen teniendo dueño.
 */

export const SESSION_COOKIE = "bs_session";
export const SESSION_DAYS = 30;
export const MIN_PASSWORD = 10;

const CODE_MINUTES = 10;
const CODE_MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 60;
const PASSWORD_ITERATIONS = 210_000;
/**
 * Cloudflare rechaza PBKDF2 con más de 100 000 iteraciones por llamada
 * ("iteration counts above 100000 are not supported"), así que el trabajo se
 * reparte en tramos encadenados: cada tramo usa la salida anterior como sal y
 * el total es la suma de los tramos. El cálculo es determinista, así que
 * `verifyPassword` reproduce exactamente lo que guardó `hashPassword`.
 * No subir este valor por encima del límite del runtime.
 */
const PBKDF2_CHUNK = 100_000;
/** Tope al leer hashes guardados: un hash manipulado no debe costar minutos. */
const MAX_STORED_ITERATIONS = 1_000_000;

export type CodePurpose = "verify" | "reset";

export interface AccountRow {
  id: string;
  email: string;
  name: string | null;
  password_hash: string | null;
  email_verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function base64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function base64Url(bytes: Uint8Array): string {
  return base64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function deriveBits(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    key,
    256,
  );
  return new Uint8Array(bits);
}

/** Deriva `iterations` en tramos encadenados de como mucho `PBKDF2_CHUNK`. */
async function derivePasswordKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!(iterations > 0)) throw new Error("Iteraciones de hash no válidas");
  let block = salt;
  let remaining = iterations;
  while (remaining > 0) {
    const step = Math.min(PBKDF2_CHUNK, remaining);
    block = await deriveBits(password, block, step);
    remaining -= step;
  }
  return block;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16)) as Uint8Array<ArrayBuffer>;
  // Se guarda el total de iteraciones (suma de los tramos), no el tamaño del tramo.
  const derived = await derivePasswordKey(password, salt, PASSWORD_ITERATIONS);
  return `pbkdf2$${PASSWORD_ITERATIONS}$${base64(salt)}$${base64(derived)}`;
}

export async function verifyPassword(
  password: string,
  stored: string | null | undefined,
): Promise<boolean> {
  if (!stored) return false;
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1000 || iterations > MAX_STORED_ITERATIONS) {
    return false;
  }
  try {
    const derived = await derivePasswordKey(password, fromBase64(parts[2]), iterations);
    const expected = fromBase64(parts[3]);
    if (derived.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < derived.length; i += 1) diff |= derived[i] ^ expected[i];
    return diff === 0;
  } catch {
    return false;
  }
}

export async function getAccount(id: string): Promise<AccountRow | null> {
  await ensureSchema();
  return one<AccountRow>(`SELECT * FROM users WHERE id = ?`, [id]);
}

export async function findAccountByEmail(email: string): Promise<AccountRow | null> {
  await ensureSchema();
  return one<AccountRow>(`SELECT * FROM users WHERE email = ?`, [normalizeEmail(email)]);
}

export type RegisterError = "email" | "password" | "existe";

export async function registerAccount(input: {
  email: string;
  name?: string | null;
  password: string;
}): Promise<{ ok: true; account: AccountRow } | { ok: false; error: RegisterError }> {
  const email = normalizeEmail(input.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "email" };
  if (input.password.length < MIN_PASSWORD || input.password.length > 200) {
    return { ok: false, error: "password" };
  }
  await ensureSchema();
  const now = nowIso();
  const passwordHash = await hashPassword(input.password);
  const existing = await findAccountByEmail(email);
  if (existing) {
    // Una cuenta creada con Freebuff no tiene contraseña: al registrarse con su
    // email y demostrar el código se le añade, sin duplicar identidad.
    if (existing.password_hash) return { ok: false, error: "existe" };
    await run(`UPDATE users SET password_hash = ?, name = COALESCE(?, name), updated_at = ? WHERE id = ?`, [
      passwordHash,
      input.name?.trim() || null,
      now,
      existing.id,
    ]);
    const account = await getAccount(existing.id);
    return account ? { ok: true, account } : { ok: false, error: "existe" };
  }
  const id = newId("u");
  try {
    await run(
      `INSERT INTO users (id, email, name, password_hash, email_verified_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, ?, ?)`,
      [id, email, input.name?.trim() || null, passwordHash, now, now],
    );
  } catch {
    return { ok: false, error: "existe" };
  }
  const account = await getAccount(id);
  return account ? { ok: true, account } : { ok: false, error: "existe" };
}

/**
 * Identidad de Freebuff. Se guarda con su propio `sub`: si ya existe una cuenta
 * local con el mismo email, se reutiliza esa para no partir el historial.
 */
export async function ensureFreebuffAccount(input: {
  sub: string;
  email?: string | null;
  name?: string | null;
  verified?: boolean;
}): Promise<AccountRow> {
  await ensureSchema();
  const existing = await getAccount(input.sub);
  if (existing) return existing;
  if (input.email) {
    const byEmail = await findAccountByEmail(input.email);
    if (byEmail) {
      if (input.verified && !byEmail.email_verified_at) {
        await run(`UPDATE users SET email_verified_at = ?, updated_at = ? WHERE id = ?`, [
          nowIso(),
          nowIso(),
          byEmail.id,
        ]);
      }
      return byEmail;
    }
  }
  const now = nowIso();
  const email = normalizeEmail(input.email || `${input.sub}@sin-email.bricksign.invalid`);
  try {
    await run(
      `INSERT INTO users (id, email, name, password_hash, email_verified_at, created_at, updated_at)
       VALUES (?, ?, ?, NULL, ?, ?, ?)`,
      [input.sub, email, input.name?.trim() || null, input.verified ? now : null, now, now],
    );
  } catch {
    // Carrera con otra petición del mismo usuario: la fila ya existe.
  }
  const account = await getAccount(input.sub);
  if (account) return account;
  const fallback = await findAccountByEmail(email);
  if (fallback) return fallback;
  throw new Error("No se pudo registrar la cuenta");
}

export async function markEmailVerified(id: string): Promise<void> {
  await run(`UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?`, [
    nowIso(),
    nowIso(),
    id,
  ]);
}

export async function setPassword(id: string, password: string): Promise<void> {
  const hash = await hashPassword(password);
  await run(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`, [hash, nowIso(), id]);
}

export async function createSession(
  userId: string,
  meta: { ip?: string | null; userAgent?: string | null } = {},
): Promise<{ token: string; expiresAt: string }> {
  await ensureSchema();
  const token = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString();
  await run(
    `INSERT INTO auth_sessions (token_hash, user_id, created_at, expires_at, ip, user_agent)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [await sha256Hex(token), userId, nowIso(), expiresAt, meta.ip ?? null, meta.userAgent ?? null],
  );
  // Limpieza barata: las sesiones caducadas no vuelven a servir.
  await run(`DELETE FROM auth_sessions WHERE expires_at < ?`, [nowIso()]);
  return { token, expiresAt };
}

export async function accountForSessionToken(token: string): Promise<AccountRow | null> {
  await ensureSchema();
  const row = await one<{ user_id: string; expires_at: string }>(
    `SELECT user_id, expires_at FROM auth_sessions WHERE token_hash = ?`,
    [await sha256Hex(token)],
  );
  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) return null;
  return getAccount(row.user_id);
}

export async function destroySession(token: string): Promise<void> {
  await run(`DELETE FROM auth_sessions WHERE token_hash = ?`, [await sha256Hex(token)]);
}

/**
 * Cierra todas las sesiones de la cuenta menos la del token indicado: al cambiar
 * la contraseña, un dispositivo perdido deja de tener acceso y el que hizo el
 * cambio sigue dentro. Sin token (`null`) no se conserva ninguna.
 *
 * `IS NOT` compara con `null` sin anular el DELETE, al contrario que `<>`, así
 * que ambos casos caben en una sola sentencia.
 */
export async function destroyOtherSessions(userId: string, keepToken: string | null): Promise<void> {
  await run(`DELETE FROM auth_sessions WHERE user_id = ? AND token_hash IS NOT ?`, [
    userId,
    keepToken ? await sha256Hex(keepToken) : null,
  ]);
}

async function codeHash(id: string, email: string, purpose: CodePurpose, code: string): Promise<string> {
  return sha256Hex(`${id}|${email}|${purpose}|${code}`);
}

export async function issueCode(
  email: string,
  purpose: CodePurpose,
): Promise<{ ok: true; code: string } | { ok: false; error: "rate" }> {
  const normalized = normalizeEmail(email);
  await ensureSchema();
  const last = await one<{ created_at: string }>(
    `SELECT created_at FROM auth_codes WHERE email = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1`,
    [normalized, purpose],
  );
  if (last && Date.now() - Date.parse(last.created_at) < RESEND_SECONDS * 1000) {
    return { ok: false, error: "rate" };
  }
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
  const id = newId("code");
  await run(`DELETE FROM auth_codes WHERE email = ? AND purpose = ? AND used_at IS NULL`, [
    normalized,
    purpose,
  ]);
  await run(
    `INSERT INTO auth_codes (id, email, purpose, code_hash, attempts, expires_at, used_at, created_at)
     VALUES (?, ?, ?, ?, 0, ?, NULL, ?)`,
    [
      id,
      normalized,
      purpose,
      await codeHash(id, normalized, purpose, code),
      new Date(Date.now() + CODE_MINUTES * 60_000).toISOString(),
      nowIso(),
    ],
  );
  return { ok: true, code };
}

export async function consumeCode(
  email: string,
  purpose: CodePurpose,
  code: string,
): Promise<boolean> {
  const normalized = normalizeEmail(email);
  await ensureSchema();
  const row = await one<{ id: string; code_hash: string; expires_at: string; attempts: number }>(
    `SELECT id, code_hash, expires_at, attempts FROM auth_codes
     WHERE email = ? AND purpose = ? AND used_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    [normalized, purpose],
  );
  if (!row) return false;
  if (Date.parse(row.expires_at) <= Date.now()) return false;
  if (row.attempts >= CODE_MAX_ATTEMPTS) return false;
  const candidate = await codeHash(row.id, normalized, purpose, code.trim());
  if (candidate !== row.code_hash) {
    await run(`UPDATE auth_codes SET attempts = attempts + 1 WHERE id = ?`, [row.id]);
    return false;
  }
  await run(`UPDATE auth_codes SET used_at = ? WHERE id = ?`, [nowIso(), row.id]);
  return true;
}

/**
 * Descarta los códigos de recuperación pendientes de una cuenta. Se llama al
 * cambiar la contraseña: uno pedido antes del cambio no debe servir después.
 */
export async function clearResetCodes(email: string): Promise<void> {
  await run(`DELETE FROM auth_codes WHERE email = ? AND purpose = 'reset' AND used_at IS NULL`, [
    normalizeEmail(email),
  ]);
}
