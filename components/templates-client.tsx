"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import Link from "next/link"
import {
    FileText,
    Plus,
    ArrowRight,
    FilePlus,
    Search,
    X,
    Calendar,
    Image as ImageIcon,
    Video,
    File,
    MessageSquare,
    BarChart3,
    CalendarDays,
    MapPin,
    Contact
} from "lucide-react"
import { TEMPLATE_TYPE_LABELS, isTemplateType, templateSummary, type TemplateType } from "@/lib/templates/message-types"

const TYPE_ICONS: Record<TemplateType, typeof MessageSquare> = {
    text: MessageSquare,
    poll: BarChart3,
    event: CalendarDays,
    location: MapPin,
    contact: Contact,
}

type Template = {
    id: string
    name: string
    description: string | null
    message_body: string
    media_url: string | null
    media_type?: string | null
    message_type?: string | null
    payload?: unknown
    status: string
    created_at: string
}

const getStatusStyle = (status: string) => {
    switch (status) {
        case 'approved':
            return { bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-700', dot: 'bg-emerald-500' }
        case 'pending_approval':
            return { bg: 'bg-amber-50 border-amber-200', text: 'text-amber-700', dot: 'bg-amber-500' }
        case 'rejected':
            return { bg: 'bg-red-50 border-red-200', text: 'text-red-700', dot: 'bg-red-500' }
        default:
            return { bg: 'bg-gray-50 border-gray-200', text: 'text-gray-700', dot: 'bg-gray-400' }
    }
}

// Color palette for cards
const cardColors = [
    { bg: 'from-teal-500 to-teal-600', light: 'bg-teal-50 border-teal-100', text: 'text-teal-600' },
    { bg: 'from-pink-500 to-rose-500', light: 'bg-pink-50 border-pink-100', text: 'text-pink-600' },
    { bg: 'from-blue-500 to-emerald-500', light: 'bg-blue-50 border-blue-100', text: 'text-blue-600' },
    { bg: 'from-cyan-500 to-teal-500', light: 'bg-cyan-50 border-cyan-100', text: 'text-cyan-600' },
    { bg: 'from-orange-500 to-amber-500', light: 'bg-orange-50 border-orange-100', text: 'text-orange-600' },
    { bg: 'from-emerald-500 to-green-500', light: 'bg-emerald-50 border-emerald-100', text: 'text-emerald-600' },
]

const getMediaIcon = (mediaType: string | null | undefined) => {
    if (!mediaType) return null
    if (mediaType.startsWith('image')) return ImageIcon
    if (mediaType.startsWith('video')) return Video
    return File
}

export function TemplatesClient({ templates: initialTemplates }: { templates: Template[] }) {
    const [templates] = useState(initialTemplates)
    const [searchQuery, setSearchQuery] = useState("")

    // Filter templates based on search
    const filteredTemplates = templates.filter(template =>
        template.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (template.description?.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (template.message_body?.toLowerCase().includes(searchQuery.toLowerCase()))
    )

    // Count by status
    const approvedCount = templates.filter(t => t.status === 'approved').length
    const pendingCount = templates.filter(t => t.status === 'pending_approval').length

    return (
        <div className="w-full space-y-5">
            {/* Compact Hero Header */}
            <div className="relative overflow-hidden rounded-xl nova-hero p-4">
                <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Crect x='15' y='15' width='30' height='30' rx='4' stroke='rgba(255,255,255,0.1)' fill='none'/%3E%3C/svg%3E\")" }}></div>
                <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
                            <FileText className="h-5 w-5 text-white" />
                        </div>
                        <div>
                            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">{templates.length} Templates</h1>
                            <p className="text-white/80 text-sm">Message templates</p>
                        </div>
                    </div>
                    <Link href="/whatsapp/templates/new">
                        <Button size="sm" className="gap-1.5 font-medium bg-white text-[#25D366] hover:bg-white/90 shadow-sm h-8 text-xs w-full sm:w-auto">
                            <Plus className="h-3.5 w-3.5" />New Template
                        </Button>
                    </Link>
                </div>
            </div>

            {/* Stats & Search Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 rounded-lg border border-emerald-100">
                        <div className="h-2 w-2 rounded-full bg-emerald-500"></div>
                        <span className="text-xs font-medium text-emerald-700">{approvedCount} Approved</span>
                    </div>
                    <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 rounded-lg border border-amber-100">
                        <div className="h-2 w-2 rounded-full bg-amber-500"></div>
                        <span className="text-xs font-medium text-amber-700">{pendingCount} Pending</span>
                    </div>
                </div>
                <div className="flex-1"></div>
                {/* Search */}
                <div className="relative w-full sm:w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                        type="text"
                        placeholder="Search templates..."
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
            </div>

            {/* Content */}
            {templates.length === 0 ? (
                <div className="bg-card rounded-xl border border-border/60 p-12">
                    <div className="flex flex-col items-center justify-center">
                        <div className="h-14 w-14 rounded-full bg-gradient-to-br from-[#25D366]/10 to-[#4395F9]/10 flex items-center justify-center mb-4">
                            <FileText className="h-7 w-7 text-[#25D366]" />
                        </div>
                        <h3 className="text-base font-semibold text-foreground mb-1">No templates yet</h3>
                        <p className="text-sm text-muted-foreground text-center mb-4 max-w-sm">
                            Create your first message template for WhatsApp campaigns
                        </p>
                        <Link href="/whatsapp/templates/new">
                            <Button size="sm" className="gap-1.5 font-medium bg-gradient-to-r from-[#25D366] to-[#4395F9] hover:opacity-90 h-8 text-xs">
                                <FilePlus className="h-3.5 w-3.5" />Create Template
                            </Button>
                        </Link>
                    </div>
                </div>
            ) : filteredTemplates.length === 0 ? (
                <div className="bg-card rounded-xl border border-border/60 p-12">
                    <div className="flex flex-col items-center justify-center">
                        <div className="h-14 w-14 rounded-full bg-gray-100 flex items-center justify-center mb-4">
                            <Search className="h-7 w-7 text-gray-400" />
                        </div>
                        <h3 className="text-base font-semibold text-foreground mb-1">No results found</h3>
                        <p className="text-sm text-muted-foreground text-center mb-4">
                            No templates match &quot;{searchQuery}&quot;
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
                    {filteredTemplates.map((template, index) => {
                        const colorScheme = cardColors[index % cardColors.length]
                        const statusStyle = getStatusStyle(template.status || 'draft')
                        const MediaIcon = getMediaIcon(template.media_type)
                        const type: TemplateType = isTemplateType(template.message_type) ? template.message_type : 'text'
                        const TypeIcon = TYPE_ICONS[type]
                        const rawPreview = type === 'text' ? template.message_body : templateSummary(type, template.payload, template.message_body)
                        const messagePreview = rawPreview
                            ? rawPreview.slice(0, 60) + (rawPreview.length > 60 ? '...' : '')
                            : 'No message content'

                        return (
                            <Link
                                key={template.id}
                                href={`/whatsapp/templates/${template.id}`}
                                className="group block"
                            >
                                <div className="bg-card rounded-xl border border-border/60 overflow-hidden hover:shadow-lg hover:border-transparent transition-all duration-300 h-full">
                                    {/* Colored Top Bar */}
                                    <div className={`h-1.5 bg-gradient-to-r ${colorScheme.bg}`} />

                                    <div className="p-4">
                                        {/* Header Row */}
                                        <div className="flex items-start justify-between mb-3">
                                            <div className={`h-10 w-10 rounded-xl ${colorScheme.light} border flex items-center justify-center group-hover:scale-110 transition-transform duration-300`}>
                                                <TypeIcon className={`h-5 w-5 ${colorScheme.text}`} />
                                            </div>
                                            <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium border ${statusStyle.bg} ${statusStyle.text}`}>
                                                <div className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`}></div>
                                                {(template.status || 'draft').replace('_', ' ')}
                                            </div>
                                        </div>

                                        {/* Title */}
                                        <h3 className="text-sm font-semibold text-foreground mb-1 group-hover:text-[#25D366] transition-colors line-clamp-1">
                                            {template.name}
                                        </h3>

                                        {/* Message Preview */}
                                        <div className="bg-gray-50/80 rounded-lg p-2.5 mb-3 min-h-[60px]">
                                            <p className="text-xs text-muted-foreground line-clamp-2" suppressHydrationWarning>
                                                {type !== 'text' && <span className="font-medium text-foreground">{TEMPLATE_TYPE_LABELS[type]}: </span>}
                                                {messagePreview}
                                            </p>
                                        </div>

                                        {/* Media indicator */}
                                        {template.media_url && MediaIcon && (
                                            <div className="flex items-center gap-1.5 mb-3">
                                                <div className={`flex items-center gap-1 px-2 py-1 rounded-md ${colorScheme.light} border`}>
                                                    <MediaIcon className={`h-3 w-3 ${colorScheme.text}`} />
                                                    <span className={`text-[10px] font-medium ${colorScheme.text}`}>Has Media</span>
                                                </div>
                                            </div>
                                        )}

                                        {/* Footer */}
                                        <div className="flex items-center justify-between pt-3 border-t border-border/40">
                                            <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                                <Calendar className="h-3 w-3" />
                                                <span>{new Date(template.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                                            </div>
                                            <div className={`flex items-center gap-1 text-xs font-medium ${colorScheme.text} opacity-0 group-hover:opacity-100 transition-opacity`}>
                                                <span>Edit</span>
                                                <ArrowRight className="h-3 w-3 group-hover:translate-x-0.5 transition-transform" />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </Link>
                        )
                    })}

                    {/* Add New Card */}
                    <Link href="/whatsapp/templates/new" className="group block">
                        <div className="h-full min-h-[220px] bg-gradient-to-br from-gray-50 to-white rounded-xl border-2 border-dashed border-gray-200 hover:border-[#25D366]/40 hover:bg-gradient-to-br hover:from-[#25D366]/5 hover:to-[#4395F9]/5 p-4 flex flex-col items-center justify-center transition-all duration-300">
                            <div className="h-12 w-12 rounded-xl bg-card flex items-center justify-center mb-3 shadow-sm border border-border/60 group-hover:scale-110 group-hover:shadow-md transition-all duration-300">
                                <Plus className="h-5 w-5 text-[#25D366]" />
                            </div>
                            <span className="text-sm font-semibold text-[#25D366]">Create New Template</span>
                            <span className="text-xs text-muted-foreground mt-0.5 text-center">Design a message for campaigns</span>
                        </div>
                    </Link>
                </div>
            )}
        </div>
    )
}
