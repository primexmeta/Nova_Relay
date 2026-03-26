import { SidebarNav } from "@/components/sidebar-nav";
import { TopNavbar } from "@/components/top-navbar";
import { SidebarProvider } from "@/components/sidebar-provider";

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <SidebarProvider>
            <div className="flex min-h-screen bg-[#F8F9FC]">
                {/* Sidebar - Narrower, hidden on mobile */}
                <aside className="fixed left-0 top-0 z-40 h-screen w-56 hidden lg:block shadow-sm">
                    <SidebarNav />
                </aside>

                {/* Main content area */}
                <div className="flex-1 lg:pl-56 flex flex-col min-h-screen w-full">
                    {/* Top navbar */}
                    <TopNavbar />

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
