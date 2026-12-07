import 'server-only';
import { calendarDay, calendarLeagues } from './calendar';
import type { CalendarFeed, CalendarMatch } from './calendar';
import { leagueCode } from './matching';
import { isFinished, parseFeed } from './model';

/**
 * Homepage fixtures from the stream provider's public programme feed (the same source as /live's list).
 * Fixture metadata only — no player links are minted here. Two upstream requests per minute at most, shared by
 * every visitor; a cached feed is served immediately and refreshed in the background so the page never waits.
 */
const ORIGIN = 'https://api-streaming-channels.askmebet.live';
const TTL = 60_000;
const RETRY = 60_000;
type Store = { feed?: CalendarFeed; attempted: number; pending?: Promise<CalendarFeed> };
const shared = globalThis as typeof globalThis & { __snakeHomeFixtures?: Store };
const store: Store = shared.__snakeHomeFixtures ??= { attempted: 0 };

async function read(path: string): Promise<unknown> {
  const response = await fetch(ORIGIN + path, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('Fixture source unavailable');
  return response.json();
}

function refresh(): Promise<CalendarFeed> {
  store.attempted = Date.now();
  store.pending ??= (async () => {
    const [today, live] = await Promise.allSettled([
      read('/matches-streaming-channel/soccer/today'),
      read('/matches-streaming-channel/soccer/live'),
    ]);
    if (today.status === 'rejected') throw today.reason;
    const liveIds = new Set(live.status === 'fulfilled' ? parseFeed(live.value).map(m => m.id) : []);
    const now = Date.now();
    const matches: CalendarMatch[] = parseFeed(today.value).flatMap(m => {
      const code = leagueCode(m.leagueEn || m.league) as keyof typeof calendarLeagues | undefined;
      const stamp = Date.parse(m.startsAt);
      if (!code || !/(?:Z|[+-]\d{2}:\d{2})$/i.test(m.startsAt) || !Number.isFinite(stamp) || !m.home || !m.away) return [];
      const status = isFinished(m.clock) ? 'จบการแข่งขัน'
        : liveIds.has(m.id) || m.clock ? 'กำลังแข่งขัน' : 'ยังไม่เริ่มแข่ง';
      return [{ id: `amb:${m.id}`, home: m.home, away: m.away, homeLogo: m.homeLogo, awayLogo: m.awayLogo,
        league: calendarLeagues[code], leagueCode: code, startsAt: m.startsAt, day: calendarDay(stamp), status, timeConfirmed: true }];
    }).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
    return store.feed = { month: calendarDay(now).slice(0, 7), matches, updatedAt: now, unavailable: [] };
  })().finally(() => { store.pending = undefined; });
  return store.pending;
}

export async function homeFixtures(): Promise<CalendarFeed> {
  const age = Date.now() - store.attempted;
  if (store.feed) {
    // stale-while-revalidate: never make a visitor wait for the upstream once a feed exists
    if (age >= TTL && !store.pending) refresh().catch(() => {});
    return store.feed;
  }
  if (store.pending) return store.pending;
  if (store.attempted && age < RETRY) throw new Error('Retry later');
  return refresh();
}
