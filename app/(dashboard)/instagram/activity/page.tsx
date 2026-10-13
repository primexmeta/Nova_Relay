import Link from "next/link"
import { Activity, CheckCircle2, Clock, MinusCircle, XCircle } from "lucide-react"
import { getInstagramAutomation, getInstagramRuns, type InstagramRun } from "@/lib/instagram/automations.action"
import { TRIGGER_LABELS, type TriggerType } from "@/lib/instagram/flow"
import { InstagramPageHeader } from "@/components/instagram-page-header"
import { Badge } from "@/components/ui/badge"

export const dynamic = "force-dynamic"

const STATUS: Record<InstagramRun["status"], { label: string; variant: "success" | "destructive" | "secondary" | "info" | "warning"; icon: typeof Clock }> = {
  completed: { label: "Completed", variant: "success", icon: CheckCircle2 },
  failed: { label: "Failed", variant: "destructive", icon: XCircle },
  skipped: { label: "Skipped", variant: "secondary", icon: MinusCircle },
  waiting: { label: "Waiting for tap", variant: "info", icon: Clock },
  running: { label: "Running", variant: "warning", icon: Clock },
}

const STEP_LABELS: Record<string, string> = {
  reply_comment: "Replied publicly",
  send_message: "Sent DM",
  check_follow: "Checked follow",
  option_selected: "Tapped",
}

function describeStep(step: InstagramRun["steps"][number]): string {
  const out = step.output ?? {}
  if (step.status === "failed") return step.error ?? "Failed"
  if (step.step_type === "check_follow") return out.follows ? "Follows you" : "Not following"
  if (step.step_type === "option_selected") return `“${String(out.title ?? "")}”`
  if (typeof out.text === "string") return out.text
  return ""
}

export default async function InstagramActivityPage({ searchParams }: { searchParams: Promise<{ automation?: string }> }) {
  const { automation: automationId } = await searchParams
  const [runs, automation] = await Promise.all([
    getInstagramRuns({ automationId, limit: 100 }),
    automationId ? getInstagramAutomation(automationId) : Promise.resolve(null),
  ])

  return (
    <div className="w-full space-y-5">
      <InstagramPageHeader
        icon={Activity}
        title="Activity"
        description={automation ? `What “${automation.name}” did` : "Every comment and DM your automations answered"}
      />

      {automation && (
        <Link href="/instagram/activity" className="text-xs text-pink-700 hover:underline">
          ← Show all automations
        </Link>
      )}

      {runs.length === 0 ? (
        <div className="bg-white rounded-xl border border-border/60 p-12 text-center">
          <div className="h-14 w-14 rounded-full bg-pink-500/10 flex items-center justify-center mb-4 mx-auto">
            <Activity className="h-7 w-7 text-pink-600" />
          </div>
          <h3 className="text-base font-semibold text-foreground mb-1">Nothing yet</h3>
          <p className="text-sm text-muted-foreground max-w-sm mx-auto">
            When someone comments or DMs and an active automation matches, it shows up here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {runs.map((run) => {
            const status = STATUS[run.status]
            const who = run.contact?.username ? `@${run.contact.username}` : (run.contact?.display_name ?? "Someone")
            const trigger = run.context.eventType ? TRIGGER_LABELS[run.context.eventType as TriggerType] : undefined
            return (
              <div key={run.id} className="bg-white rounded-xl border border-border/60 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <status.icon className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-semibold text-foreground">{who}</span>
                  <span className="text-xs text-muted-foreground">
                    {trigger?.toLowerCase() ?? "triggered"} · {run.automation?.name ?? "Deleted automation"}
                  </span>
                  <Badge variant={status.variant} className="ml-auto">
                    {status.label}
                  </Badge>
                </div>
                {run.context.triggerText && (
                  <p className="mt-2 rounded-md bg-muted/50 px-3 py-2 text-xs text-foreground">“{run.context.triggerText}”</p>
                )}
                {run.steps.length > 0 && (
                  <ol className="mt-3 space-y-1.5 border-l border-border pl-4">
                    {run.steps.map((step) => (
                      <li key={step.id} className="text-xs">
                        <span className={step.status === "failed" ? "font-medium text-rose-700" : "font-medium text-foreground"}>
                          {STEP_LABELS[step.step_type] ?? step.step_type}
                        </span>
                        <span className="text-muted-foreground"> — {describeStep(step)}</span>
                      </li>
                    ))}
                  </ol>
                )}
                {run.error && !run.steps.some((s) => s.status === "failed") &&<p className="mt-2 text-xs text-muted-foreground">{run.error}</p>}
                <p className="mt-2 text-[11px] text-muted-foreground">{new Date(run.started_at).toLocaleString()}</p>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
