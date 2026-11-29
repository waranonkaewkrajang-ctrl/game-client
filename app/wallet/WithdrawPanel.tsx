"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import api from "@/lib/api";
import { BANKS } from "@/lib/registration";
import styles from "./withdraw.module.css";
import {
  formatBaht,
  formatThaiDateTime,
  mergeWithdrawals,
  withdrawStatusView,
  type WithdrawalRow,
} from "./withdrawStatus";

const RECENT_LIMIT = 5;
/** re-sync when the tab comes back to the foreground, at most once per this many ms (not a poll) */
const RESYNC_GAP_MS = 30_000;

interface Props {
  balance: number | null;
  minWithdraw: number;
  maxWithdraw: number;
  amounts: number[];
  userData: { bank_code?: string; bank_account?: string; bank_name?: string } | null;
  amount: string;
  onAmountChange: (value: string) => void;
  onAddAmount: (value: number) => void;
  onCancel: () => void;
  loading: boolean;
  /** the row returned by POST /withdrawals after a successful request — shown at once, no refetch */
  createdRow: WithdrawalRow | null;
}

function maskAccount(acc?: string) {
  const digits = String(acc ?? "").replace(/\D/g, "");
  if (digits.length < 6) return acc || "-";
  return `xxx-x-x${digits.slice(-4, -1)}-${digits.slice(-1)}`;
}

function StatusBadge({ status }: { status: string }) {
  const v = withdrawStatusView(status);
  return (
    <span className={`${styles.badge} ${styles[`tone_${v.tone}`]}`} title={v.note}>
      <span className={styles.badgeDot} aria-hidden="true" />
      {v.label}
    </span>
  );
}

