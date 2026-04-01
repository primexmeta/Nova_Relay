// Force dynamic rendering to avoid build-time schema cache issues
export const dynamic = "force-dynamic";
import { Settings, Bell, Shield, Radio, Save, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export default function SMSSettingsPage() {
  return (
    <div className="w-full space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-indigo-500/10 flex items-center justify-center">
            <Settings className="h-6 w-6 text-indigo-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              SMS Settings
            </h1>
            <p className="text-muted-foreground text-sm mt-0.5">
              Configure your messaging protocols
            </p>
          </div>
        </div>
      </header>

      {/* Gateway Status */}
      <div className="bg-white rounded-xl border border-border/60 p-5">
        <div className="flex items-center gap-3 mb-4">
          <div className="h-9 w-9 rounded-lg bg-blue-500/10 flex items-center justify-center">
            <Radio className="h-4 w-4 text-blue-600" />
          </div>
          <h3 className="text-sm font-semibold text-foreground">
            Gateway Status
          </h3>
        </div>
        <div className="flex items-center justify-between p-4 bg-muted/30 rounded-lg border border-border/50">
          <div className="flex items-center gap-3">
            <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></div>
            <span className="text-sm font-medium text-foreground">
              Twilio Production (Primary)
            </span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="text-xs font-medium text-muted-foreground hover:text-violet-600"
          >
            Switch Gateway
          </Button>
        </div>
      </div>

      {/* Protocols */}
      <div className="bg-white rounded-xl border border-border/60 p-5 space-y-5">
        <h3 className="text-sm font-semibold text-foreground">
          Messaging Rules
        </h3>
        <div className="space-y-4">
          {[
            {
              icon: Bell,
              label: "Quiet Hours",
              desc: "Auto-pause campaigns between 10 PM and 8 AM",
              active: true,
            },
            {
              icon: Shield,
              label: "DNC Protection",
              desc: "Auto-sync with national Do Not Call registries",
              active: true,
            },
            {
              icon: Zap,
              label: "Smart Retry",
              desc: "Auto-retry failed messages via secondary gateway",
              active: false,
            },
          ].map((protocol, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between p-4 rounded-lg border border-border/50 hover:border-violet-200/60 transition-colors"
            >
              <div className="flex items-center gap-4">
                <div className="h-9 w-9 rounded-lg bg-muted/50 flex items-center justify-center">
                  <protocol.icon className="h-4 w-4 text-muted-foreground" />
                </div>
                <div>
                  <h4 className="text-sm font-medium text-foreground">
                    {protocol.label}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {protocol.desc}
                  </p>
                </div>
              </div>
              <Switch
                defaultChecked={protocol.active}
                className="data-[state=checked]:bg-violet-600"
              />
            </div>
          ))}
        </div>

        <div className="pt-5 border-t border-border flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4">
          <div className="space-y-2 max-w-sm">
            <Label className="text-xs font-medium text-muted-foreground">
              Global Opt-out Keyword
            </Label>
            <Input
              defaultValue="STOP"
              className="h-10 rounded-lg text-sm uppercase"
            />
            <p className="text-xs text-muted-foreground">
              Users will be auto-unsubscribed from all lists
            </p>
          </div>
          <Button className="bg-violet-600 hover:bg-violet-700 gap-2">
            <Save className="h-4 w-4" /> Save Settings
          </Button>
        </div>
      </div>
    </div>
  );
}
