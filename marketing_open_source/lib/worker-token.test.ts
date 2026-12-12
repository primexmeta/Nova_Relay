import { expect, test } from "bun:test"
import { createHmac } from "node:crypto"
import { signWorkerToken } from "./worker-token"

const parse = (t: string) => JSON.parse(Buffer.from(t.split(".")[1]!, "base64url").toString())

test("signs an HS256 token the worker can verify, with the workspace and role in it", () => {
    const now = 1_800_000_000_000
    const token = signWorkerToken({ workspaceId: "ws-1", userId: "u-1", role: "admin" }, "s3cret", 300, now)
    const [h, p, sig] = token.split(".")
    expect(JSON.parse(Buffer.from(h!, "base64url").toString())).toEqual({ alg: "HS256", typ: "JWT" })
    expect(parse(token)).toEqual({ workspaceId: "ws-1", userId: "u-1", role: "admin", iat: 1_800_000_000, exp: 1_800_000_300 })
    expect(sig).toBe(createHmac("sha256", "s3cret").update(`${h}.${p}`).digest("base64url"))
})

test("a token signed with another secret does not verify", () => {
    const a = signWorkerToken({ workspaceId: "w", userId: "u", role: "member" }, "one")
    const b = signWorkerToken({ workspaceId: "w", userId: "u", role: "member" }, "two")
    expect(a.split(".")[2]).not.toBe(b.split(".")[2])
})

test("refuses to sign with no secret", () => {
    expect(() => signWorkerToken({ workspaceId: "w", userId: "u", role: "member" }, "")).toThrow()
})
