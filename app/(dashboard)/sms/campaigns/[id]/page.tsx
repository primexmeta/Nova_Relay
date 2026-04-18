import { getSmsCampaignDetails } from "@/app/sms-actions"
import { SmsCampaignStatus } from "@/components/sms-campaign-status"
import { SmsResendCampaignButton } from "@/components/sms-resend-campaign-button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { Send, CheckCircle2, XCircle, Clock, ArrowLeft, Users, FileText, Calendar, Target, Sparkles } from "lucide-react"

export const dynamic = "force-dynamic"

export default async function SmsCampaignDetailPage({
    params,
}: {
    params: Promise<{ id: string }>
}) {
    const { id } = await params
    const { campaign, stats, logs } = await getSmsCampaignDetails(id)

    const getStatusColor = (status: string) => {
        switch (status) {
            case "sent": return "bg-emerald-100 text-emerald-700 border border-emerald-200"
            case "delivered": return "bg-blue-100 text-blue-700 border border-blue-200"
            case "pending": return "bg-amber-100 text-amber-700 border border-amber-200"
            case "failed": return "bg-red-100 text-red-700 border border-red-200"
            default: return "bg-gray-100 text-gray-700 border border-gray-200"
        }
    }

    const deliveryRate = stats.sent > 0 ? ((stats.delivered / stats.sent) * 100).toFixed(1) : "0"

    return (
        <div className="w-full space-y-6">
            {/* Hero Header */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-600 via-purple-600 to-indigo-600 p-8">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.12),transparent_70%)]" />
                <div className="relative">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-6">
                        <div className="flex items-start gap-4">
                            <Link href="/sms/campaigns">
                                <Button variant="outline" size="icon" className="h-12 w-12 rounded-xl bg-white/20 backdrop-blur-sm border-white/30 hover:bg-white/30 shrink-0">
                                    <ArrowLeft className="h-5 w-5 text-white" />
                                </Button>
                            </Link>
                            <div>
                                <div className="flex items-center gap-3 mb-2">
                                    <h1 className="text-3xl font-bold tracking-tight text-white">{campaign.name}</h1>
                                    <Badge className="bg-white/20 text-white border-white/30 backdrop-blur-sm capitalize">{campaign.status}</Badge>
                                </div>
                                <p className="text-white/80 flex items-center gap-2">
                                    <Sparkles className="h-4 w-4" />Campaign details and delivery statistics
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-3">
                            <SmsResendCampaignButton campaignId={campaign.id} campaignName={campaign.name} />
                            <SmsCampaignStatus campaignId={campaign.id} currentStatus={campaign.status} />
                        </div>
                    </div>
                </div>
            </div>

            {/* Stats */}
            <div className="grid gap-4 grid-cols-2 sm:grid-cols-4">
                {[
                    { label: "Total", value: stats.total, icon: Target, color: "text-gray-500", bg: "from-gray-100 to-gray-50" },
                    { label: "Sent", value: stats.sent, icon: Send, color: "text-violet-600", bg: "from-violet-100 to-violet-50" },
                    { label: "Delivered", value: stats.delivered, icon: CheckCircle2, color: "text-emerald-600", bg: "from-emerald-100 to-emerald-50" },
                    { label: "Failed", value: stats.failed, icon: XCircle, color: "text-red-600", bg: "from-red-100 to-red-50" },
                ].map(({ label, value, icon: Icon, color, bg }) => (
                    <div key={label} className="bg-white rounded-2xl border border-border p-5">
                        <div className={`h-11 w-11 rounded-xl bg-gradient-to-br ${bg} flex items-center justify-center mb-3`}>
                            <Icon className={`h-5 w-5 ${color}`} />
                        </div>
                        <p className="text-sm font-medium text-muted-foreground">{label}</p>
                        <p className="text-3xl font-bold text-foreground mt-1 tracking-tight">{value}</p>
                    </div>
                ))}
            </div>

            {/* Campaign Info */}
            <div className="grid gap-4 md:grid-cols-3">
                {[
                    { icon: Users, label: "Audience", value: (campaign as any).sms_audiences?.name || "—" },
                    { icon: FileText, label: "Template", value: (campaign as any).sms_templates?.name || "—" },
                    { icon: Calendar, label: "Delivery Rate", value: `${deliveryRate}%` },
                ].map(({ icon: Icon, label, value }) => (
                    <div key={label} className="bg-white rounded-xl border border-border/60 p-4 flex items-center gap-3">
                        <div className="h-9 w-9 rounded-lg bg-violet-500/10 flex items-center justify-center shrink-0">
                            <Icon className="h-4 w-4 text-violet-600" />
                        </div>
                        <div>
                            <p className="text-xs text-muted-foreground">{label}</p>
                            <p className="text-sm font-semibold text-foreground">{value}</p>
                        </div>
                    </div>
                ))}
            </div>

            {/* Sending Log Table */}
            <div className="bg-white rounded-xl border border-border/60 overflow-hidden">
                <div className="px-4 py-3 border-b border-border/60 flex items-center gap-2">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    <h2 className="text-sm font-semibold text-foreground">Sending Log</h2>
                    <Badge variant="secondary" className="text-[10px]">{logs?.length || 0}</Badge>
                </div>
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow className="hover:bg-transparent border-b border-border/60 bg-gray-50/50">
                                <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Phone</TableHead>
                                <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Name</TableHead>
                                <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Status</TableHead>
                                <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Sent At</TableHead>
                                <TableHead className="h-10 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Message SID</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {!logs?.length ? (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center py-12 text-muted-foreground text-sm">No log entries yet.</TableCell>
                                </TableRow>
                            ) : logs.map((log: any) => (
                                <TableRow key={log.id} className="border-b border-border/40 last:border-0 hover:bg-gray-50/50">
                                    <TableCell className="py-2.5 font-mono text-sm">{log.sms_contacts?.phone_number || "—"}</TableCell>
                                    <TableCell className="py-2.5 text-sm">{log.sms_contacts?.name || <span className="text-muted-foreground/50">—</span>}</TableCell>
                                    <TableCell className="py-2.5">
                                        <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium ${getStatusColor(log.status)}`}>
                                            {log.status}
                                        </span>
                                    </TableCell>
                                    <TableCell className="py-2.5 text-sm text-muted-foreground">
                                        {log.sent_at ? new Date(log.sent_at).toLocaleString() : "—"}
                                    </TableCell>
                                    <TableCell className="py-2.5 font-mono text-xs text-muted-foreground truncate max-w-[160px]">
                                        {log.message_sid || "—"}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </div>
        </div>
    )
}
