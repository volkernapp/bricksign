import { NextResponse } from "next/server";

import { SESSION_COOKIE } from "@/lib/accounts";
import { endSession } from "@/lib/auth";
import { getFreebuff } from "@/lib/freebuff";

/**
 * Cierra las dos sesiones posibles: la propia (cookie `bs_session`) y, si
 * existe, la de Freebuff. Sin lo segundo, quien entró con Google volvería a
 * quedar autenticado por el respaldo de Freebuff tras vaciar solo la nuestra.
 */
export async function POST(request: Request) {
  await endSession().catch(() => undefined);

  const url = new URL(request.url);
  const requested = url.searchParams.get("returnTo") ?? "/";
  const returnTo = requested.startsWith("/") && !requested.startsWith("//") ? requested : "/";

  let upstream: Response | null = null;
  try {
    const freebuff = await getFreebuff();
    upstream = await freebuff.handlers.POST(
      new Request(new URL("/auth/freebuff/signout", url), {
        method: "POST",
        headers: request.headers,
      }),
    );
  } catch {
    upstream = null;
  }

  // Se copian las cabeceras de Freebuff una a una para no perder sus Set-Cookie
  // (unirlas en un solo valor rompería el borrado de la sesión externa).
  const headers = new Headers();
  if (upstream) {
    upstream.headers.forEach((value, key) => {
      const name = key.toLowerCase();
      if (name === "set-cookie" || name === "content-length" || name === "content-type" || name === "content-encoding") {
        return;
      }
      headers.set(key, value);
    });
    for (const cookie of upstream.headers.getSetCookie()) headers.append("set-cookie", cookie);
  }
  headers.set("location", new URL(returnTo, url).toString());
  if (url.protocol === "https:") {
    headers.append("set-cookie", `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure`);
  } else {
    headers.append("set-cookie", `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`);
  }
  return new NextResponse(null, { status: 303, headers });
}
