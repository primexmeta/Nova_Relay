import Link from "next/link";
import { LifeBuoy } from "lucide-react";
import { listTickets } from "@/lib/support";
import { SUPPORT_CATEGORIES, TICKET_STATUS, type TicketStatus } from "@/lib/support-constants";
import { NewTicketForm } from "@/components/new-ticket-form";
import { requireWorkspace } from "@/lib/workspace";

export const dynamic = "force-dynamic";

const STATUS_STYLE: Record<TicketStatus, string> = {
  open: "bg-primary/10 text-primary border-primary/30",
  in_progress: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30",
  resolved: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
  closed: "bg-muted text-muted-foreground border-border",
};

export default async function SupportPage() {
  await requireWorkspace();
  const tickets = await listTickets();

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
          <LifeBuoy className="h-5 w-5 text-primary" aria-hidden />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Support</h1>
          <p className="text-sm text-muted-foreground">Ask us anything. Everyone in your workspace can see and answer these conversations.</p>
        </div>
      </div>

      <section className="rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-base font-semibold">New ticket</h2>
          <p className="text-sm text-muted-foreground">Tell us what happened and what you expected. Screenshots help.</p>
        </div>
        <div className="p-5">
          <NewTicketForm />
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-base font-semibold">Your tickets</h2>
        </div>
        {tickets.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">No tickets yet. When you open one it shows up here.</p>
        ) : (
          <ul className="divide-y divide-border">
            {tickets.map((t) => (
              <li key={t.id}>
                <Link href={`/support/${t.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3 hover:bg-muted/40">
                  <span className="w-20 shrink-0 font-mono text-xs text-muted-foreground">{t.ref}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">{t.subject}</span>
                    <span className="block text-xs text-muted-foreground">
                      {t.category ? SUPPORT_CATEGORIES[t.category] : "General"} · updated {new Date(t.last_activity_at).toLocaleDateString()}
                    </span>
                  </span>
                  <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[t.status]}`}>{TICKET_STATUS[t.status]}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
