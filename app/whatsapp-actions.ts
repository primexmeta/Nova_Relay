"use server"

import type { Db } from "@/lib/db"
import { getDb } from "@/lib/db";
import { randomBytes } from "node:crypto"
import { revalidatePath } from "next/cache"
import { requireOwner } from "@/lib/require-user"
import { listAudiences, getAudience, createAudience, deleteAudience, listAudienceContacts, createAudienceContact, importAudienceContacts, updateAudienceContact, deleteAudienceContacts, unsubscribeAudienceContacts, contactsMessage } from '@/server/data/src/audiences/audiences'
import { listTemplates, getTemplate, createTemplate, updateTemplate, deleteTemplate } from '@/server/data/src/templates/templates'
import { saveMedia, MEDIA_MAX_BYTES, MEDIA_TYPES } from '@/server/data/src/media/media'
import { listCampaignsWithStats, getCampaignDetails, scheduleCampaign, checkAudienceForCampaign, setCampaignStatus, deleteCampaign, resendCampaign, CAMPAIGN_STATUSES, type CampaignStats } from '@/server/data/src/campaigns/campaigns'

// Helper to create the admin client to avoid repetition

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
    custom_fields: Record<string, unknown> | null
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
// The logic lives in server/data (shared with /v1 and the crm MCP tools); these wrap it for the dashboard.

export async function getWhatsAppAudiences() {
    await requireOwner()
    const result = await listAudiences()
    if (result.error !== undefined) throw new Error(result.message)
    return result.data.map(({ contact_count: _count, ...a }) => a) as WhatsAppAudience[]
}

export async function getWhatsAppAudienceById(id: string) {
    await requireOwner()
    const result = await getAudience(id)
    if (result.error !== undefined) throw new Error(result.message)
    return result.data as WhatsAppAudience
}

export async function createWhatsAppAudience(formData: FormData) {
    await requireOwner()
    const result = await createAudience({
        name: formData.get('name') as string,
        description: formData.get('description') as string,
        is_group: formData.get('is_group') === 'true',
    })
    if (result.error !== undefined) return { error: result.message }

    revalidatePath('/whatsapp/audiences')
    return { success: 'WhatsApp audience created successfully!', data: result.data }
}

export async function deleteWhatsAppAudience(id: string) {
    await requireOwner()
    const result = await deleteAudience(id)
    if (result.error !== undefined) return { error: result.message }

    revalidatePath('/whatsapp/audiences')
    return { success: 'WhatsApp audience deleted successfully!' }
}

// ============= CONTACT ACTIONS =============

export async function getWhatsAppContacts(audienceId?: string) {
    await requireOwner()
    const result = await listAudienceContacts({ audienceId })
    if (result.error !== undefined) throw new Error(result.message)
    return result.data.contacts as unknown as WhatsAppContact[]
}

export async function createWhatsAppContact(formData: FormData) {
    await requireOwner()
    const result = await createAudienceContact({
        phone_number: formData.get('phone_number') as string,
        name: formData.get('name') as string,
        company_name: formData.get('company_name') as string,
        audience_id: formData.get('audience_id') as string,
    })
    if (result.error !== undefined) return { error: result.message }

    revalidatePath('/whatsapp/audiences')
    return { success: 'WhatsApp contact created successfully!', data: result.data }
}

export async function importWhatsAppContacts(
    audienceId: string,
    contacts: Array<{ phone_number: string; name?: string; company_name?: string; source?: string }>
) {
    await requireOwner()
    const result = await importAudienceContacts(audienceId, contacts)
    if (result.error !== undefined) return { error: result.message }

    revalidatePath('/whatsapp/audiences')

    const { contacts: data, duplicates_removed: duplicateCount } = result.data
    const successMessage = duplicateCount > 0
        ? `Imported ${data.length} WhatsApp contacts! (${duplicateCount} duplicate${duplicateCount > 1 ? 's' : ''} removed)`
        : `Imported ${data.length} WhatsApp contacts!`

    return { success: successMessage, data }
}

export async function updateWhatsAppContact(id: string, formData: FormData) {
    await requireOwner()
    const name = formData.get('name') as string
    const company_name = formData.get('company_name') as string
    const result = await updateAudienceContact(id, {
        phone_number: formData.get('phone_number') as string,
        name: name || null,
        company_name: company_name || null,
    })
    if (result.error !== undefined) return { error: result.message }

    revalidatePath('/whatsapp/audiences')
    return { success: 'WhatsApp contact updated successfully!', data: result.data }
}

export async function deleteWhatsAppContact(id: string) {
    await requireOwner()
    const result = await deleteAudienceContacts([id])
    if (result.error !== undefined) return { error: result.message }

    revalidatePath('/whatsapp/audiences')
    return { success: 'WhatsApp contact deleted successfully!' }
}

