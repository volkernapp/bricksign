import Link from "next/link";

import { ContactBusinessButton } from "@/components/contact-modal";
import { Logo } from "@/components/logo";
import { CONTRACT_TYPES } from "@/lib/contracts";
import { LEGAL_ENTITY } from "@/lib/legal-entity";
import { formatPrice, getPlans, planAmountCents, planFeatures, type Plan } from "@/lib/plans";
import { PLAN_SEEDS } from "@/lib/schema";

export const dynamic = "force-dynamic";

function fallbackPlans(): Plan[] {
  return PLAN_SEEDS.map((seed) => ({
    id: String(seed.id),
    name: String(seed.name),
    tagline: String(seed.tagline ?? ""),
    price_cents: Number(seed.price_cents ?? 0),
    currency: "EUR",
    max_contracts_month: Number(seed.max_contracts_month ?? 3),
    max_users: Number(seed.max_users ?? 1),
    qualified_signature: Number(seed.qualified_signature ?? 0),
    branding: Number(seed.branding ?? 0),
    api_access: Number(seed.api_access ?? 0),
    allowed_types: String(seed.allowed_types ?? "[]"),
    features: String(seed.features ?? "[]"),
    stripe_price_id: null,
    stripe_test_price_id: null,
    stripe_yearly_price_id: null,
    stripe_test_yearly_price_id: null,
    active: 1,
    position: Number(seed.position ?? 0),
    cost_note: String(seed.cost_note ?? ""),
  }));
}

async function loadPlans(): Promise<Plan[]> {
  try {
    const plans = await getPlans();
    return plans.length ? plans : fallbackPlans();
  } catch {
    return fallbackPlans();
  }
}

function PlanCard({ plan }: { plan: Plan }) {
  const featured = plan.id === "premium";
  return (
    <div className={`price-card${featured ? " featured" : ""}`}>
      <div>
        <p className="eyebrow">{plan.name}</p>
        <p className="price">
          {plan.price_cents === 0 ? "0 €" : formatPrice(plan.price_cents)}
          <span> /mes{plan.price_cents === 0 ? " · para siempre" : " + IVA"}</span>
        </p>
        {plan.price_cents > 0 ? (
          <p className="tiny muted" style={{ marginTop: 4 }}>
            o {formatPrice(planAmountCents(plan, "year"))}/año + IVA · 2 meses gratis
          </p>
        ) : null}
        <p className="small muted" style={{ marginTop: 6 }}>{plan.tagline}</p>
      </div>
      <ul className="price-list">
        {planFeatures(plan).map((feature) => (
          <li key={feature}>{feature}</li>
        ))}
      </ul>
      <Link href={`/entrar?plan=${plan.id}`} className={`btn ${featured ? "btn-accent" : "btn-ghost"} btn-block`}>
        {plan.price_cents === 0 ? "Empezar gratis" : `Elegir ${plan.name}`}
      </Link>
    </div>
  );
}

