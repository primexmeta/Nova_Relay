// Every MCP tool as plain data: name, title, group, level and a one-line summary.
// Browser-safe (no imports): the MCP page and the Allow page read it, and the server takes each
// tool's level from it. A test fails if this list and the registered tools differ.

export const LEVELS = ["read", "create", "edit", "delete"] as const;
export type McpLevel = (typeof LEVELS)[number];
export const LEVEL_INFO: Record<McpLevel, { label: string; description: string }> = {
  read: { label: "Read", description: "Looks at things. Changes nothing." },
  create: { label: "Create", description: "Makes something new or sends a message." },
  edit: { label: "Edit", description: "Changes what exists: rename, switch on or off, archive, set a status." },
  delete: { label: "Delete", description: "Removes something for good. It cannot be undone." },
};

export const GROUPS = [
  "chats",
  "messages",
  "groups",
  "contacts",
  "templates",
  "campaigns",
  "automations",
  "automation_lists",
  "logs",
  "settings",
  "connection",
] as const;
export type McpGroup = (typeof GROUPS)[number];
export const GROUP_INFO: Record<McpGroup, { label: string; description: string }> = {
  chats: { label: "Chats & inbox", description: "The phone's chats and the dashboard inbox: read, archive, pin, label, clear." },
  messages: { label: "Messages", description: "Read, send, reply, react to, edit and delete WhatsApp messages." },
  groups: { label: "WhatsApp groups", description: "Create groups, manage members, admins, invites and join requests." },
  contacts: { label: "Contacts & audiences", description: "WhatsApp contacts, saved contacts, audiences and the opt-out list." },
  templates: { label: "Templates", description: "Campaign templates and their media." },
  campaigns: { label: "Campaigns", description: "Schedule, start, pause, resend and delete campaigns." },
  automations: { label: "Automations", description: "The automation cards, conditional flows and master switches." },
  automation_lists: { label: "Automation lists", description: "What automations collected: leads, bookings, tickets, feedback, tags, webhook contacts, drips." },
  logs: { label: "Logs & stats", description: "Send limits, automation replies, campaign log, AI calls and costs, MCP audit." },
  settings: { label: "Settings", description: "Sending limits, breaks, cooldowns and log groups." },
  connection: { label: "WhatsApp connection", description: "Connect or disconnect WhatsApp, its state, and the account's name, About and presence." },
};

export type CatalogueTool = { name: string; title: string; group: McpGroup; level: McpLevel; summary: string };

