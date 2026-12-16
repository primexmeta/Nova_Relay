// Outbound requests to addresses a CUSTOMER typed (a webhook URL, a command automation's HTTP call, a media URL). In a
// multi-customer cloud those must never reach the server's own network: loopback, the cloud metadata address
// (169.254.169.254), private ranges. Every such request goes through here: the target is resolved first and refused if any
// address is not public, redirects are followed by hand and each hop is checked again, and downloads have a size cap.
//
// The connection itself is made through an undici Agent whose DNS lookup refuses any address that is not public, so a
// name that resolves to a public address when checked and a private one when connecting (DNS rebinding) is refused too.

import { lookup } from "node:dns/promises";
import { lookup as lookupCb, type LookupAddress } from "node:dns";
import net from "node:net";
import { Agent, fetch as undiciFetch } from "undici";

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

/** The eight 16-bit groups of an IPv6 address (a trailing dotted IPv4 counts as two), or null. */
function v6Groups(ip: string): number[] | null {
    let x = ip.toLowerCase().split("%")[0]!;
    const dotted = x.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
    if (dotted) {
        if (net.isIPv4(dotted[2]!) === false) return null;
        const [a, b, c, d] = v4(dotted[2]!) as [number, number, number, number];
        x = `${dotted[1]}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
    }
    const halves = x.split("::");
    if (halves.length > 2) return null;
    const part = (h: string) => (h ? h.split(":") : []);
    const head = part(halves[0]!), tail = halves.length === 2 ? part(halves[1]!) : [];
    const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
    if (fill < 0 || (halves.length === 1 && head.length !== 8)) return null;
    const groups = [...head, ...Array(fill).fill("0"), ...tail].map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
    return groups.length === 8 && groups.every((g) => !Number.isNaN(g)) ? groups : null;
}

const v4From = (hi: number, lo: number) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;

function isPublicV6(ip: string): boolean {
    const g = v6Groups(ip);
    if (!g) return false;
    const zero = (from: number, to: number) => g.slice(from, to).every((n) => n === 0);
    if (zero(0, 8)) return false; // ::
    if (zero(0, 7) && g[7] === 1) return false; // ::1
    // IPv4 hidden inside IPv6: mapped (::ffff:a.b.c.d), SIIT (::ffff:0:a.b.c.d), compatible (::a.b.c.d), NAT64 (64:ff9b::/96)
    if (zero(0, 5) && g[5] === 0xffff) return isPublicV4(v4From(g[6]!, g[7]!));
    if (zero(0, 4) && g[4] === 0xffff && g[5] === 0) return isPublicV4(v4From(g[6]!, g[7]!));
    if (zero(0, 6)) return isPublicV4(v4From(g[6]!, g[7]!));
    if (g[0] === 0x64 && g[1] === 0xff9b && zero(2, 6)) return isPublicV4(v4From(g[6]!, g[7]!));
    if (g[0] === 0x64 && g[1] === 0xff9b && g[2] === 1) return false; // local-use NAT64 64:ff9b:1::/48
    if (g[0] === 0x2002) return isPublicV4(v4From(g[1]!, g[2]!)); // 6to4 carries its IPv4 in groups 1-2
    if (g[0] === 0x2001 && g[1] === 0) return false; // Teredo 2001::/32 tunnels to an IPv4 it hides
    if (g[0] === 0x100 && zero(1, 4)) return false; // discard-only 100::/64
    if (g[0] === 0x2001 && g[1] === 0xdb8) return false; // documentation
    if ((g[0]! & 0xfe00) === 0xfc00) return false; // unique local fc00::/7
    if ((g[0]! & 0xffc0) === 0xfe80) return false; // link-local fe80::/10
    if ((g[0]! & 0xffc0) === 0xfec0) return false; // site-local fec0::/10 (deprecated, still private)
    if ((g[0]! & 0xff00) === 0xff00) return false; // multicast
    if (g[0]! < 0x2000 || g[0]! > 0x3fff) return false; // only 2000::/3 is global unicast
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

// Every connection resolves the name again and refuses it unless every address is public: the address checked is the
// address connected to.
const publicOnlyLookup = (
    hostname: string,
    options: object,
    callback: (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void
): void => {
    lookupCb(hostname, { ...options, all: true, verbatim: true }, (err, addresses) => {
        if (err) return callback(err, []);
        const list = addresses as LookupAddress[];
        if (!list.length || list.some((a) => !isPublicIp(a.address))) {
            return callback(Object.assign(new UnsafeUrlError("That address points to this server's own network"), { code: "EUNSAFE" }), []);
        }
        const wantsAll = (options as { all?: boolean }).all;
        if (wantsAll) return callback(null, list);
        callback(null, list[0]!.address, list[0]!.family);
    });
};

type UndiciInit = NonNullable<Parameters<typeof undiciFetch>[1]>;

const publicOnlyAgent = new Agent({ connect: { lookup: publicOnlyLookup } });

/** fetch() for customer-supplied URLs: vetted, redirects checked hop by hop, and a hard timeout. */
export async function safeFetch(raw: string | URL, init: RequestInit = {}, opts: { maxRedirects?: number; timeoutMs?: number } = {}): Promise<Response> {
    const maxRedirects = opts.maxRedirects ?? 3;
    let url = await assertPublicUrl(raw);
    let method = init.method ?? "GET";
    let body = init.body;
    for (let hop = 0; ; hop++) {
        // undici's own fetch, so the pinned Agent is used; its types differ from the DOM's only in name
        const res = (await undiciFetch(url, {
            ...(init as UndiciInit),
            method,
            body: body as UndiciInit["body"],
            redirect: "manual",
            signal: init.signal ?? AbortSignal.timeout(opts.timeoutMs ?? 15_000),
            dispatcher: publicOnlyAgent,
        })) as unknown as Response;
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
