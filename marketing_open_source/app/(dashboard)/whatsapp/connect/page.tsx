import { WhatsAppQRConnector } from "@/components/whatsapp-qr-connector";
import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/workspace";
import { Link2, Smartphone, Shield, Zap, CheckCircle2 } from "lucide-react";

// Linking the workspace's WhatsApp number is for admins and the owner.
export default async function WhatsAppConnectPage() {
  try {
    await requireWorkspace("admin");
  } catch {
    notFound();
  }
  return (
    <div className="w-full space-y-5">
      {/* Compact Hero Header */}
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-[#25D366] via-[#128C7E] to-[#075E54] p-4">
        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M36 18c-9.94 0-18 8.06-18 18s8.06 18 18 18 18-8.06 18-18-8.06-18-18-18z' stroke='rgba(255,255,255,0.1)' fill='none'/%3E%3C/svg%3E\")" }}></div>
        <div className="relative flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center">
            <Link2 className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">Connect WhatsApp</h1>
            <p className="text-white/80 text-sm">Link your account for automated messaging</p>
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Left: QR Code Section */}
        <div className="bg-card rounded-xl border border-border/60 overflow-hidden">
          <div className="px-4 py-3 border-b border-border/60">
            <h2 className="text-sm font-semibold text-foreground">Scan QR Code</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Use your phone to scan and connect</p>
          </div>
          <div className="p-4">
            <WhatsAppQRConnector />
          </div>
        </div>

        {/* Right: Instructions & Features */}
        <div className="space-y-4">
          {/* Features */}
          <div className="grid gap-3">
            <div className="bg-card rounded-xl border border-border/60 p-4 hover:border-primary/20 transition-colors">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-primary/10 to-[#5866D2]/10 flex items-center justify-center shrink-0">
                  <Smartphone className="h-4.5 w-4.5 text-primary" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Easy Setup</h3>
                  <p className="text-xs text-muted-foreground">Scan QR code to connect instantly</p>
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl border border-border/60 p-4 hover:border-[#5866D2]/20 transition-colors">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-[#5866D2]/10 to-[#9534CF]/10 flex items-center justify-center shrink-0">
                  <Shield className="h-4.5 w-4.5 text-[#5866D2]" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Secure Connection</h3>
                  <p className="text-xs text-muted-foreground">End-to-end encrypted messaging</p>
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl border border-border/60 p-4 hover:border-[#9534CF]/20 transition-colors">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-[#9534CF]/10 to-[#D560C7]/10 flex items-center justify-center shrink-0">
                  <Zap className="h-4.5 w-4.5 text-[#9534CF]" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Instant Messaging</h3>
                  <p className="text-xs text-muted-foreground">Send campaigns directly from connected WhatsApp</p>
                </div>
              </div>
            </div>
          </div>

          {/* Instructions */}
          <div className="bg-gray-50/80 rounded-xl p-4 border border-border/60">
            <h3 className="text-sm font-semibold text-foreground mb-3">How to connect</h3>
            <div className="space-y-2">
              <div className="flex items-center gap-3 p-2.5 bg-card rounded-lg border border-border/60">
                <div className="h-6 w-6 rounded-full bg-gradient-to-br from-primary to-[#5866D2] text-white text-[10px] font-bold flex items-center justify-center shrink-0">1</div>
                <p className="text-xs font-medium">Open WhatsApp on your phone</p>
              </div>
              <div className="flex items-center gap-3 p-2.5 bg-card rounded-lg border border-border/60">
                <div className="h-6 w-6 rounded-full bg-gradient-to-br from-[#5866D2] to-[#9534CF] text-white text-[10px] font-bold flex items-center justify-center shrink-0">2</div>
                <p className="text-xs font-medium">Go to Settings → Linked Devices</p>
              </div>
              <div className="flex items-center gap-3 p-2.5 bg-card rounded-lg border border-border/60">
                <div className="h-6 w-6 rounded-full bg-gradient-to-br from-[#9534CF] to-[#D560C7] text-white text-[10px] font-bold flex items-center justify-center shrink-0">3</div>
                <p className="text-xs font-medium">Tap "Link a Device"</p>
              </div>
              <div className="flex items-center gap-3 p-2.5 bg-card rounded-lg border border-border/60">
                <div className="h-6 w-6 rounded-full bg-gradient-to-br from-[#25D366] to-[#128C7E] text-white text-[10px] font-bold flex items-center justify-center shrink-0">4</div>
                <p className="text-xs font-medium">Scan the QR code on the left</p>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2 p-2.5 bg-emerald-50 rounded-lg border border-emerald-100">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <p className="text-xs text-emerald-700"><span className="font-medium">Tip:</span> Keep phone connected to internet</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
