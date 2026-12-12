import { getWhatsAppTemplates } from "@/app/whatsapp-actions"
import { TemplatesClient } from "@/components/templates-client"

export const dynamic = 'force-dynamic'

export default async function WhatsAppTemplatesPage() {
  const templates = await getWhatsAppTemplates()

  return <TemplatesClient templates={templates} />
}
