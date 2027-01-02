/* MM Platform, v134: clients, client invoices and delivery notes.
   Loaded after app.js. One client list, one list of client invoices (Sage gives
   the number, the platform records it), and the delivery note a job leaves with. */
window.SALES=(function(){
'use strict';
var SQL='MM_Platform_v146_release.sql';
var clients=[],notes=[],old=[],off=false,fBU='',fYr='',fSt='',fQ='';
var g=function(i){return document.getElementById(i);};
var who=function(){return (cUser&&cUser.name)||'';};
var may=function(){return !!cUser&&((typeof euSelf==='function'&&euSelf())||{}).can_edit!==false;};
var fail=function(e){var m=e&&e.message||String(e);toast(/clients|client_id|delivery_notes|moved_to|credit_of|amount_paid|due_date|schema cache/i.test(m)&&/column|relation|find|exist/i.test(m)?'Run '+SQL+' in Supabase first':m,'e');};
var back=function(){go(curTab);};
var key=function(s){return String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();};
var by=function(L,id){for(var i=0;i<L.length;i++)if(String(L[i].id)===String(id))return L[i];return null;};

/* ── loading ─────────────────────────────────────────────────────────── */
function load(){
  return Promise.all([
    dbGetAll('clients').then(function(r){off=false;return r;}).catch(function(e){console.warn('clients:',e&&e.message);off=true;return [];}),
    dbGetAll('delivery_notes').catch(function(){return [];})
  ]).then(function(r){
    clients=(r[0]||[]).sort(function(a,b){return String(a.name).localeCompare(String(b.name));});
    notes=(r[1]||[]).sort(function(a,b){return String(b.dn_no).localeCompare(String(a.dn_no));});});}

/* ── one list of invoices ────────────────────────────────────────────────
   Finance held the value, the WIP list held the due date and the payment, and
   the same invoice had to be captured in both. The WIP, the job and the
   dashboard go on reading what they always read; it now comes off Finance. */
function paidOf(i){var v=num(i.order_val),p=num(i.amount_paid);return p||(i.status==='Paid'&&v>0?v:0);}
function dueOf(i){
  if(i.due_date)return String(i.due_date).slice(0,10);var d=String(i.invoiced_date||'').slice(0,10);if(!/^\d{4}-\d\d-\d\d$/.test(d))return null;
  var c=clientOf(findOrder(i.job_ref)),x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+(c?num(c.terms_days):30));return x.toISOString().slice(0,10);}
function isCredit(i){return i.kind==='Credit note';}
function sameAs(c){          /* the Finance invoice an old WIP one most likely is */
  var v=num(c.invoice_value)||num(c.value_claimed),L=invs.filter(function(i){return sameRef(i.job_ref,c.job_ref)&&!isCredit(i);});
  var n=key(c.invoice_no),a=n&&L.filter(function(i){return key(i.inv_ref)===n;})[0];
  return a||L.filter(function(i){return Math.abs(num(i.order_val)-v)<=1;})[0]||null;}
function claims(rows){
  if(rows)old=rows;
  var open=old.filter(function(c){return !c.moved_to;}),skip={};
  open.forEach(function(c){var i=sameAs(c);if(i)skip[i.id]=1;});
  var cr={},L=[];
  invs.forEach(function(i){if(isCredit(i)&&i.credit_of)cr[normRef(i.job_ref)+'|'+key(i.credit_of)]=(cr[normRef(i.job_ref)+'|'+key(i.credit_of)]||0)+num(i.order_val);});
  var used={};
  invs.forEach(function(i){
    if(skip[i.id]||isCredit(i))return;
    var k=normRef(i.job_ref)+'|'+key(i.inv_ref),c=cr[k]||0;if(c)used[k]=1;
    var v=Math.round((num(i.order_val)+c)*100)/100;
    L.push({id:'inv-'+i.id,_inv:i.id,job_ref:i.job_ref,invoice_no:i.inv_ref,invoice_value:v,value_claimed:v,invoice_date:String(i.invoiced_date||'').slice(0,10)||null,
      due_date:dueOf(i),amount_paid:paidOf(i),date_paid:i.date_paid||null,client_ref:i.client_ref||'',notes:(c?'less credit '+R2(-c)+(i.notes?'. ':''):'')+(i.notes||'')});});
  invs.forEach(function(i){
    if(!isCredit(i)||used[normRef(i.job_ref)+'|'+key(i.credit_of)])return;
    L.push({id:'inv-'+i.id,_inv:i.id,_credit:true,job_ref:i.job_ref,invoice_no:i.inv_ref,invoice_value:num(i.order_val),value_claimed:num(i.order_val),invoice_date:i.invoiced_date,due_date:null,amount_paid:0,date_paid:null,notes:i.notes||'Credit note'});});
  return open.concat(L).sort(function(a,b){return (+a.claim_no||0)-(+b.claim_no||0)||String(a.invoice_date||'').localeCompare(String(b.invoice_date||''));});}
function jobInvs(ref){return invs.filter(function(i){return sameRef(i.job_ref,ref);});}
function invoicedOn(ref,not){return jobInvs(ref).reduce(function(a,i){return a+(String(i.id)===String(not||'')?0:num(i.order_val));},0);}
/* a job's cost belongs to the job. Two invoices on it share the cost by value,
   so that the profit on them adds up to the profit on the job */
function share(i){
  var m=mx();m.share=m.share||{};if(m.share[i.id])return m.share[i.id];
  var live=calcInvLive(i.job_ref),J=jobInvs(i.job_ref),lm=0,ll=0,net=0,free=J.filter(function(x){if(isCredit(x))return false;if(x.cost_locked){lm+=num(x.mat_cost);ll+=num(x.labour_cost);return false;}net+=num(x.order_val);return true;});
  var mat=live.matSpent-lm,lab=live.labCost-ll;
  free.forEach(function(x,n){var s=free.length===1?1:net>0?num(x.order_val)/net:n===0?1:0;
    m.share[x.id]={matSpent:Math.round(mat*s),labCost:Math.round(lab*s),labHrs:Math.round(live.labHrs*s*10)/10,stHrs:live.stHrs,stCost:Math.round(live.stCost*s),poCount:live.poCount,wiCount:live.wiCount,part:s};});
  J.forEach(function(x){if(!m.share[x.id])m.share[x.id]=Object.assign({},live,{matSpent:num(x.mat_cost),labCost:num(x.labour_cost),part:1});});
  return m.share[i.id]||live;}

function invoice(id,ref,kind){
  var i=id?by(invs,id):null;if(id&&!i)return toast('That invoice is no longer there','e');
  if(off)return toast('Run '+SQL+' in Supabase first','e');
  var job=i?i.job_ref:ref,o=findOrder(job);if(!i&&!o)return toast(job+' is not in the Order Book','e');o=o||{};
  var cn=i?isCredit(i):kind==='Credit note',done=invoicedOn(job,id),val=num(o.order_val),left=Math.round((val-done)*100)/100,c=clientOf(o),T=c?num(c.terms_days):30;
  var plus=function(d){if(!/^\d{4}-\d\d-\d\d$/.test(d))return '';var x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+T);return x.toISOString().slice(0,10);};
  var V=i?Math.abs(num(i.order_val)):cn?0:Math.max(0,left),sh=i?share(i):null,others=jobInvs(job).filter(function(x){return !isCredit(x)&&String(x.id)!==String(id||'');}),F=function(l,el){return '<div class="mfr"><label>'+l+'</label>'+el+'</div>';};
  openM('<div class="mtitle">'+(i?(cn?'Credit note ':'Invoice ')+esc(i.inv_ref||''):cn?'New credit note':'New invoice')+' \u00b7 '+esc(job)+'</div>'
   +'<div style="background:#f4f6f9;border-radius:8px;padding:10px 13px;margin-bottom:12px;font-size:12px;line-height:1.7"><b>'+esc(c?c.name:o.client||(i&&i.client)||'')+'</b>'+(o.type?' \u00b7 '+esc(o.type):'')+'<br>Order value <b>'+R(val)+'</b> \u00b7 '+(i?'on other invoices':'invoiced so far')+' <b>'+R(done)+'</b> \u00b7 <span id="siLeft"></span></div>'
   +'<div class="f2">'+F(cn?'Sage credit note number':'Sage invoice number','<input id="siNo" value="'+esc(i?i.inv_ref:'')+'" placeholder="as Sage printed it">')+F('Date','<input type="date" id="siDt" value="'+(i?String(i.invoiced_date||'').slice(0,10):td())+'">')+'</div>'
   +'<div class="f2">'+F((cn?'Amount credited':'Invoice value')+' (R) excl. VAT','<input type="text" inputmode="decimal" id="siV" value="'+V+'">')
     +(cn?F('Against invoice','<select id="siOf"><option value="">The job in general</option>'+others.map(function(x){return '<option value="'+esc(x.inv_ref)+'"'+(i&&key(i.credit_of)===key(x.inv_ref)?' selected':'')+'>'+esc(x.inv_ref)+' \u00b7 '+R(num(x.order_val))+'</option>';}).join('')+'</select>')
        :F('Payment due','<input type="date" id="siDue" value="'+(i?dueOf(i)||'':plus(td()))+'">'))+'</div>'
   +(cn?'':'<div class="f2">'+F('Amount received','<input type="text" inputmode="decimal" id="siPa" value="'+(i?paidOf(i):0)+'">')+F('Date received','<input type="date" id="siPd" value="'+(i&&i.date_paid?String(i.date_paid).slice(0,10):'')+'">')+'</div>')
   +'<div class="f2">'+F('Client order number','<input id="siRef" value="'+esc(i?i.client_ref||'':o.client_po||'')+'">')+F('Overheads carried (R)','<input type="text" inputmode="decimal" id="siOh" value="'+(i?num(i.overheads):Math.round((cn?0:V)*.08))+'">')+'</div>'
   +F('Notes','<input id="siNt" value="'+esc(i?i.notes||'':'')+'">')
   +(cn?'<label style="display:flex;gap:8px;align-items:center;font-size:13px;margin:4px 0 10px"><input type="checkbox" id="siAgain"> This must be invoiced again, so put the job back on the list to invoice</label>'
       :o.id&&!o.invoiced?'<label style="display:flex;gap:8px;align-items:center;font-size:13px;margin:4px 0 10px"><input type="checkbox" id="siLast"> This is the last invoice. The job is finished and leaves the Order Book</label>':'')
   +(i&&!cn?'<details style="font-size:12px;border-top:1px solid var(--border);padding-top:9px"'+(i.cost_locked?' open':'')+'><summary style="cursor:pointer;color:var(--navy);font-weight:600">Cost on this invoice: material '+R(invEff(i).mat)+', labour '+R(invEff(i).lab)+'</summary>'
      +'<div style="color:var(--muted);line-height:1.6;margin:7px 0">Read from the job\u2019s purchases and booked hours'+(sh.part<.999?', shared between the invoices on this job by value':'')+'. Tick the box only to hold it at a figure of your own.</div>'
      +'<label style="display:flex;gap:8px;align-items:center;margin-bottom:8px"><input type="checkbox" id="siFix"'+(i.cost_locked?' checked':'')+'> Hold the cost at</label><div class="f2">'+F('Material (R)','<input type="text" inputmode="decimal" id="siM" value="'+invEff(i).mat+'">')+F('Labour (R)','<input type="text" inputmode="decimal" id="siL" value="'+invEff(i).lab+'">')+'</div></details>':'')
   +'<div class="mfoot">'+(i?'<button class="btn btn-del" id="siDel">Delete</button>':'')+'<button class="btn" id="siX">Cancel</button><button class="btn btn-p" id="siGo">'+(i?'Save':cn?'Save credit note':'Save invoice')+'</button></div>',680);
  var touched=!!i,ticked=false,calc=function(){
    var v=gvn('siV'),r=Math.round((val-done-(cn?-v:v))*100)/100;
    g('siLeft').innerHTML=!(val>0)?'<span style="color:#B45309">this job has no order value yet</span>':r<-1?'<b style="color:#C0392B">'+R(-r)+' more than the order value</b>':'<b>'+R(Math.max(0,r))+'</b> left to invoice after this';
    if(!touched&&!cn)g('siOh').value=Math.round(v*.08);
    if(g('siLast')&&!ticked)g('siLast').checked=val>0&&r<=1;};
  g('siV').addEventListener('input',calc);g('siOh').addEventListener('input',function(){touched=true;});if(g('siLast'))g('siLast').addEventListener('change',function(){ticked=true;});
  if(!cn&&!i)g('siDt').addEventListener('change',function(){g('siDue').value=plus(g('siDt').value);});
  calc();g('siX').addEventListener('click',closeM);
  if(i)g('siDel').addEventListener('click',function(){cfm('Delete '+esc(i.inv_ref||'this record')+'?','It is taken out of the invoiced figures. If Sage credited it, capture a credit note instead.',function(){
    dbDel('invoices','id=eq.'+encodeURIComponent(i.id)).then(function(r){if(r&&r.ok===false)throw new Error('The database did not delete it');logAudit('invoice deleted','invoice',i.inv_ref,job+' '+R(num(i.order_val)));
      return o.id&&o.invoiced&&!jobInvs(job).some(function(x){return String(x.id)!==String(i.id);})?dbPatch('orders','id=eq.'+encodeURIComponent(o.id),{invoiced:false}):null;})
    .then(loadAll).then(function(){closeM();back();toast('Deleted','s');}).catch(fail);});});
  g('siGo').addEventListener('click',function(){
    var no=gv('siNo').trim(),v=gvn('siV');
    if(!no)return toast('Give the number Sage printed on it','e');if(!fmtD(gv('siDt')))return toast('Give the date on it','e');if(!(v>0))return toast('The value must be more than nil','e');
    var b={inv_ref:no,job_ref:job,client:c?c.name:o.client||(i&&i.client)||'',bu:o.bu||(i&&i.bu)||'',order_val:cn?-v:v,overheads:gvn('siOh'),invoiced_date:fmtD(gv('siDt')),client_ref:gv('siRef'),notes:gv('siNt'),kind:cn?'Credit note':'Invoice'};
    if(cn){b.credit_of=gv('siOf');b.status='Credit note';}
    else{b.due_date=fmtD(gv('siDue'))||null;b.amount_paid=gvn('siPa');b.date_paid=fmtD(gv('siPd'))||null;
      if(b.amount_paid>0&&!b.date_paid)return toast('Give the date the money came in','e');if(b.date_paid&&!(b.amount_paid>0))return toast('Give the amount that was received','e');
      b.status=b.amount_paid>=v-.5?'Paid':b.amount_paid>0?'Part paid':'Outstanding';}
    if(g('siFix')){b.cost_locked=g('siFix').checked;if(b.cost_locked){b.mat_cost=gvn('siM');b.labour_cost=gvn('siL');}}
    if(!i){b.created_by=who();b.mat_cost=0;b.labour_cost=0;}
    var last=g('siLast')&&g('siLast').checked,again=g('siAgain')&&g('siAgain').checked,free=oncePress('siGo');
    dbGetAll('invoices').then(function(L){
      if(L.some(function(x){return key(x.inv_ref)===key(no)&&String(x.id)!==String(i?i.id:'');}))throw new Error(no+' is already captured. Nothing was saved');
      return i?dbPatch('invoices','id=eq.'+encodeURIComponent(i.id),b):dbPost('invoices',b);})
    .then(function(){logAudit(i?'invoice changed':cn?'credit note captured':'invoice captured','invoice',no,job+' '+R(b.order_val));
      if(o.id&&last)return dbPatch('orders','id=eq.'+encodeURIComponent(o.id),{invoiced:true,status:'Completed'});
      if(o.id&&again)return dbPatch('orders','id=eq.'+encodeURIComponent(o.id),{invoiced:false});})
    .then(loadAll).then(function(){closeM();back();toast(no+' saved','s');}).catch(function(e){free();fail(e);});});}

