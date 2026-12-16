"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { fetchWhatsAppGroups } from "@/app/whatsapp-auth-actions"
import { Users, RefreshCw, AlertCircle } from "lucide-react"
import { toast } from "sonner"
import { WhatsAppLogConfigDialog } from "@/components/whatsapp-log-config-dialog"

interface WhatsAppGroup {
  id: string
  name: string
}

export default function WhatsAppGroupsPage() {
  const [groups, setGroups] = useState<WhatsAppGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [count, setCount] = useState(0)

  const loadGroups = async () => {
    setLoading(true)
    setError(null)
    
    try {
      const result = await fetchWhatsAppGroups()
      
      if (result.success) {
        setGroups(result.groups)
        setCount(result.count)
        toast.success(`Loaded ${result.count} groups`)
      } else {
        setError(result.error || "Failed to load groups")
        toast.error(result.error || "Failed to load groups")
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Unknown error"
      setError(errorMessage)
      toast.error("Failed to load groups")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the groups once on mount
    loadGroups()
  }, [])

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">WhatsApp Groups</h1>
          <p className="text-muted-foreground">
            View and manage your WhatsApp groups
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <WhatsAppLogConfigDialog groups={groups} />
          <Button onClick={loadGroups} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Stats Card */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Groups</CardTitle>
          <Users className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{count}</div>
          <p className="text-xs text-muted-foreground">
            Connected WhatsApp groups
          </p>
        </CardContent>
      </Card>

      {/* Error State */}
      {error && (
        <Card className="border-destructive">
          <CardHeader>
            <CardTitle className="flex items-center text-destructive">
              <AlertCircle className="mr-2 h-5 w-5" />
              Error Loading Groups
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button 
              onClick={loadGroups} 
              variant="outline" 
              className="mt-4"
              disabled={loading}
            >
              Try Again
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Groups Table */}
      {!error && (
        <Card>
          <CardHeader>
            <CardTitle>Groups List</CardTitle>
            <CardDescription>
              All WhatsApp groups fetched from the API
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : groups.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <Users className="h-12 w-12 text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold mb-2">No Groups Found</h3>
                <p className="text-sm text-muted-foreground max-w-sm">
                  No WhatsApp groups are currently available. Make sure your WhatsApp is connected and you have joined groups.
                </p>
              </div>
            ) : (
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-25">#</TableHead>
                      <TableHead>Group Name</TableHead>
                      <TableHead>Group ID</TableHead>
                      <TableHead className="text-right">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {groups.map((group, index) => (
                      <TableRow key={group.id}>
                        <TableCell className="font-medium">{index + 1}</TableCell>
                        <TableCell className="font-medium">{group.name}</TableCell>
                        <TableCell className="font-mono text-sm text-muted-foreground">
                          {group.id}
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge variant="default" className="bg-green-500">
                            Connected
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Info Card */}
      <Card className="bg-muted">
        <CardHeader>
          <CardTitle className="text-sm">API Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Endpoint:</span>
            <code className="text-xs">GET /v1/groups</code>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Authentication:</span>
            <Badge variant="outline">Bearer Token</Badge>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Auto-refresh:</span>
            <Badge variant="outline">Every 28 minutes</Badge>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
