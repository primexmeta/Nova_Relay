"use server";

import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { assertPublicUrl } from "@/lib/safe-fetch";
import { requireWorkspace } from "@/lib/workspace"
import { rawAdmin, workspaceAdmin } from "@/lib/supabase/admin"
import { revalidatePath } from "next/cache";
import { Resend } from "resend";
import { requireUser } from "@/lib/require-user";

// Helper to create the admin client to avoid repetition
// Workspace-pinned service-role client: see lib/supabase/admin.ts
const createSupabaseAdminClient = (): SupabaseClient => workspaceAdmin()

// --- Audience Management Actions ---
export async function getAudiences() {
  await requireUser();
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("audiences")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}

export async function getAudienceById(id: string) {
  await requireUser();
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("audiences")
    .select("*")
    .eq("id", id)
    .single();
  if (error) throw new Error(`Failed to fetch audience: ${error.message}`);
  return data;
}

export async function createAudience(formData: FormData) {
  await requireUser();
  const supabase = createSupabaseAdminClient();
  const name = formData.get("name") as string;
  const description = formData.get("description") as string;
  if (!name) return { error: "Audience name is required." };
  const { error } = await supabase
    .from("audiences")
    .insert({ name, description });
  if (error) return { error: error.message };
  revalidatePath("/audience");
  return { success: "Audience created successfully!" };
}

// --- Template Management Actions ---
export async function getTemplates() {
  await requireUser();
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("templates")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}

export async function getTemplateById(id: string) {
  await requireUser();
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("templates")
    .select("*")
    .eq("id", id)
    .single();
  if (error) throw new Error(`Failed to fetch template: ${error.message}`);
  return data;
}

export async function createTemplate(formData: FormData) {
  await requireUser();
  const supabase = createSupabaseAdminClient();
  const newTemplate = {
    name: formData.get("name") as string,
    subject: formData.get("subject") as string,
    body: formData.get("body") as string,
  };
  const { error } = await supabase.from("templates").insert(newTemplate);
  if (error) return { error: error.message };
  revalidatePath("/templates");
  revalidatePath("/campaigns");
  return { success: "Template created!" };
}

export async function updateTemplate(id: string, formData: FormData) {
  await requireUser();
  const supabase = createSupabaseAdminClient();
  const updatedTemplate = {
    name: formData.get("name") as string,
    subject: formData.get("subject") as string,
    body: formData.get("body") as string,
  };
  const { error } = await supabase
    .from("templates")
    .update(updatedTemplate)
    .eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/templates");
  revalidatePath(`/templates/${id}`);
  revalidatePath(`/templates/${id}/edit`);
  return { success: "Template updated!" };
}

export async function deleteTemplate(id: string) {
  await requireUser();
  const supabase = createSupabaseAdminClient();
  const { error } = await supabase.from("templates").delete().eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/templates");
  return { success: "Template deleted!" };
}

// --- UPDATED Contact & Campaign Actions ---

// Define interface for contact data structure
interface ContactImport {
  email: string;
  phone_number?: string;
  company_name?: string;
  company_url?: string;
  source?: string;
  [key: string]: string | number | boolean | null | undefined; // For custom fields
}

// UPDATED: This function now handles the new data structure (email, phone_number, company_name, company_url)
export async function importContacts(
  contacts: ContactImport[],
  audienceId: string,
) {
  await requireUser();
  const supabase = createSupabaseAdminClient();
  if (!audienceId) return { error: "Audience ID is required." };

  // Deduplicate contacts by email (keep the last occurrence of each email)
  const uniqueContactsMap = new Map<string, ContactImport>();
  contacts.forEach((contact) => {
    if (contact.email && contact.email.includes("@")) {
      uniqueContactsMap.set(contact.email.toLowerCase().trim(), contact);
    }
  });

  const uniqueContacts = Array.from(uniqueContactsMap.values());
  const duplicateCount = contacts.length - uniqueContacts.length;

  const processedContacts = uniqueContacts.map((contact) => {
    // Destructure the new fields
    const {
      email,
      phone_number,
      company_name,
      company_url,
      source,
      ...custom_fields
    } = contact;
    return {
      email: email.toLowerCase().trim(),
      phone_number,
      company_name,
      company_url,
      source,
      custom_fields,
      status: "new",
      audience_id: audienceId,
    };
  });

  if (processedContacts.length === 0) {
    return {
      error:
        "No valid contacts to import. Please ensure contacts have valid email addresses.",
    };
  }

  const { error } = await supabase
    .from("contacts")
    .upsert(processedContacts, { onConflict: "email" });
  if (error) return { error: `Failed to import contacts: ${error.message}` };

  revalidatePath(`/audience/${audienceId}`);
  revalidatePath("/");

  const successMessage =
    duplicateCount > 0
      ? `${uniqueContacts.length} contacts imported! ${duplicateCount} duplicate(s) removed.`
      : `${uniqueContacts.length} contacts imported!`;

  return { success: successMessage };
}

// This is the centralized function for our scalable table
interface GetContactsParams {
  page: number;
  pageSize: number;
  query?: string;
  sort?: { id: string; desc: boolean };
  audienceId?: string;
}
export async function getPaginatedContacts({
  page,
  pageSize,
  query,
  sort,
  audienceId,
}: GetContactsParams) {
  await requireUser();
  const supabase = createSupabaseAdminClient();
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let sb_query = supabase
    .from("contacts")
    .select("*, audiences ( name )", { count: "exact" });

  if (audienceId) {
    sb_query = sb_query.eq("audience_id", audienceId);
  }

  if (query) {
    // UPDATE: Improved search to include the new company_url field
    sb_query = sb_query.or(
      `email.ilike.%${query}%,company_name.ilike.%${query}%,company_url.ilike.%${query}%`,
    );
  }

  if (sort) {
    const sortColumn =
      sort.id === "audiences.name" ? "audiences(name)" : sort.id;
    sb_query = sb_query.order(sortColumn, { ascending: !sort.desc });
  } else {
    sb_query = sb_query.order("created_at", { ascending: false });
  }

  sb_query = sb_query.range(from, to);
  const { data, error, count } = await sb_query;

  if (error) {
    console.error("Supabase fetch error:", error);
    throw new Error(`Failed to fetch contacts: ${error.message}`);
  }

  return { data, count: count ?? 0 };
}

