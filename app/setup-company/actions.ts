"use server"

import { createClient } from "@/utils/supabase/server"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

export async function submitCompanySetup(formData: FormData) {
  const companyName = formData.get("companyName") as string
  const website = formData.get("website") as string
  const logoUrl = formData.get("logoUrl") as string || "" // optional for now

  if (!companyName) {
    return { error: "Company name is required." }
  }

  const supabase = await createClient()

  // Get current logged in user
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return { error: "You must be logged in to setup a company." }
  }

  // Insert into companies table
  const { data: company, error: companyError } = await supabase
    .from("companies")
    .insert({
      name: companyName,
      website: website,
      logo_url: logoUrl,
    })
    .select("id")
    .single()

  if (companyError || !company) {
    return { error: "Failed to create company: " + (companyError?.message || "Unknown error") }
  }

  // Update profiles table with the new company_id
  const { error: profileError } = await supabase
    .from("profiles")
    .update({ company_id: company.id })
    .eq("id", user.id)

  if (profileError) {
    return { error: "Failed to assign company to your profile: " + profileError.message }
  }

  // Update user metadata to mark setup as complete
  await supabase.auth.updateUser({
    data: { company_setup_completed: true },
  })

  revalidatePath("/", "layout")
  redirect("/dashboard")
}
