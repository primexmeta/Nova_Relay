"use client"

import { useState, useTransition, useMemo } from "react"
import { toast } from "sonner"
import { importWhatsAppContacts } from "@/app/whatsapp-actions"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Upload, FileText, Loader2, AlertCircle } from "lucide-react"

export function WhatsAppContactImporter({ audienceId }: { audienceId: string }) {
  const [isPending, startTransition] = useTransition()
  const [csvData, setCsvData] = useState("")

  function parseCSV(text: string) {
    const lines = text.trim().split('\n')
    const contacts: Array<{ phone_number: string; name?: string; company_name?: string; source?: string }> = []

    // Skip header row if it exists
    const startIndex = lines[0]?.toLowerCase().includes('name') || lines[0]?.toLowerCase().includes('phone') ? 1 : 0

    for (let i = startIndex; i < lines.length; i++) {
      const line = lines[i].trim()
      if (!line) continue

      const parts = line.split(',').map(p => p.trim())
      // New format: name, company_name, phone_number, source
      const name = parts[0]
      const company_name = parts[1]
      const phone_number = parts[2]
      const source = parts[3]

      if (phone_number) {
        contacts.push({
          phone_number,
          name: name || undefined,
          company_name: company_name || undefined,
          source: source || undefined,
        })
      }
    }

    return contacts
  }

  // Memoize contact count to avoid re-parsing on every render
  const contactCount = useMemo(() => {
    if (!csvData.trim()) return 0
    const lines = csvData.trim().split('\n').filter(l => l.trim())
    const hasHeader = lines[0]?.toLowerCase().includes('name') || lines[0]?.toLowerCase().includes('phone')
    return hasHeader ? Math.max(0, lines.length - 1) : lines.length
  }, [csvData])

  function handleImport() {
    if (!csvData.trim()) {
      toast.error("Please paste some data to import")
      return
    }

    const contacts = parseCSV(csvData)

    if (contacts.length === 0) {
      toast.error("No valid contacts found in the data")
      return
    }

    startTransition(async () => {
      const result = await importWhatsAppContacts(audienceId, contacts)
      if (result.error) {
        toast.error(result.error)
      } else {
        toast.success(result.success)
        setCsvData("")
      }
    })
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="csv-data">Paste CSV Data</Label>
          {contactCount > 0 && (
            <span className="text-xs font-medium text-primary">
              {contactCount} contact{contactCount !== 1 ? 's' : ''} detected
            </span>
          )}
        </div>
        <div className="relative">
          <Textarea
            id="csv-data"
            placeholder="name, company_name, phone_number, source&#10;John Doe, Acme Inc, +1234567890, LinkedIn&#10;Jane Smith, Tech Corp, +9876543210, Facebook Ads"
            value={csvData}
            onChange={(e) => setCsvData(e.target.value)}
            disabled={isPending}
            className="font-mono text-xs resize-none min-h-[200px] max-h-[400px] overflow-y-auto"
          />
          {csvData.length > 10000 && (
            <div className="absolute top-2 right-2 flex items-center gap-1 text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded border border-amber-200">
              <AlertCircle className="h-3 w-3" />
              <span>Large dataset</span>
            </div>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Format: name, company_name, phone_number, source (one per line)
        </p>
      </div>

      <div className="p-3 border rounded-lg bg-muted/30">
        <div className="flex items-start gap-2">
          <FileText className="h-4 w-4 text-muted-foreground mt-0.5 flex-shrink-0" />
          <div className="space-y-1 text-xs">
            <p className="font-medium">CSV Format:</p>
            <ul className="list-disc list-inside text-muted-foreground space-y-0.5">
              <li>Column order: name, company_name, phone_number, source</li>
              <li>Phone number with country code (required)</li>
              <li>Name, company, and source are optional</li>
              <li>Header row auto-detected and skipped</li>
            </ul>
          </div>
        </div>
      </div>

      <Button onClick={handleImport} disabled={isPending || !csvData.trim()} className="w-full">
        {isPending ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Importing...
          </>
        ) : (
          <>
            <Upload className="mr-2 h-4 w-4" />
            Import {contactCount > 0 ? `${contactCount} Contact${contactCount !== 1 ? 's' : ''}` : 'Contacts'}
          </>
        )}
      </Button>
    </div>
  )
}