// UPDATED: This function now uses the new personalization placeholders

// --- Settings Management Actions ---

/**
 * Gets a single setting value by key
 */
async function getSetting(
  key:
    | "from_email"
    | "resend_api_key"
    | "ingest_api_key"
    | "backend_url"
    | "dashboard_domain",
): Promise<string> {
  const supabase = createSupabaseAdminClient();

  if (key === "from_email") {
    // For from_email, get the separate fields and combine them
    const { data, error } = await supabase
      .from("settings")
      .select("value, email_display_name, email_user, email_domain")
      .eq("key", key)
      .single();

    if (error) {
      // If setting doesn't exist, return empty string
      if (error.code === "PGRST116") return "";
      throw new Error(`Failed to fetch setting: ${error.message}`);
    }

    // If we have separate fields, combine them
    if (data?.email_user && data?.email_domain) {
      const displayName = data.email_display_name || "";
      const combined = displayName
        ? `${displayName} <${data.email_user}@${data.email_domain}>`
        : `${data.email_user}@${data.email_domain}`;
      return combined;
    }

    // Fallback to value field for backward compatibility
    return data?.value || "";
  } else {
    // For other settings, just get the value
    const { data, error } = await supabase
      .from("settings")
      .select("value")
      .eq("key", key)
      .single();

    if (error) {
      // If setting doesn't exist, return empty string
      if (error.code === "PGRST116") return "";
      throw new Error(`Failed to fetch setting: ${error.message}`);
    }

    return data?.value || "";
  }
}

// --- UPDATED Campaign Action with Debug Logging ---

export async function sendCampaign({
  audienceId,
  templateId,
}: {
  audienceId: string;
  templateId: string;
}) {
  await requireUser();
  const supabase = createSupabaseAdminClient();

  // Get settings from database, with fallback to environment variables
  const dbFromEmail = await getSetting("from_email");
  const dbResendApiKey = await getSetting("resend_api_key");

  const fromEmail = dbFromEmail || process.env.FROM_EMAIL;
  const resendApiKey = dbResendApiKey || process.env.RESEND_API_KEY;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;

  if (!fromEmail || !resendApiKey) {
    return {
      error:
        "Server is not configured for sending emails. Please configure From Email and Resend API Key in Settings.",
    };
  }
  if (!appUrl) {
    return { error: "App URL is not configured in environment variables." };
  }

  const { data: contacts, error: contactsError } = await supabase
    .from("contacts")
    .select("id, email, company_name, company_url")
    .eq("audience_id", audienceId)
    .eq("subscription_status", "subscribed");

  if (contactsError)
    return { error: `Database error: ${contactsError.message}` };
  if (!contacts || contacts.length === 0)
    return { error: "No subscribed contacts found in this audience." };

  const { data: template, error: templateError } = await supabase
    .from("templates")
    .select("subject, body")
    .eq("id", templateId)
    .single();
  if (templateError)
    return { error: `Database error: ${templateError.message}` };
  if (!template?.subject || !template.body)
    return { error: "Template is missing a subject or body." };

  const { data: campaignData, error: campaignError } = await supabase
    .from("campaigns")
    .insert({ subject: template.subject, status: "sending" })
    .select("id")
    .single();
  if (campaignError)
    return { error: `Database error: ${campaignError.message}` };
  const campaignId = campaignData.id;

  const resend = new Resend(resendApiKey);

  const emailsToSend = contacts.map((contact) => {
    const unsubscribeUrl = `${appUrl}/unsubscribe?contactId=${contact.id}`;
    const unsubscribeLinkHtml = `<br><p style="font-size: 12px; color: #888;">If you no longer wish to receive these emails, you can <a href="${unsubscribeUrl}">unsubscribe here</a>.</p>`;

    // Personalize the BODY
    const personalizedBody = (template.body || "")
      .replace(/{{company_name}}/g, contact.company_name || "your company")
      .replace(/{{company_url}}/g, contact.company_url || "your website");

    // THE FIX: Personalize the SUBJECT as well
    const personalizedSubject = (template.subject || "")
      .replace(/{{company_name}}/g, contact.company_name || "your company")
      .replace(/{{company_url}}/g, contact.company_url || "your website");

    return {
      from: fromEmail,
      to: contact.email,
      subject: personalizedSubject, // Use the personalized subject
      html: personalizedBody + unsubscribeLinkHtml,
      tags: [{ name: "campaign_id", value: campaignId }],
    };
  });

  try {
    const { error } = await resend.batch.send(emailsToSend);
    if (error) throw error;
    await supabase
      .from("campaigns")
      .update({ status: "sent", sent_at: new Date().toISOString() })
      .eq("id", campaignId);
    return { success: `Campaign sent to ${contacts.length} contacts! ` };
  } catch (e) {
    await supabase
      .from("campaigns")
      .update({ status: "failed" })
      .eq("id", campaignId);
    const error = e as Error;
    return { error: `Failed to send emails: ${error.message}` };
  }
}

