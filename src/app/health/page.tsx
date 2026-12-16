import { HealthTabs } from "@/components/NavTabs";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Flame, Beef, Pill as PillIcon } from "lucide-react";
import { PageHeader, Card, Bar } from "@/components/ui";
import DayFood from "@/components/DayFood";
import WeightForm from "@/components/WeightForm";
import { getCurrentBatch, getMeals, getRecentCustomFoods, getTargets, getWeights } from "@/lib/health";
import { me } from "@/lib/session";
import { addDays, prettyDate, todayISO } from "@/lib/dates";
import { SUPPLEMENTS, SUPPLEMENT_NOTE } from "@/lib/plan/nutrition";

export const dynamic = "force-dynamic";

export default async function HealthToday({ searchParams }: { searchParams: { date?: string } }) {
  const today = todayISO();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(searchParams.date ?? "") ? searchParams.date! : today;
  const plans = (await me()).features.plans;
  const [meals, batch, recent, weights, targets] = await Promise.all([
    getMeals(date), getCurrentBatch(), getRecentCustomFoods(), getWeights(30), getTargets(),
  ]);
  const kcal = meals.reduce((a, m) => a + m.kcal, 0);
  const protein = meals.reduce((a, m) => a + m.protein, 0);
  const todaysWeight = weights.find((w) => w.date === date)?.kg ?? null;
  const lastWeight = weights.at(-1);

  const Goal = ({ label, icon: Icon, value, target, unit, color }: { label: string; icon: typeof Flame; value: number; target: number | null; unit: string; color: string }) => (
    <div className="card p-5">
      <div className="flex items-start justify-between">
        <p className="text-[13px] text-muted">{label}</p>
        <span className="icon-badge !h-8 !w-8 bg-accent-soft text-accent"><Icon size={15} /></span>
      </div>
      <p className="num mt-3 text-[25px] font-semibold tracking-display">
        {value.toLocaleString("en-GB")}
        <span className="text-sm font-normal text-muted"> {target ? `/ ${target.toLocaleString("en-GB")} ` : ""}{unit}</span>
      </p>
      {target ? (
        <>
          <div className="mt-3"><Bar value={value} max={target} color={color} /></div>
          <p className="num mt-2 text-xs text-muted">{value >= target ? "Target reached" : `${(target - value).toLocaleString("en-GB")} ${unit} to go`}</p>
        </>
      ) : (
        <p className="mt-2 text-xs text-muted">Set a daily target in <Link href="/settings" className="text-accent">Settings</Link>.</p>
      )}
    </div>
  );

  return (
    <>
      <PageHeader
        title={date === today ? "Today's food" : prettyDate(date)}
        sub="Hit your calories and protein, and keep track of supplements."
        right={
          <div className="flex items-center gap-0.5 rounded-lg border border-line bg-panel p-1 shadow-soft">
            <Link aria-label="Previous day" href={`/health?date=${addDays(date, -1)}`} className="rounded-md p-1.5 text-muted hover:bg-raised hover:text-ink"><ChevronLeft size={16} /></Link>
            <Link href="/health" className="min-w-[7rem] text-center text-[13px] font-medium">{prettyDate(date)}</Link>
            <Link aria-label="Next day" href={`/health?date=${addDays(date, 1)}`} className="rounded-md p-1.5 text-muted hover:bg-raised hover:text-ink"><ChevronRight size={16} /></Link>
          </div>
        }
      />
      <HealthTabs active="/health" />

      <div className="mb-5 grid gap-4 sm:grid-cols-2">
        <Goal label="Calories" icon={Flame} value={kcal} target={targets.kcal} unit="kcal" color="rgb(var(--accent))" />
        <Goal label="Protein" icon={Beef} value={protein} target={targets.protein} unit="g" color="rgb(164 143 244)" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="min-w-0">
          <DayFood date={date} meals={meals} batch={batch} recent={recent} plans={plans} />
        </div>

        <div className="min-w-0 space-y-5 lg:sticky lg:top-[84px]">
          <Card title="Morning weigh-in" sub={lastWeight ? `Last: ${lastWeight.kg} kg on ${prettyDate(lastWeight.date)}` : "Before breakfast, 3+ times a week."}>
            <WeightForm date={date} current={todaysWeight} />
          </Card>
          {plans && (
            <Card title="Supplements" sub="What your plan recommends.">
              <ul className="space-y-3">
                {SUPPLEMENTS.map((x) => (
                  <li key={x.name} className="flex gap-3">
                    <span className="icon-badge !h-7 !w-7 bg-good-soft text-good"><PillIcon size={13} /></span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{x.name}</p>
                      <p className="text-xs text-muted">{x.dose}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-4 rounded-lg bg-raised p-3 text-xs text-muted">{SUPPLEMENT_NOTE}</p>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