/* ── Finance ─────────────────────────────────────────────────────────── */
function rows(){
  var y=fYr||String(activeFY()),q=key(fQ);
  return invs.filter(function(i){
    var owe=!isCredit(i)&&num(i.order_val)-paidOf(i)>.5,late=owe&&dd(dueOf(i))<0;
    if(y!=='all'&&String(i.invoiced_date||'').slice(0,4)!==y&&!(owe&&!fYr))return false;
    if(fBU&&i.bu!==fBU)return false;if(fSt==='owe'&&!owe||fSt==='late'&&!late||fSt==='paid'&&(owe||isCredit(i))||fSt==='cn'&&!isCredit(i))return false;
    return !q||key([i.inv_ref,i.job_ref,nameOf(findOrder(i.job_ref))||i.client,i.client].join(' ')).indexOf(q)>=0;})
  .sort(function(a,b){return String(b.invoiced_date||'').localeCompare(String(a.invoiced_date||''));});}
function ready(){
  return orders.filter(function(o){if(o.invoiced||o.status==='Cancelled'||!inFY(o)||(buScoped()&&!inMyBUs(o.bu)))return false;return o.status==='Completed'||!!o.actual_delivery||notes.some(function(n){return n.last_one&&n.status==='Signed'&&sameRef(n.job_ref,o.ref);});});}
