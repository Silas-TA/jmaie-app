import { MoneyTabs } from "@/components/NavTabs";
import Link from "next/link";
import clsx from "clsx";
import { PageHeader, MonthNav, Stat } from "@/components/ui";
import QuickAdd from "@/components/QuickAdd";
import TxList from "@/components/TxList";
import BudgetActual from "@/components/BudgetActual";
import { getBudget, getCategories, getFrequentCategoryIds, getMonthSummary, getSections, getTransactions, isHaircutCategory, moneyOnly } from "@/lib/finance";
import { addDays, eur, monthRange, parseYM, todayISO } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function MoneyPage({ searchParams }: { searchParams: { year?: string; month?: string; view?: string } }) {
  const { year, month } = parseYM(searchParams);
  const view = searchParams.view === "categories" ? "categories" : "list";
  const [allCats, frequent, allTxs, s, allBudget, sections, everyCat] = await Promise.all([
    getCategories(),
    getFrequentCategoryIds(),
    getTransactions(year, month),
    getMonthSummary(year, month),
    getBudget(year, month),
    getSections(),
    getCategories(true),
  ]);
  // Haircut income and iCut costs belong to the Haircuts page only.
  const haircutIds = new Set(everyCat.filter(isHaircutCategory).map((c) => c.id));
  const cats = moneyOnly(allCats);
  const budget = moneyOnly(allBudget);
  const txs = allTxs.filter((t) => !(t.categoryId && haircutIds.has(t.categoryId)) && !t.description.includes("[hb:"));

  // Date used when filling in the checklist: today if viewing this month,
  // otherwise the last day of a past month / first day of a future one.
  const today = todayISO();
  const [start, end] = monthRange(year, month);
  const entryDate = today >= start && today < end ? today : today >= end ? addDays(end, -1) : start;

  const viewLink = (v: string) => `/money?year=${year}&month=${month}${v === "categories" ? "&view=categories" : ""}`;

  return (
    <>
      <PageHeader title="Transactions" sub="Log your salary, bills and everyday spending." right={<MonthNav base="/money" year={year} month={month} />} />
      <MoneyTabs active="/money" />
      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Income" value={eur(s.income)} />
        <Stat label="Spent" value={eur(s.spent)} />
        <Stat label="Saved" value={eur(s.saved)} />
        <Stat label="Left over" value={eur(s.left)} tone={s.left < 0 ? "bad" : undefined} highlight />
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,420px)_1fr] lg:items-start">
        <div className="min-w-0 lg:sticky lg:top-[84px]">
          <QuickAdd categories={cats} frequent={frequent} today={entryDate} sections={sections} />
        </div>
        <div className="min-w-0">
          <div className="mb-3 flex w-fit rounded-lg border border-line bg-panel p-1 text-[13px] shadow-soft">
            {[["list", `All transactions (${txs.length})`], ["categories", "Budget vs actual"]].map(([k, label]) => (
              <Link key={k} href={viewLink(k)} className={clsx("rounded-lg px-3 py-1.5", view === k ? "bg-accent-soft font-medium text-accent" : "text-muted hover:text-ink")}>
                {label}
              </Link>
            ))}
          </div>
          {view === "categories" ? (
            <BudgetActual rows={budget.filter((r) => !r.isArchived)} year={year} month={month} includeHaircut={s.includeHaircut} sections={sections} />
          ) : (
            <TxList txs={txs} categories={cats} />
          )}
        </div>
      </div>
    </>
  );
}
