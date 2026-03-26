"use client"

import { useState, useTransition, useEffect } from "react";
import { toast } from "sonner";
import { Send, CheckCircle, Users } from "lucide-react";
import { checkAudienceForCampaign, scheduleCampaign } from "@/app/actions"; 

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";

type Audience = { id: string; name: string; };
type Template = { id: string; name: string; };

// UPDATE: Add 'allContactIds' to our status type
type CheckStatus = {
  total: number;
  sent: number;
  new: number;
  newContactIds: string[];
  allContactIds: string[]; 
} | null;

export function CampaignComposer({ audiences, templates }: { audiences: Audience[], templates: Template[] }) {
  const [isPending, startTransition] = useTransition();
  const [isChecking, setIsChecking] = useState(false);
  
  const [audienceId, setAudienceId] = useState<string>("");
  const [templateId, setTemplateId] = useState<string>("");
  const [delayMin, setDelayMin] = useState(1);
  const [delayMax, setDelayMax] = useState(5);

  const [checkStatus, setCheckStatus] = useState<CheckStatus>(null);

  useEffect(() => {
    async function performCheck() {
        if (audienceId && templateId) {
            setIsChecking(true);
            setCheckStatus(null);
            try {
                const status = await checkAudienceForCampaign(audienceId, templateId);
                setCheckStatus(status);
            } catch (error) {
                console.error("Audience check error:", error);
                toast.error("Failed to check audience status.");
            } finally {
                setIsChecking(false);
            }
        }
    }
    performCheck();
  }, [audienceId, templateId]);

  const handleSchedule = async (option: 'new_only' | 'all') => {
    if (!checkStatus) return;

    // UPDATE: Use the correct list of IDs based on the user's choice
    let contactIdsToSchedule: string[] = [];
    if (option === 'new_only') {
        contactIdsToSchedule = checkStatus.newContactIds;
    } else {
        contactIdsToSchedule = checkStatus.allContactIds;
    }

     if (contactIdsToSchedule.length === 0) {
        toast.warning("There are no contacts to schedule for this option.");
        return;
    }

    startTransition(() => {
        const promise = scheduleCampaign({ 
            audienceId, templateId, delayMin, delayMax, contactIdsToSchedule
        });
        toast.promise(promise, {
            loading: "Scheduling campaign...",
            success: (data) => data.success || "Campaign scheduled!",
            error: (data) => data.error || "An error occurred.",
        });
    });
  };

  return (
    <Card>
        <CardHeader>
            <CardTitle>Schedule Campaign</CardTitle>
            <CardDescription>Select an audience and template to see sending options.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label>1. Choose Category</Label>
                    <Select value={audienceId} onValueChange={setAudienceId}><SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger><SelectContent>{audiences.map(a => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent></Select>
                </div>
                <div className="space-y-2">
                    <Label>2. Choose Template</Label>
                    <Select value={templateId} onValueChange={setTemplateId}><SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger><SelectContent>{templates.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent></Select>
                </div>
            </div>
            
            <div className="space-y-2">
                <Label>3. Set Sending Delay (minutes)</Label>
                <div className="flex items-center gap-4"><div className="flex-1 space-y-1"><Label htmlFor="min-delay" className="text-xs text-muted-foreground">Min</Label><Input id="min-delay" type="number" value={delayMin} onChange={(e) => setDelayMin(Number(e.target.value))} min="0"/></div><div className="flex-1 space-y-1"><Label htmlFor="max-delay" className="text-xs text-muted-foreground">Max</Label><Input id="max-delay" type="number" value={delayMax} onChange={(e) => setDelayMax(Number(e.target.value))} min="0"/></div></div>
            </div>

            {(isChecking || checkStatus) && (
                <div className="p-4 border rounded-lg bg-muted/50 space-y-4">
                    <h3 className="font-semibold">Sending Options</h3>
                    {isChecking && <p className="text-sm text-muted-foreground">Checking audience status...</p>}
                    {checkStatus && (
                        <div className="space-y-4">
                            <div className="flex items-center gap-2 text-sm">
                                <Users className="h-4 w-4" />
                                <span>This audience has <span className="font-bold">{checkStatus.total}</span> subscribed contacts.</span>
                            </div>
                             <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <CheckCircle className="h-4 w-4" />
                                <span><span className="font-bold">{checkStatus.sent}</span> of them have already been sent this template.</span>
                            </div>
                            
                            <div className="flex flex-col sm:flex-row gap-4 pt-2">
                                <Button onClick={() => handleSchedule('new_only')} disabled={isPending || checkStatus.new === 0}>
                                    <Send className="mr-2 h-4 w-4" /> Send to {checkStatus.new} New Contacts
                                </Button>
                                {/* UPDATE: The button is now correctly enabled/disabled */}
                                <Button variant="outline" onClick={() => handleSchedule('all')} disabled={isPending || checkStatus.total === 0}>
                                    Re-send to All {checkStatus.total} Contacts
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </CardContent>
    </Card>
  );
}