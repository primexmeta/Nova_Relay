import { getTemplates } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { TemplateActions } from "@/components/template-actions";
import { FileText, PlusCircle, Calendar } from "lucide-react";
import Link from "next/link";

export default async function TemplatesPage() {
    const templates = await getTemplates();

    return (
        <div className="w-full space-y-8">
            {/* Page Header */}
            <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
                        <FileText className="h-6 w-6 text-primary" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">Email Templates</h1>
                        <p className="text-muted-foreground text-sm mt-0.5">
                            Create and manage your reusable email templates
                        </p>
                    </div>
                </div>
                <Link href="/email/templates/new">
                    <Button className="gap-2 font-medium bg-primary hover:bg-primary/90">
                        <PlusCircle className="h-4 w-4" />
                        Create Template
                    </Button>
                </Link>
            </header>

            {/* Templates Grid */}
            {templates.length === 0 ? (
                <div className="bg-white rounded-xl border border-border p-12">
                    <div className="flex flex-col items-center justify-center">
                        <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center mb-4">
                            <FileText className="h-8 w-8 text-muted-foreground" />
                        </div>
                        <h3 className="text-lg font-semibold text-foreground mb-2">No templates yet</h3>
                        <p className="text-sm text-muted-foreground text-center max-w-sm mb-6">
                            Create your first template to start sending beautiful emails
                        </p>
                        <Link href="/email/templates/new">
                            <Button className="gap-2 font-medium bg-primary hover:bg-primary/90">
                                <PlusCircle className="h-4 w-4" />
                                Create Template
                            </Button>
                        </Link>
                    </div>
                </div>
            ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {templates.map((template) => (
                        <div
                            key={template.id}
                            className="bg-white rounded-xl border border-border p-5 hover-lift group transition-all duration-200"
                        >
                            <div className="flex items-start justify-between mb-4">
                                <div className="flex items-center gap-3">
                                    <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                                        <FileText className="h-5 w-5 text-primary" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <h3 className="font-semibold text-foreground truncate">{template.name}</h3>
                                        <p className="text-xs text-muted-foreground truncate">{template.subject}</p>
                                    </div>
                                </div>
                                <TemplateActions templateId={template.id} />
                            </div>
                            <p className="text-sm text-muted-foreground line-clamp-2 mb-4">
                                {template.body}
                            </p>
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                <Calendar className="h-3 w-3" />
                                <span>
                                    {template.created_at ? new Date(template.created_at).toLocaleDateString('en-US', {
                                        month: 'short',
                                        day: 'numeric',
                                        year: 'numeric'
                                    }) : 'Unknown date'}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
