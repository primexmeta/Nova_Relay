import { getTemplateById } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { EmailPreview } from "@/components/email-preview"; // 1. Import our new component
import { Pencil } from "lucide-react";
import Link from "next/link";

export default async function ViewTemplatePage({ params }: { params: Promise<{ id: string }> }) {
    const resolvedParams = await params;
    const template = await getTemplateById(resolvedParams.id);

    return (
        <div className="w-full">
            <header className="mb-8 flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">{template.name}</h1>
                    <p className="text-muted-foreground">This is a preview of how your email will look.</p>
                </div>
                <Link href={`/email/templates/${template.id}/edit`}>
                    <Button variant="outline">
                        <Pencil className="mr-2 h-4 w-4" /> Edit Template
                    </Button>
                </Link>
            </header>
            
            {/* 2. Use the new EmailPreview component */}
            <EmailPreview subject={template.subject} body={template.body} />
        </div>
    );
}