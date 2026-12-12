type EnvKey =
    | "NEXT_PUBLIC_SUPABASE_URL"
    | "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
    | "SUPABASE_SERVICE_ROLE_KEY"
    | "JWT_SECRET"
    | "RESEND_API_KEY"
    | "MAIL_SENDER"
    | "MAIL_RECEIVER"
    | "MAIL_LOGO_URL"
    | "DASHBOARD_DOMAIN"
    | "RESEND_WEBHOOK_SECRET"
    | "TWILIO_ACCOUNT_SID"
    | "TWILIO_AUTH_TOKEN"
    | "TWILIO_PHONE_NUMBER"
    | "ANTHROPIC_API_KEY"
    | "ANTHROPIC_MODEL"
    | "MCP_API_KEY"
    | "INSTAGRAM_ACCESS_TOKEN"
    | "INSTAGRAM_ACCOUNT_ID"
    | "INSTAGRAM_GRAPH_VERSION"
    | "META_GRAPH_URL"
    | "DEBUG_MODE_ON";

const sourceEnv: Record<string, string | undefined> =
    typeof Bun !== "undefined" && Bun.env ? Bun.env : process.env;

const readEnv = (key: EnvKey, required: boolean = true): string => {
    const value = sourceEnv[key];
    if (required && (!value || !value.trim())) {
        throw new Error(`Missing required environment variable: ${key}`);
    }
    return value || "";
};

export const env = {
    supabaseUrl: readEnv("NEXT_PUBLIC_SUPABASE_URL"),
    supabaseAnonKey: readEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
    supabaseServiceRoleKey: readEnv("SUPABASE_SERVICE_ROLE_KEY"),
    jwtSecret: readEnv("JWT_SECRET"),
    resendApiKey: readEnv("RESEND_API_KEY"),
    mailSender: readEnv("MAIL_SENDER"),
    mailReceiver: readEnv("MAIL_RECEIVER"),
    mailLogoUrl: readEnv("MAIL_LOGO_URL", false), // Optional
    dashboardDomain: readEnv("DASHBOARD_DOMAIN", false), // Optional - used for unsubscribe links in emails
    resendWebhookSecret: readEnv("RESEND_WEBHOOK_SECRET", false), // Optional - for Resend webhook signature verification
    twilioAccountSid: readEnv("TWILIO_ACCOUNT_SID", false),
    twilioAuthToken: readEnv("TWILIO_AUTH_TOKEN", false),
    twilioPhoneNumber: readEnv("TWILIO_PHONE_NUMBER", false),
    anthropicApiKey: readEnv("ANTHROPIC_API_KEY", false),
    anthropicModel: readEnv("ANTHROPIC_MODEL", false) || "claude-opus-5-5",
    mcpApiKey: readEnv("MCP_API_KEY", false), // Optional - API key for MCP clients (x-api-key header)
    instagramAccessToken: readEnv("INSTAGRAM_ACCESS_TOKEN", false), // Optional - Meta Graph API token for Instagram MCP
    instagramAccountId: readEnv("INSTAGRAM_ACCOUNT_ID", false), // Optional - Instagram Business account ID
    instagramGraphVersion: readEnv("INSTAGRAM_GRAPH_VERSION", false) || "v21.0",
    metaGraphUrl: (readEnv("META_GRAPH_URL", false) || "https://graph.facebook.com").replace(/\/+$/, ""), // Optional - override for local testing against a mock Graph API
    debugModeOn: sourceEnv["DEBUG_MODE_ON"]?.toLowerCase() === "true",
};