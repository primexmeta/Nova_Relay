"use client"

import { useEffect, useState } from "react"

interface SystemSettings {
    primary_color: string;
    secondary_color: string;
    accent_color: string;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
    const [theme, setTheme] = useState<SystemSettings>({
        primary_color: '#1BA4E5',
        secondary_color: '#5866D2',
        accent_color: '#9534CF',
    })

    useEffect(() => {
        // Fetch theme settings from API
        const fetchTheme = async () => {
            try {
                const response = await fetch('/api/system-settings')
                if (response.ok) {
                    const data = await response.json()
                    setTheme({
                        primary_color: data.primary_color || '#1BA4E5',
                        secondary_color: data.secondary_color || '#5866D2',
                        accent_color: data.accent_color || '#9534CF',
                    })
                }
            } catch (error) {
                console.error('Failed to fetch theme:', error)
            }
        }

        fetchTheme()

        // Listen for theme updates
        const handleThemeUpdate = () => {
            fetchTheme()
        }

        window.addEventListener('theme-updated', handleThemeUpdate)
        return () => window.removeEventListener('theme-updated', handleThemeUpdate)
    }, [])

    useEffect(() => {
        // Apply theme colors as CSS variables
        const root = document.documentElement

        // globals.css defines every colour token as a full colour (hex), and Tailwind reads
        // them as-is -- so the branding colours must be written the same way. Writing bare
        // "H S% L%" triples here made `--primary` an invalid colour, which is why every
        // bg-primary button rendered with no background at all.
        const isHex = (v: string) => /^#[0-9a-f]{6}$/i.test(v)
        const primary = isHex(theme.primary_color) ? theme.primary_color : '#1BA4E5'
        const secondary = isHex(theme.secondary_color) ? theme.secondary_color : '#5866D2'
        const accent = isHex(theme.accent_color) ? theme.accent_color : '#9534CF'

        root.style.setProperty('--primary', primary)
        root.style.setProperty('--primary-foreground', '#FFFFFF')
        root.style.setProperty('--ring', primary)
        root.style.setProperty('--sidebar-primary', primary)
        root.style.setProperty('--sidebar-ring', primary)
        root.style.setProperty('--accent-foreground', primary)
        root.style.setProperty('--chart-1', primary)
        root.style.setProperty('--chart-2', secondary)
        root.style.setProperty('--chart-3', accent)

    }, [theme])

    return <>{children}</>
}
