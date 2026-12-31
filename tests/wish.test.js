/* 신년 인사(서버): 로그인 없이 쓰기, 확인 뒤 게시, 알림 메일, 서명 링크, 회원 로그인. 가상 데이터만 쓴다. */
const { ok, done } = require('./lib'), { make, H, DAY } = require('./server');
const T = make([], 0, {}); let r; const call = b => T.ctx.indexPost_(b), rows = () => (T.tabs.newyear_wishes || []).slice(1);
const A = { op: 'wishAdd', n: '김가상', o: '한빛랩스', j: '프로덕트 매니저', t: '새해 복 많이 받으세요' };
// 1) 쓰기
ok(!call({ ...A, n: '김' }).ok && !call({ ...A, t: ' ' }).ok, '이름·메시지 필수'); ok(call({ ...A, web: 'spam' }).ok && !rows().length, '자동 등록 걸러냄');
r = call(A); ok(r.ok && rows().length === 1 && rows()[0][6] === '대기', '로그인 없이 저장'); ok(Object.keys(r).join() === 'ok', '응답에 상태를 싣지 않음');
call(A); ok(rows().length === 1, '두 번 눌러도 한 건'); ok(!call({ op: 'wishList' }).wishes.length, '확인 전에는 안 보임');
call({ ...A, n: '=HYPERLINK("x")', o: '', j: '', t: '가'.repeat(400) + '\n\n\n\n끝' }); ok(rows()[1][5].length === 300 && rows()[1][2].length <= 20, '길이 제한');
// 2) 알림 메일: 1시간에 한 번까지, 같은 글은 한 번만
T.ctx.wishTick_(); ok(T.admin.length === 1 && T.admin[0].to === 'owner@x.com' && /새 글 2건/.test(T.admin[0].subject), '새 글 메일 한 통에 모음'); const M = T.admin[0];
ok(/한빛랩스 · 프로덕트 매니저/.test(M.body) && /새해 복 많이/.test(M.body) && !T.mails.length, '메일에 내용, 회원 발송기는 쓰지 않음');
T.ctx.wishTick_(); ok(T.admin.length === 1, '같은 글로 또 보내지 않음'); call({ ...A, n: '이가상' }); T.C.now += H / 2; T.ctx.wishTick_(); ok(T.admin.length === 1, '1시간 안에는 모음');
T.C.now += H / 2; T.ctx.wishTick_(); ok(T.admin.length === 2 && /새 글 1건: 이가상/.test(T.admin[1].subject) && /확인 전인 글 2건/.test(T.admin[1].body), '1시간 뒤 새 글만');
// 3) 서명 링크로 승인·거절·내리기
const q = new URLSearchParams(M.body.match(/respond\?(\S+)/)[1]), L = { y: q.get('y'), s: q.get('s') };
ok(call({ op: 'wishRev' }).adminFail && !call({ op: 'wishRev', y: L.y, s: 'x' }).ok && !call({ op: 'wishRev', y: String(Number(L.y) + 1e9), s: L.s }).ok && !call({ op: 'wishSet', id: rows()[0][0], act: 'ok' }).ok, '서명·비밀번호 없이는 못 봄');
r = call({ op: 'wishRev', ...L }); ok(r.ok && r.rev.wait.length === 3 && !r.rev.on.length, '메일 링크로 확인할 글 보기');
const id = rows()[0][0], id2 = rows()[1][0]; r = call({ op: 'wishSet', id, act: 'ok', ...L }); ok(r.rev.on.length === 1 && r.rev.wait.length === 2, '승인'); call({ op: 'wishSet', id: id2, act: 'no', ...L });
r = call({ op: 'wishList' }).wishes; ok(r.length === 1 && r[0].n === '김가상' && r[0].o === '한빛랩스' && r[0].j === '프로덕트 매니저', '승인한 글만 바로 보임');
ok(!/대기|내림|게시|알림/.test(JSON.stringify(call({ op: 'wishList' }))), '공개 목록에 처리 상태 없음');
r = T.adm({ op: 'wishSet', id, act: 'no' }); ok(r.ok && r.rev.off.length === 2 && !call({ op: 'wishList' }).wishes.length, '관리자 페이지에서 내리기'); T.adm({ op: 'wishSet', id, act: 'ok' }); ok(call({ op: 'wishList' }).wishes.length === 1, '다시 게시');
rows()[0][5] = '시트에서 고친 글'; T.ctx.wishTick_(); ok(call({ op: 'wishList' }).wishes[0].t === '시트에서 고친 글', '시트에서 고치면 반영');
T.C.now += 8 * DAY; ok(!call({ op: 'wishRev', ...L }).ok, '링크는 7일');
// 4) Index 회원: 내 정보 채우기, 이름은 회원 이름으로, 회원ID는 관리자만
r = T.call('b', { op: 'wishList' }); ok(r.me.n === '회원b' && r.me.o === '한빛' && !/@|0101111/.test(JSON.stringify(r.me)) && !call({ op: 'wishList' }).me && !call({ op: 'wishList', token: 'a.b.c' }).me, '로그인한 회원만 내 정보, 연락처 없음');
T.call('b', { ...A, n: '다른이름', t: '회원 인사' }); let z = rows()[rows().length - 1]; ok(z[2] === '회원b' && z[7] === 'b' && z[3] === '한빛랩스', '회원 이름으로 저장, 소속은 고친 값'); r = T.adm({ op: 'wishSet', id: z[0], act: 'ok' }); ok(r.rev.on.some(x => x.m) && r.rev.wait.every(x => !x.m), '관리자 화면에 회원 표시'); ok(!/"m":|uid/.test(JSON.stringify(call({ op: 'wishList' }).wishes)), '공개 목록에 회원 여부 없음'); ok(!call({ op: 'wishLike', id: z[0], on: true }).ok, '추천 기능 없음');
// 5) 몰림 제한 · 페이지 끄기
let n = 0; for (let i = 0; i < 60; i++) if (call({ ...A, t: '글 ' + i }).ok) n++; ok(n < 45, '10분에 받는 수 제한 ' + n);
T.adm({ op: 'siteSave', pages: { newyear: false } }); ok(!call({ ...A, t: '끈 뒤' }).ok && /받지 않습니다/.test(call({ ...A, t: '끈 뒤' }).error), '페이지를 끄면 글도 받지 않음');
ok(/TK_OUT, WISH_SHEET\]/.test(require('./lib').read('apps-script/Code.gs')), '가입 신청 응답 탭과 섞이지 않음');
done('신년 인사(서버)');
