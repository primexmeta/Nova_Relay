export const dynamic = "force-dynamic";

import { getWhatsAppSendingLog, getWhatsAppAutomationLog, getWhatsAppSentMessages, getWhatsAppQueue } from "@/app/logs-actions";
import { LogTable, LogColumn } from "@/components/log-table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MessageCircle, Send, Bot, Megaphone, Clock } from "lucide-react";

const PAGE_SIZE = 50;
const BASE = "/logs/whatsapp";
const TABS = ["all", "queue", "sending", "automation"] as const;
type Tab = (typeof TABS)[number];

// every message sent from the number, wherever it came from
const sentColumns: LogColumn[] = [
    { key: "contact", label: "To", type: "contact" },
    { key: "preview", label: "Message", type: "text-truncate", maxWidth: "320px" },
    { key: "source", label: "From", type: "source" },
    { key: "status", label: "Status", type: "status" },
    { key: "created_at", label: "Sent", type: "timestamp" },
    { key: "error", label: "Error", type: "error" },
];

// what the API, MCP and the AI assistant queued
const queueColumns: LogColumn[] = [
    { key: "contact", label: "To", type: "contact" },
    { key: "message_body", label: "Message", type: "text-truncate", maxWidth: "320px" },
    { key: "status", label: "Status", type: "status" },
    { key: "created_at", label: "Queued", type: "timestamp" },
    { key: "execution_time", label: "Sends at", type: "timestamp" },
];

const sendingColumns: LogColumn[] = [
    { key: "contact", label: "Recipient", type: "contact" },
    { key: "campaign", label: "Campaign", type: "campaign" },
    { key: "status", label: "Status", type: "status" },
    { key: "sent_at", label: "Sent", type: "timestamp" },
    { key: "delivered_at", label: "Delivered", type: "timestamp" },
    { key: "read_at", label: "Read", type: "timestamp" },
    { key: "error_message", label: "Error", type: "error" },
];

const automationColumns: LogColumn[] = [
    { key: "contact_identifier", label: "Contact", type: "text-mono" },
    { key: "reply_type", label: "Type", type: "status" },
    { key: "trigger_text", label: "Trigger", type: "text-truncate", maxWidth: "200px" },
    { key: "reply_text", label: "Reply", type: "text-truncate", maxWidth: "220px" },
    { key: "flow_step_id", label: "Step", type: "text-mono" },
    { key: "sent_at", label: "Sent At", type: "timestamp" },
];

