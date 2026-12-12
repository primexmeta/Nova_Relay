import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

/**
 * Set an email contact's status to "unsubscribed".
 * Called when email delivery fails permanently.
 */
export const updateEmailContactToUnsubscribed = async (contactId: string): Promise<void> => {
    const { error } = await supabase
        .from("contacts")
        .update({ status: "unsubscribed" })
        .eq("id", contactId);

    if (error) {
        log.error(`Failed to update contact ${contactId} to unsubscribed: ${error.message}`);
        throw new Error(`Failed to update contact status: ${error.message}`);
    }
};
