import { getSystemSettings, saveSystemSettings, uploadBrandingFile, deleteBrandingFile } from "@/app/actions";
import { getWhatsAppApiSettings } from "@/app/whatsapp-actions";
import { SystemSettingsForm } from "@/components/system-settings-form";
import { Settings } from "lucide-react";
import { UpdateCard } from "@/components/update-card";
import { currentVersion, getUpdateStatus } from "@/lib/update-check";

export default async function SystemSettingsPage() {
    const settings = await getSystemSettings();
    const whatsapp = await getWhatsAppApiSettings();

    // Wrapper for upload action that's compatible with client component
    const uploadActionWrapper = async (file: File, type: 'logo' | 'favicon') => {
        'use server';
        return uploadBrandingFile(file, type);
    };

    // Wrapper for delete action
    const deleteActionWrapper = async (fileUrl: string) => {
        'use server';
        return deleteBrandingFile(fileUrl);
    };

    return (
        <div className="w-full space-y-8">
            {/* Page Header */}
            <header className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
                    <Settings className="h-6 w-6 text-primary" />
                </div>
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">System Settings</h1>
                    <p className="text-muted-foreground text-sm mt-0.5">
                        Configure your company branding and application theme
                    </p>
                </div>
            </header>

            {/* Settings Card */}
            <div className="bg-card rounded-xl border border-border overflow-hidden">
                <div className="px-6 py-5 border-b border-border">
                    <h2 className="text-lg font-semibold text-foreground">Branding & Theme</h2>
                    <p className="text-sm text-muted-foreground mt-0.5">
                        Customize your application with your company&apos;s branding and colors
                    </p>
                </div>
                <div className="p-6">
                    <SystemSettingsForm 
                        initialSettings={settings} 
                        saveAction={saveSystemSettings}
                        uploadAction={uploadActionWrapper}
                        deleteAction={deleteActionWrapper}
                        whatsappSettings={whatsapp}
                    />
                </div>
            </div>

            <UpdateCard initial={getUpdateStatus()} version={currentVersion()} />
        </div>
    );
}
