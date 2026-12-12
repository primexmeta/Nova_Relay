"use client"

import { useTransition } from "react"
import { toast } from "sonner"
import { createWhatsAppContact } from "@/app/whatsapp-actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2, UserPlus } from "lucide-react"

export function WhatsAppContactCreator({ audienceId }: { audienceId: string }) {
  const [isPending, startTransition] = useTransition()

  function handleSubmit(formData: FormData) {
    formData.append('audience_id', audienceId)
    
    startTransition(async () => {
      const result = await createWhatsAppContact(formData)
      if (result.error) {
        toast.error(result.error)
      } else {
        toast.success(result.success)
        // Reset form
        const form = document.getElementById('contact-creator-form') as HTMLFormElement
        form?.reset()
      }
    })
  }

  return (
    <form id="contact-creator-form" action={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="phone_number">
          Phone Number *
        </Label>
        <Input
          id="phone_number"
          name="phone_number"
          type="tel"
          placeholder="+1234567890"
          required
          disabled={isPending}
        />
        <p className="text-xs text-muted-foreground">
          Include country code (e.g., +1 for US, +91 for India)
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="name">Name</Label>
        <Input
          id="name"
          name="name"
          placeholder="John Doe"
          disabled={isPending}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="company_name">Company Name</Label>
        <Input
          id="company_name"
          name="company_name"
          placeholder="Acme Inc"
          disabled={isPending}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="source">Source</Label>
        <Input
          id="source"
          name="source"
          placeholder="LinkedIn, Facebook Ads, Referral, etc."
          disabled={isPending}
        />
        <p className="text-xs text-muted-foreground">
          Track where this contact came from
        </p>
      </div>

      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Creating...
          </>
        ) : (
          <>
            <UserPlus className="mr-2 h-4 w-4" />
            Create Contact
          </>
        )}
      </Button>
    </form>
  )
}
