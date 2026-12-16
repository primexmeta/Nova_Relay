"use client"

import { useState, useTransition, useEffect } from "react"
import { toast } from "sonner"
import { Send, Users, Loader2, Clock } from "lucide-react"
import { checkWhatsAppAudienceForCampaign, scheduleWhatsAppCampaign } from "@/app/whatsapp-actions"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Input } from "@/components/ui/input"

type WhatsAppAudience = { id: string; name: string }
type WhatsAppTemplate = { id: string; name: string }

type CheckStatus = {
  total: number
  sent: number
  new: number
  newContactIds: string[]
  allContactIds: string[]
  is_group?: boolean
  groups?: number
} | null

export function WhatsAppCampaignComposer({
  audiences,
  templates,
  onSuccess
}: {
  audiences: WhatsAppAudience[]
  templates: WhatsAppTemplate[]
  onSuccess?: () => void
}) {
  const [isPending, startTransition] = useTransition()
  const [isChecking, setIsChecking] = useState(false)

  const [audienceId, setAudienceId] = useState<string>("")
  const [templateId, setTemplateId] = useState<string>("")
  const [campaignName, setCampaignName] = useState<string>("")
  const [delayMin, setDelayMin] = useState(1)
  const [delayMax, setDelayMax] = useState(5)

  const [checkStatus, setCheckStatus] = useState<CheckStatus>(null)

  useEffect(() => {
    async function performCheck() {
      if (audienceId && templateId) {
        setIsChecking(true)
        setCheckStatus(null)
        try {
          const status = await checkWhatsAppAudienceForCampaign(audienceId, templateId)
          setCheckStatus(status)
        } catch (error) {
          console.error("Audience check error:", error)
          toast.error("Failed to check audience status.")
        } finally {
          setIsChecking(false)
        }
      }
    }
    performCheck()
  }, [audienceId, templateId])

  const handleSchedule = async (option: 'new_only' | 'all' | 'groups') => {
    if (!checkStatus) return

    // a group audience sends to its groups: the server reads them, no contact ids
    let contactIdsToSchedule: string[] | undefined
    if (option === 'new_only') {
      contactIdsToSchedule = checkStatus.newContactIds
    } else if (option === 'all') {
      contactIdsToSchedule = checkStatus.allContactIds
    }

    if (contactIdsToSchedule && contactIdsToSchedule.length === 0) {
      toast.warning("There are no contacts to schedule for this option.")
      return
    }

    startTransition(async () => {
      const id = toast.loading("Scheduling WhatsApp campaign...")
      try {
        // the action answers { error } instead of throwing, so check it before saying it worked
        const result = await scheduleWhatsAppCampaign({
          audienceId,
          templateId,
          delayMin,
          delayMax,
          contactIdsToSchedule,
          campaignName: campaignName || undefined
        })
        if (result.error) {
          toast.error(result.error, { id })
          return
        }
        toast.success(result.success || "Campaign scheduled!", { id })
        if (onSuccess) setTimeout(() => onSuccess(), 500)
      } catch {
        toast.error("Could not schedule the campaign. Try again.", { id })
      }
    })
  }

  return (
    <div className="space-y-6">
      {/* Campaign Name */}
      <div className="space-y-2">
        <Label className="text-sm font-medium">Campaign Name</Label>
        <Input
          placeholder="e.g., Summer Sale 2026"
          value={campaignName}
          onChange={(e) => setCampaignName(e.target.value)}
          className="max-w-md"
        />
      </div>

      {/* Selection Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label className="text-sm font-medium">Audience</Label>
          <Select value={audienceId} onValueChange={setAudienceId}>
            <SelectTrigger>
              <SelectValue placeholder="Select audience..." />
            </SelectTrigger>
            <SelectContent>
              {audiences.map(a => (
                <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label className="text-sm font-medium">Template</Label>
          <Select value={templateId} onValueChange={setTemplateId}>
            <SelectTrigger>
              <SelectValue placeholder="Select template..." />
            </SelectTrigger>
            <SelectContent>
              {templates.map(t => (
                <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Delay Settings */}
      <div className="space-y-2">
        <Label className="text-sm font-medium">Delay Between Messages (minutes)</Label>
        <div className="flex items-center gap-3 max-w-xs">
          <div className="flex-1">
            <Input
              type="number"
              value={delayMin}
              onChange={(e) => setDelayMin(Number(e.target.value))}
              min="0"
              placeholder="Min"
            />
          </div>
          <span className="text-muted-foreground text-sm">to</span>
          <div className="flex-1">
            <Input
              type="number"
              value={delayMax}
              onChange={(e) => setDelayMax(Number(e.target.value))}
              min="0"
              placeholder="Max"
            />
          </div>
        </div>
      </div>

      {/* Status & Actions */}
      {(isChecking || checkStatus) && (
        <div className="border rounded-xl p-5 bg-muted/30 space-y-4">
          {isChecking ? (
            <div className="flex items-center gap-3 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Checking audience...
            </div>
          ) : checkStatus?.is_group ? (
            <>
              <div className="flex items-center gap-2 text-sm">
                <Users className="h-4 w-4 text-muted-foreground" />
                <span><strong>{checkStatus.groups ?? 0}</strong> {checkStatus.groups === 1 ? "group" : "groups"} in this audience</span>
              </div>
              <Button onClick={() => handleSchedule('groups')} disabled={isPending || !checkStatus.groups} className="gap-2">
                {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Send to {checkStatus.groups ?? 0} {checkStatus.groups === 1 ? "Group" : "Groups"}
              </Button>
            </>
          ) : checkStatus && (
            <>
              <div className="flex items-center gap-6 text-sm">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-muted-foreground" />
                  <span><strong>{checkStatus.total}</strong> total contacts</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <span><strong>{checkStatus.sent}</strong> already received this template</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <Button
                  onClick={() => handleSchedule('new_only')}
                  disabled={isPending || checkStatus.new === 0}
                  className="gap-2"
                >
                  {isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Send to {checkStatus.new} New Contacts
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleSchedule('all')}
                  disabled={isPending || checkStatus.total === 0}
                >
                  Re-send to All {checkStatus.total}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
