import { ContactsTable } from "@/components/contacts-table";
import { columns } from "@/components/contacts-columns";
import { Button } from "@/components/ui/button";
import { Plus, Download, Users } from "lucide-react";
import { getPaginatedContacts } from "@/app/actions";

interface AllContactsPageProps {
  searchParams: Promise<{
    page?: string;
    pageSize?: string;
    query?: string;
    sort?: string;
  }>;
}

export default async function AllContactsPage({ searchParams }: AllContactsPageProps) {
  const resolvedSearchParams = await searchParams;

  const page = Number(resolvedSearchParams.page) || 1;
  const pageSize = Number(resolvedSearchParams.pageSize) || 10;
  const query = resolvedSearchParams.query;
  const sort = resolvedSearchParams.sort ? {
    id: resolvedSearchParams.sort.split('.')[0],
    desc: resolvedSearchParams.sort.split('.')[1] === 'desc'
  } : undefined;

  const { data, count } = await getPaginatedContacts({ page, pageSize, query, sort });

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
            <Users className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Contacts</h1>
            <p className="text-muted-foreground text-sm mt-0.5">
              Manage your audiences and individual contacts
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" className="gap-2 font-medium">
            <Download className="h-4 w-4" />
            Export
          </Button>
          <Button size="sm" className="gap-2 font-medium bg-primary hover:bg-primary/90">
            <Plus className="h-4 w-4" />
            Add Contact
          </Button>
        </div>
      </header>

      {/* Stats Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-border p-5 hover-lift">
          <p className="text-sm font-medium text-muted-foreground">Total Contacts</p>
          <p className="text-3xl font-bold text-foreground mt-1">{count.toLocaleString()}</p>
        </div>
        <div className="bg-white rounded-xl border border-border p-5 hover-lift">
          <p className="text-sm font-medium text-muted-foreground">Subscribed</p>
          <p className="text-3xl font-bold text-foreground mt-1">-</p>
        </div>
        <div className="bg-white rounded-xl border border-border p-5 hover-lift">
          <p className="text-sm font-medium text-muted-foreground">Unsubscribed</p>
          <p className="text-3xl font-bold text-foreground mt-1">-</p>
        </div>
      </div>

      {/* Contacts Table */}
      <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
        <ContactsTable columns={columns} data={data} totalCount={count} />
      </div>
    </div>
  );
}