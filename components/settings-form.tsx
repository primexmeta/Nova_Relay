"use client"

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff, Loader2, Save } from "lucide-react";

interface SettingsFormProps {
    initialSettings: Record<string, string>;
    saveAction: (formData: FormData) => Promise<{ error?: string; success?: string }>;
}

export function SettingsForm({ initialSettings, saveAction }: SettingsFormProps) {
    const [isPending, startTransition] = useTransition();
    const [showResendKey, setShowResendKey] = useState(false);
    const [showIngestKey, setShowIngestKey] = useState(false);
    
    // State for live preview
    const [displayName, setDisplayName] = useState(initialSettings.email_display_name || '');
    const [emailUser, setEmailUser] = useState(initialSettings.email_user || '');
    const [emailDomain, setEmailDomain] = useState(initialSettings.email_domain || '');
    
    // Generate preview
    const emailPreview = emailUser && emailDomain
        ? displayName 
            ? `${displayName} <${emailUser}@${emailDomain}>`
            : `${emailUser}@${emailDomain}`
        : 'Enter email details to see preview';

    const handleSubmit = async (formData: FormData) => {
        startTransition(async () => {
            const result = await saveAction(formData);
            if (result.error) {
                toast.error(result.error);
            } else {
                toast.success(result.success || "Settings saved successfully!");
            }
        });
    };

    return (
        <form action={handleSubmit} className="space-y-6">
            <div className="space-y-4">
                <div className="space-y-4 border-b pb-4">
                    <div>
                        <Label className="text-base font-semibold">From Email Configuration</Label>
                        <p className="text-sm text-muted-foreground mt-1">
                            Configure the email address that will appear as the sender. Must be from a verified domain in Resend.
                        </p>
                    </div>
                    
                    <div className="space-y-2">
                        <Label htmlFor="email_display_name">
                            Display Name
                        </Label>
                        <Input
                            id="email_display_name"
                            name="email_display_name"
                            type="text"
                            placeholder="PrimeX Meta"
                            defaultValue={initialSettings.email_display_name || ''}
                            onChange={(e) => setDisplayName(e.target.value)}
                        />
                        <p className="text-sm text-muted-foreground">
                            The name that will appear as the sender (e.g., "PrimeX Meta").
                        </p>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="email_user">
                                Email User
                            </Label>
                            <Input
                                id="email_user"
                                name="email_user"
                                type="text"
                                placeholder="no-reply"
                                defaultValue={initialSettings.email_user || ''}
                                required
                                onChange={(e) => setEmailUser(e.target.value)}
                            />
                            <p className="text-sm text-muted-foreground">
                                The part before @ (e.g., "no-reply").
                            </p>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="email_domain">
                                Email Domain
                            </Label>
                            <Input
                                id="email_domain"
                                name="email_domain"
                                type="text"
                                placeholder="primexmeta.com"
                                defaultValue={initialSettings.email_domain || ''}
                                required
                                onChange={(e) => setEmailDomain(e.target.value)}
                            />
                            <p className="text-sm text-muted-foreground">
                                The domain part (e.g., "primexmeta.com").
                            </p>
                        </div>
                    </div>

                    <div className="p-3 bg-muted/50 rounded-md border">
                        <p className="text-sm font-medium mb-1">Live Preview:</p>
                        <p className="text-sm text-muted-foreground font-mono break-all">
                            {emailPreview}
                        </p>
                    </div>
                </div>

                <div className="space-y-2">
                    <Label htmlFor="resend_api_key">
                        Resend API Key
                    </Label>
                    <div className="relative">
                        <Input
                            id="resend_api_key"
                            name="resend_api_key"
                            type={showResendKey ? "text" : "password"}
                            placeholder="re_xxxxxxxxxxxxx"
                            defaultValue={initialSettings.resend_api_key || ''}
                            required
                            className="pr-10"
                        />
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                            onClick={() => setShowResendKey(!showResendKey)}
                        >
                            {showResendKey ? (
                                <EyeOff className="h-4 w-4 text-muted-foreground" />
                            ) : (
                                <Eye className="h-4 w-4 text-muted-foreground" />
                            )}
                        </Button>
                    </div>
                    <p className="text-sm text-muted-foreground">
                        Your Resend API key for sending emails. Get it from your Resend dashboard.
                    </p>
                </div>

                <div className="space-y-2">
                    <Label htmlFor="ingest_api_key">
                        Ingest API Key
                    </Label>
                    <div className="relative">
                        <Input
                            id="ingest_api_key"
                            name="ingest_api_key"
                            type={showIngestKey ? "text" : "password"}
                            placeholder="Enter your ingest API key"
                            defaultValue={initialSettings.ingest_api_key || ''}
                            className="pr-10"
                        />
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                            onClick={() => setShowIngestKey(!showIngestKey)}
                        >
                            {showIngestKey ? (
                                <EyeOff className="h-4 w-4 text-muted-foreground" />
                            ) : (
                                <Eye className="h-4 w-4 text-muted-foreground" />
                            )}
                        </Button>
                    </div>
                    <p className="text-sm text-muted-foreground">
                        API key for ingesting webhook events and analytics data (optional).
                    </p>
                </div>

                <div className="space-y-4 border-t pt-4">
                    <div>
                        <Label className="text-base font-semibold">Dashboard Configuration</Label>
                        <p className="text-sm text-muted-foreground mt-1">
                            Configure your dashboard domain settings.
                        </p>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="dashboard_domain">
                            Dashboard Domain
                        </Label>
                        <Input
                            id="dashboard_domain"
                            name="dashboard_domain"
                            type="text"
                            placeholder="https://dashboard.example.com"
                            defaultValue={initialSettings.dashboard_domain || ''}
                        />
                        <p className="text-sm text-muted-foreground">
                            The domain URL for your dashboard (e.g., "https://dashboard.example.com").
                        </p>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="backend_url">
                            Backend URL
                        </Label>
                        <Input
                            id="backend_url"
                            name="backend_url"
                            type="text"
                            placeholder="https://api.example.com"
                            defaultValue={initialSettings.backend_url || ''}
                        />
                        <p className="text-sm text-muted-foreground">
                            The URL for your backend API (e.g., "https://api.example.com").
                        </p>
                    </div>
                </div>
            </div>

            <div className="flex justify-end">
                <Button type="submit" disabled={isPending}>
                    {isPending ? (
                        <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Saving...
                        </>
                    ) : (
                        <>
                            <Save className="mr-2 h-4 w-4" />
                            Save Settings
                        </>
                    )}
                </Button>
            </div>
        </form>
    );
}
