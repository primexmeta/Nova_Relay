"use client"

import { useState, useTransition } from "react"
import { updateWhatsAppCampaignStatus } from "@/app/whatsapp-actions"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { ChevronDown, Loader2 } from "lucide-react"
import { toast } from "sonner"

interface WhatsAppCampaignStatusProps {
  campaignId: string
  currentStatus: string
}

const STATUS_OPTIONS = [
  { value: "active", label: "Active", color: "bg-green-500/10 text-green-600" },
  { value: "inactive", label: "Inactive", color: "bg-gray-500/10 text-gray-600" },
  { value: "completed", label: "Completed", color: "bg-blue-500/10 text-blue-600" },
  { value: "paused", label: "Paused", color: "bg-yellow-500/10 text-yellow-600" },
]

export function WhatsAppCampaignStatus({ 
  campaignId, 
  currentStatus 
}: WhatsAppCampaignStatusProps) {
  const [isPending, startTransition] = useTransition()
  const [status, setStatus] = useState(currentStatus)

  const handleStatusChange = (newStatus: string) => {
    startTransition(async () => {
      const result = await updateWhatsAppCampaignStatus(campaignId, newStatus)
      
      if (result.error) {
        toast.error(result.error)
      } else {
        setStatus(newStatus)
        toast.success(result.success)
      }
    })
  }

  const currentStatusOption = STATUS_OPTIONS.find(opt => opt.value === status)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={isPending}>
        <Button 
          variant="outline" 
          size="sm"
          className="gap-2"
        >
          {isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              <Badge className={currentStatusOption?.color || ""}>
                {currentStatusOption?.label || status}
              </Badge>
              <ChevronDown className="h-4 w-4" />
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {STATUS_OPTIONS.map((option) => (
          <DropdownMenuItem
            key={option.value}
            onClick={() => handleStatusChange(option.value)}
            disabled={option.value === status}
          >
            <Badge className={option.color}>
              {option.label}
            </Badge>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
