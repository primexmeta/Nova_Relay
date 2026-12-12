// Force dynamic rendering to avoid build-time schema cache issues
export const dynamic = "force-dynamic";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import {
  Send,
  CheckCircle2,
  Eye,
  Users,
  FileText,
  TrendingUp,
  ArrowRight,
  Instagram as InstagramIcon,
  Bot,
  ExternalLink,
  Sparkles,
} from "lucide-react";
import { OCHRA_TAGLINE, ochraFlowUrl } from "@/lib/ochra";
// import { getInstagramCampaignsWithStats } from "@/lib/instagram/campaigns.action"

export default async function InstagramDashboard() {
  // const campaigns = await getInstagramCampaignsWithStats()

  // const totalCampaigns = campaigns.length
  // const totalSent = campaigns.reduce((sum: number, c: any) => sum + (c.stats?.sent || 0), 0)
  // const totalDelivered = campaigns.reduce((sum: number, c: any) => sum + (c.stats?.delivered || 0), 0)
  // const totalRead = campaigns.reduce((sum: number, c: any) => sum + (c.stats?.read || 0), 0)
  // const deliveryRate = totalSent > 0 ? ((totalDelivered / totalSent) * 100).toFixed(1) : '0'
  // const readRate = totalSent > 0 ? ((totalRead / totalSent) * 100).toFixed(1) : '0'

  return (
    <div className="w-full space-y-8">
      {/* Page Header */}
      <header className="relative overflow-hidden rounded-xl bg-gradient-to-r from-pink-500 via-purple-600 to-orange-400 p-5">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.12),transparent_70%)]" />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-11 w-11 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center">
              <InstagramIcon className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white">
                Instagram Marketing
              </h1>
              <p className="text-white/80 text-sm">
                DM campaigns, audiences & creative templates
              </p>
            </div>
          </div>
          <Link href="/instagram/campaigns">
            <Button
              size="sm"
              className="gap-2 font-medium bg-white text-pink-700 hover:bg-white/90 shadow-sm"
            >
              <Send className="h-4 w-4" />
              New Campaign
            </Button>
          </Link>
        </div>
      </header>

      {/* Ochra Flow promo */}
      <section className="grid grid-cols-1 gap-4 overflow-hidden rounded-xl border border-pink-200/70 bg-card md:grid-cols-[1.5fr_1fr] dark:border-pink-500/30">
        <div className="p-5 sm:p-6">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-pink-500/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-pink-700 dark:text-pink-300">
            <Sparkles className="h-3 w-3" />
            Automation · Ochra Flow
          </p>
          <h2 className="mt-3 text-lg font-bold tracking-tight text-foreground sm:text-xl">{OCHRA_TAGLINE}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Comment replies, comment-to-DM, follow-gated rewards and keyword DMs for Instagram — built by
            PrimeX Meta, free to start, no card needed.
          </p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Button asChild className="gap-2 bg-pink-600 text-white hover:bg-pink-700">
              <a href={ochraFlowUrl("overview-card")} target="_blank" rel="noopener noreferrer">
                Start free
                <ExternalLink className="h-4 w-4" />
              </a>
            </Button>
            <Button asChild variant="outline" className="gap-2">
              <Link href="/instagram/automation">
                See what it does
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
        <ul className="grid content-center gap-2.5 border-t border-border/60 bg-muted/30 p-5 text-sm text-muted-foreground md:border-l md:border-t-0 sm:p-6">
          {[
            "Replies to comments on posts and reels",
            "DMs everyone who commented, with link buttons",
            "Checks who follows you before the reward",
            "Hides hostile comments at your threshold",
          ].map((line) => (
            <li key={line} className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Campaigns",
            value: "—",
            icon: TrendingUp,
            color: "text-pink-600",
            bg: "bg-pink-500/10",
          },
          {
            label: "Messages Sent",
            value: "—",
            icon: Send,
            color: "text-purple-600",
            bg: "bg-purple-500/10",
          },
          {
            label: "Delivery Rate",
            value: "—",
            icon: CheckCircle2,
            color: "text-emerald-600",
            bg: "bg-emerald-500/10",
          },
          {
            label: "Read Rate",
            value: "—",
            icon: Eye,
            color: "text-amber-600",
            bg: "bg-amber-500/10",
          },
        ].map((stat, idx) => (
          <div
            key={idx}
            className="bg-card rounded-xl border border-border/60 p-5 hover:border-pink-200/60 transition-colors"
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
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            title: "Automation",
            href: "/instagram/automation",
            icon: Bot,
            desc: "Comment replies, DMs and follow-gated rewards on Ochra Flow",
            color: "text-pink-600",
            bg: "bg-pink-500/10",
            hoverBg: "group-hover:bg-pink-500/20",
          },
          {
            title: "Campaigns",
            href: "/instagram/campaigns",
            icon: TrendingUp,
            desc: "Create and manage DM broadcast campaigns",
            color: "text-pink-600",
            bg: "bg-pink-500/10",
            hoverBg: "group-hover:bg-pink-500/20",
          },
          {
            title: "Audiences",
            href: "/instagram/audiences",
            icon: Users,
            desc: "Organize contact lists and segments",
            color: "text-purple-600",
            bg: "bg-purple-500/10",
            hoverBg: "group-hover:bg-purple-500/20",
          },
          {
            title: "Templates",
            href: "/instagram/templates",
            icon: FileText,
            desc: "Design and save reusable message templates",
            color: "text-orange-600",
            bg: "bg-orange-500/10",
            hoverBg: "group-hover:bg-orange-500/20",
          },
        ].map((link, idx) => (
          <Link key={idx} href={link.href} className="group">
            <div className="bg-card rounded-xl border border-border/60 p-6 hover:shadow-md hover:border-pink-200/60 transition-all duration-200">
              <div className="flex items-center justify-between mb-3">
                <div
                  className={`h-10 w-10 rounded-lg ${link.bg} ${link.hoverBg} flex items-center justify-center transition-colors`}
                >
                  <link.icon className={`h-5 w-5 ${link.color}`} />
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-pink-600 group-hover:translate-x-1 transition-all" />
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
