// Public (NEXT_PUBLIC_*) values are inlined into the JS at build time. The release
// build uses these placeholders instead of real values; scripts/start-release.mjs
// swaps them for the self-hoster's .env values when the server starts.
//
// URL values use URL-shaped placeholders so code that parses them during the build
// (e.g. the Supabase client) doesn't throw.

export const PUBLIC_ENV = {
    NEXT_PUBLIC_SUPABASE_URL: { placeholder: "https://runtime-next-public-supabase-url.invalid", required: true },
    NEXT_PUBLIC_SUPABASE_ANON_KEY: { placeholder: "runtime-next-public-supabase-anon-key", required: true },
    NEXT_PUBLIC_WORKER_URL: { placeholder: "https://runtime-next-public-worker-url.invalid", required: true },
    NEXT_PUBLIC_APP_URL: { placeholder: "https://runtime-next-public-app-url.invalid", required: false },
    NEXT_PUBLIC_TINYMCE_API_KEY: { placeholder: "runtime-next-public-tinymce-api-key", required: false },
};
