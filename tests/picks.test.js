/* 모임 아이디어 · 추천 장소 · 카톡 이름 확인(서버). 가상 회원만 쓴다. */
const { ok, done } = require('./lib'), { make, DAY } = require('./server');
const PP = [['a', '김지훈', '', '4402'], ['b', '하지훈', '', '9031'], ['c', '박서연', 'Leo/강남', '1187'], ['d', '남궁민', '', '7777'], ['e', 'Amy Kim', '', '2750']]
  .map(x => ({ id: x[0], name: x[1], nick: x[2], org: '한빛', _email: x[0] + '@x.com', _phone: '0100000' + x[3], at: '2027-01-01' }));
const EV = [{ id: 'm1', title: '와인 모임', date: '2027-01-05', status: 'closed' }, { id: 'm2', title: '유스미식회: 가상', date: '2027-01-08', status: 'closed' }, { id: 'up', title: '예정', date: '2027-02-08', status: 'open' }];
const T = make(EV, 0, { people: PP, board: true }); let r;
// 1) 아이디어: 올리기 · 누르기 · 취소 · 이름 비공개 · 만료
ok(T.call('', { op: 'pickAdd', kind: 'IDEA', title: '노포 투어' }).expired, '로그인 없이 못 올림');
r = T.call('a', { op: 'pickAdd', kind: 'IDEA', title: '=을지로 노포 투어', when: '평일 저녁' }); ok(r.ok && r.picks.ideas[0].n === 1 && r.picks.ideas[0].own && r.picks.ideas[0].w === '평일 저녁', '올리면 1명부터');
ok(!T.call('b', { op: 'pickAdd', kind: 'IDEA', title: '=을지로 노포투어' }).ok, '같은 아이디어 두 번 안 됨');
const id = r.picks.ideas[0].id;
ok(!T.call('a', { op: 'pickVote', id, on: true }).ok, '내 것에는 안 눌림');
r = T.call('b', { op: 'pickVote', id, on: true }); T.call('b', { op: 'pickVote', id, on: true }); r = T.call('c', { op: 'pickVote', id, on: true }); ok(r.picks.ideas[0].n === 3 && r.picks.ideas[0].my, '두 번 눌러도 한 번으로 셈');
ok(!/지훈|서연/.test(JSON.stringify(r.picks)), '회원에게는 숫자만, 이름 없음'); ok(T.mails.length === 1, '누를 때마다 메일이 가지 않음(올릴 때만)');
r = T.call('b', { op: 'pickVote', id, on: false }); ok(r.picks.ideas[0].n === 2 && !r.picks.ideas[0].my, '취소');
ok(!T.call('b', { op: 'pickDel', id }).ok && !T.ctx.indexPost_({ op: 'pickDel', id, adminKey: 'x' }).ok, '남의 것 삭제 불가');
ok(T.ctx.boardFor_('a', false).length === 0 && T.ctx.boardFor_('', true).length === 0 && !T.ctx.news_('b').posts.length, 'Board·새 글 목록에는 안 나옴');
ok(!T.call('b', { op: 'reply', postId: id, body: '안녕하세요' }).ok, 'Board 답글로 우회 불가');
T.call('b', { op: 'post', kind: 'IDEA', title: '우회 글쓰기' }); ok(T.tabs.board_posts[2][4] === 'ASK', 'Board 글쓰기로 우회 불가');
r = T.adm({ op: 'letterAdmin' }); ok(r.picks[0].who.join() === '김지훈,박서연', '관리자에게는 이름');
// 2) 추천 장소
ok(!T.call('c', { op: 'pickAdd', kind: 'PLACE', title: '가상식당' }).ok, '동네 필수');
r = T.call('c', { op: 'pickAdd', kind: 'PLACE', title: '가상식당', area: '성수', cat: '와인·바', why: '조용합니다' }); ok(r.picks.places[0].a === '성수' && r.picks.places[0].k === '와인·바' && r.picks.places[0].by === '박서연', '장소 추천');
T.C.now += 130 * DAY; T.ctx.boardBuild_(); r = T.call('c', { op: 'home' }); ok(r.picks.ideas.length === 0 && r.picks.places.length === 1, '아이디어는 60일 뒤 내려가고 장소는 남음');
ok(T.call('c', { op: 'pickDel', id: r.picks.places[0].id }).picks.places.length === 0, '본인 삭제'); T.C.now -= 130 * DAY;
// 3) 카톡 이름 확인
T.tabs.kakao = [['날짜', '이벤트 ID', '모임명', '적힌 이름', '출처', '회원', '확인 상태', '사람ID', '형태']];
Object.assign(T.ctx, { attDb_: () => ({ getSheetByName: n => n === 'kakao_attendance' ? T.sheet('kakao') : null }), siteAttendance_() {}, buildIndexPayload_: () => T.ctx.bigPut_('attPool', T.ctx.attPool_(PP, [{ id: 'g', _name: '이서연', _tail: '3333', org: '' }])) });
ok(T.call('a', { op: 'attAdd', eventId: 'm1', names: ['지훈'] }).adminFail, '명단은 관리자만');
r = T.adm({ op: 'attAdd', eventId: 'm1', names: ['지훈', '서연(+1)', 'Leo', '민', 'amy', '모르는분', '지훈'] }); ok(r.ok && r.names.rows.length === 5, '명단 넣기(중복·한 글자 제외) ' + r.names.rows.length);
const row = n => r.names.rows.find(x => x.n === n), key = x => ({ row: x.row, n: x.n, eid: x.eid });
ok(row('지훈').c.map(x => x.id).join() === 'a,b' && /김지훈\(4402\) · 한빛/.test(row('지훈').c[0].l), '같은 이름은 후보 두 명과 뒷자리');
ok(row('서연(+1)').c.map(x => x.id).join() === 'c,g' && row('Leo').c[0].id === 'c' && row('amy').c[0].id === 'e' && !row('모르는분').c.length, '성 뺀 이름·카톡 닉네임·영문 이름, Index 회원 먼저');
ok(T.ctx.attGiven_('남궁민') === '민' && T.ctx.attGiven_('선우정아') === '정아' && T.ctx.attGiven_('김솔') === '솔', '두 글자 성');
let A = T.ctx.attAsk_('a'); ok(A.length === 1 && A[0].t === '와인 모임' && !/4402|하지훈/.test(JSON.stringify(A)), '본인에게만 묻고 다른 회원 정보 없음'); ok(!T.ctx.attAsk_('d').length, '이름이 안 맞으면 묻지 않음');
ok(!T.call('d', Object.assign({ op: 'attMine', yes: true }, key(row('지훈')))).ok, '이름이 다르면 본인 확인 불가');
let m = T.call('a', Object.assign({ op: 'attMine', yes: true }, key(row('지훈')))); ok(m.ok && m.att.list.length === 1 && m.att.list[0].s === 'self' && !m.att.ask.length, '본인 확인 → 기록에 바로 보임');
m = T.call('b', Object.assign({ op: 'attMine', yes: true }, key(row('지훈')))); ok(/관리자가 확인/.test(m.note) && !m.att.list.length && T.tabs.kakao[1][6] === '겹침' && T.ctx.myAtt_('a').list.length === 0, '두 명이 자기라고 하면 겹침, 둘 다 기록에서 빠짐');
r = T.adm({ op: 'attNames' }); ok(row('지훈').c.every(x => x.w === 'self'), '겹침은 답한 두 사람이 후보');
r = T.adm(Object.assign({ op: 'attSet', id: 'b' }, key(row('지훈')))); ok(T.ctx.myAtt_('b').list[0].s === 'kakao' && !T.ctx.myAtt_('a').list.length && r.names.done === 1, '관리자 확정');
ok(/이미 확인/.test(T.call('a', Object.assign({ op: 'attMine', yes: true, row: 2, n: '지훈', eid: 'm1' }))  .error), '확정 뒤에는 못 바꿈');
m = T.call('e', Object.assign({ op: 'attMine', yes: false }, key(row('amy')))); ok(!m.att.ask.length && !m.att.list.length, '안 갔다고 하면 다시 묻지 않음'); r = T.adm({ op: 'attNames' }); ok(!row('amy').c.length, '아니라고 한 사람은 후보에서 빠짐');
r = T.adm({ op: 'attAdd', eventId: 'm2', names: ['지훈', '서연'] }); ok(r.names.rows.find(x => x.n === '지훈').c[0].id === 'b' && r.names.rows.find(x => x.n === '지훈').c[0].w === 'known', '전에 확인한 이름이 맨 앞 후보');
const s2 = r.names.rows.find(x => x.eid === 'm2' && x.n === '서연'); T.call('c', Object.assign({ op: 'attMine', yes: true }, key(s2))); ok(T.ctx.attStats_().per.c.n12['유스미식회'] === 0, '본인 확인만으로는 CORE에 안 셈');
r = T.adm({ op: 'attSelfAll' }); ok(T.ctx.attStats_().per.c.n12['유스미식회'] === 1 && /박서연\(1187\)/.test(T.tabs.kakao.find(x => x[1] === 'm2' && x[3] === '서연')[5]), '본인 확인 모두 확정');
r = T.adm(Object.assign({ op: 'attSet', id: 'none' }, key(r.names.rows.find(x => x.n === '모르는분')))); ok(!r.names.rows.some(x => x.n === '모르는분'), '회원 아님');
ok(!T.adm({ op: 'attSet', id: 'a', row: 3, n: '다른이름', eid: 'm1' }).ok, '줄이 밀렸으면 바꾸지 않음'); ok(!T.C.lock, '잠금 풀림');
// 4) Host 제안: 첫 모임도 보낼 수 있고, 참고한 아이디어가 메일에 들어간다
T.ctx.hostState_ = () => ({ recs: { b: [{ d: '2026-01-01', t: 'x' }] } }); const I2 = T.call('c', { op: 'pickAdd', kind: 'IDEA', title: '한강 피크닉', when: '주말 낮' }).picks.ideas.find(x => x.t === '한강 피크닉').id; T.mails.length = 0;
ok(T.call('a', { op: 'propose', title: '한강 피크닉', idea: I2 }).ok && /첫 제안/.test(JSON.stringify(T.mails)) && /열리면 갈게요 1명/.test(JSON.stringify(T.mails)), '첫 모임 제안 메일 ' + T.mails.length);
done('아이디어·장소·이름 확인(서버)');
