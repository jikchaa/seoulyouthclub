"use strict";
/* ------------------------------------------------------------------ *
 * Board · Member Perks 페이지 (board.html, perks.html).
 * 이 파일에도 회원 데이터는 없다. Index와 같은 로그인(7일 토큰, 이 기기
 * localStorage)을 쓰고, 서버(op:'club')가 확인된 사람에게만 글·혜택을 준다.
 * 관리자 모드는 Index에서 켠 것(sessionStorage)을 그대로 이어받는다.
 * ------------------------------------------------------------------ */
(() => {
const PAGE = document.body.dataset.page;   // "board" | "perks"
const TOKEN_KEY = "yclb-index-token", ADMIN_KEY = "yclb-index-admin";
const SNAP_KEY = "yclb-club-snap", INDEX_SNAP = "yclb-index-snap";
const store = {
  get(s, k) { try { return s.getItem(k); } catch (_) { return null; } },
  set(s, k, v) { try { s.setItem(k, v); } catch (_) {} },
  del(s, k) { try { s.removeItem(k); } catch (_) {} },
};
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const SEAL = '<span class="vb" role="img" aria-label="YCLB Index 인증"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="seal" d="M12.00 0.80 L14.48 2.73 L17.60 2.30 L18.79 5.21 L21.70 6.40 L21.27 9.52 L23.20 12.00 L21.27 14.48 L21.70 17.60 L18.79 18.79 L17.60 21.70 L14.48 21.27 L12.00 23.20 L9.52 21.27 L6.40 21.70 L5.21 18.79 L2.30 17.60 L2.73 14.48 L0.80 12.00 L2.73 9.52 L2.30 6.40 L5.21 5.21 L6.40 2.30 L9.52 2.73Z"/><path class="tick" d="M7.4 12.3 L10.6 15.4 L16.8 8.9"/></svg></span>';
const safeUrl = u => /^https?:\/\//i.test(String(u || "")) ? u : "";

let ENDPOINT = "", ME = null, ADMIN = false, BOARD = [], PERKS = [], HOSTIDS = new Set();

/* ---------- 서버 ---------- */
function call(body) {
  return fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },   // preflight 없이
    body: JSON.stringify(Object.assign({ action: "index" }, body)),
  }).then(r => r.json());
}
const auth = () => ADMIN ? { adminKey: store.get(sessionStorage, ADMIN_KEY) } : { token: store.get(localStorage, TOKEN_KEY) };
function act(body) {
  return call(Object.assign(auth(), body)).then(res => {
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
function bpRow(p) {
  const n = p.re.length, mine = !!ME && p.a === ME.id;
  const cnt = p.kind === "OFFER" ? `신청 ${n}${p.cap ? "/" + p.cap : ""}` : `답변 ${n}`;
  const full = p.kind === "OFFER" && p.cap && n >= p.cap, applied = !!ME && p.re.some(r => r.a === ME.id);
  /* ASK 답변은 회원 모두에게, OFFER 신청자는 글쓴이·운영진·본인에게만 보인다. */
  const seeAll = p.kind === "ASK" || mine || ADMIN;
  const re = p.re.filter(r => seeAll || (ME && r.a === ME.id)).map(r => `<div class="re"><div class="who2"><b>${esc(r.n)}</b>${r.org ? ` · ${esc(r.org)}` : ""} · ${ago(r.ts)}${((ME && r.a === ME.id) || ADMIN) ? `<button type="button" class="del" data-del="${esc(r.id)}">삭제</button>` : ""}</div><p>${esc(r.body)}</p></div>`).join("");
  let form = "";
  if (ME && p.kind === "ASK") form = `<div class="rf"><textarea data-rt="${esc(p.id)}" maxlength="500" rows="2" placeholder="답변 남기기"></textarea><button type="button" class="ghost-btn" data-rs="${esc(p.id)}">답변</button></div>`;
  else if (ME && !mine && !applied && !full) form = `<div class="rf"><textarea data-rt="${esc(p.id)}" maxlength="500" rows="2" placeholder="신청 메시지 (선택)"></textarea><button type="button" class="red-btn" data-rs="${esc(p.id)}">신청하기</button></div>`;
  else if (ME && !mine) form = `<div class="bd-note">${applied ? "신청했습니다. 제안한 회원이 연락드립니다." : "신청이 마감되었습니다."}</div>`;
  return `<div class="bp" id="post-${esc(p.id)}"><span class="kd ${p.kind}">${p.kind}</span>
    <div><button type="button" class="tt" data-open="${esc(p.id)}">${esc(p.title)}</button>
      <div class="mt"><b>${esc(p.n)}</b>${SEAL}${p.org ? ` · ${esc(p.org)}` : ""}${p.tag ? ` · #${esc(p.tag)}` : ""} · ${ago(p.ts)}${(mine || ADMIN) ? `<button type="button" class="del" data-del="${esc(p.id)}">삭제</button>` : ""}</div></div>
    <button type="button" class="ct tt" data-open="${esc(p.id)}">${cnt} →</button>
    <div class="dt"${BOPEN.has(p.id) ? "" : " hidden"}>${p.body ? `<p class="body">${esc(p.body)}</p>` : ""}${re}${form}<div class="bd-msg" data-bm="${esc(p.id)}"></div></div></div>`;
}
function renderBoard() {
  const box = $("app");
  let list = BOARD;
  if (BTAB === "ASK" || BTAB === "OFFER") list = list.filter(p => p.kind === BTAB);
  if (BTAB === "mine") list = list.filter(p => ME && (p.a === ME.id || p.re.some(r => r.a === ME.id)));
  const tabs = [["all", "전체"], ["ASK", "ASK 질문"], ["OFFER", "OFFER 제안"]].concat(ME ? [["mine", "내 글"]] : []);
  box.innerHTML = `<section class="bd"><div class="bd-head"><div><div class="sec-k">BOARD</div><h2>필요한 건 ASK로, 줄 수 있는 건 OFFER로</h2><div class="sub">1:1 요청 대신 회원 모두가 보는 게시판입니다. 받는 사람이 원할 때만 답합니다.</div></div>
    <div class="acts">${ME ? `<button type="button" class="red-btn" id="bdWrite">글쓰기</button>` : ""}</div></div>
    <div class="bd-tabs">${tabs.map(([k, l]) => `<button type="button" data-bt="${k}" aria-pressed="${BTAB === k}">${l}</button>`).join("")}</div>
    ${list.length ? list.map(bpRow).join("") : `<div class="bd-empty">${BOARD.length ? "해당하는 글이 없습니다." : "아직 글이 없습니다. 첫 ASK나 OFFER를 올려 보세요."}</div>`}
    <div class="pk-note">ASK 답변은 회원 모두에게, OFFER 신청자는 글쓴이와 운영진에게만 보입니다. 최근 120일 글이 보입니다. 연락처는 적지 말아 주세요.</div></section>`;
  const w = $("bdWrite"); if (w) w.addEventListener("click", writePost);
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
  box.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => {
    if (!confirm("삭제할까요?")) return;
    act({ op: "boardDel", id: b.dataset.del }).then(res => { BOARD = res.board; renderBoard(); persist(); }).catch(err => alert(err.message));
  }));
}
function writePost() {
  let kind = "ASK";
  openForm(`<h2>BOARD 글쓰기</h2><div class="sub">회원 모두가 봅니다. 연락처는 적지 말고, 답변·신청으로 이어가 주세요.</div>
    <div class="seg" role="group"><button type="button" data-k="ASK" aria-pressed="true">ASK 질문</button><button type="button" data-k="OFFER" aria-pressed="false">OFFER 제안</button></div>
    <div class="fld"><label for="bp-t">제목</label><input id="bp-t" maxlength="80" placeholder="예: 성수 근처 30명 규모 행사 공간 추천 부탁드려요"></div>
    <div class="fld"><label for="bp-b">내용</label><textarea id="bp-b" maxlength="1000"></textarea></div>
    <div class="grid2"><div class="fld"><label for="bp-g">태그</label><input id="bp-g" maxlength="20" placeholder="예: 공간, 법률, 투자"></div>
      <div class="fld" id="bp-capw" hidden><label for="bp-c">신청 정원 (비우면 제한 없음)</label><input id="bp-c" inputmode="numeric" maxlength="2"></div></div>
    <div class="pf-acts"><span class="msg2"></span><button type="button" class="ghost-btn" data-close>취소</button><button type="submit" class="red-btn">올리기</button></div>`, f => {
    f.querySelectorAll("[data-k]").forEach(b => b.addEventListener("click", () => {
      kind = b.dataset.k; f.querySelectorAll("[data-k]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      f.querySelector("#bp-capw").hidden = kind !== "OFFER";
    }));
    f.addEventListener("submit", e => {
      e.preventDefault();
      const btn = f.querySelector("[type=submit]"); btn.disabled = true; fmsg(f, "올리는 중…");
      act({ op: "post", kind, title: f.querySelector("#bp-t").value, body: f.querySelector("#bp-b").value, tag: f.querySelector("#bp-g").value, cap: f.querySelector("#bp-c").value })
        .then(res => { BOARD = res.board; BTAB = "all"; fdlg.close(); renderBoard(); persist(); })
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
  return `<article class="pk">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}
    ${(own || ADMIN) ? `<span class="st ${st}">${esc(p.st)}</span>` : ""}
    <div class="v">${esc(p.value)}</div><div class="n">${esc(p.name)}</div><div class="d">${esc(p.desc)}</div>
    ${p.how ? `<div class="how"><b>사용 방법</b> ${esc(p.how)}</div>` : ""}${p.until ? `<div class="how"><b>기간</b> ${esc(p.until)}</div>` : ""}
    ${link ? `<a class="lk" href="${esc(link)}" target="_blank" rel="noopener noreferrer">자세히 보기 ↗</a>` : ""}
    ${p.note && (own || ADMIN) ? `<div class="note">검수 메모: ${esc(p.note)}</div>` : ""}
    <div class="ft">제공 · ${esc(p.pn || "")}${HOSTIDS.has(p.a) ? " HOST" : ""}${p.area ? ` · ${esc(p.area)}` : ""}</div>
    ${(own || ADMIN) ? `<div class="ops">${ADMIN && p.st !== "공개" ? `<button type="button" class="red-btn" data-pk-ok="${esc(p.id)}">공개</button>` : ""}<button type="button" class="ghost-btn" data-pk-edit="${esc(p.id)}">수정</button><button type="button" class="ghost-btn" data-pk-del="${esc(p.id)}">삭제</button></div>` : ""}
  </article>`;
}
function renderPerks() {
  const pane = $("app");
  const pub = PERKS.filter(p => p.st === "공개");
  const mine = ME ? PERKS.filter(p => p.a === ME.id && p.st !== "공개") : [];
  const queue = ADMIN ? PERKS.filter(p => p.st !== "공개") : [];
  pane.innerHTML = `<div class="pk-head"><div><div class="sec-k">MEMBER PERKS</div><h2>회원의 비즈니스가 서로의 혜택이 된다</h2><div class="sub">혜택을 쓸 때는 [회원 인증 화면]을 열어 매장에 보여 주세요.</div></div>
      <div class="acts">${ME ? `<button type="button" class="ghost-btn" id="pkVerify">회원 인증 화면</button>` : ""}<button type="button" class="red-btn" id="pkNew">${ADMIN ? "혜택 직접 등록" : "혜택 등록하기"}</button></div></div>
    ${queue.length ? `<div class="pk-sec">검수할 혜택</div><div class="pk-grid">${queue.map(pkCard).join("")}</div><div class="pk-sec">공개 중</div>` : ""}
    ${mine.length ? `<div class="pk-sec">내가 등록한 혜택 · 검수 중</div><div class="pk-grid">${mine.map(pkCard).join("")}</div><div class="pk-sec">공개 중</div>` : ""}
    <div class="pk-grid">${pub.length ? pub.map(pkCard).join("") : `<div class="pk-empty">아직 공개된 혜택이 없습니다. 내 비즈니스의 혜택을 등록해 보세요. 운영진 검수 후 공개됩니다.</div>`}</div>
    <div class="pk-note">혜택은 회원이 등록하고 운영진 검수 후 공개됩니다. 혜택을 제공하는 회원의 Index 카드에는 PERK 표시가 붙습니다.</div>`;
  const v = $("pkVerify"); if (v) v.addEventListener("click", openVerify);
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
  openForm(`<h2>${p ? "혜택 수정" : "혜택 등록하기"}</h2><div class="sub">${ADMIN ? "운영진 수정은 바로 반영됩니다." : "저장하면 운영진 검수 후 공개됩니다. 공개된 혜택을 고치면 다시 검수를 거칩니다."}</div>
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
    <div class="pf-acts"><span class="msg2"></span><button type="button" class="ghost-btn" data-close>취소</button><button type="submit" class="red-btn">${ADMIN ? "저장" : "검수 요청"}</button></div>`, f => {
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
vdlg.addEventListener("close", () => clearInterval(vTimer));

/* ================================================================== *
 * 불러오기 · 로그인
 * ================================================================== */
const SNAP_FIELDS = ["me", "board", "perks", "hostIds"];
const keyOf = r => JSON.stringify(SNAP_FIELDS.map(k => r[k] == null ? null : r[k]));
let SHOWN = "";
function render() { view("app"); if (PAGE === "board") renderBoard(); else renderPerks(); }
function apply(res) {
  const k = keyOf(res); if (k === SHOWN) return;
  SHOWN = k;
  ME = res.me || null; BOARD = res.board || []; PERKS = res.perks || []; HOSTIDS = new Set(res.hostIds || []);
  /* 게시글 링크(#post-...)로 들어오면 그 글을 펼친다. */
  const h = (location.hash || "").replace(/^#post-/, "");
  if (PAGE === "board" && h && BOARD.some(p => p.id === h)) BOPEN.add(h);
  render();
  if (PAGE === "board" && h && BOPEN.has(h)) { const el = $("post-" + h); if (el) el.scrollIntoView({ block: "center" }); }
}
function persist() {
  if (ADMIN || !ME) return;
  const o = { me: ME, board: BOARD, perks: PERKS, hostIds: [...HOSTIDS] };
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
  store.del(localStorage, TOKEN_KEY); store.del(localStorage, SNAP_KEY); store.del(localStorage, INDEX_SNAP); store.del(sessionStorage, ADMIN_KEY);
  ME = null; ADMIN = false; SHOWN = ""; $("adminBar").hidden = true; view("gate"); gateMsg(msg || "", false);
}
function load() {
  const adminKey = store.get(sessionStorage, ADMIN_KEY), token = store.get(localStorage, TOKEN_KEY);
  ADMIN = !!adminKey; $("adminBar").hidden = !ADMIN;
  if (!adminKey && !token) { view("gate"); call({ op: "warm" }).catch(() => {}); return; }
  const snap = adminKey ? null : readSnap();
  if (snap) apply(snap); else view("state", "불러오는 중입니다…");
  const cred = adminKey ? { adminKey } : { token };
  call(Object.assign({ op: "club" }, cred)).then(res => {
    if (res.ok) { apply(res); persist(); return; }
    /* 로그아웃은 토큰이 정말 만료됐을 때만. 그 밖의 실패로 로그인을 지우면 Index까지 같이 튕긴다. */
    if (res.expired) { signOut(res.error || "다시 본인 확인을 해 주세요."); return; }
    /* 서버가 아직 'club'을 모르는 버전이면 Index와 같은 'data'로 받아 쓴다. */
    return call(Object.assign({ op: "data" }, cred)).then(d => {
      if (d.expired) { signOut(d.error || "다시 본인 확인을 해 주세요."); return; }
      if (!d.ok) throw new Error(d.error);
      if (!d.board && !d.perks) { if (!snap) view("state", "이 페이지는 서버 업데이트(Apps Script 새 버전 배포) 후에 열립니다. 로그인은 유지됩니다."); return; }
      apply(fromData(d, d.me)); persist();
    });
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
    apply(fromData(res, res.me, name));
    persist();
  }).catch(() => gateMsg("서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.", true))
    .finally(() => { btn.disabled = false; });
});
$("logout").addEventListener("click", () => signOut("로그아웃했습니다."));
$("adminExit").addEventListener("click", () => { store.del(sessionStorage, ADMIN_KEY); ADMIN = false; SHOWN = ""; load(); });

/* 서버 주소는 다른 페이지와 같은 data/config.json 에서 온다. 로그인해 둔 기기는 지난 화면부터 바로 보여 준다. */
view("state", "불러오는 중입니다…");
if (!store.get(sessionStorage, ADMIN_KEY)) { const s0 = readSnap(); if (s0) apply(s0); }
fetch("data/config.json?t=" + Date.now()).then(r => r.ok ? r.json() : null).then(c => {
  ENDPOINT = (c && typeof c.signupEndpoint === "string") ? c.signupEndpoint.trim() : "";
  if (!ENDPOINT) { view("state", "서버가 아직 연결되지 않았습니다."); return; }
  load();
}).catch(() => view("state", "설정을 불러오지 못했습니다. 새로 고쳐 주세요."));
})();
