import type { AiTool } from "../../../lib/ai/providers";
import { callAiTool } from "../lib/aiCall";
import { log } from "../../config";
import { loadPromptAutomation } from "../prompt-based";
import type { SupportTicketsConfig } from "./config";

const TICKET_TOOL: AiTool = {
    name: "record_issue",
    description: "Decide whether this message reports a problem, complaint, or something that isn't working (not a sales question, not idle chat) and summarize it.",
    input_schema: {
        type: "object",
        properties: {
            is_issue: { type: "boolean", description: "True only if they're reporting something wrong, not asking to buy or just chatting." },
            is_detailed_enough: { type: "boolean", description: "True if the message already explains what's wrong well enough to act on; false if it's too vague (e.g. just 'I have a problem')." },
            issue_summary: { type: "string", description: "One or two sentences summarizing the problem, in your own words" },
            order_reference: { type: "string", description: "An order number, invoice number, or similar reference, if mentioned" },
        },
        required: ["is_issue", "is_detailed_enough"],
    },
};

export interface IssueIntent {
    is_issue: boolean;
    is_detailed_enough: boolean;
    issue_summary?: string;
    order_reference?: string;
}

const businessProfile = async (): Promise<string> => {
    const { config } = await loadPromptAutomation();
    return [
        config.business_name && `Business: ${config.business_name}${config.business_type ? ` (${config.business_type})` : ""}`,
        config.system_prompt,
    ].filter(Boolean).join("\n\n");
};

/** One Claude call: is this a support issue, and is there enough detail to log it? Never throws. */
export const extractIssue = async (config: SupportTicketsConfig, message: string, contact?: string): Promise<IssueIntent | null> => {
    if (!message.trim()) return null;
    try {
        const profile = await businessProfile();
        const system = [
            "You read one incoming WhatsApp message and decide if it's reporting a problem. Call record_issue.",
            profile || "No business profile is configured yet -- judge from the message alone.",
            config.business_context ? `Additional notes: ${config.business_context}` : "",
        ].filter(Boolean).join("\n\n");

        const toolUse = await callAiTool({ feature: "support_tickets", system: system, message, tool: TICKET_TOOL, contact });
        if (!toolUse) return null;
        return toolUse.input as IssueIntent;
    } catch (err) {
        log.error(`[SupportTickets] extraction failed: ${err instanceof Error ? err.message : String(err)}`);
        return null;
    }
};
