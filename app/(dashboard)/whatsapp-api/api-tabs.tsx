"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

const TABS = [
  { href: "/whatsapp-api/documentation", label: "API Docs" },
  { href: "/whatsapp-api/settings", label: "API Settings" },
]

/** Switch between the API docs and API settings. Sits inside each page: "plain" on a white card, "onColor" on the green header. */
export function ApiSwitch({ variant = "plain", className = "" }: { variant?: "plain" | "onColor"; className?: string }) {
  const pathname = usePathname()
  const box = variant === "onColor" ? "bg-white/15 border-white/25" : "bg-muted border-border/60"
  return (
    <div className={`flex rounded-lg border p-0.5 ${box} ${className}`}>
      {TABS.map((t) => {
        const on = pathname.startsWith(t.href)
        const look =
          variant === "onColor"
            ? on ? "bg-white text-[#128C7E] shadow-sm" : "text-white/90 hover:text-white"
            : on ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:text-foreground"
        return (
          <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined} className={`flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-center text-sm font-medium transition-colors ${look}`}>
            {t.label}
          </Link>
        )
      })}
    </div>
  )
}
