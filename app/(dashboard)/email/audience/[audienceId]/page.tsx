import { getAudienceById, getPaginatedContacts } from "@/app/actions";
import { columns } from "@/components/contacts-columns";
import { ContactsTable } from "@/components/contacts-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { UploadCloud, Users, ArrowLeft, Calendar, FileText } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";

// The page now accepts both 'params' (for the audienceId) and 'searchParams' (for the table state)
interface AudienceDetailPageProps {
    params: Promise<{ audienceId: string }>;
    searchParams: Promise<{
        page?: string;
        pageSize?: string;
        query?: string;
        sort?: string;
    }>;
}

export default async function AudienceDetailPage({ params, searchParams }: AudienceDetailPageProps) {
    // Resolve both params and searchParams promises
    const resolvedParams = await params;
    const resolvedSearchParams = await searchParams;

    // 1. Parse the state from the URL's search parameters
    const page = Number(resolvedSearchParams.page) || 1;
    const pageSize = Number(resolvedSearchParams.pageSize) || 10;
    const query = resolvedSearchParams.query;
    const sort = resolvedSearchParams.sort ? {
        id: resolvedSearchParams.sort.split('.')[0],
        desc: resolvedSearchParams.sort.split('.')[1] === 'desc'
    } : undefined;

    // 2. Fetch the audience info and its paginated contacts at the same time
    const [audience, { data, count }] = await Promise.all([
        getAudienceById(resolvedParams.audienceId),
        getPaginatedContacts({
            page,
            pageSize,
            query,
            sort,
            audienceId: resolvedParams.audienceId // Crucially, we pass the audienceId here
        })
    ]);

    return (
        <div className="w-full space-y-6">
            {/* Breadcrumb */}
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Link 
                    href="/email/audience" 
                    className="hover:text-foreground transition-colors"
                >
                    Categories
                </Link>
                <span>/</span>
                <span className="text-foreground font-medium">{audience.name}</span>
            </div>

            {/* Header */}
            <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                <div className="space-y-2">
                    <div className="flex items-center gap-3">
                        <Link href="/email/audience">
                            <Button variant="ghost" size="icon" className="h-9 w-9">
                                <ArrowLeft className="h-4 w-4" />
                            </Button>
                        </Link>
                        <div>
                            <h1 className="text-3xl font-bold tracking-tight">{audience.name}</h1>
                            {audience.description && (
                                <p className="text-muted-foreground mt-1.5">{audience.description}</p>
                            )}
                        </div>
                    </div>
                </div>
                <Link href={`/email/audience/${resolvedParams.audienceId}/import`}>
                    <Button className="gap-2">
                        <UploadCloud className="h-4 w-4" />
                        Import Contacts
                    </Button>
                </Link>
            </header>

            {/* Stats Cards */}
            <div className="grid gap-4 md:grid-cols-3">
                <Card>
                    <CardContent className="pt-6">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm font-medium text-muted-foreground">Total Contacts</p>
                                <p className="text-2xl font-bold mt-1">{count}</p>
                            </div>
                            <div className="p-3 rounded-lg bg-primary/10">
                                <Users className="h-5 w-5 text-primary" />
                            </div>
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm font-medium text-muted-foreground">Created</p>
                                <p className="text-sm font-semibold mt-1">
                                    {new Date(audience.created_at).toLocaleDateString('en-US', {
                                        month: 'long',
                                        day: 'numeric',
                                        year: 'numeric'
                                    })}
                                </p>
                            </div>
                            <div className="p-3 rounded-lg bg-muted">
                                <Calendar className="h-5 w-5 text-muted-foreground" />
                            </div>
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm font-medium text-muted-foreground">Status</p>
                                <div className="mt-1">
                                    <Badge variant="secondary" className="text-xs">
                                        Active
                                    </Badge>
                                </div>
                            </div>
                            <div className="p-3 rounded-lg bg-green-500/10">
                                <FileText className="h-5 w-5 text-green-600 dark:text-green-400" />
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Contacts Table */}
            <Card className="border-2">
                <CardContent className="p-0">
                    <ContactsTable columns={columns} data={data} totalCount={count} />
                </CardContent>
            </Card>
        </div>
    );
}