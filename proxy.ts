import { NextResponse, type NextRequest } from "next/server";

import { getFreebuffForProxy } from "./lib/freebuff";

export type Surface = "app" | "sadmin" | "landing";

const PASS_THROUGH = [
  "/_next/",
  "/api/",
  "/auth/freebuff/",
  "/icons/",
  "/manifest.webmanifest",
  "/sw.js",
  "/favicon.ico",
  "/robots.txt",
];

function isPassThrough(pathname: string): boolean {
  return PASS_THROUGH.some((prefix) =>
    prefix.endsWith("/") ? pathname.startsWith(prefix) : pathname === prefix,
  );
}

export function surfaceForHost(host: string): Surface {
  const clean = host.toLowerCase().split(":")[0];
  if (/^(app|sistema|portal)\./.test(clean) || clean.startsWith("app.")) return "app";
  if (/^(sadmin|superadmin|admin)\./.test(clean)) return "sadmin";
  return "landing";
}

export async function proxy(request: NextRequest) {
  let authResponse: NextResponse | null = null;
  try {
    const auth = getFreebuffForProxy();
    if (auth) authResponse = await auth.proxy(request);
  } catch {
    authResponse = null;
  }

  const surface = surfaceForHost(request.headers.get("host") ?? "");
  if (surface === "landing" || isPassThrough(request.nextUrl.pathname)) {
    return authResponse ?? NextResponse.next();
  }

  const headers = new Headers(request.headers);
  headers.set("x-bricksign-surface", surface);
  const response = NextResponse.next({ request: { headers } });
  if (authResponse) {
    for (const cookie of authResponse.headers.getSetCookie()) {
      response.headers.append("set-cookie", cookie);
    }
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
