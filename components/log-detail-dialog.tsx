"use client";

// One log row in full, in a pop-up: who it went to, the message as a chat bubble, any error, then every other field
// with plain labels. Arrow keys (or the buttons) step through the rows of the page.

import React, { useEffect } from "react";
import { Check, ChevronLeft, ChevronRight, Copy } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { LogRow } from "@/components/log-table";

/** Fields shown as the message, in order of preference: what was sent, and what it answered. */
const OUT_FIELDS = ["body", "message", "reply_text", "message_body", "response_text", "response", "output", "text"];
const IN_FIELDS = ["trigger_text", "incoming_text", "user_input", "prompt", "input"];
const ERROR_FIELDS = ["error", "error_message"];
/** Shown in the header, so not again below. */
const HEADER_FIELDS = ["contact", "to", "status", "source"];

const LABELS: Record<string, string> = {
    id: "Log id",
    wa_message_id: "WhatsApp message id",
    message_id: "WhatsApp message id",
    chat_id: "Chat id",
    conversation_id: "Conversation id",
    client_ref: "Dashboard send ref",
    campaign_id: "Campaign id",
    contact_identifier: "Contact",
    reply_type: "Reply type",
    media_name: "Media name",
    media_url: "Media",
    type: "Type",
    platform: "Platform",
    created_at: "Created",
    sent_at: "Sent",
    delivered_at: "Delivered",
    read_at: "Read",
    execution_time: "Sends at",
    updated_at: "Updated",
    latency_ms: "Time taken",
    input_tokens: "Input tokens",
    output_tokens: "Output tokens",
    cost_usd: "Cost",
};

const label = (k: string) => LABELS[k] ?? k.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

const isTime = (k: string) => k.endsWith("_at") || k === "timestamp" || k === "execution_time";

const fmtTime = (v: unknown) => {
    const d = new Date(String(v));
    return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
};

const textOf = (row: LogRow, keys: string[]) => {
    for (const k of keys) {
        const v = row[k];
        if (typeof v === "string" && v.trim()) return { key: k, text: v };
    }
    return null;
};

/** An id-like value: long, no spaces. Shown in mono with a copy button. */
const idLike = (k: string, v: string) => (k === "id" || k.endsWith("_id") || k.endsWith("_ref")) && !/\s/.test(v) && v.length > 8;

function CopyButton({ value }: { value: string }) {
    const [done, setDone] = React.useState(false);
    return (
        <button
            type="button"
            title="Copy"
            aria-label="Copy"
            onClick={() => {
                void navigator.clipboard?.writeText(value).then(() => {
                    setDone(true);
                    toast.success("Copied");
                    setTimeout(() => setDone(false), 1500);
                }).catch(() => toast.error("Could not copy"));
            }}
            className="ml-1.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
            {done ? <Check className="h-3.5 w-3.5 text-[#128C7E]" /> : <Copy className="h-3.5 w-3.5" />}
        </button>
    );
}

function Value({ k, v }: { k: string; v: unknown }) {
    if (v === null || v === undefined || v === "") return <span className="text-muted-foreground/50">—</span>;
    if (typeof v === "boolean") return <>{v ? "Yes" : "No"}</>;
    if (isTime(k)) return <>{fmtTime(v)}</>;
    if (k === "latency_ms" && typeof v === "number") return <>{v.toLocaleString()} ms</>;
    if (k === "cost_usd" && v !== null) return <>${Number(v).toFixed(Number(v) < 0.01 ? 5 : 4)}</>;
    if (typeof v === "object") {
        const entries = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== null && x !== undefined && x !== "");
        if (!entries.length) return <span className="text-muted-foreground/50">—</span>;
        return (
            <span className="flex flex-col gap-0.5">
                {entries.map(([sk, sv]) => (
                    <span key={sk}>
                        <span className="text-muted-foreground">{label(sk)}: </span>
                        {typeof sv === "object" ? JSON.stringify(sv) : String(sv)}
                    </span>
                ))}
            </span>
        );
    }
    const s = String(v);
    if (/^https?:\/\//.test(s) || s.startsWith("/files/")) {
        return <a href={s} target="_blank" rel="noreferrer" className="break-all text-[#1D5FD6] underline-offset-2 hover:underline dark:text-[#8bbcff]">{s}</a>;
    }
    if (idLike(k, s)) {
        return (
            <span className="flex items-center">
                <span className="min-w-0 break-all font-mono text-xs">{s}</span>
                <CopyButton value={s} />
            </span>
        );
    }
    return <span className="whitespace-pre-wrap break-words">{s}</span>;
}

