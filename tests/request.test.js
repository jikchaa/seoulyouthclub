/* 회원 간 요청(Index [요청하기]): 보내기·제한·수락/거절·만료·관리자 기록 메일. 가상 회원만 쓴다. */
const vm=require('vm'),crypto=require('crypto');const {ok,done,read}=require('./lib');
const src=read('apps-script/Code.gs');
function make(){
 const ctx={console,Date,Math,JSON,String,Number,Array,Object,RegExp,encodeURIComponent,decodeURIComponent,isNaN};
 vm.createContext(ctx);vm.runInContext(src,ctx);
 const S={rows:[],mails:[],cache:{}};
 const sheet={appendRow:r=>S.rows.push(r.slice()),getRange:(row,col,nr,nc)=>({setValue:v=>{S.rows[row-2][col-1]=v},setValues:v=>{v[0].forEach((x,k)=>S.rows[row-2][col-1+k]=x)}})};
 Object.assign(ctx,{
  LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
  rowsOf_:()=>({sh:sheet,rows:S.rows.map(r=>r.map(x=>typeof x==='string'&&x[0]==="'"?x.slice(1):x))}),
  tooMany_:(k,l)=>(S.cache[k]||0)>=l, bump_:k=>{S.cache[k]=(S.cache[k]||0)+1},
  mail_:o=>{S.mails.push(o);return true}, json_:o=>o,
  Session:{getEffectiveUser:()=>({getEmail:()=>'owner@x.com'})},MailApp:{sendEmail:o=>{if(S.adminFail)throw 0;(S.admin=S.admin||[]).push(o)}},
  ymd_:()=>'2026-12-19',CacheService:{getScriptCache:()=>({remove:k=>{delete S.cache[k]}})},
  hmac_:t=>crypto.createHmac('sha256','secret').update(t).digest('base64url'),
 });
 const P={a:{id:'a',name:'김유스',org:'이음',title:'매니저',_email:'a@x.com',_phone:'01012345678',ig:'youth_a'},b:{id:'b',name:'이서울',org:'한빛',_email:'b@x.com',_phone:'01099998888'},
   c:{id:'c',name:'박무메일',org:'',_email:'',_phone:'0101111'},d:{id:'d',name:'최번호없음',org:'',_email:'d@x.com',_phone:''}};
 ctx.personOf_=id=>P[id]||null;
 return {ctx,S,P};
}
const C=(o)=>Object.assign({useIg:false,ig:'',usePhone:false,useKakao:false,kakao:''},o);
const D='핀테크 파트너십 경험을 30분 듣고 싶습니다.';
// 1 normal
let {ctx,S,P}=make();
let r=ctx.reqSend_(P.a,'a',{to:'b',kind:'COFFEE',detail:D,contact:C({useIg:true,ig:'@youth_a',usePhone:true})});
ok(r.ok&&r.mailed,'normal send');ok(S.rows.length===1&&S.rows[0][9]==='대기','row 대기');
ok(S.mails[0].to==='b@x.com'&&/김유스 님이 커피챗 요청을 보냈습니다/.test(S.mails[0].subject),'mail to recipient');
ok(S.rows[0][8]==='인스타그램 @youth_a\n휴대폰 010-1234-5678','contact string '+S.rows[0][8]);
ok(S.mails[0].htmlBody.includes('김유스<br>이음<br>매니저'),'sender name/org/title lines');
ok(S.mails[0].htmlBody.includes('인스타그램 @youth_a<br>휴대폰 010-1234-5678'),'contact lines html');
ok(/보낸 사람: 김유스\n    이음\n    매니저/.test(S.mails[0].body),'sender lines text');
ok(ctx.reqWho_({fromName:'X',fromOrg:'',fromTitle:''})==='X','no org/title -> name only');
{const f=ctx.reqFind_(S.rows[0][0],ctx.reqSig_(S.rows[0][0]));ok(f.q.contact.split('\n').length===2,'find keeps lines');
 S.rows[0][8]='인스타그램 @old · 카카오톡 ID k';const g=ctx.reqFind_(S.rows[0][0],ctx.reqSig_(S.rows[0][0]));ok(g.q.contact==='인스타그램 @old\n카카오톡 ID k','old row converted');
 S.rows[0][8]='인스타그램 @youth_a\n휴대폰 010-1234-5678';}
