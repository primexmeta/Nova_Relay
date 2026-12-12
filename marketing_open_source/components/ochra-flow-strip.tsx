"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Sparkles, X } from "lucide-react";
import { ochraFlowUrl } from "@/lib/ochra";

const DISMISS_KEY = "ochra-flow-strip-dismissed";

/** Slim promo across the Instagram section; hides itself on the automation page and once dismissed. */
export function OchraFlowStrip() {
  const pathname = usePathname();
  const [dismissed, setDismissed] = useState(true); // start hidden to avoid a flash before storage is read

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      setDismissed(false);
    }
  }, []);

  if (dismissed || pathname?.startsWith("/instagram/automation")) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* per-viewer convenience only */
    }
  };

  return (
    <div
      role="region"
      aria-label="Ochra Flow"
      className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-pink-200/70 bg-gradient-to-r from-pink-500/10 via-purple-500/10 to-orange-400/10 px-3.5 py-2.5 text-sm dark:border-pink-500/30"
    >
      <Sparkles className="h-4 w-4 shrink-0 text-pink-600" />
      <p className="min-w-0 flex-1 text-foreground">
        Instagram automation runs on <strong className="font-semibold">Ochra Flow</strong> — comment replies, DMs and
        follow-gated rewards.{" "}
        <Link href="/instagram/automation" className="font-medium text-pink-600 hover:underline">
          See what it does
        </Link>
      </p>
      <a
        href={ochraFlowUrl("strip")}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 rounded-md bg-pink-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-pink-700"
      >
        Start free
        <ArrowRight className="h-3 w-3" />
      </a>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
