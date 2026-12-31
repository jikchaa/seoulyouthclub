/**
 * SEOUL YOUTH CLUB — 참석 신청 접수
 *
 * 이 스크립트가 하는 일은 둘이다.
 *   1. 방문자가 남긴 이름·휴대폰 뒷자리 4자리·카카오톡 닉네임을 시트에 받아두고,
 *      바깥에는 이름과 순번만 돌려준다.
 *   2. 신청자가 YCLB Index(회원명부)에 있는지 이름+뒷자리로 맞춰 보고,
 *      맞으면 공개 명단에 verified 표시만 붙인다.
 * 전체 번호는 받지 않는다. 뒷자리는 동명이인을 가리는 데만 쓴다.
 * 뒷자리와 닉네임은 어떤 공개 응답에도 실리지 않는다 — 시트와 관리자만 본다.
 *
 * 정원 판정도 여기서 한다. 브라우저에서 세면 얼마든지 우회할 수 있지만,
 * 접수 시점에 시트가 순번을 매기면 실제 선착순이 보장된다.
 *
 * 관리자 열쇠: 이 코드에 적지 않는다(저장소가 공개라서).
 *   Apps Script 왼쪽 ⚙️ 프로젝트 설정 → 스크립트 속성 → 속성 추가
 *   속성 이름 ADMIN_KEY / 값 = 관리자 화면에 넣는 것과 같은 열쇠
 *   스크립트 속성은 코드를 새로 붙여넣어도 그대로 남는다.
 *
 * 배포: 확장 프로그램 → Apps Script → 이 코드 붙여넣기 →
 *      배포 → 새 배포 → 유형 '웹 앱' →
 *      실행: 나 / 액세스: 모든 사용자 → 배포 → /exec URL 복사
 * 코드를 바꾼 뒤에는: 배포 → 배포 관리 → 연필 → 버전 '새 버전' → 배포
 * (그래야 주소가 그대로 유지된다)
 */

/* 관리자 화면에서 신청자 정보를 불러올 때 쓰는 열쇠. 스크립트 속성에만 둔다.
   비어 있으면 관리자 조회는 아예 닫힌다. */
function adminKey_() {
  return PropertiesService.getScriptProperties().getProperty('ADMIN_KEY') || '';
}

/* 정원을 여기서 따로 관리하지 않는다. 공개된 이벤트 데이터가 유일한 출처다. */
/* 도메인 연결 상태와 무관하게 읽히도록 GitHub 원본을 직접 읽는다(최대 5분 지연). */
var EVENTS_URL = 'https://raw.githubusercontent.com/jikchaa/seoulyouthclub/main/data/events.json';

/* CORE 배지를 회원에게 보일지. false면 카드·범례·My Page에서 모두 빠진다(관리자 참석 DB 화면의 'CORE 조건 충족'은 그대로 보인다).
   켜려면 true로 바꾸고 새 버전으로 배포한 뒤 refreshIndexCache를 한 번 실행한다. */
var SHOW_CORE = true;
/* 대표(오너)가 Notion Host Tracker '호스트' 칸에 쓰는 이름. 대표의 호스팅은 Index에 HOST 배지로 달지 않고,
   My Page HOST 기록에만 보인다(관리자 모드로 연 My Page 또는 명부에서 그 이름과 연결된 본인). 스크립트 속성 OWNER_HOST로 바꿀 수 있다. */
var OWNER_HOST = '직차';
var SHEET_NAME = 'signups';
/* 열 순서를 바꾸지 말 것 — 이미 쌓인 행이 이 순서로 들어 있다. 새 열은 끝에만 붙인다. */
var HEADERS = ['접수시각', '이벤트ID', '이벤트명', '이름', '휴대폰 뒷자리', '취소', '카카오톡 닉네임'];
var COL = { at: 0, eventId: 1, title: 2, name: 3, phone: 4, cancel: 5, kakao: 6 };

/* 회원명부 탭. 이 이름 중 하나로 된 탭을 찾고, 없으면 첫 번째 이름으로 만든다. */
var INDEX_SHEETS = ['YCLB Index', 'index', 'Index'];
var INDEX_HEADERS = ['이름', '휴대폰 뒷자리', '카카오톡 닉네임', '이메일', '인스타그램', '소속', '직책', '리멤버/링크드인'];

/* ------------------------------------------------------------------ */

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    return sh;
  }
  /* 예전 버전으로 만든 시트에는 뒤쪽 머리글이 없다. 비어 있는 칸만 채운다. */
  var head = sh.getRange(1, 1, 1, HEADERS.length).getValues()[0];
  for (var i = 0; i < HEADERS.length; i++) {
    if (!head[i]) sh.getRange(1, i + 1).setValue(HEADERS[i]);
  }
  return sh;
}

function rows_() {
  var sh = sheet_();
  var last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, HEADERS.length).getValues()
    .filter(function (r) { return r[COL.eventId] && !r[COL.cancel]; });   // 이벤트ID 있고 취소 아님
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ---------------- 같은 사람인지 비교하기 위한 정리 ---------------- */

/* 휴대폰 뒷자리 4자리. 하이픈·공백 상관없이 숫자만 보고 끝 네 자리를 쓴다.
   명부에 전체 번호가 있어도, 뒷자리만 있어도 똑같이 맞춰진다.
   시트가 숫자로 읽어 앞자리 0 을 먹은 경우(0123 → 123)는 0 을 채워 되살린다. */
function last4_(v) {
  var d = String(v == null ? '' : v).replace(/[^0-9]/g, '');
  if (!d) return '';
  if (d.length < 4) d = ('0000' + d).slice(-4);
  return d.slice(-4);
}

/* 띄어쓰기와 대소문자 차이는 같은 이름으로 본다. (김 민수 = 김민수, Amy = amy) */
function normName_(v) {
  return String(v == null ? '' : v).replace(/\s+/g, '').toLowerCase();
}

function key_(name, phone) { return normName_(name) + '|' + last4_(phone); }

/* ---------------- 회원명부 ---------------- */

function indexSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  for (var i = 0; i < INDEX_SHEETS.length; i++) {
    var sh = ss.getSheetByName(INDEX_SHEETS[i]);
    if (sh) return sh;
  }
  var created = ss.insertSheet(INDEX_SHEETS[0]);
  created.appendRow(INDEX_HEADERS);
  created.setFrozenRows(1);
  return created;
}

/* 머리글 이름으로 열을 찾는다 — 구글폼 응답 시트처럼 열 순서가 달라도 된다. */
function findCol_(head, words) {
  for (var i = 0; i < head.length; i++) {
    var h = String(head[i] || '').replace(/\s+/g, '').toLowerCase();
    for (var j = 0; j < words.length; j++) if (h.indexOf(words[j]) >= 0) return i;
  }
  return -1;
}

/* 명부의 이름+뒷자리 목록. 매 요청마다 시트를 읽으면 느리니 1분 캐시한다. */
function indexKeys_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('indexKeys');
  if (hit) return JSON.parse(hit);

  var keys = {};
  var sh = indexSheet_();
  var last = sh.getLastRow(), width = sh.getLastColumn();
  if (last >= 2 && width >= 1) {
    var all = sh.getRange(1, 1, last, width).getValues();
    var head = all[0];
    var cName = findCol_(head, ['이름', 'name']);
    var cPhone = findCol_(head, ['휴대폰', '전화', '연락처', 'phone', 'mobile']);
    if (cName >= 0 && cPhone >= 0) {
      for (var r = 1; r < all.length; r++) {
        var n = all[r][cName], p = all[r][cPhone];
        if (n && p) keys[key_(n, p)] = 1;
      }
    }
  }
  /* Index 신청서 응답 시트가 연결돼 있으면 그쪽 신청자도 인증으로 본다. */
  if (prop_('INDEX_SHEET_ID')) {
    try {
      indexPeople_().forEach(function (p) { if (p._phone) keys[key_(p.name, p._phone)] = 1; });
    } catch (err) { /* 시트를 못 열어도 기존 명부 탭으로 계속 */ }
  }
  cache.put('indexKeys', JSON.stringify(keys), 60);
  return keys;
}

/* ---------------- 이벤트 정원표 ---------------- */

/* 매 요청마다 받아오면 느리니 잠깐 캐시한다. */
function capacities_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('caps');
  if (hit) return JSON.parse(hit);

  var caps = {};
  try {
    var res = UrlFetchApp.fetch(EVENTS_URL + '?t=' + Date.now(), { muteHttpExceptions: true });
    if (res.getResponseCode() === 200) {
      var data = JSON.parse(res.getContentText());
      (data.events || []).forEach(function (ev) {
        caps[ev.id] = {
          capacity: ev.capacity || 0,
          title: ev.title || '',
          status: ev.status || 'auto',
          date: ev.date || '',
          type: ev.type || '',
          kind: ev.kind || '', time: ev.time || '', place: ev.place || '', host: ev.host || '',
          openAt: ev.openAt || '',        // 모집 예정(status 'soon')인 모임의 모집 시작일
          noWait: ev.wait === false,      // 대기 신청을 받지 않는 모임(호스트 전용 등)
          /* 카톡으로 이미 확정된 인원(taken, 예전 형식은 attendees). 이들이 먼저 신청한
             것이므로 순번을 셀 때 반드시 앞에 놓아야 화면과 숫자가 맞는다. */
          seedCount: typeof ev.taken === 'number' ? ev.taken : (ev.attendees || []).length
        };
      });
    }
  } catch (err) {
    /* 정원표를 못 받아도 접수는 계속된다 — 정원 없는 모임처럼 처리한다. */
  }
  cache.put('caps', JSON.stringify(caps), 60);
  return caps;
}

/* 한 이벤트의 접수 명단을 순서대로. */
function rosterOf_(eventId, all) {
  return (all || rows_())
    .filter(function (r) { return String(r[COL.eventId]) === String(eventId); })
    .map(function (r) {
      return { at: r[COL.at], name: String(r[COL.name]), key: key_(r[COL.name], r[COL.phone]) };
    });
}

/* ------------------------------------------------------------------ *
 * GET — 공개. 인원수만 나간다(이름 없음).
 *   ?action=list                     모든 이벤트의 명단
 *   ?action=phones&key=ADMIN_KEY     관리자 전용, 뒷자리·닉네임 포함
 * ------------------------------------------------------------------ */

function doGet(e) {
  var params = (e && e.parameter) || {};
  var action = params.action || 'list';
  if (action === 'phones') {
    var index = indexKeys_();
    /* 예전 신청자 조회 키(ADMIN_KEY) 또는 관리자 비밀번호(INDEX_ADMIN_KEY) 둘 다 받는다. */
    var k = adminKey_(), k2 = prop_('INDEX_ADMIN_KEY'), pk = String(params.key || '');
    if (!pk || !((k && pk === k) || (k2 && pk === k2))) {
      return json_({ ok: false, error: 'not authorized' });
    }
    var full = {};
    rows_().forEach(function (r) {
      var id = String(r[COL.eventId]);
      if (!full[id]) full[id] = [];
      full[id].push({
        name: String(r[COL.name]),
        phone: last4_(r[COL.phone]),
        kakao: String(r[COL.kakao] || ''),
        verified: !!index[key_(r[COL.name], r[COL.phone])],
        at: r[COL.at] ? new Date(r[COL.at]).toISOString() : ''
      });
    });
    return json_({ ok: true, signups: full });
  }

  /* 캘린더 구독(구글·애플 캘린더가 주기적으로 읽는다). 공개된 예정 모임만. */
  if (action === 'ics') return ContentService.createTextOutput(calendarIcs_()).setMimeType(ContentService.MimeType.ICAL);

  if (action !== 'list') return json_({ ok: false, error: 'unknown action' });

  /* 지난 모임의 명단은 공개 응답에 싣지 않는다(관리자 조회 ?action=phones 에는 그대로 있다). */
  var caps = capacities_();
  var today = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd');
  var out = {};
  rows_().forEach(function (r) {
    var id = String(r[COL.eventId]);
    if (caps[id] && caps[id].date && caps[id].date < today) return;
    if (!out[id]) out[id] = [];
    /* 공개 응답에는 이름도 싣지 않는다 — 화면은 인원수만 보여준다(2026-12).
       이름·뒷자리·닉네임은 관리자 조회(?action=phones)에만 있다. */
    out[id].push({});
  });
  return json_({ ok: true, signups: out });
}

/* ------------------------------------------------------------------ *
 * POST — 신청 접수.  { action:'signup', eventId, name, phone, kakao }
 * ------------------------------------------------------------------ */

function doPost(e) {
  var body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: '요청을 읽지 못했습니다.' });
  }

  if (body.action === 'index') return indexPost_(body);
  if (body.action !== 'signup') return json_({ ok: false, error: 'unknown action' });

  var eventId = String(body.eventId || '').trim();
  var name = String(body.name || '').trim().slice(0, 20);
  /* 뒷자리 4자리만 받는다. 예전 화면이 전체 번호를 보내도 끝 네 자리만 남긴다. */
  var digits = String(body.phone || '').replace(/[^0-9]/g, '');
  var phone = digits.slice(-4);
  var kakao = String(body.kakao || '').trim().slice(0, 30);

  if (!eventId) return json_({ ok: false, error: '어느 모임인지 알 수 없습니다.' });
  if (name.length < 2) return json_({ ok: false, error: '이름을 두 글자 이상 입력해 주세요.' });
  if (!(digits.length === 4 || digits.length === 10 || digits.length === 11)) {
    return json_({ ok: false, error: '휴대폰 번호 뒷자리 4자리를 입력해 주세요.' });
  }
  if (!kakao) return json_({ ok: false, error: '카카오톡 닉네임을 입력해 주세요.' });

  /* 동시에 두 명이 마지막 자리를 누르면 순번이 겹친다. 한 줄로 세운다. */
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (err) {
    return json_({ ok: false, error: '잠시 뒤 다시 시도해 주세요.' });
  }

  try {
    var caps = capacities_();
    var meta = caps[eventId];

    if (meta && meta.status === 'closed') {
      return json_({ ok: false, error: '마감된 모임입니다.' });
    }
    if (meta && meta.status === 'soon' && !(meta.openAt && meta.openAt <= ymd_(new Date()))) {
      return json_({ ok: false, error: '아직 모집 전입니다.' });
    }
    if (meta && meta.date) {
      var today = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd');
      if (meta.date < today) return json_({ ok: false, error: '이미 지난 모임입니다.' });
    }

    var all = rows_();
    var roster = rosterOf_(eventId, all);

    /* 이름과 뒷자리가 모두 같으면 같은 사람이다. 동명이인은 뒷자리로 갈린다. */
    var me = key_(name, phone);
    for (var i = 0; i < roster.length; i++) {
      if (roster[i].key === me) {
        var at = ((meta && meta.seedCount) || 0) + i + 1;
        return json_({ ok: false, error: '이미 신청하셨습니다 — ' + at + '번째입니다.' });
      }
    }

    /* 정원이 찼으면 여기서는 받지 않는다. 대기는 Index 회원의 '대기 신청'(op waitJoin)으로만 받는다. */
    if (meta && meta.capacity > 0 && ((meta.seedCount || 0) + roster.length) >= meta.capacity) {
      return json_({ ok: false, full: true, error: '방금 정원이 찼습니다. 새로 고침하면 대기 신청을 할 수 있습니다.' });
    }

    sheet_().appendRow([
      new Date(),
      eventId,
      (meta && meta.title) || '',
      name,
      "'" + phone,          // 0123 처럼 0으로 시작해도 날아가지 않게 문자열로 넣는다
      '',
      kakao
    ]);

    var seedCount = (meta && meta.seedCount) || 0;
    return json_({
      ok: true,
      position: seedCount + roster.length + 1,   // 화면에 찍히는 번호와 같은 기준
      waitlisted: false,
      verified: !!indexKeys_()[key_(name, phone)]
    });
  } finally {
    lock.releaseLock();
  }
}

/* ================================================================== *
 * YCLB Index — 회원명부 열람
 *
 * 명부 화면(yclb-index.html)에는 데이터가 없다. 이 스크립트가 본인 확인을 한
 * 사람에게만 명부를 내려준다.
 *
 *   본인 확인: Index 신청서에 적은 이름 + 휴대폰 뒷자리 4자리 + 이메일이
 *             모두 같고, 두 동의 문항에 동의한 행이 있을 때만 통과.
 *   명부 내용: Index 신청자 = 공개 항목 전체(이메일·휴대폰·거주지 제외)
 *             그 외 가입자 = 성 + ** , 소속, 산업
 *   같은 사람: 휴대폰 번호가 같으면 같은 사람. Index 신청자는 가입 명단에서 뺀다.
 *
 * 스크립트 속성 (⚙️ 프로젝트 설정 → 스크립트 속성):
 *   INDEX_SHEET_ID    Index 신청서 응답 스프레드시트 ID  (주소의 /d/ 와 /edit 사이)
 *   MEMBERS_SHEET_ID  가입 신청서 응답 스프레드시트 ID
 *   INDEX_ADMIN_KEY   명부 관리자 비밀번호 (호스트 체크용)
 *   INDEX_SECRET      비워 두면 처음 실행 때 자동으로 만든다. 바꾸면 모두 다시 로그인해야 한다.
 *   NOTION_TOKEN      (선택) Notion 통합 토큰. 넣으면 Notion 'Host Tracker'를 5분마다 읽어
 *                     HOST 배지와 HOST 기록을 자동으로 만든다. 없으면 index_hosts 체크를 쓴다.
 *   NOTION_DB_ID      (선택) Host Tracker 데이터베이스 ID. 비우면 기본값.
 *
 * 가입 신청서 응답 스프레드시트에 탭 두 개가 자동으로 생긴다(응답 탭은 건드리지 않는다):
 *   index_hosts  호스트 경험자(수동). NOTION_TOKEN 이 없을 때만 쓴다.
 *   index_insight INSIGHT 배지(인사이트 세션 진행자). 관리자 모드에서 체크하면 여기 쌓인다.
 *   host_log     Notion Host Tracker 사본. 동기화 때마다 다시 쓴다(Notion이 원본, 여기선 고치지 않는다).
 *   org_map      가입 신청서 '소속' 원문 → 화면에 보일 소속 / 산업.
 *                처음 보는 소속은 '표시 소속'이 빈 채로 자동 추가되고, 채울 때까지 숨긴다.
 *                (소속 칸에 실명을 같이 적는 사람이 있어서다.)
 * ================================================================== */

var IDX_HOSTS_SHEET = 'index_hosts';
var IDX_HOSTS_HEADERS = ['이름', '휴대폰', '체크 시각'];
var IDX_INSIGHT_SHEET = 'index_insight';
var IDX_HOSTLOG_SHEET = 'host_log';
var IDX_HOSTLOG_HEADERS = ['날짜', '모임 이름', '호스트 (Notion 표기)', '형태', '가져온 시각'];
var NOTION_DB_DEFAULT = '2ea8f1dcccae804ba576d5f51eb202c5';
var NOTION_DS_DEFAULT = '2ea8f1dc-ccae-808e-8f1a-000bf55d8a3e';
/* 회원이 고른 '나의 위치 표시'. 없으면 근무지 기준. 거주지는 회원이 노출을 고른 경우에만 화면으로 나간다. */
var IDX_PREFS_SHEET = 'index_prefs';
var IDX_PREFS_HEADERS = ['이름', '휴대폰', '위치 표시 (work/home/both)', '변경 시각'];
var IDX_LOC = { work: 1, home: 1, both: 1 };
var IDX_ORGMAP_SHEET = 'org_map';
var IDX_ORGMAP_HEADERS = ['소속 원문', '표시 소속 (비우면 숨김)', '산업', '추가된 시각'];
/* 로그인 유지 기간. 쓰는 동안은 하루에 한 번 새 토큰으로 바꿔 주므로(renew_), 이 기간 내내 안 쓴 기기만 로그아웃된다. */
var IDX_TOKEN_DAYS = 60;
/* 명부를 서버 캐시에 미리 만들어 두는 시간. 5분마다 도는 트리거(installIndexRefresh)가
   다시 채우므로, 로그인은 시트를 읽지 않고 캐시에서 바로 답한다. */
var IDX_CACHE_SEC = 600;
var IDX_EMPTY = { '': 1, '-': 1, 'na': 1, 'n/a': 1, '없음': 1, '네': 1, 'x': 1, '비공개': 1, 'none': 1 };

function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k) || ''; }

/* ------------------------------------------------------------------ *
 * 큰 값 캐시. CacheService 는 값 하나가 100KB(바이트)까지라, 한글이 많은 명부는
 * 통째로 넣으면 조용히 실패해 매 로그인마다 시트를 다시 읽었다(로그인이 느린 주원인).
 * 조각으로 나눠 넣고, 판(version) 번호로 묶어 읽는 도중 새 판과 섞이지 않게 한다.
 * 5분 트리거가 늘 새로 채우므로 보관 시간은 길게(6시간) 둬 비는 순간이 없게 한다.
 * ------------------------------------------------------------------ */
var BIG_TTL = 21600, BIG_CHUNK = 30000;   // 글자 3만 개 ≈ 최대 90KB
function bigGet_(key) {
  var c = CacheService.getScriptCache(), v = c.get(key + ':v');
  if (!v) return null;
  var parts = v.split('|'), n = Number(parts[1]), keys = [];
  for (var i = 0; i < n; i++) keys.push(key + ':' + parts[0] + ':' + i);
  var got = c.getAll(keys), s = '';
  for (var j = 0; j < n; j++) { if (got[keys[j]] == null) return null; s += got[keys[j]]; }
  try { return JSON.parse(s); } catch (err) { return null; }
}
function bigPut_(key, obj) {
  var c = CacheService.getScriptCache(), s = JSON.stringify(obj);
  var ver = String(Date.now()), n = Math.max(1, Math.ceil(s.length / BIG_CHUNK)), vals = {};
  for (var i = 0; i < n; i++) vals[key + ':' + ver + ':' + i] = s.substr(i * BIG_CHUNK, BIG_CHUNK);
  try {
    c.putAll(vals, BIG_TTL);
    c.put(key + ':v', ver + '|' + n, BIG_TTL);   // 조각을 다 넣은 뒤에 판 번호를 바꾼다
  } catch (err) { /* 캐시가 가득 차도 동작은 한다(느릴 뿐) */ }
}
function bigDel_(key) { CacheService.getScriptCache().remove(key + ':v'); }

function idxSecret_() {
  var s = prop_('INDEX_SECRET');
  if (!s) {
    s = Utilities.getUuid() + Utilities.getUuid();
    PropertiesService.getScriptProperties().setProperty('INDEX_SECRET', s);
  }
  return s;
}

function hmac_(text) {
  var raw = Utilities.computeHmacSha256Signature(text, idxSecret_());
  return Utilities.base64EncodeWebSafe(raw).replace(/=+$/, '');
}

/* 휴대폰 전체 번호(숫자만). +82, 앞자리 0 빠짐을 되살린다. */
function phoneDigits_(v) {
  var d = String(v == null ? '' : v).replace(/[^0-9]/g, '');
  if (d.indexOf('82') === 0) d = '0' + d.slice(2);
  if (d.length === 10 && d.indexOf('10') === 0) d = '0' + d;
  return d;
}

/* 사람 id: 휴대폰 번호의 HMAC. 화면에는 번호 대신 이 값만 나간다. */
function personId_(phone, fallback) {
  var d = phoneDigits_(phone);
  return hmac_(d ? 'p:' + d : 'f:' + fallback).slice(0, 16);
}

function clean_(v) {
  var s = String(v == null ? '' : v).trim();
  return IDX_EMPTY[s.toLowerCase()] ? '' : s;
}
/* '(비공개) ...' 처럼 적은 칸은 통째로 숨긴다. */
function priv_(v) { var s = clean_(v); return s.indexOf('비공개') >= 0 ? '' : s; }

