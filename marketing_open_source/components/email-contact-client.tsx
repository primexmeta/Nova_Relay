"use client";

import { ContactTable, EmailContact } from "@/components/contact-table";
import { AddEmailContactDialog } from "@/components/add-email-contact-dialog";
import { toogleOnEmailAiReply } from "@/lib/contacts/contacts.action";
import { useState } from "react";
import { useRouter } from "next/navigation";

interface EmailContactClientProps {
  initialContacts: EmailContact[];
}

export function EmailContactClient({ initialContacts }: EmailContactClientProps) {
  const router = useRouter();
  const [contacts] = useState<EmailContact[]>(initialContacts);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const handleAddContact = () => {
    setIsDialogOpen(true);
  };

  const handleToggleAiReply = async (contactId: string, enabled: boolean) => {
    try {
      await toogleOnEmailAiReply(contactId, enabled);
      router.refresh();
    } catch (error) {
      console.error("Error toggling AI reply:", error);
    }
  };

  return (
    <>
      <ContactTable
        type="email"
        contacts={contacts}
        onAddContact={handleAddContact}
        onToggleAiReply={handleToggleAiReply}
        emptyMessage="No email contacts yet. Add your first contact to get started."
      />
      <AddEmailContactDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
      />
    </>
  );
}
