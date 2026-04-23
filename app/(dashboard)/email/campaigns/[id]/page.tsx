import { getCampaignDetails } from "@/app/actions";
import { CampaignActions } from "@/components/campaign-actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default async function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const { campaign, stats } = await getCampaignDetails(id);

    return (
        <div className="w-full">
            <header className="mb-8">
                <div className="flex items-center gap-4">
                    <h1 className="text-3xl font-bold tracking-tight">{campaign.subject}</h1>
                    <Badge variant={
                        campaign.status === 'sent' ? 'default' :
                        campaign.status === 'scheduled' || campaign.status === 'processing' ? 'outline' :
                        campaign.status === 'paused' ? 'secondary' :
                        'destructive'
                    }>{campaign.status}</Badge>
                </div>
                <p className="text-muted-foreground">Detailed stats and actions for this campaign.</p>
            </header>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 mb-8">
                <Card><CardHeader><CardTitle>{stats.total}</CardTitle><p>Total Recipients</p></CardHeader></Card>
                <Card><CardHeader><CardTitle>{stats.sent}</CardTitle><p>Sent</p></CardHeader></Card>
                <Card><CardHeader><CardTitle>{stats.pending}</CardTitle><p>Pending</p></CardHeader></Card>
                <Card><CardHeader><CardTitle>{stats.failed}</CardTitle><p>Failed</p></CardHeader></Card>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Campaign Actions</CardTitle>
                    <p className="text-sm text-muted-foreground pt-2">
                       Pause, resume, or re-send this campaign. Re-sending will add the selected emails back to the sending queue.
                    </p>
                </CardHeader>
                <CardContent>
                    <CampaignActions campaignId={campaign.id} campaignStatus={campaign.status} />
                </CardContent>
            </Card>
        </div>
    );
}