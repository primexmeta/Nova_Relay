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
import { Plus, Mail, MessageCircle } from "lucide-react";
import { formatTs } from "@/components/log-table";

export type ContactType = "whatsapp" | "email";

export interface BaseContact {
  id: string;
  name?: string | null;
  created_at?: string;
  custom_fields?: Record<string, any> | null;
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

export interface EmailContact extends BaseContact {
  email: string;
  audience_id?: string | null;
  ai_auto_reply?: boolean;
  updated_at?: string;
}

interface ContactTableProps {
  type: ContactType;
  contacts: WhatsAppContact[] | EmailContact[];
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
  type,
  contacts,
  onAddContact,
  onToggleAiReply,
  emptyMessage,
}: ContactTableProps) {
  const [loadingToggles, setLoadingToggles] = useState<Set<string>>(new Set());

  const isWhatsApp = type === "whatsapp";
  const Icon = isWhatsApp ? MessageCircle : Mail;
  const title = isWhatsApp ? "WhatsApp Contacts" : "Email Contacts";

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
      <div className={`relative overflow-hidden rounded-xl bg-gradient-to-r p-4 ${isWhatsApp ? 'from-[#25D366] to-emerald-600' : 'from-blue-600 to-indigo-600'}`}>
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.1),transparent_70%)]" />
        <div className="relative flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center">
              <Icon className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">{title}</h1>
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
      <div className="border border-border rounded-xl bg-white overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="px-4 py-2.5 text-xs font-semibold">Name</TableHead>
              <TableHead className="px-4 py-2.5 text-xs font-semibold">
                {isWhatsApp ? "Phone Number" : "Email"}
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
                  colSpan={isWhatsApp ? (onToggleAiReply ? 7 : 6) : (onToggleAiReply ? 4 : 3)}
                  className="px-4 py-10 text-center text-sm text-muted-foreground"
                >
                  {emptyMessage || `No ${type} contacts found.`}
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
                        {isWhatsApp
                          ? (contact as WhatsAppContact).phone_number
                          : (contact as EmailContact).email}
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
                            checked={
                              isWhatsApp
                                ? (contact as WhatsAppContact).ai_auto_reply || false
                                : (contact as EmailContact).ai_auto_reply || false
                            }
                            onCheckedChange={() =>
                              handleToggle(
                                contact.id,
                                isWhatsApp
                                  ? (contact as WhatsAppContact).ai_auto_reply || false
                                  : (contact as EmailContact).ai_auto_reply || false
                              )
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
