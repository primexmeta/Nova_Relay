import { getUser } from "@/lib/auth.actions";
import { redirect } from "next/navigation";

export default async function DashboardPage() {
  const user = await getUser();

  if (!user) {
    redirect("/login");
  }

  redirect("/whatsapp");
}
