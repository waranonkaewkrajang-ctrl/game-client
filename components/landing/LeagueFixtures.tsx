"use client";

import { useEffect, useId, useMemo, useState, type KeyboardEvent } from "react";
import type { CalendarFeed } from "@/lib/live-football/calendar";
import { FIXTURE_LEAGUES, PER_VIEW, fixtureCounts, inLeague, upcomingFixtures, type FixtureLeague } from "@/lib/live-football/fixtures-view";
import styles from "@/app/landing.module.css";

/** fixtures only (teams, logos, Thai kick-off time, status) — no scores, no video */
const LEAGUES = FIXTURE_LEAGUES;
type LeagueCode = FixtureLeague;

const REFRESH_MS = 60_000; // reads our server cache (no upstream call per visitor)

const dayFmt = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", weekday: "short", day: "numeric", month: "short" });
const timeFmt = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", hour12: false });

function relative(startsAt: string, now: number, status: string) {
  if (status === "กำลังแข่งขัน") return { text: "กำลังแข่ง", live: true };
  const diff = Date.parse(startsAt) - now;
  if (diff <= 0) return { text: "ถึงเวลาเตะ", live: false };
  const h = Math.floor(diff / 3600_000);
  if (h >= 24) return { text: `อีก ${Math.floor(h / 24)} วัน`, live: false };
  if (h >= 1) return { text: `อีก ${h} ชม.`, live: false };
  return { text: `อีก ${Math.max(1, Math.round(diff / 60_000))} นาที`, live: false };
}

function Crest({ src, name }: { src: string | null; name: string }) {
  if (!src) return <span className={styles.crestFallback} aria-hidden="true">{name.slice(0, 1)}</span>;
  // eslint-disable-next-line @next/next/no-img-element -- remote crest from the fixture provider CDN (optimizer is local-only by config)
  return <img src={src} alt="" width={36} height={36} loading="lazy" decoding="async" className={styles.crest} />;
}

export default function LeagueFixtures({ initial, monthly, counts: initialCounts }: {
  initial: CalendarFeed | null; monthly: boolean; counts?: Record<FixtureLeague, number>;
}) {
  const [feed, setFeed] = useState(initial);
  // the page carries only each tab's first view (+ full-month counts); the full month follows in the background
  const [partial, setPartial] = useState(!!initialCounts);
  const [failed, setFailed] = useState(false);
  const [league, setLeague] = useState<LeagueCode>("all");
  // WAI-ARIA Tabs pattern: each tab controls the one panel; the panel is labelled by the selected tab
  const baseId = useId();
  const tabId = (i: number) => `${baseId}-tab-${i}`;
  const panelId = `${baseId}-panel`;
  const selectedIndex = LEAGUES.findIndex((l) => l.code === league);
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const last = LEAGUES.length - 1;
    const next = e.key === "ArrowRight" ? (selectedIndex === last ? 0 : selectedIndex + 1)
      : e.key === "ArrowLeft" ? (selectedIndex === 0 ? last : selectedIndex - 1)
      : e.key === "Home" ? 0 : e.key === "End" ? last : -1;
    if (next < 0) return;
    e.preventDefault();
    setLeague(LEAGUES[next].code);
    document.getElementById(tabId(next))?.focus();
  };
  // `now` only exists after mount so server HTML and first client render match
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    const tick = () => alive && setNow(Date.now());
    const read = (path: string) =>
      fetch(path).then((r) => (r.ok ? r.json() : null)).catch(() => null) as Promise<CalendarFeed | null>;
    // the month's calendar (same source as /live); today's provider programme only when it is unavailable
    const load = async () => {
      const month = await read("/api/live-football/calendar");
      const fresh = month?.matches?.length && Date.now() - month.updatedAt < 15 * 60_000;
      const data = fresh ? month : await read("/api/live-football/fixtures");
      if (!alive) return;
      if (data?.matches) { setFeed(data); setPartial(false); setFailed(false); } else setFailed(true);
    };
    tick();
    // nothing usable from the server → load now; a first view → fetch the full month right after hydration
    const first = setTimeout(load, !initial || !monthly ? 0 : 300);
    const clock = setInterval(tick, 30_000);
    const refresh = setInterval(load, REFRESH_MS);
    return () => { alive = false; clearTimeout(first); clearInterval(clock); clearInterval(refresh); };
  }, [initial, monthly]);

  const list = useMemo(() => {
    if (!feed) return [];
    const ref = now ?? feed.updatedAt;
    return inLeague(upcomingFixtures(feed.matches, ref), league).slice(0, PER_VIEW);
  }, [feed, league, now]);

  const counts = useMemo(() => {
    if (partial && initialCounts) return initialCounts;
    return feed ? fixtureCounts(feed.matches, now ?? feed.updatedAt) : null;
  }, [feed, now, partial, initialCounts]);

  return (
    <div className={styles.fixtures}>
      <div className={styles.fixtureTabs} role="tablist" aria-label="เลือกลีก" onKeyDown={onTabKey}>
        {LEAGUES.map((l, i) => (
          <button
            key={l.code}
            id={tabId(i)}
            type="button"
            role="tab"
            aria-selected={league === l.code}
            aria-controls={panelId}
            tabIndex={league === l.code ? 0 : -1}
            onClick={() => setLeague(l.code)}
          >
            {l.label}
            <span>{counts?.[l.code] ?? 0}</span>
          </button>
        ))}
      </div>

      <div role="tabpanel" id={panelId} aria-labelledby={tabId(selectedIndex)}>
      {!feed || (partial && league !== "all") ? (
        <p className={styles.fixtureEmpty}>{failed ? "ยังโหลดโปรแกรมการแข่งขันไม่ได้ในขณะนี้ ระบบจะลองใหม่อัตโนมัติ" : "กำลังโหลดโปรแกรมการแข่งขัน…"}</p>
      ) : list.length === 0 ? (
        <p className={styles.fixtureEmpty}>ยังไม่มีคู่ที่กำลังจะแข่งสำหรับลีกที่เลือก</p>
      ) : (
        <ol className={styles.fixtureList}>
          {list.map((m, i) => {
            const day = dayFmt.format(Date.parse(m.startsAt));
            const header = i === 0 || dayFmt.format(Date.parse(list[i - 1].startsAt)) !== day ? day : null;
            const rel = now ? relative(m.startsAt, now, m.status) : null;
            return (
              <li key={m.id}>
                {header && <p className={styles.fixtureDay}>{header}</p>}
                <div className={`${styles.fixtureRow} ${rel?.live ? styles.fixtureLive : ""}`}>
                  <span className={styles.fixtureLeague}>{m.league}</span>
                  <span className={styles.team}><span>{m.home}</span><Crest src={m.homeLogo} name={m.home} /></span>
                  <span className={styles.kickoff}>
                    <strong>{m.timeConfirmed ? timeFmt.format(Date.parse(m.startsAt)) : "รอเวลา"}</strong>
                    <small>{rel ? rel.text : "เวลาไทย"}</small>
                  </span>
                  <span className={`${styles.team} ${styles.away}`}><Crest src={m.awayLogo} name={m.away} /><span>{m.away}</span></span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      </div>
    </div>
  );
}
