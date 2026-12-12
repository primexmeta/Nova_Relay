"use server"

import { createClient, SupabaseClient } from "@supabase/supabase-js"
import { supabaseAdmin } from "@/lib/supabase/admin"
import { randomBytes } from "node:crypto"
import { revalidatePath } from "next/cache"
import { requireOwner } from "@/lib/require-user"
import { uploadToMediaBucket } from '@/lib/media/storage'

// Helper to create the admin client to avoid repetition
// Service-role client: see lib/supabase/admin.ts
const createSupabaseAdminClient = (): SupabaseClient => supabaseAdmin()

// Types
export type WhatsAppAudience = {
    id: string
    name: string
    description: string | null
    is_group: boolean
    created_at: string
}

export type WhatsAppContact = {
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

export type WhatsAppTemplate = {
    id: string
    name: string
    description: string | null
    message_body: string
    status: string
    media_url: string | null
    created_at: string
    updated_at: string
}

export type WhatsAppCampaign = {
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

// ============= AUDIENCE ACTIONS =============

export async function getWhatsAppAudiences() {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    const { data, error } = await supabase
        .from('whatsapp_audiences')
        .select('*')
        .order('created_at', { ascending: false })
    
    if (error) throw error
    return data as WhatsAppAudience[]
}

export async function getWhatsAppAudienceById(id: string) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    const { data, error } = await supabase
        .from('whatsapp_audiences')
        .select('*')
        .eq('id', id)
        .single()
    
    if (error) throw error
    return data as WhatsAppAudience
}

export async function createWhatsAppAudience(formData: FormData) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    const name = formData.get('name') as string
    const description = formData.get('description') as string
    const is_group = formData.get('is_group') === 'true'
    
    const { data, error } = await supabase
        .from('whatsapp_audiences')
        .insert({ name, description, is_group })
        .select()
        .single()
    
    if (error) return { error: error.message }
    
    revalidatePath('/whatsapp/audiences')
    return { success: 'WhatsApp audience created successfully!', data }
}

export async function deleteWhatsAppAudience(id: string) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    const { error } = await supabase
        .from('whatsapp_audiences')
        .delete()
        .eq('id', id)
    
    if (error) return { error: error.message }
    
    revalidatePath('/whatsapp/audiences')
    return { success: 'WhatsApp audience deleted successfully!' }
}

// ============= CONTACT ACTIONS =============

export async function getWhatsAppContacts(audienceId?: string) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    let query = supabase
        .from('whatsapp_audience_contacts')
        .select('*')
        .order('created_at', { ascending: false })
    
    if (audienceId) {
        query = query.eq('audience_id', audienceId)
    }
    
    const { data, error } = await query
    
    if (error) throw error
    return data as WhatsAppContact[]
}

export async function createWhatsAppContact(formData: FormData) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    const phone_number = formData.get('phone_number') as string
    const name = formData.get('name') as string
    const company_name = formData.get('company_name') as string
    const audience_id = formData.get('audience_id') as string
    
    const { data, error } = await supabase
        .from('whatsapp_audience_contacts')
        .insert({ 
            phone_number, 
            name: name || null, 
            company_name: company_name || null,
            audience_id: audience_id || null
        })
        .select()
        .single()
    
    if (error) return { error: error.message }
    
    revalidatePath('/whatsapp/audiences')
    return { success: 'WhatsApp contact created successfully!', data }
}

