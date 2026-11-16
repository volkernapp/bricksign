import Link from "next/link";

import { Card, EmptyState, PageHeader, StatusBadge, formatDateTime } from "@/components/ui";
import { filterPortfolio, portfolioScope } from "@/lib/access";
import { requireTenantContext } from "@/lib/auth";
import { getContractType } from "@/lib/contracts";
import { tenantDb } from "@/lib/tenants";

export const dynamic = "force-dynamic";
export const metadata = { title: "Contratos" };

export default async function ContractsPage({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string }>;
}) {
  const params = await searchParams;
  const context = await requireTenantContext();
  const { tenant } = context;
  const db = tenantDb(tenant);
  // Scoped agents only see their own portfolio.
  const contracts = filterPortfolio(context, await db.list(200).catch(() => []));
  const scoped = portfolioScope(context) === "own";
  const filtered = params.estado
    ? contracts.filter((contract) => contract.status === params.estado)
    : contracts;

  const counts = contracts.reduce<Record<string, number>>((acc, contract) => {
    acc[contract.status] = (acc[contract.status] ?? 0) + 1;
    return acc;
  }, {});

  const filters = [
    { key: "", label: "Todos", count: contracts.length },
    { key: "draft", label: "Borradores", count: counts.draft ?? 0 },
    { key: "pending_signature", label: "Pendientes de firma", count: counts.pending_signature ?? 0 },
    { key: "signed", label: "Firmados", count: counts.signed ?? 0 },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Expediente"
        title="Contratos"
        description={
          scoped
            ? "Tu cartera: los contratos que has creado. Un administrador puede ampliar tu acceso al espacio completo."
            : "Todos los contratos de tu espacio de trabajo. Los firmados son inmutables y conservan su evidencia."
        }
        action={
          <div className="row" style={{ gap: 8 }}>
            <Link href="/app/contratos/subir" className="btn btn-ghost">Subir PDF</Link>
            <Link href="/app/contratos/nuevo" className="btn btn-accent">Nuevo contrato</Link>
          </div>
        }
      />

      <div className="row" style={{ gap: 8, marginBottom: 16 }}>
        {filters.map((filter) => (
          <Link
            key={filter.key}
            href={filter.key ? `/app/contratos?estado=${filter.key}` : "/app/contratos"}
            className={`btn btn-sm ${(params.estado ?? "") === filter.key ? "btn-teal" : "btn-ghost"}`}
          >
            {filter.label} · {filter.count}
          </Link>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No hay contratos en esta vista"
          action={<Link href="/app/contratos/nuevo" className="btn btn-accent btn-sm">Crear contrato</Link>}
        >
          Cuando crees un contrato aparecerá aquí con su estado, sus firmas y su sello de integridad.
        </EmptyState>
      ) : (
        <Card>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Contrato</th>
                  <th>Modelo</th>
                  <th>Estado</th>
                  <th>Creado</th>
                  <th>Firmado</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((contract) => {
                  const type = getContractType(contract.type);
                  return (
                    <tr key={contract.id}>
                      <td>
                        <Link href={`/app/contratos/${contract.id}`} style={{ textDecoration: "none" }}>
                          <strong style={{ display: "block" }}>{contract.title}</strong>
                          <span className="tiny muted">{contract.id.slice(0, 8).toUpperCase()}</span>
                        </Link>
                      </td>
                      <td className="small">
                        {type?.short ?? (contract.source === "pdf" ? "PDF" : contract.type)}
                      </td>
                      <td><StatusBadge status={contract.status} /></td>
                      <td className="small muted">{formatDateTime(contract.created_at)}</td>
                      <td className="small muted">{contract.signed_at ? formatDateTime(contract.signed_at) : "—"}</td>
                      <td style={{ textAlign: "right" }}>
                        <Link href={`/app/contratos/${contract.id}`} className="link small">Abrir</Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
