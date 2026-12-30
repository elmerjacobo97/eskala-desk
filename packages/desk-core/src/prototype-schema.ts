import { z } from "zod";
import {
  EDITABLE_KEY_PATTERN,
  isSafeEditableKey,
  parsePrototypeManifest,
  utf8ByteLength,
} from "./prototype-manifest.js";
import { formatZodError } from "./schema-utils.js";
import {
  PROTOTYPE_CONTRACT_VERSION,
  PROTOTYPE_DEVICES,
  PROTOTYPE_MAX_HTML_BYTES,
  PROTOTYPE_MAX_OVERRIDES_BYTES,
  PROTOTYPE_MESSAGE_CHANNEL,
  PROTOTYPE_MODES,
  PROTOTYPE_STATUSES,
  PROTOTYPE_THEMES,
  type PrototypeCommentCreateInput,
  type PrototypeCreateInput,
  type PrototypeUpdateInput,
  type SharedPrototypeCommentInput,
} from "./types.js";

export const prototypeStatusSchema = z.enum(PROTOTYPE_STATUSES, {
  error: `Status must be one of: ${PROTOTYPE_STATUSES.join(", ")}.`,
});

export const prototypeDeviceSchema = z.enum(PROTOTYPE_DEVICES, {
  error: `Device must be one of: ${PROTOTYPE_DEVICES.join(", ")}.`,
});

export const prototypeThemeSchema = z.enum(PROTOTYPE_THEMES, {
  error: `Theme must be one of: ${PROTOTYPE_THEMES.join(", ")}.`,
});

export const prototypeModeSchema = z.enum(PROTOTYPE_MODES, {
  error: `Mode must be one of: ${PROTOTYPE_MODES.join(", ")}.`,
});

const titleSchema = z
  .string({ error: "Title is required (--title)." })
  .trim()
  .min(2, "Title must be at least 2 characters.")
  .max(200, "Title must be at most 200 characters.");

const versionSchema = z
  .string({ error: "Version must be a string." })
  .trim()
  .min(1, "Version must be at least 1 character.")
  .max(32, "Version must be at most 32 characters.");

const projectIdSchema = z.uuid("Project id must be a valid UUID.");

const expectedUpdatedAtSchema = z.iso.datetime({
  offset: true,
  error: "expectedUpdatedAt must be a valid ISO 8601 timestamp.",
});

export const prototypeHtmlSchema = z
  .string({ error: "HTML content is required." })
  .min(1, "HTML content is required.")
  .superRefine((html, ctx) => {
    const bytes = utf8ByteLength(html);
    if (bytes > PROTOTYPE_MAX_HTML_BYTES) {
      ctx.addIssue({
        code: "custom",
        message: `HTML exceeds maximum size of ${PROTOTYPE_MAX_HTML_BYTES} bytes (512 KB). Received ${bytes} bytes.`,
      });
      return;
    }

    const parsed = parsePrototypeManifest(html);
    if (!parsed.ok) {
      ctx.addIssue({
        code: "custom",
        message: parsed.error,
      });
    }
  });

export const editableKeySchema = z
  .string()
  .trim()
  .regex(
    EDITABLE_KEY_PATTERN,
    "Editable text key must use letters, digits, '.', '_', ':', or '-' (max 100 chars).",
  )
  .refine(isSafeEditableKey, "Editable text key cannot use a reserved JavaScript property name.");

export const textOverridesSchema = z
  .record(editableKeySchema, z.string().max(2000, "Override text must be at most 2000 characters."))
  .superRefine((overrides, ctx) => {
    const keys = Object.keys(overrides);
    if (keys.length > 500) {
      ctx.addIssue({
        code: "custom",
        message: "At most 500 text overrides are allowed per prototype.",
      });
      return;
    }
    // Account for PostgreSQL jsonb::text formatting (spaces after ':' and ',').
    const pgFormattedOverhead = keys.length > 0 ? keys.length * 2 - 1 : 0;
    const bytes = utf8ByteLength(JSON.stringify(overrides)) + pgFormattedOverhead;
    if (bytes > PROTOTYPE_MAX_OVERRIDES_BYTES) {
      ctx.addIssue({
        code: "custom",
        message: `Text overrides exceed maximum size of ${PROTOTYPE_MAX_OVERRIDES_BYTES} bytes (64 KB).`,
      });
    }
  });

export const prototypeCreateSchema = z.object({
  projectId: projectIdSchema,
  title: titleSchema,
  version: versionSchema.default("v0.1"),
  status: prototypeStatusSchema.default("draft"),
  html: prototypeHtmlSchema,
});

