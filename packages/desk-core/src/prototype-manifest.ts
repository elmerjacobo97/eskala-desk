import { z } from "zod";
import { formatZodError } from "./schema-utils.js";
import {
  PROTOTYPE_CONTRACT_VERSION,
  PROTOTYPE_DEVICES,
  PROTOTYPE_THEMES,
  type PrototypeManifest,
} from "./types.js";

const ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;
export const EDITABLE_KEY_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,99}$/;
export const RESERVED_EDITABLE_KEYS = new Set([
  "__proto__",
  "constructor",
  "prototype",
  "toString",
  "valueOf",
  "hasOwnProperty",
  "isPrototypeOf",
  "propertyIsEnumerable",
  "toLocaleString",
]);

export function isSafeEditableKey(key: string): boolean {
  return EDITABLE_KEY_PATTERN.test(key) && !RESERVED_EDITABLE_KEYS.has(key);
}

const CSS_COLOR_PATTERN =
  /^(#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|(?:rgb|rgba|hsl|hsla|oklch)\([^;<>"{}()']+\))$/;

/** Strict CSP injected into every prototype document before rendering in a sandboxed iframe. */
export const PROTOTYPE_CSP =
  "default-src 'none'; " +
  "style-src 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; " +
  "font-src https://fonts.gstatic.com https://cdn.jsdelivr.net data:; " +
  "img-src data: blob:; " +
  "script-src 'unsafe-inline'; " +
  "connect-src 'none'; " +
  "frame-src 'none'; " +
  "object-src 'none'; " +
  "base-uri 'none'; " +
  "form-action 'none';";

const screenStateSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(ID_PATTERN, "State id must start with a lowercase letter or digit (max 64 chars)."),
  label: z.string().trim().min(1, "State label is required.").max(80, "State label max 80 chars."),
});

const screenSchema = z
  .object({
    id: z
      .string()
      .trim()
      .regex(ID_PATTERN, "Screen id must start with a lowercase letter or digit (max 64 chars)."),
    label: z
      .string()
      .trim()
      .min(1, "Screen label is required.")
      .max(80, "Screen label max 80 chars."),
    states: z
      .array(screenStateSchema)
      .min(1, "Each screen must declare at least 1 state.")
      .max(20, "Each screen can declare at most 20 states."),
  })
  .superRefine((screen, ctx) => {
    const seen = new Set<string>();
    for (const [index, state] of screen.states.entries()) {
      if (seen.has(state.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["states", index, "id"],
          message: `Duplicate state id "${state.id}" in screen "${screen.id}".`,
        });
      }
      seen.add(state.id);
    }
  });

const designSummarySchema = z.object({
  sourcePath: z.string().trim().min(1).max(200).optional(),
  colors: z
    .array(
      z
        .string()
        .trim()
        .regex(
          CSS_COLOR_PATTERN,
          "Design color must be a valid hex, rgb(), hsl(), or oklch() color.",
        ),
    )
    .max(12, "Design summary accepts at most 12 colors.")
    .optional(),
  font: z.string().trim().min(1).max(120).optional(),
  radius: z.string().trim().min(1).max(40).optional(),
});

export const prototypeManifestInputSchema = z
  .object({
    contractVersion: z.literal(PROTOTYPE_CONTRACT_VERSION, {
      error: `Manifest contractVersion must be ${PROTOTYPE_CONTRACT_VERSION}.`,
    }),
    defaultTheme: z.enum(PROTOTYPE_THEMES, {
      error: `Manifest defaultTheme must be one of: ${PROTOTYPE_THEMES.join(", ")}.`,
    }),
    devices: z
      .array(
        z.enum(PROTOTYPE_DEVICES, {
          error: `Device must be one of: ${PROTOTYPE_DEVICES.join(", ")}.`,
        }),
      )
      .min(1, "Manifest must declare at least one device (phone, tablet, or desktop).")
      .max(3, "Manifest can declare at most 3 devices.")
      .refine((devices) => new Set(devices).size === devices.length, {
        message: "Manifest devices must not contain duplicates.",
      }),
    initial: z
      .object({
        screen: z.string().trim().min(1, "Initial screen id is required."),
        state: z.string().trim().min(1, "Initial state id is required."),
      })
      .optional(),
    screens: z
      .array(screenSchema)
      .min(1, "Manifest must declare at least one screen.")
      .max(50, "Manifest can declare at most 50 screens."),
    design: designSummarySchema.optional(),
    editableKeys: z
      .array(
        z
          .string()
          .trim()
          .regex(
            EDITABLE_KEY_PATTERN,
            "Editable key must use letters, digits, '.', '_', ':', or '-' (max 100 chars).",
          )
          .refine(
            isSafeEditableKey,
            "Editable key cannot use a reserved JavaScript property name.",
          ),
      )
      .max(500, "Manifest can declare at most 500 editableKeys.")
      .optional(),
  })
  .superRefine((manifest, ctx) => {
    const screenMap = new Map<string, Set<string>>();
    for (const [index, screen] of manifest.screens.entries()) {
      if (screenMap.has(screen.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["screens", index, "id"],
          message: `Duplicate screen id "${screen.id}".`,
        });
      }
      screenMap.set(screen.id, new Set(screen.states.map((state) => state.id)));
    }

    if (manifest.initial) {
      const states = screenMap.get(manifest.initial.screen);
      if (!states) {
        ctx.addIssue({
          code: "custom",
          path: ["initial", "screen"],
          message: `Initial screen "${manifest.initial.screen}" does not exist in screens.`,
        });
      } else if (!states.has(manifest.initial.state)) {
        ctx.addIssue({
          code: "custom",
          path: ["initial", "state"],
          message: `Initial state "${manifest.initial.state}" does not exist in screen "${manifest.initial.screen}".`,
        });
      }
    }
  });

