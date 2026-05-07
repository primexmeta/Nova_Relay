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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { addEmailContact, getAllAudienceData } from "@/lib/contacts/contacts.action";
import { useRouter } from "next/navigation";

interface AddEmailContactDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AddEmailContactDialog({
  open,
  onOpenChange,
}: AddEmailContactDialogProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [audiences, setAudiences] = useState<any[]>([]);
  const [formData, setFormData] = useState({
    email: "",
    name: "",
    audience_id: "",
  });

  useEffect(() => {
    const fetchAudiences = async () => {
      const data = await getAllAudienceData();
      setAudiences(data);
    };
    if (open) {
      fetchAudiences();
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.email) {
      alert("Email is required");
      return;
    }

    if (!formData.audience_id) {
      alert("Please select an audience");
      return;
    }

    setLoading(true);
    try {
      const result = await addEmailContact({
        email: formData.email,
        name: formData.name || null,
        audience_id: formData.audience_id,
      });

      if (result.success) {
        onOpenChange(false);
        setFormData({ email: "", name: "", audience_id: "" });
        router.refresh();
      } else {
        alert(result.error || "Failed to add contact");
      }
    } catch (error) {
      console.error("Error adding Email contact:", error);
      alert("Failed to add contact");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Add Email Contact</DialogTitle>
          <DialogDescription>
            Add a new contact to your email audience
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="audience_id">
                Select Audience <span className="text-red-500">*</span>
              </Label>
              <Select
                value={formData.audience_id}
                onValueChange={(value) =>
                  setFormData({ ...formData, audience_id: value })
                }
                required
              >
                <SelectTrigger>
                  <SelectValue placeholder="Choose an audience" />
                </SelectTrigger>
                <SelectContent>
                  {audiences.length === 0 ? (
                    <SelectItem value="_" disabled>
                      No audiences available
                    </SelectItem>
                  ) : (
                    audiences.map((audience) => (
                      <SelectItem key={audience.id} value={audience.id}>
                        {audience.name}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="email">
                Email Address <span className="text-red-500">*</span>
              </Label>
              <Input
                id="email"
                type="email"
                placeholder="john@example.com"
                value={formData.email}
                onChange={(e) =>
                  setFormData({ ...formData, email: e.target.value })
                }
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                type="text"
                placeholder="John Doe"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Adding..." : "Add Contact"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
