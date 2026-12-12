import { createHmac } from "node:crypto"

// The dashboard talks to the worker on behalf of a signed-in member. Instead of logging in to the worker with the
// workspace's API key (which a plain member must not be able to read), the dashboard signs a short-lived token that
// names the workspace, the person and their role. The worker verifies it with the same secret (JWT_SECRET there,
// WORKER_JWT_SECRET here) and runs the whole request inside that workspace.

const b64url = (input: Buffer | string) => Buffer.from(input).toString("base64url")

export interface WorkerClaims {
    workspaceId: string
    userId: string
    role: "owner" | "admin" | "member"
}

export function signWorkerToken(claims: WorkerClaims, secret: string, ttlSeconds = 300, now = Date.now()): string {
    if (!secret) throw new Error("WORKER_JWT_SECRET is not set; the dashboard cannot authenticate to the worker")
    const iat = Math.floor(now / 1000)
    const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }))
    const payload = b64url(JSON.stringify({ ...claims, iat, exp: iat + ttlSeconds }))
    const signature = createHmac("sha256", secret).update(`${header}.${payload}`).digest("base64url")
    return `${header}.${payload}.${signature}`
}
