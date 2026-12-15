import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Tests never touch the live database (F21): DATA_DIR points at a throwaway folder and DATABASE_URL is cleared, so
// lib/db opens a fresh SQLite file. tests/setup-data-dir.ts gives each test file its own folder inside this one.
const testDataRoot = fs.mkdtempSync(path.join(os.tmpdir(), "mkt-vitest-"));

// Placeholder values so modules that read server/config/src/env.ts at import time can load.
const testEnv = {
  APP_SECRET: "test-app-secret",
  MCP_API_KEY: "test-mcp-key",
  DATA_DIR: testDataRoot,
  MKT_TEST_DATA_ROOT: testDataRoot,
  DATABASE_URL: "",
};

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    environment: "node",
    env: testEnv,
    setupFiles: ["./tests/setup-data-dir.ts"],
    include: ["**/*.test.ts"],
    exclude: ["node_modules/**", ".next/**", ".next-*/**", ".wwebjs_auth/**", ".wwebjs_cache/**"],
  },
});
