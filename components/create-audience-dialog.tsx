"use client"

// "Create audience" on the Contacts page: the picked contacts (or all of them) become a new audience for campaigns,
// or a new WhatsApp group with them as members.

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, ListPlus, UsersRound } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { createAudienceFromContacts, createWhatsAppGroupFromContacts } from "@/app/contact-group-actions"
import { confirmAction } from "@/components/confirm-dialog"

export type DialogContact = { id: string; phone_number: string; name?: string | null }

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** the ticked contacts; empty means "all contacts" */
  selected: DialogContact[]
  all: DialogContact[]
  /** called after something was made, to clear the ticks */
  onDone?: () => void
}

export function CreateAudienceDialog({ open, onOpenChange, selected, all, onDone }: Props) {
  const router = useRouter()
  const [tab, setTab] = useState<"audience" | "group">("audience")
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [pending, startTransition] = useTransition()
  const people = selected.length ? selected : all
  const who = selected.length ? `${selected.length} picked contact${selected.length === 1 ? "" : "s"}` : `all ${all.length} contact${all.length === 1 ? "" : "s"}`

  const close = () => {
    setName("")
    setDescription("")
    onOpenChange(false)
  }

  const submit = () => {
    const contacts = people.map((p) => ({ phone_number: p.phone_number, name: p.name ?? null }))
    startTransition(async () => {
      if (tab === "audience") {
        const r = await createAudienceFromContacts({ name, description, contacts })
        if (!r.ok) return void toast.error(r.error)
        toast.success(`Audience "${name.trim()}" created with ${r.added} contact${r.added === 1 ? "" : "s"}`, {
          action: { label: "Open", onClick: () => router.push(`/whatsapp/audiences/${r.id}`) },
        })
      } else {
        const go = await confirmAction({
          title: `Create the WhatsApp group "${name.trim()}"?`,
          description: `${who} will be added to a new group on your WhatsApp and get a notification. This really happens on WhatsApp.`,
          confirmLabel: "Create group",
        })
        if (!go) return
        const r = await createWhatsAppGroupFromContacts({ title: name, contacts })
        if (!r.ok) return void toast.error(r.error)
        toast.success(`Group "${r.title}" created with ${r.added} member${r.added === 1 ? "" : "s"}`)
      }
      close()
      onDone?.()
      router.refresh()
    })
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!pending && !v) close() }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Create from contacts</DialogTitle>
          <DialogDescription>Uses {who}. Tick contacts in the list first to use only those.</DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => setTab(v as "audience" | "group")}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="audience" className="gap-1.5"><ListPlus className="h-4 w-4" />New audience</TabsTrigger>
            <TabsTrigger value="group" className="gap-1.5"><UsersRound className="h-4 w-4" />New WhatsApp group</TabsTrigger>
          </TabsList>

          <TabsContent value="audience" className="space-y-3 pt-3">
            <p className="text-xs text-muted-foreground">A list you can send campaigns to. Nothing is sent now.</p>
            <div className="space-y-1.5">
              <Label htmlFor="ca-name">Audience name</Label>
              <Input id="ca-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Diwali offer list" maxLength={120} autoFocus />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ca-desc">Description (optional)</Label>
              <Textarea id="ca-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Who is in it and why" />
            </div>
          </TabsContent>

          <TabsContent value="group" className="space-y-3 pt-3">
            <p className="text-xs text-muted-foreground">A real WhatsApp group on your number, with these people as members. Your number must be linked.</p>
            <div className="space-y-1.5">
              <Label htmlFor="cg-name">Group name</Label>
              <Input id="cg-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bloom Bakery regulars" maxLength={100} />
            </div>
          </TabsContent>
        </Tabs>

        <div className="max-h-28 overflow-y-auto rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
          {people.slice(0, 50).map((p) => p.name || `+${p.phone_number.replace(/^\+/, "")}`).join(", ")}
          {people.length > 50 && ` and ${people.length - 50} more`}
          {people.length === 0 && "No contacts yet."}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={pending}>Cancel</Button>
          <Button onClick={submit} disabled={pending || !name.trim() || people.length === 0}>
            {pending && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
            {tab === "audience" ? "Create audience" : "Create group"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
