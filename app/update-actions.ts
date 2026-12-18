"use server"

// "Update available" for the dashboard: the last check, and a button to ask GitHub now. See lib/update-check.ts.

import { requireOwner } from "@/lib/require-user"
import { checkForUpdate, getUpdateStatus, type UpdateStatus } from "@/lib/update-check"

export async function getUpdateStatusAction(): Promise<UpdateStatus | null> {
    await requireOwner()
    return getUpdateStatus()
}

export async function checkForUpdateNow(): Promise<UpdateStatus> {
    await requireOwner()
    return checkForUpdate()
}