function body(){
  var L=rows();if(!L.length)return '<tr><td colspan="13" class="empty">No invoices here</td></tr>';
  return L.map(function(i){
    var cn=isCredit(i),e=invEff(i),p=invProfit(i),v=num(i.order_val),m=v>0?Math.round(p/v*100):0,pd=paidOf(i),out=cn?0:v-pd,due=cn?'':dueOf(i),late=out>.5&&due&&dd(due)<0;
    return '<tr data-inv="'+esc(i.id)+'" style="cursor:pointer"><td class="mono" style="font-weight:600;color:var(--navy)">'+esc(i.inv_ref||'')+'</td><td class="mono">'+esc(i.job_ref||'')+'</td><td style="max-width:240px" title="'+esc(i.client||'')+'">'+esc(nameOf(findOrder(i.job_ref))||i.client||'')+'</td><td><span class="badge b-bu">'+esc(i.bu||'')+'</span></td><td class="mono">'+fd(String(i.invoiced_date||'').slice(0,10))+'</td>'
     +'<td class="num">'+R(v)+'</td><td class="num">'+(cn?'':R(e.mat))+(e.locked?' <span title="Held at a figure of your own">&#128274;</span>':'')+'</td><td class="num">'+(cn?'':R(e.lab))+'</td><td class="num" style="font-weight:700;color:'+(p<0?'#C0392B':'#2F7A4F')+'">'+R(p)+'</td><td class="num">'+(v>0?m+'%':'')+'</td>'
     +'<td class="mono"'+(late?' style="color:#C0392B;font-weight:700"':'')+'>'+(due?fd(due):'')+(late?' <span style="font-size:10px">'+Math.abs(dd(due))+'d late</span>':'')+'</td><td class="num">'+(out>.5?R(out):'')+'</td>'
     +'<td><span class="badge '+(cn?'b-inv':out<=.5?'b-done':late?'b-lost':pd>0?'b-prog':'b-open')+'">'+(cn?'Credit note':out<=.5?'Paid':late?'Overdue':pd>0?'Part paid':'Outstanding')+'</span></td></tr>';}).join('');}
function kp(){
  var y=fYr||String(activeFY()),Y=invs.filter(function(i){return (y==='all'||String(i.invoiced_date||'').slice(0,4)===y)&&(!fBU||i.bu===fBU);}),s=function(f){return Y.reduce(function(a,i){return a+f(i);},0);},T=s(function(i){return num(i.order_val);}),P=s(invProfit),
    D=invs.filter(function(i){return !isCredit(i)&&(!fBU||i.bu===fBU)&&num(i.order_val)-paidOf(i)>.5;}),sum=function(L){return L.reduce(function(a,i){return a+num(i.order_val)-paidOf(i);},0);},LT=D.filter(function(i){return dd(dueOf(i))<0;}),mg=T>0?Math.round(P/T*100):0,
    k=function(c,l,v,t){return '<div class="kpi '+c+'"><div class="kpi-l">'+l+'</div><div class="kpi-v">'+v+'</div>'+(t?'<div class="kpi-s">'+t+'</div>':'')+'</div>';},w=y==='all'?'all years':y;
  return k('cgo','Invoiced',R(T),w+', after credit notes')+k('cn','Cost',R(T-P),w)+k(P>=0?'cg':'cr','Gross profit',R(P),w)+k(mg>20?'cg':mg>10?'ca':'cr','Gross margin',mg+'%',w)+k('cb','Clients owe us',R(sum(D)),D.length+' invoice'+(D.length===1?'':'s'))+k(LT.length?'cr':'cg','Overdue',R(sum(LT)),LT.length?LT.length+' past the due date':'none');}
function page(){
  var Rd=ready(),U=off?[]:old.filter(function(c){return !c.moved_to;}),yrs={};invs.forEach(function(i){var y=String(i.invoiced_date||'').slice(0,4);if(/^\d{4}$/.test(y))yrs[y]=1;});yrs[activeFY()]=1;
  return (off?'<div class="alert-a">&#9888; Run '+SQL+' in Supabase to capture invoices, clients and delivery notes.</div>':'')
   +'<div class="kpis" id="siK">'+kp()+'</div>'
   +(U.length?'<div style="background:#ebf4ff;border:1px solid #bee3f8;border-radius:8px;padding:11px 15px;margin-bottom:13px;font-size:13px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><span style="flex:1 1 320px"><b>'+U.length+' invoice'+(U.length===1?'':'s')+' from the old WIP list still '+(U.length===1?'has':'have')+' to be joined to this one.</b> Until then '+(U.length===1?'it counts':'they count')+' for debtors but not for the invoiced figures.</span><button class="btn btn-p btn-sm" id="siJoin">Join them</button></div>':'')
   +(Rd.length?'<div class="card" style="margin-bottom:13px"><div class="card-hd"><h3>Ready to invoice</h3><div class="card-hd-r"><span style="font-size:11px;color:var(--muted)">Completed or delivered, not fully invoiced</span></div></div><div class="tw" style="max-height:250px"><table style="min-width:820px"><thead><tr><th>Job</th><th>Client</th><th>BU</th><th>Delivered</th><th>Delivery note</th><th class="num">Order value</th><th class="num">Left to invoice</th><th></th></tr></thead><tbody>'
     +Rd.map(function(o){var N=notes.filter(function(n){return n.status!=='Cancelled'&&sameRef(n.job_ref,o.ref);});return '<tr><td class="mono">'+esc(o.ref)+'</td><td>'+esc(nameOf(o)||o.client||'')+'</td><td><span class="badge b-bu">'+esc(o.bu||'')+'</span></td><td class="mono">'+(o.actual_delivery?fd(String(o.actual_delivery).slice(0,10)):'')+'</td><td class="mono">'+esc(N.map(function(n){return n.dn_no+(n.status==='Signed'?' signed':'');}).join(', '))+'</td><td class="num">'+(num(o.order_val)>0?R(num(o.order_val)):'<span style="color:#B45309">no value</span>')+'</td><td class="num" style="font-weight:600">'+R(Math.max(0,num(o.order_val)-invoicedOn(o.ref)))+'</td><td><button class="btn btn-sm btn-p siNew" data-ref="'+esc(o.ref)+'">Capture invoice</button></td></tr>';}).join('')+'</tbody></table></div></div>':'')
   +'<div class="card"><div class="card-hd" style="flex-wrap:wrap;gap:8px"><h3>Client invoices</h3><div class="card-hd-r" style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn btn-sm" id="siCli">Clients</button><button class="btn btn-sm" id="costChkBtn">Cost before and after</button><button class="btn btn-e" id="expFinBtn">&#8595; Excel</button><button class="btn btn-sm" id="siCn">+ Credit note</button><button class="btn btn-p btn-sm" id="siAdd">+ Invoice</button></div></div>'
   +'<div class="toolbar"><input type="text" id="siQ" placeholder="Invoice, MM number or client" value="'+esc(fQ)+'"><select id="siBu"><option value="">All BUs</option>'+BUS.map(function(b){return '<option'+(fBU===b?' selected':'')+'>'+esc(b)+'</option>';}).join('')+'</select><select id="siYr"><option value="">'+activeFY()+' and anything still unpaid</option>'+Object.keys(yrs).sort().reverse().map(function(y){return '<option value="'+y+'"'+(fYr===y?' selected':'')+'>'+y+' only</option>';}).join('')+'<option value="all"'+(fYr==='all'?' selected':'')+'>All years</option></select><select id="siSt">'+[['','Every status'],['owe','Still to be paid'],['late','Overdue'],['paid','Paid'],['cn','Credit notes']].map(function(x){return '<option value="'+x[0]+'"'+(fSt===x[0]?' selected':'')+'>'+x[1]+'</option>';}).join('')+'</select></div>'
   +'<div class="tw"><style>.siT th,.siT td{padding:10px 8px!important}</style><table class="siT" style="min-width:1080px"><thead><tr><th>Sage number</th><th>Job</th><th>Client</th><th>BU</th><th>Date</th><th class="num">Value</th><th class="num">Material</th><th class="num">Labour</th><th class="num">Profit</th><th class="num">Margin</th><th>Due</th><th class="num">Owed</th><th>Status</th></tr></thead><tbody id="siB">'+body()+'</tbody></table></div></div>';}
