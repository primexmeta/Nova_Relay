
  create table "public"."whatsapp_audiences" (
    "id" uuid not null default gen_random_uuid(),
    "name" text not null,
    "description" text,
    "created_at" timestamp with time zone not null default now()
      );


alter table "public"."whatsapp_audiences" enable row level security;


  create table "public"."whatsapp_campaigns" (
    "id" uuid not null default gen_random_uuid(),
    "name" text not null,
    "status" text not null default 'draft'::text,
    "sent_at" timestamp with time zone,
    "created_at" timestamp with time zone not null default now(),
    "delay_min_minutes" integer not null default 1,
    "delay_max_minutes" integer not null default 5,
    "audience_id" uuid,
    "template_id" uuid
      );


alter table "public"."whatsapp_campaigns" enable row level security;


  create table "public"."whatsapp_contacts" (
    "id" uuid not null default gen_random_uuid(),
    "phone_number" text not null,
    "name" text,
    "company_name" text,
    "status" text default 'new'::text,
    "custom_fields" jsonb,
    "created_at" timestamp with time zone not null default now(),
    "audience_id" uuid,
    "subscription_status" text not null default 'subscribed'::text,
    "source" text
      );


alter table "public"."whatsapp_contacts" enable row level security;


  create table "public"."whatsapp_inbox_messages" (
    "id" uuid not null default gen_random_uuid(),
    "message_id" text not null,
    "from_number" text not null,
    "from_name" text,
    "to_number" text not null,
    "message_body" text,
    "message_type" text,
    "media_url" text,
    "timestamp" timestamp with time zone not null default now(),
    "status" text,
    "raw_data" jsonb,
    "created_at" timestamp with time zone not null default now(),
    "updated_at" timestamp with time zone not null default now()
      );


alter table "public"."whatsapp_inbox_messages" enable row level security;


  create table "public"."whatsapp_sending_log" (
    "id" uuid not null default gen_random_uuid(),
    "campaign_id" uuid not null,
    "contact_id" uuid not null,
    "status" text not null default 'pending'::text,
    "sent_at" timestamp with time zone,
    "delivered_at" timestamp with time zone,
    "read_at" timestamp with time zone,
    "error_message" text,
    "message_id" text,
    "created_at" timestamp with time zone not null default now()
      );


alter table "public"."whatsapp_sending_log" enable row level security;


  create table "public"."whatsapp_templates" (
    "id" uuid not null default gen_random_uuid(),
    "name" text not null,
    "message_body" text,
    "status" text default 'draft'::text,
    "media_url" text,
    "created_at" timestamp with time zone not null default now(),
    "updated_at" timestamp with time zone not null default now(),
    "description" text
      );


alter table "public"."whatsapp_templates" enable row level security;

CREATE INDEX idx_whatsapp_contacts_audience ON public.whatsapp_contacts USING btree (audience_id);

CREATE INDEX idx_whatsapp_contacts_phone ON public.whatsapp_contacts USING btree (phone_number);

CREATE INDEX idx_whatsapp_inbox_from_number ON public.whatsapp_inbox_messages USING btree (from_number);

CREATE INDEX idx_whatsapp_inbox_timestamp ON public.whatsapp_inbox_messages USING btree ("timestamp" DESC);

CREATE INDEX idx_whatsapp_sending_log_status_campaign ON public.whatsapp_sending_log USING btree (status, campaign_id);

CREATE UNIQUE INDEX whatsapp_audiences_pkey ON public.whatsapp_audiences USING btree (id);

CREATE UNIQUE INDEX whatsapp_campaigns_pkey ON public.whatsapp_campaigns USING btree (id);

CREATE UNIQUE INDEX whatsapp_contacts_phone_number_key ON public.whatsapp_contacts USING btree (phone_number);

CREATE UNIQUE INDEX whatsapp_contacts_pkey ON public.whatsapp_contacts USING btree (id);

CREATE UNIQUE INDEX whatsapp_inbox_messages_message_id_key ON public.whatsapp_inbox_messages USING btree (message_id);

CREATE UNIQUE INDEX whatsapp_inbox_messages_pkey ON public.whatsapp_inbox_messages USING btree (id);

CREATE UNIQUE INDEX whatsapp_sending_log_pkey ON public.whatsapp_sending_log USING btree (id);

CREATE UNIQUE INDEX whatsapp_templates_pkey ON public.whatsapp_templates USING btree (id);

