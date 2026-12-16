import {
    Sparkles, GitBranch, HelpCircle, Command, ShieldCheck, ShieldAlert, Languages,
    UserPlus, Gift, Trophy, CalendarClock, Bot, type LucideIcon,
} from "lucide-react"

export const AUTOMATION_ICONS: Record<string, { icon: LucideIcon; tint: string }> = {
    prompt_based: { icon: Sparkles, tint: "bg-teal-500/10 text-teal-600" },
    conditions_based: { icon: GitBranch, tint: "bg-sky-500/10 text-sky-600" },
    faq: { icon: HelpCircle, tint: "bg-emerald-500/10 text-emerald-600" },
    command_based: { icon: Command, tint: "bg-slate-500/10 text-slate-700" },
    automod: { icon: ShieldCheck, tint: "bg-amber-500/10 text-amber-600" },
    hate_speech_prevention: { icon: ShieldAlert, tint: "bg-rose-500/10 text-rose-600" },
    auto_translation: { icon: Languages, tint: "bg-cyan-500/10 text-cyan-600" },
    invite_tracker: { icon: UserPlus, tint: "bg-emerald-500/10 text-emerald-600" },
    giveaway: { icon: Gift, tint: "bg-pink-500/10 text-pink-600" },
    quiz_poll_challenge: { icon: Trophy, tint: "bg-orange-500/10 text-orange-600" },
    scheduled_actions: { icon: CalendarClock, tint: "bg-teal-500/10 text-teal-600" },
}

export function AutomationIcon({ automationKey, className = "h-10 w-10" }: { automationKey: string; className?: string }) {
    const { icon: Icon, tint } = AUTOMATION_ICONS[automationKey] ?? { icon: Bot, tint: "bg-muted text-muted-foreground" }
    return (
        <div className={`${className} rounded-lg flex items-center justify-center shrink-0 ${tint}`}>
            <Icon className="h-5 w-5" />
        </div>
    )
}
