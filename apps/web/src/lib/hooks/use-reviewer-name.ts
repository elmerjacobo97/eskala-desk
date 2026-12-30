import { setCookieValue, useCookieValue } from "@/lib/hooks/use-cookie-value";

// Preserved preference cookie so reviewer names survive the rename.
const REVIEWER_NAME_COOKIE = "forge_reviewer_name";

function writeName(name: string) {
  setCookieValue(REVIEWER_NAME_COOKIE, name);
}

/** The reader's name, shared across Docs and Prototypes public comment forms. */
export function useReviewerName() {
  const name = useCookieValue(REVIEWER_NAME_COOKIE);
  return [name, writeName] as const;
}
