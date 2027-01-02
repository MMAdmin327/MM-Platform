/* MM Platform, v135: what is on the shelf.
   Loaded after app.js. Material bought for stock is booked in here at what it
   cost, and goes out to an MM number or a business unit at the average cost.
   From that moment it is the job's material cost, in the Job File, the WIP,
   Finance and the Budget, and no longer the store's. */
window.STORES=(function(){
'use strict';
var SQL='MM_Platform_v146_release.sql';
var items=[],moves=[],off=false,fQ='',fV='',tab='items',ix=null;
var g=function(i){return document.getElementById(i);};
var who=function(){return (cUser&&cUser.name)||'';};
var may=function(){return !!cUser&&((typeof euSelf==='function'&&euSelf())||{}).can_edit!==false;};
var r2=function(v){return Math.round(v*100)/100;},r3=function(v){return Math.round(v*1000)/1000;};
var Q=function(v){return String(r3(v)).replace('.',',').replace(/\B(?=(\d{3})+(?!\d)(?=,|$))/g,'\u00a0');};
var fail=function(e){var m=e&&e.message||String(e);toast(/stock_items|stock_moves/i.test(m)&&/relation|find|exist|column|cache/i.test(m)?'Run '+SQL+' in Supabase first':m,'e');};
var day=function(m){return String(m.move_date||'').slice(0,10);};
var item=function(id){for(var i=0;i<items.length;i++)if(String(items[i].id)===String(id))return items[i];return null;};
var name=function(it){return it.code+' \u00b7 '+it.descr;};
var pick=function(t){t=String(t||'').trim().toLowerCase();if(!t)return null;return items.filter(function(i){return i.active!==false&&(name(i).toLowerCase()===t||String(i.code).toLowerCase()===t);})[0]||null;};
var F=function(l,el,x){return '<div class="mfr"><label>'+l+'</label>'+el+(x?'<div style="font-size:11px;color:var(--muted);margin-top:3px">'+x+'</div>':'')+'</div>';};
var foot=function(b){return '<div class="mfoot"><button class="btn" id="stX">Cancel</button><button class="btn btn-p" id="stGo">'+b+'</button></div>';};

/* ── loading, and the balances worked out once ───────────────────────── */
function load(){
  return Promise.all([
    dbGetAll('stock_items').then(function(r){off=false;return r;}).catch(function(e){console.warn('stock_items:',e&&e.message);off=true;return [];}),
    dbGetAll('stock_moves').catch(function(){return [];})
  ]).then(function(r){
    items=(r[0]||[]).sort(function(a,b){return String(a.code).localeCompare(String(b.code),undefined,{numeric:true});});
    moves=(r[1]||[]).sort(function(a,b){return day(a).localeCompare(day(b))||String(a.created_at||'').localeCompare(String(b.created_at||''));});ix=null;});}
function idx(){
  if(ix)return ix;var X={it:{},job:{},line:{}};
  moves.forEach(function(m){
    if(m.line_id)X.line[m.line_id]=(X.line[m.line_id]||0)+(m.kind==='Skip'?1e12:num(m.line_qty));
    if(m.kind==='Skip')return;
    var b=X.it[m.item_id]=X.it[m.item_id]||{q:0,v:0,last:''};b.q=r3(b.q+num(m.qty));b.v=r2(b.v+num(m.value));if(m.kind==='Issue'&&day(m)>b.last)b.last=day(m);
    if((m.kind==='Issue'||m.kind==='Return')&&m.job_ref){var k=normRef(m.job_ref);X.job[k]=r2((X.job[k]||0)-num(m.value));}});
  return (ix=X);}
function bal(id){return idx().it[id]||{q:0,v:0,last:''};}
function avg(id){var b=bal(id);return b.q>0?b.v/b.q:0;}
function onJob(ref,to){
  if(!to)return idx().job[normRef(ref)]||0;
  return r2(moves.reduce(function(a,m){return a-((m.kind==='Issue'||m.kind==='Return')&&m.job_ref&&sameRef(m.job_ref,ref)&&day(m)<=to?num(m.value):0);},0));}
function moved(){return moves.filter(function(m){return m.kind==='Issue'||m.kind==='Return';}).map(function(m){return {job_ref:m.job_ref||'',bu:m.bu||'',date:day(m),value:-num(m.value)};});}
function valueAt(to){return r2(moves.reduce(function(a,m){return a+(m.kind!=='Skip'&&(!to||day(m)<=to)?num(m.value):0);},0));}
/* bought for stock and not yet on the shelf */
function waiting(){
  var L=idx().line;
  return plines.filter(function(l){return !l.job_ref&&normBU(l.bu)==='STOCK'&&lineCost(l)>0&&(num(l.qty)||1)-(L[l.id]||0)>.0005;})
    .sort(function(a,b){return String(b.po_date||b.inv_date||'').localeCompare(String(a.po_date||a.inv_date||''));});}
function low(){return items.filter(function(i){return i.active!==false&&num(i.min_qty)>0&&bal(i.id).q<num(i.min_qty);});}

/* ── the page ────────────────────────────────────────────────────────── */
function shown(){
  var q=fQ.trim().toLowerCase();
  return items.filter(function(i){
    if(fV==='off'?i.active!==false:i.active===false)return false;
    if(fV==='low'&&!(num(i.min_qty)>0&&bal(i.id).q<num(i.min_qty)))return false;if(fV==='have'&&!(bal(i.id).q>0))return false;
    return !q||(i.code+' '+i.descr+' '+i.location).toLowerCase().indexOf(q)>=0;});}
function itemRows(){
  var L=shown(),ed=may();
  return L.length?'<div class="tw" style="max-height:62vh"><table><thead><tr><th>Code</th><th>Description</th><th>Where</th><th class="num">On hand</th><th>Unit</th><th class="num">Least to keep</th><th class="num">Average cost</th><th class="num">Value</th><th>Last issued</th><th></th></tr></thead><tbody>'
   +L.map(function(i){var b=bal(i.id),lo=num(i.min_qty)>0&&b.q<num(i.min_qty);
     return '<tr><td class="mono"><button class="btn-g stHis" data-id="'+esc(i.id)+'" title="What came in and went out" style="font-family:monospace;font-weight:600;color:var(--navy);padding:0">'+esc(i.code)+'</button></td><td>'+esc(i.descr)+'</td><td>'+esc(i.location||'')+'</td><td class="num" style="font-weight:700'+(lo?';color:#C0392B':'')+'">'+Q(b.q)+(lo?'<div style="font-size:10px">low</div>':'')+'</td><td>'+esc(i.uom||'')+'</td><td class="num">'+(num(i.min_qty)>0?Q(num(i.min_qty)):'\u2013')+'</td><td class="num">'+(b.q>0?R2(b.v/b.q):'\u2013')+'</td><td class="num">'+R(b.v)+'</td><td>'+(b.last?fd(b.last):'\u2013')+'</td>'
      +'<td style="white-space:nowrap">'+(ed?'<button class="btn btn-sm stOut" data-id="'+esc(i.id)+'"'+(b.q>0?'':' disabled')+'>Issue</button> <button class="btn btn-sm stCnt" data-id="'+esc(i.id)+'">Count</button> <button class="btn btn-sm stEd" data-id="'+esc(i.id)+'">Change</button>':'')+'</td></tr>';}).join('')+'</tbody></table></div>'
   :'<div class="empty" style="line-height:1.8">'+(items.length?'No item fits that choice.':'Nothing in the stores yet.<br>Import your stock list, or book in something that was bought for stock.')+'</div>';}
function waitRows(){
  var W=waiting();
  return W.length?'<div class="tw" style="max-height:62vh"><table><thead><tr><th>Bought</th><th>Order or slip</th><th>Supplier</th><th>What</th><th class="num">Still to book in</th><th class="num">Cost excl. VAT</th><th></th></tr></thead><tbody>'
   +W.map(function(l){var q=num(l.qty)||1,left=q-(idx().line[l.id]||0);
     return '<tr><td>'+fd(String(l.po_date||l.inv_date||'').slice(0,10))+'</td><td class="mono">'+esc(l.po_no||l.inv_no||'')+'</td><td>'+esc(l.supplier||'')+'</td><td>'+(l.mm_code?'<span class="mono" style="font-size:11px">'+esc(l.mm_code)+'</span> ':'')+esc(l.descr||'')+'</td><td class="num">'+Q(left)+' '+esc(l.uom||'')+'</td><td class="num">'+R2(lineCost(l)*left/q)+'</td><td style="white-space:nowrap">'+(may()?'<button class="btn btn-sm btn-p stIn" data-id="'+esc(l.id)+'">Book in</button> <button class="btn btn-sm stSkip" data-id="'+esc(l.id)+'" title="It is not something the stores keep">Not for the shelf</button>':'')+'</td></tr>';}).join('')+'</tbody></table></div>'
   :'<div class="empty">Everything bought for stock is booked in.</div>';}
function moveRows(L,one){
  return L.length?'<div class="tw" style="max-height:62vh"><table><thead><tr><th>Date</th>'+(one?'':'<th>Item</th>')+'<th>What happened</th><th>For</th><th class="num">Quantity</th><th class="num">Value</th><th>By</th><th></th></tr></thead><tbody>'
   +L.slice(0,400).map(function(m){var i=item(m.item_id)||{code:'?',descr:''},q=num(m.qty);
     return '<tr><td>'+fd(day(m))+'</td>'+(one?'':'<td><b class="mono">'+esc(i.code)+'</b> '+esc(i.descr)+'</td>')+'<td>'+({Receive:'Booked in',Issue:'Issued',Return:'Brought back',Count:'Counted'}[m.kind]||esc(m.kind))+(m.note?'<div style="font-size:11px;color:var(--muted)">'+esc(m.note)+'</div>':'')+'</td><td>'+esc(m.job_ref||m.bu||'')+(m.taken_by?'<div style="font-size:11px;color:var(--muted)">'+esc(m.taken_by)+'</div>':'')+'</td><td class="num" style="color:'+(q<0?'#C0392B':'#276749')+';font-weight:600">'+(q>0?'+':q<0?'\u2212':'')+Q(Math.abs(q))+'</td><td class="num">'+R2(Math.abs(num(m.value)))+'</td><td style="font-size:12px">'+esc(m.created_by||'')+'</td><td>'+(may()?'<button class="btn btn-sm stUndo" data-id="'+esc(m.id)+'">Take back</button>':'')+'</td></tr>';}).join('')+'</tbody></table></div>'
   :'<div class="empty">Nothing has moved yet.</div>';}
function body(){return tab==='wait'?waitRows():tab==='moves'?moveRows(moves.filter(function(m){return m.kind!=='Skip';}).reverse()):itemRows();}
function page(){
  if(off)return '<div class="card"><div class="card-hd"><h3>Stores</h3></div><div class="empty">Run '+SQL+' in Supabase to switch the stores on.</div></div>';
  var W=waiting(),wv=W.reduce(function(a,l){var q=num(l.qty)||1;return a+lineCost(l)*(q-(idx().line[l.id]||0))/q;},0),ym=td().slice(0,7),out=moved().reduce(function(a,m){return a+(m.date.slice(0,7)===ym?m.value:0);},0),lo=low().length,ed=may();
  var K=function(l,v,s,c){return '<div style="flex:1 1 170px;background:#fff;border:1px solid var(--border);border-radius:10px;padding:12px 15px"><div style="font-size:12px;color:var(--muted)">'+l+'</div><div style="font-size:21px;font-weight:700;color:'+(c||'var(--navy)')+';margin:2px 0">'+v+'</div><div style="font-size:11px;color:var(--muted)">'+s+'</div></div>';};
  return '<div style="display:flex;gap:11px;flex-wrap:wrap;margin-bottom:13px">'+K('On the shelf',R(valueAt()),items.filter(function(i){return bal(i.id).q>0;}).length+' items at average cost')+K('Issued this month',R(out),'now on jobs and business units')+K('Bought, not booked in',R(wv),W.length+' line'+(W.length===1?'':'s'),W.length?'#B45309':'')+K('Running low',lo,'below the least to keep',lo?'#C0392B':'')+'</div>'
   +'<div class="card"><div class="card-hd" style="flex-wrap:wrap;gap:8px"><h3>Stores</h3><div class="card-hd-r" style="display:flex;gap:7px;flex-wrap:wrap">'
   +(ed?'<button class="btn btn-sm btn-p" id="stOut">Issue</button><button class="btn btn-sm" id="stBack">Bring back</button><button class="btn btn-sm" id="stNew">+ New item</button><button class="btn btn-sm" id="stImp">Import a stock list</button>':'')+'<button class="btn btn-sm" id="stXl">&#8595; Excel</button></div></div>'
   +'<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:10px 14px;border-bottom:1px solid var(--border)">'
   +[['items','Items'],['wait','To book in'+(W.length?' ('+W.length+')':'')],['moves','Ins and outs']].map(function(t){return '<button class="btn btn-sm stTab'+(tab===t[0]?' btn-p':'')+'" data-t="'+t[0]+'">'+t[1]+'</button>';}).join('')
   +(tab==='items'?'<input id="stQ" placeholder="Find an item" value="'+esc(fQ)+'" style="margin-left:auto;max-width:220px;font:13px \'DM Sans\',sans-serif;padding:7px 10px;border:1px solid var(--border);border-radius:7px;background:#fff;color:var(--text)"><select id="stV" style="font:13px \'DM Sans\',sans-serif;padding:7px 10px;border:1px solid var(--border);border-radius:7px;background:#fff;color:var(--text)">'+[['','All items'],['have','On hand'],['low','Running low'],['off','No longer kept']].map(function(x){return '<option value="'+x[0]+'"'+(fV===x[0]?' selected':'')+'>'+x[1]+'</option>';}).join('')+'</select>':'')
   +'</div><div id="stBody">'+body()+'</div></div>';}
function redraw(){var e=g('stBody');if(e)e.innerHTML=body();}
function done(msg){closeM();return loadAll().then(function(){go(curTab);toast(msg,'s');});}
var itemList=function(){return '<datalist id="stL">'+items.filter(function(i){return i.active!==false;}).map(function(i){return '<option value="'+esc(name(i))+'">'+Q(bal(i.id).q)+' '+esc(i.uom||'')+'</option>';}).join('')+'</datalist>';};

/* ── an item ─────────────────────────────────────────────────────────── */
function nextCode(){var n=0;items.forEach(function(i){var m=/^ST-(\d+)$/i.exec(i.code);if(m)n=Math.max(n,+m[1]);});return 'ST-'+String(n+1).padStart(4,'0');}
function edit(id){
  var i=id?item(id):{},T=function(k,v,x){return '<input id="'+k+'" value="'+esc(v===undefined||v===null?'':v)+'" '+(x||'')+'>';};
  openM('<div class="mtitle">'+(id?'Change '+esc(i.code):'New stock item')+'</div><div class="f2">'+F('Code',T('siC',id?i.code:nextCode()))+F('Unit',T('siU',i.uom||'EA'),'each, m, kg, length, box')+'</div>'+F('Description',T('siD',i.descr))
   +'<div class="f2">'+F('Where it is kept',T('siW',i.location))+F('Least to keep',T('siN',num(i.min_qty)||'','inputmode="decimal"'),'The stores show it as low below this')+'</div>'
   +(id?'<label style="display:flex;gap:8px;align-items:center;font-size:13px"><input type="checkbox" id="siA"'+(i.active===false?' checked':'')+'> No longer kept</label>':'<div style="font-size:12px;color:var(--muted)">Put in what is on the shelf now with Count, once the item is saved.</div>')+foot('Save'),560);
  g('stX').addEventListener('click',closeM);
  g('stGo').addEventListener('click',function(){
    var b={code:gv('siC').trim(),descr:gv('siD').trim(),uom:gv('siU').trim()||'EA',location:gv('siW').trim(),min_qty:gvn('siN'),updated_by:who(),updated_at:new Date().toISOString()};
    if(!b.code||!b.descr)return toast('An item needs a code and a description','e');
    if(items.some(function(x){return String(x.id)!==String(id||'')&&x.code.toLowerCase()===b.code.toLowerCase();}))return toast(b.code+' is already used','e');
    if(id){b.active=!g('siA').checked;if(!b.active&&bal(id).q>0)return toast('There is still stock of it. Issue it or count it to nil first','e');}else b.created_by=who();
    var free=oncePress('stGo');(id?dbPatch('stock_items','id=eq.'+encodeURIComponent(id),b):dbPost('stock_items',b)).then(function(){logAudit(id?'stock item changed':'stock item added','stock',b.code,b.descr);return done(b.code+' saved');}).catch(function(e){free();fail(e);});});}

/* ── in: a line that was bought for stock ────────────────────────────── */
function bookIn(lid){
  var l=plines.filter(function(x){return String(x.id)===String(lid);})[0];if(!l)return;
  var q=num(l.qty)||1,left=r3(q-(idx().line[l.id]||0)),c=lineCost(l),hit=items.filter(function(i){return i.active!==false&&(l.mm_code&&i.code.toLowerCase()===String(l.mm_code).toLowerCase()||i.descr.toLowerCase()===String(l.descr||'').trim().toLowerCase());})[0];
  openM(itemList()+'<div class="mtitle">Book into the stores</div><div style="background:#F4F8FC;border-radius:8px;padding:10px 13px;font-size:13px;line-height:1.7;margin-bottom:12px"><b>'+esc(l.descr||'')+'</b><br>'+esc(l.supplier||'')+' \u00b7 '+esc(l.po_no||l.inv_no||'')+' \u00b7 '+Q(q)+' '+esc(l.uom||'')+' for '+R2(c)+'</div>'
   +F('Item','<input id="biI" list="stL" value="'+(hit?esc(name(hit)):'')+'" placeholder="Choose the item, or leave empty to make a new one">')
   +'<div id="biNew" class="f2">'+F('New code','<input id="biC" value="'+esc(l.mm_code||nextCode())+'">')+F('New description','<input id="biD" value="'+esc(l.descr||'')+'">')+'</div>'
   +'<div class="f2">'+F('How much of the order came in','<input id="biL" inputmode="decimal" value="'+String(left).replace('.',',')+'">',Q(left)+' '+esc(l.uom||'')+' still to come')+F('That is, on the shelf','<input id="biQ" inputmode="decimal" value="'+String(left).replace('.',',')+'">','<span id="biU"></span>')+'</div>'
   +'<div class="f2">'+F('Date','<input type="date" id="biT" value="'+td()+'" max="'+td()+'">')+F('Cost','<div id="biV" style="font-size:18px;font-weight:700;color:var(--navy);padding-top:5px"></div>')+'</div>'+foot('Book in'),640);
  var same=true,calc=function(){var it=pick(gv('biI')),x=gvn('biL'),s=gvn('biQ');g('biNew').style.display=it?'none':'';g('biU').textContent='in '+(it?it.uom:l.uom||'EA');g('biV').textContent=R2(c*x/q)+(s>0?' \u00b7 '+R2(c*x/q/s)+' each':'');};
  g('biI').addEventListener('input',calc);g('biL').addEventListener('input',function(){if(same)g('biQ').value=g('biL').value;calc();});g('biQ').addEventListener('input',function(){same=false;calc();});calc();
  g('stX').addEventListener('click',closeM);
  g('stGo').addEventListener('click',function(){
    var x=gvn('biL'),s=gvn('biQ'),it=pick(gv('biI')),txt=gv('biI').trim();
    if(txt&&!it)return toast('That item is not on the list. Clear the box to make a new one','e');
    if(!(x>0)||!(s>0))return toast('Give the quantity','e');if(x>left+.0005)return toast('Only '+Q(left)+' is still to come on this line','e');if(!gv('biT')||gv('biT')>td())return toast('Give the date it came in','e');
    var code=gv('biC').trim();if(!it&&(!code||!gv('biD').trim()))return toast('A new item needs a code and a description','e');
    if(!it&&items.some(function(y){return y.code.toLowerCase()===code.toLowerCase();}))return toast(code+' is already used. Choose it in the list','e');
    var free=oncePress('stGo'),v=r2(c*x/q);
    load().then(function(){if(q-(idx().line[l.id]||0)+.0005<x)throw new Error('Somebody has booked this line in already');
      return it?[it]:dbPost('stock_items',{code:code,descr:gv('biD').trim(),uom:l.uom||'EA',location:'',min_qty:0,created_by:who()});})
    .then(function(r){return dbPost('stock_moves',{item_id:r[0].id,move_date:gv('biT'),kind:'Receive',qty:s,value:v,line_id:String(l.id),line_qty:x,note:[l.supplier,l.po_no||l.inv_no].filter(Boolean).join(' '),created_by:who()}).then(function(){logAudit('stock booked in','stock',r[0].code,Q(s)+' '+R2(v)+' '+(l.po_no||l.inv_no||''));});})
    .then(function(){return done('Booked in');}).catch(function(e){free();fail(e);});});}
function skip(lid){
  var l=plines.filter(function(x){return String(x.id)===String(lid);})[0];if(!l)return;
  cfm('Not for the shelf?',esc(l.descr||'This line')+' leaves the list. Its cost stays on the Stock budget, as it is now.',function(){
    dbPost('stock_moves',{item_id:null,move_date:td(),kind:'Skip',qty:0,value:0,line_id:String(l.id),line_qty:0,note:l.descr||'',created_by:who()}).then(function(){logAudit('stock line set aside','stock',l.po_no||l.inv_no||'',l.descr||'');return done('Taken off the list');}).catch(fail);},'Take it off');}

/* ── out, and back ───────────────────────────────────────────────────── */
function issue(ref,id,back){
  if(off)return toast('Run '+SQL+' in Supabase first','e');
  var L=[{i:id?name(item(id)):'',q:''}],live=orders.filter(function(o){return wipIsLive(o)&&!o.invoiced;}).sort(function(a,b){return String(b.ref).localeCompare(String(a.ref),undefined,{numeric:true});});
  openM(itemList()+'<datalist id="stJ">'+live.map(function(o){return '<option value="'+esc(o.ref)+'">'+esc((o.client||'')+' '+(o.type||''))+'</option>';}).join('')+'</datalist><div class="mtitle">'+(back?'Bring back to the stores':'Issue from the stores')+'</div>'
   +'<div class="f2">'+F(back?'It was issued to':'It is for','<select id="isK"><option value="job">An MM number</option><option value="bu">A business unit</option></select>')
     +'<div id="isJ">'+F('MM number','<input id="isR" list="stJ" value="'+esc(ref||'')+'" placeholder="MM">','<span id="isN"></span>')+'</div><div id="isB" style="display:none">'+F('Business unit','<select id="isU">'+BUS.filter(function(b){return b!=='Stock';}).map(function(b){return '<option>'+esc(b)+'</option>';}).join('')+'</select>')+'</div></div>'
   +'<div id="isL"></div><button class="btn btn-sm" id="isA" style="margin-bottom:12px">+ Another item</button>'
   +'<div class="f2">'+F(back?'Brought by':'Collected by','<input id="isP" list="isPL"><datalist id="isPL">'+assignNames().map(function(n){return '<option value="'+esc(n)+'">';}).join('')+'</datalist>')+F('Date','<input type="date" id="isD" value="'+td()+'" max="'+td()+'">')+'</div>'+foot(back?'Bring back':'Issue'),700);
  /* what this job or unit still has of an item, and what it was charged for it */
  var to=function(){return gv('isK')==='job'?{job:gv('isR').trim(),bu:(findOrder(gv('isR').trim())||{}).bu||''}:{job:'',bu:gv('isU')};};
  var has=function(it){var t=to(),q=0,v=0;moves.forEach(function(m){if((m.kind!=='Issue'&&m.kind!=='Return')||String(m.item_id)!==String(it.id))return;if(t.job?!sameRef(m.job_ref,t.job):m.job_ref||normBU(m.bu)!==normBU(t.bu))return;q-=num(m.qty);v-=num(m.value);});return {q:r3(q),v:r2(v)};};
  var cost=function(it,q){var b=back?has(it):bal(it.id);return !(b.q>0)?0:Math.abs(q-b.q)<.0005?b.v:r2(b.v/b.q*q);};
  var tell=function(){L.forEach(function(x,n){var it=pick(x.i),e=g('isT'+n);if(!e)return;if(!it){e.textContent=x.i?'not on the list':'';return;}var b=back?has(it):bal(it.id),q=num(x.q);e.innerHTML=(q>b.q+.0005?'<b style="color:#C0392B">':'<span>')+Q(b.q)+' '+esc(it.uom||'')+(back?' out':' on hand')+(q>b.q+.0005?'</b>':'</span>')+(q>0&&q<=b.q+.0005?' \u00b7 <b>'+R2(cost(it,q))+'</b>':'');});
    var o=findOrder(gv('isR').trim());g('isN').textContent=o?(o.client||'')+' \u00b7 '+(o.bu||''):gv('isR').trim()?'not in the Order Book':'';};
  var draw=function(){g('isL').innerHTML=L.map(function(x,n){return '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px"><input class="isI" style="flex:1 1 230px;min-width:0;box-sizing:border-box;font:13px \'DM Sans\',sans-serif;padding:7px 10px;border:1px solid var(--border);border-radius:7px;background:#fff;color:var(--text)" data-n="'+n+'" list="stL" value="'+esc(x.i)+'" placeholder="Item"><input class="isQ" style="flex:0 0 95px;width:95px;box-sizing:border-box;font:13px \'DM Sans\',sans-serif;padding:7px 10px;border:1px solid var(--border);border-radius:7px;background:#fff;color:var(--text)" data-n="'+n+'" inputmode="decimal" value="'+esc(x.q)+'" placeholder="Quantity"><div id="isT'+n+'" style="font-size:12px;color:var(--muted);flex:1 1 130px"></div>'+(L.length>1?'<button class="btn-d isX" data-n="'+n+'" title="Take out">&#10005;</button>':'<span></span>')+'</div>';}).join('');tell();};
  draw();g('isA').addEventListener('click',function(){L.push({i:'',q:''});draw();});
  g('isL').addEventListener('input',function(e){var n=+e.target.getAttribute('data-n');if(e.target.classList.contains('isI'))L[n].i=e.target.value;else L[n].q=e.target.value;tell();});
  g('isL').addEventListener('click',function(e){var b=e.target.closest('.isX');if(b){L.splice(+b.getAttribute('data-n'),1);draw();}});
  g('isK').addEventListener('change',function(){var j=gv('isK')==='job';g('isJ').style.display=j?'':'none';g('isB').style.display=j?'none':'';tell();});g('isR').addEventListener('input',tell);g('isU').addEventListener('change',tell);
  g('stX').addEventListener('click',closeM);
  g('stGo').addEventListener('click',function(){
    var t=to(),o=t.job?findOrder(t.job):null,T=L.filter(function(x){return x.i.trim()||x.q;}),seen={},bad='';
    if(gv('isK')==='job'&&!o)return toast(t.job?t.job+' is not in the Order Book':'Give the MM number','e');
    if(o&&o.invoiced&&!back)return toast(o.ref+' has been invoiced and is closed','e');
    if(!T.length)return toast('Choose an item','e');if(!gv('isD')||gv('isD')>td())return toast('Give the date','e');if(!gv('isP').trim())return toast(back?'Who brought it back?':'Who collected it?','e');
    T.forEach(function(x){var it=pick(x.i);if(bad)return;if(!it)bad='\u201c'+x.i+'\u201d is not on the list';else if(seen[it.id])bad=it.code+' is on the list twice';else if(!(num(x.q)>0))bad='Give the quantity of '+it.code;if(it)seen[it.id]=1;});if(bad)return toast(bad,'e');
    var free=oncePress('stGo'),sum=0;
    load().then(function(){
      var rows=T.map(function(x){var it=pick(x.i),q=num(x.q),b=back?has(it):bal(it.id);if(q>b.q+.0005)throw new Error(back?'Only '+Q(b.q)+' of '+it.code+' was issued there':'Only '+Q(b.q)+' of '+it.code+' on hand. If there is more on the shelf, count it first');
        var v=cost(it,q);sum+=v;return {item_id:it.id,move_date:gv('isD'),kind:back?'Return':'Issue',qty:back?q:-q,value:back?v:-v,job_ref:o?o.ref:'',bu:t.bu,taken_by:gv('isP').trim(),created_by:who()};});
      return dbPost('stock_moves',rows).then(function(r){if(!r||r.length!==rows.length)throw new Error('The database did not save it');logAudit(back?'stock brought back':'stock issued','stock',o?o.ref:t.bu,rows.length+' item'+(rows.length===1?'':'s')+', '+R2(sum));});})
    .then(function(){return done(R2(sum)+(back?' taken off ':' booked to ')+(o?o.ref:t.bu));}).catch(function(e){free();fail(e);});});}

/* ── counting the shelf ──────────────────────────────────────────────── */
function count(id){
  var i=item(id),b=bal(id),a=avg(id),lastCost=a||(function(){var c=0;moves.forEach(function(m){if(String(m.item_id)===String(id)&&num(m.qty))c=Math.abs(num(m.value)/num(m.qty));});return c;})();
  openM('<div class="mtitle">Count '+esc(i.code)+'</div><div style="font-size:13px;margin-bottom:12px">'+esc(i.descr)+'<br>The Platform says <b>'+Q(b.q)+' '+esc(i.uom||'')+'</b>.</div><div class="f2">'+F('What is on the shelf','<input id="ctQ" inputmode="decimal">',esc(i.uom||''))+F('Cost each (R) excl. VAT','<input id="ctC" inputmode="decimal" value="'+(lastCost?String(r2(lastCost)).replace('.',','):'')+'"'+(b.q>0?' disabled':'')+'>',b.q>0?'the average of what is there':'what it was bought for')+'</div>'
   +'<div class="f2">'+F('Date','<input type="date" id="ctD" value="'+td()+'" max="'+td()+'">')+F('Reason','<input id="ctN" placeholder="Opening stock, monthly count, damaged">')+'</div><div id="ctT" style="font-size:13px;min-height:20px"></div>'+foot('Save the count'),560);
  var dif=function(){var q=gvn('ctQ'),d=r3(q-b.q),c=b.q>0?a:gvn('ctC');return {q:q,d:d,v:q===0?-b.v:r2(d*c),c:c};};
  ['ctQ','ctC'].forEach(function(k){g(k).addEventListener('input',function(){var x=dif();g('ctT').innerHTML=gv('ctQ').trim()===''?'':x.d?'<b style="color:'+(x.d<0?'#C0392B':'#276749')+'">'+Q(Math.abs(x.d))+(x.d<0?' short, ':' over, ')+R2(Math.abs(x.v))+'</b>':'It agrees.';});});
  g('stX').addEventListener('click',closeM);
  g('stGo').addEventListener('click',function(){
    var x=dif();if(gv('ctQ').trim()===''||x.q<0)return toast('Type what you counted','e');if(x.d>0&&!(x.c>0))return toast('Give what one of them cost','e');if(!gv('ctD')||gv('ctD')>td())return toast('Give the date','e');if(x.d&&!gv('ctN').trim())return toast('Give a reason for the difference','e');
    var free=oncePress('stGo');load().then(function(){if(Math.abs(bal(id).q-b.q)>.0005)throw new Error('Stock of it moved while you were counting. Open it again');
      return dbPost('stock_moves',{item_id:id,move_date:gv('ctD'),kind:'Count',qty:x.d,value:x.v,note:gv('ctN').trim()||'Count agreed',created_by:who()});})
    .then(function(){logAudit('stock counted','stock',i.code,Q(b.q)+' \u2192 '+Q(x.q));return done(i.code+' counted');}).catch(function(e){free();fail(e);});});}
function history(id){var i=item(id),b=bal(id);openM('<div class="mtitle">'+esc(name(i))+'</div><div style="font-size:13px;margin-bottom:10px"><b>'+Q(b.q)+' '+esc(i.uom||'')+'</b> on hand, '+R2(b.v)+'</div>'+moveRows(moves.filter(function(m){return String(m.item_id)===String(id);}).reverse(),true)+'<div class="mfoot"><button class="btn" id="stX">Close</button></div>',860);g('stX').addEventListener('click',closeM);}
function undo(mid){
  var m=moves.filter(function(x){return String(x.id)===String(mid);})[0];if(!m)return;var i=item(m.item_id)||{},b=bal(m.item_id);
  if(b.q-num(m.qty)<-.0005)return toast('That stock has been issued since. Take the issue back first','e');
  cfm('Take this back?','It is removed as if it never happened: '+esc(i.code||'')+', '+Q(Math.abs(num(m.qty)))+' '+esc(i.uom||'')+'. For material that came back to the store, use Bring back.',function(){
    dbDel('stock_moves','id=eq.'+encodeURIComponent(m.id)).then(function(r){if(r&&r.ok===false)throw new Error('The database did not remove it');logAudit('stock entry removed','stock',i.code||'',m.kind+' '+Q(num(m.qty))+' '+(m.job_ref||m.bu||''));return done('Taken back');}).catch(fail);},'Take it back');}

/* ── a stock list out of Excel ───────────────────────────────────────── */
function readList(A){
  var W={code:/^(code|item ?code|item ?(no|number)|stock ?code|part ?(no|number)?)$/,descr:/^(desc|descr|description|item ?desc.*|item|name|product)$/,uom:/^(uom|unit|unit of measure|u\/m)$/,q:/^(qty|quantity|on ?hand|qty on hand|quantity on hand|count|stock)$/,c:/^(cost|unit ?cost|average ?cost|avg ?cost|cost ?price|price|unit ?price|cost each)$/,location:/^(location|bin|where|shelf|store|rack)$/,min_qty:/^(min|minimum|min ?qty|least to keep|re-?order level|reorder)$/};
  for(var r=0;r<Math.min(15,A.length);r++){
    var M={};(A[r]||[]).forEach(function(x,c){var t=String(x===null||x===undefined?'':x).trim().toLowerCase().replace(/\s*\(.*\)$/,'').replace(/\.$/,'');Object.keys(W).forEach(function(k){if(M[k]===undefined&&W[k].test(t))M[k]=c;});});
    if(M.descr===undefined||(M.code===undefined&&M.q===undefined))continue;
    return A.slice(r+1).map(function(x){var o={};Object.keys(M).forEach(function(k){o[k]=x[M[k]];});return o;}).filter(function(o){return String(o.descr||'').trim();});}
  return null;}
function imports(){
  var P=null;
  openM('<div class="mtitle">Import a stock list</div><div style="font-size:13px;line-height:1.7;margin-bottom:11px">An Excel file with a heading row. It needs a description, and can have a code, unit, quantity, cost each, location and least to keep. Items that are already here are left alone.</div><input type="file" id="imF" accept=".xlsx,.xls,.csv"><div id="imP" style="margin-top:12px"></div>'+foot('Import'),760);
  g('stGo').disabled=true;g('stX').addEventListener('click',closeM);
  g('imF').addEventListener('change',function(){var f=this.files[0];P=null;g('stGo').disabled=true;if(!f)return;f.arrayBuffer().then(function(b){
    var wb=XLSX.read(new Uint8Array(b),{type:'array'}),L=null;wb.SheetNames.some(function(n){L=readList(XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:null}));return !!L;});
    if(!L||!L.length)throw new Error('No heading row with a description was found');
    var have={},n=+nextCode().slice(3),dup=0;items.forEach(function(i){have[i.code.toLowerCase()]=1;});
    P=L.map(function(o){var c=String(o.code===null||o.code===undefined?'':o.code).trim()||'ST-'+String(n++).padStart(4,'0');if(have[c.toLowerCase()]){dup++;return null;}have[c.toLowerCase()]=1;return {code:c,descr:String(o.descr).trim(),uom:String(o.uom||'EA').trim(),location:String(o.location||'').trim(),min_qty:Math.max(0,num(o.min_qty)),q:Math.max(0,num(o.q)),c:Math.max(0,num(o.c))};}).filter(Boolean);
    var nil=P.filter(function(p){return p.q>0&&!p.c;}).length,tot=P.reduce(function(a,p){return a+p.q*p.c;},0);
    g('imP').innerHTML='<div style="font-size:13px;margin-bottom:8px"><b>'+P.length+' items, '+R(tot)+'</b>'+(dup?' \u00b7 '+dup+' already here, left alone':'')+(nil?' \u00b7 <span style="color:#B45309">'+nil+' with a quantity but no cost: they come in at nil value</span>':'')+'</div><div class="tw" style="max-height:260px"><table style="min-width:0;width:100%"><thead><tr><th>Code</th><th>Description</th><th class="num">Quantity</th><th>Unit</th><th class="num">Cost each</th></tr></thead><tbody>'+P.slice(0,40).map(function(p){return '<tr><td class="mono">'+esc(p.code)+'</td><td>'+esc(p.descr)+'</td><td class="num">'+Q(p.q)+'</td><td>'+esc(p.uom)+'</td><td class="num">'+R2(p.c)+'</td></tr>';}).join('')+'</tbody></table></div>';g('stGo').disabled=!P.length;
  }).catch(function(e){g('imP').innerHTML='<div class="empty">'+esc(e.message)+'</div>';});});
  g('stGo').addEventListener('click',function(){
    if(!P)return;var free=oncePress('stGo'),n=0,chain=Promise.resolve();
    for(var k=0;k<P.length;k+=100)(function(C){chain=chain.then(function(){return dbPost('stock_items',C.map(function(p){return {code:p.code,descr:p.descr,uom:p.uom,location:p.location,min_qty:p.min_qty,created_by:who()};}));}).then(function(r){
      var id={};r.forEach(function(x){id[x.code]=x.id;});n+=r.length;var M=C.filter(function(p){return p.q>0;}).map(function(p){return {item_id:id[p.code],move_date:td(),kind:'Count',qty:p.q,value:r2(p.q*p.c),note:'Opening stock',created_by:who()};});return M.length?dbPost('stock_moves',M):null;});})(P.slice(k,k+100));
    chain.then(function(){logAudit('stock list imported','stock','',n+' items');return done(n+' items imported');}).catch(function(e){free();fail(e);});});}
