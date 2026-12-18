import { BarChart3 } from "lucide-react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { PollResults } from "@/server/data/src/campaigns/pollVotes"

// Votes on the poll a campaign sent: one bar per option (same colour, the count and share beside it), then the
// latest voters as a table.

const who = (id: string) => {
    const [user, server] = id.split("@")
    return server === "c.us" || server === "s.whatsapp.net" ? `+${user}` : user
}

export function CampaignPollResults({ results }: { results: PollResults }) {
    const total = results.options.reduce((n, o) => n + o.votes, 0)
    const top = Math.max(1, ...results.options.map((o) => o.votes))
    return (
        <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm">
            <div className="px-6 py-5 border-b border-border bg-gradient-to-r from-gray-50/50 to-transparent">
                <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
                        <BarChart3 className="h-5 w-5 text-primary" />
                    </div>
                    <div className="min-w-0">
                        <h2 className="text-lg font-semibold text-foreground">Poll results</h2>
                        <p className="text-sm text-muted-foreground truncate">
                            {results.question ? `${results.question} · ` : ""}
                            {results.voters} {results.voters === 1 ? "person" : "people"} voted
                            {results.allow_multiple ? " · more than one answer allowed" : ""}
                        </p>
                    </div>
                </div>
            </div>
            <div className="p-6 grid gap-8 lg:grid-cols-2">
                <ul className="space-y-3" aria-label="Votes per option">
                    {results.options.map((o) => {
                        const share = total ? Math.round((o.votes / total) * 100) : 0
                        return (
                            <li key={o.name} className="space-y-1">
                                <div className="flex items-baseline justify-between gap-3 text-sm">
                                    <span className="text-foreground break-words">{o.name}</span>
                                    <span className="shrink-0 tabular-nums text-muted-foreground">
                                        <span className="font-medium text-foreground">{o.votes}</span> · {share}%
                                    </span>
                                </div>
                                <div className="h-2 rounded-full bg-muted">
                                    <div className="h-2 rounded-full bg-primary" style={{ width: `${(o.votes / top) * 100}%`, minWidth: o.votes ? "4px" : 0 }} />
                                </div>
                            </li>
                        )
                    })}
                    {results.voters === 0 && <li className="text-sm text-muted-foreground">No votes yet. They show up here as people answer.</li>}
                </ul>
                {results.recent.length > 0 && (
                    <div className="rounded-xl border border-border overflow-hidden">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Voter</TableHead>
                                    <TableHead className="text-center">Answer</TableHead>
                                    <TableHead className="text-center">When</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {results.recent.slice(0, 10).map((v) => (
                                    <TableRow key={`${v.voter}-${v.updated_at}`}>
                                        <TableCell className="font-mono text-xs">{who(v.voter)}</TableCell>
                                        <TableCell className="text-center text-sm">{v.options.join(", ")}</TableCell>
                                        <TableCell className="text-center text-xs text-muted-foreground" suppressHydrationWarning>
                                            {new Date(v.updated_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                )}
            </div>
        </div>
    )
}
