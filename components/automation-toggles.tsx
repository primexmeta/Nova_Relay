"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { saveAutomationSettings } from "@/app/automation-actions"
import type { AutomationSettings, AutomationPlatform } from "@/app/automation-actions"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Bot, GitBranch, Clock, Loader2, Save } from "lucide-react"

interface Props {
    platform: AutomationPlatform
    settings: AutomationSettings
}

export function AutomationToggles({ platform, settings }: Props) {
    const [aiEnabled, setAiEnabled] = useState(settings.ai_enabled)
    const [conditionalEnabled, setConditionalEnabled] = useState(settings.conditional_enabled)
    const [delay, setDelay] = useState(settings.ai_reply_delay_seconds)
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    function handleSave() {
        startTransition(async () => {
            const fd = new FormData()
            fd.set("ai_enabled", String(aiEnabled))
            fd.set("conditional_enabled", String(conditionalEnabled))
            fd.set("ai_reply_delay_seconds", String(delay))
            const result = await saveAutomationSettings(platform, fd)
            if (result.error) toast.error(result.error)
            else { toast.success(result.success!); router.refresh() }
        })
    }

    return (
        <div className="bg-white rounded-xl border border-border/60 p-5 space-y-5">
            <div className="flex items-center gap-2.5 pb-4 border-b border-border/60">
                <div className="h-8 w-8 rounded-lg bg-violet-500/10 flex items-center justify-center">
                    <GitBranch className="h-4 w-4 text-violet-600" />
                </div>
                <div>
                    <h2 className="text-sm font-semibold text-foreground">Automation Engine</h2>
                    <p className="text-xs text-muted-foreground">Enable AI or rule-based auto-replies</p>
                </div>
            </div>

            {/* Priority notice */}
            {aiEnabled && conditionalEnabled && (
                <div className="flex items-start gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    <GitBranch className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                    <span>Both enabled: Conditional flows run first. AI takes over only when no flow matches.</span>
                </div>
            )}

            <div className="space-y-4">
                {/* AI Toggle */}
                <div className="flex items-center justify-between p-4 rounded-xl border border-border/60 hover:border-violet-200/60 transition-colors">
                    <div className="flex items-center gap-3">
                        <div className={`h-9 w-9 rounded-lg flex items-center justify-center transition-colors ${aiEnabled ? "bg-violet-500/10" : "bg-muted/50"}`}>
                            <Bot className={`h-4 w-4 ${aiEnabled ? "text-violet-600" : "text-muted-foreground"}`} />
                        </div>
                        <div>
                            <p className="text-sm font-semibold text-foreground">AI Automation</p>
                            <p className="text-xs text-muted-foreground">Claude-powered intelligent replies</p>
                        </div>
                    </div>
                    <Switch
                        checked={aiEnabled}
                        onCheckedChange={setAiEnabled}
                        className="data-[state=checked]:bg-violet-600"
                    />
                </div>

                {/* Conditional Toggle */}
                <div className="flex items-center justify-between p-4 rounded-xl border border-border/60 hover:border-violet-200/60 transition-colors">
                    <div className="flex items-center gap-3">
                        <div className={`h-9 w-9 rounded-lg flex items-center justify-center transition-colors ${conditionalEnabled ? "bg-emerald-500/10" : "bg-muted/50"}`}>
                            <GitBranch className={`h-4 w-4 ${conditionalEnabled ? "text-emerald-600" : "text-muted-foreground"}`} />
                        </div>
                        <div>
                            <p className="text-sm font-semibold text-foreground">Conditional Automation</p>
                            <p className="text-xs text-muted-foreground">Keyword-triggered multi-step flows</p>
                        </div>
                    </div>
                    <Switch
                        checked={conditionalEnabled}
                        onCheckedChange={setConditionalEnabled}
                        className="data-[state=checked]:bg-emerald-600"
                    />
                </div>

                {/* AI Delay */}
                {aiEnabled && (
                    <div className="flex items-center gap-3 p-4 rounded-xl border border-border/60">
                        <div className="h-9 w-9 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
                            <Clock className="h-4 w-4 text-blue-600" />
                        </div>
                        <div className="flex-1">
                            <Label className="text-sm font-medium text-foreground">AI Reply Delay (seconds)</Label>
                            <p className="text-xs text-muted-foreground mb-2">Wait after last message before replying (burst guard)</p>
                            <Input
                                type="number"
                                min={5}
                                max={300}
                                value={delay}
                                onChange={e => setDelay(Number(e.target.value))}
                                className="h-9 w-32 text-sm"
                            />
                        </div>
                    </div>
                )}
            </div>

            <Button onClick={handleSave} disabled={isPending} className="bg-violet-600 hover:bg-violet-700 gap-2 w-full sm:w-auto">
                {isPending ? <><Loader2 className="h-4 w-4 animate-spin" />Saving...</> : <><Save className="h-4 w-4" />Save Settings</>}
            </Button>
        </div>
    )
}
