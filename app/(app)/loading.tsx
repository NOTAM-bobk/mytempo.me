import { Skeleton } from "@/components/ui/skeleton";

export default function AppLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading page"
      className="space-y-6 sm:space-y-8"
    >
      <span className="sr-only">Loading...</span>
      <div aria-hidden="true">
        <Skeleton className="h-9 w-44" rounded="2xl" />
        <Skeleton className="mt-3 h-4 w-80 max-w-full" rounded="md" />

        <div className="mt-7 rounded-[2rem] border border-outline bg-surface p-6 sm:p-8">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="mt-5 h-11 w-72 max-w-full" rounded="2xl" />
          <Skeleton className="mt-4 h-4 w-full max-w-lg" rounded="md" />
          <div className="mt-7 flex flex-wrap gap-6">
            <Skeleton className="h-9 w-24" rounded="xl" />
            <Skeleton className="h-9 w-32" rounded="xl" />
            <Skeleton className="h-9 w-28" rounded="xl" />
          </div>
        </div>

        <div className="mt-6 rounded-[2rem] border border-outline bg-surface p-6 sm:p-8">
          <div className="flex gap-5">
            <Skeleton className="size-12 shrink-0" rounded="2xl" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-6 w-64 max-w-full" rounded="2xl" />
              <Skeleton className="mt-3 h-4 w-full max-w-xl" rounded="md" />
              <Skeleton className="mt-2 h-4 w-2/3" rounded="md" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
