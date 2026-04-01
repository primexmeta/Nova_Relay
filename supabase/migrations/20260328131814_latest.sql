create extension if not exists "pg_cron" with schema "pg_catalog";

create extension if not exists "pg_net" with schema "extensions";

drop trigger if exists "sending_updated_at" on "public"."audiences";

drop trigger if exists "update_settings_updated_at" on "public"."settings";

drop trigger if exists "enforce_single_system_settings" on "public"."system_settings";

drop trigger if exists "update_campain_updated_at" on "public"."whatsapp_campaigns";

drop trigger if exists "trg_set_execution_time" on "public"."whatsapp_inbox_messages";

drop trigger if exists "update_whatsapp_inbox_updated_at" on "public"."whatsapp_inbox_messages";

drop trigger if exists "enforce_single_whatsapp_settings" on "public"."whatsapp_settings";

drop trigger if exists "update_whatsapp_templates_updated_at" on "public"."whatsapp_templates";

drop policy "Allow authenticated users to delete audiences" on "public"."audiences";

drop policy "Allow authenticated users to insert audiences" on "public"."audiences";

drop policy "Allow authenticated users to read audiences" on "public"."audiences";

drop policy "Allow authenticated users to update audiences" on "public"."audiences";

drop policy "Allow authenticated users to delete campaigns" on "public"."campaigns";

drop policy "Allow authenticated users to insert campaigns" on "public"."campaigns";

drop policy "Allow authenticated users to read campaigns" on "public"."campaigns";

drop policy "Allow authenticated users to update campaigns" on "public"."campaigns";

drop policy "Allow authenticated users to delete contacts" on "public"."contacts";

drop policy "Allow authenticated users to insert contacts" on "public"."contacts";

drop policy "Allow authenticated users to read contacts" on "public"."contacts";

drop policy "Allow authenticated users to update contacts" on "public"."contacts";

drop policy "Allow public to update subscription status" on "public"."contacts";

drop policy "Allow authenticated users to delete email_sending_log" on "public"."email_sending_log";

drop policy "Allow authenticated users to insert email_sending_log" on "public"."email_sending_log";

drop policy "Allow authenticated users to read email_sending_log" on "public"."email_sending_log";

drop policy "Allow authenticated users to update email_sending_log" on "public"."email_sending_log";

drop policy "Service role can manage all inbox emails" on "public"."inbox_emails";

drop policy "Allow all operations on settings" on "public"."settings";

drop policy "Allow all operations on system_settings" on "public"."system_settings";

drop policy "Allow authenticated users to delete templates" on "public"."templates";

drop policy "Allow authenticated users to insert templates" on "public"."templates";

drop policy "Allow authenticated users to read templates" on "public"."templates";

drop policy "Allow authenticated users to update templates" on "public"."templates";

drop policy "Allow select for anon" on "public"."whatsapp_api_settings";

drop policy "Allow authenticated users to delete whatsapp_audiences" on "public"."whatsapp_audiences";

drop policy "Allow authenticated users to insert whatsapp_audiences" on "public"."whatsapp_audiences";

drop policy "Allow authenticated users to read whatsapp_audiences" on "public"."whatsapp_audiences";

drop policy "Allow authenticated users to update whatsapp_audiences" on "public"."whatsapp_audiences";

drop policy "Allow authenticated users to delete whatsapp_campaigns" on "public"."whatsapp_campaigns";

drop policy "Allow authenticated users to insert whatsapp_campaigns" on "public"."whatsapp_campaigns";

drop policy "Allow authenticated users to read whatsapp_campaigns" on "public"."whatsapp_campaigns";

drop policy "Allow authenticated users to update whatsapp_campaigns" on "public"."whatsapp_campaigns";

drop policy "Allow select for anon" on "public"."whatsapp_campaigns";

drop policy "Allow update for anon" on "public"."whatsapp_campaigns";

drop policy "Allow authenticated users to delete whatsapp_contacts" on "public"."whatsapp_contacts";

drop policy "Allow authenticated users to insert whatsapp_contacts" on "public"."whatsapp_contacts";

drop policy "Allow authenticated users to read whatsapp_contacts" on "public"."whatsapp_contacts";

drop policy "Allow authenticated users to update whatsapp_contacts" on "public"."whatsapp_contacts";

drop policy "Allow public to update whatsapp subscription status" on "public"."whatsapp_contacts";

drop policy "Allow Update for anon" on "public"."whatsapp_inbox_messages";

drop policy "Allow insert for anon" on "public"."whatsapp_inbox_messages";

drop policy "Allow select for anon" on "public"."whatsapp_inbox_messages";

