import Image from "next/image"

/** The frame the sign-in page uses: logo and one centred card (`wide` for the Allow page). */
export function AuthShell({ tagline, title, subtitle, children, footer, wide = false }: { tagline: string; title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
    return (
        <div className="min-h-screen flex items-center justify-center bg-secondary p-4">
            <div className={wide ? "w-full max-w-2xl" : "w-full max-w-md"}>
                <div className="flex flex-col items-center mb-8">
                    <div className="flex items-center gap-3 mb-4">
                        <div className="relative h-12 w-12">
                            <Image src="/logo.svg" alt="Marketing AI logo" width={48} height={48} className="object-contain" priority />
                        </div>
                        <h1 className="text-2xl font-bold text-foreground">Marketing AI</h1>
                    </div>
                    <p className="text-sm text-muted-foreground text-center">{tagline}</p>
                </div>

                <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
                    <div className={wide ? "p-5 sm:p-8 space-y-6" : "p-8 space-y-6"}>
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
