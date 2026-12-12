import { describe, expect, test } from "bun:test"
import { MAX_FILE_BYTES, uploadPath, uploadsFor } from "./support-constants"

const T = "11111111-1111-1111-1111-111111111111"
const file = (over: object = {}) => ({ path: `${T}/abc-shot.png`, name: "shot.png", size: 1000, type: "image/png", ...over })

describe("uploadsFor", () => {
    test("no uploads is fine", () => {
        expect(uploadsFor(T, undefined)).toEqual({ ok: true, files: [] })
        expect(uploadsFor(T, [])).toEqual({ ok: true, files: [] })
    })
    test("accepts files inside the ticket's own folder", () => {
        const r = uploadsFor(T, [file()])
        expect(r.ok).toBe(true)
    })
    test("refuses another ticket's folder, traversal and nested paths", () => {
        for (const path of ["22222222-2222-2222-2222-222222222222/x.png", `${T}/../x.png`, `${T}/a/b.png`, "x.png", `${T}x/y.png`]) {
            expect(uploadsFor(T, [file({ path })]).ok).toBe(false)
        }
    })
    test("limits: count, size, type", () => {
        expect(uploadsFor(T, Array.from({ length: 6 }, () => file())).ok).toBe(false)
        expect(uploadsFor(T, [file({ size: MAX_FILE_BYTES + 1 })]).ok).toBe(false)
        expect(uploadsFor(T, [file({ size: 0 })]).ok).toBe(false)
        expect(uploadsFor(T, [file({ type: "application/x-msdownload" })]).ok).toBe(false)
        expect(uploadsFor(T, "nope").ok).toBe(false)
    })
})

test("uploadPath stays inside the ticket folder and cleans the name", () => {
    const p = uploadPath(T, "../../my shot (1).png")
    expect(p.startsWith(`${T}/`)).toBe(true)
    expect(p.slice(T.length + 1)).not.toContain("/")
    expect(p).not.toContain("..")
    expect(p.endsWith("my_shot_1_.png") || p.endsWith("my_shot_1_.png".slice(-14))).toBe(true)
})
