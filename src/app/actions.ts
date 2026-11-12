"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "crypto";
import { q, one, newId, getUserSetting, setUserSetting } from "@/lib/db";
import { me } from "@/lib/session";
import { createSession, cookieOptions, SESSION_COOKIE } from "@/lib/auth";
import { PLAN_LINES, PLAN_INCOME, SECTIONS } from "@/lib/plan/budget";
import { recipeByKey, MAIN_ROTATION } from "@/lib/plan/nutrition";
import { EMERGENCY_FUND_TARGET } from "@/lib/plan/budget";

import { isRedirectError } from "next/dist/client/components/redirect";

/** A problem the person can fix (shown to them as-is). */
class UserError extends Error {}

/**
 * Wraps an action so its message reaches the screen: in production, errors thrown
 * from server actions are replaced with a generic message, so return them instead.
 */
function act<A extends unknown[], R>(fn: (...args: A) => Promise<R>) {
  return async (...args: A): Promise<R | { error: string }> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (isRedirectError(e)) throw e;
      if (e instanceof UserError) return { error: e.message };
      console.error(e);
      return { error: "Something went wrong. Please try again." };
    }
  };
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const money = (v: unknown) => {
  const n = Math.round(Number(String(v).replace(",", ".")) * 100) / 100;
  if (!Number.isFinite(n) || n <= 0 || n > 1_000_000) throw new UserError("Enter an amount above 0");
  return n;
};
const date = (v: unknown) => {
  const s = String(v ?? "");
  if (!ISO.test(s)) throw new UserError("Invalid date");
  return s;
};
const refreshAll = () => revalidatePath("/", "layout");

/** The signed-in account's id, optionally requiring a feature. */
async function account(feature?: "icut" | "plans" | "ai") {
  const u = await me();
  if (feature && !u.features[feature]) throw new UserError("Not available on this account");
  return u.id;
}

/** Makes sure a category belongs to this account (or is empty). */
async function ownCategory(id: string | null | undefined, userId: string): Promise<string | null> {
  if (!id) return null;
  const c = await one<{ id: string }>(`SELECT id FROM categories WHERE id = $1 AND user_id = $2`, [id, userId]);
  if (!c) throw new UserError("Category not found");
  return c.id;
}

// ─── Transactions ────────────────────────────────────────────

export const addTransaction = act(async (input: {
  direction: "income" | "expense"; amount: number | string; date: string; categoryId: string | null; description: string;
}) => {
  const u = await account();
  const amount = money(input.amount);
  const d = date(input.date);
  const direction = input.direction === "income" ? "income" : "expense";
  const categoryId = await ownCategory(input.categoryId, u);
  let desc = String(input.description || "").trim().slice(0, 200);
  if (!desc && categoryId) {
    const c = await one<{ name: string }>(`SELECT name FROM categories WHERE id = $1 AND user_id = $2`, [categoryId, u]);
    desc = c?.name ?? "";
  }
  await q(
    `INSERT INTO transactions (id, user_id, category_id, direction, amount, date, description, source)
     VALUES ($1, $2, $3, $4::"Direction", $5, $6, $7, 'manual')`,
    [newId(), u, categoryId, direction, amount, d, desc || (direction === "income" ? "Income" : "Expense")]
  );
  refreshAll();
});

export const updateTransaction = act(async (id: string, input: {
  direction: "income" | "expense"; amount: number | string; date: string; categoryId: string | null; description: string;
}) => {
  const u = await account();
  await q(
    `UPDATE transactions SET direction = $2::"Direction", amount = $3, date = $4, category_id = $5, description = $6
      WHERE id = $1 AND user_id = $7`,
    [id, input.direction === "income" ? "income" : "expense", money(input.amount), date(input.date),
     await ownCategory(input.categoryId, u), String(input.description || "").trim().slice(0, 200) || "—", u]
  );
  refreshAll();
});

export const deleteTransaction = act(async (id: string) => {
  const u = await account();
  await q(`DELETE FROM transactions WHERE id = $1 AND user_id = $2`, [id, u]);
  refreshAll();
});

