"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { 
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { RefreshCw, Loader2 } from "lucide-react"
import { resendWhatsAppCampaign } from "@/app/whatsapp-actions"
import { toast } from "sonner"

export function WhatsAppResendCampaignButton({ 
  campaignId, 
  campaignName 
}: { 
  campaignId: string
  campaignName: string
}) {
  const [open, setOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  const handleResend = async () => {
    setIsLoading(true)
    
    try {
      const result = await resendWhatsAppCampaign(campaignId, campaignName)
      
      if (result.error) {
        toast.error(result.error)
      } else {
        toast.success(result.success)
        setOpen(false)
        
        // Navigate to the new campaign if campaignId is returned
        if (result.campaignId) {
          router.push(`/whatsapp/campaigns/${result.campaignId}`)
        } else {
          router.refresh()
        }
      }
    } catch {
      toast.error('Failed to resend campaign')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        variant="outline"
        className="gap-2"
      >
        <RefreshCw className="h-4 w-4" />
        Resend Campaign
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Resend Campaign</DialogTitle>
            <DialogDescription>
              This will create a new campaign with the same settings and send it to all subscribed contacts in the audience.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <p className="text-sm font-medium">Campaign Name</p>
              <p className="text-sm text-muted-foreground">{campaignName} (Resend)</p>
            </div>
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-4">
              <p className="text-sm text-amber-800">
                <strong>Note:</strong> The new campaign will be scheduled immediately for all subscribed contacts in the original audience. Only contacts with &quot;subscribed&quot; status will receive messages.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button
              onClick={handleResend}
              disabled={isLoading}
              className="gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Resending...
                </>
              ) : (
                <>
                  <RefreshCw className="h-4 w-4" />
                  Resend Campaign
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
