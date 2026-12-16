"use client"

import { useEffect, useState } from "react"
import { Monitor, Moon, Sun } from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { applyTheme, readThemeChoice, type ThemeChoice } from "@/lib/ui/appearance"

/** Light, dark or follow the computer. Saved in this browser. */
export function ThemeToggle() {
    const [choice, setChoice] = useState<ThemeChoice>("system")

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved choice is only readable in the browser
        setChoice(readThemeChoice())
        // "System": follow the computer when it switches between light and dark
        const media = window.matchMedia("(prefers-color-scheme: dark)")
        const onChange = () => { if (readThemeChoice() === "system") applyTheme("system") }
        media.addEventListener("change", onChange)
        return () => media.removeEventListener("change", onChange)
    }, [])

    const pick = (value: string) => {
        const next = value as ThemeChoice
        setChoice(next)
        applyTheme(next)
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    className="h-8 w-8 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    aria-label="Theme"
                    title="Theme"
                >
                    <Sun className="h-4 w-4 dark:hidden" />
                    <Moon className="h-4 w-4 hidden dark:block" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
                <DropdownMenuLabel className="text-xs text-muted-foreground">Theme</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuRadioGroup value={choice} onValueChange={pick}>
                    <DropdownMenuRadioItem value="light"><Sun className="h-4 w-4" />Light</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="dark"><Moon className="h-4 w-4" />Dark</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="system"><Monitor className="h-4 w-4" />System</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