// ─── Categories & budget ─────────────────────────────────────

const PALETTE = ["#60A5FA", "#F472B6", "#34D399", "#FBBF24", "#A78BFA", "#22D3EE", "#FB923C", "#F87171"];
const CATEGORY_TYPES = ["income_salary", "income_haircut", "income_other", "fixed", "subscription", "family_giving", "debt", "variable", "savings"];

export const addCategory = act(async (name: string, type: string) => {
  const u = await account();
  const clean = name.trim().slice(0, 60);
  if (!clean) throw new UserError("Name required");
  if (!CATEGORY_TYPES.includes(type)) throw new UserError("Invalid type");
  const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
  await q(`INSERT INTO categories (id, user_id, name, type, color) VALUES ($1, $2, $3, $4::"CategoryType", $5)`, [newId(), u, clean, type, color]);
  refreshAll();
});

export const setCategoryArchived = act(async (id: string, archived: boolean) => {
  const u = await account();
  await q(`UPDATE categories SET is_archived = $2 WHERE id = $1 AND user_id = $3`, [id, archived, u]);
  refreshAll();
});

export const setBudget = act(async (categoryId: string, year: number, month: number, amount: number) => {
  const u = await account();
  const cat = await ownCategory(categoryId, u);
  const a = Math.max(0, Math.round(Number(amount) * 100) / 100);
  await q(
    `INSERT INTO budgets (id, user_id, category_id, year, month, budgeted_amount) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (category_id, year, month) DO UPDATE SET budgeted_amount = EXCLUDED.budgeted_amount`,
    [newId(), u, cat, year, month, a]
  );
  refreshAll();
});

const amountOrZero = (v: unknown) => {
  const n = Math.round(Number(String(v ?? "").replace(",", ".")) * 100) / 100;
  if (!Number.isFinite(n) || n < 0 || n > 1_000_000) throw new UserError("Enter a valid amount");
  return n;
};
function monthBounds(year: number, month: number): [string, string, string] {
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const next = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;
  // Entry date for a summary amount: today if it falls in the month, else the 1st.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vilnius" }).format(new Date());
  return [start, next, today >= start && today < next ? today : start];
}

/**
 * Sets a category's actual for a month (like v0.1). If the new total is higher,
 * the difference is added as one entry so earlier entries are kept; if it's
 * lower, that month's entries are replaced by a single entry for the new total.
 */
export const setCategoryActual = act(async (categoryId: string, year: number, month: number, amount: number | string) => {
  const u = await account();
  const target = amountOrZero(amount);
  const cat = await one<{ name: string; type: string }>(`SELECT name, type::text AS type FROM categories WHERE id = $1 AND user_id = $2`, [categoryId, u]);
  if (!cat) throw new UserError("Category not found");
  if (cat.type === "income_haircut") throw new UserError("Haircut income comes from the iCut page");
  const [start, next, entryDate] = monthBounds(year, month);
  const cur = await one<{ total: string | null }>(
    `SELECT SUM(amount) AS total FROM transactions WHERE user_id = $4 AND category_id = $1 AND date >= $2 AND date < $3`,
    [categoryId, start, next, u]
  );
  const current = Number(cur?.total ?? 0);
  const diff = Math.round((target - current) * 100) / 100;
  if (Math.abs(diff) < 0.005) return;
  const direction = cat.type.startsWith("income") ? "income" : "expense";
  const insert = (amt: number) =>
    q(
      `INSERT INTO transactions (id, user_id, category_id, direction, amount, date, description, source)
       VALUES ($1, $2, $3, $4::"Direction", $5, $6, $7, 'manual')`,
      [newId(), u, categoryId, direction, amt, entryDate, cat.name]
    );
  if (diff > 0) {
    await insert(diff);
  } else {
    await q(`DELETE FROM transactions WHERE user_id = $4 AND category_id = $1 AND date >= $2 AND date < $3`, [categoryId, start, next, u]);
    if (target > 0) await insert(target);
  }
  refreshAll();
});