export const prototypeManifestSchema = prototypeManifestInputSchema.transform(
  (manifest): PrototypeManifest => {
    const firstScreen = manifest.screens[0];
    const initial = manifest.initial ?? {
      screen: firstScreen.id,
      state: firstScreen.states[0].id,
    };
    const editableKeys = manifest.editableKeys
      ? Array.from(new Set(manifest.editableKeys))
      : undefined;

    return {
      contractVersion: manifest.contractVersion,
      defaultTheme: manifest.defaultTheme,
      devices: manifest.devices,
      initial,
      screens: manifest.screens,
      ...(manifest.design ? { design: manifest.design } : {}),
      ...(editableKeys ? { editableKeys } : {}),
    };
  },
);

const SCRIPT_TAG_REGEX = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
// Preserved prototype contract id: saved HTML prototypes embed `#forge-prototype-manifest`.
const MANIFEST_ID_REGEX = /\bid\s*=\s*(?:"forge-prototype-manifest"|'forge-prototype-manifest')/i;
const JSON_TYPE_REGEX = /\btype\s*=\s*(?:"application\/json"|'application\/json')/i;
const HTML_COMMENT_REGEX = /<!--[\s\S]*?(?:-->|$)/g;

export function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

export function extractManifestJson(
  html: string,
): { ok: true; json: string } | { ok: false; error: string } {
  const withoutComments = html.replace(HTML_COMMENT_REGEX, "");
  SCRIPT_TAG_REGEX.lastIndex = 0;
  let foundJson: string | null = null;
  let match: RegExpExecArray | null;
  while ((match = SCRIPT_TAG_REGEX.exec(withoutComments)) !== null) {
    const attrs = match[1] ?? "";
    if (!MANIFEST_ID_REGEX.test(attrs)) continue;
    if (!JSON_TYPE_REGEX.test(attrs)) {
      return {
        ok: false,
        error: 'Manifest <script id="forge-prototype-manifest"> must have type="application/json".',
      };
    }
    if (foundJson !== null) {
      return {
        ok: false,
        error:
          'Duplicate prototype manifest found. Include only one <script type="application/json" id="forge-prototype-manifest">.',
      };
    }
    foundJson = (match[2] ?? "").trim();
  }

  if (foundJson !== null) {
    return { ok: true, json: foundJson };
  }

  return {
    ok: false,
    error:
      'Missing prototype manifest. Add <script type="application/json" id="forge-prototype-manifest">{ ... }</script> to the HTML.',
  };
}

export function parsePrototypeManifest(
  html: string,
): { ok: true; manifest: PrototypeManifest } | { ok: false; error: string } {
  const extracted = extractManifestJson(html);
  if (!extracted.ok) return extracted;

  let raw: unknown;
  try {
    raw = JSON.parse(extracted.json);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Invalid JSON";
    return {
      ok: false,
      error: `Invalid JSON inside #forge-prototype-manifest: ${detail}`,
    };
  }

  const parsed = prototypeManifestSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: `Invalid prototype manifest: ${formatZodError(parsed.error)}`,
    };
  }

  return { ok: true, manifest: parsed.data };
}

export function assertPrototypeManifest(html: string): PrototypeManifest {
  const parsed = parsePrototypeManifest(html);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.manifest;
}

