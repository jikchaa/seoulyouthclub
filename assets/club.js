"use strict";
/* ------------------------------------------------------------------ *
 * Board · Member Perks 페이지 (board.html, perks.html).
 * 이 파일에도 회원 데이터는 없다. Index와 같은 로그인(60일 토큰, 쓰는 동안 자동 연장, 이 기기
 * localStorage)을 쓰고, 서버(op:'club')가 확인된 사람에게만 글·혜택을 준다.
 * 관리자 모드는 Index에서 켠 것(sessionStorage)을 그대로 이어받는다.
 * ------------------------------------------------------------------ */
(() => {
const PAGE = document.body.dataset.page;   // "board" | "perks" | "my" | "host"
/* Host 탭은 My Page와 같은 데이터(op:'my')·같은 저장본을 쓴다. 그리는 것만 다르다. */
const MYLIKE = PAGE === "my" || PAGE === "host";
const TOKEN_KEY = "yclb-index-token", ADMIN_KEY = "yclb-index-admin";
const SNAP_KEY = MYLIKE ? "yclb-my-snap" : "yclb-club-snap", INDEX_SNAP = "yclb-index-snap";
const ALL_SNAPS = ["yclb-club-snap", "yclb-my-snap", INDEX_SNAP];
const store = {
  get(s, k) { try { return s.getItem(k); } catch (_) { return null; } },
  set(s, k, v) { try { s.setItem(k, v); } catch (_) {} },
  del(s, k) { try { s.removeItem(k); } catch (_) {} },
};
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const SEAL = '<span class="vb" role="img" aria-label="YCLB Index 인증"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="seal" d="M12.00 0.80 L14.48 2.73 L17.60 2.30 L18.79 5.21 L21.70 6.40 L21.27 9.52 L23.20 12.00 L21.27 14.48 L21.70 17.60 L18.79 18.79 L17.60 21.70 L14.48 21.27 L12.00 23.20 L9.52 21.27 L6.40 21.70 L5.21 18.79 L2.30 17.60 L2.73 14.48 L0.80 12.00 L2.73 9.52 L2.30 6.40 L5.21 5.21 L6.40 2.30 L9.52 2.73Z"/><path class="tick" d="M7.4 12.3 L10.6 15.4 L16.8 8.9"/></svg></span>';
const safeUrl = u => /^https?:\/\//i.test(String(u || "")) ? u : "";

let ENDPOINT = "", ME = null, ADMIN = false, BOARD = [], PERKS = [], HOSTIDS = new Set(), MY = null;

/* ---------- 서버 ---------- */
function call(body) {
  return fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },   // preflight 없이
    body: JSON.stringify(Object.assign({ action: "index" }, body)),
  }).then(r => r.json()).then(res => {
    /* 쓰는 동안은 서버가 하루에 한 번 새 토큰을 준다(로그인 유지). 그 사이 로그아웃했으면 저장하지 않는다. */
    if (res && res.token && body.token && store.get(localStorage, TOKEN_KEY)) store.set(localStorage, TOKEN_KEY, res.token);
    return res;
  });
}
const auth = () => ADMIN ? { adminKey: store.get(sessionStorage, ADMIN_KEY) } : { token: store.get(localStorage, TOKEN_KEY) };
/* 관리자 확인 실패는 관리자 모드만 끈다. 회원 로그인은 그대로 둔다. */
function dropAdmin() { store.del(sessionStorage, ADMIN_KEY); ADMIN = false; SHOWN = ""; $("adminBar").hidden = true; window.dispatchEvent(new Event("yclb-admin")); }
function act(body) {
  return call(Object.assign(auth(), body)).then(res => {
    if (res.adminFail) { dropAdmin(); load(); }
    if (res.expired) { signOut("다시 본인 확인을 해 주세요."); }
    if (!res.ok) throw new Error(res.error || "저장하지 못했습니다.");
    return res;
  });
}
function view(which, text) {
  $("view-gate").hidden = which !== "gate";
  $("view-app").hidden = which !== "app";
  const s = $("view-state"); s.hidden = which !== "state"; s.textContent = text || "";
}
function ago(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return "방금"; if (s < 3600) return Math.floor(s / 60) + "분 전"; if (s < 86400) return Math.floor(s / 3600) + "시간 전";
  const d = Math.floor(s / 86400); if (d < 30) return d + "일 전";
  const t = new Date(ts); return `${t.getFullYear()}.${t.getMonth() + 1}.${t.getDate()}`;
}

/* ---------- 대화 상자 ---------- */
const fdlg = $("formDlg");
function openForm(html, wire) {
  fdlg.innerHTML = `<form method="dialog" class="pf-in" novalidate>${html}</form>`;
  if (fdlg.showModal) fdlg.showModal(); else fdlg.setAttribute("open", "");
  const f = fdlg.querySelector("form");
  f.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => fdlg.close()));
  wire(f);
}
const fmsg = (f, s) => { const m = f.querySelector(".msg2"); if (m) m.textContent = s || ""; };

/* ================================================================== *
 * BOARD
 * ================================================================== */
let BTAB = "all";
const BOPEN = new Set();
/* 분류는 둘: 찾습니다(ASK, 답변이 모두에게 보임) · 나눕니다(OFFER, 신청은 글쓴이에게만, 정원 가능).
   JOB·INTRO·FREE는 2026-12 이전 글용. 응답 공개 여부(priv)는 서버가 종류별로 걸러 보낸다. */
