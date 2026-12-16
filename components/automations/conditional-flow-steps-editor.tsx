"use client"

import { useMemo, useState, useTransition } from "react"
import { toast } from "sonner"
import { ChevronDown, ChevronUp, Loader2, Plus, Save, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog"
import { saveFlowSteps, type AutomationPlatform, type ConditionalFlow, type ConditionalFlowStep } from "@/app/automation-actions"
import { Field } from "./editor-ui"
import { TagInput } from "./tag-input"

const newId = () => Math.random().toString(36).slice(2, 10)
const newStep = (): ConditionalFlowStep => ({ id: newId(), message: "", options: [], fallback_step: null })
/** Select value for "End flow" (stored as null): an empty value would show the placeholder instead of the choice */
const END = "__end__"

type Props = {
    platform: AutomationPlatform
    flow: ConditionalFlow
    open: boolean
    onOpenChange: (open: boolean) => void
    onSaved: () => void
}

/** Editor for one flow's step graph: each step is a message plus keyword branches to other steps (or "End flow"). */
export function ConditionalFlowStepsEditor({ platform, flow, open, onOpenChange, onSaved }: Props) {
    const [steps, setSteps] = useState<ConditionalFlowStep[]>(() => (flow.steps.length ? flow.steps : [newStep()]))
    const [isPending, startTransition] = useTransition()

    const stepLabel = (id: string | null, index: number) => {
        if (!id) return "End flow"
        const i = steps.findIndex(s => s.id === id)
        if (i === -1) return "End flow"
        return `Step ${i + 1}${steps[i]!.message.trim() ? `: ${steps[i]!.message.trim().slice(0, 24)}${steps[i]!.message.trim().length > 24 ? "…" : ""}` : ""}`
    }
    const targetOptions = useMemo(() => [{ id: END, label: "End flow" }, ...steps.map((s, i) => ({ id: s.id, label: stepLabel(s.id, i) }))], [steps])

    function updateStep(id: string, patch: Partial<ConditionalFlowStep>) {
        setSteps(ss => ss.map(s => (s.id === id ? { ...s, ...patch } : s)))
    }
    function addStep() {
        setSteps(ss => [...ss, newStep()])
    }
    function removeStep(id: string) {
        setSteps(ss => ss.filter(s => s.id !== id).map(s => ({
            ...s,
            fallback_step: s.fallback_step === id ? null : s.fallback_step,
            options: s.options.map(o => (o.next_step === id ? { ...o, next_step: null } : o)),
        })))
    }
    function moveStep(index: number, dir: -1 | 1) {
        setSteps(ss => {
            const next = [...ss]
            const j = index + dir
            if (j < 0 || j >= next.length) return ss
            ;[next[index], next[j]] = [next[j]!, next[index]!]
            return next
        })
    }
    function addBranch(stepId: string) {
        updateStep(stepId, { options: [...(steps.find(s => s.id === stepId)?.options ?? []), { match: [], next_step: null }] })
    }
    function updateBranch(stepId: string, i: number, patch: Partial<{ match: string[]; next_step: string | null }>) {
        setSteps(ss => ss.map(s => (s.id === stepId ? { ...s, options: s.options.map((o, oi) => (oi === i ? { ...o, ...patch } : o)) } : s)))
    }
    function removeBranch(stepId: string, i: number) {
        setSteps(ss => ss.map(s => (s.id === stepId ? { ...s, options: s.options.filter((_, oi) => oi !== i) } : s)))
    }

    function save() {
        if (steps.some(s => !s.message.trim())) { toast.error("Every step needs a message"); return }
        startTransition(async () => {
            const res = await saveFlowSteps(flow.id, platform, steps)
            if (res.error) { toast.error(res.error); return }
            toast.success(res.success ?? "Steps saved")
            onSaved()
            onOpenChange(false)
        })
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Steps — {flow.name}</DialogTitle>
                    <DialogDescription>The first step sends when a trigger keyword matches. Each step can branch to another step by keyword, or end the flow.</DialogDescription>
                </DialogHeader>

                <div className="space-y-3 py-2">
                    {steps.map((step, i) => (
                        <div key={step.id} className="rounded-lg border border-border/60 p-3 space-y-2.5">
                            <div className="flex items-center gap-2">
                                <span className="shrink-0 h-5 w-5 rounded-full bg-teal-100 text-teal-700 text-[11px] font-semibold flex items-center justify-center">{i + 1}</span>
                                <p className="text-xs font-medium text-muted-foreground flex-1">{i === 0 ? "First step (sent on trigger)" : `Step ${i + 1}`}</p>
                                <button type="button" onClick={() => moveStep(i, -1)} disabled={i === 0} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30" title="Move up">
                                    <ChevronUp className="h-4 w-4" />
                                </button>
                                <button type="button" onClick={() => moveStep(i, 1)} disabled={i === steps.length - 1} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30" title="Move down">
                                    <ChevronDown className="h-4 w-4" />
                                </button>
                                <button type="button" onClick={() => removeStep(step.id)} disabled={steps.length <= 1} className="p-1 text-muted-foreground hover:text-rose-600 disabled:opacity-30" title="Remove step">
                                    <Trash2 className="h-4 w-4" />
                                </button>
                            </div>

                            <Textarea value={step.message} onChange={e => updateStep(step.id, { message: e.target.value })} rows={2}
                                placeholder="Message for this step…" className="text-sm rounded-lg" />

                            <div className="space-y-2 pl-1">
                                <p className="text-[11px] font-medium text-muted-foreground">Branches (checked in order; first keyword match wins)</p>
                                {step.options.map((opt, oi) => (
                                    <div key={oi} className="flex items-start gap-2 rounded-md bg-muted/40 p-2">
                                        <div className="flex-1 min-w-0 space-y-1.5">
                                            <TagInput value={opt.match} onChange={v => updateBranch(step.id, oi, { match: v })} placeholder="yes, sure…" />
                                            <Select value={opt.next_step ?? END} onValueChange={v => updateBranch(step.id, oi, { next_step: v === END ? null : v })}>
                                                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Then go to…" /></SelectTrigger>
                                                <SelectContent>
                                                    {targetOptions.filter(t => t.id !== step.id).map(t => <SelectItem key={t.id} value={t.id} className="text-xs">{t.label}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <button type="button" onClick={() => removeBranch(step.id, oi)} className="p-1 text-muted-foreground hover:text-rose-600 shrink-0" title="Remove branch">
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                ))}
                                <button type="button" onClick={() => addBranch(step.id)}
                                    className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-teal-700 px-2 py-1 rounded-md hover:bg-muted">
                                    <Plus className="h-3.5 w-3.5" />Add branch
                                </button>
                            </div>

                            <Field label="If nothing matches">
                                <Select value={step.fallback_step ?? END} onValueChange={v => updateStep(step.id, { fallback_step: v === END ? null : v })}>
                                    <SelectTrigger className="h-8 text-xs w-56"><SelectValue placeholder="End flow" /></SelectTrigger>
                                    <SelectContent>
                                        {targetOptions.filter(t => t.id !== step.id).map(t => <SelectItem key={t.id} value={t.id} className="text-xs">{t.label}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </Field>
                        </div>
                    ))}

                    <button type="button" onClick={addStep}
                        className="w-full inline-flex items-center justify-center gap-1.5 text-sm font-medium rounded-xl border border-dashed border-border py-2.5 text-muted-foreground hover:text-teal-700 hover:border-teal-300">
                        <Plus className="h-4 w-4" />Add step
                    </button>
                </div>

                <DialogFooter className="gap-2">
                    <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button onClick={save} disabled={isPending} className="gap-1.5">
                        {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Save steps
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
