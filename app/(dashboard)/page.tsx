import { getUser } from "@/lib/auth.actions";
import { redirect } from "next/navigation";
import { getFeatureFlags } from "../actions/featureFlags";


export default async function DashboardPage() {
  const user = await getUser();
  const flags = getFeatureFlags();

  if (!user) {
    redirect("/login");
  }

  const featureDefaultRoutes = {
    email: "/email/contacts",
    whatsapp: "/whatsapp",
    instagram: "/instagram",
    sms: "/sms",
  };

  const enabledFeature = (Object.keys(featureDefaultRoutes) as Array<keyof typeof featureDefaultRoutes>).find(
    (feature) => flags[feature],
  );

  if (!enabledFeature) {
    redirect("/not-found");
  }

  redirect(featureDefaultRoutes[enabledFeature]);
}