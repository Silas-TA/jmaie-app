"use client";

import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, ReferenceLine, Legend, PieChart, Pie, Cell,
} from "recharts";

const axis = { stroke: "rgb(var(--muted))", fontSize: 11, tickLine: false, axisLine: false };
const tooltipStyle = {
  contentStyle: { background: "rgb(var(--panel))", border: "1px solid rgb(var(--line))", borderRadius: 8, fontSize: 12, boxShadow: "0 4px 12px rgb(40 40 60 / 0.06)" },
  labelStyle: { color: "rgb(var(--muted))" },
};
const short = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function WeightChart({ data, showPlan = true }: { data: { date: string; kg?: number; avg?: number; plan?: number }[]; showPlan?: boolean }) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid stroke="rgb(var(--line))" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="date" tickFormatter={short} {...axis} minTickGap={24} />
          <YAxis domain={["dataMin - 1", "dataMax + 1"]} {...axis} />
          <Tooltip {...tooltipStyle} labelFormatter={(l) => short(String(l))} formatter={(v: number, n: string) => [`${v} kg`, n]} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {showPlan && <Line type="monotone" dataKey="plan" name="Plan (0.375 kg/wk)" stroke="rgb(var(--muted))" strokeDasharray="5 5" dot={false} connectNulls />}
          <Line type="monotone" dataKey="kg" name="Weigh-in" stroke="rgb(var(--accent))" strokeOpacity={0.35} dot={{ r: 2.5 }} connectNulls />
          <Line type="monotone" dataKey="avg" name="7-day average" stroke="rgb(var(--accent))" strokeWidth={2.5} dot={false} connectNulls />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CaloriesChart({ data, target }: { data: { date: string; kcal: number; protein: number }[]; target?: number }) {
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="rgb(var(--line))" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="date" tickFormatter={short} {...axis} minTickGap={12} />
          <YAxis {...axis} />
          <Tooltip {...tooltipStyle} cursor={{ fill: "rgb(var(--raised))" }} labelFormatter={(l) => short(String(l))} />
          {target && <ReferenceLine y={target} stroke="rgb(var(--warn))" strokeDasharray="4 4" />}
          <Bar dataKey="kcal" name="kcal" fill="rgb(var(--warn))" radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MoneyTrend({ data }: { data: { label: string; income: number; spent: number; saved: number }[] }) {
  return (
    <div className="h-60 w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="rgb(var(--line))" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" {...axis} />
          <YAxis {...axis} />
          <Tooltip {...tooltipStyle} cursor={{ fill: "rgb(var(--raised))" }} formatter={(v: number) => `€${v.toLocaleString("en-GB", { maximumFractionDigits: 0 })}`} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="income" name="Income" fill="rgb(var(--good))" radius={[4, 4, 0, 0]} maxBarSize={22} />
          <Bar dataKey="spent" name="Spent" fill="rgb(var(--bad))" radius={[4, 4, 0, 0]} maxBarSize={22} />
          <Bar dataKey="saved" name="Saved" fill="rgb(var(--accent))" radius={[4, 4, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const euro0 = (v: number) => `€${v.toLocaleString("en-GB", { maximumFractionDigits: 0 })}`;

/** Pocket-style cash flow: two soft purple bars per month. */
export function CashFlow({ data, inLabel = "Income", outLabel = "Spent" }: {
  data: { label: string; income: number; spent: number }[]; inLabel?: string; outLabel?: string;
}) {
  return (
    <div className="w-full">
      <div className="mb-3 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-accent" />{inLabel}</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: "rgb(197 199 238)" }} />{outLabel}</span>
      </div>
      <div className="h-60 w-full">
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 4, right: 4, left: -8, bottom: 0 }} barGap={6}>
            <CartesianGrid stroke="rgb(var(--line))" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" {...axis} dy={6} />
            <YAxis {...axis} tickFormatter={euro0} width={56} />
            <Tooltip {...tooltipStyle} cursor={{ fill: "rgb(var(--raised))" }} formatter={(v: number) => euro0(v)} />
            <Bar dataKey="income" name={inLabel} fill="rgb(var(--accent))" radius={[5, 5, 0, 0]} maxBarSize={26} />
            <Bar dataKey="spent" name={outLabel} fill="rgb(197 199 238)" radius={[5, 5, 0, 0]} maxBarSize={26} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Donut of spending by section, total in the middle. */
export function Donut({ data, total, label = "Total spent" }: { data: { name: string; value: number; color: string }[]; total: string; label?: string }) {
  const shown = data.filter((d) => d.value > 0);
  return (
    <div className="relative mx-auto h-48 w-48">
      <PieChart width={192} height={192}>
          <Pie cx="50%" cy="50%" isAnimationActive={false} data={shown.length ? shown : [{ name: "None", value: 1, color: "rgb(var(--raised))" }]} dataKey="value" innerRadius={62} outerRadius={88} paddingAngle={shown.length > 1 ? 2 : 0} stroke="none" startAngle={90} endAngle={-270}>
            {(shown.length ? shown : [{ color: "rgb(var(--raised))" }]).map((d, i) => <Cell key={i} fill={d.color} />)}
          </Pie>
      </PieChart>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <p className="text-xs text-muted">{label}</p>
        <p className="num text-lg font-semibold tracking-display">{total}</p>
      </div>
    </div>
  );
}
