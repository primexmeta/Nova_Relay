"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { Building2 } from "lucide-react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { switchWorkspace } from "@/app/workspace-actions"
import type { WorkspaceRole } from "@/lib/permissions"
import { WORKSPACE_ROLES } from "@/lib/permissions"

interface Props {
    workspaces: Array<{ workspaceId: string; name: string; role: WorkspaceRole }>
    activeId: string
}

/** Shown in the sidebar. With one workspace it is a label; with several it switches between them. */
export function WorkspaceSwitcher({ workspaces, activeId }: Props) {
    const router = useRouter()
    const [pending, start] = useTransition()
    const active = workspaces.find((w) => w.workspaceId === activeId)

    if (workspaces.length <= 1) {
        return (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs" aria-label="Workspace">
                <Building2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate font-medium text-foreground">{active?.name ?? "Workspace"}</span>
                {active && <span className="ml-auto shrink-0 text-muted-foreground">{WORKSPACE_ROLES[active.role]}</span>}
            </div>
        )
    }

    return (
        <Select
            value={activeId}
            disabled={pending}
            onValueChange={(id) =>
                start(async () => {
                    await switchWorkspace(id)
                    router.refresh()
                })
            }
        >
            <SelectTrigger className="h-9 w-full text-xs" aria-label="Switch workspace">
                <SelectValue placeholder="Workspace" />
            </SelectTrigger>
            <SelectContent>
                {workspaces.map((w) => (
                    <SelectItem key={w.workspaceId} value={w.workspaceId}>
                        {w.name} · {WORKSPACE_ROLES[w.role]}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    )
}
