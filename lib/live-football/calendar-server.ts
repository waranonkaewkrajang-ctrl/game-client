import 'server-only';
import { calendarDay, calendarLeagues, parseCalendar } from './calendar';
import type { CalendarFeed } from './calendar';

type Store = { month: string; feed?: CalendarFeed; attempted: number; pending?: Promise<CalendarFeed> };
const globalCache = globalThis as typeof globalThis & { __snakeCalendar?: Store; __snakeCalendarWarmer?: ReturnType<typeof setInterval> };
// Fixtures must stay current (kick-off changes, live/finished status): refresh every 2 minutes, served
// stale-while-revalidate so no visitor waits; the 30 s warmer keeps it fresh even with no traffic.
const TTL = 2 * 60_000;

async function fetchCalendar(code: string, label: string, dates: string, month: string) {
  // site.api.espn.com refuses this server (Akamai 403); site.web.api.espn.com serves the same scoreboard API.
  const response = await fetch(`https://site.web.api.espn.com/apis/site/v2/sports/soccer/${code}/scoreboard?dates=${dates}&limit=1000`, {
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    console.warn('[live-football/calendar] ESPN HTTP', response.status, { code, dates });
    throw new Error(label);
  }
  return parseCalendar(await response.json(), label, month);
}

export async function footballCalendar(): Promise<CalendarFeed> {
  const now = Date.now();
  const month = calendarDay(now).slice(0, 7);
  if (globalCache.__snakeCalendar?.month !== month) globalCache.__snakeCalendar = { month, attempted: 0 };
  const store = globalCache.__snakeCalendar;
  // Keep the cache warm without visitors: every 30 s, a call that finds it expired refreshes it.
  globalCache.__snakeCalendarWarmer ??= setInterval(() => { footballCalendar().catch(() => {}); }, 30_000);
  globalCache.__snakeCalendarWarmer.unref?.();
  // Stale-while-revalidate: a refresh in progress never makes a visitor wait when a feed exists.
  if (store.pending) return store.feed ?? store.pending;
  if (store.feed && now - store.attempted < TTL) return store.feed;
  if (!store.feed && now - store.attempted < 60_000) throw new Error('Retry later');
  store.attempted = now;

  const monthQuery = month.replace('-', '');
  // Bangkok midnight falls on the previous UTC date used by the ESPN scoreboard.
  const boundaryQuery = new Date(`${month}-01T00:00:00+07:00`).toISOString().slice(0, 10).replaceAll('-', '');
  store.pending = (async () => {
    const results = await Promise.all(Object.entries(calendarLeagues).map(async ([code, label]) => ({
      label,
      sources: await Promise.allSettled([
        fetchCalendar(code, label, boundaryQuery, month),
        fetchCalendar(code, label, monthQuery, month),
      ]),
    })));
    const unavailable = results.filter(result => result.sources.some(source => source.status === 'rejected'))
      .map(result => result.label);
    if (results.every(result => result.sources.every(source => source.status === 'rejected'))) {
      if (store.feed) return store.feed = { ...store.feed, unavailable };
      throw new Error('Calendar unavailable');
    }
    const matches = new Map<string, CalendarFeed['matches'][number]>();
    for (const { label, sources } of results) {
      if (sources.some(source => source.status === 'rejected')) {
        for (const match of store.feed?.matches ?? []) {
          if (match.league !== label) continue;
          const utcDay = new Date(match.startsAt).toISOString().slice(0, 10).replaceAll('-', '');
          const source = utcDay === boundaryQuery ? sources[0] : sources[1];
          if (source.status === 'rejected') matches.set(match.id, match);
        }
      }
      for (const source of sources) {
        if (source.status === 'fulfilled') {
          for (const match of source.value) matches.set(match.id, match);
        }
      }
    }
    store.feed = {
      month,
      matches: [...matches.values()].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)),
      updatedAt: Date.now(),
      unavailable,
    };
    return store.feed;
  })();
  const pending = store.pending;
  const settle = () => { if (store.pending === pending) store.pending = undefined; };
  pending.then(settle, settle);
  // Serve the current month's previous feed at once; only a cold cache waits for the upstream.
  return store.feed ?? pending;
}
