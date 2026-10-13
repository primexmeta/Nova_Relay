import { headers } from "next/headers"
import { CheckCircle2, Settings, XCircle } from "lucide-react"
import { requireUser } from "@/lib/require-user"
import { InstagramPageHeader } from "@/components/instagram-page-header"

export const dynamic = "force-dynamic"

// Setup checklist for the Instagram integration: which server variables are set (never their
// values) and the URLs to paste into the Meta app.

const ENV_VARS = [
  { name: "INSTAGRAM_APP_ID", purpose: "Meta app → Instagram → API setup with Instagram login" },
  { name: "INSTAGRAM_APP_SECRET", purpose: "Same screen; also verifies webhook signatures" },
  { name: "META_WEBHOOK_VERIFY_TOKEN", purpose: "Any random string; paste the same value in the webhook setup" },
  { name: "TOKEN_ENCRYPTION_KEY", purpose: "32 random bytes, base64 — encrypts stored access tokens" },
  { name: "APP_URL", purpose: "Public URL of this app (falls back to the current host)" },
  { name: "CRON_SECRET", purpose: "Protects the nightly token-refresh and queue jobs" },
]

export default async function InstagramSettingsPage() {
  await requireUser()
  const h = await headers()
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")
  const base = (process.env.APP_URL || `${proto}://${host}`).replace(/\/$/, "")

  const urls = [
    { label: "OAuth redirect URI", value: `${base}/api/instagram/callback` },
    { label: "Webhook callback URL", value: `${base}/api/instagram/webhook` },
    { label: "Deauthorize callback URL", value: `${base}/api/instagram/deauthorize` },
    { label: "Data deletion request URL", value: `${base}/api/instagram/data-deletion` },
  ]

  return (
    <div className="w-full space-y-5">
      <InstagramPageHeader icon={Settings} title="Instagram Settings" description="Server configuration and Meta app setup" />

      <section className="bg-white rounded-xl border border-border/60 overflow-hidden">
        <div className="px-4 py-3 border-b border-border/60">
          <h2 className="text-sm font-semibold text-foreground">Server configuration</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Set these in .env (or your hosting provider) and restart the app</p>
        </div>
        <ul className="divide-y divide-border/60">
          {ENV_VARS.map((v) => {
            const set = Boolean(process.env[v.name])
            return (
              <li key={v.name} className="flex items-center gap-3 px-4 py-3">
                {set ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="h-4 w-4 text-rose-600 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-mono text-foreground">{v.name}</p>
                  <p className="text-xs text-muted-foreground">{v.purpose}</p>
                </div>
                <span className={`ml-auto text-xs font-medium ${set ? "text-emerald-700" : "text-rose-700"}`}>
                  {set ? "Set" : "Missing"}
                </span>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="bg-white rounded-xl border border-border/60 overflow-hidden">
        <div className="px-4 py-3 border-b border-border/60">
          <h2 className="text-sm font-semibold text-foreground">Meta app URLs</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Paste these into your Meta app. Webhook fields to subscribe: comments, live_comments, messages, messaging_postbacks
          </p>
        </div>
        <ul className="divide-y divide-border/60">
          {urls.map((u) => (
            <li key={u.label} className="px-4 py-3">
              <p className="text-xs font-medium text-muted-foreground">{u.label}</p>
              <code className="mt-1 block select-all break-all rounded-md bg-muted/50 px-3 py-2 text-xs text-foreground">
                {u.value}
              </code>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
