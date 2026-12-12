import Image from "next/image"
import { ModeToggle } from "@/components/mode-toggle"

/** The frame the sign-in, sign-up and invite pages share: logo, a Light/Dark/System switch, and one centred card. */
export function AuthShell({ tagline, title, subtitle, children, footer }: { tagline: string; title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode }) {
    return (
        <div className="min-h-screen flex items-center justify-center bg-secondary p-4">
            <ModeToggle className="fixed top-4 right-4" />
            <div className="w-full max-w-md">
                <div className="flex flex-col items-center mb-8">
                    <div className="flex items-center gap-3 mb-4">
                        <div className="relative h-12 w-12">
                            <Image src="/logo.svg" alt="PrimeX Logo" width={48} height={48} className="object-contain" priority />
                        </div>
                        <h1 className="text-2xl font-bold text-foreground">PrimeX</h1>
                    </div>
                    <p className="text-sm text-muted-foreground text-center">{tagline}</p>
                </div>

                <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
                    <div className="p-8 space-y-6">
                        <div className="text-center space-y-1">
                            <h2 className="text-xl font-bold text-foreground">{title}</h2>
                            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
                        </div>
                        {children}
                    </div>
                </div>

                {footer && <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div>}
            </div>
        </div>
    )
}
