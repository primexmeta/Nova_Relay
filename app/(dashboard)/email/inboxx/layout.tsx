"use client";

import { useState } from "react";
import EmailSidebar from "@/components/email-sidebar";
import Topbar from "@/components/email-topbar";
import ComposeModal from "@/components/email-compose";

export default function InboxxLayout({ children }: { children: React.ReactNode }) {
  const [openCompose, setOpenCompose] = useState(false);

  return (
    <div className="flex flex-col h-[calc(100vh-60px)] -m-3 sm:-m-5 bg-[#f6f8fc]">
      {/* Top Bar */}
      <Topbar />

      {/* Main Area */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <div className="hidden lg:block">
          <EmailSidebar setOpenCompose={setOpenCompose} />
        </div>

        {/* Page Content */}
        <div className="flex-1 overflow-hidden rounded-tl-2xl">
          {children}
        </div>
      </div>

      {/* Compose Modal */}
      <ComposeModal open={openCompose} setOpen={setOpenCompose} />
    </div>
  );
}
