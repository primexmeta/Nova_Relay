import { SidebarProvider } from "@/components/sidebar-provider";
import { DashboardShell } from "@/components/dashboard-shell";
import { getUser } from "@/lib/auth.actions";
import { redirect } from "next/navigation";
import { getSetupState, needsOnboarding } from "@/lib/onboarding";
import { getUpdateStatus } from "@/lib/update-check";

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
    // until the owner finishes or skips the first-run setup (or links WhatsApp), send them back to it
    const setup = await getSetupState(user.id).catch(() => null);
    if (setup && needsOnboarding(setup)) redirect("/welcome");
    return (
        <SidebarProvider>
            <DashboardShell user={user} whatsappNeverLinked={setup ? !setup.whatsappLinked : false} update={getUpdateStatus()}>{children}</DashboardShell>
        </SidebarProvider>
    );
}