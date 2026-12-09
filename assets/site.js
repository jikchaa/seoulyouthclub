/* ------------------------------------------------------------------ *
 * 사이트 설정: 페이지 켜기/끄기 · 문구 바꾸기 (모든 페이지 공통)
 *
 * 설정은 Apps Script(op:'site')가 시트 탭 site_settings에서 읽어 준다. 공개 문구뿐이라 로그인 없이 읽는다.
 * 바꾸기는 관리자 모드(Index에서 켠 관리자 비밀번호, 이 탭의 sessionStorage)에서만 된다.
 *
 * 문구를 바꿀 수 있는 곳은 data-edit="키" 가 붙은 요소다. 화면을 다시 그려도(로그인 후 등)
 * 바꾼 문구가 유지되도록, 새로 생긴 요소에도 계속 적용한다.
 * 문구 형식: 줄바꿈, **굵게**, [링크 글자](주소). HTML은 쓰지 않는다(그대로 글자로 보인다).
 * data-edit-href="키"  링크 주소를 바꿀 수 있는 링크(편집 중 옆에 [주소] 버튼)
 * data-edit-ph="키"    입력칸 안내(placeholder)
 * data-flow="키"       문단을 늘리고 지울 수 있는 구역(About 본문). 형식은 아래 flowHtml 참고.
 * ------------------------------------------------------------------ */
