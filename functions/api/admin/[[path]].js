/**
 * /api/admin/* — 관리자 전용
 *   viewer  조회만. 이름·연락처·이메일이 가려지고 내려받기를 할 수 없습니다.
 *   manager 접수·회원·편성·성과·예약·설정을 처리합니다.
 *   owner   관리자 계정과 권한, 삭제까지 다룹니다.
 */
import * as C from '../../_lib/core.js';
import { kpi, METRICS, ROOMS } from '../../_lib/kpi.js';
import { loadBroadcasts } from '../../_lib/broadcasts.js';

const { json, fail, str, yes, int, isDate, isTime, audit, parse, RANK } = C;
const CHANNELS = ['naver', 'youtube', 'kakao', 'tiktok'];
const LEAD_STATES = { received: '접수', reviewing: '검토 중', done: '완료', rejected: '반려' };
const KINDS = { seller: '셀러 신청', brand: '브랜드 제안', studio: '스튜디오 대관', inquiry: '고객 문의', notify: '방송 알림', proposal: '방송 편성 신청' };
const ROLES = { member: '일반회원', seller: '셀러', viewer: '조회 전용', manager: '운영자', owner: '최고관리자' };
const PAGE = 50;
const oneOf = (v, a, msg) => (a.includes(v) ? v : fail(400, 'bad_value', msg || '선택한 값이 올바르지 않습니다.'));

/* 개인정보 가리기 */
const mName = (s) => (s ? s[0] + '*'.repeat(Math.max(1, Math.min(4, s.length - 1))) : s);
const mMail = (s) => (s ? s.replace(/^(.).*?(@.*)$/, '$1***$2') : s);
const mTel = (s) => (s ? s.slice(0, 3) + '-****-****' : s);
const mask = (me, r) => (RANK[me.role] >= 2 ? r : {
  ...r, name: mName(r.name), email: mMail(r.email), tel: mTel(r.tel), masked: true,
  ...('bizno' in r ? { bizno: r.bizno ? '***' : null } : {}), ...('payload' in r ? { payload: {} } : {}), ...('memo' in r ? { memo: '' } : {})
});

/* 검색 조건: LIKE 특수문자를 글자 그대로 찾습니다. */
const like = (s) => '%' + s.replace(/[\\%_]/g, '\\$&') + '%';
const LK = (cols) => '(' + cols.map((c) => `${c} LIKE ? ESCAPE '\\'`).join(' OR ') + ')';

async function paged(DB, me, table, cols, where, bind, q) {
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const page = Math.max(1, parseInt(q.get('page'), 10) || 1);
  const [n, r] = await DB.batch([
    DB.prepare(`SELECT COUNT(*) AS n FROM ${table} ${w}`).bind(...bind),
    DB.prepare(`SELECT ${cols} FROM ${table} ${w} ORDER BY id DESC LIMIT ? OFFSET ?`).bind(...bind, PAGE, (page - 1) * PAGE)
  ]);
  return { total: n.results[0].n, page, pages: Math.max(1, Math.ceil(n.results[0].n / PAGE)), rows: r.results };
}

/* 엑셀에서 수식으로 실행되지 않도록 막은 CSV */
function csv(name, head, rows) {
  const cell = (v) => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  };
  return new Response('\uFEFF' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n'), {
    headers: {
      'content-type': 'text/csv; charset=utf-8', 'cache-control': 'no-store',
      'content-disposition': `attachment; filename="${name}-${C.today()}.csv"`
    }
  });
}
const flat = (p) => Object.entries(parse(p, {})).map(([k, v]) => `${k}: ${[].concat(v).join('/')}`).join(' | ');

