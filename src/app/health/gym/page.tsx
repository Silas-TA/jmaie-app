import { HealthTabs } from "@/components/NavTabs";
import Link from "next/link";
import clsx from "clsx";
import { Check, Pencil, ShieldAlert } from "lucide-react";
import { PageHeader, Card } from "@/components/ui";
import Workout from "@/components/Workout";
import ProgramEditor from "@/components/ProgramEditor";
import { getLastSessions, getProgram, getSets, getWorkoutDays } from "@/lib/health";
import { me } from "@/lib/session";
import { addDays, prettyDate, todayISO, weekdayIndex } from "@/lib/dates";
import { PAIN_RULES, TRAINING_RULES } from "@/lib/plan/training";

export const dynamic = "force-dynamic";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const shortTitle = (t: string) => (t.split("·")[1] ?? t).trim();

export default async function GymPage({ searchParams }: { searchParams: { day?: string; date?: string; edit?: string } }) {
  const plans = (await me()).features.plans;
  const program = await getProgram();
  const today = todayISO();

  // Accounts with their own program: set up / edit training days.
  if (!plans && (program.length === 0 || searchParams.edit)) {
    return (
      <>
        <PageHeader eyebrow="Health" title="Gym" sub="Set up the days you train and the exercises for each." />
        <HealthTabs active="/health/gym" />
        <ProgramEditor initial={program.map((d) => ({ key: d.key, title: d.title, weekday: d.weekday, exercises: d.exercises.map((e) => ({ key: e.key, name: e.name, sets: e.sets, reps: e.reps })) }))} />
      </>
    );
  }

  const date = /^\d{4}-\d{2}-\d{2}$/.test(searchParams.date ?? "") ? searchParams.date! : today;
  const wd = weekdayIndex(date);
  const forWeekday = (w: number) => program.find((d) => d.weekday === w) ?? null;
  // Default: the plan for that weekday, else the next training day.
  const fallback = forWeekday(wd) ?? program.find((d) => d.weekday > wd) ?? program[0];
  const day = (searchParams.day && program.find((d) => d.key === searchParams.day)) || fallback;

  const monday = addDays(date, -wd);
  const sunday = addDays(monday, 6);
  const [sets, last, weekDone] = await Promise.all([
    getSets(date),
    getLastSessions(date, day.exercises.map((e) => e.key)),
    getWorkoutDays(monday, sunday),
  ]);
  const isPlanned = forWeekday(wd)?.key === day.key;
  const rules = plans ? TRAINING_RULES : TRAINING_RULES.filter((r) => !/legs/i.test(r.title));

  return (
    <>
      <PageHeader
        eyebrow="Health"
        title="Gym"
        sub={plans ? "4 days a week · legs twice + a Friday finisher" : `${program.length} training day${program.length === 1 ? "" : "s"} a week`}
        right={!plans && <Link href="/health/gym?edit=1" className="btn-ghost !py-1.5 text-sm"><Pencil size={14} /> Edit training days</Link>}
      />
      <HealthTabs active="/health/gym" />

      {/* This week */}
      <div className="card mb-5 grid grid-cols-7 gap-1 p-2">
        {WEEK.map((label, i) => {
          const d = addDays(monday, i);
          const plan = forWeekday(i);
          const didIt = weekDone.some((w) => w.date === d);
          const isToday = d === today;
          const letter = plan ? (plans ? (plan.key.startsWith("lower") ? "L" : "U") : shortTitle(plan.title).charAt(0).toUpperCase()) : "·";
          return (
            <Link
              key={label}
              href={plan ? `/health/gym?date=${d}&day=${plan.key}` : `/health/gym?date=${d}`}
              className={clsx("flex flex-col items-center gap-1 rounded-xl py-2 text-xs", d === date ? "bg-accent/15 text-accent" : "text-muted hover:bg-raised")}
            >
              <span className={clsx(isToday && "font-semibold text-ink")}>{label}</span>
              <span className={clsx("flex h-7 w-7 items-center justify-center rounded-full border text-[10px]",
                didIt ? "border-good bg-good text-white" : plan ? "border-accent/60" : "border-transparent")}>
                {didIt ? <Check size={13} /> : letter}
              </span>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">{day.title}</h2>
              <p className="text-sm text-muted">
                {day.focus ? `${day.focus} · ` : ""}logging for {prettyDate(date)}
                {!isPlanned && " (not the usual day; that's fine)"}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {program.map((p) => (
                <Link key={p.key} href={`/health/gym?date=${date}&day=${p.key}`}
                  className={clsx("chip !py-1 text-xs", p.key === day.key ? "border-accent bg-accent/15 text-ink" : "text-muted")}>
                  {shortTitle(p.title)}
                </Link>
              ))}
            </div>
          </div>
          {day.exercises.length ? (
            <Workout key={`${date}-${day.key}`} day={day} date={date} initial={sets} last={last} />
          ) : (
            <p className="card p-4 text-sm text-muted">No exercises on this day yet. <Link href="/health/gym?edit=1" className="text-accent underline">Add some</Link>.</p>
          )}
        </div>

        <div className="min-w-0 space-y-4 lg:sticky lg:top-8">
          {plans && (
            <Card title={<span className="flex items-center gap-2"><ShieldAlert size={16} className="text-warn" /> Shoulder & hip</span>}>
              <ul className="list-disc space-y-2 pl-4 text-sm">
                {PAIN_RULES.map((r) => <li key={r}>{r}</li>)}
              </ul>
            </Card>
          )}
          <Card title="How to progress">
            <ul className="space-y-3">
              {rules.map((r) => (
                <li key={r.title}>
                  <p className="text-sm font-medium">{r.title}</p>
                  <p className="text-sm text-muted">{r.body}</p>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
