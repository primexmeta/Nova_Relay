// Force dynamic rendering to avoid build-time schema cache issues
export const dynamic = "force-dynamic";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Bot,
  CheckCircle2,
  Instagram as InstagramIcon,
  Link2,
  Plus,
  Users,
  XCircle,
  Zap,
} from "lucide-react";
import { getInstagramStats } from "@/lib/instagram/automations.action";

export default async function InstagramDashboard() {
  const stats = await getInstagramStats();
  const successRate =
    stats.completed + stats.failed > 0
      ? `${((stats.completed / (stats.completed + stats.failed)) * 100).toFixed(0)}%`
      : "—";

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
                Comment &amp; DM automations for your Instagram account
              </p>
            </div>
          </div>
          <Link href={stats.connections ? "/instagram/automations/new" : "/instagram/connect"}>
            <Button
              size="sm"
              className="gap-2 font-medium bg-white text-pink-700 hover:bg-white/90 shadow-sm"
            >
              {stats.connections ? <Plus className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
              {stats.connections ? "New Automation" : "Connect Instagram"}
            </Button>
          </Link>
        </div>
      </header>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Active Automations",
            value: stats.activeAutomations.toLocaleString(),
            icon: Zap,
            color: "text-pink-600",
            bg: "bg-pink-500/10",
          },
          {
            label: "Runs",
            value: stats.runs.toLocaleString(),
            icon: Activity,
            color: "text-purple-600",
            bg: "bg-purple-500/10",
          },
          {
            label: "Success Rate",
            value: successRate,
            icon: stats.failed > stats.completed ? XCircle : CheckCircle2,
            color: "text-emerald-600",
            bg: "bg-emerald-500/10",
          },
          {
            label: "Contacts Reached",
            value: stats.contacts.toLocaleString(),
            icon: Users,
            color: "text-amber-600",
            bg: "bg-amber-500/10",
          },
        ].map((stat, idx) => (
          <div
            key={idx}
            className="bg-white rounded-xl border border-border/60 p-5 hover:border-pink-200/60 transition-colors"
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
            title: "Connect",
            href: "/instagram/connect",
            icon: Link2,
            desc: stats.connections
              ? `${stats.connections} account${stats.connections === 1 ? "" : "s"} connected`
              : "Link your Instagram Business or Creator account",
            color: "text-pink-600",
            bg: "bg-pink-500/10",
            hoverBg: "group-hover:bg-pink-500/20",
          },
          {
            title: "Automations",
            href: "/instagram/automations",
            icon: Bot,
            desc: "Auto-DM commenters, answer DMs, story replies and Live comments",
            color: "text-purple-600",
            bg: "bg-purple-500/10",
            hoverBg: "group-hover:bg-purple-500/20",
          },
          {
            title: "Activity",
            href: "/instagram/activity",
            icon: Activity,
            desc: "See every reply your automations sent, and why any failed",
            color: "text-orange-600",
            bg: "bg-orange-500/10",
            hoverBg: "group-hover:bg-orange-500/20",
          },
        ].map((link, idx) => (
          <Link key={idx} href={link.href} className="group">
            <div className="bg-white rounded-xl border border-border/60 p-6 hover:shadow-md hover:border-pink-200/60 transition-all duration-200">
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
