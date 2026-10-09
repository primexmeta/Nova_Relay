import { Skeleton } from "@/components/ui/skeleton";

// Shown instantly inside the dashboard shell while a page's data loads.
// Mirrors the common page layout: header, stat cards, then a table card.
export default function DashboardLoading() {
  return (
    <div className="w-full space-y-8" aria-busy="true" aria-label="Loading page">
      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <Skeleton className="h-12 w-12 rounded-xl" />
          <div className="space-y-2">
            <Skeleton className="h-6 w-44" />
            <Skeleton className="h-4 w-64 max-w-[60vw]" />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Skeleton className="h-9 w-24" />
          <Skeleton className="h-9 w-28" />
        </div>
      </header>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-white rounded-xl border border-border p-5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8 w-16 mt-3" />
          </div>
        ))}
      </div>

      {/* Table Card */}
      <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-5 border-b border-border">
          <Skeleton className="h-9 w-full max-w-xs" />
          <Skeleton className="h-9 w-24 shrink-0" />
        </div>
        <div className="divide-y divide-border/50">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-6 py-4">
              <Skeleton className="h-4 w-4 shrink-0" />
              <Skeleton className="h-4 flex-[2]" />
              <Skeleton className="h-4 flex-[3] hidden sm:block" />
              <Skeleton className="h-4 flex-1 hidden md:block" />
              <Skeleton className="h-4 w-16 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
