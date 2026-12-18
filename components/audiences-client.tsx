"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { createWhatsAppAudience } from "@/app/whatsapp-actions"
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
import Link from "next/link"
import {
    Users,
    Plus,
    Calendar,
    ArrowRight,
    Hash,
    Search,
    Loader2,
    UserPlus,
    X,
    Sparkles
} from "lucide-react"

type Audience = {
    id: string
    name: string
    description: string | null
    is_group: boolean
    is_default?: boolean
    created_at: string
}

// Color palette for cards
const cardColors = [
    { bg: 'from-teal-500 to-teal-600', light: 'bg-teal-50 border-teal-100', text: 'text-teal-600' },
    { bg: 'from-blue-500 to-cyan-500', light: 'bg-blue-50 border-blue-100', text: 'text-blue-600' },
    { bg: 'from-emerald-500 to-teal-500', light: 'bg-emerald-50 border-emerald-100', text: 'text-emerald-600' },
    { bg: 'from-orange-500 to-amber-500', light: 'bg-orange-50 border-orange-100', text: 'text-orange-600' },
    { bg: 'from-pink-500 to-rose-500', light: 'bg-pink-50 border-pink-100', text: 'text-pink-600' },
    { bg: 'from-emerald-500 to-blue-600', light: 'bg-emerald-50 border-emerald-100', text: 'text-emerald-600' },
]

