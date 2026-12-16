import { redirect } from "next/navigation"
import Image from "next/image"
import { AlertTriangle, ArrowLeftRight, BadgeCheck, CornerDownLeft, Link2 } from "lucide-react"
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

const TAGLINE = "Connect an AI app to Nova Relay"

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
      title={existing ? `Update what ${appName} can use` : `Allow ${appName} to use Nova Relay?`}
      subtitle={
        existing
          ? `Already connected since ${day(existing.connected_at)} with ${existing.tools.length} ${existing.tools.length === 1 ? "tool" : "tools"}. Allow updates that connection.`
          : "Choose what it may do. Anything you leave out stays hidden from it."
      }
    >
      <div className="rounded-xl border border-border bg-secondary/40 p-4">
        <div className="flex items-center justify-center gap-3">
          <div className="flex size-14 items-center justify-center rounded-2xl border border-border bg-card shadow-sm">
            {showLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={r.logo_uri!} alt="" width={36} height={36} referrerPolicy="no-referrer" className="size-9 rounded-md object-contain" />
            ) : (
              <AppIcon app={appKeyOf(r.client_name)} className="size-9" />
            )}
          </div>
          <div className="flex items-center gap-1 text-muted-foreground" aria-hidden>
            <span className="h-px w-6 border-t border-dashed border-muted-foreground/50 sm:w-10" />
            <span className="flex size-7 items-center justify-center rounded-full border border-border bg-card">
              <ArrowLeftRight className="size-3.5" />
            </span>
            <span className="h-px w-6 border-t border-dashed border-muted-foreground/50 sm:w-10" />
          </div>
          <div className="flex size-14 items-center justify-center rounded-2xl border border-border bg-card shadow-sm">
            <Image src="/logo.svg" alt="Nova Relay" width={36} height={36} className="size-9" />
          </div>
        </div>
        <p className="mt-3 flex flex-wrap items-center justify-center gap-2 text-center text-sm font-semibold text-foreground">
          <span className="break-words">{appName}</span>
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
            unverified
          </span>
          {existing && (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">connected</span>
          )}
        </p>
        <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
          <div className="flex min-w-0 items-start gap-2 rounded-lg bg-card px-3 py-2">
            <CornerDownLeft className="mt-px size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0">
              <dt className="text-muted-foreground">Sends you back to</dt>
              <dd className="break-all font-medium text-foreground">{r.redirect_host}</dd>
            </div>
          </div>
          <div className="flex min-w-0 items-start gap-2 rounded-lg bg-card px-3 py-2">
            <Link2 className="mt-px size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0">
              <dt className="text-muted-foreground">MCP URL</dt>
              <dd className="break-all font-medium text-foreground">{r.resource}</dd>
            </div>
          </div>
          {r.client_id_host && (
            <div className="flex min-w-0 items-start gap-2 rounded-lg bg-card px-3 py-2 sm:col-span-2">
              <BadgeCheck className="mt-px size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0">
                <dt className="text-muted-foreground">App identity from</dt>
                <dd className="break-all font-medium text-foreground">{r.client_id_host}</dd>
              </div>
            </div>
          )}
        </dl>
      </div>

      {r.localhost_only && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          This app only returns to this computer (localhost). Allow it only if you just started the sign-in yourself.
        </p>
      )}

      <ConsentEditor requestId={r.id} appName={appName} initial={existing ? existing.tools : null} />
    </AuthShell>
  )
}
