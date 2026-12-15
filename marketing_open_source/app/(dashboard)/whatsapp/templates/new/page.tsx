import { WhatsAppTemplateFormWithPreview } from "@/components/whatsapp-template-form-with-preview"
import { FileText } from "lucide-react"

// Force dynamic rendering to avoid build-time schema cache issues
export const dynamic = 'force-dynamic'

export default function NewWhatsAppTemplatePage() {
  return (
    <div className="w-full space-y-5">
      {/* Compact Hero Header */}
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-[#25D366] via-[#128C7E] to-[#25D366] p-4">
        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Crect x='15' y='15' width='30' height='30' rx='4' stroke='rgba(255,255,255,0.1)' fill='none'/%3E%3C/svg%3E\")" }}></div>
        <div className="relative flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center">
            <FileText className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">Create Template</h1>
            <p className="text-white/80 text-sm">Design a new message for campaigns</p>
          </div>
        </div>
      </div>

      {/* Form with Preview */}
      <WhatsAppTemplateFormWithPreview />
    </div>
  )
}