export async function importWhatsAppContacts(
    audienceId: string, 
    contacts: Array<{ phone_number: string; name?: string; company_name?: string; source?: string }>
) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    // Deduplicate contacts by phone_number (keep the first occurrence)
    const uniqueContactsMap = new Map<string, typeof contacts[0]>()
    for (const contact of contacts) {
        if (!uniqueContactsMap.has(contact.phone_number)) {
            uniqueContactsMap.set(contact.phone_number, contact)
        }
    }
    
    const uniqueContacts = Array.from(uniqueContactsMap.values())
    const duplicateCount = contacts.length - uniqueContacts.length
    
    const contactsToInsert = uniqueContacts.map(contact => ({
        phone_number: contact.phone_number,
        name: contact.name || null,
        company_name: contact.company_name || null,
        audience_id: audienceId,
        source: contact.source || 'import'
    }))
    
    const { data, error } = await supabase
        .from('whatsapp_audience_contacts')
        .upsert(contactsToInsert, { onConflict: 'phone_number' })
        .select()
    
    if (error) return { error: error.message }
    
    revalidatePath('/whatsapp/audiences')
    
    const successMessage = duplicateCount > 0 
        ? `Imported ${data.length} WhatsApp contacts! (${duplicateCount} duplicate${duplicateCount > 1 ? 's' : ''} removed)`
        : `Imported ${data.length} WhatsApp contacts!`
    
    return { success: successMessage, data }
}

export async function updateWhatsAppContact(id: string, formData: FormData) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    const phone_number = formData.get('phone_number') as string
    const name = formData.get('name') as string
    const company_name = formData.get('company_name') as string
    
    const { data, error } = await supabase
        .from('whatsapp_audience_contacts')
        .update({ 
            phone_number, 
            name: name || null, 
            company_name: company_name || null
        })
        .eq('id', id)
        .select()
        .single()
    
    if (error) return { error: error.message }
    
    revalidatePath('/whatsapp/audiences')
    return { success: 'WhatsApp contact updated successfully!', data }
}

export async function deleteWhatsAppContact(id: string) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    const { error } = await supabase
        .from('whatsapp_audience_contacts')
        .delete()
        .eq('id', id)
    
    if (error) return { error: error.message }
    
    revalidatePath('/whatsapp/audiences')
    return { success: 'WhatsApp contact deleted successfully!' }
}

export async function unsubscribeWhatsAppContact(contactId: string) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    if (!contactId) return { error: "Invalid request. Contact ID is missing." }
    
    const { error } = await supabase
        .from('whatsapp_audience_contacts')
        .update({ subscription_status: 'unsubscribed' })
        .eq('id', contactId)
    
    if (error) return { error: "Failed to unsubscribe. Please try again." }
    return { success: "You have been successfully unsubscribed from WhatsApp messages." }
}

export async function bulkDeleteWhatsAppContacts(contactIds: string[]) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    if (!contactIds || contactIds.length === 0) {
        return { error: "No contacts selected." }
    }
    
    const { error } = await supabase
        .from('whatsapp_audience_contacts')
        .delete()
        .in('id', contactIds)
    
    if (error) return { error: error.message }
    
    revalidatePath('/whatsapp/audiences')
    return { success: `${contactIds.length} contact${contactIds.length > 1 ? 's' : ''} deleted successfully!` }
}

export async function bulkUnsubscribeWhatsAppContacts(contactIds: string[]) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    if (!contactIds || contactIds.length === 0) {
        return { error: "No contacts selected." }
    }
    
    const { error } = await supabase
        .from('whatsapp_audience_contacts')
        .update({ subscription_status: 'unsubscribed' })
        .in('id', contactIds)
    
    if (error) return { error: error.message }
    
    revalidatePath('/whatsapp/audiences')
    return { success: `${contactIds.length} contact${contactIds.length > 1 ? 's' : ''} unsubscribed successfully!` }
}

// ============= TEMPLATE ACTIONS =============

export async function getWhatsAppTemplates() {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    // Try RPC first (workaround for schema cache issue)
    const { data: rpcData, error: rpcError } = await supabase.rpc('get_whatsapp_templates')
    if (!rpcError && rpcData) return rpcData as WhatsAppTemplate[]
    
    // Fallback to direct query
    const { data, error } = await supabase
        .from('whatsapp_templates')
        .select('*')
        .order('created_at', { ascending: false })
    
    if (error) throw error
    return data as WhatsAppTemplate[]
}

export async function getWhatsAppTemplateById(id: string) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    const { data, error } = await supabase
        .from('whatsapp_templates')
        .select('*')
        .eq('id', id)
        .single()
    
    if (error) throw error
    return data as WhatsAppTemplate
}

