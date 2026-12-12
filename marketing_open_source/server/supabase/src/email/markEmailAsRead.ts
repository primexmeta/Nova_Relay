import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

/**
 * Mark an inbox email as read by setting its read_at timestamp.
 */
export const markEmailAsRead = async (emailId: string): Promise<any> => {
    const { data, error } = await supabase
        .from("inbox_emails")
        .update({
            read_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        })
        .eq("id", emailId)
        .select()
        .single();

    if (error) {
        log.error(`Failed to mark email ${emailId} as read: ${error.message}`);
        throw new Error(`Failed to mark email as read: ${error.message}`);
    }

    return data;
};
