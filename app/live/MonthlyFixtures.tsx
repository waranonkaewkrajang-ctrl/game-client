'use client';
import { useEffect, useState } from 'react';
import { calendarDay } from '@/lib/live-football/calendar';
import type { CalendarFeed } from '@/lib/live-football/calendar';

export function useMonthlyCalendar() {
  const [feed, setFeed] = useState<CalendarFeed | null>(null);
  const [error, setError] = useState(false);
  const [today, setToday] = useState('');
  // true once the first request has finished either way, so /live can show its list complete at once
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    // Server and browser clocks can disagree for a few seconds at Bangkok midnight. When the month we
    // receive is not the browser's month, retry soon (30 s, doubling up to the normal interval) instead of
    // leaving the table empty until the next regular refresh.
    let monthMismatches = 0;
    async function update() {
      if (!active) return;
      if (document.visibilityState === 'hidden') { timer = setTimeout(update, 10_000); return; }
      const day = calendarDay(Date.now());
      setToday(day);
      const nextMidnight = Date.parse(`${day}T00:00:00+07:00`) + 24 * 60 * 60_000;
      let delay = 2 * 60_000; // reads our server cache, which refreshes from ESPN every 2 min
      try {
        const response = await fetch('/api/live-football/calendar', { cache: 'no-store', signal: abort.signal });
        if (!response.ok) throw new Error('Calendar unavailable');
        const data: CalendarFeed = await response.json();
        if (!active) return;
        if (data.month === calendarDay(Date.now()).slice(0, 7)) { monthMismatches = 0; setFeed(data); setError(false); }
        else delay = Math.min(delay, 30_000 * 2 ** monthMismatches++);
      } catch { if (active) setError(true); }
      finally {
        if (active) setSettled(true);
        if (active) timer = setTimeout(update, Math.max(0, Math.min(delay, nextMidnight - Date.now())));
      }
    }
    void update();
    return () => { active = false; abort.abort(); clearTimeout(timer); };
  }, []);
  return { feed: feed?.month === today.slice(0, 7) ? feed : null, error, today, settled };
}