(() => {
"use strict";
const ADMIN_KEY = "yclb-index-admin", ADMIN_AT = "yclb-index-admin-at", CACHE = "yclb-site", IDLE = 30 * 60e3;
const store = {
  get(s, k) { try { return s.getItem(k); } catch (_) { return null; } },
  set(s, k, v) { try { s.setItem(k, v); } catch (_) {} },
  del(s, k) { try { s.removeItem(k); } catch (_) {} },
};
/* 관리자 모드는 이 탭에서만, 30분 동안 아무것도 안 하면 꺼진다(다시 비밀번호). 페이지 스크립트보다 먼저 돈다. */
function adminIdle() {
  if (!store.get(sessionStorage, ADMIN_KEY)) return false;
  const t = Number(store.get(sessionStorage, ADMIN_AT) || 0);
  if (t && Date.now() - t > IDLE) { store.del(sessionStorage, ADMIN_KEY); store.del(sessionStorage, ADMIN_AT); return true; }
  if (!t) store.set(sessionStorage, ADMIN_AT, String(Date.now()));
  return false;
}
adminIdle();
["click", "keydown"].forEach(ev => document.addEventListener(ev, () => { if (store.get(sessionStorage, ADMIN_KEY)) store.set(sessionStorage, ADMIN_AT, String(Date.now())); }, true));
setInterval(() => { if (adminIdle()) location.reload(); }, 60e3);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeHref = u => { u = String(u || "").trim(); return /^(https?:\/\/|mailto:|tel:|#|\.?\/)/i.test(u) || /^[a-z0-9][a-z0-9_\-\/]*(\.html)?([?#].*)?$/i.test(u) ? u : ""; };
const linkHtml = (t, u) => { const h = safeHref(u.replace(/&amp;/g, "&")); if (!h) return t; const ext = /^https?:/i.test(h); return `<a href="${esc(h)}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ""}>${t}</a>`; };
const md = v => esc(v).replace(/\*\*([^*\n][^*]*?)\*\*/g, "<strong>$1</strong>").replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (_, t, u) => linkHtml(t, u)).replace(/\n/g, "<br>");
/* 화면의 요소 → 저장 형식(줄바꿈 · **굵게**) */
function fromEl(el) {
  let out = "";
  el.childNodes.forEach(n => {
    if (n.nodeType === 3) { out += n.nodeValue; return; }
    if (n.nodeType !== 1) return;
    const t = n.tagName;
    if (t === "BR") out += "\n";
    else if (t === "STRONG" || t === "B") out += "**" + fromEl(n) + "**";
    else if (t === "A" && n.getAttribute("href")) out += "[" + fromEl(n) + "](" + n.getAttribute("href") + ")";
    else if (n.classList.contains("sa-href")) return;
    else if (t === "DIV" || t === "P") out += (out && !out.endsWith("\n") ? "\n" : "") + fromEl(n);
    else out += fromEl(n);
  });
  return out.replace(/ /g, " ").replace(/[ \t]+\n/g, "\n").replace(/\*\*\*\*/g, "").trim();
}

const PAGES = [["events", "Events"], ["index", "Index"], ["board", "Board"], ["perks", "Perks"], ["my", "My Page"], ["about", "About"]];
const HREF = { "./": "events", "": "events", "index": "events", "yclb-index": "index", "board": "board", "perks": "perks", "my": "my", "about": "about" };
const pageOfHref = h => { const k = String(h || "").split(/[?#]/)[0].replace(/^\.?\//, "").replace(/\.html$/, ""); return k === "" ? "events" : (HREF[k] || null); };
const HERE = (() => { const p = location.pathname.replace(/\/+$/, "").split("/").pop().replace(/\.html$/, ""); return p === "" ? "events" : HREF[p] || null; })();

let S = { pages: {}, texts: {} };
try { const c = JSON.parse(store.get(localStorage, CACHE) || "null"); if (c && c.pages) S = c; } catch (_) {}
const isAdmin = () => !!store.get(sessionStorage, ADMIN_KEY);
const pageOn = p => S.pages[p] !== false;
let EDITING = false;

/* ---------- 문구 ---------- */
function applyTexts() {
  if (EDITING) return;
  document.querySelectorAll("[data-edit]").forEach(el => {
    if (el.__def == null) el.__def = el.innerHTML;
    const v = S.texts[el.dataset.edit];
    put(el, v ? md(v) : null);
  });
  document.querySelectorAll("[data-edit-href]").forEach(el => {
    if (el.__hdef == null) el.__hdef = el.getAttribute("href") || "";
    const v = safeHref(S.texts[el.dataset.editHref]);
    const want = v || el.__hdef; if (el.getAttribute("href") !== want) el.setAttribute("href", want);
  });
  document.querySelectorAll("[data-edit-ph]").forEach(el => {
    if (el.__pdef == null) el.__pdef = el.getAttribute("placeholder") || "";
    const want = S.texts[el.dataset.editPh] || el.__pdef; if (el.getAttribute("placeholder") !== want) el.setAttribute("placeholder", want);
  });
  document.querySelectorAll("[data-flow]").forEach(el => {
    if (el.__def == null) el.__def = el.innerHTML;
    const v = S.texts[el.dataset.flow];
    put(el, v ? flowHtml(v) : null);
  });
}
/* 바꾼 내용을 넣는다. 브라우저가 고쳐 쓴 HTML(__norm)과 비교해 같은 걸 거듭 넣지 않는다(무한 반복 방지). */
function put(el, h) {
  if (h != null) {
    if (el.__src === h && el.innerHTML === el.__norm) return;
    el.innerHTML = h; el.__src = h; el.__norm = el.innerHTML; el.__shown = h;
  } else if (el.__shown != null) {
    el.innerHTML = el.__def; el.__src = el.__norm = undefined; el.__shown = null;
  }
}
/* ---------- 문단 구역(About 본문) ----------
 * 빈 줄로 덩어리를 나눈다.
 *   보통 글            → 문단 (줄바꿈 그대로)
 *   ### 제목           → 작은 제목
 *   - 항목 (줄마다)     → 목록
 *   > 글               → 강조 문단
 *   => [글자](주소)     → 빨간 버튼 링크
 */
function flowHtml(v) {
  return String(v).replace(/\r/g, "").split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).map(b => {
    const lines = b.split("\n");
    if (/^###\s+/.test(b)) return `<h3>${md(b.replace(/^###\s+/, ""))}</h3>`;
    if (lines.every(l => /^-\s+/.test(l))) return `<ul class="points">${lines.map(l => `<li>${md(l.replace(/^-\s+/, ""))}</li>`).join("")}</ul>`;
    const btn = b.match(/^=>\s*\[([^\]]+)\]\(([^)\s]+)\)$/);
    if (btn) { const h = safeHref(btn[2]); return h ? `<a class="apply" href="${esc(h)}"${/^https?:/i.test(h) ? ' target="_blank" rel="noopener noreferrer"' : ""}>${esc(btn[1])}</a>` : ""; }
    if (lines.every(l => /^>\s?/.test(l))) return `<p class="lead">${md(lines.map(l => l.replace(/^>\s?/, "")).join("\n"))}</p>`;
    return `<p>${md(b)}</p>`;
  }).join("\n");
}
function flowFrom(el) {
  return [...el.children].map(n => {
    const t = n.tagName;
    if (t === "H3" || t === "H4") return "### " + fromEl(n);
    if (t === "UL" || t === "OL") return [...n.children].map(li => "- " + fromEl(li)).join("\n");
    if (t === "A") return `=> [${n.textContent.trim()}](${n.getAttribute("href") || ""})`;
    if (n.classList.contains("lead")) return fromEl(n).split("\n").map(l => "> " + l).join("\n");
    return fromEl(n);
  }).filter(Boolean).join("\n\n");
}
let raf = 0;
new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; applyTexts(); }); })
  .observe(document.body, { childList: true, subtree: true });

