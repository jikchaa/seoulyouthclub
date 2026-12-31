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
let PICKS = { ideas: [{ id: 'i1', t: '을지로 <b>노포</b> 투어', w: '평일 저녁', ts: Date.now() - 3 * 864e5, n: 7, own: false, my: false }, { id: 'i2', t: '새벽 러닝 뒤 브런치', w: '주말 낮', ts: Date.now() - 864e5, n: 2, own: true, my: true }], places: [{ id: 'pl1', n: '가상 식당', a: '성수', k: '와인·바', b: '조용해서 이야기하기 좋습니다', by: '박서연', own: true }] };
let NAMES = { rows: [{ row: 5, d: day(-9), t: '가상 와인 모임', n: '지훈', eid: 'm1', st: '겹침', c: [{ id: 'a', l: '김지훈(4402) · 한빛랩스', x: 1, w: 'self' }, { id: 'b', l: '하지훈(9031) · 누리', x: 1, w: 'self' }] }, { row: 6, d: day(-9), t: '가상 와인 모임', n: '서연', eid: 'm1', st: '본인 확인', c: [{ id: 'c', l: '박서연(1187) · 새봄', x: 1, w: 'self' }] }, { row: 7, d: day(-9), t: '가상 와인 모임', n: 'Leo', eid: 'm1', st: '확인 필요', c: [] }], done: 12, pool: [{ id: 'c', l: '박서연(1187) · 새봄' }], events: [{ id: 'm1', d: day(-9), t: '가상 와인 모임', has: true }, { id: 'm2', d: day(-3), t: '가상 북클럽', has: false }] };
const ASK = [{ row: 9, d: day(-20), t: '가상 노포 모임', n: '도윤', eid: 'k1' }];
const waits = () => ({ waits: { full: WT }, max: 4 });
const SUM = { days: 28, daily: Array.from({ length: 28 }, (_, i) => { const v = Math.round(3 + 2 * Math.sin(i / 3) + i / 6); return { d: day(i - 27), v, b: Math.floor(v * i / 60), s: v + 1, l: 1, p: { events: v, index: Math.floor(v / 2) } }; }), visitors: 42, visits: 80, returning: 17, login: 20, mobile: 60, sec: 75, one: 30, pages: [{ p: 'events', n: 70, v: 40, sec: 40, dep: 63, start: 60, exit: 35 }, { p: 'index', n: 30, v: 20, sec: 95, dep: 40, start: 10, exit: 20 }], flows: [['events>index', 14]],
  sources: [['kakao', 50], ['direct', 30]], features: [{ k: 'form', n: 12, v: 10 }, { k: 'gate', n: 9, v: 9 }], funnel: { gate: 9, login: 6, form: 12, wait: 3, rqOpen: 2, rqSend: 1 }, weeks: [{ w: 1, v: 20, back: 5 }, { w: 0, v: 30, back: 9 }] };
let wrows = [{ id: 'w1', ev: 'full', title: '가상 와인 모임', name: '한서연', org: '누리컨설팅', nick: 'yuna', phone: '010-0000-0000', at: Date.now(), st: '대기', due: 0 }];
const WISH = [['김도윤', '한빛랩스', '프로덕트 매니저', '새해에는 더 자주 만나고, 더 깊이 이야기하고 싶습니다.\n모두 건강한 한 해 보내세요!'], ['한서연', '누리컨설팅', '컨설턴트', '올해 목표는 <b>하프 마라톤</b> 완주입니다. 같이 뛰실 분 환영합니다.'], ['이서울', '', '', '새해 복 많이 받으세요.'], ['박준호', '가상와인컴퍼니', '대표', '작년 한 해 좋은 분들을 많이 만났습니다. 2027년에도 서로의 일을 응원하는 사이가 되면 좋겠습니다.'], ['최가상', '새봄디자인', '브랜드 디자이너', '더 단단해지는 한 해 되시길 바랍니다.']]
  .map((x, i) => ({ id: 'n' + i, n: x[0], o: x[1], j: x[2], t: x[3], ts: Date.now() - i * 36e5 }));
