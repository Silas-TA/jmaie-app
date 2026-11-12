"use client";

import { useState, useTransition } from "react";
import { acceptInvite } from "@/app/actions";
import { unwrap, report } from "@/lib/unwrap";

export default function InviteForm({ token }: { token: string }) {
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      className="mt-5 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        setErr("");
        if (pw.length < 8) return setErr("Use at least 8 characters");
        if (pw !== again) return setErr("The passwords don't match");
        start(async () => {
          try {
            await unwrap(acceptInvite(token, pw));
          } catch (e) {
            // A successful invite redirects, which also lands here; only show real errors.
            if (e instanceof Error && !/NEXT_REDIRECT/.test(e.message)) setErr(e.message);
          }
        });
      }}
    >
      <div>
        <label className="label" htmlFor="pw1">Password</label>
        <input id="pw1" type="password" autoComplete="new-password" className="input" value={pw} onChange={(e) => setPw(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="pw2">Repeat password</label>
        <input id="pw2" type="password" autoComplete="new-password" className="input" value={again} onChange={(e) => setAgain(e.target.value)} />
      </div>
      {err && <p className="text-sm text-bad">{err}</p>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Setting up…" : "Create my account"}</button>
    </form>
  );
}
