/**
 * POST /api/track — KPI용 방문·행동 집계
 * 개인을 알아볼 수 있는 값은 저장하지 않습니다. 하루 단위로만 유효한 암호값으로
 * 같은 날 중복 방문만 걸러내고, 그 값도 이틀 뒤 지웁니다.
 */
import { handle, db, body, ipHash, today, str } from '../_lib/core.js';

const PAGES = ['home', 'schedule', 'broadcast', 'products', 'replay', 'seller', 'studio', 'fulfillment', 'support',
  'policy', 'guide', 'guide-live-start', 'guide-live-stock', 'guide-studio-checklist', 'login', 'mypage'];
const EVENTS = ['channel_click', 'calendar_add', 'share', 'sim_use'];
const CH = ['naver', 'youtube', 'kakao', 'tiktok'];

export const onRequestPost = handle(async ({ request, env }) => {
  const ok = new Response(null, { status: 204 });
  if (/bot|crawl|spider|slurp|yeti|headless|preview/i.test(request.headers.get('user-agent') || '')) return ok;
  const DB = await db(env);
  const d = await body(request);
  const date = today();
  const up = (metric, label = '') => DB.prepare(
    `INSERT INTO stats_daily (date, metric, label, n) VALUES (?,?,?,1)
     ON CONFLICT(date, metric, label) DO UPDATE SET n = n + 1`).bind(date, metric, label);

  if (EVENTS.includes(d.event)) {
    await up(d.event, CH.includes(d.label) ? d.label : '').run();
    return ok;
  }
  if (!PAGES.includes(d.page)) return ok;

  const v = await ipHash(DB, request, date + (request.headers.get('user-agent') || ''));
  const ins = await DB.prepare(`INSERT OR IGNORE INTO visitors (date, vhash) VALUES (?,?)`).bind(date, v).run();
  const jobs = [up('pageview', d.page)];
  if (ins.meta.changes) {
    jobs.push(up('visitor'), up('source', source(str(d.ref, 200))));
    jobs.push(DB.prepare(`DELETE FROM visitors WHERE date < date(?, '-2 days')`).bind(date));
  }
  await DB.batch(jobs);
  return ok;
});

function source(host) {
  if (!host) return '직접 방문';
  const map = [[/naver\./, '네이버'], [/google\./, '구글'], [/youtube\.|youtu\.be/, '유튜브'], [/instagram\./, '인스타그램'],
    [/kakao|daum\./, '카카오·다음'], [/tiktok\./, '틱톡'], [/facebook\./, '페이스북'],
    [/chatgpt|openai|perplexity|claude|gemini/, 'AI 검색'],
    [/hmkholdings|orange1000|hmkstorage|orangemembership|hmkpartner|kimjaedong/, '그룹 사이트']];
  const m = map.find(([re]) => re.test(host));
  return m ? m[1] : '기타 사이트';
}