alter table "public"."whatsapp_audiences" add constraint "whatsapp_audiences_pkey" PRIMARY KEY using index "whatsapp_audiences_pkey";

alter table "public"."whatsapp_campaigns" add constraint "whatsapp_campaigns_pkey" PRIMARY KEY using index "whatsapp_campaigns_pkey";

alter table "public"."whatsapp_contacts" add constraint "whatsapp_contacts_pkey" PRIMARY KEY using index "whatsapp_contacts_pkey";

alter table "public"."whatsapp_inbox_messages" add constraint "whatsapp_inbox_messages_pkey" PRIMARY KEY using index "whatsapp_inbox_messages_pkey";

alter table "public"."whatsapp_sending_log" add constraint "whatsapp_sending_log_pkey" PRIMARY KEY using index "whatsapp_sending_log_pkey";

alter table "public"."whatsapp_templates" add constraint "whatsapp_templates_pkey" PRIMARY KEY using index "whatsapp_templates_pkey";

alter table "public"."whatsapp_campaigns" add constraint "whatsapp_campaigns_audience_id_fkey" FOREIGN KEY (audience_id) REFERENCES public.whatsapp_audiences(id) not valid;

alter table "public"."whatsapp_campaigns" validate constraint "whatsapp_campaigns_audience_id_fkey";

alter table "public"."whatsapp_campaigns" add constraint "whatsapp_campaigns_template_id_fkey" FOREIGN KEY (template_id) REFERENCES public.whatsapp_templates(id) ON DELETE SET NULL not valid;

alter table "public"."whatsapp_campaigns" validate constraint "whatsapp_campaigns_template_id_fkey";

alter table "public"."whatsapp_contacts" add constraint "whatsapp_contacts_audience_id_fkey" FOREIGN KEY (audience_id) REFERENCES public.whatsapp_audiences(id) ON DELETE CASCADE not valid;

alter table "public"."whatsapp_contacts" validate constraint "whatsapp_contacts_audience_id_fkey";

alter table "public"."whatsapp_contacts" add constraint "whatsapp_contacts_phone_number_key" UNIQUE using index "whatsapp_contacts_phone_number_key";

alter table "public"."whatsapp_inbox_messages" add constraint "whatsapp_inbox_messages_message_id_key" UNIQUE using index "whatsapp_inbox_messages_message_id_key";

alter table "public"."whatsapp_sending_log" add constraint "whatsapp_sending_log_campaign_id_fkey" FOREIGN KEY (campaign_id) REFERENCES public.whatsapp_campaigns(id) ON DELETE CASCADE not valid;

alter table "public"."whatsapp_sending_log" validate constraint "whatsapp_sending_log_campaign_id_fkey";

alter table "public"."whatsapp_sending_log" add constraint "whatsapp_sending_log_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES public.whatsapp_contacts(id) ON DELETE CASCADE not valid;

alter table "public"."whatsapp_sending_log" validate constraint "whatsapp_sending_log_contact_id_fkey";

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.get_whatsapp_audiences()
 RETURNS TABLE(id uuid, name text, description text, created_at timestamp with time zone)
 LANGUAGE sql
 SECURITY DEFINER
AS $function$
  SELECT id, name, description, created_at
  FROM whatsapp_audiences
  ORDER BY created_at DESC;
$function$
;

CREATE OR REPLACE FUNCTION public.get_whatsapp_campaigns()
 RETURNS TABLE(id uuid, name text, status text, sent_at timestamp with time zone, created_at timestamp with time zone, delay_min_minutes integer, delay_max_minutes integer, audience_id uuid, template_id uuid)
 LANGUAGE sql
 SECURITY DEFINER
AS $function$
  SELECT id, name, status, sent_at, created_at, delay_min_minutes, delay_max_minutes, audience_id, template_id
  FROM whatsapp_campaigns
  ORDER BY created_at DESC;
$function$
;

CREATE OR REPLACE FUNCTION public.get_whatsapp_contacts(p_audience_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, phone_number text, name text, company_name text, status text, custom_fields jsonb, created_at timestamp with time zone, audience_id uuid, subscription_status text, source text)
 LANGUAGE sql
 SECURITY DEFINER
AS $function$
  SELECT id, phone_number, name, company_name, status, custom_fields, created_at, audience_id, subscription_status, source
  FROM whatsapp_contacts 
  WHERE p_audience_id IS NULL OR audience_id = p_audience_id
  ORDER BY created_at DESC;
