"use server"

import { createClient } from "@/utils/supabase/server"
import { getUser } from "@/lib/auth.actions"
import { revalidatePath } from "next/cache";
import { insertLeadsTaskSchema, UpdateLeadsTaskStatus, updateLeadsTaskStatusSchema } from "./schema";

/**
 * LEAD EXTRACTOR INTEGRATION NOTES:
 * 
 * This file contains actions for managing lead extractor tasks. Once the lead extractor
 * completes its execution and returns data, that data should be processed using the
 * processLeadExtractorData function from ./audience-actions.ts
 * 
 * Complete Integration Flow:
 * 1. User creates task via addLeadsTask() → saved in leads_extractor_tasks table
 * 2. External lead extractor service reads active tasks via getActiveLeadsTasks()
 * 3. Service extracts leads based on gap_interval schedule
 * 4. Service calls submitLeadsExtractorData() with extracted leads
 * 5. Data is processed and saved to:
 *    - WhatsApp: audiences + whatsapp_audience tables
 *    - Email: audiences + email_audience tables
 *    - SMS/Instagram: audiences table only
 * 6. Task updated_at timestamp is updated
 * 
 * Expected Lead Data Format:
 * {
 *   taskId: string,
 *   leads: [
 *     {
 *       platform: "whatsapp" | "email" | "sms" | "instagram",
 *       contact_info: string (phone/email),
 *       name?: string,
 *       custom_data?: Record<string, any>
 *     }
 *   ]
 * }
 * 
 * TODO: Add API key authentication for submitLeadsExtractorData
 * TODO: Add task execution history tracking table
 * TODO: Implement retry logic for failed lead processing
 * TODO: Add rate limiting for lead submission
 */

export const addLeadsTask = async(rawInput: unknown) => {
    try {
        const supabase = await createClient();
        const user = await getUser();

        if (!user) {
            return { success: false, error: "Unauthorized" }
        }

        const validatedData = insertLeadsTaskSchema.parse(rawInput);

        const { data, error} = await supabase
        .from("leads_extractor_tasks")
        .insert({
            ...validatedData,
            user_id: user.id,
        })
        .select()
        .single()

        if (error) {
            throw error
        }

        revalidatePath('/leads-extractor')
        return { success: true, data }
    } catch (error) {
        console.log("Add Task Error: ", error)
        return { success: false, error: error instanceof Error ? error.message : "Validation or Database error" }
    }
};

export const getLeadsTasks = async() => {
    try {
        const supabase = await createClient();  
        const user = await getUser();

        if (!user) {
            return { success: false, error: "Unauthorized" }
        }

        const { data, error} = await supabase
        .from("leads_extractor_tasks")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })

        if (error) {
            throw error
        }

        return { success: true, data }
    } catch (error) {
        console.log(error)
        return { success: false, error }
    }
};

/**
 * Handle lead extractor results and save to appropriate audience tables
 * 
 * This function is called when the lead extractor completes a task and returns data.
 * It processes the extracted leads and saves them to:
 * - WhatsApp leads: audiences + whatsapp_audience tables
 * - Email leads: audiences + email_audience tables  
 * - SMS/Instagram: audiences table only
 * 
 * @param taskId - The ID of the lead extractor task
 * @param extractedData - The leads data returned from lead extractor API
 * @returns Result with success status and processed data summary
 */
export const handleLeadExtractorResult = async(
  taskId: string,
  extractedData: any // TODO: Update type when lead extractor API response structure is finalized
) => {
  try {
    const supabase = await createClient();
    const user = await getUser();

    if (!user) {
      return { success: false, error: "Unauthorized" }
    }

    // Get the task to determine audience type and other details
    const { data: task, error: taskError } = await supabase
      .from("leads_extractor_tasks")
      .select("*")
      .eq("id", taskId)
      .eq("user_id", user.id)
      .single();

    if (taskError || !task) {
      return { success: false, error: "Task not found or unauthorized" }
    }

    // Import processLeadExtractorData dynamically to avoid circular dependencies
    const { processLeadExtractorData } = await import("./audience-actions");

    // Create audience name based on task prompt and platform
    const audienceName = `${task.audience_type.toUpperCase()} - ${task.prompt.substring(0, 50)}`;
    const audienceDescription = `Auto-generated from lead extractor task on ${new Date().toLocaleDateString()}. Prompt: ${task.prompt}`;

    // Process the leads using audience-actions.ts
    const result = await processLeadExtractorData(
      taskId,
      extractedData,
      audienceName,
      audienceDescription
    );

    if (result.success) {
      // Optionally update task with completion info
      await supabase
        .from("leads_extractor_tasks")
        .update({ 
          updated_at: new Date().toISOString(),
          // TODO: Add last_run_at, leads_extracted_count fields if needed
        })
        .eq("id", taskId);
    }

    return result;
  } catch (error) {
    console.error("Handle Lead Extractor Result Error:", error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : "Failed to process lead extractor results"
    }
  }
};

