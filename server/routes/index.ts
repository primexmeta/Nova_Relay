import { Router } from "express";
import qrRoutes from "./src/qrRoutes";
import authRoutes from "./src/authRoutes";
import messageRoutes from "./src/messageRoutes";
import groupRoutes from "./src/groupRoutes";
import validateNumberRoutes from "./src/validateNumberRoutes";
import audienceRoutes from "./src/audienceRoutes";
import contactRoutes from "./src/contactRoutes";
import optOutRoutes from "./src/optOutRoutes";
import templateRoutes from "./src/templateRoutes";
import mediaRoutes from "./src/mediaRoutes";
import campaignRoutes from "./src/campaignRoutes";
import automationRoutes from "./src/automationRoutes";
import flowRoutes from "./src/flowRoutes";
import automationListRoutes from "./src/automationListRoutes";
import webhookContactRoutes from "./src/webhookContactRoutes";
import inboxRoutes from "./src/inboxRoutes";
import whatsappConnectionRoutes from "./src/whatsappConnectionRoutes";
import inboxReadRoutes from "./src/inboxReadRoutes";
import logRoutes from "./src/logRoutes";
import settingsRoutes from "./src/settingsRoutes";
import platformRoutes from "./src/platformRoutes";
import toolRoutes from "./src/toolRoutes";

const router = Router();

// /openapi.json, /me, /outbox
router.use(platformRoutes);

// QR code routes
router.use("/qr", qrRoutes);

// Authentication routes
router.use("/auth", authRoutes);

// Message sending routes
router.use("/message", messageRoutes);

// Group routes
router.use("/groups", groupRoutes);

// Number validation routes
router.use("/validate-number", validateNumberRoutes);

// WhatsApp audience routes
router.use("/audience", audienceRoutes);

// Contacts page, opt-outs, templates, template media, campaigns
router.use("/contacts", contactRoutes);
router.use("/opt-outs", optOutRoutes);
router.use("/templates", templateRoutes);
router.use("/media", mediaRoutes);
router.use("/campaigns", campaignRoutes);

// Automation cards (status + prompt-based preview)
router.use("/automations", automationRoutes);
router.use("/flows", flowRoutes);
router.use("/webhook-contacts", webhookContactRoutes);
// leads, bookings, tickets, feedback, conversation-tags (full paths inside)
router.use(automationListRoutes);

// WhatsApp inbox (send / read / start / sync)
router.use("/inbox", inboxRoutes);

// The WhatsApp number: status, connect, disconnect
router.use("/whatsapp", whatsappConnectionRoutes);

// Inbox reads (conversations, messages, search), logs and stats, settings
router.use("/inbox", inboxReadRoutes);
router.use("/logs", logRoutes);
router.use("/settings", settingsRoutes);

// Any MCP tool by name (GET /tools lists them)
router.use("/tools", toolRoutes);

export default router;
