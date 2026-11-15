import { createFreebuffNext, type FreebuffNext } from "@freebuff/auth/next";

let instance: FreebuffNext | null = null;
let resolvedKey = "";

export function createFreebuffFromEnv(
  clientId: string | undefined,
  origin: string | undefined,
): FreebuffNext | null {
  if (!clientId || !origin) return null;
  const key = `${clientId}|${origin}`;
  if (instance && resolvedKey === key) return instance;
  const isLocal = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  instance = createFreebuffNext({
    clientId,
    baseUrl: origin,
    issuer: process.env.FREEBUFF_ISSUER || "https://freebuff.com/oidc",
    ...(isLocal ? { allowInsecureLocalhost: true } : {}),
  });
  resolvedKey = key;
  return instance;
}

/**
 * Auth instance for server components, route handlers and server actions.
 * Configuration is read at runtime, never baked in at build time.
 */
export async function getFreebuff(): Promise<FreebuffNext> {
  const { getAppEnv } = await import("./env");
  const env = await getAppEnv();
  const origin = env.APP_ORIGIN || process.env.APP_ORIGIN || "http://localhost:3000";
  const auth = createFreebuffFromEnv(env.FREEBUFF_CLIENT_ID, origin);
  if (!auth) {
    throw new Error(
      "Sign in with Freebuff is not configured (FREEBUFF_CLIENT_ID / APP_ORIGIN missing).",
    );
  }
  return auth;
}

/** Used by proxy.ts where request-context bindings may not be available. */
export function getFreebuffForProxy(): FreebuffNext | null {
  return createFreebuffFromEnv(process.env.FREEBUFF_CLIENT_ID, process.env.APP_ORIGIN);
}

export type { FreebuffUser } from "@freebuff/auth/next";
