import { KeyRound, Sparkles } from "lucide-react"
import Link from "next/link"
import { ConnectPanel } from "@/components/mcp/connect-panel"
import { CopyBox } from "@/components/mcp/copy-box"
import { GROUPS, TOOL_NAMES } from "@/lib/mcp/catalogue"
import { ConnectionsTable } from "./connections-table"
import { LimitsForm } from "./limits-form"
import { ToolList } from "./tool-list"
import type { McpPageData } from "./actions"

function Section({ title, description, children, aside }: { title: string; description?: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border bg-card p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          {description ? <p className="mt-0.5 text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {aside}
      </div>
      {children}
    </section>
  )
}

/** The MCP page: one URL, connected apps with Edit and Revoke, daily limits, and every tool. */
export default function McpView({ data }: { data: McpPageData }) {
  return (
    <div className="w-full max-w-5xl space-y-5">
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-[#128C7E] via-[#25D366] to-[#128C7E] p-4">
        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/20 backdrop-blur-sm">
            <Sparkles className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-white">MCP</h1>
            <p className="text-sm text-white/80">
              One URL for Claude, Cursor and other AI apps. They sign in with OAuth, you tick the tools each may use, and daily limits cap what they change.
            </p>
          </div>
        </div>
      </div>

      {data.error ? (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {data.error}
        </p>
      ) : null}

      <Section title="Connect an app" description={`Every app uses the same URL. ${TOOL_NAMES.length} tools in ${GROUPS.length} groups; each app gets only the ones you tick.`}>
        <div className="grid min-w-0 gap-4">
          {!data.enabled ? (
            <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              OAuth sign-in is off, so no app can connect to MCP: {data.reason}
            </p>
          ) : null}
          <div className="grid min-w-0 gap-1.5">
            <p className="text-xs font-medium text-muted-foreground">MCP URL</p>
            <CopyBox label="MCP URL" value={data.mcpUrl} />
            <p className="text-xs text-muted-foreground">
              Set by <code>APP_PUBLIC_URL</code>. Use this address exactly: a sign-in made for it does not work on another address for the same app.
            </p>
          </div>
          <ol className="grid gap-1 text-sm text-muted-foreground sm:grid-cols-4 sm:gap-3">
            {["Add the URL in your AI app.", "The app opens the Allow page here.", "Tick the tools it may use.", "Review and press Allow."].map((s, i) => (
              <li key={s} className="flex gap-2">
                <span className="font-semibold text-primary">{i + 1}.</span>
                {s}
              </li>
            ))}
          </ol>
          <ConnectPanel url={data.mcpUrl} />
          <div className="flex items-start gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              MCP accepts only OAuth sign-ins. API keys are for the REST API (see the REST API key on the{" "}
              <Link href="/whatsapp-api/settings" className="text-[#128C7E] hover:underline">
                WhatsApp API settings
              </Link>{" "}
              page).
            </span>
          </div>
        </div>
      </Section>

      <Section
        title="Connected apps"
        description="Apps that signed in with OAuth. Edit changes the tools an app may use from its next call; Revoke signs it out at once. Every call is written to the MCP audit log."
      >
        <ConnectionsTable connections={data.connections} perAppLimit={data.limits.perApp} />
      </Section>

      <Section
        title="Daily limits"
        description="The most AI apps may change in a day. Reads are never limited. A change over the limit is refused and the app is told when it resets. The same create sent twice within 2 minutes is done once."
      >
        <LimitsForm limits={data.limits} used={{ changes: data.usage.changes, deletes: data.usage.deletes }} />
      </Section>

      <Section title="Tools" description="Everything an app can be allowed to use, by group. Tool names are what the app sees.">
        <ToolList />
      </Section>
    </div>
  )
}