// --- The Unsubscribe Action ---
export async function unsubscribeContact(contactId: string) {
  if (!contactId) return { error: "Invalid request. Contact ID is missing." };
  // Public link from an email: nobody is signed in, so no workspace is in scope. The contact's id is the credential.
  const supabase = rawAdmin();
  const { error } = await supabase
    .from("contacts")
    .update({ subscription_status: "unsubscribed" })
    .eq("id", contactId);
  if (error) {
    console.error("Unsubscribe error:", error);
    return { error: "Could not process your request. Please try again later." };
  }
  return { success: "You have been successfully unsubscribed." };
}

// --- UPDATED Campaign Action - It now only SCHEDULES the campaign ---
export async function scheduleCampaign({
  audienceId,
  templateId,
  delayMin,
  delayMax,
  contactIdsToSchedule,
}: {
  audienceId: string;
  templateId: string;
  delayMin: number;
  delayMax: number;
  contactIdsToSchedule: string[];
}) {
  await requireUser();
  const supabase = createSupabaseAdminClient();

  if (!contactIdsToSchedule || contactIdsToSchedule.length === 0) {
    return { error: "No contacts were selected to be scheduled." };
  }

  const { data: template, error: templateError } = await supabase
    .from("templates")
    .select("subject")
    .eq("id", templateId)
    .single();
  if (templateError)
    return { error: `Database error: ${templateError.message}` };

  const { data: campaign, error: campaignError } = await supabase
    .from("campaigns")
    .insert({
      subject: template.subject,
      status: "scheduled",
      audience_id: audienceId,
      template_id: templateId,
      delay_min_minutes: delayMin,
      delay_max_minutes: delayMax,
    })
    .select("id")
    .single();

  if (campaignError)
    return { error: `Failed to schedule campaign: ${campaignError.message}` };

  const emailsToSchedule = contactIdsToSchedule.map((contactId) => ({
    campaign_id: campaign.id,
    contact_id: contactId,
    status: "pending",
  }));

  const { error: logError } = await supabase
    .from("email_sending_log")
    .insert(emailsToSchedule);
  if (logError)
    return { error: `Failed to create sending log: ${logError.message}` };

  revalidatePath("/campaigns");
  return {
    success: `Campaign scheduled for ${contactIdsToSchedule.length} contacts!`,
  };
}

// This function will get the detailed stats for a single campaign
export async function getCampaignsWithStats() {
  await requireUser();
  const supabase = createSupabaseAdminClient();

  const { data: campaignsList, error: campaignsError } = await supabase
    .from("campaigns")
    .select("*")
    .order("created_at", { ascending: true });

  if (campaignsError) throw new Error(campaignsError.message);

  // For each campaign, fetch its stats in parallel
  const campaignsWithStats = await Promise.all(
    campaignsList.map(async (campaign) => {
      // Count total emails queued for this campaign
      const { count: totalSent } = await supabase
        .from("email_sending_log")
        .select("*", { count: "exact", head: true })
        .eq("campaign_id", campaign.id);

      // Count 'opened' events for this campaign
      const { count: opened } = await supabase
        .from("analytics_events")
        .select("*", { count: "exact", head: true })
        .eq("campaign_id", campaign.id)
        .eq("type", "opened");

      // Count 'clicked' events for this campaign
      const { count: clicked } = await supabase
        .from("analytics_events")
        .select("*", { count: "exact", head: true })
        .eq("campaign_id", campaign.id)
        .eq("type", "clicked");

      return {
        ...campaign,
        stats: {
          sent: totalSent ?? 0,
          opened: opened ?? 0,
          clicked: clicked ?? 0,
        },
      };
    }),
  );

  return campaignsWithStats;
}

/**
 * Fetches details and granular stats for a single campaign.
 */
export async function getCampaignDetails(campaignId: string) {
  await requireUser();
  const supabase = createSupabaseAdminClient();

  const campaignPromise = supabase
    .from("campaigns")
    .select("*")
    .eq("id", campaignId)
    .single();
  const statsPromise = supabase
    .from("email_sending_log")
    .select("status")
    .eq("campaign_id", campaignId);

  const [
    { data: campaign, error: campaignError },
    { data: emailLogs, error: logError },
  ] = await Promise.all([campaignPromise, statsPromise]);

  if (campaignError) throw new Error(campaignError.message);
  if (logError) throw new Error(logError.message);

  const stats = {
    total: emailLogs.length,
    sent: emailLogs.filter((log) => log.status === "sent").length,
    pending: emailLogs.filter((log) => log.status === "pending").length,
    failed: emailLogs.filter((log) => log.status === "failed").length,
  };

  return { campaign, stats };
}

/**
 * Resets the status of emails in a campaign to put them back in the sending queue.
 */
