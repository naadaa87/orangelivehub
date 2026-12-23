/**
 * GET /api/site — 홈페이지가 열릴 때 읽는 운영 설정과 편성
 * managed 가 false 면(관리자에서 편성을 한 번도 등록하지 않음) 화면은 data.js 의 편성을 그대로 씁니다.
 */
import { handle, json, db } from '../_lib/core.js';
import { loadBroadcasts } from '../_lib/broadcasts.js';

export const onRequestGet = handle(async ({ env }) => {
  const DB = await db(env);
  const [s, n] = await DB.batch([
    DB.prepare(`SELECT k, v FROM settings`),
    DB.prepare(`SELECT COUNT(*) AS n FROM broadcasts`)
  ]);
  const managed = n.results[0].n > 0;
  // 지난 방송은 60일 치만 내보냅니다.
  const broadcasts = managed
    ? await loadBroadcasts(DB, { where: [`b.status <> 'canceled'`, `b.date >= date('now', '+9 hours', '-60 days')`] })
    : [];
  return json({ settings: Object.fromEntries(s.results.map((r) => [r.k, r.v])), managed, broadcasts },
    200, { 'cache-control': 'public, max-age=30' });
});