/** Turns haircut income (and iCut costs) on or off in the main totals. */
export const setIncludeHaircut = act(async (on: boolean) => {
  const u = await account("icut");
  await setUserSetting(u, "include_haircut", on ? "true" : "false");
  refreshAll();
});

/** Renames one of the sections (empty name = back to the default). */
export const renameSection = act(async (sectionType: string, label: string) => {
  const u = await account();
  if (!SECTIONS.some((s) => s.type === sectionType)) throw new UserError("Unknown section");
  let labels: Record<string, string> = {};
  try { labels = JSON.parse((await getUserSetting(u, "section_labels")) || "{}"); } catch {}
  const clean = label.trim().slice(0, 40);
  if (clean) labels[sectionType] = clean;
  else delete labels[sectionType];
  await setUserSetting(u, "section_labels", JSON.stringify(labels));
  refreshAll();
});

/**
 * Moves a row to another section. Moving between income and spending also flips
 * its past entries so totals stay right.
 */
export const moveCategory = act(async (id: string, sectionType: string) => {
  const u = await account();
  const target = SECTIONS.find((s) => s.type === sectionType);
  if (!target) throw new UserError("Unknown section");
  const cat = await one<{ type: string }>(`SELECT type::text AS type FROM categories WHERE id = $1 AND user_id = $2`, [id, u]);
  if (!cat) throw new UserError("Row not found");
  if (cat.type === "income_haircut") throw new UserError("Haircut Business is linked to the iCut page and stays in Income");
  if ((target.types as readonly string[]).includes(cat.type)) return;
  await q(`UPDATE categories SET type = $2::"CategoryType" WHERE id = $1 AND user_id = $3`, [id, target.type, u]);
  if (cat.type.startsWith("income") !== target.income) {
    await q(`UPDATE transactions SET direction = $2::"Direction" WHERE category_id = $1 AND user_id = $3`, [id, target.income ? "income" : "expense", u]);
  }
  refreshAll();
});

export const renameCategory = act(async (id: string, name: string) => {
  const u = await account();
  const clean = name.trim().slice(0, 60);
  if (!clean) throw new UserError("Name can't be empty");
  await q(`UPDATE categories SET name = $2 WHERE id = $1 AND user_id = $3`, [id, clean, u]);
  refreshAll();
});

/** Adds a new row (category) to a section, with optional budget and actual for this month. */
export const addCategoryRow = act(async (input: { name: string; type: string; year: number; month: number; budget?: string; actual?: string }) => {
  const u = await account();
  const name = input.name.trim().slice(0, 60);
  if (!name) throw new UserError("Give the row a name");
  if (!CATEGORY_TYPES.includes(input.type) || input.type === "income_haircut") throw new UserError("Invalid section");
  const budget = amountOrZero(input.budget || 0);
  const actual = amountOrZero(input.actual || 0);
  const existing = await one<{ id: string; is_archived: boolean }>(
    `SELECT id, is_archived FROM categories WHERE user_id = $3 AND lower(name) = lower($1) AND type = $2::"CategoryType" LIMIT 1`,
    [name, input.type, u]
  );
  let id = existing?.id;
  if (existing) {
    if (!existing.is_archived) throw new UserError(`"${name}" already exists in this section`);
    await q(`UPDATE categories SET is_archived = false WHERE id = $1 AND user_id = $2`, [id, u]);
  } else {
    id = newId();
    await q(`INSERT INTO categories (id, user_id, name, type, color) VALUES ($1, $2, $3, $4::"CategoryType", $5)`,
      [id, u, name, input.type, PALETTE[Math.floor(Math.random() * PALETTE.length)]]);
  }
  if (budget > 0) await setBudget(id!, input.year, input.month, budget);
  if (actual > 0) await setCategoryActual(id!, input.year, input.month, actual);
  refreshAll();
});

/**
 * Deletes a row. A category with no transactions at all is removed completely;
 * one with past transactions is hidden (archived) so your history stays correct,
 * and this month's entries and budget for it are removed.
 */
