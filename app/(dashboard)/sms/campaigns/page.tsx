// Force dynamic rendering to avoid build-time schema cache issues
export const dynamic = "force-dynamic";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Send,
  CheckCircle2,
  XCircle,
  Calendar,
  Plus,
  TrendingUp,
  Zap,
  ArrowRight,
  Search,
  Filter,
  Smartphone,
  MessageSquare,
  Clock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default async function SMSCampaignsPage() {
  const campaigns = [
    {
      id: "1",
      name: "Summer Flash Sale",
      status: "sent",
      created_at: new Date().toISOString(),
      stats: { sent: 5000, delivered: 4950, read: 4200 },
    },
    {
      id: "2",
      name: "Welcome Sequence",
      status: "scheduled",
      created_at: new Date().toISOString(),
      stats: { sent: 0, delivered: 0, read: 0 },
    },
    {
      id: "3",
      name: "Product Launch Alert",
      status: "processing",
      created_at: new Date().toISOString(),
      stats: { sent: 1200, delivered: 1180, read: 900 },
    },
  ];

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <header className="relative overflow-hidden rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 p-4">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.12),transparent_70%)]" />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
              <TrendingUp className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                Campaigns
              </h1>
              <p className="text-white/80 text-sm">
                Schedule and track SMS campaigns
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative hidden md:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/60" />
              <Input
                placeholder="Search campaigns..."
                className="pl-10 h-9 w-60 rounded-lg text-sm bg-white/15 border-white/20 text-white placeholder:text-white/50 focus:bg-white/20"
              />
            </div>
            <Button
              variant="outline"
              size="icon"
              className="rounded-lg h-9 w-9 hidden sm:flex border-white/20 text-white hover:bg-white/10"
            >
              <Filter className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: "Total Runs",
            value: "12",
            icon: TrendingUp,
            color: "text-violet-600",
            bg: "bg-violet-500/10",
          },
          {
            label: "Messages Sent",
            value: "18,420",
            icon: Send,
            color: "text-blue-600",
            bg: "bg-blue-500/10",
          },
          {
            label: "Delivery Rate",
            value: "98.5%",
            icon: CheckCircle2,
            color: "text-emerald-600",
            bg: "bg-emerald-500/10",
          },
          {
            label: "Opt-outs",
            value: "0.2%",
            icon: XCircle,
            color: "text-rose-500",
            bg: "bg-rose-500/10",
          },
        ].map((stat, idx) => (
          <div
            key={idx}
            className="group bg-white rounded-xl border border-border/60 p-4 hover:border-violet-200/60 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div
                className={`h-9 w-9 rounded-lg ${stat.bg} flex items-center justify-center`}
              >
                <stat.icon className={`h-4 w-4 ${stat.color}`} />
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  {stat.label}
                </p>
                <p className="text-2xl font-bold text-foreground tracking-tight">
                  {stat.value}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* New Campaign Accordion */}
      <div className="bg-white rounded-xl border border-border/60 overflow-hidden">
        <Accordion type="single" collapsible>
          <AccordionItem value="item-1" className="border-0">
            <AccordionTrigger className="px-6 py-4 hover:no-underline hover:bg-muted/50 transition-colors group">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-violet-500/10 flex items-center justify-center group-hover:bg-violet-600 transition-colors">
                  <Plus className="h-4 w-4 text-violet-600 group-hover:text-white transition-colors" />
                </div>
                <div className="text-left">
                  <span className="block text-sm font-semibold text-foreground">
                    Create New Campaign
                  </span>
                  <span className="block text-xs text-muted-foreground mt-0.5">
                    Schedule a new SMS broadcast to your audience
                  </span>
                </div>
              </div>
            </AccordionTrigger>
            <AccordionContent className="px-6 pb-6 pt-2 border-t">
              <div className="p-10 text-center bg-muted/30 rounded-lg border border-dashed border-border">
                <Zap className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                <h3 className="text-sm font-semibold text-foreground">
                  Campaign Builder
                </h3>
                <p className="text-xs text-muted-foreground max-w-xs mx-auto mt-1">
                  Select your contact list and message template to begin.
                </p>
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>

      {/* Campaign History */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              Campaign History
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Recent broadcasts and delivery logs
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Clock className="h-3 w-3" />
            <span>Updated just now</span>
          </div>
        </div>

        <div className="space-y-3">
          {campaigns.map((campaign) => {
            const getStatusStyles = () => {
              switch (campaign.status) {
                case "sent":
                  return "bg-emerald-50 text-emerald-700 border-emerald-200";
                case "scheduled":
                  return "bg-blue-50 text-blue-700 border-blue-200";
                case "processing":
                  return "bg-violet-50 text-violet-700 border-violet-200";
                case "failed":
                  return "bg-rose-50 text-rose-700 border-rose-200";
                default:
                  return "bg-muted text-foreground";
              }
            };

            return (
              <div
                key={campaign.id}
                className="group bg-white rounded-xl border border-border/60 p-4 flex flex-col md:flex-row md:items-center gap-4 hover:shadow-sm hover:border-violet-200/60 transition-all"
              >
                {/* Delivery % */}
                <div className="bg-muted/50 rounded-lg px-4 py-3 flex flex-col items-center justify-center min-w-[72px]">
                  <span className="text-[10px] font-semibold text-muted-foreground uppercase leading-none mb-0.5">
                    Rate
                  </span>
                  <span className="text-lg font-bold text-foreground leading-none">
                    {campaign.stats.sent > 0
                      ? (
                          (campaign.stats.delivered / campaign.stats.sent) *
                          100
                        ).toFixed(0)
                      : 0}
                    %
                  </span>
                </div>

                {/* Campaign Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="text-sm font-semibold text-foreground truncate">
                      {campaign.name}
                    </h3>
                    <Badge
                      variant="outline"
                      className={`rounded-md px-2 py-0 text-[10px] font-medium uppercase border ${getStatusStyles()}`}
                    >
                      {campaign.status}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />{" "}
                      {new Date(campaign.created_at).toLocaleDateString()}
                    </span>
                    <span className="flex items-center gap-1">
                      <Smartphone className="h-3 w-3" /> #{campaign.id}
                    </span>
                  </div>
                </div>

                {/* Stats */}
                <div className="flex items-center gap-6 md:px-4 md:border-x border-border">
                  <div className="text-center">
                    <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-0.5">
                      Sent
                    </p>
                    <p className="text-sm font-bold text-foreground tabular-nums">
                      {campaign.stats.sent.toLocaleString()}
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-0.5">
                      Delivered
                    </p>
                    <p className="text-sm font-bold text-foreground tabular-nums">
                      {campaign.stats.delivered.toLocaleString()}
                    </p>
                  </div>
                </div>

                {/* Action */}
                <div className="flex items-center gap-2 ml-auto">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="rounded-lg text-xs font-medium text-muted-foreground hover:text-violet-600"
                  >
                    View Details
                  </Button>
                  <div className="h-7 w-7 rounded-lg bg-muted/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