drop policy "Service role can manage whatsapp inbox" on "public"."whatsapp_inbox_messages";

drop policy "Allow authenticated users to delete whatsapp_sending_log" on "public"."whatsapp_sending_log";

drop policy "Allow authenticated users to insert whatsapp_sending_log" on "public"."whatsapp_sending_log";

drop policy "Allow authenticated users to read whatsapp_sending_log" on "public"."whatsapp_sending_log";

drop policy "Allow authenticated users to update whatsapp_sending_log" on "public"."whatsapp_sending_log";

drop policy "Allow all operations on whatsapp_settings" on "public"."whatsapp_settings";

drop policy "Allow select for anon" on "public"."whatsapp_settings";

drop policy "Allow authenticated users to delete whatsapp_templates" on "public"."whatsapp_templates";

drop policy "Allow authenticated users to insert whatsapp_templates" on "public"."whatsapp_templates";

drop policy "Allow authenticated users to read whatsapp_templates" on "public"."whatsapp_templates";

drop policy "Allow authenticated users to update whatsapp_templates" on "public"."whatsapp_templates";

revoke delete on table "public"."audiences" from "anon";

revoke insert on table "public"."audiences" from "anon";

revoke references on table "public"."audiences" from "anon";

revoke select on table "public"."audiences" from "anon";

revoke trigger on table "public"."audiences" from "anon";

revoke truncate on table "public"."audiences" from "anon";

revoke update on table "public"."audiences" from "anon";

revoke delete on table "public"."audiences" from "authenticated";

revoke insert on table "public"."audiences" from "authenticated";

revoke references on table "public"."audiences" from "authenticated";

revoke select on table "public"."audiences" from "authenticated";

revoke trigger on table "public"."audiences" from "authenticated";

revoke truncate on table "public"."audiences" from "authenticated";

revoke update on table "public"."audiences" from "authenticated";

revoke delete on table "public"."audiences" from "service_role";

revoke insert on table "public"."audiences" from "service_role";

revoke references on table "public"."audiences" from "service_role";

revoke select on table "public"."audiences" from "service_role";

revoke trigger on table "public"."audiences" from "service_role";

revoke truncate on table "public"."audiences" from "service_role";

revoke update on table "public"."audiences" from "service_role";

revoke delete on table "public"."campaigns" from "anon";

revoke insert on table "public"."campaigns" from "anon";

revoke references on table "public"."campaigns" from "anon";

revoke select on table "public"."campaigns" from "anon";

revoke trigger on table "public"."campaigns" from "anon";

revoke truncate on table "public"."campaigns" from "anon";

revoke update on table "public"."campaigns" from "anon";

revoke delete on table "public"."campaigns" from "authenticated";

revoke insert on table "public"."campaigns" from "authenticated";

revoke references on table "public"."campaigns" from "authenticated";

revoke select on table "public"."campaigns" from "authenticated";

revoke trigger on table "public"."campaigns" from "authenticated";

revoke truncate on table "public"."campaigns" from "authenticated";

revoke update on table "public"."campaigns" from "authenticated";

revoke delete on table "public"."campaigns" from "service_role";

revoke insert on table "public"."campaigns" from "service_role";

revoke references on table "public"."campaigns" from "service_role";

revoke select on table "public"."campaigns" from "service_role";

revoke trigger on table "public"."campaigns" from "service_role";

revoke truncate on table "public"."campaigns" from "service_role";

revoke update on table "public"."campaigns" from "service_role";

revoke delete on table "public"."contacts" from "anon";

revoke insert on table "public"."contacts" from "anon";

revoke references on table "public"."contacts" from "anon";

revoke select on table "public"."contacts" from "anon";

revoke trigger on table "public"."contacts" from "anon";

revoke truncate on table "public"."contacts" from "anon";

revoke update on table "public"."contacts" from "anon";

revoke delete on table "public"."contacts" from "authenticated";

revoke insert on table "public"."contacts" from "authenticated";

revoke references on table "public"."contacts" from "authenticated";

revoke select on table "public"."contacts" from "authenticated";

revoke trigger on table "public"."contacts" from "authenticated";

revoke truncate on table "public"."contacts" from "authenticated";

revoke update on table "public"."contacts" from "authenticated";

revoke delete on table "public"."contacts" from "service_role";

revoke insert on table "public"."contacts" from "service_role";

revoke references on table "public"."contacts" from "service_role";

revoke select on table "public"."contacts" from "service_role";

revoke trigger on table "public"."contacts" from "service_role";

revoke truncate on table "public"."contacts" from "service_role";

revoke update on table "public"."contacts" from "service_role";

