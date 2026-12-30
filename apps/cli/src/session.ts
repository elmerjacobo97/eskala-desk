import { chmod, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ensureDeskDir, getDeskDir } from "./config.js";
import type { DeskSession } from "@desk/core";

export function getSessionPath(): string {
  return join(getDeskDir(), "session.json");
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function parseSession(value: unknown): DeskSession {
  if (typeof value !== "object" || value === null) {
    throw new Error("Invalid session: expected an object.");
  }

  const record = value as Record<string, unknown>;
  const userId = record.userId;
  const accessToken = record.accessToken;
  const refreshToken = record.refreshToken;

  if (
    !isNonEmptyString(userId) ||
    !isNonEmptyString(accessToken) ||
    !isNonEmptyString(refreshToken)
  ) {
    throw new Error("Invalid session: userId, accessToken, and refreshToken are required.");
  }

  return {
    userId: userId.trim(),
    accessToken: accessToken.trim(),
    refreshToken: refreshToken.trim(),
  };
}

export async function readSession(): Promise<DeskSession | null> {
  try {
    const raw = await readFile(getSessionPath(), "utf8");
    return parseSession(JSON.parse(raw) as unknown);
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

export async function writeSession(session: DeskSession): Promise<string> {
  const parsed = parseSession(session);
  await ensureDeskDir();
  const sessionPath = getSessionPath();
  await writeFile(sessionPath, `${JSON.stringify(parsed, null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  await chmod(sessionPath, 0o600);
  return sessionPath;
}

export async function clearSession(): Promise<void> {
  try {
    await unlink(getSessionPath());
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code: unknown }).code === "ENOENT"
    ) {
      return;
    }
    throw error;
  }
}
