import { getSmsAudiences } from "@/app/sms-actions"
import { SMSAudiencesClient } from "@/components/sms-audiences-client"

export const dynamic = 'force-dynamic'

export default async function SMSAudiencesPage() {
  const audiences = await getSmsAudiences()
  return <SMSAudiencesClient audiences={audiences} />
}
