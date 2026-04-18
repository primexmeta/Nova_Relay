// Force dynamic rendering to avoid build-time schema cache issues
export const dynamic = "force-dynamic";
import { Badge } from "@/components/ui/badge";
import { Send, CheckCircle2, XCircle, Calendar, TrendingUp, ArrowRight, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { getSmsCampaignsWithStats, getSmsAudiences, getSmsTemplates } from "@/app/sms-actions";
import { SmsCampaignDialog } from "@/components/sms-campaign-dialog";

export default async function SMSCampaignsPage() {
  const [audiences, templates, campaigns] = await Promise.all([
    getSmsAudiences(),
    getSmsTemplates(),
    getSmsCampaignsWithStats(),
  ]);

  const totalSent = campaigns.reduce((sum, c) => sum + c.stats.sent, 0);
  const totalDelivered = campaigns.reduce((sum, c) => sum + c.stats.delivered, 0);
  const totalFailed = campaigns.reduce((sum, c) => sum + c.stats.failed, 0);
  const deliveryRate = totalSent > 0 ? ((totalDelivered / totalSent) * 100).toFixed(1) : "0";

  const getStatusStyles = (status: string) => {
    switch (status) {
      case "completed": return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "active": return "bg-blue-50 text-blue-700 border-blue-200";
      case "paused": return "bg-amber-50 text-amber-700 border-amber-200";
      case "failed": return "bg-rose-50 text-rose-700 border-rose-200";
      default: return "bg-muted text-foreground";
    }
  };

  return (
    <div className="w-full space-y-5">
      {/* Header */}
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 p-4">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.12),transparent_70%)]" />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
              <TrendingUp className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">Campaigns</h1>
              <p className="text-white/80 text-sm">Schedule and track SMS campaigns</p>
            </div>
          </div>
          <SmsCampaignDialog audiences={audiences} templates={templates} />
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Campaigns", value: String(campaigns.length), icon: MessageSquare, color: "text-violet-600", bg: "from-violet-500/10 to-purple-500/10" },
          { label: "Sent", value: totalSent.toLocaleString(), icon: Send, color: "text-blue-600", bg: "from-blue-500/10 to-indigo-500/10" },
          { label: "Delivery Rate", value: `${deliveryRate}%`, icon: CheckCircle2, color: "text-emerald-600", bg: "from-emerald-500/10 to-teal-500/10" },
          { label: "Failed", value: totalFailed.toLocaleString(), icon: XCircle, color: "text-rose-600", bg: "from-rose-500/10 to-pink-500/10" },
        ].map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className="bg-white rounded-xl border border-border/60 p-4">
            <div className="flex items-center gap-3">
              <div className={`h-9 w-9 rounded-lg bg-gradient-to-br ${bg} flex items-center justify-center`}>
                <Icon className={`h-4 w-4 ${color}`} />
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground">{label}</p>
                <p className="text-2xl font-bold text-foreground tracking-tight">{value}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Campaign List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-foreground">All Campaigns</h2>
          <span className="text-xs text-muted-foreground">{campaigns.length} total</span>
        </div>

        {campaigns.length === 0 ? (
          <div className="bg-white rounded-xl border border-dashed border-border p-16 text-center">
            <TrendingUp className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-foreground">No campaigns yet</h3>
            <p className="text-xs text-muted-foreground max-w-xs mx-auto mt-1 mb-4">Create your first SMS campaign to get started.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {campaigns.map((campaign) => (
              <div key={campaign.id} className="group bg-white rounded-xl border border-border/60 p-4 flex flex-col md:flex-row md:items-center gap-4 hover:shadow-sm hover:border-violet-200/60 transition-all">
                <div className="bg-muted/50 rounded-lg px-4 py-3 flex flex-col items-center justify-center min-w-[72px]">
                  <span className="text-[10px] font-semibold text-muted-foreground uppercase leading-none mb-0.5">Rate</span>
                  <span className="text-lg font-bold text-foreground leading-none">
                    {campaign.stats.sent > 0 ? ((campaign.stats.delivered / campaign.stats.sent) * 100).toFixed(0) : 0}%
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="text-sm font-semibold text-foreground truncate">{campaign.name}</h3>
                    <Badge variant="outline" className={`rounded-md px-2 py-0 text-[10px] font-medium uppercase border ${getStatusStyles(campaign.status)}`}>
                      {campaign.status}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><Calendar className="h-3 w-3" />{new Date(campaign.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="flex items-center gap-6 md:px-4 md:border-x border-border">
                  <div className="text-center">
                    <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-0.5">Sent</p>
                    <p className="text-sm font-bold text-foreground tabular-nums">{campaign.stats.sent.toLocaleString()}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-0.5">Delivered</p>
                    <p className="text-sm font-bold text-foreground tabular-nums">{campaign.stats.delivered.toLocaleString()}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-0.5">Pending</p>
                    <p className="text-sm font-bold text-foreground tabular-nums">{campaign.stats.pending.toLocaleString()}</p>
                  </div>
                </div>
                <Link href={`/sms/campaigns/${campaign.id}`}>
                  <Button variant="ghost" size="sm" className="rounded-lg text-xs font-medium text-muted-foreground hover:text-violet-600 gap-1">
                    View <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
// Force dynamic rendering to avoid build-time schema cache issuesexport const dynamic = "force-dynamic";import { Badge } from "@/components/ui/badge";import { Send, CheckCircle2, XCircle, Calendar, TrendingUp, ArrowRight, Smartphone, MessageSquare, Clock, Pause } from "lucide-react";import { Button } from "@/components/ui/button";import Link from "next/link";import { getSmsCampaignsWithStats, getSmsAudiences, getSmsTemplates } from "@/app/sms-actions";import { SmsCampaignDialog } from "@/components/sms-campaign-dialog";export default async function SMSCampaignsPage() {  const [audiences, templates, campaigns] = await Promise.all([    getSmsAudiences(),    getSmsTemplates(),    getSmsCampaignsWithStats(),  ]);  const totalSent = campaigns.reduce((sum, c) => sum + c.stats.sent, 0);  const totalDelivered = campaigns.reduce((sum, c) => sum + c.stats.delivered, 0);  const totalFailed = campaigns.reduce((sum, c) => sum + c.stats.failed, 0);  const deliveryRate = totalSent > 0 ? ((totalDelivered / totalSent) * 100).toFixed(1) : "0";  const getStatusStyles = (status: string) => {    switch (status) {      case "completed": return "bg-emerald-50 text-emerald-700 border-emerald-200";      case "active": return "bg-blue-50 text-blue-700 border-blue-200";      case "paused": return "bg-amber-50 text-amber-700 border-amber-200";      case "failed": return "bg-rose-50 text-rose-700 border-rose-200";      default: return "bg-muted text-foreground";    }  };  return (    <div className="w-full space-y-5">      {/* Header */}      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 p-4">        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.12),transparent_70%)]" />        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-3">          <div className="flex items-center gap-3">            <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">              <TrendingUp className="h-5 w-5 text-white" />            </div>            <div>              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">Campaigns</h1>              <p className="text-white/80 text-sm">Schedule and track SMS campaigns</p>            </div>          </div>          <SmsCampaignDialog audiences={audiences} templates={templates} />        </div>      </div>      {/* Stats */}      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">        {[          { label: "Campaigns", value: String(campaigns.length), icon: MessageSquare, color: "text-violet-600", bg: "from-violet-500/10 to-purple-500/10" },          { label: "Sent", value: totalSent.toLocaleString(), icon: Send, color: "text-blue-600", bg: "from-blue-500/10 to-indigo-500/10" },          { label: "Delivery Rate", value: `${deliveryRate}%`, icon: CheckCircle2, color: "text-emerald-600", bg: "from-emerald-500/10 to-teal-500/10" },          { label: "Failed", value: totalFailed.toLocaleString(), icon: XCircle, color: "text-rose-600", bg: "from-rose-500/10 to-pink-500/10" },        ].map(({ label, value, icon: Icon, color, bg }) => (          <div key={label} className="bg-white rounded-xl border border-border/60 p-4">            <div className="flex items-center gap-3">              <div className={`h-9 w-9 rounded-lg bg-gradient-to-br ${bg} flex items-center justify-center`}>                <Icon className={`h-4 w-4 ${color}`} />              </div>              <div>                <p className="text-xs font-medium text-muted-foreground">{label}</p>                <p className="text-2xl font-bold text-foreground tracking-tight">{value}</p>              </div>            </div>          </div>        ))}      </div>      {/* Campaign List */}      <section className="space-y-3">        <div className="flex items-center justify-between">          <h2 className="text-lg font-semibold text-foreground">All Campaigns</h2>          <span className="text-xs text-muted-foreground">{campaigns.length} total</span>        </div>        {campaigns.length === 0 ? (          <div className="bg-white rounded-xl border border-dashed border-border p-16 text-center">            <TrendingUp className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />            <h3 className="text-sm font-semibold text-foreground">No campaigns yet</h3>            <p className="text-xs text-muted-foreground max-w-xs mx-auto mt-1 mb-4">Create your first SMS campaign to get started.</p>          </div>        ) : (          <div className="space-y-3">            {campaigns.map((campaign) => (              <div key={campaign.id} className="group bg-white rounded-xl border border-border/60 p-4 flex flex-col md:flex-row md:items-center gap-4 hover:shadow-sm hover:border-violet-200/60 transition-all">                <div className="bg-muted/50 rounded-lg px-4 py-3 flex flex-col items-center justify-center min-w-[72px]">                  <span className="text-[10px] font-semibold text-muted-foreground uppercase leading-none mb-0.5">Rate</span>                  <span className="text-lg font-bold text-foreground leading-none">                    {campaign.stats.sent > 0 ? ((campaign.stats.delivered / campaign.stats.sent) * 100).toFixed(0) : 0}%                  </span>                </div>                <div className="flex-1 min-w-0">                  <div className="flex items-center gap-2 mb-1">                    <h3 className="text-sm font-semibold text-foreground truncate">{campaign.name}</h3>                    <Badge variant="outline" className={`rounded-md px-2 py-0 text-[10px] font-medium uppercase border ${getStatusStyles(campaign.status)}`}>                      {campaign.status}                    </Badge>                  </div>                  <div className="flex items-center gap-3 text-xs text-muted-foreground">                    <span className="flex items-center gap-1"><Calendar className="h-3 w-3" />{new Date(campaign.created_at).toLocaleDateString()}</span>                  </div>                </div>                <div className="flex items-center gap-6 md:px-4 md:border-x border-border">                  <div className="text-center">                    <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-0.5">Sent</p>                    <p className="text-sm font-bold text-foreground tabular-nums">{campaign.stats.sent.toLocaleString()}</p>                  </div>                  <div className="text-center">                    <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-0.5">Delivered</p>                    <p className="text-sm font-bold text-foreground tabular-nums">{campaign.stats.delivered.toLocaleString()}</p>                  </div>                  <div className="text-center">                    <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-0.5">Pending</p>                    <p className="text-sm font-bold text-foreground tabular-nums">{campaign.stats.pending.toLocaleString()}</p>                  </div>                </div>                <Link href={`/sms/campaigns/${campaign.id}`}>                  <Button variant="ghost" size="sm" className="rounded-lg text-xs font-medium text-muted-foreground hover:text-violet-600 gap-1">                    View <ArrowRight className="h-3.5 w-3.5" />                  </Button>                </Link>              </div>            ))}          </div>        )}      </section>    </div>  );}
