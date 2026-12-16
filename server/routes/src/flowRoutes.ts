import { Router } from "express";
import type { Request, Response } from "express";
import { requireAuth } from "../../config/src/jwt";
import { sendResult } from "../../config/src/apiResult";
import { listFlows, getFlow, createFlow, updateFlow, deleteFlow } from "../../data/src/automation/flows";

// /v1/flows: conditional flows (the "Conditions based" card).

const router = Router();

const fields = (body: Record<string, unknown> | undefined) => {
    const b = body ?? {};
    const out: Record<string, unknown> = {};
    for (const k of ["name", "description", "is_active", "trigger_keywords", "steps"]) if (b[k] !== undefined) out[k] = b[k];
    return out;
};

/** GET /flows: newest first. */
router.get("/", requireAuth("read"), async (_req: Request, res: Response) => {
    sendResult(res, await listFlows());
});

/** GET /flows/:id */
router.get("/:id", requireAuth("read"), async (req: Request, res: Response) => {
    sendResult(res, await getFlow(String(req.params.id)));
});

/** POST /flows  Body: { name, description?, is_active?, trigger_keywords?, steps? } */
router.post("/", requireAuth("write"), async (req: Request, res: Response) => {
    sendResult(res, await createFlow(fields(req.body)), 201);
});

/** PATCH /flows/:id  Body: any of name, description, is_active, trigger_keywords, steps */
router.patch("/:id", requireAuth("write"), async (req: Request, res: Response) => {
    sendResult(res, await updateFlow(String(req.params.id), fields(req.body)));
});

/** DELETE /flows/:id  Cannot be undone. */
router.delete("/:id", requireAuth("admin"), async (req: Request, res: Response) => {
    sendResult(res, await deleteFlow(String(req.params.id)));
});

export default router;
