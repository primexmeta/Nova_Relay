"use server"

import { createClient } from "@/utils/supabase/server"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

export async function changePassword(formData: FormData) {
  const password = formData.get("password") as string
  const supabase = await createClient()

  // Update password
  const { data: user, error } = await supabase.auth.updateUser({
    password: password,
  })

  if (error) {
    return { error: error.message }
  }

  // Clear the needs_password_change flag
  const { error: metaError } = await supabase.auth.updateUser({
    data: { needs_password_change: false },
  })

  // Optionally handle metaError (usually unlikely if first succeeded)

  revalidatePath("/", "layout")

  // Let middleware decide follow-up route by role.
  // super_admin without setup will still be redirected to /setup-company.
  redirect("/")
}
