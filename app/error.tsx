"use client"

// Shown when a page or one of its server actions fails while rendering. The root layout (fonts, theme, toasts) stays;
// errors in the root layout itself are handled by global-error.tsx.

import { useEffect } from "react"
import Link from "next/link"
import { AlertTriangle, Home, RotateCw } from "lucide-react"
import { Button } from "@/components/ui/button"

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
    useEffect(() => {
        console.error(error)
    }, [error])
    // in production a server error only carries an id (digest) that matches the line in the server log
    const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : ""

    return (
        <div className="flex min-h-[60vh] items-center justify-center px-6">
            <div className="flex max-w-md flex-col items-center text-center">
                <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-border/50 bg-red-50 text-red-600">
                    <AlertTriangle className="h-8 w-8" strokeWidth={1.5} />
                </div>
                <h1 className="text-xl font-semibold text-foreground">Something went wrong</h1>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    This page could not be shown. Try again; if it keeps happening, check the server log
                    {digest ? <> for error <code className="rounded bg-muted px-1 py-0.5 text-xs">{digest}</code></> : null}.
                </p>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                    <Button onClick={() => retry()} className="gap-2">
                        <RotateCw className="h-4 w-4" />
                        Try again
                    </Button>
                    <Button asChild variant="outline" className="gap-2">
                        <Link href="/">
                            <Home className="h-4 w-4" />
                            Back to the dashboard
                        </Link>
                    </Button>
                </div>
            </div>
        </div>
    )
}