revoke delete on table "public"."email_sending_log" from "anon";

revoke insert on table "public"."email_sending_log" from "anon";

revoke references on table "public"."email_sending_log" from "anon";

revoke select on table "public"."email_sending_log" from "anon";

revoke trigger on table "public"."email_sending_log" from "anon";

revoke truncate on table "public"."email_sending_log" from "anon";

revoke update on table "public"."email_sending_log" from "anon";

revoke delete on table "public"."email_sending_log" from "authenticated";

revoke insert on table "public"."email_sending_log" from "authenticated";

revoke references on table "public"."email_sending_log" from "authenticated";

revoke select on table "public"."email_sending_log" from "authenticated";

revoke trigger on table "public"."email_sending_log" from "authenticated";

revoke truncate on table "public"."email_sending_log" from "authenticated";

revoke update on table "public"."email_sending_log" from "authenticated";

revoke delete on table "public"."email_sending_log" from "service_role";

revoke insert on table "public"."email_sending_log" from "service_role";

revoke references on table "public"."email_sending_log" from "service_role";

revoke select on table "public"."email_sending_log" from "service_role";

revoke trigger on table "public"."email_sending_log" from "service_role";

revoke truncate on table "public"."email_sending_log" from "service_role";

revoke update on table "public"."email_sending_log" from "service_role";

revoke delete on table "public"."inbox_emails" from "anon";

revoke insert on table "public"."inbox_emails" from "anon";

revoke references on table "public"."inbox_emails" from "anon";

revoke select on table "public"."inbox_emails" from "anon";

revoke trigger on table "public"."inbox_emails" from "anon";

revoke truncate on table "public"."inbox_emails" from "anon";

revoke update on table "public"."inbox_emails" from "anon";

revoke delete on table "public"."inbox_emails" from "authenticated";

revoke insert on table "public"."inbox_emails" from "authenticated";

revoke references on table "public"."inbox_emails" from "authenticated";

revoke select on table "public"."inbox_emails" from "authenticated";

revoke trigger on table "public"."inbox_emails" from "authenticated";

revoke truncate on table "public"."inbox_emails" from "authenticated";

revoke update on table "public"."inbox_emails" from "authenticated";

revoke delete on table "public"."inbox_emails" from "service_role";

revoke insert on table "public"."inbox_emails" from "service_role";

revoke references on table "public"."inbox_emails" from "service_role";

revoke select on table "public"."inbox_emails" from "service_role";

revoke trigger on table "public"."inbox_emails" from "service_role";

revoke truncate on table "public"."inbox_emails" from "service_role";

revoke update on table "public"."inbox_emails" from "service_role";

revoke delete on table "public"."settings" from "anon";

revoke insert on table "public"."settings" from "anon";

revoke references on table "public"."settings" from "anon";

revoke select on table "public"."settings" from "anon";

revoke trigger on table "public"."settings" from "anon";

revoke truncate on table "public"."settings" from "anon";

revoke update on table "public"."settings" from "anon";

revoke delete on table "public"."settings" from "authenticated";

revoke insert on table "public"."settings" from "authenticated";

revoke references on table "public"."settings" from "authenticated";

revoke select on table "public"."settings" from "authenticated";

revoke trigger on table "public"."settings" from "authenticated";

revoke truncate on table "public"."settings" from "authenticated";

revoke update on table "public"."settings" from "authenticated";

revoke delete on table "public"."settings" from "service_role";

revoke insert on table "public"."settings" from "service_role";

revoke references on table "public"."settings" from "service_role";

revoke select on table "public"."settings" from "service_role";

revoke trigger on table "public"."settings" from "service_role";

revoke truncate on table "public"."settings" from "service_role";

revoke update on table "public"."settings" from "service_role";

revoke delete on table "public"."system_settings" from "anon";

revoke insert on table "public"."system_settings" from "anon";

revoke references on table "public"."system_settings" from "anon";

revoke select on table "public"."system_settings" from "anon";

revoke trigger on table "public"."system_settings" from "anon";

revoke truncate on table "public"."system_settings" from "anon";

revoke update on table "public"."system_settings" from "anon";

revoke delete on table "public"."system_settings" from "authenticated";

revoke insert on table "public"."system_settings" from "authenticated";

revoke references on table "public"."system_settings" from "authenticated";

revoke select on table "public"."system_settings" from "authenticated";

revoke trigger on table "public"."system_settings" from "authenticated";

revoke truncate on table "public"."system_settings" from "authenticated";

revoke update on table "public"."system_settings" from "authenticated";

revoke delete on table "public"."system_settings" from "service_role";

