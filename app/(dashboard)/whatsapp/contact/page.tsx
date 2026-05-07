import React from 'react';
import { getAllWhatsAppContacts } from "@/lib/contacts/contacts.action";
import { WhatsAppContactClient } from "@/components/whatsapp-contact-client";

export default async function WhatsAppContactPage() {
    const contacts = await getAllWhatsAppContacts();

    return <WhatsAppContactClient initialContacts={contacts} />;
}