export async function unsubscribeWhatsAppContact(contactId: string) {
    await requireOwner()
    if (!contactId) return { error: "Invalid request. Contact ID is missing." }

    const result = await unsubscribeAudienceContacts([contactId])
    if (result.error !== undefined) return { error: "Failed to unsubscribe. Please try again." }
    return { success: "You have been successfully unsubscribed from WhatsApp messages." }
}

export async function bulkDeleteWhatsAppContacts(contactIds: string[]) {
    await requireOwner()
    if (!contactIds || contactIds.length === 0) return { error: "No contacts selected." }

    const result = await deleteAudienceContacts(contactIds)
    if (result.error !== undefined) return { error: result.message }

    revalidatePath('/whatsapp/audiences')
    return { success: contactsMessage.deleted(contactIds.length) }
}

export async function bulkUnsubscribeWhatsAppContacts(contactIds: string[]) {
    await requireOwner()
    if (!contactIds || contactIds.length === 0) return { error: "No contacts selected." }

    const result = await unsubscribeAudienceContacts(contactIds)
    if (result.error !== undefined) return { error: result.message }

    revalidatePath('/whatsapp/audiences')
    return { success: contactsMessage.unsubscribed(contactIds.length) }
}

// ============= TEMPLATE ACTIONS =============

export async function getWhatsAppTemplates() {
    await requireOwner()
    const result = await listTemplates()
    if (result.error !== undefined) throw new Error(result.message)
    return result.data as WhatsAppTemplate[]
}

export async function getWhatsAppTemplateById(id: string) {
    await requireOwner()
    const result = await getTemplate(id)
    if (result.error !== undefined) throw new Error(result.message)
    return result.data as WhatsAppTemplate
}

export async function createWhatsAppTemplate(formData: FormData) {
    await requireOwner()
    const result = await createTemplate({
        name: formData.get('name') as string,
        description: formData.get('description') as string,
        message_body: formData.get('message_body') as string,
        media_url: formData.get('media_url') as string,
    })
    if (result.error !== undefined) return { error: result.message }

    revalidatePath('/whatsapp/templates')
    return { success: 'WhatsApp template created successfully!', data: result.data }
}

export async function updateWhatsAppTemplate(id: string, formData: FormData) {
    await requireOwner()
    // the form always sends every field; a missing one is cleared, as before
    const result = await updateTemplate(id, {
        name: formData.get('name') as string,
        description: (formData.get('description') as string) || null,
        message_body: (formData.get('message_body') as string) || null,
        media_url: (formData.get('media_url') as string) || null,
    })
    if (result.error !== undefined) return { error: result.message }

    revalidatePath('/whatsapp/templates')
    revalidatePath(`/whatsapp/templates/${id}`)
    return { success: 'WhatsApp template updated successfully!', data: result.data }
}

export async function deleteWhatsAppTemplate(id: string) {
    await requireOwner()
    const result = await deleteTemplate(id)
    if (result.error !== undefined) return { error: result.message }

    revalidatePath('/whatsapp/templates')
    return { success: 'WhatsApp template deleted successfully!' }
}

export async function uploadWhatsAppMedia(formData: FormData) {
    await requireOwner()
    try {
        const file = formData.get('file') as File
        if (!file) return { error: 'No file provided' }
        if (file.size > MEDIA_MAX_BYTES) return { error: 'File size must be less than 5MB' }
        if (!MEDIA_TYPES.includes(file.type)) return { error: 'Invalid file type' }

        const result = await saveMedia({ bytes: new Uint8Array(await file.arrayBuffer()), mimetype: file.type, filename: file.name })
        if (result.error !== undefined) {
            console.error('Upload error:', result.message)
            return { error: 'Failed to upload file' }
        }
        return { success: 'File uploaded successfully!', url: result.data.url }
    } catch (error) {
        console.error('Upload error:', error)
        return { error: 'Failed to upload file' }
    }
}

// ============= CAMPAIGN ACTIONS =============

export async function getWhatsAppCampaignsWithStats() {
    await requireOwner()
    const result = await listCampaignsWithStats()
    if (result.error !== undefined) throw new Error(result.message)
    return result.data as (WhatsAppCampaign & { stats: CampaignStats })[]
}

export async function getWhatsAppCampaignDetails(campaignId: string) {
    await requireOwner()
    const result = await getCampaignDetails(campaignId)
    if (result.error !== undefined) throw new Error(result.message)
    return result.data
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
    if (!contactIdsToSchedule || contactIdsToSchedule.length === 0) {
        return { error: "No contacts were selected to be scheduled." }
    }
    const result = await scheduleCampaign({
        audienceId,
        templateId,
        delayMin,
        delayMax,
        contactIds: contactIdsToSchedule,
        name: campaignName,
    })
    if (result.error !== undefined) return { error: result.message }

    revalidatePath('/whatsapp/campaigns')
    const skipped = result.data.skipped ? ` (${result.data.skipped} skipped: opted out or unsubscribed)` : ''
    return { success: `WhatsApp campaign scheduled for ${result.data.scheduled} contacts!${skipped}` }
}

