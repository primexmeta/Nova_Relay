import { redirect } from "next/navigation"
import { AlertTriangle } from "lucide-react"
import { AppIcon, appKeyOf } from "@/components/brand/app-icon"
import { AuthShell } from "@/components/auth-shell"
import { getSession } from "@/lib/auth/owner"
import { oauthStatus } from "@/server/oauth/src/config"
import { loadConsentRequest } from "@/server/oauth/src/requests"
import { ConsentEditor } from "./consent-editor"

// The Allow page: /oauth/authorize sends the browser here with ?req=<id>. Outside the dashboard shell, owner only.
// The proxy adds frame-ancestors 'none' to this path. An app that is already connected opens with the tools it has,
// and Allow updates that connection instead of adding another.

export const dynamic = "force-dynamic"

const PROBLEMS: Record<string, string> = {
  not_found: "This sign-in request does not exist.",
  expired: "This sign-in request has expired (they last 10 minutes).",
  used: "This sign-in request was already answered.",
}

const TAGLINE = "Connect an AI app to Marketing AI"

function Problem({ message }: { message: string }) {
  return (
    <AuthShell tagline={TAGLINE} title="Cannot continue" subtitle={message}>
      <p className="text-center text-sm text-muted-foreground">Start again from the app you were connecting.</p>
    </AuthShell>
  )
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })

export default async function ConsentPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const sp = await searchParams
  const id = typeof sp.req === "string" ? sp.req : ""

  if (!(await getSession())) redirect(`/login?next=${encodeURIComponent(`/connect/consent?req=${id}`)}`)

  const status = oauthStatus()
  if (!status.enabled) return <Problem message={`OAuth sign-in is off. ${status.reason}`} />

  const loaded = await loadConsentRequest(id)
  if ("error" in loaded) return <Problem message={PROBLEMS[loaded.error] ?? PROBLEMS.not_found} />
  const r = loaded.data

  const appName = r.client_name?.trim() || "An unnamed app"
  const showLogo = r.logo_uri?.startsWith("https://")
  const existing = r.existing

  return (
    <AuthShell
      wide
      tagline={TAGLINE}
      title={existing ? `Update what ${appName} can use` : `Allow ${appName} to use Marketing AI?`}
      subtitle={
        existing
          ? `Already connected since ${day(existing.connected_at)} with ${existing.tools.length} ${existing.tools.length === 1 ? "tool" : "tools"}. Allow updates that connection.`
          : "Pick the tools it may use. Anything not ticked stays hidden from it."
      }
    >
      <div className="flex items-start gap-3 rounded-lg border border-border bg-secondary/50 p-3">
        {showLogo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={r.logo_uri!} alt="" width={40} height={40} referrerPolicy="no-referrer" className="h-10 w-10 shrink-0 rounded-md object-contain" />
        ) : (
          <AppIcon app={appKeyOf(r.client_name)} className="size-10" />
        )}
        <div className="min-w-0 text-sm">
          <p className="break-words font-semibold text-foreground">
            {appName} <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">unverified</span>
          </p>
          {r.client_id_host && <p className="break-all text-muted-foreground">App identity from {r.client_id_host}</p>}
          <p className="text-muted-foreground">
            Will send you back to{" "}
            <span className="inline-block break-all font-medium text-foreground">{r.redirect_host}</span>
          </p>
          <p className="text-muted-foreground">
            MCP URL{" "}
            <span className="inline-block break-all font-medium text-foreground">{r.resource}</span>
          </p>
        </div>
      </div>

      {r.localhost_only && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          This app only returns to this computer (localhost). Allow it only if you just started the sign-in yourself.
        </p>
      )}

      <ConsentEditor requestId={r.id} appName={appName} initial={existing ? existing.tools : null} />
    </AuthShell>
  )
}