export const deleteCategoryRow = act(async (id: string, year: number, month: number) => {
  const u = await account();
  if (!(await ownCategory(id, u))) return;
  const [start, next] = monthBounds(year, month);
  await q(`DELETE FROM transactions WHERE user_id = $4 AND category_id = $1 AND date >= $2 AND date < $3 AND description NOT LIKE '%[hb:%'`, [id, start, next, u]);
  await q(`DELETE FROM budgets WHERE user_id = $4 AND category_id = $1 AND (year > $2 OR (year = $2 AND month >= $3))`, [id, year, month, u]);
  const left = await one<{ n: string }>(`SELECT COUNT(*) AS n FROM transactions WHERE category_id = $1 AND user_id = $2`, [id, u]);
  const goals = await one<{ n: string }>(`SELECT COUNT(*) AS n FROM goals WHERE linked_category_id = $1 AND user_id = $2`, [id, u]);
  if (Number(left?.n) === 0 && Number(goals?.n) === 0) {
    await q(`DELETE FROM budgets WHERE category_id = $1 AND user_id = $2`, [id, u]);
    await q(`DELETE FROM categories WHERE id = $1 AND user_id = $2`, [id, u]);
  } else {
    await q(`UPDATE categories SET is_archived = true WHERE id = $1 AND user_id = $2`, [id, u]);
  }
  refreshAll();
});

/** Copies the suggested plan into a month, creating any missing categories. */
export const applySuggestedPlan = act(async (year: number, month: number) => {
  const u = await account("plans");
  const cats = await q<{ id: string; name: string; is_archived: boolean }>(`SELECT id, name, is_archived FROM categories WHERE user_id = $1`, [u]);
  for (const line of PLAN_LINES) {
    let cat = cats.find((c) => c.name.toLowerCase() === line.name.toLowerCase());
    if (!cat) {
      const id = newId();
      await q(`INSERT INTO categories (id, user_id, name, type, color) VALUES ($1, $2, $3, $4::"CategoryType", $5)`,
        [id, u, line.name, line.type, PALETTE[cats.length % PALETTE.length]]);
      cat = { id, name: line.name, is_archived: false };
      cats.push(cat);
    } else if (cat.is_archived) {
      await q(`UPDATE categories SET is_archived = false WHERE id = $1 AND user_id = $2`, [cat.id, u]);
    }
    // Savings has no budget (only an actual): it's whatever you put aside.
    if (line.type === "savings") {
      await q(`UPDATE categories SET type = 'savings' WHERE id = $1 AND user_id = $2`, [cat.id, u]);
      await q(`DELETE FROM budgets WHERE category_id = $1 AND year = $2 AND month = $3 AND user_id = $4`, [cat.id, year, month, u]);
      continue;
    }
    await q(
      `INSERT INTO budgets (id, user_id, category_id, year, month, budgeted_amount, notes) VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (category_id, year, month) DO UPDATE SET budgeted_amount = EXCLUDED.budgeted_amount, notes = EXCLUDED.notes`,
      [newId(), u, cat.id, year, month, line.amount, line.note ?? null]
    );
  }
  // Income targets
  for (const [type, amount] of [["income_salary", PLAN_INCOME.salary], ["income_haircut", PLAN_INCOME.haircuts]] as const) {
    const c = await one<{ id: string }>(
      `SELECT id FROM categories WHERE user_id = $2 AND type = $1::"CategoryType" AND is_archived = false ORDER BY name LIMIT 1`, [type, u]);
    if (c) {
      await q(
        `INSERT INTO budgets (id, user_id, category_id, year, month, budgeted_amount) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (category_id, year, month) DO UPDATE SET budgeted_amount = EXCLUDED.budgeted_amount`,
        [newId(), u, c.id, year, month, amount]
      );
    }
  }
  refreshAll();
});

/** Copies all budget amounts from the previous month. */
export const copyPreviousBudget = act(async (year: number, month: number) => {
  const u = await account();
  const py = month === 1 ? year - 1 : year;
  const pm = month === 1 ? 12 : month - 1;
  await q(
    `INSERT INTO budgets (id, user_id, category_id, year, month, budgeted_amount, notes)
     SELECT 'c' || md5(random()::text || category_id), user_id, category_id, $3, $4, budgeted_amount, notes
       FROM budgets WHERE user_id = $5 AND year = $1 AND month = $2
     ON CONFLICT (category_id, year, month) DO UPDATE SET budgeted_amount = EXCLUDED.budgeted_amount`,
    [py, pm, year, month, u]
  );
  refreshAll();
});

