"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { bulkDeleteWhatsAppContacts, bulkUnsubscribeWhatsAppContacts, type WhatsAppContact } from "@/app/whatsapp-actions"
import { WhatsAppContactActions } from "@/components/whatsapp-contact-actions"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Phone, Building, Link, Trash2, UserX, Loader2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { Checkbox } from "@/components/ui/checkbox"

/** Where a contact came from, in words (the General audience fills itself from these). */
const SOURCE_LABEL: Record<string, string> = {
  whatsapp_contacts: "Phone contacts",
  whatsapp_chat: "WhatsApp chat",
  contacts_page: "Contacts page",
  audience: "Another audience",
}
const emailOf = (c: WhatsAppContact): string | null => {
  const e = c.custom_fields?.email
  return typeof e === "string" && e.includes("@") ? e : null
}
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter
} from "@/components/ui/dialog"

export function WhatsAppContactsTable({ contacts }: { contacts: WhatsAppContact[] }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [selectedContacts, setSelectedContacts] = useState<Set<string>>(new Set())
  const [isBulkDeleteDialogOpen, setIsBulkDeleteDialogOpen] = useState(false)
  const [isBulkUnsubscribeDialogOpen, setIsBulkUnsubscribeDialogOpen] = useState(false)

  const isAllSelected = contacts.length > 0 && selectedContacts.size === contacts.length
  const isIndeterminate = selectedContacts.size > 0 && selectedContacts.size < contacts.length

  function toggleSelectAll() {
    if (isAllSelected) {
      setSelectedContacts(new Set())
    } else {
      setSelectedContacts(new Set(contacts.map(c => c.id)))
    }
  }

  function toggleSelectContact(contactId: string) {
    const newSelected = new Set(selectedContacts)
    if (newSelected.has(contactId)) {
      newSelected.delete(contactId)
    } else {
      newSelected.add(contactId)
    }
    setSelectedContacts(newSelected)
  }

  function handleBulkDelete() {
    startTransition(async () => {
      const result = await bulkDeleteWhatsAppContacts(Array.from(selectedContacts))
      if (result.error) {
        toast.error(result.error)
      } else {
        toast.success(result.success)
        setSelectedContacts(new Set())
        setIsBulkDeleteDialogOpen(false)
        router.refresh()
      }
    })
  }

  function handleBulkUnsubscribe() {
    startTransition(async () => {
      const result = await bulkUnsubscribeWhatsAppContacts(Array.from(selectedContacts))
      if (result.error) {
        toast.error(result.error)
      } else {
        toast.success(result.success)
        setSelectedContacts(new Set())
        setIsBulkUnsubscribeDialogOpen(false)
        router.refresh()
      }
    })
  }

  const subscribedSelectedCount = Array.from(selectedContacts).filter(id => {
    const contact = contacts.find(c => c.id === id)
    return contact?.subscription_status === 'subscribed'
  }).length

  return (
    <>
      {/* Bulk Actions Bar */}
      {selectedContacts.size > 0 && (
        <div className="mb-4 flex items-center justify-between gap-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-blue-900">
              {selectedContacts.size} contact{selectedContacts.size > 1 ? 's' : ''} selected
            </span>
          </div>
          <div className="flex items-center gap-2">
            {subscribedSelectedCount > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setIsBulkUnsubscribeDialogOpen(true)}
                className="gap-1.5 border-orange-300 bg-card text-orange-700 hover:bg-orange-50"
              >
                <UserX className="h-4 w-4" />
                Unsubscribe ({subscribedSelectedCount})
              </Button>
            )}
            <Button
              size="sm"
              variant="destructive"
              onClick={() => setIsBulkDeleteDialogOpen(true)}
              className="gap-1.5"
            >
              <Trash2 className="h-4 w-4" />
              Delete ({selectedContacts.size})
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelectedContacts(new Set())}
            >
              Clear
            </Button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent border-b border-border/60 bg-gray-50/50">
              <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground w-[50px]">
                <Checkbox
                  checked={isAllSelected}
                  onCheckedChange={toggleSelectAll}
                  aria-label="Select all contacts"
                  className={isIndeterminate ? "data-[state=checked]:bg-primary" : ""}
                />
              </TableHead>
              <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Phone</TableHead>
              <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Name</TableHead>
              <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Company</TableHead>
              <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Source</TableHead>
              <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Status</TableHead>
              <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground w-[50px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {contacts.map((contact) => (
              <TableRow key={contact.id} className="border-b border-border/40 last:border-0 hover:bg-gray-50/50">
                <TableCell className="py-2.5">
                  <Checkbox
                    checked={selectedContacts.has(contact.id)}
                    onCheckedChange={() => toggleSelectContact(contact.id)}
                    aria-label={`Select ${contact.phone_number}`}
                  />
                </TableCell>
                <TableCell className="py-2.5">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-[#25D366]/10 to-[#128C7E]/10 flex items-center justify-center">
                      <Phone className="h-3.5 w-3.5 text-[#25D366]" />
                    </div>
                    <span className="font-mono text-sm">{contact.phone_number}</span>
                  </div>
                </TableCell>
                <TableCell className="py-2.5 text-sm font-medium">
                  {contact.name || <span className="text-muted-foreground/50">—</span>}
                  {emailOf(contact) && <div className="text-xs font-normal text-muted-foreground truncate max-w-56">{emailOf(contact)}</div>}
                </TableCell>
                <TableCell className="py-2.5 text-sm">
                  {contact.company_name ? (
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <Building className="h-3.5 w-3.5" />
                      <span>{contact.company_name}</span>
                    </div>
                  ) : (
                    <span className="text-muted-foreground/50">—</span>
                  )}
                </TableCell>
                <TableCell className="py-2.5 text-sm">
                  {contact.source ? (
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <Link className="h-3.5 w-3.5" />
                      <span>{SOURCE_LABEL[contact.source] ?? contact.source}</span>
                    </div>
                  ) : (
                    <span className="text-muted-foreground/50">—</span>
                  )}
                </TableCell>
                <TableCell className="py-2.5">
                  <Badge
                    variant={contact.subscription_status === 'subscribed' ? 'default' : 'secondary'}
                    className={`text-[10px] font-medium px-2 py-0.5 ${contact.subscription_status === 'subscribed'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-gray-100 text-gray-600 border border-gray-200'
                      }`}
                  >
                    {contact.subscription_status}
                  </Badge>
                </TableCell>
                <TableCell className="py-2.5">
                  <WhatsAppContactActions contact={contact} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Bulk Delete Dialog */}
      <Dialog open={isBulkDeleteDialogOpen} onOpenChange={setIsBulkDeleteDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Delete {selectedContacts.size} Contact{selectedContacts.size > 1 ? 's' : ''}</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete {selectedContacts.size} contact{selectedContacts.size > 1 ? 's' : ''}? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-muted-foreground">
              This will permanently remove the selected contacts from your audience.
            </p>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsBulkDeleteDialogOpen(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleBulkDelete}
              disabled={isPending}
            >
              {isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                <>
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete {selectedContacts.size} Contact{selectedContacts.size > 1 ? 's' : ''}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Unsubscribe Dialog */}
      <Dialog open={isBulkUnsubscribeDialogOpen} onOpenChange={setIsBulkUnsubscribeDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Unsubscribe {subscribedSelectedCount} Contact{subscribedSelectedCount > 1 ? 's' : ''}</DialogTitle>
            <DialogDescription>
              This will mark {subscribedSelectedCount} contact{subscribedSelectedCount > 1 ? 's' : ''} as unsubscribed. They will not receive future campaigns.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-muted-foreground">
              {subscribedSelectedCount < selectedContacts.size && (
                <span className="block mb-2 text-amber-600">
                  Note: Only {subscribedSelectedCount} of {selectedContacts.size} selected contacts are currently subscribed.
                </span>
              )}
              Unsubscribed contacts can be re-subscribed later if needed.
            </p>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsBulkUnsubscribeDialogOpen(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleBulkUnsubscribe}
              disabled={isPending}
              className="bg-orange-600 hover:bg-orange-700"
            >
              {isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Unsubscribing...
                </>
              ) : (
                <>
                  <UserX className="mr-2 h-4 w-4" />
                  Unsubscribe {subscribedSelectedCount} Contact{subscribedSelectedCount > 1 ? 's' : ''}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
