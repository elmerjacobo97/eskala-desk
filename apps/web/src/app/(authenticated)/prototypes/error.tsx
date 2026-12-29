"use client";

import { RouteError, type RouteErrorBoundaryProps } from "@/components/layout/route-error";

export default function PrototypesError(props: RouteErrorBoundaryProps) {
  return (
    <RouteError
      {...props}
      title="Could not load prototypes"
      description="Your prototypes could not be loaded. Try again."
    />
  );
}
