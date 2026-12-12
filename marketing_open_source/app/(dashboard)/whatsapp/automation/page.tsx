export const dynamic = "force-dynamic"

import { getAutomationSummaries, getWorkerStatus } from "@/app/wa-automation-actions"
import { AutomationGrid } from "@/components/automations/automation-grid"
import { WorkerStatusBadge } from "@/components/automations/worker-status-badge"
import { MetaApiSettingsDialog } from "@/components/automations/meta-api-settings-dialog"
import { Sparkles } from "lucide-react"

export default async function WhatsAppAutomationPage() {
    const [summaries, status] = await Promise.all([getAutomationSummaries(), getWorkerStatus()])

    return (
        <div className="w-full space-y-5">
            {/* Header */}
            <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 p-4">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.12),transparent_70%)]" />
                <div className="relative flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center">
                            <Sparkles className="h-5 w-5 text-white" />
                        </div>
                        <div>
                            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">WhatsApp Automation</h1>
                            <p className="text-white/80 text-sm">Pick an automation, configure it, choose WhatsApp Web or the Meta API, switch it on</p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <MetaApiSettingsDialog connected={!!status.meta_configured} />
                        <WorkerStatusBadge status={status} variant="dark" />
                    </div>
                </div>
            </div>

            <AutomationGrid summaries={summaries} metaAvailable={!!status.meta_configured} />
        </div>
    )
}
