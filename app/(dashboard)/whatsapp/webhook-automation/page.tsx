import { getAllWebhookContacts } from "@/lib/webhook/webhook-contact.action";
import { WebhookAutomationClient } from "@/components/webhook-automation-client";

export const dynamic = "force-dynamic";

export default async function WebhookAutomationPage() {
  const contacts = await getAllWebhookContacts();
  return <WebhookAutomationClient initialContacts={contacts} />;
}
