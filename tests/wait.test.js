/* 대기 신청(순번·4명 제한·안내·양보·만료 자동 승계), 로그인 연장, 정원 판정, 캘린더, 이용 통계. 가상 회원만 쓴다. */
const vm = require('vm'), crypto = require('crypto'); const { ok, done, read } = require('./lib');
const src = read('apps-script/Code.gs'), H = 36e5, DAY = 24 * H;
const kst = ms => new Date(ms + 9 * H).toISOString();
function make(events, now0) {
  const C = { now: now0 || Date.parse('2027-01-10T03:00:00Z') };   // 한국시간 낮 12시
  class D extends Date { constructor(...a) { if (a.length) super(...a); else super(C.now); } static now() { return C.now; } }
  const tabs = {}, cache = {}, props = { MEMBERS_SHEET_ID: 'm', INDEX_ADMIN_KEY: 'pw', INDEX_SECRET: 's' }, mails = [], admin = [];
  const sheet = n => { const t = tabs[n] = tabs[n] || []; return {
    getLastRow: () => t.length, appendRow: r => t.push(r.map(v => typeof v === 'string' && v[0] === "'" ? v.slice(1) : v)), deleteRows: (a, k) => t.splice(a - 1, k),
    getRange: (r, c, nr, nc) => ({ getValues: () => t.slice(r - 1, r - 1 + nr).map(x => x.slice(c - 1, c - 1 + nc)), setValues: v => v.forEach((x, i) => x.forEach((y, j) => { t[r - 1 + i][c - 1 + j] = y; })), setValue: v => { t[r - 1][c - 1] = v; } }) }; };
  const ctx = { console, Date: D, Math, JSON, String, Number, Array, Object, RegExp, encodeURIComponent, isNaN,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] == null ? null : cache[k], put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; }, getAll: ks => { const o = {}; ks.forEach(k => { if (cache[k] != null) o[k] = cache[k]; }); return o; }, putAll: o => Object.assign(cache, o) }) },
    LockService: { getScriptLock: () => ({ waitLock() { if (C.lock) throw new Error('잠금 겹침'); C.lock = 1; }, tryLock: () => true, releaseLock() { C.lock = 0; } }) },
    ContentService: { MimeType: { JSON: 1, ICAL: 2 }, createTextOutput: t => ({ setMimeType: m => m === 1 ? JSON.parse(t) : t }) },
    SpreadsheetApp: { flush() {} }, Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@x.com' }) }, MailApp: { sendEmail: m => admin.push(m) },
    UrlFetchApp: { fetch: () => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify({ events }) }) },
    Utilities: { formatDate: (d, z, f) => { const k = kst(d.getTime()); return f === 'yyyy-MM-dd' ? k.slice(0, 10) : `${+k.slice(5, 7)}월 ${+k.slice(8, 10)}일 ${k.slice(11, 16)}`; } } };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  const P = 'abcdefg'.split('').map((x, i) => ({ id: x, name: '회원' + x, org: '한빛', nick: '', _email: x === 'f' ? '' : x + '@x.com', _phone: '0101111000' + i, at: '2027-01-0' + (i + 1) }));
  Object.assign(ctx, { tab_: (n, h) => { if (!tabs[n]) tabs[n] = [h.slice()]; return sheet(n); }, sheet_: () => sheet('signups'), indexPeople_: () => P, board_: () => [], perksAll_: () => [], indexKeys_: () => ({}),
    hmac_: t => crypto.createHmac('sha256', 's').update(t).digest('base64url'), mail_: m => { if (C.mailDown) return false; mails.push(m); return true; }, rows_: () => (tabs.signups || []).filter(r => r[1] && !r[5]) });
  const call = (id, b) => ctx.indexPost_(Object.assign({ token: id ? ctx.makeToken_(id) : '' }, b)), adm = b => ctx.indexPost_(Object.assign({ adminKey: 'pw' }, b));
  const signup = n => ctx.doPost({ postData: { contents: JSON.stringify({ action: 'signup', eventId: 'auto', name: '홍길' + n, phone: '000' + n, kakao: 'k' }) } });
  return { ctx, C, tabs, cache, props, mails, admin, call, adm, signup, st: () => tabs.event_waitlist.slice(1).map(r => r[5] + ':' + r[7]).join(' ') };
}
const EV = [{ id: 'e1', title: '와인 모임', date: '2027-01-14', time: '7pm', place: '강남', status: 'closed', taken: 0 },
  { id: 'nowait', title: '호스트', date: '2027-01-14', status: 'closed', wait: false }, { id: 'open', title: '모집', date: '2027-01-14', status: 'open' },
  { id: 'auto', title: '정원', date: '2027-01-20', status: 'auto', capacity: 3, taken: 2 }, { id: 'soon', title: '예정', date: '2027-01-30', status: 'soon', openAt: '2027-01-15' },
  { id: 'past', title: '지남', date: '2027-01-02', status: 'closed' }, { id: 'big', title: '행사', kind: 'event', date: '2027-01-14', status: 'closed' }];
