import { RouteLoading } from "@/components/layout/route-loading";
import { Skeleton } from "@/components/ui/skeleton";

const cards = ["one", "two", "three", "four"];

export default function PrototypesLoading() {
  return (
    <RouteLoading label="prototypes">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <Skeleton className="h-6 w-32" />
          <div className="flex gap-2">
            <Skeleton className="h-8 w-44" />
            <Skeleton className="h-8 w-32" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {cards.map((id) => (
            <Skeleton
              key={id}
              className="h-60 rounded-xl"
            />
          ))}
        </div>
      </div>
    </RouteLoading>
  );
}
