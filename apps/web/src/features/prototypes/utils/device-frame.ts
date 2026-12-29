import { PROTOTYPE_DEVICE_DIMENSIONS, type PrototypeDevice } from "@forge/core";

export interface DeviceFrameSpec {
  width: number;
  height: number;
  label: string;
  chromeX: number;
  chromeY: number;
}

const FRAME_PADDING: Record<PrototypeDevice, { chromeX: number; chromeY: number }> = {
  phone: { chromeX: 28, chromeY: 28 },
  tablet: { chromeX: 44, chromeY: 44 },
  desktop: { chromeX: 2, chromeY: 40 },
};

export function getDeviceFrameSpec(device: PrototypeDevice): DeviceFrameSpec {
  const dims = PROTOTYPE_DEVICE_DIMENSIONS[device];
  const pad = FRAME_PADDING[device];
  return {
    width: dims.width,
    height: dims.height,
    label: dims.label,
    chromeX: pad.chromeX,
    chromeY: pad.chromeY,
  };
}

export function computeDeviceScale(
  device: PrototypeDevice,
  containerWidth: number,
  containerHeight: number,
  layout: "single" | "all",
): number {
  const { width, height, chromeX, chromeY } = getDeviceFrameSpec(device);
  const availW = Math.max(containerWidth - 36, 160);
  const availH = Math.max(containerHeight - 64, 200);
  const singleScale = Math.min(availW / (width + chromeX), availH / (height + chromeY), 1);

  if (layout === "all") {
    const factor = device === "phone" ? 0.62 : 0.52;
    return Math.max(Math.min(singleScale * factor, 0.72), 0.22);
  }
  return Math.max(singleScale, 0.2);
}
