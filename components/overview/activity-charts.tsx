"use client"

import { useMemo, useState, useSyncExternalStore } from "react"
import type { MessageBucket } from "@/lib/overview"

// Messages per day (received vs sent) and the busiest hours, grouped in the viewer's own time zone. Colours are the
// --viz-in / --viz-out tokens (validated for colour-blind separation in light and dark, app/globals.css).

const BUCKET_MS = 1800 * 1000
const DAYS = 30

type Day = { key: string; label: string; long: string; in: number; out: number }

/** False on the server and during hydration: dates are grouped in the viewer's time zone, which the server cannot know. */
const useMounted = () => useSyncExternalStore(() => () => undefined, () => true, () => false)

const Placeholder = ({ ratio }: { ratio: string }) => <div className="w-full animate-pulse rounded-lg bg-muted/50" style={{ aspectRatio: ratio }} />

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`

function useActivity(buckets: MessageBucket[], generatedAt: string) {
    return useMemo(() => {
        const end = new Date(generatedAt)
        const days: Day[] = []
        const index = new Map<string, Day>()
        for (let i = DAYS - 1; i >= 0; i--) {
            const d = new Date(end.getFullYear(), end.getMonth(), end.getDate() - i)
            const day: Day = {
                key: dayKey(d),
                label: d.toLocaleDateString(undefined, { day: "numeric", month: "short" }),
                long: d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }),
                in: 0,
                out: 0,
            }
            days.push(day)
            index.set(day.key, day)
        }
        const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - (DAYS - 1)).getTime()
        const hours = Array.from({ length: 24 }, () => 0)
        for (const b of buckets) {
            const t = b.b * BUCKET_MS
            if (t < start) continue
            const at = new Date(t)
            const day = index.get(dayKey(at))
            if (!day) continue
            day[b.dir] += b.n
            hours[at.getHours()]! += b.n
        }
        return { days, hours }
    }, [buckets, generatedAt])
}

const niceMax = (v: number) => {
    if (v <= 4) return 4
    const p = 10 ** Math.floor(Math.log10(v))
    const m = v / p
    return (m <= 2 ? 2 : m <= 4 ? 4 : m <= 5 ? 5 : 10) * p
}

const hourLabel = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: "numeric" })

export function MessagesChart({ buckets, generatedAt }: { buckets: MessageBucket[]; generatedAt: string }) {
    const { days } = useActivity(buckets, generatedAt)
    const [hover, setHover] = useState<number | null>(null)
    const [table, setTable] = useState(false)
    const mounted = useMounted()
    const W = 720, H = 240, L = 36, R = 74, T = 12, B = 26
    const max = niceMax(Math.max(1, ...days.map((d) => Math.max(d.in, d.out))))
    const x = (i: number) => L + (i * (W - L - R)) / (DAYS - 1)
    const y = (v: number) => T + (H - T - B) * (1 - v / max)
    const path = (k: "in" | "out") => days.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d[k]).toFixed(1)}`).join(" ")
    const total = days.reduce((s, d) => s + d.in + d.out, 0)
    const last = days[DAYS - 1]!
    // end labels: keep them apart when the two last values are close
    let yin = y(last.in), yout = y(last.out)
    if (Math.abs(yin - yout) < 14) { const mid = (yin + yout) / 2; const up = last.in >= last.out; yin = mid + (up ? -7 : 7); yout = mid + (up ? 7 : -7) }
    const h = hover === null ? null : days[hover]!
    if (!mounted) return <Placeholder ratio="720 / 270" />

    return (
        <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-[var(--viz-in)]" />Received</span>
                    <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-[var(--viz-out)]" />Sent</span>
                </div>
                <button type="button" onClick={() => setTable((v) => !v)} className="text-xs font-medium text-muted-foreground hover:text-foreground">
                    {table ? "Show chart" : "Show as table"}
                </button>
            </div>
            {table ? (
                <div className="max-h-[260px] overflow-auto rounded-lg border border-border">
                    <table className="w-full text-sm">
                        <thead className="sticky top-0 bg-muted/80 text-xs text-muted-foreground">
                            <tr><th className="px-3 py-2 text-left font-medium">Day</th><th className="px-3 py-2 text-center font-medium">Received</th><th className="px-3 py-2 text-center font-medium">Sent</th></tr>
                        </thead>
                        <tbody>
                            {[...days].reverse().map((d) => (
                                <tr key={d.key} className="border-t border-border"><td className="px-3 py-1.5">{d.long}</td><td className="px-3 py-1.5 text-center tabular-nums">{d.in}</td><td className="px-3 py-1.5 text-center tabular-nums">{d.out}</td></tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <div className="relative">
                    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Messages per day over the last ${DAYS} days: ${total} in total`}
                        onMouseLeave={() => setHover(null)}
                        onMouseMove={(e) => {
                            const r = e.currentTarget.getBoundingClientRect()
                            const px = ((e.clientX - r.left) / r.width) * W
                            setHover(Math.max(0, Math.min(DAYS - 1, Math.round(((px - L) / (W - L - R)) * (DAYS - 1)))))
                        }}>
                        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                            <g key={f}>
                                <line x1={L} x2={W - R} y1={y(max * f)} y2={y(max * f)} className="stroke-border" strokeWidth={1} strokeDasharray={f ? "3 4" : undefined} />
                                <text x={L - 8} y={y(max * f) + 4} textAnchor="end" className="fill-muted-foreground text-[10px] tabular-nums">{Math.round(max * f)}</text>
                            </g>
                        ))}
                        {days.map((d, i) => (i % 5 === (DAYS - 1) % 5 ? <text key={d.key} x={x(i)} y={H - 6} textAnchor="middle" className="fill-muted-foreground text-[10px]">{d.label}</text> : null))}
                        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} className="stroke-muted-foreground/50" strokeWidth={1} />}
                        <path d={path("in")} fill="none" stroke="var(--viz-in)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                        <path d={path("out")} fill="none" stroke="var(--viz-out)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                        {h && hover !== null && (["in", "out"] as const).map((k) => (
                            <circle key={k} cx={x(hover)} cy={y(h[k])} r={4.5} fill={`var(--viz-${k})`} className="stroke-card" strokeWidth={2} />
                        ))}
                        <text x={W - R + 8} y={yin + 4} className="fill-foreground text-[11px] font-medium">Received</text>
                        <text x={W - R + 8} y={yout + 4} className="fill-foreground text-[11px] font-medium">Sent</text>
                    </svg>
                    {h && hover !== null && (
                        <div className="pointer-events-none absolute top-1 z-10 min-w-[140px] rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-lg"
                            style={{ left: `${(x(hover) / W) * 100}%`, transform: `translateX(${hover > DAYS / 2 ? "calc(-100% - 12px)" : "12px"})` }}>
                            <p className="mb-1 font-semibold">{h.long}</p>
                            <p className="flex items-center justify-between gap-4"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[var(--viz-in)]" />Received</span><span className="tabular-nums font-medium">{h.in}</span></p>
                            <p className="flex items-center justify-between gap-4"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[var(--viz-out)]" />Sent</span><span className="tabular-nums font-medium">{h.out}</span></p>
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

export function BusyHoursChart({ buckets, generatedAt }: { buckets: MessageBucket[]; generatedAt: string }) {
    const { hours } = useActivity(buckets, generatedAt)
    const [hover, setHover] = useState<number | null>(null)
    const mounted = useMounted()
    const W = 320, H = 170, T = 8, B = 22
    const peak = Math.max(...hours)
    const max = niceMax(Math.max(1, peak))
    const bw = W / 24
    const top = peak ? hours.indexOf(peak) : -1
    if (!mounted) return <Placeholder ratio="320 / 200" />
    return (
        <div>
            <p className="mb-3 text-sm text-muted-foreground">
                {top >= 0 ? <>Busiest around <span className="font-semibold text-foreground">{hourLabel(top)}–{hourLabel((top + 1) % 24)}</span>, in your time zone.</> : "No messages yet."}
            </p>
            <div className="relative">
                <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Messages by hour of day, last 30 days" onMouseLeave={() => setHover(null)}>
                    <line x1={0} x2={W} y1={H - B} y2={H - B} className="stroke-border" />
                    {hours.map((n, i) => {
                        const h = ((H - T - B) * n) / max
                        const x0 = i * bw + 1, w = bw - 2
                        const r = Math.min(4, h / 2, w / 2)
                        const yTop = H - B - h
                        return (
                            <g key={i} onMouseEnter={() => setHover(i)}>
                                <rect x={i * bw} y={T} width={bw} height={H - T - B} fill="transparent" />
                                {n > 0 && (
                                    <path d={`M${x0} ${H - B} V${yTop + r} Q${x0} ${yTop} ${x0 + r} ${yTop} H${x0 + w - r} Q${x0 + w} ${yTop} ${x0 + w} ${yTop + r} V${H - B} Z`}
                                        fill="var(--viz-out)" opacity={hover === null || hover === i ? 1 : 0.45} />
                                )}
                            </g>
                        )
                    })}
                    {[0, 6, 12, 18].map((hh) => <text key={hh} x={hh ? hh * bw + bw / 2 : 0} y={H - 6} textAnchor={hh ? "middle" : "start"} className="fill-muted-foreground text-[10px]">{hourLabel(hh)}</text>)}
                </svg>
                {hover !== null && (
                    <div className="pointer-events-none absolute top-0 z-10 rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-lg"
                        style={{ left: `${((hover * bw + bw / 2) / W) * 100}%`, transform: `translateX(${hover > 12 ? "calc(-100% - 8px)" : "8px"})` }}>
                        <p className="font-semibold">{hourLabel(hover)}–{hourLabel((hover + 1) % 24)}</p>
                        <p className="tabular-nums">{hours[hover]} message{hours[hover] === 1 ? "" : "s"}</p>
                    </div>
                )}
            </div>
        </div>
    )
}
