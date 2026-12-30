# Apps Script 배포

사이트(HTML·JS·CSS)는 GitHub에 push하면 1~2분 뒤 자동 반영된다.
서버(Code.gs)는 **자동 배포를 한 번 설정하면** push만으로 반영된다(`.github/workflows/apps-script.yml`).
설정 전이거나 자동 배포가 실패했을 때만 아래 '수동 배포'를 쓴다.

## A. 자동 배포 설정 (처음 한 번, PC에서 약 15분)
1. **Apps Script API 켜기**: https://script.google.com/home/usersettings → "Google Apps Script API"를 **사용**으로.
2. (설치할 것 없음)
3. **clasp 로그인** (설치 없이 브라우저에서): https://shell.cloud.google.com 을 스크립트 주인 계정으로 열고
   `npx -y @google/clasp@3.4.1 login --no-localhost`
   → 나온 링크를 열어 계정 선택 → **허용** → 브라우저가 `localhost:8888/?code=…` 주소의 "연결할 수 없음" 화면으로 간다(정상).
   → 그 **주소창의 주소 전체**를 복사해 Cloud Shell에 붙여넣고 Enter → "logged in" 확인.
   (옛 2.x 버전은 구글이 막은 로그인 방식이라 `Error 400: invalid_request`가 난다. 반드시 3.x.)
4. **로그인 파일 복사**: Cloud Shell에서 `cat ~/.clasprc.json` → 나온 내용 전체(`{`부터 `}`까지) 복사.
5. **GitHub 비밀값 2개 등록**: GitHub → `jikchaa/seoulyouthclub` → Settings → Secrets and variables → Actions → **New repository secret**
   - 이름 `CLASPRC_JSON` / 값: 4번에서 복사한 내용 전체
   - 이름 `APPS_SCRIPT_ID` / 값: Apps Script 편집기 → 왼쪽 톱니(프로젝트 설정) → **스크립트 ID** 복사
6. **시험 실행**: GitHub → Actions → 왼쪽 **Apps Script deploy** → 오른쪽 **Run workflow** → Run.
   초록 체크가 뜨면 성공. Apps Script → 배포 → 배포 관리에서 설명이 `auto …`인 새 버전이 보이면 확인 끝.
7. 끝나면 PC의 `.clasprc.json`은 지워도 된다(GitHub에 들어간 값으로 돈다).

### 설정 후 지킬 것
- **Apps Script 편집기에서 Code.gs를 직접 고치지 않는다.** 다음 자동 배포가 저장소의 Code.gs로 덮어쓴다.
- 새 권한(새 구글 서비스)이 필요한 업데이트는 Claude가 따로 알린다. 그때만 편집기에서
  `refreshIndexCache`를 한 번 실행해 권한을 **허용**한다.
- 자동 배포가 빨간 X로 실패하면 그 화면을 Claude에게 보낸다. 급하면 아래 수동 배포로 올린다.
- 로그인 정보는 6개월 이상 안 쓰거나 구글 비밀번호를 바꾸면 만료될 수 있다. 그때 3~5번을 다시 한다.

## B. 수동 배포 (자동 배포 설정 전 · 실패했을 때)

## 0. 파일 준비
- 채팅에 첨부된 `Code.gs` 파일을 내려받아 연다(메모장·텍스트 편집기).
- 또는 GitHub에서: `jikchaa/seoulyouthclub` → `apps-script/Code.gs` → 오른쪽 위 **Raw** → 전체 선택·복사.

## 1. Apps Script 편집기 열기
1. 이벤트 신청 스프레드시트를 연다.
2. 메뉴 **확장 프로그램 → Apps Script**.
3. 프로젝트 이름이 **YOUTH CLUB WEB for Claude** 인지 확인한다.

## 2. 코드 바꿔 끼우기
1. 왼쪽 파일 목록에서 **Code.gs** 를 누른다.
2. 편집 화면을 클릭하고 **Ctrl+A**(Mac은 Cmd+A) → **Delete** 로 전부 지운다.
3. 새 Code.gs 내용을 붙여 넣는다.
4. **Ctrl+S**(저장). 위쪽에 빨간 오류 표시가 없으면 된다.
5. 확인: 맨 위 줄이 주석(`/*`)으로 시작하고, 맨 아래가 잘리지 않았는지 스크롤해서 본다.

