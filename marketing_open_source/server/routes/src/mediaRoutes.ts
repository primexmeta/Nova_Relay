import { Router, type Request, type Response } from "express";
import multer from "multer";
import { requireAuth } from "../../config/src/jwt";
import { sendError } from "../../config/src/scopes";
import { sendResult } from "../../config/src/apiResult";
import { saveMedia, saveMediaFromUrl, MEDIA_MAX_BYTES } from "../../data/src/media/media";

// /v1/media: store a template attachment and get back a /files/... URL for a template's media_url.

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MEDIA_MAX_BYTES, files: 1 } });

/** Multer's own errors (file too large) as JSON. */
const single = (req: Request, res: Response, next: (err?: unknown) => void) =>
    upload.single("file")(req, res, (err?: unknown) => {
        if (!err) return next();
        const code = (err as { code?: string }).code;
        if (code === "LIMIT_FILE_SIZE") return sendError(res, 413, "payload_too_large", "File size must be less than 5MB");
        return sendError(res, 400, "invalid_input", "The upload could not be read. Send one file in the multipart field \"file\".");
    });

/** POST /media  multipart "file", or JSON { url, filename? } */
router.post("/", requireAuth("write"), single, async (req: Request, res: Response) => {
    const file = (req as Request & { file?: Express.Multer.File }).file;
    if (file) {
        return sendResult(res, await saveMedia({ bytes: file.buffer, mimetype: file.mimetype, filename: file.originalname }), 201);
    }
    const url = req.body?.url;
    if (typeof url !== "string" || !url) return sendError(res, 400, "invalid_input", "Send a multipart field \"file\" or JSON { url }");
    const filename = typeof req.body?.filename === "string" ? req.body.filename : undefined;
    sendResult(res, await saveMediaFromUrl(url, filename), 201);
});

export default router;
