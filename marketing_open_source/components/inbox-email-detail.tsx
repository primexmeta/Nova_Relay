"use client"

import { useEffect, useState, useTransition } from "react";
import { getInboxEmailById, markEmailAsRead, deleteInboxEmail, replyToEmail } from "@/app/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
    DialogClose,
} from "@/components/ui/dialog";
import { Loader2, Mail, Clock, User, ArrowRight, Paperclip, Trash2, Reply, Send, X } from "lucide-react";
import { toast } from "sonner";

function formatDistanceToNow(date: Date, options?: { addSuffix?: boolean }): string {
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    let result = '';
    if (diffInSeconds < 60) {
        result = 'just now';
    } else if (diffInSeconds < 3600) {
        result = `${Math.floor(diffInSeconds / 60)} minute${Math.floor(diffInSeconds / 60) !== 1 ? 's' : ''}`;
    } else if (diffInSeconds < 86400) {
        result = `${Math.floor(diffInSeconds / 3600)} hour${Math.floor(diffInSeconds / 3600) !== 1 ? 's' : ''}`;
    } else if (diffInSeconds < 604800) {
        result = `${Math.floor(diffInSeconds / 86400)} day${Math.floor(diffInSeconds / 86400) !== 1 ? 's' : ''}`;
    } else {
        result = `${Math.floor(diffInSeconds / 604800)} week${Math.floor(diffInSeconds / 604800) !== 1 ? 's' : ''}`;
    }

    return options?.addSuffix ? `${result} ago` : result;
}

