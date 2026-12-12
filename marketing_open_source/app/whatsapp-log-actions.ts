"use server"

import { requireOwner } from "@/lib/require-user"
import { createClient } from "@/utils/supabase/server"

export interface LogSettings {
  campaign_logs: string | null
  api_logs: string | null
}

export async function getLogSettings() {
    await requireOwner()
  try {
    const supabase = await createClient()
    
    const { data, error } = await supabase
      .from("whatsapp_settings")
      .select("campaign_logs, api_logs")
      .single()
    
    if (error) {
      console.error("Error fetching log settings:", error)
      return { success: false, error: error.message, data: null }
    }
    
    return { 
      success: true, 
      data: {
        campaign_logs: data.campaign_logs,
        api_logs: data.api_logs
      }
    }
  } catch (error) {
    console.error("Error in getLogSettings:", error)
    return { 
      success: false, 
      error: error instanceof Error ? error.message : "Unknown error",
      data: null
    }
  }
}

export async function updateLogSettings(campaignLogGroupId: string | null, apiLogGroupId: string | null) {
    await requireOwner()
  try {
    const supabase = await createClient()
    
    const { data, error } = await supabase
      .from("whatsapp_settings")
      .update({
        campaign_logs: campaignLogGroupId,
        api_logs: apiLogGroupId,
        updated_at: new Date().toISOString()
      })
      .eq("id", (await supabase.from("whatsapp_settings").select("id").single()).data?.id)
      .select()
      .single()
    
    if (error) {
      console.error("Error updating log settings:", error)
      return { success: false, error: error.message }
    }
    
    return { success: true, data }
  } catch (error) {
    console.error("Error in updateLogSettings:", error)
    return { 
      success: false, 
      error: error instanceof Error ? error.message : "Unknown error"
    }
  }
}
