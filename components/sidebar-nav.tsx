"use client"

import Link from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import {
    Users,
    Mail,
    FileText,
    LogOut,
    Settings,
    LayoutDashboard,
    Inbox,
    Upload,
    Link2,
    TrendingUp,
    ChevronRight,
    MessagesSquare
} from "lucide-react"

const emailLinks = [
    { href: "/", label: "Contacts", icon: Users },
    { href: "/campaigns", label: "Campaigns", icon: Mail },
    { href: "/templates", label: "Templates", icon: FileText },
    { href: "/audience", label: "Audience", icon: Upload },
    { href: "/inbox", label: "Inbox", icon: Inbox },
    { href: "/settings", label: "Settings", icon: Settings },
]

const whatsappLinks = [
    { href: "/whatsapp", label: "Overview", icon: LayoutDashboard },
    { href: "/whatsapp/campaigns", label: "Campaigns", icon: TrendingUp },
    { href: "/whatsapp/connect", label: "Connect", icon: Link2 },
    { href: "/whatsapp/audiences", label: "Audiences", icon: Users },
    { href: "/whatsapp/groups", label: "Groups", icon: MessagesSquare },
    { href: "/whatsapp/templates", label: "Templates", icon: FileText },
    { href: "/whatsapp/settings", label: "Settings", icon: Settings },
]

const whatsappApiLinks = [
    { href: "/whatsapp-api/documentation", label: "API Docs", icon: FileText },
    { href: "/whatsapp-api/settings", label: "API Settings", icon: Settings },
]

export function SidebarNav() {
    const pathname = usePathname()
    const [branding, setBranding] = useState<{
        logo_url?: string;
        company_name: string;
    }>({
        logo_url: '',
        company_name: 'Marketing AI'
    })

    // Fetch branding settings on mount
    useEffect(() => {
        const fetchBranding = async () => {
            try {
                const response = await fetch('/api/system-settings')
                if (response.ok) {
                    const data = await response.json()
                    setBranding({
                        logo_url: data.logo_url,
                        company_name: data.company_name || 'Marketing AI'
                    })
                }
            } catch (error) {
                console.error('Failed to fetch branding:', error)
            }
        }
        fetchBranding()
    }, [])

    const handleLogout = async () => {
        window.location.href = '/login'
    }

    const isActive = (href: string) => {
        if (href === "/whatsapp") return pathname === "/whatsapp"
        if (href === "/") return pathname === "/"
        return pathname === href || pathname.startsWith(href + "/")
    }

    return (
        <nav className="flex flex-col h-screen w-full border-r border-border/60 bg-white">
            {/* Logo - Compact */}
            <div className="h-14 flex items-center px-4 border-b border-border/60">
                <Link href="/" className="flex items-center">
                    {branding.logo_url ? (
                        <Image
                            src={branding.logo_url}
                            alt={`${branding.company_name} Logo`}
                            width={120}
                            height={36}
                            className="object-contain"
                            priority
                        />
                    ) : (
                        <Image
                            src="/logo.svg"
                            alt={`${branding.company_name} Logo`}
                            width={120}
                            height={36}
                            className="object-contain"
                            priority
                        />
                    )}
                </Link>
            </div>

            {/* Navigation - Compact spacing */}
            <div className="flex-1 overflow-y-auto py-3 px-2 space-y-4">
                {/* Email Section */}
                <div className="space-y-0.5">
                    <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                        Email
                    </p>
                    {emailLinks.map((link) => (
                        <Link
                            key={link.href}
                            href={link.href}
                            className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-all duration-150 ${isActive(link.href)
                                ? "bg-primary/10 text-primary"
                                : "text-foreground/65 hover:text-foreground hover:bg-gray-50"
                                }`}
                        >
                            <link.icon className={`h-4 w-4 ${isActive(link.href) ? 'text-primary' : 'text-foreground/50'}`} />
                            {link.label}
                            {isActive(link.href) && <ChevronRight className="h-3 w-3 ml-auto text-primary/60" />}
                        </Link>
                    ))}
                </div>

                {/* WhatsApp Section */}
                <div className="space-y-0.5">
                    <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                        WhatsApp
                    </p>
                    {whatsappLinks.map((link) => (
                        <Link
                            key={link.href}
                            href={link.href}
                            className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-all duration-150 ${isActive(link.href)
                                ? "bg-primary/10 text-primary"
                                : "text-foreground/65 hover:text-foreground hover:bg-gray-50"
                                }`}
                        >
                            <link.icon className={`h-4 w-4 ${isActive(link.href) ? 'text-primary' : 'text-foreground/50'}`} />
                            {link.label}
                            {isActive(link.href) && <ChevronRight className="h-3 w-3 ml-auto text-primary/60" />}
                        </Link>
                    ))}
                </div>

                {/* WhatsApp API Section */}
                <div className="space-y-0.5">
                    <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                        API
                    </p>
                    {whatsappApiLinks.map((link) => (
                        <Link
                            key={link.href}
                            href={link.href}
                            className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-all duration-150 ${isActive(link.href)
                                ? "bg-primary/10 text-primary"
                                : "text-foreground/65 hover:text-foreground hover:bg-gray-50"
                                }`}
                        >
                            <link.icon className={`h-4 w-4 ${isActive(link.href) ? 'text-primary' : 'text-foreground/50'}`} />
                            {link.label}
                            {isActive(link.href) && <ChevronRight className="h-3 w-3 ml-auto text-primary/60" />}
                        </Link>
                    ))}
                </div>
            </div>

            {/* User Section - Compact */}
            <div className="p-3 border-t border-border/60">
                <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-gray-50 transition-colors">
                    <div className="h-8 w-8 rounded-full bg-gradient-to-br from-primary to-[#5866D2] flex items-center justify-center">
                        <span className="text-xs font-semibold text-white">AK</span>
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-medium text-foreground truncate">Aman Kumar</p>
                        <p className="text-[11px] text-muted-foreground truncate">aman@primexmeta.com</p>
                    </div>
                    <button
                        onClick={handleLogout}
                        className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-gray-100 transition-all duration-150"
                        aria-label="Log out"
                    >
                        <LogOut className="h-3.5 w-3.5" />
                    </button>
                </div>
            </div>
        </nav>
    )
}
