alter table "public"."whatsapp_inbox_messages" drop constraint "whatsapp_inbox_messages_message_id_key";

drop index if exists "public"."whatsapp_inbox_messages_message_id_key";

alter table "public"."whatsapp_inbox_messages" drop column "message_id";

alter table "public"."whatsapp_inbox_messages" drop column "message_type";

alter table "public"."whatsapp_inbox_messages" add column "execution_time" timestamp with time zone;

create or replace view "public"."inbox_updates_stats" as  SELECT count(wsl.*) AS updates_count,
    ws.message_count,
    ws.time_frame_minutes,
    (count(wsl.*) > ws.message_count) AS is_limit_exceeded
   FROM (public.whatsapp_api_settings ws
     LEFT JOIN public.whatsapp_inbox_messages wsl ON (((wsl.status = 'sent'::text) AND (wsl.updated_at >= (now() - ((ws.time_frame_minutes || ' minutes'::text))::interval)))))
  GROUP BY ws.id, ws.message_count, ws.time_frame_minutes;



