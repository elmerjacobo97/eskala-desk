import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { shareTokenSchema } from "@forge/core";

import { SharedPrototypeView } from "@/features/prototypes/components/shared-prototype-view";
import { parsePrototypeViewerState } from "@/features/prototypes/schemas/prototype-filters";
import { sharedPrototypeService } from "@/features/prototypes/services/shared-prototype-service";

export const metadata: Metadata = {
  title: "Shared prototype",
  robots: { index: false, follow: false },
};

export default async function SharedPrototypePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ token }, resolvedSearchParams] = await Promise.all([params, searchParams]);
  const parsedToken = shareTokenSchema.safeParse(token);
  if (!parsedToken.success) notFound();

  const prototype = await sharedPrototypeService.getSharedPrototype(parsedToken.data);
  if (!prototype) notFound();

  const initialState = parsePrototypeViewerState(resolvedSearchParams, prototype.manifest, {
    allowEdit: false,
    allowComment: prototype.commentsEnabled,
  });

  return (
    <SharedPrototypeView
      prototype={prototype}
      token={parsedToken.data}
      initialState={initialState}
    />
  );
}
