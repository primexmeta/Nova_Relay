"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { createSmsAudience } from "@/app/sms-actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import Link from "next/link"
import { Users, Plus, ArrowRight, Search, X, Target, Phone, Loader2 } from "lucide-react"

type SMSAudience = {
    id: string
    name: string
    description: string | null
    created_at: string
}

export function SMSAudiencesClient({ audiences: initialAudiences }: { audiences: SMSAudience[] }) {
    const [audiences] = useState(initialAudiences)
    const [searchQuery, setSearchQuery] = useState("")
    const [isDialogOpen, setIsDialogOpen] = useState(false)
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    const filteredAudiences = audiences.filter(a =>
        a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (a.description?.toLowerCase().includes(searchQuery.toLowerCase()))
    )

    async function handleSubmit(formData: FormData) {
        startTransition(async () => {
            const result = await createSmsAudience(formData)
            if (result.error) toast.error(result.error)
            else { toast.success(result.success || "Audience created!"); setIsDialogOpen(false); router.refresh() }
        })
    }

    return (
        <div className="w-full space-y-6">
            <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-xl bg-blue-500/10 flex items-center justify-center">
                        <Users className="h-6 w-6 text-blue-600" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">Audiences</h1>
                        <p className="text-muted-foreground text-sm mt-0.5">{audiences.length} SMS Contact Lists</p>
                    </div>
                </div>
                <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                    <DialogTrigger asChild>
                        <Button size="sm" className="gap-2 font-medium bg-violet-600 hover:bg-violet-700">
                            <Plus className="h-4 w-4" /> New Audience
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md rounded-xl">
                        <DialogHeader>
                            <DialogTitle>Create Audience</DialogTitle>
                            <DialogDescription>Define a new contact segment for SMS outreach</DialogDescription>
                        </DialogHeader>
                        <form action={handleSubmit} className="space-y-4 py-4">
                            <div className="space-y-2">
                                <Label htmlFor="name">Name *</Label>
                                <Input id="name" name="name" placeholder="e.g., VIP Customers" className="h-10 rounded-lg" required />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="description">Description</Label>
                                <Textarea id="description" name="description" placeholder="What defines this segment?" rows={3} className="rounded-lg resize-none" />
                            </div>
                            <DialogFooter className="gap-2">
                                <Button type="button" variant="ghost" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
                                <Button type="submit" className="bg-violet-600 hover:bg-violet-700" disabled={isPending}>
                                    {isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Creating...</> : "Create Audience"}
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            </header>

            <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input type="text" placeholder="Search audiences..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-10 h-9 rounded-lg text-sm" />
                {searchQuery && (
                    <button onClick={() => setSearchQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 h-5 w-5 rounded-full bg-muted flex items-center justify-center text-muted-foreground hover:bg-muted/80">
                        <X className="h-3 w-3" />
                    </button>
                )}
            </div>

            {filteredAudiences.length === 0 ? (
                <div className="bg-white rounded-xl border border-dashed border-border p-16 text-center">
                    <div className="h-16 w-16 rounded-xl bg-muted/50 flex items-center justify-center mx-auto mb-4">
                        <Phone className="h-8 w-8 text-muted-foreground/30" />
                    </div>
                    <h3 className="text-base font-semibold text-foreground mb-1">No audiences found</h3>
                    <p className="text-sm text-muted-foreground max-w-xs mx-auto mb-6">Create your first audience segment to start organising your SMS outreach.</p>
                    <Button onClick={() => setIsDialogOpen(true)} size="sm" className="bg-violet-600 hover:bg-violet-700">Create First Audience</Button>
                </div>
            ) : (
                <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                    {filteredAudiences.map((audience) => (
                        <Link key={audience.id} href={`/sms/audiences/${audience.id}`} className="group block">
                            <div className="bg-white rounded-xl border border-border p-5 h-full hover:shadow-md transition-all duration-200">
                                <div className="flex items-start justify-between mb-4">
                                    <div className="h-10 w-10 rounded-lg bg-violet-500/10 flex items-center justify-center group-hover:bg-violet-500/20 transition-colors">
                                        <Target className="h-5 w-5 text-violet-600" />
                                    </div>
                                </div>
                                <h3 className="text-base font-semibold text-foreground mb-1 group-hover:text-violet-600 transition-colors">{audience.name}</h3>
                                <p className="text-xs text-muted-foreground line-clamp-2 mb-4 leading-relaxed">{audience.description || "SMS audience segment."}</p>
                                <div className="flex items-center justify-between pt-3 border-t border-border/50">
                                    <span className="text-xs text-muted-foreground">{new Date(audience.created_at).toLocaleDateString()}</span>
                                    <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-violet-600 transition-colors" />
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    )
}
