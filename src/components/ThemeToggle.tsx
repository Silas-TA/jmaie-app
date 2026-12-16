"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";

type Mode = "system" | "dark" | "light";

function apply(mode: Mode) {
  const el = document.documentElement;
  const m = mode === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : mode;
  el.setAttribute("data-theme", m);
}

export default function ThemeToggle() {
  const [mode, setMode] = useState<Mode>("light");
  useEffect(() => {
    try {
      const m = (localStorage.getItem("jmaie-theme") as Mode) || "light";
      setMode(m);
    } catch {}
  }, []);
  const choose = (m: Mode) => {
    setMode(m);
    apply(m);
    try { localStorage.setItem("jmaie-theme", m); } catch {}
  };
  return (
    <div className="flex rounded-lg border border-line bg-raised p-0.5 text-sm">
      {(["light", "dark", "system"] as const).map((m) => (
        <button key={m} onClick={() => choose(m)} className={clsx("rounded-md px-3 py-1 capitalize", mode === m ? "bg-panel text-ink" : "text-muted")}>{m}</button>
      ))}
    </div>
  );
}