export async function createWhatsAppTemplate(formData: FormData) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    const name = formData.get('name') as string
    const description = formData.get('description') as string
    const message_body = formData.get('message_body') as string
    const media_url = formData.get('media_url') as string
    
    const { data, error } = await supabase
        .from('whatsapp_templates')
        .insert({ 
            name, 
            description: description || null,
            message_body: message_body || null,
            media_url: media_url || null,
            status: 'draft'
        })
        .select()
        .single()
    
    if (error) return { error: error.message }
    
    revalidatePath('/whatsapp/templates')
    return { success: 'WhatsApp template created successfully!', data }
}

export async function updateWhatsAppTemplate(id: string, formData: FormData) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    const name = formData.get('name') as string
    const description = formData.get('description') as string
    const message_body = formData.get('message_body') as string
    const media_url = formData.get('media_url') as string
    
    const { data, error } = await supabase
        .from('whatsapp_templates')
        .update({ 
            name,
            description: description || null, 
            message_body: message_body || null,
            media_url: media_url || null
        })
        .eq('id', id)
        .select()
        .single()
    
    if (error) return { error: error.message }
    
    revalidatePath('/whatsapp/templates')
    revalidatePath(`/whatsapp/templates/${id}`)
    return { success: 'WhatsApp template updated successfully!', data }
}

export async function deleteWhatsAppTemplate(id: string) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    const { error } = await supabase
        .from('whatsapp_templates')
        .delete()
        .eq('id', id)
    
    if (error) return { error: error.message }
    
    revalidatePath('/whatsapp/templates')
    return { success: 'WhatsApp template deleted successfully!' }
}

export async function uploadWhatsAppMedia(formData: FormData) {
    await requireOwner()
    try {
        const file = formData.get('file') as File
        
        if (!file) {
            return { error: 'No file provided' }
        }

        // Validate file size (5MB max)
        if (file.size > 5 * 1024 * 1024) {
            return { error: 'File size must be less than 5MB' }
        }

        // Validate file type
        const validTypes = [
            'image/jpeg', 'image/png', 'image/gif', 'image/webp',
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        ]
        
        if (!validTypes.includes(file.type)) {
            return { error: 'Invalid file type' }
        }

        // Upload to the public Supabase Storage media bucket (WHATSAPP_MEDIA_BUCKET)
        const url = await uploadToMediaBucket(file, 'templates')

        return { success: 'File uploaded successfully!', url }
    } catch (error) {
        console.error('Upload error:', error)
        return { error: 'Failed to upload file' }
    }
}

// ============= CAMPAIGN ACTIONS =============

export async function getWhatsAppCampaignsWithStats() {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    // Try RPC first (workaround for schema cache issue)
    const { data: rpcCampaigns, error: rpcError } = await supabase.rpc('get_whatsapp_campaigns')
    const campaigns = (!rpcError && rpcCampaigns) ? rpcCampaigns : null
    
    // Fallback to direct query if RPC fails
    let finalCampaigns: WhatsAppCampaign[] | null = campaigns as WhatsAppCampaign[] | null
    if (!finalCampaigns) {
        const { data, error } = await supabase
            .from('whatsapp_campaigns')
            .select('*')
            .order('created_at', { ascending: false })
        
        if (error) throw error
        finalCampaigns = data as WhatsAppCampaign[]
    }
    
    if (!finalCampaigns) return []
    
    const campaignsWithStats = await Promise.all(
        finalCampaigns.map(async (campaign: WhatsAppCampaign) => {
            const { data: logs } = await supabase
                .from('whatsapp_sending_log')
                .select('status, delivered_at, read_at')
                .eq('campaign_id', campaign.id)
            
            const stats = {
                total: logs?.length || 0,
                sent: logs?.filter(l => l.status === 'sent').length || 0,
                delivered: logs?.filter(l => l.delivered_at !== null).length || 0,
                read: logs?.filter(l => l.read_at !== null).length || 0,
                failed: logs?.filter(l => l.status === 'failed').length || 0,
                pending: logs?.filter(l => l.status === 'pending').length || 0,
            }
            
            return { ...campaign, stats }
        })
    )
    
    return campaignsWithStats
}

