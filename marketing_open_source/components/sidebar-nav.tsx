"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState, useRef, useCallback } from "react";
import {
  Users,
  FileText,
  LogOut,
  Settings,
  LayoutDashboard,
  Inbox,
  Link2,
  TrendingUp,
  ChevronDown,
  MessagesSquare,
  Bot,
  MessageCircle,
  Code2,
  Sparkles,
  ClipboardList,
  Webhook,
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
];

const toolsLinks: NavLink[] = [
  { href: "/mcp", label: "MCP Servers", icon: Sparkles },
];

const systemLogLinks: NavLink[] = [
  { href: "/logs/whatsapp", label: "WhatsApp Logs", icon: MessageCircle },
  { href: "/logs/ai", label: "AI Logs", icon: Bot },
];

const whatsappApiLinks: NavLink[] = [
  { href: "/whatsapp-api/documentation", label: "WhatsApp", icon: FileText },
];

// Section config with icons and accent colors
const sections = [
  {
    key: "whatsapp",
    title: "WhatsApp",
    icon: MessageCircle,
    links: whatsappLinks,
    accent: "#25D366",
    pathPrefix: ["/whatsapp"],
  },
  {
    key: "api",
    title: "API",
    icon: Code2,
    links: whatsappApiLinks,
    accent: "#F59E0B",
    pathPrefix: ["/whatsapp-api"],
  },
];

// Detect which section should be open based on the current URL
function detectSectionFromPath(pathname: string): string {
  // Check specific sections first (longer prefixes first)
  if (pathname.startsWith("/whatsapp-api")) return "api";
  if (pathname.startsWith("/whatsapp")) return "whatsapp";
  if (pathname.startsWith("/logs")) return "logs";
  // Default to WhatsApp for root-level pages
  return "whatsapp";
}

