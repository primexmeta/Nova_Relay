export const dynamic = "force-dynamic";

import { notFound } from "next/navigation";
import { getFeatureFlags } from "@/app/actions/featureFlags";
import { getSmsSendingLog } from "@/app/logs-actions";
import { LogTable, LogColumn, StatusBadge, formatTs } from "@/components/log-table";
import { Smartphone, Send } from "lucide-react";

const PAGE_SIZE = 50;
const BASE = "/logs/sms";

const columns: LogColumn[] = [
    {
        key: "contact", label: "Recipient",
        render: (_: any, row: any) => {
            const c = row.contact;
            if (!c) return <span className="text-muted-foreground/40">—</span>;
            return (
                <div className="flex flex-col leading-tight">
                    <span className="font-medium text-foreground text-xs">{c.company_name ?? "—"}</span>
                    <span className="text-xs text-muted-foreground">{c.phone_number ?? ""}</span>
                </div>
            );
        },
    },
    { key: "campaign", label: "Campaign", render: (_: any, row: any) => row.campaign?.subject ?? <span className="text-muted-foreground/40">—</span> },
    { key: "status", label: "Status", render: (v: string) => <StatusBadge value={v} /> },
    { key: "message_sid", label: "Twilio SID", render: (v: string | null) => v ? <span className="font-mono text-xs">{v}</span> : <span className="text-muted-foreground/40">—</span> },
    { key: "sent_at", label: "Sent", render: (v: string) => <span className="text-xs text-muted-foreground">{formatTs(v) ?? "—"}</span> },
    { key: "delivered_at", label: "Delivered", render: (v: string) => <span className="text-xs text-muted-foreground">{formatTs(v) ?? "—"}</span> },
    { key: "error_message", label: "Error", render: (v: string | null) => v ? <span className="text-xs text-red-500 max-w-[180px] truncate block" title={v}>{v}</span> : <span className="text-muted-foreground/40">—</span> },
];

export default async function SmsLogsPage({
    searchParams,
}: {
    searchParams: Promise<{ page?: string }>;
}) {
    const flags = getFeatureFlags();
    if (!flags.sms) notFound();

    const params = await searchParams;
    const page = Math.max(1, parseInt(params.page ?? "1", 10));
    const { rows, total } = await getSmsSendingLog(page, PAGE_SIZE);

    return (
        <div className="w-full space-y-5">
            <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-[#8B5CF6] to-purple-700 p-4">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.1),transparent_70%)]" />
                <div className="relative flex items-center gap-3">
                    <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center">
                        <Smartphone className="h-5 w-5 text-white" />
                    </div>
                    <div>
                        <h1 className="text-lg font-bold text-white">SMS Logs</h1>
                        <p className="text-white/80 text-sm">Campaign message sending history and Twilio status</p>
                    </div>
                </div>
            </div>

            <div className="border border-border rounded-xl bg-white overflow-hidden">
                <div className="flex items-center gap-2.5 px-5 py-3.5 border-b border-border bg-muted/20">
                    <div className="h-7 w-7 rounded-md bg-[#8B5CF6]/10 flex items-center justify-center">
                        <Send className="h-3.5 w-3.5 text-[#8B5CF6]" />
                    </div>
                    <div>
                        <p className="text-sm font-semibold text-foreground">Message Sending Log</p>
                        <p className="text-xs text-muted-foreground">{total} records</p>
                    </div>
                </div>
                <div className="p-5">
                    <LogTable rows={rows} columns={columns} total={total}
                        page={page} pageSize={PAGE_SIZE} basePath={BASE}
                        emptyMessage="No SMS messages sent yet." />
                </div>
            </div>
        </div>
    );
}
