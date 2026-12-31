/* Index 신청 확인: 가입이 확인된 사람만 명부를 연다. 가상 회원만 쓴다. */
const { ok, done } = require('./lib'), { make } = require('./server');
const T = make([]), c = T.ctx, YES = '동의합니다';
const IH = ['Timestamp', '이름 (실명)', '이메일', '휴대폰 번호', '소속 기업', '직책', '정보 공개 동의', '개인정보 수집', '소스', 'Index 공개 범위'];
const JH = ['Timestamp', '상태', '성함', '휴대폰 번호'];
const row = (ts, n, e, p, y) => [new c.Date(ts), n, e, p, '가상회사', '팀장', y === undefined ? YES : y, YES];
const OLD = '2026-10-11T03:00:00Z', NEW = '2027-01-05T03:00:00Z', NEW2 = '2027-01-06T03:00:00Z';
let I = [row(OLD, '김기존', 'old@x.com', '010-1111-0001'), row(OLD, '이기존', 'lee@x.com', '01011110002')];
let J = [['', '가입완료', '박통과', '010-2222-0001'], ['', '', '최대기', '01022220002'], ['', '가입완료', '한이름', '01022220003'], ['', '가입완료', '오같음', '01022229999']], down = false;
c.readSheet_ = id => { if (id === 'm' && down) throw new Error('시트 오류'); return id === 'm' ? { head: JH, rows: J } : { head: IH, rows: I }; };
T.props.INDEX_SHEET_ID = 'i'; c.buildIndexPayload_ = () => { T.built = (T.built || 0) + 1; }; c.SITE_URL = c.SITE_URL || '';
const bag = {}; c.bigPut_ = (k, v) => { bag[k] = JSON.parse(JSON.stringify(v)); }; c.bigGet_ = k => bag[k] || null; c.indexPeople_ = () => bag.indexPeople;
const tick = () => c.gateTick_(c.gateRefresh_()), names = () => bag.indexPeople.map(p => p.name).sort().join(), held = () => bag.indexHeld.map(h => h.name + ':' + h.st).join();
const log = () => (T.tabs.index_gate || []).slice(1).map(r => r[2] + ':' + r[3]).join();
c.indexPayload_ = () => ({ members: [] }); c.withClub_ = o => o; c.myLoc_ = () => ''; c.myHost_ = () => null;
const login = (n, t, e) => c.indexPost_({ op: 'login', name: n, tail: t, email: e });

