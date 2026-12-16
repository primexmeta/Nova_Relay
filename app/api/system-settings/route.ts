import { getBranding } from "@/lib/system-settings";
import { NextResponse } from "next/server";

// Per request, never prerendered: a GET with no dynamic APIs is otherwise baked at build
// time, freezing whatever branding (or defaults) existed on the build machine.
export const dynamic = "force-dynamic";

export async function GET() {
    try {
        // Public (the login page reads branding from it): branding only, never the webhook credentials.
        return NextResponse.json(await getBranding());
    } catch (error) {
        console.error('Failed to fetch system settings:', error);
        return NextResponse.json(
            { error: 'Failed to fetch system settings' },
            { status: 500 }
        );
    }
}