/* ================= 접수 ================= */
function leadWhere(q) {
  const where = [], bind = [];
  if (Object.hasOwn(KINDS, q.get('kind') || '')) { where.push('kind = ?'); bind.push(q.get('kind')); }
  if (Object.hasOwn(LEAD_STATES, q.get('state') || '')) { where.push('state = ?'); bind.push(q.get('state')); }
  const s = str(q.get('q'), 60);
  if (s) { where.push(LK(['ref_no', 'name', 'company', 'email', 'tel', 'payload'])); bind.push(...Array(6).fill(like(s))); }
  return [where, bind];
}
const leads = {
  async GET({ DB, me, q, id }) {
    if (id === 'export') {
      C.RANK[me.role] < 2 && fail(403, 'forbidden', '내려받기 권한이 없습니다.');
      const [w, b] = leadWhere(q);
      const { results } = await DB.prepare(`SELECT * FROM leads ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY id DESC LIMIT 5000`).bind(...b).all();
      await audit(DB, me, '접수 내역 내려받기', '', `${results.length}건`);
      return csv('leads', ['접수번호', '유형', '상태', '이름', '회사', '이메일', '연락처', '담당', '광고수신', '내용', '메모', '접수일시(UTC)'],
        results.map((r) => [r.ref_no, KINDS[r.kind], LEAD_STATES[r.state], r.name, r.company, r.email, r.tel, r.assigned_to, r.marketing ? 'Y' : 'N', flat(r.payload), r.memo, r.created_at]));
    }
    const [w, b] = leadWhere(q);
    const d = await paged(DB, me, 'leads', '*', w, b, q);
    d.rows = d.rows.map(({ ip_hash, payload, ...r }) => mask(me, { ...r, payload: parse(payload, {}) }));
    return json(d);
  },
  async PATCH({ DB, me, id, d }) {
    const r = await DB.prepare(`SELECT * FROM leads WHERE id = ?`).bind(id).first() || fail(404, 'not_found', '접수 건을 찾을 수 없습니다.');
    const state = 'state' in d ? oneOf(d.state, Object.keys(LEAD_STATES)) : r.state;
    const memo = 'memo' in d ? str(d.memo, 3000) : r.memo;
    const team = 'assigned_to' in d ? str(d.assigned_to, 40) : r.assigned_to;
    const closed = ['done', 'rejected'].includes(state);
    await DB.prepare(`UPDATE leads SET state = ?, memo = ?, assigned_to = ?, handled_at = ${closed ? `COALESCE(handled_at, datetime('now'))` : 'NULL'} WHERE id = ?`)
      .bind(state, memo, team, r.id).run();
    if (state !== r.state) await audit(DB, me, '접수 상태 변경', r.ref_no, `${LEAD_STATES[r.state]} → ${LEAD_STATES[state]}`);
    return json({ ok: true });
  },
  async DELETE({ DB, me, id }) {
    owner(me);
    const r = await DB.prepare(`DELETE FROM leads WHERE id = ? RETURNING ref_no`).bind(id).first() || fail(404, 'not_found', '접수 건을 찾을 수 없습니다.');
    await audit(DB, me, '접수 삭제', r.ref_no);
    return json({ ok: true });
  }
};

