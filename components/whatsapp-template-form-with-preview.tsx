"use client"

import { useTransition, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { createWhatsAppTemplate, updateWhatsAppTemplate, uploadWhatsAppMedia } from "@/app/whatsapp-actions"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Loader2, Save, Upload, Image as ImageIcon, FileText, X } from "lucide-react"
import { WhatsAppPhonePreview } from "./whatsapp-phone-preview"
import { TemplateTypeFields, TemplateTypePicker, draftFromPayload, draftToPayload, emptyDraft, type Draft } from "./templates/template-type-fields"
import { TEMPLATE_TYPE_LABELS, isTemplateType, type TemplateType } from "@/lib/templates/message-types"

type WhatsAppTemplate = {
    id?: string
    name: string
    description?: string | null
    message_body: string
    media_url?: string | null
    message_type?: string | null
    payload?: unknown
}

export function WhatsAppTemplateFormWithPreview({
    template,
    isEditMode = false
}: {
    template?: WhatsAppTemplate
    isEditMode?: boolean
}) {
    const [isPending, startTransition] = useTransition()
    const [isUploading, setIsUploading] = useState(false)
    const [uploadedUrl, setUploadedUrl] = useState(template?.media_url || '')
    const [messageBody, setMessageBody] = useState(template?.message_body || '')
    const initialType: TemplateType = isTemplateType(template?.message_type) ? template.message_type : 'text'
    const [type, setType] = useState<TemplateType>(initialType)
    const [draft, setDraft] = useState<Draft>(() => draftFromPayload(initialType, template?.payload))
    const router = useRouter()

    function changeType(next: TemplateType) {
        if (next === type) return
        setType(next)
        // coming back to the saved type brings its details back; otherwise start empty
        setDraft(next === initialType ? draftFromPayload(next, template?.payload) : emptyDraft(next))
    }

    const itemLabel = TEMPLATE_TYPE_LABELS[type].toLowerCase()

    async function handleFileUpload(file: File) {
        if (!file) return

        const validImageTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
        const validFileTypes = [...validImageTypes, 'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']

        if (!validFileTypes.includes(file.type)) {
            toast.error('Invalid file type. Please upload an image, PDF, or document.')
            return
        }

        if (file.size > 5 * 1024 * 1024) {
            toast.error('File size must be less than 5MB')
            return
        }

        setIsUploading(true)
        try {
            const formData = new FormData()
            formData.append('file', file)

            const result = await uploadWhatsAppMedia(formData)

            if (result.error) {
                toast.error(result.error)
            } else if (result.url) {
                setUploadedUrl(result.url)
                toast.success('File uploaded successfully!')
            }
        } catch {
            toast.error('Failed to upload file')
        } finally {
            setIsUploading(false)
        }
    }

    async function handleSubmit(formData: FormData) {
        if (uploadedUrl && type === 'text') {
            formData.set('media_url', uploadedUrl)
        } else if (type !== 'text') {
            formData.set('media_url', '')
        }
        formData.set('message_type', type)
        formData.set('payload', type === 'text' ? '' : JSON.stringify(draftToPayload(type, draft)))

        startTransition(async () => {
            let result
            if (isEditMode && template?.id) {
                result = await updateWhatsAppTemplate(template.id, formData)
            } else {
                result = await createWhatsAppTemplate(formData)
            }

            if (result.error) {
                toast.error(result.error)
            } else {
                toast.success(result.success)
                router.push('/whatsapp/templates')
            }
        })
    }

    const previewItem = type === 'text' ? null : { type, payload: { ...draft, ...draftToPayload(type, draft), options: type === 'poll' ? draft.options : undefined } }

    const isImageUrl = uploadedUrl && uploadedUrl.match(/\.(jpg|jpeg|png|gif|webp)$/i)

    return (
        <div className="grid gap-6 lg:grid-cols-2">
            {/* Left: Form */}
            <div className="bg-card rounded-xl border border-border/60 overflow-hidden">
                {/* onSubmit, not action: a form action resets the fields, which loses the owner's typing when the save fails */}
                <form
                    onSubmit={(e) => {
                        e.preventDefault()
                        void handleSubmit(new FormData(e.currentTarget))
                    }}
                >
                    <div className="p-4 sm:p-5 space-y-5">
                        {/* Template Name */}
                        <div className="space-y-1.5">
                            <Label htmlFor="name" className="text-sm font-medium">
                                Template Name <span className="text-red-500">*</span>
                            </Label>
                            <Input
                                id="name"
                                name="name"
                                placeholder="e.g., Welcome Message"
                                defaultValue={template?.name}
                                required
                                disabled={isPending}
                                className="h-9"
                            />
                        </div>

                        {/* Description */}
                        <div className="space-y-1.5">
                            <Label htmlFor="description" className="text-sm font-medium">
                                Description <span className="text-xs text-muted-foreground">(optional)</span>
                            </Label>
                            <Input
                                id="description"
                                name="description"
                                placeholder="Brief description of this template"
                                defaultValue={template?.description || ''}
                                disabled={isPending}
                                className="h-9"
                            />
                        </div>

                        <TemplateTypePicker value={type} onChange={changeType} disabled={isPending} />

                        {type !== 'text' && <TemplateTypeFields type={type} draft={draft} onChange={setDraft} disabled={isPending} />}

                        {/* Message Body */}
                        <div className="space-y-1.5">
                            <Label htmlFor="message_body" className="text-sm font-medium">
                                {type === 'text' ? (
                                    <>Message Body <span className="text-red-500">*</span></>
                                ) : (
                                    <>Message before the {itemLabel} <span className="text-xs text-muted-foreground">(optional, sent first)</span></>
                                )}
                            </Label>
                            <Textarea
                                id="message_body"
                                name="message_body"
                                placeholder={type === 'text' ? "Hi {{name}}, welcome to {{company_name}}! 🎉" : "Hi {{name}}, quick question for you 👇"}
                                value={messageBody}
                                onChange={(e) => setMessageBody(e.target.value)}
                                disabled={isPending}
                                rows={type === 'text' ? 5 : 3}
                                className="font-mono text-sm resize-none"
                            />
                            <p className="text-[10px] text-muted-foreground">
                                Use {'{{name}}'}, {'{{company_name}}'}, {'{{phone_number}}'} for personalization
                            </p>
                        </div>

                        {/* Media Attachment (plain messages only) */}
                        {type === 'text' && (
                        <div className="space-y-3">
                            <Label className="text-sm font-medium">Media Attachment</Label>

                            <div className="border-2 border-dashed rounded-lg p-4 hover:border-primary/50 transition-colors">
                                <input
                                    type="file"
                                    id="file-upload"
                                    className="hidden"
                                    accept="image/*,.pdf,.doc,.docx"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0]
                                        if (file) handleFileUpload(file)
                                    }}
                                    disabled={isPending || isUploading}
                                />
                                <label
                                    htmlFor="file-upload"
                                    className="flex flex-col items-center justify-center cursor-pointer"
                                >
                                    {isUploading ? (
                                        <>
                                            <Loader2 className="h-6 w-6 text-primary animate-spin mb-1" />
                                            <p className="text-xs text-muted-foreground">Uploading...</p>
                                        </>
                                    ) : (
                                        <>
                                            <Upload className="h-6 w-6 text-muted-foreground mb-1" />
                                            <p className="text-xs font-medium">Click to upload</p>
                                            <p className="text-[10px] text-muted-foreground">
                                                Images, PDFs (max 5MB)
                                            </p>
                                        </>
                                    )}
                                </label>
                            </div>

                            {/* Media Preview */}
                            {uploadedUrl && (
                                <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-lg">
                                    {isImageUrl ? (
                                        <ImageIcon className="h-4 w-4 text-emerald-600 shrink-0" />
                                    ) : (
                                        <FileText className="h-4 w-4 text-blue-600 shrink-0" />
                                    )}
                                    <p className="text-xs text-muted-foreground truncate flex-1">{uploadedUrl}</p>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="h-6 w-6 shrink-0"
                                        onClick={() => setUploadedUrl('')}
                                    >
                                        <X className="h-3 w-3" />
                                    </Button>
                                </div>
                            )}
                        </div>
                        )}
                    </div>

                    {/* Footer */}
                    <div className="px-4 sm:px-5 py-3 border-t border-border/60 bg-gray-50/50 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <Button type="submit" disabled={isPending} size="sm" className="gap-1.5 h-8 text-xs">
                            {isPending ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <Save className="h-3.5 w-3.5" />
                            )}
                            {isEditMode ? 'Update' : 'Create'} Template
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => router.back()}
                            disabled={isPending}
                            className="h-8 text-xs"
                        >
                            Cancel
                        </Button>
                    </div>
                </form>
            </div>

            {/* Right: Phone Preview - Hidden on mobile, shown on large screens */}
            <div className="hidden lg:flex items-start justify-center pt-4">
                <div className="sticky top-24">
                    <WhatsAppPhonePreview
                        message={messageBody}
                        mediaUrl={type === 'text' ? uploadedUrl || null : null}
                        item={previewItem}
                    />
                </div>
            </div>

            {/* Mobile Preview - Shown only on mobile/tablet */}
            <div className="lg:hidden">
                <div className="bg-card rounded-xl border border-border/60 p-4">
                    <h3 className="text-sm font-semibold text-foreground mb-3">Preview</h3>
                    <div className="flex justify-center">
                        <WhatsAppPhonePreview
                            message={messageBody}
                            mediaUrl={type === 'text' ? uploadedUrl || null : null}
                            item={previewItem}
                        />
                    </div>
                </div>
            </div>
        </div>
    )
}