export async function rescheduleCampaign(
  campaignId: string,
  option: "all" | "failed_only",
) {
  await requireUser();
  // --- DEBUG LOG #1: Check if the action starts and what it received ---
  console.log(`--- [ACTION] rescheduleCampaign started ---`);
  console.log(`Campaign ID: ${campaignId}, Option: ${option}`);

  const supabase = createSupabaseAdminClient();

  let statusesToUpdate: string[] = [];
  if (option === "all") {
    statusesToUpdate = ["sent", "failed", "pending"];
  } else {
    statusesToUpdate = ["failed", "pending"];
  }
  console.log(
    `[ACTION] Attempting to reset statuses: ${statusesToUpdate.join(", ")}`,
  );

  // Update the statuses in the email_sending_log
  const { data: updatedLogs, error: updateLogError } = await supabase
    .from("email_sending_log")
    .update({ status: "pending", error_message: null, sent_at: null })
    .eq("campaign_id", campaignId)
    .in("status", statusesToUpdate)
    .select(); // Use .select() to get the updated rows back

  // --- DEBUG LOG #2: Check the result of the update query ---
  if (updateLogError) {
    console.error(
      "[ACTION] Error updating email_sending_log:",
      updateLogError.message,
    );
    return {
      error: `Failed to update email statuses: ${updateLogError.message}`,
    };
  }
  console.log(
    `[ACTION] Successfully updated ${updatedLogs.length} rows in email_sending_log.`,
  );

  // Update the main campaign status back to 'scheduled'
  const { error: updateCampaignError } = await supabase
    .from("campaigns")
    .update({ status: "scheduled" })
    .eq("id", campaignId);

  if (updateCampaignError) {
    console.error(
      "[ACTION] Error updating campaigns table:",
      updateCampaignError.message,
    );
    return {
      error: `Failed to update campaign status: ${updateCampaignError.message}`,
    };
  }
  console.log(
    "[ACTION] Successfully updated main campaign status to 'scheduled'.",
  );

  revalidatePath(`/campaigns/${campaignId}`);
  revalidatePath("/campaigns");
  console.log("--- [ACTION] rescheduleCampaign finished successfully! ---");
  return {
    success: "Campaign has been re-scheduled and will be sent shortly.",
  };
}

/**
 * Pauses a campaign by setting its status to 'paused'.
 * Only campaigns with status 'scheduled' or 'processing' can be paused.
 */
export async function pauseCampaign(campaignId: string) {
  await requireUser();
  const supabase = createSupabaseAdminClient();

  // First, check the current status
  const { data: campaign, error: fetchError } = await supabase
    .from("campaigns")
    .select("status")
    .eq("id", campaignId)
    .single();

  if (fetchError)
    return { error: `Failed to fetch campaign: ${fetchError.message}` };
  if (!campaign) return { error: "Campaign not found" };

  // Only allow pausing scheduled or processing campaigns
  if (campaign.status !== "scheduled" && campaign.status !== "processing") {
    return {
      error: `Cannot pause a campaign with status '${campaign.status}'. Only scheduled or processing campaigns can be paused.`,
    };
  }

  // Update the campaign status to paused
  const { error: updateError } = await supabase
    .from("campaigns")
    .update({ status: "paused" })
    .eq("id", campaignId);

  if (updateError)
    return { error: `Failed to pause campaign: ${updateError.message}` };

  revalidatePath(`/campaigns/${campaignId}`);
  revalidatePath("/campaigns");
  return { success: "Campaign has been paused." };
}

/**
 * Resumes a paused campaign by setting its status back to 'scheduled'.
 */
export async function resumeCampaign(campaignId: string) {
  await requireUser();
  const supabase = createSupabaseAdminClient();

  // First, check the current status
  const { data: campaign, error: fetchError } = await supabase
    .from("campaigns")
    .select("status")
    .eq("id", campaignId)
    .single();

  if (fetchError)
    return { error: `Failed to fetch campaign: ${fetchError.message}` };
  if (!campaign) return { error: "Campaign not found" };

  // Only allow resuming paused campaigns
  if (campaign.status !== "paused") {
    return {
      error: `Cannot resume a campaign with status '${campaign.status}'. Only paused campaigns can be resumed.`,
    };
  }

  // Update the campaign status back to scheduled
  const { error: updateError } = await supabase
    .from("campaigns")
    .update({ status: "scheduled" })
    .eq("id", campaignId);

  if (updateError)
    return { error: `Failed to resume campaign: ${updateError.message}` };

  revalidatePath(`/campaigns/${campaignId}`);
  revalidatePath("/campaigns");
  return { success: "Campaign has been resumed and will continue sending." };
}

export async function checkAudienceForCampaign(
  audienceId: string,
  templateId: string,
) {
  await requireUser();
  const supabase = createSupabaseAdminClient();

  const { data: contacts, error: contactsError } = await supabase
    .from("contacts")
    .select("id, email")
    .eq("audience_id", audienceId)
    .eq("subscription_status", "subscribed");

  if (contactsError) throw new Error(contactsError.message);
  if (!contacts || contacts.length === 0)
    return { total: 0, sent: 0, new: 0, newContactIds: [], allContactIds: [] };

  const contactIds = contacts.map((c) => c.id);

  const { data: campaignsWithTemplate, error: campaignsError } = await supabase
    .from("campaigns")
    .select("id")
    .eq("template_id", templateId);

  if (campaignsError) throw new Error(campaignsError.message);

  let sentContactIds = new Set<string>();

  if (campaignsWithTemplate.length > 0) {
    const campaignIds = campaignsWithTemplate.map((c) => c.id);
    const { data: sentLogs, error: logError } = await supabase
      .from("email_sending_log")
      .select("contact_id")
      .in("campaign_id", campaignIds)
      .in("contact_id", contactIds)
      .eq("status", "sent");

    if (logError) throw new Error(logError.message);
    sentContactIds = new Set(sentLogs.map((l) => l.contact_id));
  }

  const newContacts = contacts.filter((c) => !sentContactIds.has(c.id));

  // THE UPDATE: Also return the 'allContactIds' array
  return {
    total: contacts.length,
    sent: sentContactIds.size,
    new: newContacts.length,
    newContactIds: newContacts.map((c) => c.id),
    allContactIds: contactIds, // Return all subscribed contact IDs
  };
}

// --- Settings Management Actions (continued) ---

/**
 * Gets all settings from the database
 */
