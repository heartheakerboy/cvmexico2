import { Skeleton } from "@/components/ui/skeleton";

/**
 * Placeholder shown in the admin content area while the next admin
 * page is loading, so a click gives instant visual feedback instead
 * of a frozen screen. Mirrors the usual admin page shape: title,
 * a row of stat cards, then a table/list block.
 */
export function AdminPageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="animate-in fade-in duration-200">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="mt-2 h-4 w-80 max-w-full" />

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-border bg-card p-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="mt-3 h-7 w-16" />
          </div>
        ))}
      </div>

      <div className="mt-6 rounded-xl border border-border bg-card p-4">
        <Skeleton className="h-5 w-40" />
        <div className="mt-4 space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="hidden h-4 w-24 sm:block" />
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
