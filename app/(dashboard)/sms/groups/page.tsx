// Force dynamic rendering to avoid build-time schema cache issues
export const dynamic = "force-dynamic";
import { MessagesSquare, Users, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function SMSGroupsPage() {
  return (
    <div className="w-full space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-indigo-500/10 flex items-center justify-center">
            <MessagesSquare className="h-6 w-6 text-indigo-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Message Groups
            </h1>
            <p className="text-muted-foreground text-sm mt-0.5">
              Organize conversation flows by group
            </p>
          </div>
        </div>
        <Button
          size="sm"
          className="gap-2 font-medium bg-violet-600 hover:bg-violet-700"
        >
          <Plus className="h-4 w-4" /> New Group
        </Button>
      </header>

      <div className="bg-white rounded-xl border border-dashed border-border p-16 text-center">
        <div className="h-14 w-14 rounded-full bg-indigo-500/10 flex items-center justify-center mb-4 mx-auto">
          <Users className="h-7 w-7 text-indigo-600" />
        </div>
        <h3 className="text-base font-semibold text-foreground mb-1">
          No groups yet
        </h3>
        <p className="text-sm text-muted-foreground max-w-sm mx-auto mb-6">
          Create groups to categorize and manage large-scale conversation flows
          efficiently.
        </p>
        <Button size="sm" className="bg-violet-600 hover:bg-violet-700">
          <Plus className="h-4 w-4 mr-2" /> Create First Group
        </Button>
      </div>
    </div>
  );
}
