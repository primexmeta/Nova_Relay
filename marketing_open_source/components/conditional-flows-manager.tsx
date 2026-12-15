"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
    createConditionalFlow,
    toggleConditionalFlow,
    deleteConditionalFlow,
} from "@/app/automation-actions"
import type { ConditionalFlow, AutomationPlatform } from "@/app/automation-actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription, DialogFooter,
} from "@/components/ui/dialog"
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { GitBranch, Plus, Trash2, Loader2, MessageSquare, Tag, ListTree, Sparkles } from "lucide-react"
import { ConditionalFlowStepsEditor } from "./automations/conditional-flow-steps-editor"
import { FlowAiBuilder } from "./automations/flow-ai-builder"

interface Props {
    platform: AutomationPlatform
    flows: ConditionalFlow[]
}

export function ConditionalFlowsManager({ platform, flows: initialFlows }: Props) {
    const [flows, setFlows] = useState(initialFlows)
    const [isDialogOpen, setIsDialogOpen] = useState(false)
    const [stepsFlow, setStepsFlow] = useState<ConditionalFlow | null>(null)
    const [aiFlow, setAiFlow] = useState<ConditionalFlow | null>(null)
    const [aiNewOpen, setAiNewOpen] = useState(false)
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    function handleCreate(formData: FormData) {
        startTransition(async () => {
            const result = await createConditionalFlow(platform, formData)
            if (result.error) toast.error(result.error)
            else { toast.success(result.success!); setIsDialogOpen(false); router.refresh() }
        })
    }

    function handleToggle(id: string, current: boolean) {
        startTransition(async () => {
            const result = await toggleConditionalFlow(id, platform, !current)
            if (result.error) toast.error(result.error)
            else router.refresh()
        })
    }

    function handleDelete(id: string) {
        startTransition(async () => {
            const result = await deleteConditionalFlow(id, platform)
            if (result.error) toast.error(result.error)
            else { toast.success(result.success!); router.refresh() }
        })
    }

    return (
        <div className="bg-card rounded-xl border border-border/60 overflow-hidden">
            <div className="px-4 py-3 border-b border-border/60 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <GitBranch className="h-4 w-4 text-muted-foreground" />
                    <h2 className="text-sm font-semibold text-foreground">Conditional Flows</h2>
                    <Badge variant="secondary" className="text-[10px]">{flows.length}</Badge>
                </div>
                <div className="flex items-center gap-2">
                {platform === "whatsapp" && (
                    <Button size="sm" variant="outline" className="gap-1.5 text-xs h-8" onClick={() => setAiNewOpen(true)}>
                        <Sparkles className="h-3.5 w-3.5 text-teal-600" />AI Builder
                    </Button>
                )}
                <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                    <DialogTrigger asChild>
                        <Button size="sm" className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 h-8">
                            <Plus className="h-3.5 w-3.5" />New Flow
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md">
                        <DialogHeader>
                            <DialogTitle>Create Conditional Flow</DialogTitle>
                            <DialogDescription>Keyword-triggered multi-step conversation flow</DialogDescription>
                        </DialogHeader>
                        <form action={handleCreate} className="space-y-4 py-2">
                            <div className="space-y-1.5">
                                <Label htmlFor="name">Flow Name *</Label>
                                <Input id="name" name="name" placeholder="e.g. Support Menu" required className="h-9" />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="description">Description</Label>
                                <Textarea id="description" name="description" rows={2} className="resize-none text-sm" placeholder="What does this flow do?" />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="trigger_keywords">Trigger Keywords</Label>
                                <Input id="trigger_keywords" name="trigger_keywords" placeholder="hi, hello, start, menu (comma separated)" className="h-9 text-sm" />
                                <p className="text-xs text-muted-foreground">Comma-separated keywords that start this flow</p>
                            </div>
                            <DialogFooter className="gap-2">
                                <Button type="button" variant="ghost" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
                                <Button type="submit" disabled={isPending} className="bg-emerald-600 hover:bg-emerald-700">
                                    {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create Flow"}
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
                </div>
            </div>

            {flows.length === 0 ? (
                <div className="p-12 text-center">
                    <GitBranch className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                    <h3 className="text-sm font-semibold text-foreground">No flows yet</h3>
                    <p className="text-xs text-muted-foreground mt-1">Create your first conditional flow to automate conversations</p>
                </div>
            ) : (
                <div className="divide-y divide-border/60">
                    {flows.map(flow => (
                        <div key={flow.id} className="px-4 py-3 flex items-start gap-3 hover:bg-muted/50">
                            <div className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${flow.is_active ? "bg-emerald-500/10" : "bg-muted/50"}`}>
                                <GitBranch className={`h-4 w-4 ${flow.is_active ? "text-emerald-600" : "text-muted-foreground"}`} />
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="text-sm font-semibold text-foreground">{flow.name}</span>
                                    <Badge variant={flow.is_active ? "default" : "secondary"} className={`text-[10px] ${flow.is_active ? "bg-emerald-100 text-emerald-700 border-emerald-200" : ""}`}>
                                        {flow.is_active ? "Active" : "Inactive"}
                                    </Badge>
                                </div>
                                {flow.description && <p className="text-xs text-muted-foreground mb-1.5">{flow.description}</p>}
                                <div className="flex items-center gap-1.5 flex-wrap">
                                    <Tag className="h-3 w-3 text-muted-foreground/60" />
                                    {flow.trigger_keywords.length > 0
                                        ? flow.trigger_keywords.map(kw => (
                                            <Badge key={kw} variant="outline" className="text-[10px] px-1.5 py-0">{kw}</Badge>
                                        ))
                                        : <span className="text-xs text-muted-foreground italic">No triggers</span>
                                    }
                                </div>
                                <div className="flex items-center gap-1 mt-1.5 text-xs text-muted-foreground">
                                    <MessageSquare className="h-3 w-3" />
                                    <span>{flow.steps.length} step{flow.steps.length !== 1 ? "s" : ""}</span>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                {platform === "whatsapp" && (
                                    <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => setAiFlow(flow)}>
                                        <Sparkles className="h-3.5 w-3.5 text-teal-600" />Ask AI
                                    </Button>
                                )}
                                <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => setStepsFlow(flow)}>
                                    <ListTree className="h-3.5 w-3.5" />Edit steps
                                </Button>
                                <Switch
                                    checked={flow.is_active}
                                    onCheckedChange={() => handleToggle(flow.id, flow.is_active)}
                                    className="data-[state=checked]:bg-emerald-600"
                                    disabled={isPending}
                                />
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-600">
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                        <AlertDialogHeader>
                                            <AlertDialogTitle>Delete flow?</AlertDialogTitle>
                                            <AlertDialogDescription>This will permanently delete &ldquo;{flow.name}&rdquo; and all its steps.</AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                                            <AlertDialogAction onClick={() => handleDelete(flow.id)} className="bg-red-600 hover:bg-red-700">Delete</AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {aiNewOpen && (
                <FlowAiBuilder open onOpenChange={setAiNewOpen} onDone={() => router.refresh()} />
            )}
            {aiFlow && (
                <FlowAiBuilder key={aiFlow.id} flow={aiFlow} open onOpenChange={v => { if (!v) setAiFlow(null) }} onDone={() => router.refresh()} />
            )}

            {stepsFlow && (
                <ConditionalFlowStepsEditor
                    platform={platform}
                    flow={stepsFlow}
                    open={!!stepsFlow}
                    onOpenChange={v => { if (!v) setStepsFlow(null) }}
                    onSaved={() => router.refresh()}
                />
            )}
        </div>
    )
}
