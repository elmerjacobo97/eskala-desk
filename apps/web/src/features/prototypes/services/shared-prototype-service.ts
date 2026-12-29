import "server-only";

import {
  createPrototypesService,
  type PrototypeComment,
  type SharedPrototype,
  type SharedPrototypeCommentInput,
} from "@forge/core";
import { createClient } from "@supabase/supabase-js";

import { supabaseEnv } from "@/lib/supabase/config";

function createAnonPrototypesService() {
  const { url, key } = supabaseEnv();
  const client = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return createPrototypesService({ client });
}

export const sharedPrototypeService = {
  async getSharedPrototype(token: string): Promise<SharedPrototype | null> {
    return createAnonPrototypesService().getSharedPrototype(token);
  },

  async addSharedPrototypeComment(
    token: string,
    input: SharedPrototypeCommentInput,
  ): Promise<PrototypeComment> {
    return createAnonPrototypesService().addSharedPrototypeComment(token, input);
  },
};
