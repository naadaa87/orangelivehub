/** GET /api/broadcasts?from=&to=&cat=&channel= — 공개 편성 목록 */
import { handle, json, db, isDate, today } from '../_lib/core.js';
import { loadBroadcasts } from '../_lib/broadcasts.js';

export const onRequestGet = handle(async ({ request, env }) => {
  const DB = await db(env);
  const q = new URL(request.url).searchParams;
  const where = [`b.status <> 'canceled'`], bind = [];
  if (isDate(q.get('from') || '')) { where.push('b.date >= ?'); bind.push(q.get('from')); }
  if (isDate(q.get('to') || '')) { where.push('b.date <= ?'); bind.push(q.get('to')); }
  if (q.get('cat')) { where.push('b.category = ?'); bind.push(q.get('cat')); }
  if (q.get('channel')) {
    where.push('EXISTS (SELECT 1 FROM broadcast_channels c WHERE c.broadcast_id = b.id AND c.channel = ?)');
    bind.push(q.get('channel'));
  }
  const broadcasts = await loadBroadcasts(DB, { where, bind });
  return json({ asOf: today(), count: broadcasts.length, broadcasts }, 200, { 'cache-control': 'public, max-age=60' });
});
