import { unsubscribeContact } from "@/app/actions";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle, AlertTriangle } from "lucide-react";
import { ModeToggle } from "@/components/mode-toggle";

// This page receives the contactId from the URL's query string
interface UnsubscribePageProps {
    searchParams: Promise<{
        contactId?: string;
    }>;
}

export default async function UnsubscribePage({ searchParams }: UnsubscribePageProps) {
    // Ensure searchParams is awaited before using its properties
    const params = await searchParams;
    const contactId = params.contactId;
    let result: { success?: string; error?: string } | null = null;

    // If a contactId is present in the URL, call the server action to unsubscribe
    if (contactId) {
        result = await unsubscribeContact(contactId);
    } else {
        // If there's no contactId, show an error
        result = { error: "Invalid unsubscribe link. No contact ID was provided." };
    }

    return (
        <main className="flex min-h-screen flex-col items-center justify-center p-8 bg-muted">
            <ModeToggle className="fixed top-4 right-4" />
            <Card className="w-full max-w-lg text-center">
                <CardHeader>
                    <CardTitle className="text-2xl">Unsubscribe</CardTitle>
                    <CardDescription>
                        {result?.success ? "Your subscription has been updated." : "There was a problem processing your request."}
                    </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col items-center space-y-4">
                    {result?.success && (
                        <>
                            <CheckCircle className="h-16 w-16 text-green-500" />
                            <p className="text-lg font-medium">{result.success}</p>
                            <p className="text-muted-foreground">You will no longer receive marketing emails from us.</p>
                        </>
                    )}
                    {result?.error && (
                         <>
                            <AlertTriangle className="h-16 w-16 text-destructive" />
                            <p className="text-lg font-medium">Oops!</p>
                            <p className="text-muted-foreground">{result.error}</p>
                        </>
                    )}
                </CardContent>
            </Card>
        </main>
    );
}