// ─── Haircuts (iCut accounts only) ───────────────────────────

async function haircutCategoryId(u: string): Promise<string | null> {
  const c = await one<{ id: string }>(
    `SELECT id FROM categories WHERE user_id = $1 AND type = 'income_haircut' AND is_archived = false ORDER BY name LIMIT 1`, [u]);
  return c?.id ?? null;
}

const bookingTag = (id: string) => `[hb:${id}]`;

async function syncBookingIncome(bookingId: string, u: string) {
  const b = await one<{ date: Date; amount: string; paid: boolean; client: string | null }>(
    `SELECT b.date, b.amount, b.paid, c.name AS client FROM haircut_bookings b LEFT JOIN haircut_clients c ON c.id = b.client_id
      WHERE b.id = $1 AND b.user_id = $2`,
    [bookingId, u]
  );
  await q(`DELETE FROM transactions WHERE user_id = $2 AND description LIKE $1`, [`%${bookingTag(bookingId)}`, u]);
  if (b?.paid) {
    await q(
      `INSERT INTO transactions (id, user_id, category_id, direction, amount, date, description, source)
       VALUES ($1, $2, $3, 'income', $4, $5, $6, 'manual')`,
      [newId(), u, await haircutCategoryId(u), b.amount, b.date, `iCut: ${b.client ?? "client"} ${bookingTag(bookingId)}`]
    );
  }
}

