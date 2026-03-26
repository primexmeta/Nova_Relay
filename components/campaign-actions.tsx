"use client"

import { useTransition } from "react";
import { toast } from "sonner";
import { rescheduleCampaign, pauseCampaign, resumeCampaign } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { RefreshCcw, Send, Pause, Play } from "lucide-react";

export function CampaignActions({ campaignId, campaignStatus }: { campaignId: string; campaignStatus: string }) {
    const [isPending, startTransition] = useTransition();

    const handleReschedule = (option: 'all' | 'failed_only') => {
        startTransition(() => {
            const promise = rescheduleCampaign(campaignId, option);
            toast.promise(promise, {
                loading: "Re-scheduling campaign...",
                success: (data) => data.success || "Success!",
                error: (data) => data.error || "An error occurred.",
            });
        });
    };

    const handlePause = () => {
        startTransition(() => {
            const promise = pauseCampaign(campaignId);
            toast.promise(promise, {
                loading: "Pausing campaign...",
                success: (data) => data.success || "Campaign paused!",
                error: (data) => data.error || "An error occurred.",
            });
        });
    };

    const handleResume = () => {
        startTransition(() => {
            const promise = resumeCampaign(campaignId);
            toast.promise(promise, {
                loading: "Resuming campaign...",
                success: (data) => data.success || "Campaign resumed!",
                error: (data) => data.error || "An error occurred.",
            });
        });
    };

    const canPause = campaignStatus === 'scheduled' || campaignStatus === 'processing';
    const canResume = campaignStatus === 'paused';

    return (
        <div className="flex flex-wrap items-center gap-4">
            {canPause && (
                <Button variant="outline" onClick={handlePause} disabled={isPending}>
                    <Pause className="mr-2 h-4 w-4" />
                    Pause Campaign
                </Button>
            )}
            {canResume && (
                <Button variant="outline" onClick={handleResume} disabled={isPending}>
                    <Play className="mr-2 h-4 w-4" />
                    Resume Campaign
                </Button>
            )}
            <Button variant="outline" onClick={() => handleReschedule('failed_only')} disabled={isPending}>
                <RefreshCcw className="mr-2 h-4 w-4" />
                Retry Failed & Pending
            </Button>
            <Button onClick={() => handleReschedule('all')} disabled={isPending}>
                <Send className="mr-2 h-4 w-4" />
                Re-send to All
            </Button>
        </div>
    );
}