function redraw(){if(g('siB'))g('siB').innerHTML=body();if(g('siK'))g('siK').innerHTML=kp();}
function excel(){
  xlx(rows().map(function(i){var e=invEff(i),v=num(i.order_val),o=findOrder(i.job_ref);return {a:i.inv_ref,k:i.kind||'Invoice',b:i.job_ref,c:nameOf(o)||i.client||'',d:i.bu,e:v,f:isCredit(i)?0:e.mat,g:isCredit(i)?0:e.lab,h:num(i.overheads),i:invProfit(i),j:fd(String(i.invoiced_date||'').slice(0,10)),l:isCredit(i)?'':fd(dueOf(i)),m:paidOf(i),n:isCredit(i)?0:v-paidOf(i),o:i.status||''};}),
   [{k:'a',l:'Sage number',w:15},{k:'k',l:'Type',w:12},{k:'b',l:'Job',w:10},{k:'c',l:'Client',w:28},{k:'d',l:'BU',w:16},{k:'e',l:'Value',w:15,m:1},{k:'f',l:'Material',w:14,m:1},{k:'g',l:'Labour',w:14,m:1},{k:'h',l:'Overheads',w:14,m:1},{k:'i',l:'Profit',w:14,m:1},{k:'j',l:'Date',w:12},{k:'l',l:'Due',w:12},{k:'m',l:'Received',w:14,m:1},{k:'n',l:'Owed',w:14,m:1},{k:'o',l:'Status',w:13}],'MM_Invoices.xlsx','Invoices');}
function pick(kind){
  var L=orders.filter(function(o){return o.status!=='Cancelled'&&(kind?jobInvs(o.ref).length:!o.invoiced);}).sort(function(a,b){return String(b.ref).localeCompare(String(a.ref),undefined,{numeric:true});});
  openM('<div class="mtitle">'+(kind||'Invoice')+' for which job?</div><div class="mfr"><label>MM number</label><input id="spQ" list="spL" placeholder="Type the MM number or part of the client"><datalist id="spL">'+L.slice(0,900).map(function(o){return '<option value="'+esc(o.ref)+'">'+esc((nameOf(o)||o.client||'')+' '+(num(o.order_val)?R(num(o.order_val)):''))+'</option>';}).join('')+'</datalist></div><div class="mfoot"><button class="btn" id="spX">Cancel</button><button class="btn btn-p" id="spGo">Next</button></div>',460);
  g('spX').addEventListener('click',closeM);g('spQ').focus();var go1=function(){var o=L.filter(function(x){return sameRef(x.ref,gv('spQ'));})[0];if(!o)return toast(kind?'That job has no invoice to credit':'That MM number is not open in the Order Book','e');invoice('',o.ref,kind);};
  g('spGo').addEventListener('click',go1);g('spQ').addEventListener('keydown',function(e){if(e.key==='Enter')go1();});}

/* ── joining the two old lists, once ─────────────────────────────────── */
function join(){
  var U=old.filter(function(c){return !c.moved_to;});
  openM('<div class="mtitle">Join the old WIP invoices to Finance</div><div style="font-size:13px;line-height:1.7;margin-bottom:11px">Where the job and the value agree, the platform suggests it is <b>the same invoice</b>: Finance then takes the number, the due date and the payment from the WIP list. Check each line before you save.</div>'
   +'<div class="tw" style="max-height:52vh"><table style="min-width:860px"><thead><tr><th>Job</th><th>WIP invoice</th><th>Date</th><th class="num">Value</th><th class="num">Received</th><th>What is it?</th></tr></thead><tbody>'
   +U.map(function(c){var s=sameAs(c),v=num(c.invoice_value)||num(c.value_claimed),J=jobInvs(c.job_ref).filter(function(i){return !isCredit(i);});
     return '<tr><td class="mono">'+esc(c.job_ref)+'</td><td class="mono">'+esc(c.invoice_no||'no number')+'</td><td class="mono">'+fd(String(c.invoice_date||c.date_submitted||'').slice(0,10))+'</td><td class="num">'+R(v)+'</td><td class="num">'+(num(c.amount_paid)?R(num(c.amount_paid)):'')+'</td><td><select class="sjS" data-id="'+esc(c.id)+'" style="max-width:330px">'
      +J.map(function(i){return '<option value="'+esc(i.id)+'"'+(s&&s.id===i.id?' selected':'')+'>The same as '+esc(i.inv_ref)+' \u00b7 '+R(num(i.order_val))+'</option>';}).join('')+(v>0?'<option value="new"'+(!s&&c.invoice_no?' selected':'')+'>A separate invoice: add it to Finance</option>':'')+'<option value="none"'+(!s&&!(v>0&&c.invoice_no)?' selected':'')+'>Not an invoice: leave it out</option></select></td></tr>';}).join('')
   +'</tbody></table></div><div class="mfoot"><button class="btn" id="sjX">Cancel</button><button class="btn btn-p" id="sjGo">Join '+U.length+' line'+(U.length===1?'':'s')+'</button></div>',960);
  g('sjX').addEventListener('click',closeM);
  g('sjGo').addEventListener('click',function(){
    var S=[].map.call(document.querySelectorAll('.sjS'),function(x){return {c:by(U,x.getAttribute('data-id')),v:x.value};}),seen={},twice=S.filter(function(x){if(x.v==='new'||x.v==='none')return false;if(seen[x.v])return true;seen[x.v]=1;})[0];
    if(twice)return toast('Two lines on '+twice.c.job_ref+' are joined to the same Finance invoice. Only one of them can be','e');
    var free=oncePress('sjGo'),p=Promise.resolve(),n=0;
    S.forEach(function(x){p=p.then(function(){
      var c=x.c,v=num(c.invoice_value)||num(c.value_claimed),q='id=eq.'+encodeURIComponent(c.id),pay={due_date:c.due_date||null,date_paid:c.date_paid||null,amount_paid:num(c.amount_paid),client_ref:c.client_ref||'',notes:c.notes||''},mark=function(to){n++;return dbPatch('job_claims',q,{moved_to:String(to)});};
      if(x.v==='none')return mark('left out');
      var st=function(val){return pay.amount_paid>=val-.5?'Paid':pay.amount_paid>0?'Part paid':'Outstanding';};
      if(x.v!=='new'){var i=by(invs,x.v),b=Object.assign({},pay);if(c.invoice_no)b.inv_ref=c.invoice_no;if(!(pay.amount_paid>0)&&i.status==='Paid')delete b.amount_paid;else b.status=st(num(i.order_val));if(!b.notes)delete b.notes;return dbPatch('invoices','id=eq.'+encodeURIComponent(i.id),b).then(function(){return mark(i.id);});}
      var o=findOrder(c.job_ref)||{};
      return dbGetAll('invoices').then(function(L){          /* a run that was cut off half way is picked up, not doubled */
        var h=L.filter(function(y){return sameRef(y.job_ref,c.job_ref)&&key(y.inv_ref)===key(c.invoice_no)&&key(c.invoice_no);})[0];if(h)return [h];
        return dbPost('invoices',Object.assign({inv_ref:c.invoice_no||'no number',job_ref:c.job_ref,client:o.client||'',bu:o.bu||'',order_val:v,mat_cost:0,labour_cost:0,overheads:0,invoiced_date:c.invoice_date||c.date_submitted||null,status:st(v),kind:'Invoice',created_by:who()},pay));}).then(function(r){return mark(r&&r[0]?r[0].id:'added');});});});
    p.then(function(){logAudit('invoice lists joined','invoice','',n+' lines');return loadAll();}).then(function(){closeM();back();toast('Joined. There is now one list','s');}).catch(function(e){free();loadAll();fail(e);});});}

