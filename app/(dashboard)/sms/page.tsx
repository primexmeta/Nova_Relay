// Force dynamic rendering to avoid build-time schema cache issues
export const dynamic = "force-dynamic";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { getSmsCampaignsWithStats } from "@/app/sms-actions";
import {
  Send,
  CheckCircle2,
  Users,
  FileText,
  TrendingUp,
  ArrowRight,
  MessageSquare,
  BarChart3,
} from "lucide-react";

export default async function SMSDashboard() {
  const campaigns = await getSmsCampaignsWithStats();

  const totalCampaigns = campaigns.length;
  const totalSent = campaigns.reduce((sum, c) => sum + c.stats.sent, 0);
  const totalDelivered = campaigns.reduce((sum, c) => sum + c.stats.delivered, 0);
  const totalAudiences = new Set(campaigns.map(c => c.audience_id).filter(Boolean)).size;
  const deliveryRate = totalSent > 0 ? ((totalDelivered / totalSent) * 100).toFixed(1) : '0';

  return (
    <div className="w-full space-y-8">
      {/* Page Header */}
      <header className="relative overflow-hidden rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 p-5">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.12),transparent_70%)]" />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-11 w-11 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center">
              <MessageSquare className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white">
                SMS Marketing
              </h1>
              <p className="text-white/80 text-sm">
                Send targeted text messages to your audience
              </p>
            </div>
          </div>
          <Link href="/sms/campaigns">
            <Button
              size="sm"
              className="gap-2 font-medium bg-white text-violet-700 hover:bg-white/90 shadow-sm"
            >
              <Send className="h-4 w-4" />
              New Campaign
            </Button>
          </Link>
        </div>
      </header>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Campaigns",
            value: String(totalCampaigns),
            icon: TrendingUp,
            color: "text-violet-600",
            bg: "bg-violet-500/10",
          },
          {
            label: "Messages Sent",
            value: totalSent.toLocaleString(),
            icon: Send,
            color: "text-blue-600",
            bg: "bg-blue-500/10",
          },
          {
            label: "Delivery Rate",
            value: `${deliveryRate}%`,
            icon: CheckCircle2,
            color: "text-emerald-600",
            bg: "bg-emerald-500/10",
          },
          {
            label: "Audiences",
            value: String(totalAudiences),
            icon: Users,
            color: "text-amber-600",
            bg: "bg-amber-500/10",
          },
        ].map((stat, idx) => (
          <div
            key={idx}
            className="group bg-white rounded-xl border border-border/60 p-4 hover:border-violet-200/60 transition-colors"
          >
            <div className="flex items-center gap-3 mb-3">
              <div
                className={`h-9 w-9 rounded-lg ${stat.bg} flex items-center justify-center`}
              >
                <stat.icon className={`h-4 w-4 ${stat.color}`} />
              </div>
            </div>
            <p className="text-xs font-medium text-muted-foreground">
              {stat.label}
            </p>
            <p className="text-2xl font-bold text-foreground tracking-tight mt-0.5">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            title: "Campaigns",
            href: "/sms/campaigns",
            icon: TrendingUp,
            desc: "View and manage all your SMS campaigns",
            color: "text-violet-600",
            bg: "bg-violet-500/10",
            hoverBg: "group-hover:bg-violet-500/20",
          },
          {
            title: "Audiences",
            href: "/sms/audiences",
            icon: Users,
            desc: "Manage your contact lists and segments",
            color: "text-blue-600",
            bg: "bg-blue-500/10",
            hoverBg: "group-hover:bg-blue-500/20",
          },
          {
            title: "Templates",
            href: "/sms/templates",
            icon: FileText,
            desc: "Create and manage message templates",
            color: "text-indigo-600",
            bg: "bg-indigo-500/10",
            hoverBg: "group-hover:bg-indigo-500/20",
          },
        ].map((link, idx) => (
          <Link key={idx} href={link.href} className="group">
            <div className="bg-white rounded-xl border border-border/60 p-6 hover:shadow-md hover:border-violet-200/60 transition-all duration-200">
              <div className="flex items-center justify-between mb-3">
                <div
                  className={`h-10 w-10 rounded-lg ${link.bg} ${link.hoverBg} flex items-center justify-center transition-colors`}
                >
                  <link.icon className={`h-5 w-5 ${link.color}`} />
                </div>
                <ArrowRight
                  className={`h-4 w-4 text-muted-foreground group-hover:text-violet-600 group-hover:translate-x-1 transition-all`}
                />
              </div>
              <h3 className="font-semibold text-foreground mb-1">
                {link.title}
              </h3>
              <p className="text-sm text-muted-foreground">{link.desc}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
