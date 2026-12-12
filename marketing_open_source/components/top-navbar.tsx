"use client"

import { ChevronRight, Settings, User, LogOut, Menu, Sun, Moon, Monitor } from "lucide-react"
import { usePathname } from "next/navigation"
import Link from "next/link"
import { useState, useRef, useEffect } from "react"
import { useTheme } from "next-themes"
import { useSidebar } from "./sidebar-provider"
import { logout } from "@/lib/auth.actions"

// Map routes to breadcrumb titles
const routeTitles: Record<string, string> = {
  "/": "Overview",
  "/whatsapp": "Overview",
  "/whatsapp/inbox": "Inbox",
  "/whatsapp/contact": "Contacts",
  "/whatsapp/campaigns": "Campaigns",
  "/whatsapp/connect": "Connect",
  "/whatsapp/audiences": "Audiences",
  "/whatsapp/groups": "Groups",
  "/whatsapp/templates": "Templates",
  "/whatsapp/automation": "Automation",
  "/whatsapp/webhook-automation": "Webhook Automation",
  "/whatsapp/settings": "Settings",
  "/whatsapp-api/settings": "API Settings",
  "/whatsapp-api/documentation": "Documentation",
  "/system-settings": "Settings",
  "/mcp": "MCP Servers",
  "/profile": "Profile",
  "/logs/whatsapp": "WhatsApp Logs",
  "/logs/ai": "AI Logs",
}

const sectionTitles: Record<string, string> = {
  "": "Home",
  "whatsapp": "WhatsApp",
  "whatsapp-api": "WhatsApp API",
  "system-settings": "System",
  "mcp": "Tools",
  "profile": "Account",
  "logs": "System Logs",
}

export function TopNavbar({ user }: { user?: any }) {
  const pathname = usePathname()
  const [isProfileOpen, setIsProfileOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const { toggle: toggleSidebar } = useSidebar()
  const { theme, setTheme } = useTheme()

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleLogout = async () => {
    await logout()
  }

  // Generate breadcrumbs from pathname
  const getBreadcrumbs = () => {
    // ids in the path (a ticket, an audience) are not part of a page's title
    const segments = pathname.split('/').filter(Boolean).filter((s) => !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/i.test(s))

    // Get section from first segment
    const section = segments[0] || ""
    const sectionTitle = sectionTitles[section] || "Home"

    // Get page title
    let pageTitle = routeTitles[pathname]
    if (!pageTitle) {
      // Try to get dynamic title (for routes like /whatsapp/campaigns/[id])
      const basePath = '/' + segments.slice(0, 2).join('/')
      pageTitle = routeTitles[basePath] || segments[segments.length - 1]?.replace(/-/g, ' ') || "Dashboard"
      // Capitalize first letter
      pageTitle = pageTitle.charAt(0).toUpperCase() + pageTitle.slice(1)
    }

    return { sectionTitle, pageTitle }
  }

  const { sectionTitle, pageTitle } = getBreadcrumbs()

  return (
    <header className="h-12 border-b border-border/60 bg-background sticky top-0 z-30 flex items-center justify-between px-3 sm:px-5">
      {/* Left side - Menu button + Breadcrumb */}
      <div className="flex items-center gap-3">
        {/* Mobile menu toggle */}
        <button
          onClick={toggleSidebar}
          className="h-8 w-8 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-all lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Breadcrumb */}
        <div className="flex items-center gap-1.5">
          <span className="text-[13px] font-medium text-muted-foreground hidden sm:inline">{sectionTitle}</span>
          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50 hidden sm:block" />
          <span className="text-[13px] font-semibold text-foreground">{pageTitle}</span>
        </div>

      </div>

      {/* Right side - Actions */}
      <div className="flex items-center gap-2">

        {/* System Settings Button */}
        {/* <Link
          href="/system-settings"
          className="h-8 w-8 rounded-md flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/5 transition-all duration-150"
          aria-label="System Settings"
        >
          <Settings className="h-4 w-4" />
        </Link> */}

        {/* Profile Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setIsProfileOpen(!isProfileOpen)}
            className="h-8 w-8 rounded-full bg-gradient-to-br from-[#25D366] to-[#25D366] flex items-center justify-center hover:ring-2 hover:ring-primary/20 transition-all duration-150"
            aria-label="Profile"
          >
            <span className="text-xs font-semibold text-white">{user?.full_name ? user.full_name.split(' ').map((n:string)=>n[0]).slice(0,2).join('') : (user?.email?.charAt(0) || 'U')}</span>
          </button>

          {/* Dropdown Menu */}
          {isProfileOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-popover rounded-lg shadow-lg border border-border overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-border">
                <p className="text-sm font-medium text-foreground">{user?.full_name || 'Unknown User'}</p>
                <p className="text-xs text-muted-foreground">{user?.email || 'unknown@example.com'}</p>
              </div>
              <div className="py-1">
                <Link
                  href="/profile"
                  className="flex items-center gap-3 px-4 py-2 text-sm text-foreground hover:bg-muted/50 transition-colors"
                  onClick={() => setIsProfileOpen(false)}
                >
                  <User className="h-4 w-4 text-muted-foreground" />
                  Profile Settings
                </Link>
                <Link
                  href="/system-settings"
                  className="flex items-center gap-3 px-4 py-2 text-sm text-foreground hover:bg-muted/50 transition-colors"
                  onClick={() => setIsProfileOpen(false)}
                >
                  <Settings className="h-4 w-4 text-muted-foreground" />
                  Company Settings
                </Link>
              </div>
              <div className="border-t border-border py-1">
                <p className="px-4 pt-2 pb-1 text-[11px] font-medium text-muted-foreground uppercase tracking-wide">Appearance</p>
                <div className="px-4 pb-2 flex items-center gap-1.5">
                    {([
                        { value: "light", label: "Light", Icon: Sun },
                        { value: "dark", label: "Dark", Icon: Moon },
                        { value: "system", label: "System", Icon: Monitor },
                    ] as const).map(({ value, label, Icon }) => (
                        <button
                            key={value}
                            type="button"
                            onClick={() => setTheme(value)}
                            aria-label={label}
                            title={label}
                            className={`flex-1 h-8 rounded-md flex items-center justify-center gap-1.5 text-xs transition-colors ${
                                theme === value ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                            }`}
                        >
                            <Icon className="h-3.5 w-3.5" />
                        </button>
                    ))}
                </div>
              </div>
              <div className="border-t border-border py-1">
                <button
                  onClick={handleLogout}
                  className="flex items-center gap-3 px-4 py-2 text-sm text-destructive hover:bg-destructive/10 transition-colors w-full"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