/* ── clients ─────────────────────────────────────────────────────────── */
function clientOf(o){return o&&o.client_id?by(clients,o.client_id):null;}
function nameOf(o){var c=clientOf(o);return c?c.name:'';}
function find(t){var k=key(t);if(!k)return null;return clients.filter(function(c){return key(c.name)===k||String(c.aliases||'').split(',').some(function(a){return key(a)===k;});})[0]||null;}
function guess(t){           /* the longest name or alias that the text starts with */
  var k=' '+key(t)+' ',best=null,n=0;clients.forEach(function(c){[c.name].concat(String(c.aliases||'').split(',')).forEach(function(a){a=key(a);if(a&&k.indexOf(' '+a+' ')===0&&a.length>n){best=c;n=a.length;}});});return best;}
function listHtml(id){return '<datalist id="'+id+'">'+clients.filter(function(c){return c.active!==false;}).map(function(c){return '<option value="'+esc(c.name)+'">';}).join('')+'</datalist>';}
/* a form says which client. Resolves to the id, null where the list is not in
   use yet, and stops where somebody types a name that is not on it */
function need(text,was){
  if(off||!clients.length)return Promise.resolve(null);
  var c=find(text)||(was?null:guess(text));if(c)return Promise.resolve(c.id);
  if(was)return Promise.resolve(null);
  return Promise.reject(new Error('\u201c'+String(text||'').slice(0,40)+'\u201d is not on the client list. Choose a client from the list, or add it under Clients'));}
function stats(c){
  var y=String(activeFY()),O=orders.filter(function(o){return String(o.client_id||'')===String(c.id);}),s={jobs:O.filter(function(o){return !o.invoiced&&o.status!=='Cancelled'&&o.status!=='Completed';}).length,book:0,inv:0,owe:0,late:0,all:O.length+leads.filter(function(l){return String(l.client_id||'')===String(c.id);}).length};
  O.forEach(function(o){if(!o.invoiced&&o.status!=='Cancelled')s.book+=num(o.order_val);jobInvs(o.ref).forEach(function(i){if(String(i.invoiced_date||'').slice(0,4)===y)s.inv+=num(i.order_val);var w=isCredit(i)?num(i.order_val):num(i.order_val)-paidOf(i);if(Math.abs(w)>.5){s.owe+=w;if(w>0&&dd(dueOf(i))<0)s.late+=w;}});});return s;}
function loose(){return orders.filter(function(o){return !clientOf(o)&&o.status!=='Cancelled';}).map(function(o){return {t:'orders',r:o};}).concat(leads.filter(function(l){return !clientOf(l)&&l.status!=='Moved';}).map(function(l){return {t:'leads',r:l};}));}
function list(){
  if(off)return toast('Run '+SQL+' in Supabase first','e');
  var n=loose().length,S=clients.map(function(c){return {c:c,s:stats(c)};}).sort(function(a,b){return b.s.inv+b.s.book-a.s.inv-a.s.book;});
  openM('<div class="mtitle">Clients</div>'
   +(n&&may()?'<div style="background:#fffbeb;border-left:3px solid #C8891A;padding:10px 14px;margin-bottom:12px;font-size:13px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><span style="flex:1 1 300px"><b>'+n+(n===1?' job or quote has':' jobs and quotes have')+' no client linked.</b> Their client field holds a description.</span><button class="btn btn-p btn-sm" id="clSort">Sort them out</button></div>':'')
   +(S.length?'<div class="tw" style="max-height:54vh"><table style="min-width:900px"><thead><tr><th>Client</th><th>Contact</th><th>Terms</th><th class="num">Open jobs</th><th class="num">Order book</th><th class="num">Invoiced '+activeFY()+'</th><th class="num">Owes us</th><th class="num">Overdue</th></tr></thead><tbody>'
     +S.map(function(x){var c=x.c,s=x.s;return '<tr class="clR" data-id="'+esc(c.id)+'" style="cursor:pointer'+(c.active===false?';opacity:.55':'')+'"><td style="font-weight:600;color:var(--navy)">'+esc(c.name)+(c.active===false?' (not active)':'')+'</td><td>'+esc([c.contact,c.phone].filter(Boolean).join(', '))+'</td><td>'+num(c.terms_days)+' days</td><td class="num">'+s.jobs+'</td><td class="num">'+R(s.book)+'</td><td class="num">'+R(s.inv)+'</td><td class="num">'+(s.owe?R(s.owe):'')+'</td><td class="num"'+(s.late?' style="color:#C0392B;font-weight:700"':'')+'>'+(s.late?R(s.late):'')+'</td></tr>';}).join('')+'</tbody></table></div>':'<div class="empty">No clients yet. Sort the jobs out and the list builds itself, or add one by hand.</div>')
   +'<div class="mfoot"><button class="btn" id="clX">Close</button>'+(S.length?'<button class="btn" id="clXl">&#8595; Excel</button>':'')+(may()?'<button class="btn btn-p" id="clAdd">+ Add client</button>':'')+'</div>',1060);
  g('clX').addEventListener('click',closeM);if(g('clAdd'))g('clAdd').addEventListener('click',function(){one('');});if(g('clSort'))g('clSort').addEventListener('click',sorter);
  if(g('clXl'))g('clXl').addEventListener('click',function(){xlx(S.map(function(x){return {a:x.c.name,b:x.c.contact,c:x.c.email,d:x.c.phone,e:num(x.c.terms_days),f:x.s.jobs,g:x.s.book,h:x.s.inv,i:x.s.owe,j:x.s.late};}),[{k:'a',l:'Client',w:30},{k:'b',l:'Contact',w:20},{k:'c',l:'Email',w:26},{k:'d',l:'Phone',w:15},{k:'e',l:'Terms (days)',w:12},{k:'f',l:'Open jobs',w:11},{k:'g',l:'Order book',w:15,m:1},{k:'h',l:'Invoiced '+activeFY(),w:15,m:1},{k:'i',l:'Owes us',w:15,m:1},{k:'j',l:'Overdue',w:15,m:1}],'MM_Clients.xlsx','Clients');});
  [].forEach.call(document.querySelectorAll('.clR'),function(r){r.addEventListener('click',function(){one(r.getAttribute('data-id'));});});}
