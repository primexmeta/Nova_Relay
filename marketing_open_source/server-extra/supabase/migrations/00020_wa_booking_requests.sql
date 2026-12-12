-- ============================================================
-- 00020_wa_booking_requests.sql
-- Appointment/demo requests collected by the Booking requests automation
-- (automations.key = 'booking_requests'). Free-text date/time -- there's
-- no calendar integration here, just an intake list the business reads
-- and confirms manually.
-- ============================================================

CREATE TABLE IF NOT EXISTS wa_booking_requests (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    chat_id         TEXT NOT NULL,
    contact_name    TEXT,
    name            TEXT,
    preferred_date  TEXT,
    preferred_time  TEXT,
    reason          TEXT,
    status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled')),
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wa_booking_requests_created ON wa_booking_requests (created_at DESC);

ALTER TABLE wa_booking_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_all_wa_booking_requests"
    ON wa_booking_requests FOR ALL TO service_role USING (true) WITH CHECK (true);
