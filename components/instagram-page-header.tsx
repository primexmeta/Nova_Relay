import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

// The gradient header every Instagram page opens with.
export function InstagramPageHeader({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <header className="relative overflow-hidden rounded-xl bg-gradient-to-r from-pink-500 via-purple-600 to-orange-400 p-4">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.12),transparent_70%)]" />
      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
            <Icon className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">{title}</h1>
            <p className="text-white/80 text-sm">{description}</p>
          </div>
        </div>
        {action}
      </div>
    </header>
  )
}
