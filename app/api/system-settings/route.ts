import { getSystemSettings } from "@/app/actions";
import { NextResponse } from "next/server";

export async function GET() {
    try {
        const settings = await getSystemSettings();
        return NextResponse.json(settings);
    } catch (error) {
        console.error('Failed to fetch system settings:', error);
        return NextResponse.json(
            { error: 'Failed to fetch system settings' },
            { status: 500 }
        );
    }
}