/* ================= 회원 ================= */
const UCOLS = 'id, email, name, tel, role, status, company, bizno, seller_status, approved_at, categories, marketing, memo, last_login_at, created_at';
const owner = (me) => me.role === 'owner' || fail(403, 'forbidden', '최고관리자만 할 수 있는 작업입니다.');
function userWhere(q) {
  const where = [], bind = [], role = q.get('role');
  if (role === 'staff') where.push(`role IN ('viewer','manager','owner')`);
  else if (role === 'pending') where.push(`role = 'seller' AND seller_status = 'pending'`);
  else if (['member', 'seller'].includes(role)) { where.push('role = ?'); bind.push(role); }
  else where.push(`role IN ('member','seller')`);
  const s = str(q.get('q'), 60);
  if (s) { where.push(LK(['name', 'email', 'company', 'tel'])); bind.push(...Array(4).fill(like(s))); }
  return [where, bind];
}
async function resetLink(DB, url, uid) {
  const t = C.randomHex(32);
  await DB.batch([
    DB.prepare(`DELETE FROM reset_tokens WHERE user_id = ? OR expires_at < datetime('now')`).bind(uid),
    DB.prepare(`INSERT INTO reset_tokens (hash, user_id, expires_at) VALUES (?, ?, datetime('now', '+24 hours'))`).bind(await C.sha256(t), uid)
  ]);
  return `${url.origin}/login#reset=${t}`;
}
const users = {
  async GET({ DB, me, q, id }) {
    const [w, b] = userWhere(q);
    if (id === 'export') {
      C.RANK[me.role] < 2 && fail(403, 'forbidden', '내려받기 권한이 없습니다.');
      const { results } = await DB.prepare(`SELECT ${UCOLS} FROM users WHERE ${w.join(' AND ')} ORDER BY id DESC LIMIT 5000`).bind(...b).all();
      await audit(DB, me, '회원 명단 내려받기', '', `${results.length}명`);
      return csv('members', ['이름', '이메일', '연락처', '구분', '상호', '사업자번호', '셀러 심사', '상태', '광고수신', '가입일시(UTC)'],
        results.map((r) => [r.name, r.email, r.tel, ROLES[r.role], r.company, r.bizno, r.seller_status, r.status, r.marketing ? 'Y' : 'N', r.created_at]));
    }
    if (id === 'sellers') {
      const { results } = await DB.prepare(`SELECT id, company FROM users WHERE role = 'seller' AND seller_status = 'approved' ORDER BY company`).all();
      return json({ rows: results });
    }
    const d = await paged(DB, me, 'users', UCOLS, w, b, q);
    d.rows = d.rows.map((r) => mask(me, { ...r, categories: parse(r.categories, []) }));
    return json(d);
  },
  /** 관리자 계정 추가. 비밀번호는 본인이 링크로 직접 정합니다. */
  async POST({ DB, me, id, sub, d, url }) {
    if (sub === 'reset') {
      const u = await DB.prepare(`SELECT id, email, role FROM users WHERE id = ?`).bind(id).first() || fail(404, 'not_found', '회원을 찾을 수 없습니다.');
      if (C.STAFF.includes(u.role)) owner(me);
      await audit(DB, me, '비밀번호 재설정 링크 발급', `#${u.id}`);
      return json({ link: await resetLink(DB, url, u.id) });
    }
    owner(me);
    const mail = C.email(d.email), name = str(d.name, 60) || fail(400, 'bad_name', '이름을 입력해 주세요.');
    const role = oneOf(d.role, C.STAFF);
    const u = await DB.prepare(`INSERT INTO users (email, pw, name, role) VALUES (?,?,?,?) ON CONFLICT(email) DO NOTHING RETURNING id`)
      .bind(mail, await C.hashPw(C.randomHex(24)), name, role).first() || fail(409, 'exists', '이미 가입된 이메일입니다.');
    await audit(DB, me, '관리자 추가', `#${u.id}`, ROLES[role]);
    return json({ link: await resetLink(DB, url, u.id) });
  },
  async PATCH({ DB, me, id, d }) {
    const u = await DB.prepare(`SELECT * FROM users WHERE id = ?`).bind(id).first() || fail(404, 'not_found', '회원을 찾을 수 없습니다.');
    if (C.STAFF.includes(u.role) || 'role' in d) owner(me);
    if (u.id === me.id && ('role' in d || 'status' in d)) fail(400, 'self', '본인 계정의 권한과 상태는 바꿀 수 없습니다.');
    const jobs = [], log = [];
    if ('role' in d && d.role !== u.role) {
      C.STAFF.includes(u.role) || fail(400, 'bad_role', '관리자 권한은 관리자 추가에서 새 계정으로 만들어 주세요.');
      oneOf(d.role, C.STAFF);
      jobs.push(DB.prepare(`UPDATE users SET role = ? WHERE id = ?`).bind(d.role, u.id));
      log.push(`권한 ${ROLES[u.role]} → ${ROLES[d.role]}`);
    }
    if ('status' in d && d.status !== u.status) {
      oneOf(d.status, ['active', 'suspended']);
      jobs.push(DB.prepare(`UPDATE users SET status = ? WHERE id = ?`).bind(d.status, u.id));
      if (d.status === 'suspended') jobs.push(DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(u.id));
      log.push(d.status === 'active' ? '이용 정지 해제' : '이용 정지');
    }
    if ('seller_status' in d && d.seller_status !== u.seller_status) {
      if (u.role !== 'seller') fail(400, 'not_seller', '셀러 회원이 아닙니다.');
      oneOf(d.seller_status, ['pending', 'approved', 'rejected']);
      jobs.push(DB.prepare(`UPDATE users SET seller_status = ?, approved_at = CASE WHEN ? = 'approved' THEN COALESCE(approved_at, datetime('now')) ELSE approved_at END WHERE id = ?`)
        .bind(d.seller_status, d.seller_status, u.id));
      log.push({ pending: '셀러 심사 대기로 변경', approved: '셀러 승인', rejected: '셀러 반려' }[d.seller_status]);
    }
    if ('memo' in d) jobs.push(DB.prepare(`UPDATE users SET memo = ? WHERE id = ?`).bind(str(d.memo, 2000), u.id));
    if (jobs.length) await DB.batch(jobs);
    for (const l of log) await audit(DB, me, '회원 변경', `#${u.id}`, l);
    return json({ ok: true });
  },
  async DELETE({ DB, me, id }) {
    owner(me);
    if (+id === me.id) fail(400, 'self', '본인 계정은 삭제할 수 없습니다.');
    const u = await DB.prepare(`SELECT id FROM users WHERE id = ?`).bind(id).first() || fail(404, 'not_found', '회원을 찾을 수 없습니다.');
    await DB.batch([
      DB.prepare(`UPDATE leads SET user_id = NULL WHERE user_id = ?`).bind(u.id),
      DB.prepare(`UPDATE broadcasts SET seller_user_id = NULL WHERE seller_user_id = ?`).bind(u.id),
      DB.prepare(`DELETE FROM favorites WHERE user_id = ?`).bind(u.id),
      DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(u.id),
      DB.prepare(`DELETE FROM users WHERE id = ?`).bind(u.id)
    ]);
    await audit(DB, me, '회원 삭제', `#${u.id}`);
    return json({ ok: true });
  }
};

