import { getWhatsAppAudiences } from "@/app/whatsapp-actions"
import { AudiencesClient } from "@/components/audiences-client"

export const dynamic = 'force-dynamic'

export default async function WhatsAppAudiencesPage() {
  const audiences = await getWhatsAppAudiences()

  return <AudiencesClient audiences={audiences} />
}
