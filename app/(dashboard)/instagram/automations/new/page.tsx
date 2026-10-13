import { redirect } from "next/navigation"
import { Bot } from "lucide-react"
import { getInstagramConnections } from "@/lib/instagram/automations.action"
import { InstagramPageHeader } from "@/components/instagram-page-header"
import { InstagramAutomationEditor } from "@/components/instagram-automation-editor"

export const dynamic = "force-dynamic"

export default async function NewInstagramAutomationPage() {
  const connections = (await getInstagramConnections()).filter((c) => c.status === "active")
  if (!connections.length) redirect("/instagram/connect")

  return (
    <div className="w-full space-y-5">
      <InstagramPageHeader icon={Bot} title="New automation" description="Pick what starts it, then what it sends" />
      <InstagramAutomationEditor connections={connections} />
    </div>
  )
}