export async function getWhatsAppCampaignDetails(campaignId: string) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    const { data: campaign, error: campaignError } = await supabase
        .from('whatsapp_campaigns')
        .select('*, whatsapp_audiences(name), whatsapp_templates(name, message_body)')
        .eq('id', campaignId)
        .single()
    
    if (campaignError) throw campaignError
    
    const { data: logs } = await supabase
        .from('whatsapp_sending_log')
        .select('*, whatsapp_contacts(phone_number, name)')
        .eq('campaign_id', campaignId)
        .order('created_at', { ascending: false })
    
    const stats = {
        total: logs?.length || 0,
        sent: logs?.filter(l => l.status === 'sent').length || 0,
        delivered: logs?.filter(l => l.delivered_at !== null).length || 0,
        read: logs?.filter(l => l.read_at !== null).length || 0,
        failed: logs?.filter(l => l.status === 'failed').length || 0,
        pending: logs?.filter(l => l.status === 'pending').length || 0,
    }
    
    return { campaign, stats, logs }
}

export async function scheduleWhatsAppCampaign({ 
    audienceId, 
    templateId,
    delayMin,
    delayMax,
    contactIdsToSchedule,
    campaignName
}: { 
    audienceId: string
    templateId: string
    delayMin: number
    delayMax: number
    contactIdsToSchedule: string[]
    campaignName?: string
}) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    if (!contactIdsToSchedule || contactIdsToSchedule.length === 0) {
        return { error: "No contacts were selected to be scheduled." }
    }

    const { data: template, error: templateError } = await supabase
        .from('whatsapp_templates')
        .select('name')
        .eq('id', templateId)
        .single()
        
    if (templateError) return { error: `Database error: ${templateError.message}` }

    const { data: campaign, error: campaignError } = await supabase
        .from('whatsapp_campaigns')
        .insert({
            name: campaignName || template.name,
            status: 'scheduled',
            audience_id: audienceId,
            template_id: templateId,
            delay_min_minutes: delayMin,
            delay_max_minutes: delayMax
        })
        .select('id')
        .single()

    if (campaignError) return { error: `Failed to schedule campaign: ${campaignError.message}` }

    const messagesToSchedule = contactIdsToSchedule.map(contactId => ({
        campaign_id: campaign.id,
        contact_id: contactId,
        status: 'pending'
    }))

    const { error: logError } = await supabase
        .from('whatsapp_sending_log')
        .insert(messagesToSchedule)
        
    if (logError) return { error: `Failed to create sending log: ${logError.message}` }

    revalidatePath('/whatsapp/campaigns')
    return { success: `WhatsApp campaign scheduled for ${contactIdsToSchedule.length} contacts!` }
}

export async function checkWhatsAppAudienceForCampaign(audienceId: string, templateId: string) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()

    const { data: contacts, error: contactsError } = await supabase
        .from('whatsapp_audience_contacts')
        .select('id, phone_number')
        .eq('audience_id', audienceId)
        .eq('subscription_status', 'subscribed')
    
    if (contactsError) throw new Error(contactsError.message)
    if (!contacts || contacts.length === 0) {
        return { total: 0, sent: 0, new: 0, newContactIds: [], allContactIds: [] }
    }

    const contactIds = contacts.map(c => c.id)

    const { data: campaignsWithTemplate, error: campaignsError } = await supabase
        .from('whatsapp_campaigns')
        .select('id')
        .eq('template_id', templateId)

    if (campaignsError) throw new Error(campaignsError.message)
    
    let sentContactIds = new Set<string>()

    if (campaignsWithTemplate.length > 0) {
        const campaignIds = campaignsWithTemplate.map(c => c.id)
        const { data: sentLogs, error: logError } = await supabase
            .from('whatsapp_sending_log')
            .select('contact_id')
            .in('campaign_id', campaignIds)
            .in('contact_id', contactIds)
            .eq('status', 'sent')

        if (logError) throw new Error(logError.message)
        sentContactIds = new Set(sentLogs.map(l => l.contact_id))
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

export async function pauseWhatsAppCampaign(campaignId: string) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    const { error } = await supabase
        .from('whatsapp_campaigns')
        .update({ status: 'paused' })
        .eq('id', campaignId)
    
    if (error) return { error: error.message }
    
    revalidatePath('/whatsapp/campaigns')
    return { success: 'WhatsApp campaign paused successfully!' }
}

