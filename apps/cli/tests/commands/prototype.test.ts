import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Prototype, PrototypeComment } from "@forge/core";

const mocks = vi.hoisted(() => ({
  createAuthedPrototypesService: vi.fn(),
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  enableShare: vi.fn(),
  disableShare: vi.fn(),
  listComments: vi.fn(),
  resolveComment: vi.fn(),
  deleteComment: vi.fn(),
}));

vi.mock("../../src/supabase.js", () => ({
  createAuthedPrototypesService: mocks.createAuthedPrototypesService,
}));

import { runPrototype } from "../../src/commands/prototype.js";

const projectId = "92acfbba-6bc4-456a-96eb-965ce5b090fd";
const prototypeId = "11111111-1111-4111-8111-111111111111";
const commentId = "22222222-2222-4222-8222-222222222222";

const manifest = {
  contractVersion: 1 as const,
  defaultTheme: "light" as const,
  devices: ["phone" as const, "desktop" as const],
  initial: { screen: "home", state: "default" },
  screens: [
    {
      id: "home",
      label: "Home",
      states: [{ id: "default", label: "Default" }],
    },
  ],
};

const sampleHtml = `<!doctype html><html><head>
<script type="application/json" id="forge-prototype-manifest">${JSON.stringify(manifest)}</script>
</head><body><h1 data-k="home.title">Importer</h1></body></html>`;

const samplePrototype: Prototype = {
  id: prototypeId,
  projectId,
  title: "S3-11 Importer",
  version: "v0.2",
  status: "draft",
  manifest,
  screenCount: 1,
  openCommentCount: 1,
  shareToken: "a".repeat(48),
  sharedAt: "2026-12-29T12:00:00.000Z",
  commentsEnabled: true,
  html: sampleHtml,
  textOverrides: { "home.title": "Proveedores" },
  orphanedOverrideKeys: [],
  createdAt: "2026-12-29T10:00:00.000Z",
  updatedAt: "2026-12-29T12:00:00.000Z",
};

const sampleComment: PrototypeComment = {
  id: commentId,
  prototypeId,
  pinNumber: 1,
  authorName: "Reviewer",
  body: "Check spacing.",
  screenId: "home",
  stateId: "default",
  device: "phone",
  xPct: 40,
  yPct: 60,
  resolvedAt: null,
  createdAt: "2026-12-29T12:30:00.000Z",
};

let tempDir: string;
let stdoutChunks: string[];
let stderrChunks: string[];

beforeEach(async () => {
  vi.clearAllMocks();
  process.exitCode = 0;
  tempDir = await mkdtemp(join(tmpdir(), "forge-proto-cli-"));
  stdoutChunks = [];
  stderrChunks = [];

  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    stdoutChunks.push(String(chunk));
    return true;
  });
  vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
    stderrChunks.push(String(chunk));
    return true;
  });

  mocks.createAuthedPrototypesService.mockResolvedValue({
    list: mocks.list,
    get: mocks.get,
    create: mocks.create,
    update: mocks.update,
    delete: mocks.delete,
    enableShare: mocks.enableShare,
    disableShare: mocks.disableShare,
    listComments: mocks.listComments,
    resolveComment: mocks.resolveComment,
    deleteComment: mocks.deleteComment,
  });
  mocks.list.mockResolvedValue([samplePrototype]);
  mocks.get.mockResolvedValue(samplePrototype);
  mocks.create.mockResolvedValue(samplePrototype);
  mocks.update.mockResolvedValue(samplePrototype);
  mocks.delete.mockResolvedValue(undefined);
  mocks.enableShare.mockResolvedValue(samplePrototype);
  mocks.disableShare.mockResolvedValue({ ...samplePrototype, sharedAt: null });
  mocks.listComments.mockResolvedValue([sampleComment]);
  mocks.resolveComment.mockResolvedValue({
    ...sampleComment,
    resolvedAt: "2026-12-29T13:00:00.000Z",
  });
  mocks.deleteComment.mockResolvedValue(undefined);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await rm(tempDir, { recursive: true, force: true });
});

