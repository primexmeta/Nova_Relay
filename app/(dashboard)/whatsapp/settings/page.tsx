import { getWhatsAppSettings } from "@/app/whatsapp-actions";
import { WhatsAppSettingsForm } from "@/components/whatsapp-settings-form";
import { Settings, Clock, Gauge, Timer, Shield, Sparkles } from "lucide-react";

export const dynamic = 'force-dynamic';

export default async function WhatsAppSettingsPage() {
    const settings = await getWhatsAppSettings();

    return (
        <div className="w-full space-y-5">
            {/* Compact Hero Header */}
            <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-[#128C7E] via-[#25D366] to-[#128C7E] p-4">
                <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M30 15 L45 30 L30 45 L15 30 Z' stroke='rgba(255,255,255,0.1)' fill='none'/%3E%3C/svg%3E\")" }}></div>
                <div className="relative flex items-center gap-3">
                    <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center">
                        <Settings className="h-5 w-5 text-white" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold tracking-tight text-white">WhatsApp Settings</h1>
                        <p className="text-white/80 text-sm">Configure rate limiting and break settings</p>
                    </div>
                </div>
            </div>

            {/* Compact Info Cards */}
            <div className="grid gap-3 md:grid-cols-3">
                <div className="bg-card rounded-xl border border-border/60 p-4 hover:border-primary/20 transition-colors">
                    <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-primary/10 to-[#25D366]/10 flex items-center justify-center">
                            <Gauge className="h-4.5 w-4.5 text-primary" />
                        </div>
                        <div>
                            <h3 className="text-sm font-semibold text-foreground">Rate Limiting</h3>
                            <p className="text-xs text-muted-foreground">Control message frequency</p>
                        </div>
                    </div>
                </div>
                <div className="bg-card rounded-xl border border-border/60 p-4 hover:border-[#25D366]/20 transition-colors">
                    <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-[#25D366]/10 to-[#25D366]/10 flex items-center justify-center">
                            <Timer className="h-4.5 w-4.5 text-[#25D366]" />
                        </div>
                        <div>
                            <h3 className="text-sm font-semibold text-foreground">Batch Processing</h3>
                            <p className="text-xs text-muted-foreground">Configure breaks between batches</p>
                        </div>
                    </div>
                </div>
                <div className="bg-card rounded-xl border border-border/60 p-4 hover:border-[#25D366]/20 transition-colors">
                    <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-[#25D366]/10 to-[#53BDEB]/10 flex items-center justify-center">
                            <Shield className="h-4.5 w-4.5 text-[#25D366]" />
                        </div>
                        <div>
                            <h3 className="text-sm font-semibold text-foreground">Safe Messaging</h3>
                            <p className="text-xs text-muted-foreground">Prevent account restrictions</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Settings Form */}
            <div className="bg-card rounded-xl border border-border/60 overflow-hidden">
                <div className="px-4 py-3 border-b border-border/60 flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-primary/10 to-[#25D366]/10 flex items-center justify-center">
                        <Clock className="h-4 w-4 text-primary" />
                    </div>
                    <div>
                        <h2 className="text-sm font-semibold text-foreground">Rate Limiting Configuration</h2>
                        <p className="text-xs text-muted-foreground">Set message limits and pause durations</p>
                    </div>
                </div>
                <div className="p-4">
                    <WhatsAppSettingsForm initialSettings={settings} />
                </div>
            </div>

            {/* Compact Tips */}
            <div className="bg-gray-50/80 rounded-xl p-4 border border-border/60">
                <div className="flex items-start gap-3">
                    <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-primary/10 to-[#25D366]/10 flex items-center justify-center shrink-0">
                        <Sparkles className="h-4 w-4 text-primary" />
                    </div>
                    <div>
                        <h3 className="text-sm font-semibold text-foreground mb-2">Recommended Settings</h3>
                        <ul className="space-y-1.5 text-xs text-muted-foreground">
                            <li className="flex items-center gap-2">
                                <div className="h-1 w-1 rounded-full bg-primary"></div>
                                <span className="font-medium text-foreground">10-15 messages/min</span> for new accounts
                            </li>
                            <li className="flex items-center gap-2">
                                <div className="h-1 w-1 rounded-full bg-[#25D366]"></div>
                                Increase gradually as account gains trust
                            </li>
                            <li className="flex items-center gap-2">
                                <div className="h-1 w-1 rounded-full bg-[#25D366]"></div>
                                Use longer breaks for large campaigns
                            </li>
                        </ul>
                    </div>
                </div>
            </div>
        </div>
    );
}
