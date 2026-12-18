"use server"

// The Contacts page's "Create audience" pop-up: turn the picked contacts into a new audience (a list for campaigns)
// or into a new WhatsApp group with them as members.

import { revalidatePath } from "next/cache"
import { requireOwner } from "@/lib/require-user"
import { getAuthToken, internalApiUrl } from "@/lib/whatsapp-auth"
import { createAudience, importAudienceContacts, normalizePhone } from "@/server/data/src/audiences/audiences"

export type PickedContact = { phone_number: string; name?: string | null }
type Result<T> = ({ ok: true } & T) | { ok: false; error: string }

const cleanPeople = (people: PickedContact[]) => {
    const seen = new Map<string, PickedContact>()
    for (const p of Array.isArray(people) ? people : []) {
        const phone = normalizePhone(String(p?.phone_number ?? ""))
        if (phone && !seen.has(phone)) seen.set(phone, { phone_number: phone, name: typeof p.name === "string" ? p.name.trim() || null : null })
    }
    return [...seen.values()]
}

/** A new contact audience holding the picked contacts. */
export async function createAudienceFromContacts(input: { name: string; description?: string; contacts: PickedContact[] }): Promise<Result<{ id: string; added: number }>> {
    await requireOwner()
    const name = String(input?.name ?? "").trim()
    if (!name) return { ok: false, error: "Give the audience a name." }
    const people = cleanPeople(input.contacts)
    if (!people.length) return { ok: false, error: "Pick at least one contact with a valid phone number." }
    const made = await createAudience({ name, description: String(input.description ?? "").trim() || null })
    if (made.error !== undefined) return { ok: false, error: made.message }
    const added = await importAudienceContacts(made.data.id, people.map((p) => ({ phone_number: p.phone_number, name: p.name ?? undefined, source: "contacts_page" })))
    if (added.error !== undefined) return { ok: false, error: added.message }
    revalidatePath("/whatsapp/audiences")
    return { ok: true, id: made.data.id, added: added.data.contacts.length }
}

/** A new WhatsApp group with the picked contacts as members (they are notified). Needs the number linked. */
export async function createWhatsAppGroupFromContacts(input: { title: string; contacts: PickedContact[] }): Promise<Result<{ group_id: string | null; title: string; added: number }>> {
    await requireOwner()
    const title = String(input?.title ?? "").trim()
    if (!title) return { ok: false, error: "Give the group a name." }
    if (title.length > 100) return { ok: false, error: "WhatsApp group names are at most 100 characters." }
    const people = cleanPeople(input.contacts)
    if (!people.length) return { ok: false, error: "Pick at least one contact with a valid phone number." }

    const token = await getAuthToken()
    if (!token) return { ok: false, error: "Could not sign the request to the app's API. Restart Nova Relay; if it keeps happening, run npm run doctor" }
    let res: Response
    try {
        res = await fetch(`${internalApiUrl()}/v1/tools/wa_create_group`, {
            method: "POST",
            cache: "no-store",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body: JSON.stringify({ title, participantIds: people.map((p) => `${p.phone_number}@c.us`) }),
        })
    } catch {
        return { ok: false, error: `The app's API did not answer at ${internalApiUrl()}. Restart Nova Relay and check the server log` }
    }
    const json = (await res.json().catch(() => ({}))) as { data?: unknown; message?: string; error?: string }
    if (!res.ok) return { ok: false, error: json.message || json.error || `Could not create the group (${res.status})` }
    const data = (json.data ?? {}) as { gid?: { _serialized?: string } | string; participants?: Record<string, { statusCode?: number }> }
    const groupId = typeof data.gid === "string" ? data.gid : data.gid?._serialized ?? null
    const added = data.participants ? Object.values(data.participants).filter((p) => !p?.statusCode || p.statusCode === 200).length : people.length
    revalidatePath("/whatsapp/groups")
    return { ok: true, group_id: groupId, title, added }
}
