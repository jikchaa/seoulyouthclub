/* 화면 테스트(Playwright): 모든 페이지가 오류 없이 열리는지, 로그인 유지, 요청하기 대화상자, 수락·거절 페이지.
 * 서버는 가짜(ep.test), 회원은 가상 데이터(fake.js). playwright가 없으면 건너뛴다.
 * 스크린샷: tests/out/ (저장소에 올리지 않음) */
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('- 화면: playwright 없음, 건너뜀'); process.exit(0); }
const path = require('path'), fs = require('fs');
const { ROOT, ok, done } = require('./lib');
const { res } = require('./fake.js'); res.me = res.data.members[0].id;
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const errs = []; let mode = 'ok', answers = 0;
const R = { fromName: '김도윤', fromOrg: '한빛랩스', fromTitle: '프로덕트 매니저', toName: '이서울', kind: '커피챗', detail: '<b>굵게</b> 핀테크 이야기', contact: '인스타그램 @dan.k\n카카오톡 ID dan01', status: '대기' };
/* 가상 모임과 대기 신청 서버 흉내 */
const day = n => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const EVS = [{ id: 'full', title: '가상 와인 모임', date: day(4), time: '7pm', place: '강남', kind: 'dinner', status: 'closed', capacity: 8, host: '김도윤' },
  { id: 'hostonly', title: '가상 호스트 디너', date: day(5), kind: 'dinner', status: 'closed', wait: false }, { id: 'open', title: '가상 북클럽', date: day(6), kind: 'dinner', status: 'open', capacity: 8, taken: 3, formUrl: 'https://forms.gle/x' },
  { id: 'soon', title: '가상 러닝', date: day(20), kind: 'dinner', status: 'soon', openAt: day(3) }, { id: 'soondone', title: '가상 전시', date: day(21), kind: 'dinner', status: 'soon', openAt: day(-1), formUrl: 'https://forms.gle/y' }];
let evs = [], WT = { n: 2 }, sent = [], stats = [], homeErr = '';
const NEWS = { members: [{ name: '한서연', org: '누리컨설팅', at: day(0) }, { name: '박준호', org: '', at: day(-1) }], posts: [{ id: 'p1', t: '<i>공간</i> 추천 부탁드려요', ts: Date.now() }], replies: [], perks: [] };
const waits = () => ({ waits: { full: WT }, max: 4 });
const SUM = { days: 28, daily: Array.from({ length: 28 }, (_, i) => { const v = Math.round(3 + 2 * Math.sin(i / 3) + i / 6); return { d: day(i - 27), v, b: Math.floor(v * i / 60), s: v + 1, l: 1, p: { events: v, index: Math.floor(v / 2) } }; }), visitors: 42, visits: 80, returning: 17, login: 20, mobile: 60, sec: 75, one: 30, pages: [{ p: 'events', n: 70, v: 40, sec: 40, dep: 63, start: 60, exit: 35 }, { p: 'index', n: 30, v: 20, sec: 95, dep: 40, start: 10, exit: 20 }], flows: [['events>index', 14]],
  sources: [['kakao', 50], ['direct', 30]], features: [{ k: 'form', n: 12, v: 10 }, { k: 'gate', n: 9, v: 9 }], funnel: { gate: 9, login: 6, form: 12, wait: 3, rqOpen: 2, rqSend: 1 }, weeks: [{ w: 1, v: 20, back: 5 }, { w: 0, v: 30, back: 9 }] };
