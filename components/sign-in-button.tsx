"use client";

import { SignInWithFreebuff } from "@freebuff/auth/react";

export function SignInButton({ returnTo = "/app" }: { returnTo?: string }) {
  return (
    <SignInWithFreebuff returnTo={returnTo} className="btn btn-accent btn-lg btn-block">
      Entrar con Freebuff
    </SignInWithFreebuff>
  );
}

export function SignOutLink({ returnTo = "/" }: { returnTo?: string }) {
  return (
    <form method="post" action="/auth/freebuff/signout">
      <input type="hidden" name="returnTo" value={returnTo} />
      <button type="submit" className="btn btn-ghost btn-sm">
        Cerrar sesión
      </button>
    </form>
  );
}
