"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { createSmsTemplate, deleteSmsTemplate } from "@/app/sms-actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import { FileText, Plus, Search, X, Clock, Send, Edit3, Trash2, Loader2 } from "lucide-react"

type SMSTemplate = {
    id: string
    name: string
    description: string | null
    message_body: string
    status: string
    created_at: string
}

export function SMSTemplatesClient({ templates: initialTemplates }: { templates: SMSTemplate[] }) {
    const [templates, setTemplates] = useState(initialTemplates)
    const [searchQuery, setSearchQuery] = useState("")
    const [isDialogOpen, setIsDialogOpen] = useState(false)
    const [isPending, startTransition] = useTransition()
    const [deletingId, setDeletingId] = useState<string | null>(null)
    const router = useRouter()

    const filteredTemplates = templates.filter(t =>
        t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.message_body.toLowerCase().includes(searchQuery.toLowerCase())
    )

    async function handleCreate(formData: FormData) {
        startTransition(async () => {
            const result = await createSmsTemplate(formData)
            if (result.error) toast.error(result.error)
            else { toast.success(result.success || "Template created!"); setIsDialogOpen(false); router.refresh() }
        })
    }

    async function handleDelete(id: string) {
        setDeletingId(id)
        startTransition(async () => {
            const result = await deleteSmsTemplate(id)
            if (result.error) toast.error(result.error)
            else { toast.success(result.success); router.refresh() }
            setDeletingId(null)
        })
    }

    return (
        <div className="w-full space-y-6">
            <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-xl bg-violet-500/10 flex items-center justify-center">
                        <FileText className="h-6 w-6 text-violet-600" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">Text Library</h1>
                        <p className="text-muted-foreground text-sm mt-0.5">Manage your reusable message presets</p>
                    </div>
                </div>
                <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                    <DialogTrigger asChild>
                        <Button size="sm" className="gap-2 font-medium bg-violet-600 hover:bg-violet-700">
                            <Plus className="h-4 w-4" />Create Template
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md rounded-xl">
                        <DialogHeader>
                            <DialogTitle>New Template</DialogTitle>
                            <DialogDescription>Craft a reusable SMS message preset</DialogDescription>
                        </DialogHeader>
                        <form action={handleCreate} className="space-y-4 py-4">
                            <div className="space-y-2">
                                <Label htmlFor="name">Template Name *</Label>
                                <Input id="name" name="name" placeholder="e.g., Seasonal Drop" className="h-10 rounded-lg text-sm" required />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="description">Description</Label>
                                <Input id="description" name="description" placeholder="Short description" className="h-10 rounded-lg text-sm" />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="message_body">Message Content *</Label>
                                <div className="relative">
                                    <Textarea id="message_body" name="message_body" placeholder="Type your message... use {{name}}, {{company_name}}, {{phone_number}} for personalization." rows={5} className="rounded-lg text-sm resize-none pb-8" required />
                                    <div className="absolute bottom-2 right-3 text-[10px] font-semibold text-muted-foreground uppercase">Max 160 Chars</div>
                                </div>
                            </div>
                            <DialogFooter className="gap-2">
                                <Button type="button" variant="ghost" onClick={() => setIsDialogOpen(false)}>Discard</Button>
                                <Button type="submit" className="bg-violet-600 hover:bg-violet-700" disabled={isPending}>
                                    {isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving...</> : "Save Template"}
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            </header>

            <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input type="text" placeholder="Search templates..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-10 h-9 rounded-lg text-sm" />
                {searchQuery && (
                    <button onClick={() => setSearchQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 h-5 w-5 rounded-full bg-muted flex items-center justify-center text-muted-foreground hover:bg-muted/80">
                        <X className="h-3 w-3" />
                    </button>
                )}
            </div>

            {filteredTemplates.length === 0 ? (
                <div className="bg-white rounded-xl border border-dashed border-border p-16 text-center">
                    <div className="h-16 w-16 rounded-xl bg-muted/50 flex items-center justify-center mx-auto mb-4">
                        <Edit3 className="h-8 w-8 text-muted-foreground/30" />
                    </div>
                    <h3 className="text-base font-semibold text-foreground mb-1">No templates found</h3>
                    <p className="text-sm text-muted-foreground max-w-xs mx-auto mb-6">Create reusable message presets to speed up your outreach.</p>
                    <Button onClick={() => setIsDialogOpen(true)} size="sm" className="bg-violet-600 hover:bg-violet-700">Create First Template</Button>
                </div>
            ) : (
                <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                    {filteredTemplates.map((template) => (
                        <div key={template.id} className="group relative bg-white rounded-xl border border-border p-5 flex flex-col hover:shadow-md transition-all duration-200">
                            <h3 className="text-base font-semibold text-foreground mb-3 group-hover:text-violet-600 transition-colors">{template.name}</h3>
                            {template.description && <p className="text-xs text-muted-foreground mb-3 line-clamp-1">{template.description}</p>}
                            <div className="bg-muted/30 rounded-lg p-4 border border-border/50 flex-1 min-h-[100px]">
                                <p className="text-xs font-medium text-muted-foreground leading-relaxed font-mono">{template.message_body}</p>
                            </div>
                            <div className="flex items-center justify-between mt-4 pt-4 border-t border-border">
                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                    <Clock className="h-3.5 w-3.5" />
                                    <span>{new Date(template.created_at).toLocaleDateString()}</span>
                                </div>
                                <button
                                    onClick={() => handleDelete(template.id)}
                                    disabled={deletingId === template.id}
                                    className="h-7 w-7 rounded-lg bg-muted/30 flex items-center justify-center text-muted-foreground hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                >
                                    {deletingId === template.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                                </button>
                            </div>
                        </div>
                    ))}
                    <button onClick={() => setIsDialogOpen(true)} className="group h-full min-h-[200px] w-full rounded-xl border-2 border-dashed border-border hover:border-violet-300 transition-all duration-200 hover:bg-violet-50/30">
                        <div className="flex flex-col items-center justify-center h-full p-6 text-center">
                            <div className="h-12 w-12 rounded-xl bg-muted/50 flex items-center justify-center mb-3 group-hover:bg-violet-100 transition-colors">
                                <Plus className="h-6 w-6 text-muted-foreground group-hover:text-violet-600 transition-colors" />
                            </div>
                            <span className="text-sm font-semibold text-foreground group-hover:text-violet-600 transition-colors">Add Template</span>
                        </div>
                    </button>
                </div>
            )}
        </div>
    )
}


export function SMSTemplatesClient({ templates: initialTemplates }: { templates: SMSTemplate[] }) {
    const [templates] = useState(initialTemplates)
    const [searchQuery, setSearchQuery] = useState("")
    const [isDialogOpen, setIsDialogOpen] = useState(false)

    const filteredTemplates = templates.filter(template =>
        template.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        template.message_body.toLowerCase().includes(searchQuery.toLowerCase())
    )

    return (
        <div className="w-full space-y-6">
            {/* Header section */}
            <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-xl bg-violet-500/10 flex items-center justify-center">
                        <FileText className="h-6 w-6 text-violet-600" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">Text Library</h1>
                        <p className="text-muted-foreground text-sm mt-0.5">
                            Manage your reusable message presets
                        </p>
                    </div>
                </div>

                <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                    <DialogTrigger asChild>
                        <Button size="sm" className="gap-2 font-medium bg-violet-600 hover:bg-violet-700">
                            <Plus className="h-4 w-4 text-white" />
                            <span className="text-white font-medium">Create Template</span>
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md rounded-xl">
                        <DialogHeader>
                            <DialogTitle className="text-lg font-semibold">New Template</DialogTitle>
                            <DialogDescription className="text-sm text-muted-foreground">
                                Craft high-conversion SMS presets
                            </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                            <div className="space-y-2">
                                <Label htmlFor="name" className="text-sm font-medium">Template Name</Label>
                                <Input
                                    id="name"
                                    placeholder="e.g., Seasonal Drop"
                                    className="h-10 rounded-lg text-sm"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="body" className="text-sm font-medium">Message Content</Label>
                                <div className="relative">
                                    <Textarea
                                        id="body"
                                        placeholder="Type your message here... use {{name}} for personalization."
                                        rows={5}
                                        className="rounded-lg text-sm resize-none pb-8"
                                    />
                                    <div className="absolute bottom-2 right-3 text-[10px] font-semibold text-muted-foreground uppercase">
                                        Max 160 Chars
                                    </div>
                                </div>
                            </div>
                        </div>
                        <DialogFooter className="gap-2">
                            <Button variant="ghost" onClick={() => setIsDialogOpen(false)} className="text-sm">
                                Discard
                            </Button>
                            <Button className="bg-violet-600 hover:bg-violet-700 text-sm">
                                Save Template
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </header>

            {/* Search */}
            <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                    type="text"
                    placeholder="Search templates..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10 h-9 rounded-lg text-sm"
                />
                {searchQuery && (
                    <button
                        onClick={() => setSearchQuery("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 h-5 w-5 rounded-full bg-muted flex items-center justify-center text-muted-foreground hover:bg-muted/80 transition-colors"
                    >
                        <X className="h-3 w-3" />
                    </button>
                )}
            </div>

            {/* Templates Grid */}
            {filteredTemplates.length === 0 ? (
                <div className="bg-white rounded-xl border border-dashed border-border p-16 text-center">
                    <div className="h-16 w-16 rounded-xl bg-muted/50 flex items-center justify-center mx-auto mb-4">
                        <Edit3 className="h-8 w-8 text-muted-foreground/30" />
                    </div>
                    <h3 className="text-base font-semibold text-foreground mb-1">No templates found</h3>
                    <p className="text-sm text-muted-foreground max-w-xs mx-auto mb-6">
                        Create reusable message fragments to speed up your outreach.
                    </p>
                    <Button onClick={() => setIsDialogOpen(true)} size="sm" className="bg-violet-600 hover:bg-violet-700">
                        Create First Template
                    </Button>
                </div>
            ) : (
                <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                    {filteredTemplates.map((template, index) => (
                        <div key={template.id} className="group relative bg-white rounded-xl border border-border p-5 flex flex-col hover:shadow-md transition-all duration-200">
                            <div className="flex items-center justify-between mb-4">
                                <Badge variant="secondary" className="text-[10px] font-semibold px-2 py-0 uppercase tracking-widest text-muted-foreground bg-muted/50">
                                    {template.category}
                                </Badge>
                                <button className="h-8 w-8 rounded-lg bg-muted/30 flex items-center justify-center text-muted-foreground hover:text-violet-600 transition-colors">
                                    <Copy className="h-4 w-4" />
                                </button>
                            </div>

                            <h3 className="text-base font-semibold text-foreground mb-3 group-hover:text-violet-600 transition-colors">
                                {template.name}
                            </h3>
                            
                            <div className="bg-muted/30 rounded-lg p-4 border border-border/50 flex-1 min-h-[120px]">
                                <p className="text-xs font-medium text-muted-foreground leading-relaxed font-mono">
                                    {template.message_body}
                                </p>
                            </div>

                            <div className="flex items-center justify-between mt-6 pt-4 border-t border-border">
                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                    <Clock className="h-3.5 w-3.5" />
                                    <span>{new Date(template.created_at).toLocaleDateString()}</span>
                                </div>
                                <Button variant="ghost" size="sm" className="h-8 px-3 rounded-lg text-[10px] font-bold uppercase text-muted-foreground hover:text-violet-600 group-hover:bg-violet-50">
                                    Use <Send className="h-3 w-3 ml-2" />
                                </Button>
                            </div>
                        </div>
                    ))}

                    {/* Add Card */}
                    <button
                        onClick={() => setIsDialogOpen(true)}
                        className="group h-full min-h-[260px] w-full rounded-xl border-2 border-dashed border-border hover:border-violet-300 transition-all duration-200 hover:bg-violet-50/30"
                    >
                        <div className="flex flex-col items-center justify-center h-full p-6 text-center">
                            <div className="h-12 w-12 rounded-xl bg-muted/50 flex items-center justify-center mb-3 group-hover:bg-violet-100 transition-colors">
                                <Plus className="h-6 w-6 text-muted-foreground group-hover:text-violet-600 transition-colors" />
                            </div>
                            <span className="text-sm font-semibold text-foreground group-hover:text-violet-600 transition-colors">Add Template</span>
                            <p className="text-xs text-muted-foreground mt-1">
                                Save a new message preset
                            </p>
                        </div>
                    </button>
                </div>
            )}
        </div>
    )
}
