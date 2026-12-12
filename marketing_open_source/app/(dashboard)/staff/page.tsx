import { redirect } from "next/navigation";

// The staff list became the workspace Team page (roles per workspace, invites, page access).
export default function StaffPage() {
  redirect("/team");
}
