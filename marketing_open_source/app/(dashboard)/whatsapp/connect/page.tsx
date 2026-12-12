import { WhatsAppQRConnector } from "@/components/whatsapp-qr-connector";

export default function WhatsAppConnectPage() {
  return (
    <div className="w-full space-y-5">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Connect WhatsApp</h1>
        <p className="text-sm text-muted-foreground">Link the phone number this app sends and receives messages from.</p>
      </header>
      <WhatsAppQRConnector />
    </div>
  );
}
