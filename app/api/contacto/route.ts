import { isSameOrigin } from "@/lib/auth";
import { getAppOrigin } from "@/lib/env";
import { enqueueLead, flushLeadQueue, LEAD_FLUSH_BUDGET_MS } from "@/lib/lead-queue";
import { LEGAL_ENTITY } from "@/lib/legal-entity";
import { createVolkernLead, volkernConfigured } from "@/lib/volkern";

export const dynamic = "force-dynamic";

/** Solicitudes por IP y ventana; el mapa vive en la instancia del Worker. */
const RATE_WINDOW_MS = 10 * 60_000;
const RATE_MAX = 8;
const recent = new Map<string, { count: number; at: number }>();

function throttled(ip: string): boolean {
  const now = Date.now();
  if (recent.size > 5000) recent.clear();
  const entry = recent.get(ip);
  if (!entry || now - entry.at > RATE_WINDOW_MS) {
    recent.set(ip, { count: 1, at: now });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_MAX;
}

function field(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/**
 * Recibe el formulario de la banda Business y lo envía al CRM por MCP. Es
 * público, así que solo acepta peticiones del propio sitio, limita el tamaño,
 * ignora el campo trampa y limita los envíos por IP.
 */
export async function POST(request: Request) {
  // Se acepta el origen configurado y el propio de la petición: el sitio
  // responde en varios hostnames (dominio propio y freebuff.page) y un 403 por
  // hostname perdería el lead sin que el usuario entienda por qué.
  const origin = await getAppOrigin();
  if (!isSameOrigin(request, origin) && !isSameOrigin(request, new URL(request.url).origin)) {
    return Response.json({ error: "Origen no permitido" }, { status: 403 });
  }

  // Se lee una sola vez y se mide de verdad: `content-length` puede faltar y
  // entonces el límite no llegaría a aplicarse.
  const raw = await request.text();
  if (raw.length > 8_000) {
    return Response.json({ error: "La solicitud es demasiado grande." }, { status: 413 });
  }
  let body: Record<string, unknown> | null = null;
  try {
    body = JSON.parse(raw) as Record<string, unknown> | null;
  } catch {
    body = null;
  }
  if (!body || typeof body !== "object") {
    return Response.json({ error: "Solicitud no válida." }, { status: 400 });
  }
  // Campo trampa: un humano no lo ve, un bot lo rellena.
  if (field(body.website, 200)) {
    return Response.json({ ok: true }, { status: 201 });
  }

  const nombre = field(body.nombre, 120);
  const empresa = field(body.empresa, 160);
  // En minúsculas: el CRM identifica al lead por email y "Ana@x.es" no debe
  // crear un duplicado de "ana@x.es".
  const email = field(body.email, 180).toLowerCase();
  const whatsapp = field(body.whatsapp, 40);
  const contexto = field(body.contexto, 2000);

  if (nombre.length < 2) {
    return Response.json({ error: "Indica tu nombre." }, { status: 422 });
  }
  if (empresa.length < 2) {
    return Response.json({ error: "Indica tu empresa." }, { status: 422 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return Response.json({ error: "Revisa el email." }, { status: 422 });
  }
  if (!/^[+()\d\s.-]{6,}$/.test(whatsapp)) {
    return Response.json({ error: "Revisa el número de WhatsApp." }, { status: 422 });
  }
  if (contexto.length < 5) {
    return Response.json({ error: "Cuéntanos qué necesitas." }, { status: 422 });
  }

  if (!(await volkernConfigured())) {
    return Response.json(
      { error: `El formulario no está disponible ahora mismo. Escríbenos a ${LEGAL_ENTITY.email}.` },
      { status: 503 },
    );
  }

  // El límite cuenta solo solicitudes válidas: los envíos basura ya los paran
  // las validaciones y no deben gastar la cuota de una oficina real.
  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "desconocida";
  if (throttled(ip)) {
    return Response.json(
      { error: "Demasiadas solicitudes. Prueba de nuevo en unos minutos." },
      { status: 429 },
    );
  }

  const lead = {
    nombre,
    email,
    telefono: whatsapp,
    empresa,
    // La fecha va en las notas: si el CRM actualiza un lead existente, el
    // contexto nuevo no borra cuándo ni desde dónde llegó la solicitud.
    notas: `Formulario web · plan Business · ${new Date().toISOString().slice(0, 10)}`,
    contextoProyecto: contexto,
  };
  const result = await createVolkernLead(lead);
  if (!result.ok) {
    // Rastro en los logs del Worker sin datos personales: si el CRM falla, el
    // lead no desaparece sin que nadie pueda verlo.
    console.error("contacto: el CRM no registró el lead", result.error);
    const saved = await enqueueLead(lead).then(
      () => true,
      (failure) => {
        console.error("contacto: no se pudo guardar el lead", failure);
        return false;
      },
    );
    if (!saved) {
      return Response.json(
        { error: `No pudimos registrar tu solicitud. Escríbenos a ${LEGAL_ENTITY.email}.` },
        { status: 502 },
      );
    }
    // Guardado: se entregará al CRM en el siguiente reintento. Para quien
    // rellena el formulario, la solicitud ya está hecha.
    return Response.json({ ok: true, queued: true }, { status: 201 });
  }

  // El CRM responde: es buen momento para entregar también lo que quedó atrás.
  await flushLeadQueue(Date.now() + LEAD_FLUSH_BUDGET_MS).catch(() => undefined);
  return Response.json({ ok: true }, { status: 201 });
}
