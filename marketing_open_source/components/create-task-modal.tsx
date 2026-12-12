"use client";

import { useState } from "react";
import {
  Plus,
  Loader2,
  Target,
  MessageSquare,
  Clock,
  CalendarDays,
  Zap,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { z } from "zod";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";
import { insertLeadsTaskSchema } from "@/lib/leads/schema";
import { addLeadsTask } from "@/lib/leads/leads.action";

export function CreateTaskModal() {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<z.input<typeof insertLeadsTaskSchema>>({
    resolver: zodResolver(insertLeadsTaskSchema),
    defaultValues: {
      prompt: "",
      audience_type: "whatsapp",
      audience_id: null,
      start_time: new Date().toISOString().slice(0, 16),
      end_time: "",
      gap_interval: "24 hours",
      status: "active",
      ignore_previous_runs: false,
    },
  });

  const onSubmit = async (values: any) => {
    setIsSubmitting(true);
    // clean empty end time string to null to insert cleanly into postgres
    if (values.end_time === "") values.end_time = null;

    const result = await addLeadsTask(values);
    setIsSubmitting(false);

    if (result.success) {
      toast.success("Task created successfully!");
      setOpen(false);
      form.reset();
    } else {
      toast.error(result.error || "Failed to create task");
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2.5 rounded-lg font-medium text-sm flex items-center gap-2 transition-all shadow-sm">
          <Plus className="w-4 h-4" />
          New Task
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px] p-0 overflow-hidden border-0 shadow-2xl">
        <DialogHeader className="bg-muted/50 border-b border-border px-6 py-4">
          <DialogTitle className="flex items-center gap-2 text-xl text-foreground">
            <Zap className="w-5 h-5 text-primary" />
            Create Lead Task
          </DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Configure your automated extraction and messaging task here.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="px-6 py-5 space-y-5"
        >
          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-foreground flex items-center gap-1.5">
              <Target className="w-4 h-4 text-muted-foreground" />
              Target Platform
            </label>
            <select
              {...form.register("audience_type")}
              className="w-full border border-input bg-muted/30 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary focus:bg-background outline-none transition-all"
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="instagram">Instagram</option>
              <option value="sms">SMS</option>
              <option value="email">Email</option>
            </select>
            {form.formState.errors.audience_type && (
              <p className="text-xs text-red-500 mt-1">
                {form.formState.errors.audience_type.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-foreground flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-muted-foreground" />
              Extraction Prompt
            </label>
            <textarea
              {...form.register("prompt")}
              placeholder="e.g. Find real estate agents in Miami..."
              className="w-full border border-input bg-muted/30 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary focus:bg-background outline-none min-h-[90px] resize-none transition-all placeholder:text-muted-foreground"
            />
            {form.formState.errors.prompt && (
              <p className="text-xs text-red-500 mt-1">
                {form.formState.errors.prompt.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-muted-foreground" />
                Start Time
              </label>
              <input
                type="datetime-local"
                {...form.register("start_time")}
                className="w-full border border-input bg-muted/30 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary focus:bg-background outline-none transition-all text-foreground"
              />
              {form.formState.errors.start_time && (
                <p className="text-xs text-red-500 mt-1">
                  {form.formState.errors.start_time.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-muted-foreground" />
                End Time{" "}
                <span className="text-xs text-muted-foreground font-normal">
                  (Optional)
                </span>
              </label>
              <input
                type="datetime-local"
                {...form.register("end_time")}
                className="w-full border border-input bg-muted/30 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary focus:bg-background outline-none transition-all text-foreground"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-muted-foreground" />
                Gap Interval
              </label>
              <input
                type="text"
                placeholder="e.g. 24 hours, 30 minutes..."
                {...form.register("gap_interval")}
                className="w-full border border-input bg-muted/30 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary focus:bg-background outline-none transition-all text-foreground placeholder:text-muted-foreground"
              />
              {form.formState.errors.gap_interval && (
                <p className="text-xs text-red-500 mt-1">
                  {form.formState.errors.gap_interval.message}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-foreground mb-2 block">
                Optional
              </label>
              <label className="flex items-center gap-2 cursor-pointer group">
                <input
                  type="checkbox"
                  {...form.register("ignore_previous_runs")}
                  className="w-4 h-4 rounded border-input text-primary focus:ring-2 focus:ring-primary/20 focus:ring-offset-0 cursor-pointer"
                />
                <span className="text-sm text-muted-foreground group-hover:text-foreground transition-colors">
                  Ignore Previous Runs
                </span>
              </label>
              {form.formState.errors.ignore_previous_runs && (
                <p className="text-xs text-red-500 mt-1">
                  {form.formState.errors.ignore_previous_runs.message}
                </p>
              )}
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-foreground text-background hover:bg-foreground/90 font-medium rounded-lg px-4 py-2.5 flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating Task...
                </>
              ) : (
                "Launch Task"
              )}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
