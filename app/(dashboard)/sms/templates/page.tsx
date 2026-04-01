import { SMSTemplatesClient } from "@/components/sms-templates-client"

export const dynamic = 'force-dynamic'

export default async function SMSTemplatesPage() {
  // Mock data for the SMS Template Library UI
  const mockTemplates = [
    {
      id: "st-1",
      name: "Summer Flash Sale",
      description: "Final call for the 24-hour flash sale event.",
      message_body: "Hi {{name}}! LAST CHANCE to get 40% OFF everything in our Summer Collection. Sale ends at midnight. Shop now: bit.ly/summer-sale",
      category: "Flash Sale",
      created_at: new Date().toISOString(),
    },
    {
      id: "st-2",
      name: "Welcome Incentive",
      description: "Introductory offer for new SMS subscribers.",
      message_body: "Welcome to the VIP SMS list, {{name}}! Use code WELCOME10 for 10% off your next order. Exclusive deals coming your way soon!",
      category: "Welcome",
      created_at: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: "st-3",
      name: "Restock Notification",
      description: "Alert for highly requested items back in stock.",
      message_body: "Great news, {{name}}! The {{product_name}} is officially BACK IN STOCK. Grab yours before they're gone again: bit.ly/restock-link",
      category: "Restock",
      created_at: new Date(Date.now() - 172800000).toISOString(),
    }
  ]

  return <SMSTemplatesClient templates={mockTemplates} />
}
