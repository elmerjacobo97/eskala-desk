"use client";

import { RouteError, type RouteErrorBoundaryProps } from "@/components/layout/route-error";

export default function PrototypeViewerError(props: RouteErrorBoundaryProps) {
  return (
    <RouteError
      {...props}
      title="Could not load prototype"
      description="This prototype could not be loaded. Try again."
    />
  );
}
