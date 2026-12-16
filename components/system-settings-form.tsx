"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { confirmAction } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Save, Upload, X, Image as ImageIcon, Key, Copy, RefreshCw } from "lucide-react";
import Image from "next/image";
import { regeneratePhoneSecret, savePhoneNumber, getPhoneSecret } from "@/app/whatsapp-actions";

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
    webhook_url?: string;
    webhook_password?: string;
  };
  whatsappSettings: {
    phone_number?: string;
    phone_secret?: string;
  };
  saveAction: (
    formData: FormData,
  ) => Promise<{ error?: string; success?: string }>;
  uploadAction: (
    file: File,
    type: "logo" | "favicon",
  ) => Promise<{ url?: string; error?: string }>;
  deleteAction: (
    fileUrl: string,
  ) => Promise<{ success?: string; error?: string }>;
}

export function SystemSettingsForm({
  initialSettings,
  saveAction,
  uploadAction,
  deleteAction,
  whatsappSettings,
}: SystemSettingsFormProps) {
  const [isPending, startTransition] = useTransition();
  const [isUploading, setIsUploading] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isCopying, setIsCopying] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [phoneSecret, setPhoneSecret] = useState<string | null>(null);
  const [hasSecret] = useState(!!whatsappSettings.phone_secret);
  const [phoneNumber, setPhoneNumber] = useState(
    whatsappSettings.phone_number || "",
  );
  const [savedPhone, setSavedPhone] = useState((whatsappSettings.phone_number || "").trim());

  // Form state
  const [logoUrl, setLogoUrl] = useState(initialSettings.logo_url || "");
  const [faviconUrl, setFaviconUrl] = useState(
    initialSettings.favicon_url || "",
  );
  const [primaryColor, setPrimaryColor] = useState(
    initialSettings.primary_color,
  );
  const [secondaryColor, setSecondaryColor] = useState(
    initialSettings.secondary_color,
  );
  const [accentColor, setAccentColor] = useState(initialSettings.accent_color);
  const [webhookUrl, setWebhookUrl] = useState(initialSettings.webhook_url || "");
  const [webhookPassword, setWebhookPassword] = useState(initialSettings.webhook_password || "");

  const handleFileUpload = async (file: File, type: "logo" | "favicon") => {
    setIsUploading(true);
    try {
      const result = await uploadAction(file, type);

      if (result.error) {
        toast.error(result.error);
      } else if (result.url) {
        if (type === "logo") {
          setLogoUrl(result.url);
        } else {
          setFaviconUrl(result.url);
        }
        toast.success(
          `${type === "logo" ? "Logo" : "Favicon"} uploaded successfully!`,
        );
      }
    } catch {
      toast.error("Failed to upload file");
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileDelete = async (type: "logo" | "favicon") => {
    const fileUrl = type === "logo" ? logoUrl : faviconUrl;
    if (!fileUrl) return;
    if (!(await confirmAction({ title: `Remove the ${type}?`, description: "The file is deleted; you can upload a new one any time.", confirmLabel: "Remove", danger: true }))) return;

    setIsUploading(true);
    try {
      const result = await deleteAction(fileUrl);

      if (result.error) {
        toast.error(result.error);
      } else {
        if (type === "logo") {
          setLogoUrl("");
        } else {
          setFaviconUrl("");
        }
        toast.success(
          `${type === "logo" ? "Logo" : "Favicon"} deleted successfully!`,
        );
      }
    } catch {
      toast.error("Failed to delete file");
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (formData: FormData) => {
    // Add current URLs to form data
    formData.set("logo_url", logoUrl);
    formData.set("favicon_url", faviconUrl);
    formData.set("primary_color", primaryColor);
    formData.set("secondary_color", secondaryColor);
    formData.set("accent_color", accentColor);
    formData.set("phone_number", phoneNumber);
    formData.set("webhook_url", webhookUrl);
    formData.set("webhook_password", webhookPassword);

    startTransition(async () => {
      const result = await saveAction(formData);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      // the API phone number is stored apart from the other settings: save it too when it changed
      if (phoneNumber.trim() && phoneNumber.trim() !== savedPhone) {
        const phone = await savePhoneNumber(phoneNumber);
        if (phone.error) {
          toast.error(phone.error);
          return;
        }
        setSavedPhone(phoneNumber.trim());
      }
      toast.success(result.success || "Settings saved successfully!");
    });
  };

  const handleCopySecret = async () => {
    setIsCopying(true);
    try {
      let secretToCopy = phoneSecret;
      
      // If secret is not in state but exists in DB, fetch it
      if (!secretToCopy && hasSecret) {
        secretToCopy = await getPhoneSecret();
        if (!secretToCopy) {
          setIsCopying(false);
          return;
        }
      }
      
      if (!secretToCopy) {
        setIsCopying(false);
        return;
      }
      
      await navigator.clipboard.writeText(secretToCopy);
      setIsCopied(true);
      
      // Reset "Copied" state after 2 seconds
      setTimeout(() => {
        setIsCopied(false);
      }, 2000);
    } catch {
      // Silent fail
    } finally {
      setIsCopying(false);
    }
  };

  const handleRegenerateSecret = async () => {
    if (!phoneNumber || phoneNumber.trim() === "") {
      toast.error("Enter and save the API phone number first");
      return;
    }

    setIsRegenerating(true);
    try {
      const result = await regeneratePhoneSecret(phoneNumber);
      if (!result.error && result.secret) {
        // Store secret in state for copying, but don't reveal it in UI
        setPhoneSecret(result.secret);
        toast.success("New secret made. Copy it now: the old one no longer works.");
      } else {
        toast.error(result.error || "Could not make a new secret");
      }
    } catch {
      toast.error("Could not make a new secret");
    } finally {
      setIsRegenerating(false);
    }
  };

  const handlePhoneNumberChange = (value: string) => {
    setPhoneNumber(value);
  };

  const handleSavePhoneNumber = async () => {
    if (!phoneNumber || phoneNumber.trim() === "") {
      toast.error("Phone number is required");
      return;
    }

    try {
      const result = await savePhoneNumber(phoneNumber);
      if (result.error) {
        toast.error(result.error);
      } else {
        setSavedPhone(phoneNumber.trim());
        toast.success(result.success || "Phone number saved successfully!");
      }
    } catch {
      toast.error("Failed to save phone number");
    }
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
            placeholder="Nova Relay"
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
            placeholder="WhatsApp marketing and automation"
            defaultValue={initialSettings.tagline || ""}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="support_email">Support Email</Label>
          <Input
            id="support_email"
            name="support_email"
            type="email"
            placeholder="support@example.com"
            defaultValue={initialSettings.support_email || ""}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="phone_number">API phone number</Label>
          <div className="flex gap-2">
            <Input
              id="phone_number"
              name="phone_number"
              type="tel"
              placeholder="+1234567890"
              value={phoneNumber}
              onChange={(e) => handlePhoneNumberChange(e.target.value)}
              className="flex-1"
            />
            <Button
              type="button"
              variant="outline"
              onClick={handleSavePhoneNumber}
            >
              <Save className="mr-2 h-4 w-4" />
              Save
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Required to generate phone secrets for WhatsApp API integration
          </p>
        </div>
      </div>

      {/*Phone Secreat Key*/}
      <div className="p-5 bg-gradient-to-br from-[#F8F9FC] to-white rounded-xl border-2 border-primary/20">
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-primary/10 to-[#25D366]/10 flex items-center justify-center">
              <Key className="h-5 w-5 text-primary" />
            </div>
            <div>
              <Label className="text-base font-semibold text-foreground">
                Phone Secret Key
              </Label>
              <p className="text-sm text-muted-foreground mt-0.5">
                {hasSecret || phoneSecret
                  ? "Your secret is stored securely. Click copy to use it."
                  : "Click 'Regenerate' to generate a new secret key"}
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <div className="flex-1">
              <Input
                value={hasSecret || phoneSecret ? "••••••••••••••••••••••••••••••••" : ""}
                readOnly
                className="font-mono text-sm bg-background"
                placeholder="Click regenerate to generate a new secret"
              />
            </div>
            <Button
              type="button"
              variant={isCopied ? "default" : "outline"}
              size={isCopied ? "sm" : "icon"}
              onClick={handleCopySecret}
              disabled={isCopying || (!phoneSecret && !hasSecret)}
              title={
                isCopied
                  ? "Copied!"
                  : phoneSecret || hasSecret
                  ? "Copy to clipboard"
                  : "Regenerate to reveal and copy"
              }
            >
              {isCopying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isCopied ? (
                <span className="text-xs font-medium">Copied</span>
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleRegenerateSecret}
              disabled={isRegenerating}
            >
              {isRegenerating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Regenerating...
                </>
              ) : (
                <>
                  <RefreshCw className="mr-2 h-4 w-4" />
                  Regenerate
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Webhook Automation Configuration */}
      <div className="p-5 bg-gradient-to-br from-[#F8F9FC] to-white rounded-xl border-2 border-primary/20">
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-emerald-500/10 to-[#25D366]/10 flex items-center justify-center">
              <Key className="h-5 w-5 text-emerald-600" />
            </div>
            <div>
              <Label className="text-base font-semibold text-foreground">
                Webhook Automation Settings
              </Label>
              <p className="text-sm text-muted-foreground mt-0.5">
                Configure external webhook URL for WhatsApp message automation
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="webhook_url">Webhook URL</Label>
              <Input
                id="webhook_url"
                name="webhook_url"
                type="url"
                placeholder="https://your-api.com/webhook"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                className="font-mono text-sm"
              />
              <p className="text-xs text-muted-foreground">
                External API endpoint where incoming WhatsApp messages will be sent
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="webhook_password">Webhook Password (Optional)</Label>
              <Input
                id="webhook_password"
                name="webhook_password"
                type="password"
                placeholder="Enter authorization password/secret"
                value={webhookPassword}
                onChange={(e) => setWebhookPassword(e.target.value)}
                className="font-mono text-sm"
              />
              <p className="text-xs text-muted-foreground">
                Optional Bearer token for securing webhook API calls
              </p>
            </div>
          </div>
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
                  onClick={() => handleFileDelete("logo")}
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
                  if (file) handleFileUpload(file, "logo");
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
                  onClick={() => handleFileDelete("favicon")}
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
                  if (file) handleFileUpload(file, "favicon");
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
              <p className="text-xs text-center text-muted-foreground">
                Primary
              </p>
            </div>
            <div className="flex-1 space-y-1">
              <div
                className="h-16 rounded-md shadow-sm"
                style={{ backgroundColor: secondaryColor }}
              />
              <p className="text-xs text-center text-muted-foreground">
                Secondary
              </p>
            </div>
            <div className="flex-1 space-y-1">
              <div
                className="h-16 rounded-md shadow-sm"
                style={{ backgroundColor: accentColor }}
              />
              <p className="text-xs text-center text-muted-foreground">
                Accent
              </p>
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
