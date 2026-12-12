export const dynamic = "force-dynamic"

import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, CheckCircle2, Clock, Crown } from "lucide-react"
import { getCatalogItem } from "@/lib/automations/catalog"
import {
    getAutomod, getAutoTranslationAutomation, getBookingRequestsAutomation, getBusinessHoursAutomation, getCommands, getConditionsBasedState, getConversationTagsAutomation, getDripCampaignsAutomation, getEngagement,
    getFaqAutomation, getFeedbackRequestsAutomation, getGiveaways, getGroupWelcome, getInviteTracker, getLeadCaptureAutomation,
    getModeration, getPromptAutomation, getRecentReplies, getReEngagementAutomation, getScheduledActions, getSupportTicketsAutomation, getWeeklyDigestAutomation, getWorkerStatus,
} from "@/app/wa-automation-actions"
import { getConditionalFlows } from "@/app/automation-actions"
import { PromptAutomationEditor } from "@/components/automations/prompt-automation-editor"
import { FaqAutomationEditor } from "@/components/automations/faq-automation-editor"
import { InviteTrackerEditor } from "@/components/automations/invite-tracker-editor"
import { ScheduledActionsEditor } from "@/components/automations/scheduled-actions-editor"
import { GiveawayEditor } from "@/components/automations/giveaway-editor"
import { EngagementEditor } from "@/components/automations/engagement-editor"
import { ModerationEditor } from "@/components/automations/moderation-editor"
import { AutomodEditor } from "@/components/automations/automod-editor"
import { CommandsEditor } from "@/components/automations/commands-editor"
import { LeadCaptureEditor } from "@/components/automations/lead-capture-editor"
import { ConversationTagsEditor } from "@/components/automations/conversation-tags-editor"
import { BusinessHoursEditor } from "@/components/automations/business-hours-editor"
import { BookingRequestsEditor } from "@/components/automations/booking-requests-editor"
import { SupportTicketsEditor } from "@/components/automations/support-tickets-editor"
import { FeedbackRequestsEditor } from "@/components/automations/feedback-requests-editor"
import { GroupWelcomeEditor } from "@/components/automations/group-welcome-editor"
import { DripCampaignsEditor } from "@/components/automations/drip-campaigns-editor"
import { AutoTranslationEditor } from "@/components/automations/auto-translation-editor"
import { ReEngagementEditor } from "@/components/automations/re-engagement-editor"
import { ConditionsBasedEditor } from "@/components/automations/conditions-based-editor"
import { WeeklyDigestEditor } from "@/components/automations/weekly-digest-editor"
import { AutomationIcon } from "@/components/automations/automation-icons"

