import { RouteLoading } from "@/components/layout/route-loading";
import { Skeleton } from "@/components/ui/skeleton";

export default function PrototypeViewerLoading() {
  return (
    <RouteLoading label="prototype">
      <div className="flex h-[calc(100dvh-6rem)] flex-col overflow-hidden rounded-lg border border-border">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-7 w-64" />
        </div>
        <div className="grid flex-1 grid-cols-1 lg:grid-cols-[200px_1fr_240px]">
          <div className="hidden border-r border-border p-3 lg:block">
            <Skeleton className="mb-2 h-4 w-20" />
            <Skeleton className="mb-2 h-7 w-full" />
            <Skeleton className="h-7 w-full" />
          </div>
          <div className="flex items-center justify-center p-6">
            <Skeleton className="h-[520px] w-[280px] rounded-3xl" />
          </div>
          <div className="hidden border-l border-border p-3 lg:block">
            <Skeleton className="mb-2 h-4 w-20" />
            <Skeleton className="mb-2 h-7 w-full" />
            <Skeleton className="h-7 w-full" />
          </div>
        </div>
      </div>
    </RouteLoading>
  );
}
