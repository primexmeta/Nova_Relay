// The whole database, written once. lib/db/ddl.ts turns it into CREATE statements for SQLite (the default, a file
// under DATA_DIR) or Postgres (when DATABASE_URL is set), and lib/db/query.ts uses the column types to convert values
// (booleans, JSON, timestamps) the same way on both.
//
// House rules, checked by lib/db/schema.test.ts: every table has a description, every foreign key has an index.
// There is no row-level security: only this server opens the database, and every request reaching it is checked
// first (the owner's session for the dashboard, the API key for /v1 and /mcp).

export type ColType =
    | "uuid" //       text in SQLite, uuid in Postgres; generated on insert when it is the primary key
    | "text"
    | "int"
    | "bigint"
    | "real"
    | "bool" //       0/1 in SQLite
    | "json" //       JSON text in SQLite, jsonb in Postgres
    | "ts" //         ISO-8601 text (UTC, "…Z") in SQLite, timestamptz in Postgres; 'infinity' allowed
    | "text[]" //     JSON array text in SQLite, text[] in Postgres
    | "identity" //   auto-numbered bigint primary key

export type Column = {
    type: ColType
    pk?: boolean
    notNull?: boolean
    unique?: boolean
    /** a constant, or "now" (current time) / "uuid" (new id) / "hex" (random 32-character key), filled in on insert */
    default?: string | number | boolean | null | object | unknown[]
    references?: { table: string; column: string; onDelete?: "cascade" | "set null" }
    /** allowed values (an enum or a check constraint) */
    oneOf?: readonly (string | number)[]
    /** a numeric range check */
    between?: [number, number]
}

export type Index = { name: string; columns: string[]; where?: string; unique?: boolean }

export type Table = {
    name: string
    comment: string
    columns: Record<string, Column>
    primaryKey?: string[]
    uniques?: string[][]
    indexes?: Index[]
    /** rows inserted when the table is created (singletons) */
    seed?: Record<string, unknown>[]
    /** Postgres only: row-level security on, with one policy for the server's own role (SQLite has no RLS) */
    rls?: "server_only"
}

const now = { type: "ts", default: "now" } as const
const nowNN = { type: "ts", notNull: true, default: "now" } as const
const id = { type: "uuid", pk: true, default: "uuid" } as const
const PLATFORM = ["whatsapp"] as const

