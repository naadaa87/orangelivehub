/** 공통 도구 — 응답, 데이터베이스 준비, 로그인 세션, 비밀번호, 권한, 기록 */
import { TABLES, COLUMNS, VERSION } from './schema.js';

export const STAFF = ['viewer', 'manager', 'owner'];
export const RANK = { member: 0, seller: 0, viewer: 1, manager: 2, owner: 3 };

export class HttpError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
export const fail = (status, code, message) => { throw new HttpError(status, code, message); };

export const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }
  });

/** 모든 API를 감싸 오류를 같은 모양으로 돌려줍니다. 내부 오류 내용은 밖으로 내보내지 않습니다. */
export const handle = (fn) => async (ctx) => {
  try {
    if (!['GET', 'HEAD'].includes(ctx.request.method)) checkOrigin(ctx.request);
    return await fn(ctx);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.code, message: e.message }, e.status);
    console.error(e);
    return json({ error: 'server_error', message: '처리 중 문제가 생겼습니다. 잠시 후 다시 시도해 주세요.' }, 500);
  }
};

/** 다른 사이트에서 보낸 요청은 받지 않습니다. */
function checkOrigin(request) {
  if (request.headers.get('x-sync-token')) return;
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    fail(403, 'bad_origin', '허용되지 않은 요청입니다.');
  }
}

export async function body(request) {
  if (!(request.headers.get('content-type') || '').includes('application/json')) {
    fail(415, 'bad_request', '요청 형식을 읽을 수 없습니다.');
  }
  const text = await request.text();
  if (text.length > 60000) fail(413, 'too_large', '입력한 내용이 너무 깁니다.');
  let v;
  try { v = JSON.parse(text); } catch { fail(400, 'bad_request', '요청 형식을 읽을 수 없습니다.'); }
  if (!v || typeof v !== 'object' || Array.isArray(v)) fail(400, 'bad_request', '요청 형식을 읽을 수 없습니다.');
  return v;
}

/* ---------- 데이터베이스 ---------- */
let ready = null;
export async function db(env) {
  if (!env.DB) fail(503, 'not_configured', '데이터베이스가 아직 연결되지 않았습니다.');
  if (!ready) ready = prepare(env.DB).catch((e) => { ready = null; throw e; });
  await ready;
  return env.DB;
}