export default function WithdrawPanel(props: Props) {
  const { balance, minWithdraw, maxWithdraw, amounts, userData, amount, onAmountChange, onAddAmount, onCancel, loading, createdRow } = props;
  const [rows, setRows] = useState<WithdrawalRow[]>([]);
  const [historyState, setHistoryState] = useState<"loading" | "ready" | "error">("loading");
  const lastSync = useRef(0);
  const inFlight = useRef(false);

  // one request to the existing endpoint; used on open and when the browser comes back online / to the foreground
  const sync = useCallback(() => {
    if (inFlight.current) return;
    inFlight.current = true;
    lastSync.current = Date.now();
    api
      .get("/withdrawals")
      .then((res) => {
        const list = res.data?.data?.data ?? res.data?.data;
        // the server list replaces what we had (Laravel is the source of truth)
        setRows(mergeWithdrawals([], Array.isArray(list) ? (list as WithdrawalRow[]) : []));
        setHistoryState("ready");
      })
      .catch(() => setHistoryState((s) => (s === "ready" ? s : "error")))
      .finally(() => {
        inFlight.current = false;
      });
  }, []);

  useEffect(() => {
    sync();
    const onOnline = () => sync();
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastSync.current > RESYNC_GAP_MS) sync();
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [sync]);

  // the row just created on this page shows at once; once the server list has it, the newer copy wins
  const shown = useMemo(() => (createdRow ? mergeWithdrawals(rows, [createdRow]) : rows), [rows, createdRow]);

  const bank = BANKS.find((b) => b.code === userData?.bank_code);
  const bankLogo = bank ? `/logos/${bank.logo}.webp` : `https://fs.cdnrc.com/payment-layout/iconbank/${encodeURIComponent(userData?.bank_code || "")}.png`;
  const recent = shown.slice(0, RECENT_LIMIT);

  return (
    <div className={styles.root}>
      <header className={styles.hero}>
        <img className={styles.heroIcon} src="/profile/artwork/coins.webp" alt="" width={72} height={72} aria-hidden="true" />
        <div>
          <h1 className={styles.heroTitle}>ถอนเงิน</h1>
          <p className={styles.heroSub}>ถอนเงินเข้าบัญชีที่ลงทะเบียนไว้</p>
        </div>
      </header>

      <div className={styles.grid}>
        {/* ── left: request form ── */}
        <section className={styles.card} aria-label="แจ้งถอนเงิน">
          <div className={styles.balanceBox}>
            <span className={styles.balanceLabel}>ยอดเงินที่ถอนได้</span>
            <span className={styles.balanceValue}>
              <span className={styles.baht}>฿</span>
              {balance == null ? "-" : formatBaht(balance)}
            </span>
          </div>

          <div className={styles.field}>
            <div className={styles.fieldTitle}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 21h18" /><path d="M5 21V10l7-5 7 5v11" /><path d="M9 21v-6h6v6" /></svg>
              ช่องทาง: ถอนเข้าบัญชีที่ลงทะเบียนไว้
            </div>
            <div className={styles.bankRow}>
              {userData ? (
                <>
                  <img
                    className={styles.bankLogo}
                    src={bankLogo}
                    alt={bank?.name || userData.bank_code || "bank"}
                    width={44}
                    height={44}
                    onError={(e) => { e.currentTarget.src = "https://fs.cdnrc.com/payment-layout/svg/bank.svg"; }}
                  />
                  <div className={styles.bankText}>
                    <div className={styles.bankName}>{bank ? `ธนาคาร${bank.name}` : userData.bank_code || "บัญชีของฉัน"}</div>
                    <div className={styles.bankAcc}>
                      {maskAccount(userData.bank_account)}
                      {userData.bank_name ? ` (${userData.bank_name})` : ""}
                    </div>
                  </div>
                </>
              ) : (
                <div className={styles.bankText}><div className={styles.bankAcc}>กำลังโหลดข้อมูลบัญชี…</div></div>
              )}
            </div>
          </div>

          <div className={styles.field}>
            <label htmlFor="withdraw-amount" className={styles.fieldTitle}>จำนวนเงินที่ต้องการถอน</label>
            <div className={styles.amountBox}>
              <input
                id="withdraw-amount"
                className={styles.amountInput}
                inputMode="decimal"
                type="text"
                autoComplete="off"
                placeholder="0.00"
                value={amount}
                onChange={(e) => onAmountChange(e.target.value.replace(/[^0-9.]/g, ""))}
              />
              <span className={styles.amountUnit}>฿</span>
            </div>
            <p className={styles.hint}>ขั้นต่ำ {minWithdraw.toLocaleString()} บาท / สูงสุด {maxWithdraw.toLocaleString()} บาท ต่อครั้ง</p>
          </div>

          {amounts.length > 0 && (
            <div className={styles.quick}>
              {amounts.map((val) => (
                <button key={val} type="button" className={styles.quickBtn} onClick={() => onAddAmount(val)}>
                  +{val.toLocaleString()}
                </button>
              ))}
            </div>
          )}

          <div className={styles.actions}>
            <button type="submit" className={styles.confirm} disabled={loading || !amount}>
              {loading ? "กำลังดำเนินการ..." : "ยืนยันการถอน"}
            </button>
            <button type="button" className={styles.cancel} onClick={onCancel} disabled={loading}>
              ยกเลิก
            </button>
          </div>

          <div className={styles.terms}>
            <div className={styles.termsTitle}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" /></svg>
              เงื่อนไขการถอนเงิน
            </div>
            <ul className={styles.termsList}>
              <li>ถอนขั้นต่ำ {minWithdraw.toLocaleString()} บาท</li>
              <li>สูงสุดต่อครั้ง {maxWithdraw.toLocaleString()} บาท</li>
              <li>เงินจะโอนเข้าบัญชีที่ลงทะเบียนไว้เท่านั้น</li>
              <li>หากมีโปรโมชันที่ยังทำเทิร์นไม่ครบ ระบบจะยังไม่ให้ถอน</li>
            </ul>
          </div>
        </section>

        {/* ── right: latest withdrawals ── */}
        <section className={`${styles.card} ${styles.historyCard}`} aria-label="ประวัติการถอนเงินล่าสุด">
          <div className={styles.historyHead}>
            <span className={styles.historyTitle}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
              ประวัติการถอนเงิน
            </span>
            <Link href="/history" className={styles.viewAll}>
              ดูทั้งหมด
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
            </Link>
          </div>

          {historyState === "loading" && shown.length === 0 ? (
            <p className={styles.empty}>กำลังโหลด…</p>
          ) : historyState === "error" && shown.length === 0 ? (
            <p className={styles.empty}>
              โหลดประวัติไม่สำเร็จ{" "}
              <button type="button" className={styles.retry} onClick={() => sync()}>ลองอีกครั้ง</button>
            </p>
          ) : recent.length === 0 ? (
            <p className={styles.empty}>ยังไม่มีรายการถอนเงิน</p>
          ) : (
            <>
              {/* desktop table */}
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>วันที่ / เวลา</th>
                    <th className={styles.num}>จำนวนเงิน</th>
                    <th>เลขอ้างอิง</th>
                    <th className={styles.center}>สถานะ</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((r) => {
                    const dt = formatThaiDateTime(r.created_at);
                    const v = withdrawStatusView(r.status);
                    return (
                      <tr key={r.id}>
                        <td>
                          <div className={styles.date}>{dt.date}</div>
                          <div className={styles.time}>{dt.time}</div>
                        </td>
                        <td className={`${styles.num} ${styles.amount}`}><span className={styles.baht}>฿</span>{formatBaht(r.amount)}</td>
                        <td className={styles.ref}>{r.reference_id || "-"}</td>
                        <td className={styles.center}>
                          <StatusBadge status={r.status} />
                          {v.note && <div className={styles.statusNote}>{v.note}</div>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* mobile list */}
              <ul className={styles.list}>
                {recent.map((r) => {
                  const dt = formatThaiDateTime(r.created_at);
                  const v = withdrawStatusView(r.status);
                  return (
                    <li key={r.id} className={styles.item}>
                      <div className={styles.itemMain}>
                        <div className={styles.amount}><span className={styles.baht}>฿</span>{formatBaht(r.amount)}</div>
                        <div className={styles.itemMeta}>{dt.date} {dt.time}</div>
                        {r.reference_id && <div className={styles.itemRef}>{r.reference_id}</div>}
                      </div>
                      <div className={styles.itemSide}>
                        <StatusBadge status={r.status} />
                        {v.note && <div className={styles.statusNote}>{v.note}</div>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
