import { Router, type Request, type Response } from "express";
import { requireAuth } from "../../config/src/jwt";
import { sendError } from "../../config/src/scopes";
import { sendResult } from "../../config/src/apiResult";
import { qInt, qStr } from "./queryParams";
import { listSavedContacts, addSavedContact, updateSavedContact } from "../../data/src/contacts/contacts";

// /v1/contacts: the Contacts page (saved numbers with the per-contact AI reply switch).

const router = Router();
const PHONE = /^\+?[1-9]\d{7,14}$/;

/** GET /contacts?search=&audience_id=&limit=&offset= */
router.get("/", requireAuth("read"), async (req: Request, res: Response) => {
    const limit = qInt(req, "limit");
    const offset = qInt(req, "offset");
    if (limit === "bad" || (limit !== undefined && (limit < 1 || limit > 500))) return sendError(res, 400, "invalid_input", "limit must be 1-500");
    if (offset === "bad" || (offset !== undefined && offset < 0)) return sendError(res, 400, "invalid_input", "offset must be 0 or more");
    sendResult(res, await listSavedContacts({ search: qStr(req, "search"), audienceId: qStr(req, "audience_id"), limit: limit ?? 100, offset }));
});

/** POST /contacts  { audience_id, phone_number, name?, ai_auto_reply? } */
router.post("/", requireAuth("write"), async (req: Request, res: Response) => {
    const { audience_id, phone_number, name, ai_auto_reply } = req.body ?? {};
    if (typeof audience_id !== "string" || !audience_id) return sendError(res, 400, "invalid_input", "audience_id is required");
    if (typeof phone_number !== "string" || !PHONE.test(phone_number)) return sendError(res, 400, "invalid_input", "phone_number must be 8-15 digits, optionally starting with +");
    if (name !== undefined && name !== null && typeof name !== "string") return sendError(res, 400, "invalid_input", "name must be a string");
    if (ai_auto_reply !== undefined && typeof ai_auto_reply !== "boolean") return sendError(res, 400, "invalid_input", "ai_auto_reply must be true or false");
    sendResult(res, await addSavedContact({ audience_id, phone_number, name: name ?? null, ai_auto_reply }), 201);
});

/** PATCH /contacts/:id  { ai_auto_reply?, name?, phone_number?, custom_fields? } */
router.patch("/:id", requireAuth("write"), async (req: Request, res: Response) => {
    const b = req.body ?? {};
    const patch: Parameters<typeof updateSavedContact>[1] = {};
    if (b.ai_auto_reply !== undefined) {
        if (typeof b.ai_auto_reply !== "boolean") return sendError(res, 400, "invalid_input", "ai_auto_reply must be true or false");
        patch.ai_auto_reply = b.ai_auto_reply;
    }
    if (b.name !== undefined) {
        if (b.name !== null && typeof b.name !== "string") return sendError(res, 400, "invalid_input", "name must be a string or null");
        patch.name = b.name;
    }
    if (b.phone_number !== undefined) {
        if (typeof b.phone_number !== "string" || !PHONE.test(b.phone_number)) return sendError(res, 400, "invalid_input", "phone_number must be 8-15 digits, optionally starting with +");
        patch.phone_number = b.phone_number;
    }
    if (b.custom_fields !== undefined) {
        if (b.custom_fields !== null && (typeof b.custom_fields !== "object" || Array.isArray(b.custom_fields))) return sendError(res, 400, "invalid_input", "custom_fields must be an object or null");
        patch.custom_fields = b.custom_fields;
    }
    sendResult(res, await updateSavedContact(String(req.params.id), patch));
});

export default router;
