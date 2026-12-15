"use client"

import { Button } from "@/components/ui/button"
import { Download } from "lucide-react"
import { toast } from "sonner"

interface WhatsAppContact {
  id: string
  phone_number: string
  name: string | null
  company_name: string | null
  status: string | null
  custom_fields: Record<string, unknown> | null
  audience_id: string | null
  subscription_status: string
  source: string | null
  created_at: string
}

interface WhatsAppExportButtonProps {
  contacts: WhatsAppContact[]
  audienceName: string
}

export function WhatsAppExportButton({ contacts, audienceName }: WhatsAppExportButtonProps) {
  const handleExport = () => {
    if (contacts.length === 0) {
      toast.error("No contacts to export")
      return
    }

    // Parse phone number to extract country code and local number
    const parsePhoneNumber = (phone: string) => {
      // Remove any non-digit characters except leading +
      const cleanPhone = phone.replace(/[^\d+]/g, '')
      
      // Check if it starts with + or has country code
      if (cleanPhone.startsWith('+')) {
        // Full international format
        const digitsOnly = cleanPhone.replace('+', '')
        // Assume first 1-3 digits are country code (common patterns)
        // India: 91, US: 1, UK: 44, etc.
        if (digitsOnly.startsWith('91') && digitsOnly.length > 10) {
          return {
            fullPhone: cleanPhone.replace('+', ''),
            phoneNumber: digitsOnly.substring(2),
            countryCode: '91'
          }
        } else if (digitsOnly.startsWith('1') && digitsOnly.length === 11) {
          return {
            fullPhone: cleanPhone.replace('+', ''),
            phoneNumber: digitsOnly.substring(1),
            countryCode: '1'
          }
        } else if (digitsOnly.length > 10) {
          // Generic: assume first 2 digits are country code
          return {
            fullPhone: cleanPhone.replace('+', ''),
            phoneNumber: digitsOnly.substring(2),
            countryCode: digitsOnly.substring(0, 2)
          }
        }
      }
      
      // Check if phone is 12+ digits (likely has country code embedded)
      const digitsOnly = cleanPhone.replace(/\D/g, '')
      if (digitsOnly.startsWith('91') && digitsOnly.length > 10) {
        return {
          fullPhone: digitsOnly,
          phoneNumber: digitsOnly.substring(2),
          countryCode: '91'
        }
      }
      
      // Default: treat as local number, assume India country code
      return {
        fullPhone: '',
        phoneNumber: digitsOnly,
        countryCode: '91'
      }
    }

    // Build CSV rows
    const headers = ['Name', 'Full Phone Number', 'Phone Number', 'Country Code', 'Email', 'Appointment Time', 'WhatsApp Opted']
    
    const rows = contacts.map(contact => {
      const parsed = parsePhoneNumber(contact.phone_number)
      const customFields = contact.custom_fields || {}
      
      // Extract email and appointment from custom_fields if available
      const email = customFields.email || ''
      const appointmentTime = customFields.appointment_time || customFields.appointmentTime || ''
      
      // WhatsApp Opted based on subscription status
      const whatsappOpted = contact.subscription_status === 'subscribed' ? 'TRUE' : 'FALSE'
      
      return [
        contact.company_name || '',
        parsed.fullPhone || contact.phone_number.replace(/[^\d]/g, ''),
        '',
        '',
        email,
        appointmentTime,
        whatsappOpted
      ]
    })

    // Convert to CSV string
    const escapeCSV = (value: string) => {
      if (value.includes(',') || value.includes('"') || value.includes('\n')) {
        return `"${value.replace(/"/g, '""')}"`
      }
      return value
    }

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => escapeCSV(String(cell))).join(','))
    ].join('\n')

    // Create and download file
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${audienceName}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)

    toast.success(`Exported ${contacts.length} contacts to ${audienceName}.csv`)
  }

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleExport}
      className="gap-1.5 h-8 text-xs"
      disabled={contacts.length === 0}
    >
      <Download className="h-3.5 w-3.5" />
      Export CSV
    </Button>
  )
}