export const updateLeadsTask = async(id: string, updates: UpdateLeadsTaskStatus) => {
    try {
        // Enforce strict type validation ensuring only status can flow down
        const validatedUpdates = updateLeadsTaskStatusSchema.parse(updates);

        const supabase = await createClient();
        const user = await getUser();

        if (!user) {
            return { success: false, error: "Unauthorized" }
        }

        const { data, error} = await supabase
        .from("leads_extractor_tasks")
        .update(validatedUpdates)
        .eq("id", id)
        .eq("user_id", user.id)
        .select()
        .single();

        if (error) {
            throw error
        }

        revalidatePath('/leads-extractor')
        return { success: true, data }
    } catch (error) {
        console.log(error)
        return { success: false, error }
    }
}

/**
 * Get all active lead extractor tasks
 * This function should be called by external lead extractor service to fetch tasks that need processing
 * 
 * Returns tasks with:
 * - status = 'active'
 * - start_time <= current time
 * - end_time is null OR end_time >= current time
 * 
 * @returns Array of active tasks
 */
export const getActiveLeadsTasks = async() => {
    try {
        const supabase = await createClient();
        
        const now = new Date().toISOString();

        const { data, error } = await supabase
            .from("leads_extractor_tasks")
            .select("*")
            .eq("status", "active")
            .lte("start_time", now)
            .or(`end_time.is.null,end_time.gte.${now}`)
            .order("created_at", { ascending: false });

        if (error) {
            throw error;
        }

        return { success: true, data };
    } catch (error) {
        console.error("Get Active Tasks Error:", error);
        return { success: false, error: error instanceof Error ? error.message : "Failed to fetch active tasks" };
    }
}

/**
 * Submit extracted leads data - This replaces the API route
 * Called by external lead extractor service when leads are extracted
 * 
 * This is the main entry point for lead submission that was previously handled by /api/leads/webhook
 * 
 * @param taskId - ID of the task that generated these leads
 * @param leads - Array of extracted leads
 * @param apiKey - Optional API key for authentication (TODO: implement verification)
 * @returns Processing result with success status and data summary
 */
export const submitLeadsExtractorData = async(
    taskId: string,
    leads: any[],
    apiKey?: string
) => {
    try {
        // TODO: Add API key validation
        // if (!apiKey || !isValidApiKey(apiKey)) {
        //     return { success: false, error: "Unauthorized - Invalid API key" }
        // }

        // Validate inputs
        if (!taskId) {
            return { success: false, error: "taskId is required" };
        }

        if (!leads || !Array.isArray(leads)) {
            return { success: false, error: "leads array is required" };
        }

        if (leads.length === 0) {
            return { success: false, error: "leads array cannot be empty" };
        }

        // Process the leads
        const result = await handleLeadExtractorResult(taskId, { leads });

        if (result.success) {
            revalidatePath('/leads-extractor');
            return {
                success: true,
                message: `Successfully processed ${leads.length} leads`,
                data: result.data
            };
        }

        return result;
    } catch (error) {
        console.error("Submit Leads Error:", error);
        return {
            success: false,
            error: error instanceof Error ? error.message : "Failed to submit leads"
        };
    }
}

/**
 * Manual trigger to execute a specific task
 * This can be used for testing or manual execution
 * 
 * @param taskId - ID of the task to execute
 * @returns Success status
 */
export const manuallyExecuteTask = async(taskId: string) => {
    try {
        const supabase = await createClient();
        const user = await getUser();

        if (!user) {
            return { success: false, error: "Unauthorized" }
        }

        // Verify task exists and belongs to user
        const { data: task, error: taskError } = await supabase
            .from("leads_extractor_tasks")
            .select("*")
            .eq("id", taskId)
            .eq("user_id", user.id)
            .single();

        if (taskError || !task) {
            return { success: false, error: "Task not found or unauthorized" }
        }

        // Here you would trigger your external lead extractor service
        // For now, just return a message
        return { 
            success: true, 
            message: "Task execution triggered. External service should process this task.",
            taskId: task.id,
            prompt: task.prompt,
            audienceType: task.audience_type
        };
    } catch (error) {
        console.error("Manual Execute Task Error:", error);
        return { 
            success: false, 
            error: error instanceof Error ? error.message : "Failed to execute task"
        }
    }
}