export async function getSettings() {
  await requireUser();
  const supabase = createSupabaseAdminClient();

  // Get all settings including the new email fields
  const { data: settingsData, error: settingsError } = await supabase
    .from("settings")
    .select("key, value, email_display_name, email_user, email_domain")
    .in("key", [
      "from_email",
      "resend_api_key",
      "ingest_api_key",
      "dashboard_domain",
      "backend_url",
    ]);

  if (settingsError)
    throw new Error(`Failed to fetch settings: ${settingsError.message}`);

  // Convert array to object for easier access
  const settings: Record<string, string> = {};

  settingsData?.forEach((setting) => {
    if (setting.key === "from_email") {
      // For from_email, return the separate fields
      settings.email_display_name = setting.email_display_name || "";
      settings.email_user = setting.email_user || "";
      settings.email_domain = setting.email_domain || "";
      // Also keep the combined format for backward compatibility
      const displayName = setting.email_display_name || "";
      const user = setting.email_user || "";
      const domain = setting.email_domain || "";
      if (user && domain) {
        settings.from_email = displayName
          ? `${displayName} <${user}@${domain}>`
          : `${user}@${domain}`;
      } else {
        settings.from_email = setting.value || "";
      }
    } else {
      settings[setting.key] = setting.value || "";
    }
  });

  return settings;
}

/**
 * Saves settings to the database
 */
export async function saveSettings(formData: FormData) {
    // credentials, branding and rate limits belong to the workspace's admins and owner, not to every member
    await requireWorkspace("admin")
  await requireUser();
  const supabase = createSupabaseAdminClient();

  const emailDisplayName = formData.get("email_display_name") as string;
  const emailUser = formData.get("email_user") as string;
  const emailDomain = formData.get("email_domain") as string;
  const resendApiKey = formData.get("resend_api_key") as string;
  const ingestApiKey = formData.get("ingest_api_key") as string;
  const dashboardDomain = formData.get("dashboard_domain") as string;
  const backendUrl = formData.get("backend_url") as string;

  // Validate email fields
  if (!emailUser || !emailDomain) {
    return { error: "Email user and domain are required." };
  }

  // Combine email components for the value field (for backward compatibility)
  const combinedEmail = emailDisplayName
    ? `${emailDisplayName} <${emailUser}@${emailDomain}>`
    : `${emailUser}@${emailDomain}`;

  const settingsToUpdate = [
    {
      key: "from_email",
      value: combinedEmail,
      email_display_name: emailDisplayName || null,
      email_user: emailUser,
      email_domain: emailDomain,
    },
    { key: "resend_api_key", value: resendApiKey || "" },
    { key: "ingest_api_key", value: ingestApiKey || "" },
    { key: "dashboard_domain", value: dashboardDomain || "" },
    { key: "backend_url", value: backendUrl || "" },
  ];

  // Use upsert to update or insert settings
  const { error } = await supabase
    .from("settings")
    .upsert(settingsToUpdate, { onConflict: "key" });

  if (error) return { error: `Failed to save settings: ${error.message}` };

  revalidatePath("/settings");
  return { success: "Settings saved successfully!" };
}

// --- Inbox Management Actions ---

/**
 * Gets all unique receiving email addresses from inbox_emails
 */
export async function getReceivingEmails() {
  await requireUser();
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("inbox_emails")
    .select("to_email, to_name")
    .order("to_email", { ascending: true });

  if (error)
    throw new Error(`Failed to fetch receiving emails: ${error.message}`);

  // Get unique emails with their names
  const uniqueEmails = new Map<string, string>();
  data?.forEach((email) => {
    if (email.to_email && !uniqueEmails.has(email.to_email)) {
      uniqueEmails.set(email.to_email, email.to_name || email.to_email);
    }
  });

  return Array.from(uniqueEmails.entries()).map(([email, name]) => ({
    email,
    name,
  }));
}

/**
 * Gets inbox emails for a specific receiving email address
 */
export async function getInboxEmails(
  toEmail: string,
  page: number = 1,
  pageSize: number = 20,
) {
  await requireUser();
  const supabase = createSupabaseAdminClient();
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const { data, error, count } = await supabase
    .from("inbox_emails")
    .select("*", { count: "exact" })
    .eq("to_email", toEmail)
    .order("received_at", { ascending: false })
    .range(from, to);

  if (error) throw new Error(`Failed to fetch inbox emails: ${error.message}`);

  return {
    emails: data || [],
    total: count || 0,
    page,
    pageSize,
  };
}

/**
 * Gets a single inbox email by ID
 */
export async function getInboxEmailById(emailId: string) {
  await requireUser();
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("inbox_emails")
    .select("*")
    .eq("id", emailId)
    .single();

  if (error) throw new Error(`Failed to fetch email: ${error.message}`);
  return data;
}

/**
 * Marks an email as read
 */
export async function markEmailAsRead(emailId: string) {
  await requireUser();
  const supabase = createSupabaseAdminClient();
  const { error } = await supabase
    .from("inbox_emails")
    .update({ read_at: new Date().toISOString() })
    .eq("id", emailId);

  if (error) return { error: `Failed to mark email as read: ${error.message}` };

  revalidatePath("/inbox");
  return { success: "Email marked as read" };
}

/**
 * Deletes an inbox email by ID
 */
export async function deleteInboxEmail(emailId: string) {
  await requireUser();
  const supabase = createSupabaseAdminClient();
  const { error } = await supabase
    .from("inbox_emails")
    .delete()
    .eq("id", emailId);

  if (error) return { error: `Failed to delete email: ${error.message}` };

  revalidatePath("/inbox");
  return { success: "Email deleted successfully" };
}

/**
 * Gets unread count for a specific email address
 */