/* ---------- 페이지 켜기/끄기 ---------- */
function applyPages() {
  const admin = isAdmin();
  document.querySelectorAll(".topbar ul a[href], .foot-r a[href]").forEach(a => {
    const p = pageOfHref(a.getAttribute("href")); if (!p) return;
    const off = !pageOn(p);
    const li = a.closest("li") || a;
    li.hidden = off && !admin;
    a.classList.toggle("site-off", off && admin);
    a.title = off && admin ? "꺼진 페이지 (회원에게는 메뉴에서 숨겨짐)" : "";
  });
  const off = HERE && !pageOn(HERE);
  document.body.classList.toggle("page-off", !!off && !admin);
  let msg = document.getElementById("pageOffMsg");
  if (off) {
    if (!msg) {
      msg = document.createElement("div"); msg.id = "pageOffMsg"; msg.className = "page-off-msg";
      const head = document.querySelector(".masthead, .hero");
      if (head) head.after(msg); else document.querySelector(".shell, body").prepend(msg);
    }
    const first = PAGES.find(([p]) => pageOn(p) && p !== HERE);
    msg.innerHTML = admin
      ? `<b>이 페이지는 꺼져 있습니다.</b> 회원에게는 메뉴에서 숨겨지고 아래 안내문만 보입니다. 관리자에게만 내용이 보입니다.`
      : `<p>지금은 열려 있지 않은 페이지입니다.</p>${first ? `<a href="${first[0] === "events" ? "./" : first[0] === "index" ? "yclb-index" : first[0]}">${first[1]}로 가기 →</a>` : ""}`;
    msg.classList.toggle("admin", admin);
  } else if (msg) msg.remove();
}

function applyAll() { applyPages(); applyTexts(); }

/* ---------- 서버 ---------- */
let ENDPOINT = "";
function call(body) {
  return fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(Object.assign({ action: "index" }, body)) }).then(r => r.json());
}
function take(res) {
  if (!res || !res.ok || !res.pages) return;
  S = { pages: res.pages, texts: res.texts || {} };
  store.set(localStorage, CACHE, JSON.stringify(S));
  applyAll(); renderPanel();
}

