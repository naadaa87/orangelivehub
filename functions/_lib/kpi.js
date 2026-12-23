/** KPI 계산. 날짜는 모두 한국시간 기준이며, 실제로 쌓인 기록만 집계합니다. */
import { today } from './core.js';

export const METRICS = ['visitor', 'signup', 'seller_lead', 'broadcast', 'viewers', 'orders', 'gmv'];
export const ROOMS = ['STUDIO A', 'STUDIO B', 'BOOTH C'];
const OPEN_HOURS = 13; // 스튜디오 운영 09:00~22:00
const KST = (c) => `date(${c}, '+9 hours')`;
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
/** 방송이 끝난 시점 이후인지 판단하는 SQL 조건 */
const ENDED = `(b.date || ' ' || b.end_time) <= strftime('%Y-%m-%d %H:%M', 'now', '+9 hours')`;

async function totals(DB, from, to) {
  const [st, us, ld, bc, rs, bk] = (await DB.batch([
    DB.prepare(`SELECT metric, SUM(n) AS n FROM stats_daily WHERE date BETWEEN ? AND ? GROUP BY metric`).bind(from, to),
    DB.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(role = 'seller'), 0) AS sellers FROM users
                WHERE role IN ('member','seller') AND ${KST('created_at')} BETWEEN ? AND ?`).bind(from, to),
    DB.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(kind = 'seller'), 0) AS seller,
                  COALESCE(SUM(kind <> 'notify'), 0) AS work, COALESCE(SUM(kind <> 'notify' AND state IN ('done','rejected')), 0) AS closed,
                  AVG(CASE WHEN handled_at IS NOT NULL THEN (julianday(handled_at) - julianday(created_at)) * 24 END) AS hours
                FROM leads WHERE ${KST('created_at')} BETWEEN ? AND ?`).bind(from, to),
    DB.prepare(`SELECT COUNT(*) AS n FROM broadcasts b WHERE status <> 'canceled' AND is_plan = 0 AND ${ENDED} AND date BETWEEN ? AND ?`).bind(from, to),
    DB.prepare(`SELECT COUNT(DISTINCT r.broadcast_id) AS n, COALESCE(SUM(viewers),0) AS viewers, COALESCE(SUM(orders),0) AS orders,
                  COALESCE(SUM(gmv),0) AS gmv, COALESCE(SUM(refund),0) AS refund, COALESCE(SUM(cost),0) AS cost
                FROM broadcast_results r JOIN broadcasts b ON b.id = r.broadcast_id WHERE b.date BETWEEN ? AND ?`).bind(from, to),
    DB.prepare(`SELECT studio AS room, start_time AS s, end_time AS e FROM broadcasts WHERE status <> 'canceled' AND is_plan = 0 AND date BETWEEN ?1 AND ?2
                UNION ALL SELECT room, start_time, end_time FROM bookings WHERE status = 'confirmed' AND date BETWEEN ?1 AND ?2`).bind(from, to)
  ])).map((r) => r.results);

  const s = Object.fromEntries(st.map((r) => [r.metric, r.n]));
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;
  const rooms = Object.fromEntries(ROOMS.map((r) => [r, 0]));
  for (const x of bk) if (x.room in rooms) rooms[x.room] += Math.max(0, mins(x.e) - mins(x.s)) / 60;
  const r = rs[0];
  return {
    visitor: s.visitor || 0, pageview: s.pageview || 0, channel_click: s.channel_click || 0, calendar_add: s.calendar_add || 0,
    share: s.share || 0, sim_use: s.sim_use || 0,
    signup: us[0].n, seller_signup: us[0].sellers,
    lead: ld[0].n, seller_lead: ld[0].seller, lead_work: ld[0].work, lead_closed: ld[0].closed, lead_hours: ld[0].hours,
    broadcast: bc[0].n, reported: r.n, viewers: r.viewers, orders: r.orders, gmv: r.gmv, refund: r.refund, cost: r.cost,
    net: r.gmv - r.refund,
    cvr: r.viewers ? r.orders / r.viewers : null,
    aov: r.orders ? r.gmv / r.orders : null,
    refund_rate: r.gmv ? r.refund / r.gmv : null,
    room_hours: rooms,
    room_rate: Object.values(rooms).reduce((a, b) => a + b, 0) / (OPEN_HOURS * days * ROOMS.length)
  };
}

