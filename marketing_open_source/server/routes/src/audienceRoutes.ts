import { Router, type Request, type Response } from "express";
import { requireAuth } from "../../config/src/jwt";
import { sendError } from "../../config/src/scopes";
import { sendResult } from "../../config/src/apiResult";
import { log } from "../../config/src/logger";
import { qInt } from "./queryParams";
import {
    listAudiences,
    createAudience,
    getAudienceWithContacts,
    deleteAudience,
    addAudienceContacts,
    updateAudienceContact,
    deleteAudienceContacts,
    unsubscribeAudienceContacts,
    listAudienceGroups,
    linkAudienceGroups,
    unlinkAudienceGroup,
} from "../../data/src/audiences/audiences";

// /v1/audience. GET / and POST /upload-contacts are documented public routes (the public key reaches them) and keep
// their response shapes; the rest are owner / API-key only.

const router = Router();

const idList = (value: unknown): string[] | null =>
    Array.isArray(value) && value.length > 0 && value.length <= 5000 && value.every((v) => typeof v === "string" && v) ? (value as string[]) : null;

/** GET /audience: every audience with is_group and contact_count (F8). */
router.get("/", requireAuth("read"), async (_req: Request, res: Response) => {
    const result = await listAudiences({ withCounts: true });
    if (result.error !== undefined) return sendError(res, 500, "internal", result.message);
    res.json({ success: true, count: result.data.length, audiences: result.data });
});

/** POST /audience  { name, description?, is_group? } */
router.post("/", requireAuth("write"), async (req: Request, res: Response) => {
    const { name, description, is_group } = req.body ?? {};
    if (typeof name !== "string" || !name.trim() || name.length > 200) return sendError(res, 400, "invalid_input", "name is required (1-200 characters)");
    if (description !== undefined && description !== null && typeof description !== "string") return sendError(res, 400, "invalid_input", "description must be a string");
    if (is_group !== undefined && typeof is_group !== "boolean") return sendError(res, 400, "invalid_input", "is_group must be true or false");
    sendResult(res, await createAudience({ name, description, is_group }), 201);
});

/**
 * POST /audience/upload-contacts  { audiences: { id }, contacts: [{ phone_number, name?, company_name? }] }
 * Writes to the audience contacts campaigns use (F1). Rows that fail are listed in `errors`.
 */
router.post("/upload-contacts", requireAuth("write"), async (req: Request, res: Response) => {
    const { audiences, contacts } = req.body ?? {};
    if (!audiences || typeof audiences.id !== "string" || !audiences.id) return sendError(res, 400, "invalid_input", "audiences.id is required");
    if (!Array.isArray(contacts) || contacts.length === 0) return sendError(res, 400, "invalid_input", "contacts array is required and must not be empty");
    if (contacts.some((c) => !c || typeof c.phone_number !== "string" || !c.phone_number)) return sendError(res, 400, "invalid_input", "All contacts must have phone_number");

    const result = await addAudienceContacts(
        audiences.id,
        contacts.map((c: Record<string, unknown>) => ({
            phone_number: String(c.phone_number),
            name: typeof c.name === "string" ? c.name : undefined,
            company_name: typeof c.company_name === "string" ? c.company_name : undefined,
        })),
        "api_upload"
    );
    if (result.error !== undefined) return sendResult(res, result);
    log.success(`Uploaded ${result.data.success.length} contact(s), ${result.data.failed.length} failed`);
    res.json({
        success: true,
        total: contacts.length,
        uploaded: result.data.success.length,
        failed: result.data.failed.length,
        contacts: result.data.success,
        errors: result.data.failed,
    });
});

/** GET /audience/:id?limit=&offset=  the audience and a page of its contacts */
router.get("/:id", requireAuth("read"), async (req: Request, res: Response) => {
    const limit = qInt(req, "limit");
    const offset = qInt(req, "offset");
    if (limit === "bad" || (limit !== undefined && (limit < 1 || limit > 500))) return sendError(res, 400, "invalid_input", "limit must be 1-500");
    if (offset === "bad" || (offset !== undefined && offset < 0)) return sendError(res, 400, "invalid_input", "offset must be 0 or more");
    sendResult(res, await getAudienceWithContacts(String(req.params.id), { limit, offset }));
});