/* ---------- 관리자 패널 ---------- */
const CSS = `
.site-off { text-decoration: line-through; opacity: .45; }
body.page-off main, body.page-off .notice, body.page-off .sec, body.page-off .announce, body.page-off #view-gate, body.page-off #view-state { display: none !important; }
.page-off-msg { margin: 1.4rem 0 2rem; padding: 1.4rem 0; border-top: 2px solid var(--text, #F2F0EA); font-size: .95rem; color: var(--text-2, #B9B6AE); }
.page-off-msg p { margin: 0 0 .8rem; }
.page-off-msg a { color: var(--text, #F2F0EA); font-weight: 700; text-decoration: none; }
.page-off-msg.admin { border: 1px dashed #E0B44A; padding: .8rem 1rem; color: #E0B44A; font-size: .82rem; }
.sa-fab { position: fixed; left: 1rem; bottom: 4.2rem; z-index: 60; appearance: none; border: 0; background: #fff; color: #0A0A0A; font: inherit; font-size: .78rem; font-weight: 800; padding: .55rem .85rem; border-radius: 2px; cursor: pointer; box-shadow: 0 4px 18px rgba(0,0,0,.45); }
.sa-panel { position: fixed; left: 1rem; bottom: 7rem; z-index: 61; width: min(22rem, calc(100vw - 2rem)); background: #141414; color: #F2F0EA; border: 1px solid #3a3a3a; border-radius: 2px; padding: 1rem; font-size: .82rem; box-shadow: 0 10px 40px rgba(0,0,0,.6); }
.sa-panel[hidden] { display: none; }
.sa-panel h3 { margin: 0 0 .2rem; font-size: .95rem; }
.sa-panel .sa-sub { color: #9a978f; font-size: .72rem; margin-bottom: .7rem; }
.sa-row { display: flex; justify-content: space-between; align-items: center; padding: .45rem 0; border-bottom: 1px solid #2a2a2a; }
.sa-row label { display: flex; align-items: center; gap: .5rem; cursor: pointer; }
.sa-row input { accent-color: #C62A2D; width: 1rem; height: 1rem; margin: 0; }
.sa-row .st { font-size: .7rem; color: #9a978f; }
.sa-row .st.off { color: #E0B44A; font-weight: 700; }
.sa-acts { display: flex; gap: .5rem; flex-wrap: wrap; margin-top: .8rem; }
.sa-acts button, .sa-bar button { appearance: none; font: inherit; font-size: .78rem; font-weight: 700; border-radius: 2px; padding: .45rem .8rem; cursor: pointer; border: 1px solid #555; background: none; color: #F2F0EA; }
.sa-acts .pri, .sa-bar .pri { background: #C62A2D; border-color: #C62A2D; color: #fff; }
.sa-msg { margin-top: .5rem; font-size: .74rem; color: #9a978f; min-height: 1em; }
body.site-editing [data-edit] { outline: 1px dashed #E0B44A; outline-offset: 3px; cursor: text; min-height: 1em; }
body.site-editing [data-edit]:focus { outline: 2px solid #E0B44A; background: rgba(224,180,74,.08); }
body.site-editing [data-edit].sa-changed { outline-style: solid; }
.sa-bar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 70; background: #E0B44A; color: #0A0A0A; display: flex; flex-wrap: wrap; align-items: center; gap: .5rem 1rem; padding: .7rem 1rem calc(.7rem + env(safe-area-inset-bottom, 0px)); font-size: .8rem; }
.sa-bar .sp { flex: 1; }
.sa-bar button { border-color: #0A0A0A; color: #0A0A0A; }
.sa-bar .pri { background: #0A0A0A; border-color: #0A0A0A; color: #fff; }
body.site-editing [data-flow] { outline: 1px dashed #8CB08F; outline-offset: 6px; position: relative; }
.sa-flowbtn { display: block; margin: 0 0 .8rem; appearance: none; font: inherit; font-size: .76rem; font-weight: 800; border: 1px solid #8CB08F; color: #8CB08F; background: rgba(140,176,143,.1); border-radius: 2px; padding: .4rem .7rem; cursor: pointer; }
.sa-href { appearance: none; font: inherit; font-size: .66rem; font-weight: 800; border: 1px solid #E0B44A; color: #E0B44A; background: #0A0A0A; border-radius: 2px; padding: .1rem .35rem; margin-left: .35rem; cursor: pointer; vertical-align: middle; }
body.site-editing input.sa-ph { outline: 1px dashed #E0B44A; color: #E0B44A !important; font-style: italic; }
.sa-modal { position: fixed; inset: 0; z-index: 80; background: rgba(0,0,0,.7); display: flex; align-items: center; justify-content: center; padding: 1rem; }
.sa-modal > div { width: min(44rem, 100%); max-height: 92vh; overflow: auto; background: #141414; color: #F2F0EA; border: 1px solid #3a3a3a; border-radius: 2px; padding: 1.1rem; font-size: .82rem; }
.sa-modal h3 { margin: 0 0 .4rem; font-size: 1rem; }
.sa-modal .help { color: #9a978f; font-size: .74rem; line-height: 1.7; margin-bottom: .6rem; }
.sa-modal .help code { color: #E0B44A; }
.sa-modal textarea { width: 100%; min-height: 50vh; box-sizing: border-box; background: #0A0A0A; color: #F2F0EA; border: 1px solid #444; border-radius: 2px; padding: .7rem; font: inherit; font-size: .86rem; line-height: 1.65; }
.sa-modal .sa-acts { justify-content: flex-end; }
body.site-gate #view-gate { display: block !important; }
body.site-gate #view-board, body.site-gate #view-app, body.site-gate #view-state { display: none !important; }
`;
let panel = null, fab = null, bar = null;
function renderPanel() {
  if (!isAdmin() || !ENDPOINT) { if (fab) fab.hidden = true; if (panel) panel.hidden = true; return; }
  if (!fab) {
    fab = document.createElement("button"); fab.type = "button"; fab.className = "sa-fab"; fab.textContent = "사이트 관리";
    fab.addEventListener("click", () => { panel.hidden = !panel.hidden; });
    panel = document.createElement("div"); panel.className = "sa-panel"; panel.hidden = true;
    document.body.append(fab, panel);
  }
  fab.hidden = EDITING;
  panel.innerHTML = `<h3>사이트 관리</h3><div class="sa-sub">끈 페이지는 회원 메뉴에서 숨겨지고, 주소로 들어오면 안내문만 보입니다. 관리자에게는 그대로 보입니다.</div>
    ${PAGES.map(([p, n]) => `<div class="sa-row"><label><input type="checkbox" data-pg="${p}"${pageOn(p) ? " checked" : ""}>${n}</label><span class="st${pageOn(p) ? "" : " off"}">${pageOn(p) ? "켜짐" : "꺼짐"}</span></div>`).join("")}
    <div class="sa-acts"><button type="button" class="pri" id="saPages" disabled>페이지 설정 저장</button><button type="button" id="saEdit">이 페이지 문구 편집</button></div>
    <div class="sa-msg" id="saMsg" role="status"></div>`;
  const save = panel.querySelector("#saPages"), boxes = [...panel.querySelectorAll("[data-pg]")];
  boxes.forEach(b => b.addEventListener("change", () => { save.disabled = boxes.every(x => x.checked === pageOn(x.dataset.pg)); }));
  save.addEventListener("click", () => {
    const pages = {}; boxes.forEach(x => { pages[x.dataset.pg] = x.checked; });
    if (!Object.values(pages).some(Boolean) && !confirm("모든 페이지를 끕니다. 계속할까요?")) return;
    save.disabled = true; panel.querySelector("#saMsg").textContent = "저장 중…";
    call({ op: "siteSave", adminKey: store.get(sessionStorage, ADMIN_KEY), pages }).then(res => {
      if (!res.ok) throw new Error(res.error || "저장하지 못했습니다.");
      take(res); panel.hidden = false; panel.querySelector("#saMsg").textContent = "저장했습니다. 회원 화면에도 바로 반영됩니다(이미 열어 둔 화면은 새로 고침 후).";
    }).catch(err => { panel.querySelector("#saMsg").textContent = err.message === "unknown op" ? "서버 업데이트(Apps Script 새 버전 배포) 후에 쓸 수 있습니다." : err.message; save.disabled = false; });
  });
  panel.querySelector("#saEdit").addEventListener("click", startEdit);
}