function igId_(v) {
  var s = clean_(v).replace(/^@/, '');
  var m = s.match(/instagram\.com\/([^\/?#]+)/);
  if (m) return m[1];
  return /^[A-Za-z0-9._]{1,30}$/.test(s) ? s : '';
}

function linkedin_(v) {
  var s = clean_(v);
  if (s.indexOf('linkedin.com/') < 0) return '';
  s = s.split('?')[0].replace(/\/+$/, '');
  return /^https?:\/\//.test(s) ? s : 'https://' + s;
}

function nick_(v, name) {
  var s = clean_(v);
  if (!s || s === name) return '';
  if (s.indexOf('->') >= 0) s = s.split('->').pop().trim();
  return s === name ? '' : s;
}

function multi_(v) {
  return clean_(v).split(',').map(function (x) { return x.trim(); }).filter(String);
}

function mask_(name) {
  var s = String(name || '').trim();
  return s ? s.charAt(0).toUpperCase() + '**' : '';
}

function consented_(v) { return String(v || '').indexOf('동의') >= 0; }

/* 머리글로 열 찾기. 공백 무시, 앞에서부터 처음 맞는 열. */
function colOf_(head, words) {
  var norm = head.map(function (h) { return String(h || '').replace(/\s+/g, '').toLowerCase(); });
  for (var j = 0; j < words.length; j++) {
    for (var i = 0; i < norm.length; i++) if (norm[i].indexOf(words[j]) >= 0) return i;
  }
  return -1;
}

/* 응답 탭: 이 스크립트가 만든 탭(org_map, index_hosts)을 뺀 첫 탭.
   withColors 면 셀 배경색도 함께 읽는다(가입 신청서의 부적격 표시용). */
function readSheet_(id, withColors) {
  if (!id) return null;
  var sh = SpreadsheetApp.openById(id).getSheets().filter(function (s) {
    var n = s.getName();
    return [IDX_ORGMAP_SHEET, IDX_HOSTS_SHEET, IDX_PREFS_SHEET, IDX_INSIGHT_SHEET, IDX_HOSTLOG_SHEET,
      IDX_OPEN_SHEET, BOARD_SHEET, REPLY_SHEET, PERK_SHEET, PROPOSE_SHEET, SITE_SHEET, REQ_SHEET, WAIT_SHEET, STAT_SHEET, TK_SHEET, TK_OUT, GATE_SHEET].indexOf(n) < 0;
  })[0];
  if (!sh) return { head: [], rows: [] };
  var last = sh.getLastRow(), width = sh.getLastColumn();
  if (last < 1 || width < 1) return { head: [], rows: [] };
  var range = sh.getRange(1, 1, last, width);
  var all = range.getValues();
  var out = { head: all[0], rows: all.slice(1) };
  if (withColors) out.colors = range.getBackgrounds().slice(1);
  return out;
}

/* 운영 탭은 가입 신청서 응답 스프레드시트에 둔다. 맨 뒤에 붙인다. */
function tab_(name, headers) {
  var ss = SpreadsheetApp.openById(prop_('MEMBERS_SHEET_ID'));
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name, ss.getSheets().length);
    sh.appendRow(headers);
    sh.setFrozenRows(1);
  }
  return sh;
}

/* Index 신청자 목록. 로그인·토큰 확인·명부 만들기가 모두 이걸 쓰므로 1분 캐시한다.
   (스크립트 캐시는 서버 안에만 있다. 화면으로 나가지 않는다.) */
function indexPeople_() {
  var hit = bigGet_('indexPeople');
  if (hit) return hit;
  var people = indexPeopleFromSheet_();
  bigPut_('indexPeople', people);
  return people;
}

/* Index 신청서 응답 → 동의한 사람만, 같은 번호는 최신 응답으로. 확인 전 신청은 뺀다(gateScan_). */
function indexPeopleFromSheet_() { return indexScan_().people; }
function indexScan_() {
  var data = readSheet_(prop_('INDEX_SHEET_ID'));
  if (!data) return { people: [], held: [], auto: [] };
  var h = data.head, C = {
    ts: colOf_(h, ['timestamp', '타임스탬프']), name: colOf_(h, ['이름(실명)', '이름']),
    nick: colOf_(h, ['카카오톡닉네임']), email: colOf_(h, ['이메일']), phone: colOf_(h, ['휴대폰']),
    org: colOf_(h, ['소속기업', '소속']), dept: colOf_(h, ['부서또는', '부서']), title: colOf_(h, ['직책']),
    ind: colOf_(h, ['산업/업종', '산업']), job: colOf_(h, ['직무분야', '직무']), work: colOf_(h, ['근무지']), home: colOf_(h, ['거주지']),
    li: colOf_(h, ['linkedin']), ig: colOf_(h, ['인스타그램']), want: colOf_(h, ['네트워킹하고']),
    give: colOf_(h, ['도움이나가치', '도움']), c1: colOf_(h, ['정보공개동의']), c2: colOf_(h, ['개인정보수집']),
    src: colOf_(h, ['소스']), scope: colOf_(h, ['공개범위'])
  };
  var g = function (r, k) { return C[k] >= 0 ? r[C[k]] : ''; };
  var list = [];
  data.rows.forEach(function (r) {
    var name = clean_(g(r, 'name'));
    /* 가입 신청서에서 옮겨 온 줄은 동의 칸이 비어 있다. 거기서 '전체 공개'를 고른 것을 명부 공개 동의로 본다(2026-12 관리자 결정). */
    var joined = String(g(r, 'src')).trim() === '가입 신청서' && String(g(r, 'scope')).trim().indexOf('전체 공개') === 0;
    if (!name || !(joined || (consented_(g(r, 'c1')) && consented_(g(r, 'c2'))))) return;
    var phone = phoneDigits_(g(r, 'phone'));
    var email = String(g(r, 'email') || '').trim().toLowerCase();
    list.push({
      _ts: g(r, 'ts'), at: day_(g(r, 'ts')), _phone: phone, _email: email,   // at: 등록·수정한 날(새 소식·NEW 표시)
      id: personId_(phone, 'e:' + email),
      name: name, nick: nick_(g(r, 'nick'), name), org: clean_(g(r, 'org')),
      dept: priv_(g(r, 'dept')), title: priv_(g(r, 'title')),
      ind: clean_(g(r, 'ind')) || '기타', job: clean_(g(r, 'job')) || '기타', work: clean_(g(r, 'work')),
      _home: clean_(g(r, 'home')),   // 밑줄로 시작하는 값은 그대로는 화면에 나가지 않는다
      li: linkedin_(g(r, 'li')), ig: igId_(g(r, 'ig')), want: multi_(g(r, 'want')), give: clean_(g(r, 'give'))
    });
  });
  return gateScan_(list);
}

/* ------------------------------------------------------------------ *
 * Index 신청 확인: 가입이 확인된 사람만 명부를 연다(2026-12-31부터의 신청).
 *   바로 통과: GATE_FROM 전에 낸 신청 / 이미 통과한 사람의 수정본(번호와 이메일이 같음) /
 *             가입 신청서의 상태가 '가입완료'이고 이름·번호가 같은 사람.
 *   나머지는 관리자 페이지 '회원 기록'에서 승인할 때까지 명부에 없는 것과 같다.
 *   이미 있는 회원의 번호에 다른 이메일을 적은 신청도 기다린다. 그동안 원래 정보는 그대로 쓴다.
 *   처리 기록은 index_gate 탭(신청 키 = 번호와 이메일의 HMAC). 마지막 줄이 지금 상태다.
 * ------------------------------------------------------------------ */
var GATE_FROM = '2026-12-31T20:30:00+09:00';
var GATE_SHEET = 'index_gate', GATE_HEADERS = ['시각', '신청 키', '이름', '처리'];

function gateLog_() {
  var sh = tab_(GATE_SHEET, GATE_HEADERS), last = sh.getLastRow(), map = {};
  if (last >= 2) sh.getRange(2, 1, last - 1, 4).getValues().forEach(function (r) { if (r[1]) map[String(r[1])] = String(r[3]); });
  return map;
}
/* 가입 신청서: 번호 → 이름들과 마지막 상태, 이름 → 같은 이름의 신청(관리자가 판단할 때 보는 힌트). */
function gateJoin_() {
  var data = readSheet_(prop_('MEMBERS_SHEET_ID')), out = { phone: {}, name: {} };
  if (!data) return out;
  var cSt = colOf_(data.head, ['상태']), cName = colOf_(data.head, ['성함', '이름']), cPhone = colOf_(data.head, ['휴대폰']);
  if (cSt < 0 || cName < 0 || cPhone < 0) return out;
  data.rows.forEach(function (r) {
    var n = normName_(r[cName]), d = phoneDigits_(r[cPhone]), st = String(r[cSt] || '').trim();
    if (!n) return;
    if (d) { var x = out.phone[d] = out.phone[d] || { names: {}, st: '' }; x.names[n] = 1; if (st) x.st = st; }
    out.name[n] = { st: st || (out.name[n] || {}).st || '', tail: d.slice(-4) };
  });
  return out;
}
function gateScan_(list) {
  var from = new Date(GATE_FROM).getTime(), byKey = {}, held = {}, auto = [], log = null, join = null, bad = false;
  var at = function (p) { return new Date(p._ts).getTime() || 0; };
  list.map(function (p, i) { return [p, i]; }).sort(function (a, b) { return at(a[0]) - at(b[0]) || a[1] - b[1]; }).forEach(function (x) {
    var p = x[0], k = p._phone || ('e:' + p._email), cur = byKey[k];
    if (at(p) < from || (cur && cur._email === p._email)) { byKey[k] = p; return; }
    var gk = hmac_('g:' + p._phone + '|' + p._email).slice(0, 16), j = null, st = '', why = '';
    try {   // 새 신청이 있을 때만 두 탭을 읽는다. 못 읽으면 열지 않고 다음 차례에 다시 본다
      log = log || gateLog_(); st = log[gk] || '';
      if (st !== '승인' && st !== '자동') { join = join || gateJoin_(); j = p._phone ? join.phone[p._phone] : null; }
    } catch (err) { bad = true; }
    var same = !!(j && j.names[normName_(p.name)]), nm = join && join.name[normName_(p.name)];
    if (!bad && !st.replace('대기', '') && !cur && same && j.st === '가입완료') { auto.push({ k: gk, name: p.name }); st = '자동'; }
    if (st === '승인' || st === '자동') { byKey[k] = p; delete held[gk]; return; }
    if (cur) why = '이미 있는 회원(' + cur.name + ')과 번호가 같고 이메일이 다릅니다';
    else if (j) why = (same ? '가입 신청 상태: ' + (j.st || '비어 있음') : '번호는 같고 이름이 다른 가입 신청이 있습니다') + (same ? '' : ' (상태: ' + (j.st || '비어 있음') + ')');
    else if (nm) why = '번호가 같은 가입 신청이 없습니다. 같은 이름의 신청은 있습니다 (상태: ' + (nm.st || '비어 있음') + ', 뒷자리 ' + (nm.tail || '없음') + ')';
    else why = '가입 신청 기록이 없습니다';
    held[gk] = { k: gk, name: p.name, org: p.org, title: p.title || p.dept, at: p.at, tail: p._phone.slice(-4), _email: p._email, why: why, st: st === '거절' ? '거절' : '대기', seen: !!st };
  });
  return { people: Object.keys(byKey).map(function (k) { return byKey[k]; }), held: Object.keys(held).map(function (k) { return held[k]; }), auto: auto, bad: bad };
}
function gateWrite_(k, name, st) { tab_(GATE_SHEET, GATE_HEADERS).appendRow([new Date(), k, name, st]); }
/* 명부를 다시 읽어 캐시에 넣는다. 확인 자료를 못 읽었으면 지난 명부를 그대로 쓴다. 잠금을 잡은 곳에서만 부른다. */
function gateRefresh_() {
  var sc = indexScan_();
  if (sc.bad && bigGet_('indexPeople')) return sc;
  bigPut_('indexPeople', sc.people); bigPut_('indexHeld', sc.held);
  return sc;
}
/* 새 신청을 기록하고, 확인이 필요한 신청은 관리자에게 한 번 알린다. */
function gateTick_(sc) {
  if (sc.bad) return;
  sc.auto.forEach(function (x) { gateWrite_(x.k, x.name, '자동'); });
  sc.held.filter(function (h) { return !h.seen; }).forEach(function (h) {
    gateWrite_(h.k, h.name, '대기');
    var to = Session.getEffectiveUser().getEmail(); if (!to) return;
    var title = h.name + ' 님의 Index 신청을 확인해 주세요', foot = '승인하기 전에는 이 신청으로 로그인할 수 없습니다.';
    var rows = [['이름', h.name], ['소속', [h.org, h.title].filter(String).join(' · ') || '없음'], ['뒷자리', h.tail || '없음'], ['확인할 점', h.why]], btn = [['관리자 페이지에서 확인하기', SITE_URL + '/admin#rec', true]];
    var m = { to: to, subject: '[YCLB Index] ' + title, body: reqText_(title, rows, '', btn, foot), htmlBody: reqHtml_(title, rows, '', btn, foot, '관리자 확인 · INDEX') };
    if (!mail_(m)) try { MailApp.sendEmail(m); } catch (err) { /* 관리자 페이지에는 남아 있다 */ }
  });
}
/* 관리자 화면용: 이메일은 가려서 보낸다. */
function gateList_(held) {
  return (held || bigGet_('indexHeld') || indexScan_().held).map(function (h) {
    return { k: h.k, name: h.name, org: h.org, title: h.title, at: h.at, tail: h.tail, em: maskEmail_(h._email), why: h.why, st: h.st };
  });
}
function gateSet_(body) {
  if (!adminOk_(body.adminKey)) return json_(ADMIN_FAIL);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var hit = indexScan_().held.filter(function (h) { return h.k === String(body.k || ''); })[0];
    if (!hit) return json_({ ok: false, error: '이미 처리했거나 없는 신청입니다. 새로고침해 주세요.' });
    gateWrite_(hit.k, hit.name, body.on ? '승인' : '거절');
    SpreadsheetApp.flush();
    var sc = gateRefresh_();
    if (body.on) buildIndexPayload_();
    return json_({ ok: true, gate: gateList_(sc.held), note: hit.name + ' 님의 신청을 ' + (body.on ? '승인했습니다. 지금부터 로그인할 수 있습니다.' : '거절했습니다.') });
  } finally { lock.releaseLock(); }
}


function orgMap_() {
  var sh = tab_(IDX_ORGMAP_SHEET, IDX_ORGMAP_HEADERS);
  var last = sh.getLastRow(), map = {};
  if (last >= 2) {
    sh.getRange(2, 1, last - 1, 3).getValues().forEach(function (r) {
      var raw = String(r[0] || '').trim();
      if (raw) map[raw] = { org: String(r[1] || '').trim(), ind: String(r[2] || '').trim() };
    });
  }
  return { sheet: sh, map: map };
}

/* 가입 신청서에서 이름 칸을 빨강·주황(연한 주황 포함)으로 칠한 행은 부적격 — 명부에서 뺀다.
   노랑·초록·흰색은 그대로 둔다. 판단은 색상환 각도로 한다(빨강~주황 = 0~40°, 330~360°). */
function isRejectColor_(hex) {
  var m = String(hex || '').match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return false;
  var r = parseInt(m[1], 16) / 255, g = parseInt(m[2], 16) / 255, b = parseInt(m[3], 16) / 255;
  var max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d < 0.08) return false;                       // 흰색·회색·검정
  var h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return h <= 40 || h >= 330;           // 노랑(약 45°) 은 제외
}

/* 가입 신청서 응답 → Index 신청자와 부적격자를 뺀 나머지. 같은 번호는 최신 응답으로. */
function joinPeople_(indexPhones) {
  var data = readSheet_(prop_('MEMBERS_SHEET_ID'), true);
  if (!data) return [];
  var h = data.head;
  var cTs = colOf_(h, ['timestamp', '타임스탬프']), cName = colOf_(h, ['성함', '이름']);
  var cPhone = colOf_(h, ['휴대폰']), cOrg = colOf_(h, ['소속']);
  var latest = {}, rejected = {};
  data.rows.forEach(function (r, i) {
    var name = String(r[cName] || '').trim();
    if (!name) return;
    var phone = phoneDigits_(r[cPhone]);
    var key = phone || ('n:' + name);
    var prev = latest[key];
    if (!prev || new Date(r[cTs]) >= new Date(prev[cTs])) {
      latest[key] = r;
      /* 같은 사람이 다시 신청했다면 가장 최근 응답의 색을 따른다. */
      rejected[key] = data.colors ? isRejectColor_(data.colors[i][cName]) : false;
    }
  });
  var om = orgMap_(), unknown = [];
  var out = Object.keys(latest).filter(function (k) { return !indexPhones[k] && !rejected[k]; }).map(function (k) {
    var r = latest[k], raw = cOrg >= 0 ? String(r[cOrg] || '').trim() : '';
    var m = raw ? om.map[raw] : null;
    if (raw && !m) { unknown.push(raw); om.map[raw] = m = { org: '', ind: '' }; }
    /* _name 은 HOST 이름 연결에만 쓰고 화면으로는 내보내지 않는다. */
    return { id: personId_(phoneDigits_(r[cPhone]), k), mask: mask_(r[cName]), org: m ? m.org : '', ind: m && m.org ? m.ind : '', _name: String(r[cName] || '').trim(), _tail: last4_(r[cPhone]) };
  });
  if (unknown.length) {
    var now = new Date();
    om.sheet.getRange(om.sheet.getLastRow() + 1, 1, unknown.length, 4)
      .setValues(unknown.map(function (u) { return [u, '', '', now]; }));
  }
  return out;
}

function prefPhones_() {
  var sh = tab_(IDX_PREFS_SHEET, IDX_PREFS_HEADERS);
  var last = sh.getLastRow(), map = {};
  if (last >= 2) sh.getRange(2, 1, last - 1, 3).getValues().forEach(function (r) {
    var d = phoneDigits_(r[1]), v = String(r[2] || '').trim();
    if (d && IDX_LOC[v]) map[d] = v;
  });
  return map;
}

function hostPhones_(sheetName) {
  var sh = tab_(sheetName || IDX_HOSTS_SHEET, IDX_HOSTS_HEADERS);
  var last = sh.getLastRow(), set = {};
  if (last >= 2) sh.getRange(2, 1, last - 1, 2).getValues().forEach(function (r) {
    var d = phoneDigits_(r[1]); if (d) set[d] = 1;
  });
  return set;
}

/* ------------------------------------------------------------------ *
 * HOST 기록 — Notion 'Host Tracker'가 원본
 *
 *   syncHostLog: Notion을 읽어 host_log 탭에 사본을 쓴다(5분 트리거가 부른다).
 *   이름 연결:   Notion '호스트' 값과 명부의 실명(또는 카톡 닉네임)이 하나로만 맞으면 자동 연결.
 *               동명이인은 Notion에 '김지훈 (오라클)'처럼 괄호에 소속(또는 닉네임)을 적으면 갈린다.
 *               '정다운 (Amy)'처럼 같은 이름이 한 명뿐이면 괄호는 무시한다.
 *   공개 범위:   HOST 배지는 모두에게, 모임 기록은 본인과 관리자에게만.
 *               본인이 호스트 프로필을 공개하면(host_profiles) 연 모임의 이름·날짜가 로그인한 회원에게 보인다.
 * ------------------------------------------------------------------ */

function notionText_(p) {
  var arr = (p && (p.title || p.rich_text)) || [];
  return arr.map(function (t) { return t.plain_text || ''; }).join('').trim();
}
function notionSelect_(p) { return p && p.select && p.select.name ? String(p.select.name).trim() : ''; }

/* Notion API로 모든 행을 읽는다. 새 API(data source) → 안 되면 옛 API(database) 순서로 시도. */
function notionRows_() {
  var token = prop_('NOTION_TOKEN');
  if (!token) return null;
  var tries = [
    { url: 'https://api.notion.com/v1/data_sources/' + (prop_('NOTION_DS_ID') || NOTION_DS_DEFAULT) + '/query', ver: '2025-09-03' },
    { url: 'https://api.notion.com/v1/databases/' + (prop_('NOTION_DB_ID') || NOTION_DB_DEFAULT) + '/query', ver: '2022-06-28' }
  ];
  var lastErr = '';
  for (var t = 0; t < tries.length; t++) {
    var rows = [], cursor = null, ok = true;
    for (var page = 0; page < 50; page++) {
      var payload = { page_size: 100 };
      if (cursor) payload.start_cursor = cursor;
      var res = UrlFetchApp.fetch(tries[t].url, {
        method: 'post', contentType: 'application/json', muteHttpExceptions: true, payload: JSON.stringify(payload),
        headers: { Authorization: 'Bearer ' + token, 'Notion-Version': tries[t].ver }
      });
      if (res.getResponseCode() !== 200) { ok = false; lastErr = res.getResponseCode() + ' ' + res.getContentText().slice(0, 200); break; }
      var j = JSON.parse(res.getContentText());
      (j.results || []).forEach(function (r) {
        var p = r.properties || {};
        var d = p['날짜'] && p['날짜'].date && p['날짜'].date.start ? String(p['날짜'].date.start).slice(0, 10) : '';
        var row = { d: d, t: notionText_(p['모임 이름']), h: notionSelect_(p['호스트']), k: notionSelect_(p['형태']) };
        if (row.d && row.t && row.h) rows.push(row);
      });
      if (!j.has_more) break;
      cursor = j.next_cursor;
    }
    if (ok) return rows;
  }
  throw new Error('Notion 읽기 실패: ' + lastErr);
}

/* 5분 트리거가 부른다. 편집기에서 직접 [실행]해도 된다. */
function syncHostLog() {
  var props = PropertiesService.getScriptProperties();
  try {
    var rows = notionRows_();
    if (!rows) return 0;
    var key = function (r) { return [r.d, r.t, r.h, r.k].join('\u0001'); };
    rows.sort(function (a, b) { var x = key(a), y = key(b); return x < y ? -1 : x > y ? 1 : 0; });   // 순서가 늘 같아야 바뀐 것만 다시 쓴다
    var sh = tab_(IDX_HOSTLOG_SHEET, IDX_HOSTLOG_HEADERS);
    var last = sh.getLastRow();
    var old = last >= 2 ? sh.getRange(2, 1, last - 1, 4).getDisplayValues().map(function (r) { return r.join('\t'); }).join('\n') : '';
    var now = rows.map(function (r) { return [r.d, r.t, r.h, r.k].join('\t'); }).join('\n');
    if (old !== now) {
      if (last >= 2) sh.getRange(2, 1, last - 1, 5).clearContent();
      if (rows.length) {
        sh.getRange(2, 1, rows.length, 1).setNumberFormat('@');
        var at = new Date();
        sh.getRange(2, 1, rows.length, 5).setValues(rows.map(function (r) { return [r.d, r.t, r.h, r.k, at]; }));
      }
    }
    bigPut_('hostLog', rows);   // 명부는 refreshIndexCache 가 이어서 다시 만든다
    props.setProperty('NOTION_SYNCED_AT', new Date().toISOString());
    props.deleteProperty('NOTION_LAST_ERROR');
    return rows.length;
  } catch (err) {
    props.setProperty('NOTION_LAST_ERROR', String(err && err.message || err).slice(0, 300));
    return -1;   // 실패해도 host_log 의 지난 사본으로 계속 보여 준다
  }
}

/* host_log 사본. NOTION_TOKEN 이 없으면 null(수동 체크 방식). */
function hostLog_() {
  if (!prop_('NOTION_TOKEN')) return null;
  var hit = bigGet_('hostLog');
  if (hit) return hit;
  var sh = tab_(IDX_HOSTLOG_SHEET, IDX_HOSTLOG_HEADERS);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var rows = sh.getRange(2, 1, last - 1, 4).getDisplayValues().map(function (r) {
    return { d: String(r[0]).slice(0, 10), t: r[1], h: r[2], k: r[3] };
  }).filter(function (r) { return r.d && r.t && r.h; });
  bigPut_('hostLog', rows);
  return rows;
}

function nkey_(s) { return String(s == null ? '' : s).replace(/\s+/g, '').toLowerCase(); }

/* Notion '호스트' 표기 → 사람 id. 결과: { recs: {id: [기록]}, report: [표기별 연결 상태] } */
/* 관리자가 정한 HOST 이름 연결(스크립트 속성 HOST_MAP, JSON {Notion 표기: 회원 id 또는 '-'}).
   id = 그 회원으로 고정 연결. '-' = 아직 Index 미가입으로 알고 있음(오류로 보이지 않게, 가입하면 자동 연결).
   실제 이름은 저장소에 두지 않으려고 코드가 아니라 스크립트 속성에 둔다. 관리자 페이지에서 고친다. */
function hostRules_() { try { return JSON.parse(prop_('HOST_MAP') || '{}') || {}; } catch (err) { return {}; } }

function hostMatch_(people, guests, log) {
  var cands = people.map(function (p) { return { id: p.id, name: p.name, nick: p.nick, org: p.org, idx: true }; })
    .concat(guests.map(function (g) { return { id: g.id, name: g._name, nick: '', org: g.org, idx: false }; }));
  var labels = {};
  log.forEach(function (r) { labels[r.h] = (labels[r.h] || 0) + 1; });
  var who = {}, report = [], rules = hostRules_();
  Object.keys(labels).forEach(function (L) {
    var m = L.match(/^(.*?)\s*[\(（]([^\)）]*)[\)）]\s*$/);
    var base = nkey_(m ? m[1] : L), q = m ? nkey_(m[2]) : '';
    var hit = cands.filter(function (c) { return nkey_(c.name) === base; });
    if (!hit.length) hit = cands.filter(function (c) { return c.nick && nkey_(c.nick) === base; });
    if (hit.length > 1 && q) {
      var f = hit.filter(function (c) {
        return [c.org, c.nick].some(function (v) { v = nkey_(v); return v && (v.indexOf(q) >= 0 || q.indexOf(v) >= 0); });
      });
      if (f.length) hit = f;
    }
    /* 같은 이름 후보가 모두 같은 소속이면 한 사람(Index 신청과 가입 명단에 따로 있는 경우)으로 본다. */
    if (hit.length > 1) {
      var o0 = nkey_(hit[0].org);
      if (o0 && hit.every(function (c) { return nkey_(c.org) === o0; })) hit = [hit.filter(function (c) { return c.idx; })[0] || hit[0]];
    }
    var rule = rules[L], fixed = false, cand = hit;
    if (rule && rule !== '-') {
      var pin = cands.filter(function (c) { return c.id === rule; });
      if (pin.length) { hit = pin; fixed = true; }
    }
    var st = hit.length === 1 ? 'ok' : hit.length ? 'dup' : 'none';
    if (st !== 'ok' && rule === '-') st = 'wait';
    if (st === 'ok') who[L] = hit[0].id;
    report.push({ label: L, n: labels[L], st: st, id: st === 'ok' ? hit[0].id : '', fixed: fixed,
      who: (fixed ? hit : cand).map(function (c) { return { id: c.id, name: c.idx ? c.name : mask_(c.name), org: c.org || '', idx: c.idx }; }) });
  });
  var recs = {};
  log.forEach(function (r) {
    var id = who[r.h]; if (!id) return;
    (recs[id] = recs[id] || []).push({ d: r.d, t: r.t, k: r.k });
  });
  Object.keys(recs).forEach(function (id) { recs[id].sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : 0; }); });
  var rank = { dup: 0, none: 0, wait: 1, ok: 2 };
  report.sort(function (a, b) { return rank[a.st] - rank[b.st] || b.n - a.n || a.label.localeCompare(b.label); });
  return { recs: recs, report: report };
}

/* HOST 기록(본인·관리자용). 명부를 만들 때 함께 만들어 캐시한다. 화면용 명부에는 들어가지 않는다. */
/* 대표의 호스팅 기록. Notion 표기 '직차'(또는 '직차 (소속)')인 줄을 모은다. ids: 명부에서 그 표기와 연결된 사람. */
var OWNER_REC = '_owner';
function ownerHost_(hs, log) {
  var key = nkey_(prop_('OWNER_HOST') || OWNER_HOST), base = function (L) { return nkey_(String(L).replace(/\s*[\(（].*$/, '')); };
  var list = log.filter(function (r) { return base(r.h) === key; }).map(function (r) { return { d: r.d, t: r.t, k: r.k }; });
  list.sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : 0; });
  var ids = hs.report.filter(function (r) { return r.st === 'ok' && base(r.label) === key; }).map(function (r) { return r.id; });
  return { list: list, ids: ids };
}

function hostState_() {
  var hit = bigGet_('hostState');
  if (hit) return hit;
  buildIndexPayload_();
  return bigGet_('hostState') || { recs: {}, report: [] };
}

function myHost_(id) {
  var st = hostState_(), list = st.recs[id];
  return list && list.length ? { list: list, with: (st.with || {})[id] || null } : null;
}

function hostAdmin_() {
  var st = hostState_();
  return { src: prop_('NOTION_TOKEN') ? 'notion' : 'manual', report: st.report, recs: st.recs, owner: prop_('OWNER_HOST') || OWNER_HOST, ownerId: st.ownerId || '',
    syncedAt: prop_('NOTION_SYNCED_AT'), err: prop_('NOTION_LAST_ERROR'), tk: tkAdmin_() };
}

/* 화면에 내려줄 명부. 캐시해 두고, 호스트를 바꾸거나 트리거가 돌 때 새로 만든다. */
function indexPayload_() {
  return bigGet_('indexPayload') || buildIndexPayload_();
}

function buildIndexPayload_() {
  var people = indexPeople_(), phones = {};
  people.forEach(function (p) { if (p._phone) phones[p._phone] = 1; });
  var guests = joinPeople_(phones);
  /* HOST 배지: Notion 기록이 있으면 그것만으로(기록 = 배지), 없으면 수동 체크(index_hosts). */
  var log = hostLog_(), hostIds = [], pastHostIds = [], hs = { recs: {}, report: [] };
  if (log) {
    hs = hostMatch_(people, guests, log);
    /* HOST: 오늘 기준 최근 12개월 안에 모임을 연 사람(매일 다시 계산). 호스트 유경험자: 한 번이라도 연 사람. */
    var t0 = ymd_(new Date()), from = since12_();
    /* 대표도 다른 호스트와 똑같이 HOST 배지를 받는다. Notion 표기가 명부와 바로 이어지지 않으면
       스크립트 속성 OWNER_ID(관리자 로그인 뒤 My Page를 한 번 열면 자동 기록)로 잇는다. */
    var own = ownerHost_(hs, log), oid = prop_('OWNER_ID') || own.ids[0] || '';
    if (oid && own.list.length && own.ids.indexOf(oid) < 0) {
      var seen = {}, merged = (hs.recs[oid] || []).concat(own.list).filter(function (r) {
        var k = r.d + '|' + r.t; if (seen[k]) return false; seen[k] = 1; return true; });
      merged.sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : 0; });
      hs.recs[oid] = merged;
    }
    Object.keys(hs.recs).forEach(function (id) {
      var done = hs.recs[id].filter(function (r) { return r.d <= t0; });
      if (done.some(function (r) { return r.d >= from; })) hostIds.push(id);
      else if (done.length) pastHostIds.push(id);
    });
    if (own.list.length) hs.recs[OWNER_REC] = own.list;
    hs.ownerId = oid;
  } else {
    var hosts = hostPhones_();
    people.forEach(function (p) { if (p._phone && hosts[p._phone]) hostIds.push(p.id); });
    Object.keys(hosts).forEach(function (d) { if (!phones[d]) hostIds.push(personId_(d)); });
  }
  var ins = hostPhones_(IDX_INSIGHT_SHEET), insIds = [];
  people.forEach(function (p) { if (p._phone && ins[p._phone]) insIds.push(p.id); });
  Object.keys(ins).forEach(function (d) { if (!phones[d]) insIds.push(personId_(d)); });
  var prefs = prefPhones_(), opens = {};
  try { opens = openPhones_(); } catch (err) { /* 탭이 없으면 빈 값 */ }
  if (log) hostAttend_(hs, log);
  var members = people.map(function (p) {
    var o = {}; Object.keys(p).forEach(function (k) { if (k.charAt(0) !== '_') o[k] = p[k]; });
    /* 거주지는 본인이 '거주지' 또는 '둘 다'를 고르고, 거주지를 적은 경우에만 싣는다. */
    var loc = (p._phone && prefs[p._phone]) || 'work';
    if (loc !== 'work' && p._home) { o.loc = loc; o.home = p._home; } else o.loc = 'work';
    if (p._phone && opens[p._phone]) o.open = opens[p._phone];
    return o;
  });
  bigPut_('attPool', attPool_(people, guests));
  guests = guests.map(function (g) { return { id: g.id, mask: g.mask, org: g.org, ind: g.ind }; });
  var core = [], connector = [];
  if (SHOW_CORE) try { core = attStats_().core; } catch (err) { /* 참석 DB 가 아직 없으면 배지 없이 */ }
  try {
    var refs = referrals_(people);
    connector = Object.keys(refs.byId).filter(function (id) { return refs.byId[id] >= 3; });
  } catch (err) { /* 가입 명단을 못 읽으면 배지 없이 */ }
  var payload = { members: members, guests: guests, hosts: hostIds, pastHosts: pastHostIds, core: core, coreOn: SHOW_CORE, connector: connector,
    insight: insIds, hostSrc: log ? 'notion' : 'manual' };
  bigPut_('indexPayload', payload);
  bigPut_('hostState', hs);
  return payload;
}

/* 로그인한 본인의 위치 표시 설정과, 거주지를 적었는지 여부(값은 보내지 않는다). */
function myLoc_(id) {
  var me = null;
  indexPeople_().forEach(function (p) { if (p.id === id) me = p; });
  if (!me) return { loc: 'work', hasHome: false };
  var prefs = prefPhones_();
  return { loc: (me._phone && prefs[me._phone]) || 'work', hasHome: !!me._home };
}

/* ---------------- 로그인 토큰 ---------------- */

function makeToken_(id) {
  var body = id + '.' + (Date.now() + IDX_TOKEN_DAYS * 864e5);
  return body + '.' + hmac_('t:' + body);
}

/* 하루 넘게 지난 토큰이면 새 토큰을 응답에 싣는다(화면이 바꿔 저장한다). checkToken_ 을 통과한 뒤에만 부른다. */
function renew_(obj, token, id) {
  var exp = Number(String(token || '').split('.')[1]);
  if (id && exp && exp - Date.now() < (IDX_TOKEN_DAYS - 1) * 864e5) obj.token = makeToken_(id);
  return obj;
}

/* 서명과 만료를 보고, 지금도 동의한 Index 신청자인지 확인한다. */
function checkToken_(token) {
  var parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  var body = parts[0] + '.' + parts[1];
  if (hmac_('t:' + body) !== parts[2] || Number(parts[1]) < Date.now()) return null;
  /* 명부를 못 읽었을 때(빈 목록) 모두를 로그아웃시키지 않는다. 서명·만료가 맞으면 통과. */
  var people = indexPeople_();
  if (!people.length) return parts[0];
  return people.some(function (p) { return p.id === parts[0]; }) ? parts[0] : null;
}

