import type { SupabaseClient } from "@supabase/supabase-js";
import {
  createDevBoardService,
  createDeskClient,
  createNotesService,
  createPostsService,
  createProjectsService,
  createPrototypesService,
  createResourcesService,
  createWorkLogsService,
} from "@desk/core";
import type { DeskConfig, DeskSession } from "@desk/core";
import { readConfig } from "./config.js";
import { readSession, writeSession } from "./session.js";

function asRecord(value: unknown, context: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null) {
    throw new Error(`${context} returned an invalid response.`);
  }
  return value as Record<string, unknown>;
}

function requiredString(record: Record<string, unknown>, key: string, context: string): string {
  const value = record[key];
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`${context} response is missing ${key}.`);
  }
  return value;
}

function parseAuthSession(
  value: unknown,
  context: string,
  fallbackRefreshToken?: string,
): DeskSession {
  const record = asRecord(value, context);
  const user = asRecord(record.user, context);
  const session = asRecord(record.session, context);
  return {
    userId: requiredString(user, "id", context),
    accessToken: requiredString(session, "access_token", context),
    refreshToken:
      typeof session.refresh_token === "string" && session.refresh_token.length > 0
        ? session.refresh_token
        : (fallbackRefreshToken ?? requiredString(session, "refresh_token", context)),
  };
}

export async function requireConfig(): Promise<DeskConfig> {
  const config = await readConfig();
  if (!config) {
    throw new Error("No config found. Run: eskala-desk init --from-web-env  (or eskala-desk init)");
  }
  return config;
}

export async function requireSession(): Promise<DeskSession> {
  const session = await readSession();
  if (!session) throw new Error("Not logged in. Run: eskala-desk login");
  return session;
}

export function createClient(config: DeskConfig, accessToken?: string): SupabaseClient {
  return createDeskClient(config, accessToken);
}

export async function createAuthedClient(): Promise<{
  config: DeskConfig;
  session: DeskSession;
  client: SupabaseClient;
}> {
  const config = await requireConfig();
  const currentSession = await requireSession();
  const refreshClient = createClient(config);
  const { data, error } = await refreshClient.auth.refreshSession({
    refresh_token: currentSession.refreshToken,
  });
  if (error) throw new Error(error.message);

  const session = parseAuthSession(data as unknown, "Session refresh", currentSession.refreshToken);
  await writeSession(session);
  return { config, session, client: createClient(config, session.accessToken) };
}

export async function createAuthedResourcesService() {
  const { client } = await createAuthedClient();
  return createResourcesService({ client });
}

export async function createAuthedNotesService() {
  const { client } = await createAuthedClient();
  return createNotesService({ client });
}

export async function createAuthedWorkLogsService() {
  const { client } = await createAuthedClient();
  return createWorkLogsService({ client });
}

export async function createAuthedPostsService() {
  const { client } = await createAuthedClient();
  return createPostsService({ client });
}

export async function createAuthedDevBoardService() {
  const { client } = await createAuthedClient();
  return createDevBoardService({ client });
}

export async function createAuthedProjectsService() {
  const { client } = await createAuthedClient();
  return createProjectsService({ client });
}

export async function createAuthedPrototypesService() {
  const { client } = await createAuthedClient();
  return createPrototypesService({ client });
}

export async function createEmailPasswordSession(params: {
  config: DeskConfig;
  email: string;
  password: string;
}): Promise<DeskSession> {
  const client = createClient(params.config);
  const { data, error } = await client.auth.signInWithPassword({
    email: params.email,
    password: params.password,
  });
  if (error) throw new Error(error.message);
  return parseAuthSession(data as unknown, "Login");
}
