-- System branding/settings table (single row)
-- Note: This table is created after the scheduled enum value is added

create table if not exists "public"."system_settings" (
    "id" uuid not null default gen_random_uuid(),
    "company_name" text not null default 'Marketing AI',
    "tagline" text,
    "support_email" text,
    "logo_url" text,
    "favicon_url" text,
    "primary_color" text default '#1BA4E5',
    "secondary_color" text default '#5866D2',
    "accent_color" text default '#9534CF',
    "created_at" timestamptz default now(),
    "updated_at" timestamptz default now()
);

-- Add primary key if it doesn't exist
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'system_settings_pkey'
    ) THEN
        CREATE UNIQUE INDEX system_settings_pkey ON public.system_settings USING btree (id);
        ALTER TABLE "public"."system_settings" ADD CONSTRAINT "system_settings_pkey" PRIMARY KEY USING INDEX "system_settings_pkey";
    END IF;
END $$;

-- Enable RLS
ALTER TABLE "public"."system_settings" ENABLE ROW LEVEL SECURITY;

-- Grant permissions
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."system_settings" TO "anon";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."system_settings" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."system_settings" TO "service_role";

-- Create policy to allow all operations
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'system_settings' 
        AND policyname = 'Allow all operations on system_settings'
    ) THEN
        CREATE POLICY "Allow all operations on system_settings"
        ON "public"."system_settings"
        AS PERMISSIVE
        FOR ALL
        TO PUBLIC
        USING (TRUE)
        WITH CHECK (TRUE);
    END IF;
END $$;

-- Function to ensure only one row exists
CREATE OR REPLACE FUNCTION public.ensure_single_system_settings()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $function$
BEGIN
    -- Delete all other rows if more than one exists
    IF (SELECT COUNT(*) FROM system_settings) > 1 THEN
        DELETE FROM system_settings WHERE id != NEW.id;
    END IF;
    RETURN NEW;
END;
$function$;

-- Create trigger if it doesn't exist
DROP TRIGGER IF EXISTS enforce_single_system_settings ON public.system_settings;
CREATE TRIGGER enforce_single_system_settings 
AFTER INSERT ON public.system_settings 
FOR EACH ROW 
EXECUTE FUNCTION public.ensure_single_system_settings();

-- Insert default row if table is empty
INSERT INTO public.system_settings (company_name, tagline, primary_color, secondary_color, accent_color)
SELECT 'Marketing AI', 'Powerful Email & WhatsApp Marketing', '#1BA4E5', '#5866D2', '#9534CF'
WHERE NOT EXISTS (SELECT 1 FROM public.system_settings);

-- Create storage bucket for branding files if it doesn't exist
INSERT INTO storage.buckets (id, name, public)
VALUES ('branding', 'branding', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for branding bucket
DO $$
BEGIN
    -- Public read access
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE schemaname = 'storage' 
        AND tablename = 'objects'
        AND policyname = 'Public Access for branding'
    ) THEN
        CREATE POLICY "Public Access for branding"
        ON storage.objects FOR SELECT
        TO PUBLIC
        USING (bucket_id = 'branding');
    END IF;

    -- Authenticated insert
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE schemaname = 'storage' 
        AND tablename = 'objects'
        AND policyname = 'Authenticated users can upload branding files'
    ) THEN
        CREATE POLICY "Authenticated users can upload branding files"
        ON storage.objects FOR INSERT
        TO PUBLIC
        WITH CHECK (bucket_id = 'branding' AND auth.role() = 'authenticated');
    END IF;

    -- Authenticated update
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE schemaname = 'storage' 
        AND tablename = 'objects'
        AND policyname = 'Authenticated users can update branding files'
    ) THEN
        CREATE POLICY "Authenticated users can update branding files"
        ON storage.objects FOR UPDATE
        TO PUBLIC
        USING (bucket_id = 'branding' AND auth.role() = 'authenticated');
    END IF;

    -- Authenticated delete
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE schemaname = 'storage' 
        AND tablename = 'objects'
        AND policyname = 'Authenticated users can delete branding files'
    ) THEN
        CREATE POLICY "Authenticated users can delete branding files"
        ON storage.objects FOR DELETE
        TO PUBLIC
        USING (bucket_id = 'branding' AND auth.role() = 'authenticated');
    END IF;
END $$;
