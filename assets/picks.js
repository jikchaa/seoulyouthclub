/* ------------------------------------------------------------------ *
 * Events 페이지의 두 탭: 모임 아이디어(#ideas) · 장소(#places). 탭을 처음 누를 때만 index.html 이 불러온다.
 *   모임 아이디어  Index 회원이 올리고 '열리면 갈게요'를 누른다. 호스트가 참고하는 숫자일 뿐, 인원이 모여도 열린다고 말하지 않는다.
 *   장소          유스클럽이 다녀온 곳(data/places.json, 누구나) + 회원 추천(서버, 로그인한 회원만). 지도는 링크로만 넘긴다(API 없음).
 * EV = { api, state, loggedIn, loginBox, toast } 는 index.html 이 넘겨준다.
 * ------------------------------------------------------------------ */
window.YCLB_PICKS = function (EV) {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var ago = function (ts) { var d = Math.floor((Date.now() - ts) / 864e5); return d < 1 ? "오늘" : d < 7 ? d + "일 전" : Math.floor(d / 7) + "주 전"; };
  var WHEN = ["평일 저녁", "주말 낮", "주말 저녁", "언제든"], CAT = ["식사", "와인·바", "카페", "공간"];
  var VISIT = null, cat = "", form = "";
  var P = function () { return EV.state.picks || null; };
  var save = function (d) { if (d.picks) EV.state.picks = d.picks; if (!d.ok) throw new Error(d.error || "처리하지 못했습니다."); };
  var fail = function (e) { EV.toast(e && e.message && !/fetch/i.test(e.message) ? e.message : "연결이 끊겼습니다. 다시 눌러 주세요."); };
  var chips = function (name, list, on) { return '<div class="pk-chips" role="group">' + list.map(function (x, i) { return '<label><input type="radio" name="' + name + '" value="' + esc(x) + '"' + (i === on ? " checked" : "") + "><span>" + esc(x) + "</span></label>"; }).join("") + "</div>"; };
  function send(f, body, done) {
    var b = f.querySelector("[type=submit]"); b.disabled = true;
    EV.api(body).then(function (d) { save(d); form = ""; EV.toast(done); draw(); }).catch(function (e) { b.disabled = false; fail(e); });
  }
  function del(box) {
    box.querySelectorAll("[data-pdel]").forEach(function (b) { b.addEventListener("click", function () {
      if (!confirm("삭제할까요?")) return; b.disabled = true;
      EV.api({ op: "pickDel", id: b.dataset.pdel }).then(function (d) { save(d); draw(); }).catch(function (e) { b.disabled = false; fail(e); });
    }); });
  }
  function login(box, text) { var g = EV.loginBox(false); g.querySelector(".hint").textContent = text; g.querySelector("a.apply").textContent = "로그인"; box.appendChild(g); }

  /* ---------- 모임 아이디어 ---------- */
  function ideas() {
    var box = $("paneIdeas"), L = P() && P().ideas, open = form === "idea";
    box.innerHTML = '<div class="pk-top"><p data-edit="events.ideas.note">이런 모임이 있으면 가고 싶다는 표시입니다. 호스트가 다음 모임을 기획할 때 참고합니다. 신청이 아니며, 많이 눌러도 꼭 열리는 것은 아닙니다.</p>' +
      (EV.loggedIn() ? '<button type="button" class="btn" id="pkIdeaNew" aria-expanded="' + open + '">아이디어 올리기</button>' : "") + "</div>" +
      (open ? '<form class="signup pk-form" id="pkIdeaForm"><input id="pkIdeaT" maxlength="40" placeholder="예: 을지로 노포 투어" aria-label="어떤 모임인가요">' + chips("pkw", WHEN, 0) + '<button type="submit" class="btn btn-primary">올리기</button></form>' : "") + '<div class="pk-list"></div>';
    var list = box.querySelector(".pk-list");
    if (!EV.loggedIn()) return login(list, "모임 아이디어는 YCLB Index 회원 로그인 후 볼 수 있습니다.");
    if (!L) { list.innerHTML = '<p class="empty">불러오는 중입니다…</p>'; return; }
    list.innerHTML = L.length ? L.map(function (x) {
      return '<div class="pk-row"><div><b>' + esc(x.t) + "</b><small>" + esc(x.w) + " · " + ago(x.ts) + (x.own ? ' · 내가 올림 <button type="button" class="pk-x" data-pdel="' + esc(x.id) + '">삭제</button>' : "") +
        '</small><a class="pk-host" href="host#idea-' + encodeURIComponent(x.id) + '">호스트로 열기</a></div><button type="button" class="pk-vote" data-vote="' + esc(x.id) + '" aria-pressed="' + x.my + '"' + (x.own ? " disabled" : "") + ">열리면 갈게요<em>" + x.n + "</em></button></div>";
    }).join("") : '<p class="empty">아직 아이디어가 없습니다. 가고 싶은 모임을 한 줄로 올려 보세요.</p>';
    $("pkIdeaNew").addEventListener("click", function () { form = open ? "" : "idea"; draw(); if (!open) $("pkIdeaT").focus(); });
    if (open) $("pkIdeaForm").addEventListener("submit", function (e) { e.preventDefault(); send(this, { op: "pickAdd", kind: "IDEA", title: $("pkIdeaT").value, when: this.elements.pkw.value }, "올렸습니다. 60일 동안 보입니다."); });
    list.querySelectorAll("[data-vote]").forEach(function (b) { b.addEventListener("click", function () {
      var x = L.filter(function (i) { return i.id === b.dataset.vote; })[0], on = !x.my; b.disabled = true;
      EV.api({ op: "pickVote", id: x.id, on: on }).then(function (d) { save(d); draw(); }).catch(function (e) { b.disabled = false; fail(e); });
    }); });
    del(box);
  }

  /* ---------- 장소 ---------- */
  function maps(q) {
    var e = encodeURIComponent(q);
    return ('<span class="pk-map"><a href="https://map.naver.com/p/search/' + e + '">네이버</a><a href="https://map.kakao.com/link/search/' + e + '">카카오</a><a href="https://www.google.com/maps/search/?api=1&amp;query=' + e + '">구글</a></span>').replace(/<a /g, '<a target="_blank" rel="noopener noreferrer" ');
  }
  function places() {
    var box = $("panePlaces"), mine = (P() && P().places) || [], open = form === "place", now = new Date(), t = now.getFullYear() + "-" + ("0" + (now.getMonth() + 1)).slice(-2) + "-" + ("0" + now.getDate()).slice(-2);
    var pass = function (x) { return !cat || x.k === cat; };
    var row = function (x, sub, id) { return '<div class="pk-row"><div><b>' + esc(x.n) + "</b><small>" + esc([x.a, x.f || x.k].filter(Boolean).join(" · ")) + "</small><small>" + sub + (id ? ' <button type="button" class="pk-x" data-pdel="' + esc(id) + '">삭제</button>' : "") + "</small></div>" + maps(x.q || x.n + " " + x.a) + "</div>"; };
    var rec = mine.filter(pass), vis = (VISIT || []).filter(function (x) { return x.d <= t && pass(x); }).sort(function (a, b) { return a.d < b.d ? 1 : -1; });
    box.innerHTML = '<div class="pk-top"><p data-edit="events.places.note">유스클럽이 모였던 곳과 회원이 추천한 곳입니다. 영업 여부와 시간은 지도에서 확인해 주세요.</p>' + (EV.loggedIn() ? '<button type="button" class="btn" id="pkPlaceNew" aria-expanded="' + open + '">장소 추천하기</button>' : "") + "</div>" +
      (open ? '<form class="signup pk-form" id="pkPlaceForm"><div class="signup-row"><input class="name" id="pkPN" maxlength="40" placeholder="장소 이름" aria-label="장소 이름"><input class="name" id="pkPA" maxlength="12" placeholder="동네 (예: 성수)" aria-label="동네"></div><input id="pkPW" maxlength="80" placeholder="추천 이유 한 줄 (선택)" aria-label="추천 이유">' + chips("pkc", CAT, 0) + '<button type="submit" class="btn btn-primary">추천하기</button></form>' : "") +
      '<div class="filters" role="group" aria-label="장소 분류">' + [""].concat(CAT).map(function (k) { return '<button type="button" data-cat="' + esc(k) + '" aria-pressed="' + (k === cat) + '">' + (k || "전체") + "</button>"; }).join("") + "</div>" +
      (rec.length ? '<h2 class="pk-h">회원 추천</h2>' + rec.map(function (x) { return row(x, (x.b ? esc(x.b) + " — " : "") + esc(x.by) + " 추천", x.own ? x.id : ""); }).join("") : "") +
      '<h2 class="pk-h">유스클럽이 다녀온 곳</h2>' + (VISIT ? vis.map(function (x) { return row(x, esc(x.e) + " · " + x.d.slice(0, 7).replace("-", ".")); }).join("") || '<p class="empty">이 분류의 장소가 아직 없습니다.</p>' : '<p class="empty">불러오는 중입니다…</p>') +
      (EV.loggedIn() ? "" : '<p class="pk-foot">로그인하면 회원이 추천한 장소도 함께 보입니다.</p>');
    box.querySelectorAll("[data-cat]").forEach(function (b) { b.addEventListener("click", function () { cat = b.dataset.cat; draw(); }); });
    var nw = $("pkPlaceNew"); if (nw) nw.addEventListener("click", function () { form = open ? "" : "place"; draw(); if (!open) $("pkPN").focus(); });
    if (open) $("pkPlaceForm").addEventListener("submit", function (e) { e.preventDefault(); send(this, { op: "pickAdd", kind: "PLACE", title: $("pkPN").value, area: $("pkPA").value, why: $("pkPW").value, cat: this.elements.pkc.value }, "추천했습니다."); });
    del(box);
  }
  function draw() { if (EV.state.tab === "ideas") ideas(); if (EV.state.tab === "places") { places(); if (!VISIT) load(); } }
  function load() { fetch("data/places.json?t=" + new Date().toISOString().slice(0, 10)).then(function (r) { return r.json(); }).then(function (d) { VISIT = d.places || []; }, function () { VISIT = []; }).then(draw); }
  return { draw: draw };
};
