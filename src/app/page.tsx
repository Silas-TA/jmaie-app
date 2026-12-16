import Link from "next/link";
import clsx from "clsx";
import { ArrowDownLeft, ArrowUpRight, Plus, TrendingUp, Wallet } from "lucide-react";
import { PageHeader, Card, Stat, Bar, MonthNav, Pill } from "@/components/ui";
import { MoneyTabs } from "@/components/NavTabs";
import { CashFlow, Donut } from "@/components/Charts";
import { getCategories, getMonthSummary, getSections, getTransactions, getTrend, isHaircutCategory } from "@/lib/finance";
import { eur, monthLabel, parseYM, shiftMonth } from "@/lib/dates";

export const dynamic = "force-dynamic";



function Change({ now, before, goodWhenUp = true }: { now: number; before: number; goodWhenUp?: boolean }) {
  if (!before) return <span>No data for last month</span>;
  const pct = Math.min(999, ((now - before) / Math.abs(before)) * 100);
  const up = pct >= 0;
  return (
    <span className="flex items-center gap-1.5">
      <Pill tone={up === goodWhenUp ? "good" : "bad"}>{up ? <ArrowUpRight size={12} /> : <ArrowDownLeft size={12} />}{Math.abs(pct).toFixed(1)}%</Pill>
      vs. last month
    </span>
  );
}

const shortDate = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });
const cleanDesc = (d: string) => d.replace(/\s*\[hb:[^\]]+\]/, "");

export default async function MoneyOverview({ searchParams }: { searchParams: { year?: string; month?: string } }) {
  const { year, month } = parseYM(searchParams);
  const prev = shiftMonth(year, month, -1);
  const [s, p, trend, sections, cats, txs] = await Promise.all([
    getMonthSummary(year, month),
    getMonthSummary(prev.year, prev.month),
    getTrend(year, month, 6),
    getSections(),
    getCategories(true),
    getTransactions(year, month),
  ]);

  const haircutIds = new Set(cats.filter(isHaircutCategory).map((c) => c.id));
  const recent = txs.filter((t) => !(t.categoryId && haircutIds.has(t.categoryId)) && !t.description.includes("[hb:")).slice(0, 6);
  const spendSections = sections.filter((x) => !x.income && !x.noBudget);
  const breakdown = spendSections.map((x) => ({ name: x.label, value: s.byType[x.type]?.actual ?? 0, budget: s.byType[x.type]?.budgeted ?? 0, color: x.color }));
  const shownBreakdown = breakdown.filter((b) => b.value > 0 || b.budget > 0);
  const totalSpent = breakdown.reduce((a, b) => a + b.value, 0);
  const net = s.income - s.spent - s.saved;
  const pNet = p.income - p.spent - p.saved;

  return (
    <>
      <PageHeader
        title="Your money, at a glance."
        sub={`Salary, spending and savings for ${monthLabel(year, month)}. Haircuts are kept on their own page.`}
        right={
          <>
            <MonthNav base="/" year={year} month={month} />
            <Link href={`/money?year=${year}&month=${month}`} className="btn-primary"><Plus size={15} /> Add transaction</Link>
          </>
        }
      />
      <MoneyTabs active="/" />

      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Total income" value={eur(s.income)} icon={ArrowDownLeft} tone="good" sub={<Change now={s.income} before={p.income} />} />
        <Stat label="Total spent" value={eur(s.spent)} icon={ArrowUpRight} tone="bad" sub={<Change now={s.spent} before={p.spent} goodWhenUp={false} />} />
        <Stat label="Left over" value={eur(net)} icon={Wallet} tone="accent" highlight sub={<Change now={net} before={pNet} />} />
        <Stat label="Savings rate" value={`${Math.round(s.savingsRate * 100)}%`} icon={TrendingUp} tone="accent" sub={`${eur(s.saved, 0)} moved to savings`} />
      </div>

      <Card title="Cash flow" sub="Income and spending over the last 6 months." className="mb-5">
        <CashFlow data={trend} />
      </Card>

      <div className="mb-5 grid gap-5 lg:grid-cols-2">
        <Card title="Spending breakdown" sub="Where your money went this month.">
          {totalSpent > 0 ? (
            <div className="flex flex-col items-center gap-6 sm:flex-row">
              <Donut data={breakdown} total={eur(totalSpent, 0)} />
              <ul className="w-full flex-1 space-y-3">
                {breakdown.filter((b) => b.value > 0).sort((a, b) => b.value - a.value).map((b) => (
                  <li key={b.name} className="flex items-center gap-3 text-sm">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: b.color }} />
                    <span className="flex-1 truncate">{b.name}</span>
                    <span className="num font-medium">{eur(b.value, 0)}</span>
                    <span className="num w-10 text-right text-xs text-muted">{Math.round((b.value / totalSpent) * 100)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-muted">No spending logged this month yet.</p>
          )}
        </Card>

        <Card
          title="Budget"
          sub={s.budgetedSpend ? `${Math.round((s.spent / s.budgetedSpend) * 100)}% of this month's budget used.` : "No budget set for this month."}
          right={<Link href={`/money/budget?year=${year}&month=${month}`} className="text-[13px] font-medium text-accent">Open</Link>}
        >
          {shownBreakdown.some((b) => b.budget > 0) ? (
            <ul className="space-y-4">
              {shownBreakdown.map((b) => {
                const over = b.budget > 0 && b.value > b.budget;
                return (
                  <li key={b.name}>
                    <div className="mb-1.5 flex items-baseline justify-between text-sm">
                      <span>{b.name}</span>
                      <span className="num text-muted"><span className={over ? "font-medium text-bad" : "text-ink"}>{eur(b.value, 0)}</span> / {eur(b.budget, 0)}</span>
                    </div>
                    <Bar value={b.value} max={b.budget} over={over} />
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-6 text-sm text-muted">
              <Link className="font-medium text-accent" href={`/money/budget?year=${year}&month=${month}`}>Set a budget</Link> to see how each section is doing.
            </p>
          )}
        </Card>
      </div>

      <Card
        title="Recent transactions"
        sub="The latest ins and outs."
        pad={false}
        right={<Link href={`/money?year=${year}&month=${month}&view=list`} className="btn-ghost !px-3 !py-1.5">View all</Link>}
      >
        {recent.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="px-5 py-2.5 font-normal">Transaction</th>
                  <th className="hidden px-5 py-2.5 font-normal sm:table-cell">Category</th>
                  <th className="px-5 py-2.5 font-normal">Date</th>
                  <th className="px-5 py-2.5 text-right font-normal">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {recent.map((t) => (
                  <tr key={t.id}>
                    <td className="px-5 py-3 font-medium">{cleanDesc(t.description)}</td>
                    <td className="hidden px-5 py-3 sm:table-cell">
                      <span className="rounded-md bg-raised px-2 py-0.5 text-xs text-muted">{t.categoryName ?? "Uncategorised"}</span>
                    </td>
                    <td className="num px-5 py-3 text-muted">{shortDate(t.date)}</td>
                    <td className={clsx("num px-5 py-3 text-right font-medium", t.direction === "income" ? "text-good" : "text-ink")}>
                      {t.direction === "income" ? "+" : "−"}{eur(t.amount).replace("−", "")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 pb-8 pt-4 text-center text-sm text-muted">Nothing logged this month yet.</p>
        )}
      </Card>
    </>
  );
}
