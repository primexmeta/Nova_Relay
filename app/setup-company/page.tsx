"use client"

import { useTransition } from "react"
import { submitCompanySetup } from "./actions"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { Loader2, Building, Image as ImageIcon, Link2 } from "lucide-react"

export default function SetupCompanyPage() {
  const [isPending, startTransition] = useTransition()

  async function handleSetup(formData: FormData) {
    startTransition(async () => {
      const { error } = await submitCompanySetup(formData)
      if (error) {
        toast.error(error)
      } else {
        toast.success("Company setup complete ✅")
      }
    })
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8F9FC] p-4">
      <div className="w-full max-w-lg">
        
        {/* Header UI */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-foreground">
            Complete Your Setup
          </h1>
          <p className="text-muted-foreground mt-2">
            Add your company details to start using the platform
          </p>
        </div>

        {/* Card */}
        <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden mt-8">
          <div className="p-8 space-y-6">
            <form action={handleSetup} className="space-y-6">
              
              <div className="space-y-2">
                <Label htmlFor="companyName" className="text-sm font-medium flex items-center gap-2">
                  <Building className="h-4 w-4 text-muted-foreground" />
                  Company Name
                </Label>
                <Input
                  id="companyName"
                  name="companyName"
                  placeholder="Acme Corp"
                  required
                  disabled={isPending}
                  className="h-11"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="website" className="text-sm font-medium flex items-center gap-2">
                  <Link2 className="h-4 w-4 text-muted-foreground" />
                  Website
                </Label>
                <Input
                  id="website"
                  name="website"
                  type="url"
                  placeholder="https://example.com"
                  disabled={isPending}
                  className="h-11"
                />
              </div>

              {/* In the future, this should be a file upload for logo_url */}
              <div className="space-y-2">
                <Label htmlFor="logoUrl" className="text-sm font-medium flex items-center gap-2">
                  <ImageIcon className="h-4 w-4 text-muted-foreground" />
                  Company Logo URL (Optional)
                </Label>
                <Input
                  id="logoUrl"
                  name="logoUrl"
                  type="url"
                  placeholder="https://example.com/logo.png"
                  disabled={isPending}
                  className="h-11"
                />
              </div>

              <Button
                type="submit"
                className="w-full h-11 text-base font-medium bg-primary hover:bg-primary/90"
                disabled={isPending}
              >
                {isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving Details...
                  </>
                ) : (
                  "Complete Onboarding"
                )}
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
