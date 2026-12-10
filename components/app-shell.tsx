"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { Logo } from "./logo";

interface NavItem {
  href: string;
  label: string;
  icon: string;
  exact?: boolean;
}

const APP_NAV: Array<{ group: string; items: NavItem[] }> = [
  {
    group: "Trabajo",
    items: [
      { href: "/app", label: "Panel", icon: "◧", exact: true },
      { href: "/app/contratos", label: "Contratos", icon: "▤" },
      { href: "/app/contratos/nuevo", label: "Nuevo contrato", icon: "＋" },
      { href: "/app/legislacion", label: "Legislación BOE", icon: "§" },
    ],
  },
  {
    group: "Cuenta",
    items: [
      { href: "/app/equipo", label: "Equipo", icon: "☰" },
      { href: "/app/plan", label: "Plan y facturación", icon: "◈" },
      { href: "/app/desarrolladores", label: "API y MCP", icon: "⌘" },
      { href: "/app/ajustes", label: "Ajustes y marca", icon: "⚙" },
    ],
  },
];

const SADMIN_NAV: Array<{ group: string; items: NavItem[] }> = [
  {
    group: "Plataforma",
    items: [
      { href: "/sadmin", label: "Panel", icon: "◧", exact: true },
      { href: "/sadmin/clientes", label: "Clientes", icon: "▣" },
      { href: "/sadmin/planes", label: "Planes y costes", icon: "◈" },
      { href: "/sadmin/claves", label: "Claves de plataforma", icon: "⌁" },
    ],
  },
  {
    group: "Operación",
    items: [
      { href: "/sadmin/integraciones", label: "Integraciones", icon: "⚡" },
      { href: "/sadmin/envios", label: "Envíos de correo", icon: "✉" },
      { href: "/sadmin/normativa", label: "Vigilancia normativa", icon: "§" },
      { href: "/sadmin/auditoria", label: "Auditoría", icon: "❑" },
    ],
  },
];

const MOBILE_APP_NAV: NavItem[] = [
  { href: "/app", label: "Panel", icon: "◧", exact: true },
  { href: "/app/contratos", label: "Contratos", icon: "▤" },
  { href: "/app/contratos/nuevo", label: "Nuevo", icon: "＋" },
  { href: "/app/legislacion", label: "BOE", icon: "§" },
  { href: "/app/plan", label: "Plan", icon: "◈" },
];

const MOBILE_SADMIN_NAV: NavItem[] = [
  { href: "/sadmin", label: "Panel", icon: "◧", exact: true },
  { href: "/sadmin/clientes", label: "Clientes", icon: "▣" },
  { href: "/sadmin/planes", label: "Planes", icon: "◈" },
  { href: "/sadmin/claves", label: "Claves", icon: "⌁" },
  { href: "/sadmin/integraciones", label: "Integr.", icon: "⚡" },
  { href: "/sadmin/envios", label: "Envíos", icon: "✉" },
  { href: "/sadmin/normativa", label: "BOE", icon: "§" },
  { href: "/sadmin/auditoria", label: "Auditoría", icon: "❑" },
];

function isActive(pathname: string, item: NavItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function AppShell({
  children,
  variant = "app",
  userName,
  userEmail,
  workspaceName,
  planName,
  isAdmin,
  crumb,
}: {
  children: ReactNode;
  variant?: "app" | "sadmin";
  userName?: string | null;
  userEmail?: string | null;
  workspaceName?: string | null;
  planName?: string | null;
  isAdmin?: boolean;
  crumb?: string;
}) {
  const pathname = usePathname() ?? "/";
  const groups = variant === "sadmin" ? SADMIN_NAV : APP_NAV;
  const mobileNav = variant === "sadmin" ? MOBILE_SADMIN_NAV : MOBILE_APP_NAV;
  const displayName = userName || userEmail || "Tu cuenta";
  const initials = displayName
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <div className="shell">
      <aside className="sidebar">
        <Logo href={variant === "sadmin" ? "/sadmin" : "/app"} />
        <div className="space-chip">
          <span className="dot" />
          <span style={{ minWidth: 0 }}>
            <strong style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {variant === "sadmin" ? "Superadministración" : workspaceName || "Mi espacio"}
            </strong>
            <small>{variant === "sadmin" ? "BrickSign · plataforma" : planName || "Plan"}</small>
          </span>
        </div>
        <nav className="side-nav" aria-label="Navegación principal">
          {groups.map((group) => (
            <div key={group.group}>
              <p className="side-group-label">{group.group}</p>
              {group.items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={isActive(pathname, item) ? "active" : ""}
                  aria-current={isActive(pathname, item) ? "page" : undefined}
                >
                  <span className="nav-ico" aria-hidden="true">{item.icon}</span>
                  {item.label}
                </Link>
              ))}
            </div>
          ))}
          {variant === "app" && isAdmin ? (
            <div>
              <p className="side-group-label">Plataforma</p>
              <Link href="/sadmin" className={isActive(pathname, { href: "/sadmin", label: "", icon: "" }) ? "active" : ""}>
                <span className="nav-ico" aria-hidden="true">★</span>
                Superadmin
              </Link>
            </div>
          ) : null}
        </nav>
        <div className="side-foot">
          <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {displayName}
          </div>
          <form method="post" action="/salir">
            <button type="submit" className="side-nav" style={{ padding: 0, background: "transparent", color: "rgba(255,255,255,.6)", border: 0, cursor: "pointer", fontSize: ".78rem", fontWeight: 600 }}>
              Cerrar sesión
            </button>
          </form>
        </div>
      </aside>

      <div className="main">
        <div className="mobile-top">
          <Logo href={variant === "sadmin" ? "/sadmin" : "/app"} sub={false} />
          <div className="row" style={{ gap: 8 }}>
            <span className="tiny" style={{ opacity: 0.75 }}>{initials}</span>
            <form method="post" action="/salir">
              <button
                type="submit"
                style={{ background: "rgba(255,255,255,.12)", border: 0, color: "#fff", borderRadius: 999, width: 30, height: 30, cursor: "pointer", fontSize: ".72rem", fontWeight: 700 }}
                aria-label="Cerrar sesión"
              >
                {initials || "→"}
              </button>
            </form>
          </div>
        </div>
        <header className="topbar">
          <div>
            {crumb ? <p className="crumb">{crumb}</p> : null}
            <h1 style={{ marginTop: crumb ? 2 : 0 }}>
              {variant === "sadmin" ? "Superadministración" : workspaceName || "BrickSign"}
            </h1>
          </div>
          <div className="row" style={{ gap: 10 }}>
            {planName ? <span className="badge badge-teal">{planName}</span> : null}
            {isAdmin && variant === "app" ? (
              <Link href="/sadmin" className="btn btn-ghost btn-sm">
                Superadmin
              </Link>
            ) : null}
            <Link href={variant === "sadmin" ? "/app" : "/app/contratos/nuevo"} className="btn btn-sm btn-accent">
              {variant === "sadmin" ? "Ir al portal" : "Nuevo contrato"}
            </Link>
          </div>
        </header>
        <main className="content">{children}</main>
      </div>

      <nav className="bottom-nav" aria-label="Navegación rápida">
        {mobileNav.map((item) => (
          <Link key={item.href} href={item.href} className={isActive(pathname, item) ? "active" : ""}>
            <span className="ico" aria-hidden="true">{item.icon}</span>
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
