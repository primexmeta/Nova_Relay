"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"
import { Toggle } from "@/components/ui/toggle"
import { Badge } from "@/components/ui/badge"
import Link from "next/link"
import {
    Users,
    Plus,
    ArrowRight,
    Search,
    X,
    Smartphone,
    Zap,
    Target,
    Phone,
    CheckCircle2
} from "lucide-react"

type SMSAudience = {
    id: string
    name: string
    description: string | null
    is_group: boolean
    created_at: string
    contactCount: number
}

export function SMSAudiencesClient({ audiences: initialAudiences }: { audiences: SMSAudience[] }) {
    const [audiences] = useState(initialAudiences)
    const [searchQuery, setSearchQuery] = useState("")
    const [isDialogOpen, setIsDialogOpen] = useState(false)
    const [isVerified, setIsVerified] = useState(false)

    const filteredAudiences = audiences.filter(audience =>
        audience.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (audience.description?.toLowerCase().includes(searchQuery.toLowerCase()))
    )

    return (
        <div className="w-full space-y-6">
            {/* Header */}
            <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-xl bg-blue-500/10 flex items-center justify-center">
                        <Users className="h-6 w-6 text-blue-600" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">Audiences</h1>
                        <p className="text-muted-foreground text-sm mt-0.5 flex items-center gap-2">
                            <span className="text-xs">{audiences.length} segments</span>
                            <span className="text-xs text-muted-foreground/50">•</span>
                            <span className="text-xs">SMS Contact Lists</span>
                        </p>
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
                            <DialogTitle className="text-lg font-semibold">Create Audience</DialogTitle>
                            <DialogDescription className="text-sm text-muted-foreground">
                                Define a new contact segment for SMS outreach
                            </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                            <div className="space-y-2">
                                <Label htmlFor="name" className="text-sm font-medium">Name</Label>
                                <Input
                                    id="name"
                                    placeholder="e.g., VIP Customers"
                                    className="h-10 rounded-lg"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="description" className="text-sm font-medium">Description</Label>
                                <Textarea
                                    id="description"
                                    placeholder="What defines this segment?"
                                    rows={3}
                                    className="rounded-lg resize-none"
                                />
                            </div>
                            <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg border">
                                <div>
                                    <Label className="text-sm font-medium">Auto-Verify Numbers</Label>
                                    <p className="text-xs text-muted-foreground mt-0.5">Validate phone formats on import</p>
                                </div>
                                <Toggle
                                    pressed={isVerified}
                                    onPressedChange={setIsVerified}
                                    className={`h-8 px-4 rounded-md text-xs font-medium transition-all ${
                                        isVerified 
                                            ? "bg-violet-600 text-white data-[state=on]:bg-violet-600 data-[state=on]:text-white" 
                                            : "bg-background border"
                                    }`}
                                >
                                    {isVerified ? "On" : "Off"}
                                </Toggle>
                            </div>
                        </div>
                        <DialogFooter className="gap-2">
                            <Button variant="ghost" onClick={() => setIsDialogOpen(false)} className="text-sm">
                                Cancel
                            </Button>
                            <Button className="bg-violet-600 hover:bg-violet-700 text-sm">
                                Create Audience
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
                    placeholder="Search audiences..."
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

            {/* Audience Grid */}
            {filteredAudiences.length === 0 ? (
                <div className="bg-white rounded-xl border border-dashed border-border p-16 text-center">
                    <div className="h-16 w-16 rounded-xl bg-muted/50 flex items-center justify-center mx-auto mb-4">
                        <Phone className="h-8 w-8 text-muted-foreground/30" />
                    </div>
                    <h3 className="text-base font-semibold text-foreground mb-1">No audiences found</h3>
                    <p className="text-sm text-muted-foreground max-w-xs mx-auto mb-6">
                        Create your first audience segment to start organizing your SMS outreach.
                    </p>
                    <Button onClick={() => setIsDialogOpen(true)} size="sm" className="bg-violet-600 hover:bg-violet-700">
                        Create First Audience
                    </Button>
                </div>
            ) : (
                <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                    {filteredAudiences.map((audience, index) => (
                        <Link
                            key={audience.id}
                            href={`/sms/audiences/${audience.id}`}
                            className="group block"
                        >
                            <div className="bg-white rounded-xl border border-border p-5 h-full hover:shadow-md transition-all duration-200">
                                <div className="flex items-start justify-between mb-4">
                                    <div className="h-10 w-10 rounded-lg bg-violet-500/10 flex items-center justify-center group-hover:bg-violet-500/20 transition-colors">
                                        <Target className="h-5 w-5 text-violet-600" />
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        {audience.is_group && (
                                            <Badge variant="secondary" className="text-[10px] font-medium px-2 py-0">
                                                Verified
                                            </Badge>
                                        )}
                                    </div>
                                </div>

                                <h3 className="text-base font-semibold text-foreground mb-1 group-hover:text-violet-600 transition-colors">
                                    {audience.name}
                                </h3>
                                <p className="text-xs text-muted-foreground line-clamp-2 mb-4 leading-relaxed">
                                    {audience.description || "Mobile audience segment for SMS campaigns."}
                                </p>

                                <div className="grid grid-cols-2 gap-3 mb-4">
                                    <div className="bg-muted/30 rounded-lg p-3 border border-border/50">
                                        <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-0.5">Contacts</p>
                                        <p className="text-base font-bold text-foreground tabular-nums">
                                            {audience.contactCount >= 1000 ? `${(audience.contactCount/1000).toFixed(1)}k` : audience.contactCount}
                                        </p>
                                    </div>
                                    <div className="bg-muted/30 rounded-lg p-3 border border-border/50">
                                        <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-0.5">Deliverability</p>
                                        <p className="text-base font-bold text-emerald-600 tabular-nums">99.8%</p>
                                    </div>
                                </div>

                                <div className="flex items-center justify-between pt-3 border-t border-border">
                                    <div className="flex items-center gap-1.5">
                                        <div className="flex -space-x-2">
                                            {[1,2,3].map(i => (
                                                <div key={i} className="h-6 w-6 rounded-full border-2 border-white bg-muted flex items-center justify-center">
                                                    <Smartphone className="h-3 w-3 text-muted-foreground/50" />
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1 text-xs font-medium text-muted-foreground group-hover:text-violet-600 transition-colors">
                                        View <ArrowRight className="h-3 w-3 group-hover:translate-x-0.5 transition-transform" />
                                    </div>
                                </div>
                            </div>
                        </Link>
                    ))}

                    {/* Add New Card */}
                    <button
                        onClick={() => setIsDialogOpen(true)}
                        className="group h-full min-h-[240px] w-full rounded-xl border-2 border-dashed border-border hover:border-violet-300 transition-all duration-200 hover:bg-violet-50/30"
                    >
                        <div className="flex flex-col items-center justify-center h-full p-6 text-center">
                            <div className="h-12 w-12 rounded-xl bg-muted/50 flex items-center justify-center mb-3 group-hover:bg-violet-100 transition-colors">
                                <Plus className="h-6 w-6 text-muted-foreground group-hover:text-violet-600 transition-colors" />
                            </div>
                            <span className="text-sm font-semibold text-foreground group-hover:text-violet-600 transition-colors">Add Audience</span>
                            <p className="text-xs text-muted-foreground mt-1">
                                Create a new contact segment
                            </p>
                        </div>
                    </button>
                </div>
            )}
        </div>
    )
}
