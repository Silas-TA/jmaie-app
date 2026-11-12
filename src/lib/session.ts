import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { one } from "./db";
import { SESSION_COOKIE, readSession } from "./auth";

export type Features = { icut: boolean; plans: boolean; ai: boolean };
export type User = { id: string; username: string; isOwner: boolean; features: Features };

function parseFeatures(raw: string, isOwner: boolean): Features {
  let f: Partial<Features> = {};
  try { f = JSON.parse(raw || "{}"); } catch {}
  return { icut: f.icut ?? isOwner, plans: f.plans ?? isOwner, ai: f.ai ?? true };
}

/** The signed-in account for this request, or null. */
export const getUser = cache(async (): Promise<User | null> => {
  const id = await readSession(cookies().get(SESSION_COOKIE)?.value);
  if (!id) return null;
  const row = await one<{ id: string; username: string; is_owner: boolean; features: string }>(
    `SELECT id, username, is_owner, features FROM users WHERE id = $1`,
    [id]
  );
  if (!row) return null;
  return { id: row.id, username: row.username, isOwner: row.is_owner, features: parseFeatures(row.features, row.is_owner) };
});

/** The signed-in account; sends you to the login page if there isn't one. */
export async function me(): Promise<User> {
  const u = await getUser();
  if (!u) redirect("/login");
  return u;
}

/** Shortcut for the signed-in account's id. */
export async function uid(): Promise<string> {
  return (await me()).id;
}
