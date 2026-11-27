import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import {
  SESSION_COOKIE,
  SESSION_DAYS,
  accountForSessionToken,
  createSession,
  destroyOtherSessions,
  destroySession,
  ensureFreebuffAccount,
} from "./accounts";
import { audit } from "./audit";
import { ensureSchema, one, run } from "./db";
import { getAppEnv } from "./env";
import { getFreebuff } from "./freebuff";
import { getPlan, type Plan } from "./plans";
import {
  membershipsForSub,
  tenantPlan,
  type MembershipRow,
  type TenantRow,
} from "./tenants";

export interface SessionUser {
  sub: string;
  email?: string;
  emailVerified?: boolean;
  name?: string;
  picture?: string;
}

/** Sesión propia (cookie `bs_session`), independiente de Freebuff. */
async function localSessionUser(): Promise<SessionUser | null> {
  try {
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    if (!token) return null;
    const account = await accountForSessionToken(token);
    if (!account) return null;
    return {
      sub: account.id,
      email: account.email,
      emailVerified: Boolean(account.email_verified_at),
      name: account.name ?? undefined,
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const local = await localSessionUser();
  if (local) return local;
  try {
    const freebuff = await getFreebuff();
    const user = await freebuff.getUser();
    if (!user) return null;
    // Se conserva el sub de Freebuff para no perder espacios creados antes.
    const account = await ensureFreebuffAccount({
      sub: user.sub,
      email: user.email,
      name: user.name,
      verified: user.email_verified,
    });
    return {
      sub: account.id,
      email: account.email,
      emailVerified: Boolean(account.email_verified_at),
      name: account.name ?? user.name,
      picture: user.picture,
    };
  } catch {
    return null;
  }
}

/** Emite la cookie de sesión. Solo desde server actions o route handlers. */
export async function startSession(userId: string): Promise<void> {
  const requestHeaders = await headers();
  const forwarded = requestHeaders.get("x-forwarded-for") ?? "";
  const { token } = await createSession(userId, {
    ip: requestHeaders.get("cf-connecting-ip") ?? forwarded.split(",")[0]?.trim() ?? null,
    userAgent: requestHeaders.get("user-agent") ?? null,
  });
  const origin = (await getAppEnv()).APP_ORIGIN || process.env.APP_ORIGIN || "";
  (await cookies()).set({
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: origin ? origin.startsWith("https:") : true,
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
}

export async function endSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await destroySession(token).catch(() => undefined);
  const origin = (await getAppEnv()).APP_ORIGIN || process.env.APP_ORIGIN || "";
  store.set({
    name: SESSION_COOKIE,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: origin ? origin.startsWith("https:") : true,
    path: "/",
    maxAge: 0,
  });
}

/** Cierra las demás sesiones de la cuenta y mantiene viva la actual. */
export async function endOtherSessions(userId: string): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value ?? null;
  await destroyOtherSessions(userId, token);
}

export interface TenantContext {
  user: SessionUser;
  tenant: TenantRow;
  membership: MembershipRow;
  plan: Plan;
}

export async function getTenantContext(): Promise<TenantContext | null> {
  const user = await getSessionUser();
  if (!user) return null;
  const memberships = await membershipsForSub(user.sub);
  if (!memberships.length) return null;
  const membership = memberships[0];
  const tenant = await one<TenantRow>(`SELECT * FROM tenants WHERE id = ?`, [membership.tenant_id]);
  if (!tenant) return null;
  const plan = await tenantPlan(tenant);
  return { user, tenant, membership, plan };
}

export async function requireSession(returnTo = "/app"): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/entrar?returnTo=${encodeURIComponent(returnTo)}`);
  return user;
}

export async function requireTenantContext(): Promise<TenantContext> {
  const user = await requireSession();
  const context = await getTenantContext();
  if (!context) redirect("/onboarding");
  return context;
}

function superadminAllowlist(): string[] {
  const raw = process.env.SUPERADMIN_EMAILS || "";
  return raw
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export async function isSuperadmin(user: SessionUser | null): Promise<boolean> {
  if (!user) return false;
  await ensureSchema();
  const row = await one(`SELECT user_sub FROM admins WHERE user_sub = ?`, [user.sub]);
  if (row) return true;
  const email = (user.email ?? "").toLowerCase();
  if (email && superadminAllowlist().includes(email)) {
    await run(`INSERT INTO admins (user_sub, email, granted_by, created_at) VALUES (?, ?, 'env', ?) ON CONFLICT(user_sub) DO NOTHING`, [
      user.sub,
      email,
      new Date().toISOString(),
    ]);
    return true;
  }
  return false;
}

export async function adminCount(): Promise<number> {
  await ensureSchema();
  const row = await one<{ n: number }>(`SELECT COUNT(*) AS n FROM admins`);
  return Number(row?.n ?? 0);
}

/**
 * First-run bootstrap: while there is no superadmin, the first signed-in user
 * may claim the role. Every claim is written to the audit log.
 */
export async function claimSuperadmin(user: SessionUser): Promise<boolean> {
  const env = await getAppEnv();
  const allowlist = superadminAllowlist();
  if (allowlist.length && user.email && !allowlist.includes(user.email.toLowerCase())) {
    return false;
  }
  await ensureSchema();
  if ((await adminCount()) > 0) return false;
  await run(`INSERT INTO admins (user_sub, email, granted_by, created_at) VALUES (?, ?, 'bootstrap', ?)`, [
    user.sub,
    user.email ?? null,
    new Date().toISOString(),
  ]);
  await audit({
    actorSub: user.sub,
    actorEmail: user.email ?? null,
    action: "superadmin.bootstrap",
    entity: "admins",
    entityId: user.sub,
    meta: { env_allowlist: env.SUPERADMIN_EMAILS ? true : false },
  });
  return true;
}

export async function requireSuperadmin(): Promise<SessionUser> {
  const user = await requireSession("/sadmin");
  if (!(await isSuperadmin(user))) redirect("/sadmin/activar");
  return user;
}

export function isSameOrigin(request: Request, origin: string): boolean {
  const requestOrigin = request.headers.get("origin");
  if (!requestOrigin) return false;
  try {
    return new URL(requestOrigin).origin === new URL(origin).origin;
  } catch {
    return false;
  }
}

export { getPlan };