export async function resumeWhatsAppCampaign(campaignId: string) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    const { error } = await supabase
        .from('whatsapp_campaigns')
        .update({ status: 'scheduled' })
        .eq('id', campaignId)
    
    if (error) return { error: error.message }
    
    revalidatePath('/whatsapp/campaigns')
    return { success: 'WhatsApp campaign resumed successfully!' }
}

export async function deleteWhatsAppCampaign(campaignId: string) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    const { error } = await supabase
        .from('whatsapp_campaigns')
        .delete()
        .eq('id', campaignId)
    
    if (error) return { error: error.message }
    
    revalidatePath('/whatsapp/campaigns')
    return { success: 'WhatsApp campaign deleted successfully!' }
}

export async function resendWhatsAppCampaign(campaignId: string, campaignName: string) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    // Get the original campaign details
    const { data: originalCampaign, error: campaignError } = await supabase
        .from('whatsapp_campaigns')
        .select('audience_id, template_id, delay_min_minutes, delay_max_minutes')
        .eq('id', campaignId)
        .single()
    
    if (campaignError) return { error: `Failed to fetch campaign: ${campaignError.message}` }
    
    if (!originalCampaign.audience_id || !originalCampaign.template_id) {
        return { error: 'Campaign is missing audience or template information' }
    }
    
    // Get all contacts from the audience that are subscribed
    const { data: contacts, error: contactsError } = await supabase
        .from('whatsapp_audience_contacts')
        .select('id, phone_number')
        .eq('audience_id', originalCampaign.audience_id)
        .eq('subscription_status', 'subscribed')
    
    if (contactsError) return { error: `Failed to fetch contacts: ${contactsError.message}` }
    
    if (!contacts || contacts.length === 0) {
        return { error: 'No subscribed contacts found in the audience' }
    }
    
    // Create a new campaign
    const { data: newCampaign, error: newCampaignError } = await supabase
        .from('whatsapp_campaigns')
        .insert({
            name: `${campaignName} (Resend)`,
            status: 'scheduled',
            audience_id: originalCampaign.audience_id,
            template_id: originalCampaign.template_id,
            delay_min_minutes: originalCampaign.delay_min_minutes,
            delay_max_minutes: originalCampaign.delay_max_minutes
        })
        .select('id')
        .single()
    
    if (newCampaignError) return { error: `Failed to create new campaign: ${newCampaignError.message}` }
    
    // Create sending log entries for all contacts
    const messagesToSchedule = contacts.map(contact => ({
        campaign_id: newCampaign.id,
        contact_id: contact.id,
        status: 'pending'
    }))
    
    const { error: logError } = await supabase
        .from('whatsapp_sending_log')
        .insert(messagesToSchedule)
    
    if (logError) return { error: `Failed to schedule messages: ${logError.message}` }
    
    revalidatePath('/whatsapp/campaigns')
    revalidatePath(`/whatsapp/campaigns/${campaignId}`)
    
    return { 
        success: `Campaign resent successfully! Scheduled for ${contacts.length} contacts.`,
        campaignId: newCampaign.id
    }
}

export async function updateWhatsAppCampaignStatus(campaignId: string, status: string) {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    // Validate status
    const validStatuses = ['active', 'inactive', 'completed', 'paused']
    if (!validStatuses.includes(status)) {
        return { error: 'Invalid status value' }
    }
    
    const { error } = await supabase
        .from('whatsapp_campaigns')
        .update({ status })
        .eq('id', campaignId)
    
    if (error) return { error: error.message }
    
    revalidatePath('/whatsapp/campaigns')
    revalidatePath(`/whatsapp/campaigns/${campaignId}`)
    return { success: `Campaign status updated to ${status}!` }
}

