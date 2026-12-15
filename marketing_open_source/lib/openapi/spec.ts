import { ROUTES, TAGS, openApiPath, routeKey, type Field, type RouteDoc } from "./routes"
import { EXAMPLES } from "./examples"

// Builds the OpenAPI 3.1 document served at /v1/openapi.json from lib/openapi/routes.ts.
// The prose sections below are also shown on the dashboard API docs page.

export const AUTH_TEXT = [
  "Send your API key in the x-api-key header on every /v1 request. The key is on the API Settings page (or MCP_API_KEY in .env) and works on every route.",
  "The public API key works only on the routes marked \"Public key works\". Instead of sending it on every call you can exchange it for a 30-minute token with POST /v1/auth and send Authorization: Bearer <token>.",
]

export const ERROR_TEXT = [
  { status: 400, body: `{ "error": "invalid_input", "message": "name is required (1-200 characters)" }`, when: "Bad input on the newer routes. A body that is not JSON: { \"error\": \"invalid_json\", ... }." },
  { status: 401, body: `{ "error": "unauthorized", "message": "Send x-api-key or Authorization: Bearer <token>." }`, when: "No credentials. A wrong or expired key or token: { \"error\": \"invalid_token\", \"message\": \"The API key or token is invalid or expired.\" }." },
  { status: 403, body: `{ "error": "forbidden", "message": "The public API key only works on the documented public routes. Use the owner API key for this route." }`, when: "The public key or a /v1/auth token was used on a route that needs the API key." },
  { status: 404, body: `{ "error": "not_found", "message": "No route GET /v1/nope" }`, when: "Unknown route or id." },
  { status: 413, body: `{ "error": "payload_too_large", "message": "The request body is too large (5 MB at most)." }`, when: "Body over 5 MB." },
  { status: 429, body: `{ "error": "rate_limited", "message": "Too many requests. Try again in a minute." }`, when: "Over a rate limit. The Retry-After header says how many seconds to wait." },
  { status: 503, body: `{ "error": "not_ready", "message": "WhatsApp is not connected yet. Try again shortly." }`, when: "WhatsApp is starting or disconnected." },
]

export const LEGACY_ERROR_TEXT =
  "The original routes keep their older error bodies so existing integrations do not break: POST /v1/message, /v1/groups, /v1/groups/send, /v1/validate-number and the /v1/inbox actions answer bad input with { \"error\": \"<sentence>\" } and failures with { \"error\": \"<sentence>\", \"details\": \"...\" }. Key and rate-limit errors use the format above everywhere."

export const RATE_LIMIT_TEXT = [
  "Every request: 600 a minute per key or token (per IP when there is none).",
  "Routes that call a paid AI model: 20 a minute per key.",
  "POST /v1/auth: 10 a minute per IP and phone number.",
  "Failed credentials: 30 in 15 minutes per IP, then every request from that IP gets 429 until the window ends.",
  "Message sending has its own pacing: POST /v1/message is sent by the queue within the send limits, breaks and cooldowns in Settings.",
  "Limits are counted in this server's memory, so they reset when it restarts.",
]

const schemaOf = (f: Field): Record<string, unknown> => {
  const base: Record<string, unknown> =
    f.type === "file" ? { type: "string", format: "binary" }
    : f.type === "array" ? { type: "array", items: {} }
    : { type: f.type }
  if (f.description) base.description = f.description
  return base
}

const objectSchema = (fields: Field[]) => ({
  type: "object",
  properties: Object.fromEntries(fields.map((f) => [f.name, schemaOf(f)])),
  ...(fields.some((f) => f.required) ? { required: fields.filter((f) => f.required).map((f) => f.name) } : {}),
})

const errorResponse = (description: string) => ({ description, content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } })

const operation = (r: RouteDoc) => {
  const params = [
    ...[...r.path.matchAll(/:([A-Za-z_]+)/g)].map((m) => ({ name: m[1], in: "path", required: true, schema: { type: "string" } })),
    ...(r.query ?? []).map((f) => ({ name: f.name, in: "query", required: Boolean(f.required), schema: schemaOf(f), ...(f.description ? { description: f.description } : {}) })),
  ]
  const flags = [r.sends ? "Sends on WhatsApp or others can see it." : "", r.deletes ? "Cannot be undone." : "", r.costsAi ? "Calls a paid AI model (20 a minute)." : "", r.publicKey ? "Public route: the public API key works here." : ""].filter(Boolean)
  const ex = EXAMPLES[routeKey(r)]
  const json = (t: string) => { try { return JSON.parse(t) } catch { return t } }
  const responses: Record<string, unknown> = {}
  for (const x of ex?.responses ?? []) {
    responses[String(x.status)] = { description: x.when, ...(x.body ? { content: { "application/json": { example: json(x.body) } } } : {}) }
  }
  if (!ex?.responses.length) responses["200"] = { description: "OK", ...(r.example ? { content: { "application/json": { example: r.example } } } : {}) }
  if (r.scope) {
    responses["401"] = errorResponse("Missing or invalid credentials")
    if (!r.publicKey) responses["403"] = errorResponse("The public key does not work on this route")
    responses["429"] = errorResponse("Rate limited")
  }
  return {
    tags: [r.tag],
    summary: r.summary,
    ...(flags.length || r.notes ? { description: [...flags, r.notes ?? ""].filter(Boolean).join(" ") } : {}),
    operationId: `${r.method.toLowerCase()}${r.path.replace(/[^A-Za-z0-9]+(.)?/g, (_m, c: string | undefined) => (c ? c.toUpperCase() : ""))}`,
    ...(r.scope ? { security: [{ apiKey: [] }, { bearer: [] }], "x-scope": r.scope } : { security: [] }),
    ...(params.length ? { parameters: params } : {}),
    ...(r.body?.length
      ? { requestBody: { required: r.body.some((f) => f.required), content: { [r.bodyType === "multipart" ? "multipart/form-data" : "application/json"]: { schema: objectSchema(r.body), ...(ex?.request ? { example: json(ex.request) } : {}) } } } }
      : {}),
    responses,
  }
}

export const buildOpenApiSpec = (serverUrl?: string) => {
  const paths: Record<string, Record<string, unknown>> = {}
  for (const r of ROUTES) {
    const p = openApiPath(r.path)
    paths[p] = { ...(paths[p] ?? {}), [r.method.toLowerCase()]: operation(r) }
  }
  return {
    openapi: "3.1.0",
    info: {
      title: "Marketing AI API",
      version: "1.0.0",
      description: [
        "Authentication:", ...AUTH_TEXT.map((t) => `- ${t}`),
        "", "Rate limits:", ...RATE_LIMIT_TEXT.map((t) => `- ${t}`),
        "", "Errors: { error: <code>, message: <plain words> }.", LEGACY_ERROR_TEXT,
      ].join("\n"),
    },
    ...(serverUrl ? { servers: [{ url: serverUrl }] } : {}),
    tags: TAGS,
    components: {
      securitySchemes: {
        apiKey: { type: "apiKey", in: "header", name: "x-api-key", description: "API key (all routes) or public API key (public routes)." },
        bearer: { type: "http", scheme: "bearer", description: "Token from POST /v1/auth (public routes)" },
      },
      schemas: {
        Error: { type: "object", required: ["error"], properties: { error: { type: "string" }, message: { type: "string" } } },
      },
    },
    paths,
  }
}
