/* ------------------------------------------------------------------ *
 * 모든 페이지 공통 뼈대: 상단 메뉴 · 하단 줄.  메뉴를 고칠 때는 이 파일 한 곳만 고친다.
 *
 * 쓰는 법(각 페이지):
 *   <nav class="topbar" aria-label="메인 메뉴"></nav><script src="assets/shell.js?v=…"></script>
 *   <footer class="foot"></footer><script src="assets/shell.js?v=…"></script>
 *   하단 줄 오른쪽에는 About이 들어간다. 관리자 페이지(admin) 링크는 관리자로 로그인한 동안만 보인다(주소는 관리자만 안다).
 *   화면 아래 고정 띠(.dock, SEOUL YOUTH CLUB)도 하단 줄과 함께 여기서 붙는다. 모양은 assets/site.css.
 *
 * 바로 앞 요소를 그 자리에서 채우는 작은 스크립트라 화면이 그려지기 전에 메뉴가 들어간다(깜빡임 없음).
 * 꺼 둔 페이지는 마지막으로 받은 사이트 설정(localStorage)으로 미리 숨기고, 최신 설정은 site.js가 다시 맞춘다.
 * ------------------------------------------------------------------ */
(function () {
  "use strict";
  var me = document.currentScript, el = me && me.previousElementSibling;
  if (!el) return;

  /* [사이트 설정 키, 주소, 이름] — 메뉴 순서 */
  var NAV = [["newyear", "newyear", "신년 인사"], ["events", "./", "Events"], ["index", "yclb-index", "Index"], ["board", "board", "Board"], ["perks", "perks", "Perks"], ["host", "host", "Host"], ["my", "my", "My Page"]];
  var seg = location.pathname.replace(/\/+$/, "").split("/").pop().replace(/\.html$/, "");
  var here = seg === "" || seg === "index" ? "events" : seg === "yclb-index" ? "index" : seg;

  function get(s, k) { try { return s.getItem(k); } catch (_) { return null; } }
  var pages = {};
  try { pages = (JSON.parse(get(localStorage, "yclb-site") || "null") || {}).pages || {}; } catch (_) {}
  var admin = !!get(sessionStorage, "yclb-index-admin");
  var cur = function (p) { return p === here ? ' class="on" aria-current="page"' : ""; };

  if (el.tagName === "NAV") {
    el.innerHTML = '<a class="brand" href="./"><img class="sq" src="assets/youth-mark.jpg" width="192" height="192" alt=""><span class="bn">SEOUL YOUTH CLUB</span></a>' +
      '<ul class="nav">' + NAV.map(function (n) {
        var hide = pages[n[0]] === false && !admin;
        return "<li" + (hide ? " hidden" : "") + '><a data-edit="nav.' + n[0] + '" href="' + n[1] + '"' + cur(n[0]) + ">" + n[2] + "</a></li>";
      }).join("") + "</ul>";

    /* 메뉴에 손가락·마우스를 올리면 그 페이지 HTML을 미리 받아 둔다(지원하는 브라우저만, 크롬 계열). */
    try {
      if (HTMLScriptElement.supports && HTMLScriptElement.supports("speculationrules")) {
        var sr = document.createElement("script");
        sr.type = "speculationrules";
        sr.textContent = JSON.stringify({ prefetch: [{ source: "list", eagerness: "moderate",
          urls: ["newyear", "./", "yclb-index", "board", "perks", "host", "my", "about"].filter(function (u) { return u !== (here === "events" ? "./" : here === "index" ? "yclb-index" : here); }) }] });
        document.head.appendChild(sr);
      }
    } catch (_) {}
  } else if (el.tagName === "FOOTER") {
    el.innerHTML = "<span>SEOUL YOUTH CLUB</span><span class=\"foot-r\"><a data-edit=\"nav.about\" href=\"about\"" + (here === "about" ? ' aria-current="page"' : "") + ">About</a>" +
      (admin ? '<a href="admin">관리자</a>' : "") + "</span>";
    /* 화면 아래 고정 띠. 페이지 HTML에 따로 쓰지 않는다(새 페이지도 하단 줄만 넣으면 같은 띠가 붙는다). */
    if (!document.querySelector(".dock")) document.body.insertAdjacentHTML("beforeend", '<div class="dock" aria-hidden="true"><span class="bn">SEOUL YOUTH CLUB</span></div>');
    /* 이용 통계(assets/stats.js)는 화면이 다 뜬 뒤에 불러온다. 관리자 모드에서는 세지 않는다. */
    if (!admin && here !== "admin") addEventListener("load", function () { var t = document.createElement("script"); t.src = "assets/stats.js" + (me.src.match(/\?.*$/) || [""])[0]; document.body.appendChild(t); });
  }
})();
