-- Add webhook automation settings to system_settings table
-- This allows users to configure webhook URL and password from the UI

-- Add webhook columns to system_settings if they don't exist
DO $$ 
BEGIN
    -- Add webhook_url column
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'system_settings' 
        AND column_name = 'webhook_url'
    ) THEN
        ALTER TABLE "public"."system_settings" 
        ADD COLUMN "webhook_url" text;
    END IF;

    -- Add webhook_password column
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'system_settings' 
        AND column_name = 'webhook_password'
    ) THEN
        ALTER TABLE "public"."system_settings" 
        ADD COLUMN "webhook_password" text;
    END IF;
END $$;

-- Add comment for documentation
COMMENT ON COLUMN "public"."system_settings"."webhook_url" IS 'External webhook URL for WhatsApp message automation';
COMMENT ON COLUMN "public"."system_settings"."webhook_password" IS 'Authorization password/secret for webhook API calls';