// ============= INBOX ACTIONS =============

export async function getWhatsAppInboxMessages() {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    const { data, error } = await supabase
        .from('whatsapp_inbox_messages')
        .select('*')
        .order('timestamp', { ascending: false })
        .limit(100)
    
    if (error) throw error
    return data
}

// ============= SETTINGS ACTIONS =============

export type WhatsAppSettings = {
    id: string
    message_count: number
    time_frame_minutes: number
    break_min_minutes: number
    break_max_minutes: number
    created_at: string
    updated_at: string
}

export type WhatsAppApiSettings = {
    id: string
    message_count: number
    time_frame_minutes: number
    break_min_minutes: number
    break_max_minutes: number
    cooldown_min_seconds: number
    cooldown_max_seconds: number
    phone_number: string
    phone_secret: string
    created_at: string
    updated_at: string
}

/**
 * Gets WhatsApp settings (rate limiting configuration)
 */
export async function getWhatsAppSettings(): Promise<WhatsAppSettings> {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    const { data, error } = await supabase
        .from('whatsapp_settings')
        .select('*')
        .limit(1)
        .single()
    
    if (error) {
        // If no settings exist, return defaults
        if (error.code === 'PGRST116') {
            return {
                id: '',
                message_count: 100,
                time_frame_minutes: 60,
                break_min_minutes: 5,
                break_max_minutes: 15,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            }
        }
        // Handle schema cache errors during build time
        if (error.message?.includes('schema cache') || error.message?.includes('Could not find the table')) {
            return {
                id: '',
                message_count: 100,
                time_frame_minutes: 60,
                break_min_minutes: 5,
                break_max_minutes: 15,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            }
        }
        throw new Error(`Failed to fetch WhatsApp settings: ${error.message}`)
    }
    
    return data as WhatsAppSettings
}

/**
 * Saves WhatsApp settings (rate limiting configuration)
 */
export async function saveWhatsAppSettings(formData: FormData) {
    // credentials, branding and rate limits: owner only
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    const messageCount = parseInt(formData.get('message_count') as string)
    const timeFrameMinutes = parseInt(formData.get('time_frame_minutes') as string)
    const breakMinMinutes = parseInt(formData.get('break_min_minutes') as string)
    const breakMaxMinutes = parseInt(formData.get('break_max_minutes') as string)
    
    // Validation
    if (isNaN(messageCount) || messageCount <= 0) {
        return { error: 'Message count must be a positive number.' }
    }
    
    if (isNaN(timeFrameMinutes) || timeFrameMinutes <= 0) {
        return { error: 'Time frame must be a positive number.' }
    }
    
    if (isNaN(breakMinMinutes) || breakMinMinutes < 0) {
        return { error: 'Minimum break time must be 0 or greater.' }
    }
    
    if (isNaN(breakMaxMinutes) || breakMaxMinutes < 0) {
        return { error: 'Maximum break time must be 0 or greater.' }
    }
    
    if (breakMinMinutes > breakMaxMinutes) {
        return { error: 'Minimum break time cannot be greater than maximum break time.' }
    }
    
    // Check if settings exist
    const { data: existingSettings } = await supabase
        .from('whatsapp_settings')
        .select('id')
        .limit(1)
        .single()
    
    const settingsData = {
        message_count: messageCount,
        time_frame_minutes: timeFrameMinutes,
        break_min_minutes: breakMinMinutes,
        break_max_minutes: breakMaxMinutes,
        updated_at: new Date().toISOString()
    }
    
    let error
    if (existingSettings) {
        // Update existing settings
        const { error: updateError } = await supabase
            .from('whatsapp_settings')
            .update(settingsData)
            .eq('id', existingSettings.id)
        
        error = updateError
    } else {
        // Insert new settings
        const { error: insertError } = await supabase
            .from('whatsapp_settings')
            .insert(settingsData)
        
        error = insertError
    }
    
    if (error) {
        return { error: `Failed to save settings: ${error.message}` }
    }
    
    revalidatePath('/whatsapp/settings')
    return { success: 'WhatsApp settings saved successfully!' }
}

