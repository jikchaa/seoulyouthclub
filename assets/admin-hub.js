/* ------------------------------------------------------------------ *
 * 관리자 페이지(admin.html) 탭: 사이트 · 문구 / 회원 기록 / 이용 현황.  admin.html 에서만 불러온다.
 *
 * 이벤트 · 공지 탭은 admin.html 본문 스크립트가 맡는다.
 * 여기 두 탭은 Apps Script(action 'index')에 관리자 비밀번호(sessionStorage)로 묻는다.
 *   사이트 · 문구: op 'site' 로 페이지 켜기/끄기를 읽고 op 'siteSave' 로 저장. 문구는 각 페이지로 가서 그 자리에서 고친다(?edit=1).
 *   회원 기록:     op 'data' 의 att(참석 DB) · refs(추천인) · hostAdmin(Notion HOST 연결)을 그린다. op 'attRebuild' 로 시트 다시 읽기.
 * ------------------------------------------------------------------ */
(() => {
"use strict";
const KEY = "yclb-index-admin";
const key = () => { try { return sessionStorage.getItem(KEY) || ""; } catch (_) { return ""; } };
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let EP = "";
const ep = () => EP ? Promise.resolve(EP) : fetch("data/config.json?t=" + Date.now()).then(r => r.ok ? r.json() : null)
  .then(c => { EP = (c && c.signupEndpoint) || ""; if (!EP) throw new Error("서버 주소를 불러오지 못했습니다."); return EP; });
const call = body => ep().then(u => fetch(u, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
  body: JSON.stringify(Object.assign({ action: "index", adminKey: key() }, body)) })).then(r => r.json())
  .then(res => { if (res && res.adminFail) throw new Error("관리자 확인에 실패했습니다. [잠그기] 후 비밀번호를 다시 넣어 주세요."); return res; });
const stamp = iso => { const d = iso ? new Date(iso) : null; return d && !isNaN(d) ? `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` : "아직 없음"; };
const $ = id => document.getElementById(id);

/* ---------- 탭 ---------- */
const TABS = { events: "hubEvents", site: "hubSite", rec: "hubRec", stat: "hubStat" };
const loaded = {};
function show(t) {
  if (!TABS[t]) t = "events";
  document.querySelectorAll("[data-hub]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.hub === t)));
  Object.entries(TABS).forEach(([k, id]) => { $(id).hidden = k !== t; });
  if (location.hash.slice(1) !== t) history.replaceState(null, "", t === "events" ? location.pathname : "#" + t);
  if (!loaded[t]) { loaded[t] = true; if (t === "site") site(); if (t === "rec") rec(); if (t === "stat") stat(28); }
}

/* ---------- 사이트 · 문구 ---------- */
const PAGES = [["events", "Events", "./"], ["index", "Index", "yclb-index"], ["board", "Board", "board"], ["perks", "Perks", "perks"], ["host", "Host", "host"], ["my", "My Page", "my"], ["about", "About", "about"]];
/* 문구 편집 목록에는 Host 탭도 넣는다(켜기·끄기는 서버 설정 목록에 없어 늘 켜짐). */
const TEXT_PAGES = PAGES;
function site() {
  const box = $("hubSite");
  box.innerHTML = `<div class="hub-sec"><h2>페이지 켜기 · 끄기</h2><p class="hub-rule">끈 페이지는 회원 메뉴에서 숨겨지고, 주소로 들어오면 안내문만 보입니다. 관리자에게는 그대로 보입니다.</p><div id="hsPages" class="hub-state">불러오는 중…</div></div>
    <div class="hub-sec"><h2>문구 · 화면 관리</h2><p class="hub-rule">문구는 실제 화면에서 바로 고칩니다. [문구 편집]을 누르면 그 페이지가 편집 상태로 열립니다(점선 안을 눌러 고치고 아래 노란 줄에서 저장). 저장하면 회원 화면에 바로 반영됩니다.</p>
      <div class="hub-list">${TEXT_PAGES.map(([p, n, u]) => `<div class="hub-row"><b>${n}</b><span class="hub-sub">${esc(SUB[p] || "")}</span><span class="sp"></span><a class="btn btn-sm" href="${u}${u.includes("?") ? "&" : "?"}edit=1">문구 편집</a><a class="btn btn-sm btn-quiet" href="${u}">관리자로 보기</a></div>`).join("")}</div></div>`;
  call({ op: "site" }).then(res => {
    if (!res || !res.ok) throw new Error((res && res.error) || "설정을 불러오지 못했습니다.");
    pages(res.pages || {});
  }).catch(err => { $("hsPages").textContent = err.message; });
}
const SUB = {
  events: "제목·라벨 문구. 이벤트·공지 내용은 [이벤트 · 공지] 탭",
  index: "명부 화면 문구. 관리자로 보면 카드마다 HOST·MENTOR 체크와 참여 횟수가 보입니다",
  board: "게시판 문구. 관리자로 보면 모든 글 수정·삭제",
  perks: "혜택 문구. 관리자로 보면 등록 요청 승인·수정",
  host: "Host 탭 문구 · HOST 가이드 자료(링크는 [이름](주소) 형식)",
  my: "My Page 문구",
  about: "About 본문(문단 추가·삭제 가능)",
};
function pages(cur) {
  const on = p => cur[p] !== false;
  const box = $("hsPages");
  box.className = "";
  box.innerHTML = `${PAGES.map(([p, n]) => `<label class="hub-row"><input type="checkbox" data-pg="${p}"${on(p) ? " checked" : ""}><b>${n}</b><span class="sp"></span><span class="hub-st${on(p) ? "" : " off"}">${on(p) ? "켜짐" : "꺼짐"}</span></label>`).join("")}
    <div class="hub-acts"><button type="button" class="btn btn-primary" id="hsSave" disabled>페이지 설정 저장</button><span class="hub-msg" id="hsMsg" role="status"></span></div>`;
  const boxes = [...box.querySelectorAll("[data-pg]")], save = $("hsSave");
  boxes.forEach(b => b.addEventListener("change", () => { save.disabled = boxes.every(x => x.checked === on(x.dataset.pg)); }));
  save.addEventListener("click", () => {
    const next = {}; boxes.forEach(x => { next[x.dataset.pg] = x.checked; });
    if (!Object.values(next).some(Boolean) && !confirm("모든 페이지를 끕니다. 계속할까요?")) return;
    save.disabled = true; $("hsMsg").textContent = "저장 중…";
    call({ op: "siteSave", pages: next }).then(res => {
      if (!res.ok) throw new Error(res.error || "저장하지 못했습니다.");
      try { localStorage.setItem("yclb-site", JSON.stringify({ pages: res.pages, texts: res.texts || {} })); } catch (_) {}
      pages(res.pages || next); $("hsMsg").textContent = "저장했습니다. 회원 화면에 바로 반영됩니다(열어 둔 화면은 새로 고침 후).";
    }).catch(err => { $("hsMsg").textContent = err.message; save.disabled = false; });
  });
}

/* ---------- 회원 기록 ---------- */
const WD = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
function recRows(list) {
  const t = new Date().toISOString().slice(0, 10);
  return list.map(r => {
    const up = r.d > t, wd = WD[new Date(r.d + "T00:00:00").getDay()] || "";
    return `<div class="hub-hr${up ? " up" : ""}"><span class="d">${esc(r.d.replace(/-/g, "."))} ${wd}${up ? " · 예정" : ""}</span><span class="t">${esc(r.t)}${r.k ? ` <small>${esc(r.k)}</small>` : ""}</span></div>`;
  }).join("");
}
function rec() {
  const box = $("hubRec");
  box.innerHTML = `<div class="hub-sec" id="hrGate"><h2>Index 신청 확인</h2><div class="hub-state">불러오는 중…</div></div><div class="hub-sec" id="hrNames"><h2>참석 이름 확인</h2><div class="hub-state">불러오는 중…</div></div><div class="hub-sec" id="hrQ"><h2>명부 품질</h2><div class="hub-state">불러오는 중…</div></div><div class="hub-sec" id="hrHost"><h2>HOST 이름 연결</h2><div class="hub-state">불러오는 중…</div></div><div class="hub-sec" id="hrAtt"><h2>참석 DB</h2><div class="hub-state">불러오는 중…</div></div>
    <p class="hub-rule">카드마다 HOST·MENTOR 표시와 참여 횟수는 <a href="yclb-index">Index를 관리자로 보기</a>에서 바로 체크합니다.</p>`;
  call({ op: "attNames" }).then(res => names(res.names, res.error)).catch(err => { $("hrNames").querySelector(".hub-state").textContent = err.message; });
  call({ op: "data" }).then(res => {
    if (!res || !res.ok) throw new Error((res && res.error) || "불러오지 못했습니다.");
    MEMBERS = (res.data && res.data.members) || [];
    gate(res.gate);
    quality(MEMBERS, res.att || null);
    host(res.hostAdmin || null); att(res.att || null, res.refs || []);
  }).catch(err => { box.querySelectorAll(".hub-state").forEach(x => { x.textContent = err.message; }); });
}
/* Index 신청 확인: 가입이 확인되지 않은 신청. 승인하기 전에는 명부가 열리지 않는다. */
function gate(L, msg) {
  const box = $("hrGate"); if (!L) { box.querySelector(".hub-state").textContent = "불러오지 못했습니다. 새로고침해 주세요."; return; }
  const wait = L.filter(x => x.st !== "거절"), no = L.filter(x => x.st === "거절");
  const row = x => `<div class="hub-q"><div><span class="st ${x.st === "거절" ? "none" : "dup"}">${x.st === "거절" ? "거절함" : "확인 필요"}</span><b>${esc(x.name)}</b><small>${esc([x.org, x.title].filter(Boolean).join(" · "))}</small></div>
    <div class="al">${esc(x.why)}<br>신청 ${esc(x.at)} · 뒷자리 ${esc(x.tail || "없음")} · ${esc(x.em || "이메일 없음")}</div>
    <div class="hub-fix"><button type="button" class="btn btn-sm btn-primary" data-gk="${esc(x.k)}" data-on="1">승인</button>${x.st === "거절" ? "" : `<button type="button" class="btn btn-sm" data-gk="${esc(x.k)}">거절</button>`}</div></div>`;
  box.innerHTML = `<h2>Index 신청 확인</h2><p class="hub-sum">확인할 신청 ${wait.length}건</p>
    <p class="hub-rule">가입 상태가 '가입완료'이고 이름과 번호가 같으면 바로 열립니다. 나머지 신청은 여기서 승인해야 로그인할 수 있습니다. 승인해도 신청한 분께 알림은 가지 않습니다.</p>
    <div class="hub-list">${wait.map(row).join("")}</div>${no.length ? `<details><summary>거절한 신청 ${no.length}건</summary><div class="hub-list">${no.map(row).join("")}</div></details>` : ""}<span class="hub-msg" id="gtMsg" role="status">${esc(msg || "")}</span>`;
  box.querySelectorAll("[data-gk]").forEach(b => b.addEventListener("click", () => {
    box.querySelectorAll("button").forEach(x => { x.disabled = true; }); $("gtMsg").textContent = "저장 중…";
    call({ op: "gateSet", k: b.dataset.gk, on: !!b.dataset.on }).then(res => { if (!res.ok) throw new Error(res.error); gate(res.gate, res.note); }).catch(e => gate(L, e.message || "저장하지 못했습니다."));
  }));
}
/* 참석 이름 확인: 카톡 명단의 이름 → 회원. 회원이 먼저 답한 것이 위로 오고, 후보를 누르면 바로 확정된다. */
let NM_ALL = false;
const cleanNames = t => String(t || "").split(/[\n,/]+/).map(x => x.replace(/^[\s\d.)\-•·*✅☑️]+/u, "").replace(/[\p{Extended_Pictographic}\uFE0F]/gu, "").trim()).filter(x => /^[가-힣A-Za-z][가-힣A-Za-z .]{1,14}(\s*[(（+].*)?$/.test(x) && !/참석|명단|모집|마감|대기|확정/.test(x));
function names(N, err, msg) {
  const box = $("hrNames"); if (!N) { box.querySelector(".hub-state").textContent = err || "불러오지 못했습니다."; return; }
  const ORD = { "겹침": 0, "본인 확인": 1, "확인 필요": 2 }, L = N.rows.slice().sort((a, b) => ORD[a.st] - ORD[b.st] || (b.c.length === 1) - (a.c.length === 1) || !!b.c.length - !!a.c.length), self = L.filter(x => x.st === "본인 확인").length;
  const row = (x, i) => `<div class="hub-q" data-nm="${i}"><div><span class="st ${x.st === "겹침" ? "dup" : x.st === "본인 확인" ? "ok" : "wait"}">${x.st === "확인 필요" ? (x.c.length > 1 ? "같은 이름" : x.c.length ? "후보 1명" : "못 찾음") : x.st}</span><b>${esc(x.n)}</b><small>${md(x.d)} ${esc(x.t)}</small></div>
    <div class="hub-fix">${x.c.map(c => `<button type="button" class="btn btn-sm" data-pick="${esc(c.id)}">${esc(c.l)}${c.w === "self" ? " · 본인이 답함" : c.w === "known" ? " · 전에 확인" : c.x ? "" : " · Index 미가입"}</button>`).join("")}
      <span class="hub-find"><input type="search" list="nmPool" placeholder="다른 회원 찾기" aria-label="${esc(x.n)} 회원 찾기"><button type="button" class="btn btn-sm" data-find1>연결</button></span><button type="button" class="btn btn-sm btn-quiet" data-pick="none">회원 아님</button></div></div>`;
  box.innerHTML = `<h2>참석 이름 확인</h2><p class="hub-sum">남은 이름 ${L.length}개 · 확정 ${N.done}개</p>
    <p class="hub-rule">카톡 명단의 이름을 회원과 잇습니다. 누르면 바로 확정됩니다. 확정하기 전에는 로그인한 회원이 My Page에서 먼저 답할 수 있고, 두 명이 같은 이름을 자기라고 하면 '겹침'으로 올라옵니다. 한 번 확정한 카톡 이름은 다음에 맨 앞 후보로 나옵니다.</p>
    <div class="hub-acts">${self ? `<button type="button" class="btn btn-primary" id="nmSelf">본인이 답한 ${self}개 모두 확정</button>` : ""}<button type="button" class="btn" id="nmNew">카톡 명단 넣기</button><span class="hub-msg" id="nmMsg" role="status">${esc(msg || "")}</span></div>
    <div id="nmForm" hidden><div class="hub-fix"><select id="nmEv" aria-label="모임">${N.events.map(e => `<option value="${esc(e.id)}">${md(e.d)} ${esc(e.t)}${e.has ? " (명단 있음)" : ""}</option>`).join("")}</select></div>
      <textarea id="nmTxt" rows="7" placeholder="카톡 공지의 참석자 명단을 붙여 넣으세요" aria-label="카톡 명단"></textarea><div class="hub-acts"><button type="button" class="btn btn-primary" id="nmSave" disabled>저장</button><span class="hub-msg" id="nmPrev"></span></div></div>
    <datalist id="nmPool">${N.pool.map(p => `<option value="${esc(p.l)}">`).join("")}</datalist>
    <div class="hub-list">${(NM_ALL ? L : L.slice(0, 8)).map(row).join("") || `<div class="hub-state">확인할 이름이 없습니다.</div>`}</div>${L.length > 8 && !NM_ALL ? `<button type="button" class="btn btn-sm" id="nmAll">나머지 ${L.length - 8}개 보기</button>` : ""}`;
  const send = body => { box.querySelectorAll("button").forEach(b => { b.disabled = true; }); $("nmMsg").textContent = "저장 중…";
    call(body).then(res => { if (!res.ok) throw new Error(res.error); names(res.names, "", res.note || "저장했습니다."); }).catch(e => names(N, "", e.message || "저장하지 못했습니다.")); };
  box.querySelectorAll("[data-nm]").forEach(r => { const x = L[Number(r.dataset.nm)], set = id => send({ op: "attSet", row: x.row, n: x.n, eid: x.eid, id });
    r.querySelectorAll("[data-pick]").forEach(b => b.addEventListener("click", () => set(b.dataset.pick)));
    r.querySelector("[data-find1]").addEventListener("click", () => { const p = N.pool.find(y => y.l === r.querySelector("input").value); if (p) set(p.id); else $("nmMsg").textContent = "목록에서 회원을 골라 주세요."; }); });
  const on = (id, f) => { const b = $(id); if (b) b.addEventListener("click", f); };
  on("nmSelf", () => send({ op: "attSelfAll" })); on("nmAll", () => { NM_ALL = true; names(N, "", ""); }); on("nmNew", () => { $("nmForm").hidden = !$("nmForm").hidden; });
  $("nmTxt").addEventListener("input", () => { const c = cleanNames($("nmTxt").value); $("nmSave").disabled = !c.length; $("nmPrev").textContent = c.length ? `${c.length}명: ${c.join(", ")}` : "이름을 찾지 못했습니다."; });
  on("nmSave", () => send({ op: "attAdd", eventId: $("nmEv").value, names: cleanNames($("nmTxt").value) }));
}
/* 명부 품질: Index 회원 카드의 항목별 채움 비율. 마이 페이지 '프로필 완성도'와 같은 8개 항목. */
function quality(ms, ATT) {
  const box = $("hrQ"), n = ms.length;
  if (!n) { box.innerHTML = `<h2>명부 품질</h2><p class="hub-sum">명부 데이터가 없습니다.</p>`; return; }
  const real = v => v && v !== "기타";   // 서버는 빈 산업·직무를 '기타'로 채운다
  const F = [["소속", m => m.org], ["부서 · 직책", m => m.dept || m.title], ["산업 · 직무", m => real(m.ind) && real(m.job)], ["근무지", m => m.work],
    ["인스타그램 또는 LinkedIn", m => m.ig || m.li], ["찾는 연결", m => (m.want || []).length], ["도움 줄 수 있는 영역", m => m.give], ["연락 가능 상태", m => (m.open || []).length]];
  const pc = k => Math.round(k / n * 100), pct = k => k && pc(k) < 1 ? "<1" : pc(k);
  const rows = F.map(([l, f]) => { const k = ms.filter(f).length; return [l, k, pc(k)]; });
  const full = ms.filter(m => F.every(([, f]) => f(m))).length;
  let ev = "";
  if (ATT && ATT.on && ATT.recs) {
    const t = new Date().toISOString().slice(0, 10), y = new Date(); y.setFullYear(y.getFullYear() - 1); const y1 = y.toISOString().slice(0, 10);
    const k = ms.filter(m => (ATT.recs[m.id] || []).some(r => r.k === "네트워킹" && r.d >= y1 && r.d <= t)).length;
    ev = `<div class="hub-bar"><span>최근 12개월 행사 참여</span><i><b style="width:${pc(k)}%"></b></i><em>${pct(k)}% · ${k}명</em></div>`;
  }
  box.innerHTML = `<h2>명부 품질</h2>
    <p class="hub-sum">Index 회원 ${n}명 · 8개 항목 모두 채운 회원 ${full}명 (${pct(full)}%)</p>
    <p class="hub-rule">마이 페이지 '프로필 완성도'와 같은 기준입니다. 낮은 항목부터 공지·모임에서 채워 달라고 안내하면 검색·필터 품질이 올라갑니다. 행사는 참석 DB 형태 '네트워킹'(게더링·신년회·송년회 포함) 기준입니다. 이 숫자는 관리자에게만 보입니다.</p>
    <div class="hub-bars">${rows.sort((a, b) => a[2] - b[2]).map(([l, k, p]) => `<div class="hub-bar"><span>${esc(l)}</span><i><b style="width:${p}%"></b></i><em>${pct(k)}% · ${k}명</em></div>`).join("")}${ev}</div>`;
}
let MEMBERS = [];
function host(A) {
  const box = $("hrHost");
  if (!A || A.src !== "notion") {
    box.innerHTML = `<h2>HOST 이름 연결</h2><p class="hub-sum">Notion이 아직 연결되지 않았습니다.</p><p class="hub-rule">Notion에서 API 토큰 연결을 만들고 Host Tracker에 그 연결을 추가한 뒤, 토큰을 Apps Script 스크립트 속성 NOTION_TOKEN에 넣으면 5분 안에 자동으로 바뀝니다. 순서는 apps-script/DEPLOY.md.</p>`;
    return;
  }
  const rep = A.report || [], bad = rep.filter(r => r.st === "dup" || r.st === "none"), wait = rep.filter(r => r.st === "wait"), ok = rep.filter(r => r.st === "ok");
  const one = w => `${esc(w.name)}${w.org ? ` (${esc(w.org)})` : ""}${w.idx ? "" : " · 가입 명단"}`;
  const who = r => (r.who || []).map(one).join(" / ");
  const L = r => esc(r.label);
  /* 고칠 곳: 후보 중 한 명 고르기 · 다른 회원 찾아 연결 · 아직 Index 미가입으로 표시 */
  const pick = r => `<div class="hub-fix">
      ${r.st === "dup" ? (r.who || []).filter(w => w.id).map(w => `<button type="button" class="btn btn-sm" data-map="${L(r)}" data-val="${esc(w.id)}">${one(w)}로 연결</button>`).join("") : ""}
      <span class="hub-find"><input type="search" list="hrMembers" placeholder="Index 회원 이름으로 찾아 연결" data-find="${L(r)}" aria-label="${L(r)} 연결할 회원"><button type="button" class="btn btn-sm" data-findgo="${L(r)}">연결</button></span>
      <button type="button" class="btn btn-sm btn-quiet" data-map="${L(r)}" data-val="-">아직 Index 미가입</button></div>`;
  const badRow = r => `<div class="hub-q"><div><span class="st ${r.st}">${r.st === "dup" ? "동명이인" : "명부에 없음"}</span><b>${L(r)}</b><small>${r.n}회</small></div>
    <div class="al">${r.st === "dup" ? `후보 ${(r.who || []).length}명: ${who(r)}` : "Index·가입 명단에 같은 실명·카톡 닉네임이 없습니다."} 아래에서 고르면 바로 연결됩니다(Notion은 그대로 둬도 됩니다).</div>${pick(r)}</div>`;
  const waitRow = r => `<div class="hub-q"><div><span class="st wait">미가입</span><b>${L(r)}</b><small>${r.n}회 · Index에 가입하면 자동 연결(동명이인이면 여기서 고르기)</small><button type="button" class="linkish" data-map="${L(r)}" data-val="">표시 지우기</button></div>${pick(r)}</div>`;
  const view = id => `<a class="hv" href="host?hostview=${encodeURIComponent(id)}" target="_blank" rel="noopener">HOST 화면 보기 →</a>`;
  const tk = A.tk || { n: {}, bad: [] };
  const okRow = r => `<div class="hub-q"><div><span class="st ok">${r.fixed ? "고정" : "연결"}</span><button type="button" class="lb" data-rec="${esc(r.id)}"><b>${L(r)}</b><small>${r.n}회 · ${who(r)}${tk.n[r.id] ? ` · 참여 우선권 ${tk.n[r.id]}장` : ""}</small></button>${view(r.id)}${r.fixed ? `<button type="button" class="linkish" data-map="${L(r)}" data-val="">고정 풀기</button>` : ""}</div><div class="rec" data-recbox="${esc(r.id)}" hidden></div></div>`;
  const own = (A.recs || {})._owner || [];
  box.innerHTML = `<h2>HOST 이름 연결</h2>
    <p class="hub-sum">자동 연결 ${ok.length}명 · 확인 필요 ${bad.length}건 · 미가입 ${wait.length}건 · 마지막 동기화 ${stamp(A.syncedAt)}</p>
    ${A.err ? `<p class="hub-err">최근 동기화 실패: ${esc(A.err)}</p>` : ""}
    <p class="hub-rule">Notion Host Tracker의 '호스트' 값을 명부 실명·카톡 닉네임과 맞춰 5분마다 자동으로 연결합니다. 같은 이름이 여럿이거나 명부에 없으면 아래에서 한 번 골라 두면 계속 그 사람으로 연결됩니다(연결 규칙은 서버 스크립트 속성 HOST_MAP에 저장).</p>
    <div class="hub-q hub-own"><div><span class="st ok">대표</span><b>${esc(A.owner || "")}</b><small>${own.length}회 · ${A.ownerId ? "내 명부 카드와 연결됨 · HOST 배지 표시" : "아직 내 명부 카드와 연결 전"}</small>${own.length ? view("_owner") : ""}</div>
      <div class="al">Notion의 '${esc(A.owner || "")}'는 모두 대표 한 사람입니다. ${A.ownerId ? "다른 호스트와 똑같이 HOST 배지가 붙고 Host 탭에 대시보드가 보입니다." : "아래 칸에서 대표 본인 카드를 찾아 연결하세요(또는 Index에 로그인된 기기에서 관리자 로그인)."}</div>
      ${A.ownerId ? "" : `<div class="hub-fix"><span class="hub-find"><input type="search" list="hrMembers" placeholder="Index 회원 이름으로 찾기" data-find="${esc(A.owner || "")}" aria-label="대표 카드 찾기"><button type="button" class="btn btn-sm" data-findgo="${esc(A.owner || "")}">연결</button></span></div>`}</div>
    ${tk.err ? `<p class="hub-err">참여 우선권 계산 실패(지난 계산을 보여 줍니다): ${esc(tk.err)}</p>` : ""}${(tk.bad || []).length ? `<p class="hub-err">host_tickets 탭의 이름이 HOST와 연결되지 않았습니다: ${esc(tk.bad.join(", "))}</p>` : ""}
    ${bad.length ? `<div class="hub-list">${bad.map(badRow).join("")}</div>` : ""}
    ${wait.length ? `<div class="hub-list">${wait.map(waitRow).join("")}</div>` : ""}
    <button type="button" class="btn btn-sm" id="hrOkBtn">연결된 HOST ${ok.length}명 보기</button>
    <div class="hub-list" id="hrOk" hidden>${ok.map(okRow).join("")}</div>
    <datalist id="hrMembers">${MEMBERS.map(m => `<option value="${esc(m.name)}${m.org ? " · " + esc(m.org) : ""}"></option>`).join("")}</datalist>
    <p class="hub-msg" id="hrMapMsg" role="status"></p>`;
  $("hrOkBtn").addEventListener("click", e => { const l = $("hrOk"); l.hidden = !l.hidden; e.target.textContent = l.hidden ? `연결된 HOST ${ok.length}명 보기` : "접기"; });
  box.querySelectorAll("[data-rec]").forEach(b => b.addEventListener("click", () => {
    const el = box.querySelector(`[data-recbox="${CSS.escape(b.dataset.rec)}"]`);
    if (!el.innerHTML) el.innerHTML = recRows((A.recs || {})[b.dataset.rec] || []) || "<small>기록 없음</small>";
    el.hidden = !el.hidden;
  }));
  const save = (label, val, btn) => {
    if (btn) btn.disabled = true; $("hrMapMsg").textContent = "저장하고 명부를 다시 만드는 중… (몇 초)";
    call({ op: "hostMap", label, val }).then(res => {
      if (!res.ok) throw new Error(res.error || "저장하지 못했습니다.");
      host(res.hostAdmin); $("hrMapMsg").textContent = `'${label}' 저장했습니다. Index·Host 탭에 바로 반영됩니다.`;
    }).catch(err => { if (btn) btn.disabled = false; $("hrMapMsg").textContent = err.message; });
  };
  box.querySelectorAll("[data-map]").forEach(b => b.addEventListener("click", () => save(b.dataset.map, b.dataset.val, b)));
  box.querySelectorAll("[data-findgo]").forEach(b => b.addEventListener("click", () => {
    const inp = box.querySelector(`[data-find="${CSS.escape(b.dataset.findgo)}"]`), v = inp.value.trim();
    const m = MEMBERS.find(x => `${x.name}${x.org ? " · " + x.org : ""}` === v) || (MEMBERS.filter(x => x.name === v).length === 1 ? MEMBERS.find(x => x.name === v) : null);
    if (!m) { $("hrMapMsg").textContent = "목록에서 회원을 골라 주세요(이름 · 소속)."; inp.focus(); return; }
    save(b.dataset.findgo, m.id, b);
  }));
}
function att(ATT, REFS) {
  const box = $("hrAtt");
  if (!ATT || !ATT.on) {
    box.innerHTML = `<h2>참석 DB</h2><p class="hub-sum">아직 연결되지 않았습니다.</p><p class="hub-rule">서버가 5분 안에 ‘SYC 참석 DB (비공개)’를 자동으로 읽고, 그 뒤로는 하루 한 번 다시 읽습니다.${ATT && ATT.err ? `<br>오류: ${esc(ATT.err)}` : ""}</p>`;
    return;
  }
  const per = ATT.per || {}, people = Object.keys(per).length, core = Object.values(per).filter(p => p.core).length, out = ATT.outside || [];
  box.innerHTML = `<h2>참석 DB</h2>
    <p class="hub-sum">기록된 사람 ${people}명 · CORE 조건 충족 ${core}명 · 마지막으로 시트를 읽은 시각 ${stamp(ATT.builtAt)}</p>
    <p class="hub-rule">CORE는 네트워킹·인사이트·유스미식회만 셉니다. 소모임은 기록에만 남습니다. 휴대폰 번호(없으면 인스타그램 아이디)가 일치할 때만 같은 사람으로 봅니다. 사이트 신청은 행사가 끝나면 참석으로 보고, 오지 않은 사람은 signups 탭 이름 칸을 빨강으로 칠합니다. 형태는 참석 DB sources 탭에서 고칩니다.</p>
    <div class="hub-acts"><button type="button" class="btn" id="hrRebuild">시트 다시 읽기</button><span class="hub-msg" id="hrMsg" role="status"></span></div>
    ${out.length ? `<button type="button" class="btn btn-sm" data-tg="hrOut">Index 밖 참석자 ${out.length}명 보기 (2회 이상)</button>
      <div class="hub-list" id="hrOut" hidden>${out.map(o => `<div class="hub-q"><b>${esc(o.name)}</b><small>${o.total}회 · 최근 ${esc(String(o.last || "").replace(/-/g, "."))}</small></div>`).join("")}</div>` : ""}
    ${REFS.length ? `<button type="button" class="btn btn-sm" data-tg="hrRef">추천인 집계 ${REFS.length}명 보기</button>
      <div class="hub-list" id="hrRef" hidden>${REFS.map(r => `<div class="hub-q"><span class="st ${r.st}">${r.st === "ok" ? "연결" : r.st === "dup" ? "동명이인" : "명부에 없음"}</span><b>${esc(r.label)}</b><small>추천 ${r.n}명${r.n >= 3 && r.st === "ok" ? " · CONNECTOR" : ""}</small></div>`).join("")}</div>` : ""}`;
  box.querySelectorAll("[data-tg]").forEach(b => b.addEventListener("click", () => { const l = $(b.dataset.tg); l.hidden = !l.hidden; }));
  const rb = $("hrRebuild");
  rb.addEventListener("click", () => {
    rb.disabled = true; rb.textContent = "읽는 중… (1~2분)";
    call({ op: "attRebuild" }).then(res => {
      if (!res.ok) throw new Error(res.error || "실패했습니다.");
      rb.textContent = "완료"; $("hrMsg").textContent = `시트를 다시 읽었습니다 (${res.rows}줄). 잠시 뒤 이 탭을 새로 고치면 반영됩니다.`;
    }).catch(err => { rb.disabled = false; rb.textContent = "시트 다시 읽기"; $("hrMsg").textContent = err.message || "실패했습니다."; });
  });
}

/* ---------- 레터 조건 ----------
 * 조건이 되면 서버가 시안을 관리자 메일로 보낸다(letterTick_). 여기서는 지금 상태를 보고 시안을 미리 받는다. */
function letter(send) {
  const box = $("letterBox"); if (!box) return;
  call({ op: "letterAdmin", send: !!send }).then(res => {
    const L = res && res.letter; if (!L) return;
    const names = a => a.map(x => `${md(x.d)} ${x.t}`).join(", ") || "없음";
    if (res.picks) picksBox(res.picks);
    box.hidden = false;
    box.innerHTML = `<div class="preview-head"><h2>레터</h2><span class="spacer"></span><button type="button" class="btn btn-sm" id="btnLetter">시안 메일로 받기</button></div>
      <p class="hub-rule"><b>${L.ok ? "발송을 검토할 조건이 됐습니다." : "아직 조건이 아닙니다."}</b> 조건이 되면 시안이 관리자 메일로 옵니다. 회원에게는 보내지 않습니다.</p>
      <p class="hub-rule">${L.need.soonDays}일 안의 모임 ${L.soon.length} / ${L.need.soon} · ${esc(names(L.soon))}<br>${L.need.openDays}일 안의 모집 중 모임 ${L.open.length} / ${L.need.open} · ${esc(names(L.open))}${L.last ? `<br>마지막 시안 ${esc(L.last)}` : ""}</p>`;
    const b = $("btnLetter"); if (send) b.textContent = res.sent ? "보냈습니다" : "보내지 못했습니다";
    b.addEventListener("click", () => { b.disabled = true; b.textContent = "보내는 중…"; letter(true); });
  }).catch(() => {});
}

/* 회원이 올린 모임 아이디어 · 추천 장소. 누른 회원의 이름은 여기에서만 보인다. */
function picksBox(L) {
  const box = $("picksBox"); box.hidden = false;
  box.innerHTML = `<div class="preview-head"><h2>모임 아이디어 · 추천 장소</h2></div>${L.length ? L.map(x => `<div class="hub-q"><div><span class="st ${x.k === "IDEA" ? "ok" : "wait"}">${x.k === "IDEA" ? "아이디어" : "장소"}</span><b>${esc(x.t)}</b><small>${esc(x.w)}${x.k === "IDEA" ? ` · ${x.who.length}명` : ""}</small><button type="button" class="linkish" data-pdel="${esc(x.id)}">삭제</button></div><div class="al">${esc(x.who.join(", "))}${x.b ? " · " + esc(x.b) : ""}</div></div>`).join("") : `<p class="hub-rule">아직 없습니다.</p>`}`;
  box.querySelectorAll("[data-pdel]").forEach(b => b.addEventListener("click", () => { if (!confirm("삭제할까요?")) return; b.disabled = true; call({ op: "pickDel", id: b.dataset.pdel }).then(r => { if (r.ok) picksBox(r.picks); else b.disabled = false; }).catch(() => { b.disabled = false; }); }));
}

/* ---------- 이용 현황 ----------
 * assets/stats.js가 모은 숫자의 요약(서버 op 'statAdmin'). 누구인지는 없다. 기기·브라우저가 다르면 다른 방문자로 센다. */
const PG = { events: "Events", index: "Index", board: "Board", perks: "Perks", host: "Host", my: "My Page", about: "About", respond: "메일 답변 화면" };
const FROM = { direct: "주소 직접·즐겨찾기", kakao: "카카오톡", instagram: "인스타그램", mail: "메일", search: "검색", calendar: "캘린더", other: "기타" };
const FEAT = { gate: "로그인 화면을 봄", login: "로그인 성공", form: "구글폼 열기", ev_open: "모임 신청·대기 칸 열기", ev_more: "모임 상세 보기", wait: "대기 신청", wait_answer: "대기 답변·취소", cal: "일정을 캘린더에 추가",
  cal_sub: "캘린더 구독 열기", news: "새 소식 누르기", notice: "공지 펼치기", index_apply: "Index 참여 신청 열기", search: "Index 검색", facet: "Index 보기 기준 바꾸기", filter: "Index 필터", map: "Index 지도 펼치기", give_more: "회원 카드 더 보기",
  sns: "회원 SNS 열기", rq_open: "요청하기 열기", rq_send: "요청 보내기", bd_open: "Board 글 펼치기", bd_write: "Board 글쓰기 열기", bd_reply: "Board 답변·신청", pk_link: "혜택 링크 열기", pk_verify: "회원 인증 화면", pk_new: "혜택 등록 열기",
  idea_tab: "모임 아이디어 탭", idea_vote: "열리면 갈게요", idea_new: "아이디어 올리기 열기", idea_host: "아이디어로 모임 열어 보기", place_tab: "장소 탭", place_new: "장소 추천 열기", place_map: "지도 앱 열기",
  now_write: "요즘 찾는 것 올리기", now_open: "카드의 요즘 찾는 것 누르기", att_me: "참석 확인 답하기", host_new: "모임 제안 열기",
  host_open: "모임에서 호스트 프로필 열기", host_prof: "내 호스트 프로필 만들기·고치기", host_img: "공유용 이미지 열기" };
const secs = n => n < 60 ? `${n}초` : `${Math.floor(n / 60)}분${n % 60 ? " " + n % 60 + "초" : ""}`;
const rate = (a, b) => b ? Math.round(a / b * 100) + "%" : "-";
function stat(days) {
  const box = $("hubStat");
  box.innerHTML = `<div class="hub-sec"><h2>이용 현황</h2><div class="hub-state">불러오는 중…</div></div>`;
  call({ op: "statAdmin", days }).then(res => {
    if (!res || !res.ok || !res.stat) throw new Error((res && res.error) || "불러오지 못했습니다.");
    statView(res.stat);
  }).catch(err => { box.querySelector(".hub-state").textContent = err.message; });
}
/* 추이 그래프(SVG 막대). rows: [{d, 값…}], keys: [[값 이름, 색, 라벨]] 아래부터 쌓는다. max 를 주면 여러 그래프의 눈금을 맞춘다. */
const md = d => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
function trend(rows, keys, o = {}) {
  const W = 720, H = o.h || 170, L = o.small ? 44 : 30, B = o.small ? 34 : 22, T = o.small ? 18 : 10, n = rows.length, sum = x => keys.reduce((t, k) => t + x[k[0]], 0);
  const top = Math.max(1, o.max || 0, ...rows.map(sum)), step = o.small ? Math.max(1, Math.ceil(top / 2)) : top <= 4 ? 1 : top <= 10 ? 2 : Math.ceil(top / 4 / 5) * 5, lim = Math.ceil(top / step) * step;
  const y = v => T + (H - T - B) * (1 - v / lim), bw = (W - L) / n, w = Math.max(2, Math.min(16, bw - 2));
  const grid = []; for (let v = 0; v <= lim; v += step) grid.push(`<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + (o.small ? 7 : 4)}" text-anchor="end">${v}</text>`);
  const every = Math.max(1, Math.ceil(n / (o.small ? 4 : 7)));
  const bars = rows.map((x, i) => {
    let at = 0; const cx = L + bw * i + (bw - w) / 2, on = keys.filter(k => x[k[0]]);
    const seg = on.map((k, j) => {
      const y1 = y(at) - (j ? 2 : 0), y0 = y(at += x[k[0]]), h = Math.max(1, y1 - y0), e = j === on.length - 1 ? Math.min(4, w / 2, h) : 0;
      return `<path fill="${k[1]}" d="M${cx},${y1}v${-(h - e)}q0,${-e} ${e},${-e}h${w - 2 * e}q${e},0 ${e},${e}v${h - e}z"/>`;
    }).join("");
    const tip = `${md(x.d)} · ${keys.map(k => `${k[2]} ${x[k[0]]}`).join(" · ")}`;
    return `<g class="tr-c" tabindex="0" role="img" aria-label="${esc(tip)}" data-tip="${esc(tip)}">${seg}<rect x="${L + bw * i}" y="${T}" width="${bw}" height="${H - T - B}" fill="transparent"/></g>${(n - 1 - i) % every ? "" : `<text x="${i === n - 1 ? W : cx + w / 2}" y="${H - 6}" text-anchor="${i === n - 1 ? "end" : "middle"}">${md(x.d)}</text>`}`;
  }).join("");
  return `<figure class="tr"><figcaption><b>${esc(o.title)}</b>${keys.length > 1 ? keys.map(k => `<span><i style="background:${k[1]}"></i>${k[2]}</span>`).join("") : ""}<em class="tr-tip" aria-live="polite">${o.note || ""}</em></figcaption><div class="st-scroll"><svg viewBox="0 0 ${W} ${H}" class="tr-svg${o.small ? " sm" : ""}">${grid.join("")}${bars}</svg></div></figure>`;
}
const C1 = "#B8862B", C2 = "#4C86D0";
/* 요약을 글로: Claude·GPT에 붙여 넣어 분석할 때 쓴다. 사람을 알 수 있는 값은 없다. */
function statText(R) {
  const row = a => `| ${a.join(" | ")} |`, table = (h, rows) => [row(h), row(h.map(() => "---"))].concat(rows.map(row)).join("\n");
  return [`# members.seoulyouthclub.com 이용 현황 (최근 ${R.days}일, ${stamp(new Date().toISOString())} 기준)`,
    "서울유스클럽 회원 사이트의 익명 방문 기록입니다. 방문자는 브라우저 기준(같은 사람도 휴대폰·PC는 따로)이고, 추적 거부 브라우저와 관리자 화면은 빠집니다. 숫자가 작으면 비율을 단정하지 말고 방향만 봐 주세요.",
    `방문자 ${R.visitors} · 방문 ${R.visits} · 다른 날 다시 온 방문자 ${R.returning}(${rate(R.returning, R.visitors)}) · 로그인한 방문자 ${R.login} · 휴대폰 방문 ${R.mobile} · 머문 시간 중앙값 ${R.sec}초 · 한 페이지만 본 방문 ${R.one}`,
    "## 날짜별", table(["날짜", "방문자", "그중 전에도 온", "방문", "로그인", "페이지별 열림"], (R.daily || []).map(x => [x.d, x.v, x.b, x.s, x.l, Object.keys(x.p).map(k => `${k} ${x.p[k]}`).join(", ") || "-"])),
    "## 주별", table(["주", "방문자", "전주에도 온"], R.weeks.map(w => [w.w ? `${w.w}주 전` : "최근 7일", w.v, w.back])),
    "## 페이지별", table(["페이지", "열림", "방문자", "머문 초(중앙값)", "스크롤 %", "첫 페이지", "마지막 페이지"], R.pages.map(p => [p.p, p.n, p.v, p.sec, p.dep, p.start, p.exit])),
    "## 기능", table(["기능", "쓴 방문자", "횟수"], R.features.map(f => [FEAT[f.k] || f.k, f.v, f.n])),
    `한 번도 안 쓴 기능: ${Object.keys(FEAT).filter(k => !R.features.some(f => f.k === k)).map(k => FEAT[k]).join(", ") || "없음"}`,
    "## 들어온 곳", table(["곳", "방문"], R.sources.map(x => [FROM[x[0]] || x[0], x[1]])),
    "## 이동", table(["경로", "횟수"], R.flows.map(x => [x[0], x[1]])),
    "## 단계", table(["단계", "방문"], [["로그인 화면 봄", R.funnel.gate], ["로그인 성공", R.funnel.login], ["구글폼 열기", R.funnel.form], ["대기 신청", R.funnel.wait], ["요청하기 열기", R.funnel.rqOpen], ["요청 보내기", R.funnel.rqSend]]),
    "## 부탁", "1) 눈에 띄는 변화와 가능한 이유 2) 회원이 멈추는 지점 3) 다음에 바꿀 것 한 가지와 그 효과를 확인할 숫자를 알려 주세요."].join("\n\n");
}
function statView(R) {
  const box = $("hubStat"), f = R.funnel, bar = (l, n, max, t) => `<div class="hub-bar"><span>${esc(l)}</span><i><b style="width:${max ? Math.round(n / max * 100) : 0}%"></b></i><em>${t}</em></div>`;
  const range = `<div class="st-range">${[7, 28, 90].map(d => `<button type="button" class="btn btn-sm" data-days="${d}" aria-pressed="${d === R.days}">최근 ${d}일</button>`).join("")}${R.visits ? `<button type="button" class="btn btn-sm" id="stCopy">AI 분석용 복사</button>` : ""}</div>`;
  const wire = () => {
    box.querySelectorAll("[data-days]").forEach(b => b.addEventListener("click", () => stat(Number(b.dataset.days))));
    const cp = $("stCopy"); if (cp) cp.addEventListener("click", () => navigator.clipboard.writeText(statText(R)).then(() => { cp.textContent = "복사했습니다"; }, () => { cp.textContent = "복사하지 못했습니다"; }).then(() => setTimeout(() => { cp.textContent = "AI 분석용 복사"; }, 1800)));
    box.querySelectorAll(".tr").forEach(f => { const t = f.querySelector(".tr-tip"), base = t.textContent, show = e => { const g = e.target.closest(".tr-c"); t.textContent = g ? g.dataset.tip : base; };
      f.addEventListener("pointerover", show); f.addEventListener("focusin", show); f.addEventListener("click", show); f.addEventListener("pointerleave", () => { t.textContent = base; }); });
  };
  if (!R.visits) { box.innerHTML = `<div class="hub-sec"><h2>이용 현황</h2>${range}<p class="hub-sum">이 기간에 쌓인 기록이 아직 없습니다.</p></div>`; wire(); return; }
  const wm = Math.max(1, ...R.weeks.map(w => w.v)), sm = Math.max(1, ...R.sources.map(s => s[1])), flow = k => k.split(">").map(x => PG[x] || x).join(" → ");
  const step = (l, a, la, b, lb) => `<tr><td>${l}</td><td>${la} ${a}</td><td>${lb} ${b}</td><td>${rate(b, a)}</td></tr>`;
  const idx = (R.pages.find(p => p.p === "index") || {}).n || 0, evs = (R.pages.find(p => p.p === "events") || {}).n || 0;
  const D = (R.daily || []).map(x => Object.assign({}, x, { nw: x.v - x.b })), top4 = R.pages.slice(0, 4).map(p => p.p), pm = Math.max(1, ...D.flatMap(x => top4.map(k => x.p[k] || 0)));
  const charts = D.length ? `<div class="hub-sec"><h2>추이</h2>${trend(D, [["b", C1, "다시 온 방문자"], ["nw", C2, "처음 온 방문자"]], { title: "날짜별 방문자" })}
      <div class="tr-grid">${top4.map(k => trend(D.map(x => ({ d: x.d, n: x.p[k] || 0 })), [["n", C1, "열린 횟수"]], { title: PG[k] || k, max: pm, h: 190, small: 1 })).join("")}</div>
      <details class="tr-tab"><summary>날짜별 표로 보기</summary><div class="st-scroll"><table class="st-tab"><tr><th>날짜</th><th>방문자</th><th>다시 온</th><th>방문</th><th>로그인</th>${top4.map(k => `<th>${esc(PG[k] || k)}</th>`).join("")}</tr>${D.slice().reverse().map(x => `<tr><td>${x.d}</td><td>${x.v}</td><td>${x.b}</td><td>${x.s}</td><td>${x.l}</td>${top4.map(k => `<td>${x.p[k] || 0}</td>`).join("")}</tr>`).join("")}</table></div></details></div>` : "";
  box.innerHTML = `<div class="hub-sec"><h2>이용 현황</h2>${range}
      <div class="st-top"><div><b>${R.visitors}</b><span>방문자(기기 기준)</span></div><div><b>${rate(R.returning, R.visitors)}</b><span>다른 날 다시 온 비율</span></div><div><b>${R.visits}</b><span>방문 횟수</span></div>
        <div><b>${secs(R.sec)}</b><span>한 번에 머문 시간(중앙값)</span></div><div><b>${rate(R.one, R.visits)}</b><span>한 페이지만 보고 나감</span></div><div><b>${rate(R.login, R.visitors)}</b><span>로그인한 방문자</span></div><div><b>${rate(R.mobile, R.visits)}</b><span>휴대폰</span></div></div>
      ${R.visitors < 30 ? `<p class="hub-rule">방문자가 30명보다 적어 비율은 아직 크게 흔들립니다. 방향만 참고하세요.</p>` : ""}
      <p class="hub-rule">누구인지는 기록하지 않습니다. 같은 사람이라도 휴대폰과 PC는 따로 셉니다. 관리자 모드로 연 화면은 세지 않습니다. 원본은 시트 site_stats 탭에 180일 보관합니다.</p></div>
    ${charts}
    <div class="hub-sec"><h2>페이지별</h2><div class="st-scroll"><table class="st-tab"><tr><th>페이지</th><th>열린 횟수</th><th>방문자</th><th>머문 시간</th><th>스크롤</th><th>첫 페이지</th><th>마지막 페이지</th></tr>
      ${R.pages.map(p => `<tr><td>${esc(PG[p.p] || p.p)}</td><td>${p.n}</td><td>${p.v}</td><td>${secs(p.sec)}</td><td>${p.dep}%</td><td>${p.start}</td><td>${p.exit}</td></tr>`).join("")}</table></div></div>
    <div class="hub-sec"><h2>어디에서 멈추나</h2><div class="st-scroll"><table class="st-tab"><tr><th>흐름</th><th>시작</th><th>도착</th><th>비율</th></tr>
      ${step("로그인", f.gate, "화면 봄", f.login, "성공")}${step("모임 → 구글폼", evs, "Events", f.form, "폼 열기")}${step("모임 → 대기 신청", evs, "Events", f.wait, "신청")}${step("Index → 요청", idx, "Index", f.rqOpen, "열기")}${step("요청 보내기", f.rqOpen, "열기", f.rqSend, "보내기")}</table></div></div>
    <div class="hub-sec"><h2>많이 쓰는 기능</h2><div class="st-scroll"><table class="st-tab"><tr><th>기능</th><th>쓴 방문자</th><th>횟수</th></tr>${R.features.filter(x => x.k !== "gate").map(x => `<tr><td>${esc(FEAT[x.k] || x.k)}</td><td>${x.v}</td><td>${x.n}</td></tr>`).join("") || `<tr><td>아직 없음</td><td></td><td></td></tr>`}</table></div>
      ${(() => { const no = Object.keys(FEAT).filter(k => !R.features.some(x => x.k === k)); return no.length ? `<p class="hub-rule">이 기간에 한 번도 안 쓴 기능: ${no.map(k => FEAT[k]).join(", ")}</p>` : ""; })()}</div>
    <div class="hub-sec"><h2>이동 경로</h2>${R.flows.length ? `<div class="hub-list">${R.flows.map(x => `<div class="hub-q">${esc(flow(x[0]))}<small>${x[1]}회</small></div>`).join("")}</div>` : `<p class="hub-sum">페이지를 옮겨 다닌 기록이 아직 없습니다.</p>`}</div>
    <div class="hub-sec"><h2>들어온 곳</h2><div class="hub-bars">${R.sources.map(x => bar(FROM[x[0]] || x[0], x[1], sm, x[1] + "회")).join("")}</div></div>
    <div class="hub-sec"><h2>주별 방문자</h2><div class="hub-bars">${R.weeks.map(w => bar(w.w ? `${w.w}주 전` : "최근 7일", w.v, wm, `${w.v}명 · 전주에도 ${w.back}명`)).join("")}</div></div>`;
  wire();
}

/* ---------- 시작: admin.html 이 비밀번호 확인 뒤 부른다 ---------- */
let started = false;
window.YCLB_HUB = {
  start() {
    if (started) return; started = true;
    document.querySelectorAll("[data-hub]").forEach(b => b.addEventListener("click", () => show(b.dataset.hub)));
    show(location.hash.slice(1)); letter();
  },
};
/* 이미 로그인된 탭이면 admin.html 이 이 파일보다 먼저 boot()를 부른다. */
if (!$("app").hidden) window.YCLB_HUB.start();
})();
