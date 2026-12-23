/* 오렌지 라이브 커머스 관리자 */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var app = $('#app'), dlg = $('#dlg'), me = null, todo = {};

  var CATS = ['뷰티', '패션·잡화', '신선식품', '생활·주방', '건강식품', '가전·디지털'];
  var CH = { naver: '네이버', youtube: '유튜브', kakao: '카카오', tiktok: '틱톡' };
  var ROOMS = ['STUDIO A', 'STUDIO B', 'BOOTH C'];
  var TEAMS = ['셀러영업팀', '스튜디오운영팀', '콘텐츠팀', '마케팅팀', '커머스운영팀', '물류운영팀', 'CS팀', '통합 접수'];
  var KIND = { seller: '셀러 신청', proposal: '방송 편성 신청', brand: '브랜드 제안', studio: '스튜디오 대관', inquiry: '고객 문의', notify: '방송 알림' };
  var STATE = { received: ['접수', 'blue'], reviewing: ['검토 중', 'amber'], done: ['완료', 'green'], rejected: ['반려', ''] };
  var SELLER = { pending: ['심사 대기', 'amber'], approved: ['승인', 'green'], rejected: ['반려', ''] };
  var ROLE = { member: '일반회원', seller: '셀러', viewer: '조회 전용', manager: '운영자', owner: '최고관리자' };
  var METRIC = { visitor: ['방문자', '명'], signup: ['회원가입', '명'], seller_lead: ['셀러 신청', '건'], broadcast: ['방송', '회'], viewers: ['방송 시청자', '명'], orders: ['주문', '건'], gmv: ['방송 매출', '원'] };
  var PAGES = { home: '홈', schedule: '편성표', broadcast: '방송 상세', products: '상품·기획전', replay: '다시보기', seller: '셀러 센터', studio: '스튜디오', fulfillment: '물류·보관', support: '고객지원', policy: '약관', guide: '셀러 가이드', 'guide-live-start': '가이드: 시작하기', 'guide-live-stock': '가이드: 재고', 'guide-studio-checklist': '가이드: 스튜디오', login: '로그인', mypage: '마이페이지' };
  var THUMBS = [['studio-set.webp', '스튜디오 전경'], ['live-fresh.webp', '신선식품 1'], ['live-fresh2.webp', '신선식품 2'], ['live-beauty.webp', '뷰티 1'], ['live-beauty2.webp', '뷰티 2'], ['live-fashion.webp', '패션 1'], ['live-fashion2.webp', '패션 2'], ['living-goods.webp', '생활용품'], ['seller-live.webp', '셀러 방송'], ['openweek.webp', '기획전']];
  var LABEL = { type: '문의 유형', cat: '카테고리', category: '카테고리', exp: '방송 경험', mode: '진행 방식', ch: '운영 채널', portfolio: '포트폴리오', intro: '소개', bizno: '사업자번호', brand: '브랜드명', deal: '공급 조건', skus: '제안 상품 수', qty: '월 공급량', sample: '샘플', when: '희망 시기', room: '희망 공간', date: '희망 날짜', time: '희망 시간대', opt: '옵션', msg: '내용', order: '주문번호', title: '방송 제목', start: '시작 시각', studio: '희망 공간', items: '상품·수량' };
  var VALUE = { type: { broadcast: '방송·편성', order: '상품·주문', delivery: '배송·물류', 'return': '취소·반품', seller: '셀러·브랜드 입점', studio: '스튜디오 대관', account: '회원·계정', etc: '기타' }, exp: { none: '없음', under10: '10회 미만', under50: '10~50회', over50: '50회 이상' }, mode: { self: '직접 진행', host: '전문 호스트 요청', together: '호스트와 함께', undecided: '미정' }, deal: { buy: '사입', consign: '위탁', fee: '수수료 정산', discuss: '협의' }, sample: { yes: '제공 가능', paid: '유상 가능', no: '어려움' }, room: { A: 'STUDIO A', B: 'STUDIO B', C: 'BOOTH C', ask: '추천 요청' }, opt: { plan: '기획·대본', host: '전문 호스트', multicast: '동시송출', clip: '클립 편집', storage: '상품 사전 입고' }, ch: { naver: '네이버', youtube: '유튜브', kakao: '카카오', tiktok: '틱톡', instagram: '인스타그램', own: '자사몰' }, when: { open: '정식 오픈 주간', q4: '2026년 4분기', '2027h1': '2027년 상반기', anytime: '협의' } };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(n) { return Math.round(n || 0).toLocaleString('ko-KR'); }
  function won(n) { // 큰 금액은 만·억 단위로
    n = Math.round(n || 0); var a = Math.abs(n);
    if (a >= 1e8) return (n / 1e8).toFixed(a >= 1e10 ? 0 : 1).replace(/\.0$/, '') + '억';
    if (a >= 1e6) return num(n / 1e4) + '만';
    return num(n);
  }
  function pct(v, d) { return v == null ? '-' : (v * 100).toFixed(d == null ? 1 : d) + '%'; }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function today() { return iso(new Date(Date.now() + 9 * 36e5)); }
  function add(d, n) { return iso(new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5)); }
  function md(d) { return +d.slice(5, 7) + '.' + +d.slice(8, 10); }
  function dow(d) { return '일월화수목금토'[new Date(d + 'T00:00:00Z').getUTCDay()]; }
  function when(s) { return s ? new Date(s.replace(' ', 'T') + 'Z').toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', year: '2-digit', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '-'; }
  function tag(x) { return x ? '<span class="t' + (x[1] ? ' t--' + x[1] : '') + '">' + esc(x[0]) + '</span>' : ''; }
  function opts(a, v) { return a.map(function (o) { var k = [].concat(o); return '<option value="' + esc(k[0]) + '"' + (String(k[0]) === String(v == null ? '' : v) ? ' selected' : '') + '>' + esc(k[1] == null ? k[0] : k[1]) + '</option>'; }).join(''); }
  function pairs(o) { return Object.keys(o).map(function (k) { return [k, [].concat(o[k])[0]]; }); }
  function f(label, html, cls, hint) { return '<label class="f ' + (cls || '') + '">' + label + html + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</label>'; }
  function inp(name, v, attr) { return '<input class="i" name="' + name + '" value="' + esc(v) + '" ' + (attr || '') + '>'; }
  function sel(name, a, v) { return '<select class="i" name="' + name + '">' + opts(a, v) + '</select>'; }
  function can() { return me.role !== 'viewer'; }
  function boss() { return me.role === 'owner'; }
  function toast(t) { var e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { e.classList.remove('on'); }, 2600); }

  function api(path, method, data) {
    var o = { method: method || 'GET' };
    if (data) { o.headers = { 'content-type': 'application/json' }; o.body = JSON.stringify(data); }
    return fetch('/api/' + path, o).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.ok) return j;
        var e = new Error(j.message || '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.'); e.code = j.error;
        if (e.code === 'login_required' && me) { me = null; if (dlg.open) dlg.close(); gate(); }
        throw e;
      });
    });
  }
  function submit(form, fn) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var er = $('.err', form), b = $$('button', form);
      er.textContent = ''; b.forEach(function (x) { x.disabled = true; });
      var d = {}; new FormData(form).forEach(function (v, k) { if (k.slice(-2) === '[]') (d[k.slice(0, -2)] = d[k.slice(0, -2)] || []).push(v); else d[k] = v; });
      Promise.resolve().then(function () { return fn(d); }).catch(function (x) { er.textContent = x.message; er.scrollIntoView({ block: 'nearest' }); })
        .then(function () { b.forEach(function (x) { x.disabled = false; }); });
    });
  }
  /* 두 번 눌러야 실행되는 버튼 */
  function confirmBtn(b, text, fn) {
    if (!b) return;
    b.addEventListener('click', function () {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = text; return; }
      b.disabled = true;
      fn().catch(function (e) { toast(e.message); b.disabled = false; });
    });
  }
  function open(title, body, foot) {
    dlg.innerHTML = '<form novalidate><div class="dh"><h2 id="dlgT">' + title + '</h2><button type="button" class="b b--s" data-x>닫기</button></div><div class="db">' + body + '<p class="err" role="alert" style="margin-top:14px"></p></div>' + (foot ? '<div class="df">' + foot + '</div>' : '') + '</form>';
    $('[data-x]', dlg).addEventListener('click', function () { dlg.close(); });
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
    return $('form', dlg);
  }
  function linkBox(title, text, link) {
    open(title, '<p>' + text + '</p><div class="copy"><input class="i" readonly value="' + esc(link) + '" aria-label="링크"><button type="button" class="b b--p" id="cp">복사</button></div>');
    $('#cp').addEventListener('click', function () { var i = $('input', dlg); i.select(); navigator.clipboard.writeText(i.value).then(function () { toast('링크를 복사했습니다'); }, function () { toast('선택된 링크를 직접 복사해 주세요'); }); });
  }

  /* ================= 로그인 · 최초 설정 ================= */
  function gate(recover) {
    app.innerHTML = '<p class="boot">확인하고 있습니다</p>';
    fetch('/api/auth/setup').then(function (r) { return r.json(); }).then(function (s) {
      var logo = '<img src="/assets/img/mascot.webp" width="46" height="46" alt="" style="border-radius:50%">';
      if (!s.db || (!s.key && !s.owner)) {
        app.innerHTML = '<div class="gate"><div class="card">' + logo + '<h1>처음 한 번만 연결해 주세요</h1><p>Cloudflare 화면에서 아래 항목을 등록하면 관리자를 사용할 수 있습니다.</p><ol>' +
          (s.db ? '' : '<li><b>데이터베이스 만들기</b><br>Storage &amp; databases → D1 → Create database. 이름은 <code>orangeliveon</code></li><li><b>홈페이지에 연결하기</b><br>Workers &amp; Pages → orangelivehub → Settings → Bindings → Add → D1 database. 이름은 <code>DB</code></li>') +
          (s.key ? '' : '<li><b>설정 키 등록하기</b><br>같은 Settings → Variables and secrets → Add → Secret. 이름은 <code>ADMIN_SETUP_KEY</code>, 값은 직접 정한 12자 이상의 문구</li>') +
          '<li><b>다시 배포하기</b><br>Deployments → 가장 위 배포의 ··· → Retry deployment</li></ol><button class="b b--p" id="re">연결 확인</button></div></div>';
        $('#re').addEventListener('click', function () { gate(); });
        return;
      }
      var first = !s.owner || recover;
      app.innerHTML = '<div class="gate"><div class="card">' + logo + '<h1>' + (!s.owner ? '최고관리자 등록' : recover ? '최고관리자 비밀번호 복구' : '관리자 로그인') + '</h1>' +
        '<p>' + (!s.owner ? 'Cloudflare에 등록한 설정 키로 첫 관리자 계정을 만듭니다.' : recover ? '등록된 최고관리자 이메일과 설정 키로 비밀번호를 새로 정합니다.' : '오렌지 라이브 커머스 운영 화면입니다.') + '</p><form>' +
        (first ? f('설정 키 (ADMIN_SETUP_KEY)', inp('key', '', 'type="password" required autocomplete="off"')) : '') +
        (!s.owner ? f('이름', inp('name', '', 'required autocomplete="name"')) : '') +
        f('이메일', inp('email', '', 'type="email" required autocomplete="username"')) +
        f(first ? '새 비밀번호' : '비밀번호', inp('password', '', 'type="password" required autocomplete="' + (first ? 'new' : 'current') + '-password"'), '', first ? '영문과 숫자를 포함해 8자 이상' : '') +
        '<p class="err" role="alert"></p><button class="b b--p">' + (!s.owner ? '등록하고 시작하기' : recover ? '비밀번호 저장' : '로그인') + '</button></form>' +
        (s.owner ? '<p style="margin-top:16px"><button type="button" class="add" id="rec">' + (recover ? '로그인으로 돌아가기' : '최고관리자 비밀번호를 잊으셨나요') + '</button></p>' : '') + '</div></div>';
      if ($('#rec')) $('#rec').addEventListener('click', function () { gate(!recover); });
      submit($('.gate form'), function (d) {
        return api(first ? 'auth/setup' : 'auth/login', 'POST', d).then(function (r) {
          if (!r.user.staff) throw new Error('관리자 권한이 없는 계정입니다.');
          try { localStorage.setItem('olv_in', '1'); } catch (e) {}
          me = r.user; shell();
        });
      });
    }).catch(function () { app.innerHTML = '<p class="boot">서버에 연결할 수 없습니다. 잠시 후 새로고침해 주세요.</p>'; });
  }

  /* ================= 틀 ================= */
  var MENU = [['kpi', 'KPI 현황'], ['leads', '접수 관리'], ['broadcasts', '편성·방송 성과'], ['studio', '스튜디오 예약'], ['members', '회원·셀러'], ['subscribers', '알림 구독자'], ['settings', '홈페이지 설정'], ['staff', '관리자·활동 기록']];
  var VIEW = {};
  function shell() {
    var menu = MENU.filter(function (m) { return m[0] !== 'staff' || boss(); });
    app.innerHTML = '<div class="shell"><aside class="side"><a class="brand" href="/" target="_blank"><img src="/assets/img/mascot.webp" width="34" height="34" alt=""><span>오렌지 라이브 커머스<small>관리자</small></span></a><nav aria-label="관리자 메뉴">' +
      menu.map(function (m) { return '<a href="#' + m[0] + '" data-m="' + m[0] + '">' + m[1] + '<span class="cnt" hidden></span></a>'; }).join('') +
      '</nav><div class="me"><b>' + esc(me.name) + '</b><span>' + ROLE[me.role] + '</span><div style="margin-top:8px"><button type="button" class="b b--s" id="out">로그아웃</button></div></div></aside><main class="main" id="v" tabindex="-1"></main></div>';
    $('#out').addEventListener('click', function () { api('auth/logout', 'POST', {}).then(function () { try { localStorage.removeItem('olv_in'); } catch (e) {} me = null; gate(); }).catch(function (e) { toast(e.message); }); });
    route();
    api('admin/summary?from=' + today() + '&to=' + today()).then(counts).catch(function () {});
  }
  function counts(r) {
    todo = r.todo;
    [['leads', todo.new_leads], ['members', todo.sellers], ['broadcasts', todo.no_result]].forEach(function (x) {
      var e = $('[data-m=' + x[0] + '] .cnt'); if (e) { e.hidden = !x[1]; e.textContent = x[1]; }
    });
  }
  function route() {
    if (!me) return;
    var h = location.hash.slice(1).split('?'), k = VIEW[h[0]] && (h[0] !== 'staff' || boss()) ? h[0] : 'kpi';
    $$('[data-m]').forEach(function (a) { if (a.dataset.m === k) { a.setAttribute('aria-current', 'page'); a.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } else a.removeAttribute('aria-current'); });
    var v = document.createElement('div'); // 화면을 옮긴 뒤 늦게 도착한 응답이 새 화면을 덮지 않도록 분리
    $('#v').replaceChildren(v);
    VIEW[k](v, new URLSearchParams(h[1] || ''));
  }
  window.addEventListener('hashchange', route);
  function top(t, p, right) { return '<div class="top"><div><h1>' + t + '</h1>' + (p ? '<p>' + p + '</p>' : '') + '</div><div class="row">' + (right || '') + '</div></div>'; }
  function load(box, p, draw) {
    box.innerHTML = '<p class="none">불러오는 중입니다</p>';
    return p.then(draw).catch(function (e) { box.innerHTML = '<div class="none"><b>불러오지 못했습니다</b>' + esc(e.message) + '</div>'; });
  }
  function pager(d, go) {
    var p = document.createElement('div'); p.className = 'pg';
    p.innerHTML = '<span>전체 ' + num(d.total) + '건</span><span class="row"><button type="button" class="b b--s"' + (d.page <= 1 ? ' disabled' : '') + '>이전</button>' + d.page + ' / ' + d.pages + '<button type="button" class="b b--s"' + (d.page >= d.pages ? ' disabled' : '') + '>다음</button></span>';
    var b = $$('button', p); b[0].onclick = function () { go(d.page - 1); }; b[1].onclick = function () { go(d.page + 1); };
    return p;
  }
  function seg(name, items, v) { return '<div class="seg" role="group" data-seg="' + name + '">' + items.map(function (i) { return '<button type="button" data-v="' + i[0] + '" aria-pressed="' + (i[0] === v) + '">' + i[1] + '</button>'; }).join('') + '</div>'; }
  function onSeg(root, name, fn) {
    var s = $('[data-seg=' + name + ']', root);
    s.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; $$('button', s).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); fn(b.dataset.v); });
  }
  function onSearch(i, fn) { var t; i.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { fn(i.value.trim()); }, 300); }); }

  /* ================= KPI ================= */
  var range = '30', cur = 'visitor';
  VIEW.kpi = function (v) {
    v.innerHTML = top('KPI 현황', '실제로 쌓인 기록만 집계합니다. 비교는 바로 앞의 같은 기간 기준입니다.', seg('r', [['7', '7일'], ['30', '30일'], ['90', '90일'], ['m', '이번 달'], ['c', '직접 선택']], range) + '<span class="row" id="cus" hidden><input class="i" type="date" aria-label="시작일"><input class="i" type="date" aria-label="종료일"></span>') + '<div id="k"></div>';
    var d = $$('#cus input', v);
    d[0].value = add(today(), -29); d[1].value = today();
    function go() {
      var to = today(), from = range === 'm' ? to.slice(0, 8) + '01' : add(to, 1 - (+range || 30));
      if (range === 'c') { from = d[0].value; to = d[1].value; }
      $('#cus', v).hidden = range !== 'c';
      if (!from || !to) return;
      load($('#k', v), api('admin/summary?from=' + from + '&to=' + to), function (r) { counts(r); drawKpi($('#k', v), r, go); });
    }
    onSeg(v, 'r', function (x) { range = x; go(); });
    d.forEach(function (i) { i.addEventListener('change', go); });
    go();
  };
  function delta(a, b, lowGood) {
    if (!b) return a ? '이전 기간 기록 없음' : '기록 없음';
    var c = (a - b) / b, good = lowGood ? c < 0 : c > 0;
    if (Math.abs(c) < .0005) return '이전 기간과 같음';
    return '<span class="' + (good ? 'up' : 'dn') + '">' + (c > 0 ? '▲ ' : '▼ ') + Math.abs(c * 100).toFixed(1) + '%</span> 이전 기간 대비';
  }
  function tile(label, val, unit, sub) { return '<dl class="card kp"><dt>' + label + '</dt><dd>' + val + (unit && val !== '-' ? '<small>' + unit + '</small>' : '') + '</dd><p>' + sub + '</p></dl>'; }
  function bars(rows, key, fmt, unit) {
    if (!rows.length) return '<p class="none">이 기간의 기록이 없습니다</p>';
    var m = Math.max.apply(null, rows.map(function (r) { return r[key]; })) || 1;
    return '<ul class="hb">' + rows.map(function (r) { return '<li title="' + esc(r.label) + ' ' + num(r[key]) + unit + '"><span>' + esc(r.label) + '</span><span><i style="width:' + Math.max(0, r[key] / m * 100) + '%"></i></span><em>' + fmt(r[key]) + unit + '</em></li>'; }).join('') + '</ul>';
  }
  function name(rows, map) { return rows.map(function (r) { return Object.assign({}, r, { label: map[r.label] || r.label }); }); }
  function rtable(rows, first, extra) {
    if (!rows.length) return '<p class="none">성과가 입력된 방송이 없습니다</p>';
    return '<div class="tw"><table><thead><tr><th>' + first + '</th>' + (extra ? '<th class="n">방송</th>' : '') + '<th class="n">시청자</th><th class="n">주문</th><th class="n">전환율</th><th class="n">매출</th><th class="n">환불</th><th class="n">비용</th><th class="n">비용 차감 후</th></tr></thead><tbody>' +
      rows.map(function (r) { return '<tr><td>' + esc(r.label) + (r.date ? '<small>' + r.date + '</small>' : '') + '</td>' + (extra ? '<td class="n">' + num(r.shows) + '</td>' : '') + '<td class="n">' + num(r.viewers) + '</td><td class="n">' + num(r.orders) + '</td><td class="n">' + pct(r.viewers ? r.orders / r.viewers : null) + '</td><td class="n">' + num(r.gmv) + '</td><td class="n">' + num(r.refund) + '</td><td class="n">' + num(r.cost) + '</td><td class="n"><b>' + num(r.gmv - r.refund - r.cost) + '</b></td></tr>'; }).join('') + '</tbody></table></div>';
  }
  function drawKpi(box, r, again) {
    var n = r.now, p = r.prev, t = r.todo;
    var T = [['leads?state=received', '새 접수', t.new_leads], ['leads?state=received', '3일 넘게 미처리', t.late_leads, 1], ['members?role=pending', '셀러 심사 대기', t.sellers], ['broadcasts?f=noresult', '성과 미입력 방송', t.no_result, 1], ['broadcasts?f=nolink', '3일 내 방송 중 링크 없음', t.no_link, 1]];
    var hasT = Object.keys(r.targets).length;
    box.innerHTML =
      '<div class="card todo">' + T.map(function (x) { return '<a href="#' + x[0] + '" class="' + (x[3] && x[2] ? 'hot' : '') + '"><b>' + num(x[2]) + '건</b>' + x[1] + '</a>'; }).join('') + '</div>' +
      '<div class="g g4">' +
      tile('방문자', num(n.visitor), '명', delta(n.visitor, p.visitor)) +
      tile('회원가입', num(n.signup), '명', delta(n.signup, p.signup) + ' · 셀러 ' + num(n.seller_signup) + '명') +
      tile('신청·문의', num(n.lead_work), '건', delta(n.lead_work, p.lead_work) + ' · 처리 ' + num(n.lead_closed) + '건') +
      tile('평균 처리 시간', n.lead_hours == null ? '-' : n.lead_hours < 48 ? n.lead_hours.toFixed(1) : (n.lead_hours / 24).toFixed(1), n.lead_hours == null ? '' : n.lead_hours < 48 ? '시간' : '일', n.lead_hours == null ? '처리된 접수 없음' : p.lead_hours == null ? '이전 기간 기록 없음' : delta(n.lead_hours, p.lead_hours, true)) +
      tile('방송 매출', won(n.gmv), '원', delta(n.gmv, p.gmv)) +
      tile('환불 뺀 매출', won(n.net), '원', '환불률 ' + pct(n.refund_rate)) +
      tile('구매전환율', pct(n.cvr), '', '시청 ' + num(n.viewers) + '명 · 주문 ' + num(n.orders) + '건') +
      tile('평균 주문금액', n.aov == null ? '-' : num(n.aov), '원', '방송 ' + num(n.broadcast) + '회 중 ' + num(n.reported) + '회 성과 입력') + '</div>' +
      '<section class="card" style="margin-bottom:16px"><div class="top" style="margin-bottom:12px"><h2 class="h2" style="margin:0">일별 추이</h2><div class="row">' + seg('m', [['visitor', '방문자'], ['signup', '회원가입'], ['lead', '전체 접수'], ['gmv', '방송 매출']], cur) + '<button type="button" class="b b--s" id="tb" aria-pressed="false">표로 보기</button></div></div><div class="chart" id="ln"></div></section>' +
      '<div class="g g2"><section class="card"><h2>' + +r.month.slice(5) + '월 목표 달성<small>월 누적 기준</small></h2>' +
      (hasT ? '<ul class="goal">' + Object.keys(METRIC).filter(function (k) { return r.targets[k]; }).map(function (k) { var a = r.monthActual[k], g = r.targets[k]; return '<li><div><span>' + METRIC[k][0] + '</span><span><b>' + (k === 'gmv' ? won(a) : num(a)) + '</b> / ' + (k === 'gmv' ? won(g) : num(g)) + METRIC[k][1] + ' · ' + Math.floor(a / g * 100) + '%</span></div><div class="meter"><i style="width:' + Math.min(100, a / g * 100) + '%"></i></div></li>'; }).join('') + '</ul>' : '<p class="none">아직 정한 목표가 없습니다</p>') +
      (can() ? '<button type="button" class="b b--s" id="tg" style="margin-top:12px">목표 설정</button>' : '') + '</section>' +
      '<section class="card"><h2>셀러 확보 단계<small>기간 내 발생 건수</small></h2><ul class="fun">' + [['셀러 센터 조회', r.funnel.view], ['가입·입점 신청', r.funnel.apply], ['승인', r.funnel.approved], ['첫 방송', r.funnel.first_show]].map(function (x) { return '<li><b>' + num(x[1]) + '</b><small>' + x[0] + '</small></li>'; }).join('') + '</ul>' +
      '<h2 class="h2" style="margin:26px 0 10px">스튜디오 가동률 ' + pct(n.room_rate) + '</h2>' + bars(ROOMS.map(function (k) { return { label: k, n: n.room_hours[k] }; }), 'n', function (x) { return Math.round(x * 10) / 10; }, '시간') + '<p class="hint" style="margin-top:8px">09~22시 운영 기준. 확정된 방송과 대관만 계산합니다.</p></section></div>' +
      '<div class="g g3"><section class="card"><h2>유입 경로<small>방문자</small></h2>' + bars(r.sources, 'n', num, '명') + '</section><section class="card"><h2>많이 본 페이지<small>조회수</small></h2>' + bars(name(r.pages, PAGES), 'n', num, '회') + '</section><section class="card"><h2>접수 유형</h2>' + bars(name(r.kinds, KIND), 'n', num, '건') +
      '<p class="hint" style="margin-top:14px">방송 채널 이동 ' + num(n.channel_click) + '회 · 캘린더 담기 ' + num(n.calendar_add) + '회 · 공유 ' + num(n.share) + '회 · 시뮬레이터 이용 ' + num(n.sim_use) + '회</p></section></div>' +
      '<section class="card"><div class="top" style="margin-bottom:12px"><h2 class="h2" style="margin:0">방송 성과</h2>' + seg('p', [['channels', '채널별'], ['categories', '카테고리별'], ['sellers', '셀러별'], ['shows', '방송별']], 'channels') + '</div><div id="pf"></div></section>';

    var asTable = false;
    function chart() { asTable ? dayTable($('#ln', box), r.daily) : line($('#ln', box), r.daily, cur); }
    onSeg(box, 'm', function (x) { cur = x; chart(); });
    $('#tb', box).onclick = function () { asTable = !asTable; this.setAttribute('aria-pressed', asTable); this.textContent = asTable ? '그래프로 보기' : '표로 보기'; chart(); };
    function perf(k) { $('#pf', box).innerHTML = rtable(k === 'channels' ? name(r.channels, CH) : r[k], { channels: '채널', categories: '카테고리', sellers: '셀러', shows: '방송' }[k], k === 'sellers'); }
    onSeg(box, 'p', perf);
    if ($('#tg', box)) $('#tg', box).onclick = function () { targets(r.month, again); };
    chart(); perf('channels');
  }
  function dayTable(box, rows) {
    box.innerHTML = '<div class="tw" style="max-height:320px;overflow:auto"><table><thead><tr><th>날짜</th><th class="n">방문자</th><th class="n">회원가입</th><th class="n">전체 접수</th><th class="n">방송 매출</th></tr></thead><tbody>' + rows.slice().reverse().map(function (d) { return '<tr><td>' + d.d + '</td><td class="n">' + num(d.visitor) + '</td><td class="n">' + num(d.signup) + '</td><td class="n">' + num(d.lead) + '</td><td class="n">' + num(d.gmv) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }
  function line(box, rows, k) {
    var unit = { visitor: '명', signup: '명', lead: '건', gmv: '원' }[k], fmt = k === 'gmv' ? won : num;
    var W = Math.max(280, box.clientWidth), H = 240, L = 52, R = 14, T = 14, B = 26, n = rows.length;
    var max = Math.max.apply(null, rows.map(function (d) { return d[k]; }));
    if (!max) { box.innerHTML = '<p class="none">이 기간의 기록이 없습니다</p>'; return; }
    var pow = Math.pow(10, Math.floor(Math.log10(max / 4 || 1))), step = [1, 2, 5, 10].map(function (x) { return x * pow; }).filter(function (x) { return x * 4 >= max; })[0];
    step = Math.max(1, step); var top = step * Math.ceil(max / step);
    var x = function (i) { return n < 2 ? (L + W - R) / 2 : L + (W - L - R) * i / (n - 1); }, y = function (v) { return T + (H - T - B) * (1 - v / top); };
    var pts = rows.map(function (d, i) { return x(i).toFixed(1) + ',' + y(d[k]).toFixed(1); }), g = '';
    for (var v = 0; v <= top; v += step) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#E3E7EC"/><text x="' + (L - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + fmt(v) + '</text>';
    var every = Math.max(1, Math.ceil(n / Math.floor((W - L) / 64)));
    rows.forEach(function (d, i) { if ((n - 1 - i) % every === 0) g += '<text x="' + x(i) + '" y="' + (H - 6) + '" text-anchor="middle">' + md(d.d) + '</text>'; });
    box.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="일별 추이. 자세한 값은 표로 보기에서 확인할 수 있습니다.">' + g +
      '<polygon points="' + x(0) + ',' + y(0) + ' ' + pts.join(' ') + ' ' + x(n - 1) + ',' + y(0) + '" fill="#E85C00" opacity=".1"/><polyline points="' + pts.join(' ') + '" fill="none" stroke="#E85C00" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' +
      '<line id="cx" y1="' + T + '" y2="' + (H - B) + '" stroke="#66758A" visibility="hidden"/><circle id="cd" r="4.5" fill="#E85C00" stroke="#fff" stroke-width="2" cx="' + x(n - 1) + '" cy="' + y(rows[n - 1][k]) + '"/></svg><div class="tip" hidden></div>';
    var svg = $('svg', box), tip = $('.tip', box);
    svg.addEventListener('pointermove', function (e) {
      var b = svg.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - b.left) * W / b.width - L) / ((W - L - R) / Math.max(1, n - 1)))));
      var d = rows[i], c = $('#cx', svg), o = $('#cd', svg);
      c.setAttribute('x1', x(i)); c.setAttribute('x2', x(i)); c.setAttribute('visibility', 'visible');
      o.setAttribute('cx', x(i)); o.setAttribute('cy', y(d[k]));
      tip.hidden = false; tip.innerHTML = '<b>' + num(d[k]) + unit + '</b>' + d.d + ' ' + dow(d.d);
      tip.style.left = Math.max(60, Math.min(W - 60, x(i))) + 'px';
    });
    svg.addEventListener('pointerleave', function () { tip.hidden = true; $('#cx', svg).setAttribute('visibility', 'hidden'); });
  }
  function targets(month, again) {
    api('admin/targets?month=' + month).then(function (r) {
      var fm = open('월간 목표 설정', '<div class="fg">' + f('대상 월', inp('month', month, 'type="month" required'), 'full') + Object.keys(METRIC).map(function (k) { return f(METRIC[k][0] + ' (' + METRIC[k][1] + ')', inp(k, r.targets[k] || '', 'type="number" min="0" placeholder="목표 없음"')); }).join('') + '</div>', '<span></span><button class="b b--p">저장</button>');
      fm.elements.month.addEventListener('change', function () { if (this.value) targets(this.value, again); });
      submit(fm, function (d) { return api('admin/targets', 'POST', { month: d.month, targets: d }).then(function () { dlg.close(); toast('목표를 저장했습니다'); again(); }); });
    }).catch(function (e) { toast(e.message); });
  }

  /* ================= 접수 ================= */
  VIEW.leads = function (v, q0) {
    var st = { kind: q0.get('kind') || '', state: q0.get('state') || '', q: '', page: 1 };
    v.innerHTML = top('접수 관리', '홈페이지에서 들어온 신청과 문의를 확인하고 처리합니다.', can() ? '<a class="b" id="ex">엑셀용 내려받기</a>' : '') +
      '<div class="row" style="margin-bottom:14px"><select class="i" aria-label="유형">' + opts([['', '모든 유형']].concat(pairs(KIND)), st.kind) + '</select>' + seg('s', [['', '전체']].concat(pairs(STATE)), st.state) + '<input class="i" type="search" placeholder="이름, 회사, 접수번호 검색" aria-label="검색"></div><div id="l"></div>';
    var box = $('#l', v);
    function go(p) {
      st.page = p || 1; var qs = new URLSearchParams(st).toString();
      if ($('#ex', v)) $('#ex', v).href = '/api/admin/leads/export?' + qs;
      load(box, api('admin/leads?' + qs), function (d) {
        if (!d.rows.length) { box.innerHTML = '<div class="card none"><b>해당하는 접수가 없습니다</b>조건을 바꾸거나 새 접수를 기다려 주세요.</div>'; return; }
        box.innerHTML = '<div class="tw"><table><thead><tr><th>접수</th><th>신청자</th><th>담당</th><th>상태</th><th>접수일</th></tr></thead><tbody>' + d.rows.map(function (r, i) {
          return '<tr class="go" data-i="' + i + '"><td><button type="button" class="link">' + esc(KIND[r.kind] || r.kind) + '</button><small>' + esc(r.ref_no) + '</small></td><td>' + esc(r.company || r.name || r.email) + '<small>' + esc(r.company ? r.name : r.email) + '</small></td><td class="nw">' + esc(r.assigned_to) + '</td><td>' + tag(STATE[r.state]) + '</td><td class="nw">' + when(r.created_at) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
        box.appendChild(pager(d, go));
        $$('tr[data-i]', box).forEach(function (t) { t.onclick = function () { lead(d.rows[+t.dataset.i], function () { go(st.page); }); }; });
      });
    }
    $('select', v).onchange = function () { st.kind = this.value; go(); };
    onSeg(v, 's', function (x) { st.state = x; go(); });
    onSearch($('input[type=search]', v), function (x) { st.q = x; go(); });
    go();
  };
  function lead(r, again) {
    var p = r.payload || {}, rows = [['신청자', r.name], ['회사', r.company], ['이메일', r.email], ['연락처', r.tel], ['접수일시', when(r.created_at)], ['광고 수신', r.marketing ? '동의' : '동의 안 함']];
    Object.keys(p).forEach(function (k) { rows.push([LABEL[k] || k, [].concat(p[k]).map(function (x) { return (VALUE[k] || {})[x] || x; }).join(', ')]); });
    var body = '<dl class="kv">' + rows.filter(function (x) { return x[1]; }).map(function (x) {
      var link = /^https?:\/\/\S+$/.test(x[1]) ? '<a href="' + esc(x[1]) + '" target="_blank" rel="noopener noreferrer nofollow">' + esc(x[1]) + '</a>' : esc(x[1]);
      return '<dt>' + esc(x[0]) + '</dt><dd>' + link + '</dd>';
    }).join('') + '</dl>';
    if (!can()) { open(KIND[r.kind] + ' · ' + esc(r.ref_no), '<p class="bar-note">조회 전용 계정에는 개인정보와 신청 내용이 가려집니다.</p>' + body); return; }
    var next = { studio: '스튜디오 예약 만들기', proposal: '편성으로 등록' }[r.kind];
    var fm = open(KIND[r.kind] + ' · ' + esc(r.ref_no), body + '<div class="fg">' + f('처리 상태', sel('state', pairs(STATE), r.state)) + f('담당 팀', sel('assigned_to', TEAMS.indexOf(r.assigned_to) < 0 ? [r.assigned_to].concat(TEAMS) : TEAMS, r.assigned_to)) + f('내부 메모', '<textarea class="i" name="memo" maxlength="3000">' + esc(r.memo) + '</textarea>', 'full', '신청자에게는 보이지 않습니다.') + '</div>',
      '<span class="row">' + (boss() ? '<button type="button" class="b b--d" id="del">삭제</button>' : '') + (next ? '<button type="button" class="b" id="nx">' + next + '</button>' : '') + '</span><button class="b b--p">저장</button>');
    submit(fm, function (d) { return api('admin/leads/' + r.id, 'PATCH', d).then(function () { dlg.close(); toast('저장했습니다'); again(); }); });
    confirmBtn($('#del', fm), '한 번 더 누르면 삭제됩니다', function () { return api('admin/leads/' + r.id, 'DELETE').then(function () { dlg.close(); toast('삭제했습니다'); again(); }); });
    if (next) $('#nx', fm).onclick = function () {
      var done = function () { return api('admin/leads/' + r.id, 'PATCH', { state: 'done' }).then(again); };
      if (r.kind === 'studio') {
        var t = /오전/.test(p.time) ? ['09:00', '13:00'] : /저녁/.test(p.time) ? ['18:00', '22:00'] : /종일/.test(p.time) ? ['09:00', '18:00'] : ['13:00', '18:00'];
        booking({ room: VALUE.room[p.room] || 'STUDIO A', date: p.date, start: t[0], end: t[1], title: r.company || r.name, status: 'hold', lead_id: r.id, memo: '접수번호 ' + r.ref_no }, done);
      } else {
        var h = /^\d\d:\d\d$/.test(p.start || '') ? p.start : '20:00', e = Math.min(23, +h.slice(0, 2) + 1);
        broadcast({ title: p.title, cat: p.category, date: p.date, start: h, end: (e < 10 ? '0' : '') + e + (e === 23 && h >= '22:59' ? ':59' : h.slice(2)), studio: ROOMS.indexOf(p.studio) < 0 ? '' : p.studio, seller: r.company, sellerUserId: r.user_id, plan: true, channels: [], channelLinks: {}, lineup: String(p.items || '').split('\n'), note: '' }, done);
      }
    };
  }

  /* ================= 편성 ================= */
  function ended(b) { return Date.parse(b.date + 'T' + b.end + ':00+09:00') < Date.now(); }
  function bstate(b) {
    if (b.status === 'canceled') return ['취소', ''];
    if (Date.parse(b.date + 'T' + b.start + ':00+09:00') <= Date.now() && !ended(b)) return b.plan ? ['계획', 'amber'] : ['방송 중', 'red'];
    if (b.plan) return ['계획', 'amber'];
    return ended(b) ? ['종료', ''] : ['확정', 'blue'];
  }
  VIEW.broadcasts = function (v, q0) {
    var st = q0.get('f') || 'all', q = '', data = [];
    v.innerHTML = top('편성·방송 성과', '여기서 저장한 편성이 홈페이지 편성표에 바로 반영됩니다.', can() ? '<button type="button" class="b b--p" id="nw">방송 등록</button>' : '') + '<div class="row" style="margin-bottom:14px">' + seg('f', [['all', '전체'], ['next', '예정'], ['past', '종료'], ['noresult', '성과 미입력'], ['nolink', '링크 없음']], st) + '<input class="i" type="search" placeholder="제목, 셀러, 진행자 검색" aria-label="검색"></div><div id="l"></div>';
    var box = $('#l', v);
    function draw() {
      if (!data.length) {
        var old = (window.OLH || {}).broadcasts || [];
        box.innerHTML = '<div class="card none"><b>등록된 편성이 없습니다</b>지금 홈페이지에는 처음에 넣어둔 편성 ' + old.length + '건이 표시되고 있습니다.<br>가져오면 이 화면에서 수정할 수 있고, 새로 등록하면 기존 편성 대신 새 편성만 표시됩니다.' + (can() ? '<br><button type="button" class="b" id="im">기존 편성 가져오기</button>' : '') + '</div>';
        if ($('#im', box)) $('#im', box).onclick = function () { this.disabled = true; api('admin/broadcasts/import', 'POST', { items: old }).then(function (r) { toast(r.count + '건을 가져왔습니다'); go(); }).catch(function (e) { toast(e.message); }); };
        return;
      }
      var rows = data.filter(function (b) {
        var e = ended(b), on = b.status !== 'canceled';
        if (st === 'next' && (e || !on)) return false;
        if (st === 'past' && !(e && on)) return false;
        if (st === 'noresult' && !(e && on && !b.plan && !b.result)) return false;
        if (st === 'nolink' && !(!e && on && b.verified.length < b.channels.length)) return false;
        return !q || (b.title + b.seller + b.host).toLowerCase().indexOf(q.toLowerCase()) >= 0;
      });
      if (!rows.length) { box.innerHTML = '<div class="card none"><b>해당하는 방송이 없습니다</b></div>'; return; }
      box.innerHTML = '<div class="tw"><table><thead><tr><th>일시</th><th>방송</th><th>공간</th><th>채널 링크</th><th>상태</th><th class="n">매출</th><th></th></tr></thead><tbody>' + rows.map(function (b) {
        return '<tr><td class="nw">' + b.date + ' ' + b.dow + '<small>' + b.start + '–' + b.end + '</small></td><td style="min-width:200px"><button type="button" class="link" data-e="' + esc(b.id) + '">' + esc(b.title) + '</button><small>' + esc([b.cat, b.seller, b.host].filter(Boolean).join(' · ')) + '</small></td><td class="nw">' + esc(b.studio || '미정') + '</td><td><div class="row" style="gap:4px">' + b.channels.map(function (c) { var ok = b.verified.indexOf(c) >= 0; return tag([CH[c] + (ok ? ' 연결' : ' 없음'), ok ? 'green' : '']); }).join('') + '</div></td><td>' + tag(bstate(b)) + '</td><td class="n">' + (b.result ? num(b.result.gmv) : '-') + '</td><td class="n">' + (can() && b.status !== 'canceled' && !b.plan && ended(b) ? '<button type="button" class="b b--s" data-r="' + esc(b.id) + '">' + (b.result ? '성과 수정' : '성과 입력') + '</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
      var by = function (id) { return data.filter(function (b) { return b.id === id; })[0]; };
      $$('[data-e]', box).forEach(function (b) { b.onclick = function () { broadcast(by(b.dataset.e), go); }; });
      $$('[data-r]', box).forEach(function (b) { b.onclick = function () { results(by(b.dataset.r), go); }; });
    }
    function go() { return load(box, api('admin/broadcasts'), function (r) { data = r.rows; draw(); }); }
    onSeg(v, 'f', function (x) { st = x; draw(); });
    onSearch($('input[type=search]', v), function (x) { q = x; draw(); });
    if ($('#nw', v)) $('#nw', v).onclick = function () { broadcast({ date: add(today(), 1), start: '20:00', end: '21:00', plan: true, channels: ['naver', 'youtube'], channelLinks: {}, lineup: [], studio: 'STUDIO A' }, go); };
    go();
  };
  function broadcast(b, again) {
    if (!can()) { open(esc(b.title), '<dl class="kv"><dt>일시</dt><dd>' + b.date + ' ' + b.start + '–' + b.end + '</dd><dt>셀러</dt><dd>' + esc(b.seller) + '</dd><dt>진행</dt><dd>' + esc(b.host) + '</dd><dt>상품</dt><dd>' + esc(b.lineup.join(', ')) + '</dd></dl>'); return; }
    api('admin/users/sellers').then(function (s) {
      var links = b.channelLinks || {};
      var fm = open(b.id ? '편성 수정 · ' + esc(b.id) : '방송 등록', '<div class="fg">' +
        f('방송 제목', inp('title', b.title, 'required maxlength="120"'), 'full') +
        f('방송일', inp('date', b.date, 'type="date" required')) + f('카테고리', sel('cat', CATS.indexOf(b.cat) < 0 && b.cat ? [b.cat].concat(CATS) : CATS, b.cat)) +
        f('시작', inp('start', b.start, 'type="time" required')) + f('종료', inp('end', b.end, 'type="time" required')) +
        f('스튜디오', sel('studio', [['', '미정']].concat(ROOMS), b.studio)) + f('대표 이미지', sel('thumb', THUMBS, b.thumb)) +
        f('진행자', inp('host', b.host, 'maxlength="40"')) + f('진행자 소개', inp('hostRole', b.hostRole, 'maxlength="60"')) +
        f('셀러 표시명', inp('seller', b.seller, 'maxlength="80"')) + f('셀러 회원 연결', sel('sellerUserId', [['', '연결 안 함']].concat(s.rows.map(function (x) { return [x.id, x.company || '#' + x.id]; })), b.sellerUserId), '', '연결하면 셀러 마이페이지에 방송과 성과가 표시됩니다.') +
        f('편성 상품', '<textarea class="i" name="lineup">' + esc((b.lineup || []).join('\n')) + '</textarea>', 'full', '한 줄에 하나씩 적어 주세요.') +
        '<div class="full"><b style="font-size:13.5px">송출 채널과 시청 링크</b>' + Object.keys(CH).map(function (c) { return '<div class="row" style="margin-top:8px;flex-wrap:nowrap"><label class="ck" style="width:92px;flex:none"><input type="checkbox" name="channels[]" value="' + c + '"' + (b.channels.indexOf(c) >= 0 ? ' checked' : '') + '>' + CH[c] + '</label><input class="i" style="flex:1;min-width:0" name="link_' + c + '" type="url" placeholder="https:// 확인된 시청 주소" aria-label="' + CH[c] + ' 시청 링크" value="' + esc(links[c]) + '"></div>'; }).join('') + '<p class="hint" style="margin-top:6px">링크를 저장하면 편성표의 채널 버튼이 바로 열립니다.</p></div>' +
        f('안내 문구', '<textarea class="i" name="note" maxlength="500">' + esc(b.note) + '</textarea>', 'full') +
        f('확정 여부', sel('plan', [['', '확정된 방송'], ['1', '계획 (홈페이지에 계획으로 표시)']], b.plan ? '1' : ''), '', '계획 상태에서는 성과를 입력할 수 없고 KPI에도 포함되지 않습니다.') + f('편성 상태', sel('status', [['scheduled', '편성'], ['canceled', '취소 (홈페이지에서 숨김)']], b.status)) + '</div>',
        (b.id && boss() ? '<button type="button" class="b b--d" id="del">삭제</button>' : '<span></span>') + '<button class="b b--p">저장</button>');
      submit(fm, function (d) {
        d.lineup = d.lineup.split('\n').map(function (x) { return x.trim(); }).filter(Boolean); d.links = {};
        Object.keys(CH).forEach(function (c) { d.links[c] = d['link_' + c]; });
        d.channels = d.channels || []; d.plan = d.plan === '1';
        Object.keys(CH).forEach(function (c) { if (d.links[c].trim() && d.channels.indexOf(c) < 0) throw new Error(CH[c] + ' 링크를 적으셨습니다. 채널도 함께 선택해 주세요.'); });
        return api('admin/broadcasts' + (b.id ? '/' + b.id : ''), b.id ? 'PATCH' : 'POST', d).then(function () { dlg.close(); toast('편성을 저장했습니다'); again(); });
      });
      confirmBtn($('#del', fm), '한 번 더 누르면 삭제됩니다', function () { return api('admin/broadcasts/' + b.id, 'DELETE').then(function () { dlg.close(); toast('삭제했습니다'); again(); }); });
    }).catch(function (e) { toast(e.message); });
  }
  function results(b, again) {
    api('admin/broadcasts/' + b.id).then(function (r) {
      var m = {}; r.results.forEach(function (x) { m[x.channel] = x; });
      var chs = Object.keys(CH).filter(function (c) { return b.channels.indexOf(c) >= 0 || m[c]; }), C = [['viewers', '시청자'], ['orders', '주문'], ['gmv', '매출(원)'], ['refund', '취소·환불(원)'], ['cost', '비용(원)']];
      if (!chs.length) { open('방송 성과', '<p>이 방송에는 송출 채널이 없습니다. 편성에서 채널을 먼저 선택해 주세요.</p>'); return; }
      var fm = open('방송 성과 · ' + esc(b.title), '<p class="hint" style="margin-bottom:12px">채널 관리 화면의 숫자를 그대로 옮겨 적어 주세요. 비용은 수수료·제작비·물류비를 합한 금액입니다.</p><div class="tw rt"><table><thead><tr><th>채널</th>' + C.map(function (c) { return '<th class="n">' + c[1] + '</th>'; }).join('') + '</tr></thead><tbody>' +
        chs.map(function (c) { return '<tr><td class="nw">' + CH[c] + '</td>' + C.map(function (k) { return '<td><input class="i" inputmode="numeric" name="' + c + '_' + k[0] + '" value="' + (m[c] ? num(m[c][k[0]]) : '') + '" aria-label="' + CH[c] + ' ' + k[1] + '"></td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div><p id="sum" style="margin-top:14px;font-weight:600"></p>', '<span></span><button class="b b--p">저장</button>');
      function val(n) { return +String(fm.elements[n].value).replace(/\D/g, '') || 0; }
      function sum() { var t = {}; C.forEach(function (k) { t[k[0]] = chs.reduce(function (a, c) { return a + val(c + '_' + k[0]); }, 0); }); $('#sum', fm).textContent = '합계 매출 ' + num(t.gmv) + '원 · 전환율 ' + pct(t.viewers ? t.orders / t.viewers : null) + ' · 비용 차감 후 ' + num(t.gmv - t.refund - t.cost) + '원'; }
      fm.addEventListener('input', sum);
      fm.addEventListener('focusout', function (e) { if (e.target.inputMode === 'numeric' && e.target.value) e.target.value = num(val(e.target.name)); });
      sum();
      submit(fm, function () { return api('admin/broadcasts/' + b.id + '/results', 'POST', { rows: chs.map(function (c) { var o = { channel: c }; C.forEach(function (k) { o[k[0]] = val(c + '_' + k[0]); }); return o; }) }).then(function () { dlg.close(); toast('성과를 저장했습니다'); again(); }); });
    }).catch(function (e) { toast(e.message); });
  }

  /* ================= 스튜디오 ================= */
  VIEW.studio = function (v) {
    var d0 = today(), mon = add(d0, -((new Date(d0 + 'T00:00:00Z').getUTCDay() + 6) % 7));
    v.innerHTML = top('스튜디오 예약', '방송 편성과 외부 대관을 함께 봅니다. 시간이 겹치면 저장되지 않습니다.', '<button type="button" class="b" id="pv">이전 주</button><b id="wk" class="nw"></b><button type="button" class="b" id="nx">다음 주</button><button type="button" class="b" id="td">이번 주</button>') + '<div id="l"></div><p class="hint" style="margin-top:12px">주황색은 방송, 파란색은 확정된 대관, 점선은 가예약입니다.</p>';
    var box = $('#l', v);
    function go() {
      var end = add(mon, 6); $('#wk', v).textContent = md(mon) + ' – ' + md(end);
      load(box, api('admin/bookings?from=' + mon + '&to=' + end), function (r) {
        var h = '<div class="hd"></div>';
        for (var i = 0; i < 7; i++) { var d = add(mon, i); h += '<div class="hd' + (d === d0 ? ' now' : '') + '">' + md(d) + ' ' + dow(d) + (d === d0 ? ' 오늘' : '') + '</div>'; }
        ROOMS.forEach(function (room) {
          h += '<div class="hd">' + room + '</div>';
          for (var i = 0; i < 7; i++) {
            var d = add(mon, i), a = r.broadcasts.map(function (x) { return Object.assign({ bc: 1 }, x); }).concat(r.bookings).filter(function (x) { return x.room === room && x.date === d; }).sort(function (x, y) { return x.start < y.start ? -1 : 1; });
            h += '<div class="slot">' + a.map(function (x) { return '<button type="button" class="ev ' + (x.bc ? 'ev--b' : x.status === 'hold' ? 'ev--h' : '') + '" ' + (x.bc ? 'data-bc' : 'data-bk="' + x.id + '"') + '><b>' + x.start + '–' + x.end + '</b>' + esc(x.title) + (x.status === 'hold' ? ' (가예약)' : '') + '</button>'; }).join('') + (can() ? '<button type="button" class="add" data-add="' + room + '|' + d + '" aria-label="' + room + ' ' + d + ' 예약 추가">+ 예약</button>' : '') + '</div>';
          }
        });
        box.innerHTML = '<div class="tw"><div class="wk">' + h + '</div></div>';
        $$('[data-bc]', box).forEach(function (b) { b.onclick = function () { location.hash = 'broadcasts'; }; });
        if (!can()) return;
        $$('[data-bk]', box).forEach(function (b) { b.onclick = function () { booking(r.bookings.filter(function (x) { return x.id === +b.dataset.bk; })[0], go); }; });
        $$('[data-add]', box).forEach(function (b) { b.onclick = function () { var k = b.dataset.add.split('|'); booking({ room: k[0], date: k[1], start: '13:00', end: '17:00', status: 'confirmed' }, go); }; });
      });
    }
    $('#pv', v).onclick = function () { mon = add(mon, -7); go(); }; $('#nx', v).onclick = function () { mon = add(mon, 7); go(); };
    $('#td', v).onclick = function () { mon = add(d0, -((new Date(d0 + 'T00:00:00Z').getUTCDay() + 6) % 7)); go(); };
    go();
  };
  function booking(b, again) {
    var fm = open(b.id ? '예약 수정' : '스튜디오 예약', '<div class="fg">' + f('예약 이름', inp('title', b.title, 'required maxlength="100" placeholder="회사명 또는 성함"'), 'full') + f('공간', sel('room', ROOMS, b.room)) + f('날짜', inp('date', b.date, 'type="date" required')) + f('시작', inp('start', b.start, 'type="time" required')) + f('종료', inp('end', b.end, 'type="time" required')) + f('상태', sel('status', [['confirmed', '확정'], ['hold', '가예약']].concat(b.id ? [['canceled', '취소']] : []), b.status), 'full', '가예약도 시간은 막아두지만 가동률에는 포함되지 않습니다.') + f('메모', '<textarea class="i" name="memo" maxlength="1000">' + esc(b.memo) + '</textarea>', 'full') + '</div>', '<span></span><button class="b b--p">저장</button>');
    submit(fm, function (d) { d.lead_id = b.lead_id; return api('admin/bookings' + (b.id ? '/' + b.id : ''), b.id ? 'PATCH' : 'POST', d).then(function () { dlg.close(); toast('예약을 저장했습니다'); again(); }); });
  }

  /* ================= 회원 ================= */
  VIEW.members = function (v, q0) {
    var st = { role: q0.get('role') || '', q: '', page: 1 };
    v.innerHTML = top('회원·셀러', '셀러 심사와 회원 상태를 관리합니다.', can() ? '<a class="b" id="ex">엑셀용 내려받기</a>' : '') + '<div class="row" style="margin-bottom:14px">' + seg('r', [['', '전체'], ['member', '일반회원'], ['seller', '셀러'], ['pending', '심사 대기']], st.role) + '<input class="i" type="search" placeholder="이름, 이메일, 상호 검색" aria-label="검색"></div><div id="l"></div>';
    var box = $('#l', v);
    function go(p) {
      st.page = p || 1; var qs = new URLSearchParams(st).toString();
      if ($('#ex', v)) $('#ex', v).href = '/api/admin/users/export?' + qs;
      load(box, api('admin/users?' + qs), function (d) {
        if (!d.rows.length) { box.innerHTML = '<div class="card none"><b>해당하는 회원이 없습니다</b></div>'; return; }
        box.innerHTML = '<div class="tw"><table><thead><tr><th>회원</th><th>구분</th><th>상호</th><th>광고 수신</th><th>가입일</th><th>최근 로그인</th></tr></thead><tbody>' + d.rows.map(function (r, i) {
          return '<tr class="go" data-i="' + i + '"><td><button type="button" class="link">' + esc(r.name) + '</button><small>' + esc(r.email) + '</small></td><td><div class="row" style="gap:4px">' + ROLE[r.role] + ' ' + tag(SELLER[r.seller_status]) + (r.status === 'suspended' ? tag(['정지', 'red']) : '') + '</div></td><td>' + esc(r.company || '-') + '</td><td>' + (r.marketing ? '동의' : '-') + '</td><td class="nw">' + when(r.created_at) + '</td><td class="nw">' + when(r.last_login_at) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
        box.appendChild(pager(d, go));
        $$('tr[data-i]', box).forEach(function (t) { t.onclick = function () { member(d.rows[+t.dataset.i], function () { go(st.page); }); }; });
      });
    }
    onSeg(v, 'r', function (x) { st.role = x; go(); });
    onSearch($('input[type=search]', v), function (x) { st.q = x; go(); });
    go();
  };
  function member(u, again) {
    var staff = ['viewer', 'manager', 'owner'].indexOf(u.role) >= 0, self = u.id === me.id;
    var rows = [['이메일', u.email], ['연락처', u.tel], ['구분', ROLE[u.role]], ['상호', u.company], ['사업자번호', u.bizno], ['관심 카테고리', u.categories.join(', ')], ['광고 수신', u.marketing ? '동의' : '동의 안 함'], ['가입일시', when(u.created_at)], ['승인일시', u.approved_at ? when(u.approved_at) : '']];
    var body = '<dl class="kv">' + rows.filter(function (x) { return x[1]; }).map(function (x) { return '<dt>' + x[0] + '</dt><dd>' + esc(x[1]) + '</dd>'; }).join('') + '</dl>';
    if (!can()) { open(esc(u.name), body); return; }
    var fm = open(esc(u.name), body + '<div class="fg">' + (u.role === 'seller' ? f('셀러 심사', sel('seller_status', pairs(SELLER), u.seller_status), '', '승인하면 셀러가 방송 편성을 신청할 수 있습니다.') : '') + (staff && !self ? f('권한', sel('role', [['viewer', ROLE.viewer], ['manager', ROLE.manager], ['owner', ROLE.owner]], u.role)) : '') + (self ? '' : f('이용 상태', sel('status', [['active', '정상'], ['suspended', '이용 정지']], u.status))) + f('내부 메모', '<textarea class="i" name="memo" maxlength="2000">' + esc(u.memo) + '</textarea>', 'full') + '</div>',
      '<span class="row">' + (boss() && !self ? '<button type="button" class="b b--d" id="del">삭제</button>' : '') + '<button type="button" class="b" id="rs">비밀번호 재설정 링크</button></span><button class="b b--p">저장</button>');
    submit(fm, function (d) { return api('admin/users/' + u.id, 'PATCH', d).then(function () { dlg.close(); toast('저장했습니다'); again(); }); });
    $('#rs', fm).onclick = function () { api('admin/users/' + u.id + '/reset', 'POST', {}).then(function (r) { linkBox('비밀번호 재설정 링크', '본인 확인을 마친 뒤 ' + esc(u.name) + '님에게 전달해 주세요. 24시간 안에 한 번만 쓸 수 있습니다.', r.link); }).catch(function (e) { toast(e.message); }); };
    confirmBtn($('#del', fm), '한 번 더 누르면 삭제됩니다', function () { return api('admin/users/' + u.id, 'DELETE').then(function () { dlg.close(); toast('삭제했습니다'); again(); }); });
  }

  /* ================= 구독자 ================= */
  VIEW.subscribers = function (v) {
    var st = { filter: '', cat: '', q: '', page: 1 };
    v.innerHTML = top('알림 구독자', '방송 알림을 신청한 분들입니다. 광고성 안내는 수신에 동의한 분에게만 보내 주세요.', can() ? '<a class="b" id="ex">엑셀용 내려받기</a>' : '') + '<p class="bar-note">이메일·문자 자동 발송은 아직 연결되어 있지 않습니다. 명단을 내려받아 사용 중인 발송 서비스에서 보내 주세요.</p><div class="row" style="margin-bottom:14px">' + seg('f', [['', '전체'], ['marketing', '광고 수신 동의']], '') + '<select class="i" aria-label="관심 카테고리">' + opts([['', '모든 카테고리']].concat(CATS), '') + '</select><input class="i" type="search" placeholder="이메일, 휴대폰 검색" aria-label="검색"></div><div id="l"></div>';
    var box = $('#l', v);
    function go(p) {
      st.page = p || 1; var qs = new URLSearchParams(st).toString();
      if ($('#ex', v)) $('#ex', v).href = '/api/admin/subscribers/export?' + qs;
      load(box, api('admin/subscribers?' + qs), function (d) {
        if (!d.rows.length) { box.innerHTML = '<div class="card none"><b>해당하는 구독자가 없습니다</b></div>'; return; }
        box.innerHTML = '<div class="tw"><table><thead><tr><th>이메일</th><th>휴대폰</th><th>관심 카테고리</th><th>광고 수신</th><th>신청일</th><th></th></tr></thead><tbody>' + d.rows.map(function (r) { return '<tr><td>' + esc(r.email) + '</td><td class="nw">' + esc(r.tel || '-') + '</td><td>' + esc(r.categories.join(', ') || '-') + '</td><td>' + (r.marketing ? tag(['동의', 'green']) : '-') + '</td><td class="nw">' + when(r.created_at) + '</td><td class="n">' + (can() ? '<button type="button" class="b b--s" data-d="' + r.id + '">수신 해지</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
        box.appendChild(pager(d, go));
        $$('[data-d]', box).forEach(function (b) { confirmBtn(b, '명단에서 삭제', function () { return api('admin/subscribers/' + b.dataset.d, 'DELETE').then(function () { toast('해지하고 명단에서 지웠습니다'); go(st.page); }); }); });
      });
    }
    onSeg(v, 'f', function (x) { st.filter = x; go(); });
    $('select', v).onchange = function () { st.cat = this.value; go(); };
    onSearch($('input[type=search]', v), function (x) { st.q = x; go(); });
    go();
  };

  /* ================= 설정 ================= */
  VIEW.settings = function (v) {
    v.innerHTML = top('홈페이지 설정', '저장하면 1분 안에 홈페이지에 반영됩니다.') + '<div id="l"></div>';
    load($('#l', v), api('admin/settings'), function (r) {
      var s = r.settings, c = (window.OLH || {}).config || {};
      $('#l', v).innerHTML = '<div class="g g2"><form class="card stack" style="margin:0"><h2 class="h2" style="margin:0">상단 안내줄과 오픈일</h2>' +
        f('정식 오픈일', inp('openDate', s.openDate || c.openDate, 'type="date"'), '', '오픈일이 남아 있으면 D-day가, 지났으면 날짜가 표시됩니다.') +
        f('상태 문구', inp('statusText', s.statusText, 'maxlength="30" placeholder="오픈 준비 중"')) +
        f('안내 문구', inp('noticeText', s.noticeText, 'maxlength="80" placeholder="비워두면 기본 문구가 표시됩니다"')) +
        f('안내 문구를 누르면 열 주소', inp('noticeUrl', s.noticeUrl, 'placeholder="/schedule 또는 https://"')) +
        '<p class="err" role="alert"></p>' + (can() ? '<div><button class="b b--p">저장</button></div>' : '') + '</form>' +
        '<section class="card"><h2>유튜브 방송 링크 자동 연결</h2><p>유튜브에 예약한 공개 방송을 찾아 같은 시각의 편성에 링크를 넣습니다. 네이버·카카오·틱톡은 편성 화면에서 직접 등록해 주세요.</p><p style="margin:12px 0">' + tag(r.youtube ? ['연동됨', 'green'] : ['연동 정보 없음', 'amber']) + '</p>' + (r.sync ? '<p class="hint">최근 실행 ' + when(r.sync.ran_at) + ' · ' + (r.sync.result === 'ok' ? esc(r.sync.message) : '실패') + '</p>' : '') +
        (can() && r.youtube ? '<button type="button" class="b" id="yt" style="margin-top:12px">지금 가져오기</button>' : r.youtube ? '' : '<p class="hint">설정 방법은 저장소 README의 채널 연동 항목에 있습니다.</p>') + '</section></div>';
      submit($('form', v), function (d) { return api('admin/settings', 'POST', d).then(function () { toast('저장했습니다'); }); });
      if ($('#yt', v)) $('#yt', v).onclick = function () { var b = this; b.disabled = true; api('sync/youtube', 'POST', {}).then(function (x) { toast('예약 방송 ' + x.fetched + '건 중 ' + x.matched + '건을 연결했습니다'); }).catch(function (e) { toast(e.message); }).then(function () { b.disabled = false; }); };
    });
  };

  /* ================= 관리자 계정 ================= */
  VIEW.staff = function (v) {
    v.innerHTML = top('관리자·활동 기록', '권한은 필요한 만큼만 주세요.', '<button type="button" class="b b--p" id="nw">관리자 추가</button>') +
      '<div class="card" style="margin-bottom:16px"><dl class="kv" style="margin:0"><dt>조회 전용</dt><dd>KPI와 목록을 볼 수 있습니다. 개인정보는 가려지고 내려받을 수 없습니다.</dd><dt>운영자</dt><dd>접수·회원·편성·성과·예약·설정을 처리합니다.</dd><dt>최고관리자</dt><dd>관리자 계정, 삭제, 활동 기록까지 다룹니다.</dd></dl></div><div id="l"></div><h2 class="h2" style="margin:28px 0 12px">활동 기록</h2><div id="a"></div>';
    function go() {
      load($('#l', v), api('admin/users?role=staff'), function (d) {
        $('#l', v).innerHTML = '<div class="tw"><table><thead><tr><th>관리자</th><th>권한</th><th>상태</th><th>최근 로그인</th></tr></thead><tbody>' + d.rows.map(function (r, i) { return '<tr class="go" data-i="' + i + '"><td><button type="button" class="link">' + esc(r.name) + (r.id === me.id ? ' (나)' : '') + '</button><small>' + esc(r.email) + '</small></td><td>' + ROLE[r.role] + '</td><td>' + (r.status === 'active' ? '정상' : tag(['정지', 'red'])) + '</td><td class="nw">' + when(r.last_login_at) + '</td></tr>'; }).join('') + '</tbody></table></div>';
        $$('tr[data-i]', v).forEach(function (t) { t.onclick = function () { member(d.rows[+t.dataset.i], go); }; });
      });
      logs(1);
    }
    function logs(p) {
      load($('#a', v), api('admin/audit?page=' + p), function (d) {
        $('#a', v).innerHTML = '<div class="tw"><table><thead><tr><th>일시</th><th>관리자</th><th>작업</th><th>대상</th><th>내용</th></tr></thead><tbody>' + d.rows.map(function (r) { return '<tr><td class="nw">' + when(r.at) + '</td><td class="nw">' + esc(r.actor) + '</td><td class="nw">' + esc(r.action) + '</td><td>' + esc(r.target) + '</td><td>' + esc(r.detail) + '</td></tr>'; }).join('') + '</tbody></table></div>';
        $('#a', v).appendChild(pager(d, logs));
      });
    }
    $('#nw', v).onclick = function () {
      var fm = open('관리자 추가', '<div class="fg">' + f('이름', inp('name', '', 'required maxlength="60"')) + f('권한', sel('role', [['viewer', ROLE.viewer], ['manager', ROLE.manager], ['owner', ROLE.owner]], 'manager')) + f('이메일', inp('email', '', 'type="email" required'), 'full', '저장하면 비밀번호를 정하는 링크가 나옵니다. 본인에게 전달해 주세요.') + '</div>', '<span></span><button class="b b--p">추가</button>');
      submit(fm, function (d) { return api('admin/users', 'POST', d).then(function (r) { go(); linkBox('관리자를 추가했습니다', esc(d.name) + '님에게 아래 링크를 전달해 주세요. 24시간 안에 비밀번호를 정하면 로그인할 수 있습니다.', r.link); }); });
    };
    go();
  };

  /* ================= 시작 ================= */
  fetch('/api/auth/me').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (r) {
    if (r.user && r.user.staff) { me = r.user; shell(); } else gate();
  });
})();
