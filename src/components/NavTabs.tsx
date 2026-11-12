import { Tabs, MONEY_TABS, HEALTH_TABS } from "./ui";
import { me } from "@/lib/session";

/** Money tabs, without iCut for accounts that don't have it. */
export async function MoneyTabs({ active }: { active: string }) {
  const u = await me();
  return <Tabs items={MONEY_TABS.filter((t) => t.href !== "/cuts" || u.features.icut)} active={active} />;
}

/** Health tabs, without the meal plan for accounts that don't have it. */
export async function HealthTabs({ active }: { active: string }) {
  const u = await me();
  return <Tabs items={HEALTH_TABS.filter((t) => t.href !== "/health/meals" || u.features.plans)} active={active} />;
}
