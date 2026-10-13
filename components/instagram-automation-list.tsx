"use client"

import Link from "next/link"
import { useTransition } from "react"
import { toast } from "sonner"
import { Activity, Pencil, Trash2 } from "lucide-react"
import {
  deleteInstagramAutomation,
  setInstagramAutomationStatus,
  type InstagramAutomation,
} from "@/lib/instagram/automations.action"
import { TRIGGER_LABELS } from "@/lib/instagram/flow"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"

const STATUS: Record<InstagramAutomation["status"], { label: string; variant: "success" | "secondary" | "warning" }> = {
  active: { label: "Active", variant: "success" },
  draft: { label: "Draft", variant: "secondary" },
  paused: { label: "Paused", variant: "warning" },
}

function keywordsOf(config: Record<string, unknown>): string[] {
  return Array.isArray(config.keywords) ? (config.keywords as string[]) : []
}

function Row({ automation, account }: { automation: InstagramAutomation & { runs: number }; account?: string }) {
  const [pending, startTransition] = useTransition()
  const status = STATUS[automation.status]
  const keywords = keywordsOf(automation.trigger_config)
  const mediaIds = Array.isArray(automation.trigger_config.mediaIds) ? (automation.trigger_config.mediaIds as string[]) : []

  const toggle = (on: boolean) =>
    startTransition(async () => {
      const result = await setInstagramAutomationStatus(automation.id, on ? "active" : "paused")
      if (result.error) toast.error(result.error)
      else toast.success(on ? "Automation is live" : "Automation paused")
    })

  const remove = () =>
    startTransition(async () => {
      const result = await deleteInstagramAutomation(automation.id)
      if (result.error) toast.error(result.error)
      else toast.success("Automation deleted")
    })

  return (
    <div className="group bg-white rounded-xl border border-border/60 p-4 flex flex-col md:flex-row md:items-center gap-4 hover:shadow-sm transition-all">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <h3 className="text-sm font-semibold text-foreground truncate">{automation.name}</h3>
          <Badge variant={status.variant}>{status.label}</Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          {TRIGGER_LABELS[automation.trigger_type] ?? automation.trigger_type}
          {account && <> · @{account}</>}
          {automation.trigger_type === "comment.created" && (
            <> · {mediaIds.length ? `${mediaIds.length} selected post${mediaIds.length === 1 ? "" : "s"}` : "any post"}</>
          )}
        </p>
        {keywords.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {keywords.map((k) => (
              <span key={k} className="rounded-md bg-pink-500/10 px-2 py-0.5 text-[11px] font-medium text-pink-700">
                {k}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="text-center md:px-4 md:border-x border-border">
        <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-0.5">Runs</p>
        <p className="text-sm font-bold text-foreground tabular-nums">{automation.runs.toLocaleString()}</p>
      </div>

      <div className="flex items-center gap-2">
        <Switch
          checked={automation.status === "active"}
          disabled={pending}
          onCheckedChange={toggle}
          aria-label="Automation on/off"
        />
        <Link href={`/instagram/activity?automation=${automation.id}`}>
          <Button variant="ghost" size="icon" className="h-8 w-8" title="Activity">
            <Activity className="h-4 w-4" />
          </Button>
        </Link>
        <Link href={`/instagram/automations/${automation.id}`}>
          <Button variant="ghost" size="icon" className="h-8 w-8" title="Edit">
            <Pencil className="h-4 w-4" />
          </Button>
        </Link>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8 text-rose-600 hover:text-rose-700" disabled={pending} title="Delete">
              <Trash2 className="h-4 w-4" />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete &ldquo;{automation.name}&rdquo;?</AlertDialogTitle>
              <AlertDialogDescription>
                It stops replying immediately and its activity history is deleted with it. This can&apos;t be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={remove}>Delete</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  )
}

export function InstagramAutomationList({
  automations,
  accounts,
}: {
  automations: (InstagramAutomation & { runs: number })[]
  accounts: Record<string, string>
}) {
  return (
    <div className="space-y-3">
      {automations.map((a) => (
        <Row key={a.id} automation={a} account={accounts[a.connection_id]} />
      ))}
    </div>
  )
}
