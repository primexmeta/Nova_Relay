import { requireSection } from "@/lib/workspace"
import ApiTabs from "./api-tabs"

export default async function WhatsAppApiLayout({ children }: { children: React.ReactNode }) {
  await requireSection("api")
  return <ApiTabs>{children}</ApiTabs>
}
