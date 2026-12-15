import { expect, test } from "vitest"
import { createHmac } from "node:crypto"
import { signWorkerToken } from "./worker-token"

const parse = (t: string) => JSON.parse(Buffer.from(t.split(".")[1]!, "base64url").toString())

test("signs an HS256 token the API can verify, naming only the user", () => {
    const now = 1_800_000_000_000
    const token = signWorkerToken({ userId: "u-1" }, "s3cret", 300, now)
    const [h, p, sig] = token.split(".")
    expect(JSON.parse(Buffer.from(h!, "base64url").toString())).toEqual({ alg: "HS256", typ: "JWT" })
    expect(parse(token)).toEqual({ userId: "u-1", iat: 1_800_000_000, exp: 1_800_000_300 })
    expect(sig).toBe(createHmac("sha256", "s3cret").update(`${h}.${p}`).digest("base64url"))
})

test("a token signed with another secret does not verify", () => {
    const a = signWorkerToken({ userId: "u" }, "one")
    const b = signWorkerToken({ userId: "u" }, "two")
    expect(a.split(".")[2]).not.toBe(b.split(".")[2])
})

test("refuses to sign with no secret", () => {
    expect(() => signWorkerToken({ userId: "u" }, "")).toThrow()
})
