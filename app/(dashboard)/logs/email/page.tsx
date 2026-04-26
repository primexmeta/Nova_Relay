export const dynamic = "force-dynamic";

import { notFound } from "next/navigation";
import { getFeatureFlags } from "@/app/actions/featureFlags";
import { getEmailSendingLog, getEmailAutomationLog } from "@/app/logs-actions";
import { LogTable, LogColumn, StatusBadge, formatTs } from "@/components/log-table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Mail, Send, Bot } from "lucide-react";

const PAGE_SIZE = 50;
const BASE = "/logs/email";

const sendingColumns: LogColumn[] = [
    {
        key: "contact", label: "Recipient",
        render: (_: any, row: any) => {
            const c = row.contact;
            if (!c) return <span className="text-muted-foreground/40">—</span>;
            return (
                <div className="flex flex-col leading-tight">
                    <span className="font-medium text-foreground text-xs">{c.company_name ?? "—"}</span>
                    <span className="text-xs text-muted-foreground">{c.email ?? ""}</span>
                </div>
            );
        },
    },
    { key: "campaign", label: "Campaign", render: (_: any, row: any) => row.campaign?.subject ?? <span className="text-muted-foreground/40">—</span> },
    { key: "status", label: "Status", render: (v: string) => <StatusBadge value={v} /> },
    { key: "sent_at", label: "Sent", render: (v: string) => <span className="text-xs text-muted-foreground">{formatTs(v) ?? "—"}</span> },
    { key: "error_message", label: "Error", render: (v: string | null) => v ? <span className="text-xs text-red-500 max-w-[180px] truncate block" title={v}>{v}</span> : <span className="text-muted-foreground/40">—</span> },
    { key: "created_at", label: "Created", render: (v: string) => <span className="text-xs text-muted-foreground">{formatTs(v) ?? "—"}</span> },
];

const automationColumns: LogColumn[] = [
    { key: "contact_identifier", label: "Sender", render: (v: string) => <span className="text-xs font-medium">{v}</span> },
    { key: "reply_type", label: "Type", render: (v: string) => <StatusBadge value={v} /> },
    { key: "trigger_text", label: "Subject", render: (v: string | null) => v ? <span className="text-xs max-w-[200px] truncate block" title={v}>{v}</span> : <span className="text-muted-foreground/40">—</span> },
    { key: "reply_text", label: "Reply", render: (v: string | null) => v ? <span className="text-xs max-w-[220px] truncate block" title={v}>{v}</span> : <span className="text-muted-foreground/40">—</span> },
    { key: "flow_step_id", label: "Step", render: (v: string | null) => v ? <span className="font-mono text-xs">{v}</span> : <span className="text-muted-foreground/40">—</span> },
    { key: "sent_at", label: "Sent At", render: (v: string) => <span className="text-xs text-muted-foreground">{formatTs(v) ?? "—"}</span> },
];

export default async function EmailLogsPage({
    searchParams,
}: {
    searchParams: Promise<{ sp?: string; ap?: string }>;
}) {
    const flags = getFeatureFlags();
    if (!flags.email) notFound();

    const params = await searchParams;
    const sp = Math.max(1, parseInt(params.sp ?? "1", 10));
    const ap = Math.max(1, parseInt(params.ap ?? "1", 10));

    const [sending, automation] = await Promise.all([
        getEmailSendingLog(sp, PAGE_SIZE),
        getEmailAutomationLog(ap, PAGE_SIZE),
    ]);

    return (
        <div className="w-full space-y-5">
            <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-[#1BA4E5] to-blue-600 p-4">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.1),transparent_70%)]" />
                <div className="relative flex items-center gap-3">
                    <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center">
                        <Mail className="h-5 w-5 text-white" />
                    </div>
                    <div>
                        <h1 className="text-lg font-bold text-white">Email Logs</h1>
                        <p className="text-white/80 text-sm">Campaign sending history and automation replies</p>
                    </div>
                </div>
            </div>

            <Tabs defaultValue="sending" className="w-full">
                <TabsList className="w-full h-12 bg-muted/50 border border-border rounded-xl p-1 grid grid-cols-2 gap-1">
                    <TabsTrigger value="sending" className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-foreground h-full gap-2 text-sm font-medium transition-all">
                        <Send className="h-3.5 w-3.5 text-[#1BA4E5]" />
                        <span>Sending Log</span>
                        <span className="ml-1 text-[10px] font-semibold bg-[#1BA4E5]/10 text-[#1BA4E5] rounded-full px-2 py-0.5">{sending.total}</span>
                    </TabsTrigger>
                    <TabsTrigger value="automation" className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-foreground h-full gap-2 text-sm font-medium transition-all">
                        <Bot className="h-3.5 w-3.5 text-violet-600" />
                        <span>Automation Log</span>
                        <span className="ml-1 text-[10px] font-semibold bg-violet-100 text-violet-600 rounded-full px-2 py-0.5">{automation.total}</span>
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="sending" className="mt-4">
                    <div className="border border-border rounded-xl bg-white overflow-hidden">
                        <div className="p-5">
                            <LogTable rows={sending.rows} columns={sendingColumns} total={sending.total}
                                page={sp} pageSize={PAGE_SIZE} basePath={BASE} pageParam="sp"
                                emptyMessage="No campaign emails sent yet." />
                        </div>
                    </div>
                </TabsContent>

                <TabsContent value="automation" className="mt-4">
                    <div className="border border-border rounded-xl bg-white overflow-hidden">
                        <div className="p-5">
                            <LogTable rows={automation.rows} columns={automationColumns} total={automation.total}
                                page={ap} pageSize={PAGE_SIZE} basePath={BASE} pageParam="ap"
                                emptyMessage="No automated email replies sent yet." />
                        </div>
                    </div>
                </TabsContent>
            </Tabs>
        </div>
    );
}
