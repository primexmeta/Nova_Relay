// Force dynamic rendering to avoid build-time schema cache issues
export const dynamic = "force-dynamic";
import { Link2, Zap, ArrowRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function SMSConnectPage() {
  return (
    <div className="w-full space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-blue-500/10 flex items-center justify-center">
            <Link2 className="h-6 w-6 text-blue-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              SMS Gateway
            </h1>
            <p className="text-muted-foreground text-sm mt-0.5">
              Connect your mobile API provider
            </p>
          </div>
        </div>
      </header>

      <div className="space-y-3">
        {[
          {
            name: "Twilio",
            desc: "Enterprise-grade SMS delivery via Twilio API.",
            status: "Ready",
          },
          {
            name: "MessageBird",
            desc: "Global messaging reach with high deliverability.",
            status: "Coming Soon",
          },
          {
            name: "Vonage (Nexmo)",
            desc: "Reliable SMS gateway for international outreach.",
            status: "Coming Soon",
          },
        ].map((provider, idx) => (
          <div
            key={idx}
            className="group bg-white rounded-xl border border-border/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:shadow-sm hover:border-violet-200/60 transition-all"
          >
            <div className="flex items-center gap-4">
              <div className="h-10 w-10 rounded-lg bg-violet-500/10 flex items-center justify-center group-hover:bg-violet-500/20 transition-colors">
                <Zap className="h-5 w-5 text-violet-600" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  {provider.name}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {provider.desc}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Badge
                variant="outline"
                className={`text-[10px] font-medium px-2 py-0.5 ${
                  provider.status === "Ready"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {provider.status}
              </Badge>
              <Button
                size="sm"
                variant="ghost"
                className="rounded-lg text-xs font-medium text-muted-foreground hover:text-violet-600"
              >
                Connect <ArrowRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