/* ---------------- 무차별 대입 막기 ---------------- */

function tooMany_(key, limit) {
  return Number(CacheService.getScriptCache().get(key) || 0) >= limit;
}
function bump_(key, seconds) {
  var c = CacheService.getScriptCache();
  c.put(key, String(Number(c.get(key) || 0) + 1), seconds);
}

/* 관리자 비밀번호(스크립트 속성 INDEX_ADMIN_KEY). 틀리면 15분에 5번, 하루 20번에서 잠근다.
   잠기면 맞는 비밀번호도 막히고, 스크립트 주인 메일로 알린다. 같은 틀린 값은 한 번만 센다(지난 탭에 남은 옛 값 때문에 잠기지 않게). */
function adminOk_(key) {
  var k = prop_('INDEX_ADMIN_KEY'), v = String(key || '');
  if (!k || !v) return false;
  if (tooMany_('idxAdminFail', 5) || tooMany_('idxAdminFailDay', 20)) return false;
  if (v === k) return true;
  var c = CacheService.getScriptCache(), seen = 'idxAdminSeen:' + hmac_('a:' + v).slice(0, 12);
  if (c.get(seen)) return false;
  c.put(seen, '1', 900);
  bump_('idxAdminFail', 900); bump_('idxAdminFailDay', 86400);
  if (tooMany_('idxAdminFail', 5) || tooMany_('idxAdminFailDay', 20)) {
    try { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), '[YCLB] 관리자 비밀번호 오입력으로 관리자 모드가 잠겼습니다',
      '관리자 비밀번호가 여러 번 틀려 관리자 모드를 잠갔습니다(15분 또는 24시간).\n본인이 아니라면 스크립트 속성 INDEX_ADMIN_KEY 를 바꿔 주세요.\n' + new Date()); } catch (err) { /* 메일 한도 */ }
  }
  return false;
}
var ADMIN_FAIL = { ok: false, adminFail: true, error: '관리자 확인에 실패했습니다. 관리자 비밀번호를 다시 넣어 주세요.' };

/* ------------------------------------------------------------------ *
 * POST { action: 'index', ... }
 *   op 'login'  : name, tail, email      → token + 명부
 *   op 'data'   : token  또는 adminKey   → 명부
 *   op 'admin'  : adminKey               → 관리자 확인
 *   op 'host'   : adminKey, id, on       → 호스트 체크/해제 (NOTION_TOKEN 이 없을 때)
 *   op 'insight': adminKey, id, on       → INSIGHT 체크/해제
 * ------------------------------------------------------------------ */

function indexPost_(body) {
  var op = body.op, T0 = Date.now();   // ms: 서버 처리 시간(느릴 때 원인 확인용)
  var club = clubPost_(op, body);
  if (club) return club;
  if (String(op).indexOf('pick') === 0) return pickPost_(op, body);
  if (op === 'hostPage' || op === 'hostSave') return hostPost_(op, body);
  if (op === 'attNames' || op === 'attAdd' || op === 'attSet' || op === 'attSelfAll' || op === 'attMine') return attPost_(op, body);
  if (op === 'reqView' || op === 'reqAnswer') return reqPublic_(op, body);
  if (op === 'stat') return statAdd_(body);
  if (op === 'home' || String(op).indexOf('wait') === 0) return waitPost_(op, body);
  if (op === 'letterAdmin') {   // 관리자: 레터 조건 확인. send 면 조건과 상관없이 시안을 관리자 메일로 보낸다
    if (!adminOk_(body.adminKey)) return json_(ADMIN_FAIL);
    var lc = letterCheck_(); return json_({ ok: true, letter: lc, sent: body.send ? letterDraft_(lc) : false, picks: body.send ? undefined : picksAdmin_() });
  }
  if (op === 'gateSet') return gateSet_(body);   // 관리자: Index 신청 승인·거절
  if (op === 'statAdmin') return json_(adminOk_(body.adminKey) ? { ok: true, stat: statReport_(Number(body.days) || 28) } : ADMIN_FAIL);

  if (op === 'login') {
    var name = normName_(body.name), tail = last4_(body.tail);
    var email = String(body.email || '').trim().toLowerCase();
    if (!name || tail.length !== 4 || email.indexOf('@') < 1) {
      return json_({ ok: false, error: '이름, 휴대폰 뒷자리 4자리, 이메일을 모두 입력해 주세요.' });
    }
    if (tooMany_('idxFail:' + name, 5) || tooMany_('idxFailAll', 60)) {
      return json_({ ok: false, error: '시도가 너무 많습니다. 15분 뒤 다시 시도해 주세요.' });
    }
    var me = null;
    indexPeople_().forEach(function (p) {
      if (normName_(p.name) === name && last4_(p._phone) === tail && p._email === email) me = p;
    });
    if (!me) {
      var hv = (bigGet_('indexHeld') || []).filter(function (h) { return normName_(h.name) === name && h.tail === tail && h._email === email; })[0];
      if (hv) return json_({ ok: false, held: true, error: hv.st === '거절' ? '이 신청으로는 Index를 이용할 수 없습니다. 궁금한 점은 관리자에게 문의해 주세요.'
        : 'Index 신청이 접수되어 관리자가 확인하고 있습니다. 확인이 끝나면 같은 정보로 로그인할 수 있습니다.' });
      bump_('idxFail:' + name, 900); bump_('idxFailAll', 600);
      return json_({ ok: false, error: 'Index 신청서의 정보와 일치하지 않습니다. 신청서에 적은 이름, 뒷자리, 이메일을 확인해 주세요.' });
    }
    var data0 = indexPayload_();
    return json_(withClub_({ ok: true, token: makeToken_(me.id), me: me.id, mine: myLoc_(me.id), host: myHost_(me.id), data: data0 }, me.id, false, T0));
  }

  /* 사이트 설정(페이지 켜기/끄기 · 문구). 누구나 읽는다(공개 문구뿐). 저장은 관리자만. */
  if (op === 'site') return json_(Object.assign({ ok: true }, siteGet_()));
  if (op === 'siteSave') {
    if (!adminOk_(body.adminKey)) return json_({ ok: false, error: '관리자만 바꿀 수 있습니다.' });
    var errS = siteSave_(body.pages, body.texts);
    if (errS) return json_({ ok: false, error: errS });
    return json_(Object.assign({ ok: true }, siteGet_()));
  }

  /* My Page: 내 프로필·설정·HOST 기록·내 글·내 혜택을 한 번에. 명부 전체는 보내지 않는다. */
  if (op === 'my') {
    var uidM = checkToken_(body.token);
    if (!uidM) return json_({ ok: false, expired: true, error: '다시 본인 확인을 해 주세요.' });
    /* 대표 연결: 관리자 비밀번호로 연 My Page의 주인을 대표로 한 번만 기록하고 명부를 다시 만든다. */
    if (body.adminKey && adminOk_(body.adminKey) && !prop_('OWNER_ID') && !hostState_().ownerId) {
      PropertiesService.getScriptProperties().setProperty('OWNER_ID', uidM);
      buildIndexPayload_();
    }
    var PM = indexPayload_(), cardM = null, pM = personOf_(uidM);
    (PM.members || []).forEach(function (m) { if (m.id === uidM) cardM = m; });
    if (!cardM || !pM) return json_({ ok: false, error: '명부를 새로 만드는 중입니다. 잠시 뒤 새로 고쳐 주세요.' });
    var badgeOf = function (list) { return (list || []).indexOf(uidM) >= 0; };
    var outM = withClub_({ ok: true, me: { id: uidM, name: cardM.name, org: cardM.org || '' }, card: cardM,
      coreOn: SHOW_CORE, badges: { core: SHOW_CORE && badgeOf(PM.core), host: badgeOf(PM.hosts), pastHost: badgeOf(PM.pastHosts), connector: badgeOf(PM.connector), insight: badgeOf(PM.insight) },
      profile: profileOf_(pM), options: profileOptions_(PM.members || []),
      mine: myLoc_(uidM), host: myHost_(uidM), att: myAtt_(uidM), ideas: picks_(uidM).ideas, hprof: hostProfs_()[uidM] || null, tk: myTk_(uidM) }, uidM, false, T0);
    outM.perk = (outM.perkIds || []).indexOf(uidM) >= 0;
    return json_(renew_(outM, body.token, uidM));
  }

  /* 관리자 페이지 [게시]: 이벤트 데이터(data/events.json)와 새 포스터(posters/…)를 저장소에 쓴다.
     GitHub 토큰은 스크립트 속성 GITHUB_TOKEN에만 둔다. 그래서 어느 기기에서든 관리자 비밀번호 하나로 게시된다. */
  if (op === 'publish') {
    if (!adminOk_(body.adminKey)) return json_(ADMIN_FAIL);
    var ghTok = prop_('GITHUB_TOKEN');
    if (!ghTok) return json_({ ok: false, noToken: true, error: '서버에 GitHub 토큰이 없습니다. Apps Script 스크립트 속성 GITHUB_TOKEN에 넣어 주세요(apps-script/DEPLOY.md).' });
    var files = Array.isArray(body.files) ? body.files : [], shaOut = '';
    for (var fi = 0; fi < files.length; fi++) {
      var f = files[fi] || {}, fp = String(f.path || '');
      if (!(fp === 'data/events.json' || /^posters\/[A-Za-z0-9._-]+\.(jpe?g|png|webp)$/.test(fp))) return json_({ ok: false, error: '쓸 수 없는 경로입니다: ' + fp });
      var put = { message: String(f.message || 'Update ' + fp).slice(0, 120), content: String(f.content || ''), branch: 'main' };
      if (f.sha) put.sha = String(f.sha);
      var gr = UrlFetchApp.fetch('https://api.github.com/repos/jikchaa/seoulyouthclub/contents/' + fp, {
        method: 'put', contentType: 'application/json', payload: JSON.stringify(put), muteHttpExceptions: true,
        headers: { Authorization: 'Bearer ' + ghTok, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
      });
      var gc = gr.getResponseCode(), gj = {};
      try { gj = JSON.parse(gr.getContentText()); } catch (err) { /* 본문 없음 */ }
      if (gc === 401) return json_({ ok: false, error: 'GITHUB_TOKEN이 올바르지 않거나 만료됐습니다. 새 토큰을 스크립트 속성에 넣어 주세요.' });
      if (gc === 403) return json_({ ok: false, error: 'GITHUB_TOKEN에 쓰기 권한(Contents: Read and write)이 없습니다.' });
      if (gc === 409 || gc === 422) return json_({ ok: false, conflict: true, error: '다른 곳에서 먼저 게시됐습니다. 새로고침 후 다시 시도해 주세요.' });
      if (gc >= 300) return json_({ ok: false, error: 'GitHub 오류 ' + gc + (gj.message ? ': ' + gj.message : '') });
      if (fp === 'data/events.json') shaOut = gj.content && gj.content.sha || '';
    }
    return json_({ ok: true, sha: shaOut });
  }

  /* 관리자: 호스트 한 명이 My Page에서 보는 HOST 기록을 그대로 미리 본다(대표 기록은 id '_owner'). */
  /* 관리자: HOST 이름 연결 고정. {label, val}: val = 회원 id(그 사람으로 연결) · '-'(Index 미가입) · ''(규칙 지우기). */
  if (op === 'hostMap') {
    if (!adminOk_(body.adminKey)) return json_(ADMIN_FAIL);
    var hmL = String(body.label || '').slice(0, 80), hmV = String(body.val || '').slice(0, 80);
    if (!hmL) return json_({ ok: false, error: '표기가 비었습니다.' });
    var hm = hostRules_();
    if (hmV) hm[hmL] = hmV; else delete hm[hmL];
    PropertiesService.getScriptProperties().setProperty('HOST_MAP', JSON.stringify(hm));
    /* 대표 표기(직차)를 사람에게 고정하면 대표 연결(OWNER_ID)도 같이 맞춘다. */
    var hmBase = nkey_(hmL.replace(/\s*[\(（].*$/, ''));
    if (hmV && hmV !== '-' && hmBase === nkey_(prop_('OWNER_HOST') || OWNER_HOST)) PropertiesService.getScriptProperties().setProperty('OWNER_ID', hmV);
    buildIndexPayload_();
    return json_({ ok: true, hostAdmin: hostAdmin_() });
  }

  if (op === 'hostView') {
    if (!adminOk_(body.adminKey)) return json_(ADMIN_FAIL);
    var hvId = String(body.id || ''), hvName = hvId === OWNER_REC ? OWNER_HOST : '';
    if (!hvName) (indexPayload_().members || []).forEach(function (m) { if (m.id === hvId) hvName = m.name; });
    if (!hvName) hostState_().report.forEach(function (r) { if (r.id === hvId) hvName = r.label; });
    return json_({ ok: true, name: hvName, host: myHost_(hvId), tk: myTk_(hvId) });
  }

  /* My Page: 내 정보 수정. Index 신청서 응답 시트에 '수정본' 줄을 새로 붙인다(같은 번호는 최신 줄을 쓰는 기존 규칙).
     원래 응답은 그대로 남아 이력이 된다. 이름·휴대폰·이메일·동의 항목은 고칠 수 없다. */
  if (op === 'profileSave') {
    var uidS = checkToken_(body.token);
    if (!uidS) return json_({ ok: false, expired: true, error: '다시 본인 확인을 해 주세요.' });
    if (tooMany_('profile:' + uidS, 10)) return json_({ ok: false, error: '오늘은 더 저장할 수 없습니다. 내일 다시 시도해 주세요.' });
    var pS = personOf_(uidS);
    if (!pS) return json_({ ok: false, error: '본인 정보를 찾지 못했습니다.' });
    var f = body.profile || {};
    var v = { nick: line_(f.nick, 30), org: line_(f.org, 60), dept: line_(f.dept, 40), title: line_(f.title, 40),
      ind: line_(f.ind, 30), job: line_(f.job, 30), work: line_(f.work, 30), home: line_(f.home, 30),
      li: line_(f.li, 200), ig: line_(f.ig, 60), give: txt_(f.give, 500),
      want: (Array.isArray(f.want) ? f.want : []).map(function (x) { return line_(x, 40); }).filter(String).slice(0, 8).join(', ') };
    if (!v.org || !v.ind || !v.job) return json_({ ok: false, error: '소속, 산업, 직무는 꼭 적어 주세요.' });
    if (v.li && !/linkedin\.com\//i.test(v.li)) return json_({ ok: false, error: 'LinkedIn은 linkedin.com 주소로 적어 주세요.' });
    var lockS = LockService.getScriptLock();
    lockS.waitLock(20000);
    try {
      var shS = indexSheetObj_();
      if (!shS) return json_({ ok: false, error: 'Index 신청서 시트를 찾지 못했습니다.' });
      var all = shS.getDataRange().getValues(), head = all[0], rows = all.slice(1);
      var CS = { ts: colOf_(head, ['timestamp', '타임스탬프']), email: colOf_(head, ['이메일']), phone: colOf_(head, ['휴대폰']),
        nick: colOf_(head, ['카카오톡닉네임']), org: colOf_(head, ['소속기업', '소속']), dept: colOf_(head, ['부서또는', '부서']),
        title: colOf_(head, ['직책']), ind: colOf_(head, ['산업/업종', '산업']), job: colOf_(head, ['직무분야', '직무']),
        work: colOf_(head, ['근무지']), home: colOf_(head, ['거주지']), li: colOf_(head, ['linkedin']), ig: colOf_(head, ['인스타그램']),
        want: colOf_(head, ['네트워킹하고']), give: colOf_(head, ['도움이나가치', '도움']) };
      /* 이 사람의 가장 최근 응답 줄을 찾아 복사한다. */
      var best = -1, bestTs = -Infinity;
      rows.forEach(function (r, i) {
        var same = phoneDigits_(r[CS.phone]) === pS._phone && String(r[CS.email] || '').trim().toLowerCase() === pS._email;
        var t = new Date(r[CS.ts]).getTime() || 0;
        if (same && t >= bestTs) { best = i; bestTs = t; }
      });
      if (best < 0) return json_({ ok: false, error: '내 Index 응답을 찾지 못했습니다. 관리자에게 알려 주세요.' });
      var row = rows[best].map(function (x) { return (typeof x === 'string' && /^0\d/.test(x)) ? "'" + x : x; });
      Object.keys(v).forEach(function (k) { if (CS[k] >= 0) row[CS[k]] = v[k]; });
      row[CS.ts] = new Date();
      shS.appendRow(row);
      SpreadsheetApp.flush();
      gateRefresh_();
      buildIndexPayload_();
    } finally { lockS.releaseLock(); }
    bump_('profile:' + uidS, 86400);
    var pS2 = personOf_(uidS), cardS = null;
    (indexPayload_().members || []).forEach(function (m) { if (m.id === uidS) cardS = m; });
    return json_({ ok: true, profile: pS2 ? profileOf_(pS2) : null, card: cardS, mine: myLoc_(uidS) });
  }

  /* Board·Member Perks 페이지: 명부 없이 회원 기능 데이터만 준다(가볍게). */
  if (op === 'club') {
    var admC = !!(body.adminKey && adminOk_(body.adminKey));
    if (body.adminKey && !admC) return json_(ADMIN_FAIL);
    var uidC = admC ? '' : checkToken_(body.token);
    if (!admC && !uidC) return json_({ ok: false, expired: true, error: '다시 본인 확인을 해 주세요.' });
    var PC = indexPayload_(), meC = null, hostC = {};
    (PC.hosts || []).concat(PC.pastHosts || []).forEach(function (h) { hostC[h] = 1; });
    (PC.members || []).forEach(function (m) { if (m.id === uidC) meC = { id: m.id, name: m.name, org: m.org || '' }; });
    var outC = withClub_({ ok: true, me: meC, admin: admC }, uidC, admC, T0);
    outC.hostIds = (outC.perks || []).map(function (k) { return k.a; }).filter(function (a, i, arr) { return a && hostC[a] && arr.indexOf(a) === i; });
    return json_(renew_(outC, body.token, uidC));
  }

  if (op === 'data') {
    if (body.adminKey) {
      if (adminOk_(body.adminKey)) {
        var dataA = indexPayload_(), att = { on: false }, refA = [];
        try { att = attAdmin_(); } catch (err) { att = { on: false, err: String(err && err.message || err) }; }
        try { refA = referrals_(indexPeople_()).report; } catch (err) { /* 없으면 빈 목록 */ }
        var gateA = null; try { gateA = gateList_(); } catch (err) { /* 화면에 못 불러왔다고 나온다 */ }
        return json_(withClub_({ ok: true, data: dataA, hostAdmin: hostAdmin_(), att: att, refs: refA, gate: gateA }, '', true, T0));
      }
      return json_(ADMIN_FAIL);   // 관리자 실패를 '로그인 만료'로 보내면 화면이 회원 로그인까지 지운다
    } else {
      var who = checkToken_(body.token);
      if (who) { var dataM = indexPayload_(); return json_(renew_(withClub_({ ok: true, me: who, mine: myLoc_(who), host: myHost_(who), data: dataM }, who, false, T0), body.token, who)); }
    }
    return json_({ ok: false, expired: true, error: '다시 본인 확인을 해 주세요.' });
  }

  /* 로그인한 회원이 자기 '나의 위치 표시'를 바꾼다. */
  if (op === 'pref') {
    var id = checkToken_(body.token);
    if (!id) return json_({ ok: false, expired: true, error: '다시 본인 확인을 해 주세요.' });
    var loc = String(body.loc || '');
    if (!IDX_LOC[loc]) return json_({ ok: false, error: '선택지를 확인해 주세요.' });
    var me = null;
    indexPeople_().forEach(function (p) { if (p.id === id) me = p; });
    if (!me || !me._phone) return json_({ ok: false, error: '본인 정보를 찾지 못했습니다.' });
    if (loc !== 'work' && !me._home) return json_({ ok: false, error: 'Index 신청서에 거주지를 적지 않아 거주지를 표시할 수 없습니다.' });
    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      var sh = tab_(IDX_PREFS_SHEET, IDX_PREFS_HEADERS);
      var last = sh.getLastRow();
      var rows = last >= 2 ? sh.getRange(2, 2, last - 1, 1).getValues() : [];
      for (var i = rows.length - 1; i >= 0; i--) if (phoneDigits_(rows[i][0]) === me._phone) sh.deleteRow(i + 2);
      if (loc !== 'work') sh.appendRow([me.name, "'" + me._phone, loc, new Date()]);
    } finally {
      lock.releaseLock();
    }
    /* 명부 전체를 다시 만들지 않고, 캐시된 명부에서 본인 줄만 고친다(저장이 빨라진다). */
    var member = { loc: loc === 'work' ? 'work' : loc };
    if (loc !== 'work') member.home = me._home;
    var payload = bigGet_('indexPayload');
    if (payload) {
      payload.members.forEach(function (m) {
        if (m.id !== id) return;
        m.loc = member.loc;
        if (member.home) m.home = member.home; else delete m.home;
      });
      bigPut_('indexPayload', payload);
    }
    return json_({ ok: true, mine: { loc: loc, hasHome: !!me._home }, member: member });
  }

  /* 화면이 열리자마자 부른다. 사람이 입력하는 동안 서버를 깨우고 캐시를 채워 둔다. 데이터는 안 나간다. */
  if (op === 'warm') {
    indexPayload_();
    return json_({ ok: true });
  }

  if (op === 'admin') {
    return json_(adminOk_(body.adminKey) ? { ok: true } : { ok: false, error: '비밀번호가 맞지 않거나 시도가 너무 많습니다.' });
  }

  /* sources 의 시트를 다시 읽는다(1~2분 걸릴 수 있다). */
  if (op === 'attRebuild') {
    if (!adminOk_(body.adminKey)) return json_({ ok: false, error: '관리자 확인에 실패했습니다.' });
    var r0 = buildAttendance();
    return json_({ ok: true, rows: r0.rows });
  }

  if (op === 'host' || op === 'insight') {
    var markSheet = op === 'insight' ? IDX_INSIGHT_SHEET : IDX_HOSTS_SHEET;
    if (!adminOk_(body.adminKey)) return json_({ ok: false, error: '관리자 확인에 실패했습니다.' });
    var id = String(body.id || ''), on = !!body.on;
    /* id → 휴대폰 번호. 명부 전체에서 같은 id를 찾는다. */
    var found = null;
    indexPeople_().forEach(function (p) { if (p.id === id) found = { name: p.name, phone: p._phone }; });
    if (!found) {
      var data = readSheet_(prop_('MEMBERS_SHEET_ID'));
      if (data) {
        var cName = colOf_(data.head, ['성함', '이름']), cPhone = colOf_(data.head, ['휴대폰']);
        data.rows.forEach(function (r) {
          var d = phoneDigits_(r[cPhone]);
          if (d && personId_(d) === id) found = { name: String(r[cName] || ''), phone: d };
        });
      }
    }
    if (!found || !found.phone) return json_({ ok: false, error: '대상을 찾지 못했습니다.' });

    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      var sh = tab_(markSheet, IDX_HOSTS_HEADERS);
      var last = sh.getLastRow();
      var rows = last >= 2 ? sh.getRange(2, 2, last - 1, 1).getValues() : [];
      for (var i = rows.length - 1; i >= 0; i--) {
        if (phoneDigits_(rows[i][0]) === found.phone) sh.deleteRow(i + 2);
      }
      if (on) sh.appendRow([found.name, "'" + found.phone, new Date()]);
    } finally {
      lock.releaseLock();
    }
    buildIndexPayload_();   // 바로 다시 만들어 캐시를 바꿔 끼운다(비는 순간 없이)
    return json_({ ok: true });
  }

  return json_({ ok: false, error: 'unknown op' });
}

/* ------------------------------------------------------------------ *
 * 속도: 명부를 미리 만들어 두는 트리거
 *
 * Apps Script 편집기 위쪽 함수 선택 칸에서 installIndexRefresh 를 고르고
 * [실행] 을 한 번 누른다(권한 승인). 그 뒤로는 5분마다 refreshIndexCache 가
 * 돌아 시트를 읽고 캐시를 채운다. 새 신청은 5분 안에 명부에 나타난다.
 * ------------------------------------------------------------------ */

/* 캐시를 먼저 비우지 않는다. 새 판을 다 만든 뒤 바꿔 끼우므로, 다시 만드는 동안 들어온
   로그인도 지난 판(최대 5분 전)으로 즉시 답한다. */
function refreshIndexCache() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;   // 이미 다른 새로 고침이 돌고 있다
  try {
    try { waitTick_(); } catch (err) { /* 대기 안내는 다음 차례에 */ }
    try { letterTick_(); } catch (err) { /* 다음 날 다시 */ }
    try { hostTick_(); } catch (err) { /* 다음 날 다시 */ }
    try { statTrim_(); } catch (err) { /* 다음 날 다시 */ }
    if (prop_('NOTION_TOKEN')) syncHostLog();
    var sc = gateRefresh_();
    try { gateTick_(sc); } catch (err) { /* 다음 차례에 다시 */ }
    /* 참석 DB: 하루 한 번 신청 시트를 모두 다시 읽는다(이름 칸 색·sources 탭에 추가한 행사 반영). 그 사이엔 집계만. */
    try {
      var builtAt = prop_('ATTEND_BUILT_AT');
      if (attDb_() && (!builtAt || Date.now() - new Date(builtAt).getTime() > 20 * 3600e3)) buildAttendance();
      else buildAttStats_();
    } catch (err) { try { buildAttStats_(); } catch (e) { /* 참석 DB 가 없으면 건너뛴다 */ } }
    buildIndexPayload_();
    tkTick_();
    try { bigPut_('kakao', kakaoRows_()); } catch (err) { /* 참석 DB 가 없으면 건너뛴다 */ }
    try { boardBuild_(); bigDel_('perks'); bigDel_('hostProf'); perksAll_(); } catch (err) { /* 탭이 없으면 다음에 */ }
  } finally {
    lock.releaseLock();
  }
}

function installIndexRefresh() {
  ScriptApp.getProjectTriggers().forEach(function (tr) {
    if (tr.getHandlerFunction() === 'refreshIndexCache') ScriptApp.deleteTrigger(tr);
  });
  ScriptApp.newTrigger('refreshIndexCache').timeBased().everyMinutes(5).create();
  /* Index 신청서가 제출되면 바로 명부를 다시 만든다 → 신청 직후 몇 초 안에 로그인 가능. */
  if (prop_('INDEX_SHEET_ID')) ScriptApp.newTrigger('refreshIndexCache').forSpreadsheet(prop_('INDEX_SHEET_ID')).onFormSubmit().create();
  refreshIndexCache();
}

/* ================================================================== *
 * 회원 기능 (2026-12): 연락 가능 상태 · BOARD(질문·구인/협업·소개 요청·자유) · Member Perks · HOST 모임 제안
 *
 * 모두 로그인한 회원만 읽고 쓴다. 데이터는 가입 신청서 응답 스프레드시트의 운영 탭에 둔다.
 *   index_open      회원이 고른 '연락 가능 상태'
 *   board_posts     BOARD 글 / board_replies 답변·신청
 *   perks           Member Perks. 회원이 등록 → 직차 검수(관리자 모드) → 공개
 *   host_proposals  HOST가 보낸 새 모임 제안(메일 사본도 남는다)
 * 시트에서 직접 고쳐도 되지만, 글ID·혜택ID 칸은 건드리지 않는다.
 * 메일은 클럽 계정 발송기(apps-script/mail-relay, DEPLOY.md D)로 나간다. 설정 전에는 스크립트 주인 계정(MailApp). 하루 100통 한도.
 * ================================================================== */

var OPEN_TAGS = ['커피챗 환영', '업계 정보 공유', '채용 중', '협업 제안', '멘토링 가능', '투자 검토 중', '강연·패널 가능'];
var IDX_OPEN_SHEET = 'index_open', IDX_OPEN_HEADERS = ['이름', '휴대폰', '연락 가능 상태', '변경 시각'];
var BOARD_SHEET = 'board_posts', BOARD_HEADERS = ['글ID', '작성 시각', '작성자ID', '이름', '종류', '제목', '내용', '태그', '정원', '상태'];
var REPLY_SHEET = 'board_replies', REPLY_HEADERS = ['답글ID', '글ID', '작성 시각', '작성자ID', '이름', '내용', '상태'];
var PERK_SHEET = 'perks', PERK_HEADERS = ['혜택ID', '상태', '등록 시각', '제공자ID', '제공자 이름', '혜택', '업체명', '설명', '지역', '링크', '사용 방법', '유효기간', '이미지', '수정 시각', '검수 메모'];
var PROPOSE_SHEET = 'host_proposals', PROPOSE_HEADERS = ['제안 시각', '호스트ID', '이름', '이메일', '모임명', '희망 날짜', '장소', '정원', '설명'];
var CLUB_MAIL = 'seoulyouthclub@gmail.com';
var PERK_STATUS = { '검수 대기': 1, '공개': 1, '반려': 1 };
var BOARD_DAYS = 120;
/* BOARD 종류(2026-12 개편): ASK 질문 · JOB 구인·협업 · INTRO 소개 요청 · FREE 자유 · OFFER(이전 글: 정원 있는 제안).
   JOB·INTRO·OFFER의 응답은 글쓴이·관리자·응답한 본인에게만 간다(서버에서 걸러 보낸다). */
