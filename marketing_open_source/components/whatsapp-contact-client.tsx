"use client";

import { ContactTable, WhatsAppContact } from "@/components/contact-table";
import { AddWhatsAppContactDialog } from "@/components/add-whatsapp-contact-dialog";
import { toogleOnAiReply } from "@/lib/contacts/contacts.action";
import { useState } from "react";
import { useRouter } from "next/navigation";

interface WhatsAppContactClientProps {
  initialContacts: WhatsAppContact[];
}

export function WhatsAppContactClient({ initialContacts }: WhatsAppContactClientProps) {
  const router = useRouter();
  const [contacts] = useState<WhatsAppContact[]>(initialContacts);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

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
        type="whatsapp"
        contacts={contacts}
        onAddContact={handleAddContact}
        onToggleAiReply={handleToggleAiReply}
        emptyMessage="No WhatsApp contacts yet. Add your first contact to get started."
      />
      <AddWhatsAppContactDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
      />
    </>
  );
}
