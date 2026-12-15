import { ROUTES, TAGS, openApiPath, type Field, type RouteDoc } from "./routes"

// Builds the OpenAPI 3.1 document served at /v1/openapi.json from lib/openapi/routes.ts.
// The prose sections below are also shown on the dashboard API docs page.

export const AUTH_TEXT = [
  "Send one of these on every /v1 request:",
  "x-api-key: <REST API key> (MCP_API_KEY in .env, or the generated key shown on the WhatsApp API settings page): every route, every scope.",
  "x-api-key: <public API key> (API Keys page), or Authorization: Bearer <token> from POST /v1/auth (30 minutes): only the routes marked public, with the read and write scopes.",
  "The dashboard signs its own requests with a 5-minute owner token. OAuth tokens are for the MCP servers (/mcp/...) only; /v1 refuses them, and /mcp refuses API keys and /v1/auth tokens.",
]

export const SCOPE_TEXT = [
  "read: look at anything.",
  "write: change things and send messages.",
  "admin: delete, block, leave, disconnect and change settings.",
]

export const ERROR_TEXT = [
  { status: 400, body: `{ "error": "invalid_input", "message": "name is required (1-200 characters)" }`, when: "Bad input on the newer routes. A body that is not JSON: { \"error\": \"invalid_json\", ... }." },
  { status: 401, body: `{ "error": "unauthorized", "message": "Send x-api-key or Authorization: Bearer <token>." }`, when: "No credentials. A wrong or expired key or token: { \"error\": \"invalid_token\", \"message\": \"The API key or token is invalid or expired.\" }." },
  { status: 403, body: `{ "error": "insufficient_scope", "message": "This needs the \\"admin\\" scope." }`, when: "Missing scope. The public key outside its routes: { \"error\": \"forbidden\", ... }." },
  { status: 404, body: `{ "error": "not_found", "message": "No route GET /v1/nope" }`, when: "Unknown route or id." },
  { status: 413, body: `{ "error": "payload_too_large", "message": "The request body is too large (5 MB at most)." }`, when: "Body over 5 MB." },
  { status: 429, body: `{ "error": "rate_limited", "message": "Too many requests. Try again in a minute." }`, when: "Over a rate limit. The Retry-After header says how many seconds to wait." },
  { status: 503, body: `{ "error": "not_ready", "message": "WhatsApp is not connected yet. Try again shortly." }`, when: "WhatsApp is starting or disconnected." },
]

export const LEGACY_ERROR_TEXT =
  "The original routes keep their older error bodies so existing integrations do not break: POST /v1/message, /v1/groups, /v1/groups/send, /v1/validate-number and the /v1/inbox actions answer bad input with { \"error\": \"<sentence>\" } and failures with { \"error\": \"<sentence>\", \"details\": \"...\" }. Credential, scope and rate-limit errors use the format above everywhere."

export const RATE_LIMIT_TEXT = [
  "Every /v1 and /mcp request: 600 a minute per credential (per IP when there is none).",
  "Routes that call a paid AI model: 20 a minute per credential.",
  "POST /v1/auth: 10 a minute per IP and phone number.",
  "Failed credentials: 30 in 15 minutes per IP, then every request from that IP gets 429 until the window ends.",
  "Message sending has its own pacing: POST /v1/message is sent by the queue within the API limits, breaks and cooldowns in Settings; MCP sends that go out at once share 20 a minute.",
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
  const responses: Record<string, unknown> = {
    "200": { description: "OK", ...(r.example ? { content: { "application/json": { example: r.example } } } : {}) },
  }
  if (r.scope) {
    responses["401"] = errorResponse("Missing or invalid credentials")
    responses["403"] = errorResponse(`Needs the ${r.scope} scope`)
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
      ? { requestBody: { required: r.body.some((f) => f.required), content: { [r.bodyType === "multipart" ? "multipart/form-data" : "application/json"]: { schema: objectSchema(r.body) } } } }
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
        "", "Scopes:", ...SCOPE_TEXT.map((t) => `- ${t}`),
        "", "Rate limits:", ...RATE_LIMIT_TEXT.map((t) => `- ${t}`),
        "", "Errors: { error: <code>, message: <plain words> }.", LEGACY_ERROR_TEXT,
      ].join("\n"),
    },
    ...(serverUrl ? { servers: [{ url: serverUrl }] } : {}),
    tags: TAGS,
    components: {
      securitySchemes: {
        apiKey: { type: "apiKey", in: "header", name: "x-api-key", description: "REST API key (all routes) or public API key (public routes). Not accepted on /mcp." },
        bearer: { type: "http", scheme: "bearer", description: "Token from POST /v1/auth (public routes) or the dashboard's owner token" },
      },
      schemas: {
        Error: { type: "object", required: ["error"], properties: { error: { type: "string" }, message: { type: "string" } } },
      },
    },
    paths,
  }
}
