import { getWhatsAppTemplateById } from "@/app/whatsapp-actions"
import { WhatsAppTemplateFormWithPreview } from "@/components/whatsapp-template-form-with-preview"
import { FileText, Calendar, Hash } from "lucide-react"

// Force dynamic rendering to avoid build-time schema cache issues
export const dynamic = 'force-dynamic'

export default async function WhatsAppTemplateDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const template = await getWhatsAppTemplateById(id)

  return (
    <div className="w-full space-y-5">
      {/* Compact Hero Header */}
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-[#25D366] via-[#128C7E] to-[#25D366] p-4">
        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Crect x='15' y='15' width='30' height='30' rx='4' stroke='rgba(255,255,255,0.1)' fill='none'/%3E%3C/svg%3E\")" }}></div>
        <div className="relative flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
            <FileText className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">Edit Template</h1>
            <p className="text-white/80 text-sm truncate">{template.name}</p>
          </div>
        </div>
      </div>

      {/* Info Bar */}
      <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs text-muted-foreground bg-gray-50/80 rounded-lg px-3 sm:px-4 py-2.5 border border-border/40">
        <div className="flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5" />
          <span>Created {new Date(template.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
        </div>
        <div className="h-3 w-px bg-border"></div>
        <div className="flex items-center gap-1.5">
          <Hash className="h-3.5 w-3.5" />
          <span className="font-mono">ID: {id.slice(0, 8)}</span>
        </div>
        <div className="h-3 w-px bg-border"></div>
        <div className="flex items-center gap-1.5">
          <div className={`h-2 w-2 rounded-full ${template.status === 'approved' ? 'bg-emerald-500' : template.status === 'pending_approval' ? 'bg-amber-500' : 'bg-gray-400'}`}></div>
          <span className="capitalize">{(template.status || 'draft').replace('_', ' ')}</span>
        </div>
      </div>

      {/* Form with Preview */}
      <WhatsAppTemplateFormWithPreview template={template} isEditMode={true} />
    </div>
  )
}
