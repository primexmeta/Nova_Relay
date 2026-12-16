"use client"

import { useState } from "react"
import { ChevronDown, ChevronRight, ArrowUp, ArrowDown, Trash2, Plus, CornerDownRight } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { MAX_DEPTH, MAX_LABEL_LENGTH, MAX_QUESTIONS_PER_MENU, newNodeId, type FaqNode } from "@/lib/automations/faq"
import { confirmAction } from "@/components/confirm-dialog"

type ListProps = {
    nodes: FaqNode[]
    depth: number
    onChange: (nodes: FaqNode[]) => void
}

const LEVEL_COLORS = ["border-teal-300", "border-sky-300", "border-emerald-300", "border-amber-300"]

/** Editable question tree. Each question's children are sent as the next menu after its answer. */
export function FaqQuestionTree({ nodes, depth, onChange }: ListProps) {
    const update = (i: number, node: FaqNode) => onChange(nodes.map((n, j) => (j === i ? node : n)))
    const remove = async (i: number) => {
        const n = nodes[i]
        if ((n.children.length || n.answer.trim()) && !(await confirmAction({ title: `Delete "${n.question || "this question"}"${n.children.length ? " and its follow-up questions" : ""}?`, danger: true }))) return
        onChange(nodes.filter((_, j) => j !== i))
    }
    const move = (i: number, dir: -1 | 1) => {
        const j = i + dir
        if (j < 0 || j >= nodes.length) return
        const next = [...nodes]
        ;[next[i], next[j]] = [next[j], next[i]]
        onChange(next)
    }
    const add = () => onChange([...nodes, { id: newNodeId(), question: "", answer: "", children: [] }])
    const full = nodes.length >= MAX_QUESTIONS_PER_MENU

    return (
        <div className="space-y-2">
            {nodes.map((n, i) => (
                <QuestionItem
                    key={n.id}
                    node={n}
                    index={i}
                    depth={depth}
                    isFirst={i === 0}
                    isLast={i === nodes.length - 1}
                    onChange={node => update(i, node)}
                    onRemove={() => remove(i)}
                    onMove={dir => move(i, dir)}
                />
            ))}
            <button
                type="button"
                onClick={add}
                disabled={full}
                className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium rounded-lg border border-dashed border-border py-2 text-muted-foreground hover:text-teal-700 hover:border-teal-300 disabled:opacity-50 disabled:pointer-events-none"
            >
                <Plus className="h-3.5 w-3.5" />
                {full ? `Max ${MAX_QUESTIONS_PER_MENU} questions per menu` : depth === 1 ? "Add question" : "Add follow-up question"}
            </button>
        </div>
    )
}

function QuestionItem({ node, index, depth, isFirst, isLast, onChange, onRemove, onMove }: {
    node: FaqNode
    index: number
    depth: number
    isFirst: boolean
    isLast: boolean
    onChange: (n: FaqNode) => void
    onRemove: () => void
    onMove: (dir: -1 | 1) => void
}) {
    const [open, setOpen] = useState(!node.question)
    const canNest = depth < MAX_DEPTH

    return (
        <div className={`rounded-lg border border-border/60 border-l-4 ${LEVEL_COLORS[depth - 1] ?? "border-slate-300"} bg-card`}>
            <div className="flex items-center gap-1.5 p-2">
                <button type="button" onClick={() => setOpen(o => !o)} className="p-1 text-muted-foreground hover:text-foreground" aria-label={open ? "Collapse" : "Expand"}>
                    {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </button>
                <span className="text-[11px] font-semibold text-muted-foreground w-5 text-center">{index + 1}</span>
                <Input
                    value={node.question}
                    maxLength={MAX_LABEL_LENGTH}
                    onChange={e => onChange({ ...node, question: e.target.value })}
                    placeholder={depth === 1 ? "Question shown in the menu, e.g. What are your timings?" : "Follow-up question"}
                    className="h-8 text-sm flex-1"
                />
                {!open && node.children.length > 0 && (
                    <span className="text-[10px] text-muted-foreground whitespace-nowrap">+{node.children.length} follow-up</span>
                )}
                <button type="button" onClick={() => onMove(-1)} disabled={isFirst} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30" aria-label="Move up">
                    <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => onMove(1)} disabled={isLast} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30" aria-label="Move down">
                    <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={onRemove} className="p-1 text-muted-foreground hover:text-rose-600" aria-label="Delete question">
                    <Trash2 className="h-3.5 w-3.5" />
                </button>
            </div>

            {open && (
                <div className="px-3 pb-3 pl-10 space-y-3">
                    <Textarea
                        value={node.answer}
                        onChange={e => onChange({ ...node, answer: e.target.value })}
                        rows={3}
                        placeholder="Answer sent when the customer picks this question"
                        className="text-sm rounded-lg"
                    />
                    <div className="space-y-2">
                        <p className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                            <CornerDownRight className="h-3 w-3" />
                            {node.children.length
                                ? "After this answer, these follow-up questions are sent:"
                                : canNest ? "After this answer the main menu is sent. Add follow-up questions to continue the conversation here instead." : "After this answer the main menu is sent."}
                        </p>
                        {canNest && (
                            <FaqQuestionTree nodes={node.children} depth={depth + 1} onChange={children => onChange({ ...node, children })} />
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}