export default async function WhatsAppLogsPage({
    searchParams,
}: {
    searchParams: Promise<{ tab?: string; mp?: string; qp?: string; sp?: string; ap?: string }>;
}) {
    const params = await searchParams;
    const pageOf = (v?: string) => Math.max(1, parseInt(v ?? "1", 10) || 1);
    const tab: Tab = (TABS as readonly string[]).includes(params.tab ?? "") ? (params.tab as Tab) : "all";
    const mp = pageOf(params.mp);
    const qp = pageOf(params.qp);
    const sp = pageOf(params.sp);
    const ap = pageOf(params.ap);

    const [sent, queue, sending, automation] = await Promise.all([
        getWhatsAppSentMessages(mp, PAGE_SIZE),
        getWhatsAppQueue(qp, PAGE_SIZE),
        getWhatsAppSendingLog(sp, PAGE_SIZE),
        getWhatsAppAutomationLog(ap, PAGE_SIZE),
    ]);

    return (
        <div className="w-full space-y-5">
            <div className="relative overflow-hidden rounded-xl nova-hero p-4">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.1),transparent_70%)]" />
                <div className="relative flex items-center gap-3">
                    <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center">
                        <MessageCircle className="h-5 w-5 text-white" />
                    </div>
                    <div>
                        <h1 className="text-lg font-bold text-white">WhatsApp Logs</h1>
                        <p className="text-white/80 text-sm">Every message sent from your number, the API queue, campaign sends and automation replies</p>
                    </div>
                </div>
            </div>

            <Tabs defaultValue={tab} className="w-full">
                <TabsList className="w-full h-auto sm:h-12 bg-muted/50 border border-border rounded-xl p-1 grid grid-cols-2 sm:grid-cols-4 gap-1">
                    <TabsTrigger value="all" className="rounded-lg data-[state=active]:bg-card data-[state=active]:shadow-sm data-[state=active]:text-foreground h-10 sm:h-full gap-2 text-sm font-medium transition-all">
                        <Send className="h-3.5 w-3.5 text-[#25D366]" />
                        <span>All sent</span>
                        <span className="ml-1 text-[10px] font-semibold bg-[#25D366]/10 text-[#128C7E] dark:text-[#25D366] rounded-full px-2 py-0.5">{sent.total}</span>
                    </TabsTrigger>
                    <TabsTrigger value="queue" className="rounded-lg data-[state=active]:bg-card data-[state=active]:shadow-sm data-[state=active]:text-foreground h-10 sm:h-full gap-2 text-sm font-medium transition-all">
                        <Clock className="h-3.5 w-3.5 text-amber-500" />
                        <span>API queue</span>
                        <span className="ml-1 text-[10px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-full px-2 py-0.5">{queue.total}</span>
                    </TabsTrigger>
                    <TabsTrigger value="sending" className="rounded-lg data-[state=active]:bg-card data-[state=active]:shadow-sm data-[state=active]:text-foreground h-10 sm:h-full gap-2 text-sm font-medium transition-all">
                        <Megaphone className="h-3.5 w-3.5 text-[#4395F9]" />
                        <span>Campaign sends</span>
                        <span className="ml-1 text-[10px] font-semibold bg-[#4395F9]/10 text-[#1D5FD6] dark:text-[#8bbcff] rounded-full px-2 py-0.5">{sending.total}</span>
                    </TabsTrigger>
                    <TabsTrigger value="automation" className="rounded-lg data-[state=active]:bg-card data-[state=active]:shadow-sm data-[state=active]:text-foreground h-10 sm:h-full gap-2 text-sm font-medium transition-all">
                        <Bot className="h-3.5 w-3.5 text-teal-600" />
                        <span>Automation replies</span>
                        <span className="ml-1 text-[10px] font-semibold bg-teal-100 text-teal-600 rounded-full px-2 py-0.5">{automation.total}</span>
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="all" className="mt-4">
                    <div className="border border-border rounded-xl bg-card overflow-hidden">
                        <div className="p-5">
                            <p className="mb-3 text-xs text-muted-foreground">Every message sent from your linked number since it was connected: from the phone, the dashboard, campaigns, the API, the AI assistant and automations.</p>
                            <LogTable rows={sent.rows} columns={sentColumns} total={sent.total}
                                page={mp} pageSize={PAGE_SIZE} basePath={`${BASE}?tab=all`} pageParam="mp"
                                emptyMessage="No messages sent yet. Send one from the inbox, or link WhatsApp on Connect so its chats are imported." />
                        </div>
                    </div>
                </TabsContent>

                <TabsContent value="queue" className="mt-4">
                    <div className="border border-border rounded-xl bg-card overflow-hidden">
                        <div className="p-5">
                            <p className="mb-3 text-xs text-muted-foreground">Messages the REST API, MCP and the AI assistant queued. They go out one by one, keeping to the cooldown and break limits in Settings.</p>
                            <LogTable rows={queue.rows} columns={queueColumns} total={queue.total}
                                page={qp} pageSize={PAGE_SIZE} basePath={`${BASE}?tab=queue`} pageParam="qp"
                                emptyMessage="Nothing queued through the API, MCP or the AI assistant yet." />
                        </div>
                    </div>
                </TabsContent>

                <TabsContent value="sending" className="mt-4">
                    <div className="border border-border rounded-xl bg-card overflow-hidden">
                        <div className="p-5">
                            <LogTable rows={sending.rows} columns={sendingColumns} total={sending.total}
                                page={sp} pageSize={PAGE_SIZE} basePath={`${BASE}?tab=sending`} pageParam="sp"
                                emptyMessage="No campaign messages sent yet. Campaigns are on the Campaigns page." />
                        </div>
                    </div>
                </TabsContent>

                <TabsContent value="automation" className="mt-4">
                    <div className="border border-border rounded-xl bg-card overflow-hidden">
                        <div className="p-5">
                            <LogTable rows={automation.rows} columns={automationColumns} total={automation.total}
                                page={ap} pageSize={PAGE_SIZE} basePath={`${BASE}?tab=automation`} pageParam="ap"
                                emptyMessage="No automatic replies yet. Switch automations on in Automation; their replies show here." />
                        </div>
                    </div>
                </TabsContent>
            </Tabs>
        </div>
    );
}
