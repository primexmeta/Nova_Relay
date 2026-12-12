"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SidebarNav } from "@/components/sidebar-nav";
import { TopNavbar } from "@/components/top-navbar";

type DashboardShellProps = {
  children: React.ReactNode;
  user: any;
  enabledSections?: Record<string, boolean> | null;
};

export function DashboardShell({
  children,
  user,
  enabledSections,
}: DashboardShellProps) {
  const pathname = usePathname();
  const [forceExpanded, setForceExpanded] = useState(false);
  const isInboxxRoute =
    pathname === "/email/inboxx" || pathname.startsWith("/email/inboxx/");
  const isCompact = isInboxxRoute && !forceExpanded;

  useEffect(() => {
    if (!isInboxxRoute) {
      setForceExpanded(false);
    }
  }, [isInboxxRoute]);

  function handleToggleCompact() {
    if (!isInboxxRoute) return;
    setForceExpanded((prev) => !prev);
  }

  return (
    <div className="flex min-h-screen bg-secondary">
      <aside
        className={`fixed left-0 top-0 z-40 h-screen hidden lg:block shadow-sm transition-[width] duration-200 ${isCompact ? "w-16" : "w-56"}`}
      >
        <SidebarNav
          user={user}
          enabledSections={enabledSections}
          compact={isCompact}
        />
      </aside>

      <div
        className={`flex-1 flex flex-col min-h-screen w-full transition-[padding] duration-200 ${isCompact ? "lg:pl-16" : "lg:pl-56"}`}
      >
        <TopNavbar
          user={user}
          canToggleCompact={isInboxxRoute}
          isCompact={isCompact}
          onCompactToggle={handleToggleCompact}
        />

        <main className="flex-1 p-3 sm:p-5">
          <div className={isCompact ? "w-full" : "max-w-[1400px] mx-auto w-full"}>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}