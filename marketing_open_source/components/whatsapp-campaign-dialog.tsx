"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { WhatsAppCampaignComposer } from "@/components/whatsapp-campaign-composer"
import { Plus } from "lucide-react"

type WhatsAppAudience = { id: string; name: string }
type WhatsAppTemplate = { id: string; name: string }

export function WhatsAppCampaignDialog({
  audiences,
  templates
}: {
  audiences: WhatsAppAudience[]
  templates: WhatsAppTemplate[]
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
        <Button className="gap-2">
          <Plus className="h-4 w-4" />
          Start Campaign
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Schedule New Campaign</DialogTitle>
          <DialogDescription>
            Create a new WhatsApp campaign by selecting an audience and template
          </DialogDescription>
        </DialogHeader>
        <div className="mt-4">
          <WhatsAppCampaignComposer 
            audiences={audiences} 
            templates={templates}
            onSuccess={handleSuccess}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
