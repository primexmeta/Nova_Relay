import { ROUTES, TAGS } from "@/lib/openapi/routes"
import { EXAMPLES } from "@/lib/openapi/examples"
import { AUTH_TEXT, ERROR_TEXT, LEGACY_ERROR_TEXT, RATE_LIMIT_TEXT } from "@/lib/openapi/spec"
import { ApiDocs } from "./api-docs"

// Built from lib/openapi/routes.ts and lib/openapi/examples, the same data /v1/openapi.json is made from.

export const dynamic = "force-dynamic"

export default function WhatsAppApiDocsPage() {
  const base = (process.env.APP_PUBLIC_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "")
  return (
    <ApiDocs
      base={base}
      tags={TAGS}
      routes={ROUTES}
      examples={EXAMPLES}
      authText={AUTH_TEXT}
      rateLimitText={RATE_LIMIT_TEXT}
      errors={ERROR_TEXT}
      legacyErrorText={LEGACY_ERROR_TEXT}
    />
  )
}
