import { requireSection } from "@/lib/workspace";

// Who may open this section is the owner's choice (Team > Page access); see lib/permissions.ts.
export default async function EmailLayout({ children }: { children: React.ReactNode }) {
  await requireSection("email");
  return children;
}
