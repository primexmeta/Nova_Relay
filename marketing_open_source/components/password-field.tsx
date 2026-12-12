"use client"

import { useState } from "react"
import { Eye, EyeOff, Lock } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

interface Props {
    id?: string
    name?: string
    label?: string
    placeholder?: string
    autoComplete?: "current-password" | "new-password"
    disabled?: boolean
    minLength?: number
    value?: string
    onChange?: (value: string) => void
}

/** A password input with a reveal button. The icon shows the state: open eye = readable now, struck-through = hidden. */
export function PasswordField({ id = "password", name = "password", label = "Password", placeholder, autoComplete = "current-password", disabled, minLength, value, onChange }: Props) {
    const [show, setShow] = useState(false)
    return (
        <div className="space-y-2">
            <Label htmlFor={id} className="text-sm font-medium flex items-center gap-2">
                <Lock className="h-4 w-4 text-muted-foreground" />
                {label}
            </Label>
            <div className="relative">
                <Input
                    id={id}
                    name={name}
                    type={show ? "text" : "password"}
                    placeholder={placeholder}
                    required
                    minLength={minLength}
                    disabled={disabled}
                    className="h-11 pr-10"
                    autoComplete={autoComplete}
                    {...(onChange ? { value: value ?? "", onChange: (e) => onChange(e.target.value) } : {})}
                />
                <button
                    type="button"
                    onClick={() => setShow((s) => !s)}
                    disabled={disabled}
                    className="absolute right-1 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:text-foreground transition-colors"
                    aria-label={show ? "Hide password" : "Show password"}
                >
                    {show ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
            </div>
        </div>
    )
}
