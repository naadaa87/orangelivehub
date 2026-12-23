/* 로그인·회원가입·마이페이지 */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function api(url, data) {
    return fetch(url, data ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : {})
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (r.ok) return j;
          var m = j.error === 'not_configured' ? '회원 서비스를 준비하고 있습니다. 조금 뒤에 다시 이용해 주세요.' : (j.message || '연결에 문제가 있습니다. 잠시 후 다시 시도해 주세요.');
          var e = new Error(m); e.code = j.error; throw e;
        });
      });
  }
  function mark(on) { try { on ? localStorage.setItem('olv_in', '1') : localStorage.removeItem('olv_in'); } catch (e) {} }
  function read(f) {
    var d = {};
    new FormData(f).forEach(function (v, k) { if (k === 'categories') (d[k] = d[k] || []).push(v); else d[k] = v; });
    return d;
  }
  // 같은 사이트 안의 주소로만 되돌아갑니다.
  function next(u) {
    var n = new URLSearchParams(location.search).get('next') || '';
    var ok = /^\/(?![\/\\])/.test(n) && new URL(n, location.origin).origin === location.origin;
    location.href = u && u.staff ? '/admin' : ok ? n : '/mypage';
  }
  function onSubmit(f, fn) {
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = $('.form__msg', f), b = $('button[type=submit]', f);
      msg.textContent = ''; msg.style.color = '';
      b.disabled = true;
      Promise.resolve().then(function () { return fn(read(f), msg); })
        .catch(function (x) { msg.textContent = x.message; })
        .then(function () { b.disabled = false; });
    });
  }
  function match(d) { if (d.password !== d.password2) throw new Error('비밀번호 확인이 일치하지 않습니다.'); delete d.password2; }
  function good(msg, t) { msg.style.color = '#0B7A43'; msg.textContent = t; }

  /* ---------- 로그인·가입 ---------- */
  function initAuth() {
    var tabs = $('#authTabs');
    if (!tabs) return;
    var token = (location.hash.match(/^#reset=([0-9a-f]{64})$/) || [])[1];
    function show(v) {
      $$('[data-auth]').forEach(function (f) { f.classList.toggle('hidden', f.dataset.auth !== v); });
      $$('button', tabs).forEach(function (b) { b.setAttribute('aria-selected', b.dataset.view === v); });
      tabs.classList.toggle('hidden', v === 'reset');
    }
    tabs.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) show(b.dataset.view); });
    if (token) { history.replaceState(null, '', location.pathname); show('reset'); }
    else if (location.hash === '#signup' || location.hash === '#seller') show('signup');

    var join = $('[data-auth=signup]');
    function type() {
      var s = join.elements.type.value === 'seller';
      $('#sellerOnly').classList.toggle('hidden', !s);
      join.elements.company.required = s; join.elements.tel.required = s;
      $('#typeHint').textContent = s ? '심사를 거쳐 승인되면 방송 편성 신청과 성과 확인을 할 수 있습니다.' : '관심 방송을 모아 보고, 신청 내역을 확인할 수 있습니다.';
    }
    if (location.hash === '#seller') $('[name=type][value=seller]', join).checked = true;
    join.addEventListener('change', function (e) { if (e.target.name === 'type') type(); });
    type();

    onSubmit($('[data-auth=login]'), function (d) { return api('/api/auth/login', d).then(function (r) { mark(true); next(r.user); }); });
    onSubmit(join, function (d) { match(d); return api('/api/auth/signup', d).then(function (r) { mark(true); next(r.user); }); });
    onSubmit($('[data-auth=reset]'), function (d) {
      match(d); d.token = token;
      return api('/api/auth/reset', d).then(function () { show('login'); good($('[data-auth=login] .form__msg'), '새 비밀번호를 저장했습니다. 로그인해 주세요.'); });
    });
  }

  /* ---------- 마이페이지 ---------- */
  var KIND = { seller: '셀러 입점 신청', brand: '브랜드·상품 제안', studio: '스튜디오 대관 문의', inquiry: '고객 문의', notify: '방송 알림 신청', proposal: '방송 편성 신청' };
  var STATE = { received: ['접수', 'soon'], reviewing: ['검토 중', 'plan'], done: ['완료', 'ok'], rejected: ['반려', 'end'] };
  var SELLER = {
    pending: ['심사 중', 'plan', '담당 MD가 확인하고 있습니다. 승인되면 이 화면에서 방송 편성을 신청할 수 있습니다.'],
    approved: ['승인 완료', 'ok', '방송 편성을 신청할 수 있습니다.'],
    rejected: ['반려', 'end', '이번 심사에서는 승인되지 않았습니다. 자세한 내용은 고객지원으로 문의해 주세요.']
  };
  function pill(s) { return '<span class="state state--' + s[1] + '">' + s[0] + '</span>'; }
  function won(n) { return Number(n || 0).toLocaleString('ko-KR'); }
  function day(s) { return new Date(s.replace(' ', 'T') + 'Z').toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' }); }
  function empty(t) { return '<p style="font-size:14.5px;color:var(--ink-2)">' + t + '</p>'; }

  function initMy() {
    var box = $('#my');
    if (!box) return;
    api('/api/auth/me').then(function (r) {
      if (!r.user) { mark(false); location.replace('/login?next=/mypage'); return; }
      mark(true);
      return Promise.all([api('/api/my/overview'), api('/api/site').catch(function () { return {}; })]).then(function (a) { draw(box, r.user, a[0], a[1]); });
    }).catch(function (e) {
      box.removeAttribute('aria-busy');
      box.innerHTML = '<div class="empty"><h3>마이페이지를 열 수 없습니다</h3><p>' + esc(e.message) + '</p><a class="btn btn--line btn--sm" href="/">홈으로</a></div>';
    });
  }

  function draw(box, u, o, site) {
    var shows = site.managed ? site.broadcasts : ((window.OLH || {}).broadcasts || []);
    var favs = shows.filter(function (b) { return o.favorites.indexOf(b.id) >= 0; });
    var seller = u.role === 'seller' && SELLER[u.sellerStatus];
    box.removeAttribute('aria-busy');
    box.innerHTML =
      '<div class="sec__head--row" style="display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap;margin-bottom:28px">' +
      '<div><h1 class="sec__title" style="font-size:30px">' + esc(u.name) + '님</h1><p style="color:var(--ink-2);margin-top:6px">' + esc(u.email) + (u.company ? ' · ' + esc(u.company) : '') + '</p></div>' +
      '<div style="display:flex;gap:8px">' + (u.staff ? '<a class="btn btn--dark btn--sm" href="/admin">관리자 화면</a>' : '') +
      '<button type="button" class="btn btn--line btn--sm" id="logout">로그아웃</button></div></div>' +
      '<div class="mygrid"><div>' +
      (seller ? '<section class="mybox"><h2>셀러 심사 상태 ' + pill(seller) + '</h2><p style="font-size:15px;color:var(--ink-2)">' + seller[2] + '</p>' +
        (u.sellerStatus === 'approved' ? '<div class="mt-24" id="proposal"></div>' : '') + '</section>' : '') +
      (o.broadcasts.length ? '<section class="mybox"><h2>내 방송</h2><ul class="mylist">' + o.broadcasts.map(function (b) {
        return '<li><div><b>' + esc(b.title) + '</b><small>' + esc(b.date) + ' ' + esc(b.start) + ' · ' + esc(b.studio || '공간 미정') + (b.status === 'canceled' ? ' · 취소됨' : b.plan ? ' · 일정 협의 중' : '') + '</small></div>' +
          '<div style="text-align:right;white-space:nowrap">' + (b.has ? '<b>' + won(b.gmv - b.refund) + '원</b><small>시청 ' + won(b.viewers) + ' · 주문 ' + won(b.orders) + '</small>' : '<small>성과 입력 전</small>') + '</div></li>';
      }).join('') + '</ul></section>' : '') +
      '<section class="mybox"><h2>신청·문의 내역</h2>' + (o.leads.length ? '<ul class="mylist">' + o.leads.map(function (l) {
        return '<li><div><b>' + esc(l.title || KIND[l.kind] || l.kind) + '</b><small>' + esc(l.title ? KIND[l.kind] + ' · ' : '') + esc(l.ref_no) + ' · ' + day(l.created_at) + '</small></div>' + pill(STATE[l.state] || STATE.received) + '</li>';
      }).join('') + '</ul>' : empty('아직 신청하신 내역이 없습니다. 로그인한 상태로 신청하시면 이곳에 진행 상황이 표시됩니다.')) + '</section>' +
      '<section class="mybox"><h2>관심 방송</h2>' + (favs.length ? '<ul class="mylist">' + favs.map(function (b) {
        return '<li><div><b><a href="/broadcast?id=' + encodeURIComponent(b.id) + '">' + esc(b.title) + '</a></b><small>' + esc(b.date) + ' ' + esc(b.start) + ' · ' + esc(b.cat) + '</small></div></li>';
      }).join('') + '</ul>' : empty('편성표에서 관심 방송을 담아두면 이곳에 모입니다.')) + '</section>' +
      '</div><div><section class="mybox"><h2>내 정보</h2><div id="profile"></div></section>' +
      '<section class="mybox"><h2>비밀번호</h2><div id="password"></div></section>' +
      (u.staff ? '' : '<section class="mybox"><h2>회원 탈퇴</h2><p style="font-size:14px;color:var(--ink-2);margin-bottom:14px">계정과 관심 방송이 바로 삭제됩니다. 이미 접수된 신청·문의는 처리방침에 적힌 기간 동안 보관됩니다.</p>' +
        '<form class="form" data-my="withdraw"><div class="field"><label class="field__lb" for="x1">비밀번호 확인</label><input class="inp" id="x1" type="password" name="password" required autocomplete="current-password"></div><p class="form__msg" role="alert"></p><button class="btn btn--line btn--sm" type="submit">탈퇴하기</button></form></section>') +
      '</div></div>';

    $('#logout').addEventListener('click', function () {
      api('/api/auth/logout', {}).then(function () { mark(false); location.href = '/'; }).catch(function (e) { this.textContent = e.message; }.bind(this));
    });
    function put(id, tpl) { var h = $('#' + id); if (!h) return null; h.appendChild($('#' + tpl).content.cloneNode(true)); return $('form', h); }
    var p = put('profile', 'tplProfile');
    p.elements.name.value = u.name; p.elements.tel.value = u.tel; p.elements.marketing.checked = u.marketing;
    $$('[name=categories]', p).forEach(function (c) { c.checked = u.categories.indexOf(c.value) >= 0; });
    onSubmit(p, function (d, m) { return api('/api/auth/profile', d).then(function () { good(m, '저장했습니다.'); }); });
    var w = put('password', 'tplPassword');
    onSubmit(w, function (d, m) { return api('/api/auth/password', d).then(function () { w.reset(); good(m, '비밀번호를 바꿨습니다. 다른 기기에서는 로그아웃됩니다.'); }); });
    var q = put('proposal', 'tplProposal');
    if (q) onSubmit(q, function (d, m) { d.kind = 'proposal'; return api('/api/leads', d).then(function (r) { q.reset(); good(m, '접수했습니다. 접수번호 ' + r.ref_no); }); });
    var x = $('[data-my=withdraw]');
    if (x) onSubmit(x, function (d) {
      if (!x.dataset.sure) { x.dataset.sure = 1; $('button', x).textContent = '정말 탈퇴합니다'; throw new Error('되돌릴 수 없습니다. 계속하시려면 버튼을 한 번 더 눌러 주세요.'); }
      return api('/api/auth/withdraw', d).then(function () { mark(false); location.href = '/'; });
    });
  }

  document.addEventListener('DOMContentLoaded', function () { initAuth(); initMy(); });
})();
