"use client"

import { useEffect, useState } from "react"
import { Check, Copy, KeyRound, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PasswordInput } from "@/components/password-input"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { getRestApiKey, rotateRestApiKeyAction } from "@/app/(dashboard)/whatsapp-api/rest-key-actions"

/** The owner REST API key (MCP_API_KEY in .env): show, copy, and rotate when the app generated it. */
export function RestApiKeyCard() {
  const [apiKey, setApiKey] = useState("")
  const [source, setSource] = useState<"env" | "generated" | null>(null)
  const [error, setError] = useState("")
  const [rotating, setRotating] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    getRestApiKey()
      .then((k) => {
        setApiKey(k.key)
        setSource(k.source)
      })
      .catch(() => setError("Could not load the REST API key."))
  }, [])

  const rotate = async () => {
    setRotating(true)
    setError("")
    try {
      const r = await rotateRestApiKeyAction()
      if (r.key) setApiKey(r.key)
      else setError(r.error ?? "Could not rotate the key.")
    } catch {
      setError("Could not rotate the key.")
    } finally {
      setRotating(false)
    }
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(apiKey)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <div className="bg-card rounded-xl border border-border/60 overflow-hidden">
      <div className="px-4 py-3 border-b border-border/60 flex items-center gap-2.5">
        <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-primary/10 to-[#25D366]/10 flex items-center justify-center">
          <KeyRound className="h-4 w-4 text-primary" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-foreground">REST API key</h2>
          <p className="text-xs text-muted-foreground">
            Send it as <code>x-api-key</code> on the <code>/v1</code> REST API. It opens every route, so keep it secret.
          </p>
        </div>
      </div>
      <div className="p-4 space-y-2">
        <label htmlFor="rest-api-key" className="block text-xs font-medium text-muted-foreground">
          REST API key {source === "env" ? "(set in .env)" : ""}
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-[240px] flex-1">
            <PasswordInput
              id="rest-api-key"
              value={apiKey}
              onChange={() => {}}
              readOnly
              placeholder={error ? "" : "Loading…"}
              autoComplete="off"
              className="font-mono text-xs"
              what="REST API key"
            />
          </div>
          <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 px-2 text-xs" onClick={copy} disabled={!apiKey}>
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy key"}
          </Button>
          {source === "generated" && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 px-2 text-xs" disabled={rotating}>
                  <RefreshCw className={`h-3.5 w-3.5 ${rotating ? "animate-spin" : ""}`} />
                  Rotate key
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Rotate the REST API key?</AlertDialogTitle>
                  <AlertDialogDescription>
                    A new key is made and the old one stops working at once. Every script using the old key needs the new one.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => void rotate()}>Rotate key</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
        {error && <p className="text-xs text-destructive">{error}</p>}
        <p className="text-xs text-muted-foreground">
          {source === "env" ? (
            <>This key comes from <code>MCP_API_KEY</code> in <code>.env</code>; change it there and restart the app.</>
          ) : (
            <>The key was made for this install and is kept in <code>DATA_DIR/secrets.json</code>. Rotating it takes effect at once.</>
          )}{" "}
          MCP clients do not use this key: they sign in with OAuth on the MCP Servers page.
        </p>
      </div>
    </div>
  )
}
