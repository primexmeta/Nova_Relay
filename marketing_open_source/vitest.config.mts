import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Placeholder values so modules that read server/config/src/env.ts at import time can load.
const testEnv = {
  APP_SECRET: "test-app-secret",
  MCP_API_KEY: "test-mcp-key",
};

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    environment: "node",
    env: testEnv,
    include: ["**/*.test.ts"],
    exclude: ["node_modules/**", ".next/**", ".next-*/**", ".wwebjs_auth/**", ".wwebjs_cache/**"],
  },
});
