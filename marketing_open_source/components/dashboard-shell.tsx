"use client";

import { SidebarNav, type ShellUser } from "@/components/sidebar-nav";
import { TopNavbar } from "@/components/top-navbar";

type DashboardShellProps = {
  children: React.ReactNode;
  user: ShellUser;
};

export function DashboardShell({ children, user }: DashboardShellProps) {
  return (
    <div className="flex min-h-screen bg-secondary">
      <aside className="fixed left-0 top-0 z-40 h-screen hidden lg:block shadow-sm w-56">
        <SidebarNav user={user} />
      </aside>

      <div className="flex-1 flex flex-col min-h-screen w-full lg:pl-56">
        <TopNavbar user={user} />

        <main className="flex-1 p-3 sm:p-5">
          <div className="max-w-[1400px] mx-auto w-full">{children}</div>
        </main>
      </div>
    </div>
  );
}
