import React from "react";
import { getAllEmailContacts } from "@/lib/contacts/contacts.action";
import { EmailContactClient } from "@/components/email-contact-client";

export default async function ContactPage() {
    const contacts = await getAllEmailContacts();

    return <EmailContactClient initialContacts={contacts}/>;
}