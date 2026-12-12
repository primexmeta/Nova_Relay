"use server"

import { createClient, SupabaseClient } from "@supabase/supabase-js"
import { requireWorkspace } from "@/lib/workspace"
import { workspaceAdmin } from "@/lib/supabase/admin"
import { revalidatePath } from "next/cache"

// Workspace-pinned service-role client: see lib/supabase/admin.ts
const createSupabaseAdminClient = (): SupabaseClient => workspaceAdmin()

// ─── Types ────────────────────────────────────────────────────────────────────

export type SmsAudience = {
    id: string
    name: string
    description: string | null
    created_at: string
}

export type SmsContact = {
    id: string
    phone_number: string
    name: string | null
    company_name: string | null
    status: string | null
    custom_fields: any
    audience_id: string | null
    subscription_status: string
    source: string | null
    created_at: string
}

export type SmsTemplate = {
    id: string
    name: string
    description: string | null
    message_body: string
    status: string
    created_at: string
    updated_at: string
}

export type SmsCampaign = {
    id: string
    name: string
    status: string
    sent_at: string | null
    created_at: string
    delay_min_minutes: number
    delay_max_minutes: number
    audience_id: string | null
    template_id: string | null
}

export type SmsSettings = {
    id: string
    message_count: number
    time_frame_minutes: number
    break_min_minutes: number
    break_max_minutes: number
    created_at: string
    updated_at: string
}

// ─── Audience Actions ─────────────────────────────────────────────────────────

export async function getSmsAudiences() {
    const supabase = createSupabaseAdminClient()
    const { data, error } = await supabase
        .from('sms_audiences')
        .select('*')
        .order('created_at', { ascending: false })
    if (error) throw error
    return data as SmsAudience[]
}

export async function getSmsAudienceById(id: string) {
    const supabase = createSupabaseAdminClient()
    const { data, error } = await supabase
        .from('sms_audiences')
        .select('*')
        .eq('id', id)
        .single()
    if (error) throw error
    return data as SmsAudience
}

export async function createSmsAudience(formData: FormData) {
    const supabase = createSupabaseAdminClient()
    const name = formData.get('name') as string
    const description = formData.get('description') as string

    if (!name?.trim()) return { error: 'Audience name is required' }

    const { data, error } = await supabase
        .from('sms_audiences')
        .insert({ name: name.trim(), description: description?.trim() || null })
        .select()
        .single()
    if (error) return { error: error.message }
    revalidatePath('/sms/audiences')
    return { success: 'SMS audience created successfully!', data }
}

export async function deleteSmsAudience(id: string) {
    const supabase = createSupabaseAdminClient()
    const { error } = await supabase
        .from('sms_audiences')
        .delete()
        .eq('id', id)
    if (error) return { error: error.message }
    revalidatePath('/sms/audiences')
    return { success: 'SMS audience deleted successfully!' }
}

// ─── Contact Actions ──────────────────────────────────────────────────────────

export async function getSmsContacts(audienceId?: string) {
    const supabase = createSupabaseAdminClient()
    let query = supabase
        .from('sms_contacts')
        .select('*')
        .order('created_at', { ascending: false })
    if (audienceId) query = query.eq('audience_id', audienceId)
    const { data, error } = await query
    if (error) throw error
    return data as SmsContact[]
}

export async function createSmsContact(formData: FormData) {
    const supabase = createSupabaseAdminClient()
    const phone_number = formData.get('phone_number') as string
    const name = formData.get('name') as string
    const company_name = formData.get('company_name') as string
    const audience_id = formData.get('audience_id') as string
    const source = formData.get('source') as string

    if (!phone_number?.trim()) return { error: 'Phone number is required' }

    const { data, error } = await supabase
        .from('sms_contacts')
        .insert({
            phone_number: phone_number.trim(),
            name: name?.trim() || null,
            company_name: company_name?.trim() || null,
            audience_id: audience_id || null,
            source: source?.trim() || null,
        })
        .select()
        .single()
    if (error) return { error: error.message }
    revalidatePath('/sms/audiences')
    return { success: 'SMS contact created successfully!', data }
}

