import { z } from "zod";

export const audienceTypeEnum = z.enum(["whatsapp", "instagram", "sms", "email"]);
export const statusEnum = z.enum(["active", "inactive"]);

export const insertLeadsTaskSchema = z.object({
  prompt: z.string().min(3, "Prompt must be at least 3 characters"),
  audience_type: audienceTypeEnum,
  audience_id: z.union([z.number(), z.string()]).transform(Number).optional().nullable(),
  start_time: z.string().min(1, "Start time is required"),
  end_time: z.string().optional().nullable(),
  gap_interval: z.string().optional().nullable(),
  status: statusEnum.optional(),
  ignore_previous_runs: z.boolean().optional(),
});

export type InsertLeadsTask = z.infer<typeof insertLeadsTaskSchema>;

export const updateLeadsTaskStatusSchema = z.object({
  status: statusEnum,
});

// Using Pick ensures we only allow updating the status
export type UpdateLeadsTaskStatus = z.infer<typeof updateLeadsTaskStatusSchema>;