// Group order as GROUPS, then read, create, edit, delete.
export const CATALOGUE: readonly CatalogueTool[] = [
  { name: "wa_list_chats", title: "List chats", group: "chats", level: "read", summary: "List all chats (personal and group) on the phone." },
  { name: "wa_get_chat", title: "Get chat", group: "chats", level: "read", summary: "Fetch one chat by id." },
  { name: "wa_fetch_messages", title: "Fetch chat messages", group: "chats", level: "read", summary: "Load recent messages from a chat, oldest first." },
  { name: "wa_get_pinned_messages", title: "Get pinned messages", group: "chats", level: "read", summary: "Get the pinned messages in a chat." },
  { name: "wa_list_labels", title: "List labels", group: "chats", level: "read", summary: "List the WhatsApp Business labels." },
  { name: "wa_get_chat_labels", title: "Get chat labels", group: "chats", level: "read", summary: "The labels on a chat." },
  { name: "wa_get_chats_by_label", title: "Get chats by label", group: "chats", level: "read", summary: "List the chats that have a label." },
  { name: "wa_get_conversation_summary", title: "Get conversation summary", group: "chats", level: "read", summary: "The saved AI summary of the conversation with a contact, if there is one." },
  { name: "wa_list_conversations", title: "List inbox conversations", group: "chats", level: "read", summary: "The dashboard inbox chat list, newest activity first, with unread counts, labels and last message." },
  { name: "wa_get_conversation", title: "Get an inbox conversation", group: "chats", level: "read", summary: "One inbox conversation, by its id or its WhatsApp chat id." },
  { name: "wa_list_conversation_messages", title: "List a conversation's messages", group: "chats", level: "read", summary: "Messages of one inbox conversation, oldest first within the page." },
  { name: "wa_search_conversation_messages", title: "Search inbox messages", group: "chats", level: "read", summary: "Search stored inbox messages across all chats (or one): by text, media (photos, videos, files, voice notes) or starred." },
  { name: "wa_start_conversation", title: "Start an inbox conversation", group: "chats", level: "create", summary: "Find or create an inbox conversation with a phone number (or a WhatsApp id), so a message can be sent to it next." },
  { name: "wa_import_chats", title: "Import chats into the inbox", group: "chats", level: "create", summary: "Copy the phone's chats into the dashboard inbox (name, last message, unread count, pinned, archived, muted)." },
  { name: "wa_archive_chat", title: "Archive chat", group: "chats", level: "edit", summary: "Archive a chat." },
  { name: "wa_unarchive_chat", title: "Unarchive chat", group: "chats", level: "edit", summary: "Unarchive a chat." },
  { name: "wa_pin_chat", title: "Pin chat", group: "chats", level: "edit", summary: "Pin a chat to the top of the list." },
  { name: "wa_unpin_chat", title: "Unpin chat", group: "chats", level: "edit", summary: "Unpin a chat." },
  { name: "wa_mute_chat", title: "Mute chat", group: "chats", level: "edit", summary: "Mute a chat." },
  { name: "wa_unmute_chat", title: "Unmute chat", group: "chats", level: "edit", summary: "Unmute a chat." },
  { name: "wa_mark_chat_unread", title: "Mark chat unread", group: "chats", level: "edit", summary: "Mark a chat as unread." },
  { name: "wa_mark_chat_seen", title: "Mark chat seen", group: "chats", level: "edit", summary: "Mark a chat as read." },
  { name: "wa_sync_history", title: "Sync chat history", group: "chats", level: "edit", summary: "Ask the phone for older messages in a chat." },
  { name: "wa_set_chat_labels", title: "Set chat labels", group: "chats", level: "edit", summary: "Replace the labels on one or more chats: each chat ends up with exactly labelIds." },
  { name: "wa_update_conversation", title: "Update an inbox conversation", group: "chats", level: "edit", summary: "Rename a conversation (your own name for the contact), open or close it, or set its dashboard lists (replaces the current lists)." },
  { name: "wa_set_chat_favorite", title: "Favorite a chat", group: "chats", level: "edit", summary: "Mark or unmark an inbox chat as a favorite (the dashboard star)." },
  { name: "wa_refresh_contact", title: "Refresh contact in the inbox", group: "chats", level: "edit", summary: "Re-read a conversation's name and photo from WhatsApp into the dashboard inbox." },
  { name: "wa_clear_chat", title: "Clear chat messages", group: "chats", level: "delete", summary: "Delete every message in a chat, on the phone and in the dashboard inbox." },
  { name: "wa_delete_chat", title: "Delete chat", group: "chats", level: "delete", summary: "Delete a whole chat, on the phone and in the dashboard inbox." },
  { name: "wa_get_message", title: "Get message", group: "messages", level: "read", summary: "Fetch one message by its WhatsApp id." },
  { name: "wa_search_messages", title: "Search messages", group: "messages", level: "read", summary: "Search message text in all chats, or in one chat." },
  { name: "wa_get_message_info", title: "Get message delivery info", group: "messages", level: "read", summary: "Delivered and read times for a message you sent." },
  { name: "wa_get_message_reactions", title: "Get message reactions", group: "messages", level: "read", summary: "List the reactions on a message." },
  { name: "wa_get_poll_votes", title: "Get poll votes", group: "messages", level: "read", summary: "The votes on a poll message." },
  { name: "wa_list_outbox", title: "List outbox", group: "messages", level: "read", summary: "The send queue: messages from wa_send_text, wa_send_media and POST /v1/message, newest first, with their status ('pending', 'sent', 'failed')." },
  { name: "wa_react_to_message", title: "React to message", group: "messages", level: "create", summary: "React to a message with an emoji." },
  { name: "wa_reply_to_message", title: "Reply to message", group: "messages", level: "create", summary: "Send a text reply that quotes a message." },
  { name: "wa_forward_message", title: "Forward message", group: "messages", level: "create", summary: "Forward a message to another chat (one you have messaged before)." },
  { name: "wa_send_location", title: "Send location", group: "messages", level: "create", summary: "Send a location pin to a chat." },
  { name: "wa_send_poll", title: "Send poll", group: "messages", level: "create", summary: "Send a poll (2 to 12 options) to a chat." },
  { name: "wa_send_contact_card", title: "Send contact card", group: "messages", level: "create", summary: "Share a contact's card in a chat." },
  { name: "wa_send_text", title: "Send WhatsApp text", group: "messages", level: "create", summary: "Queue a text message to a number." },
  { name: "wa_send_media", title: "Send WhatsApp media", group: "messages", level: "create", summary: "Queue a file (image, document and so on) by URL with an optional caption." },
  { name: "wa_send_to_group", title: "Send to WhatsApp group", group: "messages", level: "create", summary: "Send a message, a file by URL, or both to a group." },
  { name: "wa_send_event", title: "Send event invite", group: "messages", level: "create", summary: "Send an event invite (name, start, optional end, description, location) to a chat." },
  { name: "wa_edit_message", title: "Edit message", group: "messages", level: "edit", summary: "Change the text of a message you sent, within 15 minutes of sending." },
  { name: "wa_star_message", title: "Star message", group: "messages", level: "edit", summary: "Star a message." },
  { name: "wa_unstar_message", title: "Unstar message", group: "messages", level: "edit", summary: "Remove the star from a message." },
  { name: "wa_send_typing_state", title: "Send typing or recording state", group: "messages", level: "edit", summary: "Show typing or recording in a chat, or stop it." },
  { name: "wa_delete_message", title: "Delete message", group: "messages", level: "delete", summary: "Delete a message, here and in the dashboard inbox." },
  { name: "wa_get_group", title: "Get group", group: "groups", level: "read", summary: "Group details: members, owner and description." },
  { name: "wa_get_group_invite_code", title: "Get group invite link", group: "groups", level: "read", summary: "The invite code and link for a group." },
  { name: "wa_list_membership_requests", title: "List membership requests", group: "groups", level: "read", summary: "Pending requests to join a group." },
  { name: "wa_get_group_invite_info", title: "Get group invite info", group: "groups", level: "read", summary: "Look at a group invite code without joining." },
  { name: "wa_list_groups", title: "List groups", group: "groups", level: "read", summary: "List only the WhatsApp groups on the phone." },
  { name: "wa_create_group", title: "Create group", group: "groups", level: "create", summary: "Create a WhatsApp group with a title and the first members." },
  { name: "wa_accept_group_invite", title: "Join group via invite", group: "groups", level: "create", summary: "Join a group with an invite code." },
  { name: "wa_add_participants", title: "Add group participants", group: "groups", level: "edit", summary: "Add people to a group (you must be an admin)." },
  { name: "wa_promote_participants", title: "Promote participants to admin", group: "groups", level: "edit", summary: "Make members group admins." },
  { name: "wa_demote_participants", title: "Demote participants", group: "groups", level: "edit", summary: "Turn group admins back into regular members." },
  { name: "wa_set_group_subject", title: "Set group subject", group: "groups", level: "edit", summary: "Rename a group." },
  { name: "wa_set_group_description", title: "Set group description", group: "groups", level: "edit", summary: "Change a group's description." },
  { name: "wa_set_messages_admins_only", title: "Restrict messaging to admins", group: "groups", level: "edit", summary: "Choose whether only admins can send messages in a group." },
  { name: "wa_set_info_admins_only", title: "Restrict group info edits to admins", group: "groups", level: "edit", summary: "Choose whether only admins can edit group info (title, description, photo)." },
  { name: "wa_set_add_members_admins_only", title: "Restrict adding members to admins", group: "groups", level: "edit", summary: "Choose whether only admins can add new members to a group." },
  { name: "wa_revoke_group_invite", title: "Revoke group invite", group: "groups", level: "edit", summary: "Stop the current invite link working and make a new one." },
  { name: "wa_approve_membership_requests", title: "Approve membership requests", group: "groups", level: "edit", summary: "Approve join requests: pass requesterIds, or all: true for every pending request." },
  { name: "wa_reject_membership_requests", title: "Reject membership requests", group: "groups", level: "edit", summary: "Reject join requests: pass requesterIds, or all: true for every pending request." },
  { name: "wa_remove_participants", title: "Remove group participants", group: "groups", level: "delete", summary: "Remove people from a group (you must be an admin)." },
  { name: "wa_leave_group", title: "Leave group", group: "groups", level: "delete", summary: "Leave a group." },
  { name: "wa_list_contacts", title: "List contacts", group: "contacts", level: "read", summary: "List the contacts the phone knows." },
  { name: "wa_get_contact", title: "Get contact", group: "contacts", level: "read", summary: "One contact, by WhatsApp id." },
  { name: "wa_get_profile_pic", title: "Get profile picture URL", group: "contacts", level: "read", summary: "A contact's profile photo URL, when their privacy settings allow it." },
  { name: "wa_is_registered_user", title: "Check WhatsApp registration", group: "contacts", level: "read", summary: "Check whether a number or id is on WhatsApp." },
  { name: "wa_get_common_groups", title: "Get common groups", group: "contacts", level: "read", summary: "Group ids you share with a contact." },
  { name: "wa_get_country_code", title: "Get country code", group: "contacts", level: "read", summary: "The country code of a WhatsApp number or id." },
  { name: "wa_get_formatted_number", title: "Get formatted number", group: "contacts", level: "read", summary: "The human-formatted version of a WhatsApp number or id." },
  { name: "wa_get_contact_about", title: "Get contact about", group: "contacts", level: "read", summary: "A contact's About text (null when their privacy settings hide it)." },
  { name: "wa_get_contact_device_count", title: "Get contact device count", group: "contacts", level: "read", summary: "How many devices a contact has linked." },
  { name: "wa_list_blocked_contacts", title: "List blocked contacts", group: "contacts", level: "read", summary: "List the contacts you have blocked." },
  { name: "wa_get_customer_note", title: "Get customer note", group: "contacts", level: "read", summary: "Read the WhatsApp Business note for a contact." },
  { name: "crm_list_audiences", title: "List audiences", group: "contacts", level: "read", summary: "List audiences, newest first, with is_group and contact_count (phone contacts, or linked groups for a group audience)." },
  { name: "crm_get_audience", title: "Get an audience", group: "contacts", level: "read", summary: "One audience with a page of its contacts (newest first) and the total count." },
  { name: "crm_list_audience_groups", title: "List an audience's groups", group: "contacts", level: "read", summary: "WhatsApp groups linked to a group audience." },
  { name: "wa_get_chat_ai", title: "Bot replies for a chat", group: "contacts", level: "read", summary: "Whether bots answer a person: on, off, or paused because someone replied." },
  { name: "wa_set_chat_ai", title: "Turn bot replies on or off for a chat", group: "contacts", level: "edit", summary: "Turn AI, FAQ and flow replies off for one person, or back on (ends a pause)." },
  { name: "crm_list_contacts", title: "List saved contacts", group: "contacts", level: "read", summary: "Contacts on the Contacts page (saved numbers with the per-contact AI reply switch), newest first." },
  { name: "crm_check_opt_out", title: "Check opt-out", group: "contacts", level: "read", summary: "Is this number opted out (replied STOP, or unsubscribed in an audience)?" },
  { name: "crm_create_audience", title: "Create an audience", group: "contacts", level: "create", summary: "Create an audience." },
  { name: "crm_add_audience_contacts", title: "Add contacts to an audience", group: "contacts", level: "create", summary: "Add phone contacts to an audience (up to 5000)." },
  { name: "crm_add_contact", title: "Add a saved contact", group: "contacts", level: "create", summary: "Save a number on the Contacts page, in a contact audience." },
  { name: "crm_mark_opted_out", title: "Opt a number out", group: "contacts", level: "create", summary: "Add a number to the opt-out list (as if it replied STOP)." },
  { name: "wa_block_contact", title: "Block contact", group: "contacts", level: "edit", summary: "Block a contact." },
  { name: "wa_unblock_contact", title: "Unblock contact", group: "contacts", level: "edit", summary: "Unblock a contact you blocked before." },
  { name: "wa_set_customer_note", title: "Set customer note", group: "contacts", level: "edit", summary: "Add or change the WhatsApp Business note for a contact." },
  { name: "wa_save_addressbook_contact", title: "Save addressbook contact", group: "contacts", level: "edit", summary: "Create or edit a contact in the phone's address book." },
  { name: "crm_update_audience_contact", title: "Edit an audience contact", group: "contacts", level: "edit", summary: "Change a contact's number, name, company, custom fields or subscription." },
  { name: "crm_unsubscribe_audience_contacts", title: "Unsubscribe audience contacts", group: "contacts", level: "edit", summary: "Mark contacts unsubscribed." },
  { name: "crm_link_audience_groups", title: "Link groups to an audience", group: "contacts", level: "edit", summary: "Link WhatsApp groups (ids ending in @g.us, see wa_list_groups) to a group audience." },
  { name: "crm_unlink_audience_group", title: "Unlink a group", group: "contacts", level: "edit", summary: "Remove one WhatsApp group from a group audience." },
  { name: "crm_set_contact_ai_reply", title: "AI reply on or off for a contact", group: "contacts", level: "edit", summary: "Turn AI auto-replies on or off for one saved contact." },
  { name: "wa_delete_addressbook_contact", title: "Delete addressbook contact", group: "contacts", level: "delete", summary: "Remove a contact from the phone's address book." },
  { name: "crm_delete_audience", title: "Delete an audience", group: "contacts", level: "delete", summary: "Delete an audience with all its contacts and linked groups." },
  { name: "crm_delete_audience_contacts", title: "Delete audience contacts", group: "contacts", level: "delete", summary: "Delete contacts from an audience, with their campaign sending history." },
  { name: "crm_list_templates", title: "List templates", group: "templates", level: "read", summary: "Campaign templates, newest first." },
  { name: "crm_get_template", title: "Get a template", group: "templates", level: "read", summary: "One campaign template." },
  { name: "crm_create_template", title: "Create a template", group: "templates", level: "create", summary: "Create a campaign template (starts as draft)." },
  { name: "crm_upload_media", title: "Upload template media", group: "templates", level: "create", summary: "Downloads a public file (image, PDF or Word, up to 5 MB) and stores it for a template." },
  { name: "crm_update_template", title: "Update a template", group: "templates", level: "edit", summary: "Change a template." },
  { name: "crm_delete_template", title: "Delete a template", group: "templates", level: "delete", summary: "Delete a campaign template." },
  { name: "crm_list_campaigns", title: "List campaigns", group: "campaigns", level: "read", summary: "Campaigns, newest first, each with stats (total, sent, delivered, read, failed, pending)." },
  { name: "crm_get_campaign", title: "Get a campaign", group: "campaigns", level: "read", summary: "A campaign with its audience and template names, stats and its sending log (newest first, each row with the recipient)." },
  { name: "crm_get_campaign_poll_results", title: "Get a campaign's poll results", group: "campaigns", level: "read", summary: "Votes on the poll a campaign sent: each option with its count, how many people voted, and the latest voters." },
  { name: "crm_check_campaign_audience", title: "Check an audience before a campaign", group: "campaigns", level: "read", summary: "How many of the audience's contacts can get this template: total (subscribed, not opted out), sent (already had it), new, opted_out." },
  { name: "crm_schedule_campaign", title: "Schedule a campaign", group: "campaigns", level: "create", summary: "Create a campaign that sends the template to the audience (opted-out and unsubscribed numbers are skipped)." },
  { name: "crm_resend_campaign", title: "Resend a campaign", group: "campaigns", level: "create", summary: "Create a new scheduled campaign with the same audience, template and delays, for every subscribed, not opted-out contact." },
  { name: "crm_set_campaign_status", title: "Set a campaign's status", group: "campaigns", level: "edit", summary: "active starts or resumes sending; paused stops it; completed or inactive ends it." },
  { name: "crm_delete_campaign", title: "Delete a campaign", group: "campaigns", level: "delete", summary: "Delete a campaign and its sending log." },
  { name: "automation_get_status", title: "Automation status", group: "automations", level: "read", summary: "Worker, WhatsApp and AI status, plus every card's on/off state." },
  { name: "automation_list", title: "List automation cards", group: "automations", level: "read", summary: "All 21 automation cards: key, title, enabled, channel, last updated." },
  { name: "automation_get_config", title: "Get a card's settings", group: "automations", level: "read", summary: "One card's config (defaults filled in), enabled and channel." },
  { name: "automation_preview", title: "Preview a card", group: "automations", level: "read", summary: "Preview a card on sample input; nothing is sent." },
  { name: "automation_test_moderation", title: "Test moderation on a message", group: "automations", level: "read", summary: "Would automod or hate-speech moderation act on this message?" },
  { name: "automation_get_moderation_status", title: "Moderation admin check", group: "automations", level: "read", summary: "Is the bot an admin in each group automod or hate-speech moderation watches." },
  { name: "automation_list_flows", title: "List flows", group: "automations", level: "read", summary: "Conditional (keyword-triggered) flows, newest first." },
  { name: "automation_generate_flow", title: "Draft a flow with AI", group: "automations", level: "read", summary: "AI draft of a conditional flow from a plain-English request (or an edit of current)." },
  { name: "automation_get_settings", title: "Get master switches", group: "automations", level: "read", summary: "Master switches: AI replies on, conditional flows on, AI reply delay in seconds." },
  { name: "automation_send_scheduled_now", title: "Send a scheduled message now", group: "automations", level: "create", summary: "Send one scheduled message to its numbers and groups right now." },
  { name: "automation_post_engagement_now", title: "Post engagement now", group: "automations", level: "create", summary: "Post a quiz, poll or daily challenge in its groups right now." },
  { name: "automation_reroll_giveaway", title: "Pick another giveaway winner", group: "automations", level: "create", summary: "Pick one more giveaway winner and announce it." },
  { name: "automation_save_flow", title: "Create or change a flow", group: "automations", level: "create", summary: "Create a flow (name required) or, with id, change only the fields given." },
  { name: "automation_save_config", title: "Save a card's settings", group: "automations", level: "edit", summary: "Save a card's whole config with the same checks as the dashboard editor." },
  { name: "automation_set_enabled", title: "Turn a card on or off", group: "automations", level: "edit", summary: "Switch a card on or off." },
  { name: "automation_end_giveaway_now", title: "End a giveaway now", group: "automations", level: "edit", summary: "End a giveaway now: draw the winners and announce them in the groups." },
  { name: "automation_update_settings", title: "Change master switches", group: "automations", level: "edit", summary: "Change the master switches." },
  { name: "automation_delete_flow", title: "Delete a flow", group: "automations", level: "delete", summary: "Delete a conditional flow." },
  { name: "crm_list_leads", title: "List leads", group: "automation_lists", level: "read", summary: "Leads found by the lead-capture automation, most recently updated first." },
  { name: "crm_list_booking_requests", title: "List booking requests", group: "automation_lists", level: "read", summary: "Booking requests picked out of chats, newest first." },
  { name: "crm_list_support_tickets", title: "List support tickets", group: "automation_lists", level: "read", summary: "Support tickets opened from chats, newest first." },
  { name: "crm_list_feedback_requests", title: "List feedback requests", group: "automation_lists", level: "read", summary: "Rating requests sent after tickets closed, and the answers, newest first." },
  { name: "crm_list_conversation_tags", title: "List conversation tags", group: "automation_lists", level: "read", summary: "Sentiment and intent per chat, most recently updated first." },
  { name: "crm_list_webhook_contacts", title: "List webhook contacts", group: "automation_lists", level: "read", summary: "Numbers whose incoming WhatsApp messages are forwarded to the external webhook." },
  { name: "automation_get_invite_leaderboard", title: "Invite leaderboard", group: "automation_lists", level: "read", summary: "Invite tracker leaderboard per group." },
  { name: "automation_list_unanswered_faq", title: "Unanswered FAQ questions", group: "automation_lists", level: "read", summary: "Questions the FAQ menu could not match, most asked first." },
  { name: "automation_list_command_submissions", title: "Command flow answers", group: "automation_lists", level: "read", summary: "Answers collected by command flows, newest first." },
  { name: "automation_list_drip_enrollments", title: "List drip enrollments", group: "automation_lists", level: "read", summary: "Contacts in the drip sequence, most recently enrolled first." },
  { name: "crm_add_webhook_contact", title: "Add a webhook contact", group: "automation_lists", level: "create", summary: "Forward this number's incoming messages to the external webhook." },
  { name: "crm_set_lead_status", title: "Set a lead's status", group: "automation_lists", level: "edit", summary: "Set a lead's status." },
  { name: "crm_set_booking_request_status", title: "Confirm or cancel a booking", group: "automation_lists", level: "edit", summary: "Confirm or cancel a booking request (or set it back to pending)." },
  { name: "crm_set_support_ticket_status", title: "Set a ticket's status", group: "automation_lists", level: "edit", summary: "Set a support ticket's status." },
  { name: "crm_update_webhook_contact", title: "Edit a webhook contact", group: "automation_lists", level: "edit", summary: "Change a webhook contact's name or number, or switch it on or off." },
  { name: "automation_stop_drip_enrollment", title: "Stop a drip enrollment", group: "automation_lists", level: "edit", summary: "Stop the drip sequence for one enrollment." },
  { name: "crm_delete_webhook_contact", title: "Delete a webhook contact", group: "automation_lists", level: "delete", summary: "Remove a webhook contact." },
  { name: "automation_reset_invite_counts", title: "Reset a group's invite counts", group: "automation_lists", level: "delete", summary: "Delete one group's invite counts." },
  { name: "analytics_get_api_send_limit", title: "API send limit", group: "logs", level: "read", summary: "REST API and automation messages sent in the current window against the limit (whatsapp_api_settings), and whether it is hit." },
  { name: "analytics_get_campaign_send_limit", title: "Campaign send limit", group: "logs", level: "read", summary: "Campaign messages sent in the current window against the limit (whatsapp_settings), and whether it is hit." },
  { name: "analytics_list_auto_replies", title: "Automation replies", group: "logs", level: "read", summary: "Automatic replies sent (AI, FAQ, commands, flows, moderation...), newest first." },
  { name: "wa_check_for_update", title: "Check for updates", group: "settings", level: "read", summary: "Whether a newer Nova Relay is out on GitHub, and the command to update." },
  { name: "wa_get_branding", title: "Get branding", group: "settings", level: "read", summary: "Business name, support email, logo and colours from the Settings page." },
  { name: "analytics_list_sent_messages", title: "Sent messages log", group: "logs", level: "read", summary: "Every message the number sent, from any source, newest first." },
  { name: "analytics_list_queue", title: "Queued sends", group: "logs", level: "read", summary: "Messages queued by the API, MCP or the assistant, with status and send time." },
  { name: "analytics_list_sending_log", title: "Campaign sending log", group: "logs", level: "read", summary: "One row per campaign message (pending, sent, delivered, read, failed), newest first, with the campaign name and contact." },
  { name: "analytics_list_ai_interactions", title: "AI call log", group: "logs", level: "read", summary: "Every AI request the app made, newest first: feature, model, status, tokens, cost, latency, input and answer." },
  { name: "analytics_get_ai_costs", title: "AI cost summary", group: "logs", level: "read", summary: "AI cost in USD and tokens: today, last 7 and 30 days, all time; by feature; top 15 contacts; each of the last 14 days." },
  { name: "analytics_list_mcp_calls", title: "MCP audit log", group: "logs", level: "read", summary: "MCP tool calls, newest first: server, tool, outcome, latency, caller kind, OAuth client and argument names and sizes (never the values)." },
  { name: "analytics_get_ai_status", title: "AI status", group: "logs", level: "read", summary: "Whether AI is set up, the main and fast models and their connections, per-feature overrides and each key's last 4 characters." },
  { name: "wa_get_sending_settings", title: "Get sending settings", group: "settings", level: "read", summary: "Send limits: campaigns (message_count per time_frame_minutes, then a random break) and API/automation sends (the same plus a random cooldown in seconds between messages)." },
  { name: "wa_get_log_groups", title: "Get log groups", group: "settings", level: "read", summary: "The WhatsApp groups that get a notice when a campaign message fails (campaign_logs) or an API or group send fails (api_logs)." },
  { name: "wa_update_sending_settings", title: "Update sending settings", group: "settings", level: "edit", summary: "Change campaign and/or API send limits, breaks and cooldowns." },
  { name: "wa_set_log_groups", title: "Set log groups", group: "settings", level: "edit", summary: "Set the campaign and/or API log groups (group ids like 1203…@g.us, see wa_list_chats)." },
  { name: "wa_get_state", title: "Get connection state", group: "connection", level: "read", summary: "The WhatsApp Web connection state, such as CONNECTED." },
  { name: "wa_get_connection_info", title: "Get connection info", group: "connection", level: "read", summary: "The account (number, name, platform) and state, plus the saved connection row: whether it should be connected (desired), status and the last error (status_detail)." },
  { name: "wa_get_wweb_version", title: "Get WhatsApp Web version", group: "connection", level: "read", summary: "The WhatsApp Web version running now." },
  { name: "wa_set_presence", title: "Set presence", group: "connection", level: "edit", summary: "Show the account as online (available) or offline." },
  { name: "wa_set_status", title: "Set About text", group: "connection", level: "edit", summary: "Change the account's About text." },
  { name: "wa_set_display_name", title: "Set display name", group: "connection", level: "edit", summary: "Change the account's display name." },
  { name: "wa_connect", title: "Connect WhatsApp", group: "connection", level: "edit", summary: "Start the WhatsApp session." },
  { name: "wa_disconnect", title: "Disconnect WhatsApp", group: "connection", level: "edit", summary: "Log the WhatsApp session out." },
];

