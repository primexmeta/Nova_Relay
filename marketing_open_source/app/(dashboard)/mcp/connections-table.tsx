"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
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
import { AppIcon, appKeyOf } from "@/components/brand/app-icon"
import { LocalTime } from "@/components/local-time"
import { ConnectionEditor } from "@/components/mcp/connection-editor"
import { summariseTools } from "@/lib/mcp/catalogue"
import type { McpConnection } from "@/server/oauth/src/connections"
import { revokeConnectionAction, saveConnectionToolsAction } from "./actions"

const nameOf = (c: McpConnection) => c.client_name?.trim() || "Unnamed app"

/** Apps signed in with OAuth: what each may use, how much it changed today, Edit and Revoke. */
export function ConnectionsTable({ connections, perAppLimit }: { connections: McpConnection[]; perAppLimit: number }) {
  const router = useRouter()
  const [editing, setEditing] = useState<McpConnection | null>(null)
  const [confirming, setConfirming] = useState<McpConnection | null>(null)
  const [revoking, setRevoking] = useState(false)

  async function revoke() {
    if (!confirming) return
    setRevoking(true)
    const r = await revokeConnectionAction(confirming.grant_id).catch(() => ({ error: "Could not revoke." }))
    setRevoking(false)
    setConfirming(null)
    if (r.error) toast.error(r.error)
    else toast.success("Access revoked. The app is signed out.")
    router.refresh()
  }

  if (connections.length === 0) {
    return <p className="text-sm text-muted-foreground">No app is connected.</p>
  }

  return (
    <>
      {/* phones: one card per app, so Edit and Revoke are never off-screen */}
      <ul className="grid gap-3 md:hidden">
        {connections.map((c) => (
          <li key={c.grant_id} className="rounded-lg border p-3 text-sm">
            <div className="flex min-w-0 items-center gap-3">
              <AppIcon app={appKeyOf(c.client_name)} className="size-9" />
              <div className="min-w-0">
                <div className="break-words font-medium text-foreground">{nameOf(c)}</div>
                <div className="truncate text-xs text-muted-foreground" title={c.client_id}>
                  {c.client_host ?? c.client_id}
                </div>
              </div>
            </div>
            <p className="mt-2 text-xs text-foreground">{summariseTools(c.tools)}</p>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
              <dt className="text-muted-foreground">Changes today</dt>
              <dd className="tabular-nums">
                {c.changes_today} / {perAppLimit}
              </dd>
              <dt className="text-muted-foreground">Connected</dt>
              <dd>
                <LocalTime iso={c.connected_at} />
              </dd>
              <dt className="text-muted-foreground">Last used</dt>
              <dd>{c.last_used_at ? <LocalTime iso={c.last_used_at} /> : "Never"}</dd>
            </dl>
            <div className="mt-3 flex gap-2">
              <Button type="button" variant="outline" size="sm" className="h-8 flex-1 text-xs" onClick={() => setEditing(c)}>
                Edit
              </Button>
              <Button type="button" variant="outline" size="sm" className="h-8 flex-1 text-xs text-destructive" onClick={() => setConfirming(c)}>
                Revoke
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>App</TableHead>
              <TableHead>Tools</TableHead>
              <TableHead>Changes today</TableHead>
              <TableHead>Connected</TableHead>
              <TableHead>Last used</TableHead>
              <TableHead>Edit</TableHead>
              <TableHead>Revoke</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {connections.map((c) => (
              <TableRow key={c.grant_id}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <AppIcon app={appKeyOf(c.client_name)} className="size-9" />
                    <div className="min-w-0">
                      <div className="font-medium text-foreground">{nameOf(c)}</div>
                      <div className="max-w-[240px] truncate text-xs text-muted-foreground" title={c.client_id}>
                        {c.client_host ?? c.client_id}
                      </div>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-xs">{summariseTools(c.tools)}</TableCell>
                <TableCell className="text-xs tabular-nums">
                  {c.changes_today} / {perAppLimit}
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs">
                  <LocalTime iso={c.connected_at} />
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs">{c.last_used_at ? <LocalTime iso={c.last_used_at} /> : "Never"}</TableCell>
                <TableCell>
                  <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={() => setEditing(c)}>
                    Edit
                  </Button>
                </TableCell>
                <TableCell>
                  <Button type="button" variant="outline" size="sm" className="h-8 text-xs text-destructive" onClick={() => setConfirming(c)}>
                    Revoke
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Edit what {editing ? nameOf(editing) : "this app"} can use</DialogTitle>
            <DialogDescription>Applies to its next call. The app does not need to sign in again.</DialogDescription>
          </DialogHeader>
          {editing ? (
            <ConnectionEditor
              key={editing.grant_id}
              appName={nameOf(editing)}
              initial={editing.tools}
              layout="page"
              submitLabel="Save"
              isUpdate
              onCancel={() => setEditing(null)}
              onSubmit={async (tools) => {
                const r = await saveConnectionToolsAction(editing.grant_id, tools)
                if (r.error) return { error: r.error }
                toast.success(`Saved. ${nameOf(editing)} now has ${summariseTools(r.connection?.tools ?? tools)}.`)
                setEditing(null)
                router.refresh()
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirming !== null} onOpenChange={(o) => !o && setConfirming(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke access?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirming ? nameOf(confirming) : "This app"} loses access at once and must sign in and be allowed again to come back.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={revoking}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={revoking}
              onClick={(e) => {
                e.preventDefault()
                revoke()
              }}
            >
              {revoking && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Revoke
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
