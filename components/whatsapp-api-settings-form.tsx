"use client"

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Save, Info, Copy, RefreshCw, Key } from "lucide-react";
import { saveWhatsAppApiSettings, regeneratePhoneSecret } from "@/app/whatsapp-actions";
import type { WhatsAppApiSettings } from "@/app/whatsapp-actions";

interface WhatsAppApiSettingsFormProps {
    initialSettings: WhatsAppApiSettings;
}

export function WhatsAppApiSettingsForm({ initialSettings }: WhatsAppApiSettingsFormProps) {
    const [isPending, startTransition] = useTransition();
    const [isRegenerating, setIsRegenerating] = useState(false);
    const [phoneSecret, setPhoneSecret] = useState<string | null>(null); // null means not yet revealed
    const [hasSecret] = useState(!!initialSettings.phone_secret);
    
    const handleSubmit = async (formData: FormData) => {
        startTransition(async () => {
            const result = await saveWhatsAppApiSettings(formData);
            if (result.error) {
                toast.error(result.error);
            } else {
                toast.success(result.success || "Settings saved successfully!");
            }
        });
    };

    // const handleCopySecret = async () => {
    //     if (!phoneSecret) {
    //         toast.error("Please regenerate the secret first to copy it");
    //         return;
    //     }
    //     try {
    //         await navigator.clipboard.writeText(phoneSecret);
    //         toast.success("Phone secret copied to clipboard!");
    //     } catch (error) {
    //         toast.error("Failed to copy to clipboard");
    //     }
    // };

    // const handleRegenerateSecret = async () => {
    //     setIsRegenerating(true);
    //     try {
    //         const result = await regeneratePhoneSecret();
    //         if (result.error) {
    //             toast.error(result.error);
    //         } else {
    //             setPhoneSecret(result.secret || '');
    //             toast.success(result.success || "Phone secret regenerated successfully!");
    //         }
    //     } catch (error) {
    //         toast.error("Failed to regenerate phone secret");
    //     } finally {
    //         setIsRegenerating(false);
    //     }
    // };

    return (
        <form action={handleSubmit} className="space-y-6">
            <div className="space-y-4">
                {/* Phone Secret Section */}
                {/* <div className="p-5 bg-gradient-to-br from-[#F8F9FC] to-white rounded-xl border-2 border-primary/20">
                    <div className="space-y-4">
                        <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-primary/10 to-[#25D366]/10 flex items-center justify-center">
                                <Key className="h-5 w-5 text-primary" />
                            </div>
                            <div>
                                <Label className="text-base font-semibold text-foreground">Phone Secret Key</Label>
                                <p className="text-sm text-muted-foreground mt-0.5">
                                    {phoneSecret 
                                        ? "Your secret is now visible. Copy it and store it securely." 
                                        : "Click 'Regenerate' to generate and reveal a new secret key"}
                                </p>
                            </div>
                        </div>
                        
                        <div className="flex gap-2">
                            <div className="flex-1">
                                <Input
                                    value={phoneSecret || (hasSecret ? "••••••••••••••••••••••••••••••••" : "")}
                                    readOnly
                                    className="font-mono text-sm bg-background"
                                    placeholder="Click regenerate to generate a new secret"
                                />
                            </div>
                            <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                onClick={handleCopySecret}
                                disabled={!phoneSecret}
                                title={phoneSecret ? "Copy to clipboard" : "Regenerate to reveal and copy"}
                            >
                                <Copy className="h-4 w-4" />
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={handleRegenerateSecret}
                                disabled={isRegenerating}
                            >
                                {isRegenerating ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        Regenerating...
                                    </>
                                ) : (
                                    <>
                                        <RefreshCw className="mr-2 h-4 w-4" />
                                        Regenerate
                                    </>
                                )}
                            </Button>
                        </div>
                    </div>
                </div> */}

                {/* Info Box */}
                <div className="p-4 bg-muted/50 rounded-lg border border-border">
                    <div className="flex items-start gap-3">
                        <Info className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                        <div className="space-y-1">
                            <p className="text-sm font-medium">How it works:</p>
                            <p className="text-sm text-muted-foreground">
                                The bot will send the specified number of messages within the time frame with a random 
                                cooldown delay after each message. Once the limit is reached, it will take a random break 
                                between the minimum and maximum break times before resuming.
                            </p>
                        </div>
                    </div>
                </div>

                {/* Message Count and Time Frame */}
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="message_count">
                            Message Count
                        </Label>
                        <Input
                            id="message_count"
                            name="message_count"
                            type="number"
                            min="1"
                            placeholder="100"
                            defaultValue={initialSettings.message_count || 100}
                            required
                        />
                        <p className="text-sm text-muted-foreground">
                            Number of messages to send within the time frame.
                        </p>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="time_frame_minutes">
                            Time Frame (minutes)
                        </Label>
                        <Input
                            id="time_frame_minutes"
                            name="time_frame_minutes"
                            type="number"
                            min="1"
                            placeholder="60"
                            defaultValue={initialSettings.time_frame_minutes || 60}
                            required
                        />
                        <p className="text-sm text-muted-foreground">
                            Time period in minutes (e.g., 60 for 1 hour).
                        </p>
                    </div>
                </div>

                {/* Cooldown After Every Send */}
                <div className="space-y-4 border-t pt-4">
                    <div>
                        <Label className="text-base font-semibold">Cooldown Configuration</Label>
                        <p className="text-sm text-muted-foreground mt-1">
                            Add a random delay after each individual message send to create a more natural sending pattern.
                        </p>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="cooldown_min_seconds">
                                Minimum Cooldown (seconds)
                            </Label>
                            <Input
                                id="cooldown_min_seconds"
                                name="cooldown_min_seconds"
                                type="number"
                                min="0"
                                placeholder="2"
                                defaultValue={initialSettings.cooldown_min_seconds || 2}
                                required
                            />
                            <p className="text-sm text-muted-foreground">
                                Minimum delay in seconds after each message.
                            </p>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="cooldown_max_seconds">
                                Maximum Cooldown (seconds)
                            </Label>
                            <Input
                                id="cooldown_max_seconds"
                                name="cooldown_max_seconds"
                                type="number"
                                min="0"
                                placeholder="5"
                                defaultValue={initialSettings.cooldown_max_seconds || 5}
                                required
                            />
                            <p className="text-sm text-muted-foreground">
                                Maximum delay in seconds after each message.
                            </p>
                        </div>
                    </div>
                </div>

                {/* Break Time Range */}
                <div className="space-y-4 border-t pt-4">
                    <div>
                        <Label className="text-base font-semibold">Break Configuration</Label>
                        <p className="text-sm text-muted-foreground mt-1">
                            After reaching the message limit, the bot will pause for a random duration 
                            between the minimum and maximum break times.
                        </p>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="break_min_minutes">
                                Minimum Break (minutes)
                            </Label>
                            <Input
                                id="break_min_minutes"
                                name="break_min_minutes"
                                type="number"
                                min="0"
                                placeholder="30"
                                defaultValue={initialSettings.break_min_minutes || 30}
                                required
                            />
                            <p className="text-sm text-muted-foreground">
                                Minimum break time in minutes.
                            </p>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="break_max_minutes">
                                Maximum Break (minutes)
                            </Label>
                            <Input
                                id="break_max_minutes"
                                name="break_max_minutes"
                                type="number"
                                min="0"
                                placeholder="60"
                                defaultValue={initialSettings.break_max_minutes || 60}
                                required
                            />
                            <p className="text-sm text-muted-foreground">
                                Maximum break time in minutes.
                            </p>
                        </div>
                    </div>
                </div>

                {/* Example */}
                <div className="p-3 bg-muted/30 rounded-md border">
                    <p className="text-sm font-medium mb-1">Example:</p>
                    <p className="text-sm text-muted-foreground">
                        With <strong>100 messages</strong> in <strong>60 minutes</strong>, <strong>2-5 seconds cooldown</strong>, 
                        and break time of <strong>30-60 minutes</strong>: The bot will send 100 messages over 1 hour 
                        with a random 2-5 second delay after each message, then pause for a random duration between 30-60 minutes 
                        before starting the next batch.
                    </p>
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
