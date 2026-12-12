"use client"

import { useState } from "react"

const FRAME_HEAD = `<meta charset="utf-8"><base target="_blank"><style>
  body { margin: 0; font: 14px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; color: #1f1f1f; word-wrap: break-word; }
  img { max-width: 100%; height: auto; }
  table { max-width: 100%; }
  a { color: #1a73e8; }
</style>`

/**
 * HTML from outside (an email a stranger sent) or from a teammate (a template) shown to someone else. Never inject it into
 * the page: that runs its scripts with the viewer's permissions. It goes in a sandboxed iframe instead. Without
 * `allow-scripts` nothing in it can run; links open in a new tab. `allow-same-origin` (still no scripts) only lets us size
 * the frame to its content.
 */
export function SandboxedHtml({ html, title = "Content", className = "", minHeight = 120, background = "#ffffff" }: { html: string; title?: string; className?: string; minHeight?: number; background?: string }) {
    const [height, setHeight] = useState(minHeight)
    return (
        <iframe
            title={title}
            sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            srcDoc={`<!doctype html><html><head>${FRAME_HEAD}</head><body style="background:${background}">${html}</body></html>`}
            className={`w-full border-0 ${className}`}
            style={{ height, minHeight }}
            onLoad={(e) => {
                const doc = e.currentTarget.contentDocument
                if (doc) setHeight(Math.max(minHeight, doc.documentElement.scrollHeight))
            }}
        />
    )
}
