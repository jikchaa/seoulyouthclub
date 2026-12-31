/* ------------------------------------------------------------------ *
 * 이용 통계(관리자 페이지 '이용 현황'). shell.js가 화면이 다 뜬 뒤 불러온다.
 *
 * 페이지를 떠날 때 한 번 보낸다: 페이지, 들어온 곳, 머문 시간(보고 있을 때만), 스크롤 깊이, 쓴 기능의 횟수.
 * 보내지 않는 것: 이름, 로그인 토큰, 검색어, 누구의 카드·글을 봤는지. 방문 구분은 이 브라우저가 만든 임의 번호로만 한다.
 * 관리자 모드, 추적 거부(Global Privacy Control·Do Not Track)를 켠 브라우저는 세지 않는다.
 * 새 기능을 세려면 아래 HITS에 [선택자, 이름] 한 줄을 더하고 admin-hub.js의 이름표(FEAT)에도 넣는다.
 * ------------------------------------------------------------------ */
(function () {
  "use strict";
  var nav = navigator, D = document, L, S;
  try { L = localStorage; S = sessionStorage; L.getItem("x"); } catch (_) { return; }
  if (nav.globalPrivacyControl || nav.doNotTrack === "1" || !nav.sendBeacon || S.getItem("yclb-index-admin")) return;
  var seg = location.pathname.replace(/\/+$/, "").split("/").pop().replace(/\.html$/, "");
  var page = !seg || seg === "index" ? "events" : seg === "yclb-index" ? "index" : seg;
  if (page === "admin") return;

  var rnd = function () { return (Math.random().toString(36) + Math.random().toString(36)).replace(/[^a-z0-9]/g, "").slice(1, 15); };
  var v = L.getItem("yclb-v"); if (!v) L.setItem("yclb-v", v = rnd());
  /* 30분 넘게 쉬었다 오면 새 방문 */
  var last = Number(S.getItem("yclb-s-at")) || 0, s = S.getItem("yclb-s"), prev = S.getItem("yclb-s-p");
  if (!s || Date.now() - last > 18e5) { S.setItem("yclb-s", s = rnd()); prev = ""; }

  function source() {
    var q = (location.search.match(/[?&]f=([a-z])/) || [])[1], ua = nav.userAgent, r = D.referrer;
    if (prev) return prev;
    if (q === "k") return "kakao"; if (q === "m" || page === "respond") return "mail"; if (q === "c") return "calendar";
    if (/KAKAOTALK/i.test(ua)) return "kakao"; if (/Instagram/i.test(ua) || /instagram\.com/.test(r)) return "instagram";
    return !r || r.indexOf(location.origin) === 0 ? "direct" : /google|naver|daum|bing/.test(r) ? "search" : "other";
  }
  var from = source(), first = 1, sec = 0, depth = 0, x = {}, act = Date.now(), ep = "";
  var logged = function () { return !!L.getItem("yclb-index-token"); }, was = logged();
  var hit = function (k) { x[k] = (x[k] || 0) + 1; };

  var HITS = [
    ["#nySend", "ny_send"], [".ny-join a", "ny_join"],
    ['[data-wait="join"]', "wait"], ["[data-wait]", "wait_answer"], [".cal-add a", "cal"], [".cal-sub", "cal_sub"], [".news a", "news"], [".row-more", "ev_more"],
    [".apply-note a", "index_apply"], ['a[href*="forms.gle"], a[href*="docs.google.com/forms"]', "form"], ["details.notice > summary", "notice"], [".row-btn", "ev_open"],
    ['[data-tab="ideas"]', "idea_tab"], ['[data-tab="places"]', "place_tab"], ["[data-vote]", "idea_vote"], ["#pkIdeaNew", "idea_new"], [".pk-host, [data-idea]", "idea_host"], ["#pkPlaceNew", "place_new"], [".pk-map a", "place_map"],
    ["#nowForm button", "now_write"], [".now", "now_open"], ["[data-att]", "att_me"], ["#hpPropose", "host_new"], [".row-hp", "host_open"], ["#hpEdit", "host_prof"], ["[data-img]", "host_img"],
    ["[data-rq]", "rq_open"], [".sns", "sns"], [".facet button", "facet"], ["#indFilters button", "filter"], ["#geoBox > summary", "map"], [".give-more", "give_more"],
    ["#bdWrite", "bd_write"], ["[data-rs]", "bd_reply"], ["[data-open]", "bd_open"], [".pk .lk", "pk_link"], ["#pkVerify", "pk_verify"], ["#pkNew", "pk_new"]
  ];
  D.addEventListener("click", function (e) {
    act = Date.now();
    for (var i = 0; i < HITS.length; i++) if (e.target.closest && e.target.closest(HITS[i][0])) { hit(HITS[i][1]); return; }
  }, true);
  D.addEventListener("submit", function (e) { if (e.target.querySelector && e.target.querySelector("#rq-d")) hit("rq_send"); }, true);
  D.addEventListener("input", function (e) { act = Date.now(); if (e.target.id === "q" && !x.search) hit("search"); }, true);
  addEventListener("scroll", function () { act = Date.now(); deep(); }, { passive: true });
  function deep() { var h = D.documentElement.scrollHeight; depth = Math.max(depth, Math.min(100, Math.round((scrollY + innerHeight) / h * 100))); }
  /* 보고 있을 때만 센다. 1분 넘게 아무 움직임이 없으면 멈춘다. */
  setInterval(function () { if (!D.hidden && Date.now() - act < 6e4) sec += 5; }, 5000);
  var gate = function () { var g = D.getElementById("view-gate"); if (g && !g.hidden && !x.gate) x.gate = 1; };
  setTimeout(gate, 1500); setTimeout(deep, 1500);

  function send() {
    if (!ep) return;
    gate(); if (!was && logged()) { x.login = 1; was = true; }
    if (!first && !sec && !Object.keys(x).length) return;
    nav.sendBeacon(ep, JSON.stringify({ action: "index", op: "stat", v: v, s: s, p: page, f: from, n: first, t: sec, d: depth, l: logged() ? 1 : 0, m: innerWidth < 768 ? 1 : 0, x: x }));
    first = 0; sec = 0; x = {};
    S.setItem("yclb-s-at", String(Date.now())); S.setItem("yclb-s-p", page);
  }
  D.addEventListener("visibilitychange", function () { if (D.hidden) send(); else act = Date.now(); });
  addEventListener("pagehide", send);
  fetch("data/config.json").then(function (r) { return r.json(); }).then(function (c) { ep = (c && c.signupEndpoint) || ""; }).catch(function () {});
})();