export async function importSmsContacts(
    audienceId: string,
    contacts: Array<{ phone_number: string; name?: string; company_name?: string; source?: string }>
) {
    const supabase = createSupabaseAdminClient()

    const uniqueMap = new Map<string, typeof contacts[0]>()
    for (const c of contacts) {
        if (!uniqueMap.has(c.phone_number)) uniqueMap.set(c.phone_number, c)
    }
    const uniqueContacts = Array.from(uniqueMap.values())
    const duplicateCount = contacts.length - uniqueContacts.length

    const toInsert = uniqueContacts.map(c => ({
        phone_number: c.phone_number,
        name: c.name || null,
        company_name: c.company_name || null,
        audience_id: audienceId,
        source: c.source || 'import',
    }))

    const { data, error } = await supabase
        .from('sms_contacts')
        .upsert(toInsert, { onConflict: 'phone_number,audience_id' })
        .select()
    if (error) return { error: error.message }

    revalidatePath('/sms/audiences')
    const msg = duplicateCount > 0
        ? `Imported ${data.length} SMS contacts! (${duplicateCount} duplicate${duplicateCount > 1 ? 's' : ''} removed)`
        : `Imported ${data.length} SMS contacts!`
    return { success: msg, data }
}

export async function updateSmsContact(id: string, formData: FormData) {
    const supabase = createSupabaseAdminClient()
    const phone_number = formData.get('phone_number') as string
    const name = formData.get('name') as string
    const company_name = formData.get('company_name') as string

    const { data, error } = await supabase
        .from('sms_contacts')
        .update({ phone_number, name: name || null, company_name: company_name || null })
        .eq('id', id)
        .select()
        .single()
    if (error) return { error: error.message }
    revalidatePath('/sms/audiences')
    return { success: 'SMS contact updated successfully!', data }
}

export async function deleteSmsContact(id: string) {
    const supabase = createSupabaseAdminClient()
    const { error } = await supabase.from('sms_contacts').delete().eq('id', id)
    if (error) return { error: error.message }
    revalidatePath('/sms/audiences')
    return { success: 'SMS contact deleted successfully!' }
}

export async function unsubscribeSmsContact(contactId: string) {
    const supabase = createSupabaseAdminClient()
    if (!contactId) return { error: 'Invalid request. Contact ID is missing.' }
    const { error } = await supabase
        .from('sms_contacts')
        .update({ subscription_status: 'unsubscribed' })
        .eq('id', contactId)
    if (error) return { error: 'Failed to unsubscribe. Please try again.' }
    return { success: 'You have been successfully unsubscribed from SMS messages.' }
}

export async function bulkDeleteSmsContacts(contactIds: string[]) {
    const supabase = createSupabaseAdminClient()
    if (!contactIds?.length) return { error: 'No contacts selected.' }
    const { error } = await supabase.from('sms_contacts').delete().in('id', contactIds)
    if (error) return { error: error.message }
    revalidatePath('/sms/audiences')
    return { success: `${contactIds.length} contact${contactIds.length > 1 ? 's' : ''} deleted successfully!` }
}

export async function bulkUnsubscribeSmsContacts(contactIds: string[]) {
    const supabase = createSupabaseAdminClient()
    if (!contactIds?.length) return { error: 'No contacts selected.' }
    const { error } = await supabase
        .from('sms_contacts')
        .update({ subscription_status: 'unsubscribed' })
        .in('id', contactIds)
    if (error) return { error: error.message }
    revalidatePath('/sms/audiences')
    return { success: `${contactIds.length} contact${contactIds.length > 1 ? 's' : ''} unsubscribed successfully!` }
}

// ─── Template Actions ─────────────────────────────────────────────────────────

export async function getSmsTemplates() {
    const supabase = createSupabaseAdminClient()
    const { data, error } = await supabase
        .from('sms_templates')
        .select('*')
        .order('created_at', { ascending: false })
    if (error) throw error
    return data as SmsTemplate[]
}

export async function getSmsTemplateById(id: string) {
    const supabase = createSupabaseAdminClient()
    const { data, error } = await supabase
        .from('sms_templates')
        .select('*')
        .eq('id', id)
        .single()
    if (error) throw error
    return data as SmsTemplate
}

