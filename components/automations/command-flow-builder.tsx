"use client"

import { ArrowUp, ArrowDown, Trash2, MessageSquare, HelpCircle, GitBranch, Save, Flag, Plus, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { MAX_STEPS, STEP_LABEL, newStep, slug, type CondOp, type FlowStep, type InputType, type StepType } from "@/lib/automations/commands"

const STEP_ICON = { message: MessageSquare, question: HelpCircle, condition: GitBranch, action: Save, end: Flag }
const STEP_TINT = {
    message: "border-l-sky-300", question: "border-l-teal-300", condition: "border-l-amber-300", action: "border-l-emerald-300", end: "border-l-slate-300",
}
const INPUTS: Array<{ v: InputType; label: string }> = [
    { v: "text", label: "Any text" }, { v: "options", label: "Choose from options" }, { v: "number", label: "Number" },
    { v: "phone", label: "Phone number" }, { v: "email", label: "Email" },
]
const OPS: Array<{ v: CondOp; label: string }> = [
    { v: "equals", label: "is" }, { v: "not_equals", label: "is not" }, { v: "contains", label: "contains" },
    { v: "gt", label: "is more than" }, { v: "lt", label: "is less than" }, { v: "is_set", label: "is answered" },
]

/** Step-list editor for a command flow. Questions save answers as {{variables}}. */
export function CommandFlowBuilder({ steps, onChange }: { steps: FlowStep[]; onChange: (s: FlowStep[]) => void }) {
    const vars = Array.from(new Set(steps.filter(s => s.type === "question").map(s => slug(s.var)).filter(Boolean)))
    const update = (i: number, patch: Partial<FlowStep>) => onChange(steps.map((s, j) => (j === i ? { ...s, ...patch } : s)))
    const move = (i: number, d: -1 | 1) => {
        const j = i + d
        if (j < 0 || j >= steps.length) return
        const next = [...steps]
        ;[next[i], next[j]] = [next[j], next[i]]
        onChange(next)
    }
    const add = (type: StepType) => onChange([...steps, newStep(type, steps.length + 1)])

    const targetLabel = (id: string) => {
        const idx = steps.findIndex(s => s.id === id)
        return idx >= 0 ? `Step ${idx + 1} · ${STEP_LABEL[steps[idx].type]}` : id
    }

    return (
        <div className="space-y-2">
            {steps.map((s, i) => {
                const Icon = STEP_ICON[s.type]
                return (
                    <div key={s.id} className={`rounded-lg border border-border/60 border-l-4 ${STEP_TINT[s.type]} bg-card p-3 space-y-2`}>
                        <div className="flex items-center gap-2">
                            <span className="text-[11px] font-semibold text-muted-foreground w-5">{i + 1}</span>
                            <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                            <span className="text-xs font-semibold flex-1">{STEP_LABEL[s.type]}</span>
                            <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30" aria-label="Move up"><ArrowUp className="h-3.5 w-3.5" /></button>
                            <button type="button" onClick={() => move(i, 1)} disabled={i === steps.length - 1} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30" aria-label="Move down"><ArrowDown className="h-3.5 w-3.5" /></button>
                            <button type="button" onClick={() => onChange(steps.filter((_, j) => j !== i))} className="p-1 text-muted-foreground hover:text-rose-600" aria-label="Delete step"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>

                        <div className="pl-7 space-y-2">
                            {(s.type === "message" || s.type === "end") && (
                                <Textarea value={s.text} onChange={e => update(i, { text: e.target.value })} rows={2}
                                    placeholder={s.type === "end" ? "Last message (optional), e.g. ✅ Order #{{order_id}} received!" : "Message to send"} className="text-sm rounded-lg" />
                            )}

                            {s.type === "question" && (
                                <>
                                    <Textarea value={s.text} onChange={e => update(i, { text: e.target.value })} rows={2} placeholder="Question, e.g. How many kg?" className="text-sm rounded-lg" />
                                    <div className="grid gap-2 sm:grid-cols-2">
                                        <div className="space-y-1">
                                            <p className="text-[11px] text-muted-foreground">Answer type</p>
                                            <Select value={s.input} onValueChange={v => update(i, { input: v as InputType })}>
                                                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                                                <SelectContent>{INPUTS.map(o => <SelectItem key={o.v} value={o.v}>{o.label}</SelectItem>)}</SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="text-[11px] text-muted-foreground">Save answer as</p>
                                            <div className="flex items-center gap-1">
                                                <span className="text-xs text-muted-foreground font-mono">{"{{"}</span>
                                                <Input value={s.var} onChange={e => update(i, { var: slug(e.target.value) })} placeholder="qty" className="h-8 text-xs font-mono" />
                                                <span className="text-xs text-muted-foreground font-mono">{"}}"}</span>
                                            </div>
                                        </div>
                                    </div>
                                    {s.input === "options" && (
                                        <div className="space-y-1">
                                            {s.options.map((o, oi) => (
                                                <div key={oi} className="flex items-center gap-1.5">
                                                    <span className="text-[11px] text-muted-foreground w-4">{oi + 1}.</span>
                                                    <Input value={o} onChange={e => update(i, { options: s.options.map((x, k) => (k === oi ? e.target.value : x)) })} placeholder={`Option ${oi + 1}`} className="h-8 text-xs" />
                                                    <button type="button" onClick={() => update(i, { options: s.options.filter((_, k) => k !== oi) })} className="p-1 text-muted-foreground hover:text-rose-600" aria-label="Remove option"><X className="h-3 w-3" /></button>
                                                </div>
                                            ))}
                                            {s.options.length < 12 && (
                                                <button type="button" onClick={() => update(i, { options: [...s.options, ""] })} className="text-[11px] text-teal-600 inline-flex items-center gap-1"><Plus className="h-3 w-3" />Add option</button>
                                            )}
                                        </div>
                                    )}
                                    {s.input === "number" && (
                                        <div className="flex items-center gap-2">
                                            <Input type="number" value={s.min ?? ""} onChange={e => update(i, { min: e.target.value === "" ? null : Number(e.target.value) })} placeholder="min" className="h-8 text-xs w-24" />
                                            <span className="text-xs text-muted-foreground">to</span>
                                            <Input type="number" value={s.max ?? ""} onChange={e => update(i, { max: e.target.value === "" ? null : Number(e.target.value) })} placeholder="max" className="h-8 text-xs w-24" />
                                        </div>
                                    )}
                                    <Input value={s.error_text} onChange={e => update(i, { error_text: e.target.value })} placeholder="Message if the answer is invalid (optional)" className="h-8 text-xs" />
                                </>
                            )}

                            {s.type === "condition" && (
                                <div className="space-y-2">
                                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                        <span className="text-muted-foreground">If</span>
                                        <Select value={s.cond_var || undefined} onValueChange={v => update(i, { cond_var: v })}>
                                            <SelectTrigger className="h-8 text-xs w-32"><SelectValue placeholder="answer…" /></SelectTrigger>
                                            <SelectContent>{vars.map(v => <SelectItem key={v} value={v}>{`{{${v}}}`}</SelectItem>)}</SelectContent>
                                        </Select>
                                        <Select value={s.op} onValueChange={v => update(i, { op: v as CondOp })}>
                                            <SelectTrigger className="h-8 text-xs w-36"><SelectValue /></SelectTrigger>
                                            <SelectContent>{OPS.map(o => <SelectItem key={o.v} value={o.v}>{o.label}</SelectItem>)}</SelectContent>
                                        </Select>
                                        {s.op !== "is_set" && (
                                            <Input value={s.value} onChange={e => update(i, { value: e.target.value })} placeholder="value" className="h-8 text-xs w-32" />
                                        )}
                                    </div>
                                    {(["then_go", "else_go"] as const).map(k => (
                                        <div key={k} className="flex items-center gap-1.5 text-xs">
                                            <span className="text-muted-foreground w-24">{k === "then_go" ? "then go to" : "otherwise go to"}</span>
                                            <Select value={s[k]} onValueChange={v => update(i, { [k]: v })}>
                                                <SelectTrigger className="h-8 text-xs w-56"><SelectValue>{s[k] === "next" ? "Next step" : s[k] === "end" ? "End the flow" : targetLabel(s[k])}</SelectValue></SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="next">Next step</SelectItem>
                                                    <SelectItem value="end">End the flow</SelectItem>
                                                    {steps.map((t, ti) => t.id !== s.id && <SelectItem key={t.id} value={t.id}>{`Step ${ti + 1} · ${STEP_LABEL[t.type]}`}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    ))}
                                    {!vars.length && <p className="text-[11px] text-amber-700">Add a question before this step to check its answer.</p>}
                                </div>
                            )}

                            {s.type === "action" && (
                                <div className="space-y-2">
                                    <label className="flex items-center justify-between gap-2 text-xs">
                                        <span>Save answers to <b>Submissions</b> (creates {"{{order_id}}"})</span>
                                        <Switch checked={s.save} onCheckedChange={v => update(i, { save: v })} />
                                    </label>
                                    <label className="flex items-center justify-between gap-2 text-xs">
                                        <span>Send a WhatsApp alert</span>
                                        <Switch checked={s.notify.enabled} onCheckedChange={v => update(i, { notify: { ...s.notify, enabled: v } })} />
                                    </label>
                                    {s.notify.enabled && (
                                        <>
                                            <Input value={s.notify.number} onChange={e => update(i, { notify: { ...s.notify, number: e.target.value } })} placeholder="+91 98765 43210" className="h-8 text-xs" />
                                            <Textarea value={s.notify.text} onChange={e => update(i, { notify: { ...s.notify, text: e.target.value } })} rows={2}
                                                placeholder="Alert text (optional — default lists all answers)" className="text-xs rounded-lg" />
                                        </>
                                    )}
                                    <label className="flex items-center justify-between gap-2 text-xs">
                                        <span>Send to webhook (your website / CRM / Zapier)</span>
                                        <Switch checked={s.webhook.enabled} onCheckedChange={v => update(i, { webhook: { ...s.webhook, enabled: v } })} />
                                    </label>
                                    {s.webhook.enabled && (
                                        <Input value={s.webhook.url} onChange={e => update(i, { webhook: { ...s.webhook, url: e.target.value } })} placeholder="https://example.com/hooks/orders" className="h-8 text-xs" />
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                )
            })}

            <div className="flex flex-wrap gap-1.5 pt-1">
                {(Object.keys(STEP_LABEL) as StepType[]).map(t => {
                    const Icon = STEP_ICON[t]
                    return (
                        <button key={t} type="button" onClick={() => add(t)} disabled={steps.length >= MAX_STEPS}
                            className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1.5 rounded-md border border-dashed border-border text-muted-foreground hover:text-teal-700 hover:border-teal-300 disabled:opacity-50">
                            <Plus className="h-3 w-3" /><Icon className="h-3 w-3" />{STEP_LABEL[t]}
                        </button>
                    )
                })}
            </div>
            <p className="text-[11px] text-muted-foreground">
                Variables: {"{{name}} {{phone}} {{args}}"} {vars.map(v => `{{${v}}}`).join(" ")} {"{{order_id}}"} (after Save). The flow stops at each question and waits for the answer.
            </p>
        </div>
    )
}
