"use client"

import { useEffect, useState } from "react"
import { Toaster as Sonner, ToasterProps } from "sonner"
import { isDarkNow } from "@/lib/ui/appearance"

const Toaster = ({ ...props }: ToasterProps) => {
  // follows the app's light / dark theme (lib/ui/appearance)
  const [dark, setDark] = useState(false)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the theme is only known in the browser
    setDark(isDarkNow())
    const onTheme = () => setDark(isDarkNow())
    window.addEventListener("nova-theme", onTheme)
    return () => window.removeEventListener("nova-theme", onTheme)
  }, [])
  return (
    <Sonner
      theme={dark ? "dark" : "light"}
      className="toaster group"
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
