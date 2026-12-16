import Image from "next/image"
import { NOVA_LABEL, NOVA_URL } from "@/lib/brand"

/** The frame the sign-in page uses: logo and one centred card (`wide` for the Allow page). */
export function AuthShell({ tagline, title, subtitle, children, footer, wide = false }: { tagline: string; title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
    return (
        <div
            className="min-h-screen flex items-center justify-center p-4"
            style={{
                background:
                    "radial-gradient(60% 50% at 0% 0%, rgb(37 211 102 / 0.14), transparent 70%), radial-gradient(55% 50% at 100% 100%, rgb(67 149 249 / 0.16), transparent 70%), var(--secondary)",
            }}
        >
            <div className={wide ? "w-full max-w-3xl" : "w-full max-w-md"}>
                <div className="flex flex-col items-center mb-8">
                    <div className="flex items-center gap-3 mb-4">
                        <div className="relative h-12 w-12">
                            <Image src="/logo.svg" alt="Nova Relay logo" width={48} height={48} className="object-contain" priority />
                        </div>
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">
                            Nova <span className="brand-gradient-text">Relay</span>
                        </h1>
                    </div>
                    <p className="text-sm text-muted-foreground text-center">{tagline}</p>
                </div>

                <div className="bg-card rounded-2xl border border-border shadow-[0_18px_40px_-28px_rgb(13_13_18/0.35)] overflow-clip">
                    <div className={wide ? "p-5 sm:p-8 space-y-6" : "p-8 space-y-6"}>
                        <div className="text-center space-y-1">
                            <h2 className="text-xl font-bold text-foreground">{title}</h2>
                            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
                        </div>
                        {children}
                    </div>
                </div>

                {footer && <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div>}
                <p className="mt-6 text-center text-xs text-muted-foreground">
                    <a href={NOVA_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-foreground/80 underline-offset-4 hover:text-[#4395F9] hover:underline">{NOVA_LABEL}</a> · open source
                </p>
            </div>
        </div>
    )
}
