import type { CalendarFeed, CalendarMatch } from './live-football/calendar';
import { upcomingFixtures } from './live-football/fixtures-view';

/** Public, indexable fixture pages: one per league from the month calendar the homepage and /live already use. */
export const FOOTBALL_PAGES = [
  { slug: 'premier-league', code: 'eng.1', name: 'พรีเมียร์ลีก', full: 'พรีเมียร์ลีก อังกฤษ', en: 'Premier League' },
  { slug: 'la-liga', code: 'esp.1', name: 'ลาลีกา', full: 'ลาลีกา สเปน', en: 'La Liga' },
  { slug: 'serie-a', code: 'ita.1', name: 'เซเรียอา', full: 'เซเรียอา อิตาลี', en: 'Serie A' },
  { slug: 'bundesliga', code: 'ger.1', name: 'บุนเดสลีกา', full: 'บุนเดสลีกา เยอรมนี', en: 'Bundesliga' },
  { slug: 'champions-league', code: 'uefa.champions', name: 'ยูฟ่า แชมเปียนส์ลีก', full: 'ยูฟ่า แชมเปียนส์ลีก', en: 'UEFA Champions League' },
] as const;
export type FootballPage = (typeof FOOTBALL_PAGES)[number];

export const footballPage = (slug: string) => FOOTBALL_PAGES.find((p) => p.slug === slug);

const TZ = 'Asia/Bangkok';
export const thMonth = (now: number) => new Intl.DateTimeFormat('th-TH', { timeZone: TZ, month: 'long', year: 'numeric' }).format(now);
export const thDay = (iso: string) => new Intl.DateTimeFormat('th-TH', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(Date.parse(iso));
export const thTime = (iso: string) => new Intl.DateTimeFormat('th-TH', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(Date.parse(iso));

/** "Tonight" the way Thai fans mean it: from now until noon tomorrow (Bangkok), so 02:00 kick-offs count. */
export function tonight(matches: CalendarMatch[], now: number): CalendarMatch[] {
  const bkk = new Date(now + 7 * 3600_000);
  const noonTomorrow = Date.UTC(bkk.getUTCFullYear(), bkk.getUTCMonth(), bkk.getUTCDate() + 1, 12 - 7);
  return upcomingFixtures(matches, now).filter((m) => Date.parse(m.startsAt) < noonTomorrow);
}

export function leagueSummary(feed: CalendarFeed, code: string, now: number) {
  const all = feed.matches.filter((m) => m.leagueCode === code);
  const upcoming = upcomingFixtures(all, now);
  return { total: all.length, upcoming, played: all.filter((m) => m.status === 'จบการแข่งขัน').length, next: upcoming[0] };
}

/** The warm month calendar (served from memory) and the render time; waits at most 3 s on a cold start. */
export async function monthCalendar(): Promise<{ feed: CalendarFeed | null; now: number }> {
  const { footballCalendar } = await import('./live-football/calendar-server');
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000));
  const feed = await Promise.race([footballCalendar().catch(() => null), timeout]);
  return { feed: feed?.matches.length ? feed : null, now: Date.now() };
}