async function prepare(DB) {
  try {
    const r = await DB.prepare(`SELECT v FROM meta WHERE k = 'schema'`).first();
    if (r && r.v === VERSION) return;
  } catch { /* 처음 연결된 데이터베이스 */ }
  await DB.batch(TABLES.map((t) => DB.prepare(t)));
  for (const [table, cols] of Object.entries(COLUMNS)) {
    const have = (await DB.prepare(`PRAGMA table_info(${table})`).all()).results.map((c) => c.name);
    for (const [c, type] of Object.entries(cols)) {
      if (have.includes(c)) continue;
      try { await DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${c} ${type}`).run(); }
      catch (e) { if (!/duplicate column/i.test(String(e))) throw e; }
    }
  }
  await DB.batch([
    DB.prepare(`INSERT OR IGNORE INTO meta (k, v) VALUES ('salt', ?)`).bind(randomHex(24)),
    DB.prepare(`INSERT INTO meta (k, v) VALUES ('schema', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`).bind(VERSION)
  ]);
}

/* ---------- 암호화 ---------- */
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (s) => new Uint8Array(s.match(/../g).map((h) => parseInt(h, 16)));
export const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
export const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

const ITER = 100000; // Cloudflare 가 허용하는 최대 반복 횟수
async function derive(pw, saltHex, iter) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: unhex(saltHex), iterations: iter }, key, 256));
}
export async function hashPw(pw) {
  const salt = randomHex(16);
  return `pbkdf2$${ITER}$${salt}$${await derive(pw, salt, ITER)}`;
}
export async function checkPw(pw, stored) {
  const [, iter, salt, want] = (stored || `x$${ITER}$${'00'.repeat(16)}$`).split('$');
  return same(await derive(pw, salt, +iter), want);
}
export function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/* ---------- 접속 정보 · 시도 제한 ---------- */
export async function ipHash(DB, request, extra = '') {
  const s = await DB.prepare(`SELECT v FROM meta WHERE k = 'salt'`).first();
  return (await sha256(s.v + '|' + (request.headers.get('cf-connecting-ip') || '-') + '|' + extra)).slice(0, 24);
}
export async function limit(DB, key, max, seconds, message) {
  const now = Math.floor(Date.now() / 1000);
  const r = await DB.prepare(
    `INSERT INTO throttle (k, n, reset_at) VALUES (?1, 1, ?2)
     ON CONFLICT(k) DO UPDATE SET
       n = CASE WHEN reset_at <= ?3 THEN 1 ELSE n + 1 END,
       reset_at = CASE WHEN reset_at <= ?3 THEN ?2 ELSE reset_at END
     RETURNING n`
  ).bind(key, now + seconds, now).first();
  if (r.n > max) fail(429, 'too_many', message || '시도 횟수가 많습니다. 잠시 후 다시 시도해 주세요.');
}

/* ---------- 로그인 세션 ---------- */
const COOKIE = 'olv_session';
const cookie = (request, value, maxAge) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}` +
  (new URL(request.url).protocol === 'https:' ? '; Secure' : '');

export async function startSession(DB, request, user) {
  const token = randomHex(32);
  const hours = STAFF.includes(user.role) ? 12 : 24 * 14; // 관리자는 12시간 뒤 다시 로그인
  await DB.batch([
    DB.prepare(`DELETE FROM sessions WHERE expires_at < datetime('now')`),
    DB.prepare(`INSERT INTO sessions (hash, user_id, expires_at) VALUES (?, ?, datetime('now', ?))`)
      .bind(await sha256(token), user.id, `+${hours} hours`),
    DB.prepare(`UPDATE users SET last_login_at = datetime('now') WHERE id = ?`).bind(user.id)
  ]);
  return cookie(request, token, hours * 3600);
}
export const endCookie = (request) => cookie(request, '', 0);
export function sessionToken(request) {
  const m = (request.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})`));
  return m ? m[1] : null;
}
export async function currentUser(DB, request) {
  const t = sessionToken(request);
  if (!t) return null;
  return DB.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.hash = ? AND s.expires_at > datetime('now') AND u.status = 'active'`
  ).bind(await sha256(t)).first();
}
export async function needUser(DB, request) {
  return (await currentUser(DB, request)) || fail(401, 'login_required', '로그인이 필요합니다.');
}
export async function needStaff(DB, request, role = 'viewer') {
  const u = await needUser(DB, request);
  if (RANK[u.role] < RANK[role]) fail(403, 'forbidden', '이 작업을 할 권한이 없습니다.');
  return u;
}

export const audit = (DB, user, action, target = '', detail = '') =>
  DB.prepare(`INSERT INTO audit_log (actor, action, target, detail) VALUES (?,?,?,?)`)
    .bind(user ? `${user.name} (#${user.id})` : '시스템', action, String(target), String(detail).slice(0, 500)).run();

/* ---------- 입력값 ---------- */
export const str = (v, max = 200) => (v == null ? '' : String(v).trim().slice(0, max));
export const yes = (v) => v === true || v === 'true' || v === 'on' || v === '1' || v === 1;
export const int = (v) => Math.max(0, Math.min(1e13, Math.round(Number(v)) || 0));
export const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)) &&
  new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;
export const isTime = (v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export const list = (v, max = 30) => [].concat(v == null ? [] : v).map((x) => str(x, 120)).filter(Boolean).slice(0, max);
export const parse = (v, d) => { try { return JSON.parse(v) ?? d; } catch { return d; } };
export const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜

export function email(v) {
  const e = str(v, 160).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) fail(400, 'bad_email', '이메일 형식을 확인해 주세요.');
  return e;
}
export function password(v) {
  const p = String(v || '');
  if (p.length < 8 || p.length > 100 || !/[A-Za-z]/.test(p) || !/\d/.test(p)) {
    fail(400, 'bad_password', '비밀번호는 영문과 숫자를 포함해 8자 이상으로 입력해 주세요.');
  }
  return p;
}
export function tel(v) {
  const t = str(v, 20);
  if (t && !/^[0-9\-+() ]{9,20}$/.test(t)) fail(400, 'bad_tel', '연락처를 확인해 주세요.');
  return t || null;
}