## 3. 권한 갱신 (새 권한이 필요하다고 안내받은 업데이트만)
평소에는 건너뛴다(5분마다 자동 새로 고침이 새 코드로 돈다). 트리거가 사라졌을 때만 `installIndexRefresh`.
1. 편집기 위쪽 **실행** 버튼 옆 함수 선택 칸에서 `refreshIndexCache` 를 고른다.
2. **실행**을 누른다.
3. 권한 창이 뜨면: 계정 선택 → **고급** → **(프로젝트 이름)(으)로 이동(안전하지 않음)** → **허용**.
   메일 보내기(모임 제안), Drive(혜택 사진), 외부 요청(Notion·GitHub) 권한이다. 내 계정의 내 스크립트라 허용해도 된다.
4. 아래 **실행 로그**에 `실행 완료`가 뜨면 끝. 오류가 뜨면 그 문구를 그대로 복사해 Claude에게 보낸다.

## 4. 웹 앱 새 버전 배포 (가장 중요)
1. 오른쪽 위 **배포 → 배포 관리**.
2. 목록에 있는 기존 **웹 앱** 배포를 고르고 **연필(수정)** 아이콘을 누른다.
3. **버전** 칸을 **새 버전**으로 바꾼다. 설명은 날짜와 내용(예: `12/9 My Page`).
4. **배포**를 누른다.
5. 나오는 웹 앱 URL 끝이 `...ZNElE-XP4IVjV1or4usTFzOCWdYLiFbyEDoZ0/exec` 인지 확인한다(사이트 `data/config.json`과 같아야 한다).
   - **주의: '새 배포'를 누르면 URL이 새로 생겨 사이트가 끊긴다.** 반드시 기존 배포의 '수정'으로 새 버전을 올린다.
   - 실수로 새 URL이 생겼다면 그 URL을 Claude에게 알려 config.json을 바꾸면 된다.

## 5. 반영 확인
- 사이트를 열고 강력 새로 고침(PC: Ctrl+Shift+R, 휴대폰: 탭 닫고 다시 열기).
- 업데이트마다 Claude가 주는 "확인할 것" 목록을 따라 점검한다.

## 참고: 스크립트 속성(비밀값)
편집기 왼쪽 **프로젝트 설정(톱니)** → **스크립트 속성**. 코드에 넣지 않는다.
ADMIN_KEY · INDEX_ADMIN_KEY · INDEX_SECRET · INDEX_SHEET_ID · MEMBERS_SHEET_ID · ATTEND_DB_ID · NOTION_TOKEN · NOTION_DB_ID/NOTION_DS_ID · GITHUB_TOKEN · MAIL_RELAY_URL · MAIL_RELAY_KEY · (선택) OWNER_HOST.

### GITHUB_TOKEN (관리자 페이지 [게시]용, 처음 한 번)
관리자 페이지 [게시]는 서버가 이 토큰으로 `data/events.json`과 `posters/`를 저장소에 쓴다. 기기마다 토큰을 넣을 필요가 없다.
1. GitHub → 프로필 사진 → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token
2. Token name `yclub-admin-server`, Expiration 1 year(만료 전에 새로 만들어 바꿔 끼운다)
3. Repository access → Only select repositories → `seoulyouthclub`
4. Repository permissions → **Contents: Read and write** (다른 권한은 주지 않는다)
5. Generate token → 나온 `github_pat_…` 값을 스크립트 속성 `GITHUB_TOKEN`에 붙여넣고 저장. 채팅·메모·저장소에는 붙여넣지 않는다.
PERK_FOLDER_ID · NOTION_SYNCED_AT · NOTION_LAST_ERROR · ATTEND_BUILT_AT 는 스크립트가 스스로 적는 값이라 건드리지 않는다.

## C. 기록 연결 (처음 한 번)
Index 관리자 화면의 'HOST 이름 연결'과 '참석 DB'를 켜는 설정이다. 둘 다 스크립트 속성만 넣으면 된다(코드 수정 없음).

### 참석 DB
- 설정할 것 없음. 최신 Code.gs가 배포되면 5분 안에 'SYC 참석 DB (비공개)'를 자동으로 읽고, 그 뒤로 하루 한 번 다시 읽는다.
- 결과는 참석 DB의 `sources` 탭 '가져온 결과' 칸에서 시트별로 확인한다('열기 실패'가 있으면 그 시트 공유 권한 확인).
- 바로 다시 읽히려면 Index 관리자 화면 '시트 다시 읽기'. 다른 시트를 쓰려면 스크립트 속성 `ATTEND_DB_ID`.

### HOST 기록 (Notion Host Tracker)
1. https://www.notion.so/profile/integrations → **새 통합** → 유형 '내부', 이름 예: `YCLB Index`, 워크스페이스 선택 → 저장.
   기능(Capabilities)은 **콘텐츠 읽기**만 켠다(쓰기·댓글·사용자 정보 끔).