let wrows = [{ id: 'w1', ev: 'full', title: '가상 와인 모임', name: '한서연', org: '누리컨설팅', nick: 'yuna', phone: '010-0000-0000', at: Date.now(), st: '대기', due: 0 }];
const LIMIT = '요청은 하루 1건까지 보낼 수 있습니다.';
async function route(r) {
  const u = new URL(r.request().url());
  if (u.hostname === 'ep.test') {
    const pd = JSON.parse(r.request().postData() || '{}'); let out = { ok: true };
    if (pd.op === 'data' || pd.op === 'my') out = res;
    if (pd.op !== 'stat') sent.push(pd); else stats.push(pd);
    if (pd.op === 'home') out = homeErr ? { ok: false, error: homeErr } : Object.assign({ ok: true, news: NEWS, token: res.token + '9' }, waits());
    if (pd.op === 'waitJoin') { WT = { n: 3, my: { id: 'w9', st: '대기', pos: 3 } }; out = Object.assign({ ok: true }, waits()); }
    if (pd.op === 'waitCancel') { WT = { n: 2 }; out = Object.assign({ ok: true }, waits()); }
    if (pd.op === 'waitAnswer' && !pd.s) { WT = { n: 2, my: { id: 'w9', st: '참석', pos: 0 } }; out = Object.assign({ ok: true, wait: {} }, waits()); }
    if ((pd.op === 'waitAnswer' && pd.s) || pd.op === 'waitSee') out = { ok: true, wait: { title: '가상 <b>와인</b> 모임', date: day(4), time: '7pm', place: '강남', st: pd.op === 'waitSee' ? '안내' : pd.act === 'accept' ? '참석' : '양보', due: Date.now() + 36e5 } };
    if (pd.op === 'waitAdmin') out = { ok: true, list: wrows, max: 4 };
    if (pd.op === 'waitOffer') { wrows = [Object.assign({}, wrows[0], { st: '안내', due: Date.now() + 36e5 })]; out = { ok: true, list: wrows, note: '한서연 님에게 메일을 보냈습니다.' }; }
    if (pd.op === 'statAdmin') out = { ok: true, stat: Object.assign({}, SUM, { days: pd.days }) };
    if (pd.op === 'letterAdmin') out = { ok: true, sent: !!pd.send, letter: { ok: false, soon: [{ d: day(4), t: '가상 와인 모임' }], open: [], need: { soonDays: 14, soon: 3, openDays: 30, open: 2 }, last: '' } };
    if (pd.op === 'site') out = { ok: true, pages: {}, texts: {} };
    if (pd.op === 'request') { if (mode === 'down') return r.abort(); out = mode === 'limit' ? { ok: false, limit: true, error: LIMIT } : mode === 'err' ? { ok: false, error: '이 회원에게 보낸 요청이 아직 답을 기다리고 있습니다.' } : { ok: true, mailed: true }; }
    if (pd.op === 'reqView') out = { ok: true, req: Object.assign({}, R, { status: pd.r }) };
    if (pd.op === 'reqAnswer') { answers++; if (mode === 'down') return r.abort(); out = { ok: true, req: Object.assign({}, R, { status: pd.act === 'accept' ? '수락' : '거절' }) }; }
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify(out) });
  }
  if (u.pathname.endsWith('config.json')) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ signupEndpoint: 'https://ep.test/x' }) });
  if (u.hostname === 'api.github.com') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ sha: 's', permissions: { push: true }, content: Buffer.from(JSON.stringify({ events: EVS, notices: [] })).toString('base64') }) });
  if (u.pathname.endsWith('events.json')) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ events: evs }) });
  if (u.hostname !== 'site.test') return r.abort();
  let f = decodeURIComponent(u.pathname.slice(1)) || 'index.html'; if (!path.extname(f)) f += '.html';
  const fp = path.join(ROOT, f); return fs.existsSync(fp) ? r.fulfill({ path: fp }) : r.fulfill({ status: 404, body: '' });
}
const wait = (p, ms) => p.waitForTimeout(ms);
let b;
(async () => {
  b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 390, height: 844 } });
  await c.addInitScript(t => { localStorage.setItem('yclb-index-token', t); }, res.token);
  let p = await c.newPage(); p.on('pageerror', e => errs.push(p.url() + ' ' + e.message)); p.on('dialog', d => d.dismiss()); await p.route('**/*', route);

  // 1) 모든 페이지: 오류 없이 열리고, 메뉴가 그려지고, 로그인이 유지된다
  for (const pg of ['', 'yclb-index', 'board', 'perks', 'host', 'my', 'about', 'admin']) {
    await p.goto('http://site.test/' + pg); await wait(p, 1200);
    if (pg !== 'admin') ok(await p.$$eval('.topbar a', a => a.length) > 3, (pg || 'index') + ': 상단 메뉴'); /* 관리자 페이지는 자체 화면 */
    ok(await p.evaluate(() => !!localStorage.getItem('yclb-index-token')), (pg || 'index') + ': 로그인 유지');
    await p.screenshot({ path: path.join(OUT, (pg || 'index') + '.png') });
    if (pg === 'my') ok(/HOST로 연 모임 2회 · 예정 1회/.test(await p.$eval('.att-host', e => e.textContent).catch(() => '')), 'my: HOST로 연 모임 줄');
    if (pg !== 'admin') ok(!(await p.$('.foot-r a[href="admin"]')), (pg || 'index') + ': 회원 화면에 관리자 링크 없음');
  }

  // 2) 요청하기 대화상자
  await p.close(); p = await c.newPage(); p.on('pageerror', e => errs.push(p.url() + ' ' + e.message)); p.on('dialog', d => d.dismiss()); await p.route('**/*', route);
  await p.goto('http://site.test/yclb-index'); await wait(p, 2000);
  const open = async () => { await p.locator('[data-rq]').nth(3).click(); await wait(p, 200); };
  ok(!(await p.$(`[data-rq="${res.me}"]`)), '내 카드에는 요청 버튼 없음');
  await open();
  ok(!/이메일/.test(await p.$eval('.rq-ct', e => e.innerText)), '연락처 고르기에 이메일 없음');
  ok(await p.$eval('#rq-ig', e => e.checked) && !!(await p.$eval('#rq-igv', e => e.value)), '내 인스타 미리 채움');
  await p.fill('#rq-igv', ''); ok(!(await p.$eval('#rq-ig', e => e.checked)), '인스타 지우면 체크 해제');
  await p.fill('#rq-d', '충분히 긴 요청 내용입니다.'); await p.click('.pf-acts [type=submit]');
  ok(/하나 이상/.test(await p.$eval('.msg2', e => e.textContent)), '연락처 없으면 안내');
  await p.fill('#rq-kkv', 'kid1'); ok(await p.$eval('#rq-kk', e => e.checked), '카톡 입력하면 자동 체크');
  mode = 'err'; await p.click('.pf-acts [type=submit]'); await wait(p, 300);
  ok(/답을 기다리/.test(await p.$eval('.msg2', e => e.textContent)) && !(await p.$eval('.pf-acts [type=submit]', e => e.disabled)), '서버 오류 표시, 다시 누를 수 있음');
  mode = 'down'; await p.click('.pf-acts [type=submit]'); await wait(p, 300);
  ok((await p.$eval('.msg2', e => e.textContent)).length > 0, '연결 끊김 안내');
  mode = 'ok'; await p.click('.pf-acts [type=submit]'); await wait(p, 300);
  ok((await p.$eval('.pf-in h2', e => e.textContent)).length > 0, '보내기 성공 화면');
  await p.click('[data-close]'); ok(!(await p.$eval('#formDlg', e => e.open)), '닫힘');
  await open(); ok(await p.$eval('#rq-d', e => e.value) === '', '다시 열면 빈 양식');
  await p.fill('#rq-d', '충분히 긴 요청 내용입니다.'); await p.check('#rq-ph'); mode = 'limit';
  await p.click('.pf-acts [type=submit]'); await wait(p, 300);
  ok((await p.$eval('.pf-in', e => e.innerText)).includes(LIMIT), '하루 1건 안내');
  await p.click('[data-close]'); mode = 'ok';
  await open(); await p.keyboard.press('Escape'); ok(!(await p.$eval('#formDlg', e => e.open)), 'Esc로 닫힘');

  // 3) 수락·거절 페이지
  const q = await c.newPage(); q.on('pageerror', e => errs.push(q.url() + ' ' + e.message)); q.on('dialog', d => d.dismiss()); await q.route('**/*', route);
  for (const st of ['수락', '거절', '만료']) {
    await q.goto('http://site.test/respond?s=x&r=' + encodeURIComponent(st)); await wait(q, 800);
    ok(!!(await q.$('.done')) && (await q.$$('[data-act]')).length === 0, st + ': 결과만 보이고 버튼 없음');
  }
  await q.goto('http://site.test/respond?s=x&r=' + encodeURIComponent('수락')); await wait(q, 800);
  ok(/직접 연락해 주세요/.test(await q.$eval('.done', e => e.innerText)) && /카카오톡 ID dan01/.test(await q.$eval('.done .ct', e => e.innerText)), '수락 뒤 연락 안내와 연락처');
  await q.screenshot({ path: path.join(OUT, 'respond-accepted.png'), fullPage: true });
  await q.goto('http://site.test/respond?s=x&r=대기&a=decline'); await wait(q, 800);
  ok(await q.$eval('#rs dl', e => e.innerText.includes('김도윤\n한빛랩스\n프로덕트 매니저')), '보낸 사람 세 줄');
  ok(await q.$eval('#rs dl', e => !e.querySelector('b') && e.innerText.includes('<b>굵게</b>')), 'HTML 이스케이프');
  await q.screenshot({ path: path.join(OUT, 'respond.png'), fullPage: true });
  answers = 0; await q.click('[data-act=decline]'); await wait(q, 300); ok(answers === 0, '거절 확인 취소 시 전송 안 함');
  mode = 'down'; await q.click('[data-act=accept]'); await wait(q, 400);
  ok((await q.$eval('#rs-m', e => e.textContent)).length > 0 && await q.$eval('[data-act=accept]', e => !e.disabled), '연결 끊김 뒤 다시 누를 수 있음');
  mode = 'ok'; q.removeAllListeners('dialog'); q.on('dialog', d => d.accept()); await q.click('[data-act=decline]'); await wait(q, 400);
  ok(/거절했습니다/.test(await q.$eval('.done', e => e.innerText)), '거절 완료');
  await q.goto('http://site.test/respond'); await wait(q, 400); ok(/링크가 올바르지/.test(await q.$eval('#rs', e => e.innerText)), '파라미터 없음 안내');

  // 4) 모임: 대기 신청 · 모집 예정 · 바로가기 · 새 소식
  /* 떠날 때 보내는 통계(sendBeacon)는 화면 가로채기를 거치지 않으므로 이 기기 저장소에 모아 확인한다 */
  evs = EVS; const d = await b.newContext({ viewport: { width: 390, height: 844 } });
  await d.addInitScript(() => { navigator.sendBeacon = (u, t) => { localStorage.setItem('T_ST', (localStorage.getItem('T_ST') || '') + t + '\n'); return true; }; });
  const beacons = g => g.evaluate(() => (localStorage.getItem('T_ST') || '').split('\n').filter(Boolean).map(x => JSON.parse(x)));
  const mk = async cx => { const g = await cx.newPage(); g.on('pageerror', e => errs.push(g.url() + ' ' + e.message)); g.on('dialog', x => x.accept()); await g.route('**/*', route); return g; };
  let w = await mk(d); const T = (g, s) => g.$eval(s, e => e.innerText).catch(() => '');
  await w.goto('http://site.test/?e=full&f=k'); await wait(w, 900);
  ok(/Index 회원만/.test(await T(w, '#ev-full .row-panel')) && await w.$eval('#ev-full .row-panel', e => !e.hidden), '로그아웃: 바로가기로 열면 대기 칸이 펼쳐지고 로그인 안내');
  ok(!sent.some(x => x.op === 'home' && !x.token), '로그아웃이면 home 요청 없음'); ok(await w.$eval('#news', e => e.hidden), '로그아웃: 새 소식 없음');
  ok(/모집 마감/.test(await T(w, '#ev-hostonly .row-seat')) && !(await w.$('#ev-hostonly .row-panel')), '대기 끈 모임은 모집 마감');
  ok(/모집 예정/.test(await T(w, '#ev-soon .row-seat')) && /모집 시작/.test(await T(w, '#ev-soon .row-seat')), '모집 예정 표시'); ok(!/모집 예정/.test(await T(w, '#ev-soondone .row-seat')), '모집 시작일이 지나면 자동 모집중');
  ok(/webcal:\/\/.*action=ics/.test(await w.$eval('#calApple', a => a.href)), '캘린더 구독 주소');
  await w.screenshot({ path: path.join(OUT, 'wait-out.png'), fullPage: true });
  await w.evaluate(t => localStorage.setItem('yclb-index-token', t), res.token); await w.goto('http://site.test/'); await wait(w, 900);
  ok(await w.evaluate(t => localStorage.getItem('yclb-index-token') === t + '9', res.token), '로그인 연장 토큰 저장');
  ok(/한서연\(누리컨설팅\) · 박준호/.test(await T(w, '#news')) && /<i>공간<\/i>/.test(await T(w, '#news')), '새 소식: 이름·글 제목, 이스케이프');
  ok((await T(w, '#ev-full .row-btn')).trim() === '대기 신청', '마감 모임 버튼은 대기 신청');
  await w.screenshot({ path: path.join(OUT, 'wait-in.png'), fullPage: true });
  await w.click('#ev-full .row-btn'); await w.click('[data-wait=join]'); await wait(w, 400);
  ok(/대기 3번/.test(await T(w, '#ev-full .row-btn')) && /대기 3번입니다/.test(await T(w, '#ev-full .row-panel')) && sent.some(x => x.op === 'waitJoin' && x.eventId === 'full'), '대기 신청하면 순번 표시');
  await w.click('[data-wait=cancel]'); await wait(w, 400); ok((await T(w, '#ev-full .row-btn')).trim() === '대기 신청', '대기 취소');
  WT = { n: 4 }; await w.reload(); await wait(w, 900); ok(/대기 마감/.test(await T(w, '#ev-full .row-btn')), '4명 차면 대기 마감');
  WT = { n: 3, my: { id: 'w9', st: '안내', pos: 1, due: Date.now() + 36e5 } }; await w.goto('http://site.test/?e=full'); await wait(w, 900);
  ok(/자리 났음/.test(await T(w, '#news')) && !!(await w.$('[data-wait=decline]')), '자리 나면 새 소식 맨 위와 답변 버튼'); await w.screenshot({ path: path.join(OUT, 'wait-offer.png') });
  await w.click('[data-wait=accept]'); await wait(w, 400); ok(/참석 확정/.test(await T(w, '#ev-full .row-btn')), '참석 확정');
  homeErr = '알 수 없는 요청'; await w.goto('http://site.test/'); await wait(w, 900); ok(!!(await w.$('#ev-full')) && await w.evaluate(() => !!localStorage.getItem('yclb-index-token')), 'home 실패해도 목록·로그인 유지'); homeErr = '';
  // 메일 링크 답변
  await w.goto('http://site.test/respond?w=w9&s=x&a=accept'); await wait(w, 700); sent = [];
  ok(/자리가 났습니다/.test(await T(w, '#rs')) && /<b>와인<\/b>/.test(await T(w, '#rs')) && !sent.length, '대기 답변 화면: 열기만으로 답하지 않음');
  await w.screenshot({ path: path.join(OUT, 'respond-wait.png') }); await w.click('[data-act=accept]'); await wait(w, 400); ok(/참석이 확정/.test(await T(w, '#rs')), '메일에서 참석');
  // 5) 이용 통계: 이름·토큰 없이, 떠날 때만
  await w.goto('http://site.test/yclb-index'); await wait(w, 2200); ok(await w.$eval('#geoBox', e => !e.open), 'Index: 지도는 접혀 있음'); ok((await w.$$('.cards .nm .new')).length === 2 && !!(await w.$('.cards > :nth-child(1) .new')), 'Index: 최근 회원이 NEW로 맨 앞');
  await w.screenshot({ path: path.join(OUT, 'index-new.png') });
  await w.click('[data-facet=want]'); await wait(w, 200); ok(/커피챗/.test(await T(w, '#indFilters')), '목적별 보기'); await w.click('#geoBox > summary'); await wait(w, 1200); ok(await w.$eval('#geo', e => e.offsetWidth > 200 && !!e.querySelector('svg,canvas,img')), '지도 펼치기'); await w.screenshot({ path: path.join(OUT, 'index-map.png') });
  await w.goto('http://site.test/board'); await wait(w, 1500); await w.screenshot({ path: path.join(OUT, 'board-new.png') });
  stats = await beacons(w); ok(stats.length >= 3 && stats.every(x => !x.token && !/회원|김|hanbit/.test(JSON.stringify(x))) && stats.some(x => x.p === 'index' && x.x.facet === 1 && x.x.map === 1) && new Set(stats.map(x => x.v)).size === 1, '이용 통계 전송 ' + stats.length);
  await w.evaluate(() => sessionStorage.setItem('yclb-index-admin', 'pw')); await w.goto('http://site.test/'); await wait(w, 600); const n2 = (await beacons(w)).length; await w.goto('http://site.test/about'); await wait(w, 600); ok((await beacons(w)).length === n2, '관리자 모드는 세지 않음');
  // 6) 관리자: 대기 명단 · 안내 · 이용 현황 · 카톡 문구
  const e = await b.newContext({ viewport: { width: 1200, height: 900 } }); await e.addInitScript(() => { localStorage.setItem('yclub.gh.token', 'x'); sessionStorage.setItem('yclub.gh.token', 'x'); sessionStorage.setItem('yclb-index-admin', 'pw'); });
  const a = await mk(e); await a.goto('http://site.test/admin'); await wait(a, 1500);
  await a.evaluate(() => { const h = [...document.querySelectorAll('.item')].find(x => /가상 와인/.test(x.innerText)); (h.querySelector('button') || h).click(); }); await wait(a, 400);
  ok(/한서연/.test(await T(a, '#waitList')) && await a.$eval('#f_wait', x => x.checked), '관리자: 대기 명단'); await a.click('#btnOffer'); await wait(a, 400); ok(/메일을 보냈/.test(await T(a, '#waitMsg')) && /안내함/.test(await T(a, '#waitList')), '관리자: 자리 났음 안내');
  await a.locator('#waitBox').screenshot({ path: path.join(OUT, 'admin-wait.png') });
  await a.selectOption('#f_status', 'soon'); await wait(a, 200); ok(await a.$eval('#openAtField', x => !x.hidden), '모집 예정을 고르면 시작일 칸');
  await a.click('[data-hub=stat]'); await wait(a, 500); ok(/40%/.test(await T(a, '#hubStat')) && /Events → Index/.test(await T(a, '#hubStat')), '이용 현황 요약'); ok((await a.$$('#hubStat .tr')).length === 3 && (await a.$$('#hubStat .tr:first-of-type .tr-c')).length >= 28, '추이 그래프'); await a.hover('#hubStat .tr .tr-c:nth-of-type(20)'); ok(/처음 온 방문자/.test(await T(a, '#hubStat .tr-tip')), '그래프 값 표시');
  await e.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://site.test' }).catch(() => {}); await a.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: t => { window.__c = t; return Promise.resolve(); } } }); }); await a.click('#stCopy');
  ok(/## 날짜별/.test(await a.evaluate(() => window.__c)) && /한 번도 안 쓴 기능/.test(await a.evaluate(() => window.__c)), 'AI 분석용 복사'); await a.screenshot({ path: path.join(OUT, 'admin-stat.png'), fullPage: true });
  await a.click('[data-hub=events]'); ok(/1 \/ 3/.test(await T(a, '#letterBox')) && /0 \/ 2/.test(await T(a, '#letterBox')), '레터 조건 표시'); await a.click('#btnLetter'); await wait(a, 300); ok(/보냈습니다/.test(await T(a, '#btnLetter')), '시안 받기'); await a.locator('#letterBox').screenshot({ path: path.join(OUT, 'admin-letter.png') });

  ok(errs.length === 0, '페이지 오류: ' + errs.join(' | '));
  await b.close(); done('화면');
})().catch(e => { console.log('  FAIL', e.message.split('\n')[0]); process.exitCode = 1; }).finally(() => b && b.close());
