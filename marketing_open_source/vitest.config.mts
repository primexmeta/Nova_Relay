import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Placeholder values so modules that read server/config/src/env.ts at import time can load. Tests never reach Supabase.
const testEnv = {
  NEXT_PUBLIC_SUPABASE_URL: "https://test.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon-key",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key",
  APP_SECRET: "test-app-secret",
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
