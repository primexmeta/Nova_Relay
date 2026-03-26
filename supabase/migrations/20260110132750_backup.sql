drop extension if exists "pg_net";


  create table "public"."audiences" (
    "id" uuid not null default gen_random_uuid(),
    "name" text not null,
    "description" text,
    "created_at" timestamp with time zone not null default now()
      );


alter table "public"."audiences" enable row level security;


  create table "public"."campaigns" (
    "id" uuid not null default gen_random_uuid(),
    "subject" text not null,
    "status" text not null default 'draft'::text,
    "sent_at" timestamp with time zone,
    "created_at" timestamp with time zone not null default now(),
    "delay_min_minutes" integer not null default 1,
    "delay_max_minutes" integer not null default 5,
    "audience_id" uuid,
    "template_id" uuid
      );


alter table "public"."campaigns" enable row level security;


  create table "public"."contacts" (
    "id" uuid not null default gen_random_uuid(),
    "email" text not null,
    "company_name" text,
    "status" text default 'new'::text,
    "custom_fields" jsonb,
    "created_at" timestamp with time zone not null default now(),
    "audience_id" uuid,
    "phone_number" text,
    "company_url" text,
    "subscription_status" text not null default 'subscribed'::text,
    "source" text
      );


alter table "public"."contacts" enable row level security;


  create table "public"."email_sending_log" (
    "id" uuid not null default gen_random_uuid(),
    "campaign_id" uuid not null,
    "contact_id" uuid not null,
    "status" text not null default 'pending'::text,
    "sent_at" timestamp with time zone,
    "error_message" text,
    "created_at" timestamp with time zone not null default now()
      );


alter table "public"."email_sending_log" enable row level security;


  create table "public"."inbox_emails" (
    "id" uuid not null default gen_random_uuid(),
    "resend_email_id" text not null,
    "from_email" text not null,
    "from_name" text,
    "to_email" text not null,
    "to_name" text,
    "subject" text,
    "text_content" text,
    "html_content" text,
    "reply_to" text,
    "cc" text[],
    "bcc" text[],
    "headers" jsonb,
    "attachments" jsonb,
    "raw_data" jsonb,
    "received_at" timestamp with time zone not null default now(),
    "read_at" timestamp with time zone,
    "created_at" timestamp with time zone not null default now(),
    "updated_at" timestamp with time zone not null default now()
      );


alter table "public"."inbox_emails" enable row level security;


  create table "public"."settings" (
    "id" uuid not null default gen_random_uuid(),
    "key" text not null,
    "value" text,
    "created_at" timestamp with time zone default now(),
    "updated_at" timestamp with time zone default now(),
    "email_display_name" text,
    "email_user" text,
    "email_domain" text
      );


alter table "public"."settings" enable row level security;


  create table "public"."templates" (
    "id" uuid not null default gen_random_uuid(),
    "name" text not null,
    "subject" text not null,
    "body" text,
    "created_at" timestamp with time zone not null default now()
      );


alter table "public"."templates" enable row level security;

CREATE UNIQUE INDEX audiences_pkey ON public.audiences USING btree (id);

CREATE UNIQUE INDEX campaigns_pkey ON public.campaigns USING btree (id);

CREATE UNIQUE INDEX contacts_email_key ON public.contacts USING btree (email);

CREATE UNIQUE INDEX contacts_pkey ON public.contacts USING btree (id);

CREATE UNIQUE INDEX email_sending_log_pkey ON public.email_sending_log USING btree (id);

CREATE INDEX idx_email_sending_log_status_campaign ON public.email_sending_log USING btree (status, campaign_id);

CREATE INDEX idx_inbox_emails_from_email ON public.inbox_emails USING btree (from_email);

CREATE INDEX idx_inbox_emails_received_at ON public.inbox_emails USING btree (received_at DESC);

CREATE INDEX idx_inbox_emails_resend_email_id ON public.inbox_emails USING btree (resend_email_id);

CREATE INDEX idx_inbox_emails_to_email ON public.inbox_emails USING btree (to_email);

CREATE UNIQUE INDEX inbox_emails_pkey ON public.inbox_emails USING btree (id);

CREATE UNIQUE INDEX inbox_emails_resend_email_id_key ON public.inbox_emails USING btree (resend_email_id);

CREATE INDEX settings_key_idx ON public.settings USING btree (key);

CREATE UNIQUE INDEX settings_key_key ON public.settings USING btree (key);

CREATE UNIQUE INDEX settings_pkey ON public.settings USING btree (id);

CREATE UNIQUE INDEX templates_pkey ON public.templates USING btree (id);

