import { notFound } from "next/navigation"
import { Bot } from "lucide-react"
import { getInstagramAutomation, getInstagramConnections } from "@/lib/instagram/automations.action"
import { templateInputFromStored, TEMPLATES } from "@/lib/instagram/templates"
import { InstagramPageHeader } from "@/components/instagram-page-header"
import { InstagramAutomationEditor } from "@/components/instagram-automation-editor"

export const dynamic = "force-dynamic"

export default async function EditInstagramAutomationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [automation, connections] = await Promise.all([getInstagramAutomation(id), getInstagramConnections()])
  if (!automation) notFound()

  const input = templateInputFromStored(automation.template, automation.template_values)
  if (!input) notFound()

  // The automation's own account stays selectable even if it has since lapsed.
  const usable = connections.filter((c) => c.status === "active" || c.id === automation.connection_id)

  return (
    <div className="w-full space-y-5">
      <InstagramPageHeader icon={Bot} title={automation.name} description={TEMPLATES[input.template].description} />
      <InstagramAutomationEditor
        connections={usable}
        initial={{
          id: automation.id,
          name: automation.name,
          connectionId: automation.connection_id,
          status: automation.status,
          input,
        }}
      />
    </div>
  )
}
