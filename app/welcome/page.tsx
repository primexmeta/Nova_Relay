import { redirect } from "next/navigation"
import { getSession } from "@/lib/auth/owner"
import { getSetupState } from "@/lib/onboarding"
import { getWhatsAppConnectionRecord } from "@/app/whatsapp-auth-actions"
import { WelcomeFlow } from "./welcome-flow"

export const dynamic = "force-dynamic"
export const metadata = { title: "Welcome · Nova Relay" }

/** First-run setup, shown right after the owner account is created: link WhatsApp, optionally AI, then the dashboard. */
export default async function WelcomePage() {
    const owner = await getSession()
    if (!owner) redirect("/login?next=/welcome")
    const [state, record] = await Promise.all([getSetupState(owner.id), getWhatsAppConnectionRecord().catch(() => null)])
    return <WelcomeFlow initialState={state} initialRecord={record} />
}
