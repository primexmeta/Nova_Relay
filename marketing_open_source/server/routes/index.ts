import { Router } from "express";
import qrRoutes from "./src/qrRoutes";
import authRoutes from "./src/authRoutes";
import messageRoutes from "./src/messageRoutes";
import groupRoutes from "./src/groupRoutes";
import validateNumberRoutes from "./src/validateNumberRoutes";
import audienceRoutes from "./src/audienceRoutes";
import automationRoutes from "./src/automationRoutes";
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

// Automation cards (status + prompt-based preview)
router.use("/automations", automationRoutes);

// WhatsApp inbox (send / read / start / sync)
router.use("/inbox", inboxRoutes);

// The WhatsApp number: status, connect, disconnect
router.use("/whatsapp", whatsappConnectionRoutes);

export default router;
