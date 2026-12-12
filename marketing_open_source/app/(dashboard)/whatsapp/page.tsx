import { getWhatsAppCampaignsWithStats } from "@/app/whatsapp-actions"

// Force dynamic rendering to avoid build-time schema cache issues
export const dynamic = 'force-dynamic'
import { Button } from "@/components/ui/button"
import Link from "next/link"
import {
  MessageSquare,
  Send,
  CheckCircle2,
  Eye,
  Users,
  FileText,
  TrendingUp,
  ArrowRight
} from "lucide-react"

export default async function WhatsAppDashboard() {
  const campaigns = await getWhatsAppCampaignsWithStats()

  const totalCampaigns = campaigns.length
  const totalSent = campaigns.reduce((sum, c) => sum + c.stats.sent, 0)
  const totalDelivered = campaigns.reduce((sum, c) => sum + c.stats.delivered, 0)
  const totalRead = campaigns.reduce((sum, c) => sum + c.stats.read, 0)
  const deliveryRate = totalSent > 0 ? ((totalDelivered / totalSent) * 100).toFixed(1) : '0'
  const readRate = totalSent > 0 ? ((totalRead / totalSent) * 100).toFixed(1) : '0'

  return (
    <div className="w-full space-y-8">
      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-[#25D366]/10 flex items-center justify-center">
            <MessageSquare className="h-6 w-6 text-[#25D366]" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">WhatsApp Marketing</h1>
            <p className="text-muted-foreground text-sm mt-0.5">
              Send campaigns and manage your contacts
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Link href="/whatsapp/campaigns">
            <Button variant="outline" size="sm" className="gap-2 font-medium">
              <TrendingUp className="h-4 w-4" />
              Campaigns
            </Button>
          </Link>
          <Link href="/whatsapp/audiences">
            <Button variant="outline" size="sm" className="gap-2 font-medium">
              <Users className="h-4 w-4" />
              Audiences
            </Button>
          </Link>
        </div>
      </header>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card rounded-xl border border-border p-5 hover-lift">
          <div className="flex items-center gap-2 text-muted-foreground mb-2">
            <MessageSquare className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">Campaigns</span>
          </div>
          <p className="text-3xl font-bold text-foreground">{totalCampaigns}</p>
        </div>
        <div className="bg-card rounded-xl border border-border p-5 hover-lift">
          <div className="flex items-center gap-2 text-muted-foreground mb-2">
            <Send className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">Messages Sent</span>
          </div>
          <p className="text-3xl font-bold text-foreground">{totalSent.toLocaleString()}</p>
        </div>
        <div className="bg-card rounded-xl border border-border p-5 hover-lift">
          <div className="flex items-center gap-2 text-muted-foreground mb-2">
            <CheckCircle2 className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">Delivery Rate</span>
          </div>
          <p className="text-3xl font-bold text-foreground">{deliveryRate}%</p>
        </div>
        <div className="bg-card rounded-xl border border-border p-5 hover-lift">
          <div className="flex items-center gap-2 text-muted-foreground mb-2">
            <Eye className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">Read Rate</span>
          </div>
          <p className="text-3xl font-bold text-foreground">{readRate}%</p>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link href="/whatsapp/campaigns" className="group">
          <div className="bg-card rounded-xl border border-border p-6 hover-lift transition-all duration-200">
            <div className="flex items-center justify-between mb-3">
              <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                <TrendingUp className="h-5 w-5 text-primary" />
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
            </div>
            <h3 className="font-semibold text-foreground mb-1">Campaigns</h3>
            <p className="text-sm text-muted-foreground">
              View and manage all your WhatsApp campaigns
            </p>
          </div>
        </Link>
        <Link href="/whatsapp/audiences" className="group">
          <div className="bg-card rounded-xl border border-border p-6 hover-lift transition-all duration-200">
            <div className="flex items-center justify-between mb-3">
              <div className="h-10 w-10 rounded-lg bg-[#25D366]/10 flex items-center justify-center group-hover:bg-[#25D366]/20 transition-colors">
                <Users className="h-5 w-5 text-[#25D366]" />
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-[#25D366] group-hover:translate-x-1 transition-all" />
            </div>
            <h3 className="font-semibold text-foreground mb-1">Audiences</h3>
            <p className="text-sm text-muted-foreground">
              Manage your contact lists and audiences
            </p>
          </div>
        </Link>
        <Link href="/whatsapp/templates" className="group">
          <div className="bg-card rounded-xl border border-border p-6 hover-lift transition-all duration-200">
            <div className="flex items-center justify-between mb-3">
              <div className="h-10 w-10 rounded-lg bg-[#25D366]/10 flex items-center justify-center group-hover:bg-[#25D366]/20 transition-colors">
                <FileText className="h-5 w-5 text-[#25D366]" />
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-[#25D366] group-hover:translate-x-1 transition-all" />
            </div>
            <h3 className="font-semibold text-foreground mb-1">Templates</h3>
            <p className="text-sm text-muted-foreground">
              Create and manage message templates
            </p>
          </div>
        </Link>
      </div>
    </div>
  )
}