revoke insert on table "public"."system_settings" from "service_role";

revoke references on table "public"."system_settings" from "service_role";

revoke select on table "public"."system_settings" from "service_role";

revoke trigger on table "public"."system_settings" from "service_role";

revoke truncate on table "public"."system_settings" from "service_role";

revoke update on table "public"."system_settings" from "service_role";

revoke delete on table "public"."templates" from "anon";

revoke insert on table "public"."templates" from "anon";

revoke references on table "public"."templates" from "anon";

revoke select on table "public"."templates" from "anon";

revoke trigger on table "public"."templates" from "anon";

revoke truncate on table "public"."templates" from "anon";

revoke update on table "public"."templates" from "anon";

revoke delete on table "public"."templates" from "authenticated";

revoke insert on table "public"."templates" from "authenticated";

revoke references on table "public"."templates" from "authenticated";

revoke select on table "public"."templates" from "authenticated";

revoke trigger on table "public"."templates" from "authenticated";

revoke truncate on table "public"."templates" from "authenticated";

revoke update on table "public"."templates" from "authenticated";

revoke delete on table "public"."templates" from "service_role";

revoke insert on table "public"."templates" from "service_role";

revoke references on table "public"."templates" from "service_role";

revoke select on table "public"."templates" from "service_role";

revoke trigger on table "public"."templates" from "service_role";

revoke truncate on table "public"."templates" from "service_role";

revoke update on table "public"."templates" from "service_role";

revoke delete on table "public"."whatsapp_api_settings" from "anon";

revoke insert on table "public"."whatsapp_api_settings" from "anon";

revoke references on table "public"."whatsapp_api_settings" from "anon";

revoke select on table "public"."whatsapp_api_settings" from "anon";

revoke trigger on table "public"."whatsapp_api_settings" from "anon";

revoke truncate on table "public"."whatsapp_api_settings" from "anon";

revoke update on table "public"."whatsapp_api_settings" from "anon";

revoke delete on table "public"."whatsapp_api_settings" from "authenticated";

revoke insert on table "public"."whatsapp_api_settings" from "authenticated";

revoke references on table "public"."whatsapp_api_settings" from "authenticated";

revoke select on table "public"."whatsapp_api_settings" from "authenticated";

revoke trigger on table "public"."whatsapp_api_settings" from "authenticated";

revoke truncate on table "public"."whatsapp_api_settings" from "authenticated";

revoke update on table "public"."whatsapp_api_settings" from "authenticated";

revoke delete on table "public"."whatsapp_api_settings" from "service_role";

revoke insert on table "public"."whatsapp_api_settings" from "service_role";

revoke references on table "public"."whatsapp_api_settings" from "service_role";

revoke select on table "public"."whatsapp_api_settings" from "service_role";

revoke trigger on table "public"."whatsapp_api_settings" from "service_role";

revoke truncate on table "public"."whatsapp_api_settings" from "service_role";

revoke update on table "public"."whatsapp_api_settings" from "service_role";

revoke delete on table "public"."whatsapp_audiences" from "anon";

revoke insert on table "public"."whatsapp_audiences" from "anon";

revoke references on table "public"."whatsapp_audiences" from "anon";

revoke select on table "public"."whatsapp_audiences" from "anon";

revoke trigger on table "public"."whatsapp_audiences" from "anon";

revoke truncate on table "public"."whatsapp_audiences" from "anon";

revoke update on table "public"."whatsapp_audiences" from "anon";

revoke delete on table "public"."whatsapp_audiences" from "authenticated";

revoke insert on table "public"."whatsapp_audiences" from "authenticated";

revoke references on table "public"."whatsapp_audiences" from "authenticated";

revoke select on table "public"."whatsapp_audiences" from "authenticated";

revoke trigger on table "public"."whatsapp_audiences" from "authenticated";

revoke truncate on table "public"."whatsapp_audiences" from "authenticated";

revoke update on table "public"."whatsapp_audiences" from "authenticated";

revoke delete on table "public"."whatsapp_audiences" from "service_role";

revoke insert on table "public"."whatsapp_audiences" from "service_role";

revoke references on table "public"."whatsapp_audiences" from "service_role";

revoke select on table "public"."whatsapp_audiences" from "service_role";

revoke trigger on table "public"."whatsapp_audiences" from "service_role";

revoke truncate on table "public"."whatsapp_audiences" from "service_role";

revoke update on table "public"."whatsapp_audiences" from "service_role";

revoke delete on table "public"."whatsapp_campaigns" from "anon";

revoke insert on table "public"."whatsapp_campaigns" from "anon";

