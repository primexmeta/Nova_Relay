import { getWhatsAppApiSettings } from "@/app/whatsapp-actions";
import { WhatsAppApiSettingsForm } from "@/components/whatsapp-api-settings-form";
import { RestApiKeyCard } from "@/components/rest-api-key-card";
import { ApiSwitch } from "../api-tabs";
import { Settings, Clock, Gauge, Timer, Shield, Sparkles } from "lucide-react";

export const dynamic = 'force-dynamic';

export default async function WhatsAppApiSettingsPage() {
    const settings = await getWhatsAppApiSettings();

    return (
        <div className="w-full space-y-5">
            {/* Compact Hero Header */}
            <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-[#128C7E] via-[#25D366] to-[#128C7E] p-4">
                <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M30 15 L45 30 L30 45 L15 30 Z' stroke='rgba(255,255,255,0.1)' fill='none'/%3E%3C/svg%3E\")" }}></div>
                <div className="relative flex flex-wrap items-center gap-3">
                    <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center">
                        <Settings className="h-5 w-5 text-white" />
                    </div>
                    <div className="min-w-0 flex-1 basis-48">
                        <h1 className="text-xl font-bold tracking-tight text-white">WhatsApp API Settings</h1>
                        <p className="text-white/80 text-sm">Configure rate limiting and cooldown settings</p>
                    </div>
                    <ApiSwitch variant="onColor" className="w-full sm:w-auto" />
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
                            <p className="text-xs text-muted-foreground">Control API message frequency</p>
                        </div>
                    </div>
                </div>
                <div className="bg-card rounded-xl border border-border/60 p-4 hover:border-[#25D366]/20 transition-colors">
                    <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-[#25D366]/10 to-[#25D366]/10 flex items-center justify-center">
                            <Timer className="h-4.5 w-4.5 text-[#25D366]" />
                        </div>
                        <div>
                            <h3 className="text-sm font-semibold text-foreground">Smart Cooldown</h3>
                            <p className="text-xs text-muted-foreground">Natural sending patterns</p>
                        </div>
                    </div>
                </div>
                <div className="bg-card rounded-xl border border-border/60 p-4 hover:border-[#25D366]/20 transition-colors">
                    <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-[#25D366]/10 to-[#53BDEB]/10 flex items-center justify-center">
                            <Shield className="h-4.5 w-4.5 text-[#25D366]" />
                        </div>
                        <div>
                            <h3 className="text-sm font-semibold text-foreground">API Protection</h3>
                            <p className="text-xs text-muted-foreground">Prevent restrictions</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* REST API key (MCP_API_KEY): works on /v1 only */}
            <RestApiKeyCard />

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
                    <WhatsAppApiSettingsForm initialSettings={settings} />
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
                                <span className="font-medium text-foreground">100 messages/60 min</span> for optimal delivery
                            </li>
                            <li className="flex items-center gap-2">
                                <div className="h-1 w-1 rounded-full bg-[#25D366]"></div>
                                <span className="font-medium text-foreground">2-5 seconds cooldown</span> between messages
                            </li>
                            <li className="flex items-center gap-2">
                                <div className="h-1 w-1 rounded-full bg-[#25D366]"></div>
                                <span className="font-medium text-foreground">30-60 min break</span> between batches
                            </li>
                        </ul>
                    </div>
                </div>
            </div>
        </div>
    );
}
