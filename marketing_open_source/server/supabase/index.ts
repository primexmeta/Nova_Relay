// WhatsApp supabase queries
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
export * from "./src/workspace/workspaces";
export * from "./src/whatsapp/insertInboxMessage";
export * from "./src/whatsapp/getStoredChatHistory";
export * from "./src/whatsapp/getRecentInboxMessages";
export * from "./src/whatsapp/updateInboxMessageStatus";
export * from "./src/whatsapp/getCooldownAndBreakSettings";
export * from "./src/whatsapp/getInboxMessagesBeforeOneMinute";
export * from "./src/whatsapp/getInboxStats";
export * from "./src/whatsapp/getAllAudiences";
export * from "./src/whatsapp/insertContact";

// SMS supabase queries
export * from "./src/sms/getOldestActiveSmsCampaignWithContact";
export * from "./src/sms/getSmsStats";
export * from "./src/sms/getSmsSettings";
export * from "./src/sms/updateSmsCampaignStatus";
export * from "./src/sms/updateSmsSendingLogStatus";
export * from "./src/sms/getSmsAudiences";
export * from "./src/sms/upsertSmsContacts";

// MCP audit log
export * from "./src/mcp/insertMcpToolLog";

// Instagram inbox persistence
export * from "./src/instagram/storeInstagramMessages";

// Email supabase queries
export * from "./src/email/getEmailPendingJobs";
export * from "./src/email/updateEmailLogStatus";
export * from "./src/email/updateEmailContactToUnsubscribed";
export * from "./src/email/upsertEmailContacts";
export * from "./src/email/getEmailAudiences";
export * from "./src/email/getEmailAudienceById";
export * from "./src/email/storeIncomingEmail";
export * from "./src/email/getEmailInboxGroupedBySender";
export * from "./src/email/getEmailsBySender";
export * from "./src/email/emailConversationSummary";
export * from "./src/email/markEmailAsRead";
export * from "./src/email/getEmailCampaignPendingCount";
export * from "./src/email/updateEmailCampaignStatus";export * from "./src/workspace/connections";
