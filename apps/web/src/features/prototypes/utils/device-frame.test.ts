import { describe, expect, it } from "vitest";

import { computeDeviceScale, getDeviceFrameSpec } from "./device-frame";

describe("device-frame", () => {
  it("returns exact device dimensions and chrome padding for phone, tablet, and desktop", () => {
    expect(getDeviceFrameSpec("phone")).toEqual({
      width: 390,
      height: 800,
      label: "Phone",
      chromeX: 28,
      chromeY: 28,
    });
    expect(getDeviceFrameSpec("tablet")).toEqual({
      width: 820,
      height: 1080,
      label: "Tablet",
      chromeX: 44,
      chromeY: 44,
    });
    expect(getDeviceFrameSpec("desktop")).toEqual({
      width: 1280,
      height: 800,
      label: "Desktop",
      chromeX: 2,
      chromeY: 40,
    });
  });

  it("caps single-view scale at 1.0 and clamps minimum scale on tiny containers", () => {
    expect(computeDeviceScale("phone", 1600, 1200, "single")).toBe(1);
    expect(computeDeviceScale("desktop", 100, 100, "single")).toBe(0.2);

    const desktopMedium = computeDeviceScale("desktop", 960, 680, "single");
    expect(desktopMedium).toBeGreaterThan(0.5);
    expect(desktopMedium).toBeLessThan(1);
  });

  it("scales artboards smaller in all-screens layout within [0.22, 0.72]", () => {
    const phoneAll = computeDeviceScale("phone", 1600, 1200, "all");
    expect(phoneAll).toBeCloseTo(0.62, 2);

    const desktopAllLarge = computeDeviceScale("desktop", 2000, 1600, "all");
    expect(desktopAllLarge).toBeCloseTo(0.52, 2);

    const desktopAllTiny = computeDeviceScale("desktop", 100, 100, "all");
    expect(desktopAllTiny).toBe(0.22);
  });
});