$function$
;

CREATE OR REPLACE FUNCTION public.get_whatsapp_templates()
 RETURNS TABLE(id uuid, name text, description text, message_body text, status text, media_url text, created_at timestamp with time zone, updated_at timestamp with time zone)
 LANGUAGE sql
 SECURITY DEFINER
AS $function$
  SELECT id, name, description, message_body, status, media_url, created_at, updated_at
  FROM whatsapp_templates 
  ORDER BY created_at DESC;
$function$
;

grant delete on table "public"."whatsapp_audiences" to "anon";

grant insert on table "public"."whatsapp_audiences" to "anon";

grant references on table "public"."whatsapp_audiences" to "anon";

grant select on table "public"."whatsapp_audiences" to "anon";

grant trigger on table "public"."whatsapp_audiences" to "anon";

grant truncate on table "public"."whatsapp_audiences" to "anon";

grant update on table "public"."whatsapp_audiences" to "anon";

grant delete on table "public"."whatsapp_audiences" to "authenticated";

grant insert on table "public"."whatsapp_audiences" to "authenticated";

grant references on table "public"."whatsapp_audiences" to "authenticated";

grant select on table "public"."whatsapp_audiences" to "authenticated";

grant trigger on table "public"."whatsapp_audiences" to "authenticated";

grant truncate on table "public"."whatsapp_audiences" to "authenticated";

grant update on table "public"."whatsapp_audiences" to "authenticated";

grant delete on table "public"."whatsapp_audiences" to "service_role";

grant insert on table "public"."whatsapp_audiences" to "service_role";

grant references on table "public"."whatsapp_audiences" to "service_role";

grant select on table "public"."whatsapp_audiences" to "service_role";

grant trigger on table "public"."whatsapp_audiences" to "service_role";

grant truncate on table "public"."whatsapp_audiences" to "service_role";

grant update on table "public"."whatsapp_audiences" to "service_role";

grant delete on table "public"."whatsapp_campaigns" to "anon";

grant insert on table "public"."whatsapp_campaigns" to "anon";

grant references on table "public"."whatsapp_campaigns" to "anon";

grant select on table "public"."whatsapp_campaigns" to "anon";

grant trigger on table "public"."whatsapp_campaigns" to "anon";

grant truncate on table "public"."whatsapp_campaigns" to "anon";

grant update on table "public"."whatsapp_campaigns" to "anon";

grant delete on table "public"."whatsapp_campaigns" to "authenticated";

grant insert on table "public"."whatsapp_campaigns" to "authenticated";

grant references on table "public"."whatsapp_campaigns" to "authenticated";

grant select on table "public"."whatsapp_campaigns" to "authenticated";

grant trigger on table "public"."whatsapp_campaigns" to "authenticated";

grant truncate on table "public"."whatsapp_campaigns" to "authenticated";

grant update on table "public"."whatsapp_campaigns" to "authenticated";

grant delete on table "public"."whatsapp_campaigns" to "service_role";

grant insert on table "public"."whatsapp_campaigns" to "service_role";

grant references on table "public"."whatsapp_campaigns" to "service_role";

grant select on table "public"."whatsapp_campaigns" to "service_role";

grant trigger on table "public"."whatsapp_campaigns" to "service_role";

grant truncate on table "public"."whatsapp_campaigns" to "service_role";

grant update on table "public"."whatsapp_campaigns" to "service_role";

grant delete on table "public"."whatsapp_contacts" to "anon";

grant insert on table "public"."whatsapp_contacts" to "anon";

grant references on table "public"."whatsapp_contacts" to "anon";

grant select on table "public"."whatsapp_contacts" to "anon";

grant trigger on table "public"."whatsapp_contacts" to "anon";

grant truncate on table "public"."whatsapp_contacts" to "anon";

grant update on table "public"."whatsapp_contacts" to "anon";

grant delete on table "public"."whatsapp_contacts" to "authenticated";

grant insert on table "public"."whatsapp_contacts" to "authenticated";

grant references on table "public"."whatsapp_contacts" to "authenticated";

grant select on table "public"."whatsapp_contacts" to "authenticated";

grant trigger on table "public"."whatsapp_contacts" to "authenticated";

grant truncate on table "public"."whatsapp_contacts" to "authenticated";

grant update on table "public"."whatsapp_contacts" to "authenticated";

grant delete on table "public"."whatsapp_contacts" to "service_role";

