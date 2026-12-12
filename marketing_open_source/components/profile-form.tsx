"use client"

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Save, Mail, Key } from "lucide-react";

interface ProfileFormProps {
    userEmail?: string;
    userName: string;
}

export function ProfileForm({ userEmail, userName }: ProfileFormProps) {
    const [isPending, startTransition] = useTransition();
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');

    const handlePasswordReset = async (e: React.FormEvent) => {
        e.preventDefault();

        if (newPassword !== confirmPassword) {
            toast.error("New passwords don't match");
            return;
        }

        if (newPassword.length < 8) {
            toast.error("Password must be at least 8 characters long");
            return;
        }

        startTransition(async () => {
            // TODO: Implement password reset via Supabase
            toast.info("Password reset functionality coming soon");
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
        });
    };

    return (
        <div className="space-y-8">
            {/* User Information */}
            <div className="space-y-4">
                <div>
                    <h3 className="text-lg font-semibold">User Information</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                        Your account details
                    </p>
                </div>

                <div className="space-y-4">
                    <div className="space-y-2">
                        <Label>Name</Label>
                        <div className="flex items-center gap-3 p-3 border rounded-lg bg-muted/30">
                            <div className="h-10 w-10 rounded-full bg-gradient-to-br from-primary to-secondary flex items-center justify-center">
                                <span className="text-sm font-semibold text-white">
                                    {userName.split(' ').map(n => n[0]).join('').toUpperCase()}
                                </span>
                            </div>
                            <div>
                                <p className="text-sm font-medium">{userName}</p>
                                <p className="text-xs text-muted-foreground">Account Owner</p>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label>Email</Label>
                        <div className="flex items-center gap-2 p-3 border rounded-lg bg-muted/30">
                            <Mail className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm">{userEmail}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Password Reset */}
            <div className="space-y-4 border-t pt-6">
                <div>
                    <h3 className="text-lg font-semibold">Change Password</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                        Update your account password
                    </p>
                </div>

                <form onSubmit={handlePasswordReset} className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="current_password">Current Password</Label>
                        <Input
                            id="current_password"
                            type="password"
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            placeholder="Enter current password"
                            disabled={isPending}
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="new_password">New Password</Label>
                        <Input
                            id="new_password"
                            type="password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="Enter new password"
                            disabled={isPending}
                        />
                        <p className="text-xs text-muted-foreground">
                            Password must be at least 8 characters long
                        </p>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="confirm_password">Confirm New Password</Label>
                        <Input
                            id="confirm_password"
                            type="password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Confirm new password"
                            disabled={isPending}
                        />
                    </div>

                    <div className="flex justify-end">
                        <Button 
                            type="submit" 
                            disabled={isPending || !currentPassword || !newPassword || !confirmPassword}
                        >
                            {isPending ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    Updating...
                                </>
                            ) : (
                                <>
                                    <Key className="mr-2 h-4 w-4" />
                                    Update Password
                                </>
                            )}
                        </Button>
                    </div>
                </form>
            </div>

            {/* Account Actions */}
            <div className="space-y-4 border-t pt-6">
                <div>
                    <h3 className="text-lg font-semibold">Account Actions</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                        Manage your account settings
                    </p>
                </div>

                <div className="flex gap-3">
                    <Button 
                        variant="outline" 
                        onClick={() => {
                            window.location.href = '/login';
                        }}
                    >
                        Sign Out
                    </Button>
                </div>
            </div>
        </div>
    );
}
