import { Plug } from "lucide-react";
import { BRAND_PATHS } from "@/components/brand/app-icon-paths";

export type AppKey = "claude" | "chatgpt" | "claude-code" | "cursor" | "vscode" | "codex" | "other";

/**
 * Which app an OAuth client's registered name belongs to, so the Allow page, the profile and the
 * workspace list all draw the same mark for it. Anything unrecognised gets the plain plug.
 * Longer names first: "Claude Code" must not be read as "Claude".
 */
export function appKeyOf(name: string | null | undefined): AppKey {
  const n = (name ?? "").toLowerCase();
  if (n.includes("claude code") || n.includes("claude-code")) return "claude-code";
  if (n.includes("claude")) return "claude";
  if (n.includes("cursor")) return "cursor";
  if (n.includes("codex")) return "codex";
  if (n.includes("chatgpt") || n.includes("openai")) return "chatgpt";
  if (n.includes("visual studio code") || n.includes("vs code") || n.includes("vscode")) return "vscode";
  return "other";
}

const BRAND_COLOUR: Record<Exclude<AppKey, "other">, string> = {
  claude: "#D97757",
  "claude-code": "#D97757",
  cursor: "currentColor",
  chatgpt: "#10a37f",
  codex: "#10a37f",
  vscode: "#007ACC",
};

/** The `>_` that tells the two terminal apps apart from their desktop or web sibling. */
function TerminalBadge() {
  return (
    <svg viewBox="0 0 24 24" className="absolute -right-1 -bottom-1 size-[48%] rounded-md border bg-background p-[3px]" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="m5 7 5 5-5 5" />
      <path d="M13 18h6" />
    </svg>
  );
}

/**
 * The mark of an AI app, in a rounded tile: Claude's, Cursor's, OpenAI's (ChatGPT and Codex), and Visual
 * Studio Code's own, from Simple Icons. Claude Code and Codex, which run in a terminal, carry a small `>_` badge
 * on their parent's mark so they are not mistaken for it.
 */
export function AppIcon({ app, className = "size-9" }: { app: AppKey; className?: string }) {
  const brand = app === "claude" || app === "claude-code" ? BRAND_PATHS.claude : app === "cursor" ? BRAND_PATHS.cursor : app === "chatgpt" || app === "codex" ? BRAND_PATHS.openai : app === "vscode" ? BRAND_PATHS.vscode : null;
  return (
    <span aria-hidden className={`relative flex shrink-0 items-center justify-center rounded-xl border bg-background ${className}`} style={{ color: app === "other" ? undefined : BRAND_COLOUR[app] }}>
      {brand ? (
        <svg viewBox="0 0 24 24" className="size-[55%]" fill="currentColor">
          <path d={brand.path} />
        </svg>
      ) : (
        <Plug className="size-[55%] text-muted-foreground" />
      )}
      {app === "claude-code" || app === "codex" ? <span className="text-foreground"><TerminalBadge /></span> : null}
    </span>
  );
}
