// Force dynamic rendering to avoid build-time schema cache issues
export const dynamic = "force-dynamic";
import { getSmsSettings } from "@/app/sms-actions";
import { SmsSettingsForm } from "@/components/sms-settings-form";
import { Settings, Clock, Gauge, Timer, Shield } from "lucide-react";

export default async function SMSSettingsPage() {
  const settings = await getSmsSettings();

  return (
    <div className="w-full space-y-5">
      {/* Header */}
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 p-4">
        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M30 15 L45 30 L30 45 L15 30 Z' stroke='rgba(255,255,255,0.1)' fill='none'/%3E%3C/svg%3E\")" }} />
        <div className="relative flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center">
            <Settings className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">SMS Settings</h1>
            <p className="text-white/80 text-sm">Configure rate limiting and break settings</p>
          </div>
        </div>
      </div>

      {/* Info Cards */}
      <div className="grid gap-3 md:grid-cols-3">
        {[
          { icon: Gauge, label: "Rate Limiting", desc: "Control message frequency", color: "text-violet-600", bg: "from-violet-500/10 to-purple-500/10" },
          { icon: Timer, label: "Batch Processing", desc: "Configure breaks between batches", color: "text-indigo-600", bg: "from-indigo-500/10 to-blue-500/10" },
          { icon: Shield, label: "Safe Messaging", desc: "Prevent carrier restrictions", color: "text-purple-600", bg: "from-purple-500/10 to-pink-500/10" },
        ].map(({ icon: Icon, label, desc, color, bg }) => (
          <div key={label} className="bg-white rounded-xl border border-border/60 p-4">
            <div className="flex items-center gap-3">
              <div className={`h-9 w-9 rounded-lg bg-gradient-to-br ${bg} flex items-center justify-center`}>
                <Icon className={`h-4 w-4 ${color}`} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-foreground">{label}</h3>
                <p className="text-xs text-muted-foreground">{desc}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Settings Form */}
      <div className="bg-white rounded-xl border border-border/60 overflow-hidden">
        <div className="px-4 py-3 border-b border-border/60 flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-violet-500/10 to-purple-500/10 flex items-center justify-center">
            <Clock className="h-4 w-4 text-violet-600" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">Rate Limiting Configuration</h2>
            <p className="text-xs text-muted-foreground">Set message limits and pause durations</p>
          </div>
        </div>
        <div className="p-4">
          <SmsSettingsForm initialSettings={settings} />
        </div>
      </div>
    </div>
  );
}
// Force dynamic rendering to avoid build-time schema cache issuesexport const dynamic = "force-dynamic";import { getSmsSettings } from "@/app/sms-actions";import { SmsSettingsForm } from "@/components/sms-settings-form";import { Settings, Clock, Gauge, Timer, Shield, Sparkles } from "lucide-react";export default async function SMSSettingsPage() {  const settings = await getSmsSettings();  return (    <div className="w-full space-y-5">      {/* Header */}      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 p-4">        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M30 15 L45 30 L30 45 L15 30 Z' stroke='rgba(255,255,255,0.1)' fill='none'/%3E%3C/svg%3E\")" }} />        <div className="relative flex items-center gap-3">          <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center">            <Settings className="h-5 w-5 text-white" />          </div>          <div>            <h1 className="text-xl font-bold tracking-tight text-white">SMS Settings</h1>            <p className="text-white/80 text-sm">Configure rate limiting and break settings</p>          </div>        </div>      </div>      {/* Info Cards */}      <div className="grid gap-3 md:grid-cols-3">        {[          { icon: Gauge, label: "Rate Limiting", desc: "Control message frequency", color: "text-violet-600", bg: "from-violet-500/10 to-purple-500/10" },          { icon: Timer, label: "Batch Processing", desc: "Configure breaks between batches", color: "text-indigo-600", bg: "from-indigo-500/10 to-blue-500/10" },          { icon: Shield, label: "Safe Messaging", desc: "Prevent carrier restrictions", color: "text-purple-600", bg: "from-purple-500/10 to-pink-500/10" },        ].map(({ icon: Icon, label, desc, color, bg }) => (          <div key={label} className="bg-white rounded-xl border border-border/60 p-4">            <div className="flex items-center gap-3">              <div className={`h-9 w-9 rounded-lg bg-gradient-to-br ${bg} flex items-center justify-center`}>                <Icon className={`h-4 w-4 ${color}`} />              </div>              <div>                <h3 className="text-sm font-semibold text-foreground">{label}</h3>                <p className="text-xs text-muted-foreground">{desc}</p>              </div>            </div>          </div>        ))}      </div>      {/* Settings Form */}      <div className="bg-white rounded-xl border border-border/60 overflow-hidden">        <div className="px-4 py-3 border-b border-border/60 flex items-center gap-2.5">          <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-violet-500/10 to-purple-500/10 flex items-center justify-center">            <Clock className="h-4 w-4 text-violet-600" />          </div>          <div>            <h2 className="text-sm font-semibold text-foreground">Rate Limiting Configuration</h2>            <p className="text-xs text-muted-foreground">Set message limits and pause durations</p>          </div>        </div>        <div className="p-4">          <SmsSettingsForm initialSettings={settings} />        </div>      </div>    </div>  );}
