"use client"

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Save, Info } from "lucide-react";
import { saveWhatsAppSettings } from "@/app/whatsapp-actions";
import type { WhatsAppSettings } from "@/app/whatsapp-actions";

interface WhatsAppSettingsFormProps {
    initialSettings: WhatsAppSettings;
}

export function WhatsAppSettingsForm({ initialSettings }: WhatsAppSettingsFormProps) {
    const [isPending, startTransition] = useTransition();
    
    const handleSubmit = async (formData: FormData) => {
        startTransition(async () => {
            const result = await saveWhatsAppSettings(formData);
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
                {/* Info Box */}
                <div className="p-4 bg-muted/50 rounded-lg border border-border">
                    <div className="flex items-start gap-3">
                        <Info className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
                        <div className="space-y-1">
                            <p className="text-sm font-medium">How it works:</p>
                            <p className="text-sm text-muted-foreground">
                                The bot will send the specified number of messages within the time frame. 
                                Once the limit is reached, it will take a random break between the minimum 
                                and maximum break times before resuming.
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
                                placeholder="5"
                                defaultValue={initialSettings.break_min_minutes || 5}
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
                                placeholder="15"
                                defaultValue={initialSettings.break_max_minutes || 15}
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
                        With <strong>100 messages</strong> in <strong>60 minutes</strong> and break time 
                        of <strong>5-15 minutes</strong>: The bot will send 100 messages over 1 hour, 
                        then pause for a random duration between 5-15 minutes before starting the next batch.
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
