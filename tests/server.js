/* 서버(Code.gs)를 가짜 시트 위에서 돌리는 공용 도구. 가상 회원만 쓴다. */
const vm = require('vm'), crypto = require('crypto'); const { read } = require('./lib');
const src = read('apps-script/Code.gs'), H = 36e5, DAY = 24 * H;
const kst = ms => new Date(ms + 9 * H).toISOString();
function make(events, now0, o = {}) {
  const C = { now: now0 || Date.parse('2027-01-10T03:00:00Z') };   // 한국시간 낮 12시
  class D extends Date { constructor(...a) { if (a.length) super(...a); else super(C.now); } static now() { return C.now; } }
  const tabs = {}, cache = {}, props = { MEMBERS_SHEET_ID: 'm', INDEX_ADMIN_KEY: 'pw', INDEX_SECRET: 's' }, mails = [], admin = [];
  const sheet = n => { const t = tabs[n] = tabs[n] || []; return {
    getLastRow: () => t.length, appendRow: r => t.push(r.map(v => typeof v === 'string' && v[0] === "'" ? v.slice(1) : v)), deleteRows: (a, k) => t.splice(a - 1, k),
    getRange: (r, c, nr, nc) => ({ getValues: () => t.slice(r - 1, r - 1 + nr).map(x => x.slice(c - 1, c - 1 + nc)), getDisplayValues: () => t.slice(r - 1, r - 1 + nr).map(x => Array.from({ length: nc }, (_, i) => String(x[c - 1 + i] == null ? '' : x[c - 1 + i]))), setValues: v => v.forEach((x, i) => x.forEach((y, j) => { (t[r - 1 + i] = t[r - 1 + i] || [])[c - 1 + j] = typeof y === 'string' && y[0] === "'" ? y.slice(1) : y; })), setValue: v => { t[r - 1][c - 1] = v; } }) }; };
  const ctx = { console, Date: D, Math, JSON, String, Number, Array, Object, RegExp, encodeURIComponent, isNaN,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] == null ? null : cache[k], put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; }, getAll: ks => { const o = {}; ks.forEach(k => { if (cache[k] != null) o[k] = cache[k]; }); return o; }, putAll: o => Object.assign(cache, o) }) },
    LockService: { getScriptLock: () => ({ waitLock() { if (C.lock) throw new Error('잠금 겹침'); C.lock = 1; }, tryLock: () => true, releaseLock() { C.lock = 0; } }) },
    ContentService: { MimeType: { JSON: 1, ICAL: 2 }, createTextOutput: t => ({ setMimeType: m => m === 1 ? JSON.parse(t) : t }) },
    SpreadsheetApp: { flush() {} }, Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@x.com' }) }, MailApp: { sendEmail: m => admin.push(m) },
    UrlFetchApp: { fetch: () => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify({ events }) }) },
    Utilities: { formatDate: (d, z, f) => { const k = kst(d.getTime()); return f === 'yyyy-MM-dd' ? k.slice(0, 10) : `${+k.slice(5, 7)}월 ${+k.slice(8, 10)}일 ${k.slice(11, 16)}`; } } };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  const P = o.people || 'abcdefg'.split('').map((x, i) => ({ id: x, name: '회원' + x, org: '한빛', nick: '', _email: x === 'f' ? '' : x + '@x.com', _phone: '0101111000' + i, at: '2027-01-0' + (i + 1) }));
  Object.assign(ctx, { tab_: (n, h) => { if (!tabs[n]) tabs[n] = [h.slice()]; return sheet(n); }, sheet_: () => sheet('signups'), indexPeople_: () => P, ...(o.board ? {} : { board_: () => [] }), perksAll_: () => [], indexKeys_: () => ({}),
    hmac_: t => crypto.createHmac('sha256', 's').update(t).digest('base64url'), mail_: m => { if (C.mailDown) return false; mails.push(m); return true; }, rows_: () => (tabs.signups || []).filter(r => r[1] && !r[5]) });
  const call = (id, b) => ctx.indexPost_(Object.assign({ token: id ? ctx.makeToken_(id) : '' }, b)), adm = b => ctx.indexPost_(Object.assign({ adminKey: 'pw' }, b));
  const signup = n => ctx.doPost({ postData: { contents: JSON.stringify({ action: 'signup', eventId: 'auto', name: '홍길' + n, phone: '000' + n, kakao: 'k' }) } });
  return { ctx, C, sheet, P, tabs, cache, props, mails, admin, call, adm, signup, st: () => tabs.event_waitlist.slice(1).map(r => r[5] + ':' + r[7]).join(' ') };
}
module.exports = { make, H, DAY, kst };
