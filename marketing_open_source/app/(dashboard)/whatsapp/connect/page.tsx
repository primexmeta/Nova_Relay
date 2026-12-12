import { WhatsAppQRConnector } from "@/components/whatsapp-qr-connector";
import { getWhatsAppConnectionRecord } from "@/app/whatsapp-auth-actions";

export default async function WhatsAppConnectPage() {
  // The saved connection goes into the first render, so a linked number shows as connected before any script runs.
  const record = await getWhatsAppConnectionRecord().catch(() => null);
  return (
    <div className="w-full">
      <WhatsAppQRConnector initialRecord={record} />
    </div>
  );
}
