"use client";

import { useEffect } from "react";

import { supabase } from "@/lib/supabase/browser";
import {
  PROTOTYPE_COMMENT_EVENT,
  PROTOTYPE_EVENT,
  parsePrototypeCommentRealtimeChange,
  parsePrototypeRealtimeChange,
  type PrototypeCommentRealtimeChange,
  type PrototypeRealtimeChange,
} from "../utils/prototypes-realtime";

export interface PrototypesRealtimeHandlers {
  onPrototypeChange?: (change: PrototypeRealtimeChange) => void;
  onCommentChange?: (change: PrototypeCommentRealtimeChange) => void;
}

/**
 * Subscribes to the signed-in user's private Prototypes channel (`prototypes:<userId>`).
 */
export function usePrototypesRealtime(
  userId: string | undefined,
  handlers: PrototypesRealtimeHandlers,
) {
  const { onPrototypeChange, onCommentChange } = handlers;

  useEffect(() => {
    if (!userId || (!onPrototypeChange && !onCommentChange)) return;

    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    async function connect() {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (accessToken) await supabase.realtime.setAuth(accessToken);
      if (cancelled) return;

      let nextChannel = supabase.channel(`prototypes:${userId}`, { config: { private: true } });
      if (onPrototypeChange) {
        nextChannel = nextChannel.on("broadcast", { event: PROTOTYPE_EVENT }, ({ payload }) => {
          const parsed = parsePrototypeRealtimeChange(payload);
          if (parsed) onPrototypeChange(parsed);
        });
      }
      if (onCommentChange) {
        nextChannel = nextChannel.on(
          "broadcast",
          { event: PROTOTYPE_COMMENT_EVENT },
          ({ payload }) => {
            const parsed = parsePrototypeCommentRealtimeChange(payload);
            if (parsed) onCommentChange(parsed);
          },
        );
      }

      channel = nextChannel.subscribe((status, error) => {
        if (!cancelled && status === "CHANNEL_ERROR") {
          console.warn(
            `[prototypes] realtime subscribe failed: ${error?.message ?? "unknown error"}`,
          );
        }
      });
    }

    connect().catch((error: unknown) => {
      if (!cancelled) console.warn("[prototypes] realtime connection failed", error);
    });

    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, [userId, onPrototypeChange, onCommentChange]);
}
