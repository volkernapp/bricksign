"use client";

import { SignInWithFreebuff } from "@freebuff/auth/react";

export function SignInButton({
  returnTo = "/app",
  className = "btn btn-accent btn-lg btn-block",
}: {
  returnTo?: string;
  className?: string;
}) {
  return (
    <SignInWithFreebuff returnTo={returnTo} className={className}>
      Entrar con Freebuff
    </SignInWithFreebuff>
  );
}

export function SignOutLink({ returnTo = "/" }: { returnTo?: string }) {
  return (
    <form method="post" action={`/salir?returnTo=${encodeURIComponent(returnTo)}`}>
      <button type="submit" className="btn btn-ghost btn-sm">
        Cerrar sesión
      </button>
    </form>
  );
}