ok(!/a@x\.com/.test(JSON.stringify(S.mails[0])),'requester email not in mail');
const rid=S.rows[0][0],sig=ctx.reqSig_(rid);ok(S.mails[0].htmlBody.includes('r='+rid+'&amp;s='+sig),'link signed');
// 2-9 validation
const E=(b,me,id,re,msg)=>{const x=ctx.reqSend_(me,id,b);ok(!x.ok&&re.test(x.error),msg+' -> '+x.error);};
E({to:'a',kind:'COFFEE',detail:D,contact:C({usePhone:true})},P.a,'a',/본인/,'self');
E({to:'zz',kind:'COFFEE',detail:D,contact:C({usePhone:true})},P.a,'a',/보낼 수 없/,'unknown');
E({to:'c',kind:'COFFEE',detail:D,contact:C({usePhone:true})},P.a,'a',/보낼 수 없/,'no email recipient');
E({to:'b',kind:'XXX',detail:D,contact:C({usePhone:true})},P.a,'a',/유형/,'bad kind');
E({to:'b',kind:'INFO',detail:'짧아요',contact:C({usePhone:true})},P.a,'a',/10자/,'short');
E({to:'b',kind:'INFO',detail:D,contact:C({})},P.a,'a',/하나 이상/,'no contact');
E({to:'b',kind:'INFO',detail:D,contact:C({useIg:true,ig:'bad id!!'})},P.a,'a',/인스타그램/,'bad ig');
E({to:'b',kind:'INFO',detail:D,contact:C({useKakao:true,kakao:'  '})},P.a,'a',/카카오톡/,'empty kakao');
E({to:'b',kind:'INFO',detail:D,contact:C({usePhone:true})},P.d,'d',/휴대폰/,'no phone');
E({to:'b',kind:'INFO',detail:D,contact:C({usePhone:true})},null,'',/관리자/,'admin');
E({to:'b',kind:'INTRO',detail:D,contact:C({usePhone:true})},P.a,'a',/하루 1건/,'daily limit msg');
S.cache={};E({to:'b',kind:'INTRO',detail:D,contact:C({usePhone:true})},P.a,'a',/답을 기다리/,'duplicate pending');
// ig from URL, contact unchecked values ignored
({ctx,S,P}=make());r=ctx.reqSend_(P.a,'a',{to:'b',kind:'INFO',detail:D,contact:C({useIg:true,ig:'https://instagram.com/youth_a/',kakao:'notused'})});
ok(r.ok&&S.rows[0][8]==='인스타그램 @youth_a','ig url + unchecked kakao ignored: '+S.rows[0][8]);
// formula injection + html escape
({ctx,S,P}=make());r=ctx.reqSend_(P.a,'a',{to:'b',kind:'ETC',detail:'=HYPERLINK("x") <script>alert(1)</script> 내용입니다',contact:C({useKakao:true,kakao:'-kid'})});
ok(r.ok&&S.rows[0][7][0]==="'"&&S.rows[0][8]==='카카오톡 ID -kid','formula guarded');
ok(!S.mails[0].htmlBody.includes('<script>')&&S.mails[0].htmlBody.includes('&lt;script&gt;'),'html escaped');
// rate limit 5/day
({ctx,S,P}=make());const P2={};for(let i=0;i<7;i++)P2['t'+i]={id:'t'+i,name:'T'+i,_email:'t'+i+'@x.com'};const pof=ctx.personOf_;ctx.personOf_=id=>P2[id]||pof(id);
let res=[];for(let i=0;i<7;i++)res.push(ctx.reqSend_(P.a,'a',{to:'t'+i,kind:'COFFEE',detail:D,contact:C({usePhone:true})}).ok);
ok(res.join()==='true,false,false,false,false,false,false','rate 1/day '+res);
// recipient cap 10/day
({ctx,S,P}=make());const Q={};for(let i=0;i<12;i++)Q['s'+i]={id:'s'+i,name:'S'+i,_email:'s@x',_phone:'0101234'+String(1000+i)};const pof2=ctx.personOf_;ctx.personOf_=id=>Q[id]||pof2(id);
res=[];for(let i=0;i<12;i++)res.push(ctx.reqSend_(Q['s'+i],'s'+i,{to:'b',kind:'COFFEE',detail:D,contact:C({usePhone:true})}).ok);
ok(res.filter(Boolean).length===10,'recipient cap 10 '+res.filter(Boolean).length);
// answer flow
({ctx,S,P}=make());ctx.reqSend_(P.a,'a',{to:'b',kind:'COFFEE',detail:D,contact:C({usePhone:true})});
const id1=S.rows[0][0],s1=ctx.reqSig_(id1);
ok(!ctx.reqPublic_('reqView',{r:id1,s:'bad'}).ok,'bad sig');ok(!ctx.reqPublic_('reqView',{r:'',s:''}).ok,'empty');
ok(!ctx.reqPublic_('reqView',{r:'qOTHER',s:s1}).ok,'sig other id');
let v=ctx.reqPublic_('reqView',{r:id1,s:s1});ok(v.ok&&v.req.status==='대기'&&v.req.fromOrg==='이음'&&!('fromId' in v.req),'view');
ok(S.rows[0][9]==='대기'&&S.mails.length===1,'view does not change');
ok(!ctx.reqPublic_('reqAnswer',{r:id1,s:s1,act:'maybe'}).ok,'bad act');
v=ctx.reqPublic_('reqAnswer',{r:id1,s:s1,act:'accept',note:'수요일 어떠세요?'+'x'.repeat(600)});
ok(v.ok&&v.req.status==='수락'&&S.rows[0][9]==='수락'&&S.rows[0][11].length===500,'accept');
ok(S.mails.length===2&&S.mails[1].to==='a@x.com'&&/수락했습니다/.test(S.mails[1].subject)&&S.mails[1].body.includes('수요일 어떠세요'),'accept mail');
ok(!/b@x\.com/.test(S.mails[1].body+S.mails[1].htmlBody),'recipient email not leaked');
v=ctx.reqPublic_('reqAnswer',{r:id1,s:s1,act:'decline'});ok(v.ok&&v.already&&v.req.status==='수락'&&S.mails.length===2,'second answer ignored');
// after accepted, can send again
S.cache={};r=ctx.reqSend_(P.a,'a',{to:'b',kind:'INFO',detail:D,contact:C({usePhone:true})});ok(r.ok,'resend after answered');
// decline
const id2=S.rows[1][0];v=ctx.reqPublic_('reqAnswer',{r:id2,s:ctx.reqSig_(id2),act:'decline',note:'비밀 메모'});
ok(v.req.status==='거절'&&S.rows[1][11]===''&&/답변/.test(S.mails.at(-1).subject)&&!S.mails.at(-1).body.includes('비밀'),'decline, note dropped');
// expired
({ctx,S,P}=make());ctx.reqSend_(P.a,'a',{to:'b',kind:'COFFEE',detail:D,contact:C({usePhone:true})});S.rows[0][1]=new Date(Date.now()-31*864e5);
const id3=S.rows[0][0];v=ctx.reqPublic_('reqView',{r:id3,s:ctx.reqSig_(id3)});ok(v.req.status==='만료','expired view');
v=ctx.reqPublic_('reqAnswer',{r:id3,s:ctx.reqSig_(id3),act:'accept'});ok(v.already&&S.rows[0][9]==='대기'&&S.mails.length===1,'expired cannot answer');
S.cache={};r=ctx.reqSend_(P.a,'a',{to:'b',kind:'COFFEE',detail:D,contact:C({usePhone:true})});ok(r.ok,'expired pending allows new');
// requester left Index
({ctx,S,P}=make());ctx.reqSend_(P.a,'a',{to:'b',kind:'COFFEE',detail:D,contact:C({usePhone:true})});const id4=S.rows[0][0];
ctx.personOf_=id=>id==='a'?null:P[id];v=ctx.reqPublic_('reqAnswer',{r:id4,s:ctx.reqSig_(id4),act:'accept'});ok(v.ok&&S.mails.length===1,'requester gone: no mail, no crash');
// answer rate limit
({ctx,S,P}=make());ctx.reqSend_(P.a,'a',{to:'b',kind:'COFFEE',detail:D,contact:C({usePhone:true})});const id5=S.rows[0][0];
S.cache['reqAns:'+id5]=5;ok(!ctx.reqPublic_('reqAnswer',{r:id5,s:ctx.reqSig_(id5),act:'accept'}).ok,'answer throttle');
// kind labels / particles
['COFFEE','INTRO','INFO','ETC'].forEach(k=>{({ctx,S,P}=make());ctx.reqSend_(P.a,'a',{to:'b',kind:k,detail:D,contact:C({usePhone:true})});ok(/^\[YCLB Index\] 김유스 님이 .+ 요청을 보냈습니다$/.test(S.mails[0].subject)&&/김유스 님이 이서울 님께 .+ 요청을 보냈습니다/.test(S.mails[0].body)&&S.mails[0].htmlBody.includes('INDEX · '+({COFFEE:'커피챗 요청',INTRO:'소개 요청',INFO:'정보 요청',ETC:'기타 요청'})[k]),'subject/title/tag '+k);});
// dispatcher wiring
ok(/if \(op === 'reqView' \|\| op === 'reqAnswer'\) return reqPublic_/.test(src)&&/propose: 1, request: 1/.test(src),'wired');
{ // mail failure
 let {ctx,S,P}=make();const sheet0=ctx.rowsOf_().sh;sheet0.getRange=(row,col,nr,nc)=>({setValue:v=>{S.rows[row-2][col-1]=v},setValues:v=>{v[0].forEach((x,k)=>S.rows[row-2][col-1+k]=x)}});
 ctx.rowsOf_=()=>({sh:sheet0,rows:S.rows.map(r=>r.slice())});
 ctx.mail_=o=>false;let r=ctx.reqSend_(P.a,'a',{to:'b',kind:'COFFEE',detail:D,contact:C({usePhone:true})});
 ok(!r.ok&&/메일을 보낼 수 없/.test(r.error)&&S.rows[0][9]==='발송 실패','mail fail marks row');
 ctx.mail_=o=>{S.mails.push(o);return true};r=ctx.reqSend_(P.a,'a',{to:'b',kind:'COFFEE',detail:D,contact:C({usePhone:true})});ok(r.ok,'retry after mail fail (daily slot refunded)');
 r=ctx.reqSend_(P.a,'a',{to:'d',kind:'COFFEE',detail:D,contact:C({usePhone:true})});ok(!r.ok&&r.limit,'then limit applies');
}