// Animated collapsible section (extracted outside to avoid re-creating on every render)
function NavSection({
  sectionKey,
  title,
  icon: SectionIcon,
  links,
  accent,
  isExpanded,
  onToggle,
  isActive,
  compact,
}: {
  sectionKey: string;
  title: string;
  icon: React.ComponentType<{
    className?: string;
    style?: React.CSSProperties;
  }>;
  links: NavLink[];
  accent: string;
  isExpanded: boolean;
  onToggle: (key: string) => void;
  isActive: (href: string) => boolean;
  compact?: boolean;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [contentHeight, setContentHeight] = useState(0);

  useEffect(() => {
    if (contentRef.current) {
      setContentHeight(contentRef.current.scrollHeight);
    }
  }, [isExpanded, links]);

  // Count active links in this section
  const hasActiveLink = links.some((link) => isActive(link.href));
  const isSectionActive = compact ? hasActiveLink : isExpanded;

  return (
    <div className="sidebar-section">
      {/* Section Header */}
      {compact ? (
        <Link
          href={links[0]?.href ?? "/"}
          className={`sidebar-section-btn ${isExpanded ? "sidebar-section-btn-expanded" : ""}`}
          title={title}
          aria-label={title}
          style={
            {
              "--section-accent": accent,
            } as React.CSSProperties
          }
        >
          <span className="sidebar-section-btn-left">
            <span
              className="sidebar-section-icon"
              style={{
                backgroundColor: isSectionActive
                  ? `${accent}18`
                  : "transparent",
                color: isSectionActive ? accent : "var(--muted-fg)",
              }}
            >
              <SectionIcon className="h-3.5 w-3.5" />
            </span>
            <span
              className="sidebar-section-title"
              style={{
                color: isSectionActive ? "var(--fg)" : "var(--muted-fg)",
              }}
            >
              {title}
            </span>
          </span>

          <span className="sidebar-section-btn-right">
            {!isExpanded && hasActiveLink && (
              <span
                className="sidebar-active-dot"
                style={{ backgroundColor: accent }}
              />
            )}
            <ChevronDown
              className="sidebar-chevron"
              style={{
                transform: isExpanded ? "rotate(0deg)" : "rotate(-90deg)",
                color: isExpanded ? accent : "var(--muted-fg-light)",
              }}
            />
          </span>
        </Link>
      ) : (
        <button
          onClick={() => onToggle(sectionKey)}
          className={`sidebar-section-btn ${isExpanded ? "sidebar-section-btn-expanded" : ""}`}
          style={
            {
              "--section-accent": accent,
            } as React.CSSProperties
          }
        >
          <span className="sidebar-section-btn-left">
            <span
              className="sidebar-section-icon"
              style={{
                backgroundColor: isSectionActive
                  ? `${accent}18`
                  : "transparent",
                color: isSectionActive ? accent : "var(--muted-fg)",
              }}
            >
              <SectionIcon className="h-3.5 w-3.5" />
            </span>
            <span
              className="sidebar-section-title"
              style={{
                color: isSectionActive ? "var(--fg)" : "var(--muted-fg)",
              }}
            >
              {title}
            </span>
          </span>

          <span className="sidebar-section-btn-right">
            {!isExpanded && hasActiveLink && (
              <span
                className="sidebar-active-dot"
                style={{ backgroundColor: accent }}
              />
            )}
            <ChevronDown
              className="sidebar-chevron"
              style={{
                transform: isExpanded ? "rotate(0deg)" : "rotate(-90deg)",
                color: isExpanded ? accent : "var(--muted-fg-light)",
              }}
            />
          </span>
        </button>
      )}

      {/* Collapsible Links */}
      <div
        className="sidebar-links-wrapper"
        style={{
          height: compact ? 0 : isExpanded ? contentHeight : 0,
          opacity: compact ? 0 : isExpanded ? 1 : 0,
        }}
      >
        <div ref={contentRef} className="sidebar-links-inner">
          {links.map((link) => {
            const active = isActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`sidebar-link ${active ? "sidebar-link-active" : ""}`}
                style={
                  active
                    ? ({
                        "--link-accent": accent,
                      } as React.CSSProperties)
                    : undefined
                }
              >
                {active && (
                  <span
                    className="sidebar-link-indicator"
                    style={{ backgroundColor: accent }}
                  />
                )}
                <link.icon
                  className="sidebar-link-icon"
                  style={active ? { color: accent } : undefined}
                />
                <span className="sidebar-link-label">{link.label}</span>
                {active && (
                  <span
                    className="sidebar-link-dot"
                    style={{ backgroundColor: accent }}
                  />
                )}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function SidebarNav({
  user,
  compact = false,
}: SidebarNavProps) {
  const pathname = usePathname();

  // Auto-detect section from URL, default to "whatsapp" for consistent initial render (SSR safe)
  const [openSection, setOpenSection] = useState("whatsapp");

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

  // Update open section when URL changes
  useEffect(() => {
    const detected = detectSectionFromPath(pathname);
    setOpenSection(detected);
  }, [pathname]);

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

  // Toggle section — always keep one open (switch, don't close)
  const toggleSection = useCallback((key: string) => {
    setOpenSection(key);
  }, []);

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
        <div className="sidebar-nav-sections">
          {sections.map((section) => (
            <NavSection
              key={section.key}
              sectionKey={section.key}
              title={section.title}
              icon={section.icon}
              links={section.links}
              accent={section.accent}
              isExpanded={!compact && openSection === section.key}
              onToggle={toggleSection}
              isActive={isActive}
              compact={compact}
            />
          ))}
        </div>

        {/* Tools Quick Access */}
        <div className="sidebar-tools-section">
          <NavSection
            sectionKey="logs"
            title="System Logs"
            icon={ClipboardList}
            links={systemLogLinks}
            accent="#64748B"
            isExpanded={!compact && openSection === "logs"}
            onToggle={toggleSection}
            isActive={isActive}
            compact={compact}
          />
        </div>

        {/* Tools Quick Access */}
        <div className="sidebar-tools-section">
          {/* <span className="sidebar-tools-label">Tools</span> */}
          {toolsLinks.map((link) => {
            const active = isActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`sidebar-link ${active ? "sidebar-link-active" : ""}`}
                title={compact ? link.label : undefined}
                aria-label={compact ? link.label : undefined}
                style={
                  active
                    ? ({ "--link-accent": "#1BA4E5" } as React.CSSProperties)
                    : undefined
                }
              >
                {active && (
                  <span
                    className="sidebar-link-indicator"
                    style={{ backgroundColor: "#1BA4E5" }}
                  />
                )}
                <link.icon
                  className="sidebar-link-icon"
                  style={active ? { color: "#1BA4E5" } : undefined}
                />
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
