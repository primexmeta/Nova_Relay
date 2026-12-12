export const dynamic = "force-dynamic";

import { notFound } from "next/navigation";
import { getFeatureFlags } from "@/app/actions/featureFlags";
import { getAiInteractionLog, getAiCostSummary } from "@/app/logs-actions";
import { AiCostPanel } from "@/components/ai-cost-panel";
import { LogColumn, LogTable } from "@/components/log-table";
import { Bot, MessageCircle, Mail } from "lucide-react";

const PAGE_SIZE = 50;
const BASE = "/logs/ai";

const columns: LogColumn[] = [
    { key: "platform", label: "Platform", type: "platform" },
    { key: "contact_identifier", label: "Contact", type: "text-mono" },
    { key: "feature", label: "Feature", type: "text-mono" },
    { key: "model", label: "Model", type: "text-mono" },
    { key: "status", label: "Status", type: "status" },
    { key: "input_tokens", label: "Tokens", type: "tokens" },
    { key: "cost_usd", label: "Cost", type: "cost" },
    { key: "final_prompt", label: "Final Prompt", type: "text-truncate", maxWidth: "280px" },
    { key: "user_input", label: "User Input", type: "text-truncate", maxWidth: "240px" },
    { key: "response_text", label: "Claude Response", type: "text-truncate", maxWidth: "260px" },
    { key: "error_message", label: "Error", type: "error" },
    { key: "latency_ms", label: "Latency", type: "latency" },
    { key: "created_at", label: "Created", type: "timestamp" },
];

export default async function AiLogsPage({
    searchParams,
}: {
    searchParams: Promise<{ wp?: string; ep?: string }>;
}) {
    const flags = getFeatureFlags();
    if (!flags.whatsapp && !flags.email) notFound();

    const params = await searchParams;
    const wp = Math.max(1, parseInt(params.wp ?? "1", 10));
    const ep = Math.max(1, parseInt(params.ep ?? "1", 10));

    const [whatsappLogs, emailLogs, costSummary] = await Promise.all([
        getAiInteractionLog("whatsapp", wp, PAGE_SIZE),
        getAiInteractionLog("email", ep, PAGE_SIZE),
        getAiCostSummary(),
    ]);

    return (
        <div className="w-full space-y-5">
            <div className="relative overflow-hidden rounded-xl p-4" style={{ background: "linear-gradient(to right, #0f172a, #1e293b, #334155)" }}>
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_40%,rgba(255,255,255,0.15),transparent_70%)]" />
                <div className="relative flex items-center gap-3">
                    <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center">
                        <Bot className="h-5 w-5 text-white" />
                    </div>
                    <div>
                        <h1 className="text-lg font-bold text-white">AI Logs</h1>
                        <p className="text-white/80 text-sm">Full Claude prompt/response traces for WhatsApp and Email automations</p>
                    </div>
                </div>
            </div>

            <AiCostPanel summary={costSummary} />

            {flags.whatsapp && (
                <div className="border border-border rounded-xl bg-card overflow-hidden">
                    <div className="flex items-center gap-2.5 px-5 py-3.5 border-b border-border bg-muted/20">
                        <div className="h-7 w-7 rounded-md bg-[#25D366]/10 flex items-center justify-center">
                            <MessageCircle className="h-3.5 w-3.5 text-[#25D366]" />
                        </div>
                        <div>
                            <p className="text-sm font-semibold text-foreground">WhatsApp Claude Interactions</p>
                            <p className="text-xs text-muted-foreground">{whatsappLogs.total} records</p>
                        </div>
                    </div>
                    <div className="p-5">
                        <LogTable
                            rows={whatsappLogs.rows}
                            columns={columns}
                            total={whatsappLogs.total}
                            page={wp}
                            pageSize={PAGE_SIZE}
                            basePath={BASE}
                            pageParam="wp"
                            emptyMessage="No WhatsApp AI interactions logged yet."
                        />
                    </div>
                </div>
            )}

            {flags.email && (
                <div className="border border-border rounded-xl bg-card overflow-hidden">
                    <div className="flex items-center gap-2.5 px-5 py-3.5 border-b border-border bg-muted/20">
                        <div className="h-7 w-7 rounded-md bg-[#1BA4E5]/10 flex items-center justify-center">
                            <Mail className="h-3.5 w-3.5 text-[#1BA4E5]" />
                        </div>
                        <div>
                            <p className="text-sm font-semibold text-foreground">Email Claude Interactions</p>
                            <p className="text-xs text-muted-foreground">{emailLogs.total} records</p>
                        </div>
                    </div>
                    <div className="p-5">
                        <LogTable
                            rows={emailLogs.rows}
                            columns={columns}
                            total={emailLogs.total}
                            page={ep}
                            pageSize={PAGE_SIZE}
                            basePath={BASE}
                            pageParam="ep"
                            emptyMessage="No Email AI interactions logged yet."
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
