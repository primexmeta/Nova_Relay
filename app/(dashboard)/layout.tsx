import { SidebarNav } from "@/components/sidebar-nav";
import { TopNavbar } from "@/components/top-navbar";
import { SidebarProvider } from "@/components/sidebar-provider";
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
        <SidebarProvider user={user} enabledSections={flags}>
            <div className="flex min-h-screen bg-[#F8F9FC]">
                {/* Sidebar - Narrower, hidden on mobile */}
                <aside className="fixed left-0 top-0 z-40 h-screen w-56 hidden lg:block shadow-sm">
                    <SidebarNav user={user} enabledSections={flags} />
                </aside>

                {/* Main content area */}
                <div className="flex-1 lg:pl-56 flex flex-col min-h-screen w-full">
                    {/* Top navbar */}
                    <TopNavbar user={user} />

                    {/* Page content - Responsive padding */}
                    <main className="flex-1 p-3 sm:p-5">
                        <div className="max-w-[1400px] mx-auto w-full">
                            {children}
                        </div>
                    </main>
                </div>
            </div>
        </SidebarProvider>
    );
}
