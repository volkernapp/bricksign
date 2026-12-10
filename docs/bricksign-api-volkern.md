# BrickSign y la API de Volkern

Cómo trata Volkern un lead que ya existe. Base: `https://volkern.app/api`, con
`Authorization: Bearer <clave>`. BrickSign usa `POST /api/leads` y no envía
`estado`, así que un envío repetido actualiza el lead sin mover la etapa.

## Lo que hace Volkern

| Entrada | Email ya existe | Estado |
| --- | --- | --- |
| `POST /api/leads` con `estado: "nuevo"` | Actualiza el lead | No lo toca. El esquema solo acepta `etapa`; `estado` se descarta sin error. |
| `POST /api/leads` con `etapa: "nuevo"` | Actualiza el lead | Sí lo sobrescribe. |
| `POST /api/leads` (lead nuevo) | Crea | `estado = etapa \|\| "nuevo"` |
| MCP `create_lead` | No busca por email: crea un duplicado | Fuerza `nuevo`. |
| MCP `update_lead` con `estado` | Actualiza por `leadId` o `email` | Sí lo sobrescribe. |

En la puerta REST, un envío con email existente solo actualiza los campos
presentes y `fechaUltimaActividad`. La búsqueda de duplicados es por email y
luego por teléfono, dentro de la misma cuenta.

## Cómo se comprobó

Dos pruebas en `tests/leads.test.ts` de Volkern:

- Email existente + `estado: "nuevo"` → la actualización no lleva `estado`.
- Email existente + `etapa: "nuevo"` → la actualización sí lleva `estado: "nuevo"`.

`npx vitest run tests/leads.test.ts`: 38 de 38 en verde. No se probó contra la
base real de producción para no escribir datos.

## Reglas para BrickSign

- Enviar `estado` solo como dato informativo; no depender de él para crear.
- Para mover el estado de un lead, usar `etapa` en la misma llamada o
  `update_lead` de forma explícita.
- El alta va por REST `POST /api/leads`, no por MCP `create_lead`: el MCP no
  busca por email y generaría un duplicado en cada reintento.
