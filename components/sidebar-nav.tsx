"use client";

import Link from "next/link";
import Image from "next/image";
import { NOVA_LABEL, NOVA_URL } from "@/lib/brand";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowUpRight,
  Users,
  UsersRound,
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
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { SignOutDialog } from "@/components/sign-out-dialog";
import { applySidebarCollapsed, readSidebarCollapsed } from "@/lib/ui/appearance";

/** The signed-in owner, as the dashboard chrome shows it. */
export type ShellUser = {
  full_name?: string | null;
  email?: string | null;
  company_logo?: string | null;
  company_name?: string | null;
} | null;

type NavLink = { href: string; label: string; icon: LucideIcon };

interface SidebarNavProps {
  user: ShellUser;
  compact?: boolean;
  /** the phone drawer: always full width, no collapse button */
  mobile?: boolean;
}
type NavGroup = { label: string | null; links: NavLink[]; bottom?: boolean };

// Everyday work first, then setup; logs and the developer tools sit at the bottom.
const navGroups: NavGroup[] = [
  {
    label: null,
    links: [
      { href: "/whatsapp", label: "Overview", icon: LayoutDashboard },
      { href: "/whatsapp/inbox", label: "Inbox", icon: Inbox },
    ],
  },
  {
    label: "People",
    links: [
      { href: "/whatsapp/contact", label: "Contacts", icon: Users },
      { href: "/whatsapp/audiences", label: "Audiences", icon: UsersRound },
      { href: "/whatsapp/groups", label: "Groups", icon: MessagesSquare },
    ],
  },
  {
    label: "Marketing",
    links: [
      { href: "/whatsapp/campaigns", label: "Campaigns", icon: TrendingUp },
      { href: "/whatsapp/templates", label: "Templates", icon: FileText },
    ],
  },
  {
    label: "Automate",
    links: [
      { href: "/ai-settings", label: "AI", icon: BrainCircuit },
      { href: "/whatsapp/automation", label: "Automation", icon: Bot },
      { href: "/whatsapp/webhook-automation", label: "Webhook Automation", icon: Webhook },
    ],
  },
  {
    label: "Setup",
    links: [
      { href: "/whatsapp/connect", label: "Connect", icon: Link2 },
      { href: "/whatsapp/settings", label: "Settings", icon: Settings },
    ],
  },
  {
    label: "Logs",
    bottom: true,
    links: [
      { href: "/logs/whatsapp", label: "WhatsApp Logs", icon: MessageCircle },
      { href: "/logs/ai", label: "AI Logs", icon: ClipboardList },
    ],
  },
  {
    label: "Developers",
    bottom: true,
    links: [
      { href: "/mcp", label: "MCP", icon: Sparkles },
      { href: "/whatsapp-api/documentation", label: "API", icon: Code2 },
    ],
  },
];


export function SidebarNav({
  user,
  compact = false,
  mobile = false,
}: SidebarNavProps) {
  const pathname = usePathname();
  // the desktop sidebar can shrink to icons; the choice is saved in this browser
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved choice is only readable in the browser
    if (!mobile) setCollapsed(readSidebarCollapsed());
  }, [mobile]);
  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    applySidebarCollapsed(next);
  };
  const iconsOnly = compact || (collapsed && !mobile);


  // the owner's company logo and name, or the app's own
  const branding = {
    logo_url: user?.company_logo || "",
    company_name: user?.company_name || "Nova Relay",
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
    <nav className={`sidebar-root ${compact ? "sidebar-root-compact" : ""} ${mobile ? "sidebar-root-mobile" : ""}`}>
      {/* Logo */}
      <div className="sidebar-logo-area">
        <Link href="/" className="sidebar-logo-link" aria-label={branding.company_name}>
          {/* icons-only sidebar: the mark alone (CSS shows one of the two) */}
          <span className="sidebar-compact-logo" aria-hidden="true">
            <Image src="/logo.svg" alt="" width={24} height={24} className="object-contain" />
          </span>
          <span className="sidebar-full-logo">
          {branding.logo_url ? (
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
          </span>
        </Link>
      </div>

      {/* Navigation */}
      <div className="sidebar-nav-scroll">
        <div className="sidebar-nav-sections">
          {navGroups.map((group, i) => (
            <div
              key={group.label ?? "main"}
              className={`sidebar-group ${group.bottom && !navGroups[i - 1]?.bottom ? "sidebar-group-bottom" : ""} ${i > 0 ? "sidebar-group-divided" : ""}`}
              role="group"
              aria-label={group.label ?? "Main"}
            >
              {group.label && <div className="sidebar-group-label">{group.label}</div>}
              <div className="sidebar-links-inner">
                {group.links.map((link) => {
                  const active = isActive(link.href);
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      className={`sidebar-link ${active ? "sidebar-link-active" : ""}`}
                      title={iconsOnly ? link.label : undefined}
                      aria-label={iconsOnly ? link.label : undefined}
                      aria-current={active ? "page" : undefined}
                    >
                      {active && <span className="sidebar-link-indicator" />}
                      <link.icon className="sidebar-link-icon" />
                      <span className="sidebar-link-label">{link.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

      </div>

      {/* User Section */}
      <div className="sidebar-user-area">
        <a
          href={NOVA_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="sidebar-collapse-btn sidebar-nova-link"
          title={NOVA_LABEL}
          aria-label={`${NOVA_LABEL} (opens in a new tab)`}
        >
          <Image src="/logo.svg" alt="" width={16} height={16} className="h-4 w-4" />
          <span className="sidebar-collapse-label">{NOVA_LABEL}</span>
          <ArrowUpRight className="sidebar-collapse-label ml-auto h-3.5 w-3.5" />
        </a>
        {!mobile && !compact && (
          <button
            type="button"
            onClick={toggleCollapsed}
            className="sidebar-collapse-btn"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            <span className="sidebar-collapse-label">Collapse</span>
          </button>
        )}
        <div className="sidebar-user-card">
          {/* name and photo open Profile */}
          <Link href="/profile" className="sidebar-user-link" title={iconsOnly ? `Profile: ${user?.email ?? ""}` : "Open your profile"}
            aria-current={pathname === "/profile" ? "page" : undefined}>
            <div className="sidebar-user-avatar">
              <span>{(user?.full_name || user?.email || "U").charAt(0).toUpperCase()}</span>
            </div>
            <div className="sidebar-user-info">
              <p className="sidebar-user-name">
                {user?.full_name || user?.email?.split("@")[0] || "Owner"}
              </p>
              <p className="sidebar-user-email">
                {user?.email || ""}
              </p>
            </div>
          </Link>
          <SignOutDialog>
            <button type="button" className="sidebar-logout-btn" aria-label="Sign out" title="Sign out">
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </SignOutDialog>
        </div>
      </div>
    </nav>
  );
}
