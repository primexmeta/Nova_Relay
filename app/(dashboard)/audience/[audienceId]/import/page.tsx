import { ContactImporter } from "@/components/contact-importer";
import { getAudienceById } from "@/app/actions";

export default async function ImportToAudiencePage({ params }: { params: Promise<{ audienceId: string }> }) {
    const resolvedParams = await params;
    const { audienceId } = resolvedParams;
    const audience = await getAudienceById(audienceId);

    return (
        <div className="w-full max-w-2xl mx-auto">
            <header className="mb-8">
                <h1 className="text-3xl font-bold tracking-tight">Import to &ldquo;{audience.name}&rdquo;</h1>
                <p className="text-muted-foreground">Upload a file to add new contacts to this specific audience.</p>
            </header>
            {/* We will update ContactImporter to accept the audienceId */}
            <ContactImporter audienceId={resolvedParams.audienceId} />
        </div>
    );
}