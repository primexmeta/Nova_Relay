"use server";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/server";
import { revalidatePath } from "next/cache";

const requireForgotPasswordOnFirstLogin =
  process.env.REQUIRE_FORGOT_PASSWORD_ON_FIRST_LOGIN === "true";

export async function createStaff(formData: FormData): Promise<void> {
  try {
    const full_name = (formData.get("full_name") as string) || "";
    const email = formData.get("email") as string;
    const password = formData.get("password") as string;
    const role = (formData.get("role") as string) || "staff";

    if (!email || !password) {
      throw new Error("Email and password are required.");
    }

    // verify current user and role
    const supabase = await createClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();
    if (authErr || !user) {
      throw new Error("Unauthorized.");
    }

    // fetch profile to check role
    const { data: profile, error: profileFetchErr } = await supabase
      .from("users_profile")
      .select("*")
      .eq("id", user.id)
      .single();

    if (profileFetchErr) {
      throw new Error(profileFetchErr.message);
    }

    const companyId = (profile as any)?.company_id;

    if (
      !profile ||
      (profile.role !== "super_admin" && profile.role !== "admin")
    ) {
      throw new Error("Forbidden: insufficient permissions.");
    }

    // create user via service role (server-side only)
    const supabaseAdmin = createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
    );

    const { data: authData, error: createErr } =
      await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          role,
          // Staff/admin added under an existing company should skip onboarding gates.
          company_setup_completed: true,
          needs_password_change: requireForgotPasswordOnFirstLogin,
        },
      });

    if (createErr) {
      throw new Error(createErr.message);
    }

    const userId = authData.user?.id;
    if (!userId) {
      throw new Error("Failed to create user.");
    }

    const { error: profileErr } = await supabaseAdmin
      .from("users_profile")
      .insert({ id: userId, full_name, role, company_id: companyId });

    if (profileErr) {
      throw new Error(profileErr.message);
    }

    // revalidate staff page listing
    try {
      revalidatePath("/(dashboard)/staff");
    } catch (e) {
      // ignore revalidate errors
    }

    return;
  } catch (err) {
    console.error("createStaff error", err);
    throw new Error((err as Error).message || "Unexpected error");
  }
}

export async function deleteStaff(formData: FormData): Promise<void> {
  try {
    const userId = formData.get("userId") as string;
    if (!userId) throw new Error("Missing userId");

    // verify current user and role
    const supabase = await createClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      throw new Error("Unauthorized.");
    }

    // fetch profile to check role
    const { data: profile, error: profileFetchErr } = await supabase
      .from("users_profile")
      .select("*")
      .eq("id", user.id)
      .single();

    if (profileFetchErr) {
      throw new Error(profileFetchErr.message);
    }

    if (
      !profile ||
      (profile.role !== "super_admin" && profile.role !== "admin")
    ) {
      throw new Error("Forbidden: insufficient permissions.");
    }

    // delete user via service role (server-side only)
    const supabaseAdmin = createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
    );

    // Verify target user's role using the admin client to prevent race/permission issues
    try {
      const { data: targetProfile, error: targetErr } = await supabaseAdmin
        .from("users_profile")
        .select("role")
        .eq("id", userId)
        .single();

      if (targetErr) {
        // if we cannot verify target's role, block deletion to be safe
        throw new Error(targetErr.message || "Unable to verify target role.");
      }

      if (targetProfile?.role === "super_admin") {
        throw new Error("Cannot delete a super_admin.");
      }
    } catch (e) {
      throw e;
    }

    const { error: deleteErr } = await supabaseAdmin.auth.admin.deleteUser(userId);

    if (deleteErr) {
      throw new Error(deleteErr.message);
    }

    // revalidate staff page listing
    try {
      revalidatePath("/(dashboard)/staff");
    } catch (e) {
      // ignore revalidate errors
    }

    return;
  } catch (err) {
    console.error("deleteStaff error", err);
    throw new Error((err as Error).message || "Unexpected error");
  }
}

export async function getStaffList() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();
    if (authErr || !user) {
      return { error: "Unauthorized." };
    }

    // fetch current user's profile to scope by company
    const { data: currentProfile, error: profileFetchErr } = await supabase
      .from("users_profile")
      .select("company_id, role")
      .eq("id", user.id)
      .single();

    if (profileFetchErr) return { error: profileFetchErr.message };

    const companyId = (currentProfile as any)?.company_id;

    // fetch staff profiles for the same company (or all if no company)
    let query = supabase.from("users_profile").select("id, full_name, role, created_at");
    if (companyId) query = query.eq("company_id", companyId);

    const { data, error } = await query.order("created_at", { ascending: false });

    if (error) return { error: error.message };

    return { data, currentUserRole: (currentProfile as any)?.role || null };
  } catch (err) {
    console.error("getStaffList error", err);
    return { error: (err as Error).message || "Unexpected error" };
  }
}

// update password
export async function updatePassword(formData: FormData): Promise<void> {
  try {
    const userId = formData.get("userId") as string;
    const newPassword = formData.get("password") as string;

    if (!userId || !newPassword) {
      throw new Error("User ID and password are required.");
    }

    if (newPassword.length < 8) {
      throw new Error("Password must be at least 8 characters long.");
    }

    const supabase = await createClient();

    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      throw new Error("Unauthorized.");
    }

    const { data: profile, error: profileErr } = await supabase
      .from("users_profile")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profileErr) {
      throw new Error(profileErr.message);
    }

    if (
      !profile ||
      (profile.role !== "super_admin" && profile.role !== "admin")
    ) {
      throw new Error("Forbidden.");
    }

    const supabaseAdmin = createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const { data: targetProfile, error: targetProfileErr } = await supabaseAdmin
      .from("users_profile")
      .select("role")
      .eq("id", userId)
      .single();

    if (targetProfileErr) {
      throw new Error(targetProfileErr.message || "Unable to verify target role.");
    }

    const targetRole = targetProfile?.role;
    const actorRole = profile.role;

    const canUpdate =
      (actorRole === "super_admin" &&
        (targetRole === "admin" || targetRole === "staff")) ||
      (actorRole === "admin" && targetRole === "staff");

    if (!canUpdate) {
      throw new Error("Forbidden: insufficient permissions.");
    }

    const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password: newPassword,
      user_metadata: {
        needs_password_change: requireForgotPasswordOnFirstLogin,
      },
    });

    if (error) {
      throw new Error(error.message);
    }

    revalidatePath("/(dashboard)/staff");
  } catch (err) {
    console.error("updatePassword error", err);
    throw new Error(
      (err as Error).message || "Failed to update password"
    );
  }
}