// 1) 신청 · 순번 · 제한
let T = make(EV), r;
ok(T.call('', { op: 'waitJoin', eventId: 'e1' }).expired, '로그인 없이 대기 불가');
r = T.call('a', { op: 'waitJoin', eventId: 'e1' }); ok(r.ok && r.waits.e1.my.pos === 1 && r.waits.e1.n === 1, '1번'); T.C.now += 1000;
ok(!T.call('a', { op: 'waitJoin', eventId: 'e1' }).ok, '같은 사람 두 번 안 됨');
for (const x of 'bcd') { r = T.call(x, { op: 'waitJoin', eventId: 'e1' }); T.C.now += 1000; }
ok(r.waits.e1.my.pos === 4 && r.waits.e1.n === 4, '4번까지'); ok(/모두 찼/.test(T.call('e', { op: 'waitJoin', eventId: 'e1' }).error), '5번째 거절');
for (const id of ['nowait', 'open', 'past', 'big', 'soon', 'none']) ok(!T.call('e', { op: 'waitJoin', eventId: id }).ok, '대기 안 받는 모임: ' + id);
ok(/자리가 있/.test(T.call('e', { op: 'waitJoin', eventId: 'auto' }).error), '자리가 남은 모임은 대기 불가');
ok(T.admin.length === 4 && T.mails.length === 0, '신청하면 관리자 기록만');
ok(!JSON.stringify(T.tabs.event_waitlist).match(/@x\.com|010111/), '시트에 이메일·번호 없음');
ok(!JSON.stringify(T.call('e', { op: 'home' }).waits).match(/회원/), '다른 회원에게 대기자 이름이 안 감');
// 2) 취소 → 순번 당김
ok(T.call('b', { op: 'waitCancel', id: T.call('b', { op: 'home' }).waits.e1.my.id }).ok && T.call('c', { op: 'home' }).waits.e1.my.pos === 2, '취소하면 뒤가 당겨짐');
ok(!T.call('c', { op: 'waitCancel', id: T.call('a', { op: 'home' }).waits.e1.my.id }).ok, '남의 대기 취소 불가');
// 3) 안내 · 양보 · 만료 · 참석
ok(T.ctx.indexPost_({ op: 'waitOffer', eventId: 'e1', adminKey: 'bad' }).adminFail, '관리자만 안내');
r = T.adm({ op: 'waitOffer', eventId: 'e1' }); ok(r.ok && /회원a/.test(r.note) && T.mails[0].to === 'a@x.com' && /자리가 났습니다/.test(T.mails[0].subject), '1번에게 메일');
const link = T.mails[0].htmlBody.match(/respond\?w=([^&]+)&amp;s=([\w-]+)/); ok(!!link, '메일에 서명 링크');
ok(!T.ctx.indexPost_({ op: 'waitAnswer', w: link[1], s: 'x', act: 'accept' }).ok, '서명 틀리면 거절');
ok(!T.call('c', { op: 'waitAnswer', w: link[1], act: 'accept' }).ok, '남의 자리 수락 불가');
r = T.ctx.indexPost_({ op: 'waitSee', w: link[1], s: link[2] }); ok(r.ok && r.wait.st === '안내' && T.st().includes('a:안내'), '열어 보기만으로는 안 바뀜');
r = T.ctx.indexPost_({ op: 'waitAnswer', w: link[1], s: link[2], act: 'decline' }); ok(r.wait.st === '양보' && T.mails[1].to === 'c@x.com', '양보 → 다음 순번 자동 안내');
T.C.now = T.call('c', { op: 'home' }).waits.e1.my.due + 1000; T.ctx.waitTick_(); ok(/c:만료/.test(T.st()) && /d:안내/.test(T.st()) && T.mails[2].to === 'd@x.com', '기한 지나면 자동 승계');
const did = T.call('d', { op: 'home' }).waits.e1.my.id; r = T.call('d', { op: 'waitAnswer', w: did, act: 'accept' }); ok(r.wait.st === '참석' && r.waits.e1.my.st === '참석', '화면에서 참석');
ok(T.call('d', { op: 'waitAnswer', w: did, act: 'decline' }).wait.st === '참석', '확정 뒤 다시 눌러도 그대로');
ok(/참석이 확정/.test(T.mails[3].subject) && !T.C.lock, '확정 메일 · 잠금 풀림');
ok(/대기자가 없/.test(T.adm({ op: 'waitOffer', eventId: 'e1' }).note), '대기자 없음 안내');
// 마지막 사람이 양보하면 관리자에게 알림
T = make(EV); T.call('a', { op: 'waitJoin', eventId: 'e1' }); T.C.mailDown = true; ok(/직접 알려/.test(T.adm({ op: 'waitOffer', eventId: 'e1' }).note), '메일 실패를 관리자에게 알림'); T.C.mailDown = false;
T.call('a', { op: 'waitAnswer', w: T.call('a', { op: 'home' }).waits.e1.my.id, act: 'decline' }); ok(/더 기다리는 회원이 없/.test(T.admin[T.admin.length - 1].subject), '빈자리 남으면 알림');
// 이메일 없는 회원은 건너뛴다
T = make(EV); T.call('f', { op: 'waitJoin', eventId: 'e1' }); T.C.now += 1000; T.call('g', { op: 'waitJoin', eventId: 'e1' }); T.adm({ op: 'waitOffer', eventId: 'e1' }); ok(T.mails.length === 1 && T.mails[0].to === 'g@x.com', '이메일 없으면 다음 순번');
// 4) 답변 기한
const X = T.ctx, at = s => Date.parse(s + '+09:00'), hr = (n, s) => (X.waitDue_(at(n), at(s)) - at(n)) / H;
ok(hr('2027-01-10T12:00:00', '2027-01-20T19:00:00') === 24, '여유 있으면 24시간'); ok(hr('2027-01-10T13:00:00', '2027-01-10T19:00:00') === 1.5, '당일이면 남은 시간의 1/4');
ok(kst(X.waitDue_(at('2027-01-10T18:00:00'), at('2027-01-12T19:00:00'))).slice(11, 13) === '10', '밤에 끝나면 아침 10시로'); ok(hr('2027-01-10T16:30:00', '2027-01-10T19:00:00') === 1, '최소 1시간');
ok(['7pm', '오후 7시', '19:00', '저녁 7시'].every(t => kst(X.eventStart_('2027-01-14', t)).slice(0, 16) === '2027-01-14T19:00') && kst(X.eventStart_('2027-01-14', '5:30pm')).slice(11, 16) === '17:30' && kst(X.eventStart_('2027-01-14', '11am~1pm')).slice(11, 13) === '11', '시간 읽기');
T = make(EV, at('2027-01-14T18:30:00')); ok(!T.call('a', { op: 'waitJoin', eventId: 'e1' }).ok, '시작 1시간 전부터 대기 마감');
// 5) 참석 신청 정원: 카톡 확정 인원(taken)을 함께 센다
T = make(EV); r = T.signup(1); ok(r.ok && r.position === 3, '남은 한 자리 신청'); r = T.signup(2); ok(!r.ok && r.full, '정원 차면 참석 신청 거절');
ok(T.call('a', { op: 'waitJoin', eventId: 'auto' }).ok, '정원 찬 자동 모임은 대기 가능');
// 6) 로그인 연장
T = make(EV); let tok = T.ctx.makeToken_('a'); ok(!T.ctx.indexPost_({ op: 'home', token: tok }).token, '새 토큰은 그대로');
T.C.now += 2 * DAY; r = T.ctx.indexPost_({ op: 'home', token: tok }); ok(r.token && r.token !== tok && T.ctx.checkToken_(r.token) === 'a', '하루 지나면 연장');
T.C.now += 59 * DAY; ok(T.ctx.indexPost_({ op: 'home', token: tok }).expired && !T.ctx.indexPost_({ op: 'home', token: r.token }).expired, '60일 안 쓰면 만료, 연장한 토큰은 유지');
// 7) 새 소식: 본인·30일 지난 회원 제외, 연락처 없음
T = make(EV); r = T.call('a', { op: 'home' }).news; ok(r.members.length === 6 && r.members[0].at === '2027-01-07' && !/@|010/.test(JSON.stringify(r)), '새 소식 회원');
// 8) 캘린더
const ics = T.ctx.doGet({ parameter: { action: 'ics' } }); ok(/^BEGIN:VCALENDAR\r\n/.test(ics) && /DTSTART:20270114T100000Z/.test(ics) && /SUMMARY:\[모집 예정\] 예정/.test(ics) && !/지남/.test(ics) && /\?e=e1&f=c/.test(ics), '캘린더: 지난 모임 제외 · 바로가기');
ok((ics.match(/BEGIN:VEVENT/g) || []).length === (ics.match(/END:VEVENT/g) || []).length, '캘린더 짝');
// 9) 이용 통계: 받는 값 거르기 · 요약
const S = o => Object.assign({ op: 'stat', v: 'abcdefgh1', s: 'sess00001', p: 'events', f: 'kakao', n: 1, t: 30, d: 80, l: 0, m: 1, x: { form: 1 } }, o);
T = make(EV); ok(T.ctx.indexPost_(S()).ok && T.tabs.site_stats.length === 2, '기록');
for (const bad of [{ v: '=1' }, { p: 'admin' }, { p: 'toString' }, { s: '' }]) ok(!T.ctx.indexPost_(S(bad)).ok, '거절 ' + JSON.stringify(bad));
T.ctx.indexPost_(S({ t: 1e9, d: -5, f: '=HYPERLINK()', x: { '=x': 1, search: 2, name: 'kim' }, token: 'secret', name: '김' })); let row = T.tabs.site_stats[2];
ok(row[4] === 'other' && row[6] === 1800 && row[7] === 0 && row[10] === 'search:2' && !/secret|김|kim/.test(JSON.stringify(row)), '정해진 값만 남김');
T = make(EV); const go = (day, o) => { T.C.now = at('2027-01-01T12:00:00') + day * DAY; T.ctx.indexPost_(S(o)); };
go(0, {}); go(0, { n: 0, t: 20, d: 100, x: {} }); T.C.now += 6e4; T.ctx.indexPost_(S({ p: 'index', f: 'events', x: { gate: 1, login: 1 }, l: 1, t: 40 })); go(3, { s: 'sess00002', p: 'index', f: 'direct', x: { rq_open: 2 } }); go(4, { v: 'otherbrow', s: 'sess00003', x: {} });
ok(T.ctx.indexPost_({ op: 'statAdmin', adminKey: 'no' }).adminFail, '요약은 관리자만');
const R = T.adm({ op: 'statAdmin', days: 28 }).stat, ev = R.pages.find(p => p.p === 'events'); ok(R.visitors === 2 && R.returning === 1 && R.visits === 3 && R.one === 2 && ev.n === 2 && ev.sec === 40, '방문·재방문·머문 시간 ' + JSON.stringify(R.pages));
ok(R.flows[0][0] === 'events>index' && R.sources.length === 2 && R.funnel.login === 1 && R.funnel.rqOpen === 1 && R.features.find(f => f.k === 'rq_open').n === 2, '경로·기능');
const dl = R.daily; ok(dl.length === 28 && dl[27].d === '2027-01-05' && dl[27].v === 1 && dl[27].b === 0 && dl[26].b === 1 && dl[23].v === 1 && dl[23].b === 0 && dl[23].p.events === 1 && dl[24].v === 0, '날짜별 추이(빈 날 0, 다시 온 방문자)');
// 10) 레터: 두 조건을 모두 채운 날만, 관리자에게만, 14일에 한 번
const LV = [1, 5, 9].map(i => ({ id: 'l' + i, title: '모임' + i, date: '2027-01-1' + i, time: '7pm', status: 'closed' })).concat([{ id: 'o1', title: '모집1', date: '2027-01-30', status: 'open' }]);
let Q = make(LV); Q.ctx.letterTick_(); ok(!Q.admin.length && Q.ctx.letterCheck_().soon.length === 3 && Q.ctx.letterCheck_().open.length === 1, '모집 중 1개면 시안 없음');
LV.push({ id: 'o2', title: '<b>모집2', date: '2027-02-08', status: 'soon', openAt: '2027-01-01' }, { id: 'far', title: '먼 모임', date: '2027-02-20', status: 'open' }); Q = make(LV); Q.ctx.letterTick_(); Q.ctx.letterTick_();
ok(Q.admin.length === 1 && Q.admin[0].to === 'owner@x.com' && !Q.mails.length && /시안입니다/.test(Q.admin[0].body) && /&lt;b&gt;모집2/.test(Q.admin[0].htmlBody) && !/먼 모임/.test(Q.admin[0].body), '조건이 되면 관리자에게만 시안 한 통');
ok(!/@x\.com|010111/.test(Q.admin[0].htmlBody), '시안에 회원 이메일·번호 없음');
Q.C.now += DAY; Q.ctx.letterTick_(); ok(Q.admin.length === 1, '14일 안에는 다시 보내지 않음'); ok(Q.ctx.indexPost_({ op: 'letterAdmin', send: true, adminKey: 'x' }).adminFail && Q.admin.length === 1, '시안 요청은 관리자만');
T.C.now += 178 * DAY; T.ctx.statTrim_(); ok(T.tabs.site_stats.length === 3, '180일 지난 기록만 삭제 ' + T.tabs.site_stats.length);
done('대기·통계(서버)');