tick(); ok(names() === '김기존,이기존' && !T.tabs.index_gate && !T.mails.length, '기존 회원은 그대로, 시트도 안 읽음');
I.push(row(NEW, '박통과', 'park@x.com', '01022220001')); tick();
ok(/박통과/.test(names()) && log() === '박통과:자동' && !T.mails.length, '가입완료이고 이름·번호가 같으면 바로 통과'); tick(); ok(log() === '박통과:자동', '한 번만 기록');
J[0][1] = '초대중'; tick(); ok(/박통과/.test(names()), '한 번 통과한 사람은 그대로');
I.push(row(NEW, '최대기', 'choi@x.com', '01022220002'), row(NEW, '남이름', 'nam@x.com', '01022220003'), row(NEW, '오같음', 'oh@x.com', '01033330001'), row(NEW, '외부인', 'out@x.com', '01044440001'));
tick(); ok(names() === '김기존,박통과,이기존' && held() === '최대기:대기,남이름:대기,오같음:대기,외부인:대기', '확인 안 된 신청은 명부에 없음');
const why = n => bag.indexHeld.find(h => h.name === n).why;
ok(/비어 있음/.test(why('최대기')) && /이름이 다른/.test(why('남이름')) && /같은 이름.*가입완료.*9999/.test(why('오같음')) && /기록이 없/.test(why('외부인')), '확인할 점');
ok(T.mails.length === 4 && T.mails.every(m => m.to === 'owner@x.com') && /admin#rec/.test(T.mails[0].htmlBody) && !JSON.stringify(T.mails).match(/out@x\.com|01044440001/), '관리자에게만 한 번씩'); tick(); ok(T.mails.length === 4, '다시 알리지 않음');
let r = login('외부인', '0001', 'out@x.com'); ok(!r.ok && r.held && !r.token && !r.data && /확인하고/.test(r.error), '기다리는 신청은 로그인 불가');
ok(/일치하지/.test(login('외부인', '0001', 'zz@x.com').error), '정보가 다르면 보통 안내'); ok(login('김기존', '0001', 'old@x.com').token, '기존 회원 로그인');
// 남의 번호로 낸 신청
I.push(row(NEW2, '김기존', 'evil@x.com', '01011110001')); tick();
ok(bag.indexPeople.find(p => p.name === '김기존')._email === 'old@x.com' && /이메일이 다릅니다/.test(bag.indexHeld.find(h => h._email === 'evil@x.com').why), '회원 번호에 다른 이메일: 원래 정보 유지'); ok(login('김기존', '0001', 'old@x.com').token && !login('김기존', '0001', 'evil@x.com').ok, '원래 이메일로만 로그인');
I.push(row(NEW2, '이기존', 'lee@x.com', '01011110002')); I[I.length - 1][4] = '새회사'; tick(); ok(bag.indexPeople.find(p => p.name === '이기존').org === '새회사', '본인 수정본은 바로 반영');
I.push(row(NEW2, '무동의', 'no@x.com', '01055550001', '')); tick(); ok(!/무동의/.test(names() + held()), '동의하지 않은 줄은 그대로 제외');
const copy = (n, p, src, scope, st) => { I.push([new c.Date(NEW), n, n + '@x.com', p, '', '', '', '', src, scope]); J.push(['', st, n, p]); };
copy('옮김공개', '01077770001', '가입 신청서', '전체 공개: 이름, 소속', '가입완료'); copy('옮김일부', '01077770002', '가입 신청서', '성·소속만 표시: 열람 권한 없음', '가입완료'); copy('소스없음', '01077770003', '', '전체 공개: 이름', '가입완료'); copy('옮김대기', '01077770004', '가입 신청서', '전체 공개: 이름', '신원확인중'); tick();
ok(/옮김공개/.test(names()) && login('옮김공개', '0001', '옮김공개@x.com').token, '가입 신청서에서 전체 공개를 고르면 열림'); ok(!/옮김일부|소스없음/.test(names() + held()), '전체 공개가 아니면 그대로 제외'); ok(!/옮김대기/.test(names()) && /옮김대기:대기/.test(held()), '가입완료 전이면 확인을 기다림');
// 승인 · 거절
const k = n => bag.indexHeld.find(h => h.name === n).k; ok(c.indexPost_({ op: 'gateSet', adminKey: 'bad', k: k('외부인'), on: true }).adminFail && c.indexPost_({ op: 'gateSet', k: k('외부인'), on: true }).adminFail, '관리자만 처리');
r = T.adm({ op: 'gateSet', k: k('오같음'), on: true }); ok(r.ok && /오같음/.test(names()) && T.built === 1 && login('오같음', '0001', 'oh@x.com').token, '승인하면 바로 로그인'); ok(!JSON.stringify(r).match(/out@x\.com|0104444/) && /\*\*\*@/.test(r.gate[0].em), '화면에는 이메일을 가려서');
r = T.adm({ op: 'gateSet', k: k('외부인') }); ok(r.ok && !/외부인/.test(names()) && /이용할 수 없/.test(login('외부인', '0001', 'out@x.com').error), '거절'); J.push(['', '가입완료', '외부인', '01044440001']); tick(); ok(!/외부인/.test(names()), '거절한 신청은 저절로 열리지 않음'); ok(T.adm({ op: 'gateSet', k: k('외부인'), on: true }).ok && /외부인/.test(names()), '거절을 승인으로');
ok(!T.adm({ op: 'gateSet', k: 'none', on: true }).ok, '없는 신청');
J[1][1] = '가입완료'; tick(); ok(/최대기/.test(names()) && /최대기:자동$/.test(log()), '가입완료로 바뀌면 저절로 열림');
// 시트를 못 읽을 때
I.push(row(NEW2, '새사람', 'new@x.com', '01066660001')); const n0 = names(), m0 = T.mails.length; down = true; tick(); ok(names() === n0 && T.mails.length === m0, '확인 자료를 못 읽으면 지난 명부 그대로'); down = false; tick(); ok(!/새사람/.test(names()) && T.mails.length === m0 + 1, '다음 차례에 확인');
done('Index 신청 확인');
