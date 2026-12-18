"use client";

import React, { useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, MessageCircle, ListPlus, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { formatTs } from "@/components/log-table";

export interface BaseContact {
  id: string;
  name?: string | null;
  created_at?: string;
  custom_fields?: Record<string, unknown> | null;
}

export interface WhatsAppContact extends BaseContact {
  phone_number: string;
  company_name?: string | null;
  status?: string | null;
  audience_id?: string | null;
  subscription_status?: string;
  source?: string | null;
  ai_auto_reply?: boolean;
  /** the audiences this number is in (General first) */
  audiences?: string[];
  email?: string | null;
  /** bots are paused for this person (someone replied) until then */
  ai_paused_until?: string | null;
}

const PAGE = 200;

interface ContactTableProps {
  contacts: WhatsAppContact[];
  onAddContact?: () => void;
  onToggleAiReply?: (contactId: string, enabled: boolean) => Promise<void>;
  emptyMessage?: string;
  /** shows tick boxes and a "Create audience" button; gets the ticked contacts (empty = none ticked) */
  onCreateAudience?: (selected: WhatsAppContact[]) => void;
  /** the ticked ids, when the parent keeps them */
  selectedIds?: Set<string>;
  onSelectedIdsChange?: (ids: Set<string>) => void;
}

export function ContactTable({
  contacts,
  onAddContact,
  onToggleAiReply,
  emptyMessage,
  onCreateAudience,
  selectedIds,
  onSelectedIdsChange,
}: ContactTableProps) {
  const [loadingToggles, setLoadingToggles] = useState<Set<string>>(new Set());
  const [ownSelected, setOwnSelected] = useState<Set<string>>(new Set());
  const selected = selectedIds ?? ownSelected;
  const setSelected = onSelectedIdsChange ?? setOwnSelected;
  const selectable = Boolean(onCreateAudience);
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const term = search.trim().toLowerCase();
  const digits = term.replace(/\D/g, "");
  const shown = term
    ? contacts.filter(
        (c) =>
          (c.name ?? "").toLowerCase().includes(term) ||
          (c.email ?? "").toLowerCase().includes(term) ||
          (digits.length > 0 && c.phone_number.includes(digits)) ||
          (c.audiences ?? []).some((a) => a.toLowerCase().includes(term)),
      )
    : contacts;
  const visible = shown.slice(0, limit);
  const allTicked = shown.length > 0 && shown.every((c) => selected.has(c.id));
  const someTicked = !allTicked && shown.some((c) => selected.has(c.id));
  // select-all picks everyone the search shows, not only the rows drawn so far
  const toggleAll = () => {
    const next = new Set(selected);
    if (allTicked) shown.forEach((c) => next.delete(c.id));
    else shown.forEach((c) => next.add(c.id));
    setSelected(next);
  };
  const toggleOne = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };
  const pickedCount = contacts.filter((c) => selected.has(c.id)).length;
  const hasAudiences = contacts.some((c) => c.audiences !== undefined);
  const columns = 3 + (hasAudiences ? 1 : 0) + (onToggleAiReply ? 1 : 0) + (selectable ? 1 : 0);


  const handleToggle = async (contactId: string, currentValue: boolean) => {
    if (!onToggleAiReply) return;

    setLoadingToggles((prev) => new Set(prev).add(contactId));
    try {
      await onToggleAiReply(contactId, !currentValue);
    } finally {
      setLoadingToggles((prev) => {
        const newSet = new Set(prev);
        newSet.delete(contactId);
        return newSet;
      });
    }
  };

  return (
    <div className="w-full space-y-5">
      {/* Header */}
      <div className="relative overflow-hidden rounded-xl nova-hero p-4">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.1),transparent_70%)]" />
        <div className="relative flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center">
              <MessageCircle className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">WhatsApp Contacts</h1>
              <p className="text-white/80 text-sm">
                {contacts.length} contact{contacts.length !== 1 ? "s" : ""}
                {hasAudiences && " · everyone in your contacts and audiences"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
          {onCreateAudience && (
            <Button
              onClick={() => onCreateAudience(contacts.filter((c) => selected.has(c.id)))}
              className="bg-white/15 text-white border border-white/40 hover:bg-white/25"
              size="sm"
              disabled={contacts.length === 0}
            >
              <ListPlus className="h-4 w-4 mr-1.5" />
              {pickedCount ? `Create audience (${pickedCount})` : "Create audience"}
            </Button>
          )}
          {onAddContact && (
            <Button
              onClick={onAddContact}
              className="bg-white text-foreground hover:bg-white/90"
              size="sm"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Add Contact
            </Button>
          )}
          </div>
        </div>
      </div>

      {contacts.length > 0 && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setLimit(PAGE);
            }}
            placeholder="Search by name, number, email or audience"
            className="pl-9"
            aria-label="Search contacts"
          />
          {term && (
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
              {shown.length} of {contacts.length}
            </span>
          )}
        </div>
      )}

      {/* Table */}
      <div className="border border-border rounded-xl bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              {selectable && (
                <TableHead className="table-select-cell w-10 px-4 py-2.5">
                  <Checkbox
                    checked={allTicked ? true : someTicked ? "indeterminate" : false}
                    onCheckedChange={toggleAll}
                    aria-label="Pick all contacts"
                    disabled={contacts.length === 0}
                  />
                </TableHead>
              )}
              <TableHead className="px-4 py-2.5 text-xs font-semibold">Name</TableHead>
              <TableHead className="px-4 py-2.5 text-xs font-semibold">
                Phone Number
              </TableHead>
              {hasAudiences && <TableHead className="px-4 py-2.5 text-xs font-semibold">Audiences</TableHead>}
              <TableHead className="px-4 py-2.5 text-xs font-semibold">Created</TableHead>
              {onToggleAiReply && (
                <TableHead className="px-4 py-2.5 text-xs font-semibold text-center">
                  AI Auto Reply
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={columns}
                  className="px-4 py-10 text-center text-sm text-muted-foreground"
                >
                  {term ? "Nobody matches that search." : emptyMessage || "No WhatsApp contacts found."}
                </TableCell>
              </TableRow>
            ) : (
              visible.map((contact) => {
                const isLoading = loadingToggles.has(contact.id);
                
                return (
                  <TableRow key={contact.id} data-state={selected.has(contact.id) ? "selected" : undefined}>
                    {selectable && (
                      <TableCell className="table-select-cell w-10 px-4 py-2.5">
                        <Checkbox
                          checked={selected.has(contact.id)}
                          onCheckedChange={() => toggleOne(contact.id)}
                          aria-label={`Pick ${contact.name || contact.phone_number}`}
                        />
                      </TableCell>
                    )}
                    <TableCell className="px-4 py-2.5">
                      <span className="font-medium text-foreground text-sm">
                        {contact.name || "—"}
                      </span>
                      {contact.email && <span className="block text-xs text-muted-foreground">{contact.email}</span>}
                    </TableCell>
                    <TableCell className="px-4 py-2.5">
                      <span className="font-mono text-xs text-muted-foreground">
                        {contact.phone_number}
                      </span>
                    </TableCell>
                    {hasAudiences && (
                      <TableCell className="px-4 py-2.5">
                        <div className="flex flex-wrap justify-center gap-1">
                          {(contact.audiences ?? []).length === 0 ? (
                            <span className="text-xs text-muted-foreground">—</span>
                          ) : (
                            (contact.audiences ?? []).map((a) => (
                              <span key={a} className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                                {a}
                              </span>
                            ))
                          )}
                          {contact.subscription_status === "unsubscribed" && (
                            <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:bg-red-500/15 dark:text-red-300">Unsubscribed</span>
                          )}
                        </div>
                      </TableCell>
                    )}
                    <TableCell className="px-4 py-2.5">
                      <span className="text-xs text-muted-foreground">
                        {formatTs(contact.created_at || null) || "—"}
                      </span>
                    </TableCell>
                    {onToggleAiReply && (
                      <TableCell className="px-4 py-2.5 text-center">
                        <div className="flex flex-col items-center justify-center gap-0.5">
                          <Switch
                            checked={contact.ai_auto_reply || false}
                            onCheckedChange={() =>
                              handleToggle(contact.id, contact.ai_auto_reply || false)
                            }
                            disabled={isLoading}
                          />
                          {contact.ai_paused_until && contact.ai_auto_reply && (
                            <span className="text-[10px] text-amber-700 dark:text-amber-300" title="Someone replied in this chat, so bots wait">
                              paused until {formatTs(contact.ai_paused_until)}
                            </span>
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
        {shown.length > visible.length && (
          <div className="flex items-center justify-center gap-3 border-t border-border px-4 py-3 text-xs text-muted-foreground">
            Showing {visible.length} of {shown.length}
            <Button variant="outline" size="sm" onClick={() => setLimit((n) => n + PAGE * 5)}>
              Show more
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
