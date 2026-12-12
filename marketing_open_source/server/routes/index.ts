import { Router } from "express";
import qrRoutes from "./src/qrRoutes";
import authRoutes from "./src/authRoutes";
import messageRoutes from "./src/messageRoutes";
import groupRoutes from "./src/groupRoutes";
import validateNumberRoutes from "./src/validateNumberRoutes";
import audienceRoutes from "./src/audienceRoutes";
import emailCampaignRoutes from "./src/emailCampaignRoutes";
import emailInboxRoutes from "./src/emailInboxRoutes";
import emailWebhookRoutes from "./src/emailWebhookRoutes";
import smsRoutes from "./src/smsRoutes";
import automationRoutes from "./src/automationRoutes";
import metaWebhookRoutes from "./src/metaWebhookRoutes";
import inboxRoutes from "./src/inboxRoutes";
import whatsappConnectionRoutes from "./src/whatsappConnectionRoutes";

const router = Router();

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

// Email campaign routes (audiences & contact upload)
router.use("/email-campaigns", emailCampaignRoutes);

// Email inbox routes
router.use("/email-campaigns/inbox", emailInboxRoutes);

// Resend webhook (raw body handled in app.ts)
router.use("/email-campaigns/webhooks/resend", emailWebhookRoutes);

// SMS routes (audiences, contacts, manual send)
router.use("/sms", smsRoutes);

// Automation cards (status + prompt-based preview)
router.use("/automations", automationRoutes);

// Meta Cloud API webhook (verification + incoming messages; raw body handled in app.ts)
router.use("/meta/webhook", metaWebhookRoutes);

// WhatsApp inbox (send / read / start / sync) — both channels
router.use("/inbox", inboxRoutes);

// This workspace's WhatsApp number: status, connect, disconnect
router.use("/whatsapp", whatsappConnectionRoutes);

export default router;
