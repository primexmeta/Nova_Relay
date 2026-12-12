// Development tool: which database tables (and live sources) each dashboard page could draw from.
// The Data panel on each page lists every column of these tables with real values, so the owner can tick
// what the page should show before the page is designed. Not used in production.

export type LiveSource = "whatsapp_status"

export interface ReviewPage {
  /** route pattern; [param] matches one path segment */
  route: string
  title: string
  tables: string[]
  live?: LiveSource[]
}

export const REVIEW_PAGES: ReviewPage[] = [
  { route: "/whatsapp/connect", title: "Connect WhatsApp", tables: ["whatsapp_connections"], live: ["whatsapp_status"] },
  { route: "/whatsapp", title: "WhatsApp dashboard", tables: ["whatsapp_campaigns", "whatsapp_sending_log", "whatsapp_audience_contacts", "wa_conversations", "automations", "auto_reply_log", "ai_interaction_log", "wa_leads"], live: ["whatsapp_status"] },
  { route: "/whatsapp/settings", title: "WhatsApp settings", tables: ["whatsapp_settings", "updates_stats"] },
  { route: "/whatsapp/audiences", title: "Audiences", tables: ["whatsapp_audiences", "whatsapp_audience_contacts", "opted_out_contacts"] },
  { route: "/whatsapp/audiences/[id]", title: "Audience detail", tables: ["whatsapp_audiences", "whatsapp_audience_contacts", "whatsapp_groups", "opted_out_contacts"] },
  { route: "/whatsapp/contact", title: "Contacts", tables: ["whatsapp_contacts", "whatsapp_audience_contacts", "opted_out_contacts"] },
  { route: "/whatsapp/templates", title: "Templates", tables: ["whatsapp_templates", "whatsapp_campaigns"] },
  { route: "/whatsapp/templates/[id]", title: "Template", tables: ["whatsapp_templates", "whatsapp_campaigns"] },
  { route: "/whatsapp/campaigns", title: "Campaigns", tables: ["whatsapp_campaigns", "whatsapp_sending_log", "whatsapp_group_sending_log", "updates_stats"] },
  { route: "/whatsapp/campaigns/[id]", title: "Campaign detail", tables: ["whatsapp_campaigns", "whatsapp_sending_log", "whatsapp_group_sending_log"] },
  { route: "/whatsapp/groups", title: "Groups", tables: ["whatsapp_groups", "whatsapp_settings"], live: ["whatsapp_status"] },
  {
    route: "/whatsapp/inbox",
    title: "Inbox",
    tables: [
      "wa_conversations", "wa_messages", "wa_conversation_tags", "wa_leads", "whatsapp_conversation_summaries",
      "wa_support_tickets", "wa_booking_requests", "wa_feedback_requests", "wa_drip_enrollments", "auto_reply_log",
      "opted_out_contacts", "whatsapp_audience_contacts",
    ],
    live: ["whatsapp_status"],
  },
  { route: "/whatsapp/automation", title: "Automations", tables: ["automations", "auto_reply_log", "automation_settings"] },
  { route: "/whatsapp/automation/[slug]", title: "Automation", tables: ["automations", "auto_reply_log", "automation_state", "automation_submissions", "ai_interaction_log"] },
  { route: "/whatsapp/webhook-automation", title: "Webhook automation", tables: ["webhook_contact", "system_settings"] },
  { route: "/whatsapp-api/settings", title: "WhatsApp API settings", tables: ["whatsapp_api_settings", "inbox_updates_stats"] },
  { route: "/whatsapp-api/documentation", title: "WhatsApp API docs", tables: ["whatsapp_api_settings"] },
  { route: "/logs/whatsapp", title: "WhatsApp logs", tables: ["whatsapp_sending_log", "whatsapp_inbox_messages"] },
  { route: "/logs/ai", title: "AI logs", tables: ["ai_interaction_log"] },
  { route: "/mcp", title: "MCP", tables: ["mcp_tool_log"] },
  { route: "/profile", title: "Profile", tables: ["users_profile"] },
  { route: "/system-settings", title: "System settings", tables: ["system_settings", "app_config", "settings"] },
]

function matches(route: string, path: string): boolean {
  const a = route.split("/").filter(Boolean)
  const b = path.split("/").filter(Boolean)
  return a.length === b.length && a.every((seg, i) => seg.startsWith("[") || seg === b[i])
}

export function findReviewPage(path: string): ReviewPage | null {
  const clean = path.split("?")[0].replace(/\/$/, "") || "/"
  // exact routes win over [param] routes
  return REVIEW_PAGES.find((p) => p.route === clean) ?? REVIEW_PAGES.find((p) => matches(p.route, clean)) ?? null
}

export function isDataReviewEnabled(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.DATA_REVIEW === "1"
}
