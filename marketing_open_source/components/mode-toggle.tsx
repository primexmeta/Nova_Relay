"use client"

import { useTheme } from "next-themes"
import { Check, Monitor, Moon, Sun } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

const OPTIONS = [
    { value: "light", label: "Light", Icon: Sun },
    { value: "dark", label: "Dark", Icon: Moon },
    { value: "system", label: "System", Icon: Monitor },
] as const

/** The Light/Dark/System items, for embedding in an existing dropdown (e.g. the topbar account menu). */
export function ModeMenuItems() {
    const { theme, setTheme } = useTheme()
    return (
        <DropdownMenuGroup>
            <DropdownMenuLabel>Appearance</DropdownMenuLabel>
            {OPTIONS.map(({ value, label, Icon }) => (
                <DropdownMenuItem key={value} onClick={() => setTheme(value)}>
                    <Icon className="h-4 w-4" />
                    {label}
                    {theme === value && <Check className="ml-auto h-4 w-4" />}
                </DropdownMenuItem>
            ))}
        </DropdownMenuGroup>
    )
}

/** Standalone appearance switch for surfaces outside the dashboard shell (e.g. login, sign-up, reset). */
export function ModeToggle({ className }: { className?: string }) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Change appearance" className={cn("relative", className)}>
                    <Sun className="h-4 w-4 scale-100 dark:scale-0 transition-transform" />
                    <Moon className="absolute h-4 w-4 scale-0 dark:scale-100 transition-transform" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <ModeMenuItems />
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
