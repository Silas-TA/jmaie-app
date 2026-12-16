import Link from "next/link";
import clsx from "clsx";
import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";
import { monthLabel, shiftMonth } from "@/lib/dates";

export function PageHeader({ eyebrow, title, right, sub }: { eyebrow?: string; title: string; right?: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-[13px] font-medium text-muted">{eyebrow}</p>}
        <h1 className="text-[27px] font-semibold leading-tight tracking-display">{title}</h1>
        {sub && <p className="mt-1.5 text-sm text-muted">{sub}</p>}
      </div>
      {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
    </header>
  );
}

export function Card({ title, sub, right, children, className, pad = true }: {
  title?: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean;
}) {
  return (
    <section className={clsx("card", className)}>
      {(title || right) && (
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold">{title}</h2>
            {sub && <p className="mt-0.5 text-[13px] text-muted">{sub}</p>}
          </div>
          {right}
        </div>
      )}
      <div className={pad ? "p-5" : "pt-3"}>{children}</div>
    </section>
  );
}

const TONES = {
  good: "bg-good-soft text-good",
  bad: "bg-bad-soft text-bad",
  accent: "bg-accent-soft text-accent",
} as const;

/** Pocket-style number card: label and icon on top, big figure, a small note below. */
export function Stat({ label, value, sub, tone, icon: Icon, highlight }: {
  label: string; value: string; sub?: React.ReactNode; tone?: keyof typeof TONES; icon?: LucideIcon; highlight?: boolean;
}) {
  return (
    <div className={clsx("card p-4 sm:p-5", highlight && "!border-accent/25 !bg-accent-soft/60")}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] text-muted">{label}</p>
        {Icon && <span className={clsx("icon-badge !h-7 !w-7 sm:!h-8 sm:!w-8", TONES[tone ?? "accent"])}><Icon size={15} /></span>}
      </div>
      <p className={clsx("num mt-3 text-[20px] font-semibold tracking-display sm:text-[25px]", tone === "bad" && value.startsWith("−") && "text-bad")}>{value}</p>
      {sub && <p className="mt-2 text-xs text-muted">{sub}</p>}
    </div>
  );
}

export function Pill({ tone = "accent", children }: { tone?: keyof typeof TONES; children: React.ReactNode }) {
  return <span className={clsx("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium", TONES[tone])}>{children}</span>;
}

export function Bar({ value, max, color, over }: { value: number; max: number; color?: string; over?: boolean }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : value > 0 ? 100 : 0;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-raised">
      <div
        className={clsx("h-full rounded-full transition-all", over && "!bg-bad")}
        style={{ width: `${pct}%`, background: color ?? "rgb(var(--accent))" }}
      />
    </div>
  );
}

export function MonthNav({ base, year, month }: { base: string; year: number; month: number }) {
  const prev = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const link = (y: number, m: number) => `${base}?year=${y}&month=${m}`;
  return (
    <div className="flex items-center gap-0.5 rounded-lg border border-line bg-panel p-1 shadow-soft">
      <Link aria-label="Previous month" href={link(prev.year, prev.month)} className="rounded-md p-1.5 text-muted hover:bg-raised hover:text-ink">
        <ChevronLeft size={16} />
      </Link>
      <span className="min-w-[8.5rem] text-center text-[13px] font-medium">{monthLabel(year, month)}</span>
      <Link aria-label="Next month" href={link(next.year, next.month)} className="rounded-md p-1.5 text-muted hover:bg-raised hover:text-ink">
        <ChevronRight size={16} />
      </Link>
    </div>
  );
}

export function Tabs({ items, active }: { items: { href: string; label: string }[]; active: string }) {
  return (
    <div className="mb-6 flex gap-6 overflow-x-auto border-b border-line">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          className={clsx(
            "-mb-px whitespace-nowrap border-b-2 pb-2.5 text-sm transition",
            active === i.href ? "border-accent font-medium text-ink" : "border-transparent text-muted hover:text-ink"
          )}
        >
          {i.label}
        </Link>
      ))}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-8 text-center text-sm text-muted">{children}</p>;
}

export const MONEY_TABS = [
  { href: "/", label: "Overview" },
  { href: "/money", label: "Transactions" },
  { href: "/money/budget", label: "Budget & savings" },
];

export const CUTS_TABS = [{ href: "/cuts", label: "Bookings & earnings" }];

export const HEALTH_TABS = [
  { href: "/health", label: "Today" },
  { href: "/health/meals", label: "Meal plan" },
  { href: "/health/progress", label: "Progress" },
];
