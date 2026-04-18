"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { RefreshCw, Loader2 } from "lucide-react"
import { resendSmsCampaign } from "@/app/sms-actions"
import { toast } from "sonner"

export function SmsResendCampaignButton({ campaignId, campaignName }: { campaignId: string; campaignName: string }) {
    const [open, setOpen] = useState(false)
    const [isLoading, setIsLoading] = useState(false)
    const router = useRouter()

    const handleResend = async () => {
        setIsLoading(true)
        try {
            const result = await resendSmsCampaign(campaignId, campaignName)
            if (result.error) {
                toast.error(result.error)
            } else {
                toast.success(result.success)
                setOpen(false)
                if (result.campaignId) router.push(`/sms/campaigns/${result.campaignId}`)
                else router.refresh()
            }
        } catch {
            toast.error("Failed to resend campaign")
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <>
            <Button onClick={() => setOpen(true)} variant="outline" className="gap-2">
                <RefreshCw className="h-4 w-4" />
                Resend Campaign
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Resend SMS Campaign</DialogTitle>
                        <DialogDescription>
                            This will create a new campaign with the same settings and send it to all subscribed contacts.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <p className="text-sm font-medium">Campaign Name</p>
                            <p className="text-sm text-muted-foreground">{campaignName} (Resend)</p>
                        </div>
                        <div className="rounded-lg bg-amber-50 border border-amber-200 p-4">
                            <p className="text-sm text-amber-800">
                                <strong>Note:</strong> Only contacts with "subscribed" status will receive messages.
                            </p>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setOpen(false)} disabled={isLoading}>Cancel</Button>
                        <Button onClick={handleResend} disabled={isLoading} className="gap-2 bg-violet-600 hover:bg-violet-700">
                            {isLoading ? <><Loader2 className="h-4 w-4 animate-spin" />Resending...</> : <><RefreshCw className="h-4 w-4" />Resend</>}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}