function one(id){
  var c=id?by(clients,id):{terms_days:30,active:true};if(!c)return;var F=function(l,i,v,x){return '<div class="mfr"><label>'+l+'</label><input id="'+i+'" value="'+esc(v===undefined||v===null?'':v)+'"'+(x||'')+'></div>';},E=may();
  openM('<div class="mtitle">'+(id?esc(c.name):'New client')+'</div>'+F('Client name','cnN',c.name)+'<div class="f2">'+F('Contact person','cnC',c.contact)+F('Payment terms (days)','cnT',num(c.terms_days),' inputmode="numeric"')+'</div><div class="f2">'+F('Email','cnE',c.email)+F('Telephone','cnP',c.phone)+'</div>'+F('VAT number','cnV',c.vat_no)
   +'<div class="mfr"><label>Delivery address</label><textarea id="cnA" rows="4">'+esc(c.address||'')+'</textarea></div>'+F('Also written as (separate with commas)','cnL',c.aliases)
   +(id?'<label style="display:flex;gap:8px;align-items:center;font-size:13px"><input type="checkbox" id="cnK"'+(c.active!==false?' checked':'')+'> Active</label>':'')
   +'<div class="mfoot">'+(id&&E&&!stats(c).all?'<button class="btn btn-del" id="cnD">Delete</button>':'')+'<button class="btn" id="cnX">Back</button>'+(E?'<button class="btn btn-p" id="cnGo">Save</button>':'')+'</div>',620);
  g('cnX').addEventListener('click',list);
  if(g('cnD'))g('cnD').addEventListener('click',function(){cfm('Delete '+esc(c.name)+'?','No job or quote uses it.',function(){dbDel('clients','id=eq.'+c.id).then(load).then(list).catch(fail);});});
  if(g('cnGo'))g('cnGo').addEventListener('click',function(){
    var nm=gv('cnN').trim(),h=find(nm);if(!nm)return toast('Give the client a name','e');if(h&&String(h.id)!==String(id||''))return toast(nm+' is already on the list as '+h.name,'e');
    var b={name:nm,contact:gv('cnC').trim(),terms_days:Math.max(0,Math.round(gvn('cnT'))),email:gv('cnE').trim(),phone:gv('cnP').trim(),vat_no:gv('cnV').trim(),address:gv('cnA').trim(),aliases:gv('cnL').trim(),updated_by:who(),updated_at:new Date().toISOString()};
    if(id)b.active=g('cnK').checked;else b.created_by=who();var free=oncePress('cnGo');
    (id?dbPatch('clients','id=eq.'+id,b):dbPost('clients',b)).then(function(){logAudit(id?'client changed':'client added','client',nm,'');return load();}).then(list).catch(function(e){free();fail(e);});});}
/* Old jobs carry a description where the client belongs. They are grouped by
   the word they begin with, and one answer settles the whole group. */
function sorter(){
  var G={},L=loose();
  L.forEach(function(x){var t=String(x.r.client||'').trim(),w=key(t).split(' ')[0]||'(nothing)',k=w.toUpperCase(),c=guess(t);if(!G[k])G[k]={k:k,L:[],c:null};G[k].L.push(x);if(c)G[k].c=c;});
  var A=Object.keys(G).map(function(k){return G[k];}).sort(function(a,b){return b.L.length-a.L.length||(a.k<b.k?-1:1);});
  openM('<div class="mtitle">Which client is it?</div><div style="font-size:13px;line-height:1.7;margin-bottom:11px">These jobs are grouped by the word they start with. Type the client\u2019s proper name next to a group, and every job in it is linked. Leave a group empty to do it later. The wording on the jobs does not change. Open a group to give one job a different client.</div>'+listHtml('soL')
   +'<div style="max-height:54vh;overflow:auto">'+A.map(function(x,i){return '<div style="border:1px solid var(--border);border-radius:8px;margin-bottom:8px;padding:9px 12px"><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><b style="min-width:120px;color:var(--navy)">'+esc(x.k)+'</b><span style="font-size:12px;color:var(--muted);min-width:70px">'+x.L.length+' job'+(x.L.length===1?'':'s')+'</span><input class="soG" data-i="'+i+'" list="soL" placeholder="Client name" value="'+esc(x.c?x.c.name:'')+'" style="flex:1 1 240px;padding:7px 9px;border:1px solid var(--border);border-radius:7px;font:inherit"></div>'
     +'<details style="margin-top:6px;font-size:12px"><summary style="cursor:pointer;color:var(--muted)">'+esc(x.L.slice(0,2).map(function(y){return y.r.ref+' '+y.r.client;}).join('; ').slice(0,110))+'</summary><table style="min-width:0;margin-top:6px"><tbody>'+x.L.map(function(y,j){return '<tr><td class="mono" style="padding:4px 8px">'+esc(y.r.ref||'')+'</td><td style="padding:4px 8px;white-space:normal">'+esc(y.r.client||'')+'</td><td style="padding:4px 8px"><input class="soJ" data-i="'+i+'" data-j="'+j+'" list="soL" placeholder="as the group" style="padding:4px 7px;border:1px solid var(--border);border-radius:6px;font:inherit;width:190px"></td></tr>';}).join('')+'</tbody></table></details></div>';}).join('')+'</div>'
   +'<div class="mfoot"><button class="btn" id="soX">Back</button><button class="btn btn-p" id="soGo">Link the jobs</button></div>',940);
  g('soX').addEventListener('click',list);
  g('soGo').addEventListener('click',function(){
    var want=[],own={},names={};
    [].forEach.call(document.querySelectorAll('.soJ'),function(e){var v=e.value.trim();if(v)own[e.getAttribute('data-i')+'|'+e.getAttribute('data-j')]=v;});
    [].forEach.call(document.querySelectorAll('.soG'),function(e){var i=e.getAttribute('data-i'),v=e.value.trim();A[i].L.forEach(function(x,j){var n=own[i+'|'+j]||v;if(!n)return;want.push({x:x,n:n});var k=key(n);names[k]=names[k]||{n:n,al:{}};if(n===v&&key(A[i].k)!==k&&A[i].k!=='(NOTHING)')names[k].al[A[i].k]=1;});});
    if(!want.length)return toast('Type a client next to at least one group','e');
    var fresh=Object.keys(names).filter(function(k){return !find(names[k].n);}),run=function(){
      var free=oncePress('soGo'),p=Promise.resolve(),n=0;
      Object.keys(names).forEach(function(k){p=p.then(function(){var N=names[k],c=find(N.n),al=Object.keys(N.al);
        if(c){var have=String(c.aliases||'').split(',').map(key),add=al.filter(function(a){return have.indexOf(key(a))<0&&key(c.name).indexOf(key(a))!==0;});return add.length?dbPatch('clients','id=eq.'+c.id,{aliases:[c.aliases].concat(add).filter(Boolean).join(', ')}):null;}
        return dbPost('clients',{name:N.n,aliases:al.filter(function(a){return key(N.n).indexOf(key(a))!==0;}).join(', '),terms_days:30,created_by:who()});}).then(load);});
      p.then(function(){var q=Promise.resolve();
        want.forEach(function(w){q=q.then(function(){var c=find(w.n);if(!c)throw new Error(w.n+' was not saved');n++;return dbPatch(w.x.t,'id=eq.'+encodeURIComponent(w.x.r.id),{client_id:String(c.id)});});});return q;})
      .then(function(){logAudit('jobs linked to clients','client','',n+' records');return loadAll();}).then(function(){toast(n+' linked','s');list();}).catch(function(e){free();loadAll();fail(e);});};
    if(fresh.length)cfm('Add '+fresh.length+' new client'+(fresh.length===1?'':'s')+'?',esc(fresh.map(function(k){return names[k].n;}).join(', '))+'<br><br>'+want.length+' jobs and quotes are linked.',run,'Add and link');else run();});}

