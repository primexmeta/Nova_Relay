import {
  canManageInstagramConnections,
  getInstagramConnections,
} from "@/lib/instagram/automations.action"
import { InstagramPageHeader } from "@/components/instagram-page-header"
import { InstagramDisconnectButton } from "@/components/instagram-connect-client"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { AlertCircle, CheckCircle2, Instagram, Link2, MessageCircle, ShieldCheck, Zap } from "lucide-react"

export const dynamic = "force-dynamic"

const ERRORS: Record<string, string> = {
  denied: "You cancelled the Instagram permission screen.",
  state: "The sign-in link expired. Try connecting again.",
  forbidden: "Only admins can connect Instagram accounts.",
  code: "Instagram didn't return an authorization code. Try again.",
  connect_failed:
    "Instagram refused the connection. Make sure it's a Business or Creator account and that you granted every permission.",
  not_configured: "Instagram isn't configured yet. Set INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET on the server.",
}

const STATUS_BADGE: Record<string, { label: string; variant: "success" | "warning" | "destructive" | "secondary" }> = {
  active: { label: "Connected", variant: "success" },
  expired: { label: "Expired — reconnect", variant: "warning" },
  error: { label: "Error — reconnect", variant: "destructive" },
  revoked: { label: "Disconnected", variant: "secondary" },
}

function daysLeft(iso: string | null) {
  if (!iso) return null
  return Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 86_400_000))
}

export default async function InstagramConnectPage({
  searchParams,
}: {
  searchParams: Promise<{ connected?: string; error?: string }>
}) {
  const { connected, error } = await searchParams
  const [connections, canManage] = await Promise.all([getInstagramConnections(), canManageInstagramConnections()])

  return (
    <div className="w-full space-y-5">
      <InstagramPageHeader
        icon={Link2}
        title="Connect Instagram"
        description="Link a Business or Creator account to run comment and DM automations"
        action={
          canManage ? (
            <a href="/api/instagram/connect">
              <Button size="sm" className="gap-2 font-medium bg-white text-pink-700 hover:bg-white/90 shadow-sm">
                <Instagram className="h-4 w-4" />
                {connections.length ? "Connect another account" : "Connect Instagram"}
              </Button>
            </a>
          ) : null
        }
      />

      {connected && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          Instagram connected. Comments and DMs on this account can now trigger automations.
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {ERRORS[error] ?? "Something went wrong connecting Instagram."}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="lg:col-span-2 bg-white rounded-xl border border-border/60 overflow-hidden">
          <div className="px-4 py-3 border-b border-border/60">
            <h2 className="text-sm font-semibold text-foreground">Connected accounts</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Tokens are stored encrypted and renewed automatically</p>
          </div>

          {connections.length === 0 ? (
            <div className="p-10 text-center">
              <div className="h-14 w-14 rounded-full bg-pink-500/10 flex items-center justify-center mb-4 mx-auto">
                <Instagram className="h-7 w-7 text-pink-600" />
              </div>
              <h3 className="text-base font-semibold text-foreground mb-1">No account connected</h3>
              <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                {canManage
                  ? "Connect your Instagram Business or Creator account to start automating replies."
                  : "Ask an admin to connect the company's Instagram account."}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border/60">
              {connections.map((c) => {
                const badge = STATUS_BADGE[c.status] ?? STATUS_BADGE.error
                const days = c.status === "active" ? daysLeft(c.token_expires_at) : null
                return (
                  <li key={c.id} className="flex items-center gap-4 px-4 py-3">
                    {c.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.avatar_url} alt="" className="h-10 w-10 rounded-full object-cover" />
                    ) : (
                      <div className="h-10 w-10 rounded-full bg-pink-500/10 flex items-center justify-center">
                        <Instagram className="h-5 w-5 text-pink-600" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">
                        @{c.username ?? c.external_account_id}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {c.display_name ?? "Instagram account"}
                        {days !== null && ` · token renews automatically (${days} days left)`}
                      </p>
                    </div>
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                    {canManage &&
                      (c.status === "active" ? (
                        <InstagramDisconnectButton connectionId={c.id} username={c.username} />
                      ) : (
                        <a href="/api/instagram/connect">
                          <Button size="sm" variant="outline">Reconnect</Button>
                        </a>
                      ))}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <aside className="space-y-3">
          {[
            {
              icon: MessageCircle,
              title: "Comment → DM",
              desc: "Send a DM automatically when someone comments a keyword on your post or reel.",
            },
            {
              icon: Zap,
              title: "Instant replies",
              desc: "Answer DMs, story replies and mentions within seconds, 24/7.",
            },
            {
              icon: ShieldCheck,
              title: "Official API",
              desc: "Uses Instagram's official API with Instagram Login — no password is ever shared.",
            },
          ].map((f) => (
            <div key={f.title} className="bg-white rounded-xl border border-border/60 p-4">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-pink-500/10 flex items-center justify-center shrink-0">
                  <f.icon className="h-4 w-4 text-pink-600" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">{f.title}</h3>
                  <p className="text-xs text-muted-foreground">{f.desc}</p>
                </div>
              </div>
            </div>
          ))}
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-1">
            <p className="font-semibold">Requirements</p>
            <p>• Instagram Business or Creator account (not personal)</p>
            <p>• Allow access to messages in Instagram → Settings → Messages and story replies → Connected tools</p>
          </div>
        </aside>
      </div>
    </div>
  )
}