alter table "public"."audiences" add constraint "audiences_pkey" PRIMARY KEY using index "audiences_pkey";

alter table "public"."campaigns" add constraint "campaigns_pkey" PRIMARY KEY using index "campaigns_pkey";

alter table "public"."contacts" add constraint "contacts_pkey" PRIMARY KEY using index "contacts_pkey";

alter table "public"."email_sending_log" add constraint "email_sending_log_pkey" PRIMARY KEY using index "email_sending_log_pkey";

alter table "public"."inbox_emails" add constraint "inbox_emails_pkey" PRIMARY KEY using index "inbox_emails_pkey";

alter table "public"."settings" add constraint "settings_pkey" PRIMARY KEY using index "settings_pkey";

alter table "public"."templates" add constraint "templates_pkey" PRIMARY KEY using index "templates_pkey";

alter table "public"."campaigns" add constraint "campaigns_audience_id_fkey" FOREIGN KEY (audience_id) REFERENCES public.audiences(id) not valid;

alter table "public"."campaigns" validate constraint "campaigns_audience_id_fkey";

alter table "public"."campaigns" add constraint "campaigns_template_id_fkey" FOREIGN KEY (template_id) REFERENCES public.templates(id) ON DELETE SET NULL not valid;

alter table "public"."campaigns" validate constraint "campaigns_template_id_fkey";

alter table "public"."contacts" add constraint "contacts_audience_id_fkey" FOREIGN KEY (audience_id) REFERENCES public.audiences(id) ON DELETE CASCADE not valid;

alter table "public"."contacts" validate constraint "contacts_audience_id_fkey";

alter table "public"."contacts" add constraint "contacts_email_key" UNIQUE using index "contacts_email_key";

alter table "public"."email_sending_log" add constraint "email_sending_log_campaign_id_fkey" FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE not valid;

alter table "public"."email_sending_log" validate constraint "email_sending_log_campaign_id_fkey";

alter table "public"."email_sending_log" add constraint "email_sending_log_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES public.contacts(id) ON DELETE CASCADE not valid;

alter table "public"."email_sending_log" validate constraint "email_sending_log_contact_id_fkey";

alter table "public"."inbox_emails" add constraint "inbox_emails_resend_email_id_key" UNIQUE using index "inbox_emails_resend_email_id_key";

alter table "public"."settings" add constraint "settings_key_key" UNIQUE using index "settings_key_key";

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$function$
;

grant delete on table "public"."audiences" to "anon";

grant insert on table "public"."audiences" to "anon";

grant references on table "public"."audiences" to "anon";

grant select on table "public"."audiences" to "anon";

grant trigger on table "public"."audiences" to "anon";

grant truncate on table "public"."audiences" to "anon";

grant update on table "public"."audiences" to "anon";

grant delete on table "public"."audiences" to "authenticated";

grant insert on table "public"."audiences" to "authenticated";

grant references on table "public"."audiences" to "authenticated";

grant select on table "public"."audiences" to "authenticated";

grant trigger on table "public"."audiences" to "authenticated";

grant truncate on table "public"."audiences" to "authenticated";

grant update on table "public"."audiences" to "authenticated";

grant delete on table "public"."audiences" to "service_role";

grant insert on table "public"."audiences" to "service_role";

grant references on table "public"."audiences" to "service_role";

grant select on table "public"."audiences" to "service_role";

grant trigger on table "public"."audiences" to "service_role";

grant truncate on table "public"."audiences" to "service_role";

grant update on table "public"."audiences" to "service_role";

grant delete on table "public"."campaigns" to "anon";

grant insert on table "public"."campaigns" to "anon";

grant references on table "public"."campaigns" to "anon";

grant select on table "public"."campaigns" to "anon";

grant trigger on table "public"."campaigns" to "anon";

grant truncate on table "public"."campaigns" to "anon";

grant update on table "public"."campaigns" to "anon";

grant delete on table "public"."campaigns" to "authenticated";

grant insert on table "public"."campaigns" to "authenticated";

grant references on table "public"."campaigns" to "authenticated";

grant select on table "public"."campaigns" to "authenticated";

grant trigger on table "public"."campaigns" to "authenticated";

grant truncate on table "public"."campaigns" to "authenticated";

grant update on table "public"."campaigns" to "authenticated";

grant delete on table "public"."campaigns" to "service_role";

grant insert on table "public"."campaigns" to "service_role";

grant references on table "public"."campaigns" to "service_role";

grant select on table "public"."campaigns" to "service_role";

grant trigger on table "public"."campaigns" to "service_role";

grant truncate on table "public"."campaigns" to "service_role";

