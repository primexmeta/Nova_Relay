import { getWhatsAppCampaignDetails, getWhatsAppCampaignPollResults } from "@/app/whatsapp-actions"
import { CampaignPollResults } from "@/components/campaign-poll-results"
import { TemplateItemBubble } from "@/components/templates/template-item-bubble"
import { isTemplateType } from "@/lib/templates/message-types"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { WhatsAppCampaignStatus } from "@/components/whatsapp-campaign-status"
import { WhatsAppResendCampaignButton } from "@/components/whatsapp-resend-campaign-button"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import {
  MessageSquare,
  Send,
  CheckCircle2,
  XCircle,
  Eye,
  Clock,
  Phone,
  ArrowLeft,
  Users,
  FileText,
  Calendar,
  Activity,
  Sparkles,
  Target
} from "lucide-react"

// Force dynamic rendering to avoid build-time schema cache issues
export const dynamic = 'force-dynamic'

export default async function WhatsAppCampaignDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const [{ campaign, stats, logs }, pollResults] = await Promise.all([getWhatsAppCampaignDetails(id), getWhatsAppCampaignPollResults(id)])
  const templateType = isTemplateType(campaign.whatsapp_templates?.message_type) ? campaign.whatsapp_templates.message_type : 'text'
  const templateItem = templateType !== 'text' && campaign.whatsapp_templates?.payload && typeof campaign.whatsapp_templates.payload === 'object'
    ? (campaign.whatsapp_templates.payload as Record<string, unknown>)
    : null

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'sent':
        return 'bg-emerald-100 text-emerald-700 border border-emerald-200'
      case 'pending':
        return 'bg-amber-100 text-amber-700 border border-amber-200'
      case 'failed':
        return 'bg-red-100 text-red-700 border border-red-200'
      default:
        return 'bg-gray-100 text-gray-700 border border-gray-200'
    }
  }

  const deliveryRate = stats.sent > 0 ? ((stats.delivered / stats.sent) * 100).toFixed(1) : '0'
  const readRate = stats.sent > 0 ? ((stats.read / stats.sent) * 100).toFixed(1) : '0'

  return (
    <div className="w-full space-y-8">
      {/* Hero Header */}
      <div className="relative overflow-hidden rounded-2xl nova-hero p-8">
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxwYXRoIGQ9Ik0zNiAxOGMtOS45NCAwLTE4IDguMDYtMTggMTggMCAxMCAxOCAxOCAxOCAxOCAwIDAgMTgtOCAxOC0xOCAwLTkuOTQtOC4wNi0xOC0xOC0xOHoiIHN0cm9rZT0icmdiYSgyNTUsMjU1LDI1NSwwLjEpIiBzdHJva2Utd2lkdGg9IjIiLz48L2c+PC9zdmc+')] opacity-20"></div>
        <div className="relative">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-6">
            <div className="flex items-start gap-4">
              <Link href="/whatsapp/campaigns">
                <Button variant="outline" size="icon" className="h-12 w-12 rounded-xl bg-white/20 backdrop-blur-sm border-white/30 hover:bg-white/30 shrink-0">
                  <ArrowLeft className="h-5 w-5 text-white" />
                </Button>
              </Link>
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <h1 className="text-3xl font-bold tracking-tight text-white">{campaign.name}</h1>
                  <Badge className="bg-white/20 text-white border-white/30 backdrop-blur-sm capitalize">
                    {campaign.status}
                  </Badge>
                </div>
                <p className="text-white/80 flex items-center gap-2">
                  <Sparkles className="h-4 w-4" />
                  Campaign details and delivery statistics
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <WhatsAppResendCampaignButton 
                campaignId={campaign.id}
                campaignName={campaign.name}
              />
              <WhatsAppCampaignStatus
                campaignId={campaign.id}
                currentStatus={campaign.status}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Campaign Stats */}
      <div className="grid gap-5 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        <div className="group relative bg-card rounded-2xl border border-border p-5 hover-lift overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-gray-100/50 to-transparent rounded-bl-full"></div>
          <div className="relative">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-gray-100 to-gray-50 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform duration-300">
              <Target className="h-5 w-5 text-gray-500" />
            </div>
            <p className="text-sm font-medium text-muted-foreground">Total</p>
            <p className="text-3xl font-bold text-foreground mt-1 tracking-tight">{stats.total}</p>
          </div>
        </div>

        <div className="group relative bg-card rounded-2xl border border-border p-5 hover-lift overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-primary/5 to-transparent rounded-bl-full"></div>
          <div className="relative">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-primary/10 to-[#25D366]/10 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform duration-300">
              <Send className="h-5 w-5 text-primary" />
            </div>
            <p className="text-sm font-medium text-muted-foreground">Sent</p>
            <p className="text-3xl font-bold text-foreground mt-1 tracking-tight">{stats.sent}</p>
          </div>
        </div>

        <div className="group relative bg-card rounded-2xl border border-border p-5 hover-lift overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-emerald-50 to-transparent rounded-bl-full"></div>
          <div className="relative">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-emerald-100 to-emerald-50 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform duration-300">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            </div>
            <p className="text-sm font-medium text-muted-foreground">Delivered</p>
            <p className="text-3xl font-bold text-emerald-600 mt-1 tracking-tight">{stats.delivered}</p>
            <p className="text-xs text-emerald-600 mt-1 font-medium">{deliveryRate}% rate</p>
          </div>
        </div>

        <div className="group relative bg-card rounded-2xl border border-border p-5 hover-lift overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-[#25D366]/5 to-transparent rounded-bl-full"></div>
          <div className="relative">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-[#25D366]/10 to-[#4395F9]/10 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform duration-300">
              <Eye className="h-5 w-5 text-[#25D366]" />
            </div>
            <p className="text-sm font-medium text-muted-foreground">Read</p>
            <p className="text-3xl font-bold text-[#25D366] mt-1 tracking-tight">{stats.read}</p>
            <p className="text-xs text-[#25D366] mt-1 font-medium">{readRate}% rate</p>
          </div>
        </div>

        <div className="group relative bg-card rounded-2xl border border-border p-5 hover-lift overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-red-50 to-transparent rounded-bl-full"></div>
          <div className="relative">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-red-100 to-red-50 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform duration-300">
              <XCircle className="h-5 w-5 text-red-600" />
            </div>
            <p className="text-sm font-medium text-muted-foreground">Failed</p>
            <p className="text-3xl font-bold text-red-600 mt-1 tracking-tight">{stats.failed}</p>
          </div>
        </div>
      </div>

      {/* Progress Overview */}
      <div className="bg-card rounded-2xl border border-border p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-primary/10 to-[#25D366]/10 flex items-center justify-center">
            <Activity className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h3 className="font-semibold text-foreground">Delivery Progress</h3>
            <p className="text-sm text-muted-foreground">Real-time campaign performance</p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Delivery Rate</span>
            <span className="font-semibold text-emerald-600">{deliveryRate}%</span>
          </div>
          <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-emerald-400 to-emerald-500 rounded-full transition-all duration-1000" style={{ width: `${deliveryRate}%` }}></div>
          </div>

          <div className="flex items-center justify-between text-sm mt-6">
            <span className="text-muted-foreground">Read Rate</span>
            <span className="font-semibold text-[#25D366]">{readRate}%</span>
          </div>
          <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-[#25D366] to-[#4395F9] rounded-full transition-all duration-1000" style={{ width: `${readRate}%` }}></div>
          </div>
        </div>
      </div>

      {/* Campaign Info */}
      <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm">
        <div className="px-6 py-5 border-b border-border bg-gradient-to-r from-gray-50/50 to-transparent">
          <h2 className="text-lg font-semibold text-foreground">Campaign Information</h2>
        </div>
        <div className="p-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="flex items-start gap-4 p-4 rounded-xl bg-gradient-to-br from-[#25D366]/5 to-transparent border border-[#25D366]/10">
              <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-[#25D366]/10 to-[#25D366]/10 flex items-center justify-center shrink-0">
                <Users className="h-6 w-6 text-[#25D366]" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Audience</p>
                <p className="font-semibold text-foreground mt-1">{campaign.whatsapp_audiences?.name || 'N/A'}</p>
              </div>
            </div>
            <div className="flex items-start gap-4 p-4 rounded-xl bg-gradient-to-br from-[#25D366]/5 to-transparent border border-[#25D366]/10">
              <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-[#25D366]/10 to-[#4395F9]/10 flex items-center justify-center shrink-0">
                <FileText className="h-6 w-6 text-[#25D366]" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Template</p>
                <p className="font-semibold text-foreground mt-1">{campaign.whatsapp_templates?.name || 'N/A'}</p>
              </div>
            </div>
            <div className="flex items-start gap-4 p-4 rounded-xl bg-gradient-to-br from-gray-100/50 to-transparent border border-gray-100">
              <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-gray-100 to-gray-50 flex items-center justify-center shrink-0">
                <Calendar className="h-6 w-6 text-gray-500" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Created</p>
                <p className="font-semibold text-foreground mt-1">
                  {new Date(campaign.created_at).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric'
                  })}
                </p>
              </div>
            </div>
            {campaign.sent_at && (
              <div className="flex items-start gap-4 p-4 rounded-xl bg-gradient-to-br from-emerald-50 to-transparent border border-emerald-100">
                <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-emerald-100 to-emerald-50 flex items-center justify-center shrink-0">
                  <Send className="h-6 w-6 text-emerald-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Sent</p>
                  <p className="font-semibold text-foreground mt-1">
                    {new Date(campaign.sent_at).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric'
                    })}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Message Template Preview */}
      {(campaign.whatsapp_templates?.message_body || templateItem) && (
        <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm">
          <div className="px-6 py-5 border-b border-border bg-gradient-to-r from-gray-50/50 to-transparent">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#25D366]/10 to-[#128C7E]/10 flex items-center justify-center">
                <MessageSquare className="h-5 w-5 text-[#25D366]" />
              </div>
              <h2 className="text-lg font-semibold text-foreground">Message Template</h2>
            </div>
          </div>
          <div className="p-6">
            <div className="relative max-w-md">
              <div className="absolute -left-3 top-0 bottom-0 w-1 bg-gradient-to-b from-[#25D366] to-[#128C7E] rounded-full"></div>
              <div className="p-5 bg-gradient-to-br from-[#25D366]/5 to-transparent rounded-xl border border-[#25D366]/10">
                {campaign.whatsapp_templates?.message_body && (
                  <p className="text-sm whitespace-pre-wrap text-foreground leading-relaxed">
                    {campaign.whatsapp_templates.message_body}
                  </p>
                )}
                {templateItem && (
                  <div className={`max-w-xs bg-white rounded-lg shadow-sm overflow-hidden ${campaign.whatsapp_templates?.message_body ? 'mt-4' : ''}`}>
                    <TemplateItemBubble type={templateType} payload={templateItem} time="" />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {pollResults && <CampaignPollResults results={pollResults} />}

      {/* Sending Log */}
      <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm">
        <div className="px-6 py-5 border-b border-border bg-gradient-to-r from-gray-50/50 to-transparent">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-foreground">Delivery Log</h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                Detailed sending status for each contact
              </p>
            </div>
            {logs && logs.length > 0 && (
              <Badge variant="secondary" className="px-3 py-1">
                {logs.length} recipients
              </Badge>
            )}
          </div>
        </div>

        {!logs || logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 px-4">
            <div className="h-20 w-20 rounded-full bg-gradient-to-br from-primary/10 to-[#25D366]/10 flex items-center justify-center mb-6">
              <Clock className="h-10 w-10 text-primary" />
            </div>
            <h3 className="text-xl font-semibold text-foreground mb-2">No sending logs yet</h3>
            <p className="text-sm text-muted-foreground text-center max-w-sm">
              Logs will appear here once the campaign starts sending messages to recipients
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent border-b border-border bg-gray-50/30">
                  <TableHead className="h-14 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Contact</TableHead>
                  <TableHead className="h-14 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Status</TableHead>
                  <TableHead className="h-14 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Sent At</TableHead>
                  <TableHead className="h-14 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Delivered At</TableHead>
                  <TableHead className="h-14 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Read At</TableHead>
                  <TableHead className="h-14 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Error</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => (
                  <TableRow key={log.id} className="border-b border-border/50 last:border-0 hover:bg-gradient-to-r hover:from-primary/5 hover:to-transparent">
                    <TableCell className="font-medium py-4">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-gradient-to-br from-primary/10 to-[#25D366]/10 flex items-center justify-center">
                          <Phone className="h-4 w-4 text-primary" />
                        </div>
                        <div>
                          <p className="font-semibold text-foreground">{log.whatsapp_contacts?.name || 'Unknown'}</p>
                          <p className="text-xs text-muted-foreground">
                            {log.whatsapp_contacts?.phone_number}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge className={getStatusColor(log.status)}>
                        {log.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {log.sent_at
                        ? new Date(log.sent_at).toLocaleString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                        : '-'
                      }
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {log.delivered_at
                        ? new Date(log.delivered_at).toLocaleString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                        : '-'
                      }
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {log.read_at
                        ? new Date(log.read_at).toLocaleString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                        : '-'
                      }
                    </TableCell>
                    <TableCell className="text-sm text-red-600">
                      {log.error_message || '-'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  )
}
