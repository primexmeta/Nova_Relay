"use client"

import { useTransition, useState } from "react"
import { submitCompanySetup } from "./actions"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { Loader2, Building, Image as ImageIcon, Link2, X, Upload } from "lucide-react"
import Image from "next/image"
import { ModeToggle } from "@/components/mode-toggle"

export default function SetupCompanyPage() {
  const [isPending, startTransition] = useTransition()
  const [logoPreview, setLogoPreview] = useState<string>("")
  const [logoFile, setLogoFile] = useState<File | null>(null)

  function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) {
      // Validate file type
      const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/svg+xml', 'image/webp']
      if (!validTypes.includes(file.type)) {
        toast.error('Invalid file type. Please upload PNG, JPG, SVG, or WebP images.')
        return
      }

      // Validate file size (2MB max)
      if (file.size > 2 * 1024 * 1024) {
        toast.error('File size too large. Maximum size is 2MB.')
        return
      }

      setLogoFile(file)
      // Create preview URL
      const reader = new FileReader()
      reader.onloadend = () => {
        setLogoPreview(reader.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  function handleRemoveLogo() {
    setLogoFile(null)
    setLogoPreview("")
  }

  async function handleSetup(formData: FormData) {
    // Add logo file to form data if exists
    if (logoFile) {
      formData.set('logoFile', logoFile)
    }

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
    <div className="min-h-screen flex items-center justify-center bg-secondary p-4">
      <ModeToggle className="fixed top-4 right-4" />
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
        <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden mt-8">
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

              {/* Logo Upload */}
              <div className="space-y-2">
                <Label className="text-sm font-medium flex items-center gap-2">
                  <Upload className="h-4 w-4 text-muted-foreground" />
                  Company Logo (Optional)
                </Label>
                <div className="flex items-start gap-4">
                  {logoPreview ? (
                    <div className="relative w-32 h-20 border-2 rounded-lg overflow-hidden bg-white flex items-center justify-center p-2">
                      <Image
                        src={logoPreview}
                        alt="Logo preview"
                        fill
                        className="object-contain"
                      />
                      <button
                        type="button"
                        onClick={handleRemoveLogo}
                        disabled={isPending}
                        className="absolute top-1 right-1 h-6 w-6 rounded-full bg-destructive text-white flex items-center justify-center hover:bg-destructive/90 transition-colors"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <div className="w-32 h-20 border-2 border-dashed rounded-lg flex items-center justify-center bg-muted/30">
                      <ImageIcon className="h-8 w-8 text-muted-foreground" />
                    </div>
                  )}
                  <div className="flex-1 space-y-2">
                    <Input
                      type="file"
                      accept="image/png,image/jpeg,image/jpg,image/svg+xml,image/webp"
                      onChange={handleLogoChange}
                      disabled={isPending}
                      className="cursor-pointer h-11"
                    />
                    <p className="text-xs text-muted-foreground">
                      PNG, JPG, SVG, or WebP. Max 2MB.
                    </p>
                  </div>
                </div>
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
