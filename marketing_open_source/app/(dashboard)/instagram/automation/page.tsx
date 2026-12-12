import Link from "next/link";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  OCHRA_CLOSING,
  OCHRA_CREDIT_NOTE,
  OCHRA_FREE_PLAN,
  OCHRA_PRO_PLAN,
  OCHRA_REQUIREMENT,
  OCHRA_TAGLINE,
  OCHRA_TEMPLATES,
  OCHRA_TRUST,
  ochraFlowUrl,
} from "@/lib/ochra";

const TEMPLATE_ICONS = [MessageCircle, Send, UserCheck, KeyRound] as const;

export default function InstagramAutomationPage() {
  return (
    <div className="w-full space-y-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-xl bg-gradient-to-r from-pink-500 via-purple-600 to-orange-400 p-6 sm:p-8">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.14),transparent_70%)]" />
        <div className="relative max-w-2xl">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-white backdrop-blur-sm">
            <Sparkles className="h-3 w-3" />
            Instagram automation · by PrimeX Meta
          </p>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-white sm:text-3xl">{OCHRA_TAGLINE}</h1>
          <p className="mt-3 text-sm leading-relaxed text-white/85 sm:text-base">
            Instagram automation for this workspace runs on <strong className="font-semibold text-white">Ochra Flow</strong>.
            Write your replies once — it answers comments on posts and reels, DMs the people who engaged,
            and checks who follows you before handing out the reward.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className="gap-2 bg-white font-semibold text-pink-700 shadow-sm hover:bg-white/90">
              <a href={ochraFlowUrl("hero")} target="_blank" rel="noopener noreferrer">
                Start free on Ochra Flow
                <ExternalLink className="h-4 w-4" />
              </a>
            </Button>
            <Button asChild size="lg" variant="outline" className="gap-2 border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white">
              <a href={ochraFlowUrl("templates")} target="_blank" rel="noopener noreferrer">
                See how it works
                <ArrowRight className="h-4 w-4" />
              </a>
            </Button>
          </div>
        </div>
      </section>

      {/* Four templates */}
      <section>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="text-base font-semibold text-foreground">Four templates, thirteen ready-made starting points</h2>
          <a
            href={ochraFlowUrl("templates")}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-medium text-pink-600 hover:underline"
          >
            See all four templates ↗
          </a>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {OCHRA_TEMPLATES.map((t, i) => {
            const Icon = TEMPLATE_ICONS[i];
            return (
              <div key={t.name} className="rounded-xl border border-border/60 bg-card p-5 transition-colors hover:border-pink-200/60">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-pink-500/10">
                  <Icon className="h-5 w-5 text-pink-600" />
                </div>
                <h3 className="font-semibold text-foreground">{t.name}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t.text}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Trust */}
      <section className="rounded-xl border border-border/60 bg-card p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-600" />
          <h2 className="text-base font-semibold text-foreground">Built to keep your account safe</h2>
        </div>
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {OCHRA_TRUST.map((line) => (
            <li key={line} className="flex items-start gap-2.5 text-sm leading-relaxed text-muted-foreground">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Pricing teaser */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-[1.4fr_1fr]">
        <div className="rounded-xl border border-border/60 bg-card p-5 sm:p-6">
          <h2 className="text-base font-semibold text-foreground">Start on the free plan</h2>
          <p className="mt-2 text-sm text-foreground">{OCHRA_FREE_PLAN}</p>
          <p className="mt-1 text-sm text-muted-foreground">{OCHRA_PRO_PLAN}</p>
          <p className="mt-3 text-xs text-muted-foreground">{OCHRA_CREDIT_NOTE}</p>
          <div className="mt-5">
            <Button asChild className="gap-2 bg-pink-600 text-white hover:bg-pink-700">
              <a href={ochraFlowUrl("pricing")} target="_blank" rel="noopener noreferrer">
                Start free
                <ExternalLink className="h-4 w-4" />
              </a>
            </Button>
          </div>
        </div>
        <div className="rounded-xl border border-dashed border-border/60 bg-muted/30 p-5 sm:p-6">
          <div className="mb-2 flex items-center gap-2">
            <Bot className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-sm font-semibold text-foreground">Why it isn&apos;t built in here</h3>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Comment and DM automation needs a live connection to Meta&apos;s Instagram APIs, token renewal, and
            rate-limit handling. Ochra Flow does exactly that, so this workspace sends you there instead of
            shipping a weaker copy. Your audiences, templates and campaigns stay here.
          </p>
          <p className="mt-3 text-xs text-muted-foreground">{OCHRA_REQUIREMENT}</p>
        </div>
      </section>

      {/* Closing */}
      <section className="rounded-xl border border-border/60 bg-card p-6 text-center sm:p-8">
        <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">{OCHRA_CLOSING}</h2>
        <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="gap-2 bg-pink-600 text-white hover:bg-pink-700">
            <a href={ochraFlowUrl("closing")} target="_blank" rel="noopener noreferrer">
              Start free on Ochra Flow
              <ExternalLink className="h-4 w-4" />
            </a>
          </Button>
          <Button asChild size="lg" variant="ghost" className="gap-2">
            <Link href="/instagram/campaigns">
              Back to Instagram campaigns
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
