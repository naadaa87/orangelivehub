/** /api/auth/* — 회원가입·로그인·내 정보·비밀번호·탈퇴·최초 관리자 등록 */
import * as C from '../../_lib/core.js';
const { json, fail, str, yes } = C;

const pub = (u) => u && ({
  id: u.id, email: u.email, name: u.name, tel: u.tel || '', role: u.role, company: u.company || '', bizno: u.bizno || '',
  sellerStatus: u.seller_status, categories: C.parse(u.categories, []), marketing: !!u.marketing,
  createdAt: u.created_at, staff: C.STAFF.includes(u.role)
});

const GET = {
  async me(DB, request) { return json({ user: pub(await C.currentUser(DB, request)) }); }
};

const POST = {
  async signup(DB, request, d) {
    await C.limit(DB, 'signup:' + await C.ipHash(DB, request), 10, 3600);
    const mail = C.email(d.email), pw = C.password(d.password), name = str(d.name, 60), tel = C.tel(d.tel);
    if (!name) fail(400, 'bad_name', '이름을 입력해 주세요.');
    if (!yes(d.terms) || !yes(d.privacy) || !yes(d.age)) fail(400, 'no_consent', '필수 동의 항목을 확인해 주세요.');
    const seller = d.type === 'seller';
    const company = str(d.company, 100), bizno = str(d.bizno, 12).replace(/\D/g, '');
    if (seller && !company) fail(400, 'bad_company', '상호 또는 법인명을 입력해 주세요.');
    if (seller && !tel) fail(400, 'bad_tel', '연락처를 입력해 주세요.');
    if (bizno && !validBizno(bizno)) fail(400, 'bad_bizno', '사업자등록번호를 확인해 주세요.');
    if (await DB.prepare(`SELECT 1 FROM users WHERE email = ?`).bind(mail).first()) {
      fail(409, 'exists', '이미 가입된 이메일입니다. 로그인해 주세요.');
    }
    const mk = yes(d.marketing);
    const u = await DB.prepare(
      `INSERT INTO users (email, pw, name, tel, role, company, bizno, seller_status, categories, marketing, marketing_at, agreed_at)
       VALUES (?,?,?,?,?,?,?,?,?,?, CASE WHEN ? THEN datetime('now') END, datetime('now'))
       ON CONFLICT(email) DO NOTHING RETURNING *`
    ).bind(mail, await C.hashPw(pw), name, tel, seller ? 'seller' : 'member', seller ? company : null, seller && bizno ? bizno : null,
      seller ? 'pending' : null, JSON.stringify(C.list(d.categories, 6)), mk ? 1 : 0, mk ? 1 : 0).first();
    if (!u) fail(409, 'exists', '이미 가입된 이메일입니다. 로그인해 주세요.');
    return json({ user: pub(u) }, 200, { 'set-cookie': await C.startSession(DB, request, u) });
  },

  async login(DB, request, d) {
    const mail = C.email(d.email), ip = await C.ipHash(DB, request);
    const key = `login:${ip}:${mail}`, msg = '로그인 시도가 많아 잠시 막아두었습니다. 15분 뒤 다시 시도해 주세요.';
    await C.limit(DB, key, 6, 900, msg);
    await C.limit(DB, `login-all:${mail}`, 40, 900, msg);
    await C.limit(DB, `login-ip:${ip}`, 60, 900, msg);
    const u = await DB.prepare(`SELECT * FROM users WHERE email = ?`).bind(mail).first();
    const good = await C.checkPw(String(d.password || '').slice(0, 100), u && u.pw);
    if (!u || !good) fail(401, 'bad_login', '이메일 또는 비밀번호가 맞지 않습니다.');
    if (u.status !== 'active') fail(403, 'suspended', '이용이 정지된 계정입니다. 고객지원으로 문의해 주세요.');
    await DB.prepare(`DELETE FROM throttle WHERE k = ? OR reset_at < unixepoch()`).bind(key).run();
    const set = await C.startSession(DB, request, u);
    if (C.STAFF.includes(u.role)) await C.audit(DB, u, '관리자 로그인');
    return json({ user: pub(u) }, 200, { 'set-cookie': set });
  },

  async logout(DB, request) {
    const t = C.sessionToken(request);
    if (t) await DB.prepare(`DELETE FROM sessions WHERE hash = ?`).bind(await C.sha256(t)).run();
    return json({ ok: true }, 200, { 'set-cookie': C.endCookie(request) });
  },

  async profile(DB, request, d) {
    const u = await C.needUser(DB, request);
    const name = str(d.name, 60), mk = yes(d.marketing) ? 1 : 0;
    if (!name) fail(400, 'bad_name', '이름을 입력해 주세요.');
    const r = await DB.prepare(
      `UPDATE users SET name = ?, tel = ?, categories = ?, marketing_at = CASE WHEN marketing <> ? THEN datetime('now') ELSE marketing_at END,
        marketing = ? WHERE id = ? RETURNING *`
    ).bind(name, C.tel(d.tel), JSON.stringify(C.list(d.categories, 6)), mk, mk, u.id).first();
    return json({ user: pub(r) });
  },

  async password(DB, request, d) {
    const u = await C.needUser(DB, request);
    await C.limit(DB, 'pw:' + u.id, 8, 900);
    if (!await C.checkPw(String(d.current || '').slice(0, 100), u.pw)) fail(400, 'bad_login', '현재 비밀번호가 맞지 않습니다.');
    await DB.batch([
      DB.prepare(`UPDATE users SET pw = ? WHERE id = ?`).bind(await C.hashPw(C.password(d.password)), u.id),
      DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(u.id)
    ]);
    return json({ ok: true }, 200, { 'set-cookie': await C.startSession(DB, request, u) });
  },

  /** 관리자가 발급한 재설정 링크로 비밀번호를 새로 정합니다. */
  async reset(DB, request, d) {
    await C.limit(DB, 'reset:' + await C.ipHash(DB, request), 20, 900);
    const pw = C.password(d.password);
    const t = await DB.prepare(`DELETE FROM reset_tokens WHERE hash = ? AND expires_at > datetime('now') RETURNING user_id`)
      .bind(await C.sha256(str(d.token, 100))).first();
    if (!t) fail(400, 'bad_token', '링크가 만료되었거나 이미 사용되었습니다. 새 링크를 요청해 주세요.');
    await DB.batch([
      DB.prepare(`UPDATE users SET pw = ? WHERE id = ?`).bind(await C.hashPw(pw), t.user_id),
      DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(t.user_id)
    ]);
    return json({ ok: true });
  },

  async withdraw(DB, request, d) {
    const u = await C.needUser(DB, request);
    if (C.STAFF.includes(u.role)) fail(400, 'staff', '관리자 계정은 이 화면에서 탈퇴할 수 없습니다.');
    await C.limit(DB, 'pw:' + u.id, 8, 900);
    if (!await C.checkPw(String(d.password || '').slice(0, 100), u.pw)) fail(400, 'bad_login', '비밀번호가 맞지 않습니다.');
    await DB.batch([
      DB.prepare(`UPDATE leads SET user_id = NULL WHERE user_id = ?`).bind(u.id),
      DB.prepare(`UPDATE broadcasts SET seller_user_id = NULL WHERE seller_user_id = ?`).bind(u.id),
      DB.prepare(`DELETE FROM favorites WHERE user_id = ?`).bind(u.id),
      DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(u.id),
      DB.prepare(`DELETE FROM users WHERE id = ?`).bind(u.id)
    ]);
    return json({ ok: true }, 200, { 'set-cookie': C.endCookie(request) });
  }
};

