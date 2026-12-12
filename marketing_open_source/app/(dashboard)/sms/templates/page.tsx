import { getSmsTemplates } from "@/app/sms-actions"
import { SMSTemplatesClient } from "@/components/sms-templates-client"

export const dynamic = 'force-dynamic'

export default async function SMSTemplatesPage() {
  const templates = await getSmsTemplates()
  return <SMSTemplatesClient templates={templates} />
}