var BOARD_KINDS = ['ASK', 'JOB', 'INTRO', 'FREE', 'OFFER', 'IDEA', 'PLACE'], BOARD_PRIVATE = { JOB: 1, INTRO: 1, OFFER: 1 };
var BOARD_VERB = { ASK: '답변', FREE: '댓글', JOB: '관심 표시', INTRO: '소개 응답', OFFER: '신청' };

function txt_(v, max) { return String(v == null ? '' : v).replace(/\r\n?/g, '\n').trim().slice(0, max); }
function line_(v, max) { return txt_(v, max).replace(/\s*\n\s*/g, ' '); }
function newId_(p) { return p + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
function personOf_(id) { var me = null; indexPeople_().forEach(function (p) { if (p.id === id) me = p; }); return me; }
/* ---------- 사이트 설정 ----------
 * 시트 탭 site_settings 한 곳에 둔다. 관리자 화면에서 바꾸지만, 급하면 시트에서 직접 고쳐도 된다
 * (5분 안에 반영, 또는 스크립트 편집기에서 siteCacheClear 실행 시 즉시).
 *   page.<이름>  on / off        이름: events · index · board · perks · my · about
 *   text.<키>    바꾼 문구        **굵게**, 줄바꿈 가능. 지우면 원래 문구로 돌아간다.
 * ------------------------------------------------------------------ */
var SITE_SHEET = 'site_settings', SITE_HEADERS = ['키', '값', '수정 시각'];
var SITE_PAGES = ['events', 'index', 'board', 'perks', 'host', 'my', 'about'];
function siteGet_() {
  var cache = CacheService.getScriptCache(), c = cache.get('site');
  if (c) { try { return JSON.parse(c); } catch (err) { /* 다시 읽는다 */ } }
  var out = { pages: {}, texts: {} };
  SITE_PAGES.forEach(function (p) { out.pages[p] = true; });
  rowsOf_(SITE_SHEET, SITE_HEADERS).rows.forEach(function (r) {
    var k = String(r[0] || '').trim(), v = String(r[1] == null ? '' : r[1]);
    if (k.indexOf('page.') === 0 && SITE_PAGES.indexOf(k.slice(5)) >= 0) out.pages[k.slice(5)] = v.trim().toLowerCase() !== 'off';
    else if (k.indexOf('text.') === 0 && v.trim()) out.texts[k.slice(5)] = v;
  });
  try { cache.put('site', JSON.stringify(out), 300); } catch (err) { /* 너무 크면 캐시 없이 */ }
  return out;
}
function siteCacheClear() { CacheService.getScriptCache().remove('site'); }
function siteSave_(pages, texts) {
  var set = {};
  if (pages && typeof pages === 'object') Object.keys(pages).forEach(function (p) {
    if (SITE_PAGES.indexOf(p) >= 0) set['page.' + p] = pages[p] ? 'on' : 'off';
  });
  var bad = '';
  if (texts && typeof texts === 'object') Object.keys(texts).forEach(function (k) {
    if (!/^[a-z0-9][a-z0-9._-]{0,59}$/.test(k)) { bad = '문구 키가 올바르지 않습니다: ' + k; return; }
    var v = String(texts[k] == null ? '' : texts[k]).replace(/\r/g, '');
    if (v.length > 8000) { bad = '문구가 너무 깁니다(8000자까지).'; return; }
    set['text.' + k] = v.trim() ? v : '';   // 빈 값 = 원래 문구로
  });
  if (bad) return bad;
  var keys = Object.keys(set);
  if (!keys.length) return '바꾼 내용이 없습니다.';
  if (keys.length > 300) return '한 번에 너무 많이 바꿨습니다.';
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var R = rowsOf_(SITE_SHEET, SITE_HEADERS), at = {}, now = new Date();
    R.rows.forEach(function (r, i) { at[String(r[0] || '').trim()] = i + 2; });
    var del = [];
    keys.forEach(function (k) {
      var v = set[k];
      if (at[k]) { if (v === '') del.push(at[k]); else R.sh.getRange(at[k], 2, 1, 2).setValues([[v, now]]); }
      else if (v !== '') R.sh.appendRow([k, v, now]);
    });
    del.sort(function (a, b) { return b - a; }).forEach(function (row) { R.sh.deleteRow(row); });
  } finally {
    lock.releaseLock();
  }
  siteCacheClear();
  return '';
}

function rowsOf_(name, headers) {
  var sh = tab_(name, headers), last = sh.getLastRow();
  return { sh: sh, rows: last >= 2 ? sh.getRange(2, 1, last - 1, headers.length).getValues() : [] };
}
function iso_(v) { return v instanceof Date ? v.toISOString() : String(v || ''); }
/* 메일 보내기. 스크립트 속성 MAIL_RELAY_URL·MAIL_RELAY_KEY 가 있으면 클럽 계정의 발송기(apps-script/mail-relay)를 거쳐
   seoulyouthclub@gmail.com 이름·주소로 나간다. 둘 다 없을 때만 이 스크립트 주인 계정(MailApp)으로 보낸다.
   발송기가 설정돼 있는데 실패하면 주인 계정으로 대신 보내지 않는다(개인 주소가 회원에게 보이지 않게). */
function mail_(o) {
  var msg = Object.assign({ name: 'SEOUL YOUTH CLUB' }, o);
  var url = prop_('MAIL_RELAY_URL'), key = prop_('MAIL_RELAY_KEY');
  if (url && key) {
    try {
      var r = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', muteHttpExceptions: true, followRedirects: true,
        payload: JSON.stringify(Object.assign({ key: key }, msg)) });
      var j = JSON.parse(r.getContentText() || '{}');
      return !!j.ok;
    } catch (err) { return false; }
  }
  try { MailApp.sendEmail(msg); return true; } catch (err) { return false; }
}
/* 스크립트 편집기에서 실행: 발송기를 거쳐 클럽 메일로 시험 메일을 보낸다. 로그에 결과가 나온다. */
function mailRelayTest() {
  var ok = mail_({ to: CLUB_MAIL, subject: '[YCLB] 발송기 연결 시험', body: '이 메일의 보낸 사람이 seoulyouthclub@gmail.com 이면 연결이 끝난 것입니다.' });
  Logger.log((prop_('MAIL_RELAY_URL') ? '발송기 사용' : '발송기 없음(주인 계정으로 보냄)') + ' / 결과: ' + ok);
}

/* ---------- My Page ---------- */
/* Index 신청서 응답이 들어 있는 시트(읽을 때 readSheet_ 가 고르는 것과 같은 시트). */
function indexSheetObj_() {
  var id = prop_('INDEX_SHEET_ID'); if (!id) return null;
  return SpreadsheetApp.openById(id).getSheets().filter(function (s) {
    return [IDX_ORGMAP_SHEET, IDX_HOSTS_SHEET, IDX_PREFS_SHEET, IDX_INSIGHT_SHEET, IDX_HOSTLOG_SHEET,
      IDX_OPEN_SHEET, BOARD_SHEET, REPLY_SHEET, PERK_SHEET, PROPOSE_SHEET].indexOf(s.getName()) < 0;
  })[0] || null;
}
/* 이메일은 로그인 확인 값이라 어디에도 전체를 내보내지 않는다(본인 화면에도 가려서). 예: ab***@gmail.com */
function maskEmail_(e) {
  var s = String(e || ''), at = s.indexOf('@');
  if (at < 1) return '';
  var u = s.slice(0, at);
  return u.slice(0, u.length > 3 ? 2 : 1) + '***' + s.slice(at);
}
/* 본인에게만 보여 주는 내 프로필(거주지 포함). 휴대폰은 뒷자리만, 이메일은 가려서. */
function profileOf_(p) {
  return { name: p.name, nick: p.nick || '', org: p.org || '', dept: p.dept || '', title: p.title || '', ind: p.ind || '', job: p.job || '',
    work: p.work || '', home: p._home || '', li: p.li || '', ig: p.ig || '', want: p.want || [], give: p.give || '',
    email: maskEmail_(p._email), tail: String(p._phone || '').slice(-4) };
}
/* 고를 수 있는 값: 지금 명부에 있는 값들(많이 쓰인 순). 새 값도 직접 적을 수 있다. */
function profileOptions_(members) {
  var cnt = function (key, multi) {
    var c = {};
    members.forEach(function (m) { (multi ? (m[key] || []) : [m[key]]).forEach(function (x) { if (x && x !== '기타') c[x] = (c[x] || 0) + 1; }); });
    return Object.keys(c).sort(function (a, b) { return c[b] - c[a] || (a < b ? -1 : 1); }).slice(0, 60);
  };
  return { ind: cnt('ind'), job: cnt('job'), work: cnt('work'), want: cnt('want', true) };
}

/* ---------- 연락 가능 상태 ---------- */
function openPhones_() {
  var map = {};
  rowsOf_(IDX_OPEN_SHEET, IDX_OPEN_HEADERS).rows.forEach(function (r) {
    var d = phoneDigits_(r[1]);
    var tags = String(r[2] || '').split(',').map(function (x) { return x.trim(); }).filter(function (x) { return OPEN_TAGS.indexOf(x) >= 0; });
    if (d && tags.length) map[d] = tags;
  });
  return map;
}

/* ---------- BOARD ---------- */
function boardBuild_() {
  var people = {}; indexPeople_().forEach(function (p) { people[p.id] = p; });
  var from = Date.now() - BOARD_DAYS * 864e5, posts = {}, list = [];
  rowsOf_(BOARD_SHEET, BOARD_HEADERS).rows.forEach(function (r) {
    if (String(r[9]) === '삭제' || !r[0]) return;
    var ts = new Date(r[1]).getTime(), kd = String(r[4]); if (!(ts >= (kd === 'PLACE' ? 0 : kd === 'IDEA' ? Date.now() - IDEA_DAYS * 864e5 : from))) return;
    var a = String(r[2]), p = people[a];
    var o = { id: String(r[0]), ts: ts, a: a, n: p ? p.name : String(r[3] || ''), org: p ? p.org : '', kind: BOARD_KINDS.indexOf(String(r[4])) >= 0 ? String(r[4]) : 'ASK',
      title: String(r[5] || ''), body: String(r[6] || ''), tag: String(r[7] || ''), cap: Number(r[8]) || 0, re: [] };
    posts[o.id] = o; list.push(o);
  });
  rowsOf_(REPLY_SHEET, REPLY_HEADERS).rows.forEach(function (r) {
    var post = posts[String(r[1])]; if (!post || String(r[6]) === '삭제' || !r[0]) return;
    var a = String(r[3]), p = people[a];
    post.re.push({ id: String(r[0]), ts: new Date(r[2]).getTime(), a: a, n: p ? p.name : String(r[4] || ''), org: p ? p.org : '', body: String(r[5] || '') });
  });
  list.sort(function (x, y) { return y.ts - x.ts; });
  var nb = 0; list = list.filter(function (p) { return isPick_(p) || ++nb <= 150; });
  list.forEach(function (p) { p.re.sort(function (x, y) { return x.ts - y.ts; }); });
  bigPut_('board', list);
  return list;
}
function board_() { return bigGet_('board') || boardBuild_(); }
/* 보는 사람 기준으로 거른 BOARD. 비공개 응답(JOB·INTRO·OFFER)은 글쓴이·관리자·응답한 본인 것만 싣고, 개수(rn)는 모두에게 준다. */
function boardFor_(id, admin, list) {
  return (list || board_()).filter(function (p) { return !isPick_(p); }).map(function (p) {
    if (!BOARD_PRIVATE[p.kind] || admin || (id && p.a === id)) return p;
    var o = {}; Object.keys(p).forEach(function (k) { o[k] = p[k]; });
    o.rn = p.re.length; o.re = p.re.filter(function (r) { return id && r.a === id; });
    return o;
  });
}
function setStatus_(name, headers, idCol, id, statusCol, value) {
  var R = rowsOf_(name, headers);
  for (var i = 0; i < R.rows.length; i++) if (String(R.rows[i][idCol]) === id) { R.sh.getRange(i + 2, statusCol + 1).setValue(value); return R.rows[i]; }
  return null;
}

/* ---------- Member Perks ---------- */
function perksAll_() {
  var hit = bigGet_('perks'); if (hit) return hit;
  var list = rowsOf_(PERK_SHEET, PERK_HEADERS).rows.filter(function (r) { return r[0] && String(r[1]) !== '삭제'; }).map(function (r) {
    return { id: String(r[0]), st: PERK_STATUS[String(r[1])] ? String(r[1]) : '검수 대기', at: iso_(r[2]), a: String(r[3] || ''), pn: String(r[4] || ''),
      value: String(r[5] || ''), name: String(r[6] || ''), desc: String(r[7] || ''), area: String(r[8] || ''), link: String(r[9] || ''),
      how: String(r[10] || ''), until: r[11] instanceof Date ? ymd_(r[11]) : String(r[11] || ''), img: String(r[12] || ''), up: iso_(r[13]), note: String(r[14] || '') };
  });
  bigPut_('perks', list);
  return list;
}
/* 회원: 공개된 혜택 + 본인이 등록한 것(검수 상태 포함). 관리자: 전부. 검수 메모는 본인·관리자만. */
function perksFor_(id, admin) {
  return perksAll_().filter(function (p) { return admin || p.st === '공개' || (id && p.a === id); }).map(function (p) {
    var o = Object.assign({}, p);
    if (!admin && p.a !== id) { delete o.note; delete o.at; }
    return o;
  });
}
function perkIds_() {
  var s = {}; perksAll_().forEach(function (p) { if (p.st === '공개' && p.a) s[p.a] = 1; }); return Object.keys(s);
}
function perkFolder_() {
  var id = prop_('PERK_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (err) { /* 지워졌으면 새로 만든다 */ } }
  var f = DriveApp.createFolder('YCLB Member Perks 이미지');
  PropertiesService.getScriptProperties().setProperty('PERK_FOLDER_ID', f.getId());
  return f;
}
/* 화면에서 줄여 보낸 이미지(data URL)를 드라이브에 저장하고, 링크가 있는 사람만 볼 수 있게 연다. */
function savePerkImage_(dataUrl, name) {
  var m = String(dataUrl || '').match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+\/=]+)$/);
  if (!m) throw new Error('이미지 형식을 읽지 못했습니다(JPG·PNG).');
  var bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 3 * 1024 * 1024) throw new Error('이미지가 너무 큽니다(3MB 이하).');
  var file = perkFolder_().createFile(Utilities.newBlob(bytes, m[1], name || 'perk'));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1200';
}

/* 로그인·명부 응답에 함께 싣는 회원 기능 데이터 */
function clubData_(id, admin) {
  var out = { board: [], perks: [], perkIds: [], openTags: OPEN_TAGS };
  try { out.board = boardFor_(id, admin); } catch (err) { out.boardErr = String(err && err.message || err); }
  try { out.perks = perksFor_(id, admin); out.perkIds = perkIds_(); } catch (err) { out.perkErr = String(err && err.message || err); }
  return out;
}
function withClub_(obj, id, admin, t0) {
  var c = clubData_(id, admin); Object.keys(c).forEach(function (k) { obj[k] = c[k]; });
  if (t0) obj.ms = Date.now() - t0;
  return obj;
}

