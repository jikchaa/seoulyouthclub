/* 테스트 공용: 저장소 경로, 단순 검사기, Code.gs를 node에서 여는 도구. 외부 패키지 없이 돈다. */
const vm = require('vm'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) pass++; else { fail++; console.log('  FAIL', msg); } }
function done(name) { console.log((fail ? '✗ ' : '✓ ') + name + ': ' + pass + ' 통과' + (fail ? ', ' + fail + ' 실패' : '')); process.exitCode = fail ? 1 : 0; }
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
/* Apps Script 파일을 가짜 서비스와 함께 읽는다. stubs가 전역(MailApp 등)을 대신한다. */
function gas(rel, stubs) {
  const ctx = Object.assign({ console, Date, Math, JSON, String, Number, Array, Object, RegExp, encodeURIComponent, decodeURIComponent, isNaN }, stubs || {});
  vm.createContext(ctx); vm.runInContext(read(rel), ctx); return ctx;
}
module.exports = { ROOT, ok, done, read, gas };
