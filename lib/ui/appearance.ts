// Light / dark theme and the collapsed sidebar: saved in this browser (localStorage) and applied to <html>
// before the first paint by APPEARANCE_SCRIPT, so a page never flashes the wrong theme or sidebar width.

export type ThemeChoice = "light" | "dark" | "system"

export const THEME_KEY = "nova-theme"
export const SIDEBAR_KEY = "nova-sidebar-collapsed"

/** Runs in <head> before the page renders: sets the `dark` class and `data-sidebar` on <html>. */
export const APPEARANCE_SCRIPT = `(function(){try{
var d=document.documentElement,t=localStorage.getItem("${THEME_KEY}")||"system";
var dark=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);
d.classList.toggle("dark",dark);d.style.colorScheme=dark?"dark":"light";
if(localStorage.getItem("${SIDEBAR_KEY}")==="1")d.setAttribute("data-sidebar","collapsed");
}catch(e){}})();`

export const readThemeChoice = (): ThemeChoice => {
    try {
        const t = localStorage.getItem(THEME_KEY)
        return t === "light" || t === "dark" ? t : "system"
    } catch {
        return "system"
    }
}

const systemDark = () => typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches

/** Save the choice and apply it now. Tells listeners (the toaster, the toggle) through a "nova-theme" event. */
export const applyTheme = (choice: ThemeChoice) => {
    try {
        if (choice === "system") localStorage.removeItem(THEME_KEY)
        else localStorage.setItem(THEME_KEY, choice)
    } catch {
        /* private mode: still applies for this page */
    }
    const dark = choice === "dark" || (choice === "system" && systemDark())
    const root = document.documentElement
    root.classList.toggle("dark", dark)
    root.style.colorScheme = dark ? "dark" : "light"
    window.dispatchEvent(new CustomEvent("nova-theme", { detail: { choice, dark } }))
}

export const isDarkNow = () => typeof document !== "undefined" && document.documentElement.classList.contains("dark")

export const readSidebarCollapsed = () => {
    try {
        return localStorage.getItem(SIDEBAR_KEY) === "1"
    } catch {
        return false
    }
}

export const applySidebarCollapsed = (collapsed: boolean) => {
    try {
        if (collapsed) localStorage.setItem(SIDEBAR_KEY, "1")
        else localStorage.removeItem(SIDEBAR_KEY)
    } catch {
        /* private mode */
    }
    if (collapsed) document.documentElement.setAttribute("data-sidebar", "collapsed")
    else document.documentElement.removeAttribute("data-sidebar")
}