// ============= WHATSAPP API SETTINGS ACTIONS =============

/**
 * Gets WhatsApp API settings (rate limiting configuration with cooldown)
 */
export async function getWhatsAppApiSettings(): Promise<WhatsAppApiSettings> {
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    const { data, error } = await supabase
        .from('whatsapp_api_settings')
        .select('*')
        .limit(1)
        .single()
    
    if (error) {
        // If no settings exist, return defaults
        if (error.code === 'PGRST116') {
            return {
                id: '',
                message_count: 100,
                time_frame_minutes: 60,
                break_min_minutes: 30,
                break_max_minutes: 60,
                cooldown_min_seconds: 2,
                cooldown_max_seconds: 5,
                phone_number: '',
                phone_secret: '',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            }
        }
        // Handle schema cache errors during build time
        if (error.message?.includes('schema cache') || error.message?.includes('Could not find the table')) {
            return {
                id: '',
                message_count: 100,
                time_frame_minutes: 60,
                break_min_minutes: 30,
                break_max_minutes: 60,
                cooldown_min_seconds: 2,
                cooldown_max_seconds: 5,
                phone_number: '',
                phone_secret: '',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            }
        }
        throw new Error(`Failed to fetch WhatsApp API settings: ${error.message}`)
    }
    
    return data as WhatsAppApiSettings
}

/**
 * Saves WhatsApp API settings (rate limiting configuration with cooldown)
 */
export async function saveWhatsAppApiSettings(formData: FormData) {
    // credentials, branding and rate limits: owner only
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    const messageCount = parseInt(formData.get('message_count') as string)
    const timeFrameMinutes = parseInt(formData.get('time_frame_minutes') as string)
    const breakMinMinutes = parseInt(formData.get('break_min_minutes') as string)
    const breakMaxMinutes = parseInt(formData.get('break_max_minutes') as string)
    const cooldownMinSeconds = parseInt(formData.get('cooldown_min_seconds') as string)
    const cooldownMaxSeconds = parseInt(formData.get('cooldown_max_seconds') as string)
    
    // Validation
    if (isNaN(messageCount) || messageCount <= 0) {
        return { error: 'Message count must be a positive number.' }
    }
    
    if (isNaN(timeFrameMinutes) || timeFrameMinutes <= 0) {
        return { error: 'Time frame must be a positive number.' }
    }
    
    if (isNaN(breakMinMinutes) || breakMinMinutes < 0) {
        return { error: 'Minimum break time must be 0 or greater.' }
    }
    
    if (isNaN(breakMaxMinutes) || breakMaxMinutes < 0) {
        return { error: 'Maximum break time must be 0 or greater.' }
    }
    
    if (breakMinMinutes > breakMaxMinutes) {
        return { error: 'Minimum break time cannot be greater than maximum break time.' }
    }
    
    if (isNaN(cooldownMinSeconds) || cooldownMinSeconds < 0) {
        return { error: 'Minimum cooldown seconds must be 0 or greater.' }
    }
    
    if (isNaN(cooldownMaxSeconds) || cooldownMaxSeconds < 0) {
        return { error: 'Maximum cooldown seconds must be 0 or greater.' }
    }
    
    if (cooldownMinSeconds > cooldownMaxSeconds) {
        return { error: 'Minimum cooldown cannot be greater than maximum cooldown.' }
    }
    
    // Check if settings exist
    const { data: existingSettings } = await supabase
        .from('whatsapp_api_settings')
        .select('id')
        .limit(1)
        .single()
    
    const settingsData = {
        message_count: messageCount,
        time_frame_minutes: timeFrameMinutes,
        break_min_minutes: breakMinMinutes,
        break_max_minutes: breakMaxMinutes,
        cooldown_min_seconds: cooldownMinSeconds,
        cooldown_max_seconds: cooldownMaxSeconds,
        updated_at: new Date().toISOString()
    }
    
    let error
    if (existingSettings) {
        // Update existing settings
        const { error: updateError } = await supabase
            .from('whatsapp_api_settings')
            .update(settingsData)
            .eq('id', existingSettings.id)
        
        error = updateError
    } else {
        // Insert new settings
        const { error: insertError } = await supabase
            .from('whatsapp_api_settings')
            .insert(settingsData)
        
        error = insertError
    }
    
    if (error) {
        return { error: `Failed to save settings: ${error.message}` }
    }
    
    revalidatePath('/whatsapp-api/settings')
    return { success: 'WhatsApp API settings saved successfully!' }
}

