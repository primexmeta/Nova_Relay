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

        // Convert hex to HSL for better color manipulation
        const hexToHSL = (hex: string) => {
            const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
            if (!result) return { h: 0, s: 0, l: 0 }

            let r = parseInt(result[1], 16) / 255
            let g = parseInt(result[2], 16) / 255
            let b = parseInt(result[3], 16) / 255

            const max = Math.max(r, g, b)
            const min = Math.min(r, g, b)
            let h = 0, s = 0, l = (max + min) / 2

            if (max !== min) {
                const d = max - min
                s = l > 0.5 ? d / (2 - max - min) : d / (max + min)

                switch (max) {
                    case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break
                    case g: h = ((b - r) / d + 2) / 6; break
                    case b: h = ((r - g) / d + 4) / 6; break
                }
            }

            return {
                h: Math.round(h * 360),
                s: Math.round(s * 100),
                l: Math.round(l * 100)
            }
        }

        const primaryHSL = hexToHSL(theme.primary_color)
        const secondaryHSL = hexToHSL(theme.secondary_color)
        const accentHSL = hexToHSL(theme.accent_color)

        // Apply primary color and its variants
        root.style.setProperty('--primary', `${primaryHSL.h} ${primaryHSL.s}% ${primaryHSL.l}%`)
        root.style.setProperty('--primary-foreground', '0 0% 100%')
        
        // Apply ring color (same as primary)
        root.style.setProperty('--ring', `${primaryHSL.h} ${primaryHSL.s}% ${primaryHSL.l}%`)
        
        // Apply sidebar colors
        root.style.setProperty('--sidebar-primary', `${primaryHSL.h} ${primaryHSL.s}% ${primaryHSL.l}%`)
        root.style.setProperty('--sidebar-ring', `${primaryHSL.h} ${primaryHSL.s}% ${primaryHSL.l}%`)
        
        // Apply accent color
        root.style.setProperty('--accent-foreground', `${primaryHSL.h} ${primaryHSL.s}% ${primaryHSL.l}%`)
        
        // Apply chart colors using theme colors
        root.style.setProperty('--chart-1', `${primaryHSL.h} ${primaryHSL.s}% ${primaryHSL.l}%`)
        root.style.setProperty('--chart-2', `${secondaryHSL.h} ${secondaryHSL.s}% ${secondaryHSL.l}%`)
        root.style.setProperty('--chart-3', `${accentHSL.h} ${accentHSL.s}% ${accentHSL.l}%`)

    }, [theme])

    return <>{children}</>
}