const DATA_K_ATTR_REGEX =
  /\bdata-k\s*=\s*(?:"([a-zA-Z0-9][a-zA-Z0-9._:-]{0,99})"|'([a-zA-Z0-9][a-zA-Z0-9._:-]{0,99})')/g;

/**
 * Extracts editable copy keys from static `data-k="..."` attributes in HTML
 * combined with optional `manifest.editableKeys` (for JS-generated screens).
 */
export function extractEditableKeys(html: string, manifest?: PrototypeManifest): string[] {
  const keys = new Set<string>((manifest?.editableKeys ?? []).filter(isSafeEditableKey));
  const withoutManifest = html.replace(SCRIPT_TAG_REGEX, (full, attrs: string) =>
    MANIFEST_ID_REGEX.test(attrs) ? "" : full,
  );

  DATA_K_ATTR_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = DATA_K_ATTR_REGEX.exec(withoutManifest)) !== null) {
    const key = match[1] ?? match[2];
    if (key && isSafeEditableKey(key)) keys.add(key);
  }

  return Array.from(keys).sort((a, b) => a.localeCompare(b));
}

export interface PartitionedTextOverrides {
  active: Record<string, string>;
  orphaned: Record<string, string>;
  orphanedKeys: string[];
}

export function partitionTextOverrides(
  overrides: Record<string, string>,
  knownKeys: readonly string[],
): PartitionedTextOverrides {
  const known = new Set(knownKeys);
  const active: Record<string, string> = {};
  const orphaned: Record<string, string> = {};

  for (const [key, value] of Object.entries(overrides)) {
    if (!Object.hasOwn(overrides, key) || !isSafeEditableKey(key)) continue;
    if (known.has(key)) active[key] = value;
    else orphaned[key] = value;
  }

  return {
    active,
    orphaned,
    orphanedKeys: Object.keys(orphaned).sort((a, b) => a.localeCompare(b)),
  };
}

const RAWTEXT_TAGS = new Set(["script", "style", "title", "textarea"]);
const BLOCKED_HTTP_EQUIV = new Set([
  "content-security-policy",
  "content-security-policy-report-only",
  "refresh",
]);
const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  tab: "\t",
  newline: "\n",
  colon: ":",
  semi: ";",
  dash: "-",
};