describe("forge-cli prototype", () => {
  it("creates a prototype from a local HTML file and emits JSON with forgeUrl", async () => {
    const htmlPath = join(tempDir, "importer.html");
    await writeFile(htmlPath, sampleHtml, "utf8");

    await runPrototype([
      "create",
      "--project-id",
      projectId,
      "--title",
      "S3-11 Importer",
      "--file",
      htmlPath,
      "--version",
      "v0.2",
      "--json",
    ]);

    expect(process.exitCode).toBe(0);
    expect(mocks.create).toHaveBeenCalledWith({
      projectId,
      title: "S3-11 Importer",
      version: "v0.2",
      status: "draft",
      html: sampleHtml,
    });
    const out = JSON.parse(stdoutChunks.join(""));
    expect(out.forgeUrl).toContain(`/dev-board/${projectId}/prototypes/${prototypeId}`);
  });

  it("rejects creating a prototype whose HTML has an invalid manifest", async () => {
    const badPath = join(tempDir, "bad.html");
    await writeFile(badPath, "<html><body>no manifest</body></html>", "utf8");

    await runPrototype([
      "create",
      "--project-id",
      projectId,
      "--title",
      "Bad",
      "--file",
      badPath,
      "--json",
    ]);

    expect(process.exitCode).toBe(1);
    expect(mocks.create).not.toHaveBeenCalled();
    expect(stderrChunks.join("")).toContain("forge-prototype-manifest");
  });

  it("downloads HTML to --out when running get", async () => {
    const outPath = join(tempDir, "downloaded.html");
    await runPrototype(["get", prototypeId, "--out", outPath, "--json"]);

    expect(process.exitCode).toBe(0);
    expect(await readFile(outPath, "utf8")).toBe(sampleHtml);
    const out = JSON.parse(stdoutChunks.join(""));
    expect(out.savedHtmlPath).toBe(outPath);
  });

  it("supports update with --clear-overrides, share with --comments, and comments resolve", async () => {
    await runPrototype(["update", prototypeId, "--clear-overrides", "--json"]);
    expect(mocks.update).toHaveBeenCalledWith(prototypeId, { textOverrides: {} });

    await runPrototype(["share", prototypeId, "--enable", "--comments", "off", "--json"]);
    expect(mocks.enableShare).toHaveBeenCalledWith(prototypeId, {
      regenerate: false,
      commentsEnabled: false,
    });

    await runPrototype(["comments", prototypeId, "--resolve", commentId, "--json"]);
    expect(mocks.resolveComment).toHaveBeenCalledWith(commentId, true);
  });

  it("supports list, delete, update --clear-override <key>, --expected-updated-at, comments --reopen/--delete, and text output", async () => {
    mocks.get.mockResolvedValueOnce({
      ...samplePrototype,
      textOverrides: { "home.title": "A", "home.sub": "B" },
    });
    mocks.update.mockResolvedValueOnce({
      ...samplePrototype,
      orphanedOverrideKeys: ["old.key"],
      warnings: ["1 text override(s) no longer match any editable key in the new HTML: old.key."],
    });

    await runPrototype([
      "update",
      prototypeId,
      "--clear-override",
      "home.title",
      "--expected-updated-at",
      "2026-12-29T12:00:00.000Z",
    ]);
    expect(process.exitCode).toBe(0);
    expect(mocks.update).toHaveBeenCalledWith(prototypeId, {
      textOverrides: { "home.sub": "B" },
      expectedUpdatedAt: "2026-12-29T12:00:00.000Z",
    });
    expect(stdoutChunks.join("")).toContain("warning:");
    expect(stdoutChunks.join("")).toContain("orphanedKeys: old.key");

    stdoutChunks = [];
    await runPrototype(["list", "--project-id", projectId]);
    expect(process.exitCode).toBe(0);
    expect(stdoutChunks.join("")).toContain("S3-11 Importer");

    stdoutChunks = [];
    await runPrototype(["comments", prototypeId, "--status", "open"]);
    expect(stdoutChunks.join("")).toContain("#1");

    await runPrototype(["comments", prototypeId, "--reopen", commentId, "--json"]);
    expect(mocks.resolveComment).toHaveBeenCalledWith(commentId, false);

    await runPrototype(["comments", prototypeId, "--delete", commentId, "--json"]);
    expect(mocks.deleteComment).toHaveBeenCalledWith(commentId);

    await runPrototype(["delete", prototypeId, "--json"]);
    expect(mocks.delete).toHaveBeenCalledWith(prototypeId);
  });

  it("rejects missing flag values, invalid combinations, pre-validates before network fetch, and handles IO errors", async () => {
    // Missing value for --clear-override fails cleanly without calling service
    await runPrototype(["update", prototypeId, "--clear-override", "--json"]);
    expect(process.exitCode).toBe(1);
    expect(mocks.get).not.toHaveBeenCalled();

    // Missing value for --resolve must NOT fall through to listing comments
    process.exitCode = 0;
    await runPrototype(["comments", prototypeId, "--resolve", "--json"]);
    expect(process.exitCode).toBe(1);
    expect(mocks.listComments).not.toHaveBeenCalled();

    // Invalid --status with --clear-override fails BEFORE calling service.get
    process.exitCode = 0;
    await runPrototype([
      "update",
      prototypeId,
      "--clear-override",
      "home.title",
      "--status",
      "bogus",
      "--json",
    ]);
    expect(process.exitCode).toBe(1);
    expect(mocks.get).not.toHaveBeenCalled();

    // --disable + --regenerate fails
    process.exitCode = 0;
    await runPrototype(["share", prototypeId, "--disable", "--regenerate", "--json"]);
    expect(process.exitCode).toBe(1);
    expect(mocks.disableShare).not.toHaveBeenCalled();

    // Unreadable --file fails gracefully
    process.exitCode = 0;
    await runPrototype([
      "create",
      "--project-id",
      projectId,
      "--title",
      "Missing file",
      "--file",
      join(tempDir, "does-not-exist.html"),
      "--json",
    ]);
    expect(process.exitCode).toBe(1);
    expect(mocks.create).not.toHaveBeenCalled();

    // Oversized HTML > 512 KB fails before calling service.create
    process.exitCode = 0;
    const hugePath = join(tempDir, "huge.html");
    await writeFile(hugePath, `${sampleHtml}<!-- ${"x".repeat(530_000)} -->`, "utf8");
    await runPrototype([
      "create",
      "--project-id",
      projectId,
      "--title",
      "Huge",
      "--file",
      hugePath,
      "--json",
    ]);
    expect(process.exitCode).toBe(1);
    expect(mocks.create).not.toHaveBeenCalled();

    // Unwritable --out fails gracefully
    process.exitCode = 0;
    await runPrototype(["get", prototypeId, "--out", tempDir, "--json"]);
    expect(process.exitCode).toBe(1);
  });
});
