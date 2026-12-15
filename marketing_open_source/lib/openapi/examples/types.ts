// Request and response examples for the API docs page and /v1/openapi.json, one file per area.
// Keyed by "METHOD /path" exactly as in lib/openapi/routes.ts. tests/openapi/examples.test.ts checks every route has one.

export interface ExampleResponse {
  status: number
  /** when this answer comes back, in plain words */
  when: string
  /** JSON text, pretty printed with 2 spaces */
  body: string
}

export interface RouteExample {
  /** JSON body sent with the request (POST/PUT/PATCH with a JSON body) */
  request?: string
  /** query string used in the cURL example, without the leading ?, e.g. "limit=20&status=open" */
  query?: string
  /** values for :params in the cURL example, e.g. { id: "8f1c2a4e-..." } */
  params?: Record<string, string>
  /** first the success answer, then the errors this route can give (not the shared 401/429/500 ones) */
  responses: ExampleResponse[]
}

export type ExampleMap = Record<string, RouteExample>
