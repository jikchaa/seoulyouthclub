/* ================================================================== *
 * SEOUL YOUTH CLUB 메일 발송기 (mail relay)
 *
 * 이 파일은 seoulyouthclub@gmail.com 계정의 별도 Apps Script 프로젝트에 붙여 넣는다.
 * 메인 서버(apps-script/Code.gs)는 회원에게 가는 메일을 이 발송기로 보내고,
 * 발송기는 클럽 계정으로 메일을 보낸다. 그래서 보낸 사람이 seoulyouthclub@gmail.com 이 된다.
 *
 * 비밀값은 코드에 없다. 스크립트 속성 RELAY_KEY 에만 둔다(makeKey 를 한 번 실행하면 만들어진다).
 * 설치 순서: apps-script/DEPLOY.md 의 'D. 메일 발송기'.
 * ================================================================== */

function doPost(e) {
  var out = function (o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); };
  var b;
  try { b = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return out({ ok: false, error: 'bad json' }); }
  var key = PropertiesService.getScriptProperties().getProperty('RELAY_KEY');
  if (!key || String(b.key || '') !== key) return out({ ok: false, error: 'unauthorized' });
  var to = String(b.to || '').trim();
  if (!/^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(to)) return out({ ok: false, error: 'bad to' });
  var msg = { to: to, subject: String(b.subject || '').slice(0, 250), body: String(b.body || ''), name: String(b.name || 'SEOUL YOUTH CLUB').slice(0, 60) };
  if (b.htmlBody) msg.htmlBody = String(b.htmlBody);
  if (b.replyTo) msg.replyTo = String(b.replyTo);
  if (b.cc && /^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(String(b.cc))) msg.cc = String(b.cc);
  try {
    MailApp.sendEmail(msg);
    return out({ ok: true, left: MailApp.getRemainingDailyQuota() });
  } catch (err) {
    return out({ ok: false, error: String(err && err.message || err) });
  }
}

/* 처음 한 번 실행: 발송 키를 만들어 저장하고 로그에 보여 준다. 그 값을 메인 서버 스크립트 속성 MAIL_RELAY_KEY 에 넣는다. */
function makeKey() {
  var p = PropertiesService.getScriptProperties();
  var k = p.getProperty('RELAY_KEY');
  if (!k) { k = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''); p.setProperty('RELAY_KEY', k); }
  Logger.log('RELAY_KEY = ' + k);
}

/* 권한 확인용: 클럽 계정 자신에게 시험 메일을 보낸다. */
function testSelf() {
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), '[YCLB] 메일 발송기 시험', '이 메일이 seoulyouthclub@gmail.com 에서 왔다면 발송기 설정이 끝난 것입니다.');
}
