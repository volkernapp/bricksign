import Link from "next/link";

import { Logo } from "@/components/logo";
import { LEGAL_ENTITY, legalValue } from "@/lib/legal-entity";

export const metadata = {
  title: "Términos de uso",
  description: "Condiciones de contratación y uso del portal de contratos inmobiliarios BrickSign.",
};

export default function TerminosPage() {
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
        <h1 style={{ fontSize: "clamp(1.9rem, 4vw, 2.6rem)", margin: "8px 0 6px" }}>Términos de uso</h1>
        <p className="small muted">Última actualización: 25 de noviembre de 2026</p>

        <h2>1. Objeto y titular</h2>
        <p>
          <strong>Titular del servicio:</strong> {legalValue("legalName")}, con EIN {legalValue("nif")} y
          domicilio en {legalValue("address")}. Correo de
          contacto: <a className="link" href={`mailto:${LEGAL_ENTITY.email}`}>{LEGAL_ENTITY.email}</a>. Los
          datos completos figuran en el <Link className="link" href="/legal/aviso-legal">aviso legal</Link>.
        </p>
        <p>
          {LEGAL_ENTITY.tradeName} es una plataforma en línea para la elaboración, gestión, envío y firma
          electrónica de contratos inmobiliarios (arrendamiento de vivienda habitual, arrendamiento de
          habitación, arrendamiento de uso temporal o distinto, arras y encargo de venta). Estos términos
          regulan el acceso y uso del servicio por parte de profesionales y particulares.
        </p>

        <h2>2. Cuenta y espacios de trabajo</h2>
        <p>
          El acceso se realiza mediante un proveedor de identidad (OpenID Connect). El usuario debe
          mantener la confidencialidad de su acceso y es responsable de la actividad de su cuenta. Cada espacio
          de trabajo agrupa a sus usuarios y sus contratos, que no son accesibles desde otros espacios.
          El titular del espacio puede invitar usuarios conforme a los límites de su plan y responderá de que
          dichos usuarios tengan autorización para tratar los datos de las partes. Cuando el servicio trate
          datos personales por cuenta del cliente, se aplica el{" "}
          <Link className="link" href="/legal/encargo-tratamiento">contrato de encargo de tratamiento</Link>.
        </p>

        <h2>3. Naturaleza del servicio y límites de responsabilidad</h2>
        <p>
          BrickSign es una herramienta de generación documental y gestión de firma. <strong>No presta
          asesoramiento jurídico individualizado ni sustituye la intervención de abogados, notarios o
          registradores</strong> cuando resulte necesaria. Los modelos se elaboran a partir de la normativa
          estatal vigente y de la información que introduce el usuario; la corrección del caso concreto,
          incluida la normativa autonómica aplicable, corresponde al profesional que lo utilice.
        </p>
        <p>
          El usuario es responsable de la veracidad y exactitud de los datos que incorpora, de la identidad y
          capacidad de las partes, de la titularidad del inmueble y de la licitud de la operación. BrickSign no
          verifica la propiedad del inmueble ni la representación de los firmantes.
        </p>

        <h2>4. Firma electrónica</h2>
        <p>
          BrickSign genera su propia firma electrónica avanzada conforme al art. 26 del Reglamento (UE)
          910/2014 (eIDAS), sin necesidad de un prestador externo: el firmante acredita su identidad con un
          código de un solo uso enviado a su correo, y la plataforma calcula una firma criptográfica ECDSA
          P-256 sobre la huella SHA-256 del documento, su identidad, la marca de tiempo y la firma anterior.
          Cada firma guarda su clave pública y el contrato sellado publica un código de verificación con el
          que cualquiera puede comprobar la integridad y las firmas. Una vez firmado, el contrato es inmutable
          en la plataforma: no puede modificarse ni eliminarse.
        </p>
        <p>
          BrickSign no delega la firma en terceros: los documentos y los datos de firma no se envían a ningún
          prestador externo. La firma es electrónica avanzada y así se identifica en el documento; si una
          operación exige una firma electrónica cualificada (QES) con certificado, deberá completarse fuera de
          la plataforma con un prestador cualificado.
        </p>

        <h2>5. Planes, precios y facturación</h2>
        <ul>
          <li><strong>Gratis (0 €):</strong> hasta 3 contratos de arrendamiento al mes, 1 usuario, dos modelos básicos y sin firma electrónica ni personalización de marca. No requiere tarjeta ni método de pago para activarse.</li>
          <li><strong>Premium (19 €/mes + IVA):</strong> 1 usuario, hasta 20 contratos al mes, todos los modelos, firma electrónica, historial documental y actualizaciones legislativas, con la marca BrickSign.</li>
          <li><strong>Agencia (49 €/mes + IVA):</strong> hasta 5 usuarios, hasta 100 contratos al mes, todos los modelos, firma electrónica, gestión centralizada, historial y trazabilidad, soporte prioritario y logo y colores corporativos en documentos y emails.</li>
          <li><strong>Business / API (desde 99 €/mes + IVA):</strong> todo lo de Agencia, API y servidor MCP, integraciones, volumen personalizado y condiciones específicas de almacenamiento y soporte acordadas por escrito.</li>
        </ul>
        <p>
          Todos los precios se indican sin IVA: el IVA se añade en el pago y en la factura. La suscripción puede
          contratarse por meses o por años: con el pago anual se cobran doce meses al precio de diez, de modo que
          los dos últimos meses de cada año no se abonan (dos meses gratis). Las suscripciones se renuevan
          automáticamente por el periodo contratado y pueden cancelarse en cualquier momento desde el panel; la
          cancelación surte efecto al final del periodo ya abonado. Los cambios de plan se prorratean según lo
          que indique la pasarela de pago en el momento del cambio. El impago reiterado puede suponer la suspensión del
          servicio, sin perjuicio de la conservación de los contratos ya firmados.
        </p>

        <h2>6. Uso aceptable</h2>
        <p>No está permitido:</p>
        <ul>
          <li>Introducir datos de terceros sin base jurídica ni legitimación para ello.</li>
          <li>Utilizar la plataforma para documentar operaciones ilícitas, simuladas o fraudulentas.</li>
          <li>Intentar acceder a datos de otro espacio de trabajo, eludir límites de plan o automatizar peticiones abusivas contra la API.</li>
          <li>Revender el servicio sin autorización escrita o eliminar los avisos de marca de los documentos cuando el plan no lo permita.</li>
        </ul>

        <h2>7. API y MCP</h2>
        <p>
          Los planes con acceso a API reciben claves revocables por espacio de trabajo. El cliente es
          responsable de su custodia y del uso de las integraciones que desarrolle. Los contratos creados vía
          API se someten a los mismos límites de plan y a las mismas obligaciones de exactitud. Las
          herramientas MCP expuestas por BrickSign sólo permiten operaciones autorizadas por la clave.
        </p>

        <h2>8. Propiedad intelectual</h2>
        <p>
          El software, los modelos documentales y el diseño de BrickSign son de su titular. El usuario conserva
          la titularidad de los datos que incorpora y de los documentos que genere con ellos, y concede a
          BrickSign una licencia limitada para alojarlos y procesarlos con la única finalidad de prestar el
          servicio.
        </p>

        <h2>9. Disponibilidad y garantías</h2>
        <p>
          El servicio se presta «tal cual», con un compromiso razonable de disponibilidad. BrickSign no
          garantiza la ausencia de interrupciones ni la adecuación del modelo a un caso concreto. En la medida
          permitida por la ley, la responsabilidad total de BrickSign por daños derivados del uso del servicio
          se limita al importe abonado por el cliente en los doce meses anteriores.
        </p>

        <h2>10. Ley aplicable y resolución de conflictos</h2>
        <p>
          Estos términos se rigen por la legislación española. Para profesionales y empresas, toda controversia
          derivada de la interpretación, ejecución o terminación del contrato se resolverá mediante arbitraje
          administrado por la Corte de Arbitraje de Madrid (CIMA), conforme a su reglamento, con sede en Madrid y
          en idioma español; las partes renuncian expresamente a la jurisdicción ordinaria, salvo para la
          ejecución del laudo. Para consumidores, la competencia será la que determine la normativa de consumo
          aplicable —en particular, los juzgados de su domicilio— y podrán acudir al sistema arbitral de consumo
          cuando el prestador esté adherido a él.
        </p>

        <h2>11. Desistimiento y reembolsos</h2>
        <p>
          Si contratas como consumidor, puedes desistir del contrato en los 14 días naturales siguientes a su
          celebración sin necesidad de justificar la decisión y sin penalización. Para ejercer el derecho,
          escríbenos a <a className="link" href={`mailto:${LEGAL_ENTITY.email}`}>{LEGAL_ENTITY.email}</a>{" "}
          indicando tu nombre, el espacio de trabajo y la fecha de contratación, o utiliza el formulario tipo de
          desistimiento publicado por la Comisión Europea. El reembolso se abonará por el mismo medio de pago en
          un plazo máximo de 14 días desde la solicitud.
        </p>
        <p>
          Si pides el acceso inmediato al servicio y renuncias expresamente al derecho de desistimiento antes de
          que transcurra el plazo, la prestación se entiende iniciada con tu consentimiento y no procede el
          reembolso una vez comenzada, sin perjuicio de los derechos que te reconozca la normativa de consumo.
        </p>
        <p>
          Fuera del plazo de desistimiento, las suscripciones mensuales pueden cancelarse en cualquier momento y
          la cancelación surte efecto al final del periodo ya abonado; no se reembolsan periodos iniciados, salvo
          error de facturación o interrupción prolongada imputable a {LEGAL_ENTITY.tradeName}. El plan Gratis no
          genera cargo alguno.
        </p>

        <h2>12. Encargo del tratamiento</h2>
        <p>
          Para los datos personales incluidos en los contratos de sus clientes, {LEGAL_ENTITY.tradeName}
          actúa como encargado del tratamiento y el cliente como responsable. Las condiciones de ese encargo
          —instrucciones, subencargados, medidas de seguridad, auditoría y supresión— figuran en el{" "}
          <Link className="link" href="/legal/encargo-tratamiento">contrato de encargo de tratamiento</Link>,
          que se suscribe con cada agencia o despacho.
        </p>

        <h2>13. Contacto</h2>
        <p>
          Para cualquier consulta sobre estos términos:{" "}
          <a className="link" href={`mailto:${LEGAL_ENTITY.email}`}>{LEGAL_ENTITY.email}</a>.
        </p>
      </main>
    </>
  );
}
