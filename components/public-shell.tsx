import type { ReactNode } from "react";

import { Logo } from "./logo";

/** Shared chrome for the public, signed-out pages (`/firmar`, `/verificar`). */
export function PublicShell({
  children,
  badge,
  footer,
  tagline,
}: {
  children: ReactNode;
  badge?: string;
  footer?: ReactNode;
  tagline?: string;
}) {
  return (
    <div style={{ minHeight: "100dvh", background: "var(--paper)", paddingBlock: 30 }}>
      <div className="container-narrow">
        <div
          className={badge ? "row-between" : "center"}
          style={{ marginBottom: 20, display: "flex", ...(badge ? {} : { justifyContent: "center" }) }}
        >
          <Logo tagline={tagline} />
          {badge ? <span className="badge badge-teal">{badge}</span> : null}
        </div>
        {children}
        {footer}
      </div>
    </div>
  );
}
