import type { LayoutAuditConfig, ScriptablePage } from "layout-audit";

// Public routes are always audited. The authenticated dashboard routes are audited only
// when WEB_AUDIT_EMAIL + WEB_AUDIT_PASSWORD are set (a real Supabase user for this app):
//
//   bun add -d git+https://github.com/Saransh2705/layout-audit.git   (private repo; once per machine --
//   not a committed dependency, so this file is excluded from the Next build's type check)
//   WEB_AUDIT_EMAIL=... WEB_AUDIT_PASSWORD=... bunx layout-audit --config layout-audit.config.ts

const EMAIL = process.env.WEB_AUDIT_EMAIL;
const PASSWORD = process.env.WEB_AUDIT_PASSWORD;
const authenticated = !!(EMAIL && PASSWORD);

// Flip any page on/off here. Public pages are always on; dashboard pages only count when
// credentials are present (they'd just redirect to /login otherwise).
const PUBLIC_ROUTES: Record<string, boolean> = {
  "/login": true, // gets the "password revealed" scenario below
  "/unsubscribe/audit-test%40example.com": true,
  "/this-route-does-not-exist": true,
};

const DASHBOARD_ROUTES: Record<string, boolean> = {
  "/email/contacts": true,
  "/email/audience": true,
  "/email/templates": true,
  "/email/templates/new": true,
  "/email/campaigns": true,
  "/email/inbox": true,
  "/email/inboxx": true,
  "/email/automation": true,
  "/email/settings": true,
  "/whatsapp": true,
  "/whatsapp/audiences": true,
  "/whatsapp/audiences/new": true,
  "/whatsapp/templates": true,
  "/whatsapp/templates/new": true,
  "/whatsapp/campaigns": true,
  "/whatsapp/contact": true,
  "/whatsapp/groups": true,
  "/whatsapp/automation": true,
  "/whatsapp/webhook-automation": true,
  "/whatsapp/settings": true,
  // Loading this page starts QR/session work against the live WhatsApp backend -- not a
  // side-effect-free render. Flip to true only against a non-production backend.
  "/whatsapp/connect": false,
  "/whatsapp-api/settings": true,
  "/whatsapp-api/documentation": true,
  "/sms": true,
  "/sms/audiences": true,
  "/sms/templates": true,
  "/sms/campaigns": true,
  "/sms/settings": true,
  "/sms/connect": true,
  "/instagram": true,
  "/instagram/audiences": true,
  "/instagram/templates": true,
  "/instagram/campaigns": true,
  "/leads-extractor": true,
  "/logs/email": true,
  "/logs/sms": true,
  "/logs/whatsapp": true,
  "/logs/ai": true,
  "/mcp": true,
  "/profile": true,
  "/staff": true,
  "/system-settings": true,
};

async function submitLogin(page: ScriptablePage, email: string, password: string) {
  await page.waitForSelector("form input[name=email]");
  await page.evaluate(
    (creds: { email: string; password: string }) => {
      const form = document.querySelector("form")!;
      const set = (el: HTMLInputElement, v: string) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
        setter.call(el, v);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      };
      set(form.querySelector("input[name=email]")!, creds.email);
      set(form.querySelector("input[name=password]")!, creds.password);
      form.requestSubmit();
    },
    { email, password }
  );
}

const config: LayoutAuditConfig = {
  baseUrl: process.env.WEB_URL || "http://127.0.0.1:3000",
  browsers: ["chromium", "firefox"],
  colorSchemes: ["light", "dark"],
  viewports: [
    { name: "mobile", width: 375, height: 700 },
    { name: "tablet", width: 768, height: 1024 },
    { name: "desktop", width: 1440, height: 900 },
  ],
  routes: {
    ...PUBLIC_ROUTES,
    "/login": {
      scenarios: [
        {
          name: "password revealed",
          run: ({ page }) => page.click('button[aria-label="Show password"]'),
        },
      ],
    },
    ...(authenticated ? DASHBOARD_ROUTES : {}),
  },
  login: authenticated
    ? async (page, baseUrl) => {
        await page.goto(new URL("/login", baseUrl).toString(), { waitUntil: "load" });
        await submitLogin(page, EMAIL!, PASSWORD!);
        await page.waitForFunction(() => !location.pathname.startsWith("/login"));
      }
    : undefined,
  // Decorative glow rings positioned 4px outside their parent on purpose (Tailwind `-inset-1`).
  ignoreSelectors: ['[class~="-inset-1"]', '[class~="-inset-2"]'],
  // The dashboard shell holds a lot of real data labels -- stress is where the long-name bugs live.
  stressContent: authenticated,
  settleMs: 300,
  outDir: "layout-audit-report",
  failOn: "all",
};

export default config;
