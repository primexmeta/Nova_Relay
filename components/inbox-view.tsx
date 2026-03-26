"use client"

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { InboxEmailList } from "@/components/inbox-email-list";
import { InboxEmailDetail } from "@/components/inbox-email-detail";
import { Mail, ChevronLeft, Inbox, RefreshCw } from "lucide-react";

interface ReceivingEmail {
    email: string;
    name: string;
}

interface InboxData {
    emails: any[];
    total: number;
    page: number;
    pageSize: number;
}

interface InboxViewProps {
    receivingEmails: ReceivingEmail[];
    selectedEmail: string;
    inboxData: InboxData;
    unreadCount: number;
    initialEmailId?: string | null;
}

export function InboxView({ receivingEmails, selectedEmail, inboxData, unreadCount, initialEmailId }: InboxViewProps) {
    const router = useRouter();
    const searchParams = useSearchParams();

    // Auto-select first email if none selected and emails exist
    const getDefaultEmailId = () => {
        if (initialEmailId) return initialEmailId;
        if (inboxData.emails.length > 0) return inboxData.emails[0].id;
        return null;
    };

    const [selectedEmailId, setSelectedEmailId] = useState<string | null>(getDefaultEmailId());

    // Update selected email when inbox data changes (e.g., when switching email accounts)
    useEffect(() => {
        if (!selectedEmailId && inboxData.emails.length > 0) {
            setSelectedEmailId(inboxData.emails[0].id);
        } else if (selectedEmailId && !inboxData.emails.find(e => e.id === selectedEmailId)) {
            // Selected email not in current list, select first one
            setSelectedEmailId(inboxData.emails.length > 0 ? inboxData.emails[0].id : null);
        }
    }, [inboxData.emails, selectedEmailId]);

    const handleEmailSelect = (email: string) => {
        const params = new URLSearchParams();
        params.set('email', email);
        params.delete('emailId');
        router.push(`/inbox?${params.toString()}`);
        setSelectedEmailId(null);
    };

    const handleEmailClick = (emailId: string) => {
        const params = new URLSearchParams(searchParams.toString());
        params.set('emailId', emailId);
        router.push(`/inbox?${params.toString()}`);
        setSelectedEmailId(emailId);
    };

    // Mobile back to list
    const handleBackToList = () => {
        setSelectedEmailId(null);
    };

    // Handle email deletion - select next email in list
    const handleEmailDeleted = () => {
        const currentIndex = inboxData.emails.findIndex(e => e.id === selectedEmailId);
        let nextEmailId: string | null = null;

        if (inboxData.emails.length > 1) {
            // Try to select the next email, or the previous one if we're at the end
            if (currentIndex < inboxData.emails.length - 1) {
                nextEmailId = inboxData.emails[currentIndex + 1].id;
            } else if (currentIndex > 0) {
                nextEmailId = inboxData.emails[currentIndex - 1].id;
            }
        }

        setSelectedEmailId(nextEmailId);
        // Refresh to update the list
        router.refresh();
    };

    // Get current selected email data
    const currentEmail = inboxData.emails.find(e => e.id === selectedEmailId);

    return (
        <div className="space-y-5">
            {/* Email Selector - Compact Header */}
            <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3 flex-1 min-w-[280px]">
                    {receivingEmails.length === 0 ? (
                        <div className="p-3 border rounded-lg bg-muted/30 text-sm text-muted-foreground flex items-center gap-2 w-full">
                            <Mail className="h-4 w-4" />
                            No receiving emails configured
                        </div>
                    ) : (
                        <Select
                            value={selectedEmail}
                            onValueChange={handleEmailSelect}
                        >
                            <SelectTrigger className="w-full max-w-sm bg-background">
                                <SelectValue placeholder="Choose an email address" />
                            </SelectTrigger>
                            <SelectContent>
                                {receivingEmails.map((email) => (
                                    <SelectItem key={email.email} value={email.email}>
                                        <div className="flex items-center gap-2">
                                            <Mail className="h-4 w-4 text-muted-foreground" />
                                            <span className="font-medium">{email.email}</span>
                                        </div>
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}
                </div>

                {/* Stats */}
                <div className="flex items-center gap-3">
                    {selectedEmail && (
                        <>
                            <Badge variant="outline" className="font-normal px-3 py-1">
                                {inboxData.total} {inboxData.total === 1 ? 'email' : 'emails'}
                            </Badge>
                            {unreadCount > 0 && (
                                <Badge className="bg-primary text-primary-foreground px-3 py-1">
                                    {unreadCount} unread
                                </Badge>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* Main Content - Split View */}
            {selectedEmail ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[600px]">
                    {/* Email List Panel */}
                    <div className={`
                        lg:col-span-4 xl:col-span-3
                        ${selectedEmailId ? 'hidden lg:block' : 'block'}
                    `}>
                        <div className="bg-muted/20 rounded-xl border overflow-hidden h-full">
                            <div className="p-3 border-b bg-background/80 backdrop-blur-sm sticky top-0">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <Inbox className="h-4 w-4 text-primary" />
                                        <span className="font-semibold text-sm">Messages</span>
                                    </div>
                                    <Badge variant="secondary" className="text-xs">
                                        {inboxData.total}
                                    </Badge>
                                </div>
                            </div>
                            <div className="overflow-y-auto max-h-[calc(600px-48px)]">
                                <InboxEmailList
                                    emails={inboxData.emails}
                                    total={inboxData.total}
                                    page={inboxData.page}
                                    pageSize={inboxData.pageSize}
                                    onEmailClick={handleEmailClick}
                                    selectedEmail={selectedEmail}
                                    selectedEmailId={selectedEmailId}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Email Detail Panel */}
                    <div className={`
                        lg:col-span-8 xl:col-span-9
                        ${!selectedEmailId ? 'hidden lg:block' : 'block'}
                    `}>
                        {/* Mobile Back Button */}
                        <div className="lg:hidden mb-3">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={handleBackToList}
                                className="text-muted-foreground hover:text-foreground"
                            >
                                <ChevronLeft className="h-4 w-4 mr-1" />
                                Back to list
                            </Button>
                        </div>

                        <div className="bg-background rounded-xl border h-full overflow-hidden">
                            {selectedEmailId ? (
                                <InboxEmailDetail emailId={selectedEmailId} onEmailDeleted={handleEmailDeleted} />
                            ) : (
                                <div className="flex flex-col items-center justify-center h-full py-20 text-center">
                                    <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mb-4">
                                        <Mail className="h-8 w-8 text-muted-foreground/50" />
                                    </div>
                                    <h3 className="text-lg font-semibold text-muted-foreground mb-1">
                                        Select an email
                                    </h3>
                                    <p className="text-sm text-muted-foreground/70 max-w-xs">
                                        Choose an email from the list to view its contents here
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            ) : (
                /* No Email Address Selected */
                <Card className="border-dashed">
                    <CardContent className="flex flex-col items-center justify-center py-20">
                        <div className="w-20 h-20 rounded-full bg-gradient-to-br from-primary/10 to-primary/5 flex items-center justify-center mb-5">
                            <Inbox className="h-10 w-10 text-primary/60" />
                        </div>
                        <h3 className="text-xl font-semibold mb-2">Welcome to your Inbox</h3>
                        <p className="text-sm text-muted-foreground text-center max-w-sm">
                            Select an email address from the dropdown above to view your messages
                        </p>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}