const BK = {
  ASK: { g: "ask", l: "찾습니다", v: "답변", btn: "답변", ph: "답변 남기기" },
  OFFER: { g: "give", l: "나눕니다", v: "신청", btn: "신청하기", ph: "신청 메시지 (선택)", done: "신청했습니다. 글쓴이가 연락드립니다.", priv: 1 },
  JOB: { g: "ask", l: "찾습니다", v: "관심", btn: "관심 보내기", ph: "간단한 소개나 메시지 (선택)", done: "관심을 보냈습니다. 글쓴이가 연락드립니다.", priv: 1 },
  INTRO: { g: "ask", l: "찾습니다", v: "응답", btn: "소개해 줄게요", ph: "누구를 소개해 줄 수 있는지 (선택)", done: "응답을 보냈습니다. 글쓴이가 연락드립니다.", priv: 1 },
  FREE: { g: "give", l: "나눕니다", v: "댓글", btn: "댓글", ph: "댓글 남기기" },
};
const bk = k => BK[k] || BK.ASK;
const WRITE_KINDS = ["ASK", "OFFER"], GROUPS = [["ask", "찾습니다"], ["give", "나눕니다"]];
const BPH = { ASK: "예: 성수 근처 30명 규모 행사 공간 추천 부탁드려요", OFFER: "예: 투자 유치 자료 피드백 3분께 해 드려요 / 전시 초대권 나눔" };
const postUrl = id => `https://members.seoulyouthclub.com/board#post-${encodeURIComponent(id)}`;
function bpRow(p) {
  const K = bk(p.kind), n = p.rn != null ? p.rn : p.re.length, mine = !!ME && p.a === ME.id;
  const cnt = `${K.v} ${n}${p.kind === "OFFER" && p.cap ? "/" + p.cap : ""}`;
  const full = p.kind === "OFFER" && p.cap && n >= p.cap, applied = !!ME && p.re.some(r => r.a === ME.id);
  const re = p.re.map(r => `<div class="re"><div class="who2"><b>${esc(r.n)}</b>${r.org ? ` · ${esc(r.org)}` : ""} · ${ago(r.ts)}${((ME && r.a === ME.id) || ADMIN) ? `<button type="button" class="del" data-edre="${esc(r.id)}">수정</button><button type="button" class="del" data-del="${esc(r.id)}">삭제</button>` : ""}</div><p>${esc(r.body)}</p></div>`).join("");
  let form = "";
  if (ME && !K.priv) form = `<div class="rf"><textarea data-rt="${esc(p.id)}" maxlength="500" rows="2" placeholder="${K.ph}"></textarea><button type="button" class="ghost-btn" data-rs="${esc(p.id)}">${K.btn}</button></div>`;
  else if (ME && !mine && !applied && !full) form = `<div class="rf"><textarea data-rt="${esc(p.id)}" maxlength="500" rows="2" placeholder="${K.ph}"></textarea><button type="button" class="red-btn" data-rs="${esc(p.id)}">${K.btn}</button></div>`;
  else if (ME && !mine) form = `<div class="bd-note">${applied ? K.done : "신청이 마감되었습니다."}</div>`;
  const privNote = K.priv && !mine && !ADMIN && !applied ? `<div class="bd-note">${K.v}은 글쓴이에게만 보입니다.</div>` : "";
  return `<div class="bp" id="post-${esc(p.id)}"><span class="kd ${esc(p.kind)}">${K.l}</span>
    <div><button type="button" class="tt" data-open="${esc(p.id)}">${esc(p.title)}</button>
      <div class="mt"><b>${esc(p.n)}</b>${SEAL}${p.org ? ` · ${esc(p.org)}` : ""}${p.tag ? ` · #${esc(p.tag)}` : ""} · ${ago(p.ts)}${(mine || ADMIN) ? `<button type="button" class="del" data-edp="${esc(p.id)}">수정</button><button type="button" class="del" data-del="${esc(p.id)}">삭제</button>` : ""}</div></div>
    <button type="button" class="ct tt" data-open="${esc(p.id)}">${cnt} →</button>
    <div class="dt"${BOPEN.has(p.id) ? "" : " hidden"}>${p.body ? `<p class="body">${esc(p.body)}</p>` : ""}${re}${privNote}${form}<div class="bd-share"><button type="button" class="linkish" data-copy="${esc(p.id)}">링크 복사 (카톡 공유용)</button></div><div class="bd-msg" data-bm="${esc(p.id)}"></div></div></div>`;
}
function renderBoard() {
  const box = $("app");
  const list = BTAB === "all" ? BOARD : BOARD.filter(p => bk(p.kind).g === BTAB);
  const tabs = [["all", "전체"]].concat(GROUPS);   // 내 글은 My Page에
  box.innerHTML = `<section class="bd"><div class="bd-head"><div><h2 data-edit="board.head">찾는 것과 나눌 것을 한 곳에</h2><div class="sub" data-edit="board.sub">카톡방에서는 금방 묻히는 글을 여기에 남겨 두세요. 받는 사람이 원할 때 답합니다.</div></div>
    <div class="acts">${ME ? `<button type="button" class="red-btn" id="bdWrite"><span data-edit="board.write">글쓰기</span></button>` : ""}</div></div>
    <div class="bd-tabs">${tabs.map(([k, l]) => `<button type="button" data-bt="${k}" aria-pressed="${BTAB === k}">${l}</button>`).join("")}</div>
    ${list.length ? list.map(bpRow).join("") : `<div class="bd-empty">${BOARD.length ? "해당하는 글이 없습니다." : "아직 글이 없습니다. 첫 글을 올려 보세요."}</div>`}
    <div class="pk-note" data-edit="board.note">찾습니다의 답변은 회원 모두에게, 나눕니다의 신청은 글쓴이에게만 보입니다. 최근 120일 글이 보입니다. 연락처는 적지 말아 주세요.</div></section>`;
  const w = $("bdWrite"); if (w) w.addEventListener("click", () => writePost());
  box.querySelectorAll("[data-copy]").forEach(b => b.addEventListener("click", () => {
    const url = postUrl(b.dataset.copy), done = () => { b.textContent = "복사했습니다"; setTimeout(() => { b.textContent = "링크 복사 (카톡 공유용)"; }, 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, () => prompt("링크를 복사하세요", url)); else prompt("링크를 복사하세요", url);
  }));
  box.querySelectorAll("[data-bt]").forEach(b => b.addEventListener("click", () => { BTAB = b.dataset.bt; renderBoard(); }));
  box.querySelectorAll("[data-open]").forEach(b => b.addEventListener("click", () => {
    const id = b.dataset.open; if (BOPEN.has(id)) BOPEN.delete(id); else BOPEN.add(id); renderBoard();
  }));
  box.querySelectorAll("[data-rs]").forEach(b => b.addEventListener("click", () => {
    const id = b.dataset.rs, ta = box.querySelector(`[data-rt="${id}"]`), msg = box.querySelector(`[data-bm="${id}"]`);
    b.disabled = true; msg.textContent = "";
    act({ op: "reply", postId: id, body: ta.value }).then(res => { BOARD = res.board; BOPEN.add(id); renderBoard(); persist(); })
      .catch(err => { msg.textContent = err.message; b.disabled = false; });
  }));
  box.querySelectorAll("[data-edp]").forEach(b => b.addEventListener("click", () => writePost(BOARD.find(p => p.id === b.dataset.edp))));
  box.querySelectorAll("[data-edre]").forEach(b => b.addEventListener("click", () => {
    let r = null; BOARD.forEach(p => p.re.forEach(x => { if (x.id === b.dataset.edre) r = x; }));
    if (r) replyForm(r);
  }));
  box.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => {
    if (!confirm("삭제할까요?")) return;
    act({ op: "boardDel", id: b.dataset.del }).then(res => { BOARD = res.board; renderBoard(); persist(); }).catch(err => alert(err.message));
  }));
}
/* 새 글 쓰기, 또는 old(기존 글)를 고치기(글쓴이·관리자). 고칠 때 카테고리는 바꾸지 않는다. */
function writePost(old) {
  let kind = old ? old.kind : (BTAB === "give" ? "OFFER" : "ASK");
  const v = k => esc((old && old[k] != null) ? old[k] : "");
  openForm(`<h2>${old ? "글 수정" : "BOARD 글쓰기"}</h2><div class="sub">${old && ADMIN && old.a !== (ME && ME.id) ? "관리자 수정입니다. 글쓴이 이름은 그대로 남습니다." : "회원 모두가 봅니다. 연락처는 적지 말고, 답변·응답으로 이어가 주세요."}</div>
    ${old ? "" : `<div class="seg" role="group" aria-label="카테고리">${WRITE_KINDS.map(k => `<button type="button" data-k="${k}" aria-pressed="${k === kind}">${BK[k].l}</button>`).join("")}</div>`}
    <div class="fld"><label for="bp-t">제목</label><input id="bp-t" maxlength="80" value="${v("title")}" placeholder="${BPH[kind] || BPH.ASK}"></div>
    <div class="fld"><label for="bp-b">내용</label><textarea id="bp-b" maxlength="1000">${v("body")}</textarea></div>
    <div class="grid2"><div class="fld"><label for="bp-g">태그</label><input id="bp-g" maxlength="20" value="${v("tag")}" placeholder="예: 공간, 법률, 투자"></div>
      ${!old || kind === "OFFER" ? `<div class="fld" id="bp-cw"${kind === "OFFER" ? "" : " hidden"}><label for="bp-c">신청 정원 (비우면 제한 없음)</label><input id="bp-c" inputmode="numeric" maxlength="2" value="${old && old.cap ? esc(old.cap) : ""}"></div>` : ""}</div>
    <div class="pf-acts"><span class="msg2"></span><button type="button" class="ghost-btn" data-close>취소</button><button type="submit" class="red-btn">${old ? "저장" : "올리기"}</button></div>`, f => {
    f.querySelectorAll("[data-k]").forEach(b => b.addEventListener("click", () => {
      kind = b.dataset.k; f.querySelectorAll("[data-k]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      f.querySelector("#bp-t").placeholder = BPH[kind] || "";
      const cw = f.querySelector("#bp-cw"); if (cw) cw.hidden = kind !== "OFFER";
    }));
    f.addEventListener("submit", e => {
      e.preventDefault();
      const btn = f.querySelector("[type=submit]"); btn.disabled = true; fmsg(f, "올리는 중…");
      const fields = { title: f.querySelector("#bp-t").value, body: f.querySelector("#bp-b").value, tag: f.querySelector("#bp-g").value, cap: (f.querySelector("#bp-c") || {}).value };
      (old ? act(Object.assign({ op: "postEdit", id: old.id }, fields)) : act(Object.assign({ op: "post", kind }, fields)))
        .then(res => { BOARD = res.board; if (!old) BTAB = "all"; else BOPEN.add(old.id); fdlg.close(); renderBoard(); persist(); })
        .catch(err => { fmsg(f, err.message); btn.disabled = false; });
    });
  });
}

function replyForm(r) {
  openForm(`<h2>답변 수정</h2><div class="fld"><label for="rp-b">내용</label><textarea id="rp-b" maxlength="500">${esc(r.body)}</textarea></div>
    <div class="pf-acts"><span class="msg2"></span><button type="button" class="ghost-btn" data-close>취소</button><button type="submit" class="red-btn">저장</button></div>`, f => {
    f.addEventListener("submit", e => {
      e.preventDefault();
      const btn = f.querySelector("[type=submit]"); btn.disabled = true; fmsg(f, "저장 중…");
      act({ op: "postEdit", id: r.id, body: f.querySelector("#rp-b").value })
        .then(res => { BOARD = res.board; fdlg.close(); renderBoard(); persist(); })
        .catch(err => { fmsg(f, err.message); btn.disabled = false; });
    });
  });
}

/* ================================================================== *
 * Member Perks
 * ================================================================== */
function pkCard(p) {
  const own = !!ME && p.a === ME.id;
  const st = p.st === "공개" ? "ok" : p.st === "반려" ? "no" : "wait", link = safeUrl(p.link), img = safeUrl(p.img);
  return `<article class="pk"${ADMIN && p.st === "공개" ? ` draggable="true" data-pk-id="${esc(p.id)}"` : ""}>${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}
    ${(own || ADMIN) ? `<span class="st ${st}">${esc(p.st)}</span>` : ""}
    <div class="v">${esc(p.value)}</div><div class="n">${esc(p.name)}</div><div class="d">${esc(p.desc)}</div>
    ${p.how ? `<div class="how"><b>사용 방법</b> ${esc(p.how)}</div>` : ""}${p.until ? `<div class="how"><b>기간</b> ${esc(p.until)}</div>` : ""}
    ${link ? `<a class="lk" href="${esc(link)}" target="_blank" rel="noopener noreferrer">자세히 보기 ↗</a>` : ""}
    ${p.note && (own || ADMIN) ? `<div class="note">검수 메모: ${esc(p.note)}</div>` : ""}
    <div class="ft">제공 · ${esc(p.pn || "")}${HOSTIDS.has(p.a) ? " HOST" : ""}${p.area ? ` · ${esc(p.area)}` : ""}</div>
    ${(own || ADMIN) ? `<div class="ops">${ADMIN && p.st === "공개" ? `<button type="button" class="ghost-btn mv" data-pk-mv="-1" aria-label="앞으로">◀</button><button type="button" class="ghost-btn mv" data-pk-mv="1" aria-label="뒤로">▶</button>` : ""}${ADMIN && p.st !== "공개" ? `<button type="button" class="red-btn" data-pk-ok="${esc(p.id)}">공개</button>` : ""}<button type="button" class="ghost-btn" data-pk-edit="${esc(p.id)}">수정</button><button type="button" class="ghost-btn" data-pk-del="${esc(p.id)}">삭제</button></div>` : ""}
  </article>`;
}
/* 공개 혜택의 순서: 관리자가 끌어서 정하고 사이트 설정(text.perks.order, 쉼표로 이은 ID)에 저장한다. 목록에 없는 새 혜택은 뒤에. */
const PK_ORDER_KEY = "perks.order";
const pkOrder = () => { try { const c = JSON.parse(localStorage.getItem("yclb-site") || "null"); return String((c && c.texts && c.texts[PK_ORDER_KEY]) || "").split(",").filter(Boolean); } catch (_) { return []; } };
function sortPerks(list) {
  const o = pkOrder(), at = id => { const i = o.indexOf(id); return i < 0 ? o.length : i; };
  return list.map((p, i) => [p, i]).sort((a, b) => at(a[0].id) - at(b[0].id) || a[1] - b[1]).map(x => x[0]);
}
window.addEventListener("yclb-site", () => { if (PAGE === "perks" && ME !== undefined && $("app") && PERKS.length) renderPerks(); });
function renderPerks() {
  const pane = $("app");
  const pub = sortPerks(PERKS.filter(p => p.st === "공개"));
  const mine = ME ? PERKS.filter(p => p.a === ME.id && p.st !== "공개") : [];
  const queue = ADMIN ? PERKS.filter(p => p.st !== "공개") : [];
  pane.innerHTML = `<div class="pk-head"><div><h2 data-edit="perks.head">회원의 비즈니스가 서로의 혜택이 된다</h2><div class="sub" data-edit="perks.sub">혜택을 쓸 때는 [회원 인증 화면]을 열어 매장에 보여 주세요.</div></div>
      <div class="acts">${ME ? `<button type="button" class="ghost-btn" id="pkVerify"><span data-edit="perks.verify">회원 인증 화면</span></button>` : ""}<button type="button" class="red-btn" id="pkNew">${ADMIN ? "혜택 직접 등록" : `<span data-edit="perks.new">혜택 등록하기</span>`}</button></div></div>
    ${queue.length ? `<div class="pk-sec">검수할 혜택</div><div class="pk-grid">${queue.map(pkCard).join("")}</div><div class="pk-sec">공개 중</div>` : ""}
    ${mine.length ? `<div class="pk-sec">내가 등록한 혜택 · 검수 중</div><div class="pk-grid">${mine.map(pkCard).join("")}</div><div class="pk-sec">공개 중</div>` : ""}
    ${ADMIN && pub.length > 1 ? `<div class="pk-sort"><span>공개 중인 혜택을 끌어서 순서를 바꾸세요(휴대폰은 ◀ ▶).</span><button type="button" class="red-btn" id="pkOrderSave" disabled>순서 저장</button><span class="msg2" id="pkOrderMsg"></span></div>` : ""}
    <div class="pk-grid" id="pkPub">${pub.length ? pub.map(pkCard).join("") : `<div class="pk-empty">아직 공개된 혜택이 없습니다. 내 비즈니스의 혜택을 등록해 보세요. 관리자 검수 후 공개됩니다.</div>`}</div>
    <div class="pk-note" data-edit="perks.note">혜택은 회원이 등록하고 관리자 검수 후 공개됩니다.</div>`;
  const v = $("pkVerify"); if (v) v.addEventListener("click", openVerify);
  if (ADMIN && pub.length > 1) wirePerkSort();
  $("pkNew").addEventListener("click", () => perkForm(null));
  pane.querySelectorAll("[data-pk-edit]").forEach(b => b.addEventListener("click", () => perkForm(PERKS.find(p => p.id === b.dataset.pkEdit))));
  pane.querySelectorAll("[data-pk-del]").forEach(b => b.addEventListener("click", () => {
    if (!confirm("이 혜택을 삭제할까요?")) return;
    act({ op: "perkDel", id: b.dataset.pkDel }).then(setPerks).catch(err => alert(err.message));
  }));
  pane.querySelectorAll("[data-pk-ok]").forEach(b => b.addEventListener("click", () => {
    const p = PERKS.find(x => x.id === b.dataset.pkOk); b.disabled = true;
    act({ op: "perkSave", perk: Object.assign({}, p, { status: "공개", image: "" }) }).then(setPerks).catch(err => { alert(err.message); b.disabled = false; });
  }));
}
function wirePerkSort() {
  const grid = $("pkPub"), save = $("pkOrderSave"), msg = $("pkOrderMsg");
  const cards = () => [...grid.querySelectorAll("[data-pk-id]")];
  const changed = () => { save.disabled = false; msg.textContent = "저장하지 않은 순서가 있습니다."; };
  let drag = null;
  grid.addEventListener("dragstart", e => { drag = e.target.closest("[data-pk-id]"); if (!drag) return; drag.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", drag.dataset.pkId); } catch (_) {} });
  grid.addEventListener("dragend", () => { if (drag) drag.classList.remove("dragging"); drag = null; });
  grid.addEventListener("dragover", e => {
    if (!drag) return; e.preventDefault();
    const over = e.target.closest("[data-pk-id]"); if (!over || over === drag) return;
    const r = over.getBoundingClientRect(), after = (e.clientY - r.top) / r.height > .5 && (e.clientX - r.left) / r.width > .3 || (e.clientX - r.left) / r.width > .5 && (e.clientY - r.top) / r.height > .3;
    grid.insertBefore(drag, after ? over.nextSibling : over); changed();
  });
  grid.addEventListener("drop", e => e.preventDefault());
  grid.querySelectorAll("[data-pk-mv]").forEach(b => b.addEventListener("click", () => {
    const card = b.closest("[data-pk-id]"), list = cards(), i = list.indexOf(card), j = i + Number(b.dataset.pkMv);
    if (j < 0 || j >= list.length) return;
    grid.insertBefore(card, Number(b.dataset.pkMv) < 0 ? list[j] : list[j].nextSibling); changed(); card.scrollIntoView({ block: "nearest" });
  }));
  save.addEventListener("click", () => {
    save.disabled = true; msg.textContent = "저장 중…";
    act({ op: "siteSave", texts: { [PK_ORDER_KEY]: cards().map(c => c.dataset.pkId).join(",") } }).then(res => {
      try { localStorage.setItem("yclb-site", JSON.stringify({ pages: res.pages, texts: res.texts || {} })); } catch (_) {}
      msg.textContent = "저장했습니다. 회원 화면에도 이 순서로 보입니다.";
    }).catch(err => { msg.textContent = err.message; save.disabled = false; });
  });
}
function setPerks(res) { PERKS = res.perks || []; renderPerks(); persist(); }
/* 사진은 화면에서 긴 변 1200px JPEG로 줄여 보낸다. */
function shrink(file) {
  return new Promise((ok, no) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, 1200 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c.toDataURL("image/jpeg", .85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error("이미지를 읽지 못했습니다. JPG나 PNG로 올려 주세요.")); };
    img.src = url;
  });
}
function perkForm(p) {
  const v = k => esc((p && p[k]) || "");
  let image = "", removeImage = false;
  openForm(`<h2>${p ? "혜택 수정" : "혜택 등록하기"}</h2><div class="sub">${ADMIN ? "관리자 수정은 바로 반영됩니다." : (p && p.st === "공개" ? "공개 중인 혜택이라 고친 내용이 바로 반영됩니다. 관리자에게도 알림이 갑니다." : "저장하면 관리자 검수 후 공개됩니다. 결과는 메일로 알려 드립니다.")}</div>
    <div class="grid2"><div class="fld"><label for="pk-v">혜택 *</label><input id="pk-v" maxlength="20" value="${v("value")}" placeholder="예: 15%, 무료 1회, 우선 초대"></div>
      <div class="fld"><label for="pk-n">업체·브랜드 이름 *</label><input id="pk-n" maxlength="40" value="${v("name")}"></div></div>
    <div class="fld"><label for="pk-d">설명 *</label><textarea id="pk-d" maxlength="300" placeholder="예: 원두·클래스 15% 할인, 평일 공간 대관 우선 예약">${v("desc")}</textarea></div>
    <div class="fld"><label for="pk-h">사용 방법</label><textarea id="pk-h" maxlength="300" style="min-height:3.5rem" placeholder="예: 결제 전 회원 인증 화면을 보여 주세요. 예약은 DM으로.">${v("how")}</textarea></div>
    <div class="grid2"><div class="fld"><label for="pk-a">지역</label><input id="pk-a" maxlength="20" value="${v("area")}" placeholder="예: 성수"></div>
      <div class="fld"><label for="pk-u">기간</label><input id="pk-u" maxlength="20" value="${v("until")}" placeholder="예: 2027.06까지 / 상시"></div></div>
    <div class="fld"><label for="pk-l">링크</label><input id="pk-l" maxlength="300" value="${v("link")}" placeholder="https:// (홈페이지·인스타·예약 페이지)"></div>
    <div class="fld"><span class="lb2">이미지</span>${p && p.img ? `<img class="imgprev" id="pk-prev" src="${esc(safeUrl(p.img))}" alt="">` : `<img class="imgprev" id="pk-prev" alt="" hidden>`}
      <input id="pk-i" type="file" accept="image/*"><div class="hint">가로로 긴 사진이 잘 보입니다(16:9). ${p && p.img ? `<label><input type="checkbox" id="pk-ri"> 이미지 빼기</label>` : ""}</div></div>
    ${ADMIN ? `<div class="grid2"><div class="fld"><label for="pk-s">상태</label><select id="pk-s">${["검수 대기", "공개", "반려"].map(s => `<option${(p ? p.st : "공개") === s ? " selected" : ""}>${s}</option>`).join("")}</select></div>
      <div class="fld"><label for="pk-pn">제공자 이름</label><input id="pk-pn" maxlength="40" value="${v("pn")}"></div></div>
      <div class="fld"><label for="pk-m">검수 메모 (제공자에게 보임)</label><input id="pk-m" maxlength="200" value="${v("note")}"></div>` : ""}
    <div class="pf-acts"><span class="msg2"></span><button type="button" class="ghost-btn" data-close>취소</button><button type="submit" class="red-btn">${ADMIN || (p && p.st === "공개") ? "저장" : "검수 요청"}</button></div>`, f => {
    f.querySelector("#pk-i").addEventListener("change", e => {
      const file = e.target.files[0]; if (!file) return;
      fmsg(f, "이미지 준비 중…");
      shrink(file).then(d => { image = d; const pv = f.querySelector("#pk-prev"); pv.src = d; pv.hidden = false; fmsg(f, ""); }).catch(err => fmsg(f, err.message));
    });
    const ri = f.querySelector("#pk-ri"); if (ri) ri.addEventListener("change", () => { removeImage = ri.checked; });
    f.addEventListener("submit", e => {
      e.preventDefault();
      const g = id => { const el = f.querySelector(id); return el ? el.value : undefined; };
      const perk = { id: p ? p.id : "", value: g("#pk-v"), name: g("#pk-n"), desc: g("#pk-d"), how: g("#pk-h"), area: g("#pk-a"), until: g("#pk-u"), link: g("#pk-l"), image, removeImage };
      if (ADMIN) Object.assign(perk, { status: g("#pk-s"), pn: g("#pk-pn"), note: g("#pk-m") });
      const btn = f.querySelector("[type=submit]"); btn.disabled = true; fmsg(f, image ? "이미지 올리는 중…" : "저장 중…");
      act({ op: "perkSave", perk }).then(res => { fdlg.close(); setPerks(res); }).catch(err => { fmsg(f, err.message); btn.disabled = false; });
    });
  });
}
/* 회원 인증 화면: 매장에 보여 주는 용도. 초 단위 시계로 캡처 화면과 구분된다. */
const vdlg = $("verifyDlg");
let vTimer = 0;
function openVerify() {
  if (!ME) return;
  const tick = () => {
    const d = new Date(), el = vdlg.querySelector(".clock"); if (!el) return;
    el.textContent = d.toLocaleTimeString("ko-KR", { hour12: false });
    vdlg.querySelector(".dt2").textContent = d.toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "short" });
  };
  vdlg.innerHTML = `<div class="vf-in"><div class="k">SEOUL YOUTH CLUB · MEMBER</div><div class="nm2">${esc(ME.name)}${SEAL}</div><div class="org2">${esc(ME.org || "")}</div>
    <div class="clock"></div><div class="dt2"></div><div class="fine2"><span class="pulse"></span>YCLB Index에 로그인한 회원 기기에서 실시간으로 열린 화면입니다.</div>
    <div class="pf-acts" style="justify-content:center;margin-top:1rem"><button type="button" class="ghost-btn" id="vfClose">닫기</button></div></div>`;
  tick(); clearInterval(vTimer); vTimer = setInterval(tick, 1000);
  vdlg.querySelector("#vfClose").addEventListener("click", () => vdlg.close());
  if (vdlg.showModal) vdlg.showModal(); else vdlg.setAttribute("open", "");
}
if (vdlg) vdlg.addEventListener("close", () => clearInterval(vTimer));

/* ================================================================== *
 * My Page: 내 카드 · 내 정보 수정 · 명부 표시 설정 · HOST 기록 · 내 활동 · 배지
 * 서버(op:'my')가 본인 것만 준다. 수정은 Index 신청서 시트에 '수정본' 줄을
 * 덧붙이는 방식(가장 최근 줄이 이긴다)이라 원래 응답은 그대로 남는다.
 * ================================================================== */
/* 카드에는 대표 배지 하나만. 나머지는 작은 태그로. 순서가 곧 우선순위. */
const BADGES = [
  ["host", "HOST", "", "최근 1년 안에 유스클럽에서 모임을 연 회원"],
  ["insight", "MENTOR", "mentor", "인사이트 세션 연사로 경험을 나눈 회원"],
  ["core", "CORE", "core", "최근 1년 이벤트(네트워킹·인사이트·유스미식회)에 4회 이상 참석한 회원. 소모임은 세지 않습니다"],
  ["connector", "CONNECTOR", "conn", "3명 이상을 유스클럽에 추천한 회원"],
  ["pastHost", "EX-HOST", "past", "유스클럽에서 모임을 연 적이 있는 회원(최근 1년 밖)"],
];
const ownBadges = b => BADGES.filter(x => b[x[0]] && !(x[0] === "pastHost" && b.host));
const badgeHtml = x => `<span class="host${x[2] ? " " + x[2] : ""}">${x[1]}</span>`;
const IG_ICON = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.4" cy="6.6" r="1.3" fill="currentColor"/></svg>';
const LI_ICON = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="3" fill="currentColor"/><g fill="#0A0A0A"><rect x="5.6" y="9.6" width="2.9" height="8.6"/><circle cx="7.05" cy="6.6" r="1.7"/><path d="M10.6 9.6h2.8v1.2c.5-.8 1.5-1.4 2.9-1.4 2.3 0 3.2 1.4 3.2 3.9v4.9h-2.9v-4.4c0-1.2-.3-2-1.4-2-1.2 0-1.7.9-1.7 2.1v4.3h-2.9z"/></g></svg>';
/* Index 명부의 카드와 같은 모양. */
function myCard(m, own) {
  const pos = [m.dept, m.title].filter(Boolean).join(" · "), want = m.want || [];
  const links = [
    m.ig ? `<span class="sns">${IG_ICON}@${esc(m.ig)}</span>` : "",
    m.li ? `<span class="sns">${LI_ICON}LinkedIn</span>` : "",
  ].filter(Boolean).join("") || `<span class="off">SNS 비공개</span>`;
  const rest = own.slice(1);
  return `<article class="card">
    <div class="card-top"><div class="who"><h3 class="nm">${esc(m.name)}${SEAL}${own[0] ? badgeHtml(own[0]) : ""}${m.nick ? `<span class="nk">${esc(m.nick)}</span>` : ""}</h3>
      <div class="org">${esc(m.org || "")}</div>${pos ? `<div class="pos">${esc(pos)}</div>` : ""}${rest.length ? `<div class="btags">${rest.map(x => `<span>${esc(x[1])}</span>`).join("")}</div>` : ""}</div></div>
    <div class="pills">${m.ind ? `<span class="pill ind">${esc(m.ind)}</span>` : ""}${m.job ? `<span class="pill">${esc(m.job)}</span>` : ""}${m.work ? `<span class="pill">${esc(m.work)}</span>` : ""}</div>
    ${m.give ? `<p class="give">${esc(m.give)}</p>` : ""}
    ${want.length ? `<div class="want"><b>찾는 연결</b><span>${want.map(esc).join(" · ")}</span></div>` : ""}
    ${m.open && m.open.length ? `<div class="open-pills">${m.open.map(t => `<span>${esc(t)}</span>`).join("")}</div>` : ""}
    <div class="card-foot">${links}</div>
  </article>`;
}

/* ---------- HOST 기록 ---------- */
const WD = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const HX = PAGE === "host" ? window.YCLB_HOST({ $, esc, act, openForm, fmsg, dlg: fdlg, seal: SEAL, my: () => MY, eventOf: r => eventOf(r), today: () => today(), redraw: () => { renderHost(); persist(); } }) : null;
let EVENTS = null;
function loadEvents() {
  if (EVENTS) return;
  EVENTS = [];
  fetch("data/events.json?t=" + Date.now()).then(r => r.ok ? r.json() : null).then(j => {
    EVENTS = (j && (j.events || j)) || []; if (MYLIKE && MY) renderMyLike();
  }).catch(() => {});
}
const toks = s => String(s || "").toLowerCase().replace(/[^0-9a-z가-힣]+/g, " ").split(" ").filter(w => w.length >= 2);
/* Notion 기록과 같은 날 사이트 Events에 올린 모임을 찾아 장소·정원을 붙인다. */
function eventOf(r) {
  const same = (EVENTS || []).filter(e => e.date === r.d);
  if (same.length <= 1) return same[0] || null;
  const a = toks(r.t); let best = null, sc = 0;
  same.forEach(e => { const b = toks(e.title), n = a.filter(w => b.some(x => x.includes(w) || w.includes(x))).length; if (n > sc) { sc = n; best = e; } });
  return best;
}
function hostRows(list, pv) {
  const t = today();
  return list.map(r => {
    const up = r.d > t, wd = WD[new Date(r.d + "T00:00:00").getDay()] || "", e = eventOf(r);
    const sub = [r.k, e && e.place].filter(Boolean).join(" · ");
    const right = up && e && e.capacity ? `${e.capacity}명 정원` : "";   // 지난 모임의 참석 인원은 아직 보이지 않는다
    return `<div class="hr${up ? " up" : ""}"><div class="d">${r.d.slice(5).replace("-", ".")}<small>${r.d.slice(0, 4)} · ${wd}${up ? " · 예정" : ""}</small></div><div class="t">${esc(r.t)}${sub ? `<small>${esc(sub)}</small>` : ""}</div><div class="c">${up || pv ? esc(right) : `<button type="button" class="linkish" data-img="${esc(r.d + "|" + r.t)}">공유용 이미지</button>`}</div></div>`;
  }).join("");
}
/* HOST 기록 집계. 기준 연도는 올해(해가 바뀌면 저절로 다음 해), 누적은 기록을 모으기 시작한 2026년부터. */
const HOST_SINCE = 2026;
function hostKpi(list) {
  const t = today(), y = String(new Date().getFullYear()), past = list.filter(r => r.d <= t);
  return { y, year: past.filter(r => r.d.slice(0, 4) === y).length, up: list.length - past.length, since: past.filter(r => r.d >= HOST_SINCE + "-01-01").length };
}
const HP_SHOW = 6;
let HP_ALL = false;
/* H: HOST 기록. pv(관리자 미리보기)면 다른 사람 기록이라 제안 버튼·접기 없이 전부 보인다. */
function hostBlock(H = MY.host, pv = false, tk = MY.tk) {
  const list = (H && H.list) || [];
  if (!list.length) return "";
  loadEvents();
  const k = hostKpi(list), more = !pv && list.length > HP_SHOW;
  return `<section class="my-sec" aria-label="${pv ? "HOST 기록 미리보기" : "나의 HOST 기록"}"><div class="my-h"><div><div class="sec-k">MY HOST RECORD</div><h2>${k.y}년 기준</h2></div>
      <button type="button" class="red-btn"${pv ? " disabled" : ' id="hpPropose"'}>새 모임 제안하기</button></div>
    <div class="kpi"><div><b>${k.year}회</b><span>${k.y}년 HOST한 모임</span></div><div><b>${k.up}회</b><span>예정된 모임</span></div><div><b>${k.since}회</b><span>${HOST_SINCE}년부터 HOST한 모임</span></div></div>
    ${HX.ticket(tk)}<div>${hostRows(more && !HP_ALL ? list.slice(0, HP_SHOW) : list, pv)}</div>
    ${more ? `<button type="button" class="linkish hp-more" id="hpMore">${HP_ALL ? "접기" : `전체 ${list.length}개 보기`}</button>` : ""}
    <div class="hp-note">HOST 기록은 Notion Host Tracker 기준입니다. 프로필을 공개하지 않으면 본인과 관리자만 볼 수 있습니다.</div></section>`;
}
/* 관리자 미리보기: 관리자 페이지에서 'HOST 화면 보기'를 누르면 host?hostview=<id> 로 온다. 그 호스트가 보는 HOST 기록을 그대로 그린다. */
let PREVIEW = null;
function previewBlock() {
  if (!PREVIEW) return "";
  return `<div class="pv-bar" role="status"><b>관리자 미리보기</b><span>${esc(PREVIEW.name || "이 호스트")}님이 Host 탭에서 보는 HOST 기록입니다. 기록은 Notion Host Tracker를 고치면 5분 안에 바뀝니다.</span><a href="host">닫기</a></div>
    ${hostBlock(PREVIEW.host, true, PREVIEW.tk || null) || `<div class="bd-empty">이 호스트의 HOST 기록이 없습니다.</div>`}`;
}
function loadPreview() {
  const id = new URLSearchParams(location.search).get("hostview"), ak = store.get(sessionStorage, ADMIN_KEY);
  if (!id || !ak) return;
  call({ op: "hostView", adminKey: ak, id }).then(res => { if (res.ok) { PREVIEW = res; if (MY) renderMyLike(); window.scrollTo(0, 0); } });
}
/* ---------- Host 탭 ----------
   HOST 기록이 있으면(최근 12개월이든 그 전이든) 나의 HOST 대시보드, 없으면 첫 모임 안내.
   가이드 자료는 모두에게 보인다. 문구·링크는 관리자 모드에서 이 자리에서 고친다(host.guide.*). */
function renderHost() {
  if (PREVIEW) { $("app").innerHTML = previewBlock(); return; }
  const dash = hostBlock();
  $("app").innerHTML = `${dash || `<section class="my-sec hs-empty" aria-label="HOST 시작하기"><div class="sec-k">MY HOST RECORD</div>
      <h2 data-edit="host.empty.h">아직 HOST 기록이 없습니다</h2>
      <p data-edit="host.empty.p">나의 첫 모임을 만들어 보세요. 주제·날짜·장소를 적어 제안하면 관리자가 함께 준비를 돕습니다.</p>
      <button type="button" class="red-btn" id="hpPropose">첫 모임 제안하기</button></section>`}
    ${HX.mine()}${ideaBlock()}
    <section class="my-sec hs-guide" aria-label="HOST 가이드"><div class="my-k" data-edit="host.k.guide">HOST 가이드</div>
      <div class="hs-doc"><a class="hs-cover" href="guides/host-guide.pdf" target="_blank" rel="noopener"><img src="guides/host-guide-cover.jpg" width="480" height="680" alt="서울유스클럽 호스트 가이드 표지" loading="lazy"></a>
        <div class="hs-info"><h3>서울유스클럽 호스트 가이드</h3>
          <p data-edit="host.guide.sub">첫 모임을 여는 날부터 마지막 정산까지. 처음 여는 분도, 여러 번 열어 본 분도 모임 전에 한 번씩 읽어 주세요.</p>
          <ol class="hs-toc">${["첫 모임 준비하기", "카톡 공지와 전날 안내", "회비 · 환불 · 정산", "모임 당일 진행", "마무리와 체크리스트", "유스클럽 호스트 혜택"].map(t => `<li>${t}</li>`).join("")}</ol>
          <div class="hs-acts"><a class="red-btn" href="guides/host-guide.pdf" target="_blank" rel="noopener">가이드 열기</a><a class="ghost-btn" href="guides/host-guide.pdf" download="서울유스클럽_호스트가이드.pdf">내려받기</a></div>
          <p class="hs-rule" data-edit="host.guide.rule">모임에서 하는 일을 소개하는 것은 환영합니다. 모임 중 판매와 가입 권유는 하지 않습니다.</p>
          <div class="hs-body" data-edit="host.guide.body">PDF · 7쪽 · 2026년 11월판</div></div></div></section>`;
  HX.wire();
  const hp = $("hpPropose"); if (hp) hp.addEventListener("click", () => proposeForm());
  document.querySelectorAll("[data-idea]").forEach(b => b.addEventListener("click", () => proposeForm(MY.ideas.find(x => x.id === b.dataset.idea))));
  /* Events의 '호스트로 열기'(host#idea-…)로 오면 제안 창을 바로 연다. */
  const hi = decodeURIComponent((location.hash.match(/^#idea-(.+)/) || [])[1] || ""), hx = hi && (MY.ideas || []).find(x => x.id === hi);
  if (hx) { history.replaceState(null, "", location.pathname); proposeForm(hx); }
  const hm = $("hpMore"); if (hm) hm.addEventListener("click", () => { HP_ALL = !HP_ALL; renderHost(); });
}
/* ---------- 내 참석 기록 (본인만) ---------- */
const AT_SHOW = 8;
let AT_ALL = false, AT_ALL2 = false;
const AT_SRC = { form: "신청서", site: "사이트 신청", kakao: "명단 확인", self: "본인 확인" };
const cleanTitle = t => String(t || "").replace(/^\s*(RSVP\s*-\s*)?(\d{8}\s*-\s*)?/i, "").replace(/\s*(참석\s*)?(신청\s*(서|페이지)|참석자\s*리스트|출석부)\s*$/, "").trim() || String(t || "");
/* 참석 기록: 행사(게더링·네트워킹·신년회·송년회처럼 신청서로 받는 공식 행사, 데이터에서 형태 '네트워킹')와
   모임(인사이트·유스미식회)을 나눠 보인다. 회원 자격 안내는 행사 기준이다. */
const EV_KIND = "네트워킹";
/* 카톡 명단에 내 이름이 있는 지난 모임을 묻는다. 답하면 바로 기록에 보이고, 같은 이름의 회원이 있으면 관리자가 마지막에 정리한다. */
function askBlock() {
  const L = (MY.att && MY.att.ask) || []; if (!L.length) return "";
  return `<section class="my-sec my-now" id="myAsk"><div class="my-k">참석 확인</div>${L.slice(0, 3).map((x, i) => `<div class="ask"><div><b>${esc(cleanTitle(x.t))}</b><small>${x.d.replace(/-/g, ".")} · 명단에 적힌 이름 ‘${esc(x.n)}’</small></div><span><button type="button" class="red-btn" data-att="${i}" data-yes="1">참석했습니다</button><button type="button" class="ghost-btn" data-att="${i}">제가 아닙니다</button></span></div>`).join("")}
    ${L.length > 3 ? `<div class="my-fine">답하면 남은 ${L.length - 3}건이 이어서 나옵니다.</div>` : ""}</section>`;
}
function wireAsk() {
  document.querySelectorAll("[data-att]").forEach(b => b.addEventListener("click", () => {
    const x = MY.att.ask[Number(b.dataset.att)]; document.querySelectorAll("[data-att]").forEach(y => { y.disabled = true; });
    act({ op: "attMine", row: x.row, n: x.n, eid: x.eid, yes: !!b.dataset.yes }).then(res => {
      MY = Object.assign({}, MY, { att: res.att }); FLASH = res.note || (b.dataset.yes ? "내 참석 기록에 넣었습니다." : "이 모임은 다시 묻지 않습니다."); renderMy(); persist();
    }).catch(err => { FLASH = err.message; renderMy(); });
  }));
}
/* 요즘 찾는 것 한 줄: 따로 저장하지 않고 Board '찾습니다' 글로 올린다. 그 글이 NOW_DAYS 동안 내 Index 카드 맨 위에도 보인다(yclb-index.html). */
const NOW_DAYS = 60;
const nowPost = () => BOARD.find(p => p.a === ME.id && p.kind === "ASK" && Date.now() - p.ts < NOW_DAYS * 864e5);
function nowBlock() {
  const p = nowPost();
  return `<section class="my-sec my-now" id="myNow"><div class="my-k" data-edit="my.k.now">요즘 찾는 것 한 줄</div>
    ${p ? `<div class="ask"><div><b>${esc(p.title)}</b><small>${ago(p.ts)} · 답변 ${p.re.length} · 내 Index 카드에 보이는 중</small></div><span><a class="ghost-btn" href="board#post-${encodeURIComponent(p.id)}">답변 보기</a><button type="button" class="ghost-btn" id="nowDel">내리기</button></span></div>`
    : `<form class="now-f" id="nowForm"><input id="nowT" maxlength="60" placeholder="예: F&B 창업해 본 분과 이야기하고 싶습니다" aria-label="요즘 찾는 것 한 줄"><button type="submit" class="red-btn">올리기</button></form>
      <div class="my-fine" data-edit="my.now.hint">두 달 동안 내 Index 카드 맨 위에 보이고, Board의 ‘찾습니다’에도 함께 올라갑니다. 답변이 달리면 메일로 알려 드립니다.</div>`}</section>`;
}
function wireNow() {
  const go = (body, msg) => act(body).then(res => { BOARD = res.board; FLASH = msg; renderMy(); persist(); }).catch(err => { FLASH = err.message; renderMy(); });
  const f = $("nowForm"), d = $("nowDel");
  if (f) f.addEventListener("submit", e => { e.preventDefault(); const t = $("nowT").value.trim(); if (t.length < 4) { $("nowT").focus(); return; } f.querySelector("button").disabled = true; go({ op: "post", kind: "ASK", title: t }, "올렸습니다. 내 Index 카드와 Board에 보입니다."); });
  if (d) d.addEventListener("click", () => { if (!confirm("내리면 Board의 글과 답변도 함께 지워집니다. 내릴까요?")) return; d.disabled = true; go({ op: "boardDel", id: nowPost().id }, "내렸습니다. 새로 올릴 수 있습니다."); });
}
const kindLabel = k => k === EV_KIND ? "행사" : k;
/* My Page 참석 기록 위에 HOST로 연 모임 수를 한 줄로. 참석 기록(신청서 기반)과 따로 센다. 자세한 기록은 Host 탭. */
function hostLine() {
  const list = (MY.host && MY.host.list) || [];
  if (!list.length) return "";
  const k = hostKpi(list);
  return `<a class="att-host" href="host">HOST로 연 모임 <b>${k.since}회</b>${k.up ? ` · 예정 ${k.up}회` : ""}<span>Host 기록 보기 →</span></a>`;
}
function attBlock() {
  const A = MY.att;
  if (!A) return hostLine() ? `<section class="my-sec">${hostLine()}</section>` : "";
  const list = A.list || [], t = today(), y1 = (() => { const d = new Date(); d.setFullYear(d.getFullYear() - 1); return d.toISOString().slice(0, 10); })();
  const evs = list.filter(r => r.k === EV_KIND), meets = list.filter(r => r.k !== EV_KIND);
  const ev12 = evs.filter(r => r.d >= y1 && r.d <= t), last = evs[0];
  const since = A.from ? `${A.from.slice(0, 4)}년 ${Number(A.from.slice(5, 7))}월` : "";
  const guide = `<div class="att-guide${ev12.length ? " ok" : ""}">
    <p data-edit="my.att.guide">서울 유스클럽은 회원 자격 유지를 위해 연 1회 이상 공식 행사(게더링·네트워킹·신년회·송년회 등) 참여를 권장하고 있습니다.</p>
    <b>${ev12.length ? `최근 12개월 행사 참여 ${ev12.length}회 · 마지막 ${last.d.replace(/-/g, ".")}` : "최근 12개월 행사 참여 기록이 없습니다."}</b>
    ${ev12.length ? "" : `<a href="./">다가오는 행사 보기 →</a>`}</div>`;
  const note = `<div class="hp-note" data-edit="my.att.note2">신청서로 확인된 참석${since ? `(${since}부터)` : ""}과, 카카오톡 명단에서 본인이나 관리자가 확인한 모임이 기록됩니다. 빠지거나 잘못된 기록이 있으면 관리자에게 알려 주세요. 본인과 관리자만 볼 수 있습니다.</div>`;
  const rowsOf = (arr, all) => (arr.length > AT_SHOW && !all ? arr.slice(0, AT_SHOW) : arr).map(r => {
    const wd = WD[new Date(r.d + "T00:00:00").getDay()] || "";
    return `<div class="hr"><div class="d">${r.d.slice(5).replace("-", ".")}<small>${r.d.slice(0, 4)} · ${wd}</small></div><div class="t">${esc(cleanTitle(r.t))}${r.k ? `<small>${esc(kindLabel(r.k))}</small>` : ""}</div><div class="c">${esc(AT_SRC[r.s] || "")}</div></div>`;
  }).join("");
  const more = (arr, id, all) => arr.length > AT_SHOW ? `<button type="button" class="linkish hp-more" id="${id}">${all ? "접기" : `전체 ${arr.length}개 보기`}</button>` : "";
  return `<section class="my-sec" aria-label="내 참석 기록"><div class="my-k" data-edit="my.k.att">내 참석 기록</div>
    <div class="kpi"><div><b>${evs.length}</b><span>참석한 행사</span></div><div><b>${ev12.length}</b><span>최근 12개월 행사</span></div><div><b>${meets.length}</b><span>참여한 모임</span></div></div>
    ${guide}${hostLine()}
    <div class="my-sub att-h">행사</div>${evs.length ? rowsOf(evs, AT_ALL) + more(evs, "atMore", AT_ALL) : `<div class="bd-empty">아직 확인된 행사 참석 기록이 없습니다.</div>`}
    ${meets.length ? `<div class="my-sub att-h">소모임 · 인사이트 · 유스미식회</div>${rowsOf(meets, AT_ALL2)}${more(meets, "atMore2", AT_ALL2)}` : ""}
    ${note}</section>`;
}
/* 회원들이 '열리면 갈게요'를 누른 모임. 호스트가 다음 모임을 고를 때 참고한다(약속이 아니다). */
function ideaBlock() {
  const L = (MY.ideas || []).slice(0, 5); if (!L.length) return "";
  return `<section class="my-sec" aria-label="회원들이 가고 싶어 하는 모임"><div class="my-k" data-edit="host.k.ideas">회원들이 가고 싶어 하는 모임</div>${L.map(x => `<div class="ask"><div><b>${esc(x.t)}</b><small>${esc(x.w)} · 열리면 가겠다는 회원 ${x.n}명</small></div><span><button type="button" class="ghost-btn" data-idea="${esc(x.id)}">이걸로 제안하기</button></span></div>`).join("")}<a class="my-go" href="./#ideas">모임 아이디어 전체 보기 →</a></section>`;
}
function proposeForm(idea) {
  openForm(`<h2>새 모임 제안하기</h2><div class="sub">보내면 seoulyouthclub@gmail.com으로 전달되고, 사본이 내 메일로 갑니다. 관리자가 메일로 답드립니다. 하는 일 소개는 환영하지만, 모임 중 판매와 가입 권유는 하지 않습니다.</div>
    <div class="fld"><label for="pr-t">모임 이름</label><input id="pr-t" maxlength="80" value="${idea ? esc(idea.t) : ""}" placeholder="예: 연말 와인 테이스팅"></div>
    <div class="grid2"><div class="fld"><label for="pr-d">희망 날짜</label><input id="pr-d" maxlength="30" placeholder="예: 1월 둘째 주 토요일 저녁"></div>
      <div class="fld"><label for="pr-p">장소</label><input id="pr-p" maxlength="60" placeholder="예: 한남"></div></div>
    <div class="fld"><label for="pr-c">정원</label><input id="pr-c" maxlength="10" placeholder="예: 8명"></div>
    <div class="fld"><label for="pr-x">설명</label><textarea id="pr-x" maxlength="1500" placeholder="어떤 모임인지, 회비, 준비물 등"></textarea></div>
    <div class="pf-acts"><span class="msg2"></span><button type="button" class="ghost-btn" data-close>취소</button><button type="submit" class="red-btn">제안 보내기</button></div>`, f => {
    f.addEventListener("submit", e => {
      e.preventDefault();
      const btn = f.querySelector("[type=submit]"); btn.disabled = true; fmsg(f, "보내는 중…");
      act({ op: "propose", idea: idea ? idea.id : "", title: f.querySelector("#pr-t").value, date: f.querySelector("#pr-d").value, place: f.querySelector("#pr-p").value, cap: f.querySelector("#pr-c").value, desc: f.querySelector("#pr-x").value })
        .then(res => {
          f.innerHTML = `<h2>제안을 보냈습니다</h2><div class="sub" style="margin:0">${res.mailed ? "seoulyouthclub@gmail.com으로 전달했고, 사본을 내 메일로 보냈습니다." : "제안은 저장했지만 메일 발송에 실패했습니다. 관리자가 시트에서 확인합니다."}</div><div class="pf-acts"><button type="button" class="red-btn" data-close>닫기</button></div>`;
          f.querySelector("[data-close]").addEventListener("click", () => fdlg.close());
        }).catch(err => { fmsg(f, err.message); btn.disabled = false; });
    });
  });
}

/* ---------- 내 정보 수정 ---------- */
const LOC = window.YCLB_LOC;
function profileForm(focus) {
  const P = MY.profile || {}, O = MY.options || {};
  const dl = (id, arr) => `<datalist id="${id}">${(arr || []).map(x => `<option value="${esc(x)}">`).join("")}</datalist>`;
  const wantOpts = (O.want || []).slice(0, 24), cur = new Set(P.want || []);
  const extra = (P.want || []).filter(x => !wantOpts.includes(x));
  openForm(`<h2>내 정보 수정</h2><div class="sub">저장하면 Index 명부에 바로 반영됩니다. 이름·휴대폰·이메일은 로그인 확인에 쓰여 여기서 바꿀 수 없습니다(관리자에게 요청).</div>
    <div class="grid2"><div class="fld"><label for="pf-org">소속 *</label><input id="pf-org" maxlength="60" value="${esc(P.org)}"></div>
      <div class="fld"><label for="pf-nick">카카오톡 닉네임</label><input id="pf-nick" maxlength="30" value="${esc(P.nick)}"></div></div>
    <div class="grid2"><div class="fld"><label for="pf-dept">부서</label><input id="pf-dept" maxlength="40" value="${esc(P.dept)}"></div>
      <div class="fld"><label for="pf-title">직책</label><input id="pf-title" maxlength="40" value="${esc(P.title)}"></div></div>
    <div class="grid2"><div class="fld"><label for="pf-ind">산업 *</label><input id="pf-ind" list="dl-ind" maxlength="30" value="${esc(P.ind)}">${dl("dl-ind", O.ind)}</div>
      <div class="fld"><label for="pf-job">직무 *</label><input id="pf-job" list="dl-job" maxlength="30" value="${esc(P.job)}">${dl("dl-job", O.job)}</div></div>
    <div class="grid2"><div class="fld"><label for="pf-work">근무지 (구)</label>${LOC.select("pf-work", P.work)}</div>
      <div class="fld"><label for="pf-home">거주지 (구)</label>${LOC.select("pf-home", P.home)}<div class="hint2">My Page '지도 표시'에서 거주지를 고른 경우에만 다른 회원에게 보입니다.</div></div></div>
    ${[P.work, P.home].some(v => v && LOC.guOf(v) && LOC.guOf(v) !== v) ? `<div class="hint2 loc-hint">예전에 적은 지역을 가장 가까운 구로 맞춰 두었습니다. 다르면 바꾼 뒤 저장해 주세요.</div>` : ""}
    <div class="grid2"><div class="fld"><label for="pf-ig">인스타그램 ID</label><input id="pf-ig" maxlength="60" value="${esc(P.ig)}" placeholder="@ 없이"></div>
      <div class="fld"><label for="pf-li">LinkedIn 주소</label><input id="pf-li" maxlength="200" value="${esc(P.li)}" placeholder="https://www.linkedin.com/in/..."></div></div>
    <div class="fld"><label>찾는 연결 (최대 8개)</label><div class="wants">${wantOpts.map(x => `<label><input type="checkbox" value="${esc(x)}"${cur.has(x) ? " checked" : ""}>${esc(x)}</label>`).join("")}</div>
      <input id="pf-want" maxlength="120" value="${esc(extra.join(", "))}" placeholder="목록에 없으면 직접 (쉼표로 구분)"></div>
    <div class="fld"><label for="pf-give">도움 줄 수 있는 영역</label><textarea id="pf-give" maxlength="500">${esc(P.give)}</textarea></div>
    <div class="pf-acts"><span class="msg2"></span><button type="button" class="ghost-btn" data-close>취소</button><button type="submit" class="red-btn">저장</button></div>`, f => {
    const val = id => f.querySelector("#pf-" + id).value.trim();
    /* 프로필 완성도에서 항목을 눌러 열었으면 그 칸으로 바로 간다. */
    const fe = focus && f.querySelector("#pf-" + focus);
    if (fe) setTimeout(() => { fe.scrollIntoView({ block: "center" }); fe.focus(); }, 60);
    f.addEventListener("submit", e => {
      e.preventDefault();
      const want = [...f.querySelectorAll(".wants input:checked")].map(x => x.value)
        .concat(val("want").split(/[,，]/).map(s => s.trim()).filter(Boolean)).filter((x, i, a) => a.indexOf(x) === i);
      const p = { org: val("org"), nick: val("nick"), dept: val("dept"), title: val("title"), ind: val("ind"), job: val("job"), work: val("work"), home: val("home"),
        ig: val("ig").replace(/^@/, ""), li: val("li"), give: val("give"), want };
      if (!p.org || !p.ind || !p.job) { fmsg(f, "소속, 산업, 직무는 꼭 적어 주세요."); return; }
      if (want.length > 8) { fmsg(f, "찾는 연결은 8개까지 고를 수 있습니다."); return; }
      if (p.li && !/linkedin\.com\//i.test(p.li)) { fmsg(f, "LinkedIn은 linkedin.com 주소로 적어 주세요."); return; }
      const btn = f.querySelector("[type=submit]"); btn.disabled = true; fmsg(f, "저장 중…");
      act({ op: "profileSave", profile: p }).then(res => {
        MY = Object.assign({}, MY, { profile: res.profile || MY.profile, card: res.card || MY.card, mine: res.mine || MY.mine });
        if (MY.me && res.card) MY.me = Object.assign({}, MY.me, { org: res.card.org || "" });
        ME = MY.me;
        patchIndexSnap(res.card);   // Index를 열면 고친 카드가 바로 보이게
        fdlg.close(); SHOWN = ""; renderMy(); persist(); myFlash("저장했습니다. Index 명부에 반영되었습니다.");
      }).catch(err => { fmsg(f, err.message); btn.disabled = false; });
    });
  });
}
/* Index가 먼저 그리는 저장본(명부) 안의 내 카드만 새 카드로 바꾼다. 못 바꾸면 저장본을 지워 Index가 새로 받게 한다. */
function patchIndexSnap(card) {
  try {
    const sn = JSON.parse(localStorage.getItem(INDEX_SNAP) || "null"), ms = sn && sn.data && sn.data.members;
    const i = card && ms ? ms.findIndex(m => m.id === card.id) : -1;
    if (i < 0) { store.del(localStorage, INDEX_SNAP); return; }
    ms[i] = card; localStorage.setItem(INDEX_SNAP, JSON.stringify(sn));
  } catch (_) { store.del(localStorage, INDEX_SNAP); }
}
let FLASH = "";
function myFlash(s) { FLASH = s; const el = $("myFlash"); if (el) { el.textContent = s; el.hidden = !s; } }

/* ---------- 화면 ---------- */
/* 프로필 완성도: 명부 검색·필터에 쓰이는 항목만 센다(로그인용 이름·휴대폰·이메일, 나만 보이는 거주지는 빼고). */
function fillItems(P, c) {
  return [["소속", "org", P.org], ["부서 · 직책", "dept", P.dept || P.title], ["산업 · 직무", "ind", P.ind && P.job], ["근무지", "work", P.work],
    ["인스타그램 또는 LinkedIn", "ig", P.ig || P.li], ["찾는 연결", "want", (P.want || []).length], ["도움 줄 수 있는 영역", "give", P.give],
    ["연락 가능 상태", "open", (c.open || []).length]];
}
function fillBox(P, c) {
  const items = fillItems(P, c), miss = items.filter(x => !x[2]), done = items.length - miss.length, pct = Math.round(done / items.length * 100);
  return `<div class="fill"><div class="fill-top"><b>${done}</b> / ${items.length} 항목<span>${pct}%</span></div><div class="fill-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
    ${miss.length ? `<div class="fill-miss">${miss.map(x => `<button type="button" data-fill="${x[1]}">+ ${esc(x[0])}</button>`).join("")}</div>
      <div class="my-fine" data-edit="my.fill.hint">채운 정보는 Index 명부의 검색·필터에 그대로 쓰여, 나를 찾는 회원이 늘어납니다. 항목을 누르면 바로 채울 수 있습니다.</div>`
    : `<div class="my-fine" data-edit="my.fill.done">모두 채웠습니다. 소속이나 직무가 바뀌면 [내 정보 수정]에서 고쳐 주세요.</div>`}</div>`;
}
/* 자주 보지 않는 칸은 접어 둔다. 다시 그려도 펼친 상태를 지킨다. */
const FOLD = new Set();
const fold = (k, head) => `<details class="my-sec my-fold" data-fold="${k}"${FOLD.has(k) ? " open" : ""}><summary class="my-k">${head}</summary>`;
function renderMy() {
  const R = MY || {}, c = R.card || {}, P = R.profile || {}, mine = R.mine || { loc: "work", hasHome: false };
  const own = ownBadges(Object.assign({}, R.badges || {}, { perk: !!R.perk }));
  const legend = BADGES.filter(x => x[0] !== "core" || R.coreOn);   // CORE는 관리자가 켤 때까지 숨긴다
  const tags = R.openTags || [], openSel = new Set(c.open || []);
  const myPosts = BOARD.filter(p => p.a === ME.id), myRe = BOARD.filter(p => p.a !== ME.id && p.re.some(r => r.a === ME.id));
  const myPerks = PERKS.filter(p => p.a === ME.id);
  const way = c.ig ? "인스타 DM" : c.li ? "LinkedIn 메시지" : "";
  const row = (k, v) => `<div><dt>${k}</dt><dd>${v ? esc(v) : `<span class="no">비어 있음</span>`}</dd></div>`;
  const bRow = p => {
    const K = bk(p.kind), n = p.rn != null ? p.rn : p.re.length, cnt = `${K.v} ${n}${p.kind === "OFFER" && p.cap ? "/" + p.cap : ""}`;
    return `<a class="bp bp-link" href="board#post-${encodeURIComponent(p.id)}"><span class="kd ${esc(p.kind)}">${K.l}</span><div><span class="tt">${esc(p.title)}</span><div class="mt">${p.a === ME.id ? "내 글" : `${esc(p.n)}의 글에 ${K.v}`} · ${ago(p.ts)}</div></div><span class="ct">${cnt} →</span></a>`;
  };
  $("app").innerHTML = `
    <div class="my-flash" id="myFlash" role="status"${FLASH ? "" : " hidden"}>${esc(FLASH)}</div>
    ${askBlock()}${nowBlock()}
    <div class="my-grid my-head">
      <section class="my-sec"><div class="my-k" data-edit="my.k.card">명부에 보이는 내 카드</div>${myCard(c, own)}<a class="my-go" href="yclb-index">Index 명부에서 보기 →</a></section>
      <section class="my-sec"><div class="my-k" data-edit="my.k.fill">프로필 완성도</div>${fillBox(P, c)}
        <div class="acts"><button type="button" class="red-btn" id="myEdit">내 정보 수정</button><button type="button" class="ghost-btn" id="myVerify">회원 인증 화면</button></div>
      </section>
    </div>
    ${fold("info", `<span data-edit="my.k.info">내 정보</span><small>${esc([P.org, P.job].filter(Boolean).join(" · "))}</small>`)}
        <dl class="my-dl">${row("이름", P.name)}${row("이메일", P.email)}${row("휴대폰", P.tail ? "···· " + P.tail : "")}
          ${row("소속", P.org)}${row("부서 · 직책", [P.dept, P.title].filter(Boolean).join(" · "))}${row("산업 · 직무", [P.ind, P.job].filter(Boolean).join(" · "))}
          ${row("근무지", P.work)}${row(mine.loc === "home" || mine.loc === "both" ? "거주지 (지도에 구 표시)" : "거주지 (나만 보임)", P.home)}${row("인스타그램", P.ig ? "@" + P.ig : "")}${row("LinkedIn", P.li)}
          ${row("찾는 연결", (P.want || []).join(" · "))}${row("도움 줄 수 있는 영역", P.give)}</dl>
        <div class="my-fine" data-edit="my.info.fine">이름·휴대폰·이메일은 로그인 확인에 쓰여 직접 바꿀 수 없습니다. 바꾸려면 관리자에게 요청해 주세요.</div></details>
    <section class="my-sec"><div class="my-k" data-edit="my.k.set">명부 표시 설정</div><div class="my-set">
      <fieldset class="my-loc" id="myLoc"><legend>지도 표시</legend>
        ${[["work", "근무지 기준 <span class=\"def\">(기본값)</span>"], ["home", "거주지 기준"], ["both", "근무지와 거주지 둘 다"]].map(([v, l]) => {
          const off = v !== "work" && !mine.hasHome;
          return `<label${off ? ' class="off"' : ""}><input type="radio" name="myLoc" value="${v}"${(mine.loc || "work") === v ? " checked" : ""}${off ? " disabled" : ""}> ${l}</label>`;
        }).join("")}
        <button type="button" class="my-loc-ok" id="myLocOk" disabled>확인</button>
        <div class="my-loc-msg" id="myLocMsg" role="status">${mine.hasHome ? "" : "거주지를 적지 않아 근무지 기준으로만 표시됩니다. [내 정보 수정]에서 거주지를 적으면 고를 수 있습니다."}</div></fieldset>
      ${tags.length ? `<fieldset class="my-loc my-open" id="myOpen"><legend>연락 가능 상태</legend>
        <div class="op-sub">켜 둔 항목만 내 카드에 표시됩니다. 언제든 끌 수 있어요.</div>
        <div class="op-chips">${tags.map(t => `<button type="button" data-ot="${esc(t)}" aria-pressed="${openSel.has(t)}">${esc(t)}</button>`).join("")}</div>
        <div class="op-how">${way ? `연락 방법 · <b>${way}</b> (카드에 공개된 채널로만)` : "카드에 공개된 SNS가 없어, 연락은 모임에서 이어집니다."}</div>
        <button type="button" class="my-loc-ok" id="myOpenOk" disabled>확인</button><div class="my-loc-msg" id="myOpenMsg" role="status"></div></fieldset>` : ""}
    </div></section>
    ${attBlock()}
    <section class="my-sec"><div class="my-k" data-edit="my.k.act">내 활동</div><div class="my-grid">
      <div class="bd"><div class="my-sub">BOARD · 내 글과 답변·응답</div>${myPosts.concat(myRe).length ? myPosts.concat(myRe).map(bRow).join("") : `<div class="bd-empty">아직 없습니다. <a href="board">Board</a>에 구인·협업, 소개 요청, 질문을 올려 보세요.</div>`}</div>
      <div><div class="my-sub">MEMBER PERKS · 내가 등록한 혜택</div>${myPerks.length ? myPerks.map(p => `<a class="my-pk" href="perks"><span class="st ${p.st === "공개" ? "ok" : p.st === "반려" ? "no" : "wait"}">${esc(p.st)}</span><b>${esc(p.value)}</b><span>${esc(p.name)}</span></a>`).join("") : `<div class="bd-empty">등록한 혜택이 없습니다. 내 비즈니스의 혜택을 <a href="perks">Perks</a>에 등록해 회원들과 나눠 보세요.</div>`}</div>
    </div></section>
    ${fold("badge", `<span data-edit="my.k.badge">배지</span>`)}
      <div class="badge-legend">${legend.map(x => `<div class="${own.includes(x) ? "have" : "dim"}">${badgeHtml(x)}<span data-edit="legend.${x[0].toLowerCase()}">${esc(x[3])}</span></div>`).join("")}</div>
      <div class="my-fine">흐리게 보이는 배지는 아직 없는 배지입니다. 명부 카드에는 위 순서로 가장 앞선 배지 하나만 크게 표시되고, 나머지는 이름 아래 작은 태그로 붙습니다.</div></details>`;
  document.querySelectorAll("[data-fold]").forEach(d => d.addEventListener("toggle", () => { if (d.open) FOLD.add(d.dataset.fold); else FOLD.delete(d.dataset.fold); }));

  wireAsk(); wireNow();
  $("myVerify").addEventListener("click", openVerify);
  $("myEdit").addEventListener("click", () => profileForm());
  document.querySelectorAll("[data-fill]").forEach(b => b.addEventListener("click", () => {
    const k = b.dataset.fill;
    if (k === "open") { const o = $("myOpen"); if (o) { o.scrollIntoView({ behavior: "smooth", block: "center" }); const f = o.querySelector("button"); if (f) f.focus({ preventScroll: true }); } return; }
    profileForm(k);
  }));
  const am = $("atMore"); if (am) am.addEventListener("click", () => { AT_ALL = !AT_ALL; renderMy(); });
  const am2 = $("atMore2"); if (am2) am2.addEventListener("click", () => { AT_ALL2 = !AT_ALL2; renderMy(); });
  /* 지도 표시: 고르고 [확인]을 눌러야 저장. */
  const locIn = [...document.querySelectorAll("#myLoc input")];
  locIn.forEach(r => r.addEventListener("change", () => { $("myLocOk").disabled = r.value === (mine.loc || "work"); $("myLocMsg").textContent = ""; }));
  $("myLocOk").addEventListener("click", () => {
    const sel = locIn.find(x => x.checked); if (!sel) return;
    locIn.forEach(x => x.disabled = true); $("myLocOk").disabled = true; $("myLocMsg").textContent = "저장 중입니다…";
    act({ op: "pref", loc: sel.value }).then(res => {
      const card = Object.assign({}, MY.card, res.member ? { loc: res.member.loc } : {});
      if (res.member && res.member.home) card.home = res.member.home; else delete card.home;
      MY = Object.assign({}, MY, { mine: res.mine, card }); store.del(localStorage, INDEX_SNAP);
      SHOWN = ""; renderMy(); persist(); $("myLocMsg").textContent = "저장했습니다. 다른 회원에게도 이 기준으로 표시됩니다.";
    }).catch(err => { renderMy(); $("myLocMsg").textContent = err.message; });
  });
  /* 연락 가능 상태 */
  const sel = new Set(openSel), ok = $("myOpenOk");
  document.querySelectorAll("#myOpen [data-ot]").forEach(b => b.addEventListener("click", () => {
    const t = b.dataset.ot; if (sel.has(t)) sel.delete(t); else sel.add(t);
    b.setAttribute("aria-pressed", String(sel.has(t)));
    ok.disabled = sel.size === openSel.size && [...sel].every(x => openSel.has(x)); $("myOpenMsg").textContent = "";
  }));
  if (ok) ok.addEventListener("click", () => {
    ok.disabled = true; $("myOpenMsg").textContent = "저장 중입니다…";
    act({ op: "open", tags: tags.filter(t => sel.has(t)) }).then(res => {
      const card = Object.assign({}, MY.card); if (res.open.length) card.open = res.open; else delete card.open;
      MY = Object.assign({}, MY, { card }); patchIndexSnap(card);
      SHOWN = ""; renderMy(); persist(); $("myOpenMsg").textContent = res.open.length ? "저장했습니다. 내 카드에 표시됩니다." : "모두 껐습니다. 카드에서 빠집니다.";
    }).catch(err => { $("myOpenMsg").textContent = err.message; ok.disabled = false; });
  });
}

/* ================================================================== *
 * 불러오기 · 로그인
 * ================================================================== */
const SNAP_FIELDS = MYLIKE ? ["me", "card", "badges", "coreOn", "perk", "profile", "options", "mine", "host", "hprof", "tk", "att", "ideas", "board", "perks", "openTags"] : ["me", "board", "perks", "hostIds"];
const keyOf = r => JSON.stringify(SNAP_FIELDS.map(k => r[k] == null ? null : r[k]));
let SHOWN = "";
function renderMyLike() { if (PAGE === "host") renderHost(); else renderMy(); }
function render() { view("app"); if (PAGE === "board") renderBoard(); else if (MYLIKE) renderMyLike(); else renderPerks(); }
function apply(res) {
  const k = keyOf(res); if (k === SHOWN) return;
  SHOWN = k;
  ME = res.me || null; BOARD = res.board || []; PERKS = res.perks || []; HOSTIDS = new Set(res.hostIds || []);
  if (MYLIKE) MY = res;
  /* 게시글 링크(#post-...)로 들어오면 그 글을 펼친다. */
  const h = (location.hash || "").replace(/^#post-/, "");
  if (PAGE === "board" && h && BOARD.some(p => p.id === h)) BOPEN.add(h);
  render();
  if (PAGE === "board" && h && BOPEN.has(h)) { const el = $("post-" + h); if (el) el.scrollIntoView({ block: "center" }); }
}
function persist() {
  if (ADMIN || !ME) return;
  const o = MYLIKE ? (() => { const x = {}; SNAP_FIELDS.forEach(k => { x[k] = MY[k] == null ? null : MY[k]; }); x.board = BOARD; x.perks = PERKS; return x; })()
    : { me: ME, board: BOARD, perks: PERKS, hostIds: [...HOSTIDS] };
  try { localStorage.setItem(SNAP_KEY, JSON.stringify(o)); } catch (_) {}
  SHOWN = keyOf(o);
}
function readSnap() {
  const token = store.get(localStorage, TOKEN_KEY), exp = Number(String(token || "").split(".")[1]);
  if (!token || !(exp > Date.now())) { store.del(localStorage, SNAP_KEY); return null; }
  try { const s = JSON.parse(store.get(localStorage, SNAP_KEY) || "null"); return s && s.me ? s : null; } catch (_) { return null; }
}
/* 로그인·'data' 응답(명부 포함)을 이 페이지가 쓰는 모양으로 바꾼다. */
function fromData(res, id, typedName) {
  const d = res.data || {}, m = (d.members || []).find(x => x.id === id) || {};
  const hs = new Set((d.hosts || []).concat(d.pastHosts || []));
  return { me: id ? { id, name: m.name || typedName || "", org: m.org || "" } : null, board: res.board || [], perks: res.perks || [],
    hostIds: (res.perks || []).map(p => p.a).filter(a => hs.has(a)) };
}
function signOut(msg) {
  store.del(localStorage, TOKEN_KEY); ALL_SNAPS.forEach(k => store.del(localStorage, k)); store.del(sessionStorage, ADMIN_KEY);
  ME = null; MY = null; ADMIN = false; SHOWN = ""; $("adminBar").hidden = true; view("gate"); gateMsg(msg || "", false);
}
function load() {
  /* My Page는 회원 본인 화면이라 관리자 모드를 쓰지 않는다. */
  const adminKey = MYLIKE ? null : store.get(sessionStorage, ADMIN_KEY), token = store.get(localStorage, TOKEN_KEY);
  ADMIN = !!adminKey; $("adminBar").hidden = !ADMIN;
  if (!adminKey && !token) {
    view("gate"); call({ op: "warm" }).catch(() => {});
    /* 관리자 모드는 회원 로그인이 아니다. My Page는 회원 본인 화면이라 따로 로그인해야 한다. */
    if (MYLIKE && store.get(sessionStorage, ADMIN_KEY)) gateMsg("관리자 모드는 회원 로그인과 별개입니다. 내 회원 정보로 한 번 로그인하면 모든 페이지가 열립니다.", false);
    return;
  }
  if (HX && HX.viewing()) {   // host?h=회원ID: 그 호스트의 프로필만 받는다
    call({ op: "hostPage", token, id: HX.viewing() }).then(res => {
      if (res.expired) { signOut(res.error || "다시 본인 확인을 해 주세요."); return; }
      if (!res.ok) { view("state", res.error || "불러오지 못했습니다."); return; }
      view("app"); $("app").innerHTML = HX.page(res); document.querySelectorAll(".notice").forEach(n => { n.hidden = true; }); window.dispatchEvent(new Event("yclb-site"));
    }).catch(() => view("state", "불러오지 못했습니다. 잠시 뒤 새로 고쳐 주세요."));
    return;
  }
  if (MYLIKE) { loadMy(token); if (PAGE === "host") loadPreview(); return; }
  const snap = adminKey ? null : readSnap();
  if (snap) apply(snap); else view("state", "불러오는 중입니다…");
  const cred = adminKey ? { adminKey } : { token };
  call(Object.assign({ op: "club" }, cred)).then(res => {
    if (res.ok) { apply(res); persist(); return; }
    if (res.adminFail) { dropAdmin(); load(); return; }
    /* 로그아웃은 토큰이 정말 만료됐을 때만. 그 밖의 실패로 로그인을 지우면 Index까지 같이 튕긴다. */
    if (res.expired) { signOut(res.error || "다시 본인 확인을 해 주세요."); return; }
    /* 서버가 아직 'club'을 모르는 버전이면 Index와 같은 'data'로 받아 쓴다. */
    return call(Object.assign({ op: "data" }, cred)).then(d => {
      if (d.adminFail) { dropAdmin(); load(); return; }
      if (d.expired) { signOut(d.error || "다시 본인 확인을 해 주세요."); return; }
      if (!d.ok) throw new Error(d.error);
      if (!d.board && !d.perks) { if (!snap) view("state", "이 페이지는 서버 업데이트(Apps Script 새 버전 배포) 후에 열립니다. 로그인은 유지됩니다."); return; }
      apply(fromData(d, d.me)); persist();
    });
  }).catch(() => { if (!snap) view("state", "불러오지 못했습니다. 잠시 뒤 새로 고쳐 주세요. 로그인은 유지됩니다."); });
}
function loadMy(token) {
  const snap = readSnap();
  if (snap) apply(snap); else view("state", "불러오는 중입니다…");
  /* 관리자 모드가 켜진 탭이면 관리자 비밀번호도 같이 보낸다: 대표의 HOST 기록(배지 없이)이 함께 온다. */
  const ak = store.get(sessionStorage, ADMIN_KEY);
  call(Object.assign({ op: "my", token }, ak ? { adminKey: ak } : {})).then(res => {
    if (res.ok) { apply(res); persist(); return; }
    if (res.expired) { signOut(res.error || "다시 본인 확인을 해 주세요."); return; }
    if (!snap) view("state", "My Page는 서버 업데이트(Apps Script 새 버전 배포) 후에 열립니다. 로그인은 유지됩니다.");
  }).catch(() => { if (!snap) view("state", "불러오지 못했습니다. 잠시 뒤 새로 고쳐 주세요. 로그인은 유지됩니다."); });
}
function gateMsg(s, err) { const m = $("gateMsg"); m.className = err ? "msg err" : "msg"; m.textContent = s; }
$("gateForm").addEventListener("submit", e => {
  e.preventDefault();
  const name = $("g-name").value.trim(), tail = $("g-tail").value.trim(), email = $("g-email").value.trim();
  if (!name || !/^\d{4}$/.test(tail) || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { gateMsg("이름, 뒷자리 4자리, 이메일을 모두 정확히 입력해 주세요.", true); return; }
  if (!ENDPOINT) { gateMsg("서버 주소를 불러오지 못했습니다. 새로 고쳐 주세요.", true); return; }
  const btn = $("gateBtn"); btn.disabled = true; gateMsg("확인 중입니다…", false);
  call({ op: "login", name, tail, email }).then(res => {
    if (!res.ok) { gateMsg(res.error || "확인하지 못했습니다.", true); return; }
    store.set(localStorage, TOKEN_KEY, res.token);
    /* Index도 바로 열리도록 Index 스냅샷을 같이 둔다. */
    const iso = {}; ["me", "mine", "host", "data", "board", "perks", "perkIds", "openTags"].forEach(k => { iso[k] = res[k] == null ? null : res[k]; });
    try { localStorage.setItem(INDEX_SNAP, JSON.stringify(iso)); } catch (_) {}
    $("g-tail").value = "";
    /* Events에서 '로그인하고 신청하기'로 왔으면 그 페이지로 돌려보낸다. */
    let back = null; try { back = sessionStorage.getItem("yclb-back"); sessionStorage.removeItem("yclb-back"); } catch (_) {}
    if (back && (back === "/" || /^\/[^/]/.test(back))) { location.href = back; return; }
    if (MYLIKE) { load(); return; }
    apply(fromData(res, res.me, name));
    persist();
  }).catch(() => gateMsg("서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.", true))
    .finally(() => { btn.disabled = false; });
});
$("logout").addEventListener("click", () => signOut("로그아웃했습니다."));
$("adminExit").addEventListener("click", () => { store.del(sessionStorage, ADMIN_KEY); ADMIN = false; SHOWN = ""; window.dispatchEvent(new Event("yclb-admin")); load(); });

/* 서버 주소는 다른 페이지와 같은 data/config.json 에서 온다. 로그인해 둔 기기는 지난 화면부터 바로 보여 준다. */
view("state", "불러오는 중입니다…");
if (!(HX && HX.viewing()) && (MYLIKE || !store.get(sessionStorage, ADMIN_KEY))) { const s0 = readSnap(); if (s0) apply(s0); }
fetch("data/config.json?t=" + Date.now()).then(r => r.ok ? r.json() : null).then(c => {
  ENDPOINT = (c && typeof c.signupEndpoint === "string") ? c.signupEndpoint.trim() : "";
  if (!ENDPOINT) { view("state", "서버가 아직 연결되지 않았습니다."); return; }
  load();
}).catch(() => view("state", "설정을 불러오지 못했습니다. 새로 고쳐 주세요."));
})();
