"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

export default function WhatsAppApiLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const pathname = usePathname()

  return (
    <div className="space-y-6">

      {/* Toggle Wrapper */}
      <div className="flex justify-end">
        <div className="flex bg-muted p-1 rounded-xl border border-border/60 shadow-sm">

          {/* API Docs */}
          <Link href="/whatsapp-api/documentation">
            <button
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                pathname.includes("/documentation")
                  ? "bg-white text-primary shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              API Docs
            </button>
          </Link>

          {/* API Settings */}
          <Link href="/whatsapp-api/settings">
            <button
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                pathname.includes("/settings")
                  ? "bg-white text-primary shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              API Settings
            </button>
          </Link>

        </div>
      </div>

      {/* Page Content */}
      <div>{children}</div>
    </div>
  )
}