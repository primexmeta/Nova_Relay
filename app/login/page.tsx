"use client"

import { useEffect, useState } from "react"
import { Eye, EyeOff, Loader2 } from "lucide-react"
import { AuthShell } from "@/components/auth-shell"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createOwner, ownerSetupNeeded, signInOwner, verifySignInCode } from "./actions"
import { devSignIn, isDevLoginEnabled } from "./dev-actions"

type Pending = "form" | "dev" | "code" | null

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
  const [signedOut, setSignedOut] = useState(false)
  // two-step sign-in: the ticket a right password gives, then a code from the app or a recovery code
  const [ticket, setTicket] = useState<string | null>(null)
  const [code, setCode] = useState("")
  const [useRecovery, setUseRecovery] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const wanted = params.get("next") ?? ""
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads ?next from the URL after mount, so server and client render the same
    setNext(safeNext(wanted))
    if (params.get("signed_out") === "1") {
      setSignedOut(true)
      // drop the flag so a reload does not show the note again
      window.history.replaceState(null, "", window.location.pathname + (wanted ? `?next=${encodeURIComponent(wanted)}` : ""))
    }
    ownerSetupNeeded().then(setSetup).catch(() => setSetup(false))
    isDevLoginEnabled().then(setDevLogin).catch(() => setDevLogin(false))
  }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setPending("form")
    setError(null)
    const result: { error?: string; twoFactorTicket?: string } = setup ? await createOwner(email, password) : await signInOwner(email, password)
    if (result.error) {
      setError(result.error)
      setPending(null)
      return
    }
    if (result.twoFactorTicket) {
      setTicket(result.twoFactorTicket)
      setPending(null)
      return
    }
    // a new install continues with the first-run setup (link WhatsApp), not the dashboard
    window.location.assign(setup ? "/welcome" : next)
  }

  async function submitCode(e: React.FormEvent) {
    e.preventDefault()
    if (!ticket) return
    setPending("code")
    setError(null)
    const result = await verifySignInCode(ticket, code)
    if (result.error) {
      setError(result.error)
      setPending(null)
      // an expired ticket means the password step again
      if (/too long/i.test(result.error)) { setTicket(null); setCode("") }
      return
    }
    window.location.assign(next)
  }

  if (ticket) {
    return (
      <AuthShell
        tagline="WhatsApp marketing and automation"
        title="Two-step sign-in"
        subtitle={useRecovery ? "Enter one of the recovery codes you saved. Each works once." : "Enter the 6-digit code from your authenticator app."}
      >
        {error && (
          <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}
        <form onSubmit={submitCode} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="code">{useRecovery ? "Recovery code" : "Code"}</Label>
            <Input
              id="code"
              autoFocus
              required
              inputMode={useRecovery ? "text" : "numeric"}
              autoComplete="one-time-code"
              placeholder={useRecovery ? "xxxxx-xxxxx" : "123 456"}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="text-center font-mono text-lg tracking-[0.3em]"
            />
          </div>
          <Button type="submit" className="w-full h-11 text-base font-medium" disabled={pending !== null || !code.trim()}>
            {pending === "code" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Verify and sign in
          </Button>
        </form>
        <div className="flex items-center justify-between text-sm">
          <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => { setUseRecovery((v) => !v); setCode(""); setError(null) }}>
            {useRecovery ? "Use the authenticator app" : "Lost your phone? Use a recovery code"}
          </button>
          <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => { setTicket(null); setCode(""); setError(null); setUseRecovery(false) }}>
            Back
          </button>
        </div>
      </AuthShell>
    )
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
      {signedOut && !error && (
        <div role="status" className="rounded-lg border border-primary/30 bg-primary/10 px-4 py-3 text-sm text-foreground">
          You&apos;re signed out. Sign in again to get back to your dashboard.
        </div>
      )}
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