/* ================= 편성 ================= */
function readBroadcast(d) {
  const b = {
    title: str(d.title, 120), category: str(d.cat, 30), date: str(d.date, 10), start: str(d.start, 5), end: str(d.end, 5),
    host: str(d.host, 40), hostRole: str(d.hostRole, 60), seller: str(d.seller, 80), studio: str(d.studio, 20),
    thumb: str(d.thumb, 60), lineup: C.list(d.lineup, 30), note: str(d.note, 500),
    status: d.status === 'canceled' ? 'canceled' : 'scheduled', plan: yes(d.plan) ? 1 : 0,
    sellerUserId: parseInt(d.sellerUserId, 10) || null,
    channels: C.list(d.channels, 4).filter((c) => CHANNELS.includes(c))
  };
  if (!b.title) fail(400, 'bad_title', '방송 제목을 입력해 주세요.');
  if (!b.category) fail(400, 'bad_cat', '카테고리를 선택해 주세요.');
  if (!isDate(b.date)) fail(400, 'bad_date', '방송일을 확인해 주세요.');
  if (!isTime(b.start) || !isTime(b.end) || b.start >= b.end) fail(400, 'bad_time', '시작·종료 시각을 확인해 주세요. 종료는 시작보다 늦어야 합니다.');
  if (b.studio) oneOf(b.studio, ROOMS, '스튜디오를 다시 선택해 주세요.');
  if (b.thumb && !/^[\w-]+\.(webp|jpg|png)$/.test(b.thumb)) fail(400, 'bad_thumb', '대표 이미지를 다시 선택해 주세요.');
  b.links = {};
  for (const c of b.channels) {
    const u = str(d.links && d.links[c], 500);
    if (!u) continue;
    let ok = false;
    try { ok = new URL(u).protocol === 'https:'; } catch { /* 아래에서 안내 */ }
    ok || fail(400, 'bad_url', '시청 링크는 https:// 로 시작하는 주소여야 합니다.');
    b.links[c] = u;
  }
  return b;
}
/** 같은 공간·같은 시간에 이미 잡힌 방송이나 대관이 있으면 막습니다. */
async function checkRoom(DB, { room, date, start, end, notBroadcast = '', notBooking = 0 }) {
  if (!room) return;
  const r = await DB.prepare(
    `SELECT title, start_time AS s, end_time AS e FROM broadcasts WHERE studio = ?1 AND date = ?2 AND status <> 'canceled' AND id <> ?5 AND start_time < ?4 AND end_time > ?3
     UNION ALL SELECT title, start_time, end_time FROM bookings WHERE room = ?1 AND date = ?2 AND status <> 'canceled' AND id <> ?6 AND start_time < ?4 AND end_time > ?3 LIMIT 1`
  ).bind(room, date, start, end, notBroadcast, notBooking).first();
  if (r) fail(409, 'busy', `${room}는 ${r.s}–${r.e}에 이미 일정이 있습니다. (${r.title})`);
}
function saveBroadcast(DB, id, b) {
  const jobs = [DB.prepare(
    `INSERT INTO broadcasts (id, title, category, date, start_time, end_time, host, host_role, seller, studio, thumb, lineup, note, status, is_plan, seller_user_id)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET title=excluded.title, category=excluded.category, date=excluded.date, start_time=excluded.start_time, end_time=excluded.end_time,
       host=excluded.host, host_role=excluded.host_role, seller=excluded.seller, studio=excluded.studio, thumb=excluded.thumb, lineup=excluded.lineup, note=excluded.note,
       status=excluded.status, is_plan=excluded.is_plan, seller_user_id=excluded.seller_user_id, updated_at=datetime('now')`
  ).bind(id, b.title, b.category, b.date, b.start, b.end, b.host, b.hostRole, b.seller, b.studio, b.thumb, JSON.stringify(b.lineup), b.note, b.status, b.plan, b.sellerUserId)];
  jobs.push(DB.prepare(`DELETE FROM broadcast_channels WHERE broadcast_id = ? AND channel NOT IN (SELECT value FROM json_each(?))`).bind(id, JSON.stringify(b.channels)));
  for (const c of b.channels) {
    const u = b.links[c] || null;
    jobs.push(DB.prepare(
      `INSERT INTO broadcast_channels (broadcast_id, channel, watch_url, source, verified_at) VALUES (?1,?2,?3,'manual', CASE WHEN ?3 IS NOT NULL THEN datetime('now') END)
       ON CONFLICT(broadcast_id, channel) DO UPDATE SET
         source = CASE WHEN watch_url IS excluded.watch_url THEN source ELSE 'manual' END,
         verified_at = CASE WHEN watch_url IS excluded.watch_url THEN verified_at ELSE excluded.verified_at END,
         watch_url = excluded.watch_url`).bind(id, c, u));
  }
  return DB.batch(jobs);
}
const RESULTS = `SELECT channel, viewers, orders, gmv, refund, cost FROM broadcast_results WHERE broadcast_id = ?`;
const broadcasts = {
  async GET({ DB, q, id }) {
    if (id) return json({ results: (await DB.prepare(RESULTS).bind(id).all()).results });
    const where = [], bind = [];
    if (isDate(q.get('from') || '')) { where.push('b.date >= ?'); bind.push(q.get('from')); }
    if (isDate(q.get('to') || '')) { where.push('b.date <= ?'); bind.push(q.get('to')); }
    const rows = await loadBroadcasts(DB, { where, bind, order: 'DESC', admin: true, limit: 500 });
    const r = (await DB.prepare(`SELECT broadcast_id AS id, SUM(viewers) AS viewers, SUM(orders) AS orders, SUM(gmv) AS gmv, SUM(refund) AS refund, SUM(cost) AS cost FROM broadcast_results GROUP BY broadcast_id`).all()).results;
    const m = Object.fromEntries(r.map((x) => [x.id, x]));
    return json({ rows: rows.map((b) => ({ ...b, result: m[b.id] || null })) });
  },
  async POST({ DB, me, id, sub, d }) {
    if (id === 'import') { // 홈페이지에 고정으로 들어 있던 편성을 옮겨옵니다.
      let n = 0;
      for (const x of [].concat(d.items || []).slice(0, 60)) {
        const bid = str(x.id, 20);
        if (!/^B\d{5,12}$/.test(bid) || await DB.prepare(`SELECT 1 FROM broadcasts WHERE id = ?`).bind(bid).first()) continue;
        await saveBroadcast(DB, bid, readBroadcast({ ...x, plan: true }));
        n++;
      }
      await audit(DB, me, '기존 편성 가져오기', '', `${n}건`);
      return json({ ok: true, count: n });
    }
    if (sub === 'results') {
      const b = await DB.prepare(`SELECT id, is_plan FROM broadcasts WHERE id = ?`).bind(id).first() || fail(404, 'not_found', '방송을 찾을 수 없습니다.');
      if (b.is_plan) fail(409, 'plan', '계획 상태인 방송입니다. 편성을 확정한 뒤 성과를 입력해 주세요.');
      const rows = [].concat(d.rows || []).filter((r) => r && CHANNELS.includes(r.channel)).slice(0, 4)
        .map((r) => ({ channel: r.channel, viewers: int(r.viewers), orders: int(r.orders), gmv: int(r.gmv), refund: int(r.refund), cost: int(r.cost) }));
      for (const r of rows) if (r.refund > r.gmv) fail(400, 'bad_refund', '취소·환불액이 매출보다 클 수 없습니다.');
      await DB.batch([
        DB.prepare(`DELETE FROM broadcast_results WHERE broadcast_id = ?`).bind(b.id),
        ...rows.filter((r) => r.viewers || r.orders || r.gmv || r.cost).map((r) => DB.prepare(
          `INSERT INTO broadcast_results (broadcast_id, channel, viewers, orders, gmv, refund, cost) VALUES (?,?,?,?,?,?,?)`)
          .bind(b.id, r.channel, r.viewers, r.orders, r.gmv, r.refund, r.cost))
      ]);
      await audit(DB, me, '방송 성과 입력', b.id, `매출 ${rows.reduce((a, r) => a + r.gmv, 0).toLocaleString('en-US')}원`);
      return json({ ok: true });
    }
    const b = readBroadcast(d);
    if (b.status !== 'canceled') await checkRoom(DB, { room: b.studio, date: b.date, start: b.start, end: b.end });
    const bid = 'B' + b.date.slice(2).replace(/-/g, '') + String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');
    if (await DB.prepare(`SELECT 1 FROM broadcasts WHERE id = ?`).bind(bid).first()) fail(409, 'retry', '방송 번호가 겹쳤습니다. 한 번 더 저장해 주세요.');
    await saveBroadcast(DB, bid, b);
    await audit(DB, me, '편성 등록', bid, b.title);
    return json({ ok: true, id: bid });
  },
  async PATCH({ DB, me, id, d }) {
    await DB.prepare(`SELECT 1 FROM broadcasts WHERE id = ?`).bind(id).first() || fail(404, 'not_found', '방송을 찾을 수 없습니다.');
    const b = readBroadcast(d);
    if (b.status !== 'canceled') await checkRoom(DB, { room: b.studio, date: b.date, start: b.start, end: b.end, notBroadcast: id });
    if (b.plan && await DB.prepare(`SELECT 1 FROM broadcast_results WHERE broadcast_id = ?`).bind(id).first()) fail(409, 'has_result', '성과가 입력된 방송은 계획으로 되돌릴 수 없습니다.');
    await saveBroadcast(DB, id, b);
    await audit(DB, me, b.status === 'canceled' ? '편성 취소' : '편성 수정', id, b.title);
    return json({ ok: true });
  },
  async DELETE({ DB, me, id }) {
    owner(me);
    if (await DB.prepare(`SELECT 1 FROM broadcast_results WHERE broadcast_id = ?`).bind(id).first()) {
      fail(409, 'has_result', '성과가 입력된 방송은 삭제할 수 없습니다. 취소로 처리해 주세요.');
    }
    await DB.batch([
      DB.prepare(`DELETE FROM broadcast_channels WHERE broadcast_id = ?`).bind(id),
      DB.prepare(`DELETE FROM favorites WHERE broadcast_id = ?`).bind(id),
      DB.prepare(`DELETE FROM broadcasts WHERE id = ?`).bind(id)
    ]);
    await audit(DB, me, '편성 삭제', id);
    return json({ ok: true });
  }
};

