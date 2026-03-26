drop index if exists "public"."idx_whatsapp_inbox_from_number";

alter table "public"."whatsapp_api_settings" add column "phone_secret" text not null default 'xyz'::text;

alter table "public"."whatsapp_inbox_messages" drop column "from_name";

alter table "public"."whatsapp_inbox_messages" drop column "from_number";


  create policy "Allow select for anon"
  on "public"."whatsapp_api_settings"
  as permissive
  for select
  to anon
using (true);



  create policy "Allow Update for anon"
  on "public"."whatsapp_inbox_messages"
  as permissive
  for update
  to public
using (true);



  create policy "Allow insert for anon"
  on "public"."whatsapp_inbox_messages"
  as permissive
  for insert
  to anon
with check (true);



  create policy "Allow select for anon"
  on "public"."whatsapp_inbox_messages"
  as permissive
  for select
  to public
using (true);



