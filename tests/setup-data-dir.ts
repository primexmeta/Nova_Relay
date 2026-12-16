import fs from "node:fs";
import path from "node:path";

// Runs before every test file (vitest.config.mts). Gives the file its own empty DATA_DIR inside the test root, so
// files running in parallel never share a SQLite database and nothing reaches the live ./data folder (F21).
// A test that sets DATA_DIR itself at the top of the file still wins: its code runs after this.
const root = process.env.MKT_TEST_DATA_ROOT;
if (root) {
    fs.mkdirSync(root, { recursive: true });
    process.env.DATA_DIR = fs.mkdtempSync(path.join(root, "file-"));
}
delete process.env.DATABASE_URL;
