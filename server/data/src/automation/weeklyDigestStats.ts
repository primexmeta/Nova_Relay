import { db } from "../../../config";
import { log } from "../../../config";
import type { Query } from "../../../../lib/db/builder";

export interface WeeklyDigestStats {
    leads: number;
    bookings: number;
    tickets_opened: number;
    tickets_resolved: number;
    sentiment: { positive: number; neutral: number; negative: number };
}

const countWhere = async (table: string, column: string, since: string, extra?: (q: Query) => Query): Promise<number> => {
    let q = db.from(table).select("*", { count: "exact", head: true }).gte(column, since);
    if (extra) q = extra(q);
    const { count, error } = await q;
    if (error) {
        log.error(`[WeeklyDigest] count(${table}) failed: ${error.message}`);
        return 0;
    }
    return count ?? 0;
};

/** Everything the weekly digest reports on, all scoped to `since` (an ISO timestamp, normally "7 days ago"). */
export const getWeeklyDigestStats = async (since: string): Promise<WeeklyDigestStats> => {
    const [leads, bookings, ticketsOpened, ticketsResolved, positive, neutral, negative] = await Promise.all([
        countWhere("wa_leads", "created_at", since),
        countWhere("wa_booking_requests", "created_at", since),
        countWhere("wa_support_tickets", "created_at", since),
        // "resolved this week" looks at when it was last updated into that status, not when it was first opened
        countWhere("wa_support_tickets", "updated_at", since, (q) => q.in("status", ["resolved", "closed"])),
        countWhere("wa_conversation_tags", "updated_at", since, (q) => q.eq("sentiment", "positive")),
        countWhere("wa_conversation_tags", "updated_at", since, (q) => q.eq("sentiment", "neutral")),
        countWhere("wa_conversation_tags", "updated_at", since, (q) => q.eq("sentiment", "negative")),
    ]);
    return {
        leads,
        bookings,
        tickets_opened: ticketsOpened,
        tickets_resolved: ticketsResolved,
        sentiment: { positive, neutral, negative },
    };
};
