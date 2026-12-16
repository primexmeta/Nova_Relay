import { expect, test } from "vitest"
import { getDb } from "../../lib/db"
import { getBranding, readSystemSettings } from "../../lib/system-settings"

// The login page and every page's <head> read branding without a session: the webhook credentials never go with it.
test("branding leaves out the webhook URL and password", async () => {
    // the table is seeded with its one row
    const { error } = await getDb().from("system_settings").update({ company_name: "Acme", webhook_url: "https://hooks.example/x", webhook_password: "hunter2" }).not("id", "is", null)
    if (error) throw new Error(error.message)
    expect((await readSystemSettings()).webhook_password).toBe("hunter2")
    const branding = await getBranding()
    expect(branding.company_name).toBe("Acme")
    expect(branding).not.toHaveProperty("webhook_password")
    expect(branding).not.toHaveProperty("webhook_url")
})
