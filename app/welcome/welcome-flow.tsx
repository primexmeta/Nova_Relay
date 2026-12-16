"use client"

import { NOVA_URL } from "@/lib/brand"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { useCallback, useState } from "react"
import {
    ArrowRight,
    Bot,
    BrainCircuit,
    Check,
    CheckCircle2,
    FileText,
    Inbox,
    Loader2,
    MessageCircle,
    Send,
    ShieldCheck,
    Sparkles,
    Users,
    type LucideIcon,
} from "lucide-react"
import { WhatsAppQRConnector } from "@/components/whatsapp-qr-connector"
import type { WhatsAppConnectionRecord } from "@/app/whatsapp-auth-actions"
import type { SetupState } from "@/lib/onboarding"
import { TwoFactorSetup } from "@/components/two-factor-setup"
import { finishWelcome } from "./actions"

type Step = "security" | "whatsapp" | "ai" | "ready"

const STEPS: { id: Step | "account"; label: string }[] = [
    { id: "account", label: "Account" },
    { id: "security", label: "2FA (optional)" },
    { id: "whatsapp", label: "Link WhatsApp" },
    { id: "ai", label: "AI (optional)" },
    { id: "ready", label: "Ready" },
]

const NEXT_UP: { href: string; title: string; text: string; icon: LucideIcon }[] = [
    { href: "/whatsapp/inbox", title: "Open the inbox", text: "Read and answer chats as they arrive.", icon: Inbox },
    { href: "/whatsapp/contact", title: "Import contacts", text: "Upload a CSV or add people by hand.", icon: Users },
    { href: "/whatsapp/templates", title: "Write a template", text: "Reusable messages with variables and media.", icon: FileText },
    { href: "/whatsapp/campaigns", title: "Plan a campaign", text: "Send to an audience now or on a schedule.", icon: Send },
    { href: "/whatsapp/automation", title: "Add an automation", text: "Auto-replies, keywords and AI answers.", icon: Bot },
    { href: "/mcp", title: "Connect an AI agent", text: "Let Claude or another agent use Nova Relay over MCP.", icon: Sparkles },
]

