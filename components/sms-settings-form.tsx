"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { saveSmsSettings } from "@/app/sms-actions"
import type { SmsSettings } from "@/app/sms-actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2, Save, Info } from "lucide-react"

export function SmsSettingsForm({ initialSettings }: { initialSettings: SmsSettings }) {
    const [isPending, startTransition] = useTransition()

    const handleSubmit = async (formData: FormData) => {
        startTransition(async () => {
            const result = await saveSmsSettings(formData)
            if (result.error) toast.error(result.error)
            else toast.success(result.success || "Settings saved!")
        })
    }

    return (
        <form action={handleSubmit} className="space-y-6">
            <div className="p-4 bg-muted/50 rounded-lg border border-border">
                <div className="flex items-start gap-3">
                    <Info className="h-5 w-5 text-violet-600 mt-0.5 flex-shrink-0" />
                    <div className="space-y-1">
                        <p className="text-sm font-medium">How it works</p>
                        <p className="text-sm text-muted-foreground">
                            The bot will send the specified number of SMS messages within the time frame.
                            Once the limit is reached, it takes a random break between the min and max break times before resuming.
                        </p>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label htmlFor="message_count">Message Count</Label>
                    <Input id="message_count" name="message_count" type="number" min="1" placeholder="100" defaultValue={initialSettings.message_count || 100} required />
                    <p className="text-sm text-muted-foreground">Messages to send within the time frame.</p>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="time_frame_minutes">Time Frame (minutes)</Label>
                    <Input id="time_frame_minutes" name="time_frame_minutes" type="number" min="1" placeholder="60" defaultValue={initialSettings.time_frame_minutes || 60} required />
                    <p className="text-sm text-muted-foreground">Window to count messages in.</p>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label htmlFor="break_min_minutes">Min Break (minutes)</Label>
                    <Input id="break_min_minutes" name="break_min_minutes" type="number" min="0" placeholder="5" defaultValue={initialSettings.break_min_minutes || 5} required />
                    <p className="text-sm text-muted-foreground">Minimum break after hitting limit.</p>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="break_max_minutes">Max Break (minutes)</Label>
                    <Input id="break_max_minutes" name="break_max_minutes" type="number" min="0" placeholder="15" defaultValue={initialSettings.break_max_minutes || 15} required />
                    <p className="text-sm text-muted-foreground">Maximum break after hitting limit.</p>
                </div>
            </div>

            <Button type="submit" disabled={isPending} className="gap-2 bg-violet-600 hover:bg-violet-700">
                {isPending ? <><Loader2 className="h-4 w-4 animate-spin" />Saving...</> : <><Save className="h-4 w-4" />Save Settings</>}
            </Button>
        </form>
    )
}