export const addBooking = act(async (input: { client: string; amount: number | string; date: string; paid: boolean; notes?: string }) => {
  const u = await account("icut");
  const name = input.client.trim().slice(0, 80);
  let clientId: string | null = null;
  if (name) {
    const existing = await one<{ id: string }>(`SELECT id FROM haircut_clients WHERE user_id = $2 AND lower(name) = lower($1) LIMIT 1`, [name, u]);
    clientId = existing?.id ?? newId();
    if (!existing) await q(`INSERT INTO haircut_clients (id, user_id, name, first_booking_date) VALUES ($1, $2, $3, $4)`, [clientId, u, name, date(input.date)]);
  }
  const id = newId();
  await q(
    `INSERT INTO haircut_bookings (id, user_id, client_id, date, amount, paid, notes) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, u, clientId, date(input.date), money(input.amount), !!input.paid, input.notes?.trim() || null]
  );
  await syncBookingIncome(id, u);
  refreshAll();
});

export const setBookingPaid = act(async (id: string, paid: boolean) => {
  const u = await account("icut");
  await q(`UPDATE haircut_bookings SET paid = $2 WHERE id = $1 AND user_id = $3`, [id, paid, u]);
  await syncBookingIncome(id, u);
  refreshAll();
});

export const deleteBooking = act(async (id: string) => {
  const u = await account("icut");
  await q(`DELETE FROM transactions WHERE user_id = $2 AND description LIKE $1`, [`%${bookingTag(id)}`, u]);
  await q(`DELETE FROM haircut_bookings WHERE id = $1 AND user_id = $2`, [id, u]);
  refreshAll();
});

/** Logs an iCut business expense (supplies, tools…) under the business expense category. */
export const addBusinessExpense = act(async (input: { amount: number | string; date: string; description: string }) => {
  const u = await account("icut");
  let cat = await one<{ id: string }>(
    `SELECT id FROM categories WHERE user_id = $1 AND name ILIKE '%haircut business%' AND type <> 'income_haircut' ORDER BY is_archived, name LIMIT 1`, [u]
  );
  if (!cat) {
    const id = newId();
    await q(`INSERT INTO categories (id, user_id, name, type, color) VALUES ($1, $2, 'Haircut Business Expenses', 'variable', '#C084FC')`, [id, u]);
    cat = { id };
  }
  await q(
    `INSERT INTO transactions (id, user_id, category_id, direction, amount, date, description, source, is_business_expense)
     VALUES ($1, $2, $3, 'expense', $4, $5, $6, 'manual', true)`,
    [newId(), u, cat.id, money(input.amount), date(input.date), String(input.description || "").trim().slice(0, 200) || "iCut supplies"]
  );
  refreshAll();
});

// ─── Goals ───────────────────────────────────────────────────

export const createStarterGoals = act(async () => {
  const u = await account("plans");
  const existing = await q<{ name: string }>(`SELECT name FROM goals WHERE user_id = $1`, [u]);
  const names = existing.map((g) => g.name.toLowerCase());
  if (!names.some((n) => n.includes("emergency"))) {
    await q(`INSERT INTO goals (id, user_id, name, type, target_amount, current_amount) VALUES ($1, $2, 'Emergency fund', 'savings', $3, 0)`, [newId(), u, EMERGENCY_FUND_TARGET]);
  }
  if (!names.some((n) => n.includes("invest"))) {
    await q(`INSERT INTO goals (id, user_id, name, type, target_amount, current_amount) VALUES ($1, $2, 'Investing (first year)', 'savings', 1800, 0)`, [newId(), u]);
  }
  refreshAll();
});

export const updateGoalAmount = act(async (id: string, current: number) => {
  const u = await account();
  await q(`UPDATE goals SET current_amount = $2 WHERE id = $1 AND user_id = $3`, [id, Math.max(0, Number(current) || 0), u]);
  refreshAll();
});

export const addGoal = act(async (name: string, target: number) => {
  const u = await account();
  if (!name.trim()) throw new UserError("Name required");
  await q(`INSERT INTO goals (id, user_id, name, type, target_amount, current_amount) VALUES ($1, $2, $3, 'savings', $4, 0)`,
    [newId(), u, name.trim().slice(0, 80), money(target)]);
  refreshAll();
});

export const deleteGoal = act(async (id: string) => {
  const u = await account();
  await q(`DELETE FROM goals WHERE id = $1 AND user_id = $2`, [id, u]);
  refreshAll();
});

// ─── Meals ───────────────────────────────────────────────────

export const logRecipe = act(async (day: string, slot: string, recipeKey: string) => {
  const u = await account("plans");
  const r = recipeByKey(recipeKey);
  if (!r) throw new UserError("Unknown recipe");
  const m = r.perPortion;
  await q(
    `INSERT INTO meal_logs (id, user_id, date, slot, recipe_key, name, kcal, protein, carbs, fat) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [newId(), u, date(day), slot, r.key, r.name, m.kcal, m.protein, m.carbs, m.fat]
  );
  refreshAll();
});

export const logCustomFood = act(async (day: string, slot: string, input: { name: string; kcal: number; protein: number; carbs?: number; fat?: number }) => {
  const u = await account();
  const name = input.name.trim().slice(0, 80);
  if (!name) throw new UserError("Name required");
  const n = (v: unknown) => Math.max(0, Math.min(5000, Math.round(Number(v) || 0)));
  await q(
    `INSERT INTO meal_logs (id, user_id, date, slot, recipe_key, name, kcal, protein, carbs, fat) VALUES ($1,$2,$3,$4,NULL,$5,$6,$7,$8,$9)`,
    [newId(), u, date(day), slot, name, n(input.kcal), n(input.protein), n(input.carbs), n(input.fat)]
  );
  refreshAll();
});

export const deleteMeal = act(async (id: string) => {
  const u = await account();
  await q(`DELETE FROM meal_logs WHERE id = $1 AND user_id = $2`, [id, u]);
  refreshAll();
});

export const setCurrentBatch = act(async (key: string) => {
  const u = await account("plans");
  if (!MAIN_ROTATION.includes(key)) throw new UserError("Unknown recipe");
  await setUserSetting(u, "current_batch", key);
  refreshAll();
});