export async function getUnreadCount(toEmail: string) {
  await requireUser();
  const supabase = createSupabaseAdminClient();
  const { count, error } = await supabase
    .from("inbox_emails")
    .select("*", { count: "exact", head: true })
    .eq("to_email", toEmail)
    .is("read_at", null);

  if (error) throw new Error(`Failed to get unread count: ${error.message}`);
  return count || 0;
}

/**
 * Sends a reply to an inbox email
 */
export async function replyToEmail({
  originalEmailId,
  replyContent,
  fromEmail,
}: {
  originalEmailId: string;
  replyContent: string;
  fromEmail: string;
}) {
  await requireUser();
  const supabase = createSupabaseAdminClient();

  // Get the original email details
  const { data: originalEmail, error: fetchError } = await supabase
    .from("inbox_emails")
    .select("*")
    .eq("id", originalEmailId)
    .single();

  if (fetchError || !originalEmail) {
    return { error: "Failed to fetch original email" };
  }

  // Get Resend API key and from email from settings
  const dbResendApiKey = await getSetting("resend_api_key");
  const resendApiKey = dbResendApiKey || process.env.RESEND_API_KEY;

  if (!resendApiKey) {
    return {
      error: "Resend API Key is not configured. Please set it in Settings.",
    };
  }

  // Get the configured from email from settings
  const dbFromEmail = await getSetting("from_email");
  const configuredFromEmail = dbFromEmail || process.env.FROM_EMAIL;

  if (!configuredFromEmail) {
    return {
      error: "From Email is not configured. Please set it in Settings.",
    };
  }

  // Helper function to extract email from various formats
  const extractEmail = (value: any): string | null => {
    if (!value) return null;

    // Handle array
    if (Array.isArray(value)) {
      if (value.length === 0) return null;
      const firstItem = value[0];
      if (typeof firstItem === "string" && firstItem.trim() !== "") {
        return firstItem.trim();
      }
      return null;
    }

    // Handle string
    if (typeof value === "string" && value.trim() !== "") {
      return value.trim();
    }

    return null;
  };

  // Validate and extract email address
  const validateAndExtractEmail = (
    emailValue: any,
    fieldName: string,
  ): string | null => {
    const extracted = extractEmail(emailValue);
    if (!extracted) return null;

    // Validate email format - if it doesn't contain @, it's invalid
    if (!extracted.includes("@")) {
      return null;
    }

    // If email contains < and >, extract just the email part
    const emailMatch = extracted.match(/<([^>]+)>/);
    const emailOnly = emailMatch ? emailMatch[1].trim() : extracted.trim();

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(emailOnly)) {
      return null;
    }

    return emailOnly;
  };

  // Determine the TO address (where to send the reply)
  // Use reply_to if available, otherwise use from_email (the original sender)
  let toAddress: string | null = validateAndExtractEmail(
    originalEmail.reply_to,
    "reply_to",
  );

  // Fallback to from_email if reply_to is not available or invalid
  if (!toAddress) {
    toAddress = validateAndExtractEmail(originalEmail.from_email, "from_email");
  }

  if (!toAddress) {
    return {
      error:
        "No valid reply address found for this email. Please check the email has a valid from or reply-to address.",
    };
  }

  // Use the configured from email from settings as the FROM address
  // Keep the full format "DisplayName <email@example.com>" or just "email@example.com"
  let fromAddress: string | null = null;

  if (configuredFromEmail) {
    fromAddress = configuredFromEmail.trim();

    // Validate that it contains a valid email address
    // Check if it's in "Name <email@example.com>" format or just "email@example.com"
    const emailMatch = fromAddress.match(/<([^>]+)>/);
    const emailOnly = emailMatch ? emailMatch[1].trim() : fromAddress.trim();

    // Validate the email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(emailOnly)) {
      return {
        error:
          "Invalid from email configured in Settings. Please check your email configuration.",
      };
    }
  }

  if (!fromAddress) {
    return {
      error:
        "From Email is not configured in Settings. Please configure it before sending replies.",
    };
  }

  // Create the reply subject (add Re: prefix if not already present)
  const originalSubject = originalEmail.subject || "";
  const replySubject = originalSubject.toLowerCase().startsWith("re:")
    ? originalSubject
    : `Re: ${originalSubject}`;

  // Create quote of original email
  const originalDate = new Date(originalEmail.received_at).toLocaleString(
    "en-US",
    {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    },
  );
  const originalSender = originalEmail.from_name
    ? `${originalEmail.from_name} <${originalEmail.from_email}>`
    : originalEmail.from_email;

  const quotedContent = originalEmail.text_content || "";
  const quotedHtml = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
            <div style="white-space: pre-wrap;">${replyContent.replace(/\n/g, "<br>")}</div>
            <br><br>
            <div style="color: #666; border-left: 2px solid #ccc; padding-left: 12px; margin-top: 16px;">
                <p style="margin: 0 0 8px 0;">On ${originalDate}, ${originalSender} wrote:</p>
                <div style="white-space: pre-wrap;">${quotedContent.replace(/\n/g, "<br>")}</div>
            </div>
        </div>
    `;

  try {
    const resend = new Resend(resendApiKey);

    const { data, error: sendError } = await resend.emails.send({
      from: fromAddress,
      to: toAddress,
      subject: replySubject,
      html: quotedHtml,
      text: `${replyContent}\n\n---\nOn ${originalDate}, ${originalSender} wrote:\n\n${quotedContent}`,
      replyTo: fromAddress,
    });

    if (sendError) {
      console.error("Resend error:", sendError);
      return { error: `Failed to send email: ${sendError.message}` };
    }

    revalidatePath("/inbox");
    return { success: "Reply sent successfully!" };
  } catch (error) {
    console.error("Error sending reply:", error);
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error occurred";
    return { error: `Failed to send reply: ${errorMessage}` };
  }
}

/**
 * Fetches received emails from Resend API and syncs them to the database
 * Uses cursor-based pagination to fetch all emails
 */
export async function syncReceivedEmails() {
  await requireUser();
  const supabase = createSupabaseAdminClient();

  // Get backend URL and ingest API key from settings
  const backendUrl = await getSetting("backend_url");
  const ingestApiKey = await getSetting("ingest_api_key");

  if (!backendUrl) {
    return {
      error: "Backend URL is not configured. Please set it in Settings.",
    };
  }

  if (!ingestApiKey) {
    return {
      error: "Ingest API Key is not configured. Please set it in Settings.",
    };
  }

  // Ensure backend URL doesn't end with a slash
  const baseUrl = backendUrl.replace(/\/$/, "");
  const endpoint = `${baseUrl}/audiences/receiving/emails`;

  let cursor: string | null = null;
  let totalFetched = 0;
  let totalUpdated = 0;
  let hasMore = true;

  try {
    while (hasMore) {
      // Build query parameters
      const params = new URLSearchParams();
      if (cursor) {
        params.append("cursor", cursor);
      }

      const url: string = cursor
        ? `${endpoint}?${params.toString()}`
        : endpoint;

      // Fetch emails from Resend API with Bearer token authentication
      const response = await fetch(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ingestApiKey}`,
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        return {
          error: `Failed to fetch emails from Resend API: ${response.status} ${response.statusText}. ${errorText}`,
        };
      }

      const data = await response.json();

      // Handle different response formats
      const emails = data.data || data.emails || data || [];
      cursor = data.cursor || data.next_cursor || null;
      hasMore = !!cursor && emails.length > 0;

      if (!Array.isArray(emails) || emails.length === 0) {
        hasMore = false;
        break;
      }

      totalFetched += emails.length;

      // Process and save each email
      const emailsToUpsert = emails
        .map((email: any) => {
          // Map Resend API response to our database schema
          const resendEmailId =
            email.id || email.email_id || email.resend_email_id;

          // Skip emails without a valid resend_email_id
          if (!resendEmailId) {
            return null;
          }

          return {
            resend_email_id: resendEmailId,
            from_email:
              email.from?.email || email.from_email || email.from || null,
            from_name: email.from?.name || email.from_name || null,
            to_email: email.to?.email || email.to_email || email.to || null,
            to_name: email.to?.name || email.to_name || null,
            subject: email.subject || null,
            text_content: email.text || email.text_content || null,
            html_content: email.html || email.html_content || null,
            reply_to: email.reply_to || null,
            cc: Array.isArray(email.cc)
              ? email.cc
              : email.cc
                ? [email.cc]
                : null,
            bcc: Array.isArray(email.bcc)
              ? email.bcc
              : email.bcc
                ? [email.bcc]
                : null,
            headers: email.headers || null,
            attachments: email.attachments || null,
            raw_data: email,
            received_at:
              email.created_at ||
              email.received_at ||
              email.date ||
              new Date().toISOString(),
          };
        })
        .filter((email: any): email is NonNullable<typeof email> => email !== null); // Remove null entries

      // Only upsert if we have valid emails
      if (emailsToUpsert.length > 0) {
        // Upsert emails to database (use resend_email_id as unique identifier)
        const { error: upsertError } = await supabase
          .from("inbox_emails")
          .upsert(emailsToUpsert, {
            onConflict: "resend_email_id",
            ignoreDuplicates: false,
          });

        if (upsertError) {
          return {
            error: `Failed to save emails to database: ${upsertError.message}`,
          };
        }

        totalUpdated += emailsToUpsert.length;
      }

      // If no cursor is returned, we've reached the end
      if (!cursor) {
        hasMore = false;
      }
    }

    revalidatePath("/inbox");
    return {
      success: `Successfully synced ${totalUpdated} email(s) from Resend API. Total fetched: ${totalFetched}.`,
    };
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error occurred";
    return { error: `Failed to sync emails: ${errorMessage}` };
  }
}

