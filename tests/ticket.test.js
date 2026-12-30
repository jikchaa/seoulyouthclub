/* 유스미식회 참여 우선권(서버 계산). 가상 회원만 쓴다. 회원a~g, 번호 0101111000N. 오늘 = 2027-01-10 */
const { ok, done } = require('./lib'), { make, DAY } = require('./server');
const T = make([]), X = T.ctx, G = { events: [], applicants: [], guests: [] };
const ev = (id, date, host, o) => G.events.push(Object.assign({ id, date, host, name: id, type: '미식회', status: '' }, o));
const app = (e, who, at, status, o) => { const a = Object.assign({ event_id: e, key: e + who, name: '회원' + who, phone: '010-1111-000' + 'abcdefg'.indexOf(who), at, status, ticket: '' }, o); G.applicants.push(a); return a; };
T.P.forEach(p => { p.id = X.personId_(p._phone); }); const id = x => T.P['abcdefg'.indexOf(x)].id;
const ST = { ownerId: id('g'), report: 'abcdefg'.split('').map(x => ({ label: '회원' + x, st: 'ok', id: id(x) })), recs: { _owner: [{ d: '2027-01-02', t: '대표', k: '유스미식회' }] } };
const K = '유스미식회', rec = (x, ...L) => { ST.recs[id(x)] = L.map(([d, t, k]) => ({ d, t, k: k || K })); };
X.hostState_ = () => ST; X.tkRead_ = () => G;
const give = (...rows) => { T.tabs.host_tickets = [X.TK_HEADERS || ['h', 'd', 'n', 't', 'm']].concat(rows); };
const calc = () => { X.bigDel_('tk'); X.tkBuild_(); }, tk = x => { calc(); return X.myTk_(id(x)); }, s = t => t.list.map(y => y.s).join();
let r;
ok(X.tkMonths_('2026-08-31', 6) === '2027-02-28' && X.tkMonths_('2027-01-01', 6) === '2027-07-01' && X.tkMonths_('2026-12-31', 12) === '2027-12-31', '6개월: 말일과 해 넘김');
give(['회원a', '2027-01-01', 2, '', ''], ['없는 사람', '2027-01-01', 1, '', ''], ['회원b', new X.Date('2027-02-01T00:00:00Z'), 1, '덤', '']);
rec('a', ['2027-01-23', '라온'], ['2027-01-03', '해온'], ['2026-12-29', '옛 모임']); rec('b', ['2027-01-09', '여울']); rec('c', ['2027-01-10', '오늘']); rec('d', ['2027-01-05', '러닝', '소모임']); rec('g', ['2027-01-02', '대표', K]);
r = tk('a'); ok(r.n === 3 && s(r) === 'soon,ok,ok,ok', '시작 수량 2 + 1/3 모임 1장, 1/23은 발급 예정, 시작일 전 모임은 안 셈');
ok(r.list[3].i === '2027-01-04' && r.list[3].e === '2027-07-04' && r.list[1].e === '2027-07-01', '다음 날 발급, 발급일부터 6개월, 만료 가까운 순');
r = tk('b'); ok(r.n === 2 && r.list.some(t => t.t === '덤' && t.e === '2027-08-01'), '시트에 날짜 형식으로 적어도 읽고, 적자마자 보유');
r = tk('c'); ok(r.n === 0 && s(r) === 'soon' && tk('d').n === 0 && !tk('d').list.length, '당일은 아직, 소모임은 없음(호스트에게는 0장)');
ok(tk('g') === null && tk('e') === null && X.tkAdmin_().bad.join() === '없는 사람', '대표·호스트 아닌 회원은 없음, 연결 안 된 이름은 관리자에게');
// 신청 → 묶임 → 확정·되돌림·소멸
ev('미르', '2027-02-05', '회원b'); ev('누리', '2027-02-20', '회원c'); const A = app('미르', 'a', '2027-01-09 10:00', '대기 중'); app('미르', 'a', '2027-01-09 11:00', '대기 중', { key: 'dup' }); app('미르', 'f', '2027-01-09 10:00', '대기 중');
r = tk('a'); ok(r.n === 3 && r.hold === 1 && r.list.filter(t => t.s === 'hold')[0].e === '2027-07-01' && r.list.filter(t => t.s === 'hold')[0].ut === '미르', '신청하면 만료 가까운 1장만 묶임(두 번 신청해도 한 장)');
ok(T.tabs.ticket_uses.slice(1).filter(x => x[0]).map(x => x.slice(0, 3).join()).join('|') === '미르,미르a,사용 예정', '관리 페이지용 탭: 보유한 신청자만');
A.status = '안내 완료'; ok(tk('a').hold === 1, '안내 완료도 사용 예정'); A.status = '회비 납부 완료'; r = tk('a'); ok(r.n === 2 && !r.hold && /used/.test(s(r)), '회비 납부 완료면 차감');
G.applicants.splice(1, 1);
['거절', '불참 (환불)'].forEach(v => { A.status = v; r = tk('a'); ok(r.n === 3 && !r.hold, v + '이면 되돌아감'); });
A.status = '불참 (노쇼)'; r = tk('a'); ok(r.n === 2 && /lost/.test(s(r)), '노쇼면 소멸');
A.status = '대기 중'; A.ticket = '0'; ok(!tk('a').hold && T.tabs.ticket_uses[1][2] === '사용 안 함', '관리자가 끄면 쓰지 않음'); A.ticket = '';
G.events[0].status = '취소'; ok(tk('a').hold === 0 && tk('a').n === 3, '모임 취소면 되돌아감'); ok(!T.tabs.ticket_uses.slice(1).some(x => x[0]), '되돌아가면 탭도 비움'); G.events[0].status = '';
T.C.now += 30 * DAY; ok(tk('a').hold === 0, '날짜가 지나도록 확정되지 않으면 되돌아감'); T.C.now -= 30 * DAY;
// 발급 전에 한 신청에는 쓰지 않음, 번호 다름, 특별초대
app('누리', 'b', '2027-01-08 09:00', '회비 납부 완료', { ticket: '' }); r = tk('b'); ok(r.list.filter(t => t.s === 'used').length === 1 && r.list.filter(t => t.s === 'used')[0].t === '덤', '신청한 뒤 발급된 것은 저절로 쓰지 않음(보유분에서만)');
const B = app('미르', 'c', '2027-01-09', '대기 중', { phone: '010-9999-9999' }); G.events[0].host = '회원d'; rec('c', ['2027-01-03', '다온']); ok(!tk('c').hold, '번호가 다르면 이름만으로 쓰지 않음'); B.ticket = '1'; ok(tk('c').hold === 1, '관리자가 켜면 이름으로 연결');
app('미르', 'e', '2027-01-09', '대기 중', { ticket: '1' }); calc(); ok(T.tabs.ticket_uses.some(x => x[1] === '미르e' && x[2] === '보유 없음'), '없는 사람에게 켜면 보유 없음');
G.guests.push({ event_id: '누리', mid: 'g1', name: '회원d', type: '호스트 특별초대', phone: '', status: '면제', ticket: '1', at: String(Date.parse('2027-01-09T00:00:00Z')) }); give(['회원d', '2027-01-01', 1, '', '']); ok(tk('d').n === 0 && s(tk('d')) === 'used', '특별초대에서 켠 것도 차감');
// 자기 모임·취소된 모임·만료
rec('f', ['2027-01-04', '취소된 모임'], ['2027-01-06', '가온']); ev('취소', '2027-01-04', '회원f', { status: '취소' }); G.applicants = G.applicants.filter(a => a.name !== '회원f'); app('누리', 'f', '2027-01-09', '대기 중'); G.events[1].host = '회원f'; r = tk('f'); ok(r.list.length === 1 && !r.hold, '취소된 모임은 발급 없음, 자기 모임에는 쓰지 않음');
G.applicants.length = 0; T.C.now = Date.parse('2027-07-07T03:00:00Z'); ok(tk('f').n === 1, '만료일 당일까지 유효'); T.C.now += DAY; r = tk('f'); ok(r.n === 0 && s(r) === 'exp', '6개월이 지나면 만료');
// 화면으로 나가는 값
T.C.now = Date.parse('2027-01-10T03:00:00Z'); give(['회원a', '2027-01-01', 2, '', '']); A.status = '대기 중'; app('미르', 'a', '2027-01-09', '대기 중'); calc(); X.indexPayload_ = () => ({ members: [] });
r = JSON.stringify(X.myTk_(id('a'))); ok(!/010|회원b|회원c|@/.test(r), '내 우선권에 다른 회원 정보 없음');
ok(T.call(id('b'), { op: 'hostPage', id: id('a') }).tk === undefined, '공개 프로필에는 싣지 않음');
r = X.indexPost_({ op: 'hostView', adminKey: 'pw', id: id('a') }); ok(r.ok && r.tk.hold === 1 && !X.indexPost_({ op: 'hostView', adminKey: 'x', id: id('a') }).ok, '관리자 미리보기');
// 시트를 못 읽으면 지난 계산을 그대로 두고 관리자에게 알림
X.tkRead_ = () => { throw new Error('권한 없음'); }; T.C.now += 20 * 60e3; X.tkTick_(); ok(X.myTk_(id('a')).hold === 1 && X.tkAdmin_().err === '권한 없음', '읽기 실패: 지난 계산 유지');
X.bigDel_('tk'); ok(X.myTk_(id('a')) === null, '한 번도 계산 못 했으면 화면에서 뺌'); X.tkRead_ = () => G; X.tkTick_(); ok(X.tkAdmin_().err === '', '회복');
done('참여 우선권(서버)');
