import type { CalendarFeed, CalendarMatch } from './calendar';

/** Homepage league tabs. Shared by the server (first view) and the client component. */
export const FIXTURE_LEAGUES = [
  { code: 'all', label: 'ทั้งหมด' },
  { code: 'eng.1', label: 'พรีเมียร์ลีก' },
  { code: 'esp.1', label: 'ลาลีกา' },
  { code: 'ita.1', label: 'เซเรียอา' },
  { code: 'ger.1', label: 'บุนเดสลีกา' },
  { code: 'uefa.champions', label: 'UCL' },
] as const;
export type FixtureLeague = (typeof FIXTURE_LEAGUES)[number]['code'];

export const LIVE_WINDOW_MS = 2.5 * 3600_000;
export const PER_VIEW = 8;

export function upcomingFixtures(matches: CalendarMatch[], now: number): CalendarMatch[] {
  return matches.filter((m) => {
    if (m.status === 'จบการแข่งขัน' || m.status.startsWith('เลื่อน')) return false;
    return Date.parse(m.startsAt) > now - LIVE_WINDOW_MS;
  });
}

export function inLeague(matches: CalendarMatch[], league: FixtureLeague): CalendarMatch[] {
  return league === 'all' ? matches : matches.filter((m) => m.leagueCode === league);
}

export function fixtureCounts(matches: CalendarMatch[], now: number): Record<FixtureLeague, number> {
  const base = upcomingFixtures(matches, now);
  return Object.fromEntries(FIXTURE_LEAGUES.map((l) => [l.code, inLeague(base, l.code).length])) as Record<FixtureLeague, number>;
}

/**
 * What the homepage server-renders: the 'all' tab's first PER_VIEW fixtures (the rows on screen) plus every
 * tab's full-month count. Embedding only what is visible keeps the render as cheap as before; the browser
 * fetches the full month from the warm server cache right after the page settles, for the other tabs.
 */
export function firstView(feed: CalendarFeed, now: number): { feed: CalendarFeed; counts: Record<FixtureLeague, number> } {
  const visible = upcomingFixtures(feed.matches, now).slice(0, PER_VIEW);
  return { feed: { ...feed, matches: visible }, counts: fixtureCounts(feed.matches, now) };
}
