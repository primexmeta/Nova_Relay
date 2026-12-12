// Ochra Flow -- PrimeX Meta's own Instagram automation product. Instagram automation is
// not built into this app; it is promoted here and lives at flow.ochra.io. All copy
// below mirrors flow.ochra.io's own positioning; keep it in sync with the site.

export const OCHRA_FLOW_HOME = "https://flow.ochra.io/";

export const OCHRA_TAGLINE = "Every comment answered. Every fan followed up.";
export const OCHRA_CLOSING = "Your next comment can answer itself.";

export type OchraPlacement = "hero" | "overview-card" | "overview-action" | "strip" | "templates" | "pricing" | "closing";

/** flow.ochra.io with UTM tags so sign-ups from each placement can be told apart. */
export function ochraFlowUrl(content: OchraPlacement): string {
  const u = new URL(OCHRA_FLOW_HOME);
  u.searchParams.set("utm_source", "marketing-ai");
  u.searchParams.set("utm_medium", "app");
  u.searchParams.set("utm_campaign", "instagram-automation");
  u.searchParams.set("utm_content", content);
  return u.toString();
}

export const OCHRA_TEMPLATES = [
  {
    name: "Comment auto-reply",
    text: "Public replies on posts and reels, with several variants picked at random so it never reads as a bot.",
  },
  {
    name: "Comment → DM",
    text: "DM everyone who comments, with up to three link buttons or quick replies.",
  },
  {
    name: "Follow-gated reward",
    text: "Checks whether they follow you, then sends one of two DMs depending on the answer.",
  },
  {
    name: "DM keyword reply",
    text: "Answer DMs that contain a keyword — story replies, story mentions and Live comments too.",
  },
] as const;

export const OCHRA_TRUST = [
  "Only messages people who commented or DM'd you. No bulk sending — one DM per comment.",
  "Hostile comments hidden or deleted at a threshold you set. Scoring runs on Ochra's servers, never an AI service.",
  "Credentials encrypted (AES-256-GCM), Meta webhooks verified, automatic retries on rate limits.",
  "Describe a flow in plain language and it is drawn on a canvas you can edit, with changes reviewed as a diff.",
] as const;

export const OCHRA_FREE_PLAN = "Free: $0, 300 credits, 1 account, 1 active automation. No card needed.";
export const OCHRA_PRO_PLAN = "Pro from $29/month: 15,000 credits, 3 accounts, 20 automations.";
export const OCHRA_CREDIT_NOTE = "A credit is one public reply or one message sent. Follow checks and keyword matching are free.";
export const OCHRA_REQUIREMENT = "Requires an Instagram Business or Creator account. Instagram is the only platform Ochra Flow supports.";
