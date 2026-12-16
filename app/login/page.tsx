"use client"

import { useEffect, useState } from "react"
import { Eye, EyeOff, Loader2 } from "lucide-react"
import { AuthShell } from "@/components/auth-shell"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createOwner, ownerSetupNeeded, signInOwner } from "./actions"
import { devSignIn, isDevLoginEnabled } from "./dev-actions"

type Pending = "form" | "dev" | null

/** Where to go after sign-in: a path on this site only. Browsers read "/\evil.com" or "/\t/evil.com" as another
 * host, so the value is resolved against this origin and anything that lands elsewhere goes to "/". */
const safeNext = (wanted: string): string => {
  if (!wanted.startsWith("/")) return "/"
  try {
    const url = new URL(wanted, window.location.origin)
    return url.origin === window.location.origin ? `${url.pathname}${url.search}${url.hash}` : "/"
  } catch {
    return "/"
  }
}

export default function LoginPage() {
  const [setup, setSetup] = useState(false)
  const [devLogin, setDevLogin] = useState(false)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [pending, setPending] = useState<Pending>(null)
  const [error, setError] = useState<string | null>(null)
  const [next, setNext] = useState("/")

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("next") ?? ""
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads ?next from the URL after mount, so server and client render the same
    setNext(safeNext(wanted))
    ownerSetupNeeded().then(setSetup).catch(() => setSetup(false))
    isDevLoginEnabled().then(setDevLogin).catch(() => setDevLogin(false))
  }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setPending("form")
    setError(null)
    const result = setup ? await createOwner(email, password) : await signInOwner(email, password)
    if (result.error) {
      setError(result.error)
      setPending(null)
      return
    }
    // a new install continues with the first-run setup (link WhatsApp), not the dashboard
    window.location.assign(setup ? "/welcome" : next)
  }

  async function signInDev() {
    setPending("dev")
    setError(null)
    const result = await devSignIn()
    if (result.error) {
      setError(result.error)
      setPending(null)
      return
    }
    window.location.assign(next)
  }

  return (
    <AuthShell
      tagline="WhatsApp marketing and automation"
      title={setup ? "Create the owner account" : "Sign in"}
      subtitle={setup ? "First run: choose the email and password you will sign in with. Only this account can use the app." : "Only the owner of this install can sign in."}
    >
      {error && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete={setup ? "new-password" : "current-password"}
              required
              minLength={setup ? 10 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pr-10"
            />
            {/* The icon shows the current state: open eye = readable now, struck eye = hidden. */}
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
            >
              {showPassword ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <Button type="submit" className="w-full h-11 text-base font-medium" disabled={pending !== null}>
          {pending === "form" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {setup ? "Create owner account" : "Sign in"}
        </Button>
      </form>

      {devLogin && (
        <Button type="button" variant="secondary" className="w-full h-11 gap-2 text-base font-medium" disabled={pending !== null} onClick={signInDev}>
          {pending === "dev" && <Loader2 className="h-4 w-4 animate-spin" />}
          Dev sign-in (local only)
        </Button>
      )}
    </AuthShell>
  )
}
