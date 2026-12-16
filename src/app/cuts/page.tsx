import { redirect } from "next/navigation";
import { CalendarCheck, Clock, Coins, Wallet } from "lucide-react";
import { PageHeader, MonthNav, Stat, Card } from "@/components/ui";
import { CutEntry, CutActivity } from "@/components/Bookings";
import { CashFlow } from "@/components/Charts";
import { getBookings, getBudget, getClientNames, getHaircutTrend, getTransactions, isHaircutCategory } from "@/lib/finance";
import { eur, parseYM, todayISO } from "@/lib/dates";
import { PLAN_INCOME } from "@/lib/plan/budget";
import { me } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function HaircutsPage({ searchParams }: { searchParams: { year?: string; month?: string } }) {
  if (!(await me()).features.icut) redirect("/");
  const { year, month } = parseYM(searchParams);
  const [bookings, clients, budget, txs, trend] = await Promise.all([
    getBookings(year, month), getClientNames(), getBudget(year, month), getTransactions(year, month), getHaircutTrend(year, month, 6),
  ]);
  const paidCuts = bookings.filter((b) => b.paid);
  const unpaid = bookings.filter((b) => !b.paid).reduce((a, b) => a + b.amount, 0);
  const earned = budget.filter((r) => r.type === "income_haircut").reduce((a, r) => a + r.actual, 0);
  const spendIds = new Set(budget.filter((r) => isHaircutCategory(r) && r.type !== "income_haircut").map((r) => r.id));
  const spentList = txs.filter((t) => t.direction === "expense" && t.categoryId && spendIds.has(t.categoryId));
  const spent = spentList.reduce((a, t) => a + t.amount, 0);
  const left = earned - spent;
  const target = PLAN_INCOME.haircuts;

  return (
    <>
      <PageHeader
        title="Haircuts"
        sub="Bookings, what you earn from cutting and what you spend from it. Nothing here shows on your Money page."
        right={<MonthNav base="/cuts" year={year} month={month} />}
      />

      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Earned" value={eur(earned)} icon={Coins} tone="good" sub={`${paidCuts.length} paid cut${paidCuts.length === 1 ? "" : "s"}`} />
        <Stat label="Waiting for payment" value={eur(unpaid)} icon={Clock} tone="accent" sub={`${bookings.length - paidCuts.length} unpaid`} />
        <Stat label="Spent from it" value={eur(spent)} icon={Wallet} tone="bad" sub={`${spentList.length} item${spentList.length === 1 ? "" : "s"}`} />
        <Stat label="Left" value={eur(left)} icon={CalendarCheck} tone="accent" highlight
          sub={left >= target ? `On target (${eur(target, 0)})` : `${eur(target - left, 0)} to the ${eur(target, 0)} goal`} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,380px)_1fr] lg:items-start">
        <div className="min-w-0 space-y-5 lg:sticky lg:top-[84px]">
          <CutEntry clients={clients} today={todayISO()} />
        </div>
        <div className="min-w-0 space-y-5">
          <CutActivity bookings={bookings} expenses={spentList} />
          <Card title="Last 6 months" sub="Haircut earnings and what you spent from them.">
            <CashFlow data={trend} inLabel="Earned" outLabel="Spent" />
          </Card>
        </div>
      </div>
    </>
  );
}
