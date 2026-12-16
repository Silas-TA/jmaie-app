"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Wallet, Scissors, Salad, Dumbbell, Bot, Settings, LogOut, Menu, X } from "lucide-react";
import clsx from "clsx";

type Features = { icut: boolean; plans: boolean; ai: boolean };
type Item = { href: string; label: string; icon: typeof Wallet; needs?: keyof Features; match: (p: string) => boolean };

/** The three main areas, kept apart, plus training and settings. */
const MAIN: Item[] = [
  { href: "/", label: "Money", icon: Wallet, match: (p) => p === "/" || p.startsWith("/money") },
  { href: "/cuts", label: "Haircuts", icon: Scissors, needs: "icut", match: (p) => p.startsWith("/cuts") },
  { href: "/health", label: "Diet", icon: Salad, match: (p) => p === "/health" || p.startsWith("/health/meals") || p.startsWith("/health/progress") },
  { href: "/health/gym", label: "Training", icon: Dumbbell, match: (p) => p.startsWith("/health/gym") },
];

const EXTRA: Item[] = [
  { href: "/assistant", label: "AI assistant", icon: Bot, needs: "ai", match: (p) => p.startsWith("/assistant") },
  { href: "/settings", label: "Settings", icon: Settings, match: (p) => p.startsWith("/settings") || p.startsWith("/more") },
];

function NavList({ items, path, onPick }: { items: Item[]; path: string; onPick?: () => void }) {
  return (
    <ul className="space-y-0.5">
      {items.map(({ href, label, icon: Icon, match }) => (
        <li key={href}>
          <Link
            href={href}
            onClick={onPick}
            className={clsx(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition",
              match(path) ? "bg-accent-soft font-medium text-accent" : "text-muted hover:bg-raised hover:text-ink"
            )}
          >
            <Icon size={17} />
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function AppShell({ children, user }: {
  children: React.ReactNode;
  user: { username: string; features: Features } | null;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  if (path.startsWith("/login") || path.startsWith("/invite") || !user) return <>{children}</>;
  const show = (i: Item) => !i.needs || user.features[i.needs];
  const main = MAIN.filter(show);
  const extra = EXTRA.filter(show);
  const current = [...main, ...extra].find((i) => i.match(path));
  const initials = user.username.slice(0, 2).toUpperCase();

  const sidebar = (onPick?: () => void) => (
    <>
      <div className="mb-7 flex items-center gap-2.5 px-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-sm font-bold text-white">J</div>
        <span className="text-[15px] font-semibold">Jmaie</span>
      </div>
      <nav className="flex-1 overflow-y-auto">
        <NavList items={main} path={path} onPick={onPick} />
        <div className="my-4 border-t border-line" />
        <NavList items={extra} path={path} onPick={onPick} />
      </nav>
      <form action="/api/logout" method="post">
        <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted hover:bg-raised hover:text-ink">
          <LogOut size={17} /> Sign out
        </button>
      </form>
    </>
  );

  return (
    <div className="min-h-dvh lg:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-panel px-3 py-5 lg:flex">
        {sidebar()}
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button aria-label="Close menu" className="absolute inset-0 bg-ink/20" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-64 flex-col bg-panel px-3 py-5 shadow-xl">
            <button aria-label="Close menu" onClick={() => setOpen(false)} className="absolute right-3 top-4 rounded-md p-1.5 text-muted hover:bg-raised"><X size={18} /></button>
            {sidebar(() => setOpen(false))}
          </aside>
        </div>
      )}

      <div className="min-w-0 flex-1">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-[60px] items-center gap-3 border-b border-line bg-panel/95 px-4 backdrop-blur sm:px-6">
          <button aria-label="Open menu" onClick={() => setOpen(true)} className="rounded-md p-1.5 text-muted hover:bg-raised hover:text-ink lg:hidden">
            <Menu size={20} />
          </button>
          <p className="flex min-w-0 items-center gap-2 text-sm">
            <span className="text-muted">Jmaie</span>
            <span className="text-line">/</span>
            <span className="truncate font-medium">{current?.label ?? "Home"}</span>
          </p>
          <Link href="/settings" aria-label="Settings" className="ml-auto flex h-8 w-8 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
            {initials}
          </Link>
        </header>

        <main className="pb-24 lg:pb-12">
          <div className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">{children}</div>
        </main>
      </div>

      {/* Mobile bottom bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <ul className="flex">
          {main.map(({ href, label, icon: Icon, match }) => (
            <li key={href} className="flex-1">
              <Link href={href} className={clsx("flex flex-col items-center gap-1 py-2.5 text-[11px]", match(path) ? "font-medium text-accent" : "text-muted")}>
                <Icon size={20} />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