// --- System Settings Actions ---

/**
 * Gets system branding settings
 */
const DEFAULT_SYSTEM_SETTINGS = {
  company_name: "Marketing AI",
  tagline: "Powerful Email & WhatsApp Marketing",
  support_email: "",
  logo_url: "",
  favicon_url: "",
  primary_color: "#1BA4E5",
  secondary_color: "#5866D2",
  accent_color: "#9534CF",
  webhook_url: "",
  webhook_password: "",
};

export async function getSystemSettings() {
  // Branding must never crash the app or a build. generateMetadata() runs this while
  // prerendering /_not-found, and a clean release build has no SUPABASE_SERVICE_ROLE_KEY
  // at all (only the self-hoster's runtime does) -- supabase-js throws on a missing key
  // before any query runs, so client creation is inside the fallback too.
  let supabase: ReturnType<typeof createSupabaseAdminClient>;
  try {
    supabase = createSupabaseAdminClient();
  } catch (e) {
    console.error(`getSystemSettings: no Supabase admin client (${e instanceof Error ? e.message : e}); using default branding`);
    return DEFAULT_SYSTEM_SETTINGS;
  }

  let data, error;
  try {
    ({ data, error } = await supabase.from("system_settings").select("*").single());
  } catch (e) {
    // Nobody is signed in (the login page, a public link), so there is no workspace to read branding from.
    return DEFAULT_SYSTEM_SETTINGS;
  }

  if (error) {
    // No settings row yet (PGRST116), or the DB is briefly unreachable (e.g. PostgREST
    // PGRST002 schema-cache errors during a build) -- defaults either way.
    if (error.code !== "PGRST116") {
      console.error(
        `getSystemSettings: falling back to defaults (${error.code ?? "?"}: ${error.message})`
      );
    }
    return DEFAULT_SYSTEM_SETTINGS;
  }

  return data;
}