function formatDate(date: Date): string {
    return date.toLocaleString('en-US', {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

const EMAIL_FRAME_HEAD = `<base target="_blank"><style>
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; font-size: 14px; line-height: 1.6; color: #1f2937; overflow-wrap: anywhere; }
  img { max-width: 100%; height: auto; }
  a { color: #1BA4E5; }
</style>`;

// Received email HTML comes from outside senders, so it is rendered in a
// sandboxed iframe: without allow-scripts nothing in it can run in the dashboard.
function EmailHtmlFrame({ html }: { html: string }) {
    const [height, setHeight] = useState(300);

    return (
        <iframe
            title="Email content"
            sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            srcDoc={`<!doctype html><html><head>${EMAIL_FRAME_HEAD}</head><body>${html}</body></html>`}
            className="w-full border-0"
            style={{ height }}
            onLoad={(e) => {
                // allow-same-origin (still no scripts) lets us size the frame to its content
                const doc = e.currentTarget.contentDocument;
                if (doc) setHeight(doc.documentElement.scrollHeight);
            }}
        />
    );
}

interface InboxEmailDetailProps {
    emailId: string;
    onEmailDeleted?: () => void;
}

export function InboxEmailDetail({ emailId, onEmailDeleted }: InboxEmailDetailProps) {
    const [email, setEmail] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isDeleting, setIsDeleting] = useState(false);
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [showReplyForm, setShowReplyForm] = useState(false);
    const [replyContent, setReplyContent] = useState('');
    const [isSendingReply, setIsSendingReply] = useState(false);
    const [isPending, startTransition] = useTransition();
    const [isMounted, setIsMounted] = useState(false);
    
    useEffect(() => {
        setIsMounted(true);
    }, []);

    useEffect(() => {
        async function fetchEmail() {
            setIsLoading(true);
            setShowReplyForm(false);
            setReplyContent('');
            try {
                const emailData = await getInboxEmailById(emailId);
                setEmail(emailData);

                // Mark as read if not already read
                if (emailData && !emailData.read_at) {
                    startTransition(async () => {
                        const result = await markEmailAsRead(emailId);
                        if (result.error) {
                            toast.error(result.error);
                        }
                    });
                }
            } catch (error) {
                toast.error('Failed to load email');
                console.error(error);
            } finally {
                setIsLoading(false);
            }
        }
        fetchEmail();
    }, [emailId]);

    const handleDelete = async () => {
        setIsDeleting(true);
        try {
            const result = await deleteInboxEmail(emailId);
            if (result.error) {
                toast.error(result.error);
            } else {
                toast.success(result.success);
                setShowDeleteDialog(false);
                onEmailDeleted?.();
            }
        } catch (error) {
            toast.error('Failed to delete email');
            console.error(error);
        } finally {
            setIsDeleting(false);
        }
    };

    const handleSendReply = async () => {
        if (!replyContent.trim()) {
            toast.error('Please enter a reply message');
            return;
        }

        if (!email?.to_email) {
            toast.error('No from address available to send the reply');
            return;
        }

        setIsSendingReply(true);
        try {
            const result = await replyToEmail({
                originalEmailId: emailId,
                replyContent: replyContent.trim(),
                fromEmail: email.to_email, // Reply from the inbox email address
            });

            if (result.error) {
                toast.error(result.error);
            } else {
                toast.success(result.success);
                setShowReplyForm(false);
                setReplyContent('');
            }
        } catch (error) {
            toast.error('Failed to send reply');
            console.error(error);
        } finally {
            setIsSendingReply(false);
        }
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-full min-h-[400px]">
                <div className="flex flex-col items-center gap-3">
                    <Loader2 className="h-8 w-8 animate-spin text-primary/60" />
                    <p className="text-sm text-muted-foreground">Loading email...</p>
                </div>
            </div>
        );
    }

    if (!email) {
        return (
            <div className="flex flex-col items-center justify-center h-full min-h-[400px] py-16">
                <div className="w-14 h-14 rounded-full bg-destructive/10 flex items-center justify-center mb-4">
                    <Mail className="h-7 w-7 text-destructive/50" />
                </div>
                <h3 className="text-lg font-semibold mb-1">Email Not Found</h3>
                <p className="text-sm text-muted-foreground">
                    The email you're looking for doesn't exist
                </p>
            </div>
        );
    }

    const isUnread = !email.read_at;
    const hasAttachments = email.attachments && Array.isArray(email.attachments) && email.attachments.length > 0;
    const replyToAddress = email.reply_to || email.from_email;

    return (
        <div className="h-full flex flex-col">
            {/* Email Header */}
            <div className="px-6 py-4 border-b bg-muted/20">
                <div className="flex items-start justify-between gap-4 mb-3">
                    <h2 className="text-xl font-semibold leading-tight flex-1">
                        {email.subject || '(No Subject)'}
                    </h2>
                    <div className="flex items-center gap-1 shrink-0">
                        {isUnread && (
                            <Badge variant="default" className="mr-1">New</Badge>
                        )}
                        {/* Reply Button */}
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-primary hover:bg-primary/10"
                            onClick={() => setShowReplyForm(!showReplyForm)}
                        >
                            <Reply className="h-4 w-4" />
                        </Button>
                        {/* Delete Button */}
                        <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
                            <DialogTrigger asChild>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </DialogTrigger>
                            <DialogContent>
                                <DialogHeader>
                                    <DialogTitle>Delete Email</DialogTitle>
                                    <DialogDescription>
                                        Are you sure you want to delete this email? This action cannot be undone.
                                    </DialogDescription>
                                </DialogHeader>
                                <DialogFooter className="gap-2 sm:gap-0">
                                    <DialogClose asChild>
                                        <Button variant="outline">Cancel</Button>
                                    </DialogClose>
                                    <Button
                                        variant="destructive"
                                        onClick={handleDelete}
                                        disabled={isDeleting}
                                    >
                                        {isDeleting ? (
                                            <>
                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                Deleting...
                                            </>
                                        ) : (
                                            <>
                                                <Trash2 className="mr-2 h-4 w-4" />
                                                Delete
                                            </>
                                        )}
                                    </Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-4 text-sm">
                    {/* From */}
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center shrink-0">
                            <User className="h-4 w-4 text-primary" />
                        </div>
                        <div className="min-w-0">
                            <p className="font-medium truncate">
                                {email.from_name || email.from_email.split('@')[0]}
                            </p>
                            <p className="text-xs text-muted-foreground truncate">{email.from_email}</p>
                        </div>
                    </div>

                    {/* Arrow */}
                    <ArrowRight className="h-4 w-4 text-muted-foreground hidden sm:block shrink-0" />

                    {/* To */}
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-muted/50 flex items-center justify-center shrink-0">
                            <Mail className="h-4 w-4 text-muted-foreground" />
                        </div>
                        <div className="min-w-0">
                            <p className="font-medium truncate">
                                {email.to_name || email.to_email?.split('@')[0] || 'Me'}
                            </p>
                            <p className="text-xs text-muted-foreground truncate">{email.to_email}</p>
                        </div>
                    </div>
                </div>

                {/* Time & Attachments */}
                <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground">
                    <div className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" />
                        <span>{isMounted ? formatDate(new Date(email.received_at)) : '...'}</span>
                        {isMounted && (
                            <span className="text-muted-foreground/60">
                                ({formatDistanceToNow(new Date(email.received_at), { addSuffix: true })})
                            </span>
                        )}
                    </div>
                    {hasAttachments && (
                        <>
                            <span className="text-muted-foreground/40">•</span>
                            <div className="flex items-center gap-1.5">
                                <Paperclip className="h-3.5 w-3.5" />
                                <span>{email.attachments.length} attachment{email.attachments.length !== 1 ? 's' : ''}</span>
                            </div>
                        </>
                    )}
                </div>
            </div>

            {/* Reply Form */}
            {showReplyForm && (
                <div className="px-6 py-4 border-b bg-primary/5">
                    <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                            <Reply className="h-4 w-4 text-primary" />
                            <span className="font-medium text-sm">Reply to</span>
                            <span className="text-sm text-muted-foreground">{replyToAddress}</span>
                        </div>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            onClick={() => {
                                setShowReplyForm(false);
                                setReplyContent('');
                            }}
                        >
                            <X className="h-4 w-4" />
                        </Button>
                    </div>
                    <Textarea
                        placeholder="Write your reply..."
                        value={replyContent}
                        onChange={(e) => setReplyContent(e.target.value)}
                        className="min-h-[120px] mb-3 bg-background resize-none"
                        disabled={isSendingReply}
                    />
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-muted-foreground">
                            Sending from: <span className="font-medium">{email.to_email}</span>
                        </p>
                        <Button
                            onClick={handleSendReply}
                            disabled={isSendingReply || !replyContent.trim()}
                            size="sm"
                            className="gap-2"
                        >
                            {isSendingReply ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Sending...
                                </>
                            ) : (
                                <>
                                    <Send className="h-4 w-4" />
                                    Send Reply
                                </>
                            )}
                        </Button>
                    </div>
                </div>
            )}

            {/* Email Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
                {email.html_content ? (
                    <EmailHtmlFrame html={email.html_content} />
                ) : email.text_content ? (
                    <div className="whitespace-pre-wrap text-sm leading-relaxed">
                        {email.text_content}
                    </div>
                ) : (
                    <div className="flex items-center justify-center py-12">
                        <p className="text-muted-foreground text-sm">No content available</p>
                    </div>
                )}

                {/* Attachments */}
                {hasAttachments && (
                    <div className="mt-6 pt-6 border-t">
                        <div className="flex items-center gap-2 mb-3">
                            <Paperclip className="h-4 w-4 text-muted-foreground" />
                            <h4 className="font-semibold text-sm">Attachments</h4>
                            <Badge variant="secondary" className="text-xs">{email.attachments.length}</Badge>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {email.attachments.map((attachment: any, index: number) => (
                                <div
                                    key={index}
                                    className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg border border-border/50 hover:bg-muted/50 transition-colors"
                                >
                                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                                        <Paperclip className="h-5 w-5 text-primary" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-medium truncate">
                                            {attachment.filename || `Attachment ${index + 1}`}
                                        </p>
                                        {attachment.size && (
                                            <p className="text-xs text-muted-foreground">
                                                {(attachment.size / 1024).toFixed(1)} KB
                                            </p>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
