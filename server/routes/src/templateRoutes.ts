import { Router, type Request, type Response } from "express";
import { requireAuth } from "../../config/src/jwt";
import { sendError } from "../../config/src/scopes";
import { sendResult } from "../../config/src/apiResult";
import { listTemplates, getTemplate, createTemplate, updateTemplate, deleteTemplate, type TemplateInput } from "../../data/src/templates/templates";

// /v1/templates: campaign templates.

const router = Router();

/** Picks the template fields from a body; a string or a problem message. */
const readFields = (body: Record<string, unknown>): TemplateInput | string => {
    const out: TemplateInput = {};
    if (body.name !== undefined) {
        if (typeof body.name !== "string" || body.name.length > 200) return "name must be a string of at most 200 characters";
        out.name = body.name;
    }
    for (const key of ["description", "message_body", "media_url"] as const) {
        const v = body[key];
        if (v === undefined) continue;
        if (v !== null && typeof v !== "string") return `${key} must be a string or null`;
        out[key] = v as string | null;
    }
    if (body.message_type !== undefined) {
        if (typeof body.message_type !== "string") return "message_type must be a string";
        out.message_type = body.message_type;
    }
    if (body.payload !== undefined) out.payload = body.payload;
    return out;
};

router.get("/", requireAuth("read"), async (_req: Request, res: Response) => {
    sendResult(res, await listTemplates());
});

router.get("/:id", requireAuth("read"), async (req: Request, res: Response) => {
    sendResult(res, await getTemplate(String(req.params.id)));
});

/** POST /templates  { name, description?, message_body?, media_url?, message_type?, payload? } */
router.post("/", requireAuth("write"), async (req: Request, res: Response) => {
    const fields = readFields(req.body ?? {});
    if (typeof fields === "string") return sendError(res, 400, "invalid_input", fields);
    sendResult(res, await createTemplate(fields), 201);
});

/** PATCH /templates/:id  only the fields given change */
router.patch("/:id", requireAuth("write"), async (req: Request, res: Response) => {
    const fields = readFields(req.body ?? {});
    if (typeof fields === "string") return sendError(res, 400, "invalid_input", fields);
    sendResult(res, await updateTemplate(String(req.params.id), fields));
});

router.delete("/:id", requireAuth("admin"), async (req: Request, res: Response) => {
    sendResult(res, await deleteTemplate(String(req.params.id)));
});

export default router;
