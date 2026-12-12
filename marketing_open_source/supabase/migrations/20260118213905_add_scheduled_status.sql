-- Add 'scheduled' to campaign_status enum if it doesn't exist
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_enum 
        WHERE enumlabel = 'scheduled' 
        AND enumtypid = 'campaign_status'::regtype
    ) THEN
        ALTER TYPE campaign_status ADD VALUE 'scheduled';
    END IF;
END $$;
