import { Download, LogOut } from "lucide-react";
import { PageHeader, Card } from "@/components/ui";
import CategoryManager from "@/components/CategoryManager";
import ThemeToggle from "@/components/ThemeToggle";
import { AccountsCard, PasswordCard, TargetsCard } from "@/components/AccountSettings";
import { getCategories } from "@/lib/finance";
import { getTargets } from "@/lib/health";
import { me } from "@/lib/session";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await me();
  const [categories, targets] = await Promise.all([getCategories(true), getTargets()]);
  const accounts = user.isOwner
    ? (await q<{ id: string; username: string; active: boolean; invite_expires: Date | null }>(
        `SELECT id, username, password_hash IS NOT NULL AS active, invite_expires FROM users WHERE NOT is_owner ORDER BY created_at`
      )).map((a) => ({ id: a.id, username: a.username, active: a.active, inviteExpires: a.invite_expires ? a.invite_expires.toISOString() : null }))
    : [];

  return (
    <>
      <PageHeader eyebrow="Other" title="Settings" sub={`Signed in as ${user.username}`} />
      <div className="grid gap-5 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="min-w-0 space-y-5">
          {user.isOwner && (
            <Card title="Accounts">
              <AccountsCard accounts={accounts} />
            </Card>
          )}
          <Card title="Categories">
            <CategoryManager categories={categories} allowHaircut={user.features.icut} />
          </Card>
        </div>
        <div className="min-w-0 space-y-5">
          {!user.features.plans && (
            <Card title="Your targets">
              <TargetsCard initial={targets} />
            </Card>
          )}
          <Card title="Password">
            <PasswordCard />
          </Card>
          <Card title="Appearance">
            <ThemeToggle />
          </Card>
          <Card title="Your data">
            <a href="/api/export" className="btn-ghost w-full"><Download size={16} /> Download all transactions (CSV)</a>
          </Card>
          <form action="/api/logout" method="post">
            <button className="btn-ghost w-full"><LogOut size={16} /> Sign out</button>
          </form>
        </div>
      </div>
    </>
  );
}
