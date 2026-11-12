"use client";

import { useState, useTransition } from "react";
import clsx from "clsx";
import { Check, Copy, Link2, Trash2, UserPlus } from "lucide-react";
import { changePassword, createAccount, deleteAccount, resetInvite, saveTargets } from "@/app/actions";
import { unwrap, report } from "@/lib/unwrap";

type Account = { id: string; username: string; active: boolean; inviteExpires: string | null };

function InviteLink({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" ? window.location.origin + path : path;
  return (
    <div className="mt-2 rounded-xl border border-accent/40 bg-accent/10 p-3">
      <p className="text-xs text-muted">Send this link to your friend. It works once and expires in 7 days.</p>
      <div className="mt-2 flex gap-2">
        <input readOnly aria-label="Invite link" className="input !py-1.5 text-xs" value={url} onFocus={(e) => e.target.select()} />
        <button
          className="btn-primary !px-3 !py-1.5"
          onClick={() => {
            navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {});
          }}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
        </button>
      </div>
    </div>
  );
}

/** Owner only: create accounts and hand out invite links. */
export function AccountsCard({ accounts }: { accounts: Account[] }) {
  const [username, setUsername] = useState("");
  const [err, setErr] = useState("");
  const [links, setLinks] = useState<Record<string, string>>({});
  const [newLink, setNewLink] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className={clsx(pending && "opacity-70")}>
      <p className="mb-3 text-sm text-muted">
        Each account has its own private money, food and gym data. New accounts don&apos;t get iCut or your personal plans.
      </p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setErr("");
          start(async () => {
            try {
              const { link } = await unwrap(createAccount(username));
              setNewLink(link);
              setUsername("");
            } catch (e) {
              setErr(e instanceof Error ? e.message : "Could not create the account");
            }
          });
        }}
      >
        <input aria-label="New username" className="input !py-2" placeholder="Username, e.g. tomas" value={username} onChange={(e) => setUsername(e.target.value)} />
        <button className="btn-primary shrink-0" disabled={pending || !username.trim()}><UserPlus size={16} /> Create</button>
      </form>
      {err && <p className="mt-2 text-sm text-bad">{err}</p>}
      {newLink && <InviteLink path={newLink} />}

      {accounts.length > 0 && (
        <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
          {accounts.map((a) => (
            <li key={a.id} className="px-3 py-2.5">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{a.username}</p>
                  <p className="text-xs text-muted">
                    {a.active ? "Active" : a.inviteExpires && new Date(a.inviteExpires) > new Date() ? "Waiting for them to set a password" : "Invite expired"}
                  </p>
                </div>
                <button
                  className="chip flex items-center gap-1 !py-1 text-xs text-muted hover:text-ink"
                  title={a.active ? "Reset their password with a new link" : "Make a new invite link"}
                  onClick={() => {
                    if (a.active && !confirm(`Reset ${a.username}'s password? Their current password stops working until they use the new link.`)) return;
                    start(async () => {
                      const { link } = await unwrap(resetInvite(a.id));
                      setLinks({ ...links, [a.id]: link });
                    });
                  }}
                >
                  <Link2 size={12} /> New link
                </button>
                <button
                  aria-label={`Delete account ${a.username}`}
                  className="rounded-md p-1.5 text-muted hover:text-bad"
                  onClick={() =>
                    confirm(`Delete ${a.username}'s account and ALL their data? This can't be undone.`) &&
                    start(() => report(deleteAccount(a.id)))
                  }
                >
                  <Trash2 size={15} />
                </button>
              </div>
              {links[a.id] && <InviteLink path={links[a.id]} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PasswordCard() {
  const [f, setF] = useState({ current: "", next: "", again: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        setMsg(null);
        if (f.next !== f.again) return setMsg({ ok: false, text: "The new passwords don't match" });
        start(async () => {
          try {
            await unwrap(changePassword(f.current, f.next));
            setF({ current: "", next: "", again: "" });
            setMsg({ ok: true, text: "Password changed" });
          } catch (e) {
            setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not change it" });
          }
        });
      }}
    >
      <input type="password" aria-label="Current password" autoComplete="current-password" className="input !py-2" placeholder="Current password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} />
      <input type="password" aria-label="New password" autoComplete="new-password" className="input !py-2" placeholder="New password (8+ characters)" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} />
      <input type="password" aria-label="Repeat new password" autoComplete="new-password" className="input !py-2" placeholder="Repeat new password" value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} />
      <button className="btn-ghost w-full" disabled={pending || !f.current || !f.next}>Change password</button>
      {msg && <p className={clsx("text-sm", msg.ok ? "text-good" : "text-bad")}>{msg.text}</p>}
    </form>
  );
}

export function TargetsCard({ initial }: { initial: { kcal: number | null; protein: number | null; goalKg: number | null } }) {
  const [f, setF] = useState({
    kcal: initial.kcal ? String(initial.kcal) : "",
    protein: initial.protein ? String(initial.protein) : "",
    goalKg: initial.goalKg ? String(initial.goalKg) : "",
  });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const field = (k: keyof typeof f, label: string, unit: string) => (
    <label className="block">
      <span className="label">{label}</span>
      <div className="relative">
        <input aria-label={label} inputMode="decimal" className="input num !py-2 pr-12" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value.replace(/[^0-9.,]/g, "") })} />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted">{unit}</span>
      </div>
    </label>
  );
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        setMsg(null);
        start(async () => {
          try {
            await unwrap(saveTargets(f));
            setMsg({ ok: true, text: "Saved" });
          } catch (e) {
            setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not save" });
          }
        });
      }}
    >
      {field("kcal", "Calories per day", "kcal")}
      {field("protein", "Protein per day", "g")}
      {field("goalKg", "Goal weight", "kg")}
      <button className="btn-ghost w-full" disabled={pending}>Save targets</button>
      {msg && <p className={clsx("text-sm", msg.ok ? "text-good" : "text-bad")}>{msg.text}</p>}
      <p className="text-xs text-muted">Leave a box empty if you don&apos;t want that target.</p>
    </form>
  );
}
