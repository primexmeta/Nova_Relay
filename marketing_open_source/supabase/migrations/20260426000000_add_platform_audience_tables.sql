-- Migration: Add platform-specific audience tables (whatsapp_audience and email_audience)
-- Purpose: Store platform-specific data for leads extracted by the lead extractor
-- These tables reference the main audiences table via audience_id

-- Create whatsapp_audience table
create table if not exists "public"."whatsapp_audience" (
  "id" uuid not null default gen_random_uuid(),
  "audience_id" uuid not null,
  "phone_number" text not null,
  "name" text,
  "ai_auto_reply" boolean not null default false,
  "custom_fields" jsonb,
  "created_at" timestamp with time zone not null default now(),
  "updated_at" timestamp with time zone not null default now(),
  constraint "whatsapp_audience_pkey" primary key ("id"),
  constraint "whatsapp_audience_audience_id_fkey" foreign key ("audience_id") references "public"."audiences"("id") on delete cascade,
  constraint "whatsapp_audience_phone_number_unique" unique ("phone_number", "audience_id")
);

-- Create email_audience table
create table if not exists "public"."email_audience" (
  "id" uuid not null default gen_random_uuid(),
  "audience_id" uuid not null,
  "email" text not null,
  "name" text,
  "ai_auto_reply" boolean not null default false,
  "custom_fields" jsonb,
  "created_at" timestamp with time zone not null default now(),
  "updated_at" timestamp with time zone not null default now(),
  constraint "email_audience_pkey" primary key ("id"),
  constraint "email_audience_audience_id_fkey" foreign key ("audience_id") references "public"."audiences"("id") on delete cascade,
  constraint "email_audience_email_unique" unique ("email", "audience_id")
);

-- Enable row level security
alter table "public"."whatsapp_audience" enable row level security;
alter table "public"."email_audience" enable row level security;

-- Create indexes for better query performance
create index if not exists "idx_whatsapp_audience_audience_id" on "public"."whatsapp_audience" using btree ("audience_id");
create index if not exists "idx_whatsapp_audience_phone_number" on "public"."whatsapp_audience" using btree ("phone_number");
create index if not exists "idx_email_audience_audience_id" on "public"."email_audience" using btree ("audience_id");
create index if not exists "idx_email_audience_email" on "public"."email_audience" using btree ("email");

-- Create policies for whatsapp_audience
create policy "Allow all for authenticated users"
  on "public"."whatsapp_audience"
  as permissive
  for all
  to public
  using (true);

-- Create policies for email_audience
create policy "Allow all for authenticated users"
  on "public"."email_audience"
  as permissive
  for all
  to public
  using (true);

-- Grant permissions to authenticated users
grant all on table "public"."whatsapp_audience" to "authenticated";
grant all on table "public"."whatsapp_audience" to "service_role";
grant all on table "public"."email_audience" to "authenticated";
grant all on table "public"."email_audience" to "service_role";

-- Add updated_at trigger for whatsapp_audience
create or replace function update_whatsapp_audience_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger update_whatsapp_audience_updated_at_trigger
  before update on "public"."whatsapp_audience"
  for each row
  execute function update_whatsapp_audience_updated_at();

-- Add updated_at trigger for email_audience
create or replace function update_email_audience_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger update_email_audience_updated_at_trigger
  before update on "public"."email_audience"
  for each row
  execute function update_email_audience_updated_at();
