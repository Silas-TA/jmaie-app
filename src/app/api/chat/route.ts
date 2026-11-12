import { streamText } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { getMonthSummary, getBudget, getGoals } from "@/lib/finance";
import { getMeals, getProgram, getTargets, getWeights, rolling } from "@/lib/health";
import { getUser } from "@/lib/session";
import { currentYM, todayISO } from "@/lib/dates";
import { PLAN_LINES, PLAN_TOTAL_INCOME } from "@/lib/plan/budget";
import { TARGETS, GASTRITIS_RULES, RECIPES } from "@/lib/plan/nutrition";
import { PROGRAM, PAIN_RULES } from "@/lib/plan/training";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return new Response("The assistant isn't set up: ANTHROPIC_API_KEY is missing.", { status: 503 });
  }
  const user = await getUser();
  if (!user) return new Response("Not signed in", { status: 401 });
  if (!user.features.ai) return new Response("The assistant isn't available on this account.", { status: 403 });
  const { messages } = await req.json();
  const { year, month } = currentYM();
  const today = todayISO();
  const [summary, budget, goals, meals, weights, targets, program] = await Promise.all([
    getMonthSummary(year, month), getBudget(year, month), getGoals(), getMeals(today), getWeights(60), getTargets(), getProgram(),
  ]);
  const w = rolling(weights).at(-1);

  const eaten = `Eaten today: ${meals.reduce((a, m) => a + m.kcal, 0)} kcal, ${meals.reduce((a, m) => a + m.protein, 0)} g protein (${meals.map((m) => m.name).join(", ") || "nothing logged"}).`;
  const common = `
Today is ${today} (Lithuania). You are the assistant inside ${user.username}'s personal money + health app.
Be concise, practical and friendly. Use euros. You give general guidance only: not licensed financial or medical advice.
Never recommend specific stocks or funds to buy; explain concepts and trade-offs instead.
Only use the data below; it belongs to the signed-in person.

MONEY THIS MONTH: income €${summary.income.toFixed(2)}, spent €${summary.spent.toFixed(2)}, saved €${summary.saved.toFixed(2)}, left €${summary.left.toFixed(2)}.
Budget lines (actual/budget): ${budget.filter((b) => b.budgeted || b.actual).map((b) => `${b.name} ${b.actual.toFixed(0)}/${b.budgeted.toFixed(0)}`).join("; ") || "none yet"}
Goals: ${goals.map((g) => `${g.name} €${g.current}/${g.target}`).join("; ") || "none"}
`;
  // The owner's personal plan details are only added for the owner's account.
  const context = user.features.plans
    ? common + `
Income split: salary €${summary.salary.toFixed(2)}, haircuts €${summary.haircut.toFixed(2)}.
Plan: €${PLAN_TOTAL_INCOME}/month income; ${PLAN_LINES.map((l) => `${l.name} €${l.amount}`).join(", ")}.

HEALTH: male, 24, 176 cm, goal 65→80 kg lean bulk. Latest 7-day avg weight: ${w ? w.avg + " kg" : "unknown"}.
Targets: ${TARGETS.kcal} kcal, ${TARGETS.protein} g protein. ${eaten}
Has gastritis; triggers: spicy, very sweet, fizzy drinks. Rules: ${GASTRITIS_RULES.join(" ")}
Recipes: ${RECIPES.map((r) => `${r.name} (${r.perPortion.kcal} kcal, ${r.perPortion.protein} g P)`).join("; ")}.
Training (Mon/Tue/Thu/Fri): ${PROGRAM.map((d) => `${d.title}: ${d.exercises.map((e) => e.name).join(", ")}`).join(" | ")}.
Pain notes: ${PAIN_RULES.join(" ")}
`
    : common + `
HEALTH: Latest 7-day avg weight: ${w ? w.avg + " kg" : "unknown"}. Goal weight: ${targets.goalKg ? targets.goalKg + " kg" : "not set"}.
Daily targets: ${targets.kcal ? targets.kcal + " kcal" : "no calorie target"}, ${targets.protein ? targets.protein + " g protein" : "no protein target"}. ${eaten}
Training days: ${program.length ? program.map((d) => `${d.title} (weekday ${d.weekday + 1}): ${d.exercises.map((e) => e.name).join(", ")}`).join(" | ") : "none set up yet"}.
You don't know their age, height, health conditions or injuries unless they tell you; ask when it matters.
`;

  const anthropic = createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const result = streamText({
    model: anthropic(process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5"),
    system: context,
    messages: (messages ?? []).slice(-20),
    maxTokens: 1200,
  });
  return result.toDataStreamResponse();
}
