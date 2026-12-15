"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, User, Phone } from "lucide-react";
import { toast } from "sonner";
import {
  addWebhookContact,
  updateWebhookContact,
  type WebhookContact,
} from "@/lib/webhook/webhook-contact.action";
import { useRouter } from "next/navigation";

interface WebhookContactDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contact?: WebhookContact | null;
}

export function WebhookContactDialog({
  open,
  onOpenChange,
  contact,
}: WebhookContactDialogProps) {
  const router = useRouter();
  const isEdit = !!contact;

  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    username: "",
    contact_number: "",
  });
  const [errors, setErrors] = useState<{ username?: string; contact_number?: string }>({});

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the form each time the dialog opens
      setFormData({
        username: contact?.username ?? "",
        contact_number: contact?.contact_number ?? "",
      });
      setErrors({});
    }
  }, [open, contact]);

  function validate(): boolean {
    const newErrors: typeof errors = {};
    if (!formData.username.trim()) {
      newErrors.username = "Username is required.";
    }
    if (!formData.contact_number.trim()) {
      newErrors.contact_number = "Contact number is required.";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    try {
      const result = isEdit
        ? await updateWebhookContact(contact!.id, formData)
        : await addWebhookContact(formData);

      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success(result.success);
        onOpenChange(false);
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-1">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#25D366]/10 to-[#128C7E]/10 flex items-center justify-center">
              <Phone className="h-5 w-5 text-[#25D366]" />
            </div>
            <div>
              <DialogTitle className="text-lg">
                {isEdit ? "Edit Contact" : "Add Webhook Contact"}
              </DialogTitle>
              <DialogDescription className="text-xs">
                {isEdit
                  ? "Update the contact details below."
                  : "Enter the details for the new webhook contact."}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          <div className="grid gap-4 py-4">
            {/* Username */}
            <div className="grid gap-1.5">
              <Label htmlFor="username" className="text-sm font-medium">
                Username <span className="text-red-500">*</span>
              </Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="username"
                  type="text"
                  placeholder="e.g. John Doe"
                  className="pl-9"
                  value={formData.username}
                  onChange={(e) => {
                    setFormData({ ...formData, username: e.target.value });
                    if (errors.username) setErrors({ ...errors, username: undefined });
                  }}
                />
              </div>
              {errors.username && (
                <p className="text-xs text-red-500">{errors.username}</p>
              )}
            </div>

            {/* Contact Number */}
            <div className="grid gap-1.5">
              <Label htmlFor="contact_number" className="text-sm font-medium">
                Contact Number <span className="text-red-500">*</span>
              </Label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="contact_number"
                  type="tel"
                  placeholder="e.g. +971501234567"
                  className="pl-9"
                  value={formData.contact_number}
                  onChange={(e) => {
                    setFormData({ ...formData, contact_number: e.target.value });
                    if (errors.contact_number)
                      setErrors({ ...errors, contact_number: undefined });
                  }}
                />
              </div>
              {errors.contact_number && (
                <p className="text-xs text-red-500">{errors.contact_number}</p>
              )}
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="bg-[#25D366] hover:bg-[#1ebe5d] text-white gap-1.5"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEdit ? "Save Changes" : "Add Contact"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
