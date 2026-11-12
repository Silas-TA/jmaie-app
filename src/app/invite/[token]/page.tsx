import { createHash } from "crypto";
import { one } from "@/lib/db";
import InviteForm from "./InviteForm";

export const dynamic = "force-dynamic";

export default async function InvitePage({ params }: { params: { token: string } }) {
  const hash = createHash("sha256").update(params.token).digest("hex");
  const user = await one<{ username: string }>(
    `SELECT username FROM users WHERE invite_hash = $1 AND invite_expires > now() AND NOT is_owner`,
    [hash]
  );
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="card w-full max-w-sm p-6">
        <h1 className="text-lg font-semibold">Welcome to Jmaie</h1>
        {user ? (
          <>
            <p className="mt-1 text-sm text-muted">
              Your username is <b className="text-ink">{user.username}</b>. Pick a password to finish setting up your account.
            </p>
            <InviteForm token={params.token} />
          </>
        ) : (
          <p className="mt-2 text-sm text-muted">This link has expired or was already used. Ask for a new one.</p>
        )}
      </div>
    </main>
  );
}
