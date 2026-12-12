"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { createClient } from "@/utils/supabase/client"
import { AuthShell } from "@/components/auth-shell"
import { Button } from "@/components/ui/button"

type Provider = "google" | "github"

const ERRORS: Record<string, string> = {
  not_owner: "That account is not the owner of this install. Sign in with an email listed in OWNER_EMAILS.",
  oauth: "Sign-in did not finish. Please try again.",
  missing_code: "Sign-in did not finish. Please try again.",
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  )
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="currentColor">
      <path d="M12 .5C5.73.5.75 5.48.75 11.75c0 4.97 3.22 9.18 7.69 10.67.56.1.77-.24.77-.54v-1.9c-3.13.68-3.79-1.51-3.79-1.51-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.69.08-.69 1.13.08 1.72 1.16 1.72 1.16 1 1.72 2.63 1.22 3.27.93.1-.73.39-1.22.71-1.5-2.5-.28-5.13-1.25-5.13-5.57 0-1.23.44-2.24 1.16-3.03-.12-.28-.5-1.43.11-2.98 0 0 .95-.3 3.1 1.16a10.8 10.8 0 0 1 5.64 0c2.15-1.46 3.1-1.16 3.1-1.16.61 1.55.23 2.7.11 2.98.72.79 1.16 1.8 1.16 3.03 0 4.33-2.64 5.28-5.15 5.56.4.35.76 1.03.76 2.08v3.08c0 .3.2.65.78.54a11.26 11.26 0 0 0 7.68-10.67C23.25 5.48 18.27.5 12 .5z" />
    </svg>
  )
}

export default function LoginPage() {
  const [pending, setPending] = useState<Provider | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [next, setNext] = useState("")

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const code = params.get("error")
    if (code) setError(ERRORS[code] ?? ERRORS.oauth)
    const wanted = params.get("next") ?? ""
    setNext(wanted.startsWith("/") && !wanted.startsWith("//") ? wanted : "")
  }, [])

  async function signIn(provider: Provider) {
    setPending(provider)
    setError(null)
    const callback = new URL("/auth/callback", window.location.origin)
    if (next) callback.searchParams.set("next", next)
    const { error: oauthError } = await createClient().auth.signInWithOAuth({
      provider,
      options: { redirectTo: callback.toString() },
    })
    // On success the browser is already on its way to the provider.
    if (oauthError) {
      setError(oauthError.message || ERRORS.oauth)
      setPending(null)
    }
  }

  return (
    <AuthShell tagline="WhatsApp marketing and automation" title="Sign in" subtitle="Only the owner of this install can sign in.">
      {error && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="space-y-3">
        <Button type="button" variant="outline" className="w-full h-11 gap-2 text-base font-medium" disabled={pending !== null} onClick={() => signIn("google")}>
          {pending === "google" ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIcon />}
          Continue with Google
        </Button>
        <Button type="button" variant="outline" className="w-full h-11 gap-2 text-base font-medium" disabled={pending !== null} onClick={() => signIn("github")}>
          {pending === "github" ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitHubIcon />}
          Continue with GitHub
        </Button>
      </div>
    </AuthShell>
  )
}
