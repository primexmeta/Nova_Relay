// Outbound requests to addresses a CUSTOMER typed (a webhook URL, a command automation's HTTP call, a media URL). In a
// multi-customer cloud those must never reach the server's own network: loopback, the cloud metadata address
// (169.254.169.254), private ranges. Every such request goes through here: the target is resolved first and refused if any
// address is not public, redirects are followed by hand and each hop is checked again, and downloads have a size cap.
//
// KEEP IN SYNC with apps/worker/src/config/src/safeFetch.ts (a test fails when they differ).
//
// Known limit: the name is resolved here and again by fetch(), so a DNS record that changes between the two (rebinding) is
// not caught. Run the hosted cloud's servers without access to internal services or the metadata endpoint as well.

import { lookup } from "node:dns/promises";
import net from "node:net";

export class UnsafeUrlError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "UnsafeUrlError";
    }
}

const v4 = (ip: string): number[] => ip.split(".").map(Number);

function isPublicV4(ip: string): boolean {
    const [a, b, c] = v4(ip) as [number, number, number];
    if (a === 0 || a === 10 || a === 127) return false; // this network, private, loopback
    if (a === 100 && b >= 64 && b <= 127) return false; // carrier-grade NAT
    if (a === 169 && b === 254) return false; // link-local, incl. the cloud metadata address
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return false; // IETF protocol / documentation
    if (a === 192 && b === 168) return false;
    if (a === 198 && (b === 18 || b === 19)) return false; // benchmarking
    if (a === 198 && b === 51 && c === 100) return false;
    if (a === 203 && b === 0 && c === 113) return false;
    if (a >= 224) return false; // multicast and reserved
    return true;
}

function isPublicV6(ip: string): boolean {
    const x = ip.toLowerCase().split("%")[0]!;
    if (x === "::" || x === "::1") return false;
    const mapped = x.match(/^(?:::ffff:|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/); // IPv4 hidden inside an IPv6 address
    if (mapped) return isPublicV4(mapped[1]!);
    const hexMapped = x.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hexMapped) {
        const hi = parseInt(hexMapped[1]!, 16), lo = parseInt(hexMapped[2]!, 16);
        return isPublicV4(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    if (/^f[cd]/.test(x)) return false; // unique local fc00::/7
    if (/^fe[89ab]/.test(x)) return false; // link-local fe80::/10
    if (x.startsWith("ff")) return false; // multicast
    if (x.startsWith("2001:db8")) return false; // documentation
    return true;
}

/** True only for an address on the public internet. Anything unparseable is not public. */
export function isPublicIp(ip: string): boolean {
    const kind = net.isIP(ip);
    return kind === 4 ? isPublicV4(ip) : kind === 6 ? isPublicV6(ip) : false;
}

/** Parses and vets a URL a customer supplied; throws UnsafeUrlError when it could reach anything but the public internet. */
export async function assertPublicUrl(raw: string | URL): Promise<URL> {
    let url: URL;
    try {
        url = raw instanceof URL ? raw : new URL(raw);
    } catch {
        throw new UnsafeUrlError("The address is not a valid URL");
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new UnsafeUrlError("Only http and https addresses are allowed");
    if (url.username || url.password) throw new UnsafeUrlError("Addresses with a login in them are not allowed");

    const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".lan")) {
        throw new UnsafeUrlError("That address points to this server's own network");
    }
    if (net.isIP(host)) {
        if (!isPublicIp(host)) throw new UnsafeUrlError("That address points to this server's own network");
        return url;
    }
    let addresses: Array<{ address: string }>;
    try {
        addresses = await lookup(host, { all: true, verbatim: true });
    } catch {
        throw new UnsafeUrlError("That address could not be found");
    }
    if (addresses.length === 0 || addresses.some((a) => !isPublicIp(a.address))) throw new UnsafeUrlError("That address points to this server's own network");
    return url;
}

/** fetch() for customer-supplied URLs: vetted, redirects checked hop by hop, and a hard timeout. */
export async function safeFetch(raw: string | URL, init: RequestInit = {}, opts: { maxRedirects?: number; timeoutMs?: number } = {}): Promise<Response> {
    const maxRedirects = opts.maxRedirects ?? 3;
    let url = await assertPublicUrl(raw);
    let method = init.method ?? "GET";
    let body = init.body;
    for (let hop = 0; ; hop++) {
        const res = await fetch(url, { ...init, method, body, redirect: "manual", signal: init.signal ?? AbortSignal.timeout(opts.timeoutMs ?? 15_000) });
        const location = res.headers.get("location");
        if (res.status >= 300 && res.status < 400 && location) {
            if (hop >= maxRedirects) throw new UnsafeUrlError("Too many redirects");
            url = await assertPublicUrl(new URL(location, url));
            if (res.status === 303 || ((res.status === 301 || res.status === 302) && method === "POST")) {
                method = "GET";
                body = undefined;
            }
            continue;
        }
        return res;
    }
}

/** Downloads a file for sending: public URLs only, at most `maxBytes`. */
export async function fetchBytes(raw: string, maxBytes = 16 * 1024 * 1024): Promise<{ bytes: Uint8Array; mimetype: string; filename: string | null }> {
    const res = await safeFetch(raw);
    if (!res.ok) throw new Error(`The file could not be downloaded (${res.status})`);
    const declared = Number(res.headers.get("content-length") ?? 0);
    if (declared > maxBytes) throw new UnsafeUrlError("The file is too large");
    const reader = res.body?.getReader();
    if (!reader) throw new Error("The file is empty");
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > maxBytes) {
            await reader.cancel();
            throw new UnsafeUrlError("The file is too large");
        }
        chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
        bytes.set(c, offset);
        offset += c.length;
    }
    const mimetype = (res.headers.get("content-type") ?? "application/octet-stream").split(";")[0]!.trim();
    const name = decodeURIComponent(new URL(raw).pathname.split("/").pop() ?? "") || null;
    return { bytes, mimetype, filename: name };
}
