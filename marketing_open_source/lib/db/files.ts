// Uploaded and downloaded files (chat media, profile photos, campaign attachments, logos) on disk under
// DATA_DIR/files/<bucket>/<path>, served at /files/<bucket>/<path>. The random part of each path is what keeps a file
// private, as with a public storage bucket: the dashboard and WhatsApp fetch them by URL.

import fs from "node:fs"
import path from "node:path"
import { dataDir } from "./paths"

export const FILES_PREFIX = "/files"
const BUCKETS = new Set(["whatsapp-media", "branding"])

const root = () => path.join(/*turbopackIgnore: true*/ dataDir(), "files")

/** The file on disk for a bucket path, or null when it would escape the files folder. */
export const filePath = (bucket: string, p: string): string | null => {
    if (!BUCKETS.has(bucket)) return null
    const base = path.join(root(), bucket)
    const full = path.resolve(/*turbopackIgnore: true*/ base, p.replace(/^\/+/, ""))
    return full.startsWith(base + path.sep) ? full : null
}

/** The file on disk behind a /files/... URL (absolute or relative), or null. */
export const fileForUrl = (url: string): string | null => {
    let pathname = url
    try { pathname = new URL(url, "http://local").pathname } catch { /* keep as is */ }
    if (!pathname.startsWith(`${FILES_PREFIX}/`)) return null
    const [bucket, ...rest] = decodeURIComponent(pathname.slice(FILES_PREFIX.length + 1)).split("/")
    return bucket ? filePath(bucket, rest.join("/")) : null
}

type Err = { message: string } | null

/** storage.from(bucket).upload / getPublicUrl / remove, as the code used with a storage bucket. */
export const storage = {
    from: (bucket: string) => ({
        upload: async (p: string, body: Uint8Array | ArrayBuffer | Blob | Buffer, opts: { contentType?: string; upsert?: boolean; cacheControl?: string } = {}): Promise<{ data: { path: string } | null; error: Err }> => {
            const full = filePath(bucket, p)
            if (!full) return { data: null, error: { message: `invalid path ${bucket}/${p}` } }
            try {
                if (!opts.upsert && fs.existsSync(/*turbopackIgnore: true*/ full)) return { data: null, error: { message: "The resource already exists" } }
                fs.mkdirSync(path.dirname(full), { recursive: true })
                const bytes = body instanceof Blob ? Buffer.from(await body.arrayBuffer()) : Buffer.from(body as ArrayBuffer)
                fs.writeFileSync(full, bytes)
                return { data: { path: p }, error: null }
            } catch (e) {
                return { data: null, error: { message: e instanceof Error ? e.message : String(e) } }
            }
        },
        getPublicUrl: (p: string) => ({ data: { publicUrl: `${FILES_PREFIX}/${bucket}/${p.split("/").map(encodeURIComponent).join("/")}` } }),
        remove: async (paths: string[]): Promise<{ data: null; error: Err }> => {
            for (const p of paths) {
                const full = filePath(bucket, p)
                if (full) fs.rmSync(full, { force: true })
            }
            return { data: null, error: null }
        },
    }),
}
