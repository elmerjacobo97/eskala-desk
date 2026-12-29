import { prototypeDeviceSchema, prototypeStatusSchema } from "@forge/core";
import { z } from "zod";

export const PROTOTYPE_EVENT = "prototypes:prototype";
export const PROTOTYPE_COMMENT_EVENT = "prototypes:comment";

const actionSchema = z.enum(["insert", "update", "delete"]);

const prototypeChangeSchema = z.object({
  action: actionSchema,
  prototype: z.object({
    id: z.string(),
    project_id: z.string(),
    title: z.string(),
    version: z.string(),
    status: prototypeStatusSchema,
    updated_at: z.string(),
  }),
});

const prototypeCommentChangeSchema = z.object({
  action: actionSchema,
  comment: z.object({
    id: z.string(),
    prototype_id: z.string(),
    pin_number: z.number().int().min(1),
    author_name: z.string(),
    body: z.string(),
    screen_id: z.string(),
    state_id: z.string(),
    device: prototypeDeviceSchema,
    resolved_at: z.string().nullable(),
    created_at: z.string(),
  }),
});

export type PrototypeRealtimeChange = z.infer<typeof prototypeChangeSchema>;
export type PrototypeCommentRealtimeChange = z.infer<typeof prototypeCommentChangeSchema>;

export function parsePrototypeRealtimeChange(payload: unknown): PrototypeRealtimeChange | null {
  const parsed = prototypeChangeSchema.safeParse(payload);
  return parsed.success ? parsed.data : null;
}

export function parsePrototypeCommentRealtimeChange(
  payload: unknown,
): PrototypeCommentRealtimeChange | null {
  const parsed = prototypeCommentChangeSchema.safeParse(payload);
  return parsed.success ? parsed.data : null;
}
