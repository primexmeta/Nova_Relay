"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { setAutomationEnabled } from "@/app/wa-automation-actions"
import type { AutomationPlatform, ConditionalFlow } from "@/app/automation-actions"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import type { AutomationChannel } from "@/lib/automations/catalog"
import { EditorTopBar } from "./editor-top-bar"
import { ConditionalFlowsManager } from "../conditional-flows-manager"

type Props = {
    initialEnabled: boolean
    initialChannel: AutomationChannel
    status: WorkerStatus
    flows: ConditionalFlow[]
}

const PLATFORM: AutomationPlatform = "whatsapp"

export function ConditionsBasedEditor({ initialEnabled, initialChannel, status, flows }: Props) {
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    function toggle(enabled: boolean, channel: AutomationChannel) {
        startTransition(async () => {
            const res = await setAutomationEnabled("conditions_based", enabled, channel)
            if (res.error) { toast.error(res.error); return }
            toast.success(res.success!)
            router.refresh()
        })
    }

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="conditions_based"
                title="Conditions based automation"
                subtitle="Keyword-triggered, multi-step flows with branching — a customer's reply decides which step comes next"
                status={status}
                enabled={initialEnabled}
                channel={initialChannel}
                dirty={false}
                saving={isPending}
                onToggle={toggle}
                onSave={() => {}}
            />

            <ConditionalFlowsManager platform={PLATFORM} flows={flows} />
        </div>
    )
}
