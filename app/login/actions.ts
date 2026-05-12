"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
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
        // 2. Insert into profiles with 'super_admin' role
        const { error: profileError } = await supabaseAdmin
          .from("users_profile")
          .insert({
            id: authData.user.id,
            role: authData.user.user_metadata.role,
            full_name: "Super Admin",
          });

        if (profileError) {
          console.error("Failed to create user profile:", profileError);
          return { error: profileError };
        }

        console.log("User profile created for super admin.");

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
  redirect("/");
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
