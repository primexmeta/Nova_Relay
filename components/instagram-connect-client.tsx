"use client"

import { useTransition } from "react"
import { toast } from "sonner"
import { disconnectInstagramConnection } from "@/lib/instagram/automations.action"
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
import { Button } from "@/components/ui/button"

export function InstagramDisconnectButton({ connectionId, username }: { connectionId: string; username: string | null }) {
  const [pending, startTransition] = useTransition()

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="outline" disabled={pending}>
          {pending ? "Disconnecting…" : "Disconnect"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Disconnect @{username ?? "this account"}?</AlertDialogTitle>
          <AlertDialogDescription>
            Its automations stop running and the access token is deleted. The automations themselves are kept, so
            reconnecting the same account brings them back.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() =>
              startTransition(async () => {
                const result = await disconnectInstagramConnection(connectionId)
                if (result.error) toast.error(result.error)
                else toast.success("Instagram account disconnected")
              })
            }
          >
            Disconnect
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
