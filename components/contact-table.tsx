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
import { Plus, MessageCircle, ListPlus } from "lucide-react";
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
}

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
  const allTicked = contacts.length > 0 && contacts.every((c) => selected.has(c.id));
  const someTicked = !allTicked && contacts.some((c) => selected.has(c.id));
  const toggleAll = () => setSelected(allTicked ? new Set() : new Set(contacts.map((c) => c.id)));
  const toggleOne = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };
  const pickedCount = contacts.filter((c) => selected.has(c.id)).length;
  const columns = 3 + (onToggleAiReply ? 1 : 0) + (selectable ? 1 : 0);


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
              <TableHead className="px-4 py-2.5 text-xs font-semibold">Created</TableHead>
              {onToggleAiReply && (
                <TableHead className="px-4 py-2.5 text-xs font-semibold text-center">
                  AI Auto Reply
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {contacts.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={columns}
                  className="px-4 py-10 text-center text-sm text-muted-foreground"
                >
                  {emptyMessage || "No WhatsApp contacts found."}
                </TableCell>
              </TableRow>
            ) : (
              contacts.map((contact) => {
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
                    </TableCell>
                    <TableCell className="px-4 py-2.5">
                      <span className="font-mono text-xs text-muted-foreground">
                        {contact.phone_number}
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-2.5">
                      <span className="text-xs text-muted-foreground">
                        {formatTs(contact.created_at || null) || "—"}
                      </span>
                    </TableCell>
                    {onToggleAiReply && (
                      <TableCell className="px-4 py-2.5 text-center">
                        <div className="flex items-center justify-center">
                          <Switch
                            checked={contact.ai_auto_reply || false}
                            onCheckedChange={() =>
                              handleToggle(contact.id, contact.ai_auto_reply || false)
                            }
                            disabled={isLoading}
                          />
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
