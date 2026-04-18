import { getSmsAudienceById, getSmsContacts } from "@/app/sms-actions"
import { SmsContactImporter } from "@/components/sms-contact-importer"
import { SmsContactCreator } from "@/components/sms-contact-creator"
import { SmsContactsTable } from "@/components/sms-contacts-table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Users, UserPlus, Upload, Calendar } from "lucide-react"
import {
    Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export const dynamic = "force-dynamic"

export default async function SmsAudienceDetailPage({
    params,
}: {
    params: Promise<{ audienceId: string }>
}) {
    const { audienceId } = await params
    const [audience, contacts] = await Promise.all([
        getSmsAudienceById(audienceId),
        getSmsContacts(audienceId),
    ])

    const subscribedCount = contacts.filter(c => c.subscription_status === "subscribed").length
    const unsubscribedCount = contacts.filter(c => c.subscription_status !== "subscribed").length

    return (
        <div className="w-full space-y-5">
            {/* Hero Header */}
            <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 p-4">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.12),transparent_70%)]" />
                <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
                            <Users className="h-5 w-5 text-white" />
                        </div>
                        <div className="min-w-0">
                            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white truncate">{audience.name}</h1>
                            <p className="text-white/80 text-sm truncate">{audience.description || "No description"}</p>
                        </div>
                    </div>
                    {/* Add Contacts Dialog */}
                    <Dialog>
                        <DialogTrigger asChild>
                            <Button size="sm" className="gap-1.5 font-medium bg-white text-violet-700 hover:bg-white/90 shadow-sm h-8 text-xs">
                                <UserPlus className="h-3.5 w-3.5" />Add Contacts
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
                            <DialogHeader>
                                <div className="flex items-center gap-3 mb-1">
                                    <div className="h-10 w-10 rounded-xl bg-violet-500/10 flex items-center justify-center">
                                        <UserPlus className="h-5 w-5 text-violet-600" />
                                    </div>
                                    <div>
                                        <DialogTitle className="text-lg">Add Contacts</DialogTitle>
                                        <DialogDescription className="text-xs">Import from CSV or add manually</DialogDescription>
                                    </div>
                                </div>
                            </DialogHeader>
                            <Tabs defaultValue="import" className="mt-2">
                                <TabsList className="grid w-full grid-cols-2">
                                    <TabsTrigger value="import"><Upload className="h-4 w-4 mr-2" />Bulk Import</TabsTrigger>
                                    <TabsTrigger value="manual"><UserPlus className="h-4 w-4 mr-2" />Add Manually</TabsTrigger>
                                </TabsList>
                                <TabsContent value="import" className="mt-4">
                                    <SmsContactImporter audienceId={audienceId} />
                                </TabsContent>
                                <TabsContent value="manual" className="mt-4">
                                    <SmsContactCreator audienceId={audienceId} />
                                </TabsContent>
                            </Tabs>
                        </DialogContent>
                    </Dialog>
                </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-3">
                {[
                    { label: "Total", value: contacts.length, color: "text-foreground" },
                    { label: "Subscribed", value: subscribedCount, color: "text-emerald-600" },
                    { label: "Unsubscribed", value: unsubscribedCount, color: "text-rose-600" },
                ].map(({ label, value, color }) => (
                    <div key={label} className="bg-white rounded-xl border border-border/60 p-4 text-center">
                        <p className={`text-2xl font-bold ${color}`}>{value}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
                    </div>
                ))}
            </div>

            {/* Contacts Table */}
            <div className="bg-white rounded-xl border border-border/60 overflow-hidden">
                <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Users className="h-4 w-4 text-muted-foreground" />
                        <h2 className="text-sm font-semibold text-foreground">Contacts</h2>
                        <Badge variant="secondary" className="text-[10px]">{contacts.length}</Badge>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Calendar className="h-3 w-3" />
                        <span>Created {new Date(audience.created_at).toLocaleDateString()}</span>
                    </div>
                </div>
                <div className="p-4">
                    <SmsContactsTable contacts={contacts} />
                </div>
            </div>
        </div>
    )
}