export const logWeight = act(async (day: string, kg: number | string) => {
  const u = await account();
  const w = Math.round(Number(String(kg).replace(",", ".")) * 100) / 100;
  if (!(w > 30 && w < 250)) throw new UserError("Enter your weight in kg");
  await q(
    `INSERT INTO body_weights (id, user_id, date, weight_kg) VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id, date) DO UPDATE SET weight_kg = EXCLUDED.weight_kg`,
    [newId(), u, date(day), w]
  );
  refreshAll();
});

export const deleteWeight = act(async (day: string) => {
  const u = await account();
  await q(`DELETE FROM body_weights WHERE date = $1 AND user_id = $2`, [date(day), u]);
  refreshAll();
});

/** Daily targets and goal weight (accounts without the built-in plan). */
export const saveTargets = act(async (input: { kcal: string; protein: string; goalKg: string }) => {
  const u = await account();
  const clean = (v: string, max: number) => {
    const n = Math.round(Number(String(v).replace(",", ".")) * 10) / 10;
    if (!v.trim()) return "";
    if (!(n > 0 && n <= max)) throw new UserError("Check the numbers");
    return String(n);
  };
  await setUserSetting(u, "kcal_target", clean(input.kcal, 10000));
  await setUserSetting(u, "protein_target", clean(input.protein, 1000));
  await setUserSetting(u, "goal_kg", clean(input.goalKg, 300));
  refreshAll();
});

// ─── Workouts ────────────────────────────────────────────────

export const saveSet = act(async (input: {
  date: string; dayKey: string; exerciseKey: string; setIndex: number; weightKg: number | null; reps: number | null; done: boolean;
}) => {
  const u = await account();
  const w = input.weightKg === null || input.weightKg === undefined || Number.isNaN(Number(input.weightKg)) ? null : Math.max(0, Math.min(1000, Number(input.weightKg)));
  const r = input.reps === null || input.reps === undefined || Number.isNaN(Number(input.reps)) ? null : Math.max(0, Math.min(200, Math.round(Number(input.reps))));
  await q(
    `INSERT INTO workout_sets (id, user_id, date, day_key, exercise_key, set_index, weight_kg, reps, done, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, CURRENT_TIMESTAMP)
     ON CONFLICT (user_id, date, exercise_key, set_index)
     DO UPDATE SET weight_kg = EXCLUDED.weight_kg, reps = EXCLUDED.reps, done = EXCLUDED.done, day_key = EXCLUDED.day_key, updated_at = CURRENT_TIMESTAMP`,
    [newId(), u, date(input.date), input.dayKey, input.exerciseKey, input.setIndex, w, r, !!input.done]
  );
  revalidatePath("/health/gym");
  revalidatePath("/");
});

type ProgramDay = { key?: string; title: string; weekday: number; exercises: { key?: string; name: string; sets: number; reps: string }[] };

/** Saves your own training days (accounts without the built-in program). */
export const saveProgram = act(async (days: ProgramDay[]) => {
  const u = await account();
  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) || "x";
  const clean = (Array.isArray(days) ? days : []).slice(0, 7).map((d) => {
    const title = String(d.title || "").trim().slice(0, 40) || "Workout";
    return {
      key: d.key || `${slug(title)}_${randomBytes(3).toString("hex")}`,
      weekday: Math.max(0, Math.min(6, Math.round(Number(d.weekday) || 0))),
      title,
      focus: "",
      warmup: [],
      exercises: (d.exercises || []).slice(0, 15).filter((e) => String(e.name || "").trim()).map((e) => ({
        key: e.key || `${slug(e.name)}_${randomBytes(3).toString("hex")}`,
        name: String(e.name).trim().slice(0, 60),
        sets: Math.max(1, Math.min(10, Math.round(Number(e.sets) || 3))),
        reps: String(e.reps || "8–12").trim().slice(0, 12),
        rest: "",
        cue: "",
      })),
    };
  });
  await setUserSetting(u, "program", JSON.stringify(clean));
  refreshAll();
});

// ─── Accounts ────────────────────────────────────────────────

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
const INVITE_DAYS = 7;

async function ownerOnly() {
  const u = await me();
  if (!u.isOwner) throw new UserError("Only the owner can manage accounts");
  return u;
}