function decodeHtmlEntities(value: string): string {
  return value.replace(
    /&(?:#x([0-9a-f]+)|#([0-9]+)|([a-z]+));?/gi,
    (match, hex: string | undefined, dec: string | undefined, named: string | undefined) => {
      if (hex !== undefined) {
        const code = Number.parseInt(hex, 16);
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : match;
      }
      if (dec !== undefined) {
        const code = Number.parseInt(dec, 10);
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : match;
      }
      if (named !== undefined) {
        return NAMED_ENTITIES[named.toLowerCase()] ?? match;
      }
      return match;
    },
  );
}

/** Finds the closing `>` of a tag starting at `start`, respecting single/double quoted attributes. */
function findTagEnd(html: string, start: number): number {
  let quote: '"' | "'" | null = null;
  for (let i = start + 1; i < html.length; i += 1) {
    const ch = html[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === ">") {
      return i;
    }
  }
  return -1;
}

/** Parses HTML tag attributes from the slice between the tag name and `>`. */
function hasBlockedHttpEquiv(attrSlice: string): boolean {
  let i = 0;
  const len = attrSlice.length;
  while (i < len) {
    while (i < len && /[\s/]/.test(attrSlice[i])) i += 1;
    if (i >= len) break;

    const nameStart = i;
    while (i < len && !/[\s=/>]/.test(attrSlice[i])) i += 1;
    const attrName = attrSlice.slice(nameStart, i).toLowerCase();

    while (i < len && /\s/.test(attrSlice[i])) i += 1;
    let attrValue = "";
    if (i < len && attrSlice[i] === "=") {
      i += 1;
      while (i < len && /\s/.test(attrSlice[i])) i += 1;
      if (i < len && (attrSlice[i] === '"' || attrSlice[i] === "'")) {
        const quote = attrSlice[i];
        i += 1;
        const valStart = i;
        while (i < len && attrSlice[i] !== quote) i += 1;
        attrValue = attrSlice.slice(valStart, i);
        if (i < len) i += 1;
      } else {
        const valStart = i;
        while (i < len && !/[\s>]/.test(attrSlice[i])) i += 1;
        attrValue = attrSlice.slice(valStart, i);
      }
    }

    if (attrName === "http-equiv") {
      const decoded = decodeHtmlEntities(attrValue);
      let normalized = "";
      for (let j = 0; j < decoded.length; j += 1) {
        if (decoded.charCodeAt(j) > 0x20) normalized += decoded[j];
      }
      if (BLOCKED_HTTP_EQUIV.has(normalized.toLowerCase())) return true;
    }
  }
  return false;
}

/**
 * Neutralizes author-provided CSP / refresh / <base> tags and injects Eskala Desk's strict CSP
 * as the first tag inside the real (non-comment, non-rawtext) <head>, ready for
 * `<iframe sandbox="allow-scripts" srcDoc={...}>`.
 */
export function preparePrototypeHtml(html: string): string {
  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="${PROTOTYPE_CSP}">`;
  const out: string[] = [];
  let outLen = 0;
  let firstHeadEnd = -1;
  let firstHtmlEnd = -1;
  let firstDoctypeEnd = -1;

  const push = (chunk: string) => {
    if (!chunk) return;
    out.push(chunk);
    outLen += chunk.length;
  };

  let i = 0;
  const len = html.length;
  while (i < len) {
    const nextLt = html.indexOf("<", i);
    if (nextLt === -1) {
      push(html.slice(i));
      break;
    }
    if (nextLt > i) {
      push(html.slice(i, nextLt));
      i = nextLt;
    }

    // Preserve HTML comments verbatim without inspecting tags inside them.
    if (html.startsWith("<!--", i)) {
      const commentEnd = html.indexOf("-->", i + 4);
      const end = commentEnd === -1 ? len : commentEnd + 3;
      push(html.slice(i, end));
      i = end;
      continue;
    }

    // Preserve <!doctype ...> and record its end for fallback CSP insertion.
    if (/^<!doctype\b/i.test(html.slice(i, i + 12))) {
      const tagEnd = findTagEnd(html, i);
      const end = tagEnd === -1 ? len : tagEnd + 1;
      push(html.slice(i, end));
      if (firstDoctypeEnd === -1 && tagEnd !== -1) firstDoctypeEnd = outLen;
      i = end;
      continue;
    }

    // Preserve other declarations / processing instructions (<!..., <?...).
    if (html[i + 1] === "!" || html[i + 1] === "?") {
      const tagEnd = findTagEnd(html, i);
      const end = tagEnd === -1 ? len : tagEnd + 1;
      push(html.slice(i, end));
      i = end;
      continue;
    }

    const nameMatch = /^<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)(?=[\s/>]|$)/.exec(html.slice(i, i + 64));
    if (!nameMatch) {
      push("<");
      i += 1;
      continue;
    }

    const isClosing = nameMatch[1] === "/";
    const tagName = nameMatch[2].toLowerCase();
    const tagEnd = findTagEnd(html, i);
    if (tagEnd === -1) {
      push(html.slice(i));
      break;
    }

    const rawTag = html.slice(i, tagEnd + 1);
    const attrSlice = html.slice(i + nameMatch[0].length, tagEnd);

    if (!isClosing && tagName === "base") {
      i = tagEnd + 1;
      continue;
    }

    if (!isClosing && tagName === "meta" && hasBlockedHttpEquiv(attrSlice)) {
      i = tagEnd + 1;
      continue;
    }

    push(rawTag);

    if (!isClosing && tagName === "head" && firstHeadEnd === -1) {
      firstHeadEnd = outLen;
    } else if (!isClosing && tagName === "html" && firstHtmlEnd === -1) {
      firstHtmlEnd = outLen;
    }

    i = tagEnd + 1;

    // Skip rawtext content (<script>, <style>, <title>, <textarea>) verbatim until matching close tag.
    if (!isClosing && RAWTEXT_TAGS.has(tagName)) {
      const closeRe = new RegExp(`</${tagName}\\s*>`, "i");
      const rest = html.slice(i);
      const closeMatch = closeRe.exec(rest);
      if (closeMatch) {
        const end = i + closeMatch.index + closeMatch[0].length;
        push(html.slice(i, end));
        i = end;
      } else {
        push(rest);
        break;
      }
    }
  }

  const sanitized = out.join("");
  if (firstHeadEnd !== -1) {
    return `${sanitized.slice(0, firstHeadEnd)}\n${cspMeta}${sanitized.slice(firstHeadEnd)}`;
  }
  if (firstHtmlEnd !== -1) {
    return `${sanitized.slice(0, firstHtmlEnd)}\n<head>${cspMeta}</head>${sanitized.slice(firstHtmlEnd)}`;
  }
  if (firstDoctypeEnd !== -1) {
    return `${sanitized.slice(0, firstDoctypeEnd)}\n<head>${cspMeta}</head>${sanitized.slice(firstDoctypeEnd)}`;
  }
  return `<head>${cspMeta}</head>\n${sanitized}`;
}
