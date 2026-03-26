create type "public"."campaign_status" as enum ('active', 'inactive', 'completed', 'paused', 'scheduled');

create type "public"."status" as enum ('pending', 'sent', 'failed');

drop policy "Allow authenticated users to read whatsapp_contacts" on "public"."whatsapp_contacts";

drop policy "Allow authenticated users to read whatsapp_sending_log" on "public"."whatsapp_sending_log";

drop policy "Allow authenticated users to update whatsapp_sending_log" on "public"."whatsapp_sending_log";

drop policy "Allow authenticated users to read whatsapp_templates" on "public"."whatsapp_templates";


  create table "public"."whatsapp_api_settings" (
    "id" uuid not null default gen_random_uuid(),
    "message_count" integer not null default 100,
    "time_frame_minutes" integer not null default 60,
    "break_min_minutes" integer not null default 30,
    "break_max_minutes" integer not null default 60,
    "created_at" timestamp with time zone default now(),
    "updated_at" timestamp with time zone default now(),
    "cooldown_min_seconds" integer not null default 2,
    "cooldown_max_seconds" integer not null default 5
      );


alter table "public"."whatsapp_api_settings" enable row level security;


  create table "public"."whatsapp_settings" (
    "id" uuid not null default gen_random_uuid(),
    "message_count" integer not null default 100,
    "time_frame_minutes" integer not null default 60,
    "break_min_minutes" integer not null default 5,
    "break_max_minutes" integer not null default 15,
    "created_at" timestamp with time zone default now(),
    "updated_at" timestamp with time zone default now()
      );


alter table "public"."whatsapp_settings" enable row level security;

alter table "public"."campaigns" alter column "status" set default 'inactive'::public.campaign_status;

alter table "public"."campaigns" alter column "status" set data type public.campaign_status using "status"::public.campaign_status;

alter table "public"."whatsapp_campaigns" add column "updated_at" timestamp with time zone not null default now();

alter table "public"."whatsapp_campaigns" alter column "status" set default 'inactive'::public.campaign_status;

alter table "public"."whatsapp_campaigns" alter column "status" set data type public.campaign_status using "status"::public.campaign_status;

alter table "public"."whatsapp_sending_log" add column "updated_at" timestamp with time zone not null default now();

CREATE UNIQUE INDEX whatsapp_api_settings_pkey ON public.whatsapp_api_settings USING btree (id);

CREATE UNIQUE INDEX whatsapp_settings_pkey ON public.whatsapp_settings USING btree (id);

alter table "public"."whatsapp_api_settings" add constraint "whatsapp_api_settings_pkey" PRIMARY KEY using index "whatsapp_api_settings_pkey";

alter table "public"."whatsapp_settings" add constraint "whatsapp_settings_pkey" PRIMARY KEY using index "whatsapp_settings_pkey";

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.ensure_single_whatsapp_settings()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    -- Delete all other rows if more than one exists
    IF (SELECT COUNT(*) FROM whatsapp_settings) > 1 THEN
        DELETE FROM whatsapp_settings WHERE id != NEW.id;
    END IF;
    RETURN NEW;
END;
$function$
;

create or replace view "public"."updates_stats" as  SELECT count(wsl.*) AS updates_count,
    ws.message_count,
    ws.time_frame_minutes,
    (count(wsl.*) > ws.message_count) AS is_limit_exceeded
   FROM (public.whatsapp_settings ws
     LEFT JOIN public.whatsapp_sending_log wsl ON (((wsl.status = 'sent'::text) AND (wsl.updated_at >= (now() - ((ws.time_frame_minutes || ' minutes'::text))::interval)))))
  GROUP BY ws.id, ws.message_count, ws.time_frame_minutes;


grant delete on table "public"."whatsapp_api_settings" to "anon";

grant insert on table "public"."whatsapp_api_settings" to "anon";

grant references on table "public"."whatsapp_api_settings" to "anon";

grant select on table "public"."whatsapp_api_settings" to "anon";

grant trigger on table "public"."whatsapp_api_settings" to "anon";

grant truncate on table "public"."whatsapp_api_settings" to "anon";