export const TABLES: Table[] = [
    // ── owner and settings ──────────────────────────────────────────────────────────────────────────────────────────
    {
        name: "app_owner",
        comment: "The one person who runs this install: their login email, password hash and display name. Created on first start from the sign-up screen.",
        columns: {
            id,
            email: { type: "text", notNull: true, unique: true },
            password_hash: { type: "text", notNull: true },
            full_name: { type: "text", notNull: true, default: "" },
            /** when the owner finished or skipped the first-run welcome flow (/welcome); null until then */
            onboarded_at: { type: "ts" },
            /** two-step sign-in (lib/auth/two-factor.ts): the authenticator secret, sealed with the app secret; null = off */
            totp_secret: { type: "text" },
            /** a secret shown during setup and not yet confirmed with a code */
            totp_pending: { type: "text" },
            totp_enabled_at: { type: "ts" },
            /** the last time step used to sign in, so a code works only once */
            totp_last_step: { type: "int" },
            /** JSON array of SHA-256 hashes of the unused recovery codes */
            totp_recovery: { type: "text" },
            created_at: nowNN,
            updated_at: nowNN,
        },
    },
    {
        name: "owner_sessions",
        comment: "The owner's signed-in browsers. The session cookie names one row; signing out deletes it, and a password change deletes every other one, so a copied cookie stops working.",
        rls: "server_only",
        columns: {
            /** random, carried in the signed cookie */
            id: { type: "text", pk: true },
            owner_id: { type: "uuid", notNull: true, references: { table: "app_owner", column: "id", onDelete: "cascade" } },
            user_agent: { type: "text" },
            expires_at: { type: "ts", notNull: true },
            created_at: nowNN,
        },
        indexes: [{ name: "owner_sessions_owner_idx", columns: ["owner_id"] }],
    },
    {
        name: "system_settings",
        comment: "Always one row: dashboard branding (name, logo, colours) and the outgoing webhook used by the webhook automation.",
        columns: {
            id,
            company_name: { type: "text", notNull: true, default: "Nova Relay" },
            tagline: { type: "text" },
            support_email: { type: "text" },
            logo_url: { type: "text" },
            favicon_url: { type: "text" },
            primary_color: { type: "text", default: "#128C7E" },
            secondary_color: { type: "text", default: "#25D366" },
            accent_color: { type: "text", default: "#25D366" },
            webhook_url: { type: "text" },
            webhook_password: { type: "text" },
            created_at: now,
            updated_at: now,
        },
        seed: [{}],
    },
    {
        name: "settings",
        comment: "Free-form key/value settings (one row per key) for values that do not deserve their own column.",
        columns: { id, key: { type: "text", notNull: true, unique: true }, value: { type: "text" }, created_at: now, updated_at: now },
    },

    // ── WhatsApp connection and sending limits ─────────────────────────────────────────────────────────────────────
    {
        name: "whatsapp_connections",
        comment: "Always one row: the state of the QR-linked WhatsApp Web session (QR shown, ready, error...) and the number it is logged in as. Written by the server, read by the dashboard to show the connect/reconnect screen.",
        columns: {
            id: { type: "int", pk: true, default: 1, between: [1, 1] },
            auth_client_id: { type: "text", notNull: true, unique: true, default: "wa-automation-bot" },
            phone_number: { type: "text" },
            status: { type: "text", notNull: true, default: "off", oneOf: ["off", "initializing", "qr", "authenticated", "ready", "error"] },
            status_detail: { type: "text" },
            desired: { type: "bool", notNull: true, default: true },
            last_ready_at: { type: "ts" },
            created_at: nowNN,
            updated_at: nowNN,
        },
        seed: [{ id: 1 }],
    },
    {
        name: "whatsapp_settings",
        comment: "Always one row: campaign rate limit (messages per time frame) and the random break taken when it is hit.",
        columns: {
            id,
            message_count: { type: "int", notNull: true, default: 100 },
            time_frame_minutes: { type: "int", notNull: true, default: 60 },
            break_min_minutes: { type: "int", notNull: true, default: 5 },
            break_max_minutes: { type: "int", notNull: true, default: 15 },
            api_logs: { type: "text" },
            campaign_logs: { type: "text" },
            created_at: now,
            updated_at: now,
        },
        seed: [{}],
    },
    {
        name: "credentials",
        comment: "Saved credentials for outside services (like n8n's): one row per account, its secret fields encrypted with the app secret and never sent to the browser.",
        columns: {
            id,
            /** the provider, e.g. "anthropic", "openai", "ollama" (lib/ai/providers.ts) */
            type: { type: "text", notNull: true, oneOf: ["anthropic", "openai", "gemini", "openrouter", "groq", "mistral", "deepseek", "xai", "ollama", "openai_compatible"] },
            name: { type: "text", notNull: true },
            /** JSON of the secret fields, AES-256-GCM sealed (lib/secret-box.ts) */
            data_enc: { type: "text", notNull: true },
            /** safe to show: the key's last 4 characters, or the server address */
            hint: { type: "text" },
            created_at: nowNN,
            updated_at: nowNN,
        },
        indexes: [{ name: "credentials_type_idx", columns: ["type", "created_at desc"] }],
    },
    {
        name: "ai_model_choices",
        comment: "Which saved AI connection and model each role (main, fast) or AI feature uses. A feature with no row uses its role's choice.",
        columns: {
            id,
            /** "main", "fast", or a feature key such as "ai_reply" or "lead_capture" (lib/ai/features.ts) */
            slot: { type: "text", notNull: true, unique: true },
            credential_id: { type: "uuid", references: { table: "credentials", column: "id", onDelete: "set null" } },
            model: { type: "text" },
            created_at: now,
            updated_at: now,
        },
        indexes: [{ name: "ai_model_choices_credential_idx", columns: ["credential_id"] }],
    },
    {
        name: "whatsapp_api_settings",
        comment: "Always one row: the public REST API key plus the rate limit, per-message cooldown and break for messages sent through the API and automations.",
        columns: {
            id,
            message_count: { type: "int", notNull: true, default: 100 },
            time_frame_minutes: { type: "int", notNull: true, default: 60 },
            break_min_minutes: { type: "int", notNull: true, default: 30 },
            break_max_minutes: { type: "int", notNull: true, default: 60 },
            cooldown_min_seconds: { type: "int", notNull: true, default: 2 },
            cooldown_max_seconds: { type: "int", notNull: true, default: 5 },
            phone_secret: { type: "text", notNull: true, default: "hex" },
            phone_number: { type: "text" },
            created_at: now,
            updated_at: now,
        },
        seed: [{}],
    },

    // ── audiences, contacts, templates, campaigns ──────────────────────────────────────────────────────────────────
    {
        name: "whatsapp_audiences",
        comment: "A named list campaigns are sent to: either phone contacts (whatsapp_audience_contacts) or WhatsApp groups.",
        columns: {
            id, name: { type: "text", notNull: true }, description: { type: "text" }, is_group: { type: "bool", default: false },
            // the "General" audience every install has: everyone on this WhatsApp, filled by server/data/src/audiences/general.ts
            is_default: { type: "bool", notNull: true, default: false },
            created_at: nowNN,
        },
        indexes: [{ name: "whatsapp_audiences_created_idx", columns: ["created_at desc"] }],
    },
    {
        name: "whatsapp_audience_contacts",
        comment: "A campaign recipient: one phone number in an audience, imported from CSV, added by hand or through the API.",
        columns: {
            id,
            audience_id: { type: "uuid", references: { table: "whatsapp_audiences", column: "id", onDelete: "cascade" } },
            // unique per audience: the same number may be in several audiences
            phone_number: { type: "text", notNull: true },
            name: { type: "text" },
            company_name: { type: "text" },
            status: { type: "text", default: "new" },
            subscription_status: { type: "text", notNull: true, default: "subscribed" },
            source: { type: "text" },
            custom_fields: { type: "json" },
            created_at: nowNN,
        },
        indexes: [
            { name: "whatsapp_audience_contacts_audience_idx", columns: ["audience_id", "created_at desc"] },
            { name: "whatsapp_audience_contacts_audience_phone_key", columns: ["audience_id", "phone_number"], unique: true },
            { name: "whatsapp_audience_contacts_phone_idx", columns: ["phone_number"] },
            { name: "whatsapp_audience_contacts_unsub_idx", columns: ["phone_number"], where: "subscription_status = 'unsubscribed'" },
        ],
    },
    {
        name: "whatsapp_contacts",
        comment: "A saved WhatsApp contact on the Contacts page, with a per-contact switch for AI auto-replies.",
        columns: {
            id,
            audience_id: { type: "uuid", notNull: true, references: { table: "whatsapp_audiences", column: "id", onDelete: "cascade" } },
            phone_number: { type: "text", notNull: true },
            name: { type: "text" },
            ai_auto_reply: { type: "bool", notNull: true, default: false },
            custom_fields: { type: "json" },
            created_at: nowNN,
            updated_at: nowNN,
        },
        uniques: [["audience_id", "phone_number"]],
        indexes: [{ name: "whatsapp_contacts_phone_idx", columns: ["phone_number"] }],
    },
    {
        name: "whatsapp_groups",
        comment: "A WhatsApp group (by its WhatsApp id) picked into a group audience; group campaigns post into each one.",
        columns: {
            id: { type: "identity", pk: true },
            audience_id: { type: "uuid", notNull: true, references: { table: "whatsapp_audiences", column: "id", onDelete: "cascade" } },
            group_id: { type: "text", notNull: true },
            group_name: { type: "text" },
            created_at: nowNN,
        },
        uniques: [["audience_id", "group_id"]],
    },
    {
        name: "whatsapp_templates",
        comment: "A reusable campaign message: body text with {{placeholders}} and an optional media attachment URL, or a poll, event, location or contact card (message_type + payload; the body is then sent first, as its own message).",
        columns: {
            id,
            name: { type: "text", notNull: true },
            description: { type: "text" },
            message_body: { type: "text" },
            status: { type: "text", default: "draft" },
            media_url: { type: "text" },
            message_type: { type: "text", notNull: true, default: "text" },
            payload: { type: "json" },
            created_at: nowNN,
            updated_at: nowNN,
        },
        indexes: [{ name: "whatsapp_templates_created_idx", columns: ["created_at desc"] }],
    },
    {
        name: "whatsapp_campaigns",
        comment: "A bulk send of one template to one audience. The scheduler works through its sending log, oldest active first.",
        columns: {
            id,
            name: { type: "text", notNull: true },
            status: { type: "text", notNull: true, default: "inactive", oneOf: ["active", "inactive", "completed", "paused", "scheduled"] },
            audience_id: { type: "uuid", references: { table: "whatsapp_audiences", column: "id", onDelete: "set null" } },
            template_id: { type: "uuid", references: { table: "whatsapp_templates", column: "id", onDelete: "set null" } },
            delay_min_minutes: { type: "int", notNull: true, default: 1 },
            delay_max_minutes: { type: "int", notNull: true, default: 5 },
            sent_at: { type: "ts" },
            created_at: nowNN,
            updated_at: nowNN,
        },
        indexes: [
            { name: "whatsapp_campaigns_audience_idx", columns: ["audience_id"] },
            { name: "whatsapp_campaigns_template_idx", columns: ["template_id"] },
            { name: "whatsapp_campaigns_status_created_idx", columns: ["status", "created_at"] },
            { name: "whatsapp_campaigns_created_idx", columns: ["created_at desc"] },
        ],
    },
    {
        name: "whatsapp_sending_log",
        comment: "One campaign message to one contact: pending until the scheduler sends it, then sent/delivered/read or failed. Also the source of the campaign stats and the WhatsApp logs page.",
        columns: {
            id,
            campaign_id: { type: "uuid", notNull: true, references: { table: "whatsapp_campaigns", column: "id", onDelete: "cascade" } },
            contact_id: { type: "uuid", notNull: true, references: { table: "whatsapp_audience_contacts", column: "id", onDelete: "cascade" } },
            status: { type: "text", notNull: true, default: "pending" },
            message_id: { type: "text" },
            error_message: { type: "text" },
            sent_at: { type: "ts" },
            delivered_at: { type: "ts" },
            read_at: { type: "ts" },
            created_at: nowNN,
            updated_at: nowNN,
        },
        indexes: [
            { name: "whatsapp_sending_log_campaign_status_idx", columns: ["campaign_id", "status"] },
            { name: "whatsapp_sending_log_contact_idx", columns: ["contact_id"] },
            { name: "whatsapp_sending_log_pending_idx", columns: ["campaign_id", "created_at"], where: "status = 'pending'" },
            { name: "whatsapp_sending_log_sent_idx", columns: ["updated_at desc"], where: "status = 'sent'" },
            { name: "whatsapp_sending_log_created_idx", columns: ["created_at desc"] },
        ],
    },
    {
        name: "whatsapp_group_sending_log",
        comment: "One group campaign message to one WhatsApp group: pending until the scheduler posts it, then sent or failed. Rows are created automatically when a campaign is created for a group audience.",
        columns: {
            id: { type: "identity", pk: true },
            campaign_id: { type: "uuid", notNull: true, references: { table: "whatsapp_campaigns", column: "id", onDelete: "cascade" } },
            group_id: { type: "bigint", notNull: true, references: { table: "whatsapp_groups", column: "id", onDelete: "cascade" } },
            status: { type: "text", notNull: true, default: "pending", oneOf: ["pending", "sent", "failed", "delivered"] },
            message_id: { type: "text" },
            created_at: nowNN,
            updated_at: nowNN,
        },
        indexes: [
            { name: "whatsapp_group_sending_log_campaign_idx", columns: ["campaign_id", "status"] },
            { name: "whatsapp_group_sending_log_group_idx", columns: ["group_id"] },
            { name: "whatsapp_group_sending_log_pending_idx", columns: ["campaign_id", "created_at"], where: "status = 'pending'" },
        ],
    },
    {
        name: "campaign_poll_votes",
        comment: "Answers to a poll sent by a campaign: one row per voter and poll message (a voter who changes their vote updates it; an empty options list means they took it back).",
        columns: {
            id,
            campaign_id: { type: "uuid", notNull: true, references: { table: "whatsapp_campaigns", column: "id", onDelete: "cascade" } },
            message_id: { type: "text", notNull: true },
            chat_id: { type: "text", notNull: true },
            voter: { type: "text", notNull: true },
            options: { type: "json" },
            updated_at: nowNN,
        },
        uniques: [["message_id", "voter"]],
        indexes: [{ name: "campaign_poll_votes_campaign_idx", columns: ["campaign_id"] }],
    },

    // ── outbox / message history, live inbox, summaries ────────────────────────────────────────────────────────────
    {
        name: "whatsapp_inbox_messages",
        comment: "Message history used by the API and automations: queued outgoing API sends (pending, released at execution_time with the configured cooldown) and every inbound/outbound message the automations reason over.",
        columns: {
            id,
            to_number: { type: "text", notNull: true },
            message_body: { type: "text" },
            media_url: { type: "text" },
            timestamp: nowNN,
            status: { type: "text" },
            raw_data: { type: "json" },
            // WhatsApp's message id, copied out of raw_data so it can be indexed on both databases
            wa_message_id: { type: "text" },
            execution_time: { type: "ts" },
            auto_replied_at: { type: "ts" },
            is_opted_out: { type: "bool", default: false },
            created_at: nowNN,
            updated_at: nowNN,
        },
        indexes: [
            { name: "whatsapp_inbox_messages_timestamp_idx", columns: ["timestamp desc"] },
            { name: "whatsapp_inbox_messages_to_number_idx", columns: ["to_number", "timestamp desc"] },
            { name: "whatsapp_inbox_messages_created_idx", columns: ["created_at desc"] },
            { name: "whatsapp_inbox_messages_pending_idx", columns: ["execution_time"], where: "status = 'pending'" },
            { name: "whatsapp_inbox_messages_exec_idx", columns: ["execution_time desc"], where: "execution_time is not null" },
            { name: "whatsapp_inbox_messages_sent_idx", columns: ["updated_at desc"], where: "status = 'sent'" },
            { name: "whatsapp_inbox_messages_wa_id_idx", columns: ["wa_message_id"] },
        ],
    },
    {
        name: "wa_conversations",
        comment: "Live inbox: one row per WhatsApp chat, carrying what the chat list needs (last message, unread count, labels, blocked) so the list never scans messages.",
        columns: {
            id,
            channel: { type: "text", notNull: true, default: "web", oneOf: ["web"] },
            chat_id: { type: "text", notNull: true },
            phone: { type: "text" },
            name: { type: "text" },
            push_name: { type: "text" },
            custom_name: { type: "text" },
            last_message_text: { type: "text" },
            last_message_at: { type: "ts" },
            last_message_direction: { type: "text", oneOf: ["in", "out"] },
            unread_count: { type: "int", notNull: true, default: 0 },
            status: { type: "text", notNull: true, default: "open", oneOf: ["open", "closed"] },
            labels: { type: "text[]", notNull: true, default: [] },
            blocked: { type: "bool", notNull: true, default: false },
            avatar_url: { type: "text" },
            avatar_source: { type: "text" },
            avatar_checked_at: { type: "ts" },
            about: { type: "text" },
            about_set_at: { type: "ts" },
            is_business: { type: "bool", notNull: true, default: false },
            business_profile: { type: "json" },
            pinned: { type: "bool", notNull: true, default: false },
            archived: { type: "bool", notNull: true, default: false },
            muted_until: { type: "ts" },
            is_group: { type: "bool", notNull: true, default: false },
            participants_count: { type: "int" },
            group_description: { type: "text" },
            is_self: { type: "bool", notNull: true, default: false },
            favorite: { type: "bool", notNull: true, default: false },
            last_message_status: { type: "text" },
            last_message_sender: { type: "text" },
            created_at: nowNN,
            updated_at: nowNN,
        },
        uniques: [["channel", "chat_id"]],
        indexes: [
            { name: "wa_conversations_last_idx", columns: ["last_message_at desc"] },
            { name: "wa_conversations_group_idx", columns: ["last_message_at desc"], where: "is_group" },
            { name: "wa_conversations_avatar_checked_idx", columns: ["avatar_checked_at"] },
            { name: "wa_conversations_phone_idx", columns: ["phone"] },
        ],
    },
    {
        name: "wa_messages",
        comment: "Live inbox: one row per chat message (in or out). Media lives in the files folder (DATA_DIR/files); the row keeps only its URL.",
        columns: {
            id,
            conversation_id: { type: "uuid", notNull: true, references: { table: "wa_conversations", column: "id", onDelete: "cascade" } },
            channel: { type: "text", notNull: true, default: "web", oneOf: ["web"] },
            chat_id: { type: "text", notNull: true },
            direction: { type: "text", notNull: true, oneOf: ["in", "out"] },
            type: { type: "text", notNull: true, default: "text" },
            body: { type: "text" },
            media_url: { type: "text" },
            media_mime: { type: "text" },
            status: { type: "text", notNull: true, default: "sent" },
            wa_message_id: { type: "text", unique: true },
            client_ref: { type: "text" },
            sender_name: { type: "text" },
            sender_id: { type: "text" },
            error: { type: "text" },
            media_name: { type: "text" },
            media_size: { type: "bigint" },
            is_voice: { type: "bool", notNull: true, default: false },
            quoted_wa_id: { type: "text" },
            quoted_body: { type: "text" },
            quoted_type: { type: "text" },
            quoted_from_me: { type: "bool" },
            reactions: { type: "json", notNull: true, default: {} },
            edited_at: { type: "ts" },
            starred: { type: "bool", notNull: true, default: false },
            deleted_at: { type: "ts" },
            created_at: nowNN,
        },
        indexes: [
            { name: "wa_messages_conv_created_idx", columns: ["conversation_id", "created_at desc"] },
            { name: "wa_messages_client_ref_idx", columns: ["client_ref"], where: "client_ref is not null" },
            { name: "wa_messages_starred_idx", columns: ["conversation_id", "created_at desc"], where: "starred" },
            { name: "wa_messages_media_idx", columns: ["conversation_id", "type", "created_at desc"], where: "media_url is not null" },
            { name: "wa_messages_sender_idx", columns: ["sender_id"], where: "sender_id is not null" },
        ],
    },
    {
        name: "whatsapp_conversation_summaries",
        comment: "A rolling AI summary of one contact's conversation, fed to the AI reply prompt instead of the full history.",
        columns: {
            id,
            contact_number: { type: "text", notNull: true, unique: true },
            summary: { type: "text", notNull: true, default: "" },
            message_count: { type: "int", notNull: true, default: 0 },
            last_summarized_at: nowNN,
            created_at: nowNN,
            updated_at: nowNN,
        },
    },

    // ── automations ────────────────────────────────────────────────────────────────────────────────────────────────
    {
        name: "automations",
        comment: "One row per automation card (faq, drip, giveaway, moderation...): whether it is switched on and its settings.",
        columns: {
            key: { type: "text", pk: true },
            platform: { type: "text", notNull: true, default: "whatsapp", oneOf: PLATFORM },
            enabled: { type: "bool", notNull: true, default: false },
            channel: { type: "text", notNull: true, default: "web", oneOf: ["web"] },
            config: { type: "json", notNull: true, default: {} },
            created_at: now,
            updated_at: now,
        },
    },
    {
        name: "automation_state",
        comment: "Working memory an automation keeps between messages (counters, last-run markers, per-chat state), by key.",
        columns: {
            automation_key: { type: "text", notNull: true, references: { table: "automations", column: "key", onDelete: "cascade" } },
            state_key: { type: "text", notNull: true },
            data: { type: "json", notNull: true, default: {} },
            updated_at: now,
        },
        primaryKey: ["automation_key", "state_key"],
    },
    {
        name: "ai_chat_settings",
        comment: "Per chat (by phone number): bot replies turned off by the owner, or paused for a while because a person replied.",
        columns: {
            id,
            // digits only, e.g. 919800000001
            phone: { type: "text", notNull: true, unique: true },
            ai_off: { type: "bool", notNull: true, default: false },
            paused_until: { type: "ts" },
            pause_reason: { type: "text" },
            updated_at: nowNN,
        },
    },
    {
        name: "automation_submissions",
        comment: "Something a contact handed in through an automation (giveaway entry, form answers...), shown on its card.",
        columns: {
            id,
            automation_key: { type: "text", notNull: true, references: { table: "automations", column: "key", onDelete: "cascade" } },
            ref: { type: "text", notNull: true },
            source: { type: "text", notNull: true },
            chat_id: { type: "text", notNull: true },
            contact_id: { type: "text", notNull: true },
            contact_name: { type: "text" },
            data: { type: "json", notNull: true, default: {} },
            created_at: now,
        },
        uniques: [["automation_key", "ref"]],
        indexes: [{ name: "automation_submissions_key_created_idx", columns: ["automation_key", "created_at desc"] }],
    },
    {
        name: "automation_settings",
        comment: "Master switches for automatic replies: AI replies on/off, conditional flows on/off and the AI reply delay.",
        columns: {
            id,
            platform: { type: "text", notNull: true, default: "whatsapp", unique: true, oneOf: PLATFORM },
            ai_enabled: { type: "bool", notNull: true, default: false },
            conditional_enabled: { type: "bool", notNull: true, default: false },
            ai_reply_delay_seconds: { type: "int", notNull: true, default: 30 },
            created_at: now,
            updated_at: now,
        },
        seed: [{}],
    },
    {
        name: "ai_prompt_config",
        comment: "How the prompt-based AI replies: business prompt, allowed and restricted topics, tone, length and fallback.",
        columns: {
            id,
            platform: { type: "text", notNull: true, default: "whatsapp", unique: true, oneOf: PLATFORM },
            general_prompt: { type: "text", notNull: true, default: "" },
            allowed_topics: { type: "json", notNull: true, default: [] },
            restricted_topics: { type: "json", notNull: true, default: [] },
            fallback_message: { type: "text", notNull: true, default: "Sorry, I can only help with our services." },
            fallback_mode: { type: "text", notNull: true, default: "reply", oneOf: ["reply", "silent"] },
            tone: { type: "text", notNull: true, default: "friendly", oneOf: ["friendly", "professional", "salesy", "formal"] },
            response_length: { type: "text", notNull: true, default: "medium", oneOf: ["short", "medium", "detailed"] },
            formatting_rules: { type: "json", notNull: true, default: {} },
            created_at: now,
            updated_at: now,
        },
        seed: [{}],
    },
    {
        name: "conditional_flows",
        comment: "A keyword-triggered conversation flow: trigger words and the question/answer steps that follow.",
        columns: {
            id,
            platform: { type: "text", notNull: true, default: "whatsapp", oneOf: PLATFORM },
            name: { type: "text", notNull: true },
            description: { type: "text" },
            is_active: { type: "bool", notNull: true, default: true },
            trigger_keywords: { type: "json", notNull: true, default: [] },
            steps: { type: "json", notNull: true, default: [] },
            created_at: now,
            updated_at: now,
        },
    },
    {
        name: "conditional_flow_sessions",
        comment: "Where one contact currently is inside a conditional flow (one active session per contact).",
        columns: {
            id,
            platform: { type: "text", notNull: true, default: "whatsapp", oneOf: PLATFORM },
            contact_number: { type: "text", notNull: true },
            flow_id: { type: "uuid", references: { table: "conditional_flows", column: "id", onDelete: "cascade" } },
            current_step_id: { type: "text", notNull: true },
            is_active: { type: "bool", notNull: true, default: true },
            started_at: now,
            last_activity: now,
        },
        uniques: [["platform", "contact_number"]],
        indexes: [{ name: "conditional_flow_sessions_flow_idx", columns: ["flow_id"] }],
    },
    {
        name: "auto_reply_log",
        comment: "Every automatic reply sent (AI, FAQ, command, flow step...): what triggered it and what was answered.",
        columns: {
            id,
            platform: { type: "text", notNull: true, oneOf: PLATFORM },
            contact_identifier: { type: "text", notNull: true },
            reply_type: { type: "text", notNull: true },
            trigger_text: { type: "text" },
            reply_text: { type: "text" },
            flow_id: { type: "uuid", references: { table: "conditional_flows", column: "id", onDelete: "set null" } },
            flow_step_id: { type: "text" },
            sent_at: now,
            created_at: now,
        },
        indexes: [
            { name: "auto_reply_log_contact_idx", columns: ["contact_identifier", "sent_at desc"] },
            { name: "auto_reply_log_flow_idx", columns: ["flow_id"] },
            { name: "auto_reply_log_created_idx", columns: ["created_at desc"] },
        ],
    },
    {
        name: "opted_out_contacts",
        comment: "Contacts who asked not to be messaged (STOP); automations and campaigns skip them.",
        columns: {
            id,
            platform: { type: "text", notNull: true, oneOf: PLATFORM },
            contact_identifier: { type: "text", notNull: true },
            opted_out_at: now,
            created_at: now,
        },
        uniques: [["platform", "contact_identifier"]],
    },
    {
        name: "webhook_contact",
        comment: "A number whose incoming WhatsApp messages are forwarded to the external webhook (webhook automation).",
        columns: {
            id: { type: "identity", pk: true },
            username: { type: "text", notNull: true },
            contact_number: { type: "text", notNull: true, unique: true },
            is_active: { type: "bool", notNull: true, default: true },
            created_at: now,
        },
    },
    {
        name: "wa_leads",
        comment: "A lead found by the lead-capture automation in a WhatsApp chat, one per chat.",
        columns: {
            id,
            chat_id: { type: "text", notNull: true, unique: true },
            contact_name: { type: "text" },
            name: { type: "text" },
            email: { type: "text" },
            company: { type: "text" },
            need: { type: "text" },
            status: { type: "text", notNull: true, default: "new", oneOf: ["new", "qualified", "contacted", "won", "lost"] },
            last_excerpt: { type: "text" },
            followup_sent_at: { type: "ts" },
            created_at: now,
            updated_at: now,
        },
        indexes: [
            { name: "wa_leads_created_idx", columns: ["created_at desc"] },
            { name: "wa_leads_status_idx", columns: ["status"] },
        ],
    },
    {
        name: "wa_conversation_tags",
        comment: "Sentiment and intent the conversation-tags automation gave a chat, one row per chat.",
        columns: {
            id,
            chat_id: { type: "text", notNull: true, unique: true },
            contact_name: { type: "text" },
            sentiment: { type: "text", oneOf: ["positive", "neutral", "negative"] },
            intent: { type: "text", oneOf: ["sales", "support", "complaint", "other"] },
            last_message: { type: "text" },
            message_count: { type: "int", notNull: true, default: 0 },
            created_at: now,
            updated_at: now,
        },
        indexes: [{ name: "wa_conversation_tags_updated_idx", columns: ["updated_at desc"] }],
    },
    {
        name: "wa_booking_requests",
        comment: "An appointment request the booking-requests automation picked out of a chat, waiting to be confirmed.",
        columns: {
            id,
            chat_id: { type: "text", notNull: true },
            contact_name: { type: "text" },
            name: { type: "text" },
            preferred_date: { type: "text" },
            preferred_time: { type: "text" },
            reason: { type: "text" },
            status: { type: "text", notNull: true, default: "pending", oneOf: ["pending", "confirmed", "cancelled"] },
            created_at: now,
            updated_at: now,
        },
        indexes: [
            { name: "wa_booking_requests_created_idx", columns: ["created_at desc"] },
            { name: "wa_booking_requests_chat_idx", columns: ["chat_id"] },
            { name: "wa_booking_requests_pending_idx", columns: ["created_at"], where: "status = 'pending'" },
        ],
    },
    {
        name: "wa_support_tickets",
        comment: "A support ticket the support-tickets automation opened from a WhatsApp chat.",
        columns: {
            id,
            ref: { type: "text", notNull: true, unique: true },
            chat_id: { type: "text", notNull: true },
            contact_name: { type: "text" },
            issue_summary: { type: "text" },
            order_reference: { type: "text" },
            status: { type: "text", notNull: true, default: "open", oneOf: ["open", "in_progress", "resolved", "closed"] },
            created_at: now,
            updated_at: now,
        },
        indexes: [
            { name: "wa_support_tickets_created_idx", columns: ["created_at desc"] },
            { name: "wa_support_tickets_chat_idx", columns: ["chat_id"] },
            { name: "wa_support_tickets_status_idx", columns: ["status", "updated_at"] },
        ],
    },
    {
        name: "wa_feedback_requests",
        comment: "A rating request the feedback automation sent after a ticket closed, and the contact's answer.",
        columns: {
            id,
            chat_id: { type: "text", notNull: true },
            contact_name: { type: "text" },
            source_type: { type: "text", notNull: true, default: "ticket", oneOf: ["ticket"] },
            source_id: { type: "uuid", notNull: true },
            rating: { type: "int", between: [1, 5] },
            comment: { type: "text" },
            status: { type: "text", notNull: true, default: "pending", oneOf: ["pending", "responded", "skipped"] },
            created_at: now,
            responded_at: { type: "ts" },
        },
        uniques: [["source_type", "source_id"]],
        indexes: [
            { name: "wa_feedback_requests_created_idx", columns: ["created_at desc"] },
            { name: "wa_feedback_requests_pending_idx", columns: ["chat_id", "created_at desc"], where: "status = 'pending'" },
        ],
    },
    {
        name: "wa_drip_enrollments",
        comment: "A contact going through the drip sequence: which step is next and when it is due.",
        columns: {
            id,
            chat_id: { type: "text", notNull: true, unique: true },
            contact_name: { type: "text" },
            current_step: { type: "int", notNull: true, default: 0 },
            next_send_at: { type: "ts", notNull: true },
            status: { type: "text", notNull: true, default: "active", oneOf: ["active", "completed", "stopped"] },
            enrolled_at: now,
            updated_at: now,
        },
        indexes: [{ name: "wa_drip_enrollments_due_idx", columns: ["next_send_at"], where: "status = 'active'" }],
    },

    // ── audit logs ─────────────────────────────────────────────────────────────────────────────────────────────────
    {
        name: "ai_interaction_log",
        comment: "Every Claude request the app made: prompt, answer, tokens, cost and latency, by feature. Feeds the AI logs page.",
        columns: {
            id,
            platform: { type: "text", notNull: true, default: "whatsapp", oneOf: PLATFORM },
            feature: { type: "text" },
            contact_identifier: { type: "text", notNull: true },
            model: { type: "text", notNull: true },
            status: { type: "text", notNull: true, oneOf: ["success", "error"] },
            system_prompt: { type: "text" },
            user_input: { type: "text" },
            final_prompt: { type: "text" },
            request_messages: { type: "json", notNull: true, default: [] },
            response_text: { type: "text" },
            raw_response: { type: "json" },
            error_message: { type: "text" },
            latency_ms: { type: "int" },
            input_tokens: { type: "int" },
            output_tokens: { type: "int" },
            cost_usd: { type: "real" },
            created_at: nowNN,
        },
        indexes: [
            { name: "ai_interaction_log_created_idx", columns: ["created_at desc"] },
            { name: "ai_interaction_log_contact_idx", columns: ["contact_identifier", "created_at desc"] },
            { name: "ai_interaction_log_feature_idx", columns: ["feature", "created_at desc"] },
        ],
    },
    {
        name: "mcp_tool_log",
        comment: "Audit trail of every MCP tool call (the /mcp endpoint and the local stdio server): tool, outcome, timing, who called (caller kind, OAuth client) and argument names and sizes, never the text.",
        columns: {
            id,
            server: { type: "text", notNull: true },
            tool: { type: "text", notNull: true },
            status: { type: "text", notNull: true, oneOf: ["success", "error"] },
            arg_keys: { type: "text[]" },
            arg_sizes: { type: "json" }, //           { argument: characters }, never the value
            args_preview: { type: "text" }, //        legacy, no longer written
            caller_kind: { type: "text" }, //         owner | api_key | public_key | oauth
            client_id: { type: "text" }, //           OAuth client id, when the caller is one
            error_message: { type: "text" },
            latency_ms: { type: "int" },
            created_at: nowNN,
        },
        indexes: [
            { name: "mcp_tool_log_created_idx", columns: ["created_at desc"] },
            { name: "mcp_tool_log_server_idx", columns: ["server", "created_at desc"] },
            { name: "mcp_tool_log_tool_idx", columns: ["tool", "created_at desc"] },
            { name: "mcp_tool_log_client_idx", columns: ["client_id", "created_at desc"], where: "client_id is not null" },
        ],
    },

    {
        name: "mcp_settings",
        comment: "Always one row: the owner's daily limits for AI apps on MCP: changes a day for all apps together, changes a day for any one app, and deletes a day. Reads are never limited; the day is a UTC day.",
        rls: "server_only",
        columns: {
            id,
            daily_changes_limit: { type: "int", notNull: true, default: 500, between: [0, 100000] },
            daily_changes_per_app_limit: { type: "int", notNull: true, default: 200, between: [0, 100000] },
            daily_deletes_limit: { type: "int", notNull: true, default: 20, between: [0, 100000] },
            created_at: now,
            updated_at: now,
        },
        seed: [{}],
    },
    {
        name: "mcp_usage",
        comment: "How many MCP changes and deletes were let through on one UTC day, for all apps together (connection_key '*') and for each connected app (its grant id). Checked and counted before a change runs; rows older than a week are removed.",
        rls: "server_only",
        columns: {
            day: { type: "text", notNull: true }, //            "YYYY-MM-DD", UTC
            connection_key: { type: "text", notNull: true }, // "*" or an oauth_grants.id (no FK: the day's count outlives a revoke)
            changes: { type: "int", notNull: true, default: 0 },
            deletes: { type: "int", notNull: true, default: 0 },
            updated_at: nowNN,
        },
        primaryKey: ["day", "connection_key"],
        indexes: [{ name: "mcp_usage_day_idx", columns: ["day"] }],
    },
    {
        name: "mcp_repeat_guard",
        comment: "Fingerprints (tool name plus its arguments, SHA-256) of create-level MCP calls from the last two minutes, so the same create sent twice is done once. Rows older than a day are removed.",
        rls: "server_only",
        columns: {
            fingerprint: { type: "text", pk: true },
            tool: { type: "text", notNull: true },
            at: nowNN,
        },
        indexes: [{ name: "mcp_repeat_guard_at_idx", columns: ["at"] }],
    },

    // ── MCP OAuth (server/oauth) ───────────────────────────────────────────────────────────────────────────────────
    {
        name: "oauth_clients",
        comment: "Apps that may ask to connect to MCP (/mcp) over OAuth: registered through /oauth/register (dcr) or known by the URL of their metadata document (cimd). Secrets are stored as SHA-256 hashes.",
        rls: "server_only",
        columns: {
            id,
            client_id: { type: "text", notNull: true, unique: true },
            kind: { type: "text", notNull: true, oneOf: ["dcr", "cimd"] },
            client_name: { type: "text" },
            client_uri: { type: "text" },
            logo_uri: { type: "text" },
            redirect_uris: { type: "text[]", notNull: true, default: [] },
            token_endpoint_auth_method: { type: "text", notNull: true, default: "none", oneOf: ["none", "client_secret_post", "client_secret_basic"] },
            secret_hash: { type: "text" },
            /** the registration or metadata document as received */
            metadata: { type: "json" },
            /** cimd: when the metadata document was last fetched */
            fetched_at: { type: "ts" },
            last_used_at: { type: "ts" },
            created_at: nowNN,
            updated_at: nowNN,
        },
        indexes: [{ name: "oauth_clients_kind_created_idx", columns: ["kind", "created_at"] }],
    },
    {
        name: "oauth_authorization_requests",
        comment: "OAuth sign-in requests waiting on the owner's consent screen (/connect/consent): which app, where to send the answer, PKCE challenge and the MCP URL (resource). Valid 10 minutes, used once.",
        rls: "server_only",
        columns: {
            id: { type: "text", pk: true },
            client_id: { type: "text", notNull: true, references: { table: "oauth_clients", column: "client_id", onDelete: "cascade" } },
            redirect_uri: { type: "text", notNull: true },
            state: { type: "text" },
            code_challenge: { type: "text", notNull: true },
            code_challenge_method: { type: "text", notNull: true, default: "S256", oneOf: ["S256"] },
            scopes: { type: "text[]", notNull: true, default: [] },
            resource: { type: "text", notNull: true },
            expires_at: { type: "ts", notNull: true },
            used_at: { type: "ts" },
            created_at: nowNN,
        },
        indexes: [
            { name: "oauth_authorization_requests_client_idx", columns: ["client_id"] },
            { name: "oauth_authorization_requests_expires_idx", columns: ["expires_at"] },
        ],
    },
    {
        name: "oauth_grants",
        comment: "The owner's consent for one app on the MCP endpoint (/mcp): the tools it may use (tools). One active row per app; connecting again updates it. Revoking it (MCP page) kills every token issued under it.",
        rls: "server_only",
        columns: {
            id,
            client_id: { type: "text", notNull: true, references: { table: "oauth_clients", column: "client_id", onDelete: "cascade" } },
            resource: { type: "text", notNull: true },
            scopes: { type: "text[]", notNull: true, default: [] },
            /** catalogue tool names the owner ticked for this app (lib/mcp/catalogue.ts) */
            tools: { type: "text[]", notNull: true, default: [] },
            last_used_at: { type: "ts" },
            revoked_at: { type: "ts" },
            created_at: nowNN,
            updated_at: nowNN,
        },
        indexes: [
            { name: "oauth_grants_client_idx", columns: ["client_id", "resource"] },
            { name: "oauth_grants_active_idx", columns: ["created_at desc"], where: "revoked_at is null" },
        ],
    },
    {
        name: "oauth_authorization_codes",
        comment: "One-time OAuth authorization codes (hashed) handed to an app after the owner approves; valid 60 seconds and exchanged once at /oauth/token with the PKCE verifier.",
        rls: "server_only",
        columns: {
            id,
            code_hash: { type: "text", notNull: true, unique: true },
            grant_id: { type: "uuid", notNull: true, references: { table: "oauth_grants", column: "id", onDelete: "cascade" } },
            client_id: { type: "text", notNull: true, references: { table: "oauth_clients", column: "client_id", onDelete: "cascade" } },
            redirect_uri: { type: "text", notNull: true },
            code_challenge: { type: "text", notNull: true },
            scopes: { type: "text[]", notNull: true, default: [] },
            resource: { type: "text", notNull: true },
            expires_at: { type: "ts", notNull: true },
            used_at: { type: "ts" },
            created_at: nowNN,
        },
        indexes: [
            { name: "oauth_authorization_codes_grant_idx", columns: ["grant_id"] },
            { name: "oauth_authorization_codes_client_idx", columns: ["client_id"] },
            { name: "oauth_authorization_codes_expires_idx", columns: ["expires_at"] },
        ],
    },
    {
        name: "oauth_tokens",
        comment: "OAuth access tokens (1 hour) and refresh tokens (30 days, rotated on each use) for MCP, stored as SHA-256 hashes. Each is bound to the MCP URL (resource) and a grant.",
        rls: "server_only",
        columns: {
            id,
            kind: { type: "text", notNull: true, oneOf: ["access", "refresh"] },
            token_hash: { type: "text", notNull: true, unique: true },
            grant_id: { type: "uuid", notNull: true, references: { table: "oauth_grants", column: "id", onDelete: "cascade" } },
            client_id: { type: "text", notNull: true, references: { table: "oauth_clients", column: "client_id", onDelete: "cascade" } },
            /** the code this chain started from (a reused code revokes it) */
            code_id: { type: "uuid", references: { table: "oauth_authorization_codes", column: "id", onDelete: "set null" } },
            /** the refresh token this one replaced */
            parent_id: { type: "uuid", references: { table: "oauth_tokens", column: "id", onDelete: "set null" } },
            resource: { type: "text", notNull: true },
            scopes: { type: "text[]", notNull: true, default: [] },
            expires_at: { type: "ts", notNull: true },
            /** refresh tokens: when it was swapped for a new pair */
            rotated_at: { type: "ts" },
            /** refresh tokens: the new pair, sealed, so a retry within 60 seconds gets the same answer */
            reissue_enc: { type: "text" },
            revoked_at: { type: "ts" },
            last_used_at: { type: "ts" },
            created_at: nowNN,
        },
        indexes: [
            { name: "oauth_tokens_grant_idx", columns: ["grant_id"] },
            { name: "oauth_tokens_client_idx", columns: ["client_id"] },
            { name: "oauth_tokens_code_idx", columns: ["code_id"] },
            { name: "oauth_tokens_parent_idx", columns: ["parent_id"] },
            { name: "oauth_tokens_expires_idx", columns: ["expires_at"] },
        ],
    },
]

