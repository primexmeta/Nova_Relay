import { createHmac } from "node:crypto"

// The dashboard calls the app's own /v1 API on behalf of the signed-in owner. Instead of using the public API key, it
// signs a short-lived token naming the person. The API verifies it with the same secret (APP_SECRET).

const b64url = (input: Buffer | string) => Buffer.from(input).toString("base64url")

export interface WorkerClaims {
    userId: string
}

export function signWorkerToken(claims: WorkerClaims, secret: string, ttlSeconds = 300, now = Date.now()): string {
    if (!secret) throw new Error("APP_SECRET is not set; the dashboard cannot authenticate to the API")
    const iat = Math.floor(now / 1000)
    const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }))
    const payload = b64url(JSON.stringify({ userId: claims.userId, iat, exp: iat + ttlSeconds }))
    const signature = createHmac("sha256", secret).update(`${header}.${payload}`).digest("base64url")
    return `${header}.${payload}.${signature}`
}
