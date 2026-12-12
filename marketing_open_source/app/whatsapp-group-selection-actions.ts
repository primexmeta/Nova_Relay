"use server"

import { requireOwner } from "@/lib/require-user"
import { createClient } from "@supabase/supabase-js"
import { supabaseAdmin } from "@/lib/supabase/admin"
import { revalidatePath } from "next/cache"

// Service-role client: see lib/supabase/admin.ts
const createSupabaseAdminClient = () => supabaseAdmin()

export interface SelectedGroup {
  id: number
  group_id: string
  group_name: string | null
}

// Get selected groups for an audience
export async function getSelectedGroups(audienceId: string) {
    await requireOwner()
  try {
    const supabase = createSupabaseAdminClient()
    
    const { data, error } = await supabase
      .from("whatsapp_groups")
      .select("id, group_id, group_name")
      .eq("audience_id", audienceId)
    
    if (error) {
      console.error("Error fetching selected groups:", error)
      return { success: false, error: error.message, data: [] }
    }
    
    return { success: true, data: data as SelectedGroup[] }
  } catch (error) {
    console.error("Error in getSelectedGroups:", error)
    return { 
      success: false, 
      error: error instanceof Error ? error.message : "Unknown error",
      data: []
    }
  }
}

// Add a group to an audience
export async function addGroupToAudience(audienceId: string, groupId: string, groupName: string) {
    await requireOwner()
  try {
    const supabase = createSupabaseAdminClient()
    
    const { data, error } = await supabase
      .from("whatsapp_groups")
      .insert({
        audience_id: audienceId,
        group_id: groupId,
        group_name: groupName
      })
      .select()
      .single()
    
    if (error) {
      console.error("Error adding group:", error)
      return { success: false, error: error.message }
    }
    
    revalidatePath(`/whatsapp/audiences/${audienceId}`)
    return { success: true, data }
  } catch (error) {
    console.error("Error in addGroupToAudience:", error)
    return { 
      success: false, 
      error: error instanceof Error ? error.message : "Unknown error"
    }
  }
}

// Remove a group from an audience
export async function removeGroupFromAudience(audienceId: string, groupId: string) {
    await requireOwner()
  try {
    const supabase = createSupabaseAdminClient()
    
    const { error } = await supabase
      .from("whatsapp_groups")
      .delete()
      .eq("audience_id", audienceId)
      .eq("group_id", groupId)
    
    if (error) {
      console.error("Error removing group:", error)
      return { success: false, error: error.message }
    }
    
    revalidatePath(`/whatsapp/audiences/${audienceId}`)
    return { success: true }
  } catch (error) {
    console.error("Error in removeGroupFromAudience:", error)
    return { 
      success: false, 
      error: error instanceof Error ? error.message : "Unknown error"
    }
  }
}
