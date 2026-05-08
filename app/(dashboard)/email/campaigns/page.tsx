import { getAudiences, getTemplates, getCampaignsWithStats } from "@/app/actions";
import { CampaignComposer } from "@/components/campaign-composer";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import Link from "next/link";
import {
    Mail,
    Send,
    CheckCircle2,
    XCircle,
    Eye,
    MousePointerClick,
    Calendar,
    Plus,
    Pause
} from "lucide-react";

export default async function CampaignsPage() {
    // Fetch all the data needed for this page in parallel
    const [audiences, templates, campaigns] = await Promise.all([
        getAudiences(),
        getTemplates(),
        getCampaignsWithStats(),
    ]);

    // Calculate summary stats
    const totalCampaigns = campaigns.length;
    const totalSent = campaigns.reduce((sum, c) => sum + c.stats.sent, 0);
    const totalOpened = campaigns.reduce((sum, c) => sum + c.stats.opened, 0);
    const totalClicked = campaigns.reduce((sum, c) => sum + c.stats.clicked, 0);
    const openRate = totalSent > 0 ? ((totalOpened / totalSent) * 100).toFixed(1) : '0';
    const clickRate = totalSent > 0 ? ((totalClicked / totalSent) * 100).toFixed(1) : '0';

    return (
        <div className="w-full space-y-8">
            {/* Page Header */}
            <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
                        <Mail className="h-6 w-6 text-primary" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">Campaigns</h1>
                        <p className="text-muted-foreground text-sm mt-0.5">
                            Schedule new campaigns and track their performance
                        </p>
                    </div>
                </div>
            </header>

            {/* Summary Stats Cards */}
            <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
                <div className="bg-white rounded-xl border border-border p-5 hover-lift">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-medium text-muted-foreground">Total Campaigns</p>
                            <p className="text-3xl font-bold text-foreground mt-1">{totalCampaigns}</p>
                        </div>
                        <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                            <Mail className="h-5 w-5 text-primary" />
                        </div>
                    </div>
                </div>
                <div className="bg-white rounded-xl border border-border p-5 hover-lift">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-medium text-muted-foreground">Total Sent</p>
                            <p className="text-3xl font-bold text-foreground mt-1">{totalSent.toLocaleString()}</p>
                        </div>
                        <div className="h-10 w-10 rounded-lg bg-[#5866D2]/10 flex items-center justify-center">
                            <Send className="h-5 w-5 text-[#5866D2]" />
                        </div>
                    </div>
                </div>
                <div className="bg-white rounded-xl border border-border p-5 hover-lift">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-medium text-muted-foreground">Open Rate</p>
                            <p className="text-3xl font-bold text-foreground mt-1">{openRate}%</p>
                        </div>
                        <div className="h-10 w-10 rounded-lg bg-[#9534CF]/10 flex items-center justify-center">
                            <Eye className="h-5 w-5 text-[#9534CF]" />
                        </div>
                    </div>
                </div>
                <div className="bg-white rounded-xl border border-border p-5 hover-lift">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-medium text-muted-foreground">Click Rate</p>
                            <p className="text-3xl font-bold text-foreground mt-1">{clickRate}%</p>
                        </div>
                        <div className="h-10 w-10 rounded-lg bg-[#D560C7]/10 flex items-center justify-center">
                            <MousePointerClick className="h-5 w-5 text-[#D560C7]" />
                        </div>
                    </div>
                </div>
            </div>

            {/* Schedule New Campaign */}
            <div className="bg-white rounded-xl border border-border overflow-hidden">
                <Accordion type="single" collapsible>
                    <AccordionItem value="item-1" className="border-0">
                        <AccordionTrigger className="px-6 py-4 hover:no-underline hover:bg-muted/50">
                            <div className="flex items-center gap-3">
                                <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                                    <Plus className="h-5 w-5 text-primary" />
                                </div>
                                <span className="text-base font-semibold text-foreground">Schedule New Campaign</span>
                            </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-6 pb-6 pt-2">
                            <CampaignComposer audiences={audiences} templates={templates} />
                        </AccordionContent>
                    </AccordionItem>
                </Accordion>
            </div>

            {/* Campaign History Table */}
            <div className="bg-white rounded-xl border border-border overflow-hidden">
                <div className="px-6 py-5 border-b border-border">
                    <h2 className="text-lg font-semibold text-foreground">Campaign History</h2>
                    <p className="text-sm text-muted-foreground mt-1">
                        A log of all your scheduled and sent campaigns
                    </p>
                </div>

                {campaigns.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 px-4">
                        <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center mb-4">
                            <Mail className="h-8 w-8 text-muted-foreground" />
                        </div>
                        <h3 className="text-lg font-semibold text-foreground mb-2">No campaigns yet</h3>
                        <p className="text-sm text-muted-foreground text-center max-w-sm">
                            Schedule your first campaign to start sending emails to your contacts
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow className="hover:bg-transparent border-b border-border">
                                    <TableHead className="h-12 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Status</TableHead>
                                    <TableHead className="h-12 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Subject</TableHead>
                                    <TableHead className="h-12 text-xs font-semibold uppercase tracking-wide text-muted-foreground text-right">Sent</TableHead>
                                    <TableHead className="h-12 text-xs font-semibold uppercase tracking-wide text-muted-foreground text-right">Opened</TableHead>
                                    <TableHead className="h-12 text-xs font-semibold uppercase tracking-wide text-muted-foreground text-right">Clicked</TableHead>
                                    <TableHead className="h-12 text-xs font-semibold uppercase tracking-wide text-muted-foreground text-right">Created</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {campaigns.map((campaign) => {
                                    const getStatusVariant = () => {
                                        switch (campaign.status) {
                                            case 'sent':
                                                return 'default';
                                            case 'scheduled':
                                            case 'processing':
                                                return 'outline';
                                            case 'paused':
                                                return 'secondary';
                                            case 'failed':
                                                return 'destructive';
                                            default:
                                                return 'secondary';
                                        }
                                    };

                                    const getStatusIcon = () => {
                                        switch (campaign.status) {
                                            case 'sent':
                                                return <CheckCircle2 className="h-3 w-3" />;
                                            case 'scheduled':
                                            case 'processing':
                                                return <Calendar className="h-3 w-3" />;
                                            case 'paused':
                                                return <Pause className="h-3 w-3" />;
                                            case 'failed':
                                                return <XCircle className="h-3 w-3" />;
                                            default:
                                                return null;
                                        }
                                    };

                                    return (
                                        <TableRow
                                            key={campaign.id}
                                            className="cursor-pointer hover:bg-muted/50 transition-colors group border-b border-border/50 last:border-0"
                                        >
                                            <TableCell>
                                                <Link href={`/email/campaigns/${campaign.id}`} className="flex items-center">
                                                    <Badge
                                                        variant={getStatusVariant()}
                                                        className="gap-1.5 capitalize"
                                                    >
                                                        {getStatusIcon()}
                                                        {campaign.status}
                                                    </Badge>
                                                </Link>
                                            </TableCell>
                                            <TableCell className="font-medium">
                                                <Link href={`/email/campaigns/${campaign.id}`} className="flex items-center gap-2 group-hover:text-primary transition-colors">
                                                    <span className="line-clamp-1">{campaign.subject}</span>
                                                </Link>
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">
                                                <span className="font-medium">{campaign.stats.sent.toLocaleString()}</span>
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">
                                                <span className="font-medium">{campaign.stats.opened.toLocaleString()}</span>
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">
                                                <span className="font-medium">{campaign.stats.clicked.toLocaleString()}</span>
                                            </TableCell>
                                            <TableCell className="text-right text-muted-foreground">
                                                <span className="text-sm">
                                                    {new Date(campaign.created_at).toLocaleDateString('en-US', {
                                                        month: 'short',
                                                        day: 'numeric',
                                                        year: 'numeric'
                                                    })}
                                                </span>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </div>
                )}
            </div>
        </div>
    );
}