/* ================= 스튜디오 예약 ================= */
function readBooking(d) {
  const b = { room: oneOf(d.room, ROOMS, '공간을 선택해 주세요.'), date: str(d.date, 10), start: str(d.start, 5), end: str(d.end, 5),
    title: str(d.title, 100), status: oneOf(d.status || 'confirmed', ['hold', 'confirmed', 'canceled']), memo: str(d.memo, 1000), lead: parseInt(d.lead_id, 10) || null };
  if (!b.title) fail(400, 'bad_title', '예약 이름을 입력해 주세요.');
  if (!isDate(b.date)) fail(400, 'bad_date', '날짜를 확인해 주세요.');
  if (!isTime(b.start) || !isTime(b.end) || b.start >= b.end) fail(400, 'bad_time', '시작·종료 시각을 확인해 주세요.');
  return b;
}
const bookings = {
  async GET({ DB, me, q }) {
    const from = q.get('from') || '', to = q.get('to') || '';
    if (!isDate(from) || !isDate(to)) fail(400, 'bad_date', '기간을 확인해 주세요.');
    const [a, b] = await DB.batch([
      DB.prepare(`SELECT id, room, date, start_time AS start, end_time AS "end", title, status, memo, lead_id FROM bookings WHERE status <> 'canceled' AND date BETWEEN ? AND ?`).bind(from, to),
      DB.prepare(`SELECT id, studio AS room, date, start_time AS start, end_time AS "end", title, is_plan AS plan FROM broadcasts WHERE status <> 'canceled' AND studio <> '' AND date BETWEEN ? AND ?`).bind(from, to)
    ]);
    const hide = RANK[me.role] < 2;
    return json({ bookings: a.results.map((x) => (hide ? { ...x, title: '대관', memo: '' } : x)), broadcasts: b.results });
  },
  async POST({ DB, me, d }) {
    const b = readBooking(d);
    await checkRoom(DB, { room: b.room, date: b.date, start: b.start, end: b.end });
    await DB.prepare(`INSERT INTO bookings (room, date, start_time, end_time, title, status, lead_id, memo) VALUES (?,?,?,?,?,?,?,?)`)
      .bind(b.room, b.date, b.start, b.end, b.title, b.status, b.lead, b.memo).run();
    await audit(DB, me, '스튜디오 예약', `${b.room} ${b.date} ${b.start}`, b.title);
    return json({ ok: true });
  },
  async PATCH({ DB, me, id, d }) {
    const b = readBooking(d);
    if (b.status !== 'canceled') await checkRoom(DB, { room: b.room, date: b.date, start: b.start, end: b.end, notBooking: +id });
    const r = await DB.prepare(`UPDATE bookings SET room=?, date=?, start_time=?, end_time=?, title=?, status=?, memo=? WHERE id=? RETURNING id`)
      .bind(b.room, b.date, b.start, b.end, b.title, b.status, b.memo, id).first();
    r || fail(404, 'not_found', '예약을 찾을 수 없습니다.');
    await audit(DB, me, b.status === 'canceled' ? '스튜디오 예약 취소' : '스튜디오 예약 수정', `${b.room} ${b.date} ${b.start}`, b.title);
    return json({ ok: true });
  }
};

