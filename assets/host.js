"use strict";
/* ------------------------------------------------------------------ *
 * Host 페이지에만 있는 것: 호스트 프로필(host?h=회원ID), 내 프로필 편집, 모임 뒤 이미지.
 * club.js 가 먼저 그리는 화면에서도 쓰므로 host.html 은 이 파일을 club.js 보다 먼저 부른다.
 * C = club.js 가 넘겨주는 도구 { $, esc, act, openForm, fmsg, seal, my, eventOf, today, redraw, propose }
 * ------------------------------------------------------------------ */
window.YCLB_HOST = C => {
  const { $, esc, act, openForm, fmsg } = C;
  const safe = u => /^https?:\/\//i.test(u || "") ? u : "";
  const dot = d => d.replace(/-/g, ".");

  /* ---------- 다른 회원이 보는 호스트 프로필 ---------- */
  const viewing = () => new URLSearchParams(location.search).get("h") || "";
  function page(res) {
    const p = res.p, t = C.today(), up = res.list.filter(r => r.d > t).reverse(), past = res.list.filter(r => r.d <= t);
    const links = [p.ig && `<a class="sns" target="_blank" rel="noopener noreferrer" href="https://instagram.com/${encodeURIComponent(p.ig)}">Instagram</a>`, safe(p.li) && `<a class="sns" target="_blank" rel="noopener noreferrer" href="${esc(p.li)}">LinkedIn</a>`,
      safe(p.url) && `<a class="sns" target="_blank" rel="noopener noreferrer" href="${esc(p.url)}">하는 일</a>`].filter(Boolean).join("");
    const rows = L => L.map(r => `<div class="hr"><div class="d">${r.d.slice(5).replace("-", ".")}<small>${r.d.slice(0, 4)}</small></div><div class="t">${esc(r.t)}</div></div>`).join("");
    return `${res.own && !res.on ? `<div class="pv-bar"><b>미리보기</b><span>아직 공개하지 않아 나에게만 보입니다.</span></div>` : ""}
      <section class="my-sec hp-page"><h2>${esc(p.name)}${C.seal}</h2><div class="hp-org">${esc([p.org, p.title].filter(Boolean).join(" · "))}</div>
        ${p.line ? `<p class="hp-line">${esc(p.line)}</p>` : ""}${links ? `<div class="hp-links">${links}</div>` : ""}
        ${res.own ? `<a class="ghost-btn" href="host#profile">내 프로필 고치기</a>` : `<a class="red-btn" href="yclb-index#m-${encodeURIComponent(p.id)}">Index에서 요청하기</a>`}</section>
      ${up.length ? `<section class="my-sec"><div class="my-k">예정된 모임</div>${rows(up)}<a class="my-go" href="./">Events에서 보기 →</a></section>` : ""}
      <section class="my-sec"><div class="my-k">유스클럽에서 연 모임 ${res.n}회</div>${rows(past)}</section>`;
  }

  /* ---------- 내 프로필 · 모임을 열면 남는 것 ---------- */
  function mine() {
    const M = C.my(), P = M.hprof || {}, has = M.host && M.host.list && M.host.list.length;
    if (!has) return `<section class="my-sec"><div class="my-k" data-edit="host.k.get">모임을 열면 남는 것</div><ul class="hp-get"><li><b>호스트 프로필</b>모임을 고르는 회원에게 나의 소개와 지난 모임이 보입니다.</li><li><b>공유용 이미지</b>모임이 끝나면 Instagram과 LinkedIn에 올릴 이미지를 만들 수 있습니다.</li><li><b>우선 초대 기회</b>우수 호스트로 선정되면 자리가 한정된 모임에 먼저 초대받을 수 있습니다.</li></ul></section>`;
    return `<section class="my-sec" id="hostProf"><div class="my-k" data-edit="host.k.prof">나의 호스트 프로필</div><div class="ask"><div><b>${P.on ? esc(P.line) : "아직 공개하지 않았습니다"}</b>
        <small>${P.on ? "Events에서 내 이름을 누르면 회원에게 보입니다." : "켜면 모임을 고르는 회원에게 나의 소개와 지난 모임이 보입니다."}</small></div>
        <span>${P.on ? `<a class="ghost-btn" href="host?h=${encodeURIComponent(M.me.id)}">보기</a>` : ""}<button type="button" class="${P.on ? "ghost-btn" : "red-btn"}" id="hpEdit">${P.on ? "고치기" : "프로필 만들기"}</button></span></div></section>`;
  }
  function edit() {
    const P = C.my().hprof || {};
    openForm(`<h2>나의 호스트 프로필</h2><div class="sub">이름·소속·SNS는 Index 카드의 정보를 그대로 씁니다.</div>
      <div class="fld"><label for="hf-l">소개 한 줄</label><input id="hf-l" maxlength="60" value="${esc(P.line)}" placeholder="예: 스페인 와인을 수입합니다. 처음인 분도 편한 자리를 만듭니다"></div>
      <div class="fld"><label for="hf-u">하는 일 링크 (선택)</label><input id="hf-u" maxlength="200" inputmode="url" value="${esc(P.url)}" placeholder="회사나 작업을 볼 수 있는 주소"></div>
      <label class="hf-on"><input type="checkbox" id="hf-on"${P.on || !P.line ? " checked" : ""}> <span><b>로그인한 회원에게 공개</b><small>소개와 링크, 내가 연 모임의 이름과 날짜가 보입니다. 참석자와 참석 인원은 보이지 않습니다. 언제든 끌 수 있습니다.</small></span></label>
      <div class="pf-acts"><span class="msg2"></span><button type="button" class="ghost-btn" data-close>취소</button><button type="submit" class="red-btn">저장</button></div>`, f => f.addEventListener("submit", e => {
      e.preventDefault(); const b = f.querySelector("[type=submit]"); b.disabled = true; fmsg(f, "저장 중…");
      act({ op: "hostSave", line: $("hf-l").value, url: $("hf-u").value, on: $("hf-on").checked }).then(res => { C.dlg.close(); C.my().hprof = res.hprof; C.redraw(); }).catch(err => { fmsg(f, err.message); b.disabled = false; });
    }));
  }

  /* ---------- 모임 뒤 이미지 (1080×1350) ----------
     이 기기에서 그린다(서버로 보내지 않는다). 참석자 이름·인원은 넣지 않는다. */
  function draw(cv, o) {
    const W = 1080, H = 1350, x = cv.getContext("2d"), P = 96, F = "'Pretendard Variable', Pretendard, sans-serif";
    cv.width = W; cv.height = H;
    const g = x.createLinearGradient(0, 0, W * .5, H); g.addColorStop(0, "#7d1a1c"); g.addColorStop(1, "#350a0b"); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const text = (s, y, size, w, a) => { x.font = `${w} ${size}px ${F}`; x.fillStyle = `rgba(255,255,255,${a})`; x.fillText(s, P, y); };
    /* 낱말 단위로 줄을 바꾸고, 한 낱말이 너무 길면 글자 단위로 자른다. */
    const wrap = (s, size, w, max) => {
      x.font = `${w} ${size}px ${F}`; const out = []; let cur = "";
      const fit = t => x.measureText(t).width <= W - P * 2;
      s.split(/\s+/).forEach(k => { const t = cur ? cur + " " + k : k; if (fit(t)) { cur = t; return; } if (cur) out.push(cur); cur = ""; [...k].forEach(c => { if (fit(cur + c)) cur += c; else { out.push(cur); cur = c; } }); });
      if (cur) out.push(cur);
      if (out.length > max) { out.length = max; out[max - 1] = out[max - 1].slice(0, -1) + "…"; }
      return out;
    };
    try { x.letterSpacing = "5px"; } catch (_) {}
    text("SEOUL YOUTH CLUB", 150, 34, 700, 1); try { x.letterSpacing = "0px"; } catch (_) {}
    const T = wrap(o.title, 58, 700, 3), ind = o.ind && o.ind.length ? wrap(o.ind.join(" · "), 38, 500, 2) : [];
    let y = H - 110 - (ind.length ? ind.length * 56 + 130 : 0);
    const by = y; text([dot(o.d), o.place].filter(Boolean).join("  "), by, 38, 500, .82);
    y = by - 76; T.slice().reverse().forEach(l => { text(l, y, 58, 700, 1); y -= 76; });
    text(o.name, y - 30, 108, 800, 1); text("Hosted by", y - 160, 38, 500, .82);
    if (ind.length) { x.fillStyle = "rgba(255,255,255,.3)"; x.fillRect(P, by + 50, W - P * 2, 2); ind.forEach((l, i) => text(l, by + 118 + i * 56, 38, 600, 1)); text("여러 분야의 회원이 함께했습니다", by + 118 + ind.length * 56, 38, 500, .82); }
  }
  const shortPlace = p => String(p || "").replace(/\s*[(（].*$/, "").slice(0, 22);
  function image(r) {
    const M = C.my(), e = C.eventOf(r), o = { name: M.me.name, title: r.t, d: r.d, place: shortPlace(e && e.place), ind: r.ind };
    openForm(`<h2>공유용 이미지</h2><div class="sub">Instagram과 LinkedIn에 올릴 수 있습니다. 참석자 이름은 넣지 않습니다.</div><canvas id="hi-c" class="hi-c" role="img" aria-label="공유용 이미지 미리보기"></canvas>
      <div class="fld"><label for="hi-t">모임 이름</label><input id="hi-t" maxlength="60" value="${esc(o.title)}"></div><div class="fld"><label for="hi-p">장소 (비워도 됩니다)</label><input id="hi-p" maxlength="22" value="${esc(o.place)}"></div>
      <div class="pf-acts"><span class="msg2"></span><button type="button" class="ghost-btn" data-close>닫기</button><button type="submit" class="red-btn">이미지 저장</button></div>`, f => {
      const cv = $("hi-c"), go = () => { o.title = $("hi-t").value.trim() || r.t; o.place = $("hi-p").value.trim(); const s = "SEOUL YOUTH CLUB Hosted by 여러 분야의 회원이 함께했습니다" + o.name + o.title + o.place + (o.ind || []).join("") + "0123456789.·…";
        draw(cv, o); Promise.all([500, 600, 700, 800].map(w => document.fonts.load(`${w} 40px 'Pretendard Variable'`, s))).then(() => draw(cv, o), () => {}); };
      go(); $("hi-t").addEventListener("input", go); $("hi-p").addEventListener("input", go);
      f.addEventListener("submit", ev => { ev.preventDefault(); cv.toBlob(b => {
        const name = `youthclub-host-${r.d}.png`, file = new File([b], name, { type: "image/png" });
        /* 휴대폰은 공유 창(사진에 저장·Instagram)을, PC는 내려받기를 쓴다. */
        if (matchMedia("(pointer: coarse)").matches && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(() => {}); return; }
        const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); fmsg(f, "저장했습니다.");
      }, "image/png"); });
    });
  }
  /* ---------- 유스미식회 참여 우선권 ---------- 계산은 서버(tkCalc_). T 가 없으면(대표·계산 전) 그리지 않는다. */
  const TK = { soon: "발급 예정", ok: "사용 가능", hold: "사용 예정", used: "사용 완료", lost: "소멸", exp: "기간 만료" };
  function ticket(T) {
    if (!T) return "";
    const L = T.list || [], due = t => (t.o ? "" : dot(t.i) + " 발급 · ") + dot(t.e) + "까지";
    const sub = t => t.s === "soon" ? dot(t.i) + " 발급" : t.ut ? `${dot(t.ud)} ${t.ut}에 사용` : due(t);
    const row = t => `<div class="row${t.s === "ok" || t.s === "hold" ? "" : " off"}"><div>${esc(t.t)}<small>${esc(t.s === "lost" ? `${dot(t.ud)} ${t.ut} · 7일 안 취소 또는 불참` : sub(t))}</small></div><em>${TK[t.s] || ""}</em></div>`;
    return `<div class="tk${T.n ? "" : " tk0"}" aria-label="유스미식회 참여 우선권"><div class="tkw">${T.n > 1 ? '<div class="back"></div>' : ""}<div class="tkc"><div class="l"><i>SEOUL YOUTH CLUB</i><b>유스미식회 참여 우선권</b>
        <p>${T.n ? "다른 유스미식회에 참여할 때 자동으로 사용됩니다" : "지금 유스미식회를 호스팅하고 참여 우선권을 확보해보세요"}</p></div><div class="r"><b>${T.n}장</b><span>보유</span></div></div></div>
      <p class="tkn">${T.hold ? `${T.n}장 중 ${T.hold}장은 신청한 모임에 사용 예정입니다. ` : ""}유스미식회를 호스팅한 다음 날 발급되며, 발급일로부터 6개월 동안 유효합니다.</p>
      ${L.length ? `<details class="tkd"><summary>내역 보기<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 4.5l5 5 5-5"/></svg></summary>${L.map(row).join("")}</details>` : ""}</div>`;
  }
  /* 화면을 그린 뒤: 버튼 연결, 메일·다른 화면에서 온 주소(#img-날짜 · #profile) 처리 */
  function wire() {
    const L = (C.my().host && C.my().host.list) || [], b = $("hpEdit"); if (b) b.addEventListener("click", edit);
    document.querySelectorAll("[data-img]").forEach(x => x.addEventListener("click", () => { const r = L.find(y => y.d + "|" + y.t === x.dataset.img); if (r) image(r); }));
    const h = location.hash, r = /^#img-/.test(h) && L.find(x => x.d === h.slice(5));
    if (r || (h === "#profile" && b)) { history.replaceState(null, "", location.pathname + location.search); if (r) image(r); else edit(); }
  }
  return { viewing, page, mine, ticket, wire };
};
