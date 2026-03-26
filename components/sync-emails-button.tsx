"use client"

import { useState, useTransition } from "react";
import { syncReceivedEmails } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { RefreshCw, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

export function SyncEmailsButton() {
    const [isPending, startTransition] = useTransition();
    const router = useRouter();

    const handleSync = () => {
        startTransition(async () => {
            const result = await syncReceivedEmails();
            if (result.error) {
                toast.error(result.error);
            } else {
                toast.success(result.success || "Emails synced successfully!");
                // Refresh the page to show updated emails
                router.refresh();
            }
        });
    };

    return (
        <Button
            onClick={handleSync}
            disabled={isPending}
            variant="outline"
        >
            {isPending ? (
                <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Syncing...
                </>
            ) : (
                <>
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Sync Emails from Resend
                </>
            )}
        </Button>
    );
}