2. 만든 통합의 **내부 통합 시크릿**(ntn_… 또는 secret_…)을 복사한다.
3. Notion에서 **Host Tracker** 데이터베이스 페이지 → 오른쪽 위 `···` → **연결(Connections)** → 1번 통합 추가.
4. Apps Script → 스크립트 속성 → `NOTION_TOKEN` = 2번 값. 5분 안에 자동으로 읽는다(실행할 것 없음).
6. Index 관리자 화면 'HOST 이름 연결'에서 '확인 필요' 항목을 Notion '호스트' 값으로 고친다(예: 동명이인은 `김지훈 (오라클)`).

### 기록 인정 기준 (2026-12 결정)
- **CORE와 회원 자격 집계는 네트워킹 · 인사이트 · 유스미식회**만 센다. 신청서(구글폼 또는 사이트)로 받고 본인이 확인되는 참석만.
- 본인 확인: 휴대폰 번호 일치(번호 칸이 없으면 인스타그램 아이디가 Index 회원 한 명과 일치). 이름만으로는 연결하지 않는다.
- **소모임은 My Page 기록에만 남고 CORE로는 세지 않는다.**
- 카톡 명단(이름만 있음)은 확인을 거쳐야 기록이 된다: 관리자 페이지 '회원 기록' 탭 → 참석 이름 확인.
  `kakao_attendance` 탭의 상태: 확인 필요 → 본인 확인(회원이 My Page에서 답함) → 확인 완료(관리자). 두 명이 같은 이름을 자기라고 하면 '겹침'(기록에서 빠짐). 회원이 아니면 '제외'.
  J열에는 '제가 아닙니다'라고 답한 사람ID가 쌓인다. 본인 확인만 된 기록은 관리자가 확정할 때까지 CORE로 세지 않는다.
- 호스트 기록(Notion Host Tracker)은 별개로 그대로 보인다(내가 연 모임).

### 앞으로 쌓이는 방식
- 사이트 Events로 신청받은 네트워킹·인사이트·유스미식회: 행사일이 지나면 자동으로 참석 기록이 된다(취소 제외).
  오지 않은 사람은 이벤트 신청 스프레드시트 `signups` 탭에서 그 줄 **이름 칸을 빨강**으로 칠한다.
  회원 연결은 이름 + 휴대폰 뒷자리가 Index 회원 한 명과만 맞을 때.
  형태 판정: 제목에 '미식' → 유스미식회, '인사이트' → 인사이트, events.json `type: "event"` → 네트워킹, 그 밖은 소모임(CORE로는 세지 않음).
- 구글폼으로 받은 행사: 참석 DB `sources` 탭에 한 줄 추가(행사명 · 형태 · Y · 응답시트 ID) → 관리자 화면 '시트 다시 읽기'.
  신청서에 **휴대폰 번호 칸을 꼭 넣는다**(없으면 인스타그램 아이디 칸). 둘 다 없으면 기록이 연결되지 않는다.
- `sources` 탭의 '형태'가 네트워킹·인사이트·유스미식회가 아니면(예: 모임) 그 행사는 세지 않는다. 형태는 그 칸에서 고친다.

## D. 메일 발송기 (처음 한 번, 약 10분)
회원에게 가는 메일(요청·수락·Board 답변·Perks 결과 등)이 **seoulyouthclub@gmail.com** 에서 나가게 한다.
설정 전에는 메인 스크립트 주인 계정(개인 Gmail) 주소로 나간다.

1. **seoulyouthclub@gmail.com** 으로 로그인한 브라우저에서 https://script.google.com → **새 프로젝트**. 이름 `YCLB Mail Relay`.
2. 기본 `Code.gs` 내용을 지우고 저장소의 `apps-script/mail-relay/Code.gs` 내용을 통째로 붙여 넣고 저장.
3. 위 함수 목록에서 `makeKey` 선택 → **실행** → 권한 허용(클럽 계정으로). 아래 **실행 로그**에 `RELAY_KEY = …` 가 나온다.
4. 같은 방식으로 `testSelf` 실행 → 클럽 메일함에 '[YCLB] 메일 발송기 시험' 이 오면 정상.
5. 오른쪽 위 **배포 → 새 배포** → 유형 **웹 앱** → 실행 사용자 **나(seoulyouthclub@gmail.com)** · 액세스 권한 **모든 사용자** → 배포.
   나오는 **웹 앱 URL**(…/exec) 을 복사한다.