/* ================= 알림 구독자 ================= */
const subscribers = {
  async GET({ DB, me, q, id }) {
    const where = [], bind = [], s = str(q.get('q'), 60);
    if (q.get('filter') === 'marketing') where.push('marketing = 1 AND unsubscribed_at IS NULL');
    else where.push('unsubscribed_at IS NULL');
    if (q.get('cat')) { where.push(`EXISTS (SELECT 1 FROM json_each(subscribers.categories) WHERE value = ?)`); bind.push(str(q.get('cat'), 30)); }
    if (s) { where.push(LK(['email', 'tel'])); bind.push(like(s), like(s)); }
    if (id === 'export') {
      C.RANK[me.role] < 2 && fail(403, 'forbidden', '내려받기 권한이 없습니다.');
      const { results } = await DB.prepare(`SELECT * FROM subscribers WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT 5000`).bind(...bind).all();
      await audit(DB, me, '구독자 명단 내려받기', '', `${results.length}명`);
      return csv('subscribers', ['이메일', '휴대폰', '관심 카테고리', '광고수신 동의', '신청일시(UTC)'],
        results.map((r) => [r.email, r.tel, parse(r.categories, []).join('/'), r.marketing ? 'Y' : 'N', r.created_at]));
    }
    const d = await paged(DB, me, 'subscribers', 'id, email, tel, categories, marketing, created_at, unsubscribed_at', where, bind, q);
    d.rows = d.rows.map((r) => mask(me, { ...r, categories: parse(r.categories, []) }));
    return json(d);
  },
  /** 수신 해지 — 보유 기간이 '해지 시까지'이므로 명단과 신청 기록을 함께 지웁니다. */
  async DELETE({ DB, me, id }) {
    const r = await DB.prepare(`DELETE FROM subscribers WHERE id = ? RETURNING id, email`).bind(id).first() || fail(404, 'not_found', '구독자를 찾을 수 없습니다.');
    await DB.prepare(`DELETE FROM leads WHERE kind = 'notify' AND email = ?`).bind(r.email).run();
    await audit(DB, me, '알림 수신 해지', `구독 #${r.id}`);
    return json({ ok: true });
  }
};