grant update on table "public"."whatsapp_api_settings" to "anon";

grant delete on table "public"."whatsapp_api_settings" to "authenticated";

grant insert on table "public"."whatsapp_api_settings" to "authenticated";

grant references on table "public"."whatsapp_api_settings" to "authenticated";

grant select on table "public"."whatsapp_api_settings" to "authenticated";

grant trigger on table "public"."whatsapp_api_settings" to "authenticated";

grant truncate on table "public"."whatsapp_api_settings" to "authenticated";

grant update on table "public"."whatsapp_api_settings" to "authenticated";

grant delete on table "public"."whatsapp_api_settings" to "service_role";

grant insert on table "public"."whatsapp_api_settings" to "service_role";

grant references on table "public"."whatsapp_api_settings" to "service_role";

grant select on table "public"."whatsapp_api_settings" to "service_role";

grant trigger on table "public"."whatsapp_api_settings" to "service_role";

grant truncate on table "public"."whatsapp_api_settings" to "service_role";

grant update on table "public"."whatsapp_api_settings" to "service_role";

grant delete on table "public"."whatsapp_settings" to "anon";

grant insert on table "public"."whatsapp_settings" to "anon";

grant references on table "public"."whatsapp_settings" to "anon";

grant select on table "public"."whatsapp_settings" to "anon";

grant trigger on table "public"."whatsapp_settings" to "anon";

grant truncate on table "public"."whatsapp_settings" to "anon";

grant update on table "public"."whatsapp_settings" to "anon";

grant delete on table "public"."whatsapp_settings" to "authenticated";

grant insert on table "public"."whatsapp_settings" to "authenticated";

grant references on table "public"."whatsapp_settings" to "authenticated";

grant select on table "public"."whatsapp_settings" to "authenticated";

grant trigger on table "public"."whatsapp_settings" to "authenticated";

grant truncate on table "public"."whatsapp_settings" to "authenticated";

grant update on table "public"."whatsapp_settings" to "authenticated";

grant delete on table "public"."whatsapp_settings" to "service_role";

grant insert on table "public"."whatsapp_settings" to "service_role";

grant references on table "public"."whatsapp_settings" to "service_role";

grant select on table "public"."whatsapp_settings" to "service_role";

grant trigger on table "public"."whatsapp_settings" to "service_role";

grant truncate on table "public"."whatsapp_settings" to "service_role";

grant update on table "public"."whatsapp_settings" to "service_role";


  create policy "Allow select for anon"
  on "public"."whatsapp_campaigns"
  as permissive
  for select
  to anon
using (true);



  create policy "Allow update for anon"
  on "public"."whatsapp_campaigns"
  as permissive
  for update
  to public
using (true);



  create policy "Allow all operations on whatsapp_settings"
  on "public"."whatsapp_settings"
  as permissive
  for all
  to public
using (true)
with check (true);



  create policy "Allow select for anon"
  on "public"."whatsapp_settings"
  as permissive
  for select
  to anon
using (true);



  create policy "Allow authenticated users to read whatsapp_contacts"
  on "public"."whatsapp_contacts"
  as permissive
  for select
  to authenticated, anon
using (true);



  create policy "Allow authenticated users to read whatsapp_sending_log"
  on "public"."whatsapp_sending_log"
  as permissive
  for select
  to authenticated, anon
using (true);



  create policy "Allow authenticated users to update whatsapp_sending_log"
  on "public"."whatsapp_sending_log"
  as permissive
  for update
  to authenticated, anon
using (true)
with check (true);



  create policy "Allow authenticated users to read whatsapp_templates"
  on "public"."whatsapp_templates"
  as permissive
  for select
  to authenticated, anon
using (true);


CREATE TRIGGER sending_updated_at AFTER UPDATE ON public.audiences FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_campain_updated_at AFTER UPDATE ON public.whatsapp_campaigns FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER enforce_single_whatsapp_settings AFTER INSERT ON public.whatsapp_settings FOR EACH ROW EXECUTE FUNCTION public.ensure_single_whatsapp_settings();