/**
 * Saves system branding settings
 */
export async function saveSystemSettings(formData: FormData) {
    // credentials, branding and rate limits belong to the workspace's admins and owner, not to every member
    await requireWorkspace("admin")
  await requireUser();
  const supabase = createSupabaseAdminClient();

  const companyName = formData.get("company_name") as string;
  const tagline = formData.get("tagline") as string;
  const supportEmail = formData.get("support_email") as string;
  const logoUrl = formData.get("logo_url") as string;
  const faviconUrl = formData.get("favicon_url") as string;
  const primaryColor = formData.get("primary_color") as string;
  const secondaryColor = formData.get("secondary_color") as string;
  const accentColor = formData.get("accent_color") as string;
  const webhookUrl = formData.get("webhook_url") as string;
  if (webhookUrl) {
    // a customer's URL that the server will call: refuse addresses that lead to the server's own network
    try {
      await assertPublicUrl(webhookUrl);
    } catch (e) {
      return { error: `Webhook URL: ${e instanceof Error ? e.message : "not allowed"}` };
    }
  }
  const webhookPassword = formData.get("webhook_password") as string;

  // Validate required fields
  if (!companyName) {
    return { error: "Company name is required." };
  }

  const settingsData = {
    company_name: companyName,
    tagline: tagline || null,
    support_email: supportEmail || null,
    logo_url: logoUrl || null,
    favicon_url: faviconUrl || null,
    primary_color: primaryColor || "#1BA4E5",
    secondary_color: secondaryColor || "#5866D2",
    accent_color: accentColor || "#9534CF",
    webhook_url: webhookUrl || null,
    webhook_password: webhookPassword || null,
    updated_at: new Date().toISOString(),
  };

  // Check if settings exist
  const { data: existing } = await supabase
    .from("system_settings")
    .select("id")
    .single();

  let error;

  if (existing) {
    // Update existing settings
    const result = await supabase
      .from("system_settings")
      .update(settingsData)
      .eq("id", existing.id);
    error = result.error;
  } else {
    // Insert new settings
    const result = await supabase.from("system_settings").insert(settingsData);
    error = result.error;
  }

  if (error)
    return { error: `Failed to save system settings: ${error.message}` };

  // Also sync relevant fields back into company_settings (single-tenant fallback)
  try {
    const companyPayload = {
      name: companyName,
      logo_url: logoUrl || null,
      updated_at: new Date().toISOString(),
    };

    const { data: existingCompany } = await supabase
      .from("company_settings")
      .select("id")
      .single();

    if (existingCompany) {
      await supabase
        .from("company_settings")
        .update(companyPayload)
        .eq("id", existingCompany.id);
    } else {
      await supabase.from("company_settings").insert(companyPayload);
    }
  } catch (e) {
    console.warn("Failed to sync system_settings into company_settings:", e);
  }

  revalidatePath("/system-settings");
  revalidatePath("/");
  return { success: "System settings saved successfully!" };
}

/**
 * Uploads a branding file (logo or favicon) to Supabase Storage
 */
export async function uploadBrandingFile(
  file: File,
  type: "logo" | "favicon",
): Promise<{ url?: string; error?: string }> {
    // credentials, branding and rate limits belong to the workspace's admins and owner, not to every member
    await requireWorkspace("admin")
  await requireUser();
  const supabase = createSupabaseAdminClient();

  try {
    // Validate file type
    const allowedTypes = [
      "image/png",
      "image/jpeg",
      "image/jpg",
      "image/svg+xml",
      "image/webp",
    ];
    if (!allowedTypes.includes(file.type)) {
      return {
        error:
          "Invalid file type. Please upload PNG, JPG, SVG, or WebP images.",
      };
    }

    // Validate file size (max 2MB)
    const maxSize = 2 * 1024 * 1024;
    if (file.size > maxSize) {
      return { error: "File size too large. Maximum size is 2MB." };
    }

    // Generate unique filename
    const fileExt = file.name.split(".").pop();
    const fileName = `${type}-${Date.now()}.${fileExt}`;
    const filePath = `${fileName}`;

    // Upload to Supabase Storage
    const { error: uploadError } = await supabase.storage
      .from("branding")
      .upload(filePath, file, {
        cacheControl: "3600",
        upsert: false,
      });

    if (uploadError) {
      return { error: `Failed to upload file: ${uploadError.message}` };
    }

    // Get public URL
    const { data } = supabase.storage.from("branding").getPublicUrl(filePath);

    return { url: data.publicUrl };
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error occurred";
    return { error: `Failed to upload file: ${errorMessage}` };
  }
}

/**
 * Deletes a branding file from Supabase Storage
 */
export async function deleteBrandingFile(
  fileUrl: string,
): Promise<{ success?: string; error?: string }> {
    // credentials, branding and rate limits belong to the workspace's admins and owner, not to every member
    await requireWorkspace("admin")
  await requireUser();
  const supabase = createSupabaseAdminClient();

  try {
    // Extract filename from URL
    const urlParts = fileUrl.split("/");
    const fileName = urlParts[urlParts.length - 1];

    const { error } = await supabase.storage
      .from("branding")
      .remove([fileName]);

    if (error) {
      return { error: `Failed to delete file: ${error.message}` };
    }

    return { success: "File deleted successfully" };
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error occurred";
    return { error: `Failed to delete file: ${errorMessage}` };
  }
}
