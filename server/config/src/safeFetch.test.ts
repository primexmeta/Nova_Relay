import { describe, expect, test } from "vitest";
import { assertPublicUrl, isPublicIp, safeFetch, UnsafeUrlError } from "./safeFetch";

describe("isPublicIp", () => {
    test("private, loopback, link-local, metadata and reserved IPv4 are refused", () => {
        for (const ip of ["127.0.0.1", "127.255.0.9", "10.0.0.1", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "198.18.0.1", "192.0.2.5"]) {
            expect(isPublicIp(ip)).toBe(false);
        }
    });
    test("public IPv4 is allowed, including the edges of the private ranges", () => {
        for (const ip of ["8.8.8.8", "1.1.1.1", "172.15.0.1", "172.32.0.1", "11.0.0.1", "100.63.0.1", "100.128.0.1", "169.253.0.1", "193.0.0.1"]) expect(isPublicIp(ip)).toBe(true);
    });
    test("IPv6: loopback, unique-local, link-local and IPv4-mapped private are refused", () => {
        for (const ip of ["::1", "::", "fc00::1", "fd12:3456::1", "fe80::1", "ff02::1", "::ffff:127.0.0.1", "::ffff:10.1.2.3", "::ffff:7f00:1", "::ffff:a9fe:a9fe", "2001:db8::1", "64:ff9b::169.254.169.254"]) {
            expect(isPublicIp(ip)).toBe(false);
        }
        expect(isPublicIp("2606:4700:4700::1111")).toBe(true);
        expect(isPublicIp("::ffff:8.8.8.8")).toBe(true);
    });
    test("IPv6 forms that hide a private IPv4 or a non-global range are refused", () => {
        for (const ip of [
            "64:ff9b::a9fe:a9fe", // NAT64 of 169.254.169.254, as the URL parser writes it
            "64:ff9b::10.0.0.1",
            "64:ff9b:1::8.8.8.8", // local-use NAT64
            "::127.0.0.1", "::a00:1", // IPv4-compatible
            "::ffff:0:10.0.0.1", // SIIT
            "2002:a9fe:a9fe::1", "2002:7f00:1::", // 6to4 of private addresses
            "2001::1", "2001:0:4136:e378::1", // Teredo
            "100::1", "fec0::1", "0:0:0:0:0:0:0:1", "::ffff:169.254.169.254",
        ]) {
            expect(isPublicIp(ip), ip).toBe(false);
        }
        for (const ip of ["2002:808:808::1", "64:ff9b::8.8.8.8", "2a00:1450:4001::200e", "2606:4700::6810:84e5"]) expect(isPublicIp(ip), ip).toBe(true);
    });
    test("anything that is not an IP is not public", () => {
        for (const v of ["", "example.com", "999.1.1.1", "1.2.3", "::gg"]) expect(isPublicIp(v)).toBe(false);
    });
});

describe("assertPublicUrl", () => {
    const refused = async (u: string) => {
        let err: unknown;
        try { await assertPublicUrl(u); } catch (e) { err = e; }
        expect(err).toBeInstanceOf(UnsafeUrlError);
    };
    test("refuses other schemes, embedded logins and nonsense", async () => {
        for (const u of ["file:///etc/passwd", "ftp://example.com/x", "gopher://x", "javascript:alert(1)", "https://user:pw@example.com/", "not a url", ""]) await refused(u);
    });
    test("refuses the server's own network in every spelling", async () => {
        for (const u of ["http://localhost/", "http://LOCALHOST:3000/x", "http://foo.localhost/", "http://127.0.0.1/", "http://[::1]/", "http://169.254.169.254/latest/meta-data/", "http://10.0.0.5:8080/", "http://192.168.0.1/", "http://metadata.google.internal/", "http://printer.local/", "http://[::ffff:127.0.0.1]/", "http://0.0.0.0/"]) await refused(u);
    });
    test("accepts a public IP literal", async () => {
        expect((await assertPublicUrl("https://8.8.8.8/dns-query")).hostname).toBe("8.8.8.8");
    });
});

test("safeFetch refuses to even start a request to the metadata address", async () => {
    let err: unknown;
    try { await safeFetch("http://169.254.169.254/latest/meta-data/"); } catch (e) { err = e; }
    expect(err).toBeInstanceOf(UnsafeUrlError);
});
