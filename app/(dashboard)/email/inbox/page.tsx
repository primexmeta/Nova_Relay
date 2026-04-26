import { getReceivingEmails, getInboxEmails, getUnreadCount } from "@/app/actions";
import { InboxView } from "@/components/inbox-view";
import { SyncEmailsButton } from "@/components/sync-emails-button";
import { Inbox as InboxIcon } from "lucide-react";
import { Suspense } from "react";

export default async function InboxPage({
    searchParams,
}: {
    searchParams: Promise<{ email?: string; page?: string; emailId?: string }>;
}) {
    const params = await searchParams;
    const selectedEmail = params.email || '';
    const page = parseInt(params.page || '1', 10);
    const emailId = params.emailId || null;

    const [receivingEmails, inboxData, unreadCount] = await Promise.all([
        getReceivingEmails(),
        selectedEmail ? getInboxEmails(selectedEmail, page) : Promise.resolve({ emails: [], total: 0, page: 1, pageSize: 20 }),
        selectedEmail ? getUnreadCount(selectedEmail) : Promise.resolve(0),
    ]);

    return (
        <div className="w-full space-y-8">
            {/* Page Header */}
            <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
                        <InboxIcon className="h-6 w-6 text-primary" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">Inbox</h1>
                        <p className="text-muted-foreground text-sm mt-0.5">
                            View and manage received emails
                        </p>
                    </div>
                </div>
                <SyncEmailsButton />
            </header>

            {/* Inbox Content */}
            <div className="bg-white rounded-xl border border-border overflow-hidden">
                <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                        <h2 className="text-base sm:text-lg font-semibold text-foreground">Email Inbox</h2>
                        <p className="text-sm text-muted-foreground mt-0.5">
                            Select an email address to view its inbox
                        </p>
                    </div>
                    {unreadCount > 0 && (
                        <div className="flex items-center gap-2">
                            <span className="text-sm text-muted-foreground">Unread:</span>
                            <span className="inline-flex items-center justify-center h-6 px-2 rounded-full bg-primary text-white text-xs font-medium">
                                {unreadCount}
                            </span>
                        </div>
                    )}
                </div>
                <div className="p-3 sm:p-6">
                    <Suspense fallback={
                        <div className="flex items-center justify-center py-8">
                            <div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" />
                        </div>
                    }>
                        <InboxView
                            receivingEmails={receivingEmails}
                            selectedEmail={selectedEmail}
                            inboxData={inboxData}
                            unreadCount={unreadCount}
                            initialEmailId={emailId}
                        />
                    </Suspense>
                </div>
            </div>
        </div>
    );
}
