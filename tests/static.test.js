/* 사이트 파일 검사: 문법, 자산 버전(?v=) 통일, 없는 파일 참조, 개인 이메일·비밀값 노출. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { ROOT, ok, done, read } = require('./lib');
const html = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'));

// 1) 서버·자산 스크립트 문법
['apps-script/Code.gs', 'apps-script/mail-relay/Code.gs'].concat(fs.readdirSync(path.join(ROOT, 'assets')).filter(f => f.endsWith('.js')).map(f => 'assets/' + f))
  .forEach(f => { try { new vm.Script(read(f), { filename: f }); ok(true); } catch (e) { ok(false, '문법 오류 ' + f + ': ' + e.message); } });
// 페이지 안 <script> 문법(외부 src 제외)
html.forEach(f => {
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g; let m, i = 0;
  while ((m = re.exec(read(f)))) { i++; try { new vm.Script(m[1], { filename: f + '#' + i }); ok(true); } catch (e) { ok(false, '문법 오류 ' + f + ' 스크립트 ' + i + ': ' + e.message); } }
});

// 2) 자산 버전이 모든 페이지에서 같은 값인지, 참조한 자산이 실제로 있는지
const vers = new Set();
html.forEach(f => {
  const s = read(f), re = /(?:src|href)="(assets\/[^"?]+)(\?v=([^"]+))?"/g; let m;
  while ((m = re.exec(s))) {
    ok(fs.existsSync(path.join(ROOT, m[1])), f + ': 없는 파일 ' + m[1]);
    if (/\.(js|css)$/.test(m[1]) && !m[1].startsWith("assets/pretendard/")) { ok(!!m[3], f + ': ?v= 없음 ' + m[1]); if (m[3]) vers.add(m[3]); }
  }
});
ok(vers.size === 1, '자산 버전이 섞여 있음: ' + [...vers].join(', '));

// 3) 공개 저장소에 개인 이메일·비밀값이 없는지(이미지·PDF 제외)
const ALLOW = /^(seoulyouthclub@gmail\.com|name@example\.com|[a-z0-9]+@[xy]\.com|noreply@anthropic\.com)$/i;
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === '.git' || e.name === 'node_modules' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
walk(ROOT).filter(f => /\.(html|js|gs|css|json|md|yml|txt)$/.test(f)).forEach(f => {
  const s = fs.readFileSync(f, 'utf8'), rel = path.relative(ROOT, f);
  (s.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/g) || []).forEach(e => ok(ALLOW.test(e), rel + ': 이메일 주소 ' + e));
  ok(!/\b(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,})/.test(s), rel + ': 비밀값으로 보이는 문자열');
});

// 4) 서버 규칙: 관리자 비밀번호는 스크립트 속성에서만 읽는다
ok(/INDEX_ADMIN_KEY/.test(read('apps-script/Code.gs')) && !/INDEX_ADMIN_KEY\s*=\s*['"]/.test(read('apps-script/Code.gs')), '관리자 비밀번호가 코드에 박혀 있음');
// 5) 2026-12-23 점검 반영: 관리자 링크는 관리자에게만, Host도 켜기·끄기 대상, 기간 지난 공지는 내려감
const shell = read('assets/shell.js');
ok(/\(admin \? '<a href="admin">/.test(shell), 'shell.js: 하단 관리자 링크가 회원에게도 보임');
ok(/SITE_PAGES = \[[^\]]*'host'/.test(read('apps-script/Code.gs')), 'Code.gs: SITE_PAGES에 host 없음');
ok(/\["host", "Host"/.test(read('assets/site.js')) && /\["host", "Host", "host"\]/.test(read('assets/admin-hub.js')), '켜기·끄기 목록에 Host 없음');
ok(/n\.until && n\.until < today/.test(read('index.html')), 'index.html: 공개 종료일 지난 공지를 거르지 않음');
const ev = JSON.parse(read('data/events.json'));
(ev.notices || []).forEach(n => ok(!n.until || /^\d{4}-\d{2}-\d{2}$/.test(n.until), 'events.json: 공지 until 형식 ' + n.id));
done('사이트 파일');
