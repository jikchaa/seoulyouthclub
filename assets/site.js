/* ------------------------------------------------------------------ *
 * 사이트 설정: 페이지 켜기/끄기 · 문구 바꾸기 (모든 페이지 공통)
 *
 * 설정은 Apps Script(op:'site')가 시트 탭 site_settings에서 읽어 준다. 공개 문구뿐이라 로그인 없이 읽는다.
 * 바꾸기는 관리자 모드(Index에서 켠 관리자 비밀번호, 이 탭의 sessionStorage)에서만 된다.
 *
 * 문구를 바꿀 수 있는 곳은 data-edit="키" 가 붙은 요소다. 화면을 다시 그려도(로그인 후 등)
 * 바꾼 문구가 유지되도록, 새로 생긴 요소에도 계속 적용한다.
 * 문구 형식: 줄바꿈과 **굵게** 만. HTML은 쓰지 않는다(그대로 글자로 보인다).
 * ------------------------------------------------------------------ */
(() => {
"use strict";
const ADMIN_KEY = "yclb-index-admin", CACHE = "yclb-site";
const store = {
  get(s, k) { try { return s.getItem(k); } catch (_) { return null; } },
  set(s, k, v) { try { s.setItem(k, v); } catch (_) {} },
};
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const md = v => esc(v).replace(/\*\*([^*\n][^*]*?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>");
/* 화면의 요소 → 저장 형식(줄바꿈 · **굵게**) */
function fromEl(el) {
  let out = "";
  el.childNodes.forEach(n => {
    if (n.nodeType === 3) { out += n.nodeValue; return; }
    if (n.nodeType !== 1) return;
    const t = n.tagName;
    if (t === "BR") out += "\n";
    else if (t === "STRONG" || t === "B") out += "**" + fromEl(n) + "**";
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
    if (v) { const h = md(v); if (el.__shown !== h || el.innerHTML !== h) { el.innerHTML = h; el.__shown = h; } }
    else if (el.__shown != null) { el.innerHTML = el.__def; el.__shown = null; }
  });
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
const blockLinks = e => { if (EDITING && e.target.closest("[data-edit]") && e.target.closest("a[href]")) e.preventDefault(); };
function editables() { return [...document.querySelectorAll("[data-edit]")]; }
function startEdit() {
  if (EDITING) return;
  EDITING = true; panel.hidden = true; fab.hidden = true;
  document.body.classList.add("site-editing");
  START = new Map();
  editables().forEach(el => { START.set(el, fromEl(el)); el.contentEditable = "true"; el.spellcheck = false; el.addEventListener("paste", onPaste); });
  document.addEventListener("click", blockLinks, true);
  bar = document.createElement("div"); bar.className = "sa-bar";
  const hasGate = !!document.getElementById("view-gate");
  bar.innerHTML = `<b>문구 편집 중</b><span>점선 안을 눌러 고치세요. 줄바꿈 가능, **굵게**. 칸을 비우고 저장하면 원래 문구로 돌아갑니다.</span><span class="sp"></span>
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
  document.removeEventListener("click", blockLinks, true);
  document.removeEventListener("input", markChanged);
  editables().forEach(el => { el.removeAttribute("contenteditable"); el.classList.remove("sa-changed"); el.removeEventListener("paste", onPaste); if (revert && el.__shown !== undefined) { el.__shown = undefined; } });
  if (revert) editables().forEach(el => { if (START.has(el)) { const v = S.texts[el.dataset.edit]; el.innerHTML = v ? md(v) : el.__def; el.__shown = v ? md(v) : null; } });
  if (bar) { bar.remove(); bar = null; }
  START = new Map(); renderPanel(); applyTexts();
}
function saveEdit() {
  const texts = {}, def = new Map();
  editables().forEach(el => {
    if (!START.has(el)) return;
    const now = fromEl(el); if (now === START.get(el)) return;
    const d = document.createElement("div"); d.innerHTML = el.__def || "";
    texts[el.dataset.edit] = now === fromEl(d) ? "" : now;   // 원래 문구와 같으면 바꾼 것 지우기
  });
  const msg = bar.querySelector("#saBarMsg");
  if (!Object.keys(texts).length) { stopEdit(false); return; }
  bar.querySelector("#saSave").disabled = true; msg.textContent = "저장 중…";
  call({ op: "siteSave", adminKey: store.get(sessionStorage, ADMIN_KEY), texts }).then(res => {
    if (!res.ok) throw new Error(res.error || "저장하지 못했습니다.");
    S = { pages: res.pages, texts: res.texts || {} }; store.set(localStorage, CACHE, JSON.stringify(S));
    editables().forEach(el => { el.__shown = undefined; });
    stopEdit(false); applyAll();
  }).catch(err => { msg.textContent = err.message === "unknown op" ? "서버 업데이트(Apps Script 새 버전 배포) 후에 쓸 수 있습니다." : err.message; bar.querySelector("#saSave").disabled = false; });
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