/* 회원 기능 요청. 해당 op 가 아니면 null. */
function clubPost_(op, body) {
  var OPS = { open: 1, post: 1, postEdit: 1, reply: 1, boardDel: 1, perkSave: 1, perkDel: 1, propose: 1, request: 1 };
  if (!OPS[op]) return null;
  var admin = !!(body.adminKey && adminOk_(body.adminKey));
  if (body.adminKey && !admin) return json_(ADMIN_FAIL);
  var id = admin ? '' : checkToken_(body.token);
  if (!admin && !id) return json_({ ok: false, expired: true, error: '다시 본인 확인을 해 주세요.' });
  var me = id ? personOf_(id) : null;
  if (!admin && !me) return json_({ ok: false, error: '본인 정보를 찾지 못했습니다.' });
  var lock = LockService.getScriptLock();

  if (op === 'open') {
    var tags = (Array.isArray(body.tags) ? body.tags : []).map(String).filter(function (t, i, a) { return OPEN_TAGS.indexOf(t) >= 0 && a.indexOf(t) === i; });
    if (!me || !me._phone) return json_({ ok: false, error: '본인 정보를 찾지 못했습니다.' });
    lock.waitLock(15000);
    try {
      var R = rowsOf_(IDX_OPEN_SHEET, IDX_OPEN_HEADERS);
      for (var i = R.rows.length - 1; i >= 0; i--) if (phoneDigits_(R.rows[i][1]) === me._phone) R.sh.deleteRow(i + 2);
      if (tags.length) R.sh.appendRow([me.name, "'" + me._phone, tags.join(', '), new Date()]);
    } finally { lock.releaseLock(); }
    var payload = bigGet_('indexPayload');
    if (payload) {
      payload.members.forEach(function (m) { if (m.id === id) { if (tags.length) m.open = tags; else delete m.open; } });
      bigPut_('indexPayload', payload);
    }
    return json_({ ok: true, open: tags });
  }

  if (op === 'post') {
    if (!me) return json_({ ok: false, error: '관리자 모드에서는 글을 쓸 수 없습니다.' });
    if (tooMany_('post:' + id, 5)) return json_({ ok: false, error: '글은 하루 5개까지 쓸 수 있습니다.' });
    var kind = BOARD_KINDS.indexOf(String(body.kind)) >= 0 && !isPick_(body) ? String(body.kind) : 'ASK';
    var title = line_(body.title, 80), text = txt_(body.body, 1000), tag = line_(body.tag, 20).replace(/^#+/, '');
    var cap = kind === 'OFFER' ? Math.max(0, Math.min(99, Math.floor(Number(body.cap) || 0))) : 0;
    if (title.length < 4) return json_({ ok: false, error: '제목을 4자 이상 적어 주세요.' });
    lock.waitLock(15000);
    var newPid = newId_('p');
    try { tab_(BOARD_SHEET, BOARD_HEADERS).appendRow([newPid, new Date(), id, me.name, kind, title, text, tag, cap || '', '공개']); }
    finally { lock.releaseLock(); }
    bump_('post:' + id, 86400);
    /* 관리자에게 새 글 알림(사전 승인 없음. 문제가 있으면 관리자 모드에서 고치거나 지운다). */
    card_({ to: CLUB_MAIL, subject: '[YCLB Board] 새 글: ' + title.slice(0, 50), tag: '관리자 알림 · BOARD', title: 'Board에 새 글이 올라왔습니다',
      rows: [['글쓴이', whoLines_(me)], ['분류', kind], ['제목', title]].concat(text ? [['내용', text.slice(0, 500)]] : []),
      btns: [['Board에서 확인', SITE_URL + '/board#post-' + newPid, true]], foot: '사전 승인 없이 바로 공개됩니다. 문제가 있으면 관리자 모드에서 고치거나 지울 수 있습니다.' });
    return json_({ ok: true, board: boardFor_(id, admin, boardBuild_()) });
  }

  if (op === 'reply') {
    if (!me) return json_({ ok: false, error: '관리자 모드에서는 답할 수 없습니다.' });
    if (tooMany_('reply:' + id, 30)) return json_({ ok: false, error: '답변은 하루 30개까지 쓸 수 있습니다.' });
    var post = null; board_().forEach(function (p) { if (p.id === String(body.postId) && !isPick_(p)) post = p; });
    if (!post) return json_({ ok: false, error: '글을 찾지 못했습니다. 새로고침해 주세요.' });
    var msg = txt_(body.body, 500);
    if (BOARD_PRIVATE[post.kind]) {
      if (post.a === id) return json_({ ok: false, error: '본인 글에는 응답할 수 없습니다.' });
      if (post.re.some(function (r) { return r.a === id; })) return json_({ ok: false, error: '이미 응답했습니다.' });
      if (post.kind === 'OFFER' && post.cap && post.re.length >= post.cap) return json_({ ok: false, error: '신청이 마감되었습니다.' });
      if (!msg) msg = { JOB: '관심 있습니다.', INTRO: '소개해 드릴 수 있습니다.', OFFER: '신청합니다.' }[post.kind];
    } else if (msg.length < 2) return json_({ ok: false, error: '내용을 적어 주세요.' });
    lock.waitLock(15000);
    try { tab_(REPLY_SHEET, REPLY_HEADERS).appendRow([newId_('r'), post.id, new Date(), id, me.name, msg, '공개']); }
    finally { lock.releaseLock(); }
    bump_('reply:' + id, 86400);
    /* 글쓴이에게 알림 메일(내용 일부와 함께). 답장은 Index에서. */
    var author = personOf_(post.a);
    if (author && author._email && post.a !== id) {
      var verb = BOARD_VERB[post.kind] || '답변';
      card_({ to: author._email, subject: '[YCLB Board] "' + post.title.slice(0, 40) + '"에 ' + verb + '이 왔습니다', tag: 'BOARD',
        title: '내 글에 새 ' + verb + '이 왔습니다', text: author.name + ' 님, 올리신 글에 ' + me.name + ' 님이 ' + verb + '을 남겼습니다.',
        rows: [['글', post.title], [verb, msg.slice(0, 300)], ['남긴 사람', whoLines_(me)]],
        btns: [['Board에서 보기', SITE_URL + '/board#post-' + post.id, true]], foot: MEMBER_FOOT });
    }
    return json_({ ok: true, board: boardFor_(id, admin, boardBuild_()) });
  }

  /* 글·답변 고치기: 글쓴이 본인 또는 관리자. */
  if (op === 'postEdit') {
    var eid = String(body.id || ''), eb = board_(), ePost = null, eRe = null;
    eb.forEach(function (p) { if (p.id === eid) ePost = p; p.re.forEach(function (r) { if (r.id === eid) eRe = r; }); });
    if (!ePost && !eRe) return json_({ ok: false, error: '글을 찾지 못했습니다.' });
    if (!admin && (ePost ? ePost.a : eRe.a) !== id) return json_({ ok: false, error: '본인 글만 고칠 수 있습니다.' });
    if (!admin && tooMany_('postEdit:' + id, 30)) return json_({ ok: false, error: '오늘은 더 고칠 수 없습니다.' });
    lock.waitLock(15000);
    try {
      if (ePost) {
        var eTitle = line_(body.title, 80), eText = txt_(body.body, 1000), eTag = line_(body.tag, 20).replace(/^#+/, '');
        var eCap = ePost.kind === 'OFFER' ? Math.max(0, Math.min(99, Math.floor(Number(body.cap) || 0))) : 0;
        if (eTitle.length < 4) return json_({ ok: false, error: '제목을 4자 이상 적어 주세요.' });
        var BR = rowsOf_(BOARD_SHEET, BOARD_HEADERS);
        for (var bi = 0; bi < BR.rows.length; bi++) if (String(BR.rows[bi][0]) === eid) BR.sh.getRange(bi + 2, 6, 1, 4).setValues([[eTitle, eText, eTag, eCap || '']]);
      } else {
        var rText = txt_(body.body, 500);
        if (!rText) return json_({ ok: false, error: '내용을 적어 주세요.' });
        var RR = rowsOf_(REPLY_SHEET, REPLY_HEADERS);
        for (var ri = 0; ri < RR.rows.length; ri++) if (String(RR.rows[ri][0]) === eid) RR.sh.getRange(ri + 2, 6).setValue(rText);
      }
    } finally { lock.releaseLock(); }
    if (!admin) bump_('postEdit:' + id, 86400);
    return json_({ ok: true, board: boardFor_(id, admin, boardBuild_()) });
  }

  if (op === 'boardDel') {
    var target = String(body.id || ''), b = board_(), ownerOk = false, isPost = false;
    b.forEach(function (p) {
      if (p.id === target) { isPost = true; ownerOk = admin || p.a === id; }
      p.re.forEach(function (r) { if (r.id === target) ownerOk = admin || r.a === id; });
    });
    if (!ownerOk) return json_({ ok: false, error: '본인 글만 지울 수 있습니다.' });
    lock.waitLock(15000);
    try {
      if (isPost) setStatus_(BOARD_SHEET, BOARD_HEADERS, 0, target, 9, '삭제');
      else setStatus_(REPLY_SHEET, REPLY_HEADERS, 0, target, 6, '삭제');
    } finally { lock.releaseLock(); }
    return json_({ ok: true, board: boardFor_(id, admin, boardBuild_()) });
  }

  if (op === 'perkSave') {
    var p = body.perk || {}, pid = String(p.id || ''), prev = null;
    if (pid) perksAll_().forEach(function (x) { if (x.id === pid) prev = x; });
    if (pid && !prev) return json_({ ok: false, error: '혜택을 찾지 못했습니다.' });
    if (prev && !admin && prev.a !== id) return json_({ ok: false, error: '본인이 등록한 혜택만 고칠 수 있습니다.' });
    if (!admin && tooMany_('perk:' + id, 10)) return json_({ ok: false, error: '오늘은 더 저장할 수 없습니다. 내일 다시 시도해 주세요.' });
    var link = line_(p.link, 300);
    if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link;
    var f = { value: line_(p.value, 20), name: line_(p.name, 40), desc: txt_(p.desc, 300), area: line_(p.area, 20), link: link, how: txt_(p.how, 300), until: line_(p.until, 20) };
    if (!f.value || !f.name || !f.desc) return json_({ ok: false, error: '혜택, 업체명, 설명은 꼭 적어 주세요.' });
    var img = prev ? prev.img : '';
    try {
      if (p.image) img = savePerkImage_(p.image, (f.name || 'perk') + '.jpg');
      else if (p.removeImage) img = '';
    } catch (err) { return json_({ ok: false, error: String(err && err.message || err) }); }
    /* 회원이 새로 등록하거나 반려·대기 중인 것을 고치면 검수 대기. 이미 공개된 것을 고치면 공개 그대로 두고 관리자에게 알린다. */
    var status = admin ? (PERK_STATUS[p.status] ? p.status : (prev ? prev.st : '공개')) : (prev && prev.st === '공개' ? '공개' : '검수 대기');
    var note = admin ? line_(p.note, 200) : (prev ? prev.note : '');
    var providerName = admin && p.pn != null ? line_(p.pn, 40) : (prev ? prev.pn : (me ? me.name : ''));
    var now = new Date(), row = [pid || newId_('k'), status, prev ? prev.at : now, prev ? prev.a : (me ? id : ''), providerName,
      f.value, f.name, f.desc, f.area, f.link, f.how, f.until, img, now, note];
    lock.waitLock(15000);
    try {
      var PR = rowsOf_(PERK_SHEET, PERK_HEADERS), at = -1;
      if (pid) for (var j = 0; j < PR.rows.length; j++) if (String(PR.rows[j][0]) === pid) at = j;
      if (at >= 0) { row[2] = PR.rows[at][2]; PR.sh.getRange(at + 2, 1, 1, row.length).setValues([row]); }
      else PR.sh.appendRow(row);
    } finally { lock.releaseLock(); }
    bigDel_('perks');
    if (!admin) {
      bump_('perk:' + id, 86400);
      var live = status === '공개';
      card_({ to: CLUB_MAIL, subject: '[YCLB Index] ' + (live ? '공개 중인 혜택 수정됨: ' : '혜택 검수 요청: ') + f.name + ' (' + f.value + ')', tag: '관리자 알림 · PERKS',
        title: live ? '공개 중인 혜택이 수정되었습니다' : '혜택 검수 요청이 들어왔습니다',
        text: me.name + ' 님이 혜택을 ' + (prev ? '수정' : '등록') + '했습니다.',
        rows: [['등록한 사람', whoLines_(me)], ['혜택', f.value], ['업체', f.name], ['설명', f.desc]],
        btns: [[live ? 'Perks에서 확인' : 'Perks에서 검수', SITE_URL + '/perks', true]],
        foot: live ? '이미 공개된 혜택이라 수정 내용이 바로 보입니다. 문제가 있으면 관리자 모드에서 고치거나 상태를 바꿔 주세요.' : '관리자 모드를 켠 뒤 Perks 페이지에서 공개 또는 반려를 골라 주세요.' });
    } else if (prev && prev.a && prev.st !== status && (status === '공개' || status === '반려')) {
      /* 관리자가 승인·반려하면 등록한 회원에게 결과를 알린다. */
      var owner = personOf_(prev.a);
      var pub = status === '공개';
      if (owner && owner._email) card_({ to: owner._email, subject: '[YCLB Perks] 등록하신 혜택이 ' + (pub ? '공개되었습니다' : '반려되었습니다') + ': ' + f.name, tag: 'PERKS',
        title: pub ? '등록하신 혜택이 공개되었습니다' : '등록하신 혜택이 반려되었습니다',
        text: owner.name + ' 님, ' + (pub ? '검수를 거쳐 회원들에게 공개되었습니다. 감사합니다. 주변 회원들에게도 알려 주세요.' : '이번에는 공개하지 못했습니다. 고쳐서 다시 저장하시면 다시 검수합니다.'),
        rows: [['업체', f.name], ['혜택', f.value]].concat(!pub && note ? [['관리자 메모', note]] : []),
        btns: [[pub ? 'Perks에서 보기' : 'Perks에서 고치기', SITE_URL + '/perks', true]], foot: MEMBER_FOOT });
    }
    return json_({ ok: true, perks: perksFor_(id, admin), perkIds: perkIds_() });
  }

  if (op === 'perkDel') {
    var did = String(body.id || ''), own = null;
    perksAll_().forEach(function (x) { if (x.id === did) own = x; });
    if (!own || (!admin && own.a !== id)) return json_({ ok: false, error: '본인이 등록한 혜택만 지울 수 있습니다.' });
    lock.waitLock(15000);
    try { setStatus_(PERK_SHEET, PERK_HEADERS, 0, did, 1, '삭제'); } finally { lock.releaseLock(); }
    bigDel_('perks');
    return json_({ ok: true, perks: perksFor_(id, admin), perkIds: perkIds_() });
  }

  if (op === 'propose') {
    if (!me) return json_({ ok: false, error: '관리자 모드에서는 제안할 수 없습니다.' });
    var recs = hostState_().recs[id];
    var isH = !!(recs && recs.length);   // 첫 모임을 여는 회원도 제안할 수 있다(Host 탭 '첫 모임 제안하기')
    if (tooMany_('propose:' + id, 5)) return json_({ ok: false, error: '제안은 하루 5번까지 보낼 수 있습니다.' });
    var q = { title: line_(body.title, 80), date: line_(body.date, 30), place: line_(body.place, 60), cap: line_(body.cap, 10), desc: txt_(body.desc, 1500) };
    if (q.title.length < 2) return json_({ ok: false, error: '모임 이름을 적어 주세요.' });
    var idea = null; if (body.idea) board_().forEach(function (x) { if (x.kind === 'IDEA' && x.id === String(body.idea)) idea = x; });
    lock.waitLock(15000);
    try { tab_(PROPOSE_SHEET, PROPOSE_HEADERS).appendRow([new Date(), id, me.name, me._email, q.title, q.date, q.place, q.cap, q.desc]); }
    finally { lock.releaseLock(); }
    bump_('propose:' + id, 86400);
    var sent = card_({ to: CLUB_MAIL, cc: me._email || '', replyTo: me._email || CLUB_MAIL,
      subject: '[HOST 모임 제안] ' + q.title + ' — ' + me.name, tag: 'HOST · 모임 제안', title: '새 모임 제안: ' + q.title,
      text: (isH ? 'HOST ' : '') + me.name + ' 님의 새 모임 제안입니다.' + (isH ? '' : ' 아직 HOST 기록이 없는 회원의 첫 제안입니다.'),
      rows: [[isH ? '제안한 HOST' : '제안한 회원', whoLines_(me)], ['모임 이름', q.title], ['희망 날짜', q.date || '-'], ['장소', q.place || '-'], ['정원', q.cap || '-']].concat(q.desc ? [['소개', q.desc]] : [], idea ? [['참고한 아이디어', idea.title + '\n열리면 갈게요 ' + (idea.re.length + 1) + '명']] : []),
      foot: '이 메일에 답장하면 ' + me.name + ' 님에게 바로 갑니다. 제안하신 분께는 참조(CC)로 사본이 갔습니다.' });
    return json_({ ok: true, mailed: sent });
  }

  if (op === 'request') return reqSend_(me, id, body);
  return null;
}

/* ================================================================== *
 * 회원 간 요청 (2026-12): Index 카드의 [요청하기] → 받는 사람에게 메일 → 메일의 링크에서 수락·거절.
 *   index_requests 탭에 쌓는다. 요청은 실명(Index 신청서 이름)으로만 간다.
 *   보낸 사람이 고른 연락처(인스타그램·휴대폰·카카오톡)만 받는 사람에게 보인다. 이메일은 어디에도 싣지 않는다.
 *   수락·거절 링크: members.seoulyouthclub.com/respond?r=<요청ID>&s=<서명>. 서명이 맞아야 열린다.
 *   링크를 여는 것만으로는 바뀌지 않고, 페이지의 버튼을 눌러야 바뀐다(메일 보안 검사기가 링크를 미리 열어도 안전).
 * ================================================================== */
var REQ_SHEET = 'index_requests', REQ_HEADERS = ['요청ID', '요청 시각', '보낸 사람ID', '보낸 사람', '받는 사람ID', '받는 사람', '유형', '내용', '공개 연락처', '상태', '응답 시각', '응답 메모'];
var REQ_KINDS = { COFFEE: '커피챗', INTRO: '소개 요청', INFO: '정보 요청', ETC: '기타 요청' };
var REQ_PER_DAY = 1, REQ_LIMIT_MSG = '요청은 하루 1건까지 보낼 수 있습니다. 더 많은 연결을 도와드릴 수 있도록 추후 업데이트로 준비하겠습니다. 내일 다시 이용해 주세요.';
var REQ_DAYS = 30, SITE_URL = 'https://members.seoulyouthclub.com';

function reqSig_(rid) { return hmac_('rq:' + rid).slice(0, 22); }
function reqLink_(rid) { return SITE_URL + '/respond?r=' + encodeURIComponent(rid) + '&s=' + reqSig_(rid); }
function esc_(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
/* 시트에 쓸 때 =,+,-,@ 로 시작하는 글이 수식으로 읽히지 않게 한다. */
function cell_(v) { v = String(v == null ? '' : v); return /^[=+\-@]/.test(v) ? "'" + v : v; }
function phoneFmt_(d) { d = String(d || ''); return d.length === 11 ? d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7) : d.length === 10 ? d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6) : d; }

/* ---------- 메일 양식(2026-12 관리자 확정: 시안 1 — 연한 바탕·검은 선·흰 카드·회색 정보 상자) ----------
 * 회원·관리자에게 가는 모든 안내 메일이 이 양식을 쓴다. 글은 모두 이스케이프한다.
 *   tag    제목 위 작은 빨간 글자(INDEX · BOARD · PERKS · HOST · 관리자 기록)
 *   rows   [['항목', '값'], ...]  값의 줄바꿈은 그대로 줄바꿈
 *   btns   [['글자', '주소', 주버튼?], ...]
 * 메일 앱은 웹 글꼴을 막으므로 기기 기본 글꼴(애플 산돌고딕·맑은 고딕 등)로 깔끔하게 보이게 둔다. */
var MAIL_FONT = "Pretendard,-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Segoe UI','Malgun Gothic','Noto Sans KR',Roboto,'Helvetica Neue',sans-serif";
function reqHtml_(title, rows, text, btns, foot, tag) {
  var tr = (rows || []).map(function (r, i) {
    var line = i ? 'border-top:1px solid #e7e6e1;' : '';
    return '<tr><td style="' + line + 'padding:10px 14px 10px 0;color:#8a8a8a;font-size:13px;white-space:nowrap;vertical-align:top;width:72px">' + esc_(r[0]) + '</td>' +
      '<td style="' + line + 'padding:10px 0;color:#111111;font-size:15px;line-height:1.6">' + esc_(r[1]).replace(/\n/g, '<br>') + '</td></tr>';
  }).join('');
  var b = (btns || []).map(function (x) {
    return '<a href="' + esc_(x[1]) + '" style="display:block;text-align:center;padding:14px 16px;margin:0 0 10px;text-decoration:none;font-weight:700;font-size:15px;border-radius:6px;' +
      (x[2] ? 'background:#C62A2D;color:#ffffff' : 'background:#ffffff;color:#111111;border:1px solid #d0d0d0') + '">' + esc_(x[0]) + '</a>';
  }).join('');
  return mailWrap_((tag ? '<div style="font-size:11px;font-weight:800;letter-spacing:.16em;color:#C62A2D">' + esc_(tag) + '</div>' : '') +
    '<h1 style="font-size:21px;line-height:1.4;margin:8px 0 10px;letter-spacing:-.02em;font-weight:800;color:#111111">' + esc_(title) + '</h1>' +
    (text ? '<p style="margin:0 0 18px;color:#444444;font-size:15px;line-height:1.65">' + esc_(text).replace(/\n/g, '<br>') + '</p>' : '') +
    (tr ? '<div style="background:#f6f6f4;border-radius:8px;padding:6px 16px;margin:0 0 20px"><table style="border-collapse:collapse;width:100%">' + tr + '</table></div>' : '') +
    (b ? '<div style="margin:0 0 6px">' + b + '</div>' : ''), foot);
}
/* 모든 안내 메일의 바깥 틀(제목 줄 · 흰 카드 · 꼬리말). inner 는 이미 이스케이프된 HTML. */
function mailWrap_(inner, foot) {
  return '<div style="background:#f4f3ef;padding:28px 14px;margin:0;font-family:' + MAIL_FONT + ';-webkit-font-smoothing:antialiased"><div style="max-width:540px;margin:0 auto">' +
    '<div style="font-size:12px;font-weight:900;letter-spacing:.2em;color:#111111;padding:0 4px 8px">SEOUL YOUTH CLUB</div>' +
    '<div style="height:2px;background:#111111;margin:0 0 14px;font-size:0;line-height:0">&nbsp;</div>' +
    '<div style="background:#ffffff;border-radius:10px;padding:26px 22px 16px;color:#111111">' + inner + '</div>' +
    '<p style="font-size:12px;color:#999999;line-height:1.6;margin:14px 4px 0">' + esc_(foot || '').replace(/\n/g, '<br>') + '</p></div></div>';
}
function reqText_(title, rows, text, btns, foot) {
  return title + '\n\n' + (text ? text + '\n\n' : '') + (rows || []).map(function (r) { return r[0] + ': ' + String(r[1]).replace(/\n/g, '\n    '); }).join('\n') +
    (btns && btns.length ? '\n\n' + btns.map(function (x) { return x[0] + ': ' + x[1]; }).join('\n') : '') + '\n\n' + (foot || '') + '\n— SEOUL YOUTH CLUB';
}
/* 양식 메일 한 통. o: { to, cc, replyTo, subject, tag, title, text, rows, btns, foot } */
function card_(o) {
  var m = { to: o.to, subject: o.subject, replyTo: o.replyTo || CLUB_MAIL,
    body: reqText_(o.title, o.rows, o.text, o.btns, o.foot), htmlBody: reqHtml_(o.title, o.rows, o.text, o.btns, o.foot, o.tag) };
  if (o.cc) m.cc = o.cc;
  return mail_(m);
}
var MEMBER_FOOT = 'SEOUL YOUTH CLUB 회원에게 보내는 알림입니다. 문의: ' + CLUB_MAIL;
function whoLines_(p) { return p ? [p.name, p.org, p.title].filter(function (x) { return x; }).join('\n') : ''; }
function reqMail_(to, subject, title, rows, text, btns, foot, tag) {
  return card_({ to: to, subject: subject, tag: tag || 'INDEX · 요청', title: title, rows: rows, text: text, btns: btns, foot: foot });
}
/* 보낸 사람 프로필: 이름 / 소속 / 직함을 줄바꿈으로. 빈 칸(비공개 직함 등)은 뺀다. */
function reqWho_(q) { return [q.fromName, q.fromOrg, q.fromTitle].filter(function (x) { return x; }).join('\n'); }
/* 관리자 기록 메일: 요청이 오가면 스크립트 주인(관리자) 메일로 사본을 보낸다. 회원에게는 알리지 않는다.
   발송기(클럽 계정) 한도를 쓰지 않도록 주인 계정에서 주인에게 보낸다. 실패해도 회원 흐름은 그대로 간다. */
function reqAdmin_(subject, title, rows, text) {
  try {
    var to = Session.getEffectiveUser().getEmail();
    if (!to) return;
    MailApp.sendEmail({ to: to, name: 'YCLB Index 기록', subject: '[YCLB 요청 기록] ' + subject,
      body: reqText_(title, rows, text, [], '관리자에게만 가는 기록 메일입니다. 전체 기록: 시트 ' + REQ_SHEET + ' 탭'),
      htmlBody: reqHtml_(title, rows, text, [], '관리자에게만 가는 기록 메일입니다. 전체 기록: 시트 ' + REQ_SHEET + ' 탭', '관리자 기록 · 요청') });
  } catch (err) { /* 기록 메일이 안 나가도 요청은 그대로 */ }
}
function reqAdminRows_(q) {
  return [['보낸 사람', reqWho_(q)], ['받는 사람', [q.toName, q.toOrg].filter(function (x) { return x; }).join('\n')], ['유형', q.kindLabel], ['내용', q.detail], ['연락처', q.contact], ['요청ID', q.id]];
}
/* 메일 세 가지. 샘플 확인(reqMailSample)에서도 같은 함수를 쓴다. */
/* 요청 이름: 커피챗 → 커피챗 요청, 소개 요청 → 그대로 */
function reqNoun_(q) { return /요청$/.test(q.kindLabel) ? q.kindLabel : q.kindLabel + ' 요청'; }
var REQ_FOOT_NEW = '만약 거절하더라도 상세 이유는 전달되지 않습니다. ' + REQ_DAYS + '일 이내 답변이 없으면 요청은 자동으로 만료됩니다.\n문의 또는 불편 사례 발생 시 신고는 ' + CLUB_MAIL + '으로 부탁드리겠습니다.';
var REQ_FOOT_FROM = '요청을 보낸 회원에게만 가는 메일입니다.\n문의 또는 불편 사례 발생 시 신고는 ' + CLUB_MAIL + '으로 부탁드리겠습니다.';
function reqMailNew_(to, q) {
  var link = reqLink_(q.id), noun = reqNoun_(q);
  return reqMail_(to, '[YCLB Index] ' + q.fromName + ' 님이 ' + noun + '을 보냈습니다',
    q.fromName + ' 님이 ' + q.toName + ' 님께 ' + noun + '을 보냈습니다',
    [['보낸 사람', reqWho_(q)], ['유형', q.kindLabel], ['내용', q.detail], ['연락처', q.contact]],
    '수락하신 뒤에는 아래 연락처로 ' + q.fromName + ' 님에게 직접 연락해 주세요.',
    [['수락하기', link + '&a=accept', true], ['거절하기', link + '&a=decline', false]], REQ_FOOT_NEW, 'INDEX · ' + noun);
}
function reqMailAccepted_(to, q, note) {
  var noun = reqNoun_(q);
  return reqMail_(to, '[YCLB Index] ' + q.toName + ' 님이 ' + noun + '을 수락했습니다',
    q.toName + ' 님이 ' + noun + '을 수락했습니다',
    [['받은 사람', q.toName + (q.toOrg ? ' · ' + q.toOrg : '')], ['유형', q.kindLabel], ['보낸 내용', q.detail], ['남기신 연락처', q.contact]].concat(note ? [['남긴 메시지', note]] : []),
    q.fromName + ' 님이 남기신 연락처로 ' + q.toName + ' 님이 직접 연락드릴 예정입니다.', [], REQ_FOOT_FROM, 'INDEX · ' + noun);
}
function reqMailDeclined_(to, q) {
  var noun = reqNoun_(q);
  return reqMail_(to, '[YCLB Index] 보내신 ' + noun + '에 대한 답변',
    '이번에는 연결이 어렵다는 답변을 받았습니다',
    [['받은 사람', q.toName], ['유형', q.kindLabel]],
    '상대방의 일정이나 상황에 따라 어려울 수 있습니다. 다른 회원에게 요청하시거나 Board에 글을 남겨 보세요.',
    [['Board 열기', SITE_URL + '/board', false]], REQ_FOOT_FROM, 'INDEX · ' + noun);
}

function reqSend_(me, id, body) {
  if (!me) return json_({ ok: false, error: '관리자 모드에서는 요청을 보낼 수 없습니다.' });
  var toId = String(body.to || ''), kind = REQ_KINDS[body.kind] ? String(body.kind) : '';
  if (!kind) return json_({ ok: false, error: '요청 유형을 골라 주세요.' });
  if (toId === id) return json_({ ok: false, error: '본인에게는 요청할 수 없습니다.' });
  var to = personOf_(toId);
  if (!to || !to._email) return json_({ ok: false, error: '이 회원에게는 요청을 보낼 수 없습니다.' });
  var detail = txt_(body.detail, 1000);
  if (detail.length < 10) return json_({ ok: false, error: '내용을 10자 이상 적어 주세요.' });
  var c = body.contact || {}, parts = [];
  var ig = igId_(c.ig || ''), kakao = line_(c.kakao, 40);
  if (c.useIg) { if (!ig) return json_({ ok: false, error: '인스타그램 아이디를 적어 주세요.' }); parts.push('인스타그램 @' + ig); }
  if (c.usePhone) { if (!me._phone) return json_({ ok: false, error: '등록된 휴대폰 번호가 없습니다.' }); parts.push('휴대폰 ' + phoneFmt_(me._phone)); }
  if (c.useKakao) { if (!kakao) return json_({ ok: false, error: '카카오톡 아이디를 적어 주세요.' }); parts.push('카카오톡 ID ' + kakao); }
  if (!parts.length) return json_({ ok: false, error: '받는 분이 연락할 방법을 하나 이상 골라 주세요.' });
  /* 트래픽 관리: 회원 한 명당 하루(날짜 기준) 1건. 바꾸려면 REQ_PER_DAY. */
  var dayKey = 'req:' + id + ':' + ymd_(new Date());
  if (tooMany_(dayKey, REQ_PER_DAY)) return json_({ ok: false, limit: true, error: REQ_LIMIT_MSG });
  if (tooMany_('reqTo:' + toId, 10)) return json_({ ok: false, error: '이 회원에게 오늘 요청이 많이 와서 내일 다시 보내 주세요.' });
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  var rid, rowNo;
  try {
    var R = rowsOf_(REQ_SHEET, REQ_HEADERS), from = Date.now() - REQ_DAYS * 864e5;
    var dup = R.rows.some(function (r) { return String(r[2]) === id && String(r[4]) === toId && String(r[9]) === '대기' && new Date(r[1]).getTime() > from; });
    if (dup) return json_({ ok: false, error: '이 회원에게 보낸 요청이 아직 답을 기다리고 있습니다.' });
    rid = newId_('q');
    R.sh.appendRow([rid, new Date(), id, me.name, toId, to.name, kind, cell_(detail), cell_(parts.join('\n')), '대기', '', '']);
    rowNo = R.rows.length + 2;
  } finally { lock.releaseLock(); }
  bump_(dayKey, 86400); bump_('reqTo:' + toId, 86400);
  var rq = { id: rid, fromName: me.name, fromOrg: me.org, fromTitle: me.title, toName: to.name, toOrg: to.org, kindLabel: REQ_KINDS[kind], detail: detail, contact: parts.join('\n') };
  var sent = reqMailNew_(to._email, rq);
  /* 메일이 안 나갔으면(하루 발송 한도 등) 대기로 남기지 않는다. 남기면 30일 동안 다시 보낼 수 없다. */
  if (!sent) {
    try { R.sh.getRange(rowNo, 10).setValue('발송 실패'); } catch (err) { /* 시트에서 직접 고칠 수 있다 */ }
    try { CacheService.getScriptCache().remove(dayKey); } catch (err) { /* 오늘 1건은 쓰지 않은 것으로 */ }
    return json_({ ok: false, error: '지금은 메일을 보낼 수 없어 요청을 보내지 못했습니다. 내일 다시 보내 주세요.' });
  }
  reqAdmin_(me.name + ' → ' + to.name + ' · ' + rq.kindLabel, '새 요청: ' + me.name + ' 님 → ' + to.name + ' 님', reqAdminRows_(rq), '');
  return json_({ ok: true, mailed: true });
}

/* 서명 링크로 여는 요청. 로그인 없이 쓴다(서명이 곧 권한). */
function reqFind_(rid, sig) {
  if (!rid || !sig || reqSig_(rid) !== String(sig)) return null;
  var R = rowsOf_(REQ_SHEET, REQ_HEADERS);
  for (var i = 0; i < R.rows.length; i++) if (String(R.rows[i][0]) === rid) {
    var r = R.rows[i], st = String(r[9] || '대기');
    if (st === '대기' && Date.now() - new Date(r[1]).getTime() > REQ_DAYS * 864e5) st = '만료';
    return { R: R, i: i, st: st, q: { id: rid, fromId: String(r[2]), fromName: String(r[3]), toId: String(r[4]), toName: String(r[5]), kind: String(r[6]),
      kindLabel: REQ_KINDS[r[6]] || '요청', detail: String(r[7]), contact: String(r[8]).split(' · ').join('\n'), at: iso_(r[1]) } };
  }
  return null;
}
function reqPublic_(op, body) {
  var rid = String(body.r || ''), f = reqFind_(rid, body.s);
  if (!f) return json_({ ok: false, error: '링크가 올바르지 않습니다. 메일의 버튼을 다시 눌러 주세요.' });
  var fromP = personOf_(f.q.fromId), toP = personOf_(f.q.toId);
  f.q.fromOrg = fromP ? fromP.org : ''; f.q.fromTitle = fromP ? fromP.title : ''; f.q.toOrg = toP ? toP.org : '';
  var view = { fromName: f.q.fromName, fromOrg: f.q.fromOrg, fromTitle: f.q.fromTitle, toName: f.q.toName, kind: f.q.kindLabel, detail: f.q.detail, contact: f.q.contact, at: f.q.at, status: f.st };
  if (op === 'reqView') return json_({ ok: true, req: view });
  /* op === 'reqAnswer' */
  var act = String(body.act || '');
  if (act !== 'accept' && act !== 'decline') return json_({ ok: false, error: '수락 또는 거절을 골라 주세요.' });
  if (f.st !== '대기') return json_({ ok: true, req: view, already: true });
  if (tooMany_('reqAns:' + rid, 5)) return json_({ ok: false, error: '잠시 뒤 다시 시도해 주세요.' });
  bump_('reqAns:' + rid, 600);
  var note = act === 'accept' ? txt_(body.note, 500) : '';
  var st = act === 'accept' ? '수락' : '거절';
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var R = rowsOf_(REQ_SHEET, REQ_HEADERS);
    for (var i = 0; i < R.rows.length; i++) if (String(R.rows[i][0]) === rid) {
      if (String(R.rows[i][9]) !== '대기') { view.status = String(R.rows[i][9]); return json_({ ok: true, req: view, already: true }); }
      R.sh.getRange(i + 2, 10, 1, 3).setValues([[st, new Date(), cell_(note)]]);
    }
  } finally { lock.releaseLock(); }
  if (fromP && fromP._email) {
    if (act === 'accept') reqMailAccepted_(fromP._email, f.q, note); else reqMailDeclined_(fromP._email, f.q);
  }
  reqAdmin_(f.q.toName + ' 님 ' + st + ' · ' + f.q.fromName + ' 님의 ' + f.q.kindLabel, f.q.toName + ' 님이 요청을 ' + st + '했습니다',
    reqAdminRows_(f.q).concat(note ? [['남긴 메시지', note]] : []), '');
  view.status = st;
  return json_({ ok: true, req: view });
}

/* 스크립트 편집기에서 실행: 회원 안내 메일 양식 샘플 3통(Board 답글·혜택 공개·혜택 반려)을 스크립트 주인 메일로. 가상 내용. */
function mailSample() {
  var me = Session.getEffectiveUser().getEmail(), who = { name: '이서연', org: '누리컨설팅', title: '전략 리드' };
  card_({ to: me, subject: '[YCLB Board] "핀테크 파트너십 경험 있으신 분"에 답변이 왔습니다 (샘플)', tag: 'BOARD', title: '내 글에 새 답변이 왔습니다',
    text: '김도윤 님, 올리신 글에 이서연 님이 답변을 남겼습니다.', rows: [['글', '핀테크 파트너십 경험 있으신 분 계신가요'], ['답변', '작년에 은행 제휴를 3건 진행했습니다. 커피챗으로 자세히 말씀드릴게요.'], ['남긴 사람', whoLines_(who)]],
    btns: [['Board에서 보기', SITE_URL + '/board', true]], foot: MEMBER_FOOT });
  card_({ to: me, subject: '[YCLB Perks] 등록하신 혜택이 공개되었습니다: 여울디자인 (샘플)', tag: 'PERKS', title: '등록하신 혜택이 공개되었습니다',
    text: '김도윤 님, 검수를 거쳐 회원들에게 공개되었습니다. 감사합니다. 주변 회원들에게도 알려 주세요.', rows: [['업체', '여울디자인'], ['혜택', '브랜드 컨설팅 첫 상담 무료']],
    btns: [['Perks에서 보기', SITE_URL + '/perks', true]], foot: MEMBER_FOOT });
  card_({ to: me, subject: '[YCLB Perks] 등록하신 혜택이 반려되었습니다: 여울디자인 (샘플)', tag: 'PERKS', title: '등록하신 혜택이 반려되었습니다',
    text: '김도윤 님, 이번에는 공개하지 못했습니다. 고쳐서 다시 저장하시면 다시 검수합니다.', rows: [['업체', '여울디자인'], ['혜택', '브랜드 컨설팅 첫 상담 무료'], ['관리자 메모', '혜택 조건(기간·대상)을 적어 주세요.']],
    btns: [['Perks에서 고치기', SITE_URL + '/perks', true]], foot: MEMBER_FOOT });
}

/* 스크립트 편집기에서 실행: 세 가지 요청 메일과 관리자 기록 메일 2종 샘플을 스크립트 주인 메일로 보낸다(시트에는 남기지 않는다). */
function reqMailSample() {
  var me = Session.getEffectiveUser().getEmail();
  var q = { id: 'sample', fromName: '김유스', fromOrg: '이음헬스케어', fromTitle: '사업개발 매니저', toName: '이서울', toOrg: '한빛랩스', kindLabel: '커피챗',
    detail: '헬스케어 스타트업에서 B2B 영업을 하고 있습니다. 핀테크 쪽 파트너십 경험을 30분 정도 여쭙고 싶습니다. 다음 주 평일 저녁이면 좋겠습니다.',
    contact: '인스타그램 @youth.sample\n카카오톡 ID youthsample' };
  reqMailNew_(me, q); reqMailAccepted_(me, q, '다음 주 수요일 7시 강남역 어떠세요? 카톡 드릴게요.'); reqMailDeclined_(me, q);
  /* 관리자 기록 메일 2종(새 요청·수락)도 같이 보낸다. */
  reqAdmin_(q.fromName + ' → ' + q.toName + ' · ' + q.kindLabel + ' (샘플)', '새 요청: ' + q.fromName + ' 님 → ' + q.toName + ' 님', reqAdminRows_(q), '');
  reqAdmin_(q.toName + ' 님 수락 · ' + q.fromName + ' 님의 ' + q.kindLabel + ' (샘플)', q.toName + ' 님이 요청을 수락했습니다', reqAdminRows_(q).concat([['남긴 메시지', '다음 주 수요일 7시 강남역 어떠세요? 카톡 드릴게요.']]), '');
}

/* HOST 기록에 참석 DB를 붙인다: 같은 날짜·비슷한 제목의 모임에 참석한 회원 수(호스트 본인 제외). */
function hostAttend_(hs, log) {
  var A; try { A = attRecords_(); } catch (err) { return; }
  if (!A) return;
  var byDate = {}, perDate = {}, inds = {}; indexPeople_().forEach(function (p) { inds[p.id] = p.ind; });
  (log || []).forEach(function (r) { perDate[r.d] = (perDate[r.d] || 0) + 1; });
  Object.keys(A.recs).forEach(function (pid) {
    A.recs[pid].forEach(function (r) { if (ATT_COUNT.indexOf(r.k) < 0) return; var L = byDate[r.d] = byDate[r.d] || {}; (L[r.t || ''] = L[r.t || ''] || {})[pid] = 1; });
  });
  var toks = function (s) { return String(s || '').toLowerCase().replace(/[^0-9a-z가-힣]+/g, ' ').split(' ').filter(function (w) { return w.length >= 2; }); };
  hs.with = {};
  Object.keys(hs.recs).forEach(function (hid) {
    var uniq = {}, total = 0;
    hs.recs[hid].forEach(function (r) {
      var L = byDate[r.d]; if (!L) return;
      var best = null, bestScore = 0, a = toks(r.t);
      Object.keys(L).forEach(function (t) {
        var b = toks(t), sc = a.filter(function (w) { return b.some(function (x) { return x.indexOf(w) >= 0 || w.indexOf(x) >= 0; }); }).length;
        if (sc > bestScore) { bestScore = sc; best = t; }
      });
      if (!best && Object.keys(L).length === 1 && perDate[r.d] === 1) best = Object.keys(L)[0];
      if (best == null) return;
      var ids = Object.keys(L[best]).filter(function (x) { return x !== hid; });
      /* 모임 뒤 이미지에 쓰는 참석자 업종(많은 순 4개). 누구인지 짐작할 수 없게 확인된 참석자 5명, 업종 3개부터만 남긴다. */
      var ct = {}; ids.forEach(function (x) { if (inds[x] && inds[x] !== '기타') ct[inds[x]] = (ct[inds[x]] || 0) + 1; });
      var ks = Object.keys(ct).sort(function (x, y) { return ct[y] - ct[x]; }); if (ids.length >= 5 && ks.length >= 3) r.ind = ks.slice(0, 4);
      r.n = ids.length; total += ids.length; ids.forEach(function (x) { uniq[x] = 1; });
    });
    hs.with[hid] = { total: total, uniq: Object.keys(uniq).length };
  });
}

