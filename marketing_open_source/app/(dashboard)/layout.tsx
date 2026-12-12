import { SidebarProvider } from "@/components/sidebar-provider";
import { DashboardShell } from "@/components/dashboard-shell";
import { getUser } from "@/lib/auth.actions";
import { redirect } from "next/navigation";
import { DataReviewPanel } from "@/components/dev/data-review-panel";
import { isDataReviewEnabled } from "@/lib/data-review/pages";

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
 
    // The proxy already sends anyone but the signed-in owner to /login; this is the second check.
    const user = await getUser();
    if (!user) redirect("/login");
    return (
        <SidebarProvider>
            <DashboardShell user={user}>{children}</DashboardShell>
            {isDataReviewEnabled() && <DataReviewPanel />}
        </SidebarProvider>
    );
}