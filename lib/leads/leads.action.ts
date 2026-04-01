"use server"

import { createClient } from "@/utils/supabase/server"
import { getUser } from "@/lib/auth.actions"
import { revalidatePath } from "next/cache";
import { insertLeadsTaskSchema, UpdateLeadsTaskStatus, updateLeadsTaskStatusSchema } from "./schema";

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