export const prototypeUpdateSchema = z
  .object({
    title: titleSchema.optional(),
    version: versionSchema.optional(),
    status: prototypeStatusSchema.optional(),
    html: prototypeHtmlSchema.optional(),
    textOverrides: textOverridesSchema.optional(),
    expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  })
  .refine(
    (value) =>
      value.title !== undefined ||
      value.version !== undefined ||
      value.status !== undefined ||
      value.html !== undefined ||
      value.textOverrides !== undefined,
    { message: "Provide at least one field to update." },
  );

const screenOrStateIdSchema = z
  .string()
  .trim()
  .min(1, "Screen/state id is required.")
  .max(64, "Screen/state id must be at most 64 characters.");

const coordinatePctSchema = z
  .number({ error: "Coordinate must be a number." })
  .finite("Coordinate must be finite.")
  .min(0, "Coordinate must be between 0 and 100.")
  .max(100, "Coordinate must be between 0 and 100.")
  .transform((value) => Math.round(value * 100) / 100);

export const prototypeCommentCreateSchema = z.object({
  authorName: z
    .string({ error: "Author name is required." })
    .trim()
    .min(2, "Author name must be at least 2 characters.")
    .max(80, "Author name must be at most 80 characters."),
  body: z
    .string({ error: "Comment body is required." })
    .trim()
    .min(1, "Comment body is required.")
    .max(4000, "Comment body must be at most 4000 characters."),
  screenId: screenOrStateIdSchema,
  stateId: screenOrStateIdSchema,
  device: prototypeDeviceSchema,
  xPct: coordinatePctSchema,
  yPct: coordinatePctSchema,
});

export const sharedPrototypeCommentCreateSchema = prototypeCommentCreateSchema;

// Preserved prototype contract (`forge:*` message types): saved prototypes depend on these literals.
export const prototypeHostMessageSchema = z.object({
  channel: z.literal(PROTOTYPE_MESSAGE_CHANNEL),
  version: z.literal(PROTOTYPE_CONTRACT_VERSION),
  type: z.literal("forge:state"),
  payload: z.object({
    screen: screenOrStateIdSchema,
    state: screenOrStateIdSchema,
    theme: prototypeThemeSchema,
    mode: prototypeModeSchema,
    overrides: z.record(editableKeySchema, z.string().max(2000)),
    selectedKey: editableKeySchema.nullable(),
  }),
});

export const prototypeIframeMessageSchema = z.discriminatedUnion("type", [
  z.object({
    channel: z.literal(PROTOTYPE_MESSAGE_CHANNEL),
    version: z.literal(PROTOTYPE_CONTRACT_VERSION),
    type: z.literal("forge:ready"),
    payload: z
      .object({
        keys: z.array(editableKeySchema).max(500).optional(),
      })
      .default({}),
  }),
  z.object({
    channel: z.literal(PROTOTYPE_MESSAGE_CHANNEL),
    version: z.literal(PROTOTYPE_CONTRACT_VERSION),
    type: z.literal("forge:select-text"),
    payload: z.object({
      key: editableKeySchema,
      currentText: z.string().max(2000),
      defaultText: z.string().max(2000),
    }),
  }),
  z.object({
    channel: z.literal(PROTOTYPE_MESSAGE_CHANNEL),
    version: z.literal(PROTOTYPE_CONTRACT_VERSION),
    type: z.literal("forge:navigate"),
    payload: z.object({
      screen: screenOrStateIdSchema,
      state: screenOrStateIdSchema.optional(),
    }),
  }),
]);

export function parsePrototypeCreateInput(
  value: unknown,
): PrototypeCreateInput | { error: string } {
  const parsed = prototypeCreateSchema.safeParse(value);
  if (!parsed.success) return { error: formatZodError(parsed.error) };
  return parsed.data;
}

export function parsePrototypeUpdateInput(
  value: unknown,
): PrototypeUpdateInput | { error: string } {
  const parsed = prototypeUpdateSchema.safeParse(value);
  if (!parsed.success) return { error: formatZodError(parsed.error) };
  return parsed.data;
}

export function parsePrototypeCommentInput(
  value: unknown,
): PrototypeCommentCreateInput | { error: string } {
  const parsed = prototypeCommentCreateSchema.safeParse(value);
  if (!parsed.success) return { error: formatZodError(parsed.error) };
  return parsed.data;
}

export function parseSharedPrototypeCommentInput(
  value: unknown,
): SharedPrototypeCommentInput | { error: string } {
  const parsed = sharedPrototypeCommentCreateSchema.safeParse(value);
  if (!parsed.success) return { error: formatZodError(parsed.error) };
  return parsed.data;
}
