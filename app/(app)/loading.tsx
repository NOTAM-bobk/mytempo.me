import { Skeleton } from "@/components/ui/skeleton";
import { Mascot } from "@/components/ui/mascot";

export default function AppLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading page"
      className="space-y-6"
    >
      <span className="sr-only">Loading...</span>
      <div aria-hidden="true">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <Skeleton className="h-8 w-40" rounded="md" />
            <Skeleton className="mt-2.5 h-4 w-72 max-w-full" rounded="md" />
          </div>
          <Mascot pose="run" size={44} className="rounded-xl opacity-80" />
        </div>

        <div className="mt-6 rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6">
          <Skeleton className="h-6 w-40" rounded="md" />
          <Skeleton className="mt-2.5 h-4 w-64 max-w-full" rounded="md" />
          <div className="mt-5 flex flex-wrap gap-8 border-t border-outline pt-4">
            <div>
              <Skeleton className="h-3 w-14" rounded="md" />
              <Skeleton className="mt-2 h-4 w-16" rounded="md" />
            </div>
            <div>
              <Skeleton className="h-3 w-10" rounded="md" />
              <Skeleton className="mt-2 h-4 w-24" rounded="md" />
            </div>
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6">
          <div className="flex gap-4">
            <Skeleton className="size-9 shrink-0" rounded="lg" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-5 w-56 max-w-full" rounded="md" />
              <Skeleton className="mt-2.5 h-4 w-full max-w-xl" rounded="md" />
              <Skeleton className="mt-2 h-4 w-2/3" rounded="md" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
