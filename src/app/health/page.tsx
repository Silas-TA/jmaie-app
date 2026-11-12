import { HealthTabs } from "@/components/NavTabs";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Dumbbell } from "lucide-react";
import { PageHeader, Card, Bar } from "@/components/ui";
import DayFood from "@/components/DayFood";
import WeightForm from "@/components/WeightForm";
import { getCurrentBatch, getMeals, getProgram, getRecentCustomFoods, getTargets, getWeights } from "@/lib/health";
import { me } from "@/lib/session";
import { addDays, prettyDate, todayISO, weekdayIndex } from "@/lib/dates";
import { WHY_FOUR_MEALS } from "@/lib/plan/nutrition";

export const dynamic = "force-dynamic";

export default async function HealthToday({ searchParams }: { searchParams: { date?: string } }) {
  const today = todayISO();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(searchParams.date ?? "") ? searchParams.date! : today;
  const plans = (await me()).features.plans;
  const [meals, batch, recent, weights, targets, program] = await Promise.all([
    getMeals(date), getCurrentBatch(), getRecentCustomFoods(), getWeights(30), getTargets(), getProgram(),
  ]);
  const kcal = meals.reduce((a, m) => a + m.kcal, 0);
  const protein = meals.reduce((a, m) => a + m.protein, 0);
  const todaysWeight = weights.find((w) => w.date === date)?.kg ?? null;
  const lastWeight = weights.at(-1);
  const gymDay = program.find((d) => d.weekday === weekdayIndex(date)) ?? null;

  return (
    <>
      <PageHeader
        eyebrow="Health"
        title={date === today ? "Today's food" : prettyDate(date)}
        right={
          <div className="flex items-center gap-1 rounded-xl border border-line bg-panel p-1">
            <Link aria-label="Previous day" href={`/health?date=${addDays(date, -1)}`} className="rounded-lg p-2 text-muted hover:bg-raised hover:text-ink"><ChevronLeft size={16} /></Link>
            <Link href="/health" className="min-w-[7rem] text-center text-sm font-medium">{prettyDate(date)}</Link>
            <Link aria-label="Next day" href={`/health?date=${addDays(date, 1)}`} className="rounded-lg p-2 text-muted hover:bg-raised hover:text-ink"><ChevronRight size={16} /></Link>
          </div>
        }
      />
      <HealthTabs active="/health" />

      <div className="grid gap-5 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="min-w-0 space-y-4">
          <div className="card grid grid-cols-2 gap-4 p-4">
            <div>
              <p className="text-xs uppercase tracking-wide text-muted">Calories</p>
              <p className="num mt-1 text-2xl font-semibold">{kcal.toLocaleString("en-GB")}{targets.kcal && <span className="text-sm font-normal text-muted"> / {targets.kcal.toLocaleString("en-GB")}</span>}</p>
              {targets.kcal && <>
                <div className="mt-2"><Bar value={kcal} max={targets.kcal} color="rgb(var(--warn))" /></div>
                <p className="num mt-1 text-xs text-muted">{kcal >= targets.kcal ? "Target reached" : `${(targets.kcal - kcal).toLocaleString("en-GB")} kcal to go`}</p>
              </>}
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted">Protein</p>
              <p className="num mt-1 text-2xl font-semibold">{protein}{targets.protein ? <span className="text-sm font-normal text-muted"> / {targets.protein} g</span> : <span className="text-sm font-normal text-muted"> g</span>}</p>
              {targets.protein && <>
                <div className="mt-2"><Bar value={protein} max={targets.protein} color="rgb(var(--good))" /></div>
                <p className="num mt-1 text-xs text-muted">{protein >= targets.protein ? "Target reached" : `${targets.protein - protein} g to go`}</p>
              </>}
            </div>
            {!targets.kcal && !targets.protein && (
              <p className="col-span-2 text-xs text-muted">Want daily targets? Set calories and protein in <Link href="/settings" className="text-accent underline">Settings</Link>.</p>
            )}
          </div>
          <DayFood date={date} meals={meals} batch={batch} recent={recent} plans={plans} />
        </div>

        <div className="min-w-0 space-y-4 lg:sticky lg:top-8">
          <Card title="Morning weigh-in">
            <WeightForm date={date} current={todaysWeight} />
            <p className="mt-2 text-xs text-muted">
              {lastWeight ? `Last: ${lastWeight.kg} kg on ${prettyDate(lastWeight.date)}. ` : ""}
              Weigh after the toilet, before eating, 3+ times a week.
            </p>
          </Card>
          <Card title="Training today">
            {gymDay ? (
              <Link href="/health/gym" className="flex items-center gap-3 rounded-xl bg-accent/10 p-3 hover:bg-accent/15">
                <Dumbbell size={18} className="text-accent" />
                <div>
                  <p className="text-sm font-medium">{(gymDay.title.split("·")[1] ?? gymDay.title).trim()}</p>
                  <p className="text-xs text-muted">{gymDay.focus ? `${gymDay.focus} · ` : ""}{gymDay.exercises.length} exercises</p>
                </div>
              </Link>
            ) : (
              <p className="text-sm text-muted">{program.length ? "Rest day." : <>No training days yet. <Link href="/health/gym" className="text-accent underline">Set them up</Link>.</>}</p>
            )}
          </Card>
          {plans && (
            <Card title="Why 4 times a day?">
              <p className="text-sm text-muted">{WHY_FOUR_MEALS}</p>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