/* ── delivery notes ──────────────────────────────────────────────────── */
function jobNotes(ref){return notes.filter(function(n){return sameRef(n.job_ref,ref);});}
function dnList(ref){
  if(off)return toast('Run '+SQL+' in Supabase first','e');
  var L=jobNotes(ref);if(!L.length)return dnNew(ref);
  openM('<div class="mtitle">Delivery notes \u00b7 '+esc(ref)+'</div><div class="tw"><table style="min-width:640px"><thead><tr><th>Number</th><th>Date</th><th>What went out</th><th>Status</th><th></th></tr></thead><tbody>'
   +L.map(function(n){var I=jrows(n.lines);return '<tr><td class="mono" style="font-weight:600">'+esc(n.dn_no)+'</td><td class="mono">'+fd(String(n.note_date).slice(0,10))+'</td><td style="white-space:normal">'+esc(I.map(function(l){return l.q+' x '+l.t;}).join('; ').slice(0,120))+(n.last_one?'<div style="font-size:11px;color:var(--muted)">completes the job</div>':'')+'</td><td><span class="badge '+(n.status==='Signed'?'b-done':n.status==='Cancelled'?'b-lost':'b-open')+'">'+esc(n.status)+'</span>'+(n.signed_by?'<div style="font-size:11px;color:var(--muted)">'+esc(n.signed_by)+' '+fd(String(n.signed_date||'').slice(0,10))+'</div>':'')+'</td><td><button class="btn btn-sm dnP" data-id="'+n.id+'">PDF</button> '+(n.status==='Issued'&&may()?'<button class="btn btn-sm btn-p dnS" data-id="'+n.id+'">Signed copy is back</button> <button class="btn-g dnC" data-id="'+n.id+'" title="Cancel this note">&#10005;</button>':'')+'</td></tr>';}).join('')
   +'</tbody></table></div><div class="mfoot"><button class="btn" id="dnX">Close</button>'+(may()?'<button class="btn btn-p" id="dnN">+ New delivery note</button>':'')+'</div>',860);
  g('dnX').addEventListener('click',closeM);if(g('dnN'))g('dnN').addEventListener('click',function(){dnNew(ref);});
  var on=function(c,f){[].forEach.call(document.querySelectorAll(c),function(b){b.addEventListener('click',function(){f(by(notes,b.getAttribute('data-id')));});});};
  on('.dnP',dnPdfShow);on('.dnS',dnSign);on('.dnC',function(n){cfm('Cancel '+esc(n.dn_no)+'?','The number stays used, and the note is marked Cancelled.',function(){dbPatch('delivery_notes','id=eq.'+n.id+'&status=eq.Issued',{status:'Cancelled'}).then(function(){logAudit('delivery note cancelled','delivery note',n.dn_no,ref);return load();}).then(function(){dnList(ref);}).catch(fail);});});}
function dnNew(ref){
  var o=findOrder(ref);if(!o)return toast(ref+' is not in the Order Book','e');if(!may())return toast('You can look, but not make one','e');
  var c=clientOf(o),prev=jobNotes(ref)[0],L=[{q:'1',u:'off',t:o.type||o.descr||''}];
  openM('<div class="mtitle">New delivery note \u00b7 '+esc(ref)+'</div><div class="f2"><div class="mfr"><label>Deliver to</label><input id="dnT" value="'+esc(c?c.name:prev?prev.client:o.client||'')+'"></div><div class="mfr"><label>Date</label><input type="date" id="dnD" value="'+td()+'"></div></div>'
   +'<div class="mfr"><label>Delivery address</label><textarea id="dnA" rows="3">'+esc(prev&&prev.address||c&&c.address||'')+'</textarea></div><div class="f2"><div class="mfr"><label>Client order number</label><input id="dnO" value="'+esc(o.client_po||'')+'"></div><div class="mfr"><label>Vehicle</label><input id="dnV" list="dnVl"><datalist id="dnVl">'+fveh.filter(function(v){return v.active!==false;}).map(function(v){return '<option value="'+esc(v.reg||'')+'">';}).join('')+'</datalist></div></div>'
   +'<div class="mfr"><label>Driver</label><input id="dnR" list="dnRl"><datalist id="dnRl">'+fdrv.filter(function(v){return v.active!==false;}).map(function(v){return '<option value="'+esc(v.name||'')+'">';}).join('')+'</datalist></div>'
   +'<div style="font-size:12px;font-weight:700;color:var(--navy);margin:8px 0 5px">What goes out</div><div id="dnL"></div><button class="btn btn-sm" id="dnAdd">+ Another line</button>'
   +'<div class="mfr" style="margin-top:11px"><label>Notes on the document</label><input id="dnNt"></div><label style="display:flex;gap:8px;align-items:center;font-size:13px"><input type="checkbox" id="dnF"> This completes the delivery of the job</label>'
   +'<div class="mfoot"><button class="btn" id="dnX">Cancel</button><button class="btn btn-p" id="dnGo">Make the delivery note</button></div>',720);
  var draw=function(){g('dnL').innerHTML=L.map(function(l,i){return '<div style="display:flex;gap:6px;margin-bottom:6px"><input class="dnI" data-i="'+i+'" data-k="q" value="'+esc(l.q)+'" placeholder="Qty" inputmode="decimal" style="width:64px"><input class="dnI" data-i="'+i+'" data-k="u" value="'+esc(l.u)+'" placeholder="Unit" style="width:64px"><input class="dnI" data-i="'+i+'" data-k="t" value="'+esc(l.t)+'" placeholder="Description" style="flex:1">'+(L.length>1?'<button class="btn-g dnM" data-i="'+i+'">&#10005;</button>':'')+'</div>';}).join('');
    [].forEach.call(document.querySelectorAll('.dnI'),function(e){e.style.cssText+=';padding:7px 9px;border:1px solid var(--border);border-radius:7px;font:inherit;min-width:0';e.addEventListener('input',function(){L[+e.getAttribute('data-i')][e.getAttribute('data-k')]=e.value;});});
    [].forEach.call(document.querySelectorAll('.dnM'),function(e){e.addEventListener('click',function(){L.splice(+e.getAttribute('data-i'),1);draw();});});};draw();
  g('dnAdd').addEventListener('click',function(){L.push({q:'1',u:'off',t:''});draw();});g('dnX').addEventListener('click',closeM);
  g('dnGo').addEventListener('click',function(){
    var I=L.filter(function(l){return l.t.trim();}).map(function(l){return {q:num(l.q),u:l.u.trim(),t:l.t.trim()};});
    if(!gv('dnT').trim())return toast('Say who it is delivered to','e');if(!I.length)return toast('Say what goes out','e');if(I.some(function(l){return !(l.q>0);}))return toast('Every line needs a quantity','e');if(!fmtD(gv('dnD')))return toast('Give the date','e');
    var b={job_ref:normRef(o.ref),client:gv('dnT').trim(),client_po:gv('dnO').trim(),address:gv('dnA').trim(),note_date:fmtD(gv('dnD')),lines:I,vehicle:gv('dnV').trim(),driver:gv('dnR').trim(),last_one:g('dnF').checked,status:'Issued',notes:gv('dnNt').trim(),created_by:who()},free=oncePress('dnGo'),y=String(b.note_date).slice(0,4);
    var go1=function(t){return dbGetAll('delivery_notes','select=id,dn_no').then(function(A){var n=0;A.forEach(function(x){var m=String(x.dn_no).match(new RegExp('^DN-'+y+'-(\\d+)$'));if(m)n=Math.max(n,+m[1]);});b.dn_no='DN-'+y+'-'+String(n+1).padStart(4,'0');return dbPost('delivery_notes',b);}).catch(function(e){if(t<4&&/duplicate|unique/i.test(e.message))return go1(t+1);throw e;});};
    go1(0).then(function(r){logAudit('delivery note made','delivery note',b.dn_no,o.ref);return load().then(function(){closeM();back();dnPdfShow(r&&r[0]||b);toast(b.dn_no+' is ready to print','s');});}).catch(function(e){free();fail(e);});});}