revoke references on table "public"."whatsapp_campaigns" from "anon";

revoke select on table "public"."whatsapp_campaigns" from "anon";

revoke trigger on table "public"."whatsapp_campaigns" from "anon";

revoke truncate on table "public"."whatsapp_campaigns" from "anon";

revoke update on table "public"."whatsapp_campaigns" from "anon";

revoke delete on table "public"."whatsapp_campaigns" from "authenticated";

revoke insert on table "public"."whatsapp_campaigns" from "authenticated";

revoke references on table "public"."whatsapp_campaigns" from "authenticated";

revoke select on table "public"."whatsapp_campaigns" from "authenticated";

revoke trigger on table "public"."whatsapp_campaigns" from "authenticated";

revoke truncate on table "public"."whatsapp_campaigns" from "authenticated";

revoke update on table "public"."whatsapp_campaigns" from "authenticated";

revoke delete on table "public"."whatsapp_campaigns" from "service_role";

revoke insert on table "public"."whatsapp_campaigns" from "service_role";

revoke references on table "public"."whatsapp_campaigns" from "service_role";

revoke select on table "public"."whatsapp_campaigns" from "service_role";

revoke trigger on table "public"."whatsapp_campaigns" from "service_role";

revoke truncate on table "public"."whatsapp_campaigns" from "service_role";

revoke update on table "public"."whatsapp_campaigns" from "service_role";

revoke delete on table "public"."whatsapp_contacts" from "anon";

revoke insert on table "public"."whatsapp_contacts" from "anon";

revoke references on table "public"."whatsapp_contacts" from "anon";

revoke select on table "public"."whatsapp_contacts" from "anon";

revoke trigger on table "public"."whatsapp_contacts" from "anon";

revoke truncate on table "public"."whatsapp_contacts" from "anon";

revoke update on table "public"."whatsapp_contacts" from "anon";

revoke delete on table "public"."whatsapp_contacts" from "authenticated";

revoke insert on table "public"."whatsapp_contacts" from "authenticated";

revoke references on table "public"."whatsapp_contacts" from "authenticated";

revoke select on table "public"."whatsapp_contacts" from "authenticated";

revoke trigger on table "public"."whatsapp_contacts" from "authenticated";

revoke truncate on table "public"."whatsapp_contacts" from "authenticated";

revoke update on table "public"."whatsapp_contacts" from "authenticated";

revoke delete on table "public"."whatsapp_contacts" from "service_role";

revoke insert on table "public"."whatsapp_contacts" from "service_role";

revoke references on table "public"."whatsapp_contacts" from "service_role";

revoke select on table "public"."whatsapp_contacts" from "service_role";

revoke trigger on table "public"."whatsapp_contacts" from "service_role";

revoke truncate on table "public"."whatsapp_contacts" from "service_role";

revoke update on table "public"."whatsapp_contacts" from "service_role";

revoke delete on table "public"."whatsapp_groups" from "anon";

revoke insert on table "public"."whatsapp_groups" from "anon";

revoke references on table "public"."whatsapp_groups" from "anon";

revoke select on table "public"."whatsapp_groups" from "anon";

revoke trigger on table "public"."whatsapp_groups" from "anon";

revoke truncate on table "public"."whatsapp_groups" from "anon";

revoke update on table "public"."whatsapp_groups" from "anon";

revoke delete on table "public"."whatsapp_groups" from "authenticated";

revoke insert on table "public"."whatsapp_groups" from "authenticated";

revoke references on table "public"."whatsapp_groups" from "authenticated";

revoke select on table "public"."whatsapp_groups" from "authenticated";

revoke trigger on table "public"."whatsapp_groups" from "authenticated";

revoke truncate on table "public"."whatsapp_groups" from "authenticated";

revoke update on table "public"."whatsapp_groups" from "authenticated";

revoke delete on table "public"."whatsapp_groups" from "service_role";

revoke insert on table "public"."whatsapp_groups" from "service_role";

revoke references on table "public"."whatsapp_groups" from "service_role";

revoke select on table "public"."whatsapp_groups" from "service_role";

revoke trigger on table "public"."whatsapp_groups" from "service_role";

revoke truncate on table "public"."whatsapp_groups" from "service_role";

revoke update on table "public"."whatsapp_groups" from "service_role";

revoke delete on table "public"."whatsapp_inbox_messages" from "anon";

revoke insert on table "public"."whatsapp_inbox_messages" from "anon";

revoke references on table "public"."whatsapp_inbox_messages" from "anon";

revoke select on table "public"."whatsapp_inbox_messages" from "anon";

revoke trigger on table "public"."whatsapp_inbox_messages" from "anon";