/* ================================================================== *
 * 참석 DB — 과거 행사 신청 시트 → 회원별 참석 기록 (2026-12)
 *
 * 스크립트 속성 ATTEND_DB_ID = 'SYC 참석 DB (비공개)' 스프레드시트 ID.
 *   sources 탭           행사 신청 응답 시트 목록(형태·포함 여부·행사일은 직차가 고친다)
 *   kakao_attendance 탭  카톡 공지로 확정된 참석자(이름만). 'Index 회원'은 관리자 화면에서 직차가 고른다.
 *   attendance 탭        buildAttendance 가 sources 를 읽어 다시 쓴다(손으로 고치지 않는다).
 *
 * 참석 판정(직차가 시트에 써 온 방식):
 *   이름 칸 색  초록 = 참석 확정 · 노랑 = 확인 중 · 주황/빨강 = 불참
 *   회비·이체확인·입금 칸에 O/○/V/완료 등 표시가 있으면 참석
 *   그 밖은 '신청'(참석으로 세지 않는다). 타임스탬프 없이 손으로 적은 줄은 '수기'(세지 않고 표시만).
 * 사람 연결: 휴대폰 번호가 같을 때 자동(Index·가입 명단과 같은 사람 id). 번호 칸이 비었으면
 *   인스타그램 아이디가 Index 회원 한 명과 정확히 같을 때만. 이름만으론 연결하지 않는다.
 * 기록 인정: 모든 형태를 My Page에 보이되, CORE 는 ATT_COUNT 형태(네트워킹·인사이트·유스미식회)만 센다.
 *   카톡 명단은 이름만 있어 본인 확인(attMine) 또는 관리자 확정(attSet)을 거친 것만 기록이 된다(2026-12 관리자 결정).
 * 번호는 이 비공개 시트 밖으로 나가지 않는다. attendance 탭에도 번호 대신 사람 id와 뒷자리만 쓴다.
 * ================================================================== */

var ATT_KINDS = ['네트워킹', '인사이트', '유스미식회', '모임'];
/* CORE 를 셀 때 인정하는 형태. 소모임('모임')은 기록에는 남지만 CORE 로는 세지 않는다. */
var ATT_COUNT = ['네트워킹', '인사이트', '유스미식회'];
var ATT_HEADERS = ['행사일', '행사명', '형태', '이름', '사람ID', '뒷자리', '상태', '근거', '출처 시트', '가져온 시각'];

/* 'SYC 참석 DB (비공개)' 기본 ID. 시트는 직차 계정 전용이라 ID만으로는 열 수 없다(Notion DB ID와 같은 방식).
   다른 시트를 쓰려면 스크립트 속성 ATTEND_DB_ID 로 바꾼다. */
var ATTEND_DB_DEFAULT = '1rdnwdfttYiohnXkqz9c1iiQ3YJ1qql1MnuCX3Eeyeh0';
function attDb_() {
  var id = prop_('ATTEND_DB_ID') || ATTEND_DB_DEFAULT;
  try { return id ? SpreadsheetApp.openById(id) : null; } catch (err) { return null; }
}

function ymd_(d) { return Utilities.formatDate(d, 'Asia/Seoul', 'yyyy-MM-dd'); }

/* 배경색 → 초록/노랑/주황/빨강/''(흰색·회색·파랑 등은 의미 없음). */
function colorKind_(hex) {
  var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || ''));
  if (!m) return '';
  var r = parseInt(m[1], 16) / 255, g = parseInt(m[2], 16) / 255, b = parseInt(m[3], 16) / 255;
  var mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn;
  if (c < 0.06 || mx < 0.25) return '';
  var h;
  if (mx === r) h = 60 * (((g - b) / c) % 6); else if (mx === g) h = 60 * ((b - r) / c + 2); else h = 60 * ((r - g) / c + 4);
  if (h < 0) h += 360;
  if (h >= 75 && h < 170) return 'green';
  if (h >= 40 && h < 75) return 'yellow';
  if (h >= 18 && h < 40) return 'orange';
  if (h < 18 || h >= 330) return 'red';
  return '';
}

var PAY_MARK = /^(o|ㅇ|○|◯|●|v|✓|✔|✅|y|yes|완료|입금|입금완료|납부|확인|true|1)$/i;

/* 제목에서 행사일 추정. 못 찾으면 ''. */
function guessDate_(title, created) {
  var t = String(title || ''), y0 = String(created || '').slice(0, 4), mo0 = Number(String(created || '').slice(5, 7));
  var m = /(20\d\d)[.\-\s]?(\d\d)[.\-\s]?(\d\d)(?!\d)/.exec(t);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = /(20\d\d)[.\s]?(\d\d)(?!\d)/.exec(t);
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) return m[1] + '-' + m[2] + '-15';
  m = /(?:^|\D)(\d{1,2})\.(\d{2})\s*-/.exec(t);
  if (m && y0) return y0 + '-' + ('0' + m[1]).slice(-2) + '-' + m[2];
  m = /(\d{1,2})월/.exec(t);
  if (m && y0) { var mo = Number(m[1]), y = Number(y0) + (mo < mo0 - 1 ? 1 : 0); return y + '-' + ('0' + mo).slice(-2) + '-15'; }
  return '';
}

/* sources 탭의 시트를 모두 읽어 attendance 탭을 다시 쓴다.
   Apps Script 편집기에서 buildAttendance 를 골라 [실행] 하거나, Index 관리자 화면의 '다시 읽기' 버튼. */
function buildAttendance() {
  var db = attDb_();
  if (!db) throw new Error('스크립트 속성 ATTEND_DB_ID 가 없습니다.');
  var src = db.getSheetByName('sources');
  var last = src.getLastRow();
  if (last < 2) return { rows: 0 };
  var list = src.getRange(2, 1, last - 1, 7).getDisplayValues();
  var out = [], now = new Date(), report = [];
  /* 인스타 아이디 → Index 회원(한 명만 쓰는 아이디만) */
  var igOne = {}, igDup = {};
  indexPeople_().forEach(function (p) { var k = String(p.ig || '').toLowerCase(); if (!k) return; if (igOne[k] && igOne[k] !== p.id) igDup[k] = 1; igOne[k] = p.id; });
  Object.keys(igDup).forEach(function (k) { delete igOne[k]; });
  list.forEach(function (s, i) {
    var title = s[1], kind = s[2], inc = String(s[3]).trim().toUpperCase(), id = s[4];
    if (!id || inc === 'N') { report.push([s[5], inc === 'N' ? '제외' : '']); return; }
    if (ATT_KINDS.indexOf(kind) < 0) kind = '모임';
    try {
      var ss = SpreadsheetApp.openById(id);
      var sh = ss.getSheets().filter(function (x) { return /response|응답/i.test(x.getName()); })[0] || ss.getSheets()[0];
      var rng = sh.getDataRange(), vals = rng.getDisplayValues(), bgs = rng.getBackgrounds();
      var head = vals[0] || [];
      var cName = colOf_(head, ['성함', '이름', 'fullname', 'name']);
      var cPhone = colOf_(head, ['전화번호', '연락처', '휴대폰', 'phone']);
      var cTs = colOf_(head, ['timestamp', '타임스탬프']);
      var cIg = colOf_(head, ['인스타', 'instagram']);
      if (cName < 0) { report.push([s[5], '이름 칸을 못 찾음']); return; }
      var payCols = [];
      head.forEach(function (h, c) {
        var n = String(h || '').replace(/\s+/g, '');
        if (n.length && n.length <= 8 && /이체|입금|회비|납부|결제|예약금/.test(n) && !/정산/.test(n)) payCols.push(c);
      });
      var date = String(s[5] || '').trim(), maxTs = '';
      var rows = [];
      for (var r = 1; r < vals.length; r++) {
        var name = String(vals[r][cName] || '').trim();
        if (!name || name.length > 20) continue;
        var ts = cTs >= 0 ? String(vals[r][cTs] || '').trim() : 'x';
        if (ts && ts !== 'x') { var td = new Date(ts); if (!isNaN(td) && ymd_(td) > maxTs) maxTs = ymd_(td); }
        var col = colorKind_(bgs[r][cName]);
        var paid = payCols.some(function (c) { return PAY_MARK.test(String(vals[r][c] || '').trim()); });
        var st, why;
        if (col === 'red' || col === 'orange') { st = '불참'; why = '색(' + (col === 'red' ? '빨강' : '주황') + ')'; }
        else if (col === 'green') { st = '참석'; why = '색(초록)'; }
        else if (paid) { st = '참석'; why = '회비 표시'; }
        else if (col === 'yellow') { st = '확인중'; why = '색(노랑)'; }
        else if (!ts) { st = '수기'; why = '타임스탬프 없음'; }
        else { st = '신청'; why = ''; }
        var d = cPhone >= 0 ? phoneDigits_(vals[r][cPhone]) : '', pid = d ? personId_(d) : '';
        if (!pid && cIg >= 0) { var ig = igId_(vals[r][cIg]).toLowerCase(); if (ig && igOne[ig]) { pid = igOne[ig]; why = (why ? why + ' · ' : '') + '인스타 일치'; } }
        rows.push([name, pid, d ? d.slice(-4) : '', st, why]);
      }
      if (!date) date = guessDate_(title, s[0]) || maxTs || s[0];
      if (!s[5]) src.getRange(i + 2, 6).setValue(date);
      var att = 0;
      rows.forEach(function (x) {
        if (x[3] === '참석') att++;
        out.push([date, title, kind, x[0], x[1], x[2], x[3], x[4], id, now]);
      });
      report.push([date, '신청 ' + rows.length + ' · 참석 ' + att + (payCols.length ? '' : ' · 회비칸 없음')]);
    } catch (err) {
      report.push([s[5], '열기 실패: ' + String(err && err.message || err).slice(0, 60)]);
    }
  });
  src.getRange(2, 7, report.length, 1).setValues(report.map(function (x) { return [x[1]]; }));
  var sh2 = db.getSheetByName('attendance') || db.insertSheet('attendance');
  sh2.clearContents();
  sh2.getRange(1, 1, 1, ATT_HEADERS.length).setValues([ATT_HEADERS]).setFontWeight('bold');
  sh2.setFrozenRows(1);
  if (out.length) sh2.getRange(2, 1, out.length, ATT_HEADERS.length).setValues(out);
  PropertiesService.getScriptProperties().setProperty('ATTEND_BUILT_AT', now.toISOString());
  try { buildAttStats_(); } catch (err) { bigDel_('attStats'); } buildIndexPayload_();
  return { rows: out.length };
}

/* 카톡 참석 탭: [날짜, 이벤트ID, 모임명, 적힌 이름, 출처, 회원(표시), 확인 상태, 사람ID, 형태, 아니라고 답한 사람ID]
   확인 상태: 확인 필요 → 본인 확인(회원이 누름) → 확인 완료(관리자) / 겹침(두 명 이상이 본인이라고 함) / 제외 */
function kakaoRows_() {
  var db = attDb_(); if (!db) return [];
  var sh = db.getSheetByName('kakao_attendance'); if (!sh) return [];
  var last = sh.getLastRow(); if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, 10).getDisplayValues().map(function (r, i) {
    return { row: i + 2, d: String(r[0]).slice(0, 10), eid: r[1], t: r[2], name: r[3], label: r[5], st: r[6] || '확인 필요', id: r[7], no: r[9] ? r[9].split(',') : [], k: ATT_KINDS.indexOf(r[8]) >= 0 ? r[8] : '모임' };
  }).filter(function (x) { return x.d && x.name; });
}

/* 참석으로 확정된 기록만, 사람 id 별로. 같은 날 같은 사람은 한 번. */
function attRecords_() {
  var db = attDb_();
  var sh = db ? db.getSheetByName('attendance') : null;
  var recs = {}, seen = {}, names = {};
  var add = function (id, d, t, k, src, name) {
    if (!id || !d || ATT_KINDS.indexOf(k) < 0) return;
    var key = id + '|' + d;
    if (seen[key]) return; seen[key] = 1;
    (recs[id] = recs[id] || []).push({ d: d, t: t, k: k, s: src });
    if (name && !names[id]) names[id] = name;
  };
  if (sh && sh.getLastRow() >= 2) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 7).getDisplayValues().forEach(function (r) {
      if (r[6] === '참석') add(r[4], String(r[0]).slice(0, 10), r[1], r[2], 'form', r[3]);
    });
  }
  try { siteAttendance_(add); } catch (err) { /* 신청 시트를 못 읽어도 나머지 기록은 그대로 */ }
  /* 카톡 명단: 관리자가 확정한 것과 본인이 확인한 것만 */
  try { kakaoRows_().forEach(function (x) { if (x.st === '확인 완료') add(x.id, x.d, x.t, x.k, 'kakao', x.label.replace(/\(.*$/, '')); else if (x.st === '본인 확인') add(x.id, x.d, x.t, x.k, 'self', ''); }); } catch (err) { /* 탭이 없으면 건너뛴다 */ }
  Object.keys(recs).forEach(function (id) { recs[id].sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : 0; }); });
  return { recs: recs, names: names };
}

/* 사이트(Events 페이지)로 받은 참석 신청 → 참석 기록. 사이트로 신청을 받기 시작한 행사부터 저절로 쌓인다.
   행사일이 지났고 취소하지 않은 신청 = 참석으로 본다.
   오지 않은 사람은 이 스프레드시트 signups 탭에서 그 줄의 이름 칸을 빨강(또는 주황)으로 칠하면 빠진다.
   사람 연결: 이름 + 휴대폰 뒷자리가 Index 회원 한 명과만 맞을 때(동명이인·같은 뒷자리가 겹치면 연결하지 않는다). */
function siteKind_(ev) {
  if (/미식/.test(ev.title || '')) return '유스미식회';
  if (/인사이트|insight/i.test(ev.title || '')) return '인사이트';
  if (ev.type === 'event') return '네트워킹';
  return '모임';
}
function siteAttendance_(add) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sh || sh.getLastRow() < 2) return;
  var n = sh.getLastRow() - 1;
  var vals = sh.getRange(2, 1, n, HEADERS.length).getValues(), bgs = sh.getRange(2, COL.name + 1, n, 1).getBackgrounds();
  var caps = capacities_(), today = ymd_(new Date()), byKey = {}, dup = {};
  indexPeople_().forEach(function (p) {
    if (!p._phone) return;
    var k = key_(p.name, p._phone);
    if (byKey[k] && byKey[k] !== p.id) dup[k] = 1;
    byKey[k] = p.id;
  });
  vals.forEach(function (r, i) {
    if (!r[COL.eventId] || r[COL.cancel]) return;
    var ev = caps[String(r[COL.eventId])];
    if (!ev || !ev.date || ev.date >= today) return;
    var c = colorKind_(bgs[i][0]);
    if (c === 'red' || c === 'orange') return;
    var k = key_(r[COL.name], r[COL.phone]);
    if (!byKey[k] || dup[k]) return;
    add(byKey[k], ev.date, ev.title || String(r[COL.title] || ''), siteKind_(ev), 'site', '');
  });
}

/* My Page '내 참석 기록'. 본인에게만 내려간다. from = 기록이 남아 있는 가장 이른 날(전체 기준). */
function myAtt_(id) {
  var R = bigGet_('attRecs');
  if (!R) { buildAttStats_(); R = bigGet_('attRecs') || { recs: {}, from: '' }; }
  var today = ymd_(new Date());
  var ask = []; try { ask = attAsk_(id); } catch (err) { /* 탭이 없으면 빈 목록 */ }
  return { list: (R.recs[id] || []).filter(function (r) { return r.d < today; }), from: R.from || '', ask: ask };
}

/* 최근 12개월(오늘 기준 거꾸로) — 매일 새로 계산되므로 기간이 지나면 저절로 빠진다. */
function since12_() { var d = new Date(); d.setFullYear(d.getFullYear() - 1); return ymd_(d); }

/* CORE: 최근 12개월 이벤트(ATT_COUNT = 네트워킹·인사이트·유스미식회) 4회 이상. 소모임('모임')은 세지 않는다. */
function attStats_() {
  return bigGet_('attStats') || buildAttStats_();
}
function buildAttStats_() {
  var A = attRecords_(), today = ymd_(new Date()), from = since12_();
  var out = { core: [], per: {} };
  if (A) {
    Object.keys(A.recs).forEach(function (id) {
      var n = {}, n12 = {};
      ATT_KINDS.forEach(function (k) { n[k] = 0; n12[k] = 0; });
      var past = A.recs[id].filter(function (r) { return r.d <= today; });
      past.forEach(function (r) { n[r.k]++; if (r.d >= from && r.s !== 'self') n12[r.k]++; });   // 본인 확인만 된 것은 관리자가 확정할 때까지 CORE 로 세지 않는다
      var events = ATT_COUNT.reduce(function (t, k) { return t + n12[k]; }, 0);
      var core = events >= 4;
      if (core) out.core.push(id);
      out.per[id] = { n: n, n12: n12, total: past.length, first: past.length ? past[past.length - 1].d : '', last: past.length ? past[0].d : '', core: core };
    });
  }
  var from = '';
  if (A) Object.keys(A.recs).forEach(function (id) { A.recs[id].forEach(function (r) { if (!from || r.d < from) from = r.d; }); });
  bigPut_('attRecs', { recs: A ? A.recs : {}, from: from });
  bigPut_('attStats', out);
  return out;
}

/* 추천인(가입 신청서 '추천인' 칸) → Index 회원. 실명이 명부에 한 명뿐일 때만 연결. 3명 이상이면 CONNECTOR. */
function referrals_(people) {
  var data = readSheet_(prop_('MEMBERS_SHEET_ID'), true);
  var res = { byId: {}, report: [] };
  if (!data) return res;
  var cRef = colOf_(data.head, ['추천인']), cName = colOf_(data.head, ['성함', '이름']), cPhone = colOf_(data.head, ['휴대폰']);
  if (cRef < 0) return res;
  var latest = {};
  data.rows.forEach(function (r, i) {
    var ref = String(r[cRef] || '').replace(/\s*[(（].*$/, '').trim();
    if (!ref || IDX_EMPTY[ref.toLowerCase()] || ref.length > 12) return;
    if (data.colors && isRejectColor_(data.colors[i][cName])) return;
    var who = phoneDigits_(r[cPhone]) || String(r[cName] || '');
    latest[who] = ref;   // 같은 사람이 여러 번 냈으면 마지막 응답
  });
  var counts = {};
  Object.keys(latest).forEach(function (k) { var n = normName_(latest[k]); counts[n] = (counts[n] || 0) + 1; });
  Object.keys(counts).forEach(function (n) {
    var hit = people.filter(function (p) { return normName_(p.name) === n; });
    var st = hit.length === 1 ? 'ok' : hit.length ? 'dup' : 'none';
    if (st === 'ok') res.byId[hit[0].id] = counts[n];
    res.report.push({ label: n, n: counts[n], st: st });
  });
  res.report.sort(function (a, b) { return b.n - a.n; });
  return res;
}

/* 관리자 화면용: 회원별 히스토리 + 카톡 확인 대기열 + Index 밖 참석자. 캐시하지 않는다(관리자만, 가끔). */
function attAdmin_() {
  if (!attDb_()) return { on: false };
  var A = attRecords_();
  var st = attStats_(), people = indexPeople_();
  var idx = {}; people.forEach(function (p) { idx[p.id] = p; });
  var outside = Object.keys(A.recs).filter(function (id) { return !idx[id]; }).map(function (id) {
    var p = st.per[id] || {}; return { id: id, name: A.names[id] || '', total: p.total || 0, last: p.last || '' };
  }).filter(function (x) { return x.total >= 2; }).sort(function (a, b) { return b.total - a.total || (a.last < b.last ? 1 : -1); });
  return {
    on: true, builtAt: prop_('ATTEND_BUILT_AT'), recs: A.recs, per: st.per,
    outside: outside.slice(0, 200),
    roster: people.map(function (p) { return { id: p.id, name: p.name, org: p.org }; })
  };
}

/* ================================================================== *
 * 대기 신청 (2026-12): 마감된 모임의 취소표를 기다린다. Index 회원만, 모임마다 최대 4명.
 *
 *   회원   waitJoin {eventId} → 대기 순번. waitCancel {id}
 *   관리자 waitAdmin → 모임별 명단. waitOffer {eventId} = '자리 1개 났음' → 맨 앞 대기자에게 메일.
 *   답변   메일 버튼(respond?w=…, 서명 링크) 또는 Events 화면에서 [참석하기]/[양보하기] (waitAnswer)
 *   양보하거나 기한이 지나면 다음 순번에게 자동으로 넘어간다(5분 트리거 waitTick_).
 *   기록은 시트 event_waitlist 탭. 상태: 대기 → 안내 → 참석·양보·만료 / 취소
 * 전화번호·이메일은 이 탭에 적지 않는다(명부에서 그때그때 찾는다).
 * ================================================================== */
var WAIT_SHEET = 'event_waitlist', WAIT_HEADERS = ['대기ID', '신청 시각', '이벤트ID', '모임', '모임 날짜', '회원ID', '이름', '상태', '안내 시각', '답변 기한', '처리 시각'];
var WAIT_MAX = 4;
function day_(v) { var d = v ? new Date(v) : null; return d && !isNaN(d.getTime()) ? ymd_(d) : ''; }
function ms_(v) { var t = v ? new Date(v).getTime() : 0; return isNaN(t) ? 0 : t; }
function waitRows_() {
  return rowsOf_(WAIT_SHEET, WAIT_HEADERS).rows.map(function (r, i) {
    return { row: i + 2, id: String(r[0]), at: ms_(r[1]), ev: String(r[2]), title: String(r[3]), date: r[4] instanceof Date ? ymd_(r[4]) : String(r[4]),
      uid: String(r[5]), name: String(r[6]), st: String(r[7]), offAt: ms_(r[8]), due: ms_(r[9]) };
  }).filter(function (w) { return w.id; });
}
/* 화면용 사본(캐시). 바꿀 때는 늘 waitRows_ 로 시트를 다시 읽는다. */
function waitCached_() { var hit = bigGet_('waits'); if (hit) return hit; var l = waitRows_(); bigPut_('waits', l); return l; }
function waitSave_(w, st, extra) {
  var sh = tab_(WAIT_SHEET, WAIT_HEADERS), o = extra || {};
  if (o.offAt) { w.offAt = o.offAt; w.due = o.due; }
  w.st = st;
  sh.getRange(w.row, 8, 1, 4).setValues([[st, w.offAt ? new Date(w.offAt) : '', w.due ? new Date(w.due) : '', new Date()]]);
  bigDel_('waits');
}
function waitLive_(rows, ev) { return rows.filter(function (w) { return w.ev === ev && (w.st === '대기' || w.st === '안내'); }).sort(function (a, b) { return a.at - b.at; }); }
/* 모임 시작 시각(한국시간, ms). 시간이 없거나 못 읽으면 저녁 6시로 본다. */
function eventStart_(date, time) {
  var t = String(time || '').toLowerCase().replace(/\s+/g, ''), m = t.match(/(\d{1,2})(?::(\d{2}))?(am|pm)?/), h = 18, mi = 0;
  if (/점심/.test(t)) h = 12;
  else if (m) {
    h = Number(m[1]); mi = Number(m[2] || 0);
    var ap = m[3] || (/pm/.test(t) || /오후|저녁/.test(t) ? 'pm' : /am/.test(t) || /오전/.test(t) ? 'am' : h < 10 ? 'pm' : '');
    if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0;
  }
  return new Date(date + 'T00:00:00+09:00').getTime() + (h * 60 + mi) * 6e4;
}
/* 답변 기한: 남은 시간의 1/4(1~24시간). 네 명까지 차례가 돌아갈 수 있게 한다. 밤(22~9시)에 끝나면 여유가 있을 때만 아침 10시로 미룬다. */
function waitDue_(now, start) {
  var left = start - now, due = now + Math.max(36e5, Math.min(864e5, left / 4));
  var k = new Date(due + 9 * 36e5), h = k.getUTCHours();
  if (h >= 22 || h < 9) {
    var m = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() + (h >= 22 ? 1 : 0), 10) - 9 * 36e5;
    if (m < start - 6 * 36e5) due = m;
  }
  return due;
}
function dueText_(ms) { return Utilities.formatDate(new Date(ms), 'Asia/Seoul', 'M월 d일 HH:mm'); }
function waitOpen_(meta) {
  if (!meta || !meta.date || meta.kind === 'event' || meta.kind === 'open' || meta.noWait) return false;
  if (eventStart_(meta.date, meta.time) - Date.now() < 36e5) return false;
  if (meta.status === 'closed' || meta.status === 'waitlist') return true;
  return meta.status === 'auto' && meta.capacity > 0;   // 자동: 정원이 찼는지는 waitJoin 에서 신청 명단과 함께 센다
}
function waitSig_(id) { return hmac_('wl:' + id).slice(0, 22); }
function waitEvRows_(w, meta) {
  return [['모임', w.title], ['일시', [w.date, meta && meta.time].filter(String).join(' ')], ['장소', (meta && meta.place) || '']].filter(function (r) { return r[1]; });
}
/* 맨 앞 대기자에게 자리를 안내한다. 잠금을 잡은 곳에서만 부른다. 반환: 안내한 줄 또는 null */
function waitOfferNext_(ev) {
  var meta = capacities_()[ev], next = waitLive_(waitRows_(), ev).filter(function (w) { return w.st === '대기'; })[0];
  if (!next) return null;
  var start = eventStart_(next.date, meta && meta.time), now = Date.now();
  if (start - now < 36e5) return null;   // 시작 1시간 전부터는 자동 안내를 멈춘다
  var due = Math.min(waitDue_(now, start), start - 18e5), p = personOf_(next.uid);
  if (!p || !p._email) { waitSave_(next, '만료'); return waitOfferNext_(ev); }
  var link = SITE_URL + '/respond?w=' + encodeURIComponent(next.id) + '&s=' + waitSig_(next.id);
  next.mailed = card_({ to: p._email, subject: '[YCLB] ' + next.title + ' 자리가 났습니다', tag: 'EVENTS · 대기 신청',
    title: '기다리시던 모임에 자리가 났습니다', text: dueText_(due) + '까지 답해 주세요. 답이 없으면 다음 순번 회원에게 넘어갑니다.',
    rows: waitEvRows_(next, meta).concat([['답변 기한', dueText_(due)]]),
    btns: [['참석하기', link + '&a=accept', true], ['이번에는 양보하기', link + '&a=decline', false]], foot: MEMBER_FOOT });
  waitSave_(next, '안내', { offAt: now, due: due });
  waitNote_(next, next.name + ' 님에게 자리를 안내했습니다', '답변 기한: ' + dueText_(due) + (next.mailed ? '' : '\n주의: 메일이 나가지 않았습니다. 카카오톡으로 직접 알려 주세요.'));
  return next;
}
/* 관리자(스크립트 주인)에게 가는 기록 메일. */
function waitNote_(w, title, text) {
  try {
    var to = Session.getEffectiveUser().getEmail(); if (!to) return;
    var rows = [['모임', w.title + ' · ' + w.date], ['회원', whoLines_(personOf_(w.uid)) || w.name]], foot = '관리자에게만 가는 기록 메일입니다. 전체 기록: 시트 ' + WAIT_SHEET + ' 탭';
    MailApp.sendEmail({ to: to, name: 'YCLB 대기 신청', subject: '[YCLB 대기] ' + title + ' · ' + w.title,
      body: reqText_(title, rows, text, [], foot), htmlBody: reqHtml_(title, rows, text, [], foot, '관리자 기록 · 대기') });
  } catch (err) { /* 기록 메일이 안 나가도 대기는 그대로 */ }
}
/* 답변 처리. 잠금을 잡은 곳에서만 부른다. */
function waitDecide_(w, act) {
  if (w.st !== '안내') return w.st;
  if (w.due && w.due < Date.now()) { waitSave_(w, '만료'); waitNote_(w, w.name + ' 님의 답변 기한이 지났습니다', ''); waitPass_(w); return '만료'; }
  if (act === 'accept') {
    waitSave_(w, '참석');
    waitNote_(w, w.name + ' 님이 참석합니다', '참석 명단(단톡방·인원수)에 넣어 주세요.');
    var p = personOf_(w.uid);
    if (p && p._email) card_({ to: p._email, subject: '[YCLB] ' + w.title + ' 참석이 확정됐습니다', tag: 'EVENTS · 대기 신청', title: '참석이 확정됐습니다',
      text: '회비·단톡방 등 자세한 안내는 관리자가 이어서 드립니다. 사정이 생기면 꼭 미리 알려 주세요.', rows: waitEvRows_(w, capacities_()[w.ev]), btns: [], foot: MEMBER_FOOT });
    return '참석';
  }
  waitSave_(w, '양보'); waitNote_(w, w.name + ' 님이 자리를 양보했습니다', ''); waitPass_(w);
  return '양보';
}
function waitPass_(w) {
  if (!waitOfferNext_(w.ev)) waitNote_(w, '더 기다리는 회원이 없습니다', '자리가 아직 비어 있습니다. 카카오톡 공지로 채워 주세요.');
}
/* 5분마다: 기한이 지난 안내를 닫고 다음 순번으로. 안내 중인 줄이 없으면 시트를 읽지 않는다. */
function waitTick_() {
  var now = Date.now();
  if (!waitCached_().some(function (w) { return w.st === '안내' && w.due < now; })) return;
  waitRows_().filter(function (w) { return w.st === '안내' && w.due < now; }).forEach(function (w) { waitDecide_(w, ''); });
}
/* 회원 화면용: 모임별 대기 인원과 내 순번. */
function waitView_(uid) {
  var out = {}, today = ymd_(new Date());
  waitCached_().forEach(function (w) {
    if (w.date < today) return;
    var o = out[w.ev] = out[w.ev] || { n: 0 };
    if (w.st === '대기' || w.st === '안내') o.n++;
    if (w.uid === uid && (w.st === '대기' || w.st === '안내' || w.st === '참석')) o.my = { id: w.id, st: w.st, due: w.due || 0, at: w.at };
  });
  Object.keys(out).forEach(function (ev) {
    var my = out[ev].my; if (!my || my.st !== '대기') return;
    my.pos = 1 + waitCached_().filter(function (w) { return w.ev === ev && w.st === '대기' && w.at < my.at; }).length;
  });
  return out;
}
function waitPost_(op, body) {
  var lock = LockService.getScriptLock();
  /* 관리자 */
  if (op === 'waitAdmin' || op === 'waitOffer' || op === 'waitDrop') {
    if (!adminOk_(body.adminKey)) return json_(ADMIN_FAIL);
    var note = '';
    if (op !== 'waitAdmin') {
      lock.waitLock(20000);
      try {
        if (op === 'waitOffer') {
          var of = waitOfferNext_(String(body.eventId || ''));
          note = of ? of.name + ' 님에게 안내했습니다. 답변 기한 ' + dueText_(of.due) + (of.mailed ? '' : ' (메일이 나가지 않았습니다. 카카오톡으로 직접 알려 주세요.)') : '안내할 대기자가 없거나 모임 시작 1시간 안입니다.';
        } else {
          var dr = waitRows_().filter(function (w) { return w.id === String(body.id || ''); })[0];
          if (dr) { waitSave_(dr, '취소'); note = dr.name + ' 님을 대기에서 뺐습니다.'; }
        }
      } finally { lock.releaseLock(); }
    }
    var today = ymd_(new Date()), list = waitCached_().filter(function (w) { return w.date >= today; }).sort(function (a, b) { return a.at - b.at; }).map(function (w) {
      var p = personOf_(w.uid) || {};
      return { id: w.id, ev: w.ev, title: w.title, name: w.name, org: p.org || '', nick: p.nick || '', phone: p._phone ? phoneFmt_(p._phone) : '', at: w.at, st: w.st, due: w.due };
    });
    return json_({ ok: true, note: note, list: list, max: WAIT_MAX });
  }
  /* 메일 링크(서명) 또는 로그인한 본인 */
  if (op === 'waitSee' || op === 'waitAnswer') {
    var wid = String(body.w || ''), bySig = !!body.s && waitSig_(wid) === String(body.s), me0 = bySig ? '' : checkToken_(body.token);
    if (!wid || (!bySig && !me0)) return json_({ ok: false, error: '링크가 올바르지 않습니다. 메일의 버튼을 다시 눌러 주세요.' });
    lock.waitLock(20000);
    try {
      var w = waitRows_().filter(function (x) { return x.id === wid && (bySig || x.uid === me0); })[0];
      if (!w) return json_({ ok: false, error: '대기 신청을 찾지 못했습니다.' });
      var act = String(body.act || '');
      if (op === 'waitAnswer') {
        if (act !== 'accept' && act !== 'decline') return json_({ ok: false, error: '참석 또는 양보를 골라 주세요.' });
        waitDecide_(w, act);
      }
      var mt = capacities_()[w.ev] || {}, late = w.st === '안내' && w.due < Date.now();
      return json_({ ok: true, wait: { title: w.title, date: w.date, time: mt.time || '', place: mt.place || '', st: late ? '만료' : w.st, due: w.due }, waits: me0 ? waitView_(me0) : undefined });
    } finally { lock.releaseLock(); }
  }
  /* 아래는 로그인한 회원만 */
  var uid = checkToken_(body.token);
  if (!uid) return json_({ ok: false, expired: true, error: '다시 본인 확인을 해 주세요.' });
  if (op === 'home') return json_(renew_({ ok: true, waits: waitView_(uid), max: WAIT_MAX, news: news_(uid), picks: picks_(uid), hosts: hostCards_() }, body.token, uid));
  var p = personOf_(uid);
  if (!p) return json_({ ok: false, error: '본인 정보를 찾지 못했습니다.' });
  if (op === 'waitJoin') {
    var ev = String(body.eventId || ''), meta = capacities_()[ev];
    if (!waitOpen_(meta)) return json_({ ok: false, error: '지금은 대기 신청을 받지 않는 모임입니다.' });
    if (tooMany_('wait:' + uid, 10)) return json_({ ok: false, error: '오늘은 더 신청할 수 없습니다.' });
    lock.waitLock(20000);
    try {
      if (meta.status === 'auto' && meta.seedCount + rosterOf_(ev).length < meta.capacity) return json_({ ok: false, error: '아직 자리가 있습니다. 새로 고침한 뒤 참석 신청을 해 주세요.' });
      var live = waitLive_(waitRows_(), ev);
      if (live.some(function (x) { return x.uid === uid; })) return json_({ ok: false, error: '이미 대기 중입니다.', waits: waitView_(uid) });
      if (live.length >= WAIT_MAX) return json_({ ok: false, error: '대기 인원(' + WAIT_MAX + '명)이 모두 찼습니다.', waits: waitView_(uid) });
      var nw = { id: newId_('w'), at: Date.now(), ev: ev, title: meta.title, date: meta.date, uid: uid, name: p.name };
      tab_(WAIT_SHEET, WAIT_HEADERS).appendRow([nw.id, new Date(nw.at), ev, cell_(meta.title), "'" + meta.date, uid, p.name, '대기', '', '', '']);
      SpreadsheetApp.flush(); bigDel_('waits');
      waitNote_(nw, p.name + ' 님이 대기를 신청했습니다', '대기 ' + (live.length + 1) + '번. 자리가 나면 관리자 페이지 이벤트에서 [자리 났음]을 눌러 주세요.');
    } finally { lock.releaseLock(); }
    bump_('wait:' + uid, 86400);
    return json_({ ok: true, waits: waitView_(uid) });
  }
  if (op === 'waitCancel') {
    lock.waitLock(20000);
    try {
      var c = waitRows_().filter(function (x) { return x.id === String(body.id || '') && x.uid === uid; })[0];
      if (!c) return json_({ ok: false, error: '대기 신청을 찾지 못했습니다.' });
      if (c.st === '안내') waitDecide_(c, 'decline'); else if (c.st === '대기') waitSave_(c, '취소');
    } finally { lock.releaseLock(); }
    return json_({ ok: true, waits: waitView_(uid) });
  }
  return json_({ ok: false, error: 'unknown op' });
}

