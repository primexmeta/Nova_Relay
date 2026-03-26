"use client"

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Save, Upload, X, Image as ImageIcon } from "lucide-react";
import Image from "next/image";

interface SystemSettingsFormProps {
    initialSettings: {
        company_name: string;
        tagline?: string;
        support_email?: string;
        logo_url?: string;
        favicon_url?: string;
        primary_color: string;
        secondary_color: string;
        accent_color: string;
    };
    saveAction: (formData: FormData) => Promise<{ error?: string; success?: string }>;
    uploadAction: (file: File, type: 'logo' | 'favicon') => Promise<{ url?: string; error?: string }>;
    deleteAction: (fileUrl: string) => Promise<{ success?: string; error?: string }>;
}

export function SystemSettingsForm({ 
    initialSettings, 
    saveAction, 
    uploadAction,
    deleteAction 
}: SystemSettingsFormProps) {
    const [isPending, startTransition] = useTransition();
    const [isUploading, setIsUploading] = useState(false);
    
    // Form state
    const [logoUrl, setLogoUrl] = useState(initialSettings.logo_url || '');
    const [faviconUrl, setFaviconUrl] = useState(initialSettings.favicon_url || '');
    const [primaryColor, setPrimaryColor] = useState(initialSettings.primary_color);
    const [secondaryColor, setSecondaryColor] = useState(initialSettings.secondary_color);
    const [accentColor, setAccentColor] = useState(initialSettings.accent_color);

    const handleFileUpload = async (file: File, type: 'logo' | 'favicon') => {
        setIsUploading(true);
        try {
            const result = await uploadAction(file, type);
            
            if (result.error) {
                toast.error(result.error);
            } else if (result.url) {
                if (type === 'logo') {
                    setLogoUrl(result.url);
                } else {
                    setFaviconUrl(result.url);
                }
                toast.success(`${type === 'logo' ? 'Logo' : 'Favicon'} uploaded successfully!`);
            }
        } catch (error) {
            toast.error('Failed to upload file');
        } finally {
            setIsUploading(false);
        }
    };

    const handleFileDelete = async (type: 'logo' | 'favicon') => {
        const fileUrl = type === 'logo' ? logoUrl : faviconUrl;
        if (!fileUrl) return;

        setIsUploading(true);
        try {
            const result = await deleteAction(fileUrl);
            
            if (result.error) {
                toast.error(result.error);
            } else {
                if (type === 'logo') {
                    setLogoUrl('');
                } else {
                    setFaviconUrl('');
                }
                toast.success(`${type === 'logo' ? 'Logo' : 'Favicon'} deleted successfully!`);
            }
        } catch (error) {
            toast.error('Failed to delete file');
        } finally {
            setIsUploading(false);
        }
    };

    const handleSubmit = async (formData: FormData) => {
        // Add current URLs to form data
        formData.set('logo_url', logoUrl);
        formData.set('favicon_url', faviconUrl);
        formData.set('primary_color', primaryColor);
        formData.set('secondary_color', secondaryColor);
        formData.set('accent_color', accentColor);

        startTransition(async () => {
            const result = await saveAction(formData);
            if (result.error) {
                toast.error(result.error);
            } else {
                toast.success(result.success || "Settings saved successfully!");
            }
        });
    };

    return (
        <form action={handleSubmit} className="space-y-8">
            {/* Company Information */}
            <div className="space-y-4">
                <div>
                    <h3 className="text-lg font-semibold">Company Information</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                        Basic information about your company
                    </p>
                </div>

                <div className="space-y-2">
                    <Label htmlFor="company_name">Company Name *</Label>
                    <Input
                        id="company_name"
                        name="company_name"
                        type="text"
                        placeholder="Marketing AI"
                        defaultValue={initialSettings.company_name}
                        required
                    />
                </div>

                <div className="space-y-2">
                    <Label htmlFor="tagline">Tagline</Label>
                    <Input
                        id="tagline"
                        name="tagline"
                        type="text"
                        placeholder="Powerful Email & WhatsApp Marketing"
                        defaultValue={initialSettings.tagline || ''}
                    />
                </div>

                <div className="space-y-2">
                    <Label htmlFor="support_email">Support Email</Label>
                    <Input
                        id="support_email"
                        name="support_email"
                        type="email"
                        placeholder="support@example.com"
                        defaultValue={initialSettings.support_email || ''}
                    />
                </div>
            </div>

            {/* Branding Assets */}
            <div className="space-y-4 border-t pt-6">
                <div>
                    <h3 className="text-lg font-semibold">Branding Assets</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                        Upload your company logo and favicon
                    </p>
                </div>

                {/* Logo Upload */}
                <div className="space-y-2">
                    <Label>Company Logo</Label>
                    <div className="flex items-start gap-4">
                        {logoUrl ? (
                            <div className="relative w-40 h-20 border rounded-lg overflow-hidden bg-white flex items-center justify-center">
                                <Image
                                    src={logoUrl}
                                    alt="Company Logo"
                                    fill
                                    className="object-contain p-2"
                                />
                                <button
                                    type="button"
                                    onClick={() => handleFileDelete('logo')}
                                    disabled={isUploading}
                                    className="absolute top-1 right-1 h-6 w-6 rounded-full bg-destructive text-white flex items-center justify-center hover:bg-destructive/90"
                                >
                                    <X className="h-3 w-3" />
                                </button>
                            </div>
                        ) : (
                            <div className="w-40 h-20 border-2 border-dashed rounded-lg flex items-center justify-center bg-muted/30">
                                <ImageIcon className="h-8 w-8 text-muted-foreground" />
                            </div>
                        )}
                        <div className="flex-1 space-y-2">
                            <Input
                                type="file"
                                accept="image/png,image/jpeg,image/jpg,image/svg+xml,image/webp"
                                onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) handleFileUpload(file, 'logo');
                                }}
                                disabled={isUploading}
                                className="cursor-pointer"
                            />
                            <p className="text-xs text-muted-foreground">
                                Recommended: SVG or PNG with transparent background. Max 2MB.
                            </p>
                        </div>
                    </div>
                </div>

                {/* Favicon Upload */}
                <div className="space-y-2">
                    <Label>Favicon</Label>
                    <div className="flex items-start gap-4">
                        {faviconUrl ? (
                            <div className="relative w-16 h-16 border rounded-lg overflow-hidden bg-white flex items-center justify-center">
                                <Image
                                    src={faviconUrl}
                                    alt="Favicon"
                                    fill
                                    className="object-contain p-1"
                                />
                                <button
                                    type="button"
                                    onClick={() => handleFileDelete('favicon')}
                                    disabled={isUploading}
                                    className="absolute top-0 right-0 h-5 w-5 rounded-full bg-destructive text-white flex items-center justify-center hover:bg-destructive/90"
                                >
                                    <X className="h-3 w-3" />
                                </button>
                            </div>
                        ) : (
                            <div className="w-16 h-16 border-2 border-dashed rounded-lg flex items-center justify-center bg-muted/30">
                                <ImageIcon className="h-6 w-6 text-muted-foreground" />
                            </div>
                        )}
                        <div className="flex-1 space-y-2">
                            <Input
                                type="file"
                                accept="image/png,image/jpeg,image/jpg,image/svg+xml,image/webp,image/x-icon"
                                onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) handleFileUpload(file, 'favicon');
                                }}
                                disabled={isUploading}
                                className="cursor-pointer"
                            />
                            <p className="text-xs text-muted-foreground">
                                Recommended: 32x32px or 64x64px PNG/ICO. Max 2MB.
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Theme Colors */}
            <div className="space-y-4 border-t pt-6">
                <div>
                    <h3 className="text-lg font-semibold">Theme Colors</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                        Customize the color scheme of your application
                    </p>
                </div>

                <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="primary_color">Primary Color</Label>
                        <div className="flex gap-2">
                            <Input
                                id="primary_color"
                                type="color"
                                value={primaryColor}
                                onChange={(e) => setPrimaryColor(e.target.value)}
                                className="w-20 h-10 cursor-pointer"
                            />
                            <Input
                                type="text"
                                value={primaryColor}
                                onChange={(e) => setPrimaryColor(e.target.value)}
                                className="flex-1 font-mono text-sm"
                            />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="secondary_color">Secondary Color</Label>
                        <div className="flex gap-2">
                            <Input
                                id="secondary_color"
                                type="color"
                                value={secondaryColor}
                                onChange={(e) => setSecondaryColor(e.target.value)}
                                className="w-20 h-10 cursor-pointer"
                            />
                            <Input
                                type="text"
                                value={secondaryColor}
                                onChange={(e) => setSecondaryColor(e.target.value)}
                                className="flex-1 font-mono text-sm"
                            />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="accent_color">Accent Color</Label>
                        <div className="flex gap-2">
                            <Input
                                id="accent_color"
                                type="color"
                                value={accentColor}
                                onChange={(e) => setAccentColor(e.target.value)}
                                className="w-20 h-10 cursor-pointer"
                            />
                            <Input
                                type="text"
                                value={accentColor}
                                onChange={(e) => setAccentColor(e.target.value)}
                                className="flex-1 font-mono text-sm"
                            />
                        </div>
                    </div>
                </div>

                {/* Color Preview */}
                <div className="p-4 border rounded-lg bg-muted/30 space-y-3">
                    <p className="text-sm font-medium">Color Preview</p>
                    <div className="flex gap-3">
                        <div className="flex-1 space-y-1">
                            <div 
                                className="h-16 rounded-md shadow-sm"
                                style={{ backgroundColor: primaryColor }}
                            />
                            <p className="text-xs text-center text-muted-foreground">Primary</p>
                        </div>
                        <div className="flex-1 space-y-1">
                            <div 
                                className="h-16 rounded-md shadow-sm"
                                style={{ backgroundColor: secondaryColor }}
                            />
                            <p className="text-xs text-center text-muted-foreground">Secondary</p>
                        </div>
                        <div className="flex-1 space-y-1">
                            <div 
                                className="h-16 rounded-md shadow-sm"
                                style={{ backgroundColor: accentColor }}
                            />
                            <p className="text-xs text-center text-muted-foreground">Accent</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Submit Button */}
            <div className="flex justify-end border-t pt-6">
                <Button type="submit" disabled={isPending || isUploading} size="lg">
                    {isPending ? (
                        <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Saving...
                        </>
                    ) : (
                        <>
                            <Save className="mr-2 h-4 w-4" />
                            Save Settings
                        </>
                    )}
                </Button>
            </div>
        </form>
    );
}
