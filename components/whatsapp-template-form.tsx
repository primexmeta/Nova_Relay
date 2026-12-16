"use client"

import { useTransition, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { createWhatsAppTemplate, updateWhatsAppTemplate, uploadWhatsAppMedia } from "@/app/whatsapp-actions"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Loader2, Save, Upload, Image as ImageIcon, FileText, X, Link as LinkIcon } from "lucide-react"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"

type WhatsAppTemplate = {
  id?: string
  name: string
  description?: string | null
  message_body: string
  media_url?: string | null
}

export function WhatsAppTemplateForm({
  template,
  isEditMode = false
}: {
  template?: WhatsAppTemplate
  isEditMode?: boolean
}) {
  const [isPending, startTransition] = useTransition()
  const [isUploading, setIsUploading] = useState(false)
  const [uploadedUrl, setUploadedUrl] = useState(template?.media_url || '')
  const router = useRouter()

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
    if (uploadedUrl) {
      formData.set('media_url', uploadedUrl)
    }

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

  const isImageUrl = uploadedUrl && uploadedUrl.match(/\.(jpg|jpeg|png|gif|webp)$/i)

  return (
    <div className="border rounded-xl overflow-hidden">
      <form action={handleSubmit}>
        <div className="p-6 space-y-6">
          {/* Template Name */}
          <div className="space-y-2">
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
            />
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="description" className="text-sm font-medium">Description</Label>
            <Input
              id="description"
              name="description"
              placeholder="Brief description of this template"
              defaultValue={template?.description || ''}
              disabled={isPending}
            />
            <p className="text-xs text-muted-foreground">
              Help identify the purpose of this template
            </p>
          </div>

          {/* Message Body */}
          <div className="space-y-2">
            <Label htmlFor="message_body" className="text-sm font-medium">Message Body</Label>
            <Textarea
              id="message_body"
              name="message_body"
              placeholder="Hi {{name}}, welcome to {{company_name}}! 🎉"
              defaultValue={template?.message_body}
              disabled={isPending}
              rows={6}
              className="font-mono text-sm resize-none"
            />
            <p className="text-xs text-muted-foreground">
              Use {'{{name}}'}, {'{{company_name}}'}, {'{{phone_number}}'} for personalization
            </p>
          </div>

          {/* Media Attachment */}
          <div className="space-y-4">
            <Label className="text-sm font-medium">Media Attachment</Label>

            <Tabs defaultValue="url" className="w-full">
              <TabsList className="grid w-full grid-cols-2 max-w-xs">
                <TabsTrigger value="url" className="gap-2 text-xs">
                  <LinkIcon className="h-3.5 w-3.5" />
                  URL
                </TabsTrigger>
                <TabsTrigger value="upload" className="gap-2 text-xs">
                  <Upload className="h-3.5 w-3.5" />
                  Upload
                </TabsTrigger>
              </TabsList>

              <TabsContent value="url" className="mt-4">
                <Input
                  type="url"
                  placeholder="https://example.com/image.jpg"
                  value={uploadedUrl}
                  onChange={(e) => setUploadedUrl(e.target.value)}
                  disabled={isPending}
                />
              </TabsContent>

              <TabsContent value="upload" className="mt-4">
                <div className="border-2 border-dashed rounded-lg p-6 hover:border-primary/50 transition-colors">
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
                        <Loader2 className="h-8 w-8 text-primary animate-spin mb-2" />
                        <p className="text-sm text-muted-foreground">Uploading...</p>
                      </>
                    ) : (
                      <>
                        <Upload className="h-8 w-8 text-muted-foreground mb-2" />
                        <p className="text-sm font-medium">Click to upload</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          Images, PDFs, Documents (max 5MB)
                        </p>
                      </>
                    )}
                  </label>
                </div>
              </TabsContent>
            </Tabs>

            {/* Media Preview */}
            {uploadedUrl && (
              <div className="flex items-start gap-3 p-3 bg-muted/50 rounded-lg">
                {isImageUrl ? (
                  <ImageIcon className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <FileText className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-emerald-600">Media attached</p>
                  <p className="text-xs text-muted-foreground truncate">{uploadedUrl}</p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0"
                  onClick={() => setUploadedUrl('')}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            )}

            {/* Image Preview */}
            {isImageUrl && (
              <div className="rounded-lg overflow-hidden border">
                {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded file served by this app; next/image adds nothing here */}
                <img
                  src={uploadedUrl}
                  alt="Preview"
                  className="w-full h-auto max-h-64 object-contain bg-muted"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none'
                  }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t bg-muted/30 flex items-center gap-3">
          <Button type="submit" disabled={isPending} className="gap-2">
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {isEditMode ? 'Update' : 'Create'} Template
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => router.back()}
            disabled={isPending}
          >
            Cancel
          </Button>
        </div>
      </form>
    </div>
  )
}