grant insert on table "public"."whatsapp_contacts" to "service_role";

grant references on table "public"."whatsapp_contacts" to "service_role";

grant select on table "public"."whatsapp_contacts" to "service_role";

grant trigger on table "public"."whatsapp_contacts" to "service_role";

grant truncate on table "public"."whatsapp_contacts" to "service_role";

grant update on table "public"."whatsapp_contacts" to "service_role";

grant delete on table "public"."whatsapp_inbox_messages" to "anon";

grant insert on table "public"."whatsapp_inbox_messages" to "anon";

grant references on table "public"."whatsapp_inbox_messages" to "anon";

grant select on table "public"."whatsapp_inbox_messages" to "anon";

grant trigger on table "public"."whatsapp_inbox_messages" to "anon";

grant truncate on table "public"."whatsapp_inbox_messages" to "anon";

grant update on table "public"."whatsapp_inbox_messages" to "anon";

grant delete on table "public"."whatsapp_inbox_messages" to "authenticated";

grant insert on table "public"."whatsapp_inbox_messages" to "authenticated";

grant references on table "public"."whatsapp_inbox_messages" to "authenticated";

grant select on table "public"."whatsapp_inbox_messages" to "authenticated";

grant trigger on table "public"."whatsapp_inbox_messages" to "authenticated";

grant truncate on table "public"."whatsapp_inbox_messages" to "authenticated";

grant update on table "public"."whatsapp_inbox_messages" to "authenticated";

grant delete on table "public"."whatsapp_inbox_messages" to "service_role";

grant insert on table "public"."whatsapp_inbox_messages" to "service_role";

grant references on table "public"."whatsapp_inbox_messages" to "service_role";

grant select on table "public"."whatsapp_inbox_messages" to "service_role";

grant trigger on table "public"."whatsapp_inbox_messages" to "service_role";

grant truncate on table "public"."whatsapp_inbox_messages" to "service_role";

grant update on table "public"."whatsapp_inbox_messages" to "service_role";

grant delete on table "public"."whatsapp_sending_log" to "anon";

grant insert on table "public"."whatsapp_sending_log" to "anon";

grant references on table "public"."whatsapp_sending_log" to "anon";

grant select on table "public"."whatsapp_sending_log" to "anon";

grant trigger on table "public"."whatsapp_sending_log" to "anon";

grant truncate on table "public"."whatsapp_sending_log" to "anon";

grant update on table "public"."whatsapp_sending_log" to "anon";

grant delete on table "public"."whatsapp_sending_log" to "authenticated";

grant insert on table "public"."whatsapp_sending_log" to "authenticated";

grant references on table "public"."whatsapp_sending_log" to "authenticated";

grant select on table "public"."whatsapp_sending_log" to "authenticated";

grant trigger on table "public"."whatsapp_sending_log" to "authenticated";

grant truncate on table "public"."whatsapp_sending_log" to "authenticated";

grant update on table "public"."whatsapp_sending_log" to "authenticated";

grant delete on table "public"."whatsapp_sending_log" to "service_role";

grant insert on table "public"."whatsapp_sending_log" to "service_role";

grant references on table "public"."whatsapp_sending_log" to "service_role";

grant select on table "public"."whatsapp_sending_log" to "service_role";

grant trigger on table "public"."whatsapp_sending_log" to "service_role";

grant truncate on table "public"."whatsapp_sending_log" to "service_role";

grant update on table "public"."whatsapp_sending_log" to "service_role";

grant delete on table "public"."whatsapp_templates" to "anon";

grant insert on table "public"."whatsapp_templates" to "anon";

grant references on table "public"."whatsapp_templates" to "anon";

grant select on table "public"."whatsapp_templates" to "anon";

grant trigger on table "public"."whatsapp_templates" to "anon";

grant truncate on table "public"."whatsapp_templates" to "anon";

grant update on table "public"."whatsapp_templates" to "anon";

grant delete on table "public"."whatsapp_templates" to "authenticated";

grant insert on table "public"."whatsapp_templates" to "authenticated";

grant references on table "public"."whatsapp_templates" to "authenticated";

grant select on table "public"."whatsapp_templates" to "authenticated";

grant trigger on table "public"."whatsapp_templates" to "authenticated";

grant truncate on table "public"."whatsapp_templates" to "authenticated";

grant update on table "public"."whatsapp_templates" to "authenticated";

grant delete on table "public"."whatsapp_templates" to "service_role";

