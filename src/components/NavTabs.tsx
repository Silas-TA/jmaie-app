import { Tabs, MONEY_TABS, HEALTH_TABS } from "./ui";
import { me } from "@/lib/session";

/** Money tabs: Overview, Transactions, Budget. Haircuts live on their own page. */
export async function MoneyTabs({ active }: { active: string }) {
  return <Tabs items={MONEY_TABS} active={active} />;
}

/** Diet tabs, without the meal plan for accounts that don't have it. */
export async function HealthTabs({ active }: { active: string }) {
  const u = await me();
  return <Tabs items={HEALTH_TABS.filter((t) => t.href !== "/health/meals" || u.features.plans)} active={active} />;
}
