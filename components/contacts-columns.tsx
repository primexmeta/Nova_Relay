"use client"

import { ColumnDef } from "@tanstack/react-table"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ArrowUpDown, CheckCircle2, XCircle, Tag } from "lucide-react"

// This type defines the shape of our data, including the nested audience name from the database join.
export type ContactWithAudience = {
  id: string
  email: string
  company_name: string | null
  status: string | null
  subscription_status: string | null
  source: string | null
  created_at: string
  audiences: { name: string } | null 
}

export const columns: ColumnDef<ContactWithAudience>[] = [
  {
    accessorKey: "email",
    header: ({ column }) => (
      <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}>
        Email <ArrowUpDown className="ml-2 h-4 w-4" />
      </Button>
    ),
  },
  {
    accessorKey: "company_name",
    header: ({ column }) => (
       <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}>
        Company Name <ArrowUpDown className="ml-2 h-4 w-4" />
      </Button>
    ),
  },
  // The new Audience column
  {
    accessorKey: "audiences.name",
    header: ({ column }) => (
       <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}>
        Category <ArrowUpDown className="ml-2 h-4 w-4" />
      </Button>
    ),
     cell: ({ row }) => {
        // We access the nested name property for display.
        const audienceName = row.original.audiences?.name;
        return <span>{audienceName || 'N/A'}</span>
    }
  },
  {
    accessorKey: "subscription_status",
    header: ({ column }) => (
      <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}>
        Subscription <ArrowUpDown className="ml-2 h-4 w-4" />
      </Button>
    ),
    cell: ({ row }) => {
      const subscriptionStatus = row.getValue("subscription_status") as string
      const isSubscribed = subscriptionStatus === 'subscribed'
      return (
        <Badge 
          variant={isSubscribed ? "default" : "secondary"}
          className="gap-1.5 text-xs"
        >
          {isSubscribed ? (
            <>
              <CheckCircle2 className="h-3 w-3" />
              Subscribed
            </>
          ) : (
            <>
              <XCircle className="h-3 w-3" />
              Unsubscribed
            </>
          )}
        </Badge>
      )
    }
  },
  {
    accessorKey: "source",
    header: ({ column }) => (
      <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}>
        Source <ArrowUpDown className="ml-2 h-4 w-4" />
      </Button>
    ),
    cell: ({ row }) => {
      const source = row.getValue("source") as string | null
      if (!source) {
        return <span className="text-sm text-muted-foreground">—</span>
      }
      return (
        <Badge variant="outline" className="gap-1.5 text-xs">
          <Tag className="h-3 w-3" />
          {source}
        </Badge>
      )
    }
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => {
      const status = row.getValue("status") as string
      const color = status === 'new' ? 'bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-200' : 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200'
      return <span className={`px-2 py-1 text-xs font-medium rounded-full ${color}`}>{status}</span>
    }
  },
  {
    accessorKey: "created_at",
    header: ({ column }) => (
       <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}>
        Imported On <ArrowUpDown className="ml-2 h-4 w-4" />
      </Button>
    ),
    cell: ({ row }) => {
      const date = new Date(row.getValue("created_at"))
      // Formats the date to DD/MM/YYYY for the "en-IN" locale
      return <div className="text-sm text-muted-foreground">{date.toLocaleDateString("en-IN")}</div>
    },
  },
]