/** DELETE /audience/:id  deletes the audience with its contacts and linked groups */
router.delete("/:id", requireAuth("admin"), async (req: Request, res: Response) => {
    sendResult(res, await deleteAudience(String(req.params.id)));
});

/** PATCH /audience/:id/contacts/:contactId  { phone_number?, name?, company_name?, subscription_status?, custom_fields? } */
router.patch("/:id/contacts/:contactId", requireAuth("write"), async (req: Request, res: Response) => {
    const b = req.body ?? {};
    const patch: Parameters<typeof updateAudienceContact>[1] = {};
    if (b.phone_number !== undefined) {
        if (typeof b.phone_number !== "string" || !/^\+?[1-9]\d{7,14}$/.test(b.phone_number)) return sendError(res, 400, "invalid_input", "phone_number must be 8-15 digits, optionally starting with +");
        patch.phone_number = b.phone_number;
    }
    for (const key of ["name", "company_name"] as const) {
        if (b[key] === undefined) continue;
        if (b[key] !== null && typeof b[key] !== "string") return sendError(res, 400, "invalid_input", `${key} must be a string or null`);
        patch[key] = b[key];
    }
    if (b.subscription_status !== undefined) {
        if (b.subscription_status !== "subscribed" && b.subscription_status !== "unsubscribed") return sendError(res, 400, "invalid_input", "subscription_status must be subscribed or unsubscribed");
        patch.subscription_status = b.subscription_status;
    }
    if (b.custom_fields !== undefined) {
        if (b.custom_fields !== null && (typeof b.custom_fields !== "object" || Array.isArray(b.custom_fields))) return sendError(res, 400, "invalid_input", "custom_fields must be an object or null");
        patch.custom_fields = b.custom_fields;
    }
    sendResult(res, await updateAudienceContact(String(req.params.contactId), patch, String(req.params.id)));
});

/** POST /audience/:id/contacts/delete  { contact_ids: [...] } */
router.post("/:id/contacts/delete", requireAuth("admin"), async (req: Request, res: Response) => {
    const ids = idList(req.body?.contact_ids);
    if (!ids) return sendError(res, 400, "invalid_input", "contact_ids must be a list of 1-5000 ids");
    sendResult(res, await deleteAudienceContacts(ids, String(req.params.id)));
});

/** POST /audience/:id/contacts/unsubscribe  { contact_ids: [...] } */
router.post("/:id/contacts/unsubscribe", requireAuth("write"), async (req: Request, res: Response) => {
    const ids = idList(req.body?.contact_ids);
    if (!ids) return sendError(res, 400, "invalid_input", "contact_ids must be a list of 1-5000 ids");
    sendResult(res, await unsubscribeAudienceContacts(ids, String(req.params.id)));
});

/** GET /audience/:id/groups */
router.get("/:id/groups", requireAuth("read"), async (req: Request, res: Response) => {
    sendResult(res, await listAudienceGroups(String(req.params.id)));
});

/** POST /audience/:id/groups  { groups: [{ group_id, group_name? }] } */
router.post("/:id/groups", requireAuth("write"), async (req: Request, res: Response) => {
    const groups = req.body?.groups;
    if (!Array.isArray(groups) || groups.length === 0 || groups.length > 500) return sendError(res, 400, "invalid_input", "groups must be a list of 1-500 { group_id, group_name? }");
    if (groups.some((g) => !g || typeof g.group_id !== "string" || (g.group_name !== undefined && g.group_name !== null && typeof g.group_name !== "string"))) {
        return sendError(res, 400, "invalid_input", "each group needs a group_id string; group_name is optional");
    }
    sendResult(res, await linkAudienceGroups(String(req.params.id), groups), 201);
});

/** DELETE /audience/:id/groups/:groupId  unlinks the group (the WhatsApp group itself is untouched) */
router.delete("/:id/groups/:groupId", requireAuth("write"), async (req: Request, res: Response) => {
    sendResult(res, await unlinkAudienceGroup(String(req.params.id), String(req.params.groupId)));
});

export default router;
