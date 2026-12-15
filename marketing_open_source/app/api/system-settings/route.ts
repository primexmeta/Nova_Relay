import { getSystemSettings } from "@/app/actions";
import { NextResponse } from "next/server";

// Per request, never prerendered: a GET with no dynamic APIs is otherwise baked at build
// time, freezing whatever branding (or defaults) existed on the build machine.
export const dynamic = "force-dynamic";

export async function GET() {
    try {
        // This route is public (the login page reads branding from it), so the
        // webhook credentials must never be part of the response.
        const { webhook_url, webhook_password, ...branding } = await getSystemSettings();
        return NextResponse.json(branding);
    } catch (error) {
        console.error('Failed to fetch system settings:', error);
        return NextResponse.json(
            { error: 'Failed to fetch system settings' },
            { status: 500 }
        );
    }
}
