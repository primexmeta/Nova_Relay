"use server";

import { createClient } from "@/utils/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { uploadBrandingFile } from "@/app/actions";

export async function submitCompanySetup(formData: FormData) {
  const companyName = formData.get("companyName") as string;
  const website = formData.get("website") as string;
  const logoFile = formData.get("logoFile") as File | null;

  if (!companyName) {
    return { error: "Company name is required." };
  }

  const supabase = await createClient();

  // Get current logged in user
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return { error: "You must be logged in to setup a company." };
  }

  if (user.user_metadata?.role !== "super_admin") {
    return { error: "Only super admin can complete company setup." };
  }

  console.log("user details:", { user, authError });
  // Upload logo if provided
  let logoUrl = "";
  if (logoFile && logoFile.size > 0) {
    const uploadResult = await uploadBrandingFile(logoFile, "logo");
    if (uploadResult.error) {
      return { error: "Failed to upload logo: " + uploadResult.error };
    }
    logoUrl = uploadResult.url || "";
  }

  // Insert into companies table
  const { data: company, error: companyError } = await supabase
    .from("company_settings")
    .insert({
      name: companyName,
      website: website,
      logo_url: logoUrl,
    })
    .select("id")
    .single();

  console.log("Company insert result:", { company, companyError });
  if (companyError || !company) {
    return {
      error:
        "Failed to create company: " +
        (companyError?.message || "Unknown error"),
    };
  }

  // Update profiles table with the new company_id
  const { error: profileError } = await supabase
    .from("users_profile")
    .update({ company_id: company.id })
    .eq("id", user.id);

  if (profileError) {
    return {
      error:
        "Failed to assign company to your profile: " + profileError.message,
    };
  }

  // Sync company branding into system_settings so admin UI reflects onboarding changes
  try {
    const settingsPayload = {
      company_name: companyName,
      logo_url: logoUrl || null,
      updated_at: new Date().toISOString(),
    };

    const { data: existingSettings } = await supabase
      .from("system_settings")
      .select("id")
      .single();

    if (existingSettings) {
      await supabase
        .from("system_settings")
        .update(settingsPayload)
        .eq("id", existingSettings.id);
    } else {
      await supabase.from("system_settings").insert(settingsPayload);
    }
  } catch (e) {
    console.warn("Failed to sync onboarding company into system_settings:", e);
  }

  // Update user metadata to mark setup as complete
  await supabase.auth.updateUser({
    data: { company_setup_completed: true },
  });

  revalidatePath("/", "layout");
  redirect("/");
}