export function WelcomeFlow({ initialState, initialRecord, twoFactorOn = false }: { initialState: SetupState; initialRecord: WhatsAppConnectionRecord | null; twoFactorOn?: boolean }) {
    const router = useRouter()
    const [step, setStep] = useState<Step>(initialState.whatsappReady ? "ai" : twoFactorOn ? "whatsapp" : "security")
    const [phone, setPhone] = useState<string | null>(initialState.phone)
    const [linked, setLinked] = useState(initialState.whatsappReady)
    const [leaving, setLeaving] = useState<string | null>(null)
    const [secured, setSecured] = useState(twoFactorOn)

    const onConnected = useCallback((p: string | null) => {
        setLinked(true)
        if (p) setPhone(p)
    }, [])

    /** Marks setup done, then goes to `href`. */
    const leave = async (href: string) => {
        setLeaving(href)
        await finishWelcome().catch(() => undefined)
        router.replace(href)
    }

    const current = STEPS.findIndex((s) => s.id === step)

    return (
        <div
            className="min-h-screen"
            style={{
                background:
                    "radial-gradient(55% 45% at 0% 0%, rgb(37 211 102 / 0.14), transparent 70%), radial-gradient(50% 45% at 100% 100%, rgb(67 149 249 / 0.16), transparent 70%), var(--secondary)",
            }}
        >
            <header className="mx-auto flex w-full max-w-4xl items-center justify-between px-4 py-5 sm:px-6">
                <div className="flex items-center gap-2.5">
                    <Image src="/logo.svg" alt="Nova Relay logo" width={36} height={36} priority />
                    <span className="text-lg font-bold tracking-tight">
                        Nova <span className="brand-gradient-text">Relay</span>
                    </span>
                </div>
                <button
                    type="button"
                    onClick={() => leave("/whatsapp")}
                    disabled={leaving !== null}
                    className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                >
                    Skip setup
                </button>
            </header>

            <main className="mx-auto w-full max-w-4xl px-4 pb-12 sm:px-6">
                <ol className="mb-6 flex flex-wrap items-center justify-center gap-2 sm:gap-3" aria-label="Setup steps">
                    {STEPS.map((s, i) => {
                        const skipped = (s.id === "whatsapp" && i < current && !linked) || (s.id === "security" && i < current && !secured)
                        const done = i < current && !skipped
                        const active = i === current
                        return (
                            <li key={s.id} className="flex items-center gap-2 sm:gap-3">
                                <span
                                    aria-current={active ? "step" : undefined}
                                    className={[
                                        "flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold",
                                        active ? "border-[#128C7E] bg-[#128C7E] text-white shadow-sm" : "",
                                        done ? "border-[#25D366]/40 bg-[#25D366]/10 text-[#075E54]" : "",
                                        !active && !done ? "border-border bg-card text-muted-foreground" : "",
                                    ].join(" ")}
                                >
                                    {done ? <Check className="h-3.5 w-3.5" /> : <span className="tabular-nums">{i + 1}</span>}
                                    {s.label}
                                    {skipped && <span className="font-normal">(skipped)</span>}
                                </span>
                                {i < STEPS.length - 1 && <span className="hidden h-px w-6 bg-border sm:block" />}
                            </li>
                        )
                    })}
                </ol>

                <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_18px_40px_-28px_rgb(13_13_18/0.35)]">
                    {step === "security" && (
                        <div className="space-y-6 p-5 sm:p-8">
                            <div className="space-y-1 text-center">
                                <div className="nova-tile mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl">
                                    <ShieldCheck className="h-6 w-6 text-white" />
                                </div>
                                <h1 className="text-2xl font-bold tracking-tight">Protect your account with two-step sign-in</h1>
                                <p className="mx-auto max-w-xl text-sm text-muted-foreground">
                                    Optional, and recommended on a server. Signing in will also ask for a code from an authenticator
                                    app on your phone, so a stolen password alone is not enough. You can turn it on or off later in{" "}
                                    <strong>Profile</strong>.
                                </p>
                            </div>
                            <TwoFactorSetup
                                onDone={() => { setSecured(true); setStep("whatsapp") }}
                                secondary={
                                    <button
                                        type="button"
                                        onClick={() => setStep("whatsapp")}
                                        className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                                    >
                                        Skip for now
                                    </button>
                                }
                            />
                        </div>
                    )}

                    {step === "whatsapp" && (
                        <div className="space-y-6 p-5 sm:p-8">
                            <div className="space-y-1 text-center">
                                <h1 className="text-2xl font-bold tracking-tight">Link your WhatsApp number</h1>
                                <p className="mx-auto max-w-xl text-sm text-muted-foreground">
                                    Your account is ready. Now scan the QR code with the phone whose number you want to send from.
                                    Nova Relay works as a linked device, like WhatsApp Web; your phone keeps working as usual.
                                </p>
                            </div>

                            <WhatsAppQRConnector initialRecord={initialRecord} variant="embedded" onConnected={onConnected} />

                            <div className="flex items-start gap-2 rounded-xl bg-secondary px-4 py-3 text-xs text-muted-foreground">
                                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#4395F9]" />
                                <span>
                                    The login stays on this server (in <code>.wwebjs_auth</code>). You can unlink it any time from{" "}
                                    <strong>Connect</strong> here, or on your phone under <strong>Linked devices</strong>.
                                </span>
                            </div>

                            <div className="flex flex-col-reverse items-center justify-between gap-3 border-t border-border pt-5 sm:flex-row">
                                {linked ? (
                                    <span />
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => setStep("ai")}
                                        className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                                    >
                                        I&apos;ll do this later
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setStep("ai")}
                                    disabled={!linked}
                                    className="inline-flex items-center gap-2 rounded-xl bg-[#128C7E] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#075E54] disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    {linked ? <CheckCircle2 className="h-4 w-4" /> : <MessageCircle className="h-4 w-4" />}
                                    {linked ? (phone ? `Linked +${phone.replace(/^\+/, "")} · Continue` : "Linked · Continue") : "Waiting for the scan…"}
                                    {linked && <ArrowRight className="h-4 w-4" />}
                                </button>
                            </div>
                        </div>
                    )}

                    {step === "ai" && (
                        <div className="space-y-6 p-5 sm:p-8">
                            <div className="space-y-1 text-center">
                                <div className="nova-tile mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl">
                                    <BrainCircuit className="h-6 w-6 text-white" />
                                </div>
                                <h1 className="text-2xl font-bold tracking-tight">Add AI, if you want it</h1>
                                <p className="mx-auto max-w-xl text-sm text-muted-foreground">
                                    Connect an AI provider (Anthropic, OpenAI, Gemini, OpenRouter or a local model) to draft templates,
                                    answer chats in automations and summarise conversations. Everything else works without it.
                                </p>
                            </div>

                            {initialState.aiConfigured ? (
                                <p className="flex items-center justify-center gap-2 text-sm font-medium text-[#075E54]">
                                    <CheckCircle2 className="h-4 w-4 text-[#25D366]" /> AI is already set up.
                                </p>
                            ) : (
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <button
                                        type="button"
                                        onClick={() => leave("/ai-settings")}
                                        disabled={leaving !== null}
                                        className="group rounded-xl border border-border p-4 text-left transition-colors hover:border-[#4395F9] hover:bg-[#4395F9]/5 disabled:opacity-50"
                                    >
                                        <p className="flex items-center gap-2 font-semibold">
                                            Set up AI now {leaving === "/ai-settings" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
                                        </p>
                                        <p className="mt-1 text-xs text-muted-foreground">Opens AI settings. Paste an API key and pick a model.</p>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setStep("ready")}
                                        className="group rounded-xl border border-border p-4 text-left transition-colors hover:border-[#128C7E] hover:bg-[#128C7E]/5"
                                    >
                                        <p className="flex items-center gap-2 font-semibold">
                                            Skip for now <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                                        </p>
                                        <p className="mt-1 text-xs text-muted-foreground">You can add it later under AI in the sidebar.</p>
                                    </button>
                                </div>
                            )}

                            <div className="flex items-center justify-between border-t border-border pt-5">
                                <button
                                    type="button"
                                    onClick={() => setStep("whatsapp")}
                                    className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                                >
                                    Back
                                </button>
                                {initialState.aiConfigured && (
                                    <button
                                        type="button"
                                        onClick={() => setStep("ready")}
                                        className="inline-flex items-center gap-2 rounded-xl bg-[#128C7E] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#075E54]"
                                    >
                                        Continue <ArrowRight className="h-4 w-4" />
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {step === "ready" && (
                        <div className="space-y-6 p-5 sm:p-8">
                            <div className="space-y-1 text-center">
                                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366]/15">
                                    <CheckCircle2 className="h-7 w-7 text-[#128C7E]" />
                                </div>
                                <h1 className="text-2xl font-bold tracking-tight">You&apos;re all set</h1>
                                <p className="mx-auto max-w-xl text-sm text-muted-foreground">
                                    {linked
                                        ? phone
                                            ? `WhatsApp is linked to +${phone.replace(/^\+/, "")}. Pick where to start.`
                                            : "WhatsApp is linked. Pick where to start."
                                        : "WhatsApp isn't linked yet: you can do it any time from Connect. Pick where to start."}
                                </p>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                {(linked ? NEXT_UP : [{ href: "/whatsapp/connect", title: "Link WhatsApp", text: "Scan the QR code to start sending.", icon: MessageCircle }, ...NEXT_UP.slice(0, 5)]).map(
                                    ({ href, title, text, icon: Icon }) => (
                                        <button
                                            key={href}
                                            type="button"
                                            onClick={() => leave(href)}
                                            disabled={leaving !== null}
                                            className="group flex items-start gap-3 rounded-xl border border-border p-4 text-left transition-colors hover:border-[#128C7E] hover:bg-[#128C7E]/5 disabled:opacity-50"
                                        >
                                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#128C7E]/10 text-[#128C7E]">
                                                {leaving === href ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />}
                                            </span>
                                            <span>
                                                <span className="block text-sm font-semibold">{title}</span>
                                                <span className="block text-xs text-muted-foreground">{text}</span>
                                            </span>
                                        </button>
                                    ),
                                )}
                            </div>

                            <div className="flex justify-center border-t border-border pt-5">
                                <button
                                    type="button"
                                    onClick={() => leave("/whatsapp")}
                                    disabled={leaving !== null}
                                    className="inline-flex items-center gap-2 rounded-xl bg-[#128C7E] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#075E54] disabled:opacity-50"
                                >
                                    {leaving === "/whatsapp" && <Loader2 className="h-4 w-4 animate-spin" />}
                                    Go to the dashboard <ArrowRight className="h-4 w-4" />
                                </button>
                            </div>
                        </div>
                    )}
                </section>
                <p className="mt-8 text-center text-xs text-muted-foreground">
                    Nova Relay is{" "}
                    <a href={NOVA_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-foreground/80 underline-offset-4 hover:text-[#4395F9] hover:underline">part of Nova</a>
                    , by PrimeX Meta.
                </p>
            </main>
        </div>
    )
}
