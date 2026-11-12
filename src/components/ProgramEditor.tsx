"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Plus, Trash2, X } from "lucide-react";
import { saveProgram } from "@/app/actions";
import { unwrap, report } from "@/lib/unwrap";

type Ex = { key?: string; name: string; sets: number; reps: string };
type D = { key?: string; title: string; weekday: number; exercises: Ex[] };

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Set up your own training days and exercises. */
export default function ProgramEditor({ initial }: { initial: D[] }) {
  const [days, setDays] = useState<D[]>(initial.length ? initial : [{ title: "", weekday: 0, exercises: [{ name: "", sets: 3, reps: "8–12" }] }]);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const used = new Set(days.map((d) => d.weekday));

  const setDay = (i: number, patch: Partial<D>) => setDays(days.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const setEx = (i: number, k: number, patch: Partial<Ex>) =>
    setDay(i, { exercises: days[i].exercises.map((e, j) => (j === k ? { ...e, ...patch } : e)) });

  const save = () => {
    setErr("");
    const clean = days
      .map((d) => ({ ...d, title: d.title.trim(), exercises: d.exercises.filter((e) => e.name.trim()) }))
      .filter((d) => d.title || d.exercises.length);
    if (clean.some((d) => !d.title)) return setErr("Give every day a name (for example Push, Legs or Full body).");
    if (new Set(clean.map((d) => d.weekday)).size !== clean.length) return setErr("Two days are on the same weekday. Pick a different day for one of them.");
    start(async () => {
      try {
        await unwrap(saveProgram(clean));
        router.push("/health/gym");
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Could not save");
      }
    });
  };

  return (
    <div className="space-y-4">
      {days.map((d, i) => (
        <section key={i} className="card p-4">
          <div className="flex flex-wrap items-center gap-2">
            <input aria-label={`Day ${i + 1} name`} className="input !w-auto min-w-[10rem] flex-1 font-semibold" placeholder="Name, e.g. Push" value={d.title} onChange={(e) => setDay(i, { title: e.target.value })} />
            <select aria-label={`Day ${i + 1} weekday`} className="input !w-auto" value={d.weekday} onChange={(e) => setDay(i, { weekday: Number(e.target.value) })}>
              {WEEKDAYS.map((w, k) => <option key={w} value={k}>{w}</option>)}
            </select>
            <button aria-label={`Remove day ${i + 1}`} className="rounded-md p-2 text-muted hover:text-bad" onClick={() => setDays(days.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
          </div>
          <div className="mt-3 hidden grid-cols-[1fr_4.5rem_6rem_2rem] gap-2 text-[11px] uppercase tracking-wide text-muted sm:grid">
            <span>Exercise</span><span>Sets</span><span>Reps</span><span />
          </div>
          <ul className="mt-1 space-y-2">
            {d.exercises.map((e, k) => (
              <li key={k} className="grid grid-cols-[1fr_4.5rem_6rem_2rem] items-center gap-2">
                <input aria-label="Exercise name" className="input !py-1.5 text-sm" placeholder="e.g. Bench press" value={e.name} onChange={(ev) => setEx(i, k, { name: ev.target.value })} />
                <input aria-label="Sets" inputMode="numeric" className="input num !px-2 !py-1.5 text-sm" value={e.sets} onChange={(ev) => setEx(i, k, { sets: Number(ev.target.value.replace(/\D/g, "")) || 0 })} />
                <input aria-label="Reps" className="input num !px-2 !py-1.5 text-sm" value={e.reps} onChange={(ev) => setEx(i, k, { reps: ev.target.value })} />
                <button aria-label="Remove exercise" className="rounded-md p-1.5 text-muted hover:text-bad" onClick={() => setDay(i, { exercises: d.exercises.filter((_, j) => j !== k) })}><X size={15} /></button>
              </li>
            ))}
          </ul>
          <button className="mt-3 flex items-center gap-1.5 text-sm text-muted hover:text-ink" onClick={() => setDay(i, { exercises: [...d.exercises, { name: "", sets: 3, reps: "8–12" }] })}>
            <Plus size={14} /> Add exercise
          </button>
        </section>
      ))}

      <div className="flex flex-wrap items-center gap-2">
        {days.length < 7 && (
          <button
            className="btn-ghost"
            onClick={() => setDays([...days, { title: "", weekday: [0, 1, 2, 3, 4, 5, 6].find((w) => !used.has(w)) ?? 0, exercises: [{ name: "", sets: 3, reps: "8–12" }] }])}
          >
            <Plus size={16} /> Add training day
          </button>
        )}
        <button className="btn-primary ml-auto" onClick={save} disabled={pending}><Check size={16} /> {pending ? "Saving…" : "Save training days"}</button>
      </div>
      {err && <p className="text-sm text-bad">{err}</p>}
      <p className="text-xs text-muted">Each day shows up on its weekday on the Gym page, where you tick off sets and log the weight and reps.</p>
    </div>
  );
}
