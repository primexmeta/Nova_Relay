"use client"

// The last resort: an error in the root layout itself. It replaces the whole document, so it brings its own <html>,
// <body> and plain inline styles (the app's stylesheet and fonts are not loaded here).

import { useEffect } from "react"

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
    useEffect(() => {
        console.error(error)
    }, [error])
    const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : ""

    return (
        <html lang="en">
            <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#fafafa", color: "#09090b" }}>
                <title>Nova Relay: something went wrong</title>
                <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
                    <div style={{ maxWidth: 420, textAlign: "center" }}>
                        <h1 style={{ fontSize: 20, margin: "0 0 8px" }}>Nova Relay could not load</h1>
                        <p style={{ fontSize: 14, color: "#52525b", lineHeight: 1.5, margin: 0 }}>
                            Try again. If it keeps happening, check the server log{digest ? ` for error ${digest}` : ""}, or run{" "}
                            <code>npm run doctor</code> on the server.
                        </p>
                        <button
                            onClick={() => retry()}
                            style={{ marginTop: 20, padding: "10px 18px", border: 0, borderRadius: 8, background: "#128C7E", color: "#fff", fontSize: 14, cursor: "pointer" }}
                        >
                            Try again
                        </button>
                    </div>
                </main>
            </body>
        </html>
    )
}
