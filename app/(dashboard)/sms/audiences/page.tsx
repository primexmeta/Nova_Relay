import { SMSAudiencesClient } from "@/components/sms-audiences-client"

export const dynamic = 'force-dynamic'

export default async function SMSAudiencesPage() {
  // Mock data for initial UI development
  const mockAudiences = [
    {
      id: "sms-1",
      name: "VIP Customers",
      description: "Our most loyal customers with high purchase frequency.",
      is_group: true,
      created_at: new Date().toISOString(),
      contactCount: 1250
    },
    {
      id: "sms-2",
      name: "New Signups",
      description: "Users who joined in the last 30 days and opted in for SMS.",
      is_group: false,
      created_at: new Date(Date.now() - 86400000).toISOString(),
      contactCount: 450
    },
    {
      id: "sms-3",
      name: "Region - East",
      description: "Targeted audience in the East Coast region for local deals.",
      is_group: true,
      created_at: new Date(Date.now() - 172800000).toISOString(),
      contactCount: 890
    }
  ]

  return <SMSAudiencesClient audiences={mockAudiences} />
}
