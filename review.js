/* ══════════════════════════════════════════════════════════════════════
   v131 — THE MONTHLY REVIEW PACK (Budget tab)
   It runs the finance workbook itself: the same sheets, the same layout and
   the same formulas, worked out here. What is typed on the platform is kept
   beside the workbook as a list of changed cells, so the file that comes out
   again is the one that went in with those cells changed.

   Hidden sheets are taken out of the file before it leaves the browser,
   their text included. That is where payroll sits.
   ══════════════════════════════════════════════════════════════════════ */
var RP=(function(){
'use strict';
var SQL='MM_Platform_v144_review_packs.sql';
var list=[],missing=false,cur=null,W=null,sheet='',unit='FAB9999',busy=false,loadingId='';
var UNITS={Construction:'CON9999',Fabrication:'FAB9999',Motors:'MOT9999',Pumps:'PUM9999',TMM:'TMM9999','Laser Cutting':'LAZ9999','Mining Supplies':'MIS9999','Wear Protection':'WEA9999',Corporate:'CC0100'};
var NEED=['Dashboard','Datasheet','Mine Minerals'];
var g=function(i){return document.getElementById(i);};
function may(){return canBudgetEdit();}

/* ── small tools ─────────────────────────────────────────────────────── */
var TD=new TextDecoder('utf-8'),TE=new TextEncoder();
function unx(s){return String(s).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#x([0-9a-f]+);/gi,function(m,h){return String.fromCodePoint(parseInt(h,16));}).replace(/&#(\d+);/g,function(m,d){return String.fromCodePoint(+d);}).replace(/&amp;/g,'&');}
function enx(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');}
function at(tag,k){var m=tag.match(new RegExp('(?:^|\\s)'+k+'="([^"]*)"'));return m?unx(m[1]):null;}
function c2n(s){var n=0;for(var i=0;i<s.length;i++)n=n*26+s.charCodeAt(i)-64;return n;}
function n2c(n){var s='';while(n>0){var r=(n-1)%26;s=String.fromCharCode(65+r)+s;n=(n-1-r)/26;}return s;}
function sp(a){var m=a.match(/^([A-Z]+)(\d+)$/);return {c:c2n(m[1]),r:+m[2]};}
function ser(y,m,d){return Math.round(Date.UTC(y,m-1,d)/86400000)+25569;}
function unser(n){var d=new Date((Math.floor(n)-25569)*86400000);return {y:d.getUTCFullYear(),m:d.getUTCMonth()+1,d:d.getUTCDate()};}
function eom(y,m){return ser(y,m+1,0);}
function Err(e){this.e=e;}
function b64e(u){var s='';for(var i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s);}
function b64d(s){var b=atob(s),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;}

/* ── the file as a set of parts ──────────────────────────────────────── */
function unzip(u){
  var c=XLSX.CFB.read(u,{type:'array'}),F={};
  c.FullPaths.forEach(function(p,i){var f=c.FileIndex[i];if(!f||!f.content||/\/$/.test(p)||/[\u0000-\u001f]/.test(p))return;   /* the library adds a marker of its own */
    F[p.replace(/^[^\/]*\//,'')]=f.content instanceof Uint8Array?f.content:new Uint8Array(f.content);});
  return F;}
var CRC=(function(){var T=[];for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;T[n]=c>>>0;}return T;})();
function press(u,how){
  if(typeof CompressionStream==='undefined')return Promise.resolve(null);
  var cs;try{cs=new CompressionStream(how);}catch(e){return Promise.resolve(null);}
  return new Response(new Blob([u]).stream().pipeThrough(cs)).arrayBuffer().then(function(b){return new Uint8Array(b);});}
function zip(F){
  var N=Object.keys(F).sort(function(a,b){return (a==='[Content_Types].xml'?0:1)-(b==='[Content_Types].xml'?0:1);});
  return Promise.all(N.map(function(p){return press(F[p],'deflate-raw');})).then(function(Z){
    var out=[],len=0,dir=[],add=function(u){out.push(u);len+=u.length;},rec=function(sig,L){var d=new DataView(new ArrayBuffer(L.reduce(function(a,x){return a+x[0];},4))),o=4;d.setUint32(0,sig,true);L.forEach(function(x){if(x[0]===2)d.setUint16(o,x[1],true);else d.setUint32(o,x[1],true);o+=x[0];});return new Uint8Array(d.buffer);};
    N.forEach(function(p,i){
      var u=F[p],z=Z[i],c=0xFFFFFFFF;for(var k=0;k<u.length;k++)c=CRC[(c^u[k])&255]^(c>>>8);c=(c^0xFFFFFFFF)>>>0;
      var m=z?8:0,d=z||u,nm=TE.encode(p),h=[[2,20],[2,0x800],[2,m],[2,0],[2,0x5A21],[4,c],[4,d.length],[4,u.length],[2,nm.length],[2,0]];
      dir.push([rec(0x02014B50,[[2,20]].concat(h,[[2,0],[2,0],[2,0],[4,0],[4,len]])),nm]);
      add(rec(0x04034B50,h));add(nm);add(d);});
    var at0=len;dir.forEach(function(x){add(x[0]);add(x[1]);});
    add(rec(0x06054B50,[[2,0],[2,0],[2,N.length],[2,N.length],[4,len-at0],[4,at0],[2,0]]));
    var u=new Uint8Array(len),p=0;out.forEach(function(x){u.set(x,p);p+=x.length;});return u;});}
function txt(F,p){return F[p]?TD.decode(F[p]):'';}
function rels(F,part){
  var i=part.lastIndexOf('/'),x=txt(F,part.slice(0,i+1)+'_rels/'+part.slice(i+1)+'.rels'),o={};
  (x.match(/<Relationship [^>]*>/g)||[]).forEach(function(t){
    var tg=at(t,'Target'),base=part.slice(0,i+1);
    if(at(t,'TargetMode')!=='External'){if(tg[0]==='/')tg=tg.slice(1);else{var P=(base+tg).split('/'),Q=[];P.forEach(function(z){if(z==='..')Q.pop();else if(z!=='.')Q.push(z);});tg=Q.join('/');}}
    o[at(t,'Id')]={t:tg,type:at(t,'Type'),raw:t};});
  return o;}
function sheetsOf(F){
  var R=rels(F,'xl/workbook.xml');
  return (txt(F,'xl/workbook.xml').match(/<sheet [^>]*>/g)||[]).map(function(t){
    return {name:at(t,'name'),hidden:!!at(t,'state')&&at(t,'state')!=='visible',rid:at(t,'r:id'),tag:t,path:(R[at(t,'r:id')]||{}).t};});}

/* ── formulas ────────────────────────────────────────────────────────── */
var TOK=/\s+|"(?:[^"]|"")*"|#(?:REF!|DIV\/0!|N\/A|VALUE!|NAME\?|NUM!|NULL!)|(?:'(?:[^']|'')+'|\[\d+\][\w.]*|[A-Za-z_][\w.]*)!|\$?[A-Z]{1,3}\$?\d+(?![\w(])|\$?[A-Z]{1,3}(?=:\$?[A-Z]{1,3}(?![\w(]))|[A-Z][A-Z0-9.]*(?=\()|TRUE|FALSE|\d+\.?\d*(?:E[+-]?\d+)?|\.\d+|<>|<=|>=|[-+*\/^&=<>(),:%]|\$?[A-Z]{1,3}(?![\w(])/g;
function toks(f){
  var out=[],m,p=0;TOK.lastIndex=0;
  while((m=TOK.exec(f))){if(m.index!==p)throw new Error('formula');p=TOK.lastIndex;if(!/^\s+$/.test(m[0]))out.push(m[0]);}
  if(p!==f.length)throw new Error('formula');return out;}
/* the same formula moved by so many rows and columns */
function shift(f,dr,dc){
  TOK.lastIndex=0;
  return f.replace(TOK,function(t,at0){
    if(f[at0+t.length]==='(')return t;                 /* a function's name is not a column */
    var m=t.match(/^(\$?)([A-Z]{1,3})(\$?)(\d+)$/);
    if(m){var c=m[1]?m[2]:n2c(c2n(m[2])+dc),r=m[3]?+m[4]:+m[4]+dr;return m[1]+c+m[3]+r;}
    m=t.match(/^(\$?)([A-Z]{1,3})$/);if(m&&t!=='TRUE')return m[1]?t:n2c(c2n(m[2])+dc);
    return t;});}
function parse(f){
  var T=toks(f),i=0;
  var ref=function(t,sh){
    var m=t.match(/^\$?([A-Z]{1,3})\$?(\d+)$/);
    if(m){var a={k:'r',sh:sh,c:c2n(m[1]),r:+m[2]};
      if(T[i]===':'){i++;var z=T[i++].match(/^\$?([A-Z]{1,3})\$?(\d+)$/);return {k:'g',sh:sh,c1:a.c,r1:a.r,c2:c2n(z[1]),r2:+z[2]};}
      return a;}
    m=t.match(/^\$?([A-Z]{1,3})$/);
    if(m&&T[i]===':'){i++;var y=T[i++].match(/^\$?([A-Z]{1,3})$/);return {k:'g',sh:sh,c1:c2n(m[1]),r1:1,c2:c2n(y[1]),r2:0};}
    throw new Error('ref');};
  var prim=function(){
    var t=T[i++];if(t===undefined)throw new Error('end');
    if(t==='('){var e=cmp();if(T[i++]!==')')throw new Error(')');return e;}
    if(t==='-')return {k:'u',a:pow()};
    if(t==='+')return pow();
    if(t[0]==='"')return {k:'v',v:t.slice(1,-1).replace(/""/g,'"')};
    if(t[0]==='#')return {k:'v',v:new Err(t)};
    if(t==='TRUE'||t==='FALSE')return {k:'v',v:t==='TRUE'};
    if(/^[\d.]/.test(t))return {k:'v',v:+t};
    if(t[t.length-1]==='!'){
      if(t[0]==='[')throw new Error('outside');
      var sh=t[0]==="'"?t.slice(1,-2).replace(/''/g,"'"):t.slice(0,-1);if(sh[0]==='[')throw new Error('outside');
      var n=T[i++];if(n[0]==='#')return {k:'v',v:new Err(n)};return ref(n,sh);}
    if(T[i]==='('&&/^[A-Z]/.test(t)){
      i++;var A=[];if(T[i]===')')i++;else for(;;){A.push(T[i]===','||T[i]===')'?{k:'v',v:null}:cmp());var q=T[i++];if(q===')')break;if(q!==',')throw new Error(',');}
      if(!FN[t])throw new Error(t);return {k:'f',n:t,a:A};}
    return ref(t,null);};
  var post=function(){var e=prim();while(T[i]==='%'){i++;e={k:'p',a:e};}return e;};
  var pow=function(){var e=post();while(T[i]==='^'){i++;e={k:'o',o:'^',a:e,b:post()};}return e;};
  var mul=function(){var e=pow();while(T[i]==='*'||T[i]==='/'){var o=T[i++];e={k:'o',o:o,a:e,b:pow()};}return e;};
  var add=function(){var e=mul();while(T[i]==='+'||T[i]==='-'){var o=T[i++];e={k:'o',o:o,a:e,b:mul()};}return e;};
  var cat=function(){var e=add();while(T[i]==='&'){i++;e={k:'o',o:'&',a:e,b:add()};}return e;};
  var cmp=function(){var e=cat();while(['=','<>','<','>','<=','>='].indexOf(T[i])>=0){var o=T[i++];e={k:'o',o:o,a:e,b:cat()};}return e;};
  var e=cmp();if(i!==T.length)throw new Error('rest');return e;}

function val(sh,a){
  var S=W.S[sh];if(!S)throw new Error('sheet');
  var c=S.C[a];if(!c)return null;
  if(c.f===undefined)return c.v;
  if(c.n===W.gen)return c.x;
  if(c.go===W.gen)return 0;                       /* a circle, as Excel shows it */
  c.go=W.gen;var x;
  try{if(c.ast===undefined)c.ast=parse(c.f);x=c.ast?ev(c.ast,sh):c.v;}
  catch(e){c.ast=null;x=c.v;}                     /* reaches outside this file: what Excel last had */
  if(x&&x.rng)x=x.one;if(x===null||x===undefined)x=0;
  c.x=x;c.n=W.gen;return x;}
function nu(v){if(v instanceof Err)return v;if(v===null||v===undefined||v==='')return v===''?new Err('#VALUE!'):0;if(typeof v==='number')return v;if(typeof v==='boolean')return v?1:0;var n=Number(v);return isNaN(n)?new Err('#VALUE!'):n;}
function ev(t,sh){
  if(t.k==='v')return t.v;
  if(t.k==='r')return val(t.sh||sh,n2c(t.c)+t.r);
  if(t.k==='g')return new Err('#VALUE!');
  if(t.k==='f')return FN[t.n](t.a,sh);
  var a=ev(t.a,sh);if(a instanceof Err)return a;
  if(t.k==='u'){a=nu(a);return a instanceof Err?a:-a;}
  if(t.k==='p'){a=nu(a);return a instanceof Err?a:a/100;}
  var b=ev(t.b,sh);if(b instanceof Err)return b;
  if(t.o==='&')return String(a===null?'':a)+String(b===null?'':b);
  if(t.o.search(/[=<>]/)===0){
    if(a===null)a=typeof b==='string'?'':0;if(b===null)b=typeof a==='string'?'':0;
    var d;if(typeof a===typeof b){if(typeof a==='string'){a=a.toLowerCase();b=b.toLowerCase();}d=a<b?-1:a>b?1:0;}else d={number:0,string:1,boolean:2}[typeof a]-{number:0,string:1,boolean:2}[typeof b];
    return {'=':d===0,'<>':d!==0,'<':d<0,'>':d>0,'<=':d<=0,'>=':d>=0}[t.o];}
  a=nu(a);b=nu(b);if(a instanceof Err)return a;if(b instanceof Err)return b;
  if(t.o==='+')return a+b;if(t.o==='-')return a-b;if(t.o==='*')return a*b;if(t.o==='^')return Math.pow(a,b);
  return b===0?new Err('#DIV/0!'):a/b;}
/* every number in the arguments; text and blanks inside a range are passed over */
function nums(A,sh,cb){
  for(var i=0;i<A.length;i++){
    var t=A[i];
    if(t.k==='g'||t.k==='r'){
      var s=t.sh||sh,S=W.S[s];if(!S)throw new Error('sheet');
      var c1=t.k==='r'?t.c:t.c1,c2=t.k==='r'?t.c:t.c2,r1=t.k==='r'?t.r:t.r1,r2=t.k==='r'?t.r:(t.r2||S.mr);
      for(var c=c1;c<=c2;c++){var L=n2c(c);for(var r=r1;r<=r2;r++){if(!S.C[L+r])continue;var v=val(s,L+r);if(v instanceof Err)return v;if(typeof v==='number')cb(v);}}
    }else{var x=nu(ev(t,sh));if(x instanceof Err)return x;cb(x);}}
  return null;}
function key(v){return v===null||v===undefined||v===''?'':String(v).toLowerCase();}
/* SUMIF and SUMIFS with plain "equals" tests, through one index per column set */
function sumifs(sumc,conds,sh){
  var s=sumc.sh||sh,S=W.S[s];if(!S)throw new Error('sheet');
  var r0=sumc.r1,k=[],same=true;
  for(var i=0;i<conds.length;i++){
    var g0=conds[i][0],c=ev(conds[i][1],sh);if(c instanceof Err)return 0;
    if((g0.sh||sh)!==s||g0.c1!==g0.c2||g0.r1!==r0)same=false;
    if(c===null)c=0;if(typeof c==='string'&&/^[<>=]|[*?~]/.test(c))throw new Error('test');
    k.push(key(c));}
  if(!same)throw new Error('shape');
  var id=[s,sumc.c1,r0,sumc.r2].concat(conds.map(function(x){return x[0].c1;})).join('|'),I=W.ix[id];
  if(!I||I.n!==W.gen){
    I={n:W.gen,m:{}};W.ix[id]=I;
    var cs=conds.map(function(x){return n2c(x[0].c1);}),sc=n2c(sumc.c1),e=sumc.r2||S.mr;
    for(var r=r0;r<=e;r++){
      if(!S.C[sc+r])continue;var q=[],ok=true;
      for(var j=0;j<cs.length;j++){var w=key(val(s,cs[j]+r));if(w===''){ok=false;break;}q.push(w);}
      if(!ok)continue;var v=val(s,sc+r);if(typeof v!=='number'&&!(v instanceof Err))continue;
      q=q.join('\u0001');var o=I.m[q];I.m[q]=o instanceof Err?o:v instanceof Err?v:(o||0)+v;}}
  var out=I.m[k.join('\u0001')];return out===undefined?0:out;}
var FN={
  SUM:function(A,s){var t=0,e=nums(A,s,function(v){t+=v;});return e||t;},
  AVERAGE:function(A,s){var t=0,n=0,e=nums(A,s,function(v){t+=v;n++;});return e||(n?t/n:new Err('#DIV/0!'));},
  MAX:function(A,s){var t=null,e=nums(A,s,function(v){t=t===null||v>t?v:t;});return e||t||0;},
  MIN:function(A,s){var t=null,e=nums(A,s,function(v){t=t===null||v<t?v:t;});return e||t||0;},
  COUNT:function(A,s){var n=0,e=nums(A,s,function(){n++;});return e||n;},
  ABS:function(A,s){var v=nu(ev(A[0],s));return v instanceof Err?v:Math.abs(v);},
  IF:function(A,s){var c=ev(A[0],s);if(c instanceof Err)return c;if(typeof c==='string')return new Err('#VALUE!');return c?ev(A[1],s):A[2]?ev(A[2],s):false;},
  IFERROR:function(A,s){var v=ev(A[0],s);return v instanceof Err?ev(A[1],s):v;},
  AND:function(A,s){for(var i=0;i<A.length;i++){var v=ev(A[i],s);if(v instanceof Err)return v;if(!v)return false;}return true;},
  OR:function(A,s){for(var i=0;i<A.length;i++){var v=ev(A[i],s);if(v instanceof Err)return v;if(v)return true;}return false;},
  CHOOSE:function(A,s){var n=nu(ev(A[0],s));if(n instanceof Err)return n;n=Math.floor(n);return A[n]&&n>0?ev(A[n],s):new Err('#VALUE!');},
  ROUND:function(A,s){var v=nu(ev(A[0],s)),d=A[1]?nu(ev(A[1],s)):0;if(v instanceof Err)return v;var p=Math.pow(10,d);return (v<0?-1:1)*Math.round(Math.abs(v)*p+1e-9)/p;},
  MONTH:function(A,s){var v=nu(ev(A[0],s));return v instanceof Err?v:unser(v).m;},
  YEAR:function(A,s){var v=nu(ev(A[0],s));return v instanceof Err?v:unser(v).y;},
  EOMONTH:function(A,s){var v=nu(ev(A[0],s)),m=nu(ev(A[1],s));if(v instanceof Err)return v;var d=unser(v);return eom(d.y,d.m+m);},
  SUMIF:function(A,s){return sumifs(A[2]||A[0],[[A[0],A[1]]],s);},
  SUMIFS:function(A,s){var C=[];for(var i=1;i<A.length;i+=2)C.push([A[i],A[i+1]]);return sumifs(A[0],C,s);}
};

/* ── reading the workbook ────────────────────────────────────────────── */
var CELL=/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
function readStrings(F){
  return (txt(F,'xl/sharedStrings.xml').match(/<si>[\s\S]*?<\/si>|<si\/>/g)||[]).map(function(s){
    return (s.replace(/<rPh[\s\S]*?<\/rPh>/g,'').match(/<t(?: [^>]*)?>[\s\S]*?<\/t>/g)||[]).map(function(t){return unx(t.replace(/<[^>]*>/g,''));}).join('');});}
function readSheet(F,s,SS){
  var x=txt(F,s.path),S={name:s.name,path:s.path,C:{},R:{},cols:[],merge:[],cf:[],mr:0,mc:0,chart:null},sh={};
  (x.match(/<col [^>]*>/g)||[]).forEach(function(t){S.cols.push({a:+at(t,'min'),b:+at(t,'max'),w:+at(t,'width')||0,h:at(t,'hidden')==='1'});});
  var d=x.match(/<sheetFormatPr[^>]*>/);S.dw=(d&&+at(d[0],'defaultColWidth'))||8.89;S.dh=(d&&+at(d[0],'defaultRowHeight'))||14.4;
  (x.match(/<row [^>]*>/g)||[]).forEach(function(t){S.R[at(t,'r')]={h:+at(t,'ht')||0,x:at(t,'hidden')==='1'};});
  var m;CELL.lastIndex=0;
  while((m=CELL.exec(x))){
    var a=at(m[1],'r'),t=at(m[1],'t'),b=m[2]||'',p=sp(a),c={s:+at(m[1],'s')||0,v:null};
    var v=b.match(/<v(?: [^>]*)?>([\s\S]*?)<\/v>/);
    if(t==='inlineStr')c.v=(b.match(/<t(?: [^>]*)?>[\s\S]*?<\/t>/g)||[]).map(function(z){return unx(z.replace(/<[^>]*>/g,''));}).join('');
    else if(v){v=unx(v[1]);c.v=t==='s'?SS[+v]:t==='str'?v:t==='b'?v==='1':t==='e'?new Err(v):+v;}
    var f=b.match(/<f([^>]*?)(?:\/>|>([\s\S]*?)<\/f>)/);
    if(f){
      var si=at(f[1],'si'),ft=f[2]?unx(f[2]):'';
      if(at(f[1],'t')==='shared'){if(ft)sh[si]={f:ft,p:p};else if(sh[si])ft=shift(sh[si].f,p.r-sh[si].p.r,p.c-sh[si].p.c);}
      if(ft)c.f=ft;}
    S.C[a]=c;if(p.r>S.mr)S.mr=p.r;if(p.c>S.mc)S.mc=p.c;}
  (x.match(/<mergeCell [^>]*>/g)||[]).forEach(function(t){var z=at(t,'ref').split(':');S.merge.push([sp(z[0]),sp(z[1]||z[0])]);});
  (x.match(/<conditionalFormatting[\s\S]*?<\/conditionalFormatting>/g)||[]).forEach(function(t){
    var ar=at(t.match(/<conditionalFormatting[^>]*>/)[0],'sqref').split(' ').map(function(z){z=z.split(':');return [sp(z[0]),sp(z[1]||z[0])];});
    (t.match(/<cfRule[\s\S]*?(?:<\/cfRule>|\/>)/g)||[]).forEach(function(r){var h=r.match(/<cfRule[^>]*>/)[0];
      S.cf.push({ar:ar,type:at(h,'type'),op:at(h,'operator'),dxf:at(h,'dxfId'),p:+at(h,'priority')||0,f:(r.match(/<formula>[\s\S]*?<\/formula>/g)||[]).map(function(q){return unx(q.replace(/<[^>]*>/g,''));})});});});
  S.cf.sort(function(a,b){return a.p-b.p;});
  /* a bar chart, if the sheet has one */
  var D=rels(F,s.path);Object.keys(D).forEach(function(k){
    if(!/\/drawing$/.test(D[k].type||''))return;var dx=txt(F,D[k].t),Q=rels(F,D[k].t);
    (dx.match(/<xdr:twoCellAnchor[\s\S]*?<\/xdr:twoCellAnchor>/g)||[]).forEach(function(z){
      var id=z.match(/<c:chart [^>]*r:id="([^"]*)"/);if(!id||!Q[id[1]])return;var q=txt(F,Q[id[1]].t);if(q.indexOf('<c:barChart>')<0)return;
      var pos=function(e){var b=z.match(new RegExp('<xdr:'+e+'>([\\s\\S]*?)</xdr:'+e+'>'))[1];return {c:+b.match(/<xdr:col>(\d+)/)[1]+1,r:+b.match(/<xdr:row>(\d+)/)[1]+1};};
      var sr=(q.match(/<c:ser>[\s\S]*?<\/c:ser>/g)||[]).map(function(y){var pick=function(tg){var b=y.match(new RegExp('<c:'+tg+'>([\\s\\S]*?)</c:'+tg+'>'));b=b&&b[1].match(/<c:f>([^<]*)<\/c:f>/);return b?unx(b[1]):'';};return {n:pick('tx'),c:pick('cat'),v:pick('val')};});
      S.chart={a:pos('from'),b:pos('to'),ser:sr,t:(q.match(/<c:title>[\s\S]*?<\/c:title>/)||[''])[0].replace(/<[^>]*>/g,'')};});});
  return S;}
var IDX=['000000','FFFFFF','FF0000','00FF00','0000FF','FFFF00','FF00FF','00FFFF','000000','FFFFFF','FF0000','00FF00','0000FF','FFFF00','FF00FF','00FFFF','800000','008000','000080','808000','800080','008080','C0C0C0','808080','9999FF','993366','FFFFCC','CCFFFF','660066','FF8080','0066CC','CCCCFF','000080','FF00FF','FFFF00','00FFFF','800080','800000','008080','0000FF','00CCFF','CCFFFF','CCFFCC','FFFF99','99CCFF','FF99CC','CC99FF','FFCC99','3366FF','33CCCC','99CC00','FFCC00','FF9900','FF6600','666699','969696','003366','339966','003300','333300','993300','993366','333399','333333'];
var FMT={0:'General',1:'0',2:'0.00',3:'#,##0',4:'#,##0.00',9:'0%',10:'0.00%',14:'yyyy/mm/dd',15:'d-mmm-yy',16:'d-mmm',17:'mmm-yy',22:'yyyy/mm/dd h:mm',37:'#,##0 ;(#,##0)',38:'#,##0 ;[Red](#,##0)',39:'#,##0.00;(#,##0.00)',40:'#,##0.00;[Red](#,##0.00)',41:'_(* #,##0_);_(* \\(#,##0\\);_(* "-"_);_(@_)',42:'_("R"* #,##0_);_("R"* \\(#,##0\\);_("R"* "-"_);_(@_)',43:'_(* #,##0.00_);_(* \\(#,##0.00\\);_(* "-"??_);_(@_)',44:'_("R"* #,##0.00_);_("R"* \\(#,##0.00\\);_("R"* "-"??_);_(@_)',49:'@'};
function readStyles(F){
  var x=txt(F,'xl/styles.xml'),th=txt(F,Object.keys(F).filter(function(p){return /^xl\/theme\/theme/.test(p);})[0]||''),T=[];
  ['lt1','dk1','lt2','dk2','accent1','accent2','accent3','accent4','accent5','accent6','hlink','folHlink'].forEach(function(n){
    var m=th.match(new RegExp('<a:'+n+'>[\\s\\S]*?(?:lastClr|srgbClr val)="([0-9A-Fa-f]{6})"'));T.push(m?m[1]:'000000');});
  var col=function(t){
    if(!t||at(t,'auto')==='1')return '';
    var c=at(t,'rgb'),tn=+at(t,'tint')||0;if(c)c=c.slice(-6);else if(at(t,'theme')!==null)c=T[+at(t,'theme')];else if(at(t,'indexed')!==null)c=IDX[+at(t,'indexed')]||'';
    if(!c)return '';if(!tn)return '#'+c;
    /* Excel lightens in hue, lightness and saturation, not colour by colour */
    var q=[0,2,4].map(function(i){return parseInt(c.substr(i,2),16)/255;}),hi=Math.max.apply(null,q),lo=Math.min.apply(null,q),l=(hi+lo)/2,d=hi-lo,S0=d?d/(l>.5?2-hi-lo:hi+lo):0;
    var H0=!d?0:hi===q[0]?((q[1]-q[2])/d+6)%6:hi===q[1]?(q[2]-q[0])/d+2:(q[0]-q[1])/d+4;l=tn<0?l*(1+tn):l*(1-tn)+tn;
    var C0=(1-Math.abs(2*l-1))*S0,X0=C0*(1-Math.abs(H0%2-1)),m0=l-C0/2,k0=[[C0,X0,0],[X0,C0,0],[0,C0,X0],[0,X0,C0],[X0,0,C0],[C0,0,X0]][Math.floor(H0)%6];
    return '#'+k0.map(function(v){return ('0'+Math.round((v+m0)*255).toString(16)).slice(-2);}).join('');};
  var part=function(tag,item,src){var b=(src||x).match(new RegExp('<'+tag+'(?: [^>]*)?>([\\s\\S]*?)</'+tag+'>'));return b?(b[1].match(new RegExp('<'+item+'(?: [^>]*)?/>|<'+item+'(?: [^>]*)?>[\\s\\S]*?</'+item+'>','g'))||[]):[];};
  var on=function(t,k){var m=t.match(new RegExp('<'+k+'(?: val="([^"]*)")?/>'));return !!m&&m[1]!=='0'&&m[1]!=='none';};
  var font=function(t){var z=t.match(/<sz val="([\d.]+)"/);return {b:on(t,'b'),i:on(t,'i'),u:on(t,'u'),z:z?+z[1]:0,c:col((t.match(/<color [^>]*>/)||[''])[0])};};
  var fill=function(t,dx){var fg=(t.match(/<fgColor[^>]*>/)||[''])[0],bg=(t.match(/<bgColor[^>]*>/)||[''])[0];if(dx)return col(bg)||col(fg);return /patternType="solid"/.test(t)?col(fg):'';};
  var side=function(t,k){var m=t.match(new RegExp('<'+k+' style="([^"]*)"[^>]*?(?:/>|>([\\s\\S]*?)</'+k+'>)'));if(!m)return null;return {w:/medium/.test(m[1])?1.6:/thick|double/.test(m[1])?2.2:/hair/.test(m[1])?.4:.8,c:col((m[2]||'').match(/<color[^>]*>/)?(m[2]||'').match(/<color[^>]*>/)[0]:'')||'#000000'};};
  var bor=function(t){return {l:side(t,'left'),r:side(t,'right'),t:side(t,'top'),b:side(t,'bottom')};};
  var nf={};(x.match(/<numFmt [^>]*>/g)||[]).forEach(function(t){nf[at(t,'numFmtId')]=at(t,'formatCode');});
  var Fo=part('fonts','font').map(font),Fi=part('fills','fill').map(function(t){return fill(t);}),Bo=part('borders','border').map(bor);
  return {X:part('cellXfs','xf').map(function(t){
      var h=t.match(/<xf [^>]*>/)[0],al=(t.match(/<alignment[^>]*>/)||[''])[0],n=at(h,'numFmtId');
      return {f:Fo[+at(h,'fontId')]||{z:11},bg:Fi[+at(h,'fillId')]||'',b:Bo[+at(h,'borderId')]||{},n:nf[n]||FMT[n]||'General',h:at(al,'horizontal')||'',v:at(al,'vertical')||'bottom',w:at(al,'wrapText')==='1',ind:+at(al,'indent')||0};}),
    D:part('dxfs','dxf').map(function(t){var f=(t.match(/<font>[\s\S]*?<\/font>/)||[''])[0],b=(t.match(/<fill>[\s\S]*?<\/fill>/)||[''])[0];return {f:f?font(f):null,bg:b?fill(b,true):''};})};}
function open(u,edits){
  var F=unzip(u),L=sheetsOf(F),SS=readStrings(F);
  W={F:F,L:L,S:{},gen:1,ix:{},st:readStyles(F),E:{},A:{},O:{},X:{},M:(edits&&edits._)||{}};
  L.forEach(function(s){W.S[s.name]=readSheet(F,s,SS);});
  Object.keys(edits||{}).forEach(function(s){if(s!=='_')Object.keys(edits[s]).forEach(function(a){put(s,a,edits[s][a]);});});
  return W;}
/* a change: {v:value} or {f:formula}. Kept beside the file, never in it */
function put(s,a,e){if(!W.S[s])return;setC(s,a,e);(W.E[s]=W.E[s]||{})[a]=e;}
function setC(s,a,e){
  var S=W.S[s];if(!S)return;var c=S.C[a];if(!c){c=S.C[a]={s:0,v:null};var p=sp(a);if(p.r>S.mr)S.mr=p.r;if(p.c>S.mc)S.mc=p.c;}
  delete c.ast;if(e.f!==undefined){c.f=e.f;}else{delete c.f;c.v=e.v;}W.gen++;}

/* ════ THE PLATFORM'S OWN FIGURES ════════════════════════════════════════
   v135: what the Platform knows is worked out again every time a month is
   opened and laid over the workbook. It is never saved while the month is
   open, so it cannot go stale. What somebody typed always wins, nil too, and
   closing the month writes the figures down for good.
   W.M  {on, rolled, closed}  kept with the edits, under "_"
   W.A  {sheet:{cell:{v,k,why}}}  k: p Platform, l same as last month, b carried
   W.X  every figure the Platform has, used or not, for the list on screen */
var SUF={'LAZ9999':'LAS','CC0100':'CC0100'};
function suf(code){return SUF[code]||code.slice(0,3);}
var SALE={Construction:'1000>100',Fabrication:'1000>120','Laser Cutting':'1000>150','Mining Supplies':'1000>200',Motors:'1000>300',Pumps:'1000>310',TMM:'1000>400','Wear Protection':'1000>500'};
var BUY={Construction:'2000>100',Fabrication:'2000>110','Laser Cutting':'2000>120','Mining Supplies':'2000>130',Motors:'2000>140',Pumps:'2000>150',TMM:'2000>160','Wear Protection':'2000>200'};
var HEADS={FABRICATION:'Fabrication','WEAR PROTECTION':'Wear Protection',PUMPS:'Pumps',MOTORS:'Motors',CONSTRUCTION:'Construction','LASER CUTTING MACHINE':'Laser Cutting',TMM:'TMM','MINING SUPPLIES':'Mining Supplies'};
/* a slip or order on a unit itself goes to the account its words point at */
var WORDS=[[/diesel|petrol|\bfuel\b|engine oil/i,'3100>140'],[/toll/i,'3100>160'],[/\bppe\b|safety (boot|shoe)|glove|overall|hard ?hat|goggle|earplug/i,'3100>170'],[/clean|detergent|toilet/i,'3100>100'],[/medical|induction/i,'3100>130'],
  [/courier|transport|freight/i,'2000>400'],[/electric|eskom/i,'3400>110'],[/insur/i,'3700>200'],[/licen[cs]e/i,'3700>300'],[/stationer|printing|cartridge|toner/i,'3700>380'],[/telephone|airtime|cell ?phone/i,'3700>480'],[/accommodation|lodge|guest ?house/i,'3700>260'],[/repair|service|maint|spares?/i,'3100>180']];
var SAME=['3500>040','3500>050','3700>180','3700>200','4000>100'];   /* rent, insurance and depreciation stay the same from month to month */
function unitOf(b){var k=normBU(b);return Object.keys(UNITS).filter(function(u){return normBU(u)===k;})[0]||'';}
function rc(v){return Math.round(v*100)/100;}
function rowsIx(){
  if(W.rx)return W.rx;var D=W.S.Datasheet.C,X={};
  for(var r=7;r<=W.S.Datasheet.mr;r++){var a=D['A'+r]&&D['A'+r].v,u=D['D'+r]&&D['D'+r].v;if(a===null||a===undefined||a==='')continue;a=String(a);var k=a.indexOf('>')>0?u+'|'+a:a;if(!X[k])X[k]=r;}
  return (W.rx=X);}
function clientName(ref,txt){var o=findOrder(ref),c=o&&window.SALES&&SALES.clientOf?SALES.clientOf(o):null;return (c&&c.name)||txt||(o&&o.client)||'Client not given';}
function facts(y,m){
  var P=y+'-'+String(m).padStart(2,'0'),T={},out={unit:T,left:{}},U=function(u){return T[u]=T[u]||{sale:0,buy:0,lab:0,hrs:0,cl:{},su:{},run:{}};};
  var add=function(o,k,v){o[k]=(o[k]||0)+v;},lost=function(b,w,v){b=b||'No business unit';var L=out.left[b]=out.left[b]||{};add(L,w,v);};
  invs.forEach(function(i){if(perOf(i.invoiced_date)!==P)return;var v=num(i.order_val),u=unitOf(i.bu||(findOrder(i.job_ref)||{}).bu);if(!u||!SALE[u])return lost(i.bu,'invoiced',v);U(u).sale+=v;add(U(u).cl,clientName(i.job_ref,i.client),v);});
  /* the same lines, and the same month, as the Budget tab counts */
  var buy=function(bu,v,sup,txt,run){var u=unitOf(bu);if(!u)return lost(bu,'bought',v);if(run||u==='Corporate'){var a='3100>120';WORDS.some(function(w){if(w[0].test(txt)){a=w[1];return true;}return false;});if(!rowsIx()[UNITS[u]+'|'+a])a='3100>120';var z=U(u).run[a]=U(u).run[a]||{v:0,su:{}};z.v+=v;add(z.su,sup,v);}else{U(u).buy+=v;add(U(u).su,sup,v);}};
  plines.forEach(function(l){var v=lineCost(l),d=l.po_date||l.inv_date||'';if(!(v>0)||perOf(d)!==P)return;buy(l.bu||(findOrder(l.job_ref)||{}).bu,v,String(l.supplier||'Supplier not given').trim(),(l.descr||'')+' '+(l.supplier||''),isRunning(l));});
  handIdx().rows.forEach(function(p){if(perOf(p.ordered)!==P)return;buy(p.bu||(findOrder(p.job_ref)||{}).bu,num(p.amount),String(p.supplier||'Supplier not given').trim(),p.descr||'',false);});
  if(window.STORES)STORES.moved().forEach(function(x){if(perOf(x.date)!==P||!x.value)return;buy(x.job_ref?(findOrder(x.job_ref)||{}).bu||x.bu:x.bu,x.value,'Own stores','',!x.job_ref);if(out.left.Stock)out.left.Stock.bought-=x.value;});
  labourIn(y,m-1,'').forEach(function(r){var u=unitOf(r.bu);if(!u)return lost(r.bu,'labour',r.hours*r.rate);U(u).lab+=r.hours*r.rate;U(u).hrs+=r.hours;});
  return out;}
function listed(o){return Object.keys(o).filter(function(k){return Math.abs(o[k])>=.5;}).sort(function(a,b){return o[b]-o[a];}).map(function(k){return k+' '+R(o[k]);}).join('; ');}
/* may this cell be filled? Not over a typed figure, a formula, or, in a
   workbook that was uploaded, over anything that is already in it */
function free(s,a){
  var e=W.E[s]&&W.E[s][a];if(e&&!e.a)return false;if(W.M.rolled)return true;
  var o=W.O[s]&&W.O[s][a]!==undefined?W.O[s][a]:W.S[s].C[a];return !o||(o.f===undefined&&(o.v===null||o.v===undefined||o.v===0||o.v===''));}
function auto(s,a,v,k,why,lab){
  var S=W.S[s];if(!S)return;var c=S.C[a],O=W.O[s]=W.O[s]||{},src=O[a]!==undefined?O[a]:c;
  if(src&&src.f!==undefined&&!plain(src.f)&&s!=='WIP')return;
  (W.X[s]=W.X[s]||{})[a]={v:v,k:k,why:why,lab:lab};if(!free(s,a))return;
  if(O[a]===undefined)O[a]=c?Object.assign({},c):null;
  setC(s,a,{v:v});(W.A[s]=W.A[s]||{})[a]={v:v,k:k,why:why};}
function undoAuto(){Object.keys(W.O).forEach(function(s){Object.keys(W.O[s]).forEach(function(a){if(W.E[s]&&W.E[s][a])return;var o=W.O[s][a];if(o){delete o.ast;W.S[s].C[a]=o;}else delete W.S[s].C[a];});});W.O={};W.A={};W.X={};W.gen++;}
function eomS(y,m){return y+'-'+String(m).padStart(2,'0')+'-'+String(new Date(y,m,0).getDate()).padStart(2,'0');}
/* what is in an open job at the end of a month, less the part that is invoiced */
function wipNow(y,m){
  var to=eomS(y,m),L={},by={},first=function(a){for(var i=0;i<a.length;i++){var d=String(a[i]||'').slice(0,10);if(/^\d{4}-\d\d-\d\d$/.test(d))return d;}return '';};
  invs.forEach(function(i){if(first([i.invoiced_date])<=to)by[normRef(i.job_ref)]=(by[normRef(i.job_ref)]||0)+num(i.order_val);});
  var lab={};mx().rows.forEach(function(r){if(r.job_ref&&r.date<=to){var k=normRef(r.job_ref);lab[k]=(lab[k]||0)+r.hours*r.rate;}});
  orders.forEach(function(o){
    var k=normRef(o.ref),inv=by[k]||0,val=num(o.order_val);if(!k||o.status==='Cancelled')return;
    var open=!(o.invoiced&&(inv>0||!invs.some(function(i){return sameRef(i.job_ref,o.ref);})))&&!(val>0&&inv>=val-1),part=open?(val>0?Math.max(0,1-Math.max(0,inv)/val):1):0;
    var mat=jobLines(o.ref).reduce(function(a,l){return a+(first([l.po_date,l.inv_date,l.created_at])<=to?lineCost(l):0);},0)+handPOs(o.ref).reduce(function(a,p){return a+(first([p.ordered,p.created_at])<=to?num(p.amount):0);},0)+(window.STORES?STORES.onJob(o.ref,to):0);
    L[k]={o:o,mat:rc(mat*part),lab:rc((lab[k]||0)*part),open:open};});
  return L;}
function wipBlocks(){
  var C=W.S.WIP.C,B=[];
  for(var r=3;r<=W.S.WIP.mr;r++){var t=C['D'+r]&&String(C['D'+r].v||'').trim().toUpperCase(),u=HEADS[t],q=C['E'+r];if(!u||!q||!q.f)continue;
    var f=q.f,one=f.match(/^\$?E\$?(\d+)$/);if(one&&C['E'+one[1]])f=C['E'+one[1]].f||'';var z=f.match(/SUM\(E(\d+):E(\d+)\)/),ex=[];f.replace(/\+E(\d+)/g,function(a,n){ex.push(+n);return a;});if(z)B.push({u:u,a:+z[1],b:+z[2],ex:ex});}
  return B;}
function fillWip(y,m){
  if(!W.S.WIP||!W.M.rolled)return;var N=wipNow(y,m),C=W.S.WIP.C,txt=function(r){return C['D'+r]?String(C['D'+r].v===null||C['D'+r].v===undefined?'':C['D'+r].v).trim():'';},seen={};
  var B=wipBlocks(),mm=function(t){var x=t.match(/MM\s?-?\d{2,6}/i);return x?normRef(x[0].replace(/[\s-]/g,'')):'';};
  B.forEach(function(b){for(var r=b.a;r<=b.b;r++){var k=mm(txt(r));if(!k||!N[k])continue;
      auto('WIP','E'+r,seen[k]?0:N[k].open?N[k].mat:0,'p',seen[k]?'The job is on a line above':N[k].open?'Material on the job that is not invoiced yet':'Invoiced, so no longer work in progress',b.u+', '+N[k].o.ref);seen[k]=1;}});
  B.forEach(function(b){
    var L=Object.keys(N).filter(function(k){return !seen[k]&&N[k].mat>0&&unitOf(N[k].o.bu)===b.u;}).sort(function(x,z){return N[z].mat-N[x].mat;}),gap=[],lab=0,lr=0;
    for(var r=b.a;r<=b.b;r++){var e=C['E'+r];if(!txt(r)&&!(e&&(e.f!==undefined||e.v)))gap.push(r);}
    for(r=b.a;r<=Math.max.apply(null,[b.b].concat(b.ex));r++)if(/^labour$/i.test(txt(r)))lr=r;
    var over=L.length>gap.length?L.splice(Math.max(0,gap.length-1)):[];
    L.forEach(function(k,i){auto('WIP','D'+gap[i],N[k].o.ref+' '+(N[k].o.client||'')+(N[k].o.type?' - '+String(N[k].o.type).slice(0,50):''),'p','Open job on the Platform',b.u+', '+N[k].o.ref);auto('WIP','E'+gap[i],N[k].mat,'p','Material on the job that is not invoiced yet',b.u+', '+N[k].o.ref);});
    var ov=over.reduce(function(a,k){return a+N[k].mat;},0);
    if(ov&&gap.length){var g0=gap[gap.length-1];auto('WIP','D'+g0,'Other open jobs ('+over.length+')','p','There are more jobs than lines',b.u+', other jobs');auto('WIP','E'+g0,rc(ov),'p',over.map(function(k){return N[k].o.ref;}).join(', '),b.u+', other jobs');}
    else if(ov)W.noRoom=(W.noRoom||0)+ov;
    Object.keys(N).forEach(function(k){if(unitOf(N[k].o.bu)===b.u)lab+=N[k].lab;});
    if(lr&&lab>0)auto('WIP','E'+lr,rc(lab),'p','Hours booked on jobs that are not invoiced yet',b.u+', labour in progress');});
  for(var r=3;r<=W.S.WIP.mr;r++)if(/^steel stock/i.test(txt(r))&&window.STORES){var v=STORES.valueAt(eomS(y,m));if(v>0)auto('WIP','E'+r,v,'p','Value of the stores at the end of the month','Stock in the stores');}}
function fill(){
  W.left={};W.noRoom=0;if(!W.M.on||W.M.closed)return;
  var d=unser(val('Datasheet','E3')),y=d.y,m=d.m,X=rowsIx(),col=n2c(4+m),prev=m>1?n2c(3+m):'',G=facts(y,m);W.left=G.left;
  carry();
  var D=function(u,acc,v,k,why,lab){var r=X[acc.indexOf('>')>0?UNITS[u]+'|'+acc:acc];if(!r)return false;var b=acc.indexOf('>')>0?val('Datasheet','B'+r):lab;auto('Datasheet',col+r,rc(v),k,why,u+', '+(b||acc));return true;};
  Object.keys(UNITS).forEach(function(u){
    var t=G.unit[u]||{sale:0,buy:0,lab:0,hrs:0,cl:{},su:{},run:{}},z=suf(UNITS[u]);
    if(SALE[u]&&t.sale)D(u,SALE[u],-t.sale,'p','Client invoices on the Finance tab');if(BUY[u]&&t.buy)D(u,BUY[u],t.buy,'p','Orders, slips and stores on the unit\u2019s jobs, as on the Budget tab');
    Object.keys(t.run).forEach(function(a){D(u,a,t.run[a].v,'p','Bought for the unit itself: '+listed(t.run[a].su));});
    if(t.lab)D(u,'3050>000',t.lab,'p','Hours booked at the labour rates. Payroll has the exact split');
    if(t.hrs)D(u,'EM020'+z,Math.round(t.hrs*100)/100,'p','Hours booked per day','hours worked');
    var n=lrates.filter(function(r){return r.active&&unitOf(r.bu)===u;}).length;if(n)D(u,'EM010'+z,n,'p','People on the Labour Rates tab','employees');
    if(prev)SAME.forEach(function(a){var r=X[UNITS[u]+'|'+a];if(!r||t.run[a])return;var v=val('Datasheet',prev+r);if(typeof v==='number'&&v)D(u,a,v,'l','Same as last month, until somebody changes it');});
    /* who it was, in the comments of the main page */
    var M=W.S['Mine Minerals'];if(M)[[SALE[u],t.cl],[BUY[u],t.su]].forEach(function(q){var x=q[0]&&listed(q[1]);if(!x)return;for(var r=9;r<=90;r++)if(M.C['A'+r]&&M.C['A'+r].v===q[0]){auto('Mine Minerals','I'+r,x,'p','Who it was',u+', comment');break;}});});
  fillWip(y,m);}
/* the month before can still change while this one is open */
function carry(){
  var P=W.prev;if(!P)return;
  Object.keys(P.D).forEach(function(a){var c=W.S.Datasheet.C[a],v=c&&(c.f===undefined||plain(c.f))?val('Datasheet',a)||0:null;if(typeof v!=='number'||Math.abs(v-P.D[a])<.004)return;auto('Datasheet',a,P.D[a],'b','Changed in '+fdMon(P.p)+' after this month was started',fdMon(P.p));});
  if(W.S.WIP)Object.keys(P.W).forEach(function(r){var a='F'+r,c=W.S.WIP.C[a],v=c&&typeof val('WIP',a)==='number'?val('WIP',a):0;if(c&&c.f!==undefined&&!plain(c.f)&&!/^\$?G/.test(c.f))return;if(Math.abs(v-P.W[r])>.004)auto('WIP',a,P.W[r],'b','Changed in '+fdMon(P.p)+' after this month was started',fdMon(P.p));});}
function snap(p){
  var m=+p.slice(5),D=W.S.Datasheet.C,O={p:p,D:{},W:{}};
  for(var c=5;c<=4+m;c++)for(var r=7;r<=W.S.Datasheet.mr;r++){var a=n2c(c)+r,q=D[a];if(!q||(q.f!==undefined&&!plain(q.f)))continue;var v=val('Datasheet',a);if(typeof v==='number')O.D[a]=v;}
  if(W.S.WIP)for(r=3;r<=W.S.WIP.mr;r++){q=W.S.WIP.C['E'+r];if(!q||(q.f!==undefined&&!plain(q.f)))continue;v=val('WIP','E'+r);if(typeof v==='number')O.W[r]=v;}
  return O;}
/* a stored pack, ready to read: its file, what was typed, last month, the Platform */
function parsed(p){var E=p.edits;if(typeof E==='string'){try{E=JSON.parse(E);}catch(x){E={};}}return E||{};}
function ready(p){
  var E=parsed(p),M=E._||{},y=+p.period.slice(0,4),m=+p.period.slice(5),q=m>1?y+'-'+String(m-1).padStart(2,'0'):'',b=M.on&&M.rolled&&!M.closed&&q&&list.filter(function(x){return x.period===q;})[0];
  return (b?dbGetAll('review_packs','id=eq.'+encodeURIComponent(b.id)):Promise.resolve([])).then(function(r){
    var hold=W,sn=null,x=r&&r[0];if(x)try{open(b64d(x.file),parsed(x));fill();sn=snap(x.period);}catch(e){console.warn('last month:',e&&e.message);}
    W=hold;open(b64d(p.file),E);W.prev=sn;fill();return W;});}
function refill(){if(!W||W.M.closed||!W.M.on)return;undoAuto();fill();}

function period(){var v=val('Datasheet','E3');if(typeof v!=='number')return '';var d=unser(v);return d.y+'-'+String(d.m).padStart(2,'0');}

/* ── taking the hidden sheets out ────────────────────────────────────── */
function strip(u,keep){
  var F=unzip(u),L=sheetsOf(F),K=L.filter(function(s){return keep.indexOf(s.name)>=0;}),gone=L.filter(function(s){return K.indexOf(s)<0;}),x=txt(F,'xl/workbook.xml');
  var names=K.map(function(s){return s.name;}),used={},dead={};
  /* a formula that reaches a sheet that is going, or another file, keeps its last figure */
  var bad=function(f){try{TOK.lastIndex=0;return toks(f).some(function(t){if(t[t.length-1]!=='!'||t[0]==='#')return false;var n=t[0]==="'"?t.slice(1,-2).replace(/''/g,"'"):t.slice(0,-1);return names.indexOf(n)<0;});}catch(e){return /\[\d+\]/.test(f);}};
  K.forEach(function(s){
    var sh={},t=txt(F,s.path).replace(CELL,function(all,h,b){
      if(!b)return all;var f=b.match(/<f([^>]*?)(?:\/>|>([\s\S]*?)<\/f>)/);
      if(f){var si=at(f[1],'si'),kill;if(at(f[1],'t')==='shared'){if(f[2])sh[si]=bad(unx(f[2]));kill=sh[si];}else kill=f[2]&&bad(unx(f[2]));
        if(kill){b=b.replace(f[0],'');all='<c '+h+'>'+b+'</c>';}}
      if(at(h,'t')==='s'){var v=b.match(/<v>(\d+)<\/v>/);if(v)used[v[1]]=1;}
      return all;});
    F[s.path]=TE.encode(t);});
  /* the parts only the removed sheets used */
  var reach={},walk=function(p){if(reach[p]||!F[p])return;reach[p]=1;var i=p.lastIndexOf('/'),r=p.slice(0,i+1)+'_rels/'+p.slice(i+1)+'.rels';if(F[r]){reach[r]=1;var R=rels(F,p);Object.keys(R).forEach(function(k){walk(R[k].t);});}};
  var wr=txt(F,'xl/_rels/workbook.xml.rels').replace(/<Relationship [^>]*>/g,function(t){
    var id=at(t,'Id'),ty=at(t,'Type')||'';return gone.some(function(s){return s.rid===id;})||/externalLink$|calcChain$|\/person$/.test(ty)?'':t;});
  F['xl/_rels/workbook.xml.rels']=TE.encode(wr);
  reach['[Content_Types].xml']=reach['_rels/.rels']=1;walk('xl/workbook.xml');
  F['_rels/.rels']=TE.encode(txt(F,'_rels/.rels').replace(/<Relationship [^>]*>/g,function(t){return /officeDocument"$|relationships\/officeDocument$/.test(at(t,'Type'))?t:'';}));
  Object.keys(F).forEach(function(p){if(!reach[p]){dead['/'+p]=1;delete F[p];}});
  F['[Content_Types].xml']=TE.encode(txt(F,'[Content_Types].xml').replace(/<Override [^>]*>/g,function(t){return dead[at(t,'PartName')]?'':t;}));
  /* the words of the removed sheets go too, and the places stay so the numbering holds */
  if(F['xl/sharedStrings.xml']){var n=-1;F['xl/sharedStrings.xml']=TE.encode(txt(F,'xl/sharedStrings.xml').replace(/<si>[\s\S]*?<\/si>|<si\/>/g,function(t){n++;return used[n]?t:'<si><t></t></si>';}));}
  var ix={};L.forEach(function(s,i){var j=K.indexOf(s);if(j>=0)ix[i]=j;});
  x=x.replace(/<sheet [^>]*>/g,function(t){return names.indexOf(at(t,'name'))<0?'':t;}).replace(/<externalReferences>[\s\S]*?<\/externalReferences>/,'')
    .replace(/<definedName ([^>]*)>([\s\S]*?)<\/definedName>/g,function(t,h,f){var l=at(h,'localSheetId');if(l!==null){if(ix[l]===undefined)return '';t=t.replace('localSheetId="'+l+'"','localSheetId="'+ix[l]+'"');}return bad(unx(f))||/#REF!/.test(f)?'':t;})
    .replace(/<definedNames>\s*<\/definedNames>/,'').replace(/<mc:AlternateContent[\s\S]*?<\/mc:AlternateContent>/,'').replace(/ (?:firstSheet|activeTab)="\d+"/g,'');
  F['xl/workbook.xml']=TE.encode(x);
  K.forEach(function(s,i){if(i)F[s.path]=TE.encode(txt(F,s.path).replace(/ tabSelected="1"/,''));});
  return zip(F);}

/* ── and writing it out again, changes and figures included ──────────── */
function build(){
  var F={};Object.keys(W.F).forEach(function(p){F[p]=W.F[p];});
  W.L.forEach(function(s){
    var S=W.S[s.name],E=Object.assign({},W.A[s.name],W.E[s.name]),left={},x=txt(F,s.path);Object.keys(E).forEach(function(a){left[a]=1;});
    var body=function(a){
      var c=S.C[a],v=val(s.name,a),t='',o='';
      if(c.f!==undefined)o='<f>'+enx(c.f)+'</f>';
      if(v instanceof Err){t='e';o+='<v>'+v.e+'</v>';}
      else if(typeof v==='string'){if(c.f!==undefined){t='str';o+='<v>'+enx(v)+'</v>';}else if(v!==''){t='inlineStr';o='<is><t xml:space="preserve">'+enx(v)+'</t></is>';}}
      else if(typeof v==='boolean'){t='b';o+='<v>'+(v?1:0)+'</v>';}
      else if(typeof v==='number')o+='<v>'+v+'</v>';
      return {t:t,o:o};};
    var wr=function(a,h){var b=body(a);h=h.replace(/ ?t="[^"]*"/,'');return '<c '+h+(b.t?' t="'+b.t+'"':'')+(b.o?'>'+b.o+'</c>':'/>');};
    /* a shared formula is written out in full wherever one is, so a changed cell cannot orphan the rest */
    x=x.replace(CELL,function(all,h,b){
      var a=at(h,'r');if(left[a]){delete left[a];return wr(a,h);}
      if(b&&b.indexOf('<f')>=0&&S.C[a].f!==undefined)return wr(a,h);return all;});
    Object.keys(left).forEach(function(a){           /* a cell that was not there before */
      var p=sp(a),c='<c r="'+a+'"',row=new RegExp('(<row [^>]*?\\br="'+p.r+'"[^>]*?)(/>|>([\\s\\S]*?)</row>)'),m=x.match(row);if(!m)return;
      var cell=wr(a,'r="'+a+'"'),inner=m[3]||'',out='',done=false;
      inner=inner.replace(CELL,function(all,h){if(!done&&sp(at(h,'r')).c>p.c){done=true;return cell+all;}return all;});if(!done)inner+=cell;
      x=x.replace(row,function(q,h){return h+'>'+inner+'</row>';});});
    F[s.path]=TE.encode(x);});
  var w=txt(F,'xl/workbook.xml');
  w=/<calcPr[^>]*>/.test(w)?w.replace(/<calcPr[^>]*>/,'<calcPr calcId="191029" fullCalcOnLoad="1"/>'):w.replace('</workbook>','<calcPr fullCalcOnLoad="1"/></workbook>');
  F['xl/workbook.xml']=TE.encode(w);
  return zip(F);}

/* ── what a cell looks like ──────────────────────────────────────────── */
function seen(s,a,fmt){
  var c=W.S[s].C[a];if(!c)return {t:''};var v=val(s,a);
  if(v===0&&/^I\d/.test(a)&&c.f&&/^[^()+*\/-]+![A-Z]+\d+$/.test(c.f))return {t:''};   /* a comment linked to an empty one */
  return show(v,fmt);}
function show(v,fmt){
  if(v===null||v===undefined)return {t:''};
  if(v instanceof Err)return v.e==='#DIV/0!'?{t:''}:{t:v.e,e:1};   /* a percentage of nothing yet */
  if(typeof v==='boolean')return {t:v?'TRUE':'FALSE'};
  if(typeof v==='string')return {t:v,s:1};
  var red=/\[Red\]/i.test(fmt.split(';')[v<0?1:0]||''),t;
  try{t=XLSX.SSF.format(fmt,v);}catch(e){t=String(Math.round(v*100)/100);}
  return {t:t.trim(),r:red&&v<0,n:1};}
function look(s,a,c){
  var X=W.st.X[c?c.s:0]||W.st.X[0],o={f:X.f,bg:X.bg,b:X.b,h:X.h,v:X.v,w:X.w,n:X.n,ind:X.ind},S=W.S[s],p=null;
  if(!S.cf.length)return o;
  p=sp(a);
  S.cf.some(function(r){
    var z=null;r.ar.forEach(function(q){if(!z&&p.r>=q[0].r&&p.r<=q[1].r&&p.c>=q[0].c&&p.c<=q[1].c)z=1;});if(!z||r.dxf===null)return false;
    var o0=r.ar[0][0];r.ar.forEach(function(q){o0={r:Math.min(o0.r,q[0].r),c:Math.min(o0.c,q[0].c)};});
    var q=r.f.map(function(f){try{return ev(parse(shift(f,p.r-o0.r,p.c-o0.c)),s);}catch(e){return new Err('x');}}),v=val(s,a),hit=false;
    if(q.some(function(y){return y instanceof Err;})||v instanceof Err)return false;
    if(r.type==='expression')hit=!!q[0];
    else if(r.type==='cellIs'){v=v===null?0:v;var k=q[0]===null?0:q[0];if(typeof v!==typeof k)return false;hit={greaterThan:v>k,lessThan:v<k,equal:v===k,notEqual:v!==k,greaterThanOrEqual:v>=k,lessThanOrEqual:v<=k,between:v>=k&&v<=q[1],notBetween:v<k||v>q[1]}[r.op];}
    if(!hit)return false;var D=W.st.D[+r.dxf];if(!D)return false;if(D.bg)o.bg=D.bg;if(D.f)o.f={b:D.f.b||o.f.b,i:D.f.i||o.f.i,u:o.f.u,z:o.f.z,c:D.f.c||o.f.c};return true;});
  return o;}
/* the sheet as rows and columns that are showing; used for the screen and the PDF */
function grid(s){
  var S=W.S[s],cw={},c,r,cols=[],rows=[],c0=1e9,c9=0,r0=1e9,r9=0;
  for(c=1;c<=S.mc;c++){var k=null;S.cols.forEach(function(z){if(c>=z.a&&c<=z.b)k=z;});cw[c]=k&&k.h?0:Math.round((k&&k.w?k.w:S.dw)*7+5);}
  var dsRows=s==='Datasheet'?dsOf(unit):null;
  Object.keys(S.C).forEach(function(a){var q=S.C[a];var X=W.st.X[q.s]||{};if((q.v===null||q.v==='')&&q.f===undefined&&!X.bg&&!(X.b&&(X.b.l||X.b.r||X.b.t||X.b.b)))return;var p=sp(a);if(!cw[p.c]||(S.R[p.r]&&S.R[p.r].x))return;
    if(p.c<c0)c0=p.c;if(p.c>c9)c9=p.c;if(p.r<r0)r0=p.r;if(p.r>r9)r9=p.r;});
  if(S.chart){c9=Math.max(c9,S.chart.b.c);r9=Math.max(r9,S.chart.b.r);}
  for(c=c0;c<=c9;c++)if(cw[c]||cw[c]===undefined)cols.push({c:c,w:cw[c]||Math.round(S.dw*7+5)});
  for(r=r0;r<=r9;r++){var q=S.R[r];if(q&&q.x)continue;if(dsRows&&!dsRows[r])continue;rows.push({r:r,h:(q&&q.h)||S.dh});}
  var span={},skip={};
  S.merge.forEach(function(m){var cs=cols.filter(function(z){return z.c>=m[0].c&&z.c<=m[1].c;}),rs=rows.filter(function(z){return z.r>=m[0].r&&z.r<=m[1].r;});if(!cs.length||!rs.length)return;
    var A=n2c(cs[0].c)+rs[0].r;span[A]={c:cs.length,r:rs.length,src:n2c(m[0].c)+m[0].r};rs.forEach(function(y){cs.forEach(function(z){var a=n2c(z.c)+y.r;if(a!==A)skip[a]=1;});});});
  return {S:S,cols:cols,rows:rows,span:span,skip:skip};}
/* the Datasheet is 2 600 rows: one unit at a time */
function dsOf(u){
  var S=W.S.Datasheet,o={},hold=[],r,sx=suf(u);
  for(r=1;r<=6;r++)o[r]=1;
  for(r=7;r<=S.mr;r++){var a=S.C['A'+r]&&S.C['A'+r].v,d=S.C['D'+r]&&S.C['D'+r].v;
    if(a===null||a===undefined||a===''){hold.push(r);if(hold.length>3)hold.shift();continue;}
    a=String(a);var mine=a.indexOf('>')>0?d===u:a.slice(-sx.length)===sx;
    if(mine){hold.forEach(function(h){o[h]=1;});o[r]=1;}hold=[];}
  return o;}

/* ── on the screen ───────────────────────────────────────────────────── */
function cssOf(o,t){
  var h=o.h&&o.h!=='general'?o.h:t.n?'right':t.e||!t.s&&t.t?'center':'left',c=t.r?'#FF0000':o.f.c;
  var bd=function(k,z){return z?';border-'+k+':'+Math.max(1,Math.round(z.w*1.1))+'px solid '+z.c:'';};
  return 'font-size:'+((o.f.z||11)*1.333).toFixed(1)+'px'+(o.f.b?';font-weight:700':'')+(o.f.i?';font-style:italic':'')+(o.f.u?';text-decoration:underline':'')+(c?';color:'+c:'')+(o.bg?';background:'+o.bg:'')
   +';text-align:'+(h==='centerContinuous'?'center':h==='fill'||h==='justify'?'left':h)+';vertical-align:'+(o.v==='center'?'middle':o.v==='top'?'top':'bottom')+(o.w?';white-space:normal;word-break:break-word':'')+(o.ind?';padding-left:'+(o.ind*9+3)+'px':'')
   +bd('left',o.b.l)+bd('right',o.b.r)+bd('top',o.b.t)+bd('bottom',o.b.b);}
/* ── on the screen: the workbook's own grid in the platform's clothes ───
   Every row, column and figure stays where the workbook has it. Only the font,
   colours, spacing and the way a figure is written are the platform's. The
   Excel and PDF downloads do not come through here and keep the workbook's look. */
function bare(n){return String(n).replace(/"[^"]*"|\[[^\]]*\]/g,'');}
function isDate(n){return /[ymd]/i.test(bare(n));}
function moneyFrom(s){
  if(s==='Balancesheet'||s==='WIP'||s==='Capex')return 1;if(s==='Dashboard')return 39;if(s==='Assets'||s==='Datasheet')return 1;
  var C=W.S[s].C;for(var r=1;r<=W.S[s].mr;r++)for(var c=3;c<=4;c++){var q=C[n2c(c)+r];if(q&&/^financial report/i.test(String(q.v||'')))return r;}
  return 1e9;}
function isMoney(s,r,c,n,from){
  if(r<from||/%/.test(n))return false;
  if(s==='Dashboard')return r<=73;
  if(s==='Assets')return c>=10&&/0\.00/.test(n);
  if(s==='Datasheet')return String(val(s,'A'+r)||'').indexOf('>')>0;
  return c>4||s==='Balancesheet';}
function written(s,a,t,n,from){
  var v=val(s,a),p=sp(a);if(typeof v!=='number')return t.t;
  if(isDate(n)){var d=unser(v);return /d/i.test(bare(n))&&v>20000?fd(d.y+'-'+('0'+d.m).slice(-2)+'-'+('0'+d.d).slice(-2)):t.t;}
  var two=/0\.00/.test(n);if(Math.abs(v)<(two?.005:.5)&&!/%/.test(n))return /[#,_]/.test(n)?'\u2013':t.t;
  if(isMoney(s,p.r,p.c,n,from))return two?R2(v):R(v);
  var x=t.t.replace(/[()\s]/g,'').replace(/^-/,'').replace(/,/g,'\u00a0').replace('.',',');return (v<0?'-':'')+x;}
function tone(bg){
  var q=[1,3,5].map(function(i){return parseInt(String(bg).substr(i,2),16);}),mx=Math.max.apply(null,q),mn=Math.min.apply(null,q);
  if(mx-mn<110)return '';if(q[0]===mx&&q[1]<110)return 'bad';if(q[1]===mx&&q[0]<160&&q[1]-q[2]>50)return 'good';if(q[0]>200&&q[1]>140&&q[2]<120)return 'warn';return '';}
function html(s){
  var G=grid(s),from=moneyFrom(s),H='',seenTitle=false,ch=G.S.chart,stick=window.innerWidth<820?0:s==='Datasheet'?3:s==='WIP'?4:0,at={},off=0,full=/^(Datasheet|WIP|Assets)$/.test(s);
  var cols=G.cols.map(function(c){return {c:c.c,w:c.w>330||(s==='WIP'&&c.c===4)?330:s==='Datasheet'&&c.c===3?190:s==='Dashboard'?(c.w>=62&&c.w<88?88:c.w>96&&c.c>3?96:c.w):c.w>=62&&c.w<96&&s!=='Assets'?96:c.w};}),W0=cols.reduce(function(a,c){return a+c.w;},0);
  cols.forEach(function(c){at[c.c]=off;off+=c.w;});
  G.rows.forEach(function(r){
    var L=[],text=false,line=false,bold=false,num=false,label='';
    G.cols.forEach(function(c){
      var a=n2c(c.c)+r.r;if(G.skip[a])return;var z=G.span[a],q=z?z.src:a,cell=G.S.C[q],o=look(s,q,cell),t=seen(s,q,o.n),x={q:q,z:z,o:o,t:t,c:c.c,w:t.t===''?'':written(s,q,t,o.n,from)};
      x.num=x.w!==''&&typeof val(s,q)==='number';L.push(x);
      if(x.w!=='')text=true;if(o.b.t||o.b.b)line=true;if(x.num&&!isDate(o.n)&&(c.c>4||s==='Balancesheet')){num=true;if(o.f.b)bold=true;}if(!x.num&&x.w&&!label)label=x.w;});
    var band=L.some(function(x){return x.o.bg&&!tone(x.o.bg)&&String(x.o.bg).toUpperCase()!=='#FFFFFF';});
    var hd=(s==='Balancesheet'&&r.r>2&&r.r<5)||(s==='Dashboard'&&(r.r===28||r.r===29||r.r===39))||(s==='WIP'&&r.r===2)||(s==='Datasheet'&&r.r===6);
    var cap=s==='Dashboard'&&r.r>=32&&r.r<74&&r.r!==39&&!num&&L.filter(function(x){return x.w;}).length>1;
    var tot=!band&&!hd&&num&&s!=='Dashboard'&&!(s==='Datasheet'&&r.r<7)&&(bold||/^(total|totals|net operating profit|net profit)/i.test(label.trim()));
    var inChart=ch&&r.r>=ch.a.r&&r.r<=ch.b.r,h=!text&&!(s==='Dashboard'&&line)&&!inChart&&!band?9:cap?20:Math.max(band||hd?28:inChart?22:27,0);
    H+='<tr data-r="'+r.r+'"'+(tot?' class="tot"':'')+' style="height:'+h+'px">';
    var rb=false,past=false;
    L.forEach(function(x){
      var tip='';
      var o=x.o,k=[],st='',T=o.bg?tone(o.bg):'',z=o.f.z||11,al=o.h&&o.h!=='general'?o.h:x.t.n||x.num?'right':'left',own=o.bg&&!T&&String(o.bg).toUpperCase()!=='#FFFFFF';
      if(al==='centerContinuous')al='center';if(al==='fill'||al==='justify')al='left';
      if(own||(hd&&(x.w||s==='Datasheet'||((s!=='Dashboard'||(r.r===28&&x.c>3&&x.c<23))&&(o.b.l||o.b.r)))&&!(s==='WIP'&&x.c<5))){if(z>=14&&own){k.push('sec');al='left';}else{k.push('hd');if(x.num||/^(budget|actual|variance|forecast)$/i.test(x.w.trim()))al=s==='Dashboard'||x.z&&x.z.c>1?'center':'right';else if(x.c>4)al='center';if(s==='Dashboard'&&r.r===28)al='left';}}
      else if(cap){k.push('cap');al='left';}
      else if(T){k.push('pill',T);}
      else if(x.num){k.push('n');if(x.w==='\u2013')k.push('nil');if(x.c<=3&&s!=='Balancesheet'&&s!=='Dashboard')k.push('no');}
      else if(x.w){
        if(z>=14||(z>=12&&r.r<4)){k.push(seenTitle?(s==='Dashboard'&&r.r>29?'grp':'sub'):'ttl');seenTitle=true;}
        else if(o.f.b&&!tot)k.push('grp');else if(x.c===9&&s!=='Datasheet'&&s!=='WIP'&&s!=='Assets')k.push('com');
        else if(/^(R|ZAR|No\.?|Hr'?s|CC0100|[A-Z]{3}9999)$/.test(x.w.trim()))k.push('no');}
      if(x.t.e)k.push('err');
      if(s==='Dashboard'&&x.num&&!T&&r.r>30&&r.r<74)k.push('pill','plain');
      var box=o.b.l||o.b.r||o.b.t||o.b.b;
      if(!own&&!hd&&!T&&k.indexOf('pill')<0){if(num&&!(s==='Dashboard'&&r.r<74)&&(x.w!==''||box||full||(tot&&x.c<=5&&past&&s!=='Balancesheet')))k.push('ln');if(s!=='Dashboard'){if(o.b.l&&!rb)k.push('bl');if(o.b.r)k.push('br');}if(s==='Dashboard'&&!x.w&&o.b.b&&!num&&!cap)k.push('ln');}
      if(o.w||k.indexOf('com')>=0)k.push('wr');if(o.ind)st=';padding-left:'+(10+o.ind*9)+'px';
      if(x.w&&x.c>1||x.c===3&&x.w)past=true;rb=!!o.b.r;
      if(x.c<=stick){k.push('stk');if(r.r>4){k.push('cut');if(x.w.length>22)tip=' title="'+esc(x.w)+'"';}if(x.c===stick)k.push('edge');st+=';left:'+at[x.c]+'px';}
      if((s==='Datasheet'&&(r.r===5||r.r===6))||(s==='WIP'&&r.r===2)){k.push('stt');st+=';top:'+(r.r===6?28:0)+'px';}if(W.E[s]&&W.E[s][x.q])k.push('rpE');if(W.M.on&&(x.w!==''||x.c===5||x.c===7)){var mk=mark(s,x.q);if(mk){k.push(mk.c);tip=' title="'+esc(mk.t)+'"';}}
      H+='<td data-a="'+x.q+'"'+(x.z?' colspan="'+x.z.c+'" rowspan="'+x.z.r+'"':'')+tip+' class="'+k.join(' ')+'" style="text-align:'+al+st+'">'+(x.w===''?'':'<span>'+esc(x.w)+'</span>')+'</td>';});
    H+='</tr>';});
  return {h:'<table class="rpT" style="width:'+W0+'px"><colgroup>'+cols.map(function(c){return '<col style="width:'+c.w+'px">';}).join('')+'</colgroup><tbody>'+H+'</tbody></table>',w:W0,cols:cols};}
function chartData(s){
  var C=W.S[s].chart;if(!C)return null;
  var R=function(f){var m=f.match(/^(?:'([^']+)'|([^!]+))!\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+))?$/);if(!m)return [];var o=[],n=m[1]||m[2];for(var r=+m[4];r<=+(m[6]||m[4]);r++)o.push([n,m[3]+r]);return o;};
  /* a series without a name of its own takes the heading over its figures */
  var above=function(a){if(!a)return '';var p=sp(a[1]);for(var k=0;k<3&&p.r-k>0;k++){var v=val(a[0],n2c(p.c)+(p.r-k));if(typeof v==='string'&&v)return v;}return '';};
  var ser=C.ser.map(function(x){return {n:x.n?R(x.n).map(function(a){return val(a[0],a[1]);})[0]||'':above(R(x.v)[0]),v:R(x.v).map(function(a){var v=val(a[0],a[1]);return typeof v==='number'?v:0;})};});
  var cat=R((C.ser[0]||{}).c||'').map(function(a){var c=W.S[a[0]].C[a[1]];return c?show(val(a[0],a[1]),(W.st.X[c.s]||{n:'General'}).n).t:'';});
  return {t:C.t,ser:ser,cat:cat,mx:Math.max.apply(null,[1].concat.apply([1],ser.map(function(x){return x.v;})))};}
var CC=['#1F4D78','#2B99D4','#8FA6BA','#C8891A'];
function drawChart(host,s){
  var C=W.S[s].chart;if(!C)return;var D=chartData(s),T=host.querySelector('table'),tr=function(r){return T.querySelector('tr[data-r="'+r+'"]');},G={cols:html(s).cols},x=0,w=0;
  G.cols.forEach(function(c){if(c.c<C.a.c)x+=c.w;else if(c.c<C.b.c)w+=c.w;});
  var A=tr(C.a.r),B=tr(C.b.r)||T.querySelector('tr:last-child');if(!A||!w)return;
  var y=A.offsetTop,h=Math.max(160,B.offsetTop-y),n=D.cat.length||D.ser[0].v.length,pw=w-60,ph=h-84,bw=pw/n/(D.ser.length+1),k='';
  for(var i=0;i<=4;i++){var gy=42+ph-ph*i/4;k+='<line x1="48" x2="'+(w-12)+'" y1="'+gy+'" y2="'+gy+'" stroke="#E2E8F0"/><text x="43" y="'+(gy+3)+'" text-anchor="end" font-size="10" fill="#666">'+Math.round(D.mx*i/4)+'</text>';}
  for(i=0;i<n;i++){D.ser.forEach(function(e,j){var z=ph*(e.v[i]||0)/D.mx;k+='<rect x="'+(48+pw*i/n+bw*(j+.5)).toFixed(1)+'" y="'+(42+ph-z).toFixed(1)+'" width="'+(bw*.92).toFixed(1)+'" height="'+Math.max(0,z).toFixed(1)+'" fill="'+CC[j]+'"/>';});
    k+='<text x="'+(48+pw*(i+.5)/n).toFixed(1)+'" y="'+(56+ph)+'" text-anchor="middle" font-size="10" fill="#666">'+esc(D.cat[i]||'')+'</text>';}
  D.ser.forEach(function(e,j){k+='<rect x="'+(w/2-90+j*100)+'" y="'+(h-18)+'" width="9" height="9" fill="'+CC[j]+'"/><text x="'+(w/2-77+j*100)+'" y="'+(h-10)+'" font-size="11" fill="#444">'+esc(e.n||'Series '+(j+1))+'</text>';});
  var d=document.createElement('div');d.style.cssText='position:absolute;left:'+x+'px;top:'+y+'px;background:#fff;border:1px solid var(--border);border-radius:10px;pointer-events:none;font-family:"DM Sans",sans-serif';
  d.innerHTML='<svg width="'+w+'" height="'+h+'"><text x="'+w/2+'" y="24" text-anchor="middle" font-size="14" font-weight="700" fill="#1F4D78">'+esc(D.t)+'</text>'+k+'</svg>';host.appendChild(d);}

/* ── the PDF ─────────────────────────────────────────────────────────── */
function pdfSheet(s,one){
  var G=grid(s),PW=841.89,PH=595.28,M=24,w0=G.cols.reduce(function(a,c){return a+c.w*.75;},0),h0=G.rows.reduce(function(a,r){return a+r.h;},0),z=Math.min(1,(PW-2*M)/w0),pages=[],c='';
  if(one){z=Math.min(z,(PH-2*M-14)/h0);}
  else{var need=function(k){var n=1,h=0;G.rows.forEach(function(r){if(h+r.h*k>PH-2*M-14+.01&&h){n++;h=0;}h+=r.h*k;});return n;},n0=need(z);
    /* a little smaller where that saves a page with a line or two on it */
    [.97,.94,.91,.88,.85,.82].some(function(f){if(need(z*f)<n0){z*=f;return true;}return false;});}
  var rgb=function(x){x=x||'#000000';return [1,3,5].map(function(i){return (parseInt(x.substr(i,2),16)/255).toFixed(3);}).join(' ');};
  var e2=function(t){return t.replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');},N=function(v){return v.toFixed(2);};
  var X={},x=M+Math.max(0,(PW-2*M-w0*z)/2);G.cols.forEach(function(k){X[k.c]=x;x+=k.w*.75*z;});var XE=x;
  var text=function(t,px,py,pz,f,al,wd,col){t=poTxt(t);var bold=!!f.b,tw=poWid(t,bold,pz),sq=100;if(wd&&tw>wd){sq=Math.max(45,wd/tw*100);tw=tw*sq/100;}
    px=al==='right'?px-tw:al==='center'?px-tw/2:px;
    c+='BT /F'+(bold?(f.i?4:2):(f.i?3:1))+' '+N(pz)+' Tf '+sq.toFixed(1)+' Tz '+rgb(col)+' rg '+N(px)+' '+N(py)+' Td ('+e2(t)+') Tj ET\n';
    if(f.u)c+=rgb(col)+' RG .5 w '+N(px)+' '+N(py-1.2)+' m '+N(px+tw)+' '+N(py-1.2)+' l S\n';};
  var i=0,y,C=G.S.chart,cy=null;
  while(i<G.rows.length){
    /* break where the page is full, but not straight after a heading bar */
    var j=i,h=0;while(j<G.rows.length&&h+G.rows[j].h*z<=PH-2*M-14+.01){h+=G.rows[j].h*z;j++;}if(j===i)j++;
    y=PH-M;var fillO='',lines='',texts='';var Y={};
    for(var q=i;q<j;q++){Y[G.rows[q].r]=y;y-=G.rows[q].h*z;}
    for(q=i;q<j;q++){var R=G.rows[q];
      for(var m=0;m<G.cols.length;m++){
        var K=G.cols[m],a=n2c(K.c)+R.r;if(G.skip[a])continue;var sp0=G.span[a],src=sp0?sp0.src:a,cell=G.S.C[src];if(!cell)continue;
        var o=look(s,src,cell),t=seen(s,src,o.n),x1=X[K.c],x2=x1,y1=Y[R.r],y2=y1;
        for(var u=0;u<(sp0?sp0.c:1);u++)x2+=(G.cols[m+u]||{w:0}).w*.75*z;for(u=0;u<(sp0?sp0.r:1);u++)y2-=(q+u<j?G.rows[q+u].h:0)*z;
        if(o.bg&&o.bg.toUpperCase()!=='#FFFFFF')fillO+=rgb(o.bg)+' rg '+N(x1)+' '+N(y2)+' '+N(x2-x1)+' '+N(y1-y2)+' re f\n';
        [['l',x1,y1,x1,y2],['r',x2,y1,x2,y2],['t',x1,y1,x2,y1],['b',x1,y2,x2,y2]].forEach(function(e){var b=o.b[e[0]];if(b)lines+=rgb(b.c)+' RG '+N(Math.max(.3,b.w*z))+' w '+N(e[1])+' '+N(e[2])+' m '+N(e[3])+' '+N(e[4])+' l S\n';});
        if(t.t==='')continue;
        var fz=(o.f.z||11)*z,al=o.h&&o.h!=='general'?(o.h==='right'?'right':/center/.test(o.h)?'center':'left'):t.n?'right':t.e?'center':'left',col=t.r?'#FF0000':o.f.c||'#000000',pad=2*z,ind=o.ind*7*z,save=c;c='';
        if(o.w&&t.s){
          var mx=Math.max(1,Math.floor((y1-y2+1)/(fz*1.13))),LN=poWrap(t.t,!!o.f.b,fz,x2-x1-2*pad),fs=fz;
          while(LN.length>mx&&fs>fz*.55){fs*=.92;LN=poWrap(t.t,!!o.f.b,fs,x2-x1-2*pad);mx=Math.max(1,Math.floor((y1-y2+1)/(fs*1.13)));}
          LN=LN.slice(0,mx);var bh=LN.length*fs*1.13,ty=o.v==='top'?y1-fs:o.v==='center'?(y1+y2)/2+bh/2-fs*.95:y2+bh-fs*.9;
          LN.forEach(function(l,ii){text(l,al==='right'?x2-pad:al==='center'?(x1+x2)/2:x1+pad+ind,ty-ii*fs*1.13,fs,o.f,al,0,col);});
        }else{
          /* plain text may run on over empty cells, a figure may not */
          var room=x2-x1-2*pad;if(t.s&&al==='left'){var v=m+(sp0?sp0.c:1);while(v<G.cols.length){var nb=G.S.C[n2c(G.cols[v].c)+R.r];if(nb&&nb.v!==null&&nb.v!==''||nb&&nb.f!==undefined)break;room+=G.cols[v].w*.75*z;v++;}}
          var by=o.v==='top'?y1-fz*.95:o.v==='center'?(y1+y2)/2-fz*.34:y2+fz*.26;
          text(t.t,al==='right'?x2-pad:al==='center'?(x1+x2)/2:x1+pad+ind,by,fz,o.f,al,room,col);}
        texts+=c;c=save;}}
    c=fillO+lines+texts;
    if(C&&Y[C.a.r]!==undefined){
      var D=chartData(s),cx=X[C.a.c]||M,cw=(X[C.b.c]||XE)-cx,ct=Y[C.a.r],cb=Y[C.b.r]===undefined?y:Y[C.b.r],ch=ct-cb,n=D.cat.length||1,pw=cw-34*z,ph=ch-58*z,x0=cx+28*z,yb=cb+36*z,bw=pw/n/(D.ser.length+1);
      c+='1 1 1 rg .8 .8 .8 RG .5 w '+N(cx)+' '+N(cb)+' '+N(cw)+' '+N(ch)+' re B\n';text(D.t,cx+cw/2,ct-15*z,12*z,{},'center',0,'#444444');
      for(u=0;u<=4;u++){var gy=yb+ph*u/4;c+='.88 .9 .93 RG .4 w '+N(x0)+' '+N(gy)+' m '+N(x0+pw)+' '+N(gy)+' l S\n';text(String(Math.round(D.mx*u/4)),x0-3*z,gy-2*z,7*z,{},'right',0,'#666666');}
      for(u=0;u<n;u++){D.ser.forEach(function(e,jj){c+=rgb(CC[jj])+' rg '+N(x0+pw*u/n+bw*(jj+.5))+' '+N(yb)+' '+N(bw*.92)+' '+N(ph*Math.max(0,e.v[u]||0)/D.mx)+' re f\n';});text(D.cat[u]||'',x0+pw*(u+.5)/n,yb-10*z,7*z,{},'center',pw/n,'#666666');}
      D.ser.forEach(function(e,jj){c+=rgb(CC[jj])+' rg '+N(cx+cw/2-60*z+jj*70*z)+' '+N(cb+9*z)+' '+N(7*z)+' '+N(7*z)+' re f\n';text(e.n||'Series '+(jj+1),cx+cw/2-50*z+jj*70*z,cb+10*z,8*z,{},'left',0,'#444444');});}
    pages.push({s:s,c:c});c='';i=j;}
  return pages;}
function pdf(names){
  var P=[];names.forEach(function(s){P=P.concat(pdfSheet(s,s==='Dashboard'||s==='Capex'||s==='Balancesheet'));});
  var per=period(),foot=fdMon(per)+' \u00b7 Mine Minerals monthly review';
  P.forEach(function(p,i){var z=7.5,t=poTxt(p.s+'  |  '+foot),n=(i+1)+' / '+P.length;
    p.c+='BT /F1 '+z+' Tf 100 Tz .45 .45 .45 rg 24 14 Td ('+t.replace(/[()\\]/g,'\\$&')+') Tj ET\nBT /F1 '+z+' Tf 100 Tz .45 .45 .45 rg '+(817.89-poWid(n,false,z)).toFixed(2)+' 14 Td ('+n+') Tj ET\n';});
  var deflate=function(s){
    var u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i)&255;
    return press(u,'deflate').then(function(z){return {u:z||u,z:!!z};});};
  return Promise.all(P.map(function(p){return deflate(p.c);})).then(function(Z){
    var out=[],len=0,off=[],B=function(s){var u;if(typeof s==='string'){u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i)&255;}else u=s;out.push(u);len+=u.length;},ob=function(n,s){off[n]=len;B(n+' 0 obj\n'+s+'\nendobj\n');};
    B('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');ob(1,'<</Type/Catalog/Pages 2 0 R>>');
    ob(2,'<</Type/Pages/Count '+Z.length+'/Kids['+Z.map(function(x,i){return (7+i*2)+' 0 R';}).join(' ')+']>>');
    ['Helvetica','Helvetica-Bold','Helvetica-Oblique','Helvetica-BoldOblique'].forEach(function(f,i){ob(3+i,'<</Type/Font/Subtype/Type1/BaseFont/'+f+'/Encoding/WinAnsiEncoding>>');});
    Z.forEach(function(x,i){ob(7+i*2,'<</Type/Page/Parent 2 0 R/MediaBox[0 0 841.89 595.28]/Resources<</Font<</F1 3 0 R/F2 4 0 R/F3 5 0 R/F4 6 0 R>>>>/Contents '+(8+i*2)+' 0 R>>');
      off[8+i*2]=len;B((8+i*2)+' 0 obj\n<<'+(x.z?'/Filter/FlateDecode':'')+'/Length '+x.u.length+'>>\nstream\n');B(x.u);B('\nendstream\nendobj\n');});
    var xr=len,n=7+Z.length*2,t='xref\n0 '+n+'\n0000000000 65535 f \n';for(var i=1;i<n;i++)t+=String(off[i]).padStart(10,'0')+' 00000 n \n';
    B(t+'trailer\n<</Size '+n+'/Root 1 0 R>>\nstartxref\n'+xr+'\n%%EOF');
    var u=new Uint8Array(len),p=0;out.forEach(function(x){u.set(x,p);p+=x.length;});return u;});}
function save(u,name,type){var a=document.createElement('a'),l=URL.createObjectURL(new Blob([u],{type:type}));a.href=l;a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){a.remove();URL.revokeObjectURL(l);},3000);}

/* ── a new month from the last one ───────────────────────────────────── */
function plain(f){return !/[A-Z]+\$?\d|!/.test(f);}       /* =13565+15000 is a figure, not a link */
function roll(y,m,bw){
  /* months that were skipped are still passed through one by one, so that the
     WIP history keeps a column for every month */
  var o=unser(val('Datasheet','E3')),gap=(y-o.y)*12+m-o.m,crossed=y!==o.y,fixes=[];
  for(var k=1;k<gap;k++){var d=unser(ser(o.y,o.m+k,1));fixes=fixes.concat(roll1(d.y,d.m,null).fixes);}
  var q=roll1(y,m,bw);return {newY:crossed,note:q.note,fixes:fixes.concat(q.fixes)};}
/* From the second year on three things in the workbook stop being right: the
   year-to-date work in progress has to leave out what was open when the year
   began, and two links that were harmless while their budgets were nil. */
function mend(y,m,newY){
  var out=[],by={},O=n2c(5+m),n=0;
  var D=W.S.Datasheet,cs={},as={};for(var r=7;r<=D.mr;r++){var z=val('Datasheet','C'+r),za=val('Datasheet','A'+r);if(z&&!(z instanceof Err))cs[String(z).toLowerCase()]=1;if(za&&!(za instanceof Err))as[String(za).toLowerCase()]=1;}
  var inC=function(v){v=String(v).toLowerCase();return cs[v]||!as[v];};   /* leave it unless only the account column has it */
  Object.keys(W.S).forEach(function(s){var S=W.S[s],c=S.C.M66,q=c&&c.f&&c.f.match(/^(?:-|WIP![A-Z]+(\d+)-)WIP!E(\d+)$/);
    if(q&&W.S.WIP&&(newY||q[1])){put(s,'M66',{f:'WIP!'+O+q[2]+'-WIP!E'+q[2]});n++;}
    if(newY)Object.keys(S.C).forEach(function(k){var x=S.C[k];if(s==='Mine Minerals'&&k==='L64')return;   /* that budget is on line 65 there */
      if(/^[LM]\d+$/.test(k)&&x.f&&/^-?SUMIFS\(Datasheet!/.test(x.f)&&x.f.indexOf('Datasheet!$C:$C,$A')>0&&S.C[(k[0]==='L'?'F':'G')+k.slice(1)]!==undefined&&!/Datasheet!\$?C:/.test((S.C[(k[0]==='L'?'F':'G')+k.slice(1)]||{}).f||'')&&!inC(val(s,'A'+k.slice(1)))){
      put(s,k,{f:x.f.replace('Datasheet!$C:$C,$A','Datasheet!$A:$A,$A')});(by[s]=by[s]||[]).push(k);}});});
  Object.keys(by).forEach(function(s){out.push(s+' '+by[s].join(', ')+': the year to date now looks up the same account as the month');});
  var T=W.S['Mine Minerals'];
  var t=T&&T.C.M65,u=T&&T.C.G65;
  if(newY&&n&&t&&/WIP!E5/.test(t.f||'')&&u&&/!G66/.test(u.f||''))put('Mine Minerals','M65',{f:u.f.replace(/!G66/g,'!M66')});
  if(newY&&n)out.unshift('Work in progress, year to date: what was open at the end of '+(y-1)+' is taken off, so that last year\u2019s work is not counted again');
  var H=W.S.Dashboard&&W.S.Dashboard.C.R53;
  if(newY&&H&&H.f==='Lasermachine!F79'){put('Dashboard','R53',{f:'Lasermachine!F86'});out.push('Dashboard R53: the laser budget profit now shows the profit, it showed the operating cost');}
  /* group lines on the Datasheet with a typed figure in place of the units added up */
  if(newY){var by2={},tot=[];for(r=7;r<=D.mr;r++){var ka=D.C['A'+r]&&D.C['A'+r].v,ku=D.C['D'+r]&&D.C['D'+r].v;if(!ka||!/^\d{4}>\d{3}$/.test(ka)||!ku)continue;if(ku==='TOT9999')tot.push([r,ka]);else(by2[ka]=by2[ka]||[]).push(r);}
    tot.forEach(function(x){if(!by2[x[1]])return;var hit=false;for(var c=5;c<=29;c++){if(c===17)continue;var k=n2c(c),q=D.C[k+x[0]];if(q&&q.f!==undefined&&!plain(q.f))continue;
        put('Datasheet',k+x[0],{f:by2[x[1]].map(function(z){return k+z;}).join('+')});hit=true;}
      if(hit)out.push('Datasheet row '+x[0]+' ('+(D.C['B'+x[0]]&&D.C['B'+x[0]].v||x[1])+', group): now adds up the units, it held typed figures');});
    var g1=T&&T.C.G81,m1=T&&T.C.M81;if(g1&&m1&&/^SUMIFS/.test(g1.f||'')&&/^-SUMIFS/.test(m1.f||'')){put('Mine Minerals','G81',{f:'-'+g1.f});out.push('Mine Minerals G81: other income in the month now adds to the profit, it was taken off');}}
  var B=W.S.Dashboard&&W.S.Dashboard.C,dep=0,gp=0;
  if(newY&&B){Object.keys(B).forEach(function(k){var x=B[k],z;if(!x.f)return;
      if(/^P\d+$/.test(k)&&(z=x.f.match(/^Datasheet![E-P](\d+)$/))){put('Dashboard',k,{f:'Datasheet!AF'+z[1]});dep++;}
      if(/^J\d+$/.test(k)&&/^Corporate!I\d+$/.test(x.f)){var n0=k.slice(1);if(/Corporate/.test((B['D'+n0]||{}).f||''))return;put('Dashboard',k,{f:'IFERROR((D'+n0+'-G'+n0+')/D'+n0+',0)'});gp++;}});
    if(dep)out.push('Dashboard depreciation: follows the month of the pack, it was fixed on July');
    if(gp)out.push('Dashboard gross profit %: the budget percentage for TMM, Laser and Mining Supplies now shows');}
  /* a unit whose own sheet is not in the pack starts the new month on nil */
  if(B&&!W.S.Underground)['D','E','G','H','J','K','M','N','P','R','S'].concat(newY?['U','V']:[]).forEach(function(c){var x=B[c+68];if(x&&x.f===undefined&&x.v)put('Dashboard',c+68,{v:0});});
  return out;}
function roll1(y,m,bw){
  var D=W.S.Datasheet,old=unser(val('Datasheet','E3')),newY=old.y!==y,a,r,c,note=[];
  var fix=function(s,a){var v=val(s,a);put(s,a,{v:v instanceof Err?0:v});};
  /* earlier months stop being linked to sheets that are about to move on */
  Object.keys(D.C).forEach(function(k){var q=D.C[k],p=sp(k);if(p.c>=5&&p.c<=16&&q.f!==undefined&&/!/.test(q.f))fix('Datasheet',k);});
  /* the WIP moves one month to the right; the new month opens on the old one's figures */
  var P=W.S.WIP;if(P){
    var nw={};Object.keys(P.C).forEach(function(k){var p=sp(k);if(p.c<5||p.c>19)return;var q=P.C[k],t=n2c(p.c+1)+p.r;
      nw[t]=q.f!==undefined?{f:shift(q.f,0,1)}:{v:q.v};
      if(p.c===5&&p.r>2)nw[k]=q.f!==undefined&&!/\$?F\$?\d/.test(q.f)?{f:q.f}:{v:(function(v){return v instanceof Err?0:v;})(val('WIP',k))};});
    Object.keys(P.C).forEach(function(k){var p=sp(k);if(p.c>=6&&p.c<=20&&!nw[k]&&(P.C[k].v!==null||P.C[k].f!==undefined))nw[k]={v:null};});
    Object.keys(nw).forEach(function(k){if(P.C[k]||nw[k].v!==null)put('WIP',k,nw[k]);});put('WIP','E2',{v:ser(y,m,1)});}
  /* tons: what a formula said for the old month stays as a figure */
  var H=W.S.Dashboard,line=null;
  for(r=75;r<=H.mr;r++){var x=H.C['C'+r];if(!x||typeof x.v!=='number'||x.v<40000)continue;var d=unser(x.v);
    if(H.C['D'+r]&&H.C['D'+r].f!==undefined&&d.y===old.y){line=H.C['D'+r].f;fix('Dashboard','D'+r);}
    if(newY)put('Dashboard','C'+r,{v:ser(y,d.m,1)}),put('Dashboard','D'+r,{v:0});
    if(line&&(newY?d.m:d.y===y&&d.m)===m)put('Dashboard','D'+r,{f:line});}
  if(newY&&line)for(r=75;r<=H.mr;r++){x=H.C['C'+r];if(x&&typeof x.v==='number'&&x.v===ser(y,m,1))put('Dashboard','D'+r,{f:line});}
  ['D33','E33','G33','H33'].forEach(function(k){if(H.C[k]&&typeof H.C[k].v==='number')put('Dashboard',k,{v:0});});
  put('Datasheet','E3',D.C.E3.f!==undefined?{v:eom(y,m)}:{v:eom(y,m)});
  ['C4','H4'].forEach(function(k){var b=W.S.Balancesheet;if(b&&b.C[k])put('Balancesheet',k,{v:ser(y,m,1)});});
  /* comments and forecasts belong to the month they were written in */
  Object.keys(W.S).forEach(function(s){
    if(['Dashboard','Datasheet','WIP','Assets','Financing','Balancesheet'].indexOf(s)>=0)return;var S=W.S[s];
    Object.keys(S.C).forEach(function(k){var p=sp(k),q=S.C[k];if(p.r<9||q.f!==undefined)return;
      if(p.c===9&&typeof q.v==='string'&&q.v!=='Comments')put(s,k,{v:null});if(p.c===10&&typeof q.v==='number'&&q.v&&q.v<40000)put(s,k,{v:0});});});
  if(newY){
    for(r=7;r<=D.mr;r++)for(c=5;c<=16;c++){a=n2c(c)+r;var w=D.C[a];if(!w||(w.f===undefined&&typeof w.v!=='number')||(w.f!==undefined&&!plain(w.f)))continue;if(w.f!==undefined||w.v)put('Datasheet',a,{v:0});}
    for(c=5;c<=16;c++)if(D.C[n2c(c)+6])put('Datasheet',n2c(c)+6,{v:eom(y,c-4)});
    for(c=18;c<=29;c++)if(D.C[n2c(c)+6])put('Datasheet',n2c(c)+6,{v:eom(y,c-17)});
  }
  if(bw)note=budget(bw,y);
  return {newY:newY,note:note,fixes:mend(y,m,newY)};}
/* the year's budget, account by account, out of the budget workbook */
function norm(s){return String(s||'').toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').replace(/\b(the|and)\b/g,' ').replace(/\s+/g,' ').trim();}
function budget(wb,y){
  var D=W.S.Datasheet,at2={},nm={},r,out=[];
  for(r=7;r<=D.mr;r++){var a=D.C['A'+r]&&D.C['A'+r].v,u=D.C['D'+r]&&D.C['D'+r].v;if(a===null||a===undefined)continue;a=String(a);
    if(a.indexOf('>')>0){if(!at2[u+'|'+a])at2[u+'|'+a]=r;var b=val('Datasheet','B'+r);if(b)nm[u+'|'+norm(b)]=nm[u+'|'+norm(b)]||r;}
    else if(/^(SA|EM)/.test(a))at2[a]=r;}
  wb.SheetNames.forEach(function(n){
    var bu=budBUFromSheet(n),code=UNITS[bu];if(!code)return;
    var rows=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:null,range:0}),mc=budMonthCols(rows);if(!mc)return;
    mc=mc.filter(function(x){return +x.p.slice(0,4)===y;});if(mc.length<12)return;
    var acc={},cost=false,lost=[],sx=suf(code),T={rev:0,cost:0};
    rows.forEach(function(R){
      var k=String(R[0]||'').trim(),d=String(R[3]||'').trim();if(/^cost report/i.test(d))cost=true;
      var V=mc.map(function(x){return budCellNum(R[x.c])||0;}),sum=V.reduce(function(p,q){return p+q;},0);
      var e=k.match(/^(SA|EM)(\d{3})/);if(e&&!cost){var t=at2[e[1]+e[2]+sx];if(t&&e[1]==='EM')acc[t]=V;return;}
      var unitR=String(R[4]||'').trim();
      if(/^\d{4}>\d{3}$/.test(k)){
        var hi=+k.slice(0,4);if((hi<3000)===cost)return;       /* labour shows twice: the cost report is the split one */
        var row=at2[code+'|'+k];if(!row){if(sum)lost.push([d||k,sum]);return;}
        var g0=hi<2000?-1:1;acc[row]=(acc[row]||V.map(function(){return 0;})).map(function(z,i){return z+g0*V[i];});if(hi<2000)T.rev+=sum;else T.cost+=sum;
      }else if(cost&&sum&&d&&unitR==='R'&&!/total/i.test(d)){
        var h=nm[code+'|'+norm(d)];if(h){acc[h]=(acc[h]||V.map(function(){return 0;})).map(function(z,i){return z+V[i];});T.cost+=sum;}else lost.push([d,sum]);}});
    /* everything in this unit's budget columns is replaced, so nothing of last year is left in it */
    for(r=7;r<=D.mr;r++){var A=D.C['A'+r]&&D.C['A'+r].v;if(!A)continue;A=String(A);
      var mine=A.indexOf('>')>0?D.C['D'+r]&&D.C['D'+r].v===code:/^EM/.test(A)&&A.slice(-sx.length)===sx;if(!mine)continue;
      for(var c=18;c<=29;c++){var q=D.C[n2c(c)+r],v=acc[r]?Math.round(acc[r][c-18]*100)/100:0;
        if(q&&q.f!==undefined&&!plain(q.f))continue;if(!q&&!v)continue;if(!q||q.f!==undefined||(q.v||0)!==v)put('Datasheet',n2c(c)+r,{v:v});}}
    out.push({bu:bu,rev:T.rev,cost:T.cost,lost:lost});});
  return out;}

/* ── editing ─────────────────────────────────────────────────────────── */
/* a figure on a unit's page that comes off one line of the Datasheet is
   changed on that line, in the month of the pack */
function target(s,a,n){
  var c=W.S[s].C[a];if(!c||c.f===undefined)return {s:s,a:a,sg:1};
  /* a cell that only repeats another one is changed where it comes from */
  var k=c.f.match(/^(?:'((?:[^']|'')+)'|([A-Za-z0-9_]+))!\$?([A-Z]{1,3})\$?(\d+)$/);
  if(k){var ks=k[1]?k[1].replace(/''/g,"'"):k[2],kw=W.S[ks];return kw&&(n||0)<5?target(ks,k[3]+k[4],(n||0)+1):null;}
  var m=c.f.match(/^(-?)SUMIFS?\(/);if(!m)return null;var t;try{t=parse(c.f);}catch(e){return null;}
  var sg=1;if(t.k==='u'){sg=-1;t=t.a;}if(t.k!=='f')return null;
  var col,cond;if(t.n==='SUMIF'){col=t.a[2];cond=[[t.a[0],t.a[1]]];}else{col=t.a[0];cond=[];for(var i=1;i<t.a.length;i+=2)cond.push([t.a[i],t.a[i+1]]);}
  if(col.sh!=='Datasheet'||(col.c1!==31&&col.c1!==32))return null;
  var K=cond.map(function(x){return [n2c(x[0].c1),key(ev(x[1],s))];});if(K[0][0]!=='A')return null;
  var D=W.S.Datasheet,hit=[];for(var r=7;r<=D.mr;r++)if(K.every(function(k){return D.C[k[0]+r]&&key(D.C[k[0]+r].v)===k[1]&&k[1]!=='';}))hit.push(r);
  if(hit.length!==1)return null;
  var mo=unser(val('Datasheet','E3')).m,A=n2c((col.c1===32?4:17)+mo)+hit[0],q=D.C[A];if(q&&q.f!==undefined&&!plain(q.f))return null;
  return {s:'Datasheet',a:A,sg:sg};}
function edit(td){
  if(!may()||busy||td.querySelector('input,textarea'))return;
  if(W.M.closed)return toast(fdMon(period())+' is closed. Open it again to change a figure','i');
  var a=td.getAttribute('data-a'),t=target(sheet,a);
  if(!t)return toast('That figure is calculated. Change the lines it adds up','i');
  var c=W.S[t.s].C[t.a]||{v:null},v=c.f!==undefined?val(t.s,t.a):c.v,X=W.st.X[c.s]||{n:''},isD=typeof v==='number'&&/[ymd]/i.test(String(X.n).replace(/"[^"]*"|\[[^\]]*\]/g,''))&&v>20000;
  if(isD)return toast('Dates follow the month of the pack','i');
  var text=typeof v==='string'||(v===null&&(td.cellIndex>=0&&/^(I|F)$/.test(a.replace(/\d/g,''))&&(sheet!=='Balancesheet'?/^I/.test(a):/^F/.test(a))));
  var was=v===null||v instanceof Err?'':typeof v==='number'?String(Math.round(v*t.sg*100)/100).replace('.',','):v;
  var el=document.createElement(text?'textarea':'input');el.value=was;
  el.style.cssText='position:absolute;left:0;top:0;min-width:100%;width:'+(text?Math.max(260,td.offsetWidth):Math.max(90,td.offsetWidth))+'px;height:'+(text?70:Math.max(24,td.offsetHeight))+'px;z-index:30;font:inherit;font-size:13px;padding:3px 5px;border:2px solid #2E74B5;background:#fff;color:#000;text-align:'+(text?'left':'right')+';box-sizing:border-box';
  if(!/\bstk\b/.test(td.className))td.style.position='relative';td.appendChild(el);el.focus();el.select();var done=false;
  var end=function(ok){
    if(done)return;done=true;var n=el.value;el.remove();if(!ok||n===was)return;
    var nv;if(n.trim()===''&&W.X[t.s]&&W.X[t.s][t.a])return restore(t.s,t.a);if(text)nv=n.trim()===''?null:n.trim();else{var q=n.trim().replace(/[R\s\u00a0\u202f]/g,'');if(q==='')nv=0;else{if(/,\d{1,2}$/.test(q))q=q.replace(/\./g,'').replace(',','.');else q=q.replace(/,/g,'');if(!/^-?\d*\.?\d+$/.test(q))return toast('That is not a number','e');nv=+q*t.sg;}}
    if(W.A[t.s])delete W.A[t.s][t.a];put(t.s,t.a,{v:nv});refill();store('figure changed',sheet+' '+a+(typeof nv==='number'?' = '+R(nv*t.sg):''));paint();};
  el.addEventListener('blur',function(){end(true);});
  el.addEventListener('keydown',function(e){if(e.key==='Escape')end(false);else if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();var tr=td.parentNode,nx=tr.nextElementSibling;end(true);}});}
function restore(s,a){
  if(W.E[s])delete W.E[s][a];refill();store('figure back to the Platform\u2019s',s+' '+a);paint();}
/* who filled a cell that is on screen: a page's figure sits on the Datasheet */
function mark(s,a){
  var t=W.T||(W.T={}),k=s+'|'+a;if(!(k in t)){var c=W.S[s].C[a],f=c&&c.f;t[k]=!f?{s:s,a:a}:(/^-?SUMIFS?\(Datasheet!/.test(f)&&/Datasheet!\$?AF:/.test(f))||/^'Mine Minerals'!\$?I\$?\d+$/.test(f)?target(s,a):null;}
  var z=t[k];if(!z)return null;var A=W.A[z.s]&&W.A[z.s][z.a],X=W.X[z.s]&&W.X[z.s][z.a],e=W.E[z.s]&&W.E[z.s][z.a];
  if(A)return {c:A.k==='l'?'rpL':'rpA',t:A.why};if(e&&e.a)return {c:e.a==='l'?'rpL':'rpA',t:'Written down when the month was closed'};
  if(e&&X)return {c:'rpH',t:'Typed by hand. The Platform says '+(typeof X.v==='number'?(z.s==='Datasheet'&&!/^EM/.test(val('Datasheet','A'+z.a.replace(/\D/g,'')))||z.s==='WIP'?R(X.v*(z.sg||1)):String(X.v)):X.v)+'. Clear the cell to go back to it'};return null;}
var queue=Promise.resolve();
function store(what,det){
  var id=cur.id,E=W.E,w=W;if(Object.keys(W.M).length)E._=W.M;say('Saving\u2026');
  queue=queue.then(function(){
    if(!cur||cur.id!==id)return;var r=+cur.rev||1,b={edits:E,rev:r+1,updated_by:(cUser&&cUser.name)||'',updated_at:new Date().toISOString()};
    return dbPatch('review_packs','id=eq.'+encodeURIComponent(id)+'&rev=eq.'+r,b).then(function(x){
      if(!x||!x.length)throw new Error('Somebody else has changed this pack. It is opened again; make your last change once more');
      cur.rev=r+1;cur.updated_by=b.updated_by;cur.updated_at=b.updated_at;logAudit('review pack: '+what,'review pack',cur.period,det||'');say('Saved');});
  }).catch(function(e){toast(e.message,'e');say('Not saved');if(w===W)load(id);});}
function say(t){var e=g('rpSay');if(e)e.textContent=t;}

/* ── the page ────────────────────────────────────────────────────────── */
var COLS='select=id,period,file_name,rev,created_by,created_at,updated_by,updated_at';
function refresh(){
  return dbGetAll('review_packs',COLS).then(function(L){list=(L||[]).sort(function(a,b){return String(b.period).localeCompare(String(a.period));});missing=false;})
    .catch(function(e){console.warn('review_packs:',e&&e.message);list=[];missing=true;});}
function load(id){
  loadingId=id;W=null;cur=null;frame();
  return dbGetAll('review_packs','id=eq.'+encodeURIComponent(id)).then(function(r){
    if(loadingId!==id)return;var p=r&&r[0];if(!p)throw new Error('That pack is no longer there');
    return new Promise(function(ok){setTimeout(ok,20);}).then(function(){
      return ready(p);}).then(function(){
      if(loadingId!==id)return;delete p.file;cur=p;if(!W.S[sheet])sheet=W.S.Dashboard?'Dashboard':W.L[0].name;frame();});
  }).catch(function(e){cur=null;W=null;frame();toast(e.message,'e');});}
function page(){setTimeout(mount,0);return '<div id="rpRoot"><div class="card"><div class="empty">Opening the review pack\u2026</div></div></div>';}
function mount(){
  if(!g('rpRoot'))return;
  if(cur&&W){refill();frame();return refresh().then(function(){var x=list.filter(function(p){return p.id===cur.id;})[0];if(!x||+x.rev!==+cur.rev){if(list[0])load(x?x.id:list[0].id);else{cur=W=null;frame();}}else frame();});}
  return refresh().then(function(){if(!list.length)return frame();return next().then(function(){return load(list[0].id);});});}
function frame(){
  var el=g('rpRoot');if(!el)return;
  if(missing){el.innerHTML='<div class="card"><div class="empty">Run '+SQL+' in Supabase to switch the Review Pack on.</div></div>';return;}
  var m=may(),h='<div class="card" id="rpCard"><div class="card-hd" style="flex-wrap:wrap;gap:8px"><h3>Monthly review pack</h3><div class="card-hd-r" style="display:flex;gap:7px;align-items:center;flex-wrap:wrap">'
   +'<span id="rpSay" style="font-size:11px;color:var(--muted)">'+(cur?'Last changed by '+esc(cur.updated_by||cur.created_by||'')+' '+fd(String(cur.updated_at||cur.created_at||'').slice(0,10)):'')+'</span>'
   +(list.length?'<select id="rpSel" style="font:600 12px \'DM Sans\',sans-serif;color:var(--navy);background:#fff;padding:6px 8px;border:1px solid var(--border);border-radius:7px">'+list.map(function(p){return '<option value="'+esc(p.id)+'"'+((cur&&cur.id===p.id)||(!cur&&loadingId===p.id)?' selected':'')+'>'+fdMon(p.period)+'</option>';}).join('')+'</select>':'')
   +(cur?'<button class="btn btn-sm" id="rpXl">&#8595; Excel</button><button class="btn btn-sm" id="rpPdf">&#8595; PDF</button>':'')
   +(cur&&W&&W.M.on?'<button class="btn btn-sm" id="rpList">Platform figures</button>':'')
   +(m&&cur&&W?W.M.closed?'<button class="btn btn-sm" id="rpOpen">Open the month again</button>':W.M.on?'<button class="btn btn-sm" id="rpClose">Close the month</button>':'<button class="btn btn-sm" id="rpOn">Fill from the Platform</button>':'')
   +(m&&cur?'<button class="btn btn-sm" id="rpNew">Start a new month</button>':'')+(m?'<button class="btn btn-sm btn-p" id="rpUp">&#8593; Upload a review pack</button>':'')+'</div></div>';
  if(m&&list.length&&list[0].period.slice(5)==='12'&&list[0].period<td().slice(0,7)&&cur)h+='<div style="background:#fffbeb;border-bottom:1px solid #f0dca6;padding:9px 14px;font-size:12px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><span>'+(+list[0].period.slice(0,4)+1)+' needs its budget workbook once. After that every month starts by itself.</span><button class="btn btn-sm" id="rpYear">Start January</button></div>';
  if(!list.length)h+='<div class="empty" style="line-height:1.8">No review pack yet.<br>'+(m?'Upload the latest monthly review workbook to begin. Every month after that can start from it.':'Hennie has not uploaded one yet.')+'</div>';
  else if(!cur)h+='<div class="empty">Opening '+esc(fdMon((list.filter(function(p){return p.id===loadingId;})[0]||list[0]).period))+'\u2026</div>';
  else h+='<div id="rpTabs" style="display:flex;gap:4px;flex-wrap:wrap;padding:9px 13px;border-bottom:1px solid var(--border)">'+W.L.map(function(s){return '<button class="btn btn-sm rpS'+(s.name===sheet?' btn-p':'')+'" data-s="'+esc(s.name)+'">'+esc(s.name==='Balancesheet'?'Balance Sheet':s.name==='Lasermachine'?'Laser Machine':s.name)+'</button>';}).join('')+'</div>'
   +'<div id="rpBar" style="padding:8px 14px;font-size:12px;color:var(--muted);display:flex;gap:12px;align-items:center;flex-wrap:wrap"></div><div id="rpView" style="overflow:auto;max-height:76vh;padding:0 13px 13px;background:#fff"></div>';
  el.innerHTML=h+'</div>';
  if(!g('rpCss')){var c=document.createElement('style');c.id='rpCss';c.textContent='.rpT{table-layout:fixed;border-collapse:separate;border-spacing:0;font:13px/1.35 "DM Sans",sans-serif;color:var(--text);min-width:0;font-variant-numeric:tabular-nums}'
   +'.rpT td{padding:3px 9px;white-space:nowrap;overflow:visible;text-overflow:clip;border:0;background:none;height:auto;font-size:13px;vertical-align:middle}.rpT td span{position:relative;z-index:1}'
   +'.rpT td.ln{border-bottom:1px solid #EDF2F7}.rpT td.bl{border-left:1px solid var(--border)}.rpT td.br{border-right:1px solid var(--border)}'
   +'.rpT td.ttl{font-size:18px;font-weight:700;color:var(--navy)}.rpT td.sub{font-weight:600;color:var(--muted)}.rpT td.grp{font-weight:700;color:var(--navy)}'
   +'.rpT td.sec{background:var(--navy);color:#fff;font-size:15px;font-weight:700;padding-left:14px;border-radius:8px 0 0 8px}.rpT td.hd{background:#EAF1F8;color:var(--navy);font-size:11px;font-weight:700;letter-spacing:.03em}'
   +'.rpT td.cap{font-size:11px;font-weight:600;color:var(--muted);vertical-align:bottom;padding-bottom:2px}.rpT td.no{font-size:11px;color:var(--muted)}.rpT td.nil{color:#9AACBD}.rpT td.com{font-size:12px;color:#40586E}.rpT td.wr{white-space:normal;overflow-wrap:anywhere}.rpT td.err{color:var(--red)}'
   +'.rpT tr.tot td.ln,.rpT tr.tot td.bl{background:#F4F8FC;font-weight:700;color:var(--navy);border-top:1px solid #C9D8E6;border-bottom:1px solid #C9D8E6}'
   +'.rpT td.pill{font-weight:600;border:2px solid #fff;border-radius:8px;background:#F4F8FC}.rpT td.good{background:#E3F4EA;color:var(--green)}.rpT td.bad{background:#FDE8E8;color:var(--red)}.rpT td.warn{background:#FFF3D6;color:var(--amber)}'
   +'.rpT td.rpA span:after,.rpT td.rpL span:after,.rpT td.rpH span:after{content:"";position:absolute;right:-7px;top:-1px;width:5px;height:5px;border-radius:50%;background:#2B99D4}.rpT td.rpL span:after{background:#E0A030}.rpT td.rpH span:after{background:#58595B}.rpT td.stk{position:sticky;z-index:3;background:#fff}.rpT td.cut{overflow:hidden;text-overflow:ellipsis}.rpT td.edge{box-shadow:1px 0 0 var(--border)}.rpT td.stt{position:sticky;z-index:4;background:#fff}.rpT td.stt.hd{background:#EAF1F8}.rpT td.stt.stk{z-index:5}.rpT td.stk.hd{background:#EAF1F8}.rpT tr:hover td.ln{background-color:#F7FAFD}.rpCan .rpT td{cursor:pointer}.rpCan .rpT td.n:hover,.rpCan .rpT td.com:hover,.rpCan .rpT td.pill:hover{box-shadow:inset 0 0 0 1px var(--navy3);border-radius:6px}';document.head.appendChild(c);}
  if(cur)paint();}
function paint(){
  var v=g('rpView');if(!v||!W)return;var top=v.scrollTop,left=v.scrollLeft,x=html(sheet),z=Math.max(sheet==='Dashboard'?.78:.84,Math.min(1,(v.clientWidth-30)/x.w));
  v.className=may()?'rpCan':'';v.style.paddingLeft=sheet==='Datasheet'||sheet==='WIP'?'0':'13px';v.innerHTML='<div style="position:relative;zoom:'+z.toFixed(3)+';width:'+x.w+'px">'+x.h+'</div>';drawChart(v.firstChild,sheet);v.scrollTop=top;v.scrollLeft=left;
  var b=g('rpBar'),t='';
  if(sheet==='Datasheet')t='<label>Show <select id="rpUnit" style="font:600 12px \'DM Sans\',sans-serif;color:var(--navy);background:#fff;padding:5px 8px;border:1px solid var(--border);border-radius:7px">'+Object.keys(UNITS).map(function(u){return '<option value="'+UNITS[u]+'"'+(unit===UNITS[u]?' selected':'')+'>'+u+'</option>';}).join('')+'</select></label>';
  var dot=function(c,x){return '<span style="display:inline-flex;align-items:center;gap:5px"><i style="width:7px;height:7px;border-radius:50%;background:'+c+'"></i>'+x+'</span>';};
  b.innerHTML=t+(W.M.closed?'<span><b style="color:#276749">Closed</b> by '+esc(W.M.closed.by||'')+' on '+fd(String(W.M.closed.at||'').slice(0,10))+'. The figures no longer move.</span>':W.M.on?dot('#2B99D4','from the Platform')+dot('#E0A030','same as last month, check it')+dot('#58595B','typed by hand'):'')
   +(W.M.closed?'':may()?'<span>Click a figure or a comment to change it. Totals work themselves out, and every sheet follows.</span>':'<span>Read only. Hennie, Tian and Martin can change it.</span>')+check();}
/* the pack's budget against the Budget tab */
function check(){
  var P=period(),L=[];Object.keys(UNITS).forEach(function(u){if(u==='Corporate')return;var s=u==='Laser Cutting'?'Lasermachine':u;if(!W.S[s])return;
    var a=val(s,'F49'),b=budFor(u,P,'revenue');if(typeof a==='number'&&b>0&&Math.abs(a-b)>1)L.push(u+' '+R(a)+' here, '+R(b)+' on the Budget tab');});
  return L.length?'<span style="color:#B45309">Revenue budget differs: '+esc(L.slice(0,3).join('; '))+(L.length>3?' and '+(L.length-3)+' more':'')+'</span>':'';}

/* ── upload, new month, PDF ──────────────────────────────────────────── */
function readFile(f){return f.arrayBuffer().then(function(b){return new Uint8Array(b);});}
function upload(){
  var U=null,nm='';
  openM('<div class="mtitle">Upload a review pack</div><div style="font-size:13px;line-height:1.7;margin-bottom:11px">Choose the monthly review workbook (.xlsx). Hidden sheets, such as salaries, are taken out before anything is saved.</div>'
   +'<input type="file" id="ruF" accept=".xlsx"><div id="ruP" style="margin-top:12px"></div><div class="mfoot"><button class="btn" id="ruX">Cancel</button><button class="btn btn-p" id="ruGo" disabled>Upload</button></div>',620);
  g('ruX').addEventListener('click',closeM);
  g('ruF').addEventListener('change',function(){
    var f=this.files[0];if(!f)return;nm=f.name;U=null;g('ruGo').disabled=true;g('ruP').innerHTML='<div class="empty">Reading\u2026</div>';
    readFile(f).then(function(u){
      var F=unzip(u),L=sheetsOf(F),no=NEED.filter(function(n){return !L.some(function(s){return s.name===n&&!s.hidden;});});
      if(no.length)throw new Error('This is not a review pack: it has no sheet called '+no.join(' or '));
      U=u;var V=L.filter(function(s){return !s.hidden;}),H=L.filter(function(s){return s.hidden;});
      g('ruP').innerHTML='<div style="font-size:12px;font-weight:700;margin-bottom:5px">Sheets to keep</div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:3px 12px">'
       +V.map(function(s){var must=NEED.indexOf(s.name)>=0;return '<label style="font-size:13px;display:flex;gap:6px;align-items:center"><input type="checkbox" class="ruS" value="'+esc(s.name)+'"'+(s.name==='Financing'?'':' checked')+(must?' disabled':'')+'> '+esc(s.name)+'</label>';}).join('')+'</div>'
       +(V.some(function(s){return s.name==='Financing';})?'<div style="font-size:12px;color:#7a5b1e;background:#fffbeb;border-left:3px solid #C8891A;padding:8px 11px;margin-top:9px">Financing is left out unless you tick it: it names private loans and payments.</div>':'')
       +(H.length?'<div style="font-size:11px;color:var(--muted);margin-top:8px">'+H.length+' hidden sheets will be removed: '+esc(H.map(function(s){return s.name;}).join(', '))+'</div>':'');
      g('ruGo').disabled=false;
    }).catch(function(e){g('ruP').innerHTML='<div class="empty">'+esc(/review pack/.test(e.message)?e.message:'That file could not be read. Save it as .xlsx and try again.')+'</div>';});});
  g('ruGo').addEventListener('click',function(){
    var b=this;if(!U)return;var keep=Array.prototype.filter.call(document.querySelectorAll('.ruS'),function(x){return x.checked;}).map(function(x){return x.value;});
    b.disabled=true;b.textContent='Checking\u2026';
    setTimeout(function(){
      var hold=W,S,P;
      Promise.resolve().then(function(){return strip(U,keep);}).then(function(z){
        S=z;try{open(S,{});P=period();}finally{W=hold;}if(!P)throw new Error('The month could not be read. It should be in cell E3 of the Datasheet');
        return refresh();}).then(function(){
        var ex=list.filter(function(p){return p.period===P;})[0],go0=function(){
          b.textContent='Uploading\u2026';var me=(cUser&&cUser.name)||'',now=new Date().toISOString(),B={file_name:nm,file:b64e(S),edits:{},updated_by:me,updated_at:now};
          if(ex)B.rev=(+ex.rev||1)+1;else{B.period=P;B.created_by=me;B.rev=1;}
          (ex?dbPatch('review_packs','id=eq.'+encodeURIComponent(ex.id),B):dbPost('review_packs',B)).then(function(r){
            if(!r||!r.length)throw new Error('The pack was not saved');logAudit(ex?'review pack replaced':'review pack uploaded','review pack',P,nm);closeM();toast(fdMon(P)+' review pack uploaded','s');
            return refresh().then(function(){return load(r[0].id);});
          }).catch(function(e){b.disabled=false;b.textContent='Upload';toast(e.message,'e');});};
        if(ex){b.disabled=false;b.textContent='Upload';cfm('Replace the '+fdMon(P)+' pack?','There is already one for this month, last changed by '+esc(ex.updated_by||'')+'. Uploading replaces it, with everything typed into it.',go0,'Replace it');}else go0();}).catch(function(e){b.disabled=false;b.textContent='Upload';toast(e.message,'e');});},30);});}
/* ── closing, and the month that starts by itself ────────────────────── */
function closeMonth(){
  var P=period(),L=Object.keys(W.A.Datasheet||{}).filter(function(a){return W.A.Datasheet[a].k==='l';}).length;
  cfm('Close '+fdMon(P)+'?','The Platform\u2019s figures are written into the pack as they stand now and stop following the Platform.'+(L?' '+L+' figure'+(L===1?' is':'s are')+' still the same as last month.':'')+' It can be opened again.',function(){
    Object.keys(W.A).forEach(function(s){Object.keys(W.A[s]).forEach(function(a){var x=W.A[s][a];(W.E[s]=W.E[s]||{})[a]={v:x.v,a:x.k};});});W.A={};W.O={};
    W.M.closed={by:(cUser&&cUser.name)||'',at:new Date().toISOString()};store('month closed',P);frame();toast(fdMon(P)+' is closed','s');},'Close the month');}
function openMonth(){
  Object.keys(W.E).forEach(function(s){if(s!=='_')Object.keys(W.E[s]).forEach(function(a){if(W.E[s][a].a)delete W.E[s][a];});});
  delete W.M.closed;store('month opened again',period());queue=queue.then(function(){return load(cur.id);});}
function turnOn(){cfm('Fill from the Platform?','Figures that are empty or nil in this pack are filled from Finance, Procurement and Labour. Nothing that is already in the workbook is changed.',function(){W.M.on=1;fill();store('filled from the Platform',period());frame();},'Fill it');}
function figures(){
  var L=[];Object.keys(W.X).forEach(function(s){Object.keys(W.X[s]).forEach(function(a){var x=W.X[s][a];if(x.k==='b'||typeof x.v!=='number')return;var sg=s==='Datasheet'&&/^1/.test(String(val(s,'A'+a.replace(/\D/g,''))))?-1:1,now=val(s,a);L.push({s:s,a:a,x:x,sg:sg,now:typeof now==='number'?now*sg:0,pl:x.v*sg,hand:!(W.A[s]&&W.A[s][a]),m:s==='WIP'||String(val(s,'A'+a.replace(/\D/g,''))).indexOf('>')>0});});});
  L.sort(function(a,b){return (b.hand-a.hand)||((b.x.k==='l')-(a.x.k==='l'))||String(a.x.lab).localeCompare(String(b.x.lab));});
  var F=function(r,v){return r.m?R(v):String(Math.round(v*10)/10).replace('.',',');},lf=Object.keys(W.left||{}).map(function(b){var x=W.left[b];return Object.keys(x).filter(function(k){return Math.abs(x[k])>=1;}).map(function(k){return b+': '+R(x[k])+' '+k;}).join(', ');}).filter(Boolean);
  openM('<div class="mtitle">What the Platform has for '+fdMon(period())+'</div>'+(W.M.closed?'<div class="empty">The month is closed. Open it again to see the live figures.</div>':
   (lf.length?'<div style="background:#fffbeb;border-left:3px solid #C8891A;padding:9px 13px;font-size:12px;line-height:1.6;margin-bottom:10px"><b>Not in the pack, because these units have no page in it:</b> '+esc(lf.join('; '))+'</div>':'')
   +(W.noRoom?'<div style="background:#fffbeb;border-left:3px solid #C8891A;padding:9px 13px;font-size:12px;margin-bottom:10px">'+R(W.noRoom)+' of work in progress does not fit on the WIP sheet, because there is no empty line left.</div>':'')
   +'<div style="background:#F4F8FC;border-radius:8px;padding:9px 13px;font-size:12px;line-height:1.6;margin-bottom:10px">The Platform does not hold payroll detail, electricity, leave, overtime, safety, tax or the balance sheet. Those stay to be typed, as before.</div>'
   +(L.length?'<div class="tw" style="max-height:54vh"><table style="min-width:0;width:100%"><thead><tr><th>Line</th><th class="num">Platform</th><th class="num">In the pack</th><th>Where it comes from</th><th></th></tr></thead><tbody>'+L.map(function(r){return '<tr><td>'+esc(r.x.lab||'')+'</td><td class="num">'+F(r,r.pl)+'</td><td class="num" style="font-weight:600'+(r.hand?';color:#B45309':'')+'">'+F(r,r.now)+'</td><td style="font-size:12px;white-space:normal;min-width:170px">'+esc(r.x.why)+'</td><td>'+(r.hand?may()&&W.E[r.s]&&W.E[r.s][r.a]?'<button class="btn btn-sm rpBk" data-s="'+esc(r.s)+'" data-a="'+r.a+'" title="Use the Platform\u2019s figure">Use this</button>':'<span style="font-size:11px;color:var(--muted)">in the workbook</span>':'')+'</td></tr>';}).join('')+'</tbody></table></div>':'<div class="empty">The Platform has nothing for this month yet.</div>'))
   +'<div class="mfoot"><button class="btn" id="rgX">Close</button></div>',940);
  g('rgX').addEventListener('click',closeM);Array.prototype.forEach.call(document.querySelectorAll('.rpBk'),function(b){b.addEventListener('click',function(){restore(b.getAttribute('data-s'),b.getAttribute('data-a'));figures();});});}
function making(base,q,wb){
  var hold=W;return ready(base).then(function(){
    var res,made;try{res=roll(+q.slice(0,4),+q.slice(5),wb);if(wb&&!res.note.length)throw new Error('No '+q.slice(0,4)+' budget was found in that workbook');made=build();}finally{W=hold;}
    var me=(cUser&&cUser.name)||'';
    return made.then(function(S){return dbPost('review_packs',{period:q,file_name:base.file_name,file:b64e(S),edits:{_:{on:1,rolled:1}},rev:1,created_by:me,updated_by:me,updated_at:new Date().toISOString()});}).then(function(x){if(!x||!x.length)throw new Error('The new month was not saved');return {id:x[0].id,res:res};});},function(e){W=hold;throw e;});}
/* the next month starts by itself, up to the one we are in. A new year needs
   its budget workbook, so that one waits for somebody */
function next(){
  var P=list[0]&&list[0].period,now=td().slice(0,7);if(!may()||!P||P>=now||P.slice(5)==='12')return Promise.resolve();
  var q=P.slice(0,5)+String(+P.slice(5)+1).padStart(2,'0');busy=true;
  var el=g('rpRoot');if(el)el.innerHTML='<div class="card"><div class="empty">Starting '+fdMon(q)+'\u2026</div></div>';
  return dbGetAll('review_packs','id=eq.'+encodeURIComponent(list[0].id)).then(function(r){return making(r[0],q,null);}).then(function(){logAudit('review pack started','review pack',q,'by itself, from '+P);toast(fdMon(q)+' started by itself','s');return refresh();}).then(function(){busy=false;return next();})
    .catch(function(e){busy=false;console.warn('next month:',e&&e.message);return refresh();});}
function newMonth(){
  var P=period(),y=+P.slice(0,4),m=+P.slice(5)+1;if(m>12){m=1;y++;}var opt='';
  for(var i=0;i<14;i++){var q=y+'-'+String(m).padStart(2,'0');if(!list.some(function(p){return p.period===q;}))opt+='<option value="'+q+'">'+fdMon(q)+'</option>';m++;if(m>12){m=1;y++;}}
  openM('<div class="mtitle">Start a new month</div><div style="font-size:13px;line-height:1.7;margin-bottom:12px">It copies <b>'+fdMon(P)+'</b> and moves it on. Comments and forecasts are cleared, the WIP moves one column along, and the balance sheet carries last month\u2019s figures until they are updated.</div>'
   +'<div class="mfr"><label>Month</label><select id="rnM">'+opt+'</select></div><div id="rnY"></div><div class="mfoot"><button class="btn" id="rnX">Cancel</button><button class="btn btn-p" id="rnGo">Start it</button></div>',560);
  var yr=function(){var ny=gv('rnM').slice(0,4)!==P.slice(0,4);g('rnY').innerHTML=ny?'<div class="mfr"><label>Budget workbook for '+gv('rnM').slice(0,4)+'</label><input type="file" id="rnF" accept=".xlsx,.xls"></div><div style="font-size:12px;color:var(--muted)">A new year starts with empty actuals. The budget is filled in from this workbook, account by account.</div>':'';};
  yr();g('rnM').addEventListener('change',yr);g('rnX').addEventListener('click',closeM);
  g('rnGo').addEventListener('click',function(){
    var b=this,q=gv('rnM'),f=g('rnF')&&g('rnF').files[0];if(!q)return;if(g('rnF')&&!f)return toast('Choose the budget workbook for the year','e');
    b.disabled=true;b.textContent='Working\u2026';
    (f?readFile(f).then(function(u){return XLSX.read(u,{type:'array',cellDates:true});}):Promise.resolve(null)).then(function(wb){
      return dbGetAll('review_packs','id=eq.'+encodeURIComponent(cur.id)).then(function(r){
        return making(r[0],q,wb).then(function(z){
          var res=z.res,x=[{id:z.id}];logAudit('review pack started','review pack',q,'from '+P+(f?', budget '+f.name:''));
          return refresh().then(function(){return load(x[0].id);}).then(function(){if(res.note.length)told(q,res.note,res.fixes);else closeM();toast(fdMon(q)+' started','s');});});});
    }).catch(function(e){b.disabled=false;b.textContent='Start it';toast(e.message,'e');});});}
function told(q,N,F){
  var y=+q.slice(0,4),lost=[];N.forEach(function(n){n.lost.forEach(function(l){lost.push([n.bu,l[0],l[1]]);});});
  openM('<div class="mtitle">'+fdMon(q)+' is ready</div><div class="tw" style="max-height:330px"><table style="min-width:0;width:100%"><thead><tr><th>Business unit</th><th class="num">Revenue budget '+y+'</th><th class="num">On the Budget tab</th><th class="num">Cost budget</th><th class="num">On the Budget tab</th></tr></thead><tbody>'
   +N.map(function(n){var r=budYear(n.bu,y,'revenue'),c=budYear(n.bu,y,'labour')+(isCorp(n.bu)?budYear(n.bu,y,'opex'):budYear(n.bu,y,'material')+budYear(n.bu,y,'opex')),ok=function(a,b){return Math.abs(a-b)<2?'':' style="color:#B45309;font-weight:700"';};
     return '<tr><td>'+esc(n.bu)+'</td><td class="num">'+R(n.rev)+'</td><td class="num"'+ok(n.rev,r)+'>'+R(r)+'</td><td class="num">'+R(n.cost)+'</td><td class="num"'+ok(n.cost,c)+'>'+R(c)+'</td></tr>';}).join('')+'</tbody></table></div>'
   +(lost.length?'<div style="background:#fffbeb;border-left:3px solid #C8891A;padding:9px 13px;font-size:12px;margin-top:10px"><b>These budget lines have no matching line in the review pack</b> and were left out: '+esc(lost.map(function(l){return l[0]+', '+l[1]+' '+R(l[2]);}).join('; '))+'</div>':'')
   +(F&&F.length?'<div style="background:#EFF6FF;border-left:3px solid #2E74B5;padding:9px 13px;font-size:12px;margin-top:10px"><b>Corrected in the workbook for the new year</b><br>'+F.map(esc).join('<br>')+'</div>':'')
   +'<div class="mfoot"><button class="btn btn-p" id="rtX">Close</button></div>',760);g('rtX').addEventListener('click',closeM);}
function fname(x){return period().replace('-','.')+' MM Monthly Review.'+x;}
function askPdf(){
  var def=function(n){return ['Datasheet','Assets','Financing','WIP'].indexOf(n)<0;};
  openM('<div class="mtitle">Review pack as PDF</div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:4px 12px">'+W.L.map(function(s){return '<label style="font-size:13px;display:flex;gap:6px;align-items:center"><input type="checkbox" class="rdS" value="'+esc(s.name)+'"'+(def(s.name)?' checked':'')+'> '+esc(s.name)+'</label>';}).join('')
   +'</div><div style="font-size:11px;color:var(--muted);margin-top:9px">The Datasheet prints for the business unit chosen on that sheet.</div><div class="mfoot"><button class="btn" id="rdX">Cancel</button><button class="btn btn-p" id="rdGo">Download PDF</button></div>',520);
  g('rdX').addEventListener('click',closeM);
  g('rdGo').addEventListener('click',function(){var L=Array.prototype.filter.call(document.querySelectorAll('.rdS'),function(x){return x.checked;}).map(function(x){return x.value;});if(!L.length)return toast('Tick at least one sheet','e');
    var b=this;b.disabled=true;b.textContent='Working\u2026';setTimeout(function(){pdf(L).then(function(u){save(u,fname('pdf'),'application/pdf');closeM();}).catch(function(e){b.disabled=false;b.textContent='Download PDF';toast(e.message,'e');});},30);});}
document.addEventListener('click',function(e){
  if(!e.target.closest||!g('rpRoot'))return;var b=e.target.closest('.rpS');
  if(b){sheet=b.getAttribute('data-s');document.querySelectorAll('.rpS').forEach(function(x){x.classList.toggle('btn-p',x===b);});var v=g('rpView');v.scrollTop=v.scrollLeft=0;return paint();}
  if(e.target.closest('#rpUp'))return may()&&upload();if(e.target.closest('#rpNew')||e.target.closest('#rpYear'))return may()&&newMonth();if(e.target.closest('#rpList'))return figures();if(e.target.closest('#rpClose'))return may()&&closeMonth();if(e.target.closest('#rpOpen'))return may()&&openMonth();if(e.target.closest('#rpOn'))return may()&&turnOn();if(e.target.closest('#rpPdf'))return askPdf();
  if(e.target.closest('#rpXl')){var x=e.target.closest('#rpXl');x.disabled=true;say('Preparing the Excel file\u2026');var nm=fname('xlsx');return setTimeout(function(){Promise.resolve().then(build).then(function(u){save(u,nm,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');say('');}).catch(function(er){say('');toast(er.message,'e');}).then(function(){x.disabled=false;});},30);}
  b=e.target.closest('#rpView td[data-a]');if(b&&may())edit(b);});
document.addEventListener('change',function(e){if(e.target.id==='rpSel')load(e.target.value);if(e.target.id==='rpUnit'){unit=e.target.value;paint();}});
return {page:page,_:{open:open,val:val,strip:strip,build:build,pdf:pdf,roll:roll,period:period,W:function(){return W;},Err:Err,put:put,sheets:function(u){return sheetsOf(unzip(u));},target:target,reset:function(){cur=null;W=null;list=[];sheet='';},b64e:b64e}};
})();