export function LogDetailDialog({
    rows,
    index,
    onIndexChange,
    renderBadges,
}: {
    rows: LogRow[];
    /** the open row, or null when closed */
    index: number | null;
    onIndexChange: (index: number | null) => void;
    /** the row's status/source badges, drawn the same way as in the table */
    renderBadges: (row: LogRow) => React.ReactNode;
}) {
    const row = index === null ? null : rows[index] ?? null;
    const hasPrev = index !== null && index > 0;
    const hasNext = index !== null && index < rows.length - 1;

    useEffect(() => {
        if (index === null) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.target instanceof HTMLElement && e.target.closest("input, textarea")) return;
            if (e.key === "ArrowLeft" && index > 0) onIndexChange(index - 1);
            if (e.key === "ArrowRight" && index < rows.length - 1) onIndexChange(index + 1);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [index, rows.length, onIndexChange]);

    if (!row) return <Dialog open={false} />;

    const person = (row.contact ?? row.to ?? null) as { name?: string; phone_number?: string } | null;
    const title = person?.name || person?.phone_number || row.contact_identifier || row.name || row.campaign?.name || "Log entry";
    const subtitle = person?.name && person.phone_number ? person.phone_number : null;
    const when = row.sent_at ?? row.created_at ?? row.timestamp ?? row.execution_time ?? null;

    const out = textOf(row, OUT_FIELDS);
    const incoming = textOf(row, IN_FIELDS);
    const err = textOf(row, ERROR_FIELDS);
    const shown = new Set([...HEADER_FIELDS, ...(out ? [out.key] : []), ...(incoming ? [incoming.key] : []), ...(err ? [err.key] : [])]);
    // a second field holding the same message text (body and message) is not repeated
    const details = Object.entries(row).filter(([k, v]) => {
        if (shown.has(k) || typeof v === "function") return false;
        if (out && typeof v === "string" && (v === out.text || (k === "preview" && out.text.startsWith(v.replace(/…$/, ""))))) return false;
        return true;
    });

    return (
        <Dialog open onOpenChange={(open) => { if (!open) onIndexChange(null); }}>
            <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
                {/* header: who and when */}
                <div className="border-b border-border px-6 pb-4 pt-5 pr-12">
                    <DialogTitle className="text-lg font-semibold leading-tight">{title}</DialogTitle>
                    <DialogDescription className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
                        {subtitle && <span>{subtitle}</span>}
                        {when && <span>{fmtTime(when)}</span>}
                    </DialogDescription>
                    <div className="mt-3 flex flex-wrap items-center gap-2">{renderBadges(row)}</div>
                </div>

                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
                    {/* the message, as it looks in the chat */}
                    {(incoming || out) && (
                        <section className="space-y-2 rounded-xl bg-[#efeae2] p-4 dark:bg-[#0b141a]">
                            {incoming && (
                                <div className="flex justify-start">
                                    <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-lg rounded-tl-sm bg-white px-3 py-2 text-sm text-[#111b21] shadow-sm dark:bg-[#202c33] dark:text-[#e9edef]">
                                        {incoming.text}
                                    </div>
                                </div>
                            )}
                            {out && (
                                <div className="flex justify-end">
                                    <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-lg rounded-tr-sm bg-[#d9fdd3] px-3 py-2 text-sm text-[#111b21] shadow-sm dark:bg-[#005c4b] dark:text-[#e9edef]">
                                        {out.text}
                                    </div>
                                </div>
                            )}
                        </section>
                    )}

                    {err && (
                        <section role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                            <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide">Error</p>
                            <p className="whitespace-pre-wrap break-words">{err.text}</p>
                        </section>
                    )}

                    {/* everything else */}
                    <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                        {details.map(([k, v]) => (
                            <div key={k} className="min-w-0 space-y-1">
                                <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label(k)}</dt>
                                <dd className="text-sm font-medium text-foreground"><Value k={k} v={v} /></dd>
                            </div>
                        ))}
                    </dl>
                </div>

                {/* step through the page */}
                <div className="flex items-center justify-between gap-3 border-t border-border bg-muted/30 px-6 py-3">
                    <span className="text-xs text-muted-foreground">
                        {(index ?? 0) + 1} of {rows.length} on this page · ← → to move
                    </span>
                    <div className="flex items-center gap-2">
                        <button type="button" disabled={!hasPrev} onClick={() => hasPrev && onIndexChange(index! - 1)}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-sm font-medium hover:bg-secondary disabled:opacity-40">
                            <ChevronLeft className="h-4 w-4" /> Previous
                        </button>
                        <button type="button" disabled={!hasNext} onClick={() => hasNext && onIndexChange(index! + 1)}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-sm font-medium hover:bg-secondary disabled:opacity-40">
                            Next <ChevronRight className="h-4 w-4" />
                        </button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