grant update on table "public"."campaigns" to "service_role";

grant delete on table "public"."contacts" to "anon";

grant insert on table "public"."contacts" to "anon";

grant references on table "public"."contacts" to "anon";

grant select on table "public"."contacts" to "anon";

grant trigger on table "public"."contacts" to "anon";

grant truncate on table "public"."contacts" to "anon";

grant update on table "public"."contacts" to "anon";

grant delete on table "public"."contacts" to "authenticated";

grant insert on table "public"."contacts" to "authenticated";

grant references on table "public"."contacts" to "authenticated";

grant select on table "public"."contacts" to "authenticated";

grant trigger on table "public"."contacts" to "authenticated";

grant truncate on table "public"."contacts" to "authenticated";

grant update on table "public"."contacts" to "authenticated";

grant delete on table "public"."contacts" to "service_role";

grant insert on table "public"."contacts" to "service_role";

grant references on table "public"."contacts" to "service_role";

grant select on table "public"."contacts" to "service_role";

grant trigger on table "public"."contacts" to "service_role";

grant truncate on table "public"."contacts" to "service_role";

grant update on table "public"."contacts" to "service_role";

grant delete on table "public"."email_sending_log" to "anon";

grant insert on table "public"."email_sending_log" to "anon";

grant references on table "public"."email_sending_log" to "anon";

grant select on table "public"."email_sending_log" to "anon";

grant trigger on table "public"."email_sending_log" to "anon";

grant truncate on table "public"."email_sending_log" to "anon";

grant update on table "public"."email_sending_log" to "anon";

grant delete on table "public"."email_sending_log" to "authenticated";

grant insert on table "public"."email_sending_log" to "authenticated";

grant references on table "public"."email_sending_log" to "authenticated";

grant select on table "public"."email_sending_log" to "authenticated";

grant trigger on table "public"."email_sending_log" to "authenticated";

grant truncate on table "public"."email_sending_log" to "authenticated";

grant update on table "public"."email_sending_log" to "authenticated";

grant delete on table "public"."email_sending_log" to "service_role";

grant insert on table "public"."email_sending_log" to "service_role";

grant references on table "public"."email_sending_log" to "service_role";

grant select on table "public"."email_sending_log" to "service_role";

grant trigger on table "public"."email_sending_log" to "service_role";

grant truncate on table "public"."email_sending_log" to "service_role";

grant update on table "public"."email_sending_log" to "service_role";

grant delete on table "public"."inbox_emails" to "anon";

grant insert on table "public"."inbox_emails" to "anon";

grant references on table "public"."inbox_emails" to "anon";

grant select on table "public"."inbox_emails" to "anon";

grant trigger on table "public"."inbox_emails" to "anon";

grant truncate on table "public"."inbox_emails" to "anon";

grant update on table "public"."inbox_emails" to "anon";

grant delete on table "public"."inbox_emails" to "authenticated";

grant insert on table "public"."inbox_emails" to "authenticated";

grant references on table "public"."inbox_emails" to "authenticated";

grant select on table "public"."inbox_emails" to "authenticated";

grant trigger on table "public"."inbox_emails" to "authenticated";

grant truncate on table "public"."inbox_emails" to "authenticated";

grant update on table "public"."inbox_emails" to "authenticated";

grant delete on table "public"."inbox_emails" to "service_role";

grant insert on table "public"."inbox_emails" to "service_role";

grant references on table "public"."inbox_emails" to "service_role";

grant select on table "public"."inbox_emails" to "service_role";

grant trigger on table "public"."inbox_emails" to "service_role";

grant truncate on table "public"."inbox_emails" to "service_role";

grant update on table "public"."inbox_emails" to "service_role";

grant delete on table "public"."settings" to "anon";

grant insert on table "public"."settings" to "anon";

grant references on table "public"."settings" to "anon";

grant select on table "public"."settings" to "anon";

grant trigger on table "public"."settings" to "anon";

grant truncate on table "public"."settings" to "anon";

grant update on table "public"."settings" to "anon";

grant delete on table "public"."settings" to "authenticated";

grant insert on table "public"."settings" to "authenticated";

grant references on table "public"."settings" to "authenticated";

grant select on table "public"."settings" to "authenticated";

grant trigger on table "public"."settings" to "authenticated";

grant truncate on table "public"."settings" to "authenticated";

grant update on table "public"."settings" to "authenticated";

grant delete on table "public"."settings" to "service_role";

grant insert on table "public"."settings" to "service_role";

grant references on table "public"."settings" to "service_role";

grant select on table "public"."settings" to "service_role";

