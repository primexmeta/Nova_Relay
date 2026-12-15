"use server"

import { requireOwner } from "@/lib/require-user"
import { listAudienceGroups, linkAudienceGroup, unlinkAudienceGroup } from "@/server/data/src/audiences/audiences";
import { revalidatePath } from "next/cache"


export interface SelectedGroup {
  id: number
  group_id: string
  group_name: string | null
}

// Get selected groups for an audience (logic shared with /v1/audience/:id/groups and the crm MCP tools)
export async function getSelectedGroups(audienceId: string) {
    await requireOwner()
  const result = await listAudienceGroups(audienceId)
  if (result.error !== undefined) {
    console.error("Error fetching selected groups:", result.message)
    return { success: false, error: result.message, data: [] }
  }
  return { success: true, data: result.data as SelectedGroup[] }
}

// Add a group to an audience
export async function addGroupToAudience(audienceId: string, groupId: string, groupName: string) {
    await requireOwner()
  const result = await linkAudienceGroup(audienceId, groupId, groupName)
  if (result.error !== undefined) {
    console.error("Error adding group:", result.message)
    return { success: false, error: result.message }
  }
  revalidatePath(`/whatsapp/audiences/${audienceId}`)
  return { success: true, data: result.data }
}

// Remove a group from an audience
export async function removeGroupFromAudience(audienceId: string, groupId: string) {
    await requireOwner()
  const result = await unlinkAudienceGroup(audienceId, groupId)
  // removing a group that is already gone counts as done, as before
  if (result.error && result.error !== "not_found") {
    console.error("Error removing group:", result.message)
    return { success: false, error: result.message }
  }
  revalidatePath(`/whatsapp/audiences/${audienceId}`)
  return { success: true }
}