function dnSign(n){
  var o=findOrder(n.job_ref)||{};
  openM('<div class="mtitle">'+esc(n.dn_no)+' signed</div><div class="f2"><div class="mfr"><label>Signed by, at the client</label><input id="dsN"></div><div class="mfr"><label>Date signed</label><input type="date" id="dsD" value="'+td()+'"></div></div>'
   +'<label style="display:flex;gap:8px;align-items:center;font-size:13px;line-height:1.5"><input type="checkbox" id="dsF"'+(n.last_one?' checked':'')+'> The whole job is now delivered. It goes on Finance\u2019s list to invoice'+(o.actual_delivery?'':', and the delivery date is filled in')+'</label><div class="mfoot"><button class="btn" id="dsX">Cancel</button><button class="btn btn-p" id="dsGo">Save</button></div>',520);
  g('dsX').addEventListener('click',function(){dnList(n.job_ref);});
  g('dsGo').addEventListener('click',function(){var d=fmtD(gv('dsD')),f=g('dsF').checked;if(!gv('dsN').trim()||!d)return toast('Give the name and the date on the signed copy','e');var free=oncePress('dsGo');
    dbPatch('delivery_notes','id=eq.'+n.id,{status:'Signed',signed_by:gv('dsN').trim(),signed_date:d,last_one:f}).then(function(){logAudit('delivery note signed','delivery note',n.dn_no,gv('dsN'));return f&&o.id&&!o.actual_delivery?dbPatch('orders','id=eq.'+encodeURIComponent(o.id),{actual_delivery:d}):null;})
    .then(loadAll).then(function(){closeM();back();toast(f?o.ref+' is on the list to invoice':n.dn_no+' signed','s');}).catch(function(e){free();fail(e);});});}
function dnPdf(n){
  var pages=[],c='',Z=9,esc2=function(s){return s.replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');},F={r:'F1',b:'F2',i:'F3'};
  var put=function(s,x,y,z,f,col,r,max){s=poTxt(s);var w=poWid(s,f==='b',z),q=100;if(max&&w>max){q=max/w*100;w=max;}c+='BT /'+F[f]+' '+z+' Tf '+q.toFixed(1)+' Tz '+col+' '+col+' '+col+' rg '+(r?x-w:x).toFixed(2)+' '+y.toFixed(2)+' Td ('+esc2(s)+') Tj ET\n';};
  var line=function(x,y,w,g1){c+=(g1||'.6')+' G .75 w '+x+' '+y.toFixed(1)+' m '+(x+w)+' '+y.toFixed(1)+' l S\n';};
  var head=function(){
    c+='q 145.72 0 0 102.05 30.64 716.96 cm /Im1 Do Q\n';put('DELIVERY NOTE',566,804.7,15.75,'b',0,true);
    [['NUMBER:',n.dn_no,'b'],['OUR REFERENCE:',n.job_ref,'b'],['DATE:',fd(String(n.note_date).slice(0,10)),'r'],['YOUR ORDER:',n.client_po||'-','r'],['PAGE:','@@','r']].forEach(function(r,i){var y=781.5-13*i;put(r[0],385,y,Z,'r',.4);if(r[1]==='@@')c+='@@PG@@';else put(r[1],566,y,Z,r[2],.1,true,100);});
    put('FROM',24,690,9,'b',.5);put('DELIVER TO',309,690,9,'b',.5);put(PO_FROM.name,24,675,10.5,'b',0,false,265);poWrap(n.client,true,10.5,255).slice(0,2).forEach(function(s,i){put(s,309,675-12*i,10.5,'b',0);});
    PO_FROM.physical.split('\n').concat('VAT '+PO_FROM.vat).forEach(function(s,i){put(s,24,661-12*i,Z,'r',.25);});poWrap(n.address||'',false,Z,255).slice(0,6).forEach(function(s,i){put(s,309,649-12*i,Z,'r',.25);});
    c+='.93 g 23 560 546 20 re f\n';put('Qty',66,566.5,Z,'b',.25,true);put('Unit',78,566.5,Z,'b',.25);put('Description',125,566.5,Z,'b',.25);};
  var y=544;head();
  jrows(n.lines).forEach(function(l){var D=poWrap(l.t,false,Z+.5,435),h=12*D.length+2;if(y-h<215){pages.push(c);c='';head();y=544;}put(String(num(l.q)).replace('.',','),66,y,Z+.5,'b',.1,true);put(l.u||'',78,y,Z+.5,'r',.1,false,42);D.forEach(function(s,i){put(s,125,y-12*i,Z+.5,'r',.1);});y-=12*(D.length-1)+7;line(23,y,546,'.85');y-=14;});
  if(n.notes)poWrap('Note: '+n.notes,false,Z,540).slice(0,3).forEach(function(s,i){put(s,24,203-12*i,Z,'i',.2);});
  put('Received in good order and condition, and the quantities above are correct.',24,160,Z,'r',.2);
  [[24,'SENT BY '+PO_FROM.name.split(' ').slice(0,2).join(' '),['Driver',n.driver],['Vehicle',n.vehicle],['Signature','']],[309,'RECEIVED BY THE CLIENT',['Name',''],['Date',''],['Signature','']]].forEach(function(b){put(b[1],b[0],138,Z,'b',.1);b.slice(2).forEach(function(r,i){var yy=112-28*i;put(r[0],b[0],yy,Z,'r',.35);if(r[1])put(r[1],b[0]+56,yy+1,Z+.5,'r',0,false,195);line(b[0]+54,yy-3,200,'.5');});});
  pages.push(c);
  pages=pages.map(function(s,i){c='';put((i+1)+'/'+pages.length,566,781.5-52,Z,'r',.1,true);return s.replace('@@PG@@',function(){return c;});});
  return pdfFile(pages,'Delivery Note '+n.dn_no);}
function dnPdfShow(n){
  var was=g('poPv');if(was)was.remove();var u=URL.createObjectURL(new Blob([dnPdf(n)],{type:'application/pdf'})),el=document.createElement('div');el.id='poPv';el.style.cssText='position:fixed;inset:0;background:rgba(15,25,38,.72);z-index:100000;display:flex;flex-direction:column;padding:18px;gap:10px';
  el.innerHTML='<div style="display:flex;gap:8px;justify-content:flex-end"><a class="btn" id="pvDl" href="'+u+'" download="'+esc(n.dn_no+' '+n.job_ref)+'.pdf">Download</a><button class="btn btn-p" id="pvCl">Close</button></div><iframe title="Delivery note" src="'+u+'" style="flex:1;border:0;border-radius:8px;background:#fff"></iframe>';
  document.body.appendChild(el);g('pvCl').addEventListener('click',function(){el.remove();URL.revokeObjectURL(u);});}

/* ── clicks ──────────────────────────────────────────────────────────── */
document.addEventListener('click',function(e){
  if(!e.target.closest)return;var b=e.target.closest('button,tr[data-inv]');if(!b)return;
  if(b.id==='siCli'||b.classList.contains('cliOpen'))return list();if(b.id==='siAdd')return pick('');if(b.id==='siCn')return pick('Credit note');if(b.id==='siJoin')return join();
  if(b.classList.contains('siNew'))return invoice('',b.getAttribute('data-ref'));if(b.classList.contains('dnOpen'))return dnList(b.getAttribute('data-ref'));
  if(b.hasAttribute('data-inv'))return invoice(b.getAttribute('data-inv'));});
document.addEventListener('input',function(e){if(e.target.id==='siQ'){fQ=e.target.value;redraw();}});
document.addEventListener('change',function(e){var t=e.target;if(t.id==='siBu')fBU=t.value;else if(t.id==='siYr')fYr=t.value;else if(t.id==='siSt')fSt=t.value;else return;redraw();});

return {load:load,claims:claims,page:page,excel:excel,invoice:invoice,share:share,clients:list,clientOf:clientOf,nameOf:nameOf,need:need,listHtml:listHtml,find:find,dn:dnList,dnPdf:dnPdf,jobNotes:jobNotes,_:{rows:rows,ready:ready,all:function(){return clients;},off:function(){return off;}}};
})();
