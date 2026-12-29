import "server-only";

import {
  createPrototypesService,
  type Prototype,
  type PrototypeComment,
  type PrototypeCommentCreateInput,
  type PrototypeCreateInput,
  type PrototypeListOptions,
  type PrototypeShareOptions,
  type PrototypeSummary,
  type PrototypeUpdateInput,
} from "@forge/core";

import { createSupabaseServerClient } from "@/lib/supabase/server";

async function corePrototypes() {
  return createPrototypesService({ client: await createSupabaseServerClient() });
}

export const prototypesService = {
  async listPrototypes(options: PrototypeListOptions = {}): Promise<PrototypeSummary[]> {
    return (await corePrototypes()).list(options);
  },

  async findPrototype(id: string): Promise<Prototype | null> {
    return (await corePrototypes()).find(id);
  },

  async createPrototype(input: PrototypeCreateInput): Promise<Prototype> {
    return (await corePrototypes()).create(input);
  },

  async updatePrototype(id: string, input: PrototypeUpdateInput): Promise<Prototype | null> {
    return (await corePrototypes()).updateIfUnmodified(id, input);
  },

  async deletePrototype(id: string): Promise<void> {
    await (await corePrototypes()).delete(id);
  },

  async getShareToken(id: string): Promise<string | null> {
    return (await corePrototypes()).getShareToken(id);
  },

  async enableShare(id: string, options: PrototypeShareOptions = {}): Promise<Prototype> {
    return (await corePrototypes()).enableShare(id, options);
  },

  async disableShare(id: string): Promise<Prototype> {
    return (await corePrototypes()).disableShare(id);
  },

  async listComments(prototypeId: string): Promise<PrototypeComment[]> {
    return (await corePrototypes()).listComments(prototypeId);
  },

  async addComment(
    prototypeId: string,
    input: PrototypeCommentCreateInput,
  ): Promise<PrototypeComment> {
    return (await corePrototypes()).addComment(prototypeId, input);
  },

  async resolveComment(commentId: string, resolved: boolean): Promise<PrototypeComment> {
    return (await corePrototypes()).resolveComment(commentId, resolved);
  },

  async deleteComment(commentId: string): Promise<void> {
    await (await corePrototypes()).deleteComment(commentId);
  },
};
