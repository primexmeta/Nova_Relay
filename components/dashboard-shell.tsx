"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Smartphone } from "lucide-react";
import { SidebarNav, type ShellUser } from "@/components/sidebar-nav";
import { TopNavbar } from "@/components/top-navbar";
import { DataRefreshBoundary } from "@/components/data-refresh";
import { UpdateBanner } from "@/components/update-banner";
import { WhatsAppStatusBanner } from "@/components/whatsapp-status-banner";
import type { UpdateStatus } from "@/lib/update-check";

type DashboardShellProps = {
  children: React.ReactNode;
  user: ShellUser;
  /** no WhatsApp number has ever been linked: show a reminder to scan the QR code */
  whatsappNeverLinked?: boolean;
  /** the last "is there a newer Nova Relay" check (lib/update-check.ts) */
  update?: UpdateStatus | null;
};

export function DashboardShell({ children, user, whatsappNeverLinked = false, update = null }: DashboardShellProps) {
  const pathname = usePathname();
  const onConnect = pathname.startsWith("/whatsapp/connect");
  const remind = whatsappNeverLinked && !onConnect;
  return (
    <div className="flex min-h-screen bg-secondary">
      <aside className="app-aside fixed left-0 top-0 z-40 h-screen hidden lg:block shadow-sm">
        <SidebarNav user={user} />
      </aside>

      <div className="app-main flex-1 flex flex-col min-h-screen w-full">
        <TopNavbar user={user} />
        <UpdateBanner status={update} />
        {/* a number was linked before: say at once when it drops off */}
        {!whatsappNeverLinked && !onConnect && <WhatsAppStatusBanner />}

        {remind && (
          <Link
            href="/whatsapp/connect"
            className="group flex items-center justify-center gap-2 bg-[#128C7E] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#075E54]"
          >
            <Smartphone className="h-4 w-4 shrink-0" />
            <span>Link your WhatsApp number to start sending: scan the QR code on Connect</span>
            <ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
          </Link>
        )}

        <main className="flex-1 p-3 sm:p-5">
          <div className="max-w-[1400px] mx-auto w-full"><DataRefreshBoundary>{children}</DataRefreshBoundary></div>
        </main>
      </div>
    </div>
  );
}
