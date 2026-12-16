"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Settings, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { getLogSettings, updateLogSettings } from "@/app/whatsapp-log-actions"

interface WhatsAppGroup {
  id: string
  name: string
}

interface WhatsAppLogConfigDialogProps {
  groups: WhatsAppGroup[]
}

export function WhatsAppLogConfigDialog({ groups }: WhatsAppLogConfigDialogProps) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [campaignLogGroup, setCampaignLogGroup] = useState<string>("")
  const [apiLogGroup, setApiLogGroup] = useState<string>("")

  const loadSettings = async () => {
    setLoading(true)
    try {
      const result = await getLogSettings()
      if (result.success && result.data) {
        setCampaignLogGroup(result.data.campaign_logs || "")
        setApiLogGroup(result.data.api_logs || "")
      } else {
        toast.error(result.error || "Failed to load log settings")
      }
    } catch {
      toast.error("Failed to load log settings")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the settings each time the dialog opens
      loadSettings()
    }
  }, [open])

  const handleSave = async () => {
    setSaving(true)
    try {
      const result = await updateLogSettings(
        campaignLogGroup || null,
        apiLogGroup || null
      )
      
      if (result.success) {
        toast.success("Log settings updated successfully")
        setOpen(false)
      } else {
        toast.error(result.error || "Failed to update log settings")
      }
    } catch {
      toast.error("Failed to update log settings")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Settings className="mr-2 h-4 w-4" />
          Config Logs
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-125">
        <DialogHeader>
          <DialogTitle>Configure WhatsApp Logs</DialogTitle>
          <DialogDescription>
            Select WhatsApp groups where campaign and API logs will be sent
          </DialogDescription>
        </DialogHeader>
        
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="grid gap-6 py-4">
            {/* Campaign Logs */}
            <div className="grid gap-2">
              <Label htmlFor="campaign-logs">Campaign Logs</Label>
              <Select value={campaignLogGroup} onValueChange={setCampaignLogGroup}>
                <SelectTrigger id="campaign-logs">
                  <SelectValue placeholder="Select a group for campaign logs" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {groups.map((group) => (
                    <SelectItem key={group.id} value={group.id}>
                      {group.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Logs for WhatsApp campaigns will be sent to this group
              </p>
            </div>

            {/* API Logs */}
            <div className="grid gap-2">
              <Label htmlFor="api-logs">API Logs</Label>
              <Select value={apiLogGroup} onValueChange={setApiLogGroup}>
                <SelectTrigger id="api-logs">
                  <SelectValue placeholder="Select a group for API logs" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {groups.map((group) => (
                    <SelectItem key={group.id} value={group.id}>
                      {group.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Logs for WhatsApp API activity will be sent to this group
              </p>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={loading || saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save Settings
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
