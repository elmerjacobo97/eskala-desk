import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrateLegacyConfig } from "../../src/config.js";

describe("migrateLegacyConfig", () => {
  let home: string;
  let legacyDir: string;
  let configDir: string;
  const originalHome = process.env.HOME;

  beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), "eskala-desk-"));
    legacyDir = join(home, ".forge");
    configDir = join(home, ".eskala-desk");
    process.env.HOME = home;
  });

  afterEach(async () => {
    if (originalHome === undefined) {
      delete process.env.HOME;
    } else {
      process.env.HOME = originalHome;
    }
    await rm(home, { recursive: true, force: true });
  });

  it("copies config and session once with 0700/0600 modes and preserves the originals", async () => {
    await mkdir(legacyDir, { mode: 0o755 });
    const configPayload = '{"url":"https://example.supabase.co","anonKey":"key"}\n';
    const sessionPayload = '{"userId":"u1","accessToken":"a","refreshToken":"r"}\n';
    await writeFile(join(legacyDir, "config.json"), configPayload, { mode: 0o644 });
    await writeFile(join(legacyDir, "session.json"), sessionPayload, { mode: 0o644 });
    await writeFile(join(legacyDir, "unrelated.txt"), "keep-only-in-legacy");

    expect(await migrateLegacyConfig()).toBe(true);

    const dirStat = await stat(configDir);
    const configStat = await stat(join(configDir, "config.json"));
    const sessionStat = await stat(join(configDir, "session.json"));

    expect(dirStat.mode & 0o777).toBe(0o700);
    expect(configStat.mode & 0o777).toBe(0o600);
    expect(sessionStat.mode & 0o777).toBe(0o600);
    expect(await readFile(join(configDir, "config.json"), "utf8")).toBe(configPayload);
    expect(await readFile(join(configDir, "session.json"), "utf8")).toBe(sessionPayload);

    // Originals remain untouched and un-deleted
    expect(await readFile(join(legacyDir, "config.json"), "utf8")).toBe(configPayload);
    expect(await readFile(join(legacyDir, "session.json"), "utf8")).toBe(sessionPayload);
    expect(await readFile(join(legacyDir, "unrelated.txt"), "utf8")).toBe("keep-only-in-legacy");

    // Second run is a no-op
    expect(await migrateLegacyConfig()).toBe(false);
  });

  it("copies when only config.json exists in the legacy directory", async () => {
    await mkdir(legacyDir);
    await writeFile(join(legacyDir, "config.json"), '{"url":"https://a.test","anonKey":"k"}\n');

    expect(await migrateLegacyConfig(legacyDir, configDir)).toBe(true);
    expect(await readFile(join(configDir, "config.json"), "utf8")).toBe(
      '{"url":"https://a.test","anonKey":"k"}\n',
    );
    await expect(stat(join(configDir, "session.json"))).rejects.toThrow();
  });

  it("never overwrites settings that already exist", async () => {
    await mkdir(legacyDir);
    await mkdir(configDir);
    await writeFile(join(legacyDir, "session.json"), "old");
    await writeFile(join(configDir, "session.json"), "new");

    expect(await migrateLegacyConfig(legacyDir, configDir)).toBe(false);
    expect(await readFile(join(configDir, "session.json"), "utf8")).toBe("new");
    expect(await readFile(join(legacyDir, "session.json"), "utf8")).toBe("old");
  });

  it("does nothing on a clean machine", async () => {
    expect(await migrateLegacyConfig(legacyDir, configDir)).toBe(false);
    await expect(stat(configDir)).rejects.toThrow();
  });
});