/* 새 소식(Events 첫 화면). 최근 30일. 무엇이 '지난 방문 이후'인지는 화면이 고른다. 회원 수는 보내지 않는다. */
function news_(uid) {
  var from = Date.now() - 30 * 864e5, since = ymd_(new Date(from)), out = { members: [], posts: [], replies: [], perks: [] };
  indexPeople_().forEach(function (p) { if (p.id !== uid && p.at && p.at >= since) out.members.push({ name: p.name, org: p.org || '', at: p.at }); });
  out.members.sort(function (a, b) { return a.at < b.at ? 1 : -1; }); out.members = out.members.slice(0, 12);
  try {
    board_().forEach(function (p) {
      if (isPick_(p)) return;
      if (p.a !== uid && p.ts >= from) out.posts.push({ id: p.id, t: p.title, ts: p.ts });
      if (p.a === uid) p.re.forEach(function (r) { if (r.a !== uid && r.ts >= from) out.replies.push({ id: p.id, t: p.title, ts: r.ts }); });
    });
    perksAll_().forEach(function (k) { if (k.st === '공개' && k.a !== uid && ms_(k.at) >= from) out.perks.push({ n: k.name, v: k.value, ts: ms_(k.at) }); });
  } catch (err) { /* 탭이 없으면 빈 목록 */ }
  out.posts = out.posts.slice(0, 5); out.replies = out.replies.slice(-5); out.perks = out.perks.slice(-3);
  return out;
}

