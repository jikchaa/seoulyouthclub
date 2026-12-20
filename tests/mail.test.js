/* 메일 경로: 본 서버 mail_(발송기 우선, 실패 시 개인 계정으로 넘어가지 않음)와 발송기(mail-relay) doPost. */
const vm=require('vm');const {ok,done,read}=require('./lib');
const src=read('apps-script/Code.gs');
function main(props,fetchRes,mailThrows){const log={fetch:[],mail:[]};const ctx={console,JSON,Object,String,Date,Math,Number,Array,RegExp,
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]||null})},
 UrlFetchApp:{fetch:(u,o)=>{log.fetch.push({u,o});if(fetchRes==='throw')throw new Error('net');return {getContentText:()=>fetchRes}}},
 MailApp:{sendEmail:m=>{if(mailThrows)throw 1;log.mail.push(m)}}};vm.createContext(ctx);vm.runInContext(src,ctx);return {ctx,log};}
let {ctx,log}=main({}, '', false);ok(ctx.mail_({to:'a@x.com',subject:'s',body:'b'})===true&&log.mail.length===1&&log.mail[0].name==='SEOUL YOUTH CLUB'&&!log.fetch.length,'no relay -> MailApp');
({ctx,log}=main({MAIL_RELAY_URL:'https://r',MAIL_RELAY_KEY:'k'},'{"ok":true}',false));ok(ctx.mail_({to:'a@x.com',subject:'s',body:'b',htmlBody:'<b>h</b>',replyTo:'c@x'})===true&&!log.mail.length,'relay ok');
const pl=JSON.parse(log.fetch[0].o.payload);ok(pl.key==='k'&&pl.to==='a@x.com'&&pl.htmlBody==='<b>h</b>'&&pl.replyTo==='c@x'&&pl.name==='SEOUL YOUTH CLUB'&&log.fetch[0].o.method==='post','payload');
({ctx,log}=main({MAIL_RELAY_URL:'https://r',MAIL_RELAY_KEY:'k'},'{"ok":false,"error":"unauthorized"}',false));ok(ctx.mail_({to:'a@x.com'})===false&&!log.mail.length,'relay refused -> no fallback');
({ctx,log}=main({MAIL_RELAY_URL:'https://r',MAIL_RELAY_KEY:'k'},'throw',false));ok(ctx.mail_({to:'a@x.com'})===false&&!log.mail.length,'relay down -> no fallback');
({ctx,log}=main({MAIL_RELAY_URL:'https://r',MAIL_RELAY_KEY:'k'},'<html>error page</html>',false));ok(ctx.mail_({to:'a@x.com'})===false,'html response');
({ctx,log}=main({MAIL_RELAY_URL:'https://r'},'',false));ok(ctx.mail_({to:'a@x.com'})===true&&log.mail.length===1,'half config -> MailApp');
// relay
const rsrc=read('apps-script/mail-relay/Code.gs');
function relay(key){const sent=[];const ctx={JSON,String,Object,ContentService:{createTextOutput:t=>({setMimeType:()=>JSON.parse(t)}),MimeType:{JSON:1}},
 PropertiesService:{getScriptProperties:()=>({getProperty:()=>key})},MailApp:{sendEmail:m=>sent.push(m),getRemainingDailyQuota:()=>99}};vm.createContext(ctx);vm.runInContext(rsrc,ctx);
 return {post:b=>ctx.doPost({postData:{contents:JSON.stringify(b)}}),sent};}
let R=relay('k');ok(R.post({key:'bad',to:'a@x.com'}).error==='unauthorized'&&!R.sent.length,'bad key');
R=relay(null);ok(R.post({key:'',to:'a@x.com'}).error==='unauthorized','no key set');
R=relay('k');ok(R.post({key:'k',to:'a@x.com, b@y.com'}).error==='bad to','multi to blocked');
let o=R.post({key:'k',to:'a@x.com',subject:'S',body:'B',htmlBody:'<b>',replyTo:'seoulyouthclub@gmail.com',name:'SEOUL YOUTH CLUB',cc:'c@x.com'});
ok(o.ok&&o.left===99&&R.sent[0].to==='a@x.com'&&R.sent[0].htmlBody==='<b>'&&R.sent[0].cc==='c@x.com'&&R.sent[0].name==='SEOUL YOUTH CLUB','relay send');
ok(relay('k').post.call(null,{key:'k',to:'a@x.com'}).ok,'minimal');
const bad=relay('k');ok(JSON.stringify(bad.post({}))&&true,'empty body');
done('메일 발송');
