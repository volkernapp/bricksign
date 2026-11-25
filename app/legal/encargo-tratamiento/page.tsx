import Link from "next/link";

import { Logo } from "@/components/logo";
import { PrintButton } from "@/components/print-button";
import { Notice } from "@/components/ui";
import { LEGAL_ENTITY, legalValue, missingLegalFields } from "@/lib/legal-entity";

export const metadata = {
  title: "Contrato de encargo de tratamiento",
  description:
    "Modelo de contrato de encargo del tratamiento entre BrickSign y la agencia responsable, conforme al artículo 28 del RGPD.",
};

export default function EncargoTratamientoPage() {
  const missing = missingLegalFields();

  return (
    <>
      <header className="site-header">
        <div className="container site-nav">
          <Logo />
          <div className="row" style={{ gap: 8 }}>
            <PrintButton />
            <Link href="/legal/terminos" className="btn btn-ghost btn-sm">Términos</Link>
          </div>
        </div>
      </header>
      <main className="container-narrow section legal-body">
        <p className="eyebrow">Legal · Protección de datos</p>
        <h1 style={{ fontSize: "clamp(1.9rem, 4vw, 2.6rem)", margin: "8px 0 6px" }}>
          Contrato de encargo de tratamiento
        </h1>
        <p className="small muted">
          Anexo al contrato de servicio · Artículo 28 del Reglamento (UE) 2016/679 (RGPD) y LOPDGDD
        </p>

        <div style={{ margin: "20px 0" }}>
          <Notice tone="info" title="Cómo se firma">
            Este documento se suscribe entre {LEGAL_ENTITY.tradeName} (encargado) y cada agencia o despacho
            (responsable). Rellena los datos del responsable, imprime o guarda el PDF y firma ambas partes.
            El modelo se puede adaptar, pero conviene que lo revise un asesor antes de la primera firma.
          </Notice>
        </div>

        {missing.length ? (
          <div style={{ marginBottom: 20 }}>
            <Notice tone="warn" title="Faltan datos del encargado">
              Antes de firmar, completa en <code>lib/legal-entity.ts</code>: {missing.join(", ")}.
            </Notice>
          </div>
        ) : null}

        <h2>Partes</h2>
        <p>
          <strong>De una parte, el encargado:</strong> {legalValue("legalName")}, con EIN {legalValue("nif")} y
          domicilio en {legalValue("address")}, que presta el
          servicio <strong>{LEGAL_ENTITY.tradeName}</strong> (en adelante, «el Encargado» o{" "}
          «{LEGAL_ENTITY.tradeName}»).
          Contacto de privacidad:{" "}
          <a className="link" href={`mailto:${LEGAL_ENTITY.privacyEmail}`}>{LEGAL_ENTITY.privacyEmail}</a>.
        </p>
        <p>
          <strong>De otra parte, el responsable:</strong> ______________________________________ (razón social
          o nombre y apellidos), con NIF/CIF __________________, domicilio en
          ______________________________________________, representada por ______________________________,
          con correo electrónico ______________________________ (en adelante, «el Responsable» o «la
          Agencia»).
        </p>
        <p>
          Ambas partes se reconocen capacidad suficiente y, en su nombre, celebran el presente contrato de
          encargo de tratamiento (en adelante, «el Contrato»), que se regirá por las siguientes
        </p>

        <h2>Cláusulas</h2>

        <h3>1. Objeto</h3>
        <p>
          El Responsable utiliza el servicio {LEGAL_ENTITY.tradeName} para elaborar, enviar, firmar y
          conservar contratos inmobiliarios. Para prestar ese servicio, el Encargado trata datos personales
          por cuenta del Responsable. Este Contrato regula dicho tratamiento conforme al artículo 28 del
          RGPD y a la Ley Orgánica 3/2018 (LOPDGDD), y forma parte del contrato de servicio suscrito entre
          las partes.
        </p>

        <h3>2. Duración</h3>
        <p>
          El Contrato está vigente mientras el Responsable mantenga una cuenta activa y, después, durante el
          plazo necesario para la supresión o el bloqueo previsto en la cláusula 10. Las obligaciones de
          confidencialidad y seguridad subsisten tras su terminación.
        </p>

        <h3>3. Naturaleza, finalidad y duración del tratamiento</h3>
        <p>El Encargado tratará los datos personales únicamente para:</p>
        <ul>
          <li>Alojar, organizar y gestionar los contratos y expedientes del Responsable.</li>
          <li>Generar los documentos a partir de los datos que introduce el Responsable o los firmantes.</li>
          <li>Enviar los contratos, recordatorios y códigos de un solo uso a las partes.</li>
          <li>Recoger la firma electrónica, su sello de tiempo y las evidencias asociadas.</li>
          <li>Verificar la identidad del firmante cuando el Responsable active esa comprobación.</li>
          <li>Atender incidencias, prestar soporte y mantener la seguridad y la auditoría del servicio.</li>
          <li>Realizar copias de seguridad y conservar la información conforme a la cláusula 10.</li>
        </ul>
        <p>
          El Encargado no utilizará los datos para fines propios distintos de la prestación del servicio, la
          facturación y el cumplimiento de sus obligaciones legales, supuestos en los que actúa como
          responsable independiente.
        </p>

        <h3>4. Categorías de interesados y de datos</h3>
        <p>
          <strong>Interesados:</strong> arrendadores, arrendatarios, avalistas, convivientes, representantes,
          agentes y personal del Responsable, y las personas cuyos datos se incorporen a un contrato.
        </p>
        <p>
          <strong>Datos:</strong> identificativos (nombre, apellidos, DNI/NIE/pasaporte, nacionalidad, fecha
          de nacimiento, firma); datos de contacto (correo electrónico, teléfono, dirección); datos del
          inmueble y condiciones económicas del contrato; datos de firma (huella del documento, sello de
          tiempo, dirección IP, navegador y evidencias de la operación); y, si el Responsable activa la
          verificación de identidad, imagen del documento y selfie del firmante.
        </p>
        <p>
          No se prevé el tratamiento de categorías especiales de datos (artículo 9 RGPD). Si el Responsable
          incluye este tipo de datos en un contrato, será responsable de su licitud y deberá comunicarlo por
          escrito al Encargado para que adopte las medidas adicionales que correspondan.
        </p>

        <h3>5. Obligaciones del Encargado</h3>
        <ul>
          <li>Tratar los datos solo conforme a las instrucciones documentadas del Responsable, que son las de
            este Contrato y la configuración de su cuenta.</li>
          <li>Garantizar que el personal autorizado conoce la confidencialidad y firma el correspondiente
            deber, y mantener el registro de las personas con acceso.</li>
          <li>Aplicar las medidas técnicas y organizativas del artículo 32 RGPD que se detallan en el Anexo
            II.</li>
          <li>Asistir al Responsable en la atención de los derechos de los interesados, en la evaluación de
            impacto y en las consultas previas, teniendo en cuenta la naturaleza del tratamiento. Si la
            solicitud es manifiestamente infundada o excesiva, el Encargado podrá facturar el coste real de
            la asistencia.</li>
          <li>Notificar al Responsable, sin dilación indebida y en todo caso en un plazo máximo de 48 horas
            desde que tenga conocimiento, cualquier violación de la seguridad de los datos personales, con la
            información del artículo 33.3 RGPD. No notificará a la autoridad de control ni a los interesados
            salvo instrucción del Responsable o cuando lo exija la ley.</li>
          <li>No comunicar datos a terceros salvo a los subencargados autorizados (Anexo III), por obligación
            legal o por instrucción escrita del Responsable.</li>
          <li>Devolver o suprimir los datos al término del Contrato conforme a la cláusula 10.</li>
          <li>Poner a disposición del Responsable la información necesaria para demostrar el cumplimiento y
            permitir auditorías con un preaviso de 30 días, como máximo una vez al año, con deber de
            confidencialidad y sin acceso a datos de otros clientes. Las auditorías que exija una autoridad
            no estarán sujetas a ese límite.</li>
          <li>Mantener un registro de las actividades de tratamiento realizadas por cuenta del Responsable
            (artículo 30.2 RGPD) y designar un contacto de seguridad y privacidad.</li>
        </ul>

        <h3>6. Obligaciones e instrucciones del Responsable</h3>
        <p>
          El Responsable decide las finalidades y los medios del tratamiento, determina qué datos recoge y
          qué verificaciones activa, y garantiza que cuenta con base jurídica para tratar los datos, que ha
          informado a los interesados y que los datos son exactos, pertinentes y no excesivos. Es
          responsable de la identidad y capacidad de las partes, de la titularidad del inmueble y de la
          licitud de la operación documentada. Las instrucciones que superen el objeto de este Contrato
          requerirán acuerdo escrito y, en su caso, un ajuste de precio.
        </p>

        <h3>7. Subencargados</h3>
        <p>
          El Responsable autoriza de forma general la contratación de los subencargados del Anexo III. El
          Encargado comunicará con al menos 15 días de antelación cualquier alta o sustitución, con
          información suficiente para evaluarla, y permitirá al Responsable oponerse por motivos
          justificados. Si la objeción no se resuelve en 15 días, el Responsable podrá resolver el Contrato
          sin penalización. Los subencargados asumen por escrito obligaciones equivalentes a las de este
          Contrato, y el Encargado responde de su actuación.
        </p>

        <h3>8. Transferencias internacionales</h3>
        <p>
          Algunos proveedores pueden tratar datos fuera del Espacio Económico Europeo. En tal caso, el
          Encargado se ampara en una decisión de adecuación de la Comisión Europea o en las cláusulas
          contractuales tipo del artículo 46 RGPD, junto con las medidas suplementarias que resulten
          necesarias. El Anexo III indica la ubicación prevista de cada proveedor.
        </p>

        <h3>9. Seguridad</h3>
        <p>
          El Encargado aplica las medidas del Anexo II y revisa su eficacia de forma periódica. Si una
          instrucción del Responsable pudiera comprometer la seguridad, el Encargado se lo comunicará antes
          de ejecutarla.
        </p>

        <h3>10. Devolución y supresión al término</h3>
        <p>
          Al terminar el Contrato, el Encargado suprimirá los datos personales en un plazo máximo de 30 días,
          salvo aquellos que deba conservar por imperativo legal. Los contratos firmados y sus evidencias se
          conservan bloqueados durante los plazos de prescripción aplicables (con carácter general, seis años
          a efectos mercantiles y fiscales y cinco años para las acciones personales) y quedan a disposición
          de las autoridades competentes. Antes de la supresión, el Responsable puede solicitar una
          exportación de sus contratos y de su registro de auditoría. El Encargado expedirá un certificado de
          supresión a petición del Responsable.
        </p>

        <h3>11. Responsabilidad</h3>
        <p>
          Cada parte responde de los daños que cause por incumplir este Contrato. El Encargado responde de
          los daños derivados de tratar los datos fuera de las instrucciones o de incumplir las obligaciones
          que le impone el artículo 28 RGPD; el Responsable responde de la licitud de la base jurídica, de la
          información a los interesados y de la exactitud de las instrucciones. En lo no previsto, se aplican
          los límites de responsabilidad del contrato de servicio, en la medida permitida por la ley.
        </p>

        <h3>12. Legislación aplicable y jurisdicción</h3>
        <p>
          Este Contrato se rige por la legislación española. Para profesionales, las controversias se resolverán
          mediante arbitraje administrado por la Corte de Arbitraje de Madrid (CIMA), conforme a su reglamento,
          con sede en Madrid y en idioma español, con renuncia expresa a la jurisdicción ordinaria salvo para la
          ejecución del laudo. Para consumidores, la competencia será la que determine la normativa de consumo
          aplicable.
        </p>

        <h2>Anexo I · Detalle del tratamiento</h2>
        <ul>
          <li><strong>Finalidad:</strong> gestión documental y firma electrónica de contratos inmobiliarios.</li>
          <li><strong>Colectivos:</strong> partes del contrato, avalistas, representantes y personal del Responsable.</li>
          <li><strong>Datos:</strong> identificativos, contacto, inmueble, condiciones económicas, firma y evidencias; imagen del documento y selfie solo si se activa la verificación.</li>
          <li><strong>Duración:</strong> la de la cuenta y los plazos legales de conservación.</li>
          <li><strong>Soporte:</strong> base de datos y almacenamiento aislados por espacio de trabajo en la infraestructura del Encargado.</li>
        </ul>

        <h2>Anexo II · Medidas de seguridad</h2>
        <ul>
          <li>Cifrado en tránsito mediante TLS en todas las comunicaciones.</li>
          <li>Cifrado de credenciales de integración con AES-GCM y claves fuera de la base de datos cuando el cliente configura la clave de cifrado.</li>
          <li>Aislamiento lógico de los datos de cada espacio de trabajo y control de acceso por roles (propietario, administrador, agente).</li>
          <li>Autenticación mediante proveedor de identidad OpenID Connect y sesión con cookie HttpOnly, Secure y SameSite=Lax.</li>
          <li>Registro de auditoría encadenado con SHA-256, que impide alterar o borrar acciones sin romper la cadena.</li>
          <li>Bloqueo de los contratos firmados: no admiten modificación ni borrado.</li>
          <li>Copias de seguridad y recuperación gestionadas por el proveedor de infraestructura.</li>
          <li>Principio de minimización: solo se recogen los datos necesarios para cada modelo de contrato.</li>
          <li>Purga programada de expedientes y de imágenes de identidad conforme a la política de conservación.</li>
        </ul>

        <h2>Anexo III · Subencargados</h2>
        <ul>
          <li><strong>Freebuff Sites / Cloudflare</strong>: alojamiento del sitio, base de datos D1 y almacenamiento R2. Ubicación: Unión Europea / Estados Unidos, con cláusulas contractuales tipo.</li>
          <li><strong>Freebuff</strong>: proveedor de identidad para el inicio de sesión (OpenID Connect). Ubicación: Unión Europea / Estados Unidos, con cláusulas contractuales tipo.</li>
          <li><strong>Mailjet (Sinch)</strong>: envío de correos transaccionales y códigos de firma. Ubicación: Unión Europea / Estados Unidos, con cláusulas contractuales tipo.</li>
          <li><strong>Stripe</strong>: gestión de pagos y suscripciones. Para la facturación actúa como responsable independiente conforme a su propia política de privacidad; el Encargado no le comunica los datos de los contratos.</li>
          <li><strong>Volkern</strong>: CRM del Encargado para las solicitudes comerciales recibidas por la web. Solo trata los datos de la persona que rellena el formulario del plan Business (nombre, empresa, email, WhatsApp y contexto) y no recibe datos del Responsable, de los contratos ni de los firmantes. Ubicación: fuera del Espacio Económico Europeo, con cláusulas contractuales tipo.</li>
        </ul>
        <p className="small muted">
          Volkern no interviene en el tratamiento de los datos de los contratos: su único encargo es la
          gestión de contactos comerciales, que el Encargado realiza como responsable. El Encargado
          mantendrá actualizada esta lista y comunicará cualquier cambio conforme a la cláusula 7. Los
          proveedores pueden variar sin que cambie la finalidad del tratamiento.
        </p>

        <h2>Firma</h2>
        <p>
          En ____________________, a ______ de ____________________ de 20____.
        </p>
        <div className="grid-2" style={{ marginTop: 24, gap: 24 }}>
          <div>
            <p className="small strong">Por el Responsable (la Agencia)</p>
            <p className="small" style={{ marginTop: 36 }}>Nombre y apellidos: ______________________________</p>
            <p className="small">Cargo: __________________________________________</p>
            <p className="small" style={{ marginTop: 28 }}>Firma:</p>
          </div>
          <div>
            <p className="small strong">Por el Encargado ({LEGAL_ENTITY.tradeName})</p>
            <p className="small" style={{ marginTop: 36 }}>Nombre y apellidos: ______________________________</p>
            <p className="small">Cargo: __________________________________________</p>
            <p className="small" style={{ marginTop: 28 }}>Firma:</p>
          </div>
        </div>

        <p className="small muted" style={{ marginTop: 28 }}>
          Este modelo se ofrece como base conforme al artículo 28 RGPD y no sustituye el asesoramiento
          jurídico. Consulta también los <Link className="link" href="/legal/terminos">términos de uso</Link>,
          la <Link className="link" href="/legal/privacidad">política de privacidad</Link> y el{" "}
          <Link className="link" href="/legal/aviso-legal">aviso legal</Link>.
        </p>
      </main>
    </>
  );
}
