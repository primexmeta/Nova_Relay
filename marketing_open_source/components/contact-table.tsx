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
import { Badge } from "@/components/ui/badge";
import { Plus, MessageCircle } from "lucide-react";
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
}

const STATUS_COLORS: Record<string, string> = {
  new: "bg-blue-100 text-blue-700",
  active: "bg-green-100 text-green-700",
  inactive: "bg-gray-100 text-gray-600",
  subscribed: "bg-emerald-100 text-emerald-700",
  unsubscribed: "bg-red-100 text-red-700",
};

export function ContactTable({
  contacts,
  onAddContact,
  onToggleAiReply,
  emptyMessage,
}: ContactTableProps) {
  const [loadingToggles, setLoadingToggles] = useState<Set<string>>(new Set());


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
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r p-4 from-[#25D366] to-emerald-600">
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

      {/* Table */}
      <div className="border border-border rounded-xl bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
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
                  colSpan={onToggleAiReply ? 4 : 3}
                  className="px-4 py-10 text-center text-sm text-muted-foreground"
                >
                  {emptyMessage || "No WhatsApp contacts found."}
                </TableCell>
              </TableRow>
            ) : (
              contacts.map((contact) => {
                const isLoading = loadingToggles.has(contact.id);
                
                return (
                  <TableRow key={contact.id}>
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