export async function checkWhatsAppAudienceForCampaign(audienceId: string, templateId: string) {
    await requireOwner()
    const result = await checkAudienceForCampaign(audienceId, templateId)
    if (result.error !== undefined) throw new Error(result.message)
    return result.data
}

export async function pauseWhatsAppCampaign(campaignId: string) {
    await requireOwner()
    const result = await setCampaignStatus(campaignId, 'paused')
    if (result.error !== undefined) return { error: result.message }

    revalidatePath('/whatsapp/campaigns')
    return { success: 'WhatsApp campaign paused successfully!' }
}

export async function resumeWhatsAppCampaign(campaignId: string) {
    await requireOwner()
    const result = await setCampaignStatus(campaignId, 'scheduled')
    if (result.error !== undefined) return { error: result.message }

    revalidatePath('/whatsapp/campaigns')
    return { success: 'WhatsApp campaign resumed successfully!' }
}

export async function deleteWhatsAppCampaign(campaignId: string) {
    await requireOwner()
    const result = await deleteCampaign(campaignId)
    if (result.error !== undefined) return { error: result.message }

    revalidatePath('/whatsapp/campaigns')
    return { success: 'WhatsApp campaign deleted successfully!' }
}

export async function resendWhatsAppCampaign(campaignId: string, campaignName: string) {
    await requireOwner()
    const result = await resendCampaign(campaignId, campaignName)
    if (result.error !== undefined) return { error: result.message }

    revalidatePath('/whatsapp/campaigns')
    revalidatePath(`/whatsapp/campaigns/${campaignId}`)

    return {
        success: `Campaign resent successfully! Scheduled for ${result.data.scheduled} contacts.`,
        campaignId: result.data.campaign_id
    }
}

export async function updateWhatsAppCampaignStatus(campaignId: string, status: string) {
    await requireOwner()
    if (!(CAMPAIGN_STATUSES as readonly string[]).includes(status)) {
        return { error: 'Invalid status value' }
    }
    const result = await setCampaignStatus(campaignId, status)
    if (result.error !== undefined) return { error: result.message }

    revalidatePath('/whatsapp/campaigns')
    revalidatePath(`/whatsapp/campaigns/${campaignId}`)
    return { success: `Campaign status updated to ${status}!` }
}

// ============= INBOX ACTIONS =============

export async function getWhatsAppInboxMessages() {
    await requireOwner()
    const db = getDb()
    
    const { data, error } = await db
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
    const db = getDb()
    
    const { data, error } = await db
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
    const db = getDb()
    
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
    const { data: existingSettings } = await db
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
        const { error: updateError } = await db
            .from('whatsapp_settings')
            .update(settingsData)
            .eq('id', existingSettings.id)
        
        error = updateError
    } else {
        // Insert new settings
        const { error: insertError } = await db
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
    const db = getDb()
    
    const { data, error } = await db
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
    const db = getDb()
    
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
    const { data: existingSettings } = await db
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
        const { error: updateError } = await db
            .from('whatsapp_api_settings')
            .update(settingsData)
            .eq('id', existingSettings.id)
        
        error = updateError
    } else {
        // Insert new settings
        const { error: insertError } = await db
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
    const db = getDb()
    
    // Validate phone number
    if (!phoneNumber || phoneNumber.trim() === '') {
        return { error: 'Phone number is required to generate a phone secret' }
    }
    
    // Generate a new random secret (32 characters)
    const newSecret = randomBytes(24).toString('base64url') // 32 characters, from a cryptographic source
    
    // Check if settings exist
    const { data: existingSettings } = await db
        .from('whatsapp_api_settings')
        .select('id')
        .limit(1)
        .single()
    
    let error
    if (existingSettings) {
        // Update existing settings
        const { error: updateError } = await db
            .from('whatsapp_api_settings')
            .update({ 
                phone_secret: newSecret,
                updated_at: new Date().toISOString() 
            })
            .eq('id', existingSettings.id)
        
        error = updateError
    } else {
        // Insert new settings with the new secret
        const { error: insertError } = await db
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
    const db = getDb()
    
    // Validate phone number
    if (!phoneNumber || phoneNumber.trim() === '') {
        return { error: 'Phone number is required' }
    }
    
    // Check if settings exist
    const { data: existingSettings } = await db
        .from('whatsapp_api_settings')
        .select('id')
        .limit(1)
        .single()
    
    let error
    if (existingSettings) {
        // Update existing settings
        const { error: updateError } = await db
            .from('whatsapp_api_settings')
            .update({ 
                phone_number: phoneNumber,
                updated_at: new Date().toISOString() 
            })
            .eq('id', existingSettings.id)
        
        error = updateError
    } else {
        // Insert new settings with phone number
        const { error: insertError } = await db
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
    const db = getDb()
    
    const { data, error } = await db
        .from('whatsapp_api_settings')
        .select('phone_secret')
        .limit(1)
        .single()
    
    if (error || !data) {
        return ''
    }
    
    return data.phone_secret
}
