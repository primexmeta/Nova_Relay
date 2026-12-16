"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import React, { useState } from "react";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { LogDetailDialog } from "@/components/log-detail-dialog";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- log rows come in several loose shapes, one table shows them all
export type LogRow = Record<string, any>;

export interface LogColumn {
    key: string;
    label: string;
    type?: "contact" | "campaign" | "source" | "status" | "timestamp" | "error" | "text-mono" | "text-truncate" | "platform" | "latency" | "cost" | "tokens" | "default" | "text";
    maxWidth?: string;
    render?: (value: LogRow[string], row: LogRow) => React.ReactNode;
}

interface LogTableProps {
    rows: LogRow[];
    columns: LogColumn[];
    total: number;
    page: number;
    pageSize?: number;
    /** Base URL path used to build ?pageParam=N links */
    basePath: string;
    /** Name of the search param for this table's page, e.g. "sp" or "ap" */
    pageParam?: string;
    emptyMessage?: string;
}

const STATUS_COLORS: Record<string, string> = {
    sent: "bg-blue-100 text-blue-700",
    delivered: "bg-green-100 text-green-700",
    read: "bg-emerald-100 text-emerald-700",
    failed: "bg-red-100 text-red-700",
    pending: "bg-yellow-100 text-yellow-700",
    ai: "bg-teal-100 text-teal-700",
    conditional_flow: "bg-emerald-100 text-emerald-700",
    fallback: "bg-orange-100 text-orange-700",
    opt_out_ack: "bg-gray-100 text-gray-600",
    queued: "bg-yellow-100 text-yellow-700",
};

const SOURCES: Record<string, { label: string; cls: string }> = {
    campaign: { label: "Campaign", cls: "bg-[#4395F9]/10 text-[#1D5FD6] dark:text-[#8bbcff]" },
    inbox: { label: "Dashboard inbox", cls: "bg-[#25D366]/10 text-[#128C7E] dark:text-[#25D366]" },
    other: { label: "Phone, API or automation", cls: "bg-muted text-muted-foreground" },
};

