"use client"

import { useState, useEffect } from "react"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { RefreshCw, Users, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { fetchWhatsAppGroups } from "@/app/whatsapp-auth-actions"
import { getSelectedGroups, addGroupToAudience, removeGroupFromAudience } from "@/app/whatsapp-group-selection-actions"
import { Button } from "@/components/ui/button"

interface WhatsAppGroup {
  id: string
  name: string
}

interface WhatsAppGroupSelectorProps {
  audienceId: string
}

export function WhatsAppGroupSelector({ audienceId }: WhatsAppGroupSelectorProps) {
  const [allGroups, setAllGroups] = useState<WhatsAppGroup[]>([])
  const [selectedGroupIds, setSelectedGroupIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [processingGroups, setProcessingGroups] = useState<Set<string>>(new Set())

  const loadData = async () => {
    setLoading(true)
    
    try {
      // Fetch all available groups from API
      const groupsResult = await fetchWhatsAppGroups()
      
      if (!groupsResult.success) {
        toast.error(groupsResult.error || "Failed to load groups")
        return
      }
      
      setAllGroups(groupsResult.groups)
      
      // Fetch selected groups for this audience
      const selectedResult = await getSelectedGroups(audienceId)
      
      if (selectedResult.success) {
        const selectedIds = new Set(selectedResult.data.map(g => g.group_id))
        setSelectedGroupIds(selectedIds)
      }
    } catch (error) {
      toast.error("Failed to load groups")
      console.error(error)
    } finally {
      setLoading(false)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    await loadData()
    setRefreshing(false)
    toast.success("Groups refreshed")
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the groups when the audience changes
    loadData()
  }, [audienceId]) // eslint-disable-line react-hooks/exhaustive-deps -- reload only when the audience changes

  const handleGroupToggle = async (groupId: string, groupName: string, isChecked: boolean) => {
    // Add to processing set
    setProcessingGroups(prev => new Set(prev).add(groupId))
    
    try {
      if (isChecked) {
        // Add group
        const result = await addGroupToAudience(audienceId, groupId, groupName)
        if (result.success) {
          setSelectedGroupIds(prev => new Set(prev).add(groupId))
          toast.success(`Added "${groupName}" to audience`)
        } else {
          toast.error(result.error || "Failed to add group")
        }
      } else {
        // Remove group
        const result = await removeGroupFromAudience(audienceId, groupId)
        if (result.success) {
          setSelectedGroupIds(prev => {
            const newSet = new Set(prev)
            newSet.delete(groupId)
            return newSet
          })
          toast.success(`Removed "${groupName}" from audience`)
        } else {
          toast.error(result.error || "Failed to remove group")
        }
      }
    } catch (error) {
      toast.error("An error occurred")
      console.error(error)
    } finally {
      // Remove from processing set
      setProcessingGroups(prev => {
        const newSet = new Set(prev)
        newSet.delete(groupId)
        return newSet
      })
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Select WhatsApp Groups</h3>
          <p className="text-xs text-muted-foreground">
            Choose which groups should receive messages from this audience
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          disabled={refreshing}
        >
          <RefreshCw className={`mr-2 h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {allGroups.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <div className="h-12 w-12 rounded-full bg-gray-100 flex items-center justify-center mb-3">
            <Users className="h-6 w-6 text-gray-400" />
          </div>
          <h3 className="text-sm font-semibold text-foreground mb-1">No groups available</h3>
          <p className="text-xs text-muted-foreground max-w-sm">
            Make sure your WhatsApp is connected and you have joined groups
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {allGroups.map((group) => {
            const isChecked = selectedGroupIds.has(group.id)
            const isProcessing = processingGroups.has(group.id)
            
            return (
              <div
                key={group.id}
                className={`flex items-start space-x-3 rounded-lg border p-3 transition-colors ${
                  isChecked ? "bg-blue-50/50 border-blue-200" : "bg-card border-border/60 hover:border-border"
                }`}
              >
                <Checkbox
                  id={`group-${group.id}`}
                  checked={isChecked}
                  disabled={isProcessing}
                  onCheckedChange={(checked) => handleGroupToggle(group.id, group.name, checked as boolean)}
                  className="mt-0.5"
                />
                <div className="flex-1 min-w-0">
                  <Label
                    htmlFor={`group-${group.id}`}
                    className="text-sm font-medium text-foreground cursor-pointer"
                  >
                    {group.name}
                  </Label>
                  <p className="text-xs text-muted-foreground font-mono mt-0.5">{group.id}</p>
                </div>
                {isProcessing && (
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                )}
              </div>
            )
          })}
        </div>
      )}
      
      <div className="text-xs text-muted-foreground bg-gray-50 rounded-lg px-3 py-2 border border-border/40">
        {selectedGroupIds.size} of {allGroups.length} groups selected
      </div>
    </div>
  )
}
