-- Data that exists BEFORE the workspace migration runs, shaped like the real install:
-- one company, a super admin and a staff user, and some business rows. Loaded by run-local.sh.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'admin@seed'),
  ('00000000-0000-0000-0000-000000000002', 'yash@seed');
insert into public.company_settings (id, name) values ('2b2dddb5-2589-4288-ba76-dce32eda9cc9', 'PrimeX');
insert into public.users_profile (id, full_name, role, company_id) values
  ('00000000-0000-0000-0000-000000000001', 'Super Admin', 'super_admin', '2b2dddb5-2589-4288-ba76-dce32eda9cc9'),
  ('00000000-0000-0000-0000-000000000002', 'Yash', 'staff', '2b2dddb5-2589-4288-ba76-dce32eda9cc9');
insert into public.contacts (email) values ('seed1@x.test'), ('seed2@x.test');
insert into public.audiences (name) values ('seed audience');
insert into public.system_settings (company_name) values ('PrimeX');
