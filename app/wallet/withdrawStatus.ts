/**
 * Withdrawal status → label/tone for the customer withdraw page.
 *
 * Source of truth: game-backend `withdrawals.status` (enum pending | processing | approved | rejected | auto_approved).
 * - pending   : created by WithdrawalService::createRequest, credit already deducted, waiting for an admin
 * - approved  : admin approved (WithdrawalService::approve) — the LINE card for this state says "แจ้งถอนสำเร็จ"
 * - rejected  : admin rejected (WithdrawalService::reject) — credit returned in the same DB transaction
 * - processing / auto_approved exist in the enum; mapped so they never show as something else.
 * Any other value is shown as "ไม่ทราบสถานะ" (grey) — the page never guesses a result.
 */
export type WithdrawTone = "pending" | "processing" | "success" | "failed" | "neutral";

export interface WithdrawStatusView {
  label: string;
  tone: WithdrawTone;
  /** extra line under the status, e.g. that the credit was returned */
  note?: string;
}

export function withdrawStatusView(status: string | null | undefined): WithdrawStatusView {
  switch (status) {
    case "pending":
      return { label: "รอดำเนินการ", tone: "pending" };
    case "processing":
      return { label: "กำลังดำเนินการ", tone: "processing" };
    case "approved":
    case "auto_approved":
      return { label: "สำเร็จ", tone: "success" };
    case "rejected":
      return { label: "ไม่อนุมัติ", tone: "failed", note: "คืนเครดิตแล้ว" };
    default:
      return { label: "ไม่ทราบสถานะ", tone: "neutral" };
  }
}

/** Row shape returned by GET /withdrawals (Laravel paginate → data.data). Only the fields the page reads. */
export interface WithdrawalRow {
  id: number;
  reference_id?: string | null;
  amount: string | number;
  status: string;
  reject_reason?: string | null;
  created_at: string;
  updated_at?: string | null;
}

/** keep one row per id, newest `updated_at` wins (a stale response never overwrites a newer row) */
export function mergeWithdrawals(current: WithdrawalRow[], incoming: WithdrawalRow[]): WithdrawalRow[] {
  const byId = new Map<number, WithdrawalRow>();
  const stamp = (r: WithdrawalRow) => Date.parse(r.updated_at || r.created_at) || 0;
  for (const r of [...current, ...incoming]) {
    if (!r || typeof r.id !== "number") continue;
    const prev = byId.get(r.id);
    if (!prev || stamp(r) >= stamp(prev)) byId.set(r.id, r);
  }
  return [...byId.values()].sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0) || b.id - a.id);
}

export function formatBaht(n: string | number | null | undefined) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "-";
  return v.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** "29 พ.ย. 2569" and "14:22" (Thai Buddhist calendar, Asia/Bangkok) */
export function formatThaiDateTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: "-", time: "" };
  const date = d.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" });
  const time = d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Bangkok" });
  return { date, time };
}