export default async function AutomationDetailPage({ params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params
    const item = getCatalogItem(slug)
    if (!item) notFound()

    if (slug === "command_based") {
        const [commands, status] = await Promise.all([getCommands(), getWorkerStatus()])
        return <CommandsEditor initialConfig={commands.config} initialEnabled={commands.enabled} initialChannel={commands.channel} status={status} />
    }

    if (slug === "prompt_based") {
        const [automation, status, replies] = await Promise.all([getPromptAutomation(), getWorkerStatus(), getRecentReplies()])
        return (
            <PromptAutomationEditor
                initialConfig={automation.config}
                initialEnabled={automation.enabled}
                initialChannel={automation.channel}
                status={status}
                recentReplies={replies}
            />
        )
    }

    if (slug === "faq") {
        const [faq, prompt, status, replies] = await Promise.all([
            getFaqAutomation(), getPromptAutomation(), getWorkerStatus(), getRecentReplies(8, ["faq"]),
        ])
        return (
            <FaqAutomationEditor
                initialConfig={faq.config}
                initialEnabled={faq.enabled}
                initialChannel={faq.channel}
                status={status}
                recentReplies={replies}
                businessName={prompt.config.business_name.trim() || undefined}
            />
        )
    }

    if (slug === "invite_tracker") {
        const [tracker, status] = await Promise.all([getInviteTracker(), getWorkerStatus()])
        return <InviteTrackerEditor initialConfig={tracker.config} initialEnabled={tracker.enabled} status={status} />
    }

    if (slug === "scheduled_actions") {
        const [scheduled, status, replies] = await Promise.all([getScheduledActions(), getWorkerStatus(), getRecentReplies(8, ["scheduled"])])
        return (
            <ScheduledActionsEditor
                initialConfig={scheduled.config}
                initialEnabled={scheduled.enabled}
                status={status}
                recentReplies={replies}
            />
        )
    }

    if (slug === "giveaway") {
        const [giveaways, status] = await Promise.all([getGiveaways(), getWorkerStatus()])
        return <GiveawayEditor initialConfig={giveaways.config} initialEnabled={giveaways.enabled} status={status} />
    }

    if (slug === "quiz_poll_challenge") {
        const [engagement, status] = await Promise.all([getEngagement(), getWorkerStatus()])
        return <EngagementEditor initialConfig={engagement.config} initialEnabled={engagement.enabled} initialChannel={engagement.channel} status={status} />
    }

    if (slug === "hate_speech_prevention") {
        const [moderation, status, replies] = await Promise.all([getModeration(), getWorkerStatus(), getRecentReplies(8, ["moderation"])])
        return <ModerationEditor initialConfig={moderation.config} initialEnabled={moderation.enabled} status={status} recentReplies={replies} />
    }

    if (slug === "automod") {
        const [automod, status, replies] = await Promise.all([getAutomod(), getWorkerStatus(), getRecentReplies(8, ["automod"])])
        return <AutomodEditor initialConfig={automod.config} initialEnabled={automod.enabled} status={status} recentReplies={replies} />
    }

    if (slug === "lead_capture") {
        const [leadCapture, status, prompt] = await Promise.all([getLeadCaptureAutomation(), getWorkerStatus(), getPromptAutomation()])
        return (
            <LeadCaptureEditor
                initialConfig={leadCapture.config}
                initialEnabled={leadCapture.enabled}
                initialChannel={leadCapture.channel}
                status={status}
                businessProfileSet={!!prompt.config.system_prompt.trim() || !!prompt.config.business_name.trim()}
            />
        )
    }

    if (slug === "conversation_tags") {
        const [tags, status, prompt] = await Promise.all([getConversationTagsAutomation(), getWorkerStatus(), getPromptAutomation()])
        return (
            <ConversationTagsEditor
                initialConfig={tags.config}
                initialEnabled={tags.enabled}
                initialChannel={tags.channel}
                status={status}
                businessProfileSet={!!prompt.config.system_prompt.trim() || !!prompt.config.business_name.trim()}
            />
        )
    }

    if (slug === "business_hours") {
        const [hours, status] = await Promise.all([getBusinessHoursAutomation(), getWorkerStatus()])
        return <BusinessHoursEditor initialConfig={hours.config} initialEnabled={hours.enabled} initialChannel={hours.channel} status={status} />
    }

    if (slug === "booking_requests") {
        const [booking, status, prompt] = await Promise.all([getBookingRequestsAutomation(), getWorkerStatus(), getPromptAutomation()])
        return (
            <BookingRequestsEditor
                initialConfig={booking.config}
                initialEnabled={booking.enabled}
                initialChannel={booking.channel}
                status={status}
                businessProfileSet={!!prompt.config.system_prompt.trim() || !!prompt.config.business_name.trim()}
            />
        )
    }

    if (slug === "support_tickets") {
        const [tickets, status, prompt] = await Promise.all([getSupportTicketsAutomation(), getWorkerStatus(), getPromptAutomation()])
        return (
            <SupportTicketsEditor
                initialConfig={tickets.config}
                initialEnabled={tickets.enabled}
                initialChannel={tickets.channel}
                status={status}
                businessProfileSet={!!prompt.config.system_prompt.trim() || !!prompt.config.business_name.trim()}
            />
        )
    }

    if (slug === "feedback_requests") {
        const [feedback, status] = await Promise.all([getFeedbackRequestsAutomation(), getWorkerStatus()])
        return <FeedbackRequestsEditor initialConfig={feedback.config} initialEnabled={feedback.enabled} initialChannel={feedback.channel} status={status} />
    }

    if (slug === "group_welcome") {
        const [welcome, status] = await Promise.all([getGroupWelcome(), getWorkerStatus()])
        return <GroupWelcomeEditor initialConfig={welcome.config} initialEnabled={welcome.enabled} status={status} />
    }

    if (slug === "drip_campaigns") {
        const [drip, status] = await Promise.all([getDripCampaignsAutomation(), getWorkerStatus()])
        return <DripCampaignsEditor initialConfig={drip.config} initialEnabled={drip.enabled} initialChannel={drip.channel} status={status} />
    }

    if (slug === "auto_translation") {
        const [translation, status, replies] = await Promise.all([getAutoTranslationAutomation(), getWorkerStatus(), getRecentReplies(8, ["translation"])])
        return <AutoTranslationEditor initialConfig={translation.config} initialEnabled={translation.enabled} initialChannel={translation.channel} status={status} recentReplies={replies} />
    }

    if (slug === "re_engagement") {
        const [reEngagement, status, replies] = await Promise.all([getReEngagementAutomation(), getWorkerStatus(), getRecentReplies(8, ["re_engagement"])])
        return <ReEngagementEditor initialConfig={reEngagement.config} initialEnabled={reEngagement.enabled} initialChannel={reEngagement.channel} status={status} recentReplies={replies} />
    }

    if (slug === "conditions_based") {
        const [state, status, flows] = await Promise.all([getConditionsBasedState(), getWorkerStatus(), getConditionalFlows("whatsapp")])
        return <ConditionsBasedEditor initialEnabled={state.enabled} initialChannel={state.channel} status={status} flows={flows} />
    }

    if (slug === "weekly_digest") {
        const [digest, status] = await Promise.all([getWeeklyDigestAutomation(), getWorkerStatus()])
        return <WeeklyDigestEditor initialConfig={digest.config} initialEnabled={digest.enabled} initialChannel={digest.channel} status={status} />
    }

    const header = (right?: React.ReactNode) => (
        <div className="bg-card rounded-xl border border-border/60 p-4 flex flex-wrap items-center gap-3">
            <Link href="/whatsapp/automation" className="p-1.5 rounded-md hover:bg-muted text-muted-foreground" aria-label="Back to automations">
                <ArrowLeft className="h-4 w-4" />
            </Link>
            <AutomationIcon automationKey={item.key} />
            <div className="flex-1 min-w-[200px]">
                <div className="flex items-center gap-1.5">
                    <h1 className="text-base font-semibold">{item.title}</h1>
                    {item.tier === "pro" && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                            <Crown className="h-2.5 w-2.5" />PRO
                        </span>
                    )}
                </div>
                <p className="text-xs text-muted-foreground">{item.description}</p>
            </div>
            {right}
        </div>
    )

    // Coming soon — show what the automation will do.
    return (
        <div className="w-full space-y-4">
            {header(
                <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground border border-border/60 rounded-full px-2.5 py-1">
                    <Clock className="h-3 w-3" />Coming soon
                </span>
            )}
            <div className="bg-card rounded-xl border border-border/60 p-6">
                <p className="text-sm font-semibold mb-3">What you&apos;ll be able to configure</p>
                <ul className="grid gap-2 sm:grid-cols-2">
                    {item.features.map(f => (
                        <li key={f} className="flex items-center gap-2 text-sm text-muted-foreground">
                            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />{f}
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    )
}
