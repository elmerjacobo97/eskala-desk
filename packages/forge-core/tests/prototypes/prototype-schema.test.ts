import { describe, expect, it } from "vitest";
import {
  parsePrototypeCommentInput,
  parsePrototypeCreateInput,
  parsePrototypeUpdateInput,
  prototypeIframeMessageSchema,
  textOverridesSchema,
} from "../../src/prototype-schema.js";
import { PROTOTYPE_MAX_HTML_BYTES } from "../../src/types.js";

const projectId = "92acfbba-6bc4-456a-96eb-965ce5b090fd";

const validHtml = `<!doctype html><html><head>
<script type="application/json" id="forge-prototype-manifest">
{"contractVersion":1,"defaultTheme":"dark","devices":["phone"],"screens":[{"id":"home","label":"Home","states":[{"id":"default","label":"Default"}]}]}
</script>
</head><body><h1 data-k="home.title">Gastly</h1></body></html>`;

describe("prototype-schema", () => {
  it("accepts a valid create input and applies defaults", () => {
    const parsed = parsePrototypeCreateInput({
      projectId,
      title: "Mobile movements",
      html: validHtml,
    });
    expect("error" in parsed).toBe(false);
    if ("error" in parsed) return;
    expect(parsed.version).toBe("v0.1");
    expect(parsed.status).toBe("draft");
  });

  it("rejects HTML larger than 512 KB including multi-byte UTF-8 payloads", () => {
    const padding = "a".repeat(PROTOTYPE_MAX_HTML_BYTES + 100);
    const parsed = parsePrototypeCreateInput({
      projectId,
      title: "Too large",
      html: `${validHtml}<!-- ${padding} -->`,
    });
    expect("error" in parsed).toBe(true);
    if ("error" in parsed) {
      expect(parsed.error).toContain("512 KB");
    }

    // 200,000 3-byte UTF-8 characters = 600,000 bytes > 524,288 while .length < 524,288
    const multibyte = "é".repeat(300_000);
    const parsedUtf8 = parsePrototypeCreateInput({
      projectId,
      title: "UTF-8 too large",
      html: `${validHtml}<!-- ${multibyte} -->`,
    });
    expect("error" in parsedUtf8).toBe(true);
  });

  it("rejects updates with no fields or expectedUpdatedAt without offset", () => {
    expect("error" in parsePrototypeUpdateInput({})).toBe(true);
    expect(
      "error" in
        parsePrototypeUpdateInput({
          title: "Valid",
          expectedUpdatedAt: "2026-12-29T12:00:00",
        }),
    ).toBe(true);
  });

  it("validates comment coordinates at exact boundaries (0, 100) and rejects out-of-range or non-finite values", () => {
    const bounds = parsePrototypeCommentInput({
      authorName: "Ada",
      body: "Edge pin",
      screenId: "home",
      stateId: "default",
      device: "phone",
      xPct: 0,
      yPct: 100,
    });
    expect("error" in bounds).toBe(false);

    const ok = parsePrototypeCommentInput({
      authorName: "Ada",
      body: "Increase contrast here",
      screenId: "home",
      stateId: "default",
      device: "phone",
      xPct: 45.678,
      yPct: 12.341,
    });
    expect("error" in ok).toBe(false);
    if (!("error" in ok)) {
      expect(ok.xPct).toBe(45.68);
      expect(ok.yPct).toBe(12.34);
    }

    for (const [xPct, yPct] of [
      [-0.01, 50],
      [100.01, 50],
      [Number.NaN, 50],
      [Number.POSITIVE_INFINITY, 50],
    ]) {
      const bad = parsePrototypeCommentInput({
        authorName: "Ada",
        body: "Bad pin",
        screenId: "home",
        stateId: "default",
        device: "phone",
        xPct,
        yPct,
      });
      expect("error" in bad).toBe(true);
    }
  });

  it("validates textOverrides keys, reserved names, count/length/64KB limits, and rejects invalid postMessage payloads", () => {
    expect(textOverridesSchema.safeParse({ "home.title": "Updated" }).success).toBe(true);
    expect(textOverridesSchema.safeParse({ "bad key!": "Updated" }).success).toBe(false);
    expect(textOverridesSchema.safeParse({ constructor: "x" }).success).toBe(false);
    expect(textOverridesSchema.safeParse({ toString: "x" }).success).toBe(false);
    expect(textOverridesSchema.safeParse({ prototype: "x" }).success).toBe(false);
    expect(textOverridesSchema.safeParse({ "home.title": "a".repeat(2001) }).success).toBe(false);

    const tooManyKeys: Record<string, string> = {};
    for (let i = 0; i < 501; i += 1) tooManyKeys[`k.${i}`] = "a";
    expect(textOverridesSchema.safeParse(tooManyKeys).success).toBe(false);

    // 40 keys * 1650 chars > 64 KB
    const tooLarge: Record<string, string> = {};
    for (let i = 0; i < 40; i += 1) tooLarge[`k.${i}`] = "x".repeat(1650);
    expect(textOverridesSchema.safeParse(tooLarge).success).toBe(false);

    expect(
      prototypeIframeMessageSchema.safeParse({
        channel: "forge-prototype",
        version: 1,
        type: "forge:select-text",
        payload: { key: "home.title", currentText: "Gastly", defaultText: "Gastly" },
      }).success,
    ).toBe(true);

    expect(
      prototypeIframeMessageSchema.safeParse({
        channel: "forge-prototype",
        version: 1,
        type: "forge:select-text",
        payload: { key: "toString", currentText: "x", defaultText: "x" },
      }).success,
    ).toBe(false);

    expect(
      prototypeIframeMessageSchema.safeParse({
        channel: "other-channel",
        version: 1,
        type: "forge:ready",
        payload: {},
      }).success,
    ).toBe(false);
  });
});
