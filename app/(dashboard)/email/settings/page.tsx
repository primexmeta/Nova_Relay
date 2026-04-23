import { getSettings, saveSettings } from "@/app/actions";
import { SettingsForm } from "@/components/settings-form";
import { Settings } from "lucide-react";

export default async function SettingsPage() {
    const settings = await getSettings();

    return (
        <div className="w-full space-y-8">
            {/* Page Header */}
            <header className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
                    <Settings className="h-6 w-6 text-primary" />
                </div>
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">Settings</h1>
                    <p className="text-muted-foreground text-sm mt-0.5">
                        Configure your email marketing settings
                    </p>
                </div>
            </header>

            {/* Settings Card */}
            <div className="bg-white rounded-xl border border-border overflow-hidden">
                <div className="px-6 py-5 border-b border-border">
                    <h2 className="text-lg font-semibold text-foreground">Email Configuration</h2>
                    <p className="text-sm text-muted-foreground mt-0.5">
                        Configure your email sending settings. These will be used for all email campaigns.
                    </p>
                </div>
                <div className="p-6">
                    <SettingsForm initialSettings={settings} saveAction={saveSettings} />
                </div>
            </div>
        </div>
    );
}
