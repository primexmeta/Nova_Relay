"use client"

import { useState, useTransition, useEffect } from "react"
import { toast } from "sonner"
import { Send, Users, Loader2, Clock } from "lucide-react"
import { checkSmsAudienceForCampaign, scheduleSmsCampaign } from "@/app/sms-actions"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Input } from "@/components/ui/input"

type SmsAudience = { id: string; name: string }
type SmsTemplate = { id: string; name: string }

type CheckStatus = {
    total: number
    sent: number
    new: number
    newContactIds: string[]
    allContactIds: string[]
} | null

export function SmsCampaignComposer({
    audiences,
    templates,
    onSuccess,
}: {
    audiences: SmsAudience[]
    templates: SmsTemplate[]
    onSuccess?: () => void
}) {
    const [isPending, startTransition] = useTransition()
    const [isChecking, setIsChecking] = useState(false)
    const [audienceId, setAudienceId] = useState("")
    const [templateId, setTemplateId] = useState("")
    const [campaignName, setCampaignName] = useState("")
    const [delayMin, setDelayMin] = useState(1)
    const [delayMax, setDelayMax] = useState(5)
    const [checkStatus, setCheckStatus] = useState<CheckStatus>(null)

    useEffect(() => {
        async function performCheck() {
            if (audienceId && templateId) {
                setIsChecking(true)
                setCheckStatus(null)
                try {
                    const status = await checkSmsAudienceForCampaign(audienceId, templateId)
                    setCheckStatus(status)
                } catch {
                    toast.error("Failed to check audience status.")
                } finally {
                    setIsChecking(false)
                }
            }
        }
        performCheck()
    }, [audienceId, templateId])

    const handleSchedule = async (option: "new_only" | "all") => {
        if (!checkStatus) return
        const ids = option === "new_only" ? checkStatus.newContactIds : checkStatus.allContactIds
        if (!ids.length) {
            toast.warning("No contacts to schedule for this option.")
            return
        }
        startTransition(async () => {
            const promise = scheduleSmsCampaign({
                audienceId,
                templateId,
                delayMin,
                delayMax,
                contactIdsToSchedule: ids,
                campaignName: campaignName || undefined,
            })
            toast.promise(promise, {
                loading: "Scheduling SMS campaign...",
                success: (data) => {
                    if (data.success && onSuccess) setTimeout(() => onSuccess(), 500)
                    return data.success || "Campaign scheduled!"
                },
                error: (data) => data.error || "An error occurred.",
            })
        })
    }

    return (
        <div className="space-y-6">
            <div className="space-y-2">
                <Label className="text-sm font-medium">Campaign Name</Label>
                <Input
                    placeholder="e.g., Summer Sale 2026"
                    value={campaignName}
                    onChange={(e) => setCampaignName(e.target.value)}
                    className="max-w-md"
                />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label className="text-sm font-medium">Audience</Label>
                    <Select value={audienceId} onValueChange={setAudienceId}>
                        <SelectTrigger><SelectValue placeholder="Select audience..." /></SelectTrigger>
                        <SelectContent>
                            {audiences.map(a => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2">
                    <Label className="text-sm font-medium">Template</Label>
                    <Select value={templateId} onValueChange={setTemplateId}>
                        <SelectTrigger><SelectValue placeholder="Select template..." /></SelectTrigger>
                        <SelectContent>
                            {templates.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
            </div>

            <div className="space-y-2">
                <Label className="text-sm font-medium">Delay Between Messages (minutes)</Label>
                <div className="flex items-center gap-3 max-w-xs">
                    <Input type="number" value={delayMin} onChange={(e) => setDelayMin(Number(e.target.value))} min="0" placeholder="Min" />
                    <span className="text-muted-foreground text-sm">to</span>
                    <Input type="number" value={delayMax} onChange={(e) => setDelayMax(Number(e.target.value))} min="0" placeholder="Max" />
                </div>
            </div>

            {(isChecking || checkStatus) && (
                <div className="border rounded-xl p-5 bg-muted/30 space-y-4">
                    {isChecking ? (
                        <div className="flex items-center gap-3 text-sm text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Checking audience...
                        </div>
                    ) : checkStatus && (
                        <>
                            <div className="flex items-center gap-6 text-sm">
                                <div className="flex items-center gap-2">
                                    <Users className="h-4 w-4 text-muted-foreground" />
                                    <span><strong>{checkStatus.total}</strong> total contacts</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Clock className="h-4 w-4 text-muted-foreground" />
                                    <span><strong>{checkStatus.sent}</strong> already received this template</span>
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-3">
                                <Button onClick={() => handleSchedule("new_only")} disabled={isPending || checkStatus.new === 0} className="gap-2">
                                    {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                    Send to New Only ({checkStatus.new})
                                </Button>
                                <Button variant="outline" onClick={() => handleSchedule("all")} disabled={isPending || checkStatus.total === 0} className="gap-2">
                                    {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                    Send to All ({checkStatus.total})
                                </Button>
                            </div>
                        </>
                    )}
                </div>
            )}
        </div>
    )
}
