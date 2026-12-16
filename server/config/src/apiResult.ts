import type { Response } from "express";
import { log } from "./logger";

// What a service-layer function (server/data/<area>/...) returns, so REST routes and MCP tools treat it the same way.
//   success: { data }
//   failure: { error: "<code>", message: "<plain words>" }
// Codes: invalid_input (400), not_found (404), conflict (409), gone (410), not_ready (503), forbidden (403),
// upstream_error (502, WhatsApp refused), internal (500).

export type ServiceError = { error: string; message: string; data?: undefined };
export type ServiceResult<T> = { data: T; error?: undefined } | ServiceError;

export const okResult = <T>(data: T): ServiceResult<T> => ({ data });
export const errResult = (error: string, message: string): ServiceError => ({ error, message });

export const isServiceError = (value: unknown): value is ServiceError =>
    Boolean(value && typeof value === "object" && typeof (value as { error?: unknown }).error === "string" && (value as { error: string }).error);

const STATUS: Record<string, number> = {
    invalid_input: 400,
    invalid_json: 400,
    unauthorized: 401,
    forbidden: 403,
    insufficient_scope: 403,
    not_found: 404,
    gone: 410,
    conflict: 409,
    payload_too_large: 413,
    rate_limited: 429,
    upstream_error: 502,
    not_ready: 503,
    internal: 500,
};

export const statusForError = (code: string): number => STATUS[code] ?? 400;

export const INTERNAL_MESSAGE = "Something went wrong on the server. Try again; the server log has the details.";

/** Send a ServiceResult: 200 (or okStatus) with the data, or the mapped status with { error, message }. */
export const sendResult = <T>(res: Response, result: ServiceResult<T>, okStatus = 200): void => {
    if (isServiceError(result)) {
        // internal messages can hold raw database or library text: log it, answer with a plain sentence
        if (result.error === "internal") {
            log.error(`[API] ${res.req?.method ?? ""} ${res.req?.originalUrl ?? ""}: ${result.message}`);
            res.status(500).json({ error: "internal", message: INTERNAL_MESSAGE });
            return;
        }
        res.status(statusForError(result.error)).json({ error: result.error, message: result.message });
        return;
    }
    res.status(okStatus).json(result.data);
};
