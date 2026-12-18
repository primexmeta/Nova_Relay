"use client";

import { ContactTable, WhatsAppContact } from "@/components/contact-table";
import { AddWhatsAppContactDialog } from "@/components/add-whatsapp-contact-dialog";
import { CreateAudienceDialog } from "@/components/create-audience-dialog";
import { toogleOnAiReply } from "@/lib/contacts/contacts.action";
import { useState } from "react";
import { useRouter } from "next/navigation";

interface WhatsAppContactClientProps {
  initialContacts: WhatsAppContact[];
}

export function WhatsAppContactClient({ initialContacts }: WhatsAppContactClientProps) {
  const router = useRouter();
  const contacts = initialContacts;
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [audienceOpen, setAudienceOpen] = useState(false);
  const picked = contacts.filter((c) => selectedIds.has(c.id));

  const handleAddContact = () => {
    setIsDialogOpen(true);
  };

  const handleToggleAiReply = async (contactId: string, enabled: boolean) => {
    try {
      await toogleOnAiReply(contactId, enabled);
      router.refresh();
    } catch (error) {
      console.error("Error toggling AI reply:", error);
    }
  };

  return (
    <>
      <ContactTable
        contacts={contacts}
        onAddContact={handleAddContact}
        onToggleAiReply={handleToggleAiReply}
        onCreateAudience={() => setAudienceOpen(true)}
        selectedIds={selectedIds}
        onSelectedIdsChange={setSelectedIds}
        emptyMessage="No WhatsApp contacts yet. Add your first contact to get started."
      />
      <AddWhatsAppContactDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
      />
      <CreateAudienceDialog
        open={audienceOpen}
        onOpenChange={setAudienceOpen}
        selected={picked}
        all={contacts}
        onDone={() => setSelectedIds(new Set())}
      />
    </>
  );
}