revoke truncate on table "public"."whatsapp_inbox_messages" from "anon";

revoke update on table "public"."whatsapp_inbox_messages" from "anon";

revoke delete on table "public"."whatsapp_inbox_messages" from "authenticated";

revoke insert on table "public"."whatsapp_inbox_messages" from "authenticated";

revoke references on table "public"."whatsapp_inbox_messages" from "authenticated";

revoke select on table "public"."whatsapp_inbox_messages" from "authenticated";

revoke trigger on table "public"."whatsapp_inbox_messages" from "authenticated";

revoke truncate on table "public"."whatsapp_inbox_messages" from "authenticated";

revoke update on table "public"."whatsapp_inbox_messages" from "authenticated";

revoke delete on table "public"."whatsapp_inbox_messages" from "service_role";

revoke insert on table "public"."whatsapp_inbox_messages" from "service_role";

revoke references on table "public"."whatsapp_inbox_messages" from "service_role";

revoke select on table "public"."whatsapp_inbox_messages" from "service_role";

revoke trigger on table "public"."whatsapp_inbox_messages" from "service_role";

revoke truncate on table "public"."whatsapp_inbox_messages" from "service_role";

revoke update on table "public"."whatsapp_inbox_messages" from "service_role";

revoke delete on table "public"."whatsapp_sending_log" from "anon";

revoke insert on table "public"."whatsapp_sending_log" from "anon";

revoke references on table "public"."whatsapp_sending_log" from "anon";

revoke select on table "public"."whatsapp_sending_log" from "anon";

revoke trigger on table "public"."whatsapp_sending_log" from "anon";

revoke truncate on table "public"."whatsapp_sending_log" from "anon";

revoke update on table "public"."whatsapp_sending_log" from "anon";

revoke delete on table "public"."whatsapp_sending_log" from "authenticated";

revoke insert on table "public"."whatsapp_sending_log" from "authenticated";

revoke references on table "public"."whatsapp_sending_log" from "authenticated";

revoke select on table "public"."whatsapp_sending_log" from "authenticated";

revoke trigger on table "public"."whatsapp_sending_log" from "authenticated";

revoke truncate on table "public"."whatsapp_sending_log" from "authenticated";

revoke update on table "public"."whatsapp_sending_log" from "authenticated";

revoke delete on table "public"."whatsapp_sending_log" from "service_role";

revoke insert on table "public"."whatsapp_sending_log" from "service_role";

revoke references on table "public"."whatsapp_sending_log" from "service_role";

revoke select on table "public"."whatsapp_sending_log" from "service_role";

revoke trigger on table "public"."whatsapp_sending_log" from "service_role";

revoke truncate on table "public"."whatsapp_sending_log" from "service_role";

revoke update on table "public"."whatsapp_sending_log" from "service_role";

revoke delete on table "public"."whatsapp_settings" from "anon";

revoke insert on table "public"."whatsapp_settings" from "anon";

revoke references on table "public"."whatsapp_settings" from "anon";

revoke select on table "public"."whatsapp_settings" from "anon";

revoke trigger on table "public"."whatsapp_settings" from "anon";

revoke truncate on table "public"."whatsapp_settings" from "anon";

revoke update on table "public"."whatsapp_settings" from "anon";

revoke delete on table "public"."whatsapp_settings" from "authenticated";

revoke insert on table "public"."whatsapp_settings" from "authenticated";

revoke references on table "public"."whatsapp_settings" from "authenticated";

revoke select on table "public"."whatsapp_settings" from "authenticated";

revoke trigger on table "public"."whatsapp_settings" from "authenticated";

revoke truncate on table "public"."whatsapp_settings" from "authenticated";

revoke update on table "public"."whatsapp_settings" from "authenticated";

revoke delete on table "public"."whatsapp_settings" from "service_role";

revoke insert on table "public"."whatsapp_settings" from "service_role";

revoke references on table "public"."whatsapp_settings" from "service_role";

revoke select on table "public"."whatsapp_settings" from "service_role";

revoke trigger on table "public"."whatsapp_settings" from "service_role";

revoke truncate on table "public"."whatsapp_settings" from "service_role";

revoke update on table "public"."whatsapp_settings" from "service_role";

revoke delete on table "public"."whatsapp_templates" from "anon";

revoke insert on table "public"."whatsapp_templates" from "anon";

revoke references on table "public"."whatsapp_templates" from "anon";

revoke select on table "public"."whatsapp_templates" from "anon";

revoke trigger on table "public"."whatsapp_templates" from "anon";

revoke truncate on table "public"."whatsapp_templates" from "anon";

