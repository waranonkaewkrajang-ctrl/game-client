import type { CalendarMatch } from "@/lib/live-football/calendar";
import { thDay, thTime } from "@/lib/football-pages";
import styles from "@/app/landing.module.css";

function Crest({ src, name }: { src: string | null; name: string }) {
  if (!src) return <span className={styles.crestFallback} aria-hidden="true">{name.slice(0, 1)}</span>;
  // eslint-disable-next-line @next/next/no-img-element -- remote crest from the fixture provider CDN (optimizer is local-only by config)
  return <img src={src} alt="" width={36} height={36} loading="lazy" decoding="async" className={styles.crest} />;
}

/** Server-rendered fixture rows, same look as the homepage fixture tabs. Fixtures only — no scores, no video. */
export default function FixtureTable({ matches, empty, showLeague = true }: { matches: CalendarMatch[]; empty: string; showLeague?: boolean }) {
  if (!matches.length) return <div className={styles.fixtures}><p className={styles.fixtureEmpty}>{empty}</p></div>;
  return (
    <div className={styles.fixtures}>
      <ol className={styles.fixtureList}>
        {matches.map((m, i) => {
          const day = thDay(m.startsAt);
          const header = i === 0 || thDay(matches[i - 1].startsAt) !== day ? day : null;
          const live = m.status === "กำลังแข่งขัน";
          return (
            <li key={m.id}>
              {header && <h3 className={styles.fixtureDay}>{header}</h3>}
              <div className={`${styles.fixtureRow} ${live ? styles.fixtureLive : ""}`}>
                <span className={styles.fixtureLeague}>{showLeague ? m.league : ""}</span>
                <span className={styles.team}><span>{m.home}</span><Crest src={m.homeLogo} name={m.home} /></span>
                <span className={styles.kickoff}>
                  <strong>{m.timeConfirmed ? thTime(m.startsAt) : "รอเวลา"}</strong>
                  <small>{live ? "กำลังแข่ง" : "เวลาไทย"}</small>
                </span>
                <span className={`${styles.team} ${styles.away}`}><Crest src={m.awayLogo} name={m.away} /><span>{m.away}</span></span>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
