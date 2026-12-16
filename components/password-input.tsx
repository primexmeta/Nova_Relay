"use client"

import { useState } from "react"
import { Eye, EyeOff } from "lucide-react"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

/**
 * A password or secret field with a show/hide eye. The icon shows the current state: open eye = readable now,
 * struck eye = hidden. The button's label names the action.
 */
export function PasswordInput({
    id, value, onChange, placeholder, autoComplete, disabled, readOnly, className, what = "password",
}: {
    id: string
    value: string
    onChange: (v: string) => void
    placeholder?: string
    autoComplete?: string
    disabled?: boolean
    /** shows a secret that cannot be typed over (the eye still works) */
    readOnly?: boolean
    className?: string
    /** what the field holds, for the button label: "Show password" / "Hide API key" */
    what?: string
}) {
    const [show, setShow] = useState(false)
    return (
        <div className="relative">
            <Input
                id={id}
                type={show ? "text" : "password"}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                autoComplete={autoComplete}
                disabled={disabled}
                readOnly={readOnly}
                spellCheck={false}
                className={cn("pr-10", className)}
            />
            <button
                type="button"
                onClick={() => setShow((v) => !v)}
                aria-label={`${show ? "Hide" : "Show"} ${what}`}
                title={`${show ? "Hide" : "Show"} ${what}`}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
            >
                {show ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            </button>
        </div>
    )
}
