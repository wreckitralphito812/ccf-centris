import type { Metadata } from "next";
import Link from "next/link";

import { AdminHeader, AdminNote } from "../admin-ui";
import { cx } from "@/components/ui";
import { adminRoster, currentAdmin, requireAdmin } from "@/lib/admin-auth";
import { fmtDayLong, fmtTime, manilaDateKey } from "@/lib/format";
import { getAdminActivity } from "@/lib/queries";
import { hasSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Activity log" };
export const dynamic = "force-dynamic";

/**
 * Who did what in the admin console (2026-12-03). Each admin signs in with
 * their own password, and every approval, edit, closure and removal is
 * logged under their name, so the whole team can see who is responsible for
 * a change. Every admin sees every entry; nobody can edit or delete them.
 */
export default async function AdminActivity({ searchParams }: PageProps<"/admin/activity">) {
  await requireAdmin();
  const sp = await searchParams;
  const roster = await adminRoster();
  const who = typeof sp.who === "string" && roster.some((a) => a.id === sp.who) ? sp.who : undefined;
  const [me, rows] = await Promise.all([currentAdmin(), getAdminActivity({ adminId: who, limit: 300 })]);

  const days: { key: string; rows: typeof rows }[] = [];
  for (const r of rows) {
    const key = manilaDateKey(new Date(r.at));
    if (days[days.length - 1]?.key !== key) days.push({ key, rows: [] });
    days[days.length - 1].rows.push(r);
  }

  const chip = (href: string, label: string, on: boolean) => (
    <Link
      key={href}
      href={href}
      aria-current={on ? "page" : undefined}
      className={cx(
        "inline-flex min-h-10 items-center rounded-full border px-4 text-[0.9rem] transition-colors",
        on ? "border-clay bg-clay font-semibold text-paper-bright" : "border-hairline bg-paper-bright text-ink hover:border-clay hover:text-clay-deep",
      )}
    >
      {label}
    </Link>
  );

  return (
    <div className="space-y-6">
      <AdminHeader
        title="Activity log"
        lead="Everything changed in the admin console, and who changed it. Each admin signs in with their own password, so every approval, edit and removal is recorded under their name. Entries can't be edited or deleted."
      />
      {!hasSupabase() ? <AdminNote>Not connected to a database, so nothing is logged.</AdminNote> : null}
      {me ? (
        <p className="text-[0.92rem] text-ink-soft">
          You&rsquo;re signed in as <span className="font-semibold text-ink">{me.name}</span>. What you change here is logged under that name.
        </p>
      ) : null}

      {roster.length > 1 ? (
        <nav aria-label="Filter by admin" className="flex flex-wrap gap-2">
          {chip("/admin/activity", "Everyone", !who)}
          {roster.map((a) => chip(`/admin/activity?who=${a.id}`, a.name, who === a.id))}
        </nav>
      ) : null}

      {days.length ? (
        <div className="space-y-6">
          {days.map((d) => (
            <section key={d.key} className="rounded-xl border border-hairline bg-paper-bright">
              <h2 className="border-b border-hairline px-5 py-3 text-[0.95rem] font-semibold">{fmtDayLong(`${d.key}T12:00:00+08:00`)}</h2>
              <ul className="divide-y divide-hairline">
                {d.rows.map((r) => (
                  <li key={r.id} className="grid gap-1 px-5 py-3.5 sm:grid-cols-[6rem_11rem_1fr] sm:gap-4">
                    <span className="text-[0.85rem] tabular-nums text-ink-mute">{fmtTime(r.at)}</span>
                    <span className="text-[0.92rem] font-semibold text-ink">{r.adminName}</span>
                    <span className="min-w-0 text-[0.95rem] leading-relaxed text-ink">
                      {r.summary}
                      <span className="ml-2 text-[0.78rem] text-ink-mute">{r.action}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {rows.length >= 300 ? <p className="text-[0.85rem] text-ink-mute">Showing the latest 300 entries.</p> : null}
        </div>
      ) : (
        <p className="rounded-xl border border-hairline bg-paper-bright px-5 py-8 text-center text-ink-mute">Nothing logged yet.</p>
      )}
    </div>
  );
}
