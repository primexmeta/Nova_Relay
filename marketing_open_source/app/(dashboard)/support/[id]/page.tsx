import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { readTicket } from "@/lib/support";
import { SUPPORT_CATEGORIES, TICKET_STATUS } from "@/lib/support-constants";
import { requireWorkspace } from "@/lib/workspace";
import { TicketThread } from "@/components/ticket-thread";

export const dynamic = "force-dynamic";

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  await requireWorkspace();
  const { id } = await params;
  // a ticket of another workspace is simply not found
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const found = await readTicket(id);
  if (!found) notFound();
  const { ticket, messages } = found;

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto space-y-5">
      <Link href="/support" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All tickets
      </Link>

      <header className="space-y-1">
        <p className="font-mono text-xs text-muted-foreground">{ticket.ref}</p>
        <h1 className="text-xl font-bold tracking-tight">{ticket.subject}</h1>
        <p className="text-sm text-muted-foreground">
          {TICKET_STATUS[ticket.status]} · {ticket.category ? SUPPORT_CATEGORIES[ticket.category] : "General"} · opened {new Date(ticket.created_at).toLocaleDateString()}
        </p>
      </header>

      <TicketThread ticketId={ticket.id} messages={messages} finished={ticket.status === "resolved" || ticket.status === "closed"} />
    </div>
  );
}
