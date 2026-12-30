import { ImageResponse } from "next/og";

import {
  BRAND_COLORS,
  BRAND_MARK_ACTIVE_CARD_PATH,
  BRAND_MARK_CARDS_PATH,
  BRAND_MARK_VIEW_BOX,
} from "@/lib/brand-mark";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

const MARK_SIZE = 100;

export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: BRAND_COLORS.canvas,
      }}
    >
      <svg
        width={MARK_SIZE}
        height={MARK_SIZE}
        viewBox={BRAND_MARK_VIEW_BOX}
      >
        <path
          fill={BRAND_COLORS.sand}
          d={BRAND_MARK_ACTIVE_CARD_PATH}
        />
        <path
          fill={BRAND_COLORS.ink}
          d={BRAND_MARK_CARDS_PATH}
        />
      </svg>
    </div>,
    size,
  );
}
