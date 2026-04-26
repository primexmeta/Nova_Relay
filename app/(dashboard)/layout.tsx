import { SidebarProvider } from "@/components/sidebar-provider";
import { DashboardShell } from "@/components/dashboard-shell";
import { getUser } from "@/lib/auth.actions";
import { getFeatureFlags } from "../actions/featureFlags";
 
export default async function DashboardLayout ({
    children,
}: {
    children: React.ReactNode;
}) {
 
    const user = await getUser();
    const flags = getFeatureFlags();
    return (
        <SidebarProvider>
            <DashboardShell user={user} enabledSections={flags}>{children}</DashboardShell>
        </SidebarProvider>
    );
}