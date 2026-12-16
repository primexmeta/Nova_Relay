import { describe, expect, test, vi } from "vitest";

// DNS rebinding: the name looks public when it is checked and points at loopback when the connection is made.
vi.mock("node:dns/promises", async (orig) => ({
    ...(await orig<typeof import("node:dns/promises")>()),
    lookup: async () => [{ address: "93.184.216.34", family: 4 }],
}));
vi.mock("node:dns", async (orig) => {
    const real = await orig<typeof import("node:dns")>();
    const lookup = (_host: string, _opts: unknown, cb: (e: null, a: { address: string; family: number }[]) => void) =>
        cb(null, [{ address: "127.0.0.1", family: 4 }]);
    return { ...real, default: { ...real, lookup }, lookup };
});

describe("safeFetch connection pinning", () => {
    test("a name that changes to a private address between the check and the connection is refused", async () => {
        const { safeFetch } = await import("./safeFetch");
        await expect(safeFetch("http://rebind.example/")).rejects.toThrow();
        try {
            await safeFetch("http://rebind.example/");
        } catch (e) {
            const cause = (e as { cause?: { message?: string } }).cause;
            expect(String(cause?.message ?? (e as Error).message)).toMatch(/own network/);
        }
    });
});
