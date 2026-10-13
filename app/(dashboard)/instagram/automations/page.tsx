import Link from "next/link"
import { Bot, Instagram, Link2, Plus } from "lucide-react"
import { getInstagramAutomations, getInstagramConnections } from "@/lib/instagram/automations.action"
import { InstagramPageHeader } from "@/components/instagram-page-header"
import { InstagramAutomationList } from "@/components/instagram-automation-list"
import { Button } from "@/components/ui/button"

export const dynamic = "force-dynamic"

export default async function InstagramAutomationsPage() {
  const [automations, connections] = await Promise.all([getInstagramAutomations(), getInstagramConnections()])
  const accounts = Object.fromEntries(connections.map((c) => [c.id, c.username ?? c.external_account_id]))
  const hasActiveConnection = connections.some((c) => c.status === "active")

  return (
    <div className="w-full space-y-5">
      <InstagramPageHeader
        icon={Bot}
        title="Automations"
        description="Auto-reply to comments, DMs, story replies and Live comments"
        action={
          hasActiveConnection ? (
            <Link href="/instagram/automations/new">
              <Button size="sm" className="gap-2 font-medium bg-white text-pink-700 hover:bg-white/90 shadow-sm">
                <Plus className="h-4 w-4" />
                New automation
              </Button>
            </Link>
          ) : null
        }
      />

      {!hasActiveConnection && (
        <div className="bg-white rounded-xl border border-border/60 p-10 text-center">
          <div className="h-14 w-14 rounded-full bg-pink-500/10 flex items-center justify-center mb-4 mx-auto">
            <Instagram className="h-7 w-7 text-pink-600" />
          </div>
          <h3 className="text-base font-semibold text-foreground mb-1">Connect Instagram first</h3>
          <p className="text-sm text-muted-foreground max-w-sm mx-auto mb-4">
            Automations run on a connected Instagram Business or Creator account.
          </p>
          <Link href="/instagram/connect">
            <Button size="sm" className="gap-2">
              <Link2 className="h-4 w-4" />
              Connect Instagram
            </Button>
          </Link>
        </div>
      )}

      {hasActiveConnection && automations.length === 0 && (
        <div className="bg-white rounded-xl border border-border/60 p-10 text-center">
          <div className="h-14 w-14 rounded-full bg-pink-500/10 flex items-center justify-center mb-4 mx-auto">
            <Bot className="h-7 w-7 text-pink-600" />
          </div>
          <h3 className="text-base font-semibold text-foreground mb-1">No automations yet</h3>
          <p className="text-sm text-muted-foreground max-w-sm mx-auto mb-4">
            Start with &ldquo;Comment → DM&rdquo;: someone comments a keyword, the link lands in their inbox.
          </p>
          <Link href="/instagram/automations/new">
            <Button size="sm" className="gap-2">
              <Plus className="h-4 w-4" />
              Create automation
            </Button>
          </Link>
        </div>
      )}

      {automations.length > 0 && <InstagramAutomationList automations={automations} accounts={accounts} />}
    </div>
  )
}
