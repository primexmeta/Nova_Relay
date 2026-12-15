import { log } from "../../../config";
import { listAudiences, type AudienceWithCount } from "../audiences/audiences";

/** An audience with is_group and contact_count (phone contacts, or linked groups for a group audience) (F8). */
export type Audience = AudienceWithCount;

/**
 * Every audience, newest first, for GET /v1/audience. Kept under its old name; the work is done by listAudiences.
 * Returns [] (and logs) when the database cannot be read.
 */
export const getAllAudiences = async (): Promise<Audience[]> => {
    const result = await listAudiences({ withCounts: true });
    if (result.error !== undefined) {
        log.error(`Error fetching audiences: ${result.message}`);
        return [];
    }
    return result.data;
};
