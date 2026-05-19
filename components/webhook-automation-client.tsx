"use client";

import { useState, useMemo, useTransition } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import {
  Webhook,
  Plus,
  Search,
  Phone,
  User,
  Calendar,
  Pencil,
  Trash2,
  Loader2,
  Users,
  CheckCircle2,
  XCircle,
  Power,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { WebhookContactDialog } from "@/components/webhook-contact-dialog";
import {
  deleteWebhookContact,
  toggleWebhookContactStatus,
  type WebhookContact,
} from "@/lib/webhook/webhook-contact.action";

const ITEMS_PER_PAGE = 10;

function formatDate(ts: string) {
  return new Date(ts).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

interface WebhookAutomationClientProps {
  initialContacts: WebhookContact[];
}

export function WebhookAutomationClient({
  initialContacts,
}: WebhookAutomationClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editContact, setEditContact] = useState<WebhookContact | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WebhookContact | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  // Track which contact id is currently being toggled (for per-row loading state)
  const [togglingId, setTogglingId] = useState<number | null>(null);

  // Filtered + paginated contacts
  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase();
    if (!q) return initialContacts;
    return initialContacts.filter(
      (c) =>
        c.username.toLowerCase().includes(q) ||
        c.contact_number.toLowerCase().includes(q)
    );
  }, [initialContacts, searchQuery]);

  const activeCount = initialContacts.filter((c) => c.is_active).length;
  const inactiveCount = initialContacts.length - activeCount;

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const paginated = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  function handleSearchChange(value: string) {
    setSearchQuery(value);
    setPage(1);
  }

  function openEdit(contact: WebhookContact) {
    setEditContact(contact);
  }

  function openDelete(contact: WebhookContact) {
    setDeleteTarget(contact);
    setIsDeleteDialogOpen(true);
  }

  function handleDelete() {
    if (!deleteTarget) return;
    startTransition(async () => {
      const result = await deleteWebhookContact(deleteTarget.id);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success(result.success);
        setIsDeleteDialogOpen(false);
        setDeleteTarget(null);
        router.refresh();
      }
    });
  }

  function handleToggleStatus(contact: WebhookContact) {
    setTogglingId(contact.id);
    startTransition(async () => {
      const result = await toggleWebhookContactStatus(contact.id, !contact.is_active);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success(result.success);
        router.refresh();
      }
      setTogglingId(null);
    });
  }

  return (
    <div className="w-full space-y-5">
      {/* Header banner */}
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-[#25D366] to-emerald-600 p-4">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.1),transparent_70%)]" />
        <div className="relative flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
              <Webhook className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">Webhook Automation</h1>
              <p className="text-white/80 text-sm">
                Manage contacts for webhook-triggered automation flows
              </p>
            </div>
          </div>
          <Button
            onClick={() => setIsAddOpen(true)}
            size="sm"
            className="gap-1.5 font-medium bg-white text-[#25D366] hover:bg-white/90 shadow-sm h-8 text-xs shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Contact
          </Button>
        </div>
      </div>

      {/* Stats cards */}
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
        <div className="bg-white rounded-xl border border-border/60 p-4 hover:border-emerald-200 transition-colors">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-emerald-50 flex items-center justify-center">
              <Users className="h-4 w-4 text-emerald-600" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Total Contacts</p>
              <p className="text-2xl font-bold text-foreground">{initialContacts.length}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-border/60 p-4 hover:border-emerald-200 transition-colors">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-green-50 flex items-center justify-center">
              <CheckCircle2 className="h-4 w-4 text-green-600" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Active</p>
              <p className="text-2xl font-bold text-foreground">{activeCount}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-border/60 p-4 hover:border-slate-200 transition-colors">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-slate-50 flex items-center justify-center">
              <XCircle className="h-4 w-4 text-slate-400" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Inactive</p>
              <p className="text-2xl font-bold text-foreground">{inactiveCount}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Search + Table card */}
      <div className="bg-white rounded-xl border border-border/60 overflow-hidden">
        {/* Search bar */}
        <div className="px-4 py-3 border-b border-border/60">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by username or number..."
              className="pl-9 h-9 text-sm"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent border-b border-border/60 bg-gray-50/50">
                <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5" />
                    Username
                  </div>
                </TableHead>
                <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5" />
                    Contact Number
                  </div>
                </TableHead>
                <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <Power className="h-3.5 w-3.5" />
                    Status
                  </div>
                </TableHead>
                <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" />
                    Created At
                  </div>
                </TableHead>
                <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground w-[110px]">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginated.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-40 text-center">
                    <div className="flex flex-col items-center gap-3 text-muted-foreground">
                      <div className="h-12 w-12 rounded-full bg-muted/40 flex items-center justify-center">
                        <Users className="h-6 w-6 opacity-40" />
                      </div>
                      <p className="text-sm font-medium">
                        {searchQuery ? "No contacts match your search." : "No webhook contacts yet."}
                      </p>
                      {!searchQuery && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setIsAddOpen(true)}
                          className="gap-1.5 mt-1"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add your first contact
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                paginated.map((contact) => (
                  <TableRow
                    key={contact.id}
                    className="border-b border-border/40 last:border-0 hover:bg-gray-50/50"
                  >
                    <TableCell className="py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-[#25D366]/10 to-[#128C7E]/10 flex items-center justify-center">
                          <User className="h-3.5 w-3.5 text-[#25D366]" />
                        </div>
                        <span className="text-sm font-medium">{contact.username}</span>
                      </div>
                    </TableCell>
                    <TableCell className="py-3">
                      <div className="flex items-center gap-2">
                        <Phone className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span className="text-sm font-mono">{contact.contact_number}</span>
                      </div>
                    </TableCell>
                    {/* ── Status column ── */}
                    <TableCell className="py-3">
                      {contact.is_active ? (
                        <Badge className="gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-50 text-[11px] font-medium px-2 py-0.5">
                          <CheckCircle2 className="h-3 w-3" />
                          Active
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="gap-1 text-slate-500 border-slate-200 text-[11px] font-medium px-2 py-0.5">
                          <XCircle className="h-3 w-3" />
                          Inactive
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="py-3">
                      <span className="text-sm text-muted-foreground">
                        {formatDate(contact.created_at)}
                      </span>
                    </TableCell>
                    {/* ── Actions column ── */}
                    <TableCell className="py-3">
                      <div className="flex items-center gap-1">
                        {/* Toggle Active / Inactive */}
                        <Button
                          size="icon"
                          variant="ghost"
                          className={`h-7 w-7 ${
                            contact.is_active
                              ? "text-emerald-600 hover:text-slate-500"
                              : "text-slate-400 hover:text-emerald-600"
                          }`}
                          onClick={() => handleToggleStatus(contact)}
                          disabled={togglingId === contact.id || isPending}
                          title={contact.is_active ? "Deactivate automation" : "Activate automation"}
                        >
                          {togglingId === contact.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Power className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        {/* Edit */}
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-foreground"
                          onClick={() => openEdit(contact)}
                          title="Edit contact"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        {/* Delete */}
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          onClick={() => openDelete(contact)}
                          title="Delete contact"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border/60">
            <p className="text-xs text-muted-foreground">
              Showing{" "}
              <span className="font-medium">
                {(page - 1) * ITEMS_PER_PAGE + 1}–
                {Math.min(page * ITEMS_PER_PAGE, filtered.length)}
              </span>{" "}
              of <span className="font-medium">{filtered.length}</span> contacts
            </p>
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs"
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <span className="text-xs text-muted-foreground px-2">
                Page {page} of {totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs"
                disabled={page === totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Add Contact dialog */}
      <WebhookContactDialog
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
        contact={null}
      />

      {/* Edit Contact dialog */}
      <WebhookContactDialog
        open={!!editContact}
        onOpenChange={(open) => { if (!open) setEditContact(null); }}
        contact={editContact}
      />

      {/* Delete Confirmation dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Delete Contact</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{" "}
              <span className="font-semibold">{deleteTarget?.username}</span> (
              {deleteTarget?.contact_number})? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setIsDeleteDialogOpen(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={isPending}
              className="gap-1.5"
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
