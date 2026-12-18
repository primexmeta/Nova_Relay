import { getWhatsAppAudienceById, getWhatsAppContacts } from "@/app/whatsapp-actions"
import { WhatsAppContactImporter } from "@/components/whatsapp-contact-importer"
import { WhatsAppContactCreator } from "@/components/whatsapp-contact-creator"
import { WhatsAppContactsTable } from "@/components/whatsapp-contacts-table"
import { WhatsAppGroupSelector } from "@/components/whatsapp-group-selector"
import { WhatsAppExportButton } from "@/components/whatsapp-export-button"
import { getSelectedGroups } from "@/app/whatsapp-group-selection-actions"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Users, Upload, UserPlus, Calendar, Hash, CheckCircle2, XCircle, UsersRound } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"

// Force dynamic rendering to avoid build-time schema cache issues
export const dynamic = 'force-dynamic'

export default async function WhatsAppAudienceDetailPage({
  params,
}: {
  params: Promise<{ audienceId: string }>
}) {
  const { audienceId } = await params
  const [audience, contacts, selectedGroups] = await Promise.all([
    getWhatsAppAudienceById(audienceId),
    getWhatsAppContacts(audienceId),
    getSelectedGroups(audienceId),
  ])

  const subscribedCount = contacts.filter(c => c.subscription_status === 'subscribed').length
  const unsubscribedCount = contacts.filter(c => c.subscription_status === 'unsubscribed').length
  const selectedGroupsData = selectedGroups.success ? selectedGroups.data : []

  return (
    <div className="w-full space-y-5">
      {/* Compact Hero Header */}
      <div className="relative overflow-hidden rounded-xl nova-hero p-4">
        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Ccircle cx='30' cy='30' r='20' stroke='rgba(255,255,255,0.1)' fill='none'/%3E%3C/svg%3E\")" }}></div>
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
              <Users className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white truncate flex items-center gap-2">
                {audience.name}
                {audience.is_default && <span className="text-[10px] font-semibold uppercase tracking-wide rounded-full bg-white/20 px-2 py-0.5">Default</span>}
              </h1>
              <p className="text-white/80 text-sm truncate">{audience.description || 'No description'}</p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            {/* Export Button - Only for non-group audiences with contacts */}
            {!audience.is_group && contacts.length > 0 && (
              <WhatsAppExportButton contacts={contacts} audienceName={audience.name} />
            )}
            
            {/* Add Contacts/Groups Dialog */}
            <Dialog>
              <DialogTrigger asChild>
                <Button size="sm" className="gap-1.5 font-medium bg-white text-[#25D366] hover:bg-white/90 shadow-sm h-8 text-xs">
                  {audience.is_group ? (
                    <>
                      <UsersRound className="h-3.5 w-3.5" />Add Groups
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-3.5 w-3.5" />Add Contacts
                    </>
                  )}
                </Button>
              </DialogTrigger>
            <DialogContent className="sm:max-w-150 max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <div className="flex items-center gap-3 mb-1">
                  <div className="h-10 w-10 rounded-xl bg-linear-to-br from-[#25D366]/10 to-[#25D366]/10 flex items-center justify-center">
                    {audience.is_group ? (
                      <UsersRound className="h-5 w-5 text-[#25D366]" />
                    ) : (
                      <UserPlus className="h-5 w-5 text-[#25D366]" />
                    )}
                  </div>
                  <div>
                    <DialogTitle className="text-lg">
                      {audience.is_group ? 'Select WhatsApp Groups' : 'Add Contacts'}
                    </DialogTitle>
                    <DialogDescription className="text-xs">
                      {audience.is_group ? 'Choose groups for this audience' : 'Import from CSV or add manually'}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              {audience.is_group ? (
                <div className="mt-3">
                  <WhatsAppGroupSelector audienceId={audienceId} />
                </div>
              ) : (
                <Tabs defaultValue="import" className="mt-3">
                  <TabsList className="grid w-full grid-cols-2 h-9">
                    <TabsTrigger value="import" className="gap-1.5 text-xs">
                      <Upload className="h-3.5 w-3.5" />
                      Import CSV
                    </TabsTrigger>
                    <TabsTrigger value="single" className="gap-1.5 text-xs">
                      <UserPlus className="h-3.5 w-3.5" />
                      Add Single
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent value="import" className="mt-4">
                    <WhatsAppContactImporter audienceId={audienceId} />
                  </TabsContent>
                  <TabsContent value="single" className="mt-4">
                    <WhatsAppContactCreator audienceId={audienceId} />
                  </TabsContent>
                </Tabs>
              )}
            </DialogContent>
          </Dialog>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
        {audience.is_group ? (
          <>
            <div className="bg-card rounded-xl border border-border/60 p-4 hover:border-blue-200 transition-colors">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-blue-50 flex items-center justify-center">
                  <UsersRound className="h-4.5 w-4.5 text-blue-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground tracking-tight">{selectedGroupsData.length}</p>
                  <p className="text-xs text-muted-foreground">Total Groups</p>
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl border border-border/60 p-4 hover:border-emerald-200 transition-colors">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-emerald-50 flex items-center justify-center">
                  <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground tracking-tight">{selectedGroupsData.length}</p>
                  <p className="text-xs text-muted-foreground">Active</p>
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl border border-border/60 p-4 hover:border-teal-200 transition-colors">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-teal-50 flex items-center justify-center">
                  <Users className="h-4.5 w-4.5 text-teal-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground tracking-tight">-</p>
                  <p className="text-xs text-muted-foreground">Members</p>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="bg-card rounded-xl border border-border/60 p-4 hover:border-blue-200 transition-colors">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-blue-50 flex items-center justify-center">
                  <Users className="h-4.5 w-4.5 text-blue-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground tracking-tight">{contacts.length}</p>
                  <p className="text-xs text-muted-foreground">Total Contacts</p>
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl border border-border/60 p-4 hover:border-emerald-200 transition-colors">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-emerald-50 flex items-center justify-center">
                  <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground tracking-tight">{subscribedCount}</p>
                  <p className="text-xs text-muted-foreground">Subscribed</p>
                </div>
              </div>
            </div>
            <div className="bg-card rounded-xl border border-border/60 p-4 hover:border-red-200 transition-colors">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-red-50 flex items-center justify-center">
                  <XCircle className="h-4.5 w-4.5 text-red-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground tracking-tight">{unsubscribedCount}</p>
                  <p className="text-xs text-muted-foreground">Unsubscribed</p>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Audience Info Bar */}
      <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs text-muted-foreground bg-gray-50/80 rounded-lg px-3 sm:px-4 py-2.5 border border-border/40">
        <div className="flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5" />
          <span>Created {new Date(audience.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
        </div>
        <div className="h-3 w-px bg-border"></div>
        <div className="flex items-center gap-1.5">
          <Hash className="h-3.5 w-3.5" />
          <span className="font-mono">ID: {audienceId.slice(0, 8)}</span>
        </div>
      </div>

      {/* Group Selector for Group-type Audiences */}
      {audience.is_group && (
        <div className="bg-card rounded-xl border border-border/60 overflow-hidden">
          <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-foreground">WhatsApp Groups</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {selectedGroupsData.length} {selectedGroupsData.length === 1 ? 'group' : 'groups'} selected
              </p>
            </div>
          </div>
          {selectedGroupsData.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 px-4">
              <div className="h-14 w-14 rounded-full bg-gray-100 flex items-center justify-center mb-4">
                <UsersRound className="h-7 w-7 text-gray-400" />
              </div>
              <h3 className="text-base font-semibold text-foreground mb-1">No groups selected yet</h3>
              <p className="text-sm text-muted-foreground text-center max-w-sm mb-4">
                Add WhatsApp groups to start messaging this audience
              </p>
              <Dialog>
                <DialogTrigger asChild>
                  <Button size="sm" className="gap-1.5 h-8 text-xs bg-gradient-to-r from-[#25D366] to-[#25D366] hover:opacity-90">
                    <UsersRound className="h-3.5 w-3.5" />Add Groups
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
                  <DialogHeader>
                    <div className="flex items-center gap-3 mb-1">
                      <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#25D366]/10 to-[#25D366]/10 flex items-center justify-center">
                        <UsersRound className="h-5 w-5 text-[#25D366]" />
                      </div>
                      <div>
                        <DialogTitle className="text-lg">Select WhatsApp Groups</DialogTitle>
                        <DialogDescription className="text-xs">Choose groups for this audience</DialogDescription>
                      </div>
                    </div>
                  </DialogHeader>
                  <div className="mt-3">
                    <WhatsAppGroupSelector audienceId={audienceId} />
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          ) : (
            <div className="p-4">
              <div className="grid gap-3">
                {selectedGroupsData.map((group) => (
                  <div
                    key={group.id}
                    className="flex items-center justify-between p-3 rounded-lg border border-blue-200 bg-blue-50/50"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-lg bg-blue-100 flex items-center justify-center">
                        <UsersRound className="h-4 w-4 text-blue-600" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground">{group.group_name || 'Unknown Group'}</p>
                        <p className="text-xs text-muted-foreground font-mono">{group.group_id}</p>
                      </div>
                    </div>
                    <Badge variant="default" className="bg-blue-600">Connected</Badge>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Contacts Table - Only for non-group audiences */}
      {!audience.is_group && (
        <div className="bg-card rounded-xl border border-border/60 overflow-hidden">
          <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">Contacts</h2>
            <div className="text-xs text-muted-foreground">{contacts.length} total</div>
          </div>

          {contacts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 px-4">
              <div className="h-14 w-14 rounded-full bg-gray-100 flex items-center justify-center mb-4">
                <Users className="h-7 w-7 text-gray-400" />
              </div>
              <h3 className="text-base font-semibold text-foreground mb-1">No contacts yet</h3>
              <p className="text-sm text-muted-foreground text-center max-w-sm mb-4">
                Add contacts to start messaging this audience
              </p>
              <Dialog>
                <DialogTrigger asChild>
                  <Button size="sm" className="gap-1.5 h-8 text-xs bg-gradient-to-r from-[#25D366] to-[#25D366] hover:opacity-90">
                    <UserPlus className="h-3.5 w-3.5" />Add Contacts
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
                  <DialogHeader>
                    <div className="flex items-center gap-3 mb-1">
                      <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#25D366]/10 to-[#25D366]/10 flex items-center justify-center">
                        <UserPlus className="h-5 w-5 text-[#25D366]" />
                      </div>
                      <div>
                        <DialogTitle className="text-lg">Add Contacts</DialogTitle>
                        <DialogDescription className="text-xs">Import from CSV or add manually</DialogDescription>
                      </div>
                    </div>
                  </DialogHeader>
                  <Tabs defaultValue="import" className="mt-3">
                    <TabsList className="grid w-full grid-cols-2 h-9">
                      <TabsTrigger value="import" className="gap-1.5 text-xs">
                        <Upload className="h-3.5 w-3.5" />Import CSV
                      </TabsTrigger>
                      <TabsTrigger value="single" className="gap-1.5 text-xs">
                        <UserPlus className="h-4 w-4" />Add Single
                      </TabsTrigger>
                    </TabsList>
                    <TabsContent value="import" className="mt-4">
                      <WhatsAppContactImporter audienceId={audienceId} />
                    </TabsContent>
                    <TabsContent value="single" className="mt-4">
                      <WhatsAppContactCreator audienceId={audienceId} />
                    </TabsContent>
                  </Tabs>
                </DialogContent>
              </Dialog>
            </div>
          ) : (
            <div className="p-4">
              <WhatsAppContactsTable contacts={contacts} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
