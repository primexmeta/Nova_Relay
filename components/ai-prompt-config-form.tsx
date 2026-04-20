"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { saveAiPromptConfig } from "@/app/automation-actions"
import type { AiPromptConfig, AutomationPlatform } from "@/app/automation-actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Brain, Shield, CheckCircle2, MessageSquare, Palette, Save, Loader2, X, Plus } from "lucide-react"

interface Props {
    platform: AutomationPlatform
    config: AiPromptConfig
}

export function AiPromptConfigForm({ platform, config }: Props) {
    const [generalPrompt, setGeneralPrompt] = useState(config.general_prompt)
    const [allowedTopics, setAllowedTopics] = useState<string[]>(config.allowed_topics)
    const [restrictedTopics, setRestrictedTopics] = useState<string[]>(config.restricted_topics)
    const [fallbackMessage, setFallbackMessage] = useState(config.fallback_message)
    const [fallbackMode, setFallbackMode] = useState<"reply" | "silent">(config.fallback_mode)
    const [tone, setTone] = useState(config.tone)
    const [responseLength, setResponseLength] = useState(config.response_length)
    const [allowedInput, setAllowedInput] = useState("")
    const [restrictedInput, setRestrictedInput] = useState("")
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    function addAllowed() {
        const v = allowedInput.trim()
        if (v && !allowedTopics.includes(v)) setAllowedTopics(p => [...p, v])
        setAllowedInput("")
    }

    function addRestricted() {
        const v = restrictedInput.trim()
        if (v && !restrictedTopics.includes(v)) setRestrictedTopics(p => [...p, v])
        setRestrictedInput("")
    }

    function handleSave() {
        startTransition(async () => {
            const fd = new FormData()
            fd.set("general_prompt", generalPrompt)
            fd.set("allowed_topics", allowedTopics.join("\n"))
            fd.set("restricted_topics", restrictedTopics.join("\n"))
            fd.set("fallback_message", fallbackMessage)
            fd.set("fallback_mode", fallbackMode)
            fd.set("tone", tone)
            fd.set("response_length", responseLength)
            const result = await saveAiPromptConfig(platform, fd)
            if (result.error) toast.error(result.error)
            else { toast.success(result.success!); router.refresh() }
        })
    }

    return (
        <div className="space-y-4">
            {/* General Prompt */}
            <div className="bg-white rounded-xl border border-border/60 p-5 space-y-3">
                <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-lg bg-violet-500/10 flex items-center justify-center">
                        <Brain className="h-4 w-4 text-violet-600" />
                    </div>
                    <div>
                        <h3 className="text-sm font-semibold text-foreground">System Prompt</h3>
                        <p className="text-xs text-muted-foreground">Define business context, tone, and AI persona</p>
                    </div>
                </div>
                <Textarea
                    value={generalPrompt}
                    onChange={e => setGeneralPrompt(e.target.value)}
                    rows={6}
                    placeholder="e.g. You are a support assistant for a design agency. Only answer queries related to our services. Be polite and concise."
                    className="text-sm resize-none rounded-lg"
                />
            </div>

            {/* Allowed Topics */}
            <div className="bg-white rounded-xl border border-border/60 p-5 space-y-3">
                <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    </div>
                    <div>
                        <h3 className="text-sm font-semibold text-foreground">Allowed Topics</h3>
                        <p className="text-xs text-muted-foreground">AI ONLY responds to queries matching these</p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <Input
                        value={allowedInput}
                        onChange={e => setAllowedInput(e.target.value)}
                        onKeyDown={e => e.key === "Enter" && (e.preventDefault(), addAllowed())}
                        placeholder="e.g. pricing, services, support..."
                        className="h-9 text-sm"
                    />
                    <Button size="sm" variant="outline" onClick={addAllowed} className="shrink-0 gap-1">
                        <Plus className="h-3.5 w-3.5" />Add
                    </Button>
                </div>
                <div className="flex flex-wrap gap-1.5 min-h-[28px]">
                    {allowedTopics.map(t => (
                        <Badge key={t} variant="secondary" className="gap-1 text-xs bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {t}
                            <button onClick={() => setAllowedTopics(p => p.filter(x => x !== t))}><X className="h-2.5 w-2.5" /></button>
                        </Badge>
                    ))}
                    {!allowedTopics.length && <p className="text-xs text-muted-foreground italic">No allowed topics — AI will handle all queries</p>}
                </div>
            </div>

            {/* Restricted Topics */}
            <div className="bg-white rounded-xl border border-border/60 p-5 space-y-3">
                <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-lg bg-rose-500/10 flex items-center justify-center">
                        <Shield className="h-4 w-4 text-rose-600" />
                    </div>
                    <div>
                        <h3 className="text-sm font-semibold text-foreground">Restricted Topics</h3>
                        <p className="text-xs text-muted-foreground">AI will NEVER respond to these — triggers fallback</p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <Input
                        value={restrictedInput}
                        onChange={e => setRestrictedInput(e.target.value)}
                        onKeyDown={e => e.key === "Enter" && (e.preventDefault(), addRestricted())}
                        placeholder="e.g. politics, personal questions..."
                        className="h-9 text-sm"
                    />
                    <Button size="sm" variant="outline" onClick={addRestricted} className="shrink-0 gap-1">
                        <Plus className="h-3.5 w-3.5" />Add
                    </Button>
                </div>
                <div className="flex flex-wrap gap-1.5 min-h-[28px]">
                    {restrictedTopics.map(t => (
                        <Badge key={t} variant="secondary" className="gap-1 text-xs bg-rose-50 text-rose-700 border border-rose-200">
                            {t}
                            <button onClick={() => setRestrictedTopics(p => p.filter(x => x !== t))}><X className="h-2.5 w-2.5" /></button>
                        </Badge>
                    ))}
                    {!restrictedTopics.length && <p className="text-xs text-muted-foreground italic">No restricted topics defined</p>}
                </div>
            </div>

            {/* Fallback */}
            <div className="bg-white rounded-xl border border-border/60 p-5 space-y-3">
                <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-lg bg-amber-500/10 flex items-center justify-center">
                        <MessageSquare className="h-4 w-4 text-amber-600" />
                    </div>
                    <div>
                        <h3 className="text-sm font-semibold text-foreground">Fallback Behavior</h3>
                        <p className="text-xs text-muted-foreground">What to do when query is blocked or out of scope</p>
                    </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                        <Label className="text-xs font-medium text-muted-foreground">Mode</Label>
                        <Select value={fallbackMode} onValueChange={v => setFallbackMode(v as any)}>
                            <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="reply">Send fallback message</SelectItem>
                                <SelectItem value="silent">Stay silent (no reply)</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    {fallbackMode === "reply" && (
                        <div className="space-y-1.5 sm:col-span-2">
                            <Label className="text-xs font-medium text-muted-foreground">Fallback Message</Label>
                            <Textarea
                                value={fallbackMessage}
                                onChange={e => setFallbackMessage(e.target.value)}
                                rows={2}
                                className="text-sm resize-none rounded-lg"
                                placeholder="Sorry, I can only help with our services..."
                            />
                        </div>
                    )}
                </div>
            </div>

            {/* Style */}
            <div className="bg-white rounded-xl border border-border/60 p-5 space-y-3">
                <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-lg bg-indigo-500/10 flex items-center justify-center">
                        <Palette className="h-4 w-4 text-indigo-600" />
                    </div>
                    <div>
                        <h3 className="text-sm font-semibold text-foreground">Response Style</h3>
                        <p className="text-xs text-muted-foreground">Control tone and reply length</p>
                    </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                        <Label className="text-xs font-medium text-muted-foreground">Tone</Label>
                        <Select value={tone} onValueChange={v => setTone(v as any)}>
                            <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="friendly">Friendly</SelectItem>
                                <SelectItem value="professional">Professional</SelectItem>
                                <SelectItem value="salesy">Salesy</SelectItem>
                                <SelectItem value="formal">Formal</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1.5">
                        <Label className="text-xs font-medium text-muted-foreground">Response Length</Label>
                        <Select value={responseLength} onValueChange={v => setResponseLength(v as any)}>
                            <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="short">Short</SelectItem>
                                <SelectItem value="medium">Medium</SelectItem>
                                <SelectItem value="detailed">Detailed</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </div>
            </div>

            <Button onClick={handleSave} disabled={isPending} className="bg-violet-600 hover:bg-violet-700 gap-2 w-full sm:w-auto">
                {isPending ? <><Loader2 className="h-4 w-4 animate-spin" />Saving...</> : <><Save className="h-4 w-4" />Save Prompt Config</>}
            </Button>
        </div>
    )
}
