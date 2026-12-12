// Icons drawn after WhatsApp's own where lucide has no close match.

type P = { className?: string }

/** WhatsApp's archive tray: a box with a lid and a down arrow. */
export function ArchiveTrayIcon({ className }: P) {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
            <rect x="3" y="4" width="18" height="4" rx="1" />
            <path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8" />
            <path d="M12 11v6" />
            <path d="m9 14.5 3 3 3-3" />
        </svg>
    )
}
