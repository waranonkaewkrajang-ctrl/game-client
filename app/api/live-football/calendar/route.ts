import { footballCalendar } from '@/lib/live-football/calendar-server';
export const runtime = 'nodejs';
export async function GET() {
  const headers = { 'Cache-Control': 'no-store' };
  try { return Response.json(await footballCalendar(), { headers }); }
  catch (error) {
    // 'Retry later' is the 60 s back-off after a logged failure; don't repeat it on every request.
    const reason = error instanceof Error ? error.message : String(error);
    if (reason !== 'Retry later') console.warn('[live-football/calendar] 503', reason);
    return Response.json({ error: 'ยังโหลดโปรแกรมเดือนนี้ไม่ได้' }, { status: 503, headers });
  }
}
