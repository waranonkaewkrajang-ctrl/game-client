/**
 * Runs once when the Next.js server starts. Warms the football fixture caches in the background so the
 * first visitors after a deploy or restart already get the full month instead of a fallback. Not awaited:
 * server start-up never waits on an upstream.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  void (async () => {
    try {
      const [{ footballCalendar }, { homeFixtures }, { footballProgrammes }] = await Promise.all([
        import('./lib/live-football/calendar-server'),
        import('./lib/live-football/fixtures-server'),
        import('./lib/live-football/schedule-server'),
      ]);
      await Promise.allSettled([footballCalendar(), homeFixtures(), footballProgrammes()]);
      // The /live programme refreshes on demand once a minute; refreshing it from here every 30 s means a
      // visitor almost never has to be the one who waits for the provider (its own logic is unchanged).
      setInterval(() => { footballProgrammes().catch(() => {}); homeFixtures().catch(() => {}); }, 30_000).unref?.();
    } catch (error) {
      console.warn('[live-football] cache warm-up skipped', error instanceof Error ? error.message : error);
    }
  })();
}
