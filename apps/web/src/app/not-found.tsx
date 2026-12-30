import type { Metadata } from "next";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon, LayoutDashboardIcon, SearchXIcon } from "@hugeicons/core-free-icons";

import { DeskMark } from "@/components/desk-mark";
import { LinkButton } from "@/components/link-button";

export const metadata: Metadata = {
  title: "Page not found",
  description: "The requested Eskala Desk page could not be found.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function NotFound() {
  return (
    <main className="relative flex min-h-dvh items-center overflow-hidden bg-background px-4 py-16 sm:px-6">
      <div className="relative z-10 mx-auto grid w-full max-w-5xl items-center gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20">
        <div className="relative mx-auto flex aspect-square w-full max-w-sm items-center justify-center">
          <div
            aria-hidden
            className="absolute inset-8 rotate-3 rounded-xl border border-primary/25 bg-primary/8"
          />
          <div className="relative flex size-56 -rotate-3 flex-col items-center justify-center rounded-xl border border-border bg-card sm:size-64">
            <span className="font-pixel text-[5.5rem] leading-none tracking-[-0.04em] text-primary sm:text-[6.5rem]">
              404
            </span>
            <span className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
              <HugeiconsIcon
                icon={SearchXIcon}
                strokeWidth={2}
                className="size-3.5"
                aria-hidden="true"
              />
              Route not found
            </span>
          </div>
          <div
            aria-hidden
            className="absolute right-1 bottom-8 flex size-14 rotate-6 items-center justify-center rounded-xl border border-border bg-card text-primary sm:right-5"
          >
            <DeskMark />
          </div>
        </div>

        <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
          <span className="inline-flex items-center gap-2 rounded-md border border-primary/25 bg-primary/8 px-3 py-1 text-xs font-medium text-primary">
            <span className="size-1.5 bg-primary" />
            Broken link in the chain
          </span>
          <h1 className="mt-6 max-w-xl font-pixel text-3xl leading-tight tracking-tight text-balance sm:text-4xl">
            This page never made it to your desk.
          </h1>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-muted-foreground sm:text-lg">
            The URL may be outdated, mistyped, or moved. Return to Eskala Desk and keep building
            with the tools that are ready to ship.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3 lg:justify-start">
            <LinkButton
              href="/"
              size="lg"
              className="h-10 px-5"
            >
              <HugeiconsIcon
                icon={ArrowLeft01Icon}
                strokeWidth={2}
                data-icon="inline-start"
              />
              Return home
            </LinkButton>
            <LinkButton
              href="/today"
              variant="outline"
              size="lg"
              className="h-10 px-5"
            >
              <HugeiconsIcon
                icon={LayoutDashboardIcon}
                strokeWidth={2}
                data-icon="inline-start"
              />
              Open workspace
            </LinkButton>
          </div>
        </div>
      </div>
    </main>
  );
}
