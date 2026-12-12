import { SidebarProvider } from "@/components/sidebar-provider";
import { DashboardShell } from "@/components/dashboard-shell";
import { getUser } from "@/lib/auth.actions";
import { getFeatureFlags } from "../actions/featureFlags";

// Dashboard pages are authenticated (read cookies via getUser) and fetch live
// data, so they cannot be statically prerendered. Force dynamic rendering so the
// production build never tries to SSG these routes or query the DB at build time
// (which was failing intermittently with PostgREST PGRST002 schema-cache errors).
export const dynamic = "force-dynamic";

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