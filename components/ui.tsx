import Link from "next/link";
import type { ReactNode } from "react";

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "ok" | "warn" | "danger" | "teal" | "orange";
}) {
  const map: Record<string, string> = {
    neutral: "badge",
    ok: "badge badge-ok",
    warn: "badge badge-warn",
    danger: "badge badge-danger",
    teal: "badge badge-teal",
    orange: "badge badge-orange",
  };
  return <span className={map[tone]}>{children}</span>;
}

export function Notice({
  children,
  tone = "info",
  title,
}: {
  children: ReactNode;
  tone?: "info" | "ok" | "warn" | "danger";
  title?: string;
}) {
  const map: Record<string, string> = {
    info: "notice notice-info",
    ok: "notice notice-ok",
    warn: "notice notice-warn",
    danger: "notice notice-danger",
  };
  return (
    <div className={map[tone]} role={tone === "danger" ? "alert" : undefined}>
      <div>
        {title ? <strong style={{ display: "block", marginBottom: 2 }}>{title}</strong> : null}
        {children}
      </div>
    </div>
  );
}

export function Card({
  children,
  title,
  action,
  description,
  tone,
}: {
  children?: ReactNode;
  title?: ReactNode;
  action?: ReactNode;
  description?: ReactNode;
  tone?: "warn" | "danger";
}) {
  return (
    <div
      className={`card${tone === "warn" ? " card-warn" : tone === "danger" ? " card-danger" : ""}`}
    >
      {title || action ? (
        <div className="card-head">
          <div>
            <div className="card-title">{title}</div>
            {description ? <p className="small muted" style={{ marginTop: 4 }}>{description}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      {children}
    </div>
  );
}

export function Kpi({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="card card-flat" style={{ padding: 18 }}>
      <div className="kpi">
        <span className="kpi-value">{value}</span>
        <span className="kpi-label">{label}</span>
        {hint ? <span className="tiny muted" style={{ marginTop: 4 }}>{hint}</span> : null}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="card" style={{ textAlign: "center", padding: "40px 24px" }}>
      <h3 style={{ fontSize: "1.2rem", marginBottom: 8 }}>{title}</h3>
      {children ? <p className="small muted" style={{ maxWidth: 460, margin: "0 auto 16px" }}>{children}</p> : null}
      {action}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="row-between" style={{ marginBottom: 20, alignItems: "flex-start" }}>
      <div style={{ maxWidth: 640 }}>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h2 style={{ fontSize: "clamp(1.4rem, 2.6vw, 1.9rem)", marginTop: 4 }}>{title}</h2>
        {description ? <p className="small muted" style={{ marginTop: 6 }}>{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; tone: "neutral" | "ok" | "warn" | "danger" | "teal" }> = {
    draft: { label: "Borrador", tone: "neutral" },
    pending_signature: { label: "Pendiente de firma", tone: "warn" },
    signed: { label: "Firmado", tone: "ok" },
    cancelled: { label: "Cancelado", tone: "danger" },
    active: { label: "Activo", tone: "ok" },
    suspended: { label: "Suspendido", tone: "danger" },
    verified: { label: "Verificado", tone: "teal" },
  };
  const entry = map[status] ?? { label: status, tone: "neutral" as const };
  return <Badge tone={entry.tone}>{entry.label}</Badge>;
}

export function PlanBadge({ plan }: { plan: string }) {
  const map: Record<string, string> = { free: "Gratis", premium: "Premium", agencia: "Agencia" };
  return <Badge tone={plan === "free" ? "neutral" : "orange"}>{map[plan] ?? plan}</Badge>;
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="link small">
      ← {children}
    </Link>
  );
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function money(cents: number): string {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(cents / 100);
}
