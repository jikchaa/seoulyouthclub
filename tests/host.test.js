/* 호스트 프로필(본인이 켜야 공개) · 모임 다음 날 메일(서버). 가상 회원만 쓴다. */
const { ok, done } = require('./lib'), { make, DAY } = require('./server');
const EV = [{ id: 'n1', title: '와인', date: '2027-01-20', host: '회원a', status: 'open' }, { id: 'n2', title: '러닝', date: '2027-01-22', host: '회원b', status: 'open' }, { id: 'old', title: '지난', date: '2027-01-02', host: '회원a' }];
const T = make(EV), X = T.ctx; let r;
X.hostState_ = () => ({ report: [{ label: '회원a', st: 'ok', id: 'a' }], recs: { a: [{ d: '2027-01-20', t: '와인' }, { d: '2027-01-09', t: '=노포', n: 7, ind: ['금융'] }, { d: '2026-05-02', t: '북클럽', n: 5 }], b: [{ d: '2027-01-09', t: '브런치' }], _owner: [{ d: '2027-01-09', t: '대표' }] } });
ok(T.call('', { op: 'hostPage', id: 'a' }).expired, '로그인해야 봄');
ok(!T.call('c', { op: 'hostPage', id: 'a' }).ok && T.call('a', { op: 'hostPage', id: 'a' }).own, '켜기 전에는 본인만');
ok(!Object.keys(T.call('c', { op: 'home' }).hosts).length, '켜기 전에는 Events에 안 나옴');
ok(!T.call('c', { op: 'hostSave', line: '소개입니다', on: true }).ok, 'HOST 기록 없으면 못 만듦');
ok(!T.call('a', { op: 'hostSave', line: '', on: true }).ok, '공개하려면 소개 필요'); ok(!T.call('a', { op: 'hostSave', line: '소개입니다', url: 'javascript:alert(1)', on: true }).ok && !T.call('a', { op: 'hostSave', line: '소개입니다', url: 'https://x.com/"onclick', on: true }).ok, '위험한 링크 거절');
r = T.call('a', { op: 'hostSave', line: '와인 수입을 합니다', url: 'example.com/a', on: true }); ok(r.ok && r.hprof.on && r.hprof.url === 'https://example.com/a', '저장, https 붙임');
r = T.call('c', { op: 'hostPage', id: 'a' }); ok(r.ok && !r.own && r.n === 2 && r.list.length === 3 && !/"n":7|금융|@x\.com|010111/.test(JSON.stringify(r)), '공개 프로필에 참석 인원·이메일·번호 없음');
r = T.call('c', { op: 'home' }).hosts; ok(r.n1 && r.n1.id === 'a' && r.n1.n === 2 && r.n1.line === '와인 수입을 합니다' && !r.n2 && !r.old, '켠 호스트만, 예정된 모임에만');
r = T.call('a', { op: 'hostSave', line: '와인 수입을 합니다', on: false }); ok(!r.hprof.on && T.tabs.host_profiles.length === 2 && !T.call('c', { op: 'hostPage', id: 'a' }).ok, '끄면 바로 닫힘, 줄은 하나'); ok(!T.C.lock, '잠금 풀림');
T.mails.length = 0; ok(X.hostTick_() === 2 && T.mails.map(m => m.to).sort().join() === 'a@x.com,b@x.com' && /host\?f=m#img-2027-01-09/.test(T.mails[0].htmlBody), '어제 연 호스트에게만 메일');
ok(X.hostTick_() === 0 && T.mails.length === 2, '하루 한 번'); T.C.now += DAY; ok(X.hostTick_() === 0, '다음 날은 대상 없음');
const E0 = make(EV, Date.parse('2026-12-30T03:00:00Z')); E0.ctx.hostState_ = () => ({ recs: { a: [{ d: '2026-12-29', t: 'x' }] } }); ok(E0.ctx.hostTick_() === 0 && !E0.mails.length, '시작일 전 모임에는 안 보냄');
// 업종 줄: 확인된 참석자 5명·업종 3개부터
const hs = { recs: { a: [{ d: '2027-01-09', t: '행사' }] } }, rec = n => { const o = {}; 'bcdefg'.slice(0, n).split('').forEach(x => { o[x] = [{ d: '2027-01-09', t: '행사', k: '네트워킹' }]; }); return { recs: o }; };
T.P.forEach((p, i) => { p.ind = ['금융', '금융', '의료', '콘텐츠', '금융', '기타', '의료'][i]; });
X.attRecords_ = () => rec(4); X.hostAttend_(hs, [{ d: '2027-01-09' }]); ok(!hs.recs.a[0].ind && hs.recs.a[0].n === 4, '4명이면 업종 없음');
X.attRecords_ = () => rec(6); X.hostAttend_(hs, [{ d: '2027-01-09' }]); ok(hs.recs.a[0].ind && hs.recs.a[0].ind.length === 3 && !hs.recs.a[0].ind.includes('기타'), '6명·3개 업종이면 표시');
done('호스트(서버)');
