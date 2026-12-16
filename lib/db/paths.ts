import path from "node:path"

/** Where the database file, uploaded files and generated secrets live (DATA_DIR, default ./data). */
export const dataDir = (): string => path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR?.trim() || path.join(process.cwd(), "data"))
