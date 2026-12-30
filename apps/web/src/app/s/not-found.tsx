import { EskalaSignature } from "@/components/eskala-signature";

export default function SharedLinkNotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-6 text-foreground">
      <div className="max-w-md space-y-2 text-center">
        <p className="text-xs tabular-nums text-muted-foreground">404</p>
        <h1 className="text-lg font-semibold">Shared page not found</h1>
        <p className="text-sm text-muted-foreground">
          This link is invalid or sharing has been disabled by its owner.
        </p>
      </div>
      <EskalaSignature />
    </div>
  );
}
