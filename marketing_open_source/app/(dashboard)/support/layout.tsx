import { requireSection } from "@/lib/workspace";

// Who may open Support is the owner's choice (Team > Page access); members can by default.
export default async function SupportLayout({ children }: { children: React.ReactNode }) {
  await requireSection("support");
  return children;
}
