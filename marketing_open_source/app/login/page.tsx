"use client"

import { useTransition, useState, useEffect } from "react"
import Link from "next/link"
import { login } from "./actions"
import { isSignupOpen } from "@/app/workspace-actions"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { Loader2, Mail, Lock, Eye, EyeOff } from "lucide-react"
import Image from "next/image"
import { ModeToggle } from "@/components/mode-toggle"

export default function LoginPage() {
  const [isPending, startTransition] = useTransition()
  const [showPassword, setShowPassword] = useState(false)
  const [signupOpen, setSignupOpen] = useState(false)
  const [next, setNext] = useState("")

  useEffect(() => {
    isSignupOpen().then(setSignupOpen).catch(() => setSignupOpen(false))
    setNext(new URLSearchParams(window.location.search).get("next") ?? "")
  }, [])

  async function handleLogin(formData: FormData) {
    startTransition(async () => {
      const { error } = await login(formData)
      if (error) {
        toast.error(error.message || "Invalid email or password")
      } else {
        toast.success("Logged in successfully ✅")
      }
    })
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-secondary p-4">
      <ModeToggle className="fixed top-4 right-4" />
      <div className="w-full max-w-md">
        {/* Logo and Branding */}
        <div className="flex flex-col items-center mb-8">
          <div className="flex items-center gap-3 mb-4">
            <div className="relative h-12 w-12">
              <Image
                src="/logo.svg"
                alt="PrimeX Logo"
                width={48}
                height={48}
                className="object-contain"
                priority
              />
            </div>
            <h1 className="text-2xl font-bold text-foreground">
              PrimeX
            </h1>
          </div>
          <p className="text-sm text-muted-foreground text-center">
            Welcome back! Sign in to continue
          </p>
        </div>

        {/* Login Card */}
        <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
          <div className="p-8 space-y-6">
            {/* Header */}
            <div className="text-center space-y-1">
              <h2 className="text-xl font-bold text-foreground">
                Welcome Back
              </h2>
              <p className="text-sm text-muted-foreground">
                Enter your credentials to access your account
              </p>
            </div>

            {/* Form */}
            <form action={handleLogin} className="space-y-5">
              <input type="hidden" name="next" value={next} />
              <div className="space-y-2">
                <Label htmlFor="email" className="text-sm font-medium flex items-center gap-2">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  Email Address
                </Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="you@example.com"
                  required
                  disabled={isPending}
                  className="h-11"
                  autoComplete="email"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password" className="text-sm font-medium flex items-center gap-2">
                  <Lock className="h-4 w-4 text-muted-foreground" />
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    required
                    disabled={isPending}
                    className="h-11 pr-10"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:text-foreground transition-colors"
                    disabled={isPending}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {/* Icon shows the current state: open eye = readable now, struck-through = hidden. */}
                    {showPassword ? (
                      <Eye className="h-4 w-4" />
                    ) : (
                      <EyeOff className="h-4 w-4" />
                    )}
                  </button>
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
                    Signing in...
                  </>
                ) : (
                  "Sign In"
                )}
              </Button>
            </form>
          </div>
        </div>

        {signupOpen && (
          <p className="mt-6 text-center text-sm text-muted-foreground">
            New here?{" "}
            <Link href="/signup" className="font-medium text-primary hover:underline">
              Create an account
            </Link>
          </p>
        )}

        <div className="mt-6 text-center">
          <p className="text-xs text-muted-foreground">
            By continuing, you agree to our Terms of Service and Privacy Policy
          </p>
        </div>
      </div>
    </div>
  )
}