export async function createSmsTemplate(formData: FormData) {
    const supabase = createSupabaseAdminClient()
    const name = formData.get('name') as string
    const description = formData.get('description') as string
    const message_body = formData.get('message_body') as string

    if (!name?.trim()) return { error: 'Template name is required' }
    if (!message_body?.trim()) return { error: 'Message body is required' }

    const { data, error } = await supabase
        .from('sms_templates')
        .insert({
            name: name.trim(),
            description: description?.trim() || null,
            message_body: message_body.trim(),
            status: 'active',
        })
        .select()
        .single()
    if (error) return { error: error.message }
    revalidatePath('/sms/templates')
    return { success: 'SMS template created successfully!', data }
}

export async function updateSmsTemplate(id: string, formData: FormData) {
    const supabase = createSupabaseAdminClient()
    const name = formData.get('name') as string
    const description = formData.get('description') as string
    const message_body = formData.get('message_body') as string

    const { data, error } = await supabase
        .from('sms_templates')
        .update({
            name,
            description: description || null,
            message_body: message_body || null,
            updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single()
    if (error) return { error: error.message }
    revalidatePath('/sms/templates')
    revalidatePath(`/sms/templates/${id}`)
    return { success: 'SMS template updated successfully!', data }
}

export async function deleteSmsTemplate(id: string) {
    const supabase = createSupabaseAdminClient()
    const { error } = await supabase.from('sms_templates').delete().eq('id', id)
    if (error) return { error: error.message }
    revalidatePath('/sms/templates')
    return { success: 'SMS template deleted successfully!' }
}

// ─── Campaign Actions ─────────────────────────────────────────────────────────

export async function getSmsCampaignsWithStats() {
    const supabase = createSupabaseAdminClient()
    const { data: campaigns, error } = await supabase
        .from('sms_campaigns')
        .select('*')
        .order('created_at', { ascending: false })
    if (error) throw error
    if (!campaigns) return []

    const campaignsWithStats = await Promise.all(
        campaigns.map(async (campaign: SmsCampaign) => {
            const { data: logs } = await supabase
                .from('sms_sending_log')
                .select('status, delivered_at')
                .eq('campaign_id', campaign.id)
            const stats = {
                total: logs?.length || 0,
                sent: logs?.filter(l => l.status === 'sent').length || 0,
                delivered: logs?.filter(l => l.delivered_at !== null).length || 0,
                failed: logs?.filter(l => l.status === 'failed').length || 0,
                pending: logs?.filter(l => l.status === 'pending').length || 0,
            }
            return { ...campaign, stats }
        })
    )
    return campaignsWithStats
}

export async function getSmsCampaignDetails(campaignId: string) {
    const supabase = createSupabaseAdminClient()
    const { data: campaign, error: campaignError } = await supabase
        .from('sms_campaigns')
        .select('*, sms_audiences(name), sms_templates(name, message_body)')
        .eq('id', campaignId)
        .single()
    if (campaignError) throw campaignError

    const { data: logs } = await supabase
        .from('sms_sending_log')
        .select('*, sms_contacts(phone_number, name)')
        .eq('campaign_id', campaignId)
        .order('created_at', { ascending: false })

    const stats = {
        total: logs?.length || 0,
        sent: logs?.filter(l => l.status === 'sent').length || 0,
        delivered: logs?.filter(l => l.delivered_at !== null).length || 0,
        failed: logs?.filter(l => l.status === 'failed').length || 0,
        pending: logs?.filter(l => l.status === 'pending').length || 0,
    }
    return { campaign, stats, logs }
}

export async function scheduleSmsCampaign({
    audienceId,
    templateId,
    delayMin,
    delayMax,
    contactIdsToSchedule,
    campaignName,
}: {
    audienceId: string
    templateId: string
    delayMin: number
    delayMax: number
    contactIdsToSchedule: string[]
    campaignName?: string
}) {
    const supabase = createSupabaseAdminClient()
    if (!contactIdsToSchedule?.length) return { error: 'No contacts were selected to be scheduled.' }

    const { data: template, error: templateError } = await supabase
        .from('sms_templates')
        .select('name')
        .eq('id', templateId)
        .single()
    if (templateError) return { error: `Database error: ${templateError.message}` }

    const { data: campaign, error: campaignError } = await supabase
        .from('sms_campaigns')
        .insert({
            name: campaignName || template.name,
            status: 'active',
            audience_id: audienceId,
            template_id: templateId,
            delay_min_minutes: delayMin,
            delay_max_minutes: delayMax,
        })
        .select('id')
        .single()
    if (campaignError) return { error: `Failed to schedule campaign: ${campaignError.message}` }

    const logs = contactIdsToSchedule.map(contactId => ({
        campaign_id: campaign.id,
        contact_id: contactId,
        status: 'pending',
    }))
    const { error: logError } = await supabase.from('sms_sending_log').insert(logs)
    if (logError) return { error: `Failed to create sending log: ${logError.message}` }

    revalidatePath('/sms/campaigns')
    return { success: `SMS campaign scheduled for ${contactIdsToSchedule.length} contacts!` }
}

export async function checkSmsAudienceForCampaign(audienceId: string, templateId: string) {
    const supabase = createSupabaseAdminClient()
    const { data: contacts, error: contactsError } = await supabase
        .from('sms_contacts')
        .select('id, phone_number')
        .eq('audience_id', audienceId)
        .eq('subscription_status', 'subscribed')
    if (contactsError) throw new Error(contactsError.message)
    if (!contacts?.length) return { total: 0, sent: 0, new: 0, newContactIds: [], allContactIds: [] }

    const contactIds = contacts.map(c => c.id)

    const { data: campaignsWithTemplate } = await supabase
        .from('sms_campaigns')
        .select('id')
        .eq('template_id', templateId)

    let sentContactIds = new Set<string>()
    if (campaignsWithTemplate?.length) {
        const campaignIds = campaignsWithTemplate.map(c => c.id)
        const { data: sentLogs } = await supabase
            .from('sms_sending_log')
            .select('contact_id')
            .in('campaign_id', campaignIds)
            .in('contact_id', contactIds)
            .eq('status', 'sent')
        sentContactIds = new Set((sentLogs || []).map(l => l.contact_id))
    }

    const newContacts = contacts.filter(c => !sentContactIds.has(c.id))
    return {
        total: contacts.length,
        sent: sentContactIds.size,
        new: newContacts.length,
        newContactIds: newContacts.map(c => c.id),
        allContactIds: contactIds,
    }
}

export async function pauseSmsCampaign(campaignId: string) {
    const supabase = createSupabaseAdminClient()
    const { error } = await supabase.from('sms_campaigns').update({ status: 'paused' }).eq('id', campaignId)
    if (error) return { error: error.message }
    revalidatePath('/sms/campaigns')
    return { success: 'SMS campaign paused successfully!' }
}

export async function resumeSmsCampaign(campaignId: string) {
    const supabase = createSupabaseAdminClient()
    const { error } = await supabase.from('sms_campaigns').update({ status: 'active' }).eq('id', campaignId)
    if (error) return { error: error.message }
    revalidatePath('/sms/campaigns')
    return { success: 'SMS campaign resumed successfully!' }
}

export async function deleteSmsCampaign(campaignId: string) {
    const supabase = createSupabaseAdminClient()
    const { error } = await supabase.from('sms_campaigns').delete().eq('id', campaignId)
    if (error) return { error: error.message }
    revalidatePath('/sms/campaigns')
    return { success: 'SMS campaign deleted successfully!' }
}

export async function resendSmsCampaign(campaignId: string, campaignName: string) {
    const supabase = createSupabaseAdminClient()
    const { data: orig, error: origError } = await supabase
        .from('sms_campaigns')
        .select('audience_id, template_id, delay_min_minutes, delay_max_minutes')
        .eq('id', campaignId)
        .single()
    if (origError) return { error: `Failed to fetch campaign: ${origError.message}` }
    if (!orig.audience_id || !orig.template_id) return { error: 'Campaign is missing audience or template' }

    const { data: contacts, error: cErr } = await supabase
        .from('sms_contacts')
        .select('id')
        .eq('audience_id', orig.audience_id)
        .eq('subscription_status', 'subscribed')
    if (cErr) return { error: `Failed to fetch contacts: ${cErr.message}` }
    if (!contacts?.length) return { error: 'No subscribed contacts found in the audience' }

    const { data: newCampaign, error: nErr } = await supabase
        .from('sms_campaigns')
        .insert({
            name: `${campaignName} (Resend)`,
            status: 'active',
            audience_id: orig.audience_id,
            template_id: orig.template_id,
            delay_min_minutes: orig.delay_min_minutes,
            delay_max_minutes: orig.delay_max_minutes,
        })
        .select('id')
        .single()
    if (nErr) return { error: `Failed to create new campaign: ${nErr.message}` }

    const { error: lErr } = await supabase.from('sms_sending_log').insert(
        contacts.map(c => ({ campaign_id: newCampaign.id, contact_id: c.id, status: 'pending' }))
    )
    if (lErr) return { error: `Failed to schedule messages: ${lErr.message}` }

    revalidatePath('/sms/campaigns')
    revalidatePath(`/sms/campaigns/${campaignId}`)
    return { success: `Campaign resent for ${contacts.length} contacts.`, campaignId: newCampaign.id }
}

export async function updateSmsCampaignStatus(campaignId: string, status: string) {
    const supabase = createSupabaseAdminClient()
    const validStatuses = ['active', 'inactive', 'completed', 'paused']
    if (!validStatuses.includes(status)) return { error: 'Invalid status value' }

    const { error } = await supabase.from('sms_campaigns').update({ status }).eq('id', campaignId)
    if (error) return { error: error.message }

    revalidatePath('/sms/campaigns')
    revalidatePath(`/sms/campaigns/${campaignId}`)
    return { success: `Campaign status updated to ${status}!` }
}

// ─── Settings Actions ─────────────────────────────────────────────────────────

export async function getSmsSettings(): Promise<SmsSettings> {
    const supabase = createSupabaseAdminClient()
    const { data, error } = await supabase.from('sms_settings').select('*').limit(1).single()
    if (error) {
        return {
            id: '',
            message_count: 100,
            time_frame_minutes: 60,
            break_min_minutes: 5,
            break_max_minutes: 15,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        }
    }
    return data as SmsSettings
}

export async function saveSmsSettings(formData: FormData) {
    // credentials, branding and rate limits belong to the workspace's admins and owner, not to every member
    await requireWorkspace("admin")
    const supabase = createSupabaseAdminClient()
    const messageCount = parseInt(formData.get('message_count') as string)
    const timeFrameMinutes = parseInt(formData.get('time_frame_minutes') as string)
    const breakMinMinutes = parseInt(formData.get('break_min_minutes') as string)
    const breakMaxMinutes = parseInt(formData.get('break_max_minutes') as string)

    if (isNaN(messageCount) || messageCount <= 0) return { error: 'Message count must be a positive number.' }
    if (isNaN(timeFrameMinutes) || timeFrameMinutes <= 0) return { error: 'Time frame must be a positive number.' }
    if (isNaN(breakMinMinutes) || breakMinMinutes < 0) return { error: 'Minimum break time must be 0 or greater.' }
    if (isNaN(breakMaxMinutes) || breakMaxMinutes < 0) return { error: 'Maximum break time must be 0 or greater.' }
    if (breakMinMinutes > breakMaxMinutes) return { error: 'Minimum break time cannot exceed maximum.' }

    const { data: existing } = await supabase.from('sms_settings').select('id').limit(1).single()
    const settingsData = {
        message_count: messageCount,
        time_frame_minutes: timeFrameMinutes,
        break_min_minutes: breakMinMinutes,
        break_max_minutes: breakMaxMinutes,
        updated_at: new Date().toISOString(),
    }

    const { error } = existing
        ? await supabase.from('sms_settings').update(settingsData).eq('id', existing.id)
        : await supabase.from('sms_settings').insert(settingsData)

    if (error) return { error: `Failed to save settings: ${error.message}` }
    revalidatePath('/sms/settings')
    return { success: 'SMS settings saved successfully!' }
}
