import Link from "next/link"
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, Bot, CalendarCheck, CheckCheck, CircleAlert, Contact, FileText, Inbox, LifeBuoy,
  MessageCircleReply, MessagesSquare, Plus, QrCode, Send, Sparkles, Target, Users, Zap, type LucideIcon,
} from "lucide-react"
import { requireOwner } from "@/lib/auth/owner"
import { getUser } from "@/lib/auth.actions"
import { getSetupState } from "@/lib/onboarding"
import { BUCKET_SECONDS, WINDOW_DAYS, getOverview } from "@/lib/overview"
import { LocalTime } from "@/components/local-time"
import { BusyHoursChart, MessagesChart } from "@/components/overview/activity-charts"

export const dynamic = "force-dynamic"

const fmt = (n: number) => n.toLocaleString("en-US")
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)

/** "+12%" / "−8%" against the 30 days before, or nothing when there is nothing to compare with. */
function Delta({ now, before }: { now: number; before: number }) {
  if (!before) return now ? <span className="text-xs text-muted-foreground">new this month</span> : null
  const change = Math.round(((now - before) / before) * 100)
  const up = change >= 0
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-medium ${up ? "text-[#128C7E] dark:text-[#25D366]" : "text-muted-foreground"}`}>
      <Icon className="h-3.5 w-3.5" />{up ? "+" : "−"}{Math.abs(change)}% <span className="font-normal text-muted-foreground">vs previous {WINDOW_DAYS} days</span>
    </span>
  )
}

function Stat({ icon: Icon, label, value, children, href }: { icon: LucideIcon; label: string; value: string; children?: React.ReactNode; href?: string }) {
  const body = (
    <div className="h-full rounded-xl border border-border bg-card p-5 transition-colors hover:border-[#128C7E]/40">
      <div className="mb-2 flex items-center gap-2 text-muted-foreground">
        <Icon className="h-4 w-4" />
        <span className="text-xs font-semibold uppercase tracking-wide">{label}</span>
      </div>
      <p className="text-3xl font-bold tabular-nums text-foreground">{value}</p>
      <div className="mt-1.5 min-h-[18px]">{children}</div>
    </div>
  )
  return href ? <Link href={href} className="block">{body}</Link> : body
}

function Panel({ title, subtitle, action, children, className = "" }: { title: string; subtitle?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-border bg-card p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-foreground">{title}</h2>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

/** One rate as a thin meter with its label and value (text stays in text colours; the bar carries the colour). */
function Meter({ label, part, whole, tone }: { label: string; part: number; whole: number; tone: string }) {
  const p = pct(part, whole)
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-semibold tabular-nums">{p}% <span className="text-xs font-normal text-muted-foreground">({fmt(part)})</span></span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full" style={{ width: `${p}%`, background: tone }} />
      </div>
    </div>
  )
}

const STATUS_STYLE: Record<string, string> = {
  active: "bg-[#25D366]/15 text-[#075E54] dark:text-[#25D366]",
  scheduled: "bg-[#4395F9]/15 text-[#1D5FD6] dark:text-[#4395F9]",
  completed: "bg-muted text-muted-foreground",
  paused: "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300",
  inactive: "bg-muted text-muted-foreground",
}

export default async function OverviewPage() {
  const owner = await requireOwner()
  const [o, user, setup] = await Promise.all([getOverview(), getUser(), getSetupState(owner.id)])

  const now = new Date(o.generatedAt).getTime()
  const cut = (now - WINDOW_DAYS * 86400_000) / 1000 / BUCKET_SECONDS
  let msgNow = 0, msgBefore = 0, inNow = 0, outNow = 0
  for (const b of o.buckets) {
    if (b.b >= cut) { msgNow += b.n; if (b.dir === "in") inNow += b.n; else outNow += b.n } else msgBefore += b.n
  }
  const t = o.campaigns.totals
  const firstName = (user?.full_name || user?.email || "").split(/[\s@]/)[0]

  return (
    <div className="w-full space-y-5">
      {/* Header */}
      <div className="relative overflow-hidden rounded-xl nova-hero p-5">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_40%,rgba(255,255,255,0.15),transparent_70%)]" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold text-white">Welcome back{firstName ? `, ${firstName}` : ""}</h1>
            <p className="mt-0.5 text-sm text-white/80">Your WhatsApp in the last {WINDOW_DAYS} days.</p>
            <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
              <span className={`h-2 w-2 rounded-full ${setup.whatsappReady ? "bg-[#25D366]" : "bg-amber-300"}`} />
              {setup.whatsappReady ? `Connected${setup.phone ? ` · +${setup.phone.replace(/^\+/, "")}` : ""}` : "WhatsApp is not linked"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!setup.whatsappReady && (
              <Link href="/whatsapp/connect" className="inline-flex items-center gap-2 rounded-lg bg-white px-3.5 py-2 text-sm font-semibold text-[#075E54] shadow-sm hover:bg-white/90">
                <QrCode className="h-4 w-4" />Link WhatsApp
              </Link>
            )}
            <Link href="/whatsapp/campaigns" className="inline-flex items-center gap-2 rounded-lg bg-white/15 px-3.5 py-2 text-sm font-semibold text-white backdrop-blur-sm hover:bg-white/25">
              <Plus className="h-4 w-4" />New campaign
            </Link>
            <Link href="/whatsapp/inbox" className="inline-flex items-center gap-2 rounded-lg bg-white/15 px-3.5 py-2 text-sm font-semibold text-white backdrop-blur-sm hover:bg-white/25">
              <Inbox className="h-4 w-4" />Open inbox
            </Link>
          </div>
        </div>
      </div>

      {/* Key numbers */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat icon={MessagesSquare} label="Messages" value={fmt(msgNow)} href="/whatsapp/inbox">
          <Delta now={msgNow} before={msgBefore} />
          {msgNow > 0 && <p className="text-xs text-muted-foreground">{fmt(inNow)} received · {fmt(outNow)} sent</p>}
        </Stat>
        <Stat icon={Users} label="Active chats" value={fmt(o.activeChats.now)} href="/whatsapp/inbox">
          <span className="text-xs text-muted-foreground">of {fmt(o.chats.total)} chats{o.chats.groups ? ` · ${fmt(o.chats.groups)} group${o.chats.groups === 1 ? "" : "s"}` : ""}</span>
        </Stat>
        <Stat icon={MessageCircleReply} label="Waiting for you" value={fmt(o.waiting.count)} href="/whatsapp/inbox">
          <span className="text-xs text-muted-foreground">{`they wrote last, past 30 days${o.chats.unread ? ` · ${fmt(o.chats.unread)} unread` : ""}`}</span>
        </Stat>
        <Stat icon={Contact} label="Contacts" value={fmt(o.contacts.total)} href="/whatsapp/contact">
          <span className="text-xs text-muted-foreground">
            {o.contacts.newThisWeek ? <span className="font-medium text-[#128C7E] dark:text-[#25D366]">+{fmt(o.contacts.newThisWeek)} this week</span> : "none new this week"}
            {` · ${fmt(o.contacts.audiences)} audience${o.contacts.audiences === 1 ? "" : "s"}`}
          </span>
        </Stat>
      </div>

      {/* Activity */}
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Messages per day" subtitle={`Received and sent, last ${WINDOW_DAYS} days`} className="xl:col-span-2">
          <MessagesChart buckets={o.buckets} generatedAt={o.generatedAt} />
        </Panel>
        <Panel title="Busiest hours" subtitle="All messages by hour of day">
          <BusyHoursChart buckets={o.buckets} generatedAt={o.generatedAt} />
        </Panel>
      </div>

      {/* Campaigns + waiting */}
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          title="Campaigns"
          subtitle={o.campaigns.total ? `${fmt(o.campaigns.total)} campaigns · ${fmt(o.campaigns.running)} running · ${fmt(o.templates)} templates` : "Send a template to an audience"}
          action={<Link href="/whatsapp/campaigns" className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">All campaigns <ArrowRight className="h-3.5 w-3.5" /></Link>}
          className="xl:col-span-2"
        >
          {o.campaigns.total === 0 ? (
            <EmptyState icon={Send} text="No campaigns yet. Write a template, pick an audience and send it, paced to stay safe." href="/whatsapp/campaigns" cta="Create a campaign" />
          ) : (
            <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
              <div className="space-y-4">
                <div>
                  <p className="text-3xl font-bold tabular-nums">{fmt(t.sent)}</p>
                  <p className="text-xs text-muted-foreground">messages sent by campaigns{t.pending ? ` · ${fmt(t.pending)} queued` : ""}</p>
                </div>
                <Meter label="Delivered" part={t.delivered} whole={t.sent} tone="var(--viz-out)" />
                <Meter label="Read" part={t.read} whole={t.sent} tone="var(--viz-in)" />
                {t.failed > 0 && (
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><CircleAlert className="h-3.5 w-3.5 text-destructive" />{fmt(t.failed)} failed ({pct(t.failed, t.sent + t.failed)}%)</p>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr className="border-b border-border">
                      <th className="py-2 pr-3 text-left font-medium">Campaign</th>
                      <th className="px-2 py-2 text-center font-medium">Sent</th>
                      <th className="px-2 py-2 text-center font-medium">Delivered</th>
                      <th className="px-2 py-2 text-center font-medium">Read</th>
                      <th className="px-2 py-2 text-center font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {o.campaigns.recent.map((c) => (
                      <tr key={c.id} className="border-b border-border/60 last:border-0">
                        <td className="py-2.5 pr-3">
                          <p className="max-w-[220px] truncate font-medium">{c.name}</p>
                          <p className="text-xs text-muted-foreground"><LocalTime iso={c.createdAt} /></p>
                        </td>
                        <td className="px-2 py-2.5 text-center tabular-nums">{fmt(c.stats.sent)}<span className="text-xs text-muted-foreground">/{fmt(c.stats.total)}</span></td>
                        <td className="px-2 py-2.5 text-center tabular-nums">{pct(c.stats.delivered, c.stats.sent)}%</td>
                        <td className="px-2 py-2.5 text-center tabular-nums">{pct(c.stats.read, c.stats.sent)}%</td>
                        <td className="px-2 py-2.5 text-center">
                          <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS_STYLE[c.status] ?? STATUS_STYLE.inactive}`}>{c.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Panel>

        <Panel
          title="Waiting for your reply"
          subtitle="They wrote last"
          action={<Link href="/whatsapp/inbox" className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">Inbox <ArrowRight className="h-3.5 w-3.5" /></Link>}
        >
          {o.waiting.top.length === 0 ? (
            <EmptyState icon={CheckCheck} text="All caught up. Nobody is waiting for an answer." />
          ) : (
            <ul className="-mx-2 space-y-0.5">
              {o.waiting.top.map((c) => (
                <li key={c.id}>
                  <Link href="/whatsapp/inbox" className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted/60">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#25D366]/15 text-xs font-semibold text-[#075E54] dark:text-[#25D366]">
                      {c.name.replace(/[^\p{L}\p{N} ]/gu, "").split(" ").filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "?"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-medium">{c.name}</span>
                        {c.at && <span className="shrink-0 text-[11px] text-muted-foreground"><LocalTime iso={c.at} /></span>}
                      </span>
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs text-muted-foreground">{c.preview ?? "Message"}</span>
                        {c.unread > 0 && <span className="shrink-0 rounded-full bg-[#25D366] px-1.5 text-[10px] font-bold text-white">{c.unread}</span>}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {o.waiting.count > o.waiting.top.length && <p className="mt-2 text-xs text-muted-foreground">and {fmt(o.waiting.count - o.waiting.top.length)} more</p>}
        </Panel>
      </div>

      {/* Automations, AI and what they collected */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-7">
        <MiniStat icon={Zap} label="Automations on" value={`${o.automations.on}/${o.automations.total}`} href="/whatsapp/automation" />
        <MiniStat icon={Sparkles} label="AI replies (30d)" value={fmt(o.automations.aiReplies)} href="/logs/ai" note={setup.aiConfigured ? undefined : "AI not set up"} />
        <MiniStat icon={Bot} label="Auto-replies (30d)" value={fmt(o.automations.autoReplies)} href="/whatsapp/automation" />
        <MiniStat icon={FileText} label="AI cost (30d)" value={`$${o.automations.aiCostUsd.toFixed(o.automations.aiCostUsd < 10 ? 2 : 0)}`} href="/logs/ai" />
        <MiniStat icon={Target} label="New leads" value={fmt(o.pipeline.newLeads)} href="/whatsapp/automation" note={o.pipeline.leads ? `${fmt(o.pipeline.leads)} total` : undefined} />
        <MiniStat icon={CalendarCheck} label="Bookings to confirm" value={fmt(o.pipeline.pendingBookings)} href="/whatsapp/automation" />
        <MiniStat icon={LifeBuoy} label="Open tickets" value={fmt(o.pipeline.openTickets)} href="/whatsapp/automation" />
      </div>
    </div>
  )
}

function MiniStat({ icon: Icon, label, value, href, note }: { icon: LucideIcon; label: string; value: string; href: string; note?: string }) {
  return (
    <Link href={href} className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-[#128C7E]/40">
      <Icon className="mb-2 h-4 w-4 text-[#128C7E] dark:text-[#25D366]" />
      <p className="text-xl font-bold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
      {note && <p className="mt-0.5 text-[11px] text-muted-foreground">{note}</p>}
    </Link>
  )
}

function EmptyState({ icon: Icon, text, href, cta }: { icon: LucideIcon; text: string; href?: string; cta?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border px-4 py-8 text-center">
      <Icon className="h-6 w-6 text-muted-foreground" />
      <p className="max-w-sm text-sm text-muted-foreground">{text}</p>
      {href && cta && <Link href={href} className="inline-flex items-center gap-1.5 rounded-lg bg-[#128C7E] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[#075E54]">{cta}<ArrowRight className="h-3.5 w-3.5" /></Link>}
    </div>
  )
}
