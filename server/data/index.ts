// WhatsApp db queries
export * from "./src/whatsapp/getOldestActiveCampaignWithContact";
export * from "./src/whatsapp/updateCampaignStatus";
export * from "./src/whatsapp/updateSendingLogStatus";
export * from "./src/whatsapp/updateSendingLogByMessageId";
export * from "./src/whatsapp/upsertWhatsAppChatMessage";
export * from "./src/whatsapp/conversationSummary";

// Automation Engine
export * from "./src/automation/automationSettings";
export * from "./src/automation/aiPromptConfig";
export * from "./src/automation/conditionalFlows";
export * from "./src/automation/flowSessions";
export * from "./src/automation/autoReplyLog";
export * from "./src/automation/aiInteractionLog";
export * from "./src/automation/waLeads";
export * from "./src/automation/waConversationTags";
export * from "./src/automation/waBookingRequests";
export * from "./src/automation/waSupportTickets";
export * from "./src/automation/waFeedbackRequests";
export * from "./src/automation/waDripEnrollments";
export * from "./src/automation/waContactActivity";
export * from "./src/automation/weeklyDigestStats";
export * from "./src/whatsapp/updateGroupSendingLogStatus";
export * from "./src/whatsapp/getStats";
export * from "./src/whatsapp/getWhatsappSettings";
export * from "./src/whatsapp/getWhatsappLogs";
export * from "./src/whatsapp/getPhoneSecret";
export * from "./src/whatsapp/apiCredentials";
export * from "./src/whatsapp/insertInboxMessage";
export * from "./src/whatsapp/getRecentInboxMessages";
export * from "./src/whatsapp/updateInboxMessageStatus";
export * from "./src/whatsapp/getCooldownAndBreakSettings";
export * from "./src/whatsapp/getInboxMessagesBeforeOneMinute";
export * from "./src/whatsapp/getInboxStats";
export * from "./src/whatsapp/getAllAudiences";
export * from "./src/whatsapp/insertContact";

// MCP audit log
export * from "./src/mcp/insertMcpToolLog";

export * from "./src/whatsapp/connection";
