import { getAudiences, getPaginatedContacts } from "@/app/actions";
import { CreateAudienceButton } from "@/components/create-audience-button";
import { CategorySearch } from "@/components/category-search";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Users, ArrowRight, FolderOpen, Calendar } from "lucide-react";

interface AudiencePageProps {
    searchParams: Promise<{
        query?: string;
    }>;
}

export default async function AudiencePage({ searchParams }: AudiencePageProps) {
    const resolvedSearchParams = await searchParams;
    const searchQuery = resolvedSearchParams.query?.toLowerCase().trim() || '';

    const audiences = await getAudiences();

    // Filter audiences based on search query
    const filteredAudiences = searchQuery
        ? audiences.filter(audience =>
            audience.name.toLowerCase().includes(searchQuery) ||
            (audience.description && audience.description.toLowerCase().includes(searchQuery))
        )
        : audiences;

    // Get contact counts for each audience
    const audiencesWithCounts = await Promise.all(
        filteredAudiences.map(async (audience) => {
            const { count } = await getPaginatedContacts({
                page: 1,
                pageSize: 1,
                audienceId: audience.id
            });
            return { ...audience, contactCount: count };
        })
    );

    return (
        <div className="w-full space-y-8">
            {/* Page Header */}
            <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
                        <FolderOpen className="h-6 w-6 text-primary" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">Categories</h1>
                        <p className="text-muted-foreground text-sm mt-0.5">
                            Organize and manage your contact lists
                        </p>
                    </div>
                </div>
                <CreateAudienceButton />
            </header>

            {/* Search Bar */}
            <CategorySearch initialQuery={searchQuery} />

            {/* Results count */}
            {searchQuery && (
                <p className="text-sm text-muted-foreground">
                    Found {audiencesWithCounts.length} {audiencesWithCounts.length === 1 ? 'category' : 'categories'} matching &quot;{searchQuery}&quot;
                </p>
            )}

            {/* Categories Grid */}
            {audiencesWithCounts.length === 0 ? (
                <div className="bg-white rounded-xl border border-border p-12">
                    <div className="flex flex-col items-center justify-center">
                        <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center mb-4">
                            <FolderOpen className="h-8 w-8 text-muted-foreground" />
                        </div>
                        <h3 className="text-lg font-semibold text-foreground mb-2">
                            {searchQuery ? 'No categories found' : 'No categories yet'}
                        </h3>
                        <p className="text-sm text-muted-foreground text-center mb-6 max-w-sm">
                            {searchQuery
                                ? `No categories match "${searchQuery}". Try a different search term.`
                                : 'Create your first category to start organizing your contacts'
                            }
                        </p>
                        {!searchQuery && <CreateAudienceButton />}
                    </div>
                </div>
            ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {audiencesWithCounts.map((audience) => (
                        <div
                            key={audience.id}
                            className="bg-white rounded-xl border border-border p-5 hover-lift group transition-all duration-200"
                        >
                            <div className="flex items-start justify-between mb-3">
                                <div className="flex items-center gap-3">
                                    <div className="h-10 w-10 rounded-lg bg-[#5866D2]/10 flex items-center justify-center group-hover:bg-[#5866D2]/20 transition-colors">
                                        <Users className="h-5 w-5 text-[#5866D2]" />
                                    </div>
                                    <h3 className="font-semibold text-foreground">{audience.name}</h3>
                                </div>
                            </div>
                            <p className="text-sm text-muted-foreground line-clamp-2 mb-4 min-h-[40px]">
                                {audience.description || "No description provided."}
                            </p>
                            <div className="flex items-center justify-between mb-4">
                                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                                    <div className="flex items-center gap-1.5">
                                        <Users className="h-3.5 w-3.5" />
                                        <span className="font-medium">{audience.contactCount}</span>
                                        <span>contacts</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <Calendar className="h-3.5 w-3.5" />
                                        <span>
                                            {new Date(audience.created_at).toLocaleDateString('en-US', {
                                                month: 'short',
                                                day: 'numeric'
                                            })}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <Link href={`/email/audience/${audience.id}`}>
                                <Button className="w-full group/btn font-medium" variant="outline">
                                    View Details
                                    <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover/btn:translate-x-1" />
                                </Button>
                            </Link>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}