async function newInvite(userId: string): Promise<string> {
  const token = randomBytes(24).toString("base64url");
  await q(`UPDATE users SET invite_hash = $2, invite_expires = now() + ($3 || ' days')::interval WHERE id = $1`, [userId, hashToken(token), String(INVITE_DAYS)]);
  return `/invite/${token}`;
}

/** Creates an account without iCut or your plans, and returns a one-time link to set its password. */
export const createAccount = act(async (username: string) => {
  await ownerOnly();
  const name = username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(name)) throw new UserError("Use 3–30 letters, numbers, dots, dashes or underscores");
  const taken = await one(`SELECT 1 FROM users WHERE lower(username) = $1`, [name]);
  if (taken) throw new UserError("That username is taken");
  const id = "u_" + randomBytes(8).toString("hex");
  await q(`INSERT INTO users (id, username, is_owner, features) VALUES ($1, $2, false, $3)`,
    [id, name, JSON.stringify({ icut: false, plans: false, ai: true })]);
  const link = await newInvite(id);
  revalidatePath("/settings");
  return { link };
});

/** New one-time link (also works as a password reset). */
export const resetInvite = act(async (userId: string) => {
  await ownerOnly();
  const target = await one<{ is_owner: boolean }>(`SELECT is_owner FROM users WHERE id = $1`, [userId]);
  if (!target || target.is_owner) throw new UserError("Account not found");
  await q(`UPDATE users SET password_hash = NULL WHERE id = $1`, [userId]);
  const link = await newInvite(userId);
  revalidatePath("/settings");
  return { link };
});

/** Permanently deletes an account and everything in it. */
export const deleteAccount = act(async (userId: string) => {
  await ownerOnly();
  const target = await one<{ is_owner: boolean }>(`SELECT is_owner FROM users WHERE id = $1`, [userId]);
  if (!target || target.is_owner) throw new UserError("Account not found");
  for (const t of ["transactions", "budgets", "goals", "haircut_bookings", "haircut_clients", "meal_logs", "body_weights", "workout_sets", "ai_conversations", "csv_imports", "monthly_savings", "categories"]) {
    // Some older tables may not exist on every database.
    const exists = await one<{ t: string | null }>(`SELECT to_regclass($1)::text AS t`, [t]);
    if (exists?.t) await q(`DELETE FROM ${t} WHERE user_id = $1`, [userId]);
  }
  await q(`DELETE FROM app_settings WHERE key LIKE $1`, [`${userId}:%`]);
  await q(`DELETE FROM users WHERE id = $1`, [userId]);
  revalidatePath("/settings");
});

/** Sets the password from an invite link, then signs in. */
export const acceptInvite = act(async (token: string, password: string) => {
  if (password.length < 8) throw new UserError("Use at least 8 characters");
  const user = await one<{ id: string }>(
    `SELECT id FROM users WHERE invite_hash = $1 AND invite_expires > now() AND NOT is_owner`, [hashToken(token)]);
  if (!user) throw new UserError("This link has expired or was already used. Ask for a new one.");
  await q(`UPDATE users SET password_hash = $2, invite_hash = NULL, invite_expires = NULL WHERE id = $1`, [user.id, await bcrypt.hash(password, 10)]);
  cookies().set(SESSION_COOKIE, await createSession(user.id), cookieOptions);
  redirect("/");
});

export const changePassword = act(async (current: string, next: string) => {
  const u = await me();
  if (next.length < 8) throw new UserError("Use at least 8 characters");
  const row = await one<{ password_hash: string | null }>(`SELECT password_hash FROM users WHERE id = $1`, [u.id]);
  let ok = false;
  if (row?.password_hash) ok = await bcrypt.compare(current, row.password_hash);
  else if (u.isOwner) {
    const hash = process.env.APP_PASSWORD_HASH;
    const plain = process.env.APP_PASSWORD;
    ok = hash ? await bcrypt.compare(current, hash) : !!plain && current === plain;
  }
  if (!ok) throw new UserError("Current password is wrong");
  await q(`UPDATE users SET password_hash = $2 WHERE id = $1`, [u.id, await bcrypt.hash(next, 10)]);
});
