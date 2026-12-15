import { SidebarProvider } from "@/components/sidebar-provider";
import { DashboardShell } from "@/components/dashboard-shell";
import { getUser } from "@/lib/auth.actions";
import { redirect } from "next/navigation";

// Dashboard pages read the sign-in cookie and live data, so they are always
// rendered per request, never prerendered at build time.
export const dynamic = "force-dynamic";

export default async function DashboardLayout ({
    children,
}: {
    children: React.ReactNode;
}) {
 
    // The proxy already sends anyone but the signed-in owner to /login; this is the second check.
    const user = await getUser();
    if (!user) redirect("/login");
    return (
        <SidebarProvider>
            <DashboardShell user={user}>{children}</DashboardShell>
        </SidebarProvider>
    );
}