/**
 * 최초 최고관리자 등록. Cloudflare 에 넣어둔 ADMIN_SETUP_KEY 를 아는 사람만 할 수 있습니다.
 * 이미 등록된 최고관리자의 이메일이면 비밀번호를 새로 정하는 복구 수단이 됩니다.
 */
async function setup(env, request) {
  if (request.method === 'GET') {
    if (!env.DB) return json({ db: false, key: !!env.ADMIN_SETUP_KEY, owner: false });
    const DB = await C.db(env);
    return json({ db: true, key: !!env.ADMIN_SETUP_KEY, owner: !!await DB.prepare(`SELECT 1 FROM users WHERE role = 'owner'`).first() });
  }
  const DB = await C.db(env);
  const d = await C.body(request);
  if (String(env.ADMIN_SETUP_KEY || '').length < 12) fail(503, 'no_key', 'ADMIN_SETUP_KEY 를 12자 이상으로 먼저 등록해 주세요.');
  await C.limit(DB, 'setup:' + await C.ipHash(DB, request), 8, 900);
  if (!C.same(await C.sha256(String(d.key || '')), await C.sha256(env.ADMIN_SETUP_KEY))) fail(403, 'bad_key', '설정 키가 맞지 않습니다.');
  const mail = C.email(d.email), hash = await C.hashPw(C.password(d.password)), name = str(d.name, 60) || '최고관리자';

  let u = await DB.prepare(
    `INSERT INTO users (email, pw, name, role, agreed_at) SELECT ?, ?, ?, 'owner', datetime('now')
     WHERE NOT EXISTS (SELECT 1 FROM users WHERE role = 'owner') ON CONFLICT(email) DO NOTHING RETURNING *`
  ).bind(mail, hash, name).first();
  if (u) await C.audit(DB, u, '최고관리자 등록');
  else {
    u = await DB.prepare(`UPDATE users SET pw = ?, status = 'active' WHERE email = ? AND role = 'owner' RETURNING *`).bind(hash, mail).first();
    if (!u) fail(409, 'exists', '이미 최고관리자가 있거나 일반 회원으로 가입된 이메일입니다.');
    await DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(u.id).run();
    await C.audit(DB, u, '최고관리자 비밀번호 복구');
  }
  return json({ user: pub(u) }, 200, { 'set-cookie': await C.startSession(DB, request, u) });
}

function validBizno(n) {
  if (!/^\d{10}$/.test(n)) return false;
  const w = [1, 3, 7, 1, 3, 7, 1, 3, 5];
  let s = w.reduce((a, k, i) => a + k * +n[i], 0) + Math.floor(+n[8] * 5 / 10);
  return (10 - s % 10) % 10 === +n[9];
}

export const onRequest = C.handle(async ({ request, env, params }) => {
  if (params.action === 'setup') return setup(env, request);
  const table = request.method === 'GET' ? GET : request.method === 'POST' ? POST : {};
  if (!Object.hasOwn(table, params.action)) fail(404, 'not_found', '없는 주소입니다.');
  const DB = await C.db(env);
  return table[params.action](DB, request, request.method === 'POST' ? await C.body(request) : null);
});