/** Read-only views, as SELECT bodies per database. Their columns are typed here so values convert like table columns. */
export type View = { name: string; comment: string; columns: Record<string, ColType>; sqlite: string; postgres: string }

export const VIEWS: View[] = [
    {
        name: "updates_stats",
        comment: "Campaign messages sent in the current rate-limit window and whether the limit is hit.",
        columns: { updates_count: "int", message_count: "int", time_frame_minutes: "int", is_limit_exceeded: "bool" },
        sqlite: `select count(wsl.id) as updates_count, ws.message_count, ws.time_frame_minutes,
            (count(wsl.id) > ws.message_count) as is_limit_exceeded
            from whatsapp_settings ws
            left join whatsapp_sending_log wsl on wsl.status = 'sent'
              and wsl.updated_at >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-' || ws.time_frame_minutes || ' minutes')
            group by ws.id, ws.message_count, ws.time_frame_minutes`,
        postgres: `select count(wsl.id)::int as updates_count, ws.message_count, ws.time_frame_minutes,
            (count(wsl.id) > ws.message_count) as is_limit_exceeded
            from whatsapp_settings ws
            left join whatsapp_sending_log wsl on wsl.status = 'sent'
              and wsl.updated_at >= now() - make_interval(mins => ws.time_frame_minutes)
            group by ws.id, ws.message_count, ws.time_frame_minutes`,
    },
    {
        name: "inbox_updates_stats",
        comment: "API/automation messages sent in the current rate-limit window and whether the limit is hit.",
        columns: { updates_count: "int", message_count: "int", time_frame_minutes: "int", is_limit_exceeded: "bool" },
        sqlite: `select count(wim.id) as updates_count, ws.message_count, ws.time_frame_minutes,
            (count(wim.id) > ws.message_count) as is_limit_exceeded
            from whatsapp_api_settings ws
            left join whatsapp_inbox_messages wim on wim.status = 'sent'
              and wim.updated_at >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-' || ws.time_frame_minutes || ' minutes')
            group by ws.id, ws.message_count, ws.time_frame_minutes`,
        postgres: `select count(wim.id)::int as updates_count, ws.message_count, ws.time_frame_minutes,
            (count(wim.id) > ws.message_count) as is_limit_exceeded
            from whatsapp_api_settings ws
            left join whatsapp_inbox_messages wim on wim.status = 'sent'
              and wim.updated_at >= now() - make_interval(mins => ws.time_frame_minutes)
            group by ws.id, ws.message_count, ws.time_frame_minutes`,
    },
    {
        name: "wa_contact_last_inbound",
        comment: "When each contact last wrote to us (used by re-engagement and engagement automations).",
        columns: { chat_id: "text", last_inbound_at: "ts" },
        sqlite: `select to_number as chat_id, max(timestamp) as last_inbound_at from whatsapp_inbox_messages where status = 'received' group by to_number`,
        postgres: `select to_number as chat_id, max("timestamp") as last_inbound_at from whatsapp_inbox_messages where status = 'received' group by to_number`,
    },
]

export const tableByName = new Map(TABLES.map((t) => [t.name, t]))
export const viewByName = new Map(VIEWS.map((v) => [v.name, v]))

/** Column types of a table or view, by column name. */
export const columnTypes = (name: string): Record<string, ColType> | null => {
    const t = tableByName.get(name)
    if (t) return Object.fromEntries(Object.entries(t.columns).map(([k, c]) => [k, c.type]))
    const v = viewByName.get(name)
    return v ? v.columns : null
}