/** Old names kept callable but never listed; permission, level and limits follow the target. */
export const TOOL_ALIASES: Readonly<Record<string, string>> = {
  wa_list_inbox_messages: "wa_list_outbox",
  wa_set_campaign_status: "crm_set_campaign_status",
  analytics_whatsapp_inbox_limit: "analytics_get_api_send_limit",
  analytics_whatsapp_limit: "analytics_get_campaign_send_limit",
  analytics_auto_reply_logs: "analytics_list_auto_replies",
  analytics_whatsapp_logs_config: "wa_get_log_groups",
  crm_list_whatsapp_audiences: "crm_list_audiences",
  crm_add_whatsapp_contacts: "crm_add_audience_contacts",
  automation_upsert_flow: "automation_save_flow",
};

const BY_NAME = new Map(CATALOGUE.map((t) => [t.name, t]));

/** Catalogue names, catalogue order. */
export const TOOL_NAMES: readonly string[] = CATALOGUE.map((t) => t.name);

/** An alias resolves to its target's entry. */
export function toolInfo(name: string): CatalogueTool | undefined {
  return BY_NAME.get(name) ?? BY_NAME.get(TOOL_ALIASES[name] ?? "");
}

/** The name permission and limits are checked under: alias -> target, else the name. */
export function permissionName(name: string): string {
  return TOOL_ALIASES[name] ?? name;
}

export function levelOf(name: string): McpLevel | undefined {
  return toolInfo(name)?.level;
}

export function toolsInGroup(group: McpGroup): CatalogueTool[] {
  return CATALOGUE.filter((t) => t.group === group);
}

export function everyTool(): string[] {
  return [...TOOL_NAMES];
}

/** Every read-level tool: what a first connection starts with. */
export function readTools(): string[] {
  return CATALOGUE.filter((t) => t.level === "read").map((t) => t.name);
}

/** Known catalogue names only, once each, in catalogue order. Aliases and anything else are dropped. */
export function normalizeTools(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const wanted = new Set(input.filter((v): v is string => typeof v === "string"));
  return TOOL_NAMES.filter((n) => wanted.has(n));
}

/** "33 of 174 tools · read, create", or "No tools". */
export function summariseTools(tools: readonly string[]): string {
  const picked = normalizeTools(tools);
  if (picked.length === 0) return "No tools";
  const levels = LEVELS.filter((l) => picked.some((n) => BY_NAME.get(n)?.level === l));
  return `${picked.length} of ${TOOL_NAMES.length} tools · ${levels.join(", ")}`;
}
