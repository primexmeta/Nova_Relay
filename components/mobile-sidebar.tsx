"use client"

import { useState, useEffect } from "react"
import { X, Menu } from "lucide-react"
import { SidebarNav } from "./sidebar-nav"

interface MobileSidebarProps {
    isOpen: boolean
    onClose: () => void
    user?: any
    enabledSections?: Record<string, boolean> | null
}

export function MobileSidebar({ isOpen, onClose, user, enabledSections }: MobileSidebarProps) {
    // Close on escape key
    useEffect(() => {
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose()
        }
        if (isOpen) {
            document.addEventListener("keydown", handleEscape)
            // Prevent body scroll when sidebar is open
            document.body.style.overflow = "hidden"
        }
        return () => {
            document.removeEventListener("keydown", handleEscape)
            document.body.style.overflow = ""
        }
    }, [isOpen, onClose])

    if (!isOpen) return null

    return (
        <>
            {/* Backdrop */}
            <div
                className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm lg:hidden animate-in fade-in duration-200"
                onClick={onClose}
            />

            {/* Sidebar */}
            <aside
                className="fixed inset-y-0 left-0 z-50 w-72 bg-white shadow-xl lg:hidden animate-in slide-in-from-left duration-300"
            >
                {/* Close Button */}
                <button
                    onClick={onClose}
                    className="absolute top-3 right-3 h-8 w-8 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-gray-100 transition-all z-10"
                    aria-label="Close sidebar"
                >
                    <X className="h-5 w-5" />
                </button>

                <SidebarNav user={user} enabledSections={enabledSections} />
            </aside>
        </>
    )
}

// Hook to manage sidebar state
export function useMobileSidebar() {
    const [isOpen, setIsOpen] = useState(false)

    const open = () => setIsOpen(true)
    const close = () => setIsOpen(false)
    const toggle = () => setIsOpen(prev => !prev)

    return { isOpen, open, close, toggle }
}