grant insert on table "public"."whatsapp_templates" to "service_role";

grant references on table "public"."whatsapp_templates" to "service_role";

grant select on table "public"."whatsapp_templates" to "service_role";

grant trigger on table "public"."whatsapp_templates" to "service_role";

grant truncate on table "public"."whatsapp_templates" to "service_role";

grant update on table "public"."whatsapp_templates" to "service_role";


  create policy "Allow authenticated users to delete whatsapp_audiences"
  on "public"."whatsapp_audiences"
  as permissive
  for delete
  to authenticated
using (true);



  create policy "Allow authenticated users to insert whatsapp_audiences"
  on "public"."whatsapp_audiences"
  as permissive
  for insert
  to authenticated
with check (true);



  create policy "Allow authenticated users to read whatsapp_audiences"
  on "public"."whatsapp_audiences"
  as permissive
  for select
  to authenticated
using (true);



  create policy "Allow authenticated users to update whatsapp_audiences"
  on "public"."whatsapp_audiences"
  as permissive
  for update
  to authenticated
using (true)
with check (true);



  create policy "Allow authenticated users to delete whatsapp_campaigns"
  on "public"."whatsapp_campaigns"
  as permissive
  for delete
  to authenticated
using (true);



  create policy "Allow authenticated users to insert whatsapp_campaigns"
  on "public"."whatsapp_campaigns"
  as permissive
  for insert
  to authenticated
with check (true);



  create policy "Allow authenticated users to read whatsapp_campaigns"
  on "public"."whatsapp_campaigns"
  as permissive
  for select
  to authenticated
using (true);



  create policy "Allow authenticated users to update whatsapp_campaigns"
  on "public"."whatsapp_campaigns"
  as permissive
  for update
  to authenticated
using (true)
with check (true);



  create policy "Allow authenticated users to delete whatsapp_contacts"
  on "public"."whatsapp_contacts"
  as permissive
  for delete
  to authenticated
using (true);



  create policy "Allow authenticated users to insert whatsapp_contacts"
  on "public"."whatsapp_contacts"
  as permissive
  for insert
  to authenticated
with check (true);



  create policy "Allow authenticated users to read whatsapp_contacts"
  on "public"."whatsapp_contacts"
  as permissive
  for select
  to authenticated
using (true);



  create policy "Allow authenticated users to update whatsapp_contacts"
  on "public"."whatsapp_contacts"
  as permissive
  for update
  to authenticated
using (true)
with check (true);



  create policy "Allow public to update whatsapp subscription status"
  on "public"."whatsapp_contacts"
  as permissive
  for update
  to anon, authenticated
using (true)
with check (true);



  create policy "Service role can manage whatsapp inbox"
  on "public"."whatsapp_inbox_messages"
  as permissive
  for all
  to public
using (true)
with check (true);



  create policy "Allow authenticated users to delete whatsapp_sending_log"
  on "public"."whatsapp_sending_log"
  as permissive
  for delete
  to authenticated
using (true);



  create policy "Allow authenticated users to insert whatsapp_sending_log"
  on "public"."whatsapp_sending_log"
  as permissive
  for insert
  to authenticated
with check (true);



  create policy "Allow authenticated users to read whatsapp_sending_log"
  on "public"."whatsapp_sending_log"
  as permissive
  for select
  to authenticated
using (true);



  create policy "Allow authenticated users to update whatsapp_sending_log"
  on "public"."whatsapp_sending_log"
  as permissive
  for update
  to authenticated
using (true)
with check (true);



  create policy "Allow authenticated users to delete whatsapp_templates"
  on "public"."whatsapp_templates"
  as permissive
  for delete
  to authenticated
using (true);



  create policy "Allow authenticated users to insert whatsapp_templates"
  on "public"."whatsapp_templates"
  as permissive
  for insert
  to authenticated
with check (true);



  create policy "Allow authenticated users to read whatsapp_templates"
  on "public"."whatsapp_templates"
  as permissive
  for select
  to authenticated
using (true);



  create policy "Allow authenticated users to update whatsapp_templates"
  on "public"."whatsapp_templates"
  as permissive
  for update
  to authenticated
using (true)
with check (true);


CREATE TRIGGER update_whatsapp_inbox_updated_at BEFORE UPDATE ON public.whatsapp_inbox_messages FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_whatsapp_templates_updated_at BEFORE UPDATE ON public.whatsapp_templates FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


