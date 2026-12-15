"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { Loader2, PlugZap } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { LocalTime } from "@/components/local-time"
import { MCP_SERVERS } from "@/lib/mcp-catalog"
import { getConnectedApps, revokeConnectedApp } from "@/app/connected-apps-actions"
import type { ConnectedApp } from "@/server/oauth/src/grants"

// Apps signed in to the MCP servers with OAuth, with Revoke. Revoking ends every token the app holds at once.

const serverTitle = (name: string | null) =>
  name === "all" ? "All servers" : MCP_SERVERS.find((s) => s.name === name)?.title ?? name ?? "Unknown"

export function ConnectedAppsPanel() {
  const [apps, setApps] = useState<ConnectedApp[] | null>(null)
  const [issuer, setIssuer] = useState("")
  const [disabledReason, setDisabledReason] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<ConnectedApp | null>(null)
  const [revoking, setRevoking] = useState(false)

  const load = useCallback(async () => {
    try {
      const r = await getConnectedApps()
      setApps(r.apps)
      setIssuer(r.issuer)
      setDisabledReason(r.enabled ? null : r.reason ?? "OAuth is off.")
      if (r.error) toast.error(r.error)
    } catch {
      setApps([])
      toast.error("Could not load connected apps.")
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function revoke() {
    if (!confirming) return
    setRevoking(true)
    const r = await revokeConnectedApp(confirming.grant_id).catch(() => ({ error: "Could not revoke." }))
    setRevoking(false)
    setConfirming(null)
    if (r.error) toast.error(r.error)
    else toast.success("Access revoked. The app is signed out.")
    load()
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <PlugZap className="h-4 w-4 text-[#128C7E]" />
          <CardTitle className="text-base">Connected apps</CardTitle>
        </div>
        <CardDescription>
          Apps that signed in with OAuth (Claude Code, claude.ai, MCP Inspector). Each connection works on one MCP server
          with the permissions you approved.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {disabledReason ? (
          <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">OAuth sign-in is off: {disabledReason}</p>
        ) : (
          issuer && (
            <div className="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              Sign in with OAuth: add the server by its exact URL and choose Authenticate in the app, for example{" "}
              <code className="text-foreground [overflow-wrap:anywhere]">claude mcp add --transport http whatsapp {issuer}/mcp/whatsapp</code>.
              Use this host exactly: a sign-in for <code>{issuer}</code> does not work on another address for the same app.
            </div>
          )
        )}

        {apps === null ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading
          </div>
        ) : apps.length === 0 ? (
          <p className="text-sm text-muted-foreground">No app is connected.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-left">App</TableHead>
                <TableHead className="text-center">Server</TableHead>
                <TableHead className="text-center">Permissions</TableHead>
                <TableHead className="text-center">Connected</TableHead>
                <TableHead className="text-center">Last used</TableHead>
                <TableHead className="text-center">Revoke</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {apps.map((a) => (
                <TableRow key={a.grant_id}>
                  <TableCell className="text-left">
                    <div className="font-medium">{a.client_name?.trim() || "Unnamed app"}</div>
                    <div className="max-w-[260px] truncate text-xs text-muted-foreground" title={a.client_id}>
                      {a.client_host ?? a.client_id}
                    </div>
                  </TableCell>
                  <TableCell className="text-center">{serverTitle(a.server)}</TableCell>
                  <TableCell className="text-center">
                    <div className="flex flex-wrap justify-center gap-1">
                      {a.scopes.map((s) => (
                        <span key={s} className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${s === "admin" ? "bg-amber-100 text-amber-800" : "bg-muted text-foreground"}`}>
                          {s}
                        </span>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-center text-xs"><LocalTime iso={a.connected_at} /></TableCell>
                  <TableCell className="text-center text-xs">{a.last_used_at ? <LocalTime iso={a.last_used_at} /> : "Never"}</TableCell>
                  <TableCell className="text-center">
                    <Button type="button" variant="outline" size="sm" className="h-7 text-xs text-destructive" onClick={() => setConfirming(a)}>
                      Revoke
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <AlertDialog open={confirming !== null} onOpenChange={(o) => !o && setConfirming(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke access?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirming?.client_name?.trim() || "This app"} loses access to {serverTitle(confirming?.server ?? null)} at once and must sign in again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={revoking}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={revoking} onClick={(e) => { e.preventDefault(); revoke() }}>
              {revoking && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Revoke
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