function excel(){xlx(shown().map(function(i){var b=bal(i.id);return {a:i.code,b:i.descr,c:i.location,d:b.q,e:i.uom,f:num(i.min_qty),g:b.q>0?r2(b.v/b.q):0,h:b.v};}),[{l:'Code',k:'a'},{l:'Description',k:'b',w:44},{l:'Location',k:'c'},{l:'On hand',k:'d'},{l:'Unit',k:'e',w:8},{l:'Least to keep',k:'f'},{l:'Average cost',k:'g',m:1},{l:'Value',k:'h',m:1}],'MM Stores '+td()+'.xlsx','Stores');}

document.addEventListener('click',function(e){
  var b=e.target.closest?e.target.closest('button'):null;if(!b)return;var c=b.classList,id=b.getAttribute('data-id');
  if(b.id==='stOut')return issue();if(b.id==='stBack')return issue('','',true);if(b.id==='stNew')return edit();if(b.id==='stImp')return imports();if(b.id==='stXl')return excel();
  if(c.contains('stTab')){tab=b.getAttribute('data-t');return go('stores');}
  if(c.contains('stOut'))return issue('',id);if(c.contains('stCnt'))return count(id);if(c.contains('stEd'))return edit(id);if(c.contains('stHis'))return history(id);if(c.contains('stUndo'))return undo(id);if(c.contains('stIn'))return bookIn(id);if(c.contains('stSkip'))return skip(id);
  if(c.contains('stIss'))return issue(b.getAttribute('data-ref'));});
document.addEventListener('input',function(e){if(e.target.id==='stQ'){fQ=e.target.value;redraw();}});
document.addEventListener('change',function(e){if(e.target.id==='stV'){fV=e.target.value;redraw();}});
return {load:load,page:page,moved:moved,onJob:onJob,valueAt:valueAt,issue:issue,_:{items:function(){return items;},bal:bal,waiting:waiting,readList:readList}};
})();
