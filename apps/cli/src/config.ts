import { access, chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { DeskConfig } from "@desk/core";

const LEGACY_FILES = ["config.json", "session.json"] as const;

export function getDeskDir(): string {
  return join(homedir(), ".eskala-desk");
}

/** Directory used while the CLI was published as @codigoconelmer/forge-cli. */
export function getLegacyDeskDir(): string {
  return join(homedir(), ".forge");
}

export function getConfigPath(): string {
  return join(getDeskDir(), "config.json");
}

function pathExists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

/**
 * Copies legacy config and session files once on first run so existing users stay signed in.
 * Never modifies or deletes the legacy directory or its files.
 */
export async function migrateLegacyConfig(
  legacyDir = getLegacyDeskDir(),
  configDir = getDeskDir(),
): Promise<boolean> {
  if ((await pathExists(configDir)) || !(await pathExists(legacyDir))) {
    return false;
  }

  await mkdir(configDir, { recursive: true, mode: 0o700 });
  await chmod(configDir, 0o700);

  for (const filename of LEGACY_FILES) {
    const src = join(legacyDir, filename);
    if (!(await pathExists(src))) continue;
    const dest = join(configDir, filename);
    const content = await readFile(src);
    await writeFile(dest, content, { mode: 0o600 });
    await chmod(dest, 0o600);
  }

  return true;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function parseConfig(value: unknown): DeskConfig {
  if (typeof value !== "object" || value === null) {
    throw new Error("Invalid config: expected an object.");
  }

  const record = value as Record<string, unknown>;
  const url = record.url;
  const anonKey = record.anonKey;

  if (!isNonEmptyString(url) || !isNonEmptyString(anonKey)) {
    throw new Error(
      "Invalid config: url and anonKey are required. " + "Run: eskala-desk init --from-web-env",
    );
  }

  return {
    url: url.trim().replace(/\/+$/, ""),
    anonKey: anonKey.trim(),
  };
}

export async function ensureDeskDir(): Promise<string> {
  const dir = getDeskDir();
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await chmod(dir, 0o700);
  return dir;
}

export async function readConfig(): Promise<DeskConfig | null> {
  try {
    const raw = await readFile(getConfigPath(), "utf8");
    return parseConfig(JSON.parse(raw) as unknown);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code: unknown }).code === "ENOENT"
    ) {
      return null;
    }
    throw error;
  }
}

export async function writeConfig(config: DeskConfig): Promise<string> {
  const parsed = parseConfig(config);
  await ensureDeskDir();
  const configPath = getConfigPath();
  await writeFile(configPath, `${JSON.stringify(parsed, null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  await chmod(configPath, 0o600);
  return configPath;
}
