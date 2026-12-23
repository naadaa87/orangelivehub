/** /api/my/* — 로그인한 회원 본인의 신청 내역, 관심 방송, 방송 성과 */
import { handle, json, db, body, fail, needUser, parse, str } from '../../_lib/core.js';

export const onRequest = handle(async ({ request, env, params }) => {
  const DB = await db(env);
  const u = await needUser(DB, request);

  if (params.what === 'overview' && request.method === 'GET') {
    // 이메일이 같다는 이유로는 보여주지 않습니다. 로그인한 상태로 접수한 건만 본인 것으로 봅니다.
    const [leads, favs, shows] = await DB.batch([
      DB.prepare(`SELECT ref_no, kind, state, payload, created_at FROM leads WHERE user_id = ? ORDER BY id DESC LIMIT 50`).bind(u.id),
      DB.prepare(`SELECT broadcast_id FROM favorites WHERE user_id = ?`).bind(u.id),
      DB.prepare(
        `SELECT b.id, b.title, b.date, b.start_time AS start, b.end_time AS "end", b.studio, b.status, b.is_plan AS plan,
                SUM(r.viewers) AS viewers, SUM(r.orders) AS orders, SUM(r.gmv) AS gmv, SUM(r.refund) AS refund, COUNT(r.channel) AS has
         FROM broadcasts b LEFT JOIN broadcast_results r ON r.broadcast_id = b.id
         WHERE b.seller_user_id = ? GROUP BY b.id ORDER BY b.date DESC LIMIT 50`).bind(u.id)
    ]);
    return json({
      leads: leads.results.map((l) => ({ ...l, payload: undefined, title: parse(l.payload, {}).title || '' })),
      favorites: favs.results.map((f) => f.broadcast_id),
      broadcasts: u.role === 'seller' ? shows.results : []
    });
  }

  if (params.what === 'favorites' && request.method === 'POST') {
    const d = await body(request), id = str(d.id, 20);
    if (!/^[\w-]{3,20}$/.test(id)) fail(400, 'bad_id', '방송을 찾을 수 없습니다.');
    if (d.on) {
      await DB.prepare(`INSERT OR IGNORE INTO favorites (user_id, broadcast_id)
        SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM favorites WHERE user_id = ?1) < 200`).bind(u.id, id).run();
    } else await DB.prepare(`DELETE FROM favorites WHERE user_id = ? AND broadcast_id = ?`).bind(u.id, id).run();
    return json({ ok: true, on: !!d.on });
  }
  fail(404, 'not_found', '없는 주소입니다.');
});
