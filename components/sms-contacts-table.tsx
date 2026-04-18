"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { bulkDeleteSmsContacts, bulkUnsubscribeSmsContacts, type SmsContact } from "@/app/sms-actions"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Trash2, UserX, Loader2, Phone } from "lucide-react"
import { useRouter } from "next/navigation"

export function SmsContactsTable({ contacts }: { contacts: SmsContact[] }) {
    const router = useRouter()
    const [isPending, startTransition] = useTransition()
    const [selected, setSelected] = useState<Set<string>>(new Set())
    const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
    const [bulkUnsubOpen, setBulkUnsubOpen] = useState(false)

    const isAllSelected = contacts.length > 0 && selected.size === contacts.length
    const isIndeterminate = selected.size > 0 && selected.size < contacts.length

    function toggleAll() {
        setSelected(isAllSelected ? new Set() : new Set(contacts.map(c => c.id)))
    }
    function toggleOne(id: string) {
        const next = new Set(selected)
        next.has(id) ? next.delete(id) : next.add(id)
        setSelected(next)
    }

    function handleBulkDelete() {
        startTransition(async () => {
            const result = await bulkDeleteSmsContacts(Array.from(selected))
            if (result.error) toast.error(result.error)
            else { toast.success(result.success); setSelected(new Set()); setBulkDeleteOpen(false); router.refresh() }
        })
    }

    function handleBulkUnsub() {
        startTransition(async () => {
            const result = await bulkUnsubscribeSmsContacts(Array.from(selected))
            if (result.error) toast.error(result.error)
            else { toast.success(result.success); setSelected(new Set()); setBulkUnsubOpen(false); router.refresh() }
        })
    }

    const subscribedSelectedCount = Array.from(selected).filter(id =>
        contacts.find(c => c.id === id)?.subscription_status === "subscribed"
    ).length

    return (
        <>
            {selected.size > 0 && (
                <div className="mb-4 flex items-center justify-between gap-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3">
                    <span className="text-sm font-medium text-blue-900">{selected.size} contact{selected.size > 1 ? "s" : ""} selected</span>
                    <div className="flex items-center gap-2">
                        {subscribedSelectedCount > 0 && (
                            <Button size="sm" variant="outline" onClick={() => setBulkUnsubOpen(true)} className="gap-1.5 border-orange-300 bg-white text-orange-700 hover:bg-orange-50">
                                <UserX className="h-4 w-4" />Unsubscribe ({subscribedSelectedCount})
                            </Button>
                        )}
                        <Button size="sm" variant="destructive" onClick={() => setBulkDeleteOpen(true)} className="gap-1.5">
                            <Trash2 className="h-4 w-4" />Delete ({selected.size})
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
                    </div>
                </div>
            )}

            <div className="overflow-x-auto">
                <Table>
                    <TableHeader>
                        <TableRow className="hover:bg-transparent border-b border-border/60 bg-gray-50/50">
                            <TableHead className="h-10 w-[50px]">
                                <Checkbox checked={isAllSelected} onCheckedChange={toggleAll} className={isIndeterminate ? "data-[state=checked]:bg-primary" : ""} />
                            </TableHead>
                            <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Phone</TableHead>
                            <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Name</TableHead>
                            <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Company</TableHead>
                            <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Source</TableHead>
                            <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Status</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {contacts.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={6} className="text-center py-12 text-muted-foreground text-sm">
                                    <Phone className="h-8 w-8 mx-auto mb-2 text-muted-foreground/30" />
                                    No contacts yet. Add contacts to get started.
                                </TableCell>
                            </TableRow>
                        ) : contacts.map((contact) => (
                            <TableRow key={contact.id} className="border-b border-border/40 last:border-0 hover:bg-gray-50/50">
                                <TableCell className="py-2.5">
                                    <Checkbox checked={selected.has(contact.id)} onCheckedChange={() => toggleOne(contact.id)} />
                                </TableCell>
                                <TableCell className="py-2.5 font-mono text-sm">{contact.phone_number}</TableCell>
                                <TableCell className="py-2.5 text-sm">{contact.name || <span className="text-muted-foreground/50">—</span>}</TableCell>
                                <TableCell className="py-2.5 text-sm">{contact.company_name || <span className="text-muted-foreground/50">—</span>}</TableCell>
                                <TableCell className="py-2.5 text-sm text-muted-foreground">{contact.source || <span className="text-muted-foreground/50">—</span>}</TableCell>
                                <TableCell className="py-2.5">
                                    <Badge variant={contact.subscription_status === "subscribed" ? "default" : "secondary"}
                                        className={contact.subscription_status === "subscribed" ? "bg-emerald-100 text-emerald-700 border-emerald-200 text-[10px]" : "bg-gray-100 text-gray-600 text-[10px]"}>
                                        {contact.subscription_status}
                                    </Badge>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>

            {/* Bulk Delete Dialog */}
            <Dialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete {selected.size} Contacts?</DialogTitle>
                        <DialogDescription>This action cannot be undone.</DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setBulkDeleteOpen(false)} disabled={isPending}>Cancel</Button>
                        <Button variant="destructive" onClick={handleBulkDelete} disabled={isPending} className="gap-2">
                            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}Delete
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Bulk Unsubscribe Dialog */}
            <Dialog open={bulkUnsubOpen} onOpenChange={setBulkUnsubOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Unsubscribe {subscribedSelectedCount} Contacts?</DialogTitle>
                        <DialogDescription>They will no longer receive SMS campaigns.</DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setBulkUnsubOpen(false)} disabled={isPending}>Cancel</Button>
                        <Button onClick={handleBulkUnsub} disabled={isPending} className="gap-2 bg-orange-600 hover:bg-orange-700 text-white">
                            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserX className="h-4 w-4" />}Unsubscribe
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}
