type EnvKey =
    | "NEXT_PUBLIC_SUPABASE_URL"
    | "NEXT_PUBLIC_SUPABASE_ANON_KEY"
    | "SUPABASE_SERVICE_ROLE_KEY"
    | "APP_SECRET"
    | "ANTHROPIC_API_KEY"
    | "ANTHROPIC_MODEL"
    | "MCP_API_KEY"
    | "DEBUG_MODE_ON";

const sourceEnv: Record<string, string | undefined> = process.env;

const readEnv = (key: EnvKey, required: boolean = true): string => {
    const value = sourceEnv[key];
    if (required && (!value || !value.trim())) {
        throw new Error(`Missing required environment variable: ${key}`);
    }
    return value || "";
};

export const env = {
    supabaseUrl: readEnv("NEXT_PUBLIC_SUPABASE_URL"),
    supabaseAnonKey: readEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    supabaseServiceRoleKey: readEnv("SUPABASE_SERVICE_ROLE_KEY"),
    // Signs and verifies the HS256 tokens the portal sends to /v1 and /mcp (and the ones POST /v1/auth hands out)
    appSecret: readEnv("APP_SECRET"),
    anthropicApiKey: readEnv("ANTHROPIC_API_KEY", false),
    anthropicModel: readEnv("ANTHROPIC_MODEL", false) || "claude-opus-5-5",
    mcpApiKey: readEnv("MCP_API_KEY", false), // Optional - API key for MCP clients (x-api-key header)
    debugModeOn: sourceEnv["DEBUG_MODE_ON"]?.toLowerCase() === "true",
};
