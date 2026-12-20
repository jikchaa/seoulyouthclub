/* 메일 양식(시안 1): 모든 회원·관리자 안내 메일이 같은 양식을 쓰는지, 글 이스케이프, 텍스트 본문. */
const { ok, done, read, gas } = require('./lib');
const src = read('apps-script/Code.gs');
const sent = [];
const ctx = gas('apps-script/Code.gs', { PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) }, MailApp: { sendEmail: m => sent.push(m) },
  Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@x.com' }) } });
ctx.card_({ to: 'a@x.com', subject: 'S', tag: 'BOARD', title: '제목 <b>', text: '첫 줄\n둘째 줄', rows: [['남긴 사람', '이서연\n누리컨설팅']], btns: [['보기', 'https://e.x/a?b=1&c=2', true], ['거절', 'https://e.x/d', false]], foot: '바닥' });
const m = sent[0], h = m.htmlBody;
ok(m.to === 'a@x.com' && m.replyTo === 'seoulyouthclub@gmail.com' && m.name === 'SEOUL YOUTH CLUB', '받는 사람·답장·보낸 이름');
ok(h.includes('#f4f3ef') && h.includes('height:2px;background:#111111') && h.includes('SEOUL YOUTH CLUB') && h.includes('background:#f6f6f4'), '시안 1: 연한 바탕·검은 선·회색 정보 상자');
ok(h.includes('>BOARD<') && h.includes('제목 &lt;b&gt;') && !h.includes('<b>'), '태그·제목 이스케이프');
ok(h.includes('이서연<br>누리컨설팅') && h.includes('첫 줄<br>둘째 줄'), '줄바꿈 유지');
ok(h.includes('href="https://e.x/a?b=1&amp;c=2"') && h.includes('background:#C62A2D') && h.includes('border:1px solid #d0d0d0'), '주 버튼·보조 버튼');
ok(h.includes('Pretendard') && h.includes('Apple SD Gothic Neo') && h.includes('Malgun Gothic'), '깔끔한 기본 글꼴 순서');
ok(/남긴 사람: 이서연\n    누리컨설팅/.test(m.body) && m.body.includes('보기: https://e.x/a?b=1&c=2') && m.body.trim().endsWith('— SEOUL YOUTH CLUB'), '텍스트 본문');
ctx.card_({ to: 'b@x.com', cc: 'c@x.com', replyTo: 'd@x.com', subject: 'S', title: 'T' });
ok(sent[1].cc === 'c@x.com' && sent[1].replyTo === 'd@x.com', '참조·답장 주소 지정');
ok(ctx.whoLines_({ name: 'A', org: '', title: 'B' }) === 'A\nB' && ctx.whoLines_(null) === '', '이름/소속/직함 줄');
// 회원·관리자 안내 메일은 모두 양식(card_ 또는 reqMail_)으로. 일반 글 메일(mail_({ ... body:)이 남아 있으면 안 된다(발송기 시험 메일 제외).
const bare = src.split('\n').filter(l => /\bmail_\(\{/.test(l) && !/발송기 연결 시험/.test(l));
ok(bare.length === 0, '양식 없이 보내는 mail_ 호출: ' + bare.map(l => l.trim().slice(0, 60)).join(' | '));
done('메일 양식');
