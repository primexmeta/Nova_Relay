// Creates/deletes a throwaway user for layout-audit's authenticated-route check,
// so the audit never depends on a real account's password staying in sync with Supabase.
//   node scripts/tmp-audit-user.mjs create -> EMAIL=, PASSWORD=, UID=
//   node scripts/tmp-audit-user.mjs delete <uid>
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")]; })
);
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const [cmd, uid] = process.argv.slice(2);
if (cmd === "create") {
  const email = `layout-audit-${Date.now()}@example.com`;
  const password = `${crypto.randomUUID()}Aa1!`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const { error: profileError } = await admin
    .from("users_profile")
    .insert({ id: data.user.id, role: "super_admin", full_name: "layout-audit (temporary)" });
  if (profileError) {
    await admin.auth.admin.deleteUser(data.user.id);
    throw profileError;
  }
  console.log(`EMAIL=${email}`);
  console.log(`PASSWORD=${password}`);
  console.log(`UID=${data.user.id}`);
} else if (cmd === "delete" && uid) {
  const { error: pe } = await admin.from("users_profile").delete().eq("id", uid);
  if (pe) console.error("profile delete:", pe.message);
  const { error } = await admin.auth.admin.deleteUser(uid);
  if (error) throw error;
  console.log(`deleted ${uid}`);
} else {
  console.error("usage: create | delete <uid>");
  process.exit(2);
}
