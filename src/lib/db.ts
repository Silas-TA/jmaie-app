import { Pool, type QueryResultRow } from "pg";
import { randomBytes } from "crypto";

// One pool per server instance (re-used across hot reloads in dev).
const g = globalThis as unknown as { __pfPool?: Pool; __pfSchema?: Promise<void> };

function pool(): Pool {
  if (!g.__pfPool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    const local = /localhost|127\.0\.0\.1|host=\/tmp/.test(url);
    // Remove sslmode/sslaccept from the URL so the ssl option below is the one that applies.
    let connectionString = url;
    try {
      const u = new URL(url);
      ["sslmode", "sslaccept", "sslcert", "sslrootcert"].forEach((k) => u.searchParams.delete(k));
      connectionString = u.toString();
    } catch {}
    g.__pfPool = new Pool({
      connectionString,
      max: 3,
      ssl: local ? undefined : { rejectUnauthorized: false },
    });
  }
  return g.__pfPool;
}

export async function q<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  await ensureSchema();
  const res = await pool().query<T>(text, params);
  return res.rows;
}

export async function one<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}

/** cuid-like id so new rows look like the ones Prisma created. */
export function newId(): string {
  return "c" + Date.now().toString(36) + randomBytes(8).toString("hex");
}

/**
 * Creates the v0.2 health tables if they are missing. Additive only: it never
 * alters or drops the existing finance tables.
 */
export function ensureSchema(): Promise<void> {
  if (!g.__pfSchema) {
    g.__pfSchema = pool()
      .query(
        `
      CREATE TABLE IF NOT EXISTS meal_logs (
        id text PRIMARY KEY,
        date date NOT NULL,
        slot text NOT NULL,
        recipe_key text,
        name text NOT NULL,
        kcal int NOT NULL,
        protein int NOT NULL,
        carbs int NOT NULL DEFAULT 0,
        fat int NOT NULL DEFAULT 0,
        created_at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS meal_logs_date_idx ON meal_logs(date);

      CREATE TABLE IF NOT EXISTS body_weights (
        id text PRIMARY KEY,
        date date NOT NULL UNIQUE,
        weight_kg numeric(5,2) NOT NULL,
        created_at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS workout_sets (
        id text PRIMARY KEY,
        date date NOT NULL,
        day_key text NOT NULL,
        exercise_key text NOT NULL,
        set_index int NOT NULL,
        weight_kg numeric(6,2),
        reps int,
        done boolean NOT NULL DEFAULT false,
        updated_at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (date, exercise_key, set_index)
      );
      CREATE INDEX IF NOT EXISTS workout_sets_ex_idx ON workout_sets(exercise_key, date);

      CREATE TABLE IF NOT EXISTS app_settings (
        key text PRIMARY KEY,
        value text NOT NULL
      );
    `
      )
      // A "savings" category type for the Savings section (added once; additive only).
      .then(() => pool().query(`ALTER TYPE "CategoryType" ADD VALUE IF NOT EXISTS 'savings'`))
      // One-time: move existing savings rows (e.g. "Savings") into the new section.
      .then(() =>
        pool().query(`
          WITH done AS (SELECT 1 FROM app_settings WHERE key = 'migrated_savings')
          UPDATE categories SET type = 'savings'
           WHERE type = 'fixed' AND name ~* 'saving' AND NOT EXISTS (SELECT 1 FROM done);
          INSERT INTO app_settings (key, value) VALUES ('migrated_savings', 'true') ON CONFLICT (key) DO NOTHING;
        `)
      )
      // Accounts. Existing data belongs to the owner ("owner"); every table gets a
      // user_id once, and new rows must always say whose they are (no default).
      .then(() =>
        pool().query(`
          CREATE TABLE IF NOT EXISTS users (
            id text PRIMARY KEY,
            username text NOT NULL,
            password_hash text,
            is_owner boolean NOT NULL DEFAULT false,
            features text NOT NULL DEFAULT '{}',
            invite_hash text,
            invite_expires timestamptz,
            created_at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
          CREATE UNIQUE INDEX IF NOT EXISTS users_username_key ON users (lower(username));
          INSERT INTO users (id, username, is_owner, features)
          VALUES ('owner', 'silas', true, '{"icut":true,"plans":true,"ai":true}')
          ON CONFLICT (id) DO NOTHING;

          DO $$
          DECLARE t text;
          BEGIN
            IF NOT EXISTS (SELECT 1 FROM app_settings WHERE key = 'migrated_users') THEN
              FOREACH t IN ARRAY ARRAY['categories','budgets','transactions','haircut_clients','haircut_bookings','goals',
                                       'ai_conversations','csv_imports','monthly_savings','meal_logs','body_weights','workout_sets'] LOOP
                IF to_regclass(t) IS NOT NULL THEN
                  EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS user_id text NOT NULL DEFAULT %L', t, 'owner');
                  EXECUTE format('ALTER TABLE %I ALTER COLUMN user_id DROP DEFAULT', t);
                  EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I (user_id)', t || '_user_idx', t);
                END IF;
              END LOOP;
              ALTER TABLE body_weights DROP CONSTRAINT IF EXISTS body_weights_date_key;
              CREATE UNIQUE INDEX IF NOT EXISTS body_weights_user_date_key ON body_weights (user_id, date);
              ALTER TABLE workout_sets DROP CONSTRAINT IF EXISTS workout_sets_date_exercise_key_set_index_key;
              CREATE UNIQUE INDEX IF NOT EXISTS workout_sets_user_key ON workout_sets (user_id, date, exercise_key, set_index);
              UPDATE app_settings SET key = 'owner:' || key WHERE key IN ('current_batch', 'include_haircut', 'section_labels');
              INSERT INTO app_settings (key, value) VALUES ('migrated_users', 'true') ON CONFLICT (key) DO NOTHING;
            END IF;
          END $$;
        `)
      )
      .then(() => undefined)
      .catch((e) => {
        g.__pfSchema = undefined;
        throw e;
      });
  }
  return g.__pfSchema;
}

/** Per-account settings (stored as "<userId>:<key>"). */
export async function getUserSetting(userId: string, key: string): Promise<string | null> {
  return getSetting(`${userId}:${key}`);
}

export async function setUserSetting(userId: string, key: string, value: string): Promise<void> {
  return setSetting(`${userId}:${key}`, value);
}

export async function getSetting(key: string): Promise<string | null> {
  const row = await one<{ value: string }>(`SELECT value FROM app_settings WHERE key = $1`, [key]);
  return row?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await q(
    `INSERT INTO app_settings (key, value) VALUES ($1, $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [key, value]
  );
}
