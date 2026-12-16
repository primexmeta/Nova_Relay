import { getWhatsAppCampaignsWithStats, getWhatsAppAudiences, getWhatsAppTemplates } from "@/app/whatsapp-actions"
import { WhatsAppCampaignDialog } from "@/components/whatsapp-campaign-dialog"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import Link from "next/link"
import {
  TrendingUp,
  Send,
  CheckCircle2,
  XCircle,
  Eye,
  Pause,
  Clock,
  MessageSquare,
  BarChart3,
  ArrowUpRight,
  Zap
} from "lucide-react"

// Force dynamic rendering to avoid build-time schema cache issues
export const dynamic = 'force-dynamic'

export default async function WhatsAppCampaignsPage() {
  const [audiences, templates, campaigns] = await Promise.all([
    getWhatsAppAudiences(),
    getWhatsAppTemplates(),
    getWhatsAppCampaignsWithStats(),
  ])

  // Calculate summary stats
  const totalCampaigns = campaigns.length
  const totalSent = campaigns.reduce((sum, c) => sum + c.stats.sent, 0)
  const totalDelivered = campaigns.reduce((sum, c) => sum + c.stats.delivered, 0)
  const totalRead = campaigns.reduce((sum, c) => sum + c.stats.read, 0)
  const deliveryRate = totalSent > 0 ? ((totalDelivered / totalSent) * 100).toFixed(1) : '0'
  const readRate = totalSent > 0 ? ((totalRead / totalSent) * 100).toFixed(1) : '0'

  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'sent':
        return { variant: 'default' as const, icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50 border-emerald-100' }
      case 'scheduled':
      case 'processing':
        return { variant: 'outline' as const, icon: Clock, color: 'text-amber-600', bg: 'bg-amber-50 border-amber-100' }
      case 'paused':
        return { variant: 'secondary' as const, icon: Pause, color: 'text-muted-foreground', bg: 'bg-gray-50 border-gray-100' }
      case 'failed':
        return { variant: 'destructive' as const, icon: XCircle, color: 'text-red-600', bg: 'bg-red-50 border-red-100' }
      default:
        return { variant: 'secondary' as const, icon: Clock, color: 'text-muted-foreground', bg: 'bg-gray-50 border-gray-100' }
    }
  }

  return (
    <div className="w-full space-y-5">
      {/* Compact Hero Header */}
      <div className="relative overflow-hidden rounded-xl bg-linear-to-r from-[#25D366] via-[#128C7E] to-[#075E54] p-4">
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxwYXRoIGQ9Ik0zNiAxOGMtOS45NCAwLTE4IDguMDYtMTggMTggMCAxMCAxOCAxOCAxOCAxOCAwIDAgMTgtOCAxOC0xOCAwLTkuOTQtOC4wNi0xOC0xOC0xOHoiIHN0cm9rZT0icmdiYSgyNTUsMjU1LDI1NSwwLjEpIiBzdHJva2Utd2lkdGg9IjIiLz48L2c+PC9zdmc+')] opacity-20"></div>
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
              <TrendingUp className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">Campaigns</h1>
              <p className="text-white/80 text-sm">Schedule and track WhatsApp campaigns</p>
            </div>
          </div>
          <WhatsAppCampaignDialog audiences={audiences} templates={templates} />
        </div>
      </div>


      {/* Compact Stats Cards */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <div className="group relative bg-card rounded-xl border border-border/60 p-4 hover:border-primary/20 transition-colors overflow-hidden">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-linear-to-br from-primary/10 to-[#25D366]/10 flex items-center justify-center">
              <MessageSquare className="h-4.5 w-4.5 text-primary" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Campaigns</p>
              <p className="text-2xl font-bold text-foreground tracking-tight">{totalCampaigns}</p>
            </div>
          </div>
        </div>

        <div className="group relative bg-card rounded-xl border border-border/60 p-4 hover:border-[#25D366]/20 transition-colors overflow-hidden">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-linear-to-br from-[#25D366]/10 to-[#25D366]/10 flex items-center justify-center">
              <Send className="h-4.5 w-4.5 text-[#25D366]" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Sent</p>
              <p className="text-2xl font-bold text-foreground tracking-tight">{totalSent.toLocaleString()}</p>
            </div>
          </div>
        </div>

        <div className="group relative bg-card rounded-xl border border-border/60 p-4 hover:border-emerald-200 transition-colors overflow-hidden">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-emerald-50 flex items-center justify-center">
              <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-muted-foreground">Delivered</p>
              <div className="flex items-baseline gap-1.5">
                <p className="text-2xl font-bold text-foreground tracking-tight">{deliveryRate}</p>
                <span className="text-sm font-medium text-muted-foreground">%</span>
              </div>
            </div>
          </div>
          <div className="mt-2 h-1.5 bg-gray-100 rounded-full overflow-hidden">
            <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${deliveryRate}%` }}></div>
          </div>
        </div>

        <div className="group relative bg-card rounded-xl border border-border/60 p-4 hover:border-[#25D366]/20 transition-colors overflow-hidden">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-linear-to-br from-[#25D366]/10 to-[#53BDEB]/10 flex items-center justify-center">
              <Eye className="h-4.5 w-4.5 text-[#25D366]" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-muted-foreground">Read Rate</p>
              <div className="flex items-baseline gap-1.5">
                <p className="text-2xl font-bold text-foreground tracking-tight">{readRate}</p>
                <span className="text-sm font-medium text-muted-foreground">%</span>
              </div>
            </div>
          </div>
          <div className="mt-2 h-1.5 bg-gray-100 rounded-full overflow-hidden">
            <div className="h-full bg-linear-to-r from-[#25D366] to-[#53BDEB] rounded-full" style={{ width: `${readRate}%` }}></div>
          </div>
        </div>
      </div>


      {/* Campaigns List */}
      <div className="bg-card rounded-xl border border-border/60 overflow-hidden">
        <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">Campaign History</h2>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Clock className="h-3 w-3" />
            <span>Updated just now</span>
          </div>
        </div>

        {campaigns.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 px-4">
            <div className="h-14 w-14 rounded-full bg-linear-to-br from-primary/10 to-[#25D366]/10 flex items-center justify-center mb-4">
              <MessageSquare className="h-7 w-7 text-primary" />
            </div>
            <h3 className="text-base font-semibold text-foreground mb-1">No campaigns yet</h3>
            <p className="text-sm text-muted-foreground text-center max-w-sm mb-4">
              Create your first campaign to start messaging
            </p>
            <WhatsAppCampaignDialog audiences={audiences} templates={templates} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent border-b border-border/60 bg-gray-50/50">
                  <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Status</TableHead>
                  <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Campaign</TableHead>
                  <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground text-right">Sent</TableHead>
                  <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground text-right">Delivered</TableHead>
                  <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground text-right">Read</TableHead>
                  <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground text-right">Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {campaigns.map((campaign) => {
                  const config = getStatusConfig(campaign.status)
                  const Icon = config.icon
                  return (
                    <TableRow
                      key={campaign.id}
                      className="cursor-pointer hover:bg-gray-50/80 transition-colors group border-b border-border/40 last:border-0"
                    >
                      <TableCell className="py-2.5">
                        <Link href={`/whatsapp/campaigns/${campaign.id}`} className="flex items-center">
                          <Badge variant={config.variant} className={`gap-1 capitalize px-2 py-0.5 text-xs ${config.bg}`}>
                            <Icon className="h-3 w-3" />
                            {campaign.status}
                          </Badge>
                        </Link>
                      </TableCell>
                      <TableCell className="font-medium py-2.5">
                        <Link
                          href={`/whatsapp/campaigns/${campaign.id}`}
                          className="flex items-center gap-2.5 group-hover:text-primary transition-colors"
                        >
                          <div className="h-8 w-8 rounded-lg bg-linear-to-br from-[#25D366]/10 to-[#128C7E]/10 flex items-center justify-center">
                            <MessageSquare className="h-4 w-4 text-[#25D366]" />
                          </div>
                          <span className="font-medium text-sm">{campaign.name}</span>
                        </Link>
                      </TableCell>
                      <TableCell className="text-right tabular-nums font-medium text-sm py-2.5">
                        {campaign.stats.sent.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right tabular-nums font-medium text-sm py-2.5 text-emerald-600">
                        {campaign.stats.delivered.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right tabular-nums font-medium text-sm py-2.5 text-[#25D366]">
                        {campaign.stats.read.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground text-xs py-2.5">
                        {new Date(campaign.created_at).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric'
                        })}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  )
}
