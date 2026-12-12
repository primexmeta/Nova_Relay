"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/server";

const requireForgotPasswordOnFirstLogin =
  process.env.REQUIRE_FORGOT_PASSWORD_ON_FIRST_LOGIN === "true";

function toWrongCredentialsError(message?: string) {
  const normalized = (message || "").toLowerCase();

  const isCredentialLikeError =
    normalized.includes("invalid login credentials") ||
    normalized.includes("invalid credentials")

  if (isCredentialLikeError) {
    return { message: "Wrong credentials" };
  }

  return { message: message || "Wrong credentials" };
}

/**
 * The first sign-in of a self-hosted install (SETUP_ADMIN_EMAIL / SETUP_ADMIN_PASSWORD) creates the account. It becomes
 * the owner of the install's workspace when that workspace has no owner yet; otherwise it gets one of its own.
 */
async function ensureSetupAdminIsOwner(admin: SupabaseClient, userId: string): Promise<string | null> {
  const { data: mine } = await admin.from("workspace_members").select("workspace_id").eq("user_id", userId).limit(1);
  if (mine?.length) return null;

  const { data: oldest } = await admin.from("workspaces").select("id").order("created_at", { ascending: true }).limit(1);
  let workspaceId = oldest?.[0]?.id as string | undefined;
  if (workspaceId) {
    const { data: owners } = await admin.from("workspace_members").select("user_id").eq("workspace_id", workspaceId).eq("role", "owner").limit(1);
    if (owners?.length) workspaceId = undefined; // already has an owner: this account gets a workspace of its own
  }
  if (!workspaceId) {
    const { data: created, error } = await admin.from("workspaces").insert({ name: "My workspace", created_by: userId }).select("id").single();
    if (error || !created) return error?.message ?? "Could not create a workspace";
    workspaceId = created.id as string;
  }
  const { error } = await admin.from("workspace_members").insert({ workspace_id: workspaceId, user_id: userId, role: "owner" });
  return error ? error.message : null;
}

export async function login(formData: FormData) {
  const supabase = await createClient();

  // type-casting here for convenience
  // in practice, you should validate your inputs
  const data = {
    email: formData.get("email") as string,
    password: formData.get("password") as string,
  };

  const { error } = await supabase.auth.signInWithPassword(data);

  console.log("login error :", error);
  if (error) {
    // Auto-provisioning check: If they used the .env credentials but the account doesn't exist yet
    if (
      (error.message.includes("Invalid login credentials") ||
        error.message.includes("Email not confirmed")) &&
      data.email === process.env.SETUP_ADMIN_EMAIL &&
      data.password === process.env.SETUP_ADMIN_PASSWORD
    ) {
      const supabaseAdmin = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
      );

      console.log(
        "supabase admin client created, attempting to create user...",
      );

      // 1. Create the user using Admin API
      const { data: authData, error: authError } =
        await supabaseAdmin.auth.admin.createUser({
          email: data.email,
          password: data.password,
          email_confirm: true,
          user_metadata: {
            needs_password_change: requireForgotPasswordOnFirstLogin,
            company_setup_completed: false,
            role: "super_admin",
          },
        });

      console.log("user create in auth result:", { authData, authError });

      if (authError && !authError.message.includes("already registered")) {
        return { error: toWrongCredentialsError(authError.message) };
      }

      if (authData.user) {
        console.log("New user created with admin API:", authData.user);
        // 2. A sign-up trigger already made the profile row; name it, and make this account the owner of the
        //    install's workspace (the oldest one, when it has no owner yet) or give it a workspace of its own.
        const { error: profileError } = await supabaseAdmin
          .from("users_profile")
          .upsert({ id: authData.user.id, role: "staff", full_name: "Super Admin" }, { onConflict: "id" });

        if (profileError) {
          console.error("Failed to create user profile:", profileError);
          return { error: profileError };
        }

        const membershipError = await ensureSetupAdminIsOwner(supabaseAdmin, authData.user.id);
        if (membershipError) {
          console.error("Failed to give the setup admin a workspace:", membershipError);
          return { error: { message: membershipError } };
        }

        console.log("Setup admin is the owner of the install's workspace.");

        // 3. Attempt to sign in again after creation
        const { error: signInError } =
          await supabase.auth.signInWithPassword(data);
        console.log("Sign in after auto-provisioning:", { signInError });
        if (signInError) {
          return { error: toWrongCredentialsError(signInError.message) };
        }
      }
    } else {
      return { error: toWrongCredentialsError(error.message) };
    }
  }

  revalidatePath("/", "layout");
  // only ever go somewhere on this site
  const next = String(formData.get("next") ?? "");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

export async function signup(formData: FormData) {
  const supabase = await createClient();

  // type-casting here for convenience
  // in practice, you should validate your inputs
  const data = {
    email: formData.get("email") as string,
    password: formData.get("password") as string,
  };

  const { error } = await supabase.auth.signUp(data);

  if (error) {
    redirect("/error");
  }

  revalidatePath("/", "layout");
  redirect("/");
}
