import { homeFixtures } from '@/lib/live-football/fixtures-server';
export const runtime = 'nodejs';
export async function GET() {
  try { return Response.json(await homeFixtures(), { headers: { 'Cache-Control': 'public, max-age=60' } }); }
  catch { return Response.json({ error: 'ยังโหลดโปรแกรมการแข่งขันไม่ได้' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
