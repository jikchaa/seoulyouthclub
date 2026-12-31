# 작업 규칙

## 서버(Code.gs)
- `apps-script/Code.gs`는 **꼭 필요할 때만** 바꾼다. 화면·문구·배치로 풀 수 있는 일은 사이트 파일(HTML·assets)에서 푼다.
- 바꿨다면 업데이트 안내에 반드시: Code.gs 첨부, 배포 방법(자동 배포 설정 여부에 따라 `apps-script/DEPLOY.md` A 또는 B),
  새 권한 필요 여부, 직접 확인할 항목 목록.
- 비밀값은 스크립트 속성에만 둔다. 코드·저장소에 넣지 않는다. 관리자 비밀번호는 스크립트 속성 `INDEX_ADMIN_KEY`에만.
- CORE 배지는 `Code.gs`의 `SHOW_CORE`로 켜고 끈다(2026-12 관리자 요청으로 켬).

## Apps Script 프로젝트 이름 (안내할 때 반드시 이 이름으로 부른다)
- **YOUTH CLUB WEB for Claude** (직차 계정, 시트에 붙은 프로젝트) — 본 서버. 저장소의 `apps-script/Code.gs`가 자동 배포되는 곳.
  스크립트 속성(GITHUB_TOKEN·INDEX_ADMIN_KEY·MAIL_RELAY_URL 등), `reqMailSample`·`mailSample` 실행도 여기서.
- **MASTER 유스클럽 관리 페이지** (직차 계정, 단독 프로젝트) — 가입신청 관리·유스미식회·행사(초대 DM·신원확인·환영 문구).
  코드는 이 저장소가 아니라 **jikchaa/syc-apps** 의 `apps/syc-admin/src/` (Code.gs·Events.gs·Gourmet.gs·Verify.gs·index.html).
  그 저장소의 `.github/workflows/deploy-apps.yml`이 자동 배포한다. 규칙·명세는 syc-apps의 CLAUDE.md·SPEC.md를 따른다.
- 홍보 이미지 원본·완성본은 비공개 저장소 **jikchaa/syc-apps** 의 `promo/` (양식 규칙·다시 찍는 법은 `promo/README.md`).
- 메일 발송기 (seoulyouthclub@gmail.com 계정) — `apps-script/mail-relay/Code.gs`. 직차 계정 목록에는 안 보인다.

## 사이트 구조 (가볍게 유지)
- 상단 메뉴·하단 줄·화면 아래 고정 띠(SEOUL YOUTH CLUB)의 내용은 `assets/shell.js` 한 곳에만 있다. 페이지 HTML에 다시 쓰지 않는다.
  새 페이지는 `<nav class="topbar">`와 `<footer class="foot">` 뒤에 shell.js만 붙이면 같은 메뉴·하단 띠가 들어간다.
- 메뉴·하단 모양은 `assets/site.css`, 회원 페이지 공통 바탕(색·로그인 화면·버튼)은 `assets/base.css`.
  같은 CSS를 페이지 `<style>`에 복사하지 않는다. 페이지 `<style>`에는 그 페이지에만 있는 것만 둔다.
- 관리 기능은 관리자 페이지(`admin.html`) 한 곳에 모은다: 이벤트·공지 / 사이트·문구(페이지 켜기·끄기) / 회원 기록(HOST·참석).
  관리자 비밀번호는 서버의 `INDEX_ADMIN_KEY` 하나. 각 페이지에는 그 자리 문구 편집과 관리자로 볼 때만 보이는 체크만 둔다.
- 페이지 제목(`.masthead`)은 위아래 두 줄 사이에 두고, 공지·이름·버튼 같은 내용은 그 아래에 둔다(`assets/site.css`).
- 새 기능의 코드는 그 기능을 쓰는 페이지에서만 불러온다. 모든 페이지에 붙는 파일(shell.js·site.js·site.css)은 작게 유지한다.
- 페이지 하나가 열릴 때 서버(Apps Script) 요청은 최소로. 저장해 둔 데이터로 먼저 그리고 뒤에서 새로 받는다.
- `assets/*.js|css`를 바꾸면 모든 페이지의 `?v=` 값을 새로 올린다(브라우저가 옛 파일을 쓰지 않게).
- 바꾼 뒤에는 화면 비교(바꾸기 전후 스크린샷)와 페이지 이동·로그인 유지 테스트를 한다.

## 데이터
- 실제 회원 데이터(이름·연락처·이메일·소속 명단)는 이 공개 저장소에 절대 넣지 않는다. 시안·홍보물은 가상 데이터만 쓴다.

## 문구 원칙
- 호스트가 하는 일을 소개하는 것은 환영, 모임 중 판매·가입 권유는 하지 않는다. HOST 기록은 본인이 프로필을 켠 경우에만 회원에게 보인다(참석자·참석 인원은 어떤 경우에도 싣지 않는다).
- '열리면 갈게요'는 호스트가 참고하는 숫자다. 인원이 차면 열린다는 뜻으로 읽히는 문구·목표 인원·진행 막대를 넣지 않는다.

## 안 쓰는 기능 정리 기준 (2026-12 관리자 결정)
- 4주 동안 거의 안 쓰이면 위치·문구를 한 번 고치고, 다음 4주도 그대로면 없앤다. 근거는 관리자 페이지 '이용 현황'. 없애는 것은 관리자 확인을 받고 한다.

