"use client"

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Key, Loader2, LogOut, Mail, Save } from "lucide-react";
import { PasswordInput } from "@/components/password-input";
import { signOutEverywhereElse, updateOwnerName, updateOwnerPassword } from "@/app/profile-actions";
import { logout } from "@/lib/auth.actions";

const MIN_PASSWORD = 10;

interface ProfileFormProps {
    userEmail?: string;
    userName?: string | null;
}

export function ProfileForm({ userEmail, userName }: ProfileFormProps) {
    const [isPending, startTransition] = useTransition();
    const [name, setName] = useState(userName ?? "");
    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const initials = (name || userEmail || "?").split(/[\s@]+/).filter(Boolean).map((n) => n[0]).slice(0, 2).join("").toUpperCase();

    const saveName = (e: React.FormEvent) => {
        e.preventDefault();
        startTransition(async () => {
            const r = await updateOwnerName(name);
            if (r.error) toast.error(r.error);
            else toast.success("Name saved");
        });
    };

    const changePassword = (e: React.FormEvent) => {
        e.preventDefault();
        if (newPassword !== confirmPassword) return void toast.error("The new passwords don't match");
        if (newPassword.length < MIN_PASSWORD) return void toast.error(`Use at least ${MIN_PASSWORD} characters`);
        startTransition(async () => {
            const r = await updateOwnerPassword(currentPassword, newPassword);
            if (r.error) return void toast.error(r.error);
            toast.success("Password changed. Every other browser was signed out.");
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
        });
    };

    return (
        <div className="space-y-8">
            <form onSubmit={saveName} className="space-y-4">
                <div>
                    <h3 className="text-lg font-semibold">Your details</h3>
                    <p className="mt-1 text-sm text-muted-foreground">The owner of this install</p>
                </div>
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-secondary">
                        <span className="text-sm font-semibold text-white">{initials}</span>
                    </div>
                    <div className="min-w-0 flex-1 space-y-2">
                        <Label htmlFor="full_name">Name</Label>
                        <Input id="full_name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" maxLength={80} disabled={isPending} />
                    </div>
                </div>
                <div className="space-y-2">
                    <Label>Email</Label>
                    <div className="flex items-center gap-2 rounded-lg border bg-muted/30 p-3">
                        <Mail className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm">{userEmail}</span>
                    </div>
                </div>
                <div className="flex justify-end">
                    <Button type="submit" disabled={isPending || name.trim() === (userName ?? "")}><Save className="mr-2 h-4 w-4" />Save name</Button>
                </div>
            </form>

            <div className="space-y-4 border-t pt-6">
                <div>
                    <h3 className="text-lg font-semibold">Change password</h3>
                    <p className="mt-1 text-sm text-muted-foreground">You sign in with this email and password</p>
                </div>
                <form onSubmit={changePassword} className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="current_password">Current password</Label>
                        <PasswordInput id="current_password" value={currentPassword} onChange={setCurrentPassword} placeholder="Enter current password" autoComplete="current-password" disabled={isPending} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="new_password">New password</Label>
                        <PasswordInput id="new_password" value={newPassword} onChange={setNewPassword} placeholder="Enter new password" autoComplete="new-password" disabled={isPending} />
                        <p className="text-xs text-muted-foreground">At least {MIN_PASSWORD} characters</p>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="confirm_password">Confirm new password</Label>
                        <PasswordInput id="confirm_password" value={confirmPassword} onChange={setConfirmPassword} placeholder="Confirm new password" autoComplete="new-password" disabled={isPending} />
                    </div>
                    <div className="flex justify-end">
                        <Button type="submit" disabled={isPending || !currentPassword || !newPassword || !confirmPassword}>
                            {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Key className="mr-2 h-4 w-4" />}
                            Update password
                        </Button>
                    </div>
                </form>
            </div>

            <div className="space-y-4 border-t pt-6">
                <h3 className="text-lg font-semibold">Session</h3>
                <div className="flex flex-wrap gap-3">
                    <form action={logout}>
                        <Button type="submit" variant="outline"><LogOut className="mr-2 h-4 w-4" />Sign out</Button>
                    </form>
                    <Button
                        type="button"
                        variant="outline"
                        disabled={isPending}
                        onClick={() => startTransition(async () => {
                            const r = await signOutEverywhereElse();
                            if (r.error) toast.error(r.error);
                            else toast.success("Signed out of every other browser");
                        })}
                    >
                        <LogOut className="mr-2 h-4 w-4" />Sign out other browsers
                    </Button>
                </div>
            </div>
        </div>
    );
}
