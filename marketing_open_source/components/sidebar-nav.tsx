"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState, useCallback } from "react";
import {
  Users,
  FileText,
  LogOut,
  Settings,
  LayoutDashboard,
  Inbox,
  Link2,
  TrendingUp,
  MessagesSquare,
  Bot,
  MessageCircle,
  Code2,
  Sparkles,
  ClipboardList,
  Webhook,
  BrainCircuit,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { logout } from "@/lib/auth.actions";

type NavLink = { href: string; label: string; icon: LucideIcon };

interface SidebarNavProps {
  user: any;
  compact?: boolean;
}
const whatsappLinks: NavLink[] = [
  { href: "/whatsapp", label: "Overview", icon: LayoutDashboard },
  { href: "/whatsapp/inbox", label: "Inbox", icon: Inbox },
  { href: "/whatsapp/contact", label: "Contacts", icon: Users },
  { href: "/whatsapp/campaigns", label: "Campaigns", icon: TrendingUp },
  { href: "/whatsapp/connect", label: "Connect", icon: Link2 },
  { href: "/whatsapp/audiences", label: "Audiences", icon: Users },
  { href: "/whatsapp/groups", label: "Groups", icon: MessagesSquare },
  { href: "/whatsapp/templates", label: "Templates", icon: FileText },
  { href: "/whatsapp/automation", label: "Automation", icon: Bot },
  { href: "/whatsapp/webhook-automation", label: "Webhook Automation", icon: Webhook },
  { href: "/whatsapp/settings", label: "Settings", icon: Settings },
  { href: "/ai-settings", label: "AI", icon: BrainCircuit },
  { href: "/whatsapp-api/documentation", label: "API", icon: Code2 },
  { href: "/logs/whatsapp", label: "WhatsApp Logs", icon: MessageCircle },
  { href: "/logs/ai", label: "AI Logs", icon: ClipboardList },
  { href: "/mcp", label: "MCP Servers", icon: Sparkles },
];


export function SidebarNav({
  user,
  compact = false,
}: SidebarNavProps) {
  const pathname = usePathname();


  const [branding, setBranding] = useState<{
    logo_url?: string;
    company_name: string;
  }>({
    logo_url: "",
    company_name: "Marketing AI",
  });

  // Initialize branding from passed `user` (prefer user's company logo/name)
  useEffect(() => {
    setBranding({
      logo_url: user?.company_logo || "",
      company_name: user?.company_name || "Marketing AI",
    });
  }, [user]);


  const handleLogout = async () => {
    await logout();
  };

  const isActive = useCallback(
    (href: string) => {
      if (href === "/whatsapp-api/documentation") {
        return pathname.startsWith("/whatsapp-api");
      }
      if (href === "/whatsapp") return pathname === "/whatsapp";
      if (href === "/") return pathname === "/";
      return pathname === href || pathname.startsWith(href + "/");
    },
    [pathname],
  );


  return (
    <nav className={`sidebar-root ${compact ? "sidebar-root-compact" : ""}`}>
      {/* Logo */}
      <div className="sidebar-logo-area">
        <Link href="/" className="sidebar-logo-link">
          {compact ? (
            <span className="sidebar-compact-logo" aria-hidden="true">
              <Sparkles className="h-4 w-4" />
            </span>
          ) : branding.logo_url ? (
            <Image
              src={branding.logo_url}
              alt={`${branding.company_name} Logo`}
              width={120}
              height={36}
              // a logo with dark lettering would vanish on the dark sidebar: give it a light backing there
              className="object-contain dark:rounded-md dark:bg-white/90 dark:px-1.5 dark:py-0.5"
              priority
            />
          ) : (
            <span className="flex items-center gap-2">
              <Image
                src="/logo.svg"
                alt={`${branding.company_name} logo`}
                width={32}
                height={32}
                className="object-contain"
                priority
              />
              <span className="text-sm font-bold text-foreground">{branding.company_name}</span>
            </span>
          )}
        </Link>
      </div>

      {/* Navigation */}
      <div className="sidebar-nav-scroll">
        <div className="sidebar-nav-sections sidebar-links-inner">
          {whatsappLinks.map((link) => {
            const active = isActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`sidebar-link ${active ? "sidebar-link-active" : ""}`}
                title={compact ? link.label : undefined}
                aria-label={compact ? link.label : undefined}
                aria-current={active ? "page" : undefined}
                style={active ? ({ "--link-accent": "#25D366" } as React.CSSProperties) : undefined}
              >
                {active && <span className="sidebar-link-indicator" style={{ backgroundColor: "#25D366" }} />}
                <link.icon className="sidebar-link-icon" style={active ? { color: "#25D366" } : undefined} />
                <span className="sidebar-link-label">{link.label}</span>
              </Link>
            );
          })}
        </div>

      </div>

      {/* User Section */}
      <div className="sidebar-user-area">
        <div className="sidebar-user-card">
          <div className="sidebar-user-avatar">
            <span>{user?.full_name ? user.full_name.charAt(0) : "U"}</span>
          </div>
          <div className="sidebar-user-info">
            <p className="sidebar-user-name">
              {user?.full_name || "Unknown User"}
            </p>
            <p className="sidebar-user-email">
              {user?.email || "unknown@example.com"}
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="sidebar-logout-btn"
            aria-label="Log out"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </nav>
  );
}
