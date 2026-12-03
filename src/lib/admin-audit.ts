import "server-only";

import { currentAdmin } from "@/lib/admin-auth";
import { hasSupabase, supabaseAdmin } from "@/lib/supabase/server";

/**
 * The admin activity log (2026-12-03). Every change made in `/admin` is
 * recorded under the admin who made it, so the team can see who approved,
 * edited or removed what (`/admin/activity`). The table is append-only
 * (migration 0022).
 *
 * Call `logAdminAction` after a change has gone through. It never throws: a
 * failed log write is reported in the server log and the change still stands.
 */

export interface AdminLogEntry {
  /** Dotted verb, e.g. "room_request.approved", "event.delete". */
  action: string;
  /** One line a person reads: what changed, in plain words. */
  summary: string;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export async function logAdminAction(entry: AdminLogEntry, as?: { id: string; name: string }): Promise<void> {
  try {
    const admin = as ?? (await currentAdmin());
    if (!admin) {
      console.error("logAdminAction: no admin signed in", entry.action);
      return;
    }
    if (!hasSupabase()) return;
    const { error } = await supabaseAdmin()
      .from("admin_audit_log")
      .insert({
        admin_id: admin.id,
        admin_name: admin.name,
        action: clip(entry.action, 60),
        summary: clip(entry.summary || entry.action, 500),
        target_type: entry.targetType ? clip(entry.targetType, 60) : null,
        target_id: entry.targetId ? clip(entry.targetId, 120) : null,
        details: entry.details ?? {},
      });
    if (error) console.error("logAdminAction failed", entry.action, error);
  } catch (err) {
    console.error("logAdminAction failed", entry.action, err);
  }
}

export interface AdminLogRow {
  id: string;
  at: string;
  adminId: string;
  adminName: string;
  action: string;
  summary: string;
  targetType: string | null;
  targetId: string | null;
  details: Record<string, unknown>;
}
