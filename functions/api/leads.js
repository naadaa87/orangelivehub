/**
 * POST /api/leads — 셀러 신청·브랜드 제안·스튜디오 대관·문의·방송 알림·방송 편성 신청
 *   · 개인정보 수집·이용 동의가 없으면 저장하지 않습니다.
 *   · 광고성 정보 수신은 별도 동의(marketing)로만 처리합니다.
 *   · 접속 IP는 원문으로 남기지 않습니다.
 *   · 저장되지 않았으면 접수번호를 주지 않습니다.
 */
import { handle, json, db, body, fail, str, yes, email, tel, list, limit, ipHash, currentUser, today } from '../_lib/core.js';

const TEAM = {
  seller: '셀러영업팀', brand: '셀러영업팀', studio: '스튜디오운영팀', notify: '마케팅팀', proposal: '콘텐츠팀',
  broadcast: '콘텐츠팀', order: '커머스운영팀', delivery: '물류운영팀', return: 'CS팀', account: 'CS팀', etc: '통합 접수'
};
const PREFIX = { seller: 'SLR', brand: 'BRD', studio: 'STD', notify: 'NTF', inquiry: 'INQ', proposal: 'PRP' };
const KNOWN = ['kind', 'name', 'company', 'brand', 'email', 'tel', 'agree', 'marketing', '_hp'];

export const onRequestPost = handle(async ({ request, env }) => {
  const DB = await db(env);
  const d = await body(request);
  if (d._hp) return json({ ok: true, ref_no: 'IGNORED' }); // 사람에게 보이지 않는 칸 — 자동 등록 차단

  const kind = String(d.kind || '');
  if (!Object.hasOwn(PREFIX, kind)) fail(400, 'bad_kind', '접수 유형이 올바르지 않습니다.');
  if (!yes(d.agree)) fail(400, 'no_consent', '개인정보 수집·이용 동의가 필요합니다.');

  const user = await currentUser(DB, request);
  if (kind === 'proposal' && !(user && user.role === 'seller' && user.seller_status === 'approved')) {
    fail(403, 'forbidden', '승인된 셀러만 방송 편성을 신청할 수 있습니다.');
  }
  const mail = kind === 'proposal' ? user.email : email(d.email);
  const phone = kind === 'proposal' ? user.tel : tel(d.tel);
  const ip = await ipHash(DB, request);
  await limit(DB, 'lead:' + ip, 20, 3600, '짧은 시간에 접수가 많았습니다. 한 시간 뒤 다시 시도해 주세요.');

  const payload = {};
  for (const [k, v] of Object.entries(d).slice(0, 40)) {
    if (KNOWN.includes(k) || !/^\w{1,30}$/.test(k)) continue;
    payload[k] = Array.isArray(v) ? list(v) : str(v, 3000);
  }
  if (d.brand) payload.brand = str(d.brand);
  const assigned = TEAM[kind === 'inquiry' && Object.hasOwn(TEAM, d.type) ? d.type : kind] || TEAM.etc;
  const mk = yes(d.marketing) ? 1 : 0;
  const ref = `${PREFIX[kind]}-${today().slice(2).replace(/-/g, '')}-${crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase().padStart(7, '0').slice(-6)}`;

  const jobs = [DB.prepare(
    `INSERT INTO leads (ref_no, kind, name, company, email, tel, payload, consent, marketing, assigned_to, ip_hash, user_id, state)
     VALUES (?,?,?,?,?,?,?,1,?,?,?,?,?)`
  ).bind(ref, kind, str(d.name) || (user ? user.name : ''), str(d.company) || (user && user.company) || '',
    mail, phone, JSON.stringify(payload), mk, assigned, ip, user ? user.id : null,
    kind === 'notify' ? 'done' : 'received')] // 알림 신청은 따로 처리할 일이 없습니다;

  if (kind === 'notify') {
    jobs.push(DB.prepare(
      `INSERT INTO subscribers (email, tel, categories, marketing, unsub_token) VALUES (?,?,?,?,?)
       ON CONFLICT(email) DO UPDATE SET tel = excluded.tel, categories = excluded.categories,
         marketing = excluded.marketing, unsubscribed_at = NULL`
    ).bind(mail, phone, JSON.stringify(list(d.cat)), mk, crypto.randomUUID()));
  }
  await DB.batch(jobs);
  return json({ ok: true, ref_no: ref, assigned_to: assigned });
});