revoke update on table "public"."whatsapp_templates" from "anon";

revoke delete on table "public"."whatsapp_templates" from "authenticated";

revoke insert on table "public"."whatsapp_templates" from "authenticated";

revoke references on table "public"."whatsapp_templates" from "authenticated";

revoke select on table "public"."whatsapp_templates" from "authenticated";

revoke trigger on table "public"."whatsapp_templates" from "authenticated";

revoke truncate on table "public"."whatsapp_templates" from "authenticated";

revoke update on table "public"."whatsapp_templates" from "authenticated";

revoke delete on table "public"."whatsapp_templates" from "service_role";

revoke insert on table "public"."whatsapp_templates" from "service_role";

revoke references on table "public"."whatsapp_templates" from "service_role";

revoke select on table "public"."whatsapp_templates" from "service_role";

revoke trigger on table "public"."whatsapp_templates" from "service_role";

revoke truncate on table "public"."whatsapp_templates" from "service_role";

revoke update on table "public"."whatsapp_templates" from "service_role";

alter table "public"."inbox_emails" drop constraint "inbox_emails_resend_email_id_key";

alter table "public"."settings" drop constraint "settings_key_key";

alter table "public"."whatsapp_campaigns" drop constraint "whatsapp_campaigns_audience_id_fkey";

alter table "public"."whatsapp_campaigns" drop constraint "whatsapp_campaigns_template_id_fkey";

alter table "public"."whatsapp_contacts" drop constraint "whatsapp_contacts_audience_id_fkey";

alter table "public"."whatsapp_contacts" drop constraint "whatsapp_contacts_phone_number_key";

alter table "public"."whatsapp_groups" drop constraint "whatsapp_groups_audience_id_fkey";

alter table "public"."whatsapp_sending_log" drop constraint "whatsapp_sending_log_campaign_id_fkey";

alter table "public"."whatsapp_sending_log" drop constraint "whatsapp_sending_log_contact_id_fkey";

alter table "public"."campaigns" drop constraint "campaigns_audience_id_fkey";

alter table "public"."campaigns" drop constraint "campaigns_template_id_fkey";

alter table "public"."contacts" drop constraint "contacts_audience_id_fkey";

alter table "public"."email_sending_log" drop constraint "email_sending_log_campaign_id_fkey";

alter table "public"."email_sending_log" drop constraint "email_sending_log_contact_id_fkey";

drop function if exists "public"."ensure_single_system_settings"();

drop function if exists "public"."ensure_single_whatsapp_settings"();

drop function if exists "public"."get_whatsapp_audiences"();

drop function if exists "public"."get_whatsapp_campaigns"();

drop function if exists "public"."get_whatsapp_contacts"(p_audience_id uuid);

drop function if exists "public"."get_whatsapp_templates"();

drop view if exists "public"."inbox_updates_stats";

drop function if exists "public"."set_execution_time_on_insert"();

drop function if exists "public"."update_updated_at_column"();

drop view if exists "public"."updates_stats";

alter table "public"."inbox_emails" drop constraint "inbox_emails_pkey";

alter table "public"."settings" drop constraint "settings_pkey";

alter table "public"."system_settings" drop constraint "system_settings_pkey";

alter table "public"."whatsapp_api_settings" drop constraint "whatsapp_api_settings_pkey";

alter table "public"."whatsapp_audiences" drop constraint "whatsapp_audiences_pkey";

alter table "public"."whatsapp_campaigns" drop constraint "whatsapp_campaigns_pkey";

alter table "public"."whatsapp_contacts" drop constraint "whatsapp_contacts_pkey";

alter table "public"."whatsapp_groups" drop constraint "whatsapp_groups_pkey";

alter table "public"."whatsapp_inbox_messages" drop constraint "whatsapp_inbox_messages_pkey";

alter table "public"."whatsapp_sending_log" drop constraint "whatsapp_sending_log_pkey";

alter table "public"."whatsapp_settings" drop constraint "whatsapp_settings_pkey";

alter table "public"."whatsapp_templates" drop constraint "whatsapp_templates_pkey";

drop index if exists "public"."idx_inbox_emails_from_email";

drop index if exists "public"."idx_inbox_emails_received_at";

drop index if exists "public"."idx_inbox_emails_resend_email_id";

drop index if exists "public"."idx_inbox_emails_to_email";

drop index if exists "public"."idx_whatsapp_contacts_audience";

drop index if exists "public"."idx_whatsapp_contacts_phone";

drop index if exists "public"."idx_whatsapp_inbox_timestamp";

drop index if exists "public"."idx_whatsapp_sending_log_status_campaign";

