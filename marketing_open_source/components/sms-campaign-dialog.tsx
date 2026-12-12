"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { SmsCampaignComposer } from "@/components/sms-campaign-composer"
import { Plus } from "lucide-react"

type SmsAudience = { id: string; name: string }
type SmsTemplate = { id: string; name: string }

export function SmsCampaignDialog({
    audiences,
    templates,
}: {
    audiences: SmsAudience[]
    templates: SmsTemplate[]
}) {
    const [open, setOpen] = useState(false)
    const router = useRouter()

    const handleSuccess = () => {
        setOpen(false)
        router.refresh()
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button size="sm" className="gap-2 bg-white text-violet-700 hover:bg-white/90 shadow-sm font-medium">
                    <Plus className="h-4 w-4" />
                    Start Campaign
                </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Schedule New SMS Campaign</DialogTitle>
                    <DialogDescription>
                        Select an audience and template to schedule an SMS campaign
                    </DialogDescription>
                </DialogHeader>
                <div className="mt-4">
                    <SmsCampaignComposer audiences={audiences} templates={templates} onSuccess={handleSuccess} />
                </div>
            </DialogContent>
        </Dialog>
    )
}