export function AudiencesClient({ audiences: initialAudiences }: { audiences: Audience[] }) {
    const audiences = initialAudiences
    const [searchQuery, setSearchQuery] = useState("")
    const [isDialogOpen, setIsDialogOpen] = useState(false)
    const [isGroup, setIsGroup] = useState(false)
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    // Filter audiences based on search
    const filteredAudiences = audiences.filter(audience =>
        audience.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (audience.description?.toLowerCase().includes(searchQuery.toLowerCase()))
    )

    // Handle form submission
    async function handleSubmit(formData: FormData) {
        startTransition(async () => {
            const result = await createWhatsAppAudience(formData)

            if (result.error) {
                toast.error(result.error)
            } else {
                toast.success(result.success || "Audience created successfully!")
                setIsDialogOpen(false)
                setIsGroup(false)
                router.refresh()
            }
        })
    }

    return (
        <div className="w-full space-y-5">
            {/* Compact Hero Header */}
            <div className="relative overflow-hidden rounded-xl bg-linear-to-r from-[#25D366] via-[#128C7E] to-[#25D366] p-4">
                <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Ccircle cx='30' cy='30' r='20' stroke='rgba(255,255,255,0.1)' fill='none'/%3E%3C/svg%3E\")" }}></div>
                <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
                            <Users className="h-5 w-5 text-white" />
                        </div>
                        <div>
                            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">Audiences</h1>
                            <p className="text-white/80 text-sm">{audiences.length} {audiences.length === 1 ? 'audience' : 'audiences'} total</p>
                        </div>
                    </div>

                    {/* New Audience Dialog */}
                    <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                        <DialogTrigger asChild>
                            <Button size="sm" className="gap-1.5 font-medium bg-white text-[#25D366] hover:bg-white/90 shadow-sm h-8 text-xs w-full sm:w-auto">
                                <Plus className="h-3.5 w-3.5" />New Audience
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-105">
                            <DialogHeader>
                                <div className="flex items-center gap-3 mb-1">
                                    <div className="h-10 w-10 rounded-xl bg-linear-to-br from-[#25D366]/10 to-[#25D366]/10 flex items-center justify-center">
                                        <UserPlus className="h-5 w-5 text-[#25D366]" />
                                    </div>
                                    <div>
                                        <DialogTitle className="text-lg">Create New Audience</DialogTitle>
                                        <DialogDescription className="text-xs">
                                            Organize contacts into targeted groups
                                        </DialogDescription>
                                    </div>
                                </div>
                            </DialogHeader>
                            <form action={handleSubmit} className="space-y-4 mt-2">
                                <div className="space-y-2">
                                    <Label htmlFor="name" className="text-sm font-medium">
                                        Audience Name <span className="text-red-500">*</span>
                                    </Label>
                                    <Input
                                        id="name"
                                        name="name"
                                        placeholder="e.g., VIP Customers, Newsletter Subscribers"
                                        required
                                        disabled={isPending}
                                        className="h-9"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="description" className="text-sm font-medium">
                                        Description <span className="text-muted-foreground text-xs">(optional)</span>
                                    </Label>
                                    <Textarea
                                        id="description"
                                        name="description"
                                        placeholder="Describe this audience and its purpose..."
                                        disabled={isPending}
                                        rows={3}
                                        className="resize-none"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="is_group" className="text-sm font-medium">
                                        Group Audience
                                    </Label>
                                    <div className="flex items-center gap-2">
                                        <Toggle
                                            pressed={isGroup}
                                            onPressedChange={setIsGroup}
                                            disabled={isPending}
                                            className={`h-9 px-4 font-medium transition-all ${
                                                isGroup 
                                                    ? "bg-linear-to-r from-[#25D366] to-[#25D366] text-white hover:opacity-90 data-[state=on]:bg-linear-to-r data-[state=on]:from-[#25D366] data-[state=on]:to-[#25D366] data-[state=on]:text-white" 
                                                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                                            }`}
                                        >
                                            {isGroup ? "Yes" : "No"}
                                        </Toggle>
                                        <span className="text-xs text-muted-foreground">
                                            {isGroup ? "This is a group audience" : "This is a regular audience"}
                                        </span>
                                    </div>
                                    <input type="hidden" name="is_group" value={isGroup.toString()} />
                                </div>
                                <DialogFooter className="gap-2 pt-2">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setIsDialogOpen(false)}
                                        disabled={isPending}
                                        className="h-8"
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        type="submit"
                                        size="sm"
                                        disabled={isPending}
                                        className="gap-1.5 h-8 bg-linear-to-r from-[#25D366] to-[#25D366] hover:opacity-90"
                                    >
                                        {isPending ? (
                                            <>
                                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                Creating...
                                            </>
                                        ) : (
                                            <>
                                                <Sparkles className="h-3.5 w-3.5" />
                                                Create Audience
                                            </>
                                        )}
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>
                </div>
            </div>

            {/* Search & Filter Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                        type="text"
                        placeholder="Search audiences..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-9 h-9 bg-background border-border/60"
                    />
                    {searchQuery && (
                        <button
                            onClick={() => setSearchQuery("")}
                            className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground hover:text-foreground transition-colors"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    )}
                </div>
                <div className="text-xs text-muted-foreground whitespace-nowrap">
                    {filteredAudiences.length} of {audiences.length} shown
                </div>
            </div>

            {/* Content */}
            {audiences.length === 0 ? (
                <div className="bg-card rounded-xl border border-border/60 p-12">
                    <div className="flex flex-col items-center justify-center">
                        <div className="h-14 w-14 rounded-full bg-linear-to-br from-[#25D366]/10 to-[#25D366]/10 flex items-center justify-center mb-4">
                            <Users className="h-7 w-7 text-[#25D366]" />
                        </div>
                        <h3 className="text-base font-semibold text-foreground mb-1">No audiences yet</h3>
                        <p className="text-sm text-muted-foreground text-center mb-4 max-w-sm">
                            Create your first audience to organize contacts into targeted groups
                        </p>
                        <Button
                            size="sm"
                            className="gap-1.5 font-medium bg-linear-to-r from-[#25D366] to-[#25D366] hover:opacity-90 h-8 text-xs"
                            onClick={() => setIsDialogOpen(true)}
                        >
                            <UserPlus className="h-3.5 w-3.5" />Create Audience
                        </Button>
                    </div>
                </div>
            ) : filteredAudiences.length === 0 ? (
                <div className="bg-card rounded-xl border border-border/60 p-12">
                    <div className="flex flex-col items-center justify-center">
                        <div className="h-14 w-14 rounded-full bg-gray-100 flex items-center justify-center mb-4">
                            <Search className="h-7 w-7 text-gray-400" />
                        </div>
                        <h3 className="text-base font-semibold text-foreground mb-1">No results found</h3>
                        <p className="text-sm text-muted-foreground text-center mb-4">
                            No audiences match &quot;{searchQuery}&quot;
                        </p>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-8 text-xs"
                            onClick={() => setSearchQuery("")}
                        >
                            Clear search
                        </Button>
                    </div>
                </div>
            ) : (
                <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredAudiences.map((audience, index) => {
                        const colorScheme = cardColors[index % cardColors.length]
                        return (
                            <Link
                                key={audience.id}
                                href={`/whatsapp/audiences/${audience.id}`}
                                className="group block"
                            >
                                <div className="bg-card rounded-xl border border-border/60 overflow-hidden hover:shadow-lg hover:border-transparent transition-all duration-300">
                                    {/* Colored Top Bar */}
                                    <div className={`h-1.5 bg-linear-to-r ${colorScheme.bg}`} />

                                    <div className="p-4">
                                        {/* Header Row */}
                                        <div className="flex items-start justify-between mb-3">
                                            <div className={`h-10 w-10 rounded-xl ${colorScheme.light} border flex items-center justify-center group-hover:scale-110 transition-transform duration-300`}>
                                                <Users className={`h-5 w-5 ${colorScheme.text}`} />
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                {audience.is_default && (
                                                    <div className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-primary text-primary-foreground" title="Everyone on your WhatsApp. Fills in by itself.">
                                                        Default
                                                    </div>
                                                )}
                                                {audience.is_group && (
                                                    <div className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-linear-to-r from-[#25D366] to-[#25D366] text-white border border-[#25D366]/20">
                                                        Groups
                                                    </div>
                                                )}
                                                <div className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${colorScheme.light} border ${colorScheme.text}`}>
                                                    Audiences
                                                </div>
                                            </div>
                                        </div>

                                        {/* Title & Description */}
                                        <h3 className="text-sm font-semibold text-foreground mb-1 group-hover:text-primary transition-colors line-clamp-1">
                                            {audience.name}
                                        </h3>
                                        <p className="text-xs text-muted-foreground line-clamp-2 min-h-8">
                                            {audience.description || 'No description provided'}
                                        </p>

                                        {/* Footer */}
                                        <div className="flex items-center justify-between mt-4 pt-3 border-t border-border/40">
                                            <div className="flex items-center gap-3">
                                                <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                                    <Calendar className="h-3 w-3" />
                                                    <span>{new Date(audience.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                                                </div>
                                                <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                                    <Hash className="h-3 w-3" />
                                                    <span>{audience.id.slice(0, 6)}</span>
                                                </div>
                                            </div>
                                            <div className={`flex items-center gap-1 text-xs font-medium ${colorScheme.text} opacity-0 group-hover:opacity-100 transition-opacity`}>
                                                <span>Open</span>
                                                <ArrowRight className="h-3 w-3 group-hover:translate-x-0.5 transition-transform" />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </Link>
                        )
                    })}

                    {/* Add New Card */}
                    <button
                        onClick={() => setIsDialogOpen(true)}
                        className="group block text-left w-full"
                    >
                        <div className="h-full min-h-45 bg-linear-to-br from-gray-50 to-white rounded-xl border-2 border-dashed border-gray-200 hover:border-[#25D366]/40 hover:bg-linear-to-br hover:from-[#25D366]/5 hover:to-[#25D366]/5 p-4 flex flex-col items-center justify-center transition-all duration-300">
                            <div className="h-12 w-12 rounded-xl bg-card flex items-center justify-center mb-3 shadow-sm border border-border/60 group-hover:scale-110 group-hover:shadow-md transition-all duration-300">
                                <Plus className="h-5 w-5 text-[#25D366]" />
                            </div>
                            <span className="text-sm font-semibold text-[#25D366]">Create New Audience</span>
                            <span className="text-xs text-muted-foreground mt-0.5">Add contacts to target</span>
                        </div>
                    </button>
                </div>
            )}
        </div>
    )
}