6. 이제 **메인** Apps Script(지금 사이트 서버) → 프로젝트 설정 → 스크립트 속성에 두 개를 추가한다.
   - `MAIL_RELAY_URL` = 5번의 웹 앱 URL
   - `MAIL_RELAY_KEY` = 3번 로그의 RELAY_KEY 값
   두 값은 채팅·메모·저장소에 붙여 넣지 않는다.
7. 메인 편집기에서 `mailRelayTest` 실행 → 클럽 메일함에 '[YCLB] 발송기 연결 시험' 이 오고, **보낸 사람이 seoulyouthclub@gmail.com** 이면 끝.

- 발송기 코드를 바꿀 일은 거의 없다. 바꾸면 발송기 프로젝트에서 **배포 관리 → 수정 → 새 버전**(URL 유지).
- 발송 한도는 클럽 계정 기준 하루 약 100통.
- 발송기가 설정된 뒤 발송기가 실패하면 개인 계정으로 대신 보내지 않는다(그 메일은 안 나간다).

## H. 유스미식회 참여 우선권 (설정할 것 없음)
- 발급: Notion Host Tracker에서 형태가 '유스미식회'인 모임의 다음 날 1장(2026-12-30 이후 모임부터, 대표 제외). 유효기간 6개월은 `TK_MONTHS`. Host Tracker의 티켓 칸은 쓰지 않는다.
- 기존 보유분과 따로 더 주는 우선권은 가입 신청서 시트의 `host_tickets` 탭에 한 줄로 적는다(호스트 이름은 Notion 표기 그대로, 발급일 YYYY-MM-DD, 장수). 적으면 약 15분 안에 보유로 보인다.
- 사용: MASTER 유스클럽 관리 페이지의 신청자 상태를 그대로 따른다. 신청 → 사용 예정, 회비 납부 완료 → 사용 완료, 거절·불참 (환불)·모임 취소 → 되돌림, 불참 (노쇼) → 소멸. 모임 날짜가 지나도록 회비 납부 완료가 아니면 되돌린다.
- 신청할 때 이미 보유한 우선권만 저절로 쓰인다. 신청자의 휴대폰 번호로 호스트를 찾는다. 빼거나 꼭 쓰게 하려면 관리 페이지의 '우선권 사용'을 누른다.
- `ticket_uses` 탭은 서버가 다시 쓰므로 손으로 고치지 않는다.

## G. 호스트 프로필 · 모임 다음 날 메일 (설정할 것 없음)
- 호스트가 Host 탭에서 적고 켜면 `host_profiles` 탭이 저절로 생긴다. '공개' 칸을 '비공개'로 바꾸면 관리자가 내릴 수 있다(5분 안에 반영).
- 모임 다음 날 10시 이후 그 모임의 호스트에게 메일이 한 번 간다(Notion Host Tracker 날짜 기준, Index 회원만). 취소된 모임은 Host Tracker에서 지워야 메일이 가지 않는다. 끄려면 Code.gs의 `HOST_MAIL = false`.

## F. 모임 아이디어 · 장소 (설정할 것 없음)
- 회원이 올린 아이디어·추천 장소는 `board_posts` 탭에 종류 IDEA · PLACE 로, '열리면 갈게요'는 `board_replies` 탭에 쌓인다. 새 권한은 필요 없다.
- 아이디어는 60일 뒤 저절로 내려간다. 관리자 페이지 이벤트 탭에서 누른 사람을 보고 지울 수 있다.
- 다녀온 곳은 `data/places.json`을 고친다. `d`(방문일)가 지나야 화면에 보인다.

## E. 대기 신청 · 이용 통계 · 캘린더 (설정할 것 없음)
- 시트 탭 `event_waitlist`(대기), `site_stats`(이용 통계, 180일 보관)는 처음 쓸 때 저절로 생긴다. 새 권한은 필요 없다.
- 대기 순번 넘기기(기한 만료)는 기존 5분 트리거 `refreshIndexCache`가 한다. 이 트리거가 꺼지면 자동으로 넘어가지 않는다.
- 답변 기한은 모임까지 남은 시간의 1/4(1~24시간, 밤에 끝나면 가능한 한 다음 날 10시). 모임 시작 1시간 전부터는 안내하지 않는다.
- 캘린더 구독 주소: 웹 앱 URL + `?action=ics`.
- 레터 시안: 아침 9시 이후 하루 한 번, 14일 안의 모임 3개 이상 + 30일 안의 모집 중 모임 2개 이상이면 관리자 메일로 시안만 보낸다(`letterTick_`, 기준은 `LETTER`). 회원에게는 보내지 않는다.