grant trigger on table "public"."settings" to "service_role";

grant truncate on table "public"."settings" to "service_role";

grant update on table "public"."settings" to "service_role";

grant delete on table "public"."templates" to "anon";

grant insert on table "public"."templates" to "anon";

grant references on table "public"."templates" to "anon";

grant select on table "public"."templates" to "anon";

grant trigger on table "public"."templates" to "anon";

grant truncate on table "public"."templates" to "anon";

grant update on table "public"."templates" to "anon";

grant delete on table "public"."templates" to "authenticated";

grant insert on table "public"."templates" to "authenticated";

grant references on table "public"."templates" to "authenticated";

grant select on table "public"."templates" to "authenticated";

grant trigger on table "public"."templates" to "authenticated";

grant truncate on table "public"."templates" to "authenticated";

grant update on table "public"."templates" to "authenticated";

grant delete on table "public"."templates" to "service_role";

grant insert on table "public"."templates" to "service_role";

grant references on table "public"."templates" to "service_role";

grant select on table "public"."templates" to "service_role";

grant trigger on table "public"."templates" to "service_role";

grant truncate on table "public"."templates" to "service_role";

grant update on table "public"."templates" to "service_role";


  create policy "Allow authenticated users to delete audiences"
  on "public"."audiences"
  as permissive
  for delete
  to authenticated
using (true);



  create policy "Allow authenticated users to insert audiences"
  on "public"."audiences"
  as permissive
  for insert
  to authenticated
with check (true);



  create policy "Allow authenticated users to read audiences"
  on "public"."audiences"
  as permissive
  for select
  to authenticated
using (true);



  create policy "Allow authenticated users to update audiences"
  on "public"."audiences"
  as permissive
  for update
  to authenticated
using (true)
with check (true);



  create policy "Allow authenticated users to delete campaigns"
  on "public"."campaigns"
  as permissive
  for delete
  to authenticated
using (true);



  create policy "Allow authenticated users to insert campaigns"
  on "public"."campaigns"
  as permissive
  for insert
  to authenticated
with check (true);



  create policy "Allow authenticated users to read campaigns"
  on "public"."campaigns"
  as permissive
  for select
  to authenticated
using (true);



  create policy "Allow authenticated users to update campaigns"
  on "public"."campaigns"
  as permissive
  for update
  to authenticated
using (true)
with check (true);



  create policy "Allow authenticated users to delete contacts"
  on "public"."contacts"
  as permissive
  for delete
  to authenticated
using (true);



  create policy "Allow authenticated users to insert contacts"
  on "public"."contacts"
  as permissive
  for insert
  to authenticated
with check (true);



  create policy "Allow authenticated users to read contacts"
  on "public"."contacts"
  as permissive
  for select
  to authenticated
using (true);



  create policy "Allow authenticated users to update contacts"
  on "public"."contacts"
  as permissive
  for update
  to authenticated
using (true)
with check (true);



  create policy "Allow public to update subscription status"
  on "public"."contacts"
  as permissive
  for update
  to anon, authenticated
using (true)
with check (true);



  create policy "Allow authenticated users to delete email_sending_log"
  on "public"."email_sending_log"
  as permissive
  for delete
  to authenticated
using (true);



  create policy "Allow authenticated users to insert email_sending_log"
  on "public"."email_sending_log"
  as permissive
  for insert
  to authenticated
with check (true);



  create policy "Allow authenticated users to read email_sending_log"
  on "public"."email_sending_log"
  as permissive
  for select
  to authenticated
using (true);



  create policy "Allow authenticated users to update email_sending_log"
  on "public"."email_sending_log"
  as permissive
  for update
  to authenticated
using (true)
with check (true);



  create policy "Service role can manage all inbox emails"
  on "public"."inbox_emails"
  as permissive
  for all
  to public
using (true)
with check (true);



  create policy "Allow all operations on settings"
  on "public"."settings"
  as permissive
  for all
  to public
using (true)
with check (true);



  create policy "Allow authenticated users to delete templates"
  on "public"."templates"
  as permissive
  for delete
  to authenticated
using (true);



  create policy "Allow authenticated users to insert templates"
  on "public"."templates"
  as permissive
  for insert
  to authenticated
with check (true);



  create policy "Allow authenticated users to read templates"
  on "public"."templates"
  as permissive
  for select
  to authenticated
using (true);



  create policy "Allow authenticated users to update templates"
  on "public"."templates"
  as permissive
  for update
  to authenticated
using (true)
with check (true);


CREATE TRIGGER update_settings_updated_at BEFORE UPDATE ON public.settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