export default async function LandingPage() {
  const plans = await loadPlans();
  const year = new Date().getFullYear();

  return (
    <>
      <header className="site-header">
        <div className="container site-nav">
          <Logo />
          <nav className="site-links" aria-label="Secciones">
            <a href="#modelos">Modelos</a>
            <a href="#normativa">Normativa</a>
            <a href="#firma">Firma</a>
            <a href="#precios">Precios</a>
            <a href="#api">API y MCP</a>
          </nav>
          <div className="row" style={{ gap: 8 }}>
            <Link href="/entrar" className="btn btn-ghost btn-sm">Entrar</Link>
            <Link href="/onboarding" className="btn btn-accent btn-sm">Empezar gratis</Link>
          </div>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-bricks" aria-hidden="true" />
          <div className="container hero-grid">
            <div>
              <p className="eyebrow">Software legal para la industria inmobiliaria</p>
              <h1 style={{ marginTop: 10 }}>
                Contratos inmobiliarios impecables, <span style={{ color: "var(--teal)" }}>firmados en minutos</span>.
              </h1>
              <p className="lead" style={{ marginTop: 16, maxWidth: 560 }}>
                Arrendamiento de vivienda habitual, de habitación, uso temporal, arras y encargo de venta.
                Formularios guiados
                según cada caso, normativa consolidada del BOE y firma electrónica con evidencia criptográfica e inmutable.
              </p>
              <div className="row" style={{ marginTop: 24, gap: 10 }}>
                <Link href="/onboarding" className="btn btn-accent btn-lg">Crear mi primer contrato</Link>
                <a href="#precios" className="btn btn-ghost btn-lg">Ver planes</a>
              </div>
              <div className="row" style={{ marginTop: 22, gap: 18, fontSize: ".82rem", color: "#5b6d75" }}>
                <span><span className="pulse-dot" /> 3 contratos gratis al mes</span>
                <span>Firma con evidencia criptográfica</span>
                <span>RGPD por diseño</span>
              </div>
            </div>

            <div className="hero-card">
              <div className="row-between" style={{ marginBottom: 14 }}>
                <div>
                  <p className="eyebrow">Borrador</p>
                  <p className="strong" style={{ marginTop: 2 }}>Arrendamiento de vivienda habitual</p>
                </div>
                <span className="badge badge-teal">LAU 29/1994</span>
              </div>
              <div className="stack-sm" style={{ marginBottom: 16 }}>
                <div className="doc-preview-line accent" style={{ width: "46%" }} />
                <div className="doc-preview-line" />
                <div className="doc-preview-line short" />
                <div className="doc-preview-line" />
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                {[
                  ["Renta mensual", "950 €"],
                  ["Fianza legal", "950 €"],
                  ["Duración", "12 meses"],
                  ["Día de pago", "1 de cada mes"],
                ].map(([label, value]) => (
                  <div key={label} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: "9px 11px" }}>
                    <p className="tiny muted">{label}</p>
                    <p className="strong">{value}</p>
                  </div>
                ))}
              </div>
              <div className="signature-status" style={{ marginTop: 14 }}>
                <span className="pulse-dot" />
                <div>
                  <strong>Firma BrickSign · 2 partes</strong>
                  <p className="tiny muted">Sello SHA-256 y registro encadenado inalterable</p>
                </div>
              </div>
              <p className="tiny muted" style={{ marginTop: 12 }}>
                Ejemplo ilustrativo. El documento final se genera con tus datos y tu marca.
              </p>
            </div>
          </div>
        </section>

        <section className="section section-alt" id="modelos">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">Modelos legales</p>
              <h2>Cinco contratos, un flujo guiado</h2>
              <p className="lead">
                Cada modelo tiene su propio formulario: BrickSign pregunta sólo lo que corresponde a ese caso
                y redacta las cláusulas con la normativa aplicable.
              </p>
            </div>
            <div className="grid-2">
              {CONTRACT_TYPES.map((type) => (
                <div key={type.id} className="feature">
                  <span className="badge badge-teal">{type.badge}</span>
                  <h3>{type.label}</h3>
                  <p>{type.description}</p>
                  <p className="tiny muted" style={{ marginTop: 4 }}>
                    {type.legalBasis[0]}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="section" id="normativa">
          <div className="container grid-2" style={{ alignItems: "center", gap: 40 }}>
            <div>
              <p className="eyebrow">Normativa conectada</p>
              <h2 style={{ fontSize: "clamp(1.7rem, 3.2vw, 2.4rem)", marginBottom: 12 }}>
                Legislación estatal del BOE y variantes autonómicas
              </h2>
              <p className="lead" style={{ marginBottom: 14 }}>
                BrickSign consulta la legislación estatal publicada en el BOE —metadatos, vigencia y texto
                consolidado, con caché de la versión vigente— y aplica las variantes revisadas de cada
                comunidad: depósito autonómico, cédula de habitabilidad, zonas tensionadas e idioma.
              </p>
              <ul className="price-list" style={{ marginBottom: 18 }}>
                <li>Búsqueda de normas consolidadas por título, rango y fecha</li>
                <li>Lectura del texto vigente y del estado de consolidación</li>
                <li>Código de Propiedad Horizontal y estatutos en contratos de pisos</li>
                <li>Referencias normativas citadas en cada contrato generado</li>
              </ul>
              <Link href="/app/legislacion" className="btn btn-teal">Explorar el BOE</Link>
            </div>
            <div className="card">
              <div className="row-between" style={{ marginBottom: 12 }}>
                <strong>BOE · Datos abiertos</strong>
                <span className="badge badge-ok">API oficial</span>
              </div>
              <div className="stack-sm">
                {[
                  ["Ley 29/1994, de Arrendamientos Urbanos", "Vigente"],
                  ["Ley 49/1960, de Propiedad Horizontal", "Vigente"],
                  ["Ley 12/2023, por el derecho a la vivienda", "Vigente"],
                  ["Código Civil · arts. 1445, 1454, 1504", "Vigente"],
                ].map(([title, status]) => (
                  <div key={title} className="row-between" style={{ border: "1px solid var(--line)", borderRadius: 10, padding: "10px 12px" }}>
                    <span className="small">{title}</span>
                    <span className="badge badge-ok">{status}</span>
                  </div>
                ))}
              </div>
              <p className="tiny muted" style={{ marginTop: 12 }}>
                Fuente: Agencia Estatal Boletín Oficial del Estado. La información se muestra sin alteración
                y con enlace al texto consolidado original.
              </p>
            </div>
          </div>
        </section>

        <section className="section section-alt" id="firma">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">Firma y evidencia</p>
              <h2>Firma propia, trazable e inmutable</h2>
              <p className="lead">
                Cada firma deja un rastro verificable: huella SHA-256 del documento exacto, firma criptográfica
                ECDSA, cadena de firmas y registro de auditoría que no se puede editar ni borrar.
              </p>
            </div>
            <div className="grid-3">
              {[
                ["Firma electrónica propia", "Firma avanzada (art. 26 eIDAS) generada por BrickSign: código de un solo uso al email y firma ECDSA. No depende de un proveedor de firma; el sello de tiempo lo aporta una TSA cualificada."],
                ["Documento inmutable", "En cuanto se firma, el contrato se bloquea: no admite modificaciones ni borrado."],
                ["Verificación pública", "Cada contrato sellado tiene un código (BS-XXXX-XXXX) con el que cualquiera comprueba la huella y las firmas."],
                ["Envío con acuse y registro", "El contrato se envía por email y cada entrega queda registrada en el historial del contrato."],
                ["Auditoría completa", "Quién creó, envió, firmó o cambió un plan: todo queda en un log con hash encadenado."],
                ["Cumplimiento RGPD", "Anexo de información al interesado en cada contrato, bases jurídicas y minimización de datos."],
              ].map(([title, text]) => (
                <div key={title} className="feature">
                  <span className="feature-icon" aria-hidden="true">✓</span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="section" id="precios">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">Planes</p>
              <h2>Precio claro, sin sorpresas</h2>
              <p className="lead">
                Empieza gratis con arrendamientos. Cuando necesites firma electrónica, marca propia o volumen,
                cambia de plan desde el panel.
              </p>
            </div>
            <div className="price-grid">
              {plans.map((plan) => (
                <PlanCard key={plan.id} plan={plan} />
              ))}
            </div>
            <div className="price-card" style={{ marginTop: 16 }}>
              <div className="row-between" style={{ flexWrap: "wrap", gap: 12 }}>
                <div>
                  <p className="eyebrow">Business / API</p>
                  <p className="price" style={{ margin: "4px 0 0" }}>
                    Desde {formatPrice(9900)}
                    <span> /mes + IVA</span>
                  </p>
                  <p className="small muted" style={{ marginTop: 6 }}>
                    Todo lo de Agencia, más API y servidor MCP, integraciones, volumen personalizado y
                    condiciones específicas de almacenamiento y soporte.
                  </p>
                </div>
                <ContactBusinessButton className="btn btn-accent" label="Contactar" />
              </div>
            </div>
            <p className="small muted" style={{ marginTop: 16 }}>
              El plan Gratis no pide tarjeta. Todos los precios son sin IVA: el IVA se añade en el pago y en
              la factura. Si eliges el pago anual, pagas diez meses y usas doce: dos meses gratis. Puedes
              cancelar cuando quieras desde el panel: la baja se aplica al final del periodo que ya has
              pagado (mes o año), sin cargos posteriores, y no se reembolsan los periodos ya iniciados. El
              contrato firmado siempre permanece disponible.
            </p>
          </div>
        </section>

        <section className="section section-alt">
          <div className="container grid-2" style={{ gap: 40, alignItems: "center" }}>
            <div>
              <p className="eyebrow">Seguridad y aislamiento</p>
              <h2 style={{ fontSize: "clamp(1.7rem, 3.2vw, 2.3rem)", marginBottom: 12 }}>
                Contratos aislados por despacho
              </h2>
              <p className="lead" style={{ marginBottom: 14 }}>
                Los contratos no se mezclan nunca: cada cliente tiene sus propias tablas, con control de
                acceso por usuario y auditoría por espacio de trabajo. Si lo necesitas, tu espacio puede
                usar una base de datos dedicada.
              </p>
              <ul className="price-list">
                <li>Tablas propias por cliente; base de datos dedicada opcional</li>
                <li>Roles de propietario, administrador y agente</li>
                <li>Claves de API revocables por espacio de trabajo</li>
                <li>Exportación de auditoría para el responsable de tratamiento</li>
              </ul>
            </div>
            <div className="card">
              <div className="stack-sm">
                {[
                  ["Cliente A · Agencia Centro", "Tablas aisladas · 128 contratos"],
                  ["Cliente B · Propietario particular", "Tablas aisladas · 6 contratos"],
                  ["Cliente C · Grupo Inmobiliario", "Tablas aisladas · 1.024 contratos · 12 usuarios"],
                ].map(([name, meta]) => (
                  <div key={name} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: "11px 13px" }}>
                    <p className="strong small">{name}</p>
                    <p className="tiny muted">{meta}</p>
                  </div>
                ))}
              </div>
              <p className="tiny muted" style={{ marginTop: 12 }}>
                Sin acceso cruzado entre clientes. Soporte solo ve metadatos para diagnóstico, nunca el
                contenido de los contratos.
              </p>
            </div>
          </div>
        </section>

        <section className="section" id="api">
          <div className="container">
            <div className="row-between" style={{ alignItems: "flex-start", gap: 32 }}>
              <div style={{ maxWidth: 560 }}>
                <p className="eyebrow">Para portales inmobiliarios</p>
                <h2 style={{ fontSize: "clamp(1.7rem, 3.2vw, 2.3rem)", marginBottom: 12 }}>
                  API REST y servidor MCP
                </h2>
                <p className="lead" style={{ marginBottom: 16 }}>
                  Conecta tu portal, CRM o agente de IA. Crea contratos desde una ficha de inmueble,
                  consulta el estado de las firmas o busca normativa, con una clave de API por espacio de trabajo.
                </p>
                <div className="row" style={{ gap: 10 }}>
                  <Link href="/app/desarrolladores" className="btn btn-teal">Ver documentación</Link>
                  <ContactBusinessButton className="btn btn-ghost" label="Hablar con ventas" />
                </div>
              </div>
              <div className="card" style={{ minWidth: 300, flex: 1, maxWidth: 460 }}>
                <pre className="mono" style={{ margin: 0, fontSize: ".78rem", lineHeight: 1.6, overflowX: "auto" }}>
{`POST /api/v1/contracts
Authorization: Bearer bs_live_…

{
  "type": "arrendamiento_vivienda",
  "data": { "renta_mensual": "950", … }
}`}
                </pre>
                <hr className="divider" />
                <pre className="mono" style={{ margin: 0, fontSize: ".78rem", lineHeight: 1.6, overflowX: "auto" }}>
{`POST /api/mcp
{ "method": "tools/call",
  "params": { "name":
    "create_contract_draft", … } }`}
                </pre>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-grid">
          <div>
            <Logo />
            <p className="small muted" style={{ marginTop: 10, maxWidth: 280 }}>
              Software legal para la industria inmobiliaria. Contratos guiados, normativa oficial y firma
              electrónica con evidencia criptográfica.
            </p>
          </div>
          <div>
            <p className="footer-title">Producto</p>
            <a href="#modelos">Modelos de contrato</a>
            <a href="#precios">Precios</a>
            <a href="#api">API y MCP</a>
            <Link href="/entrar">Acceder</Link>
          </div>
          <div>
            <p className="footer-title">Legal</p>
            <Link href="/legal/aviso-legal" target="_blank" rel="noopener noreferrer">Aviso legal</Link>
            <Link href="/legal/privacidad" target="_blank" rel="noopener noreferrer">Política de privacidad</Link>
            <Link href="/legal/terminos" target="_blank" rel="noopener noreferrer">Términos de uso</Link>
            <Link href="/legal/encargo-tratamiento" target="_blank" rel="noopener noreferrer">Encargo de tratamiento</Link>
            <a href="https://www.boe.es" target="_blank" rel="noopener noreferrer">BOE</a>
          </div>
          <div>
            <p className="footer-title">Contacto</p>
            <a href={`mailto:${LEGAL_ENTITY.email}`}>{LEGAL_ENTITY.email}</a>
            <p className="tiny muted" style={{ marginTop: 10 }}>© {year} BrickSign</p>
          </div>
        </div>
      </footer>
    </>
  );
}