export async function kpi(DB, from, to) {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;
  const pFrom = addDays(from, -days), pTo = addDays(from, -1), month = to.slice(0, 7);
  const mFrom = month + '-01', mTo = addDays(addDays(mFrom, 31).slice(0, 7) + '-01', -1);

  const [now, prev, mon] = [await totals(DB, from, to), await totals(DB, pFrom, pTo), await totals(DB, mFrom, mTo)];
  const rs = `FROM broadcast_results r JOIN broadcasts b ON b.id = r.broadcast_id WHERE b.date BETWEEN ? AND ?`;
  const sums = `SUM(r.viewers) AS viewers, SUM(r.orders) AS orders, SUM(r.gmv) AS gmv, SUM(r.refund) AS refund, SUM(r.cost) AS cost`;
  const Q = {
    visits: DB.prepare(`SELECT date AS d, SUM(n) AS n FROM stats_daily WHERE metric = 'visitor' AND date BETWEEN ? AND ? GROUP BY date`),
    signups: DB.prepare(`SELECT ${KST('created_at')} AS d, COUNT(*) AS n FROM users WHERE role IN ('member','seller') AND ${KST('created_at')} BETWEEN ? AND ? GROUP BY d`),
    leads: DB.prepare(`SELECT ${KST('created_at')} AS d, COUNT(*) AS n FROM leads WHERE ${KST('created_at')} BETWEEN ? AND ? GROUP BY d`),
    gmv: DB.prepare(`SELECT b.date AS d, SUM(r.gmv) AS n ${rs} GROUP BY b.date`),
    kinds: DB.prepare(`SELECT kind AS label, COUNT(*) AS n FROM leads WHERE ${KST('created_at')} BETWEEN ? AND ? GROUP BY kind ORDER BY n DESC`),
    sources: DB.prepare(`SELECT label, SUM(n) AS n FROM stats_daily WHERE metric = 'source' AND date BETWEEN ? AND ? GROUP BY label ORDER BY n DESC LIMIT 8`),
    pages: DB.prepare(`SELECT label, SUM(n) AS n FROM stats_daily WHERE metric = 'pageview' AND date BETWEEN ? AND ? GROUP BY label ORDER BY n DESC LIMIT 8`),
    channels: DB.prepare(`SELECT r.channel AS label, ${sums} ${rs} GROUP BY r.channel ORDER BY gmv DESC`),
    categories: DB.prepare(`SELECT b.category AS label, ${sums} ${rs} GROUP BY b.category ORDER BY gmv DESC`),
    sellers: DB.prepare(`SELECT COALESCE(NULLIF(b.seller,''), '미지정') AS label, COUNT(DISTINCT b.id) AS shows, ${sums} ${rs} GROUP BY 1 ORDER BY gmv DESC LIMIT 10`),
    shows: DB.prepare(`SELECT b.id, b.title AS label, b.date, ${sums} ${rs} GROUP BY b.id ORDER BY gmv DESC LIMIT 10`)
  };
  const keys = Object.keys(Q);
  const got = await DB.batch(keys.map((k) => Q[k].bind(from, to)));
  const R = Object.fromEntries(keys.map((k, i) => [k, got[i].results]));

  const map = (rows) => Object.fromEntries(rows.map((r) => [r.d, r.n]));
  const [v, u, l, g] = [map(R.visits), map(R.signups), map(R.leads), map(R.gmv)];
  const daily = Array.from({ length: days }, (_, i) => {
    const d = addDays(from, i);
    return { d, visitor: v[d] || 0, signup: u[d] || 0, lead: l[d] || 0, gmv: g[d] || 0 };
  });

  const [fun, todo, tg] = (await DB.batch([
    DB.prepare(`SELECT
        (SELECT COALESCE(SUM(n),0) FROM stats_daily WHERE metric='pageview' AND label='seller' AND date BETWEEN ?1 AND ?2) AS view,
        (SELECT COUNT(*) FROM leads WHERE kind='seller' AND ${KST('created_at')} BETWEEN ?1 AND ?2)
          + (SELECT COUNT(*) FROM users WHERE role='seller' AND ${KST('created_at')} BETWEEN ?1 AND ?2) AS apply,
        (SELECT COUNT(*) FROM users WHERE role='seller' AND seller_status='approved' AND ${KST('approved_at')} BETWEEN ?1 AND ?2) AS approved,
        (SELECT COUNT(*) FROM (SELECT seller_user_id, MIN(date) AS f FROM broadcasts b WHERE seller_user_id IS NOT NULL
            AND status <> 'canceled' AND is_plan = 0 AND ${ENDED} GROUP BY seller_user_id) WHERE f BETWEEN ?1 AND ?2) AS first_show`).bind(from, to),
    DB.prepare(`SELECT
        (SELECT COUNT(*) FROM leads WHERE state='received' AND kind <> 'notify') AS new_leads,
        (SELECT COUNT(*) FROM leads WHERE state='received' AND kind <> 'notify' AND created_at < datetime('now','-3 days')) AS late_leads,
        (SELECT COUNT(*) FROM users WHERE role='seller' AND seller_status='pending') AS sellers,
        (SELECT COUNT(*) FROM broadcasts b WHERE status<>'canceled' AND is_plan=0 AND ${ENDED}
            AND NOT EXISTS (SELECT 1 FROM broadcast_results r WHERE r.broadcast_id=b.id)) AS no_result,
        (SELECT COUNT(*) FROM broadcast_channels c JOIN broadcasts b ON b.id=c.broadcast_id
            WHERE b.status<>'canceled' AND b.date BETWEEN ?1 AND date(?1,'+3 days') AND NOT ${ENDED} AND c.verified_at IS NULL) AS no_link`).bind(today()),
    DB.prepare(`SELECT metric, value FROM kpi_targets WHERE month = ?`).bind(month)
  ])).map((r) => r.results);

  return {
    from, to, prevFrom: pFrom, prevTo: pTo, now, prev, daily, funnel: fun[0], todo: todo[0],
    month, monthActual: Object.fromEntries(METRICS.map((m) => [m, mon[m]])),
    targets: Object.fromEntries(tg.map((r) => [r.metric, r.value])),
    kinds: R.kinds, sources: R.sources, pages: R.pages, channels: R.channels, categories: R.categories, sellers: R.sellers, shows: R.shows
  };
}
