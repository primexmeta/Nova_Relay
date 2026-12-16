import { getDb, checkDatabase } from "../../../lib/db";
import { log } from "./logger";

/** The database client every backend module reads and writes through (SQLite by default, Postgres with DATABASE_URL). */
export const db = getDb();

/** Opens the database (creating and updating it on first use) and checks it answers. */
export const verifyDatabase = async (): Promise<boolean> => {
    const r = await checkDatabase();
    if (!r.ok) log.error(`Database check failed: ${r.error}`);
    return r.ok;
};