{ let {ctx,S,P}=make();ctx.reqSend_(P.a,'a',{to:'b',kind:'COFFEE',detail:D,contact:C({usePhone:true})});
  ctx.ymd_=()=>'2026-12-20';let r=ctx.reqSend_(P.a,'a',{to:'d',kind:'COFFEE',detail:D,contact:C({usePhone:true})});ok(r.ok,'next date allowed');
  r=ctx.reqSend_(P.b,'b',{to:'a',kind:'COFFEE',detail:D,contact:C({usePhone:true})});ok(r.ok,'other member unaffected');}
// admin record mails
{ let {ctx,S,P}=make();
  let r=ctx.reqSend_(P.a,'a',{to:'b',kind:'INTRO',detail:D,contact:C({useIg:true,ig:'youth_a'})});
  ok(r.ok&&S.admin.length===1&&S.admin[0].to==='owner@x.com','admin mail on new');
  ok(/김유스 → 이서울 · 소개 요청/.test(S.admin[0].subject)&&S.admin[0].htmlBody.includes('한빛')&&S.admin[0].htmlBody.includes(D),'admin mail content');
  ok(!S.mails.some(m=>/기록|owner@x/.test(JSON.stringify(m))),'members not told / no cc');
  ok(/수락하신 뒤에는 아래 연락처로 김유스 님에게 직접 연락/.test(S.mails[0].body),'recipient guidance');
  const id=S.rows[0][0];ctx.reqPublic_('reqAnswer',{r:id,s:ctx.reqSig_(id),act:'accept',note:'좋아요'});
  ok(S.admin.length===2&&/이서울 님 수락/.test(S.admin[1].subject)&&S.admin[1].htmlBody.includes('좋아요'),'admin mail on accept');
  ctx.reqPublic_('reqAnswer',{r:id,s:ctx.reqSig_(id),act:'decline'});ok(S.admin.length===2,'no admin mail on repeat');
  S.adminFail=true;ctx.ymd_=()=>'2026-12-21';r=ctx.reqSend_(P.a,'a',{to:'d',kind:'COFFEE',detail:D,contact:C({usePhone:true})});ok(r.ok&&r.mailed,'admin mail failure ignored');
  S.adminFail=false;ctx.mail_=()=>false;ctx.ymd_=()=>'2026-12-22';const n=S.admin.length;r=ctx.reqSend_(P.b,'b',{to:'a',kind:'COFFEE',detail:D,contact:C({usePhone:true})});ok(!r.ok&&S.admin.length===n,'no admin mail when member mail fails');}
done('요청하기(서버)');
