"use client"

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Mail, Clock, ChevronLeft, ChevronRight, Circle } from "lucide-react";
import { markEmailAsRead } from "@/app/actions";
import { toast } from "sonner";

function formatDistanceToNow(date: Date, options?: { addSuffix?: boolean }): string {
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    let result = '';
    if (diffInSeconds < 60) {
        result = 'now';
    } else if (diffInSeconds < 3600) {
        result = `${Math.floor(diffInSeconds / 60)}m`;
    } else if (diffInSeconds < 86400) {
        result = `${Math.floor(diffInSeconds / 3600)}h`;
    } else if (diffInSeconds < 604800) {
        result = `${Math.floor(diffInSeconds / 86400)}d`;
    } else {
        result = `${Math.floor(diffInSeconds / 604800)}w`;
    }

    return options?.addSuffix ? `${result} ago` : result;
}

interface InboxEmail {
    id: string;
    from_email: string;
    from_name: string | null;
    subject: string | null;
    text_content: string | null;
    received_at: string;
    read_at: string | null;
}

interface InboxEmailListProps {
    emails: InboxEmail[];
    total: number;
    page: number;
    pageSize: number;
    onEmailClick: (emailId: string) => void;
    selectedEmail: string;
    selectedEmailId?: string | null;
}

export function InboxEmailList({ emails, total, page, pageSize, onEmailClick, selectedEmail, selectedEmailId }: InboxEmailListProps) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [isMounted, setIsMounted] = useState(false);

    const totalPages = Math.ceil(total / pageSize);
    const hasNextPage = page < totalPages;
    const hasPrevPage = page > 1;

    useEffect(() => {
        setIsMounted(true);
    }, []);

    const handlePageChange = (newPage: number) => {
        const params = new URLSearchParams(searchParams.toString());
        params.set('page', newPage.toString());
        router.push(`/inbox?${params.toString()}`);
    };

    const handleEmailClick = async (email: InboxEmail) => {
        // Mark as read if not already read
        if (!email.read_at) {
            const result = await markEmailAsRead(email.id);
            if (result.error) {
                toast.error(result.error);
            }
        }
        onEmailClick(email.id);
    };

    if (emails.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-12 px-4">
                <div className="w-12 h-12 rounded-full bg-muted/50 flex items-center justify-center mb-3">
                    <Mail className="h-6 w-6 text-muted-foreground/40" />
                </div>
                <p className="text-sm font-medium text-muted-foreground mb-1">No emails yet</p>
                <p className="text-xs text-muted-foreground/70 text-center">
                    Emails will appear here when received
                </p>
            </div>
        );
    }

    return (
        <div className="divide-y divide-border/50">
            {emails.map((email) => {
                const isUnread = !email.read_at;
                const isSelected = email.id === selectedEmailId;
                const senderName = email.from_name || email.from_email.split('@')[0];
                const preview = email.text_content
                    ? email.text_content.substring(0, 60).trim() + (email.text_content.length > 60 ? '...' : '')
                    : 'No preview';

                return (
                    <div
                        key={email.id}
                        onClick={() => handleEmailClick(email)}
                        className={`
                            relative px-4 py-3 cursor-pointer transition-all duration-150
                            ${isSelected
                                ? 'bg-primary/10 border-l-2 border-l-primary'
                                : 'hover:bg-muted/50 border-l-2 border-l-transparent'
                            }
                            ${isUnread ? 'bg-primary/5' : ''}
                        `}
                    >
                        {/* Unread Indicator */}
                        {isUnread && (
                            <div className="absolute left-1.5 top-1/2 -translate-y-1/2">
                                <Circle className="h-2 w-2 fill-primary text-primary" />
                            </div>
                        )}

                        <div className="flex items-start justify-between gap-2 mb-1">
                            <span className={`
                                text-sm truncate flex-1
                                ${isUnread ? 'font-semibold text-foreground' : 'font-medium text-foreground/80'}
                            `}>
                                {senderName}
                            </span>
                            <span className="text-[10px] text-muted-foreground whitespace-nowrap flex items-center gap-1">
                                <Clock className="h-2.5 w-2.5" />
                                {isMounted ? formatDistanceToNow(new Date(email.received_at)) : '...'}
                            </span>
                        </div>

                        <p className={`
                            text-xs mb-1 line-clamp-1
                            ${isUnread ? 'font-medium text-foreground/90' : 'text-foreground/70'}
                        `}>
                            {email.subject || '(No Subject)'}
                        </p>

                        <p className="text-[11px] text-muted-foreground/70 line-clamp-1">
                            {preview}
                        </p>
                    </div>
                );
            })}

            {/* Compact Pagination */}
            {totalPages > 1 && (
                <div className="flex items-center justify-between px-4 py-3 bg-muted/30">
                    <span className="text-[10px] text-muted-foreground">
                        {((page - 1) * pageSize) + 1}-{Math.min(page * pageSize, total)} of {total}
                    </span>
                    <div className="flex items-center gap-1">
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            onClick={(e) => {
                                e.stopPropagation();
                                handlePageChange(page - 1);
                            }}
                            disabled={!hasPrevPage}
                        >
                            <ChevronLeft className="h-3.5 w-3.5" />
                        </Button>
                        <span className="text-[10px] text-muted-foreground px-1">
                            {page}/{totalPages}
                        </span>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            onClick={(e) => {
                                e.stopPropagation();
                                handlePageChange(page + 1);
                            }}
                            disabled={!hasNextPage}
                        >
                            <ChevronRight className="h-3.5 w-3.5" />
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}