/* ---------- 문구 편집 ---------- */
let START = new Map();
const onPaste = e => { e.preventDefault(); const t = (e.clipboardData || window.clipboardData).getData("text/plain"); document.execCommand("insertText", false, t); };
/* 편집 중에는 링크·버튼이 동작하지 않게 막는다(편집 도구는 예외). 폼 제출도 막는다. */
const SA_UI = ".sa-bar, .sa-modal, .sa-href, .sa-flowbtn, .sa-panel, .sa-fab";
const blockClicks = e => { if (!EDITING || e.target.closest(SA_UI)) return; if (e.target.closest("a[href], button, [role=tab], label, summary")) { e.preventDefault(); e.stopPropagation(); } };
const blockSubmit = e => { if (EDITING) { e.preventDefault(); e.stopPropagation(); } };
function editables() { return [...document.querySelectorAll("[data-edit]")]; }
let HREFS = new Map(), PHS = new Map();
function startEdit() {
  if (EDITING) return;
  EDITING = true; panel.hidden = true; fab.hidden = true;
  document.body.classList.add("site-editing");
  START = new Map(); HREFS = new Map(); PHS = new Map();
  editables().forEach(el => { START.set(el, fromEl(el)); el.contentEditable = "true"; el.spellcheck = false; el.addEventListener("paste", onPaste); });
  /* 링크 주소: 옆에 [주소] 버튼 */
  document.querySelectorAll("[data-edit-href]").forEach(a => {
    const b = document.createElement("button"); b.type = "button"; b.className = "sa-href"; b.textContent = "주소";
    b.addEventListener("click", e => {
      e.preventDefault(); e.stopPropagation();
      const cur = HREFS.has(a) ? HREFS.get(a) : a.getAttribute("href") || "";
      const v = prompt("링크 주소 (https://… 또는 사이트 안 주소 예: board). 비우면 원래 주소로.", cur);
      if (v == null) return;
      if (v.trim() && !safeHref(v)) { alert("쓸 수 없는 주소입니다."); return; }
      HREFS.set(a, v.trim()); b.textContent = "주소 ✓";
    });
    a.after(b);
  });
  /* 문장 안의 링크: 옆 [주소] 버튼으로 주소를 바꾼다(글자는 그 자리에서). */
  editables().forEach(el => el.querySelectorAll("a[href]").forEach(a => {
    const b = document.createElement("button"); b.type = "button"; b.className = "sa-href"; b.textContent = "주소"; b.contentEditable = "false";
    b.addEventListener("click", e => {
      e.preventDefault(); e.stopPropagation();
      const v = prompt("링크 주소 (https://… 또는 사이트 안 주소 예: board)", a.getAttribute("href") || "");
      if (v == null || !v.trim()) return;
      if (!safeHref(v)) { alert("쓸 수 없는 주소입니다."); return; }
      a.setAttribute("href", v.trim()); b.textContent = "주소 ✓"; el.classList.toggle("sa-changed", fromEl(el) !== START.get(el));
    });
    a.after(b);
  }));
  /* 입력칸 안내: 칸 안에 안내 문구를 넣어 고치게 한다 */
  document.querySelectorAll("input[data-edit-ph]").forEach(inp => {
    PHS.set(inp, { val: inp.value, ph: inp.getAttribute("placeholder") || "" });
    inp.value = inp.getAttribute("placeholder") || ""; inp.classList.add("sa-ph"); inp.title = "입력칸 안내 문구";
  });
  /* 문단 구역 */
  document.querySelectorAll("[data-flow]").forEach(el => {
    const b = document.createElement("button"); b.type = "button"; b.className = "sa-flowbtn"; b.textContent = "이 구역 문단 편집 (추가 · 삭제 · 순서)";
    b.addEventListener("click", () => flowEdit(el));
    el.before(b);
  });
  document.addEventListener("click", blockClicks, true);
  document.addEventListener("submit", blockSubmit, true);
  bar = document.createElement("div"); bar.className = "sa-bar";
  const hasGate = !!document.getElementById("view-gate");
  bar.innerHTML = `<b>문구 편집 중</b><span>점선 안을 눌러 고치세요. 줄바꿈, **굵게**, [글자](주소) 가능. 칸을 비우고 저장하면 원래 문구로.</span><span class="sp"></span>
    ${hasGate ? `<button type="button" id="saGate">로그인 화면 보기</button>` : ""}<button type="button" id="saCancel">취소</button><button type="button" class="pri" id="saSave">저장</button><span id="saBarMsg"></span>`;
  document.body.append(bar);
  bar.querySelector("#saCancel").addEventListener("click", () => stopEdit(true));
  bar.querySelector("#saSave").addEventListener("click", saveEdit);
  const g = bar.querySelector("#saGate");
  if (g) g.addEventListener("click", () => { const on = document.body.classList.toggle("site-gate"); g.textContent = on ? "원래 화면 보기" : "로그인 화면 보기"; });
  document.addEventListener("input", markChanged);
}
function markChanged(e) { const el = e.target.closest && e.target.closest("[data-edit]"); if (el && START.has(el)) el.classList.toggle("sa-changed", fromEl(el) !== START.get(el)); }
function stopEdit(revert) {
  EDITING = false;
  document.body.classList.remove("site-editing", "site-gate");
  document.removeEventListener("click", blockClicks, true);
  document.removeEventListener("submit", blockSubmit, true);
  document.removeEventListener("input", markChanged);
  document.querySelectorAll(".sa-href, .sa-flowbtn").forEach(b => b.remove());
  PHS.forEach((o, inp) => { inp.value = o.val; inp.classList.remove("sa-ph"); inp.title = ""; });
  editables().forEach(el => { el.removeAttribute("contenteditable"); el.classList.remove("sa-changed"); el.removeEventListener("paste", onPaste); });
  if (revert) editables().forEach(el => { if (START.has(el)) { el.__src = undefined; el.__shown = el.__shown == null ? "x" : el.__shown; const v = S.texts[el.dataset.edit]; put(el, v ? md(v) : null); } });
  if (bar) { bar.remove(); bar = null; }
  START = new Map(); HREFS = new Map(); PHS = new Map(); renderPanel(); applyTexts();
}
function collect() {
  const texts = {};
  editables().forEach(el => {
    if (!START.has(el)) return;
    const now = fromEl(el); if (now === START.get(el)) return;
    const d = document.createElement("div"); d.innerHTML = el.__def || "";
    texts[el.dataset.edit] = now === fromEl(d) ? "" : now;   // 원래 문구와 같으면 바꾼 것 지우기
  });
  HREFS.forEach((v, a) => { texts[a.dataset.editHref] = v === (a.__hdef || "") ? "" : v; });
  PHS.forEach((o, inp) => { const v = inp.value.trim(); if (v !== o.ph) texts[inp.dataset.editPh] = v === (inp.__pdef || "") ? "" : v; });
  return texts;
}
function saveTexts(texts) {
  return call({ op: "siteSave", adminKey: store.get(sessionStorage, ADMIN_KEY), texts }).then(res => {
    if (res.adminFail) { store.del(sessionStorage, ADMIN_KEY); throw new Error("관리자 확인에 실패했습니다. 새로 고친 뒤 관리자 비밀번호를 다시 넣어 주세요."); }
    if (!res.ok) throw new Error(res.error === "unknown op" ? "서버 업데이트(Apps Script 새 버전 배포) 후에 쓸 수 있습니다." : (res.error || "저장하지 못했습니다."));
    S = { pages: res.pages, texts: res.texts || {} }; store.set(localStorage, CACHE, JSON.stringify(S));
    return res;
  });
}
function saveEdit() {
  const texts = collect(), msg = bar.querySelector("#saBarMsg");
  if (!Object.keys(texts).length) { stopEdit(false); return; }
  bar.querySelector("#saSave").disabled = true; msg.textContent = "저장 중…";
  saveTexts(texts).then(() => { editables().forEach(el => { el.__src = undefined; if (el.__shown == null) el.__shown = "x"; }); stopEdit(false); applyAll(); })
    .catch(err => { msg.textContent = err.message; bar.querySelector("#saSave").disabled = false; });
}
function flowEdit(el) {
  const key = el.dataset.flow, cur = S.texts[key] || flowFrom(el);
  const m = document.createElement("div"); m.className = "sa-modal";
  m.innerHTML = `<div role="dialog" aria-label="문단 편집"><h3>문단 편집</h3>
    <div class="help">빈 줄로 문단을 나눕니다. 문단을 지우려면 그 글을 지우고, 늘리려면 빈 줄 뒤에 새로 적고, 순서는 잘라서 옮기면 됩니다.<br>
      <code>### 제목</code> 작은 제목 · <code>- 항목</code> 목록(줄마다) · <code>&gt; 글</code> 강조 문단 · <code>=&gt; [가입 신청 →](https://…)</code> 버튼 · <code>**굵게**</code> · <code>[글자](주소)</code> 링크</div>
    <textarea spellcheck="false"></textarea>
    <div class="sa-acts"><button type="button" data-x="reset">원래 내용으로</button><span style="flex:1"></span><button type="button" data-x="cancel">취소</button><button type="button" class="pri" data-x="save">저장</button></div>
    <div class="sa-msg"></div></div>`;
  const ta = m.querySelector("textarea"); ta.value = cur;
  document.body.append(m);
  const close = () => m.remove(), msg = m.querySelector(".sa-msg");
  const send = v => {
    m.querySelectorAll("button").forEach(b => b.disabled = true); msg.textContent = "저장 중…";
    saveTexts({ [key]: v }).then(() => { put(el, v ? flowHtml(v) : null); close(); })
      .catch(err => { msg.textContent = err.message; m.querySelectorAll("button").forEach(b => b.disabled = false); });
  };
  m.querySelector('[data-x="cancel"]').addEventListener("click", close);
  m.querySelector('[data-x="save"]').addEventListener("click", () => { const v = ta.value.trim(); if (!v) { msg.textContent = "비어 있습니다. 원래 내용으로 되돌리려면 [원래 내용으로]를 누르세요."; return; } send(v); });
  m.querySelector('[data-x="reset"]').addEventListener("click", () => { if (confirm("이 구역을 처음 내용으로 되돌릴까요?")) send(""); });
  ta.focus();
}

/* ---------- 시작 ---------- */
const st = document.createElement("style"); st.textContent = CSS; document.head.append(st);
applyAll();
fetch("data/config.json?t=" + Date.now()).then(r => r.ok ? r.json() : null).then(c => {
  ENDPOINT = (c && typeof c.signupEndpoint === "string") ? c.signupEndpoint.trim() : "";
  if (!ENDPOINT) return;
  renderPanel();
  return call({ op: "site" }).then(take);
}).catch(() => {});
/* 관리자 모드를 켜고 끌 때(같은 탭) 패널·메뉴를 다시 맞춘다. */
window.addEventListener("yclb-admin", () => { applyPages(); renderPanel(); });
window.YCLB_SITE = { refresh: () => { applyPages(); renderPanel(); } };
})();
