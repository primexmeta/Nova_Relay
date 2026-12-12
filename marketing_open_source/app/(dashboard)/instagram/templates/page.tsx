import { InstagramTemplatesClient } from "@/components/instagram-templates-client"

export const dynamic = 'force-dynamic'

export default async function InstagramTemplatesPage() {
  // Mock data for the Content Library UI
  const mockTemplates = [
    {
      id: "it-1",
      name: "Influencer Outreach DM",
      description: "Initial message for potential brand ambassadors.",
      message_body: "Hi {{creator_name}}! We love your recent post about {{topic}}. We'd love to collaborate on a special project...",
      media_type: "image/jpeg",
      media_url: "https://images.unsplash.com/photo-1611162617474-5b21e879e113?w=400&h=400&fit=crop",
      category: "Direct Message",
      created_at: new Date().toISOString(),
    },
    {
      id: "it-2",
      name: "Flash Sale Story Reply",
      description: "Quick auto-reply for customers asking about current sales.",
      message_body: "Hey there! Our Flash Sale is currently live until midnight. Use code FLASH20 for 20% off!",
      media_type: "video/mp4",
      media_url: "https://images.unsplash.com/photo-1611162616305-c69b3fa7fbe0?w=400&h=400&fit=crop",
      category: "Auto-Reply",
      created_at: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: "it-3",
      name: "New Collection Teaser",
      description: "Standard caption and DM sequence for product drops.",
      message_body: "The wait is almost over. Our Spring Collection drops this Friday. Stay tuned for the exclusive early access link! #NewDrop #ComingSoon",
      media_type: "image/png",
      media_url: "https://images.unsplash.com/photo-1611162616475-46b635cb6868?w=400&h=400&fit=crop",
      category: "Campaign",
      created_at: new Date(Date.now() - 172800000).toISOString(),
    }
  ]

  return <InstagramTemplatesClient templates={mockTemplates} />
}
