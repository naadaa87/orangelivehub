/** 편성 조회 — 공개 화면과 관리자 화면이 같은 모양을 씁니다. */
import { parse } from './core.js';
const DOW = ['일', '월', '화', '수', '목', '금', '토'];

export async function loadBroadcasts(DB, { where = [], bind = [], limit = 300, order = 'ASC', admin = false } = {}) {
  const { results } = await DB.prepare(
    `SELECT b.*, (SELECT json_group_array(json_object('channel', c.channel, 'url', c.watch_url, 'verified', c.verified_at, 'source', c.source))
                  FROM broadcast_channels c WHERE c.broadcast_id = b.id) AS chs
     FROM broadcasts b ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY b.date ${order}, b.start_time ${order} LIMIT ?`
  ).bind(...bind, limit).all();

  return results.map((r) => {
    const chs = parse(r.chs, []);
    const b = {
      id: r.id, date: r.date, dow: DOW[new Date(r.date + 'T00:00:00Z').getUTCDay()],
      start: r.start_time, end: r.end_time, title: r.title, cat: r.category,
      host: r.host || '', hostRole: r.host_role || '', seller: r.seller || '', studio: r.studio || '',
      thumb: r.thumb || 'studio-set.webp', lineup: parse(r.lineup, []), note: r.note || '',
      status: r.status, plan: !!r.is_plan,
      channels: chs.map((c) => c.channel),
      // 담당자가 확인한 링크만 공개합니다.
      channelLinks: Object.fromEntries(chs.filter((c) => c.url && (admin || c.verified)).map((c) => [c.channel, c.url]))
    };
    if (admin) {
      b.sellerUserId = r.seller_user_id;
      b.verified = chs.filter((c) => c.verified).map((c) => c.channel);
    }
    return b;
  });
}
