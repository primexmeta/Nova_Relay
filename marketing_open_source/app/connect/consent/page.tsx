import { redirect } from "next/navigation"
import { AlertTriangle, ShieldQuestion } from "lucide-react"
import { AuthShell } from "@/components/auth-shell"
import { getSession } from "@/lib/auth/owner"
import { MCP_SERVERS } from "@/lib/mcp-catalog"
import { oauthStatus } from "@/server/oauth/src/config"
import { loadConsentRequest } from "@/server/oauth/src/requests"
import { ConsentForm } from "./consent-form"

// OAuth consent for the MCP servers: /oauth/authorize sends the browser here with ?req=<id>. Outside the dashboard
// shell, owner only. The proxy adds frame-ancestors 'none' to this path.

export const dynamic = "force-dynamic"

const PROBLEMS: Record<string, string> = {
  not_found: "This sign-in request does not exist.",
  expired: "This sign-in request has expired (they last 10 minutes).",
  used: "This sign-in request was already answered.",
}

function Problem({ message }: { message: string }) {
  return (
    <AuthShell tagline="Connect an app to your MCP servers" title="Cannot continue" subtitle={message}>
      <p className="text-center text-sm text-muted-foreground">Start again from the app you were connecting.</p>
    </AuthShell>
  )
}

export default async function ConsentPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const sp = await searchParams
  const id = typeof sp.req === "string" ? sp.req : ""

  if (!(await getSession())) redirect(`/login?next=${encodeURIComponent(`/connect/consent?req=${id}`)}`)

  const status = oauthStatus()
  if (!status.enabled) return <Problem message={`OAuth sign-in is off. ${status.reason}`} />

  const loaded = await loadConsentRequest(id)
  if ("error" in loaded) return <Problem message={PROBLEMS[loaded.error] ?? PROBLEMS.not_found} />
  const r = loaded.data

  const serverTitle = r.server === "all" ? "All MCP servers" : MCP_SERVERS.find((s) => s.name === r.server)?.title ?? r.server ?? "MCP"
  const appName = r.client_name?.trim() || "An unnamed app"
  const showLogo = r.logo_uri?.startsWith("https://")

  return (
    <AuthShell tagline="Connect an app to your MCP servers" title="Allow access?">
      <div className="flex items-start gap-3 rounded-lg border border-border bg-secondary/50 p-3">
        {showLogo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={r.logo_uri!} alt="" width={40} height={40} referrerPolicy="no-referrer" className="h-10 w-10 shrink-0 rounded-md object-contain" />
        ) : (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
            <ShieldQuestion className="h-5 w-5" />
          </span>
        )}
        <div className="min-w-0 text-sm">
          <p className="font-semibold text-foreground break-words">
            {appName} <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">unverified</span>
          </p>
          {r.client_id_host && <p className="text-muted-foreground break-all">App identity from {r.client_id_host}</p>}
          <p className="text-muted-foreground">Will send you back to</p>
          <p className="font-medium text-foreground break-all">{r.redirect_host}</p>
        </div>
      </div>

      {r.localhost_only && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          This app only returns to this computer (localhost). Approve it only if you just started the sign-in yourself.
        </p>
      )}

      <div className="text-sm">
        <p className="text-muted-foreground">MCP server</p>
        <p className="font-medium text-foreground">{serverTitle}</p>
        <p className="text-xs text-muted-foreground break-all">{r.resource}</p>
      </div>

      <ConsentForm requestId={r.id} />
    </AuthShell>
  )
}