export function StatusBadge({ value }: { value: string }) {
    const cls = STATUS_COLORS[value] ?? "bg-gray-100 text-gray-600";
    return (
        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${cls}`}>
            {value.replace(/_/g, " ")}
        </span>
    );
}

export function formatTs(ts: string | null) {
    if (!ts) return null;
    return new Date(ts).toLocaleString("en-IN", {
        day: "2-digit", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit",
    });
}

export function LogTable({
    rows,
    columns,
    total,
    page,
    pageSize = 50,
    basePath,
    pageParam = "page",
    emptyMessage = "No records found.",
}: LogTableProps) {
    // the row open in the detail pop-up
    const [openIndex, setOpenIndex] = useState<number | null>(null);
    // another page of rows closes the pop-up
    const [shownRows, setShownRows] = useState(rows);
    if (shownRows !== rows) {
        setShownRows(rows);
        setOpenIndex(null);
    }
    const totalPages = Math.max(1, Math.ceil(total / pageSize));

    const pageUrl = (p: number) => `${basePath}${basePath.includes("?") ? "&" : "?"}${pageParam}=${p}`;


    const renderCell = (column: LogColumn, value: LogRow[string], row: LogRow): React.ReactNode => {
        // If a custom render function is provided, use it
        if (column.render) {
            return column.render(value, row);
        }

        const type = column.type || "default";

        switch (type) {
            case "contact": {
                const c = row.contact;
                if (!c) return <span className="text-muted-foreground/40">—</span>;
                return (
                    <div className="flex flex-col leading-tight">
                        <span className="font-medium text-foreground text-xs">{c.name ?? "—"}</span>
                        <span className="text-xs text-muted-foreground">{c.phone_number ?? ""}</span>
                    </div>
                );
            }
            case "campaign":
                return row.campaign?.name ?? <span className="text-muted-foreground/40">—</span>;

            case "source": {
                const s = SOURCES[value] ?? SOURCES.other!;
                return (
                    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${s.cls}`}>
                        {row.campaign?.name ? `${s.label}: ${row.campaign.name}` : s.label}
                    </span>
                );
            }
            
            case "status":
                return <StatusBadge value={value} />;
            
            case "timestamp":
                return <span className="text-xs text-muted-foreground">{formatTs(value) ?? "—"}</span>;
            
            case "error":
                return value ? (
                    <span className="text-xs text-red-500 max-w-[180px] truncate block" title={value}>
                        {value}
                    </span>
                ) : (
                    <span className="text-muted-foreground/40">—</span>
                );
            
            case "text-mono":
                return value ? <span className="font-mono text-xs">{value}</span> : <span className="text-muted-foreground/40">—</span>;
            
            case "text-truncate": {
                const maxW = column.maxWidth || "200px";
                return value ? (
                    <span className={`text-xs truncate block`} style={{ maxWidth: maxW }} title={value}>
                        {value}
                    </span>
                ) : (
                    <span className="text-muted-foreground/40">—</span>
                );
            }
            
            case "platform":
                return value ? (
                    <span className="text-xs uppercase tracking-wide font-semibold">{value}</span>
                ) : (
                    <span className="text-muted-foreground/40">—</span>
                );
            
            case "latency":
                return typeof value === "number" ? (
                    <span className="text-xs text-muted-foreground">{value} ms</span>
                ) : (
                    <span className="text-muted-foreground/40">—</span>
                );
            
            case "cost":
                return value != null ? (
                    <span className="text-xs font-medium tabular-nums">${Number(value).toFixed(Number(value) < 0.01 ? 5 : 4)}</span>
                ) : (
                    <span className="text-muted-foreground/40">—</span>
                );

            case "tokens": {
                const total = (row.input_tokens ?? 0) + (row.output_tokens ?? 0);
                return row.input_tokens != null ? (
                    <span className="text-xs text-muted-foreground tabular-nums" title={`${row.input_tokens} in / ${row.output_tokens ?? 0} out`}>{total.toLocaleString()}</span>
                ) : (
                    <span className="text-muted-foreground/40">—</span>
                );
            }

            case "default":
            default:
                return value != null ? String(value) : <span className="text-muted-foreground/50">—</span>;
        }
    };

    return (
        <div className="space-y-3">
            <div className="rounded-xl border border-border bg-card">
                <Table>
                    <TableHeader>
                        <TableRow className="bg-muted/40 hover:bg-muted/40">
                            {columns.map((col) => (
                                <TableHead
                                    key={col.key}
                                    className="px-4 py-2.5 text-xs font-semibold"
                                >
                                    {col.label}
                                </TableHead>
                            ))}
                            {/* the expand toggle sits last, so the row's name is the first (left-aligned) column */}
                            <TableHead className="w-10 px-4 py-2.5"><span className="sr-only">Details</span></TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.length === 0 ? (
                            <TableRow className="hover:bg-transparent">
                                <TableCell
                                    colSpan={columns.length + 1}
                                    className="px-4 py-10 text-center text-sm text-muted-foreground"
                                >
                                    {emptyMessage}
                                </TableCell>
                            </TableRow>
                        ) : (
                            rows.map((row, i) => {
                                return (
                                    <React.Fragment key={row.id ?? i}>
                                        <TableRow
                                            className="cursor-pointer group"
                                            tabIndex={0}
                                            aria-label="Open details"
                                            onClick={() => setOpenIndex(i)}
                                            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpenIndex(i); } }}
                                        >
                                            {columns.map((col) => (
                                                <TableCell key={col.key} className="px-4 py-2.5">
                                                    {renderCell(col, row[col.key], row)}
                                                </TableCell>
                                            ))}
                                            <TableCell className="px-4 py-2.5 text-center">
                                                <ChevronRight className="mx-auto h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                                            </TableCell>
                                        </TableRow>
                                    </React.Fragment>
                                );
                            })
                        )}
                    </TableBody>
                </Table>
            </div>

            <LogDetailDialog
                rows={rows}
                index={openIndex}
                onIndexChange={setOpenIndex}
                renderBadges={(row) => columns
                    .filter((c) => c.type === "status" || c.type === "source")
                    .map((c) => <React.Fragment key={c.key}>{renderCell(c, row[c.key], row)}</React.Fragment>)}
            />

            {/* Server-side pagination */}
            <div className="flex items-center justify-between px-1">
                <span className="text-xs text-muted-foreground">
                    {total} total record{total !== 1 ? "s" : ""}
                </span>
                <div className="flex items-center gap-1.5">
                    {page > 1 ? (
                        <Link
                            href={pageUrl(page - 1)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-card hover:bg-muted/50 transition-colors"
                        >
                            <ChevronLeft className="h-3.5 w-3.5" />
                        </Link>
                    ) : (
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-muted/30 opacity-40 cursor-not-allowed">
                            <ChevronLeft className="h-3.5 w-3.5" />
                        </span>
                    )}
                    <span className="text-xs text-muted-foreground px-1">
                        {page} / {totalPages}
                    </span>
                    {page < totalPages ? (
                        <Link
                            href={pageUrl(page + 1)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-card hover:bg-muted/50 transition-colors"
                        >
                            <ChevronRight className="h-3.5 w-3.5" />
                        </Link>
                    ) : (
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-muted/30 opacity-40 cursor-not-allowed">
                            <ChevronRight className="h-3.5 w-3.5" />
                        </span>
                    )}
                </div>
            </div>
        </div>
    );
}
