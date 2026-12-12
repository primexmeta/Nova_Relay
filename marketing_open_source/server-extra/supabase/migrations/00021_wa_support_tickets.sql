-- ============================================================
-- 00021_wa_support_tickets.sql
-- Issues/complaints collected by the Support tickets automation
-- (automations.key = 'support_tickets'). `ref` is a short code shown to
-- the customer so they can reference it; the business works the ticket
-- manually from the dashboard list.
-- ============================================================

CREATE TABLE IF NOT EXISTS wa_support_tickets (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    ref             TEXT NOT NULL UNIQUE,
    chat_id         TEXT NOT NULL,
    contact_name    TEXT,
    issue_summary   TEXT,
    order_reference TEXT,
    status          TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wa_support_tickets_created ON wa_support_tickets (created_at DESC);

ALTER TABLE wa_support_tickets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_all_wa_support_tickets"
    ON wa_support_tickets FOR ALL TO service_role USING (true) WITH CHECK (true);
