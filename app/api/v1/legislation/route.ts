import { authenticateApiKey, json } from "@/lib/api-keys";
import { normMetadata, normText, searchLegislation } from "@/lib/boe";
import { consumeRateLimit, rateLimitExceeded, rateLimitHeaders } from "@/lib/rate-limit";
import { tenantPlan } from "@/lib/tenants";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authenticateApiKey(request);
  if (!auth) return json({ error: "Clave de API no válida o revocada." }, 401);
  const limit = await consumeRateLimit("tenant", auth.key.id);
  if (!limit.allowed) return rateLimitExceeded(limit);
  const plan = await tenantPlan(auth.tenant);
  if (!plan.api_access) return json({ error: "El plan actual no incluye acceso a la API." }, 403);

  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (id) {
    const [norm, text] = await Promise.all([normMetadata(id), normText(id, 20_000)]);
    if (!norm) return json({ error: "Norma no encontrada en el BOE." }, 404);
    return json({ norm, text }, 200, rateLimitHeaders(limit));
  }

  const query = url.searchParams.get("q") ?? "";
  try {
    const results = await searchLegislation(query, 20);
    return json(
      { query, source: "BOE · datos abiertos", count: results.length, results },
      200,
      rateLimitHeaders(limit),
    );
  } catch {
    return json({ error: "La API del BOE no responde en este momento." }, 502);
  }
}