const REV = { wait: [Object.assign({}, WISH[0], { id: 'q1', n: '<i>대기</i>가상' }), Object.assign({}, WISH[1], { id: 'q2' })], on: [WISH[2]], off: [] };
const LIMIT = '요청은 하루 1건까지 보낼 수 있습니다.';
async function route(r) {
  const u = new URL(r.request().url());
  if (u.hostname === 'ep.test') {
    const pd = JSON.parse(r.request().postData() || '{}'); let out = { ok: true };
    if (pd.op === 'data') out = res; if (pd.op === 'my') out = Object.assign({}, res, { me: { id: 'f0', name: '김도윤', org: '한빛랩스' } });
    if (pd.op !== 'stat') sent.push(pd); else stats.push(pd);
    if (pd.op === 'home') out = homeErr ? { ok: false, error: homeErr } : Object.assign({ ok: true, news: NEWS, picks: PICKS, hosts: { open: { id: 'f3', name: '가상 호스트', line: '스페인 와인을 <b>수입</b>합니다', n: 3 } }, token: res.token + '9' }, waits());
    if (pd.op === 'waitJoin') { WT = { n: 3, my: { id: 'w9', st: '대기', pos: 3 } }; out = Object.assign({ ok: true }, waits()); }
    if (pd.op === 'waitCancel') { WT = { n: 2 }; out = Object.assign({ ok: true }, waits()); }
    if (pd.op === 'waitAnswer' && !pd.s) { WT = { n: 2, my: { id: 'w9', st: '참석', pos: 0 } }; out = Object.assign({ ok: true, wait: {} }, waits()); }
    if ((pd.op === 'waitAnswer' && pd.s) || pd.op === 'waitSee') out = { ok: true, wait: { title: '가상 <b>와인</b> 모임', date: day(4), time: '7pm', place: '강남', st: pd.op === 'waitSee' ? '안내' : pd.act === 'accept' ? '참석' : '양보', due: Date.now() + 36e5 } };
    if (pd.op === 'waitAdmin') out = { ok: true, list: wrows, max: 4 };
    if (pd.op === 'waitOffer') { wrows = [Object.assign({}, wrows[0], { st: '안내', due: Date.now() + 36e5 })]; out = { ok: true, list: wrows, note: '한서연 님에게 메일을 보냈습니다.' }; }
    if (pd.op === 'statAdmin') out = { ok: true, stat: Object.assign({}, SUM, { days: pd.days }) };
    if (pd.op === 'letterAdmin') out = { ok: true, sent: !!pd.send, letter: { ok: false, soon: [{ d: day(4), t: '가상 와인 모임' }], open: [], need: { soonDays: 14, soon: 3, openDays: 30, open: 2 }, last: '' } };
    if (pd.op === 'letterAdmin' && !pd.send) out.picks = [{ id: 'i1', k: 'IDEA', t: '을지로 노포 투어', w: '평일 저녁', b: '', ts: 1, who: ['박서연', '이도윤'] }];
    if (pd.op === 'pickVote') { PICKS.ideas[0] = Object.assign({}, PICKS.ideas[0], { my: pd.on, n: pd.on ? 8 : 7 }); out = { ok: true, picks: PICKS }; }
    if (pd.op === 'pickAdd') { if (pd.kind === 'IDEA') PICKS.ideas.push({ id: 'i3', t: pd.title, w: pd.when, ts: Date.now(), n: 1, own: true, my: true }); out = { ok: true, picks: PICKS }; }
    if (pd.op === 'attMine') out = { ok: true, note: '', att: { list: [{ d: ASK[0].d, t: ASK[0].t, k: '모임', s: 'self' }], from: '2023-12-01', ask: [] } };
    if (pd.op === 'attNames') out = { ok: true, names: NAMES };
    if (pd.op === 'attSet' || pd.op === 'attAdd') { if (pd.op === 'attSet') NAMES = Object.assign({}, NAMES, { rows: NAMES.rows.slice(1) }); out = { ok: true, names: NAMES, note: '저장했습니다.' }; }
    if (pd.op === 'post') out = { ok: true, board: [{ id: 'n1', a: 'f0', n: '나', kind: 'ASK', title: pd.title, body: '', tag: '', ts: Date.now(), re: [] }].concat(res.board || []) };
    if (pd.op === 'hostPage') out = pd.id === 'none' ? { ok: false, error: '공개된 호스트 프로필이 없습니다.' } : { ok: true, own: pd.id === 'f0', on: true, n: 2, p: { id: pd.id, name: '이도윤', org: '가상와인컴퍼니', title: '대표', ig: 'dan01', li: '', line: '스페인 와인을 <b>수입</b>합니다', url: 'javascript:alert(1)' }, list: [{ d: '2099-01-10', t: '신년 모임' }, { d: '2026-06-20', t: '가상 북클럽' }, { d: '2026-03-14', t: '가상 와인 모임' }] };
    if (pd.op === 'hostSave') { res.hprof = { line: pd.line, url: '', on: pd.on }; out = { ok: true, hprof: res.hprof }; }
    if (pd.op === 'boardDel') out = { ok: true, board: res.board || [] };
    if (pd.op === 'wishList') out = { ok: true, wishes: WISH, me: pd.token ? { n: '김도윤', o: '한빛랩스', j: '프로덕트 매니저' } : null }; if (pd.op === 'wishAdd') out = pd.n === '오류' ? { ok: false, error: '잠시 뒤 다시 눌러 주세요.' } : { ok: true };
    if (pd.op === 'wishRev') out = pd.s === 'bad' ? { ok: false, error: '링크 기한이 지났습니다.' } : { ok: true, rev: REV }; if (pd.op === 'wishSet') { const w = REV.wait.shift(); (pd.act === 'ok' ? REV.on : REV.off).push(w); out = { ok: true, rev: REV }; }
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
  for (const pg of ['', 'yclb-index', 'board', 'perks', 'host', 'my', 'about', 'newyear', 'admin']) {
    await p.goto('http://site.test/' + pg); await wait(p, 1200);
    if (pg !== 'admin') ok(await p.$$eval('.topbar a', a => a.length) > 3, (pg || 'index') + ': 상단 메뉴'); /* 관리자 페이지는 자체 화면 */
    ok(await p.evaluate(() => !!localStorage.getItem('yclb-index-token')), (pg || 'index') + ': 로그인 유지');
    await p.screenshot({ path: path.join(OUT, (pg || 'index') + '.png') });
    if (pg === 'my') ok(/HOST로 연 모임 2회 · 예정 1회/.test(await p.$eval('.att-host', e => e.textContent).catch(() => '')), 'my: HOST로 연 모임 줄');
    if (pg !== 'admin') ok(!(await p.$('.foot-r a[href="admin"]')), (pg || 'index') + ': 회원 화면에 관리자 링크 없음');
  }

  // 1-1) 로그인 화면: 작은 휴대폰(주소창 제외)에서도 입력칸과 로그인 버튼이 첫 화면에, 아래 고정 띠에 가리지 않는다
  for (const h of [664, 640]) { const g = await b.newContext({ viewport: { width: h === 640 ? 360 : 390, height: h } }), q = await g.newPage(); q.on('pageerror', e => errs.push(q.url() + ' ' + e.message)); await q.route('**/*', route);
    for (const pg of ['yclb-index', 'board', 'perks', 'host', 'my']) {
      await q.goto('http://site.test/' + pg); await q.waitForSelector('#gateBtn', { state: 'visible' }); await wait(q, 300);
      const m = await q.evaluate(() => ({ b: document.getElementById('gateBtn').getBoundingClientRect().bottom, d: document.querySelector('.dock').getBoundingClientRect().top, t: document.getElementById('gateBtn').textContent, a: ['g-name', 'g-email', 'g-tail'].map(i => document.getElementById(i).autocomplete).join(), w: document.documentElement.scrollWidth <= innerWidth }));
      ok(m.b < m.d && m.w, pg + ' 로그인 버튼이 첫 화면에: ' + Math.round(m.b) + ' < ' + Math.round(m.d)); ok(m.t === '로그인' && m.a === 'name,email,off', pg + ' 버튼 이름·자동 완성');
      if (h === 664) await q.screenshot({ path: path.join(OUT, 'gate-' + pg + '.png') });
    } await g.close(); }

  // 1-2) 신년 인사: 로그인 없이 읽고 쓰기, 메뉴 맨 왼쪽, 작은 화면에서도 메뉴 한 줄, 승인 화면
  { const g = await b.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true }), q = await g.newPage(); q.on('pageerror', e => errs.push(q.url() + ' ' + e.message)); await q.route('**/*', route);
    for (const w of [320, 360, 390, 430]) { await q.setViewportSize({ width: w, height: 740 }); await q.goto('http://site.test/newyear'); await q.waitForSelector('.ny-item'); await wait(q, 200);
      const m = await q.evaluate(() => { const a = [...document.querySelectorAll('.topbar .nav a')], t = a.map(x => x.getBoundingClientRect()); return { first: a[0].textContent, n: a.length, row: new Set(t.map(x => Math.round(x.top))).size, l: t[0].left, r: t[6].right, over: document.documentElement.scrollWidth - innerWidth, gap: Math.min(...t.slice(1).map((x, i) => x.left - t[i].right)) }; });
      ok(m.first === '신년 인사' && m.n === 7 && m.row === 1 && m.l >= 0 && m.over <= 0 && m.gap >= 6, w + 'px 메뉴 한 줄 ' + JSON.stringify(m)); }
    ok(await q.$$eval('.ny-item', x => x.length) === 5 && !(await q.$('.ny-item blockquote b')), '글 목록, HTML은 글자로'); ok(!/승인|검수|확인 후|검토 후/.test(await q.textContent('main')), '안내 문구');
    ok(!/공감|추천|순위|TOP/.test(await q.textContent('main')), '추천·순위 없음');
    await q.setViewportSize({ width: 390, height: 844 }); await q.screenshot({ path: path.join(OUT, 'newyear-m.png'), fullPage: true });
    await q.click('#nySend'); ok(/이름/.test(await q.textContent('#nyMsg')) && !sent.some(x => x.op === 'wishAdd'), '빈 칸 안내'); await q.fill('#ny-n', '오류'); await q.fill('#ny-t', '새해 인사'); await q.click('#nySend'); await wait(q, 300); ok(/잠시 뒤/.test(await q.textContent('#nyMsg')) && await q.inputValue('#ny-t') === '새해 인사', '실패해도 적은 내용 유지');
    await q.fill('#ny-n', '김가상'); await q.fill('#ny-o', '가상회사'); await q.click('#nySend'); await q.waitForSelector('.ny-done'); ok(sent.some(x => x.op === 'wishAdd' && x.n === '김가상' && x.o === '가상회사' && x.web === '' && !x.token), '글 남기기'); ok(await q.$$eval('.ny-two a', a => a.map(x => x.hostname).join()) === 'forms.gle,docs.google.com', '신청 링크'); await q.screenshot({ path: path.join(OUT, 'newyear-done.png') });
    await q.goto('http://site.test/newyear'); await q.click('#nyMe a'); await q.waitForSelector('#gateBtn'); await q.fill('#g-name', '김도윤'); await q.fill('#g-tail', '1234'); await q.fill('#g-email', 'a@x.com'); await q.click('#gateBtn'); await q.waitForURL('**/newyear'); await q.waitForSelector('#nyMe b');
    ok(/김도윤 님으로/.test(await q.textContent('#nyMe')) && !(await q.isVisible('#ny-n')) && await q.inputValue('#ny-o') === '한빛랩스' && await q.inputValue('#ny-j') === '프로덕트 매니저', 'Index 회원: 로그인하고 돌아와 자동으로 채움'); await q.screenshot({ path: path.join(OUT, 'newyear-member.png') });
    await q.fill('#ny-t', '회원 인사'); await q.click('#nySend'); await q.waitForSelector('.ny-done'); ok(sent.some(x => x.op === 'wishAdd' && x.t === '회원 인사' && x.token), '회원 글에 토큰'); await q.evaluate(() => localStorage.clear());
    await q.goto('http://site.test/respond?y=1&s=bad'); await wait(q, 500); ok(/기한이 지났/.test(await q.textContent('#rs')), '지난 승인 링크'); await q.goto('http://site.test/respond?y=1&s=good'); await q.waitForSelector('#rs .nr'); ok(/확인할 글 2건/.test(await q.textContent('#rs')) && !(await q.$('#rs .nr i')), '메일 링크로 승인 화면'); await q.screenshot({ path: path.join(OUT, 'newyear-review.png') });
    await q.click('#rs [data-act=ok]'); await wait(q, 300); ok(/올렸습니다. 확인할 글 1건/.test(await q.textContent('#rs')) && sent.some(x => x.op === 'wishSet' && x.y === '1' && x.s === 'good' && x.act === 'ok' && x.id === 'q1'), '승인');
    await q.setViewportSize({ width: 1200, height: 900 }); await q.goto('http://site.test/newyear'); await q.waitForSelector('.ny-item'); await wait(q, 300); await q.screenshot({ path: path.join(OUT, 'newyear-pc.png'), fullPage: true }); await g.close(); }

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
  // 4-2) 모임 아이디어 · 장소 탭
  await w.goto('http://site.test/#ideas'); await wait(w, 1000);
  ok(/꼭 열리는 것은 아닙니다/.test(await T(w, '#paneIdeas')) && /<b>노포<\/b>/.test(await T(w, '#paneIdeas')) && await w.$eval('#paneEvents', x => x.hidden), '아이디어 탭: 약속 아님 안내, 이스케이프');
  await w.click('[data-vote=i1]'); await wait(w, 300); ok(await w.$eval('[data-vote=i1]', x => x.getAttribute('aria-pressed') === 'true' && /8/.test(x.innerText)) && await w.$eval('[data-vote=i2]', x => x.disabled), '열리면 갈게요 누르기, 내 것은 못 누름');
  await w.screenshot({ path: path.join(OUT, 'ideas.png'), fullPage: true });
  await w.click('#pkIdeaNew'); await w.fill('#pkIdeaT', '한강 피크닉'); await w.click('#pkIdeaForm .pk-chips label:nth-child(2)'); await w.screenshot({ path: path.join(OUT, 'ideas-new.png') }); await w.click('#pkIdeaForm [type=submit]'); await wait(w, 300);
  ok(sent.some(x => x.op === 'pickAdd' && x.when === '주말 낮') && /한강 피크닉/.test(await T(w, '#paneIdeas')) && !(await w.$('#pkIdeaForm')), '아이디어 올리기');
  await w.click('[data-tab=places]'); await wait(w, 600);
  ok(/다녀온 곳/.test(await T(w, '#panePlaces')) && /가상 식당/.test(await T(w, '#panePlaces')) && (await w.$$('.pk-map a')).length > 60 && (await w.$$('.pk-map a:not([target=_blank])')).length === 0 && w.url().endsWith('#places'), '장소 탭: 목록과 지도 링크');
  await w.screenshot({ path: path.join(OUT, 'places.png') }); await w.click('[data-cat="카페"]'); ok((await w.$$('#panePlaces .pk-row')).length >= 1 && !/가상 식당/.test(await T(w, '#panePlaces')), '장소 분류'); await w.click('[data-tab=events]'); ok(await w.$eval('#paneEvents', x => !x.hidden) && !w.url().includes('#'), '예정된 모임으로 돌아옴');
  { const o = await mk(await b.newContext({ viewport: { width: 390, height: 844 } })); await o.goto('http://site.test/#ideas'); await wait(o, 900); ok(/로그인/.test(await T(o, '#paneIdeas')) && !/노포/.test(await T(o, '#paneIdeas')), '로그아웃: 아이디어는 로그인 안내만'); await o.click('[data-tab=places]'); await wait(o, 600); ok(/다녀온 곳/.test(await T(o, '#panePlaces')) && !/회원 추천/.test(await T(o, '#panePlaces')), '로그아웃: 다녀온 곳만'); }
  // 4-3) My Page 한 줄 · 참석 확인, Host 아이디어
  res.att = Object.assign({}, res.att, { ask: ASK }); res.ideas = PICKS.ideas; const mb = await w.context().newPage(); await mb.close();
  await w.goto('http://site.test/my'); await wait(w, 1500); ok(/가상 노포 모임/.test(await T(w, '#myAsk')), 'my: 참석 확인 질문'); await w.screenshot({ path: path.join(OUT, 'my-now.png'), fullPage: true });
  await w.click('#myAsk [data-yes]'); await wait(w, 400); ok(!(await w.$('#myAsk')) && /가상 노포 모임/.test(await T(w, 'main')) && sent.some(x => x.op === 'attMine' && x.yes === true && x.eid === 'k1'), 'my: 답하면 기록에 들어감');
  if (await w.$('#nowForm')) { await w.fill('#nowT', '가상 창업 경험자를 찾습니다'); await w.click('#nowForm button'); await wait(w, 400); }
  ok(/내 Index 카드에 보이는 중/.test(await T(w, '#myNow')), 'my: 요즘 찾는 것 올리기'); res.att = Object.assign({}, res.att, { ask: [] });
  await w.goto('http://site.test/host#idea-i1'); await wait(w, 1500); ok(await w.$eval('#pr-t', x => /노포/.test(x.value)).catch(() => false), 'host: 아이디어로 제안 창 열기'); await w.keyboard.press('Escape'); await w.screenshot({ path: path.join(OUT, 'host-ideas.png'), fullPage: true });
  res.board = [{ id: 'n7', a: 'f7', n: '가상', kind: 'ASK', title: '스페인 와인 수입하시는 분 찾습니다', body: '', tag: '', ts: Date.now() - 2 * 864e5, re: [] }];
  // 4-4) 호스트 프로필 · 공유용 이미지 · 접어 둔 칸
  await w.goto('http://site.test/host'); await wait(w, 1300); ok(/아직 공개하지 않았습니다/.test(await T(w, '#hostProf')) && (await w.$$('[data-img]')).length === 2, 'host: 프로필 칸, 지난 모임에만 이미지 버튼');
  await w.click('#hpEdit'); await w.fill('#hf-l', '스페인 와인을 수입합니다'); await w.screenshot({ path: path.join(OUT, 'host-edit.png') }); await w.click('#formDlg [type=submit]'); await wait(w, 300); ok(sent.some(x => x.op === 'hostSave' && x.on === true) && /스페인 와인/.test(await T(w, '#hostProf')), 'host: 프로필 저장'); await w.screenshot({ path: path.join(OUT, 'host-prof.png'), fullPage: true });
  await w.locator('[data-img]').nth(0).click(); await wait(w, 900); ok(await w.$eval('#hi-c', c => c.width === 1080 && c.height === 1350 && c.getContext('2d').getImageData(0, 0, 1080, 1350).data.some((v, i) => i % 4 === 1 && v > 240)), 'host: 이미지가 그려짐');
  await w.fill('#hi-t', '아주 긴 모임 이름도 세 줄 안에서 끝나도록 자르는지 보기 위한 가상의 스페인 와인 테이스팅과 저녁 식사 모임 이름입니다'.slice(0, 60)); await wait(w, 200); fs.writeFileSync(path.join(OUT, 'host-image-long.png'), Buffer.from((await w.$eval('#hi-c', c => c.toDataURL())).split(',')[1], 'base64'));
  await w.fill('#hi-t', '가상 스페인 와인 테이스팅'); await w.fill('#hi-p', '강남'); await wait(w, 300); fs.writeFileSync(path.join(OUT, 'host-image.png'), Buffer.from((await w.$eval('#hi-c', c => c.toDataURL())).split(',')[1], 'base64')); await w.screenshot({ path: path.join(OUT, 'host-image-dlg.png') });
  await w.goto('http://site.test/host?f=m#img-2026-06-20'); await wait(w, 1300); ok(/가상 북클럽/.test(await w.$eval('#hi-t', x => x.value).catch(() => '')), 'host: 메일 링크로 이미지 바로 열기');
  /* 유스미식회 참여 우선권: 보유·내역·빈 티켓·대표(없음) */
  {
    const h0 = res.host, L = [{ t: '유스미식회: 라온', i: '2099-01-24', e: '2099-07-24', s: 'soon' }, { t: '기존 <b>보유분</b>', i: '2027-01-01', e: '2027-07-01', s: 'hold', ut: '미르', ud: '2027-02-05', o: 1 }, { t: '유스미식회: 해온', i: '2027-01-04', e: '2027-07-04', s: 'ok' }, { t: '유스미식회: 다온', i: '2026-01-04', e: '2026-07-04', s: 'exp' }];
    res.tk = { n: 2, hold: 1, list: L }; await w.goto('http://site.test/host'); await wait(w, 1200); let t = await T(w, '.tk');
    ok(/유스미식회 참여 우선권/.test(t) && /2장/.test(t) && /자동으로 사용됩니다/.test(t) && /6개월/.test(t) && /2장 중 1장은/.test(t) && !!(await w.$('.tk .back')), '우선권: 보유 수·안내');
    ok(!(await w.$eval('.tkd', e => e.open)) && !(await w.$('.tk .row b')), '우선권: 내역은 접힘, 이스케이프'); await w.screenshot({ path: path.join(OUT, 'ticket-full.png'), fullPage: true });
    await w.click('.tkd summary'); t = await T(w, '.tkd'); ok(/발급 예정/.test(t) && /사용 예정/.test(t) && /2027\.07\.04까지/.test(t) && /기간 만료/.test(t) && !/2027\.01\.01/.test(t), '우선권: 내역 펼침'); await w.screenshot({ path: path.join(OUT, 'ticket-open.png'), fullPage: true });
    ok(await w.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '우선권: 옆으로 넘치지 않음');
    res.tk = { n: 0, hold: 0, list: [] }; await w.goto('http://site.test/host'); await wait(w, 1200); t = await T(w, '.tk'); ok(/0장/.test(t) && /지금 유스미식회를 호스팅하고 참여 우선권을 확보해보세요/.test(t) && !(await w.$('.tkd')), '우선권: 없으면 빈 티켓'); await w.screenshot({ path: path.join(OUT, 'ticket-none.png'), fullPage: true });
    res.tk = null; await w.goto('http://site.test/host'); await wait(w, 1200); ok(!(await w.$('.tk')) && !!(await w.$('.kpi')), '우선권: 값이 없으면 그리지 않음'); delete res.tk; res.host = h0;
  }
  sent = []; await w.goto('http://site.test/host?h=f3'); await wait(w, 1200); ok(/이도윤/.test(await T(w, '#app')) && /<b>수입<\/b>/.test(await T(w, '#app')) && !(await w.$('#app a[href^="javascript"]')) && !sent.some(x => x.op === 'my'), '호스트 프로필: 이스케이프, 위험한 링크 없음, 요청 한 번'); await w.screenshot({ path: path.join(OUT, 'host-page.png'), fullPage: true });
  await w.click('.hp-page .red-btn'); await wait(w, 2000); ok(/yclb-index$/.test(w.url()) && (await w.$$('.cards [data-mid]')).length >= 1 && !!(await w.$('[data-mid=f3]')), '프로필 → Index의 그 회원 카드');
  await w.goto('http://site.test/host?h=none'); await wait(w, 900); ok(/공개된 호스트 프로필이 없습니다/.test(await T(w, '#view-state')), '꺼진 프로필 안내');
  await w.goto('http://site.test/'); await wait(w, 900); ok(/호스트 가상 호스트/.test(await T(w, '#ev-open .row-hp')) && /연 모임 3회/.test(await T(w, '#ev-open .row-hp')) && (await w.$$('.row-hp')).length === 1, 'Events: 켠 호스트만 프로필 링크');
  ok(!(await w.$('#ev-open .cal-add')) && !!(await w.$('#ev-full .cal-add')), 'Events: 대기에서 참석 확정된 모임에는 있고, 신청 전에는 캘린더 추가 없음'); await w.evaluate(() => localStorage.setItem('yclb-applied', '["open"]')); await w.reload(); await wait(w, 900); ok(!!(await w.$('#ev-open .cal-add')) && !(await w.$('#ev-soondone .cal-add')), 'Events: 신청한 모임에만 캘린더 추가'); await w.screenshot({ path: path.join(OUT, 'events-host.png'), fullPage: true });
  await w.goto('http://site.test/my'); await wait(w, 1200); ok((await w.$$('.my-fold:not([open])')).length === 2, 'my: 내 정보·배지는 접혀 있음'); await w.screenshot({ path: path.join(OUT, 'my-fold.png'), fullPage: true }); await w.click('[data-fold=info] > summary'); ok(await w.$eval('[data-fold=info] dl', x => x.offsetHeight > 100), 'my: 펼치기');
  // 5) 이용 통계: 이름·토큰 없이, 떠날 때만
  await w.goto('http://site.test/yclb-index'); await wait(w, 2200); ok(await w.$eval('#geoBox', e => !e.open), 'Index: 지도는 접혀 있음'); ok((await w.$$('.cards .nm .new')).length === 2 && await w.evaluate(() => { const c = [...document.querySelectorAll('.cards > *')], i = c.findIndex(x => x.querySelector('.new')); return i >= 0 && c.slice(0, i).every(x => x.querySelector('.now')); }), 'Index: 요즘 찾는 것 → 새 회원 순');
  ok(/스페인 와인/.test(await T(w, '.cards > :nth-child(1) .now')), 'Index: 요즘 찾는 것이 카드에 보이고 맨 앞'); await w.fill('#q', '스페인'); await wait(w, 300); ok((await w.$$('.cards > *')).length === 1, 'Index: 요즘 찾는 것으로 검색'); await w.fill('#q', ''); await wait(w, 300);
  await w.locator('.cards').scrollIntoViewIfNeeded(); await w.evaluate(() => document.querySelector('.cards').scrollIntoView()); await w.screenshot({ path: path.join(OUT, 'index-new.png') });
  await w.click('[data-facet=want]'); await wait(w, 200); ok(/커피챗/.test(await T(w, '#indFilters')), '목적별 보기'); await w.click('#geoBox > summary'); await wait(w, 1200); ok(await w.$eval('#geo', e => e.offsetWidth > 200 && !!e.querySelector('svg,canvas,img')), '지도 펼치기'); await w.screenshot({ path: path.join(OUT, 'index-map.png') });
  await w.goto('http://site.test/board'); await wait(w, 1500); await w.screenshot({ path: path.join(OUT, 'board-new.png') });
  stats = await beacons(w); ok(stats.length >= 3 && stats.every(x => !x.token && !/회원|김|hanbit/.test(JSON.stringify(x))) && stats.some(x => x.p === 'index' && x.x.facet === 1 && x.x.map === 1) && new Set(stats.map(x => x.v)).size === 1, '이용 통계 전송 ' + stats.length);
  await w.evaluate(() => sessionStorage.setItem('yclb-index-admin', 'pw')); await w.goto('http://site.test/'); await wait(w, 600); const n2 = (await beacons(w)).length; await w.goto('http://site.test/about'); await wait(w, 600); ok((await beacons(w)).length === n2, '관리자 모드는 세지 않음');
  // 6) 관리자: 대기 명단 · 안내 · 이용 현황 · 카톡 문구
  const e = await b.newContext({ viewport: { width: 1200, height: 900 } }); await e.addInitScript(() => { localStorage.setItem('yclub.gh.token', 'x'); sessionStorage.setItem('yclub.gh.token', 'x'); sessionStorage.setItem('yclb-index-admin', 'pw'); });
  const a = await mk(e); await a.goto('http://site.test/admin'); await wait(a, 1500);
  await a.evaluate(() => { const h = [...document.querySelectorAll('.item')].find(x => /가상 와인/.test(x.innerText)); (h.querySelector('button') || h).click(); }); await wait(a, 400);
  ok(/한서연/.test(await T(a, '#waitList')) && await a.$eval('#f_wait', x => x.checked), '관리자: 대기 명단'); await a.click('#btnOffer'); await wait(a, 400); ok(/메일을 보냈/.test(await T(a, '#waitMsg')) && /안내함/.test(await T(a, '#waitList')), '관리자: 자리 났음 안내');
  ok(/확인할 글 1건/.test(await T(a, '#nyBox')), '관리자 페이지 신년 인사 승인'); await a.locator('#nySec').screenshot({ path: path.join(OUT, 'admin-ny.png') });
  await a.locator('#waitBox').screenshot({ path: path.join(OUT, 'admin-wait.png') });
  await a.selectOption('#f_status', 'soon'); await wait(a, 200); ok(await a.$eval('#openAtField', x => !x.hidden), '모집 예정을 고르면 시작일 칸');
  await a.click('[data-hub=stat]'); await wait(a, 500); ok(/40%/.test(await T(a, '#hubStat')) && /Events → Index/.test(await T(a, '#hubStat')), '이용 현황 요약'); ok((await a.$$('#hubStat .tr')).length === 3 && (await a.$$('#hubStat .tr:first-of-type .tr-c')).length >= 28, '추이 그래프'); await a.hover('#hubStat .tr .tr-c:nth-of-type(20)'); ok(/처음 온 방문자/.test(await T(a, '#hubStat .tr-tip')), '그래프 값 표시');
  await e.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://site.test' }).catch(() => {}); await a.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: t => { window.__c = t; return Promise.resolve(); } } }); }); await a.click('#stCopy');
  ok(/## 날짜별/.test(await a.evaluate(() => window.__c)) && /한 번도 안 쓴 기능/.test(await a.evaluate(() => window.__c)), 'AI 분석용 복사'); await a.screenshot({ path: path.join(OUT, 'admin-stat.png'), fullPage: true });
  await a.click('[data-hub=events]'); ok(/1 \/ 3/.test(await T(a, '#letterBox')) && /0 \/ 2/.test(await T(a, '#letterBox')), '레터 조건 표시'); await a.click('#btnLetter'); await wait(a, 300); ok(/보냈습니다/.test(await T(a, '#btnLetter')), '시안 받기'); await a.locator('#letterBox').screenshot({ path: path.join(OUT, 'admin-letter.png') });

  ok(/을지로 노포/.test(await T(a, '#picksBox')) && /박서연, 이도윤/.test(await T(a, '#picksBox')), '관리자: 아이디어와 누른 사람');
  await a.click('[data-hub=rec]'); await wait(a, 800);
  ok(/겹침/.test(await T(a, '#hrNames .hub-list .hub-q:first-child')) && /본인이 답한 1개/.test(await T(a, '#nmSelf')), '관리자: 겹침이 맨 위'); await a.click('#nmNew'); await a.fill('#nmTxt', '📌 참석자 명단 (3/8)\n1. 김도윤 ✅\n2. 서연(+1)\n3) Leo\n- 민재, 하늘'); ok(/^5명: 김도윤, 서연\(\+1\), Leo, 민재, 하늘$/.test(await T(a, '#nmPrev')), '카톡 명단 정리: ' + await T(a, '#nmPrev'));
  await a.locator('#hrNames').screenshot({ path: path.join(OUT, 'admin-names.png') }); await a.click('#hrNames [data-pick=a]'); await wait(a, 300); ok(sent.some(x => x.op === 'attSet' && x.id === 'a' && x.row === 5) && !/겹침/.test(await T(a, '#hrNames .hub-list')), '관리자: 눌러서 확정');
  ok(errs.length === 0, '페이지 오류: ' + errs.join(' | '));
  await b.close(); done('화면');
})().catch(e => { console.log('  FAIL', e.message.split('\n')[0]); process.exitCode = 1; }).finally(() => b && b.close());