drop index if exists "public"."inbox_emails_pkey";

drop index if exists "public"."inbox_emails_resend_email_id_key";

drop index if exists "public"."settings_key_idx";

drop index if exists "public"."settings_key_key";

drop index if exists "public"."settings_pkey";

drop index if exists "public"."system_settings_pkey";

drop index if exists "public"."whatsapp_api_settings_pkey";

drop index if exists "public"."whatsapp_audiences_pkey";

drop index if exists "public"."whatsapp_campaigns_pkey";

drop index if exists "public"."whatsapp_contacts_phone_number_key";

drop index if exists "public"."whatsapp_contacts_pkey";

drop index if exists "public"."whatsapp_groups_pkey";

drop index if exists "public"."whatsapp_inbox_messages_pkey";

drop index if exists "public"."whatsapp_sending_log_pkey";

drop index if exists "public"."whatsapp_settings_pkey";

drop index if exists "public"."whatsapp_templates_pkey";

drop table "public"."inbox_emails";

drop table "public"."settings";

drop table "public"."system_settings";

drop table "public"."whatsapp_api_settings";

drop table "public"."whatsapp_audiences";

drop table "public"."whatsapp_campaigns";

drop table "public"."whatsapp_contacts";

drop table "public"."whatsapp_groups";

drop table "public"."whatsapp_inbox_messages";

drop table "public"."whatsapp_sending_log";

drop table "public"."whatsapp_settings";

drop table "public"."whatsapp_templates";


  create table "public"."analytics_events" (
    "id" bigint generated by default as identity not null,
    "campaign_id" uuid,
    "type" text not null,
    "contact_email" text not null,
    "created_at" timestamp with time zone not null default now()
      );


alter table "public"."campaigns" alter column "status" set default 'draft'::text;

alter table "public"."campaigns" alter column "status" set data type text using "status"::text;

alter table "public"."contacts" drop column "source";

alter table "public"."email_sending_log" disable row level security;

drop type "public"."campaign_status";

drop type "public"."status";

CREATE UNIQUE INDEX analytics_events_pkey ON public.analytics_events USING btree (id);

CREATE INDEX idx_campaigns_audience_id ON public.campaigns USING btree (audience_id);

CREATE INDEX idx_campaigns_template_id ON public.campaigns USING btree (template_id);

CREATE INDEX idx_contacts_audience_id ON public.contacts USING btree (audience_id);

CREATE INDEX idx_contacts_email ON public.contacts USING btree (email);

alter table "public"."analytics_events" add constraint "analytics_events_pkey" PRIMARY KEY using index "analytics_events_pkey";

alter table "public"."analytics_events" add constraint "analytics_events_campaign_id_fkey" FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE not valid;

alter table "public"."analytics_events" validate constraint "analytics_events_campaign_id_fkey";

alter table "public"."campaigns" add constraint "campaigns_audience_id_fkey" FOREIGN KEY (audience_id) REFERENCES audiences(id) not valid;

alter table "public"."campaigns" validate constraint "campaigns_audience_id_fkey";

alter table "public"."campaigns" add constraint "campaigns_template_id_fkey" FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE SET NULL not valid;

alter table "public"."campaigns" validate constraint "campaigns_template_id_fkey";

alter table "public"."contacts" add constraint "contacts_audience_id_fkey" FOREIGN KEY (audience_id) REFERENCES audiences(id) ON DELETE CASCADE not valid;

alter table "public"."contacts" validate constraint "contacts_audience_id_fkey";

alter table "public"."email_sending_log" add constraint "email_sending_log_campaign_id_fkey" FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE not valid;

alter table "public"."email_sending_log" validate constraint "email_sending_log_campaign_id_fkey";

alter table "public"."email_sending_log" add constraint "email_sending_log_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE CASCADE not valid;

alter table "public"."email_sending_log" validate constraint "email_sending_log_contact_id_fkey";


  create policy "Allow all for authenticated users"
  on "public"."audiences"
  as permissive
  for all
  to public
using (true);



  create policy "Allow all for authenticated users"
  on "public"."campaigns"
  as permissive
  for all
  to public
using (true);



  create policy "Allow all for authenticated users"
  on "public"."contacts"
  as permissive
  for all
  to public
using (true);



  create policy "Allow all for authenticated users"
  on "public"."templates"
  as permissive
  for all
  to public
using (true);


drop policy "Authenticated users can delete branding files" on "storage"."objects";

drop policy "Authenticated users can update branding files" on "storage"."objects";

drop policy "Authenticated users can upload branding files" on "storage"."objects";

drop policy "Public Access for branding" on "storage"."objects";


