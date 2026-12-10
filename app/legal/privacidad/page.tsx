import Link from "next/link";

import { Logo } from "@/components/logo";
import { LEGAL_ENTITY, legalValue } from "@/lib/legal-entity";

export const metadata = {
  title: "Política de privacidad",
  description: "Información sobre el tratamiento de datos personales en BrickSign conforme al RGPD y la LOPDGDD.",
};

export default function PrivacidadPage() {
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
        <h1 style={{ fontSize: "clamp(1.9rem, 4vw, 2.6rem)", margin: "8px 0 6px" }}>Política de privacidad</h1>
        <p className="small muted">Última actualización: 25 de noviembre de 2026</p>

        <h2>1. Responsable del tratamiento</h2>
        <p>
          El responsable del tratamiento de los datos recogidos a través de este sitio y del portal de la
          aplicación es <strong>{legalValue("legalName")}</strong>, con EIN {legalValue("nif")} y domicilio
          en {legalValue("address")}. Correo de
          contacto: <a className="link" href={`mailto:${LEGAL_ENTITY.email}`}>{LEGAL_ENTITY.email}</a>;
          correo para ejercer derechos:{" "}
          <a className="link" href={`mailto:${LEGAL_ENTITY.privacyEmail}`}>{LEGAL_ENTITY.privacyEmail}</a>.
          Los datos completos del titular figuran en el{" "}
          <Link className="link" href="/legal/aviso-legal">aviso legal</Link>.
        </p>
        <p>
          Cuando {LEGAL_ENTITY.tradeName} actúa como <strong>encargado del tratamiento</strong> de los datos
          incluidos en los contratos de sus clientes (agencias, propietarios y arrendadores), el responsable es
          el cliente que utiliza la plataforma. En ese caso, las solicitudes de derechos deben dirigirse a ese
          cliente y {LEGAL_ENTITY.tradeName} presta la asistencia prevista en el{" "}
          <Link className="link" href="/legal/encargo-tratamiento">contrato de encargo de tratamiento</Link>.
        </p>

        <h2>2. Datos que tratamos</h2>
        <ul>
          <li><strong>Datos de cuenta:</strong> identificador de usuario, nombre, dirección de correo electrónico y fotografía de perfil facilitados por el proveedor de identidad con el que se accede.</li>
          <li><strong>Datos del espacio de trabajo:</strong> nombre del despacho o agencia, CIF, dirección, teléfono y datos de facturación.</li>
          <li><strong>Datos de los contratos:</strong> datos identificativos y de contacto de las partes, datos del inmueble, condiciones económicas y cualquier información incorporada al documento.</li>
          <li><strong>Datos de firma electrónica:</strong> nombre, correo, documento identificativo, sello de tiempo, hash del documento y evidencias de firma.</li>
          <li><strong>Datos técnicos:</strong> dirección IP, registros de acceso, identificadores de sesión y registros de auditoría de acciones en la plataforma.</li>
          <li><strong>Datos de pago:</strong> gestionados por un proveedor de pagos especializado. BrickSign no almacena números de tarjeta.</li>
          <li><strong>Datos de contacto comercial:</strong> nombre, empresa, correo electrónico, número de WhatsApp y el contexto que nos cuentas cuando pides información sobre un plan (por ejemplo, el plan Business) mediante el formulario de la web.</li>
        </ul>

        <h2>3. Finalidades y bases jurídicas</h2>
        <ul>
          <li><strong>Prestar el servicio</strong> (crear, enviar y firmar contratos): ejecución del contrato, art. 6.1.b RGPD.</li>
          <li><strong>Facturación y obligaciones fiscales</strong>: cumplimiento de obligaciones legales, art. 6.1.c RGPD.</li>
          <li><strong>Seguridad, prevención del fraude y auditoría</strong>: interés legítimo en proteger la plataforma y las evidencias de firma, art. 6.1.f RGPD.</li>
          <li><strong>Comunicaciones comerciales</strong>: consentimiento del interesado, art. 6.1.a RGPD, revocable en cualquier momento.</li>
          <li><strong>Atender solicitudes de información y presupuestos</strong>: medidas precontractuales adoptadas a petición del interesado, art. 6.1.b RGPD, e interés legítimo en responder a quien contacta con nosotros, art. 6.1.f RGPD. Los datos del formulario no se usan para enviar publicidad sin consentimiento.</li>
          <li><strong>Firma electrónica</strong>: ejecución del contrato y cumplimiento de la normativa de servicios de confianza (Reglamento eIDAS, Reglamento UE 910/2014).</li>
        </ul>

        <h2>4. Conservación</h2>
        <p>
          Los datos de cuenta se conservan mientras la cuenta esté activa. Los contratos, sus evidencias y las
          imágenes de identidad se conservan el plazo que cada espacio de trabajo configura por tipo de
          documento: cinco años por defecto, contados desde la firma o, si el documento no llegó a firmarse,
          desde su creación, y entre uno y treinta años como máximo. Ese plazo cubre la finalidad de la firma
          electrónica, que es acreditar la existencia y el contenido del acuerdo. Al vencer, la purga programada
          elimina el PDF, las firmas, los enlaces de firma y las imágenes de identidad, y deja constancia en el
          registro de conservación de qué se eliminó, cuándo y bajo qué plazo. Los datos de facturación se
          conservan conforme a la normativa fiscal.
        </p>

        <h2>5. Destinatarios y encargados</h2>
        <p>
          No cedemos datos a terceros salvo obligación legal. Utilizamos proveedores que actúan como
          encargados del tratamiento con las garantías del art. 28 RGPD:
        </p>
        <ul>
          <li>Infraestructura de alojamiento y base de datos, con almacenamiento aislado por cliente.</li>
          <li>Proveedor de identidad para el inicio de sesión (OpenID Connect).</li>
          <li>Envío de correo transaccional.</li>
          <li>Pagos y suscripciones.</li>
          <li><strong>Volkern</strong>, CRM con el que gestionamos las solicitudes comerciales recibidas por la web. Solo trata los datos que envías en el formulario de contacto del plan Business (nombre, empresa, email, WhatsApp y contexto); no tiene acceso a los contratos, a los expedientes ni a los datos de los firmantes.</li>
        </ul>
        <p>
          Cuando alguno de estos proveedores implique transferencias fuera del Espacio Económico Europeo, se
          amparan en decisiones de adecuación o en cláusulas contractuales tipo de la Comisión Europea.
        </p>

        <h2>6. Derechos de las personas</h2>
        <p>
          Puedes ejercer los derechos de acceso, rectificación, supresión, oposición, limitación del
          tratamiento y portabilidad escribiendo a{" "}
          <a className="link" href={`mailto:${LEGAL_ENTITY.privacyEmail}`}>{LEGAL_ENTITY.privacyEmail}</a>,
          indicando el derecho que ejercitas y acreditando tu identidad. Responderemos en el plazo máximo de
          un mes. También puedes reclamar ante la Agencia Española de Protección de Datos
          (<a className="link" href="https://www.aepd.es" target="_blank" rel="noopener noreferrer">www.aepd.es</a>).
        </p>

        <h2>7. Seguridad</h2>
        <p>
          Aplicamos medidas técnicas y organizativas adecuadas al riesgo: cifrado en tránsito (TLS), cifrado de
          credenciales de integración con AES-GCM, aislamiento de datos por cliente, control de acceso por
          roles, registro de auditoría con hash encadenado y bloqueo de los contratos firmados para impedir su
          modificación o borrado. El acceso a las evidencias de firma se limita al personal autorizado.
        </p>

        <h2>8. Cookies</h2>
        <p>
          BrickSign no utiliza cookies publicitarias ni de seguimiento de terceros. Únicamente emplea una
          cookie técnica de sesión, estrictamente necesaria para mantener el inicio de sesión, que es
          <em> HttpOnly</em>, <em>Secure</em> y <em>SameSite=Lax</em>. No requiere consentimiento conforme al
          art. 22.2 LSSI.
        </p>

        <h2>9. Menores</h2>
        <p>
          El servicio está dirigido a profesionales y personas mayores de edad con capacidad para contratar. No
          recogemos conscientemente datos de menores de 14 años fuera de los datos de convivientes que el
          arrendatario incluya en un contrato bajo su responsabilidad.
        </p>

        <h2>10. Cambios</h2>
        <p>
          Podemos actualizar esta política para reflejar cambios normativos o del servicio. Publicaremos la
          versión vigente en esta página con su fecha de actualización.
        </p>
      </main>
    </>
  );
}
