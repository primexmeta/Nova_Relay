import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

export interface LogColumn {
    key: string;
    label: string;
    render?: (value: any, row: any) => React.ReactNode;
}

interface LogTableProps {
    rows: any[];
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
    ai: "bg-violet-100 text-violet-700",
    conditional_flow: "bg-indigo-100 text-indigo-700",
    fallback: "bg-orange-100 text-orange-700",
    opt_out_ack: "bg-gray-100 text-gray-600",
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
    const totalPages = Math.max(1, Math.ceil(total / pageSize));

    const pageUrl = (p: number) => `${basePath}?${pageParam}=${p}`;

    return (
        <div className="space-y-3">
            <div className="overflow-x-auto rounded-xl border border-border bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-border bg-muted/40">
                            {columns.map((col) => (
                                <th
                                    key={col.key}
                                    className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground whitespace-nowrap"
                                >
                                    {col.label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={columns.length}
                                    className="px-4 py-10 text-center text-sm text-muted-foreground"
                                >
                                    {emptyMessage}
                                </td>
                            </tr>
                        ) : (
                            rows.map((row, i) => (
                                <tr
                                    key={row.id ?? i}
                                    className="border-b border-border/50 last:border-0 hover:bg-muted/20 transition-colors"
                                >
                                    {columns.map((col) => (
                                        <td key={col.key} className="px-4 py-2.5 whitespace-nowrap">
                                            {col.render
                                                ? col.render(row[col.key], row)
                                                : row[col.key] != null
                                                ? String(row[col.key])
                                                : <span className="text-muted-foreground/50">—</span>}
                                        </td>
                                    ))}
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* Server-side pagination */}
            <div className="flex items-center justify-between px-1">
                <span className="text-xs text-muted-foreground">
                    {total} total record{total !== 1 ? "s" : ""}
                </span>
                <div className="flex items-center gap-1.5">
                    {page > 1 ? (
                        <Link
                            href={pageUrl(page - 1)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-white hover:bg-muted/50 transition-colors"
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
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-white hover:bg-muted/50 transition-colors"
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


const STATUS_COLORS: Record<string, string> = {
    sent: "bg-blue-100 text-blue-700",
    delivered: "bg-green-100 text-green-700",
    read: "bg-emerald-100 text-emerald-700",
    failed: "bg-red-100 text-red-700",
    pending: "bg-yellow-100 text-yellow-700",
    ai: "bg-violet-100 text-violet-700",
    conditional_flow: "bg-indigo-100 text-indigo-700",
    fallback: "bg-orange-100 text-orange-700",
    opt_out_ack: "bg-gray-100 text-gray-600",
};

export function StatusBadge({ value }: { value: string }) {
    const cls = STATUS_COLORS[value] ?? "bg-gray-100 text-gray-600";
    return (
        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${cls}`}>
            {value.replace(/_/g, " ")}
        </span>
    );
}

export function LogTable({
    rows,
    columns,
    total,
    page,
    pageSize = 50,
    onPageChange,
    isLoading,
    emptyMessage = "No records found.",
}: LogTableProps) {
    const totalPages = Math.max(1, Math.ceil(total / pageSize));

    return (
        <div className="space-y-3">
            <div className="overflow-x-auto rounded-xl border border-border bg-white">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-border bg-muted/40">
                            {columns.map((col) => (
                                <th
                                    key={col.key}
                                    className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground whitespace-nowrap"
                                >
                                    {col.label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {isLoading ? (
                            Array.from({ length: 8 }).map((_, i) => (
                                <tr key={i} className="border-b border-border/50 last:border-0">
                                    {columns.map((col) => (
                                        <td key={col.key} className="px-4 py-2.5">
                                            <div className="h-3.5 rounded bg-muted animate-pulse w-24" />
                                        </td>
                                    ))}
                                </tr>
                            ))
                        ) : rows.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={columns.length}
                                    className="px-4 py-10 text-center text-sm text-muted-foreground"
                                >
                                    {emptyMessage}
                                </td>
                            </tr>
                        ) : (
                            rows.map((row, i) => (
                                <tr
                                    key={row.id ?? i}
                                    className="border-b border-border/50 last:border-0 hover:bg-muted/20 transition-colors"
                                >
                                    {columns.map((col) => (
                                        <td key={col.key} className="px-4 py-2.5 whitespace-nowrap">
                                            {col.render
                                                ? col.render(row[col.key], row)
                                                : row[col.key] != null
                                                ? String(row[col.key])
                                                : <span className="text-muted-foreground/50">—</span>}
                                        </td>
                                    ))}
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between px-1">
                <span className="text-xs text-muted-foreground">
                    {total} total record{total !== 1 ? "s" : ""}
                </span>
                <div className="flex items-center gap-1.5">
                    <Button
                        variant="outline"
                        size="icon"
                        className="h-7 w-7"
                        disabled={page <= 1 || isLoading}
                        onClick={() => onPageChange(page - 1)}
                    >
                        <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    <span className="text-xs text-muted-foreground px-1">
                        {page} / {totalPages}
                    </span>
                    <Button
                        variant="outline"
                        size="icon"
                        className="h-7 w-7"
                        disabled={page >= totalPages || isLoading}
                        onClick={() => onPageChange(page + 1)}
                    >
                        <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                </div>
            </div>
        </div>
    );
}

export function formatTs(ts: string | null) {
    if (!ts) return null;
    return new Date(ts).toLocaleString("en-IN", {
        day: "2-digit", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit",
    });
}