## 테스트 (바꾸면 반드시)
- `node tests/run.js` — 서버 로직·메일·사이트 파일 검사(몇 초, 패키지 없음). `--ui`를 붙이면 화면 테스트(Playwright)까지.
- GitHub Actions `Tests`가 push마다 돌린다. Code.gs 자동 배포는 이 테스트가 통과해야 진행된다.
- 새 기능을 만들면 그 기능의 테스트를 `tests/`에 같이 넣는다. 테스트 데이터는 가상(`tests/fake.js`)만.
- 화면 스크린샷은 `tests/out/`에 생긴다(저장소에 안 올라감). 바꾸기 전후 비교에 쓴다.

## 어디에 뭐가 있나 (함수 이름으로 찾는다. 줄 번호는 바뀐다)
| 기능 | 사이트 | 서버 `apps-script/Code.gs` |
|---|---|---|
| 이벤트 목록·신청 | `index.html`, `data/events.json` | `doGet`(인원수), `doPost`(action 'signup') |
| Index 로그인·명부·CORE/HOST 배지 | `yclb-index.html` | `indexPost_`, `indexPeople_`, `hostState_`, `SHOW_CORE`, `refreshIndexCache` |
| My Page(내 정보·기록, 이메일 가림) | `my.html` | `profileOf_`, `maskEmail_`, 참석 DB 블록(`ATT_COUNT`) |
| Board·Perks·HOST 제안 | `board.html`, `perks.html`, `host.html`, `assets/club.js` | `clubPost_`(op: open·post·postEdit·reply·boardDel·perkSave·perkDel·propose) |
| 대기 신청(마감 모임, Index 회원, 최대 4명) | `index.html`(`buildWait`), `respond.html`(`showWait`), `admin.html`(`renderWaits`) | 대기 블록: `waitPost_`, `waitOfferNext_`, `waitDue_`, `waitTick_`. 시트 `event_waitlist` |
| 모임 아이디어('열리면 갈게요')·장소 탭 | `index.html`(`showTab`), `assets/picks.js`(탭을 열 때만 받음), `data/places.json`(다녀온 곳), Host 탭 `ideaBlock` | `picks_`, `pickPost_`(op pickAdd·pickVote·pickDel). Board와 같은 시트, 종류 IDEA·PLACE |
| 요즘 찾는 것 한 줄 | `assets/club.js`(`nowBlock`), `yclb-index.html`(`setNows`) | 새 저장소 없음. Board '찾습니다'(ASK) 글 중 60일 안의 최근 것 |
| 호스트 프로필(`host?h=회원ID`, 본인이 켜야 공개)·공유용 이미지(기기에서 그림)·모임 다음 날 메일 | `assets/host.js`(Host 페이지에서만), `index.html`(`row-hp`) | `hostPost_`(op hostPage·hostSave), `hostCards_`(op home), `hostTick_`(`HOST_MAIL`로 끔). 시트 `host_profiles` |
| 유스미식회 참여 우선권(호스트 다음 날 1장, 6개월, 신청하면 자동 사용. 자리 우선권이지 회비 면제가 아니다) | `assets/host.js`(`ticket`), `assets/admin-hub.js`(HOST 이름 연결 줄) | `tkCalc_`(규칙), `tkBuild_`(약 15분마다), `myTk_`. 시트 `host_tickets`(기존 보유분·따로 더 주는 것, 손으로 적음)·`ticket_uses`(결과, 관리 페이지가 읽음). 신청은 관리 페이지 데이터 시트를 읽기만 |
| 참석 이름 확인(카톡 명단) | `assets/club.js`(`askBlock`), `assets/admin-hub.js`(`names`) | `attPost_`(op attMine·attNames·attAdd·attSet·attSelfAll), `attHit_`, `attAsk_`. 참석 DB `kakao_attendance` |
| 새 소식·모임 바로가기(`/?e=모임ID`)·캘린더 구독 | `index.html`(`renderNews`, `goEvent`, `setupCalSub`) | `news_`(op home), `calendarIcs_`(`?action=ics`) |
| 방문 통계(누구인지는 받지 않는다. 이름·토큰·검색어 전송 금지) | `assets/stats.js`, `assets/admin-hub.js`(`stat`) | `statAdd_`, `statSum_`. 시트 `site_stats` |
| 레터 시안(조건이 되면 관리자에게만 메일. 회원 발송 기능은 아직 없음) | `assets/admin-hub.js`(`letter`) | `letterCheck_`, `letterDraft_`, `letterTick_`, 기준 `LETTER` |
| 회원 간 요청하기 | `yclb-index.html`(`reqForm`), `respond.html` | 요청 블록: `reqSend_`, `reqPublic_`, `reqMail*_`, `reqAdmin_`(관리자 기록 메일) |
| 신년 인사(로그인 없이 쓰기, 관리자가 승인한 글만 게시. 추천·순위는 두지 않는다. 철이 지나면 끈다) | `newyear.html`, `assets/newyear.js`, 승인 화면은 `admin.html`(`nyBox`)·`respond.html`(`?y=`) | `wishPost_`(op wishList·wishAdd·wishRev·wishSet), `wishTick_`(1시간에 한 번까지 알림 메일). 시트 `newyear_wishes` |
| 페이지 켜기·끄기·문구 | `assets/site.js` | `siteGet_`, `siteSave_` |
| 관리자 페이지 | `admin.html`, `assets/admin-hub.js` | `adminOk_`(INDEX_ADMIN_KEY) |
| 메일 발송·양식 | — | 양식 `card_`(시안 1, 모든 안내 메일), 샘플 `mailSample`·`reqMailSample`, `mail_` → 클럽 계정 발송기 `apps-script/mail-relay/Code.gs` (DEPLOY.md D) |
| 상단 메뉴·하단 띠 | `assets/shell.js`, `assets/site.css` | — |
| 자동 배포 | `.github/workflows/apps-script.yml`, `test.yml` | `apps-script/DEPLOY.md` |
