"use client"

import { createContext, useContext, useState, ReactNode } from "react"
import { MobileSidebar } from "./mobile-sidebar"

interface SidebarContextType {
    isOpen: boolean
    open: () => void
    close: () => void
    toggle: () => void
}

const SidebarContext = createContext<SidebarContextType | undefined>(undefined)

export function useSidebar() {
    const context = useContext(SidebarContext)
    if (!context) {
        throw new Error("useSidebar must be used within a SidebarProvider")
    }
    return context
}

interface SidebarProviderProps {
    children: ReactNode
    user?: any
    enabledSections?: Record<string, boolean> | null
}

export function SidebarProvider({ children, user, enabledSections }: SidebarProviderProps) {
    const [isOpen, setIsOpen] = useState(false)

    const open = () => setIsOpen(true)
    const close = () => setIsOpen(false)
    const toggle = () => setIsOpen(prev => !prev)

    return (
        <SidebarContext.Provider value={{ isOpen, open, close, toggle }}>
            {children}
            <MobileSidebar isOpen={isOpen} onClose={close} user={user} enabledSections={enabledSections} />
        </SidebarContext.Provider>
    )
}