/**
 * Regenerates the phone secret for WhatsApp API settings
 */
export async function regeneratePhoneSecret(phoneNumber?: string) {
    // the API secret: owner only
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    // Validate phone number
    if (!phoneNumber || phoneNumber.trim() === '') {
        return { error: 'Phone number is required to generate a phone secret' }
    }
    
    // Generate a new random secret (32 characters)
    const newSecret = randomBytes(24).toString('base64url') // 32 characters, from a cryptographic source
    
    // Check if settings exist
    const { data: existingSettings } = await supabase
        .from('whatsapp_api_settings')
        .select('id')
        .limit(1)
        .single()
    
    let error
    if (existingSettings) {
        // Update existing settings
        const { error: updateError } = await supabase
            .from('whatsapp_api_settings')
            .update({ 
                phone_secret: newSecret,
                updated_at: new Date().toISOString() 
            })
            .eq('id', existingSettings.id)
        
        error = updateError
    } else {
        // Insert new settings with the new secret
        const { error: insertError } = await supabase
            .from('whatsapp_api_settings')
            .insert({ 
                phone_secret: newSecret,
                message_count: 100,
                time_frame_minutes: 60,
                break_min_minutes: 30,
                break_max_minutes: 60,
                cooldown_min_seconds: 2,
                cooldown_max_seconds: 5
            })
        
        error = insertError
    }
    
    if (error) {
        return { error: `Failed to regenerate phone secret: ${error.message}` }
    }
    
    revalidatePath('/whatsapp-api/settings')
    return { success: 'Phone secret regenerated successfully!', secret: newSecret }
}

/**
 * Saves phone number to WhatsApp API settings
 */
export async function savePhoneNumber(phoneNumber: string) {
    // the API secret: owner only
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    // Validate phone number
    if (!phoneNumber || phoneNumber.trim() === '') {
        return { error: 'Phone number is required' }
    }
    
    // Check if settings exist
    const { data: existingSettings } = await supabase
        .from('whatsapp_api_settings')
        .select('id')
        .limit(1)
        .single()
    
    let error
    if (existingSettings) {
        // Update existing settings
        const { error: updateError } = await supabase
            .from('whatsapp_api_settings')
            .update({ 
                phone_number: phoneNumber,
                updated_at: new Date().toISOString() 
            })
            .eq('id', existingSettings.id)
        
        error = updateError
    } else {
        // Insert new settings with phone number
        const { error: insertError } = await supabase
            .from('whatsapp_api_settings')
            .insert({ 
                phone_number: phoneNumber,
                message_count: 100,
                time_frame_minutes: 60,
                break_min_minutes: 30,
                break_max_minutes: 60,
                cooldown_min_seconds: 2,
                cooldown_max_seconds: 5,
                phone_secret: randomBytes(24).toString('base64url')
            })
        
        error = insertError
    }
    
    if (error) {
        return { error: `Failed to save phone number: ${error.message}` }
    }
    
    revalidatePath('/settings')
    revalidatePath('/whatsapp-api/settings')
    return { success: 'Phone number saved successfully!' }
}

/**
 * Gets only the phone secret from WhatsApp API settings
 * Returns the phone_secret string directly
 */
export async function getPhoneSecret(): Promise<string> {
    // the API secret: owner only
    await requireOwner()
    const supabase = createSupabaseAdminClient()
    
    const { data, error } = await supabase
        .from('whatsapp_api_settings')
        .select('phone_secret')
        .limit(1)
        .single()
    
    if (error || !data) {
        return ''
    }
    
    return data.phone_secret
}
