# Apps Script 배포 순서

사이트(HTML·JS)는 GitHub에 push하면 1~2분 뒤 자동 반영된다. **서버(Code.gs)는 자동 반영이 안 된다.**
Code.gs가 바뀐 업데이트는 아래 순서로 직접 배포해야 새 기능이 켜진다.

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

## 3. 트리거·권한 갱신 (`installIndexRefresh` 1회 실행)
1. 편집기 위쪽 **실행** 버튼 옆 함수 선택 칸에서 `installIndexRefresh` 를 고른다.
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
ADMIN_KEY · INDEX_ADMIN_KEY · INDEX_SECRET · INDEX_SHEET_ID · MEMBERS_SHEET_ID · ATTEND_DB_ID · NOTION_TOKEN · NOTION_DB_ID/NOTION_DS_ID.
PERK_FOLDER_ID · NOTION_SYNCED_AT · NOTION_LAST_ERROR · ATTEND_BUILT_AT 는 스크립트가 스스로 적는 값이라 건드리지 않는다.
