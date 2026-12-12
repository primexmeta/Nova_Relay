"use client"

import { useTransition, useState } from "react"
import { changePassword } from "./actions"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { Loader2, Lock, Eye, EyeOff } from "lucide-react"
import { ModeToggle } from "@/components/mode-toggle"

export default function ChangePasswordPage() {
  const [isPending, startTransition] = useTransition()
  const [showPassword, setShowPassword] = useState(false)

  async function handleChangePassword(formData: FormData) {
    const password = formData.get("password") as string
    const confirmPassword = formData.get("confirmPassword") as string

    if (password !== confirmPassword) {
      toast.error("Passwords do not match!")
      return
    }

    if (password.length < 6) {
      toast.error("Password must be at least 6 characters")
      return
    }

    startTransition(async () => {
      const res = await changePassword(formData)
      if (res?.error) {
        toast.error(res.error)
      } else {
        toast.success("Password updated successfully ✅")
      }
    })
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-secondary p-4">
      <ModeToggle className="fixed top-4 right-4" />
      <div className="w-full max-w-md">

        {/* Setup Card */}
        <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden mt-8">
          <div className="p-8 space-y-6">
            {/* Header */}
            <div className="text-center space-y-1">
              <h2 className="text-xl font-bold text-foreground">
                Set New Password
              </h2>
              <p className="text-sm text-muted-foreground">
                Please set a new secure password to continue
              </p>
            </div>

            {/* Form */}
            <form action={handleChangePassword} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="password" className="text-sm font-medium flex items-center gap-2">
                  <Lock className="h-4 w-4 text-muted-foreground" />
                  New Password
                </Label>
                <div className="relative">
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter new password"
                    required
                    disabled={isPending}
                    className="h-11 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    disabled={isPending}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {/* Icon shows the current state: open eye = readable now, struck-through = hidden. */}
                    {showPassword ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirmPassword" className="text-sm font-medium flex items-center gap-2">
                  <Lock className="h-4 w-4 text-muted-foreground" />
                  Confirm Password
                </Label>
                <div className="relative">
                  <Input
                    id="confirmPassword"
                    name="confirmPassword"
                    type={showPassword ? "text" : "password"}
                    placeholder="Confirm new password"
                    required
                    disabled={isPending}
                    className="h-11 pr-10"
                  />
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
                    Updating...
                  </>
                ) : (
                  "Update Password & Continue"
                )}
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
