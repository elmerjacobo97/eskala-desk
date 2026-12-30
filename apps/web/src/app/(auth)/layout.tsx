import type { Metadata } from "next";

import { DeskLogo } from "@/components/desk-logo";
import { EskalaSignature } from "@/components/eskala-signature";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background p-4">
      <DeskLogo />
      {children}
      <EskalaSignature />
    </main>
  );
}
