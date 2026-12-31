/* 전체 테스트: node tests/run.js        (서버·사이트 파일, 1초 안쪽, 패키지 필요 없음)
 *            node tests/run.js --ui   (+ 화면 테스트, playwright 필요)
 * GitHub Actions가 push마다 돌리고, Code.gs 배포는 이게 통과해야 진행된다. */
const { spawnSync } = require('child_process'), path = require('path');
const files = ['static.test.js', 'request.test.js', 'mail.test.js', 'mailtpl.test.js', 'wait.test.js', 'picks.test.js', 'host.test.js', 'ticket.test.js', 'gate.test.js'].concat(process.argv.includes('--ui') ? ['ui.test.js'] : []);
let bad = 0;
files.forEach(f => { const r = spawnSync(process.execPath, [path.join(__dirname, f)], { stdio: 'inherit' }); if (r.status !== 0) bad++; });
console.log(bad ? '\n실패한 묶음 ' + bad + '개' : '\n모두 통과');
process.exit(bad ? 1 : 0);
