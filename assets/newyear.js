/* ------------------------------------------------------------------ *
 * 신년 인사. newyear.html(글 남기기·목록)과 관리자 확인 화면(admin.html, 알림 메일의 respond?y=…)이 같이 쓴다.
 * 서버: Apps Script op 'wish…' (apps-script/Code.gs 맨 아래 블록).
 * ------------------------------------------------------------------ */
(() => {
"use strict";
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const day = ts => { const d = new Date(ts); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`; };
const job = w => [w.o, w.j].filter(Boolean).join(" · ");

/* ---------- 관리자 확인 화면. call: 서버 호출, c: [주 버튼, 보조 버튼] 클래스 ---------- */
window.YCLB_NY = { review(box, call, c) {
  const item = (w, btns) => `<div class="nr" data-id="${esc(w.id)}" style="padding:1rem 0;border-bottom:1px solid var(--line)"><b>${esc(w.n)}</b>${w.m ? " · 회원" : ""}<div style="font-size:.82rem;color:var(--text-2)">${esc(job(w) || "소속·하는 일 안 적음")} · ${day(w.ts)}</div>
    <p style="margin:.6rem 0 .8rem;white-space:pre-wrap;line-height:1.65">${esc(w.t)}</p><div style="display:flex;gap:.5rem">${btns.map(([a, t, k]) => `<button type="button" class="${c[k]}" data-act="${a}" style="min-width:6rem">${t}</button>`).join("")}</div></div>`;
  const fold = (t, l, btns) => l.length ? `<details style="margin-top:1rem"><summary style="cursor:pointer">${t} ${l.length}건</summary>${l.map(w => item(w, btns)).join("")}</details>` : "";
  const draw = (v, note) => {
    box.innerHTML = `<div role="status" class="nr-m" style="font-size:.84rem;color:var(--text-2)">${esc(note || (v.wait.length ? `확인할 글 ${v.wait.length}건` : "확인할 글이 없습니다."))}</div>
      ${v.wait.map(w => item(w, [["ok", "승인", 0], ["no", "거절", 1]])).join("")}${fold("올라간 글", v.on, [["no", "내리기", 1]])}${fold("거절·내린 글", v.off, [["ok", "올리기", 1]])}`;
    const m = box.querySelector(".nr-m"), all = box.querySelectorAll("[data-act]");
    all.forEach(b => b.addEventListener("click", () => {
      all.forEach(x => { x.disabled = true; }); m.textContent = "저장 중…";
      const name = b.closest(".nr").querySelector("b").textContent;
      call({ op: "wishSet", id: b.closest(".nr").dataset.id, act: b.dataset.act }).then(r => { if (!r || !r.ok) throw new Error((r && r.error) || "저장하지 못했습니다.");
        draw(r.rev, `${name} 님의 글을 ${b.dataset.act === "ok" ? "올렸습니다" : "내렸습니다"}.${r.rev.wait.length ? ` 확인할 글 ${r.rev.wait.length}건` : ""}`); })
        .catch(e => { all.forEach(x => { x.disabled = false; }); m.textContent = e.message || "연결이 끊겼습니다. 다시 눌러 주세요."; });
    }));
  };
  return call({ op: "wishRev" }).then(r => { if (!r || !r.ok) throw new Error((r && r.error) || "불러오지 못했습니다."); draw(r.rev); });
} };

/* ---------- 신년 인사 페이지 ---------- */
if (!$("nyForm")) return;
const KEY = "yclb-ny", get = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
const token = get("yclb-index-token") || undefined;   // Index 에 로그인한 회원이면 이름·소속·하는 일을 채운다
const EP = fetch("data/config.json").then(r => r.json()).then(c => c.signupEndpoint);
EP.catch(() => {});
const call = b => EP.then(u => fetch(u, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(Object.assign({ action: "index", token }, b)) })).then(r => r.json());
let L = null, show = 30;
try { L = JSON.parse(get(KEY)); } catch (_) {}

function draw() {
  $("nyList").innerHTML = !L.length ? '<p class="state">첫 번째 새해 인사를 남겨 주세요.</p>' : L.slice(0, show).map(w => `<article class="ny-item"><blockquote>${esc(w.t)}</blockquote><div class="ny-by"><b>${esc(w.n)}</b>${job(w) ? `<span>${esc(job(w))}</span>` : ""}<time>${day(w.ts)}</time></div></article>`).join("") + (L.length > show ? '<button type="button" class="btn ny-more" id="nyMore">더 보기</button>' : "");
  if ($("nyMore")) $("nyMore").addEventListener("click", () => { show += 30; draw(); });
}
if (L) draw();
call({ op: "wishList" }).then(r => { if (!r.ok) throw 0; L = r.wishes; try { localStorage.setItem(KEY, JSON.stringify(L)); } catch (_) {} draw(); if (r.me && $("nyMe")) me(r.me); })
  .catch(() => { if (!L) $("nyList").innerHTML = '<p class="state">인사를 불러오지 못했습니다. 잠시 뒤 새로 고쳐 주세요.</p>'; });
function me(m) {
  $("nyMe").innerHTML = `<b>${esc(m.n)}</b> 님으로 남깁니다.`; $("nyName").hidden = true; $("ny-n").value = m.n;
  if (!$("ny-o").value) $("ny-o").value = m.o; if (!$("ny-j").value) $("ny-j").value = m.j;
}
$("ny-t").addEventListener("input", () => { $("nyCnt").textContent = `${$("ny-t").value.length} / 300`; });
$("nyForm").addEventListener("submit", e => {
  e.preventDefault();
  const v = id => $(id).value.trim(), err = (t, id) => { $("nyMsg").textContent = t; if (id) $(id).focus(); };
  if (v("ny-n").length < 2) return err("이름을 두 글자 이상 적어 주세요.", "ny-n");
  if (v("ny-t").length < 2) return err("메시지를 적어 주세요.", "ny-t");
  const b = $("nySend"); b.disabled = true; b.textContent = "보내는 중…"; err("");
  call({ op: "wishAdd", n: v("ny-n"), o: v("ny-o"), j: v("ny-j"), t: v("ny-t"), web: v("ny-w") }).then(r => {
    if (!r.ok) throw new Error(r.error);
    $("nyWrite").innerHTML = `<div class="ny-done" role="status" tabindex="-1"><h2>새해 인사를 남겨 주셔서 감사합니다</h2><p>페이지에 보이기까지 시간이 조금 걸릴 수 있습니다. 기다리시는 동안 유스클럽을 둘러보세요.</p><div class="go"><a href="./">다가오는 모임 보기 →</a><a href="about">유스클럽 소개 →</a></div></div>`;
    $("nyWrite").firstChild.focus();
  }).catch(x => { b.disabled = false; b.textContent = "인사 남기기"; err(x instanceof TypeError || !x.message ? "연결이 끊겼습니다. 다시 눌러 주세요." : x.message); });
});
})();