/* ================= 설정 · 목표 · 기록 ================= */
const SETTINGS = {
  openDate: (v) => (!v || isDate(v) ? v : fail(400, 'bad_date', '오픈일을 확인해 주세요.')),
  statusText: (v) => str(v, 30), noticeText: (v) => str(v, 80),
  noticeUrl: (v) => (!v || /^(\/[\w\-/#?=.]*|https:\/\/\S+)$/.test(v) ? str(v, 300) : fail(400, 'bad_url', '안내 링크는 https:// 또는 / 로 시작해야 합니다.'))
};
const settings = {
  async GET({ DB, env }) {
    const { results } = await DB.prepare(`SELECT k, v FROM settings`).all();
    const sync = await DB.prepare(`SELECT result, matched, message, ran_at FROM sync_log ORDER BY id DESC LIMIT 1`).first();
    return json({ settings: Object.fromEntries(results.map((r) => [r.k, r.v])), youtube: !!env.YT_REFRESH_TOKEN, sync });
  },
  async POST({ DB, me, d }) {
    const jobs = Object.entries(SETTINGS).filter(([k]) => k in d).map(([k, f]) => {
      const v = f(String(d[k] ?? '').trim());
      return v === '' ? DB.prepare(`DELETE FROM settings WHERE k = ?`).bind(k)
        : DB.prepare(`INSERT INTO settings (k, v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`).bind(k, v);
    });
    if (jobs.length) await DB.batch(jobs);
    await audit(DB, me, '홈페이지 설정 변경', '', Object.keys(d).join(', '));
    return json({ ok: true });
  }
};
const targets = {
  async GET({ DB, q }) {
    const { results } = await DB.prepare(`SELECT metric, value FROM kpi_targets WHERE month = ?`).bind(str(q.get('month'), 7)).all();
    return json({ targets: Object.fromEntries(results.map((r) => [r.metric, r.value])) });
  },
  async POST({ DB, me, d }) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(d.month)) fail(400, 'bad_month', '월을 확인해 주세요.');
    const t = d.targets || {};
    await DB.batch(METRICS.map((m) => (int(t[m])
      ? DB.prepare(`INSERT INTO kpi_targets (month, metric, value) VALUES (?,?,?) ON CONFLICT(month, metric) DO UPDATE SET value = excluded.value`).bind(d.month, m, int(t[m]))
      : DB.prepare(`DELETE FROM kpi_targets WHERE month = ? AND metric = ?`).bind(d.month, m))));
    await audit(DB, me, 'KPI 목표 설정', d.month);
    return json({ ok: true });
  }
};
const summary = {
  async GET({ DB, q }) {
    const to = isDate(q.get('to') || '') ? q.get('to') : C.today();
    const from = isDate(q.get('from') || '') ? q.get('from') : to.slice(0, 8) + '01';
    if (from > to || Date.parse(to) - Date.parse(from) > 370 * 864e5) fail(400, 'bad_date', '기간은 1년 이내로 선택해 주세요.');
    // 보유 기간(처리 후 3년)이 지난 접수와 2년 지난 활동 기록을 정리합니다.
    await DB.batch([
      DB.prepare(`DELETE FROM leads WHERE handled_at < datetime('now', '-3 years')`),
      DB.prepare(`DELETE FROM audit_log WHERE at < datetime('now', '-2 years')`)
    ]);
    return json(await kpi(DB, from, to));
  }
};
const audits = {
  async GET({ DB, me, q }) {
    owner(me);
    return json(await paged(DB, me, 'audit_log', '*', [], [], q));
  }
};

const ROUTES = { summary, leads, users, broadcasts, bookings, subscribers, settings, targets, audit: audits };

export const onRequest = C.handle(async ({ request, env, params }) => {
  const [name, id, sub] = [].concat(params.path || []);
  const method = request.method;
  const route = Object.hasOwn(ROUTES, name || '') ? ROUTES[name] : null;
  if (!route || !Object.hasOwn(route, method)) fail(404, 'not_found', '없는 주소입니다.');
  const DB = await C.db(env);
  const me = await C.needStaff(DB, request, method === 'GET' ? 'viewer' : 'manager');
  const url = new URL(request.url);
  const d = method === 'GET' || method === 'DELETE' ? null : await C.body(request);
  return route[method]({ DB, env, me, id, sub, d, url, q: url.searchParams });
});
