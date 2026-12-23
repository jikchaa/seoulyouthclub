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
const LIMIT = '요청은 하루 1건까지 보낼 수 있습니다.';
async function route(r) {
  const u = new URL(r.request().url());
  if (u.hostname === 'ep.test') {
    const pd = JSON.parse(r.request().postData() || '{}'); let out = { ok: true };
    if (pd.op === 'data' || pd.op === 'my') out = res;
    if (pd.op === 'site') out = { ok: true, pages: {}, texts: {} };
    if (pd.op === 'request') { if (mode === 'down') return r.abort(); out = mode === 'limit' ? { ok: false, limit: true, error: LIMIT } : mode === 'err' ? { ok: false, error: '이 회원에게 보낸 요청이 아직 답을 기다리고 있습니다.' } : { ok: true, mailed: true }; }
    if (pd.op === 'reqView') out = { ok: true, req: Object.assign({}, R, { status: pd.r }) };
    if (pd.op === 'reqAnswer') { answers++; if (mode === 'down') return r.abort(); out = { ok: true, req: Object.assign({}, R, { status: pd.act === 'accept' ? '수락' : '거절' }) }; }
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify(out) });
  }
  if (u.pathname.endsWith('config.json')) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ signupEndpoint: 'https://ep.test/x' }) });
  if (u.pathname.endsWith('events.json')) return r.fulfill({ contentType: 'application/json', body: '[]' });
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

  ok(errs.length === 0, '페이지 오류: ' + errs.join(' | '));
  await b.close(); done('화면');
})().catch(e => { console.log('  FAIL', e.message.split('\n')[0]); process.exitCode = 1; }).finally(() => b && b.close());
