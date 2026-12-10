import Link from "next/link";

import { Logo } from "@/components/logo";
import { Notice } from "@/components/ui";
import { LEGAL_ENTITY, legalValue, missingLegalFields } from "@/lib/legal-entity";

export const metadata = {
  title: "Aviso legal",
  description:
    "Datos identificativos del titular de BrickSign y condiciones de uso del sitio, conforme al artículo 10 de la LSSI.",
};

export default function AvisoLegalPage() {
  const missing = missingLegalFields();

  return (
    <>
      <header className="site-header">
        <div className="container site-nav">
          <Logo />
          <Link href="/" className="btn btn-ghost btn-sm">Volver a la web</Link>
        </div>
      </header>
      <main className="container-narrow section legal-body">
        <p className="eyebrow">Legal</p>
        <h1 style={{ fontSize: "clamp(1.9rem, 4vw, 2.6rem)", margin: "8px 0 6px" }}>Aviso legal</h1>
        <p className="small muted">Última actualización: 20 de noviembre de 2026</p>

        {missing.length ? (
          <div style={{ margin: "20px 0" }}>
            <Notice tone="warn" title="Faltan datos del titular">
              Antes de publicar, completa en <code>lib/legal-entity.ts</code>: {missing.join(", ")}.
            </Notice>
          </div>
        ) : null}

        <h2>1. Datos identificativos del titular</h2>
        <p>
          En cumplimiento del artículo 10 de la Ley 34/2002, de 11 de julio, de servicios de la sociedad de
          la información y de comercio electrónico (LSSI), se informa de los datos del titular de este sitio
          web y del servicio <strong>{LEGAL_ENTITY.tradeName}</strong>:
        </p>
        <ul>
          <li><strong>Denominación social:</strong> {legalValue("legalName")}</li>
          <li><strong>Nombre comercial:</strong> {LEGAL_ENTITY.tradeName}</li>
          <li><strong>NIF/EIN:</strong> {legalValue("nif")}</li>
          <li><strong>Domicilio:</strong> {legalValue("address")}</li>
          <li><strong>Correo electrónico:</strong> {legalValue("email")}</li>
          <li><strong>Teléfono:</strong> {legalValue("phone")}</li>
          <li><strong>Actividad:</strong> {legalValue("activity")}</li>
          <li><strong>Datos registrales:</strong> {legalValue("registry")}</li>
        </ul>

        <h2>2. Objeto</h2>
        <p>
          Este sitio tiene por objeto informar sobre el servicio {LEGAL_ENTITY.tradeName}, una plataforma en
          línea para la elaboración, gestión, envío y firma electrónica de contratos inmobiliarios, y permitir
          el acceso al área privada de cada espacio de trabajo. El uso del sitio atribuye la condición de
          usuario e implica la aceptación de este aviso legal, de los{" "}
          <Link className="link" href="/legal/terminos">términos de uso</Link> y de la{" "}
          <Link className="link" href="/legal/privacidad">política de privacidad</Link>.
        </p>

        <h2>3. Condiciones de acceso y uso</h2>
        <p>
          El acceso es libre y gratuito, salvo el coste de la conexión. El usuario se compromete a utilizar el
          sitio conforme a la ley, la buena fe y el orden público, y a no realizar actividades que puedan
          dañar la plataforma, impedir su normal funcionamiento o acceder a datos de otros espacios de
          trabajo. El titular puede suspender o limitar el acceso cuando exista un uso abusivo, fraudulento o
          contrario a estas condiciones.
        </p>

        <h2>4. Propiedad intelectual e industrial</h2>
        <p>
          El código, los modelos documentales, los textos, el diseño, las marcas y los signos distintivos del
          sitio son titularidad de {LEGAL_ENTITY.tradeName} o de sus licenciantes. Queda prohibida su
          reproducción, distribución, comunicación pública o transformación sin autorización escrita, salvo
          los usos permitidos por la ley. El usuario conserva la titularidad de los datos y documentos que
          genere, en los términos de los{" "}
          <Link className="link" href="/legal/terminos">términos de uso</Link>.
        </p>

        <h2>5. Responsabilidad</h2>
        <p>
          El titular adopta medidas razonables para mantener el sitio disponible y libre de errores, pero no
          garantiza la ausencia de interrupciones, fallos técnicos o contenidos desactualizados. No se
          responde de los daños derivados de un uso contrario a este aviso, de la falta de veracidad de los
          datos introducidos por el usuario ni del contenido de sitios de terceros enlazados.
        </p>

        <h2>6. Enlaces</h2>
        <p>
          El sitio puede incluir enlaces a páginas de terceros (por ejemplo, el Boletín Oficial del Estado o
          proveedores de servicios). El titular no controla esos contenidos y no asume responsabilidad sobre
          ellos. Los enlaces se ofrecen únicamente como referencia.
        </p>

        <h2>7. Protección de datos</h2>
        <p>
          El tratamiento de datos personales se describe en la{" "}
          <Link className="link" href="/legal/privacidad">política de privacidad</Link>. Para los datos
          incluidos en los contratos de sus clientes, {LEGAL_ENTITY.tradeName} actúa como encargado del
          tratamiento conforme al{" "}
          <Link className="link" href="/legal/encargo-tratamiento">contrato de encargo de tratamiento</Link>.
        </p>

        <h2>8. Cookies</h2>
        <p>
          El sitio no utiliza cookies publicitarias ni de seguimiento de terceros. Solo emplea la cookie
          técnica de sesión descrita en la{" "}
          <Link className="link" href="/legal/privacidad">política de privacidad</Link>, que no requiere
          consentimiento conforme al artículo 22.2 de la LSSI.
        </p>

        <h2>9. Legislación aplicable y jurisdicción</h2>
        <p>
          Este aviso se rige por la legislación española. Para profesionales y empresas, las controversias se
          resolverán mediante arbitraje administrado por la Corte de Arbitraje de Madrid (CIMA), conforme a su
          reglamento, con sede en Madrid y en idioma español, con renuncia expresa a la jurisdicción ordinaria
          salvo para la ejecución del laudo. Para consumidores, la competencia judicial será la que determine la
          normativa de consumo aplicable.
        </p>

        <h2>10. Contacto</h2>
        <p>
          Para cualquier consulta sobre este aviso legal:{" "}
          <a className="link" href={`mailto:${LEGAL_ENTITY.email}`}>{LEGAL_ENTITY.email}</a>.
        </p>

        <p className="small muted" style={{ marginTop: 24 }}>
          Consulta también los <Link className="link" href="/legal/terminos">términos de uso</Link>, la{" "}
          <Link className="link" href="/legal/privacidad">política de privacidad</Link> y el{" "}
          <Link className="link" href="/legal/encargo-tratamiento">contrato de encargo de tratamiento</Link>.
        </p>
      </main>
    </>
  );
}
