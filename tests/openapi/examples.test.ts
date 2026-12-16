import { describe, expect, test } from "vitest"
import { ROUTES, routeKey } from "../../lib/openapi/routes"
import { EXAMPLES } from "../../lib/openapi/examples"

// The API docs page shows a request and responses for every route; this keeps the examples complete and valid.
describe("API examples", () => {
  const keys = new Set(ROUTES.map(routeKey))

  test("every route has a success example", () => {
    const missing = ROUTES.filter((r) => !EXAMPLES[routeKey(r)]?.responses?.length).map(routeKey)
    expect(missing).toEqual([])
    for (const r of ROUTES) expect(EXAMPLES[routeKey(r)].responses[0].status, routeKey(r)).toBeLessThan(300)
  })

  test("no example for a route that does not exist", () => {
    expect(Object.keys(EXAMPLES).filter((k) => !keys.has(k))).toEqual([])
  })

  test("bodies are valid JSON", () => {
    for (const [k, ex] of Object.entries(EXAMPLES)) {
      if (ex.request) expect(() => JSON.parse(ex.request!), `${k} request`).not.toThrow()
      // the QR route is a text/event-stream, not JSON
      if (k === "GET /v1/qr/stream") continue
      for (const x of ex.responses) if (x.body) expect(() => JSON.parse(x.body), `${k} ${x.status}`).not.toThrow()
    }
  })

  test("JSON routes with a body have a request example", () => {
    const missing = ROUTES.filter((r) => r.body?.some((f) => f.required) && r.bodyType !== "multipart" && !EXAMPLES[routeKey(r)]?.request).map(routeKey)
    expect(missing).toEqual([])
  })
})
