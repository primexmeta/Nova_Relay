import { InstagramAudiencesClient } from "@/components/instagram-audiences-client"

export const dynamic = 'force-dynamic'

export default async function InstagramAudiencesPage() {
  // Mock data for initial UI development
  const mockAudiences = [
    {
      id: "ig-1",
      name: "Fashion Influencers",
      description: "List of top fashion accounts and creators for collaboration.",
      is_group: false,
      created_at: new Date().toISOString(),
      contactCount: 1250
    },
    {
      id: "ig-2",
      name: "Tech Reviewers",
      description: "Gadget and tech specialized accounts for product launches.",
      is_group: true,
      created_at: new Date(Date.now() - 86400000).toISOString(),
      contactCount: 450
    },
    {
      id: "ig-3",
      name: "Local Business Owners",
      description: "Small business accounts in the metro area.",
      is_group: false,
      created_at: new Date(Date.now() - 172800000).toISOString(),
      contactCount: 890
    }
  ]

  return <InstagramAudiencesClient audiences={mockAudiences} />
}