/* ---------- 캘린더 구독(ICS) ---------- */
function icsText_(v) { return String(v || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
function calendarIcs_() {
  var caps = capacities_(), from = ymd_(new Date(Date.now() - 7 * 864e5)), z = function (ms) { return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, ''); };
  var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SEOUL YOUTH CLUB//Events//KO', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:SEOUL YOUTH CLUB', 'X-WR-TIMEZONE:Asia/Seoul', 'REFRESH-INTERVAL;VALUE=DURATION:PT12H', 'X-PUBLISHED-TTL:PT12H'];
  Object.keys(caps).forEach(function (id) {
    var e = caps[id]; if (!e.date || e.date < from) return;
    var st = eventStart_(e.date, e.time);
    L.push('BEGIN:VEVENT', 'UID:' + id + '@seoulyouthclub', 'DTSTAMP:' + z(Date.now()), 'DTSTART:' + z(st), 'DTEND:' + z(st + 2 * 36e5),
      'SUMMARY:' + icsText_((e.status === 'soon' ? '[모집 예정] ' : e.status === 'closed' ? '[마감] ' : '') + e.title));
    if (e.place) L.push('LOCATION:' + icsText_(e.place));
    L.push('DESCRIPTION:' + icsText_((e.host ? '호스트: ' + e.host + '\n' : '') + SITE_URL + '/?e=' + encodeURIComponent(id) + '&f=c'), 'END:VEVENT');
  });
  L.push('END:VCALENDAR');
  return L.join('\r\n');
}

/* ================================================================== *
 * 이용 통계 (관리자 페이지 '이용 현황')
 *
 * 어느 페이지에 얼마나 머물고 어떤 기능을 쓰는지만 센다. assets/stats.js 가 페이지를 떠날 때 한 번 보낸다.
 * 회원이 누구인지는 받지도 남기지도 않는다: 방문은 브라우저가 스스로 만든 임의 번호로만 구분하고,
 * 토큰·이름·검색어·누구의 카드를 봤는지는 보내지 않는다. IP 주소도 Apps Script 에서는 볼 수 없다.
 * 원본은 site_stats 탭에 180일 두고 지운다.
 * ================================================================== */
var STAT_SHEET = 'site_stats', STAT_HEADERS = ['시각', '브라우저 번호', '방문 번호', '페이지', '들어온 곳', '처음', '머문 초', '스크롤 %', '로그인', '기기', '기능'];
var STAT_PAGES = { events: 1, index: 1, board: 1, perks: 1, host: 1, my: 1, about: 1, respond: 1 };
var STAT_FROM = { direct: 1, kakao: 1, instagram: 1, mail: 1, search: 1, calendar: 1, other: 1 };
var STAT_DAYS = 180, STAT_DAY_MAX = 5000;
function statRow_(b) {
  var id = /^[a-z0-9]{8,20}$/, num = function (v, max) { v = Math.round(Number(v)); return v > 0 ? Math.min(v, max) : 0; };
  if (!id.test(String(b.v)) || !id.test(String(b.s)) || STAT_PAGES[b.p] !== 1) return null;
  var from = STAT_PAGES[b.f] === 1 || STAT_FROM[b.f] === 1 ? b.f : 'other', x = b.x && typeof b.x === 'object' ? b.x : {};
  var feats = Object.keys(x).filter(function (k) { return /^[a-z][a-z_]{1,19}$/.test(k) && num(x[k], 99); }).slice(0, 25).map(function (k) { return k + ':' + num(x[k], 99); }).join(',');
  return [new Date(), 'b' + b.v, 's' + b.s, b.p, from, b.n ? 1 : 0, num(b.t, 1800), num(b.d, 100), b.l ? 1 : 0, b.m ? 'm' : 'pc', feats];
}
function statAdd_(b) {
  var row = statRow_(b);
  var dk = 'stat:' + ymd_(new Date());
  if (!row || tooMany_(dk, STAT_DAY_MAX)) return json_({ ok: false });
  bump_(dk, 21600);
  tab_(STAT_SHEET, STAT_HEADERS).appendRow(row);
  return json_({ ok: true });
}
function statTrim_() {
  var today = ymd_(new Date()); if (prop_('STAT_TRIM_AT') === today) return;
  PropertiesService.getScriptProperties().setProperty('STAT_TRIM_AT', today);
  var R = rowsOf_(STAT_SHEET, STAT_HEADERS), cut = Date.now() - STAT_DAYS * 864e5, n = 0;
  while (n < R.rows.length && ms_(R.rows[n][0]) < cut) n++;   // 시간순으로 쌓인다
  if (n) R.sh.deleteRows(2, n);
}
function statReport_(days) { return statSum_(rowsOf_(STAT_SHEET, STAT_HEADERS).rows, Math.max(1, Math.min(STAT_DAYS, days)), Date.now()); }
function median_(a) { if (!a.length) return 0; a = a.slice().sort(function (x, y) { return x - y; }); var m = a.length >> 1; return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2); }
/* 시트 줄 → 요약. 한 페이지를 여러 번 나눠 보내도(탭 전환) '처음'이 1인 줄만 방문으로 세고, 머문 시간은 더한다. */
function statSum_(rows, days, now) {
  var cut = now - days * 864e5, V = {}, S = {}, P = {}, F = {}, X = {}, SRC = {}, W = {}, D = {};
  var add = function (o, k, n) { o[k] = (o[k] || 0) + (n || 1); }, size = function (o) { return Object.keys(o).length; }, FIRST = {};
  rows.forEach(function (r) { var t = ms_(r[0]), v = String(r[1]); if (t && (!FIRST[v] || t < FIRST[v])) FIRST[v] = t; });
  rows.forEach(function (r) {
    var t = ms_(r[0]); if (!t) return;
    var v = String(r[1]), wk = Math.floor((now - t) / (7 * 864e5)), day = day_(t);
    if (wk < 9 && wk >= 0) { W[wk] = W[wk] || {}; W[wk][v] = 1; }
    if (t < cut || t > now) return;
    var s = String(r[2]), p = String(r[3]), first = Number(r[5]) === 1;
    var dd = D[day] = D[day] || { v: {}, s: {}, b: {}, l: {}, p: {} };
    dd.v[v] = 1; dd.s[s] = 1; if (day_(FIRST[v]) < day) dd.b[v] = 1; if (Number(r[8])) dd.l[v] = 1; if (first) add(dd.p, p);
    var vv = V[v] = V[v] || { days: {}, login: 0 }; vv.days[day] = 1; if (Number(r[8])) vv.login = 1;
    var ss = S[s] = S[s] || { t: 0, path: [], m: r[9] === 'm', x: {} };
    var pp = P[p] = P[p] || { n: 0, v: {}, sec: {}, dep: {} };
    pp.v[v] = 1; var key = s + '|' + p;
    pp.sec[key] = (pp.sec[key] || 0) + Number(r[6] || 0); pp.dep[key] = Math.max(pp.dep[key] || 0, Number(r[7] || 0)); ss.t += Number(r[6] || 0);
    if (first) {
      pp.n++; ss.path.push([t, p]);
      if (STAT_FROM[r[4]] === 1) { if (ss.path.length === 1) add(SRC, String(r[4])); } else add(F, r[4] + '>' + p);
    }
    String(r[10] || '').split(',').forEach(function (kv) {
      var a = kv.split(':'), n = Number(a[1]); if (!a[0] || !n) return;
      var x = X[a[0]] = X[a[0]] || { n: 0, v: {} }; x.n += n; x.v[v] = 1; ss.x[a[0]] = 1;
    });
  });
  var vs = Object.keys(V), ses = Object.keys(S).map(function (k) { return S[k]; }), exits = {}, starts = {};
  ses.forEach(function (s) { if (!s.path.length) return; s.path.sort(function (a, b) { return a[0] - b[0]; }); add(starts, s.path[0][1]); add(exits, s.path[s.path.length - 1][1]); });
  /* 날짜별 추이: 방문이 없던 날도 0으로 채운다. v 방문자, b 그중 전에도 온 방문자, s 방문, l 로그인한 방문자, p 페이지별 열린 횟수 */
  var daily = [];
  for (var i = days - 1; i >= 0; i--) { var k0 = ymd_(new Date(now - i * 864e5)), x = D[k0]; daily.push(x ? { d: k0, v: size(x.v), b: size(x.b), s: size(x.s), l: size(x.l), p: x.p } : { d: k0, v: 0, b: 0, s: 0, l: 0, p: {} }); }
  var has = function (k) { return ses.filter(function (s) { return s.x[k]; }).length; };
  return { days: days, daily: daily, visitors: vs.length, visits: ses.length, returning: vs.filter(function (v) { return size(V[v].days) >= 2; }).length, login: vs.filter(function (v) { return V[v].login; }).length,
    mobile: ses.filter(function (s) { return s.m; }).length, sec: median_(ses.map(function (s) { return s.t; })), one: ses.filter(function (s) { return s.path.length === 1; }).length,
    pages: Object.keys(P).map(function (k) { var p = P[k]; return { p: k, n: p.n, v: size(p.v), sec: median_(Object.keys(p.sec).map(function (x) { return p.sec[x]; })), dep: median_(Object.keys(p.dep).map(function (x) { return p.dep[x]; })), start: starts[k] || 0, exit: exits[k] || 0 }; }).sort(function (a, b) { return b.n - a.n; }),
    flows: Object.keys(F).map(function (k) { return [k, F[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 12),
    sources: Object.keys(SRC).map(function (k) { return [k, SRC[k]]; }).sort(function (a, b) { return b[1] - a[1]; }),
    features: Object.keys(X).map(function (k) { return { k: k, n: X[k].n, v: size(X[k].v) }; }).sort(function (a, b) { return b.v - a.v || b.n - a.n; }),
    funnel: { gate: has('gate'), login: has('login'), form: has('form'), wait: has('wait'), rqOpen: has('rq_open'), rqSend: has('rq_send') },
    weeks: [7, 6, 5, 4, 3, 2, 1, 0].map(function (k) { var a = Object.keys(W[k] || {}), b = W[k + 1] || {}; return { w: k, v: a.length, back: a.filter(function (x) { return b[x]; }).length }; }) };
}

/* ================================================================== *
 * 레터 시안 — 조건이 되면 관리자에게만 시안을 메일로 보낸다. 회원에게는 보내지 않는다.
 *
 * 조건(2026-12 결정, 둘 다 만족할 때):
 *   앞으로 LETTER.soonDays 일 안에 예정된 모임이 LETTER.soon 개 이상
 *   앞으로 LETTER.openDays 일 안의 모임 중 지금 모집 중인 것이 LETTER.open 개 이상
 * 하루 한 번(아침 9시 이후) 확인하고, 시안을 보냈으면 LETTER.gap 일 동안 다시 보내지 않는다.
 * ================================================================== */
var LETTER = { soonDays: 14, soon: 3, openDays: 30, open: 2, gap: 14 };
function letterCheck_() {
  var caps = capacities_(), now = Date.now(), today = ymd_(new Date(now)), to = function (n) { return ymd_(new Date(now + n * 864e5)); }, soon = [], open = [];
  Object.keys(caps).forEach(function (id) {
    var e = caps[id]; if (!e.date || e.date < today) return;
    var st = e.status, rec;
    if (st === 'soon' && e.openAt && e.openAt <= today) st = 'auto';
    rec = st === 'open' || (st === 'auto' && !(e.capacity && e.seedCount + rosterOf_(id).length >= e.capacity));
    var x = { id: id, t: e.title, d: e.date, time: e.time, place: e.place, st: rec ? '모집 중' : st === 'soon' ? '모집 예정' : waitOpen_(e) ? '마감 · 대기 신청 가능' : '마감' };
    if (e.date <= to(LETTER.soonDays)) soon.push(x);
    if (rec && e.date <= to(LETTER.openDays)) open.push(x);
  });
  var by = function (a, b) { return a.d < b.d ? -1 : 1; };
  return { ok: soon.length >= LETTER.soon && open.length >= LETTER.open, soon: soon.sort(by), open: open.sort(by), need: LETTER, last: prop_('LETTER_AT') || '' };
}
/* 시안에 들어갈 묶음. 각 줄 [제목, 설명, 링크]. 내용이 없는 묶음은 빠진다. */
function letterParts_(c) {
  var DOW = ['일', '월', '화', '수', '목', '금', '토'], cut = Date.now() - 14 * 864e5, since = ymd_(new Date(cut)), seen = {}, parts = [];
  var when = function (e) { var d = e.d.split('-').map(Number); return d[1] + '월 ' + d[2] + '일 ' + DOW[new Date(Date.UTC(d[0], d[1] - 1, d[2])).getUTCDay()] + (e.time ? ' ' + e.time : ''); };
  var line = function (e) { seen[e.id] = 1; return [e.t, [when(e), e.place, e.st].filter(String).join(' · '), SITE_URL + '/?e=' + encodeURIComponent(e.id) + '&f=m']; };
  var who = function (p) { return [p.name, p.org].filter(String).join(' · '); };
  parts.push(['지금 신청할 수 있는 모임', c.open.map(line)]);
  parts.push(['2주 안에 열리는 모임', c.soon.filter(function (e) { return !seen[e.id]; }).map(line)]);
  try { parts.push(['Board에 새로 올라온 글', board_().filter(function (p) { return p.ts >= cut && !isPick_(p); }).slice(0, 3).map(function (p) { return [p.title, [p.n, p.org].filter(String).join(' · '), SITE_URL + '/board#post-' + p.id]; })]); } catch (err) { /* 탭이 없으면 뺀다 */ }
  var P = indexPeople_(), G = P.filter(function (p) { return p.give && p.give.length >= 8; }), k = Math.floor(Date.now() / (14 * 864e5));
  /* '도움 줄 수 있는 것'은 2주마다 두 명씩 돌아가며 */
  parts.push(['회원이 줄 수 있는 도움', G.length ? [0, 1].slice(0, G.length).map(function (i) { var p = G[(k * 2 + i) % G.length]; return [p.give.replace(/\s+/g, ' ').slice(0, 70) + (p.give.length > 70 ? '…' : ''), who(p), SITE_URL + '/yclb-index']; }) : []]);
  parts.push(['새로 등록하거나 소개를 고친 회원', P.filter(function (p) { return p.at && p.at >= since; }).sort(function (a, b) { return a.at < b.at ? 1 : -1; }).slice(0, 3).map(function (p) { return [who(p), [p.ind, p.job].filter(function (x) { return x; }).join(' · '), SITE_URL + '/yclb-index']; })]);
  return parts.filter(function (x) { return x[1].length; });
}
function letterDraft_(c) {
  var to = Session.getEffectiveUser().getEmail(); if (!to) return false;
  var parts = letterParts_(c), title = c.open.length ? '지금 신청할 수 있는 모임 ' + c.open.length + '개' : '다가오는 모임 ' + c.soon.length + '개';
  var note = '시안입니다. 회원에게는 보내지 않았습니다. 2주 안의 모임 ' + c.soon.length + '개(기준 ' + LETTER.soon + ') · 한 달 안의 모집 중 모임 ' + c.open.length + '개(기준 ' + LETTER.open + ')';
  var html = '<div style="font-size:11px;font-weight:800;letter-spacing:.16em;color:#C62A2D">SEOUL YOUTH CLUB LETTER</div>' +
    '<h1 style="font-size:21px;line-height:1.4;margin:8px 0 18px;letter-spacing:-.02em;font-weight:800;color:#111111">' + esc_(title) + '</h1>' +
    parts.map(function (s) {
      return '<div style="border-top:1px solid #e7e6e1;padding:16px 0 4px"><div style="font-size:12px;font-weight:800;color:#C62A2D;margin:0 0 10px">' + esc_(s[0]) + '</div>' + s[1].map(function (x) {
        return '<div style="margin:0 0 14px"><a href="' + esc_(x[2]) + '" style="font-size:15px;font-weight:700;line-height:1.5;color:#111111;text-decoration:none">' + esc_(x[0]) + '</a><div style="font-size:13px;color:#666666;line-height:1.6">' + esc_(x[1]) + '</div></div>';
      }).join('') + '</div>';
    }).join('') + '<a href="' + SITE_URL + '/?f=m" style="display:block;text-align:center;padding:14px 16px;margin:6px 0 10px;text-decoration:none;font-weight:700;font-size:15px;border-radius:6px;background:#C62A2D;color:#ffffff">모임 전체 보기</a>';
  MailApp.sendEmail({ to: to, name: 'YCLB 레터 시안', subject: '[레터 시안] ' + title, body: note + '\n\n' + parts.map(function (s) { return '[' + s[0] + ']\n' + s[1].map(function (x) { return x[0] + '\n  ' + x[1] + '\n  ' + x[2]; }).join('\n'); }).join('\n\n'),
    htmlBody: '<div style="padding:12px 16px;font-size:13px;line-height:1.6;color:#444444;background:#fff6d9">' + esc_(note) + '</div>' + mailWrap_(html, 'SEOUL YOUTH CLUB 회원에게 보내는 소식입니다.\n수신을 원하지 않으시면 이 메일에 답장해 주세요.') });
  PropertiesService.getScriptProperties().setProperty('LETTER_AT', ymd_(new Date()));
  return true;
}
function letterTick_() {
  var now = new Date(), today = ymd_(now); if (Utilities.formatDate(now, 'Asia/Seoul', 'HH') < '09' || prop_('LETTER_CHECK_AT') === today) return;
  PropertiesService.getScriptProperties().setProperty('LETTER_CHECK_AT', today);
  var last = prop_('LETTER_AT'); if (last && last > ymd_(new Date(now.getTime() - LETTER.gap * 864e5))) return;
  var c = letterCheck_(); if (c.ok) letterDraft_(c);
}

/* ================================================================== *
 * 모임 아이디어 · 추천 장소 (Events 페이지의 탭, Index 회원만)
 *   Board 와 같은 탭(board_posts · board_replies)에 종류 IDEA · PLACE 로 쌓는다. Board 화면에는 나오지 않는다.
 *   IDEA  제목 = 모임, 태그 = 때. '열리면 갈게요'는 답글 한 줄. IDEA_DAYS 가 지나면 저절로 내려간다.
 *         호스트가 다음 모임을 고를 때 보는 참고 숫자일 뿐이다. 인원이 모여도 서버가 모임을 열거나 약속하지 않는다.
 *         누가 눌렀는지는 관리자에게만 보인다. 회원에게는 숫자만 보낸다.
 *   PLACE 제목 = 이름, 태그 = '지역|분류', 본문 = 추천 이유. 기한 없음.
 * ================================================================== */
var IDEA_DAYS = 60, IDEA_WHEN = ['평일 저녁', '주말 낮', '주말 저녁', '언제든'], PLACE_KIND = ['식사', '와인·바', '카페', '공간'];
function isPick_(p) { return p.kind === 'IDEA' || p.kind === 'PLACE'; }
function picks_(uid) {
  var out = { ideas: [], places: [] };
  try {
    board_().forEach(function (p) {
      if (p.kind === 'IDEA') out.ideas.push({ id: p.id, t: p.title, w: p.tag, ts: p.ts, n: p.re.length + 1, own: p.a === uid, my: p.a === uid || p.re.some(function (r) { return r.a === uid; }) });
      if (p.kind === 'PLACE') { var g = p.tag.split('|'); out.places.push({ id: p.id, n: p.title, a: g[0], k: g[1] || '', b: p.body, by: p.n, own: p.a === uid }); }
    });
  } catch (err) { /* 탭이 없으면 빈 목록 */ }
  out.ideas.sort(function (a, b) { return b.n - a.n || b.ts - a.ts; });
  return out;
}
function picksAdmin_() {
  return board_().filter(isPick_).map(function (p) { return { id: p.id, k: p.kind, t: p.title, w: p.tag.replace('|', ' · '), b: p.body, ts: p.ts, who: [p.n].concat(p.re.map(function (r) { return r.n; })) }; });
}
function pickPost_(op, body) {
  var admin = !!(body.adminKey && adminOk_(body.adminKey)); if (body.adminKey && !admin) return json_(ADMIN_FAIL);
  var uid = admin ? '' : checkToken_(body.token); if (!admin && !uid) return json_({ ok: false, expired: true, error: '다시 본인 확인을 해 주세요.' });
  var me = uid ? personOf_(uid) : null, fail = function (m) { return json_({ ok: false, error: m }); }, lock = LockService.getScriptLock();
  if (!admin && !me) return fail('본인 정보를 찾지 못했습니다.');
  var post = null; if (body.id) board_().forEach(function (p) { if (isPick_(p) && p.id === String(body.id)) post = p; });
  if (op === 'pickDel') {
    if (!post || (!admin && post.a !== uid)) return fail('본인이 올린 것만 지울 수 있습니다.');
    lock.waitLock(15000); try { setStatus_(BOARD_SHEET, BOARD_HEADERS, 0, post.id, 9, '삭제'); } finally { lock.releaseLock(); }
  } else if (admin) return fail('회원 로그인 후 할 수 있습니다.');
  else if (op === 'pickVote') {
    if (!post || post.kind !== 'IDEA') return fail('아이디어를 찾지 못했습니다. 새로 고쳐 주세요.');
    if (post.a === uid) return fail('내가 올린 아이디어입니다.');
    if (tooMany_('pickV:' + uid, 60)) return fail('오늘은 더 누를 수 없습니다.');
    lock.waitLock(15000);
    try {
      var had = null; board_().forEach(function (p) { if (p.id === post.id) p.re.forEach(function (r) { if (r.a === uid) had = r; }); });
      if (body.on && !had) tab_(REPLY_SHEET, REPLY_HEADERS).appendRow([newId_('r'), post.id, new Date(), uid, me.name, '열리면 갈게요', '공개']);
      if (!body.on && had) setStatus_(REPLY_SHEET, REPLY_HEADERS, 0, had.id, 6, '삭제');
      SpreadsheetApp.flush(); boardBuild_();
    } finally { lock.releaseLock(); }
    bump_('pickV:' + uid, 86400);
  } else if (op === 'pickAdd') {
    var place = body.kind === 'PLACE', title = line_(body.title, 40), tag, why = place ? line_(body.why, 80) : '';
    if (title.length < 2) return fail(place ? '장소 이름을 적어 주세요.' : '어떤 모임인지 적어 주세요.');
    if (place) {
      var area = line_(body.area, 12).replace(/\|/g, ''); if (!area) return fail('동네를 적어 주세요. 예: 성수');
      tag = area + '|' + (PLACE_KIND.indexOf(String(body.cat)) >= 0 ? body.cat : PLACE_KIND[0]);
    } else tag = IDEA_WHEN.indexOf(String(body.when)) >= 0 ? String(body.when) : IDEA_WHEN[3];
    if (tooMany_('pick:' + uid, 5)) return fail('하루 5개까지 올릴 수 있습니다.');
    var same = title.replace(/\s/g, '').toLowerCase();
    if (board_().some(function (p) { return p.kind === (place ? 'PLACE' : 'IDEA') && p.title.replace(/\s/g, '').toLowerCase() === same; })) return fail('이미 올라와 있습니다.');
    lock.waitLock(15000);
    try { tab_(BOARD_SHEET, BOARD_HEADERS).appendRow([newId_('p'), new Date(), uid, me.name, place ? 'PLACE' : 'IDEA', cell_(title), cell_(why), cell_(tag), '', '공개']); } finally { lock.releaseLock(); }
    bump_('pick:' + uid, 86400);
    card_({ to: CLUB_MAIL, subject: '[YCLB Events] ' + (place ? '추천 장소: ' : '모임 아이디어: ') + title, tag: '관리자 알림 · EVENTS', title: place ? '추천 장소가 올라왔습니다' : '모임 아이디어가 올라왔습니다',
      rows: [['올린 사람', whoLines_(me)], [place ? '장소' : '모임', title], [place ? '동네 · 분류' : '때', tag.replace('|', ' · ')]].concat(why ? [['추천 이유', why]] : []),
      btns: [['Events에서 확인', SITE_URL + '/#' + (place ? 'places' : 'ideas'), true]], foot: '사전 승인 없이 바로 보입니다. 관리자 페이지 이벤트 탭에서 지울 수 있습니다.' });
  } else return fail('unknown op');
  if (op !== 'pickVote') boardBuild_();
  return json_({ ok: true, picks: admin ? picksAdmin_() : picks_(uid) });
}

/* ================================================================== *
 * 카톡 명단의 이름 확인 (kakao_attendance 탭)
 *   회원   My Page의 '오셨나요?'에 답한다(attMine). 이름이 맞는 로그인 회원에게만 묻는다.
 *          관리자가 확정하기 전까지 '본인 확인'으로 기록에 보이고, 두 명이 같은 이름을 자기라고 하면 '겹침'이 되어 기록에서 빠진다.
 *   관리자 후보 중에서 고르면(attSet) '확인 완료'. 한 번 확정한 카톡 이름은 다음 명단에서 맨 앞 후보가 된다.
 *   후보의 뒷자리는 관리자에게만 보낸다.
 * ================================================================== */
function attNorm_(v) { return String(v || '').replace(/[(（\[].*$/, '').replace(/\s+/g, '').toLowerCase(); }
function attGiven_(name) {
  var n = attNorm_(name); if (!/^[가-힣]+$/.test(n)) return '';
  return n.length >= 4 || (n.length === 3 && /^(남궁|황보|선우|독고|제갈|사공|서문)/.test(n)) ? n.slice(2) : n.slice(1);
}
/* 이름을 찾을 사람 목록: Index 회원 + 가입 완료 회원. x = Index 회원인지. */
function attPool_(people, guests) {
  return people.map(function (p) { return { id: p.id, n: p.name, k: p.nick || '', o: p.org || '', p: String(p._phone || '').slice(-4), x: 1 }; })
    .concat(guests.map(function (g) { return { id: g.id, n: g._name, k: '', o: g.org || '', p: g._tail || '', x: 0 }; }));
}
/* 적힌 이름과 얼마나 맞나: 3 실명 · 2 카톡 닉네임 · 1 성을 뺀 이름 · 0 아님 */
function attHit_(w, p) {
  w = attNorm_(w); if (w.length < 2) return 0;
  if (w === attNorm_(p.n)) return 3;
  if (p.k && (w === attNorm_(p.k) || String(p.k).toLowerCase().split(/[^0-9a-z가-힣]+/).indexOf(w) >= 0)) return 2;
  return w === attGiven_(p.n) || (/^[a-z]/.test(w) && String(p.n).toLowerCase().split(/\s+/).indexOf(w) >= 0) ? 1 : 0;
}
function kakaoCached_() { var h = bigGet_('kakao'); if (h) return h; var l = kakaoRows_(); bigPut_('kakao', l); return l; }
function attAsk_(id) {
  var me = personOf_(id), today = ymd_(new Date()), p = me && { n: me.name, k: me.nick || '' }; if (!p) return [];
  var had = {}; ((bigGet_('attRecs') || { recs: {} }).recs[id] || []).forEach(function (r) { had[r.d] = 1; });
  return kakaoCached_().filter(function (x) { return x.d < today && !had[x.d] && (x.st === '확인 필요' || x.st === '본인 확인') && x.id.split(',').indexOf(id) < 0 && x.no.indexOf(id) < 0 && attHit_(x.name, p); })
    .sort(function (a, b) { return a.d < b.d ? 1 : -1; }).slice(0, 10).map(function (x) { return { row: x.row, d: x.d, t: x.t, n: x.name, eid: x.eid }; });
}
function attPool2_() { var h = bigGet_('attPool'); if (!h) { buildIndexPayload_(); h = bigGet_('attPool'); } return h || []; }
function attLabel_(p) { return p.n + '(' + (p.p || '번호 없음') + ')' + (p.o ? ' · ' + p.o : ''); }
function attNamesAdmin_() {
  var pool = attPool2_(), rows = kakaoRows_(), known = {}, by = {}, caps = capacities_(), today = ymd_(new Date()), has = {};
  bigPut_('kakao', rows); pool.forEach(function (p) { by[p.id] = p; });
  rows.forEach(function (x) { has[x.eid] = 1; if (x.st === '확인 완료' && x.id) (known[attNorm_(x.name)] = known[attNorm_(x.name)] || {})[x.id] = 1; });
  return {
    rows: rows.filter(function (x) { return x.st !== '확인 완료' && x.st !== '제외'; }).map(function (x) {
      var kn = known[attNorm_(x.name)] || {}, self = x.id ? x.id.split(',') : [];
      var c = pool.map(function (p) { return { p: p, s: (self.indexOf(p.id) >= 0 ? 20 : 0) + (kn[p.id] ? 10 : 0) + attHit_(x.name, p) + (attHit_(x.name, p) && p.x ? .5 : 0) }; })
        .filter(function (y) { return y.s && (self.indexOf(y.p.id) >= 0 || x.no.indexOf(y.p.id) < 0); }).sort(function (a, b) { return b.s - a.s; }).slice(0, 6)
        .map(function (y) { return { id: y.p.id, l: attLabel_(y.p), x: y.p.x, w: y.s >= 20 ? 'self' : y.s >= 10 ? 'known' : '' }; });
      return { row: x.row, d: x.d, t: x.t, n: x.name, eid: x.eid, st: x.st, c: c };
    }).sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : a.row - b.row; }),
    done: rows.filter(function (x) { return x.st === '확인 완료'; }).length,
    pool: pool.map(function (p) { return { id: p.id, l: attLabel_(p) }; }),
    events: Object.keys(caps).filter(function (id) { return caps[id].date && caps[id].date <= today; }).map(function (id) { return { id: id, d: caps[id].date, t: caps[id].title, has: !!has[id] }; }).sort(function (a, b) { return a.d < b.d ? 1 : -1; }).slice(0, 40)
  };
}
function attPost_(op, body) {
  var mine = op === 'attMine', uid = mine ? checkToken_(body.token) : '';
  if (mine && !uid) return json_({ ok: false, expired: true, error: '다시 본인 확인을 해 주세요.' });
  if (!mine && !adminOk_(body.adminKey)) return json_(ADMIN_FAIL);
  if (op === 'attNames') return json_({ ok: true, names: attNamesAdmin_() });
  var db = attDb_(), sh = db && db.getSheetByName('kakao_attendance'), lock = LockService.getScriptLock(), fail = function (m) { return json_({ ok: false, error: m }); };
  if (!sh) return fail('참석 DB를 열지 못했습니다.');
  var note = '';
  lock.waitLock(20000);
  try {
    var rows = kakaoRows_(), find = function () { return rows.filter(function (x) { return x.row === Number(body.row) && x.name === String(body.n) && x.eid === String(body.eid); })[0]; };
    var set = function (x, label, st, id) { sh.getRange(x.row, 6, 1, 3).setValues([[cell_(label), st, id]]); };
    if (mine) {
      var x = find(), me = personOf_(uid);
      if (!x || !me || !attHit_(x.name, { n: me.name, k: me.nick || '' })) return fail('명단이 바뀌었습니다. 새로 고쳐 주세요.');
      if (x.st !== '확인 필요' && x.st !== '본인 확인') return fail('관리자가 이미 확인한 모임입니다.');
      if (!body.yes) sh.getRange(x.row, 10).setValue(x.no.concat([uid]).filter(function (v, i, a) { return v && a.indexOf(v) === i; }).join(','));
      else if (x.id && x.id !== uid) { set(x, '두 명 이상이 본인이라고 답함', '겹침', x.id + ',' + uid); note = '같은 이름의 회원이 있어 관리자가 확인한 뒤 기록에 들어갑니다.'; }
      else set(x, me.name, '본인 확인', uid);
    } else if (op === 'attSet') {
      var y = find(); if (!y) return fail('명단이 바뀌었습니다. 새로 고쳐 주세요.');
      if (body.id === 'none') set(y, '회원 아님', '제외', '');
      else {
        var hit = attPool2_().filter(function (p) { return p.id === String(body.id); })[0]; if (!hit) return fail('회원을 찾지 못했습니다.');
        if (rows.some(function (z) { return z.row !== y.row && z.eid === y.eid && z.d === y.d && z.st === '확인 완료' && z.id === hit.id; })) return fail('이 모임에 이미 연결된 회원입니다.');
        set(y, attLabel_(hit), '확인 완료', hit.id);
      }
    } else if (op === 'attSelfAll') {
      var pool = {}; attPool2_().forEach(function (p) { pool[p.id] = p; });
      rows.forEach(function (z) { if (z.st === '본인 확인' && pool[z.id]) set(z, attLabel_(pool[z.id]), '확인 완료', z.id); });
    } else if (op === 'attAdd') {
      var ev = capacities_()[String(body.eventId)]; if (!ev) return fail('모임을 골라 주세요.');
      var had = {}; rows.forEach(function (z) { if (z.eid === String(body.eventId)) had[attNorm_(z.name)] = 1; });
      var add = (Array.isArray(body.names) ? body.names : []).map(function (v) { return line_(v, 20); }).filter(function (v) { var k = attNorm_(v); if (k.length < 2 || had[k]) return false; had[k] = 1; return true; }).slice(0, 80);
      if (!add.length) return fail('새로 넣을 이름이 없습니다.');
      sh.getRange(sh.getLastRow() + 1, 1, add.length, 9).setValues(add.map(function (v) { return ["'" + ev.date, String(body.eventId), cell_(ev.title), cell_(v), '카톡 명단(관리자)', '', '확인 필요', '', siteKind_(ev)]; }));
      note = add.length + '명을 넣었습니다.';
    }
    SpreadsheetApp.flush(); bigPut_('kakao', kakaoRows_());
  } finally { lock.releaseLock(); }
  if (op !== 'attAdd') try { buildAttStats_(); } catch (err) { bigDel_('attStats'); }
  return json_(mine ? { ok: true, note: note, att: myAtt_(uid) } : { ok: true, note: note, names: attNamesAdmin_() });
}

/* ================================================================== *
 * 호스트 프로필 · 모임 뒤 안내 메일
 *   host_profiles 탭: 호스트가 Host 탭에서 직접 적고 켠다. 켜기 전에는 본인에게만 보인다.
 *   켜면 로그인한 회원에게 이름·소속·소개·링크·연 모임(이름·날짜)이 보인다. 참석자·참석 인원은 싣지 않는다.
 *   모임 다음 날 10시 이후 한 번, 그 모임의 호스트에게 감사 메일(이미지 만들기 링크)을 보낸다. 끄려면 HOST_MAIL = false.
 * ================================================================== */
var HOSTP_SHEET = 'host_profiles', HOSTP_HEADERS = ['회원ID', '이름', '소개', '링크', '공개', '수정 시각'], HOST_MAIL = true, HOST_MAIL_FROM = '2026-12-30';   // 이 날 열린 모임부터 보낸다
function hostProfs_() {
  var hit = bigGet_('hostProf'); if (hit) return hit;
  var out = {};
  try { rowsOf_(HOSTP_SHEET, HOSTP_HEADERS).rows.forEach(function (r) { if (r[0]) out[String(r[0])] = { line: String(r[2] || ''), url: String(r[3] || ''), on: String(r[4]) === '공개' }; }); } catch (err) { return out; }
  bigPut_('hostProf', out); return out;
}
function hostRecs_(id) { return hostState_().recs[id] || []; }
/* 예정된 모임의 호스트 가운데 프로필을 켠 사람. {모임ID: {id, name, line, n}} */
function hostCards_() {
  var out = {}, on = hostProfs_(), today = ymd_(new Date());
  try {
    if (!Object.keys(on).some(function (id) { return on[id].on; })) return out;
    var st = hostState_(), caps = capacities_(), who = {}, people = indexPeople_();
    (st.report || []).forEach(function (r) { if (r.st === 'ok') who[nkey_(r.label)] = r.id; });
    if (st.ownerId) who[nkey_(prop_('OWNER_HOST') || OWNER_HOST)] = st.ownerId;
    Object.keys(caps).forEach(function (e) {
      var ev = caps[e], k = nkey_(ev.host); if (!k || !ev.date || ev.date < today) return;
      var id = who[k]; if (!id) { var same = people.filter(function (p) { return nkey_(p.name) === k; }); if (same.length === 1) id = same[0].id; }
      if (!id || !on[id] || !on[id].on) return;
      out[e] = { id: id, name: ev.host, line: on[id].line, n: hostRecs_(id).filter(function (r) { return r.d < today; }).length };
    });
  } catch (err) { /* 기록을 못 읽으면 호스트 이름만 보인다 */ }
  return out;
}
function hostPost_(op, body) {
  var uid = checkToken_(body.token); if (!uid) return json_({ ok: false, expired: true, error: '다시 본인 확인을 해 주세요.' });
  var fail = function (m) { return json_({ ok: false, error: m }); };
  if (op === 'hostPage') {
    var id = String(body.id || ''), P = hostProfs_()[id], p = personOf_(id), L = hostRecs_(id);
    if (!p || !L.length || !((P && P.on) || id === uid)) return fail('공개된 호스트 프로필이 없습니다.');
    var today = ymd_(new Date());
    return json_({ ok: true, own: id === uid, on: !!(P && P.on), p: { id: id, name: p.name, org: p.org || '', title: p.title || '', ig: p.ig || '', li: p.li || '', line: (P && P.line) || '', url: (P && P.url) || '' },
      list: L.map(function (r) { return { d: r.d, t: r.t }; }), n: L.filter(function (r) { return r.d <= today; }).length });
  }
  var me = personOf_(uid); if (!me) return fail('본인 정보를 찾지 못했습니다.');
  if (!hostRecs_(uid).length) return fail('모임을 한 번 열면 호스트 프로필을 만들 수 있습니다.');
  var line = line_(body.line, 60), url = line_(body.url, 200), on = !!body.on;
  if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
  if (url && !/^https?:\/\/[^\s"'<>\/]+\.[^\s"'<>]+$/i.test(url)) return fail('링크 주소를 확인해 주세요. 예: https://example.com');
  if (on && line.length < 4) return fail('공개하려면 소개를 한 줄 적어 주세요.');
  var lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    var R = rowsOf_(HOSTP_SHEET, HOSTP_HEADERS), at = -1, row = [uid, cell_(me.name), cell_(line), url, on ? '공개' : '비공개', new Date()];
    R.rows.forEach(function (x, i) { if (String(x[0]) === uid) at = i; });
    if (at >= 0) R.sh.getRange(at + 2, 1, 1, row.length).setValues([row]); else R.sh.appendRow(row);
    SpreadsheetApp.flush(); bigDel_('hostProf');
  } finally { lock.releaseLock(); }
  return json_({ ok: true, hprof: hostProfs_()[uid] });
}
/* 어제 모임을 연 호스트에게. 날짜를 먼저 적어 두므로 하루에 두 번 가지 않는다. */
function hostTick_() {
  var now = new Date(), today = ymd_(now), day = ymd_(new Date(now.getTime() - 864e5));
  if (!HOST_MAIL || day < HOST_MAIL_FROM || Utilities.formatDate(now, 'Asia/Seoul', 'HH') < '10' || prop_('HOST_MAIL_AT') === today) return 0;
  PropertiesService.getScriptProperties().setProperty('HOST_MAIL_AT', today);
  var st = hostState_(), n = 0;
  Object.keys(st.recs).forEach(function (id) {
    if (id === OWNER_REC) return;
    var L = st.recs[id].filter(function (r) { return r.d === day; }), p = L.length ? personOf_(id) : null; if (!p || !p._email) return;
    var P = hostProfs_()[id];
    if (card_({ to: p._email, subject: '[YCLB Host] ' + L[0].t + ' 잘 마치셨나요?', tag: 'HOST', title: '모임을 열어 주셔서 고맙습니다',
      text: p.name + '님이 연 모임을 Instagram과 LinkedIn에 올릴 수 있는 이미지로 만들어 드립니다. 참석자 이름은 들어가지 않습니다.' + (P && P.on ? '' : ' 호스트 프로필을 켜면 다음 모임을 고르는 회원이 소개와 지난 모임을 볼 수 있습니다.'),
      rows: [['모임', L.map(function (r) { return r.t; }).join('\n')], ['날짜', day.replace(/-/g, '.')]],
      btns: [['이미지 만들기', SITE_URL + '/host?f=m#img-' + day, true], ['Host 페이지 열기', SITE_URL + '/host?f=m', false]], foot: '모임 다음 날 한 번만 보내는 메일입니다.' })) n++;
  });
  return n;
}

/* ================================================================== *
 * 유스미식회 참여 우선권 (2026-12)
 *   발급: Host Tracker 형태가 '유스미식회'인 모임을 연 다음 날 1장. 발급일로부터 TK_MONTHS 개월.
 *   사용: 다른 유스미식회에 신청하면 만료가 가까운 것부터 저절로 묶인다(사용 예정). 회비 납부 완료면 사용 완료,
 *         거절·불참 (환불)·모임 취소면 되돌아가고, 불참 (노쇼)이면 소멸한다.
 *   TK_FROM 이후 모임만 계산한다. 그 전부터 가진 것과 따로 더 주는 것은 host_tickets 탭에 적는다.
 *   신청은 관리 페이지 데이터 시트(events·applicants·guests)를 읽기만 한다. 신청 칸 ticket: '0' = 쓰지 않음, '1' = 꼭 사용.
 *   결과는 ticket_uses 탭에도 적어 관리 페이지가 신청자 옆에 보여 준다. 대표는 우선권을 받지 않는다.
 * ================================================================== */
var TK_SHEET = 'host_tickets', TK_HEADERS = ['호스트 (Notion 표기)', '발급일', '장수', '화면에 보이는 이름', '메모'];
var TK_OUT = 'ticket_uses', TK_OUT_HEADERS = ['모임ID', '신청 키', '상태', '갱신 시각'];
var TK_FROM = '2026-12-30', TK_MONTHS = 6, TK_EVERY = 14 * 60e3;
var GOURMET_DB_DEFAULT = '1FcltOPdGcQ95Hb8-kxitlX6K_qASlalic6DZkPUe3mo';   // 비공개 시트라 ID만으로는 열 수 없다(ATTEND_DB_DEFAULT와 같은 방식). 바꾸려면 속성 GOURMET_SHEET_ID

function tkMonths_(d, n) {
  var m = Number(d.slice(5, 7)) - 1 + n, y = Number(d.slice(0, 4)) + Math.floor(m / 12); m = m % 12;
  var day = Math.min(Number(d.slice(8, 10)), new Date(Date.UTC(y, m + 1, 0)).getUTCDate());
  return y + '-' + ('0' + (m + 1)).slice(-2) + '-' + ('0' + day).slice(-2);
}
function tkNext_(d) { return new Date(Date.parse(d + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10); }
function tkRead_() {
  var ss = SpreadsheetApp.openById(prop_('GOURMET_SHEET_ID') || GOURMET_DB_DEFAULT), out = {};
  ['events', 'applicants', 'guests'].forEach(function (n) {
    var v = ss.getSheetByName(n).getDataRange().getDisplayValues(), h = v[0];
    out[n] = v.slice(1).map(function (r) { var o = {}; h.forEach(function (k, i) { o[k] = r[i]; }); return o; });
  });
  return out;
}

/* 호스트별 우선권. { by: {id: [{t, i, e, s, ut, ud, o}]}, out: [[모임ID, 키, 상태]], bad: [연결 안 된 이름] }
   s: soon 발급 예정 · ok 사용 가능 · hold 사용 예정 · used 사용 완료 · lost 소멸 · exp 기간 만료 */
function tkCalc_(st, G, given, today) {
  var by = {}, bad = [], out = [], who = {}, ev = {}, onDay = {};
  (st.report || []).forEach(function (r) { if (r.st === 'ok' && r.id !== st.ownerId) who[nkey_(r.label)] = r.id; });
  G.events.forEach(function (e) { if (!e.id || (e.type && e.type !== '미식회') || e.date < TK_FROM) return; ev[e.id] = e; (onDay[e.date] = onDay[e.date] || []).push(e); });
  var add = function (id, t) { (by[id] = by[id] || []).push(t); };
  given.forEach(function (r) {
    var L = nkey_(r[0]), d = r[1] instanceof Date ? ymd_(r[1]) : String(r[1] || '').slice(0, 10), n = Math.min(Number(r[2]) || 0, 20);
    if (!L || !/^\d{4}-\d\d-\d\d$/.test(d) || n < 1) return;
    if (!who[L]) { bad.push(String(r[0])); return; }
    for (var i = 0; i < n; i++) add(who[L], { t: String(r[3] || '') || '기존 보유분', i: d, e: tkMonths_(d, TK_MONTHS), o: 1 });
  });
  Object.keys(st.recs || {}).forEach(function (id) {
    if (id === OWNER_REC || id === st.ownerId) return;
    st.recs[id].forEach(function (r) {
      if (r.k !== '유스미식회' || r.d < TK_FROM) return;
      var L = onDay[r.d] || [], mine = L.filter(function (e) { return who[nkey_(e.host)] === id; }); if (!mine.length && L.length === 1) mine = L;
      if (mine.length && mine.every(function (e) { return e.status === '취소'; })) return;
      var i = tkNext_(r.d); add(id, { t: r.t, i: i, e: tkMonths_(i, TK_MONTHS) });
    });
  });
  /* 신청·참석을 신청한 순서로 하나씩. 같은 모임에 두 번 신청해도 한 장. */
  var uses = [];
  G.applicants.forEach(function (a) { if (ev[a.event_id] && a.name) uses.push({ e: ev[a.event_id], key: a.key, name: a.name, phone: a.phone, at: String(a.at || ''), st: a.status || '대기 중', tk: String(a.ticket || '') }); });
  G.guests.forEach(function (g) { if (ev[g.event_id] && g.type !== '호스트' && String(g.ticket) === '1') uses.push({ e: ev[g.event_id], key: g.mid, name: g.name, phone: g.phone, at: Number(g.at) ? ymd_(new Date(Number(g.at))) : '', st: g.status, tk: '1' }); });
  uses.sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : a.e.date < b.e.date ? -1 : a.e.date > b.e.date ? 1 : 0; });
  var seen = {};
  uses.forEach(function (u) {
    var d = phoneDigits_(u.phone), id = d ? personId_(d) : '', force = u.tk === '1';
    if (!by[id] && (force || !d)) id = who[nkey_(u.name)] || '';   // 번호로 못 찾으면, 번호가 없거나 관리자가 켠 경우에만 이름으로
    if (who[nkey_(u.e.host)] && who[nkey_(u.e.host)] === id) return;
    var dead = u.e.status === '취소' || u.st === '거절' || u.st === '불참 (환불)' || u.st === '불참', paid = u.st === '회비 납부 완료' || u.st === '면제', lost = u.st === '불참 (노쇼)';
    if (dead || (!paid && !lost && u.e.date < today)) return;
    if (id && seen[id + '|' + u.e.id]) return;
    var day = u.at.slice(0, 10) || today;
    var can = (by[id] || []).filter(function (t) { return !t.s && t.e >= day && (t.o || t.i <= (force ? u.e.date : day)); })
      .filter(function (t) { return t.o || t.i <= today; }).sort(function (a, b) { return a.e < b.e ? -1 : a.e > b.e ? 1 : 0; });
    if (u.tk === '0') { if (can.length) out.push([u.e.id, u.key, '사용 안 함']); return; }
    if (!can.length) { if (force) out.push([u.e.id, u.key, '보유 없음']); return; }
    seen[id + '|' + u.e.id] = 1;
    can[0].s = paid ? 'used' : lost ? 'lost' : 'hold'; can[0].ut = u.e.name; can[0].ud = u.e.date;
    out.push([u.e.id, u.key, paid ? '사용 완료' : lost ? '소멸' : '사용 예정']);
  });
  var rank = { soon: 0, hold: 1, ok: 1, used: 2, lost: 2, exp: 2 };
  Object.keys(by).forEach(function (id) {
    by[id].forEach(function (t) { if (!t.s) t.s = !t.o && t.i > today ? 'soon' : t.e < today ? 'exp' : 'ok'; });
    by[id].sort(function (a, b) { return rank[a.s] - rank[b.s] || (rank[a.s] === 2 ? (a.i < b.i ? 1 : a.i > b.i ? -1 : 0) : (a.e < b.e ? -1 : a.e > b.e ? 1 : 0)); });
  });
  return { by: by, out: out, bad: bad };
}

function tkBuild_() {
  var R = tkCalc_(hostState_(), tkRead_(), rowsOf_(TK_SHEET, TK_HEADERS).rows, ymd_(new Date()));
  var o = { at: Date.now(), by: R.by, bad: R.bad };
  bigPut_('tk', o);
  /* 관리 페이지가 읽는 탭. 바뀐 것이 있을 때만 다시 쓴다. */
  var sh = tab_(TK_OUT, TK_OUT_HEADERS), last = sh.getLastRow(), join = function (L) { return L.map(function (r) { return r.slice(0, 3).join('\t'); }).join('\n'); };
  var old = last >= 2 ? join(sh.getRange(2, 1, last - 1, 3).getDisplayValues().filter(function (r) { return r[0]; })) : '', now = new Date();
  if (old !== join(R.out)) {
    var rows = R.out.map(function (r) { return r.concat([now]); });
    while (rows.length < last - 1) rows.push(['', '', '', '']);
    sh.getRange(2, 1, rows.length, 4).setValues(rows);
  }
  return o;
}
/* 5분 트리거에서 부르지만 시트 읽기를 줄이려고 약 15분에 한 번만 다시 계산한다. */
function tkTick_() {
  var hit = bigGet_('tk'); if (hit && Date.now() - hit.at < TK_EVERY) return;
  try { tkBuild_(); if (prop_('TICKET_ERR')) PropertiesService.getScriptProperties().setProperty('TICKET_ERR', ''); }
  catch (err) { PropertiesService.getScriptProperties().setProperty('TICKET_ERR', String(err && err.message || err).slice(0, 200)); }   // 지난 계산을 그대로 보인다
}
function tkAll_() { var hit = bigGet_('tk'); if (hit) return hit; try { return tkBuild_(); } catch (err) { return null; } }
/* 한 사람의 우선권. HOST 기록이 없거나 대표이거나 계산하지 못했으면 null(화면에 넣지 않는다). */
function myTk_(id) {
  if (!hostRecs_(id).length || id === OWNER_REC || id === hostState_().ownerId) return null;
  var A = tkAll_(); if (!A) return null;
  var L = A.by[id] || [], n = function (s) { return L.filter(function (t) { return t.s === s; }).length; };
  return { n: n('ok') + n('hold'), hold: n('hold'), list: L };
}
/* 관리자 화면용 요약. */
function tkAdmin_() {
  var A = tkAll_(), n = {}; if (!A) return { n: n, bad: [], err: prop_('TICKET_ERR') || '우선권을 계산하지 못했습니다.' };
  Object.keys(A.by).forEach(function (id) { var t = myTk_(id); if (t) n[id] = t.n; });
  return { n: n, bad: A.bad || [], err: prop_('TICKET_ERR') || '' };
}
