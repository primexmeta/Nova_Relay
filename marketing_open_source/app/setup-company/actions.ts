"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { rawAdmin, workspaceAdmin } from "@/lib/supabase/admin";
import { requireWorkspace } from "@/lib/workspace";
import { createSessionClient } from "@/utils/supabase/session";
import { uploadBrandingFile } from "@/app/actions";

// Names the workspace and sets its branding. Admins and owners of the workspace only: the role comes from their
// membership, not from anything the signed-in user could edit about themselves.
export async function submitCompanySetup(formData: FormData) {
  const companyName = String(formData.get("companyName") ?? "").trim();
  const website = String(formData.get("website") ?? "");
  const logoFile = formData.get("logoFile") as File | null;

  if (!companyName) {
    return { error: "Company name is required." };
  }

  let workspaceId: string;
  try {
    const { workspace } = await requireWorkspace("admin");
    workspaceId = workspace.workspaceId;
  } catch {
    return { error: "Only a workspace admin can complete company setup." };
  }

  // Upload logo if provided
  let logoUrl = "";
  if (logoFile && logoFile.size > 0) {
    const uploadResult = await uploadBrandingFile(logoFile, "logo");
    if (uploadResult.error) {
      return { error: "Failed to upload logo: " + uploadResult.error };
    }
    logoUrl = uploadResult.url || "";
  }

  // One company_settings row per workspace
  const db = workspaceAdmin();
  const { data: existing } = await db.from("company_settings").select("id, logo_url").maybeSingle();
  const row = { name: companyName, website, logo_url: logoUrl || existing?.logo_url || "" };
  const { error: companyError } = existing
    ? await db.from("company_settings").update(row).eq("id", existing.id)
    : await db.from("company_settings").insert(row);
  if (companyError) {
    return { error: "Failed to save the company: " + companyError.message };
  }

  // The workspace carries the same name (sidebar, invites)
  const { error: renameError } = await rawAdmin().from("workspaces").update({ name: companyName }).eq("id", workspaceId);
  if (renameError) {
    return { error: "Failed to name the workspace: " + renameError.message };
  }

  // Sync company branding into system_settings so the admin UI reflects onboarding changes
  try {
    const settingsPayload = {
      company_name: companyName,
      logo_url: logoUrl || existing?.logo_url || null,
      updated_at: new Date().toISOString(),
    };
    const { data: existingSettings } = await db.from("system_settings").select("id").maybeSingle();
    if (existingSettings) {
      await db.from("system_settings").update(settingsPayload).eq("id", existingSettings.id);
    } else {
      await db.from("system_settings").insert(settingsPayload);
    }
  } catch (e) {
    console.warn("Failed to sync onboarding company into system_settings:", e);
  }

  // Remember that this person has finished setup
  await (await createSessionClient()).auth.updateUser({ data: { company_setup_completed: true } });

  revalidatePath("/", "layout");
  redirect("/");
}
