import { describe, expect, it } from "vitest";
import {
  PROTOTYPE_CSP,
  extractEditableKeys,
  parsePrototypeManifest,
  partitionTextOverrides,
  preparePrototypeHtml,
} from "../../src/prototype-manifest.js";

function makeHtml(manifest: unknown, body = '<h1 data-k="home.title">Home</h1>') {
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <script type="application/json" id="forge-prototype-manifest">${JSON.stringify(manifest)}</script>
</head>
<body>${body}</body>
</html>`;
}

const validManifest = {
  contractVersion: 1,
  defaultTheme: "light",
  devices: ["phone", "desktop"],
  screens: [
    {
      id: "home",
      label: "Home",
      states: [
        { id: "default", label: "Default" },
        { id: "empty", label: "Empty" },
      ],
    },
  ],
  design: {
    sourcePath: "DESIGN.md",
    colors: ["#1f4d43", "oklch(0.2 0.01 107)"],
    font: "Geist",
    radius: "7px",
  },
};

describe("prototype-manifest", () => {
  it("parses a valid manifest and defaults initial to the first screen and state", () => {
    const result = parsePrototypeManifest(makeHtml(validManifest));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.manifest.initial).toEqual({ screen: "home", state: "default" });
    expect(result.manifest.devices).toEqual(["phone", "desktop"]);
    expect(result.manifest.design?.sourcePath).toBe("DESIGN.md");
  });

  it("rejects HTML missing the embedded manifest script", () => {
    const result = parsePrototypeManifest("<!doctype html><html><body>hi</body></html>");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("forge-prototype-manifest");
    }
  });

  it("rejects invalid JSON, unsupported contractVersion, duplicate ids, reserved keys, invalid colors, and duplicate manifests", () => {
    const badJson = parsePrototypeManifest(
      '<script type="application/json" id="forge-prototype-manifest">{bad</script>',
    );
    expect(badJson.ok).toBe(false);

    const wrongType = parsePrototypeManifest('<script id="forge-prototype-manifest">{}</script>');
    expect(wrongType.ok).toBe(false);

    const duplicateManifest = parsePrototypeManifest(
      `<head>
        <script type="application/json" id="forge-prototype-manifest">${JSON.stringify(validManifest)}</script>
        <script type="application/json" id="forge-prototype-manifest">${JSON.stringify(validManifest)}</script>
      </head>`,
    );
    expect(duplicateManifest.ok).toBe(false);
    if (!duplicateManifest.ok) {
      expect(duplicateManifest.error).toContain("Duplicate prototype manifest");
    }

    const wrongVersion = parsePrototypeManifest(makeHtml({ ...validManifest, contractVersion: 2 }));
    expect(wrongVersion.ok).toBe(false);

    const badInitial = parsePrototypeManifest(
      makeHtml({ ...validManifest, initial: { screen: "home", state: "missing" } }),
    );
    expect(badInitial.ok).toBe(false);
    if (!badInitial.ok) {
      expect(badInitial.error).toContain('Initial state "missing"');
    }

    const dupDevices = parsePrototypeManifest(
      makeHtml({ ...validManifest, devices: ["phone", "phone"] }),
    );
    expect(dupDevices.ok).toBe(false);

    const dupScreens = parsePrototypeManifest(
      makeHtml({
        ...validManifest,
        screens: [validManifest.screens[0], validManifest.screens[0]],
      }),
    );
    expect(dupScreens.ok).toBe(false);

    const dupStates = parsePrototypeManifest(
      makeHtml({
        ...validManifest,
        screens: [
          {
            id: "home",
            label: "Home",
            states: [
              { id: "default", label: "Default" },
              { id: "default", label: "Duplicate" },
            ],
          },
        ],
      }),
    );
    expect(dupStates.ok).toBe(false);

    const badHex = parsePrototypeManifest(
      makeHtml({ ...validManifest, design: { colors: ["#12345"] } }),
    );
    expect(badHex.ok).toBe(false);

    const badCssInjection = parsePrototypeManifest(
      makeHtml({ ...validManifest, design: { colors: ["rgb(0,0,0), url(https://evil.test)"] } }),
    );
    expect(badCssInjection.ok).toBe(false);

    const reservedKey = parsePrototypeManifest(
      makeHtml({ ...validManifest, editableKeys: ["toString"] }),
    );
    expect(reservedKey.ok).toBe(false);
  });

  it("extracts editable keys from static data-k attributes and manifest.editableKeys, skips reserved keys, and partitions orphaned overrides", () => {
    const html = makeHtml(
      { ...validManifest, editableKeys: ["dynamic.cta", "home.title"] },
      '<h1 data-k="home.title">Hi</h1><button data-k="home.submit">Go</button><span data-k="constructor">No</span>',
    );
    const parsed = parsePrototypeManifest(html);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const keys = extractEditableKeys(html, parsed.manifest);
    expect(keys).toEqual(["dynamic.cta", "home.submit", "home.title"]);

    const partitioned = partitionTextOverrides(
      {
        "home.title": "New title",
        "old.removed": "Old value",
      },
      keys,
    );
    expect(partitioned.active).toEqual({ "home.title": "New title" });
    expect(partitioned.orphaned).toEqual({ "old.removed": "Old value" });
    expect(partitioned.orphanedKeys).toEqual(["old.removed"]);
  });

  it("strips author CSP, meta refresh, and base tags (including quoted '>', entities, and comment/script decoys) and injects Eskala Desk CSP inside the real <head>", () => {
    const hostile = `<!-- <head> --><!doctype html><html><head>
      <meta http-equiv="Content-Security-Policy" content="default-src * 'unsafe-eval'">
      <meta http-equiv="Content-Security-Policy-Report-Only" content="default-src *">
      <meta name="x>" http-equiv="refresh" content="0;url=https://evil.test">
      <meta http-equiv="&#114;efresh" content="0;url=https://entity-evil.test">
      <meta http-equiv="&#x43;ontent-Security-Policy" content="default-src *">
      <base title=">" href="https://evil.test/">
      <title>Demo</title>
    </head><body><script>const decoy = "<head>";</script>ok</body></html>`;

    const prepared = preparePrototypeHtml(hostile);
    expect(prepared).not.toContain("unsafe-eval");
    expect(prepared).not.toContain("evil.test");
    expect(prepared).not.toContain("entity-evil.test");
    expect(prepared).not.toContain("<base");
    expect(prepared).not.toContain("Report-Only");
    expect(prepared).toContain(
      `<!-- <head> --><!doctype html><html><head>\n<meta http-equiv="Content-Security-Policy" content="${PROTOTYPE_CSP}">`,
    );

    // Fallback injection when document has no <head>
    const noHead = "<!doctype html><html><body>bare</body></html>";
    expect(preparePrototypeHtml(noHead)).toContain(
      `<html>\n<head><meta http-equiv="Content-Security-Policy" content="${PROTOTYPE_CSP}"></head><body>bare</body></html>`,
    );

    const fragment = "<div>fragment</div>";
    expect(preparePrototypeHtml(fragment)).toBe(
      `<head><meta http-equiv="Content-Security-Policy" content="${PROTOTYPE_CSP}"></head>\n<div>fragment</div>`,
    );
  });
});
