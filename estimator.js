/* ══════════════════════════════════════════════════════════════════════════
   estimator.js — the MMSS Group Estimator, inside the platform.
   v1 · Fabrication end to end.

   Ported from the standalone "MMSS Group Estimator — Live (12)". The cost
   model, the rates and the category figures are carried across exactly as
   that file has them; nothing here is re-derived.

   The one thing deliberately NOT carried across is the store. The standalone
   kept rates, clients and saved quotes in window.claude.use('db'), which only
   exists while the file runs inside Claude. On GitHub Pages that call fails
   and it falls back to localStorage — so every person had their own private
   copy and nobody was sharing anything. Here it goes to Supabase through the
   platform's own dbGetAll / dbUpsert / dbPost / dbPatch, so Kim, Tian, Eben
   and Martin work off one set of figures.

   Rates stay the Estimator's own (est_rates), by decision — they are not read
   from the platform's Labour Rates tab yet. Joining the two is a later call.

   Depends on app.js for: dbGetAll, dbUpsert, dbPost, dbPatch, dbDel, toast,
   esc, num, cUser, orders, go. Loaded after app.js in index.html.
   ══════════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';

/* ───────────────────────── entities ─────────────────────────
   All three quote under their own letterhead and number series, and all three
   link to an MM number — it is the internal reference, not an MMSS-only one. */
var ENT={
  MMSS:{name:'Mine Minerals Supplies & Services',pre:'MMSS',accent:'#29ABE2',
        reg:'',vat:''},
  BOK :{name:'Bokamoso Engineering Solutions (Pty) Ltd',pre:'BOK',accent:'#1F7A4D',
        reg:'',vat:''},
  TSC :{name:'TSC',pre:'TSC',accent:'#E07B1F',reg:'',vat:''}
};

/* The units a Fabrication quote can put lines against. The estimator pushes
   install to Construction and coating to Corrosion Protection by itself, so
   one Fabrication item can land on three units' books. */
var BUS=[
  {id:'fab', name:'Fabrication'},
  {id:'con', name:'Construction'},
  {id:'cp',  name:'Corrosion Protection'},
  {id:'sup', name:'Supply / Bought-out'}
];
var BUNAME={};BUS.forEach(function(b){BUNAME[b.id]=b.name;});

/* ───────────────────────── rate library ─────────────────────────
   Read off the standalone file line for line. 'fab' holds the flat per-kg
   adders; 'fabcat' holds one row per category, each carrying its own cutting
   loss, process rate and labour percentage. 'cp' holds the coating systems. */
function DEFAULT_RATES(){
  return {
    fab:[
      {k:'fab_hr',   l:'Fabrication labour rate (loaded)', u:'R/hr', v:114},
      {k:'consum_t', l:'Consumables per kg',               u:'R/kg', v:0.70},
      {k:'draft_t',  l:'Draughting per kg',                u:'R/kg', v:1.00},
      {k:'inst_t',   l:'Install per kg',                   u:'R/kg', v:7.45},
      {k:'del_t',    l:'Delivery per kg',                  u:'R/kg', v:0.55}
    ],
    fabcat:[
      {k:'ss_l',   l:'Structural steel — light (0–15 kg/m)',    u:'R/kg',v:15.00,g:'Band saw',     loss:10,proc:1.00,lab:50},
      {k:'ss_m',   l:'Structural steel — medium (16–42 kg/m)',  u:'R/kg',v:19.00,g:'Band saw',     loss:10,proc:0.45,lab:40},
      {k:'ss_h',   l:'Structural steel — heavy (>42 kg/m)',     u:'R/kg',v:22.00,g:'Band saw',     loss:10,proc:1.00,lab:30},
      {k:'pw_pre', l:'Platework — pre-laser',                   u:'R/kg',v:16.20,g:'Rolling',      loss:20,proc:1.75,lab:40},
      {k:'pw_post',l:'Platework — post-laser',                  u:'R/kg',v:16.20,g:'Rolling',      loss:20,proc:1.75,lab:40},
      {k:'hr',     l:'Handrail',                                u:'R/kg',v:14.80,g:'Band saw',     loss:20,proc:1.50,lab:50},
      {k:'kf',     l:'Kickflats',                               u:'R/kg',v:15.00,g:'Band saw',     loss:10,proc:1.00,lab:20},
      {k:'vrn',    l:'VRN400 liners 16 mm (laser cut)',         u:'R/kg',v:38.25,g:'Laser cutting',loss:5, proc:8.70,lab:25}
    ],
    cp:[
      {k:'ep_m2', l:'Epoxy system',               u:'R/kg', v:0.00},
      {k:'gal_kg',l:'Hot-dip galvanising',        u:'R/kg', v:0.00},
      {k:'prm_kg',l:'Primer and one top coat',    u:'R/kg', v:0.00}
    ]
  };
}
var RATE_SECTIONS=[
  {id:'fab',   n:'Fabrication',            note:'Flat adders, per kilogram of steel'},
  {id:'fabcat',n:'Fabrication Categories', note:'Material rate per kg, with each category’s own cutting loss, process rate and labour percentage',
   ex:[['loss','Cutting loss %'],['proc','Process R/kg'],['lab','Labour %']]},
  {id:'cp',    n:'Coating systems',        note:'Charged per kilogram of the item being coated'}
];

/* ───────────────────────── small helpers ─────────────────────────
   num() and esc() come from app.js. R2 is the estimator's own money format —
   the platform's R() rounds to whole rands, and a quote needs the cents. */
function num(v){return window.num?window.num(v):(parseFloat(String(v==null?'':v).replace(/[^0-9.\-]/g,''))||0);}
function esc(s){return window.esc?window.esc(s):String(s==null?'':s);}
function toast(m,t){if(window.toast)window.toast(m,t);}
function R2(v){
  var n=Math.round((+v||0)*100)/100,p=Math.abs(n).toFixed(2).split('.');
  return (n<0?'-':'')+'R '+p[0].replace(/\B(?=(\d{3})+(?!\d))/g,' ')+','+p[1];
}
function P1(v){return (isFinite(v)?v:0).toFixed(1)+'%';}
function uid(){return Math.random().toString(36).slice(2,9);}
function today(){
  var d=new Date();
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function quoteNo(e){
  var d=new Date();
  return ENT[e].pre+'-Q'+String(d.getFullYear()).slice(2)
        +String(d.getMonth()+1).padStart(2,'0')+'-'+(100+Math.floor(Math.random()*900));
}

/* ───────────────────────── state ───────────────────────── */
var RATES=DEFAULT_RATES();      /* the shared library, read from est_rates   */
var CLIENTS=[];                 /* est_clients                               */
var QUOTES=[];                  /* est_quotes — headers only                 */
var S=null;                     /* the quote being worked on                 */
var pane='setup';               /* which tab inside the Estimator            */
var loaded=false;
var ratesDirty={};              /* sections edited but not yet saved         */

function rows(sec){return RATES[sec]||[];}
function rrow(sec,k){
  var a=rows(sec);
  for(var i=0;i<a.length;i++)if(a[i].k===k)return a[i];
  return null;
}
function rate(sec,k){var r=rrow(sec,k);return r?num(r.v):0;}

function blankQuote(e){
  e=e||'MMSS';
  var bu={};BUS.forEach(function(b){bu[b.id]={opex:15,margin:20};});
  return {
    id:null, entity:e, quote_no:quoteNo(e), rev:1, parent_no:'',
    status:'Draft',               /* Draft → Submitted → Approved → Linked   */
    mm_ref:'', linked_by:'', linked_at:'',
    approved_by:'', approved_at:'', submitted_by:'', submitted_at:'',
    setup:{
      date:today(), validity:30,
      preparedBy:(window.cUser&&window.cUser.name)||'',
      client:'', project:'', site:'', contact:'', role:'', email:'', phone:'',
      vatNo:'', regNo:'', address:'', clientRef:'',
      risk:0, esc:0, vat:15,
      payTerms:'30 days from statement',
      delivery:'To be confirmed on order',
      exclusions:'Civil works, electrical work, permits and anything not listed in this quotation.',
      bu:bu
    },
    lines:[],
    calc:{fab:{desc:'Structural steelwork',cat:'ss_m',kg:2500,mode:'full',paint:'none'}}
  };
}

/* ───────────────────────── pricing ─────────────────────────
   Carried across unchanged. Cost is what the line costs us; opex and margin
   are applied per business unit, so an install line pushed to Construction
   picks up Construction's percentages, not Fabrication's. */
function lineCost(l){
  var cost=num(l.qty)*num(l.cost),
      b=S.setup.bu[l.bu]||{opex:0,margin:0},
      opex=cost*num(b.opex)/100,
      marg=(cost+opex)*num(b.margin)/100;
  return {cost:cost,opex:opex,marg:marg,sell:cost+opex+marg};
}
function totals(){
  var t={cost:0,opex:0,marg:0,sell:0,by:{}};
  BUS.forEach(function(b){t.by[b.id]={cost:0,opex:0,marg:0,sell:0,n:0};});
  (S.lines||[]).forEach(function(l){
    var c=lineCost(l),y=t.by[l.bu];
    if(!y)return;
    ['cost','opex','marg','sell'].forEach(function(k){y[k]+=c[k];t[k]+=c[k];});
    y.n++;
  });
  t.risk=t.sell*num(S.setup.risk)/100;
  t.esc =t.sell*num(S.setup.esc)/100;
  t.excl=t.sell+t.risk+t.esc;
  t.vat =t.excl*num(S.setup.vat)/100;
  t.incl=t.excl+t.vat;
  t.gp  =t.excl>0?(t.excl-t.cost)/t.excl*100:0;
  return t;
}

/* ───────────────────────── the Fabrication build-up ─────────────────────────
   material × (1 + cutting loss) + consumables + process + draughting
   → labour % of that base → cost per kilogram.
   Opex and margin are added afterwards by lineCost, per unit. */
function fabRun(c){
  var f=rrow('fabcat',c.cat)||rows('fabcat')[0];
  if(!f)return {rows:[],lines:[]};
  var kg=num(c.kg),
      mat=num(f.v)*(1+num(f.loss)/100),
      base=mat+rate('fab','consum_t')+num(f.proc)+rate('fab','draft_t'),
      lab=base*num(f.lab)/100,
      perKg=base+lab;

  var rs=[
    ['Material incl '+num(f.loss)+'% cutting loss', mat*kg],
    ['Consumables',                                  rate('fab','consum_t')*kg],
    ['Process ('+(f.g||'')+')',                      num(f.proc)*kg],
    ['Draughting',                                   rate('fab','draft_t')*kg],
    ['Labour '+num(f.lab)+'%',                       lab*kg]
  ];
  var dn=c.desc||f.l;
  var L=[{bu:'fab',kind:'steel',cat:c.cat,desc:(c.desc?c.desc+' — ':'')+f.l,qty:kg,unit:'kg',cost:perKg}];

  if(c.paint&&c.paint!=='none'){
    var pr=rate('cp',c.paint),pn=(rrow('cp',c.paint)||{}).l||'Coating';
    rs.push([pn,pr*kg]);
    L.push({bu:'cp',kind:'labour',desc:pn+' — '+dn,qty:kg,unit:'kg',cost:pr});
  }
  if(c.mode==='full'||c.mode==='del'){
    rs.push(['Delivery',rate('fab','del_t')*kg]);
    L.push({bu:'fab',kind:'bought',desc:'Delivery — '+dn,qty:kg,unit:'kg',cost:rate('fab','del_t')});
  }
  if(c.mode==='full'||c.mode==='inst'){
    rs.push(['Install (Construction)',rate('fab','inst_t')*kg]);
    L.push({bu:'con',kind:'labour',desc:'Install — '+dn,qty:kg,unit:'kg',cost:rate('fab','inst_t')});
  }
  return {rows:rs,lines:L,perKg:perKg,cat:f};
}

/* ───────────────────────── who may do what ─────────────────────────
   Kim builds and submits. Tian approves Mining Supplies, Pumps, Motors, TMM,
   PPE, Stock and Consumables; Eben approves everything else, Steel Plates
   included. Anything over R250 000 needs Martin on top, whoever else signed.
   A Fabrication quote therefore goes to Eben, then to Martin if it is big. */
var APPROVAL_FLOOR=250000;
var TIAN_UNITS=['mining','pump','mot','tmm','ppe','stock','consum'];

function who(){return (window.cUser&&window.cUser.u)||'';}
function isOneOf(list){return list.indexOf(who())>=0;}
function canEstimate(){return !!window.cUser;}
function canEditRates(){return isOneOf(['martin','finance','tian','draughting']);}
function canApprove(q){
  var u=who();
  if(u==='martin')return true;
  return u==='draughting'; /* Eben carries Fabrication */
}
function needsMartin(q){return totalsOf(q)>=APPROVAL_FLOOR;}
function totalsOf(q){
  var keep=S;S=q;var t=totals();S=keep;return t.excl;
}
/* The one gate that matters: a quote may only be linked to an MM number once
   it is approved, and once Martin has signed it if it is over the floor.
   An unapproved quote becoming a job's quoted value is the thing to prevent. */
function linkState(q){
  if(!q.lines||!q.lines.length)
    return {ok:false,why:'Nothing on the BOQ yet'};
  if(q.status==='Draft')
    return {ok:false,why:'Not submitted for approval yet'};
  if(q.status==='Submitted'){
    return {ok:false,why:'Waiting on '+(needsMartin(q)?'Eben, then Martin (over '+R2(APPROVAL_FLOOR)+')':'Eben')};
  }
  if(q.status==='Approved'&&needsMartin(q)&&!/martin/i.test(q.approved_by||''))
    return {ok:false,why:'Over '+R2(APPROVAL_FLOOR)+' — waiting on Martin'};
  if(q.mm_ref)
    return {ok:false,why:'Already linked to '+q.mm_ref,linked:true};
  return {ok:true,why:''};
}

/* ───────────────────────── the store ─────────────────────────
   Supabase, through app.js. Rates are one row per section with the rows as
   JSON, which is how the standalone held them — so a section saves or does
   not, never half. */
function loadAll(){
  if(!window.dbGetAll)return Promise.resolve();
  return Promise.all([
    window.dbGetAll('est_rates').catch(function(){return [];}),
    window.dbGetAll('est_clients').catch(function(){return [];}),
    window.dbGetAll('est_quotes').catch(function(){return [];})
  ]).then(function(r){
    (r[0]||[]).forEach(function(row){
      var parsed=row.rows;
      if(typeof parsed==='string'){try{parsed=JSON.parse(parsed);}catch(e){parsed=null;}}
      if(Array.isArray(parsed)&&parsed.length)RATES[row.section]=parsed;
    });
    CLIENTS=r[1]||[];
    QUOTES=r[2]||[];
    loaded=true;
  });
}
function saveSection(sec){
  if(!window.dbUpsert)return Promise.resolve();
  return window.dbUpsert('est_rates',
    [{section:sec,rows:RATES[sec],updated_by:who(),updated_at:new Date().toISOString()}],
    'section');
}

window.EST={
  /* filled in by the render half, below */
  _ENT:ENT,_BUS:BUS,_RATES:function(){return RATES;},
  _state:function(){return S;},_set:function(q){S=q;},
  _blank:blankQuote,_totals:totals,_lineCost:lineCost,_fabRun:fabRun,
  _rows:rows,_rrow:rrow,_rate:rate,_R2:R2,_P1:P1,_uid:uid,_today:today,
  _loadAll:loadAll,_saveSection:saveSection,_linkState:linkState,
  _canEditRates:canEditRates,_canApprove:canApprove,_needsMartin:needsMartin,
  _who:who,_loaded:function(){return loaded;},
  _clients:function(){return CLIENTS;},_quotes:function(){return QUOTES;},
  _setClients:function(a){CLIENTS=a;},_setQuotes:function(a){QUOTES=a;},
  _pane:function(p){if(p!==undefined)pane=p;return pane;},
  _ratesDirty:ratesDirty,_sections:RATE_SECTIONS,_defaults:DEFAULT_RATES,
  _quoteNo:quoteNo,_BUNAME:BUNAME,_APPROVAL_FLOOR:APPROVAL_FLOOR
};

})();

/* ══════════════════════════════════════════════════════════════════════════
   The screens.
   Kept in a second closure so the engine above stays readable: everything
   below reaches the engine through window.EST, the same way a test would.
   ══════════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
var E=window.EST;
var R2=E._R2,P1=E._P1,uid=E._uid;
function num(v){return window.num?window.num(v):0;}
function esc(s){return window.esc?window.esc(s):String(s==null?'':s);}
function toast(m,t){if(window.toast)window.toast(m,t);}
function S(){return E._state();}

/* ───────────────────────── shell ───────────────────────── */
var PANES=[['setup','Project Setup'],['est','Estimate'],['boq','BOQ Builder'],
           ['rates','Rate Library'],['sum','Quote Summary'],
           ['appr','Approvals'],['saved','Saved Quotes']];

function card(title,note,body,right){
  return '<div class="card"><div class="card-hd"><div><h3>'+title+'</h3>'
    +(note?'<div style="font-size:11px;color:var(--muted);margin-top:2px">'+note+'</div>':'')
    +'</div>'+(right?'<div class="card-hd-r">'+right+'</div>':'')+'</div>'
    +'<div style="padding:15px 17px">'+body+'</div></div>';
}
function fld(label,attr,val,type,extra){
  var id='e_'+attr.replace(/\./g,'_');
  return '<div class="mfr"><label for="'+id+'">'+label+'</label>'
    +(type==='area'
      ? '<textarea id="'+id+'" data-s="'+attr+'">'+esc(val)+'</textarea>'
      : '<input id="'+id+'" type="'+(type||'text')+'" data-s="'+attr+'" value="'+esc(val)+'" '+(extra||'')+'>')
    +'</div>';
}

function render(){
  if(!E._loaded()){
    E._loadAll().then(function(){if(window.curTab==='est')window.go('est');});
    return '<div class="empty">Loading the Estimator…</div>';
  }
  if(!S())E._set(E._blank('MMSS'));
  var q=S(),pane=E._pane();
  var tabs=PANES.map(function(p){
    var on=(pane===p[0]);
    return '<button class="btn'+(on?' btn-p':'')+'" data-ep="'+p[0]+'" '
      +'style="border-radius:8px'+(p[0]==='boq'?'':'')+'">'+p[1]
      +(p[0]==='boq'?' <b style="opacity:.7">'+(q.lines||[]).length+'</b>':'')
      +(p[0]==='saved'?' <b style="opacity:.7">'+E._quotes().length+'</b>':'')
      +'</button>';
  }).join('');

  var body={setup:rSetup,est:rEst,boq:rBOQ,rates:rRates,sum:rSum,
            appr:rAppr,saved:rSaved}[pane];
  return rHead()
    +'<div style="display:flex;gap:6px;flex-wrap:wrap;margin:0 0 14px">'+tabs+'</div>'
    +(body?body():'');
}

/* The strip across the top: which entity, which quote, what it comes to, and
   the one button this whole exercise was about. */
function rHead(){
  var q=S(),t=E._totals(),ls=E._linkState(q);
  var ent=E._ENT[q.entity];
  var sbg={Draft:'#EDF2F7|#5B7389',Submitted:'#FCF6EC|#95570C',
           Approved:'#E6F6EE|#157049',Linked:'#EDF4FA|#1F4D78'}[q.status]||'#EDF2F7|#5B7389';
  sbg=sbg.split('|');

  var linkBtn;
  if(q.mm_ref){
    linkBtn='<span class="btn" style="background:#E6F6EE;border-color:#BCE5D3;color:#157049;font-weight:700" '
      +'title="Linked by '+esc(q.linked_by)+' on '+esc(q.linked_at)+'">✓ Linked to '+esc(q.mm_ref)+'</span>'
      +'<button class="btn" id="eRevise" title="The figures are locked. A change starts revision '+(num(q.rev)+1)+'.">Start revision r'+(num(q.rev)+1)+'</button>';
  }else if(ls.ok){
    linkBtn='<button class="btn btn-p" id="eLink">☍ Link to MM</button>';
  }else{
    linkBtn='<span class="btn" id="eLinkOff" aria-disabled="true" title="'+esc(ls.why)+'" '
      +'style="opacity:.55;cursor:not-allowed;background:#F2F5F8;color:#7B8FA3">☍ Link to MM</span>'
      +'<span style="font-size:11px;color:var(--muted)">'+esc(ls.why)+'</span>';
  }

  return '<div class="card" style="margin-bottom:13px"><div style="padding:14px 17px">'
   +'<div style="display:flex;gap:14px;align-items:flex-start;flex-wrap:wrap">'
   +'<div style="min-width:0;flex:1 1 280px">'
   +'<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">'
   +['MMSS','BOK','TSC'].map(function(k){
       var on=(q.entity===k);
       return '<button class="btn btn-sm" data-eent="'+k+'" style="'
         +(on?'background:'+E._ENT[k].accent+';border-color:'+E._ENT[k].accent+';color:#fff;font-weight:700':'')
         +'">'+k+'</button>';}).join('')
   +'<span class="mono" style="color:var(--navy);font-weight:600;margin-left:4px">'+esc(q.quote_no)+'</span>'
   +(num(q.rev)>1?'<span class="mono" style="color:var(--muted)">r'+num(q.rev)+'</span>':'')
   +'<span class="badge" style="background:'+sbg[0]+';color:'+sbg[1]+'">'+esc(q.status)+'</span>'
   +'</div>'
   +'<div style="font-size:13px;font-weight:600;margin-top:7px">'
   +esc(q.setup.client||'No client yet')+(q.setup.project?' · '+esc(q.setup.project):'')+'</div>'
   +'<div style="font-size:11px;color:var(--muted);margin-top:2px">'+esc(ent.name)+'</div>'
   +'</div>'
   +'<div style="text-align:right;flex:0 0 auto">'
   +'<div style="font-size:10px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--muted)">Quoted, excl VAT</div>'
   +'<div class="mono" style="font-size:22px;font-weight:600;color:var(--navy)">'+R2(t.excl)+'</div>'
   +'<div style="font-size:11px;color:'+(t.gp<15?'#BC392B':'#157049')+'">Gross margin '+P1(t.gp)+'</div>'
   +'</div></div>'
   +'<div style="display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin-top:13px;padding-top:12px;border-top:1px solid var(--border)">'
   +'<button class="btn" id="eNew">New quote</button>'
   +'<button class="btn" id="eSave">Save</button>'
   +'<button class="btn" id="eXls">Export Excel</button>'
   +'<button class="btn" id="ePdf">Export PDF</button>'
   +'<div style="flex:1"></div>'+linkBtn
   +'</div></div></div>';
}

/* ───────────────────────── Project Setup ───────────────────────── */
function rSetup(){
  var q=S(),s=q.setup;
  var dl='<datalist id="eClDL">'+E._clients().map(function(c){
      return '<option value="'+esc(c.client)+'">';}).join('')+'</datalist>';
  var pct=BUS().map(function(b){
    var v=s.bu[b.id]||{opex:15,margin:20};
    return '<tr><td>'+esc(b.name)+'</td>'
      +'<td class="r"><input type="number" step="0.1" data-bu="'+b.id+'" data-f="opex" value="'+num(v.opex)+'" style="width:74px;text-align:right" class="eIn"></td>'
      +'<td class="r"><input type="number" step="0.1" data-bu="'+b.id+'" data-f="margin" value="'+num(v.margin)+'" style="width:74px;text-align:right" class="eIn"></td></tr>';
  }).join('');

  return dl
   +card('Who it is for','Type a client name to pull the rest in from the client list',
     '<div class="f2">'
     +fld('Client / company','client',s.client,'text','list="eClDL" autocomplete="off"')
     +fld('Project','project',s.project)
     +fld('Contact person','contact',s.contact)
     +fld('Contact role','role',s.role)
     +fld('Email','email',s.email,'email')
     +fld('Phone','phone',s.phone)
     +fld('Site / location','site',s.site)
     +fld('Their reference','clientRef',s.clientRef)
     +fld('VAT number','vatNo',s.vatNo)
     +fld('Registration no.','regNo',s.regNo)
     +'</div>'
     +fld('Address','address',s.address,'area'),
     '<button class="btn btn-sm" id="eClSave">Save as a client</button>')

   +card('The quote','',
     '<div class="f2">'
     +fld('Date','date',s.date,'date')
     +fld('Valid for (days)','validity',s.validity,'number')
     +fld('Prepared by','preparedBy',s.preparedBy)
     +fld('VAT %','vat',s.vat,'number')
     +fld('Risk allowance %','risk',s.risk,'number','step="0.1"')
     +fld('Escalation %','esc',s.esc,'number','step="0.1"')
     +fld('Payment terms','payTerms',s.payTerms)
     +fld('Delivery','delivery',s.delivery)
     +'</div>'
     +fld('Exclusions','exclusions',s.exclusions,'area'))

   +card('Opex and margin, per business unit',
     'An install line pushed to Construction picks up Construction’s percentages, not Fabrication’s',
     '<div class="tw tw-compact"><table><thead><tr><th>Business unit</th>'
     +'<th class="r">Opex %</th><th class="r">Margin %</th></tr></thead><tbody>'
     +pct+'</tbody></table></div>');
}
function BUS(){return E._BUS;}

/* ───────────────────────── Estimate (Fabrication) ───────────────────────── */
function rEst(){
  var q=S(),c=q.calc.fab||(q.calc.fab={desc:'Structural steelwork',cat:'ss_m',kg:2500,mode:'full',paint:'none'});
  var out=E._fabRun(c),t=E._totals();

  var cats=E._rows('fabcat').map(function(r){
    return '<option value="'+esc(r.k)+'"'+(c.cat===r.k?' selected':'')+'>'+esc(r.l)+'</option>';}).join('');
  var paints='<option value="none"'+(c.paint==='none'?' selected':'')+'>No coating</option>'
    +E._rows('cp').map(function(r){
      return '<option value="'+esc(r.k)+'"'+(c.paint===r.k?' selected':'')+'>'+esc(r.l)+'</option>';}).join('');
  var modes=[['full','Supply + deliver + install'],['inst','Supply + install'],
             ['del','Supply + deliver'],['sup','Supply only']].map(function(m){
      return '<option value="'+m[0]+'"'+(c.mode===m[0]?' selected':'')+'>'+m[1]+'</option>';}).join('');

  var kg=num(c.kg);
  var br=out.rows.map(function(r){
    return '<tr><td>'+esc(r[0])+'</td>'
      +'<td class="r mono" style="color:var(--muted)">'+(kg>0?R2(r[1]/kg):'—')+'</td>'
      +'<td class="r mono">'+R2(r[1])+'</td></tr>';}).join('');
  var costTotal=out.rows.reduce(function(a,r){return a+r[1];},0);

  var pushRows=out.lines.map(function(l){
    var b=q.setup.bu[l.bu]||{opex:15,margin:20},
        cost=num(l.qty)*num(l.cost),
        opex=cost*num(b.opex)/100,
        marg=(cost+opex)*num(b.margin)/100;
    return '<tr><td>'+esc(l.desc)+'</td>'
      +'<td><span class="badge" style="background:#EDF4FA;color:#1F4D78">'+esc(E._BUNAME[l.bu]||l.bu)+'</span></td>'
      +'<td class="r mono">'+num(l.qty).toLocaleString('en-ZA')+' '+esc(l.unit)+'</td>'
      +'<td class="r mono">'+R2(l.cost)+'</td>'
      +'<td class="r mono" style="font-weight:600">'+R2(cost+opex+marg)+'</td></tr>';}).join('');

  return card('Fabrication build-up','Rates per kilogram · mass in kilograms',
     '<div class="f2">'
     +'<div class="mfr"><label for="ec_desc">Item description</label>'
       +'<input id="ec_desc" data-c="desc" value="'+esc(c.desc)+'"></div>'
     +'<div class="mfr"><label for="ec_cat">Category</label>'
       +'<select id="ec_cat" data-c="cat" data-re="1">'+cats+'</select></div>'
     +'<div class="mfr"><label for="ec_kg">Mass (kg)</label>'
       +'<input id="ec_kg" type="number" step="0.1" data-c="kg" value="'+esc(c.kg)+'"></div>'
     +'<div class="mfr"><label for="ec_mode">Scope</label>'
       +'<select id="ec_mode" data-c="mode" data-re="1">'+modes+'</select></div>'
     +'<div class="mfr"><label for="ec_paint">Coating</label>'
       +'<select id="ec_paint" data-c="paint" data-re="1">'+paints+'</select></div>'
     +'</div>'

     +'<div style="display:flex;gap:13px;flex-wrap:wrap;margin-top:6px">'
     +'<div style="flex:1 1 320px;min-width:0">'
     +'<div style="font-size:10px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--muted);margin-bottom:7px">What it costs us</div>'
     +'<div class="tw tw-compact"><table><thead><tr><th>Element</th><th class="r">R/kg</th><th class="r">Total</th></tr></thead>'
     +'<tbody>'+br+'</tbody>'
     +'<tfoot><tr style="background:#F7FAFD"><td style="font-weight:700">Cost</td>'
     +'<td class="r mono" style="font-weight:700">'+(kg>0?R2(costTotal/kg):'—')+'</td>'
     +'<td class="r mono" style="font-weight:700">'+R2(costTotal)+'</td></tr></tfoot></table></div></div>'

     +'<div style="flex:1 1 320px;min-width:0">'
     +'<div style="font-size:10px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--muted);margin-bottom:7px">What goes on the BOQ</div>'
     +'<div class="tw tw-compact"><table><thead><tr><th>Line</th><th>Unit</th><th class="r">Qty</th>'
     +'<th class="r">Cost/unit</th><th class="r">Sell</th></tr></thead>'
     +'<tbody>'+pushRows+'</tbody></table></div>'
     +'<div style="font-size:11px;color:var(--muted);margin-top:8px;line-height:1.6">'
     +'Install goes to Construction and coating to Corrosion Protection, each at its own opex and margin. '
     +'One Fabrication item can land on three units’ books.</div>'
     +'</div></div>'

     +'<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:14px;padding-top:13px;border-top:1px solid var(--border)">'
     +'<button class="btn btn-p" id="ePush">Push to BOQ</button>'
     +'<button class="btn" id="eClear" title="Reset this form. The BOQ is not touched.">Clear form</button>'
     +'<span style="font-size:11px;color:var(--muted)">'+(q.lines||[]).length+' line'+((q.lines||[]).length===1?'':'s')+' on the BOQ · '+R2(t.sell)+'</span>'
     +'</div>');
}

/* ───────────────────────── BOQ Builder ───────────────────────── */
function rBOQ(){
  var q=S(),t=E._totals();
  if(!(q.lines||[]).length)
    return card('BOQ','',
      '<div class="empty">Nothing pushed yet. Build an item on the Estimate tab and press <b>Push to BOQ</b>.</div>');

  var locked=!!q.mm_ref;
  var body=q.lines.map(function(l,i){
    var c=E._lineCost(l);
    return '<tr><td style="color:var(--muted)">'+(i+1)+'</td>'
     +'<td>'+esc(l.desc)+'</td>'
     +'<td><span class="badge" style="background:#EDF4FA;color:#1F4D78">'+esc(E._BUNAME[l.bu]||l.bu)+'</span></td>'
     +'<td class="r mono">'+num(l.qty).toLocaleString('en-ZA')+'</td>'
     +'<td>'+esc(l.unit)+'</td>'
     +'<td class="r mono">'+R2(l.cost)+'</td>'
     +'<td class="r mono" style="color:var(--muted)">'+R2(c.cost)+'</td>'
     +'<td class="r mono" style="color:var(--muted)">'+R2(c.opex+c.marg)+'</td>'
     +'<td class="r mono" style="font-weight:600">'+R2(c.sell)+'</td>'
     +'<td class="r">'+(locked?'':'<button class="btn-d" data-edel="'+i+'" title="Remove this line">×</button>')+'</td></tr>';
  }).join('');

  var byBU=E._BUS.filter(function(b){return t.by[b.id].n;}).map(function(b){
    var y=t.by[b.id];
    return '<tr><td>'+esc(b.name)+'</td><td class="r mono">'+y.n+'</td>'
      +'<td class="r mono" style="color:var(--muted)">'+R2(y.cost)+'</td>'
      +'<td class="r mono" style="font-weight:600">'+R2(y.sell)+'</td>'
      +'<td class="r mono">'+P1(y.sell>0?(y.sell-y.cost)/y.sell*100:0)+'</td></tr>';}).join('');

  return (locked?'<div class="card" style="border-left:3px solid #157049;margin-bottom:13px">'
     +'<div style="padding:12px 16px;font-size:12.5px;line-height:1.7;color:#3C5468">'
     +'<b style="color:#157049">Locked.</b> This quote is linked to '+esc(q.mm_ref)
     +' and its figures are what '+esc(q.mm_ref)+' is measured against. '
     +'Press <b>Start revision r'+(num(q.rev)+1)+'</b> above to change it.</div></div>':'')
   +card('Bill of quantities','Every line, with what it costs us and what it sells for',
     '<div class="tw"><table><thead><tr><th>#</th><th>Description</th><th>Unit</th>'
     +'<th class="r">Qty</th><th>UoM</th><th class="r">Cost/unit</th>'
     +'<th class="r">Cost</th><th class="r">Opex + margin</th><th class="r">Sell</th><th></th>'
     +'</tr></thead><tbody>'+body+'</tbody></table></div>')
   +card('By business unit','',
     '<div class="tw tw-compact"><table><thead><tr><th>Unit</th><th class="r">Lines</th>'
     +'<th class="r">Cost</th><th class="r">Sell</th><th class="r">GP%</th></tr></thead>'
     +'<tbody>'+byBU+'</tbody></table></div>');
}

/* ───────────────────────── Rate Library ───────────────────────── */
function rRates(){
  var may=E._canEditRates();
  return (may?'':'<div class="card" style="margin-bottom:13px"><div style="padding:12px 16px;font-size:12.5px;color:#3C5468">'
      +'These are the shared rates everyone quotes off. You can read them; Martin, Hennie, Tian and Eben can change them.</div></div>')
   +E._sections.map(function(sec){
      var ex=sec.ex||[],rs=E._rows(sec.id);
      var head='<tr><th>Code</th><th>Description</th><th>Unit</th><th class="r">Rate</th>'
        +ex.map(function(x){return '<th class="r">'+esc(x[1])+'</th>';}).join('')
        +'<th>Process group</th></tr>';
      var body=rs.map(function(r){
        return '<tr><td class="mono" style="color:var(--muted)">'+esc(r.k)+'</td>'
         +'<td>'+esc(r.l)+'</td><td style="color:var(--muted)">'+esc(r.u||'')+'</td>'
         +'<td class="r">'+rIn(sec.id,r.k,'v',r.v,may)+'</td>'
         +ex.map(function(x){return '<td class="r">'+rIn(sec.id,r.k,x[0],r[x[0]],may)+'</td>';}).join('')
         +'<td style="color:var(--muted)">'+esc(r.g||'')+'</td></tr>';}).join('');
      var dirty=E._ratesDirty[sec.id];
      return card(sec.n,sec.note,
        '<div class="tw tw-compact"><table><thead>'+head+'</thead><tbody>'+body+'</tbody></table></div>',
        may?('<button class="btn btn-sm'+(dirty?' btn-p':'')+'" data-ersave="'+sec.id+'"'+(dirty?'':' disabled style="opacity:.5"')+'>'
             +(dirty?'Save these rates':'Saved')+'</button>'):'');
    }).join('');
}
function rIn(sec,k,f,v,may){
  if(!may)return '<span class="mono">'+(v==null?'—':num(v).toFixed(f==='v'?2:1))+'</span>';
  return '<input class="eRin mono" type="number" step="0.01" data-rs="'+sec+'" data-rk="'+esc(k)+'" data-rf="'+f+'" '
    +'value="'+(v==null?'':num(v))+'" style="width:88px;text-align:right">';
}

/* ───────────────────────── Quote Summary ───────────────────────── */
function rSum(){
  var q=S(),t=E._totals(),s=q.setup;
  var line=function(l,v,strong,colour){
    return '<div style="display:flex;justify-content:space-between;gap:12px;padding:7px 0'
      +(strong?';border-top:1px solid var(--border);margin-top:4px':'')+'">'
      +'<span style="color:'+(strong?'var(--text)':'var(--muted)')+(strong?';font-weight:600':'')+'">'+l+'</span>'
      +'<span class="mono" style="'+(strong?'font-weight:700;':'')+(colour?'color:'+colour:'')+'">'+v+'</span></div>';};

  return card('What the client is quoted','',
      line('Net of all units',R2(t.sell))
     +(num(s.risk)?line('Risk allowance '+num(s.risk)+'%',R2(t.risk)):'')
     +(num(s.esc)?line('Escalation '+num(s.esc)+'%',R2(t.esc)):'')
     +line('Total excl VAT',R2(t.excl),true)
     +line('VAT '+num(s.vat)+'%',R2(t.vat))
     +line('Total incl VAT',R2(t.incl),true)
     +'<div style="margin-top:14px;padding:13px;background:#EDF4FA;border:1px solid #D3E3F0;border-radius:10px">'
     +'<div style="font-size:10px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:#1F4D78">Gross margin</div>'
     +'<div style="display:flex;align-items:baseline;gap:10px;margin-top:4px">'
     +'<span class="mono" style="font-size:24px;font-weight:600;color:'+(t.gp<15?'#BC392B':'#157049')+'">'+P1(t.gp)+'</span>'
     +'<span class="mono" style="font-size:13px;color:var(--muted)">'+R2(t.excl-t.cost)+' on '+R2(t.cost)+' of cost</span>'
     +'</div></div>')

   +card('What travels to the MM number',
     'Filled in by the link — never retyped into the Order Book',
     '<div class="agrid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:11px">'
     +carryTiles(q,t).map(function(c){
        return '<div style="background:#F7FAFD;border:1px solid var(--border);border-radius:10px;padding:12px 13px">'
         +'<div style="font-size:10px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--muted)">'+c[0]+'</div>'
         +'<div class="mono" style="font-size:17px;font-weight:600;margin-top:5px;color:var(--navy)">'+c[1]+'</div>'
         +'<div style="font-size:10px;color:var(--muted);margin-top:2px">'+c[2]+'</div></div>';}).join('')
     +'</div>');
}
/* The five figures that land on the job. Material, labour and hours are read
   back off the BOQ rather than stored twice — a line edited after the fact
   must not leave the carried figures saying something different. */
function carryTiles(q,t){
  var c=carryFigures(q,t);
  return [
    ['Quoted value',R2(c.value),'the order value'],
    ['Material',    R2(c.material),'budget to beat'],
    ['Labour',      R2(c.labour),'budget to beat'],
    ['Hours',       c.hours.toLocaleString('en-ZA',{maximumFractionDigits:0}),'at '+R2(E._rate('fab','fab_hr'))+'/hr'],
    ['Tonnage',     (c.kg/1000).toFixed(1)+' t','what was quoted']
  ];
}
function carryFigures(q,t){
  var kg=0,material=0,labour=0,other=0;
  (q.lines||[]).forEach(function(l){
    if(l.unit==='kg')kg+=num(l.qty);
    var cost=num(l.qty)*num(l.cost);
    /* Each line says what it is, set when it was pushed. Inferring it here
       from the unit and the category got delivery counted as steel, which
       is the right total for the wrong reason. */
    var kind=l.kind||(l.cat?'steel':(l.bu==='con'||l.bu==='cp'?'labour':'bought'));
    if(kind==='steel'){
      /* a steel line splits: the plate itself is material, the rest of the
         build-up is labour, in the proportions the category sets */
      var cat=E._rrow('fabcat',l.cat);
      if(cat){
        var mat=num(cat.v)*(1+num(cat.loss)/100);
        material+=mat*num(l.qty);
        var base=mat+E._rate('fab','consum_t')+num(cat.proc)+E._rate('fab','draft_t');
        labour+=base*num(cat.lab)/100*num(l.qty);
      }else material+=cost;
    }
    else if(kind==='labour')labour+=cost;   /* install, coating */
    else other+=cost;                       /* delivery, bought-out */
  });
  var hr=E._rate('fab','fab_hr');
  /* Delivery and bought-out items go in with material, because that is what
     they are measured against: the buyer's spend on this MM. Keeping them
     out would make every job that pays for transport look over on material. */
  return {value:t.excl,material:material+other,material_steel:material,
          bought:other,labour:labour,hours:hr>0?labour/hr:0,kg:kg};
}

/* ───────────────────────── Approvals ─────────────────────────
   Kim builds and submits. Eben carries Fabrication. Over R250 000 Martin
   signs on top of Eben, so a big quote needs two signatures, not one. */
function rAppr(){
  var q=S(),t=E._totals(),big=E._needsMartin(q),u=E._who();
  var steps=[
    {n:'Built and submitted',by:q.submitted_by,at:q.submitted_at,
     done:q.status!=='Draft',owner:'whoever is building it'},
    {n:'Approved — Eben (Fabrication)',by:q.approved_by,at:q.approved_at,
     done:q.status==='Approved'||q.status==='Linked',owner:'Eben'}
  ];
  if(big)steps.push({n:'Signed off — over '+R2(E._APPROVAL_FLOOR),
     by:/martin/i.test(q.approved_by||'')?q.approved_by:'',
     at:/martin/i.test(q.approved_by||'')?q.approved_at:'',
     done:/martin/i.test(q.approved_by||''),owner:'Martin'});

  var list=steps.map(function(s,i){
    return '<div style="display:flex;gap:12px;align-items:flex-start;padding:12px 0'
      +(i?';border-top:1px solid var(--border)':'')+'">'
      +'<span style="width:22px;height:22px;border-radius:50%;flex:0 0 auto;display:flex;align-items:center;justify-content:center;'
      +'font-size:11px;font-weight:700;background:'+(s.done?'#157049':'#E1E9F1')+';color:'+(s.done?'#fff':'#7B8FA3')+'">'
      +(s.done?'✓':(i+1))+'</span>'
      +'<div style="flex:1;min-width:0"><div style="font-size:12.5px;font-weight:600">'+s.n+'</div>'
      +'<div style="font-size:11px;color:var(--muted);margin-top:2px">'
      +(s.done?('by '+esc(s.by||'—')+(s.at?' · '+esc(String(s.at).slice(0,16).replace('T',' ')):''))
             :('waiting on '+esc(s.owner)))+'</div></div></div>';}).join('');

  var act='';
  if(q.status==='Draft'&&(q.lines||[]).length)
    act='<button class="btn btn-p" id="eSubmit">Submit for approval</button>';
  else if(q.status==='Submitted'&&E._canApprove(q))
    act='<button class="btn btn-p" id="eApprove">Approve this quote</button>'
       +'<button class="btn" id="eReject">Send back</button>';
  else if(q.status==='Approved'&&big&&!/martin/i.test(q.approved_by||'')&&u==='martin')
    act='<button class="btn btn-p" id="eApprove">Sign off — over '+R2(E._APPROVAL_FLOOR)+'</button>';

  return card('Approval','A quote cannot be linked to an MM number until this is finished',
      list
     +(big?'<div style="margin-top:13px;padding:11px 13px;background:#FCF6EC;border:1px solid #EFE0C6;border-radius:9px;font-size:12px;color:#7A4A0C;line-height:1.6">'
        +'At '+R2(t.excl)+' this is over the '+R2(E._APPROVAL_FLOOR)+' floor, so it needs Martin after Eben.</div>':'')
     +(act?'<div style="display:flex;gap:8px;margin-top:14px;padding-top:13px;border-top:1px solid var(--border)">'+act+'</div>':''));
}

/* ───────────────────────── Saved Quotes ───────────────────────── */
function rSaved(){
  var L=E._quotes().slice().sort(function(a,b){
    return String(b.updated_at||'').localeCompare(String(a.updated_at||''));});
  if(!L.length)return card('Saved quotes','','<div class="empty">Nothing saved yet.</div>');
  var body=L.map(function(x){
    var sb={Draft:'#EDF2F7|#5B7389',Submitted:'#FCF6EC|#95570C',
            Approved:'#E6F6EE|#157049',Linked:'#EDF4FA|#1F4D78'}[x.status]||'#EDF2F7|#5B7389';
    sb=sb.split('|');
    return '<tr><td class="mono" style="color:var(--navy);font-weight:600">'+esc(x.quote_no)
      +(num(x.rev)>1?' <span style="color:var(--muted)">r'+num(x.rev)+'</span>':'')+'</td>'
     +'<td>'+esc(x.entity)+'</td><td>'+esc(x.client||'—')+'</td>'
     +'<td>'+esc(x.project||'—')+'</td>'
     +'<td class="r mono">'+R2(x.value_excl)+'</td>'
     +'<td><span class="badge" style="background:'+sb[0]+';color:'+sb[1]+'">'+esc(x.status)+'</span></td>'
     +'<td class="mono">'+(x.mm_ref?'<b style="color:#157049">'+esc(x.mm_ref)+'</b>':'<span style="color:var(--muted)">—</span>')+'</td>'
     +'<td style="color:var(--muted)">'+esc(String(x.updated_at||'').slice(0,10))+'</td>'
     +'<td class="r"><button class="btn btn-sm" data-eopen="'+esc(x.id)+'">Open</button></td></tr>';}).join('');
  return card('Saved quotes','Shared — everyone sees the same list',
    '<div class="tw"><table><thead><tr><th>Quote</th><th>Entity</th><th>Client</th>'
    +'<th>Project</th><th class="r">Excl VAT</th><th>Status</th><th>MM</th><th>Updated</th><th></th>'
    +'</tr></thead><tbody>'+body+'</tbody></table></div>');
}

/* ───────────────────────── saving ───────────────────────── */
function header(q){
  var t=E._totals(),c=carryFigures(q,t);
  return {quote_no:q.quote_no,rev:num(q.rev)||1,parent_no:q.parent_no||'',
    entity:q.entity,status:q.status,
    client:q.setup.client||'',project:q.setup.project||'',
    value_excl:Math.round(t.excl*100)/100,
    cost:Math.round(t.cost*100)/100,
    gp_pct:Math.round(t.gp*10)/10,
    carry_material:Math.round(c.material*100)/100,
    carry_labour:Math.round(c.labour*100)/100,
    carry_hours:Math.round(c.hours*10)/10,
    carry_kg:Math.round(c.kg*10)/10,
    mm_ref:q.mm_ref||'',linked_by:q.linked_by||'',linked_at:q.linked_at||null,
    submitted_by:q.submitted_by||'',submitted_at:q.submitted_at||null,
    approved_by:q.approved_by||'',approved_at:q.approved_at||null,
    setup:q.setup,lines:q.lines,calc:q.calc,
    updated_by:E._who(),updated_at:new Date().toISOString()};
}
function saveQuote(quiet){
  var q=S();
  if(!window.dbUpsert)return Promise.resolve();
  return window.dbUpsert('est_quotes',[header(q)],'quote_no,rev').then(function(r){
    if(r&&r[0])q.id=r[0].id;
    return window.dbGetAll('est_quotes');
  }).then(function(a){
    E._setQuotes(a||[]);
    if(!quiet)toast('Saved '+q.quote_no+(num(q.rev)>1?' r'+num(q.rev):''),'s');
  }).catch(function(e){toast('Could not save: '+e.message,'e');});
}

/* ───────────────────────── Link to MM ─────────────────────────
   The point of the whole exercise. Five figures land on the job, the quote
   locks, and from then on every actual on the Job File has something to be
   measured against. Open MMs for this client come first. */
function linkOpen(){
  var q=S(),ls=E._linkState(q);
  if(!ls.ok){toast(ls.why,'e');return;}
  var cl=(q.setup.client||'').toLowerCase();
  var all=(window.orders||[]).filter(function(o){
    return o.status!=='Cancelled'&&o.status!=='Closed';});
  all.sort(function(a,b){
    var am=(String(a.client||'').toLowerCase().indexOf(cl)>=0&&cl)?0:1,
        bm=(String(b.client||'').toLowerCase().indexOf(cl)>=0&&cl)?0:1;
    if(am!==bm)return am-bm;
    return String(b.job_ref||'').localeCompare(String(a.job_ref||''));
  });
  var opts=all.slice(0,400).map(function(o){
    var taken=(o.est_quote_no||'');
    return '<button class="btn emmPick" data-mm="'+esc(o.job_ref)+'"'
      +(taken?' disabled title="Already carries '+esc(taken)+'"':'')
      +' style="width:100%;justify-content:flex-start;text-align:left;margin-bottom:5px;'
      +(taken?'opacity:.45;cursor:not-allowed':'')+'">'
      +'<b class="mono" style="color:var(--navy)">'+esc(o.job_ref)+'</b>'
      +'<span style="color:var(--muted);margin-left:9px">'+esc(o.client||'')+'</span>'
      +'<span style="color:var(--muted);margin-left:9px">'+esc(String(o.descr||'').slice(0,46))+'</span>'
      +(taken?'<span style="margin-left:auto;font-size:10px;color:#95570C">'+esc(taken)+'</span>':'')
      +'</button>';}).join('');

  var t=E._totals();
  var html='<div class="mov" id="eMov"><div class="mbox" style="max-width:620px">'
   +'<div class="mtitle">Link '+esc(q.quote_no)+' to an MM number</div>'
   +'<div style="font-size:12.5px;color:var(--muted);line-height:1.7;margin-bottom:12px">'
   +'<b style="color:var(--navy)">'+R2(t.excl)+'</b> becomes that job’s quoted value, and four more '
   +'figures go with it. The quote locks when you do this — a change afterwards becomes revision r'
   +(num(q.rev)+1)+'.</div>'
   +'<input id="eMMq" placeholder="Search by MM number, client or description" style="width:100%;'
   +'box-sizing:border-box;padding:9px 11px;border:1.5px solid var(--border);border-radius:6px;'
   +'font-family:inherit;font-size:13px;margin-bottom:10px">'
   +'<div id="eMMlist" style="max-height:320px;overflow-y:auto">'
   +(opts||'<div class="empty">No open jobs on the Order Book.</div>')+'</div>'
   +'<div class="mfoot"><button class="btn" id="eMMx">Cancel</button></div>'
   +'</div></div>';
  document.body.insertAdjacentHTML('beforeend',html);

  var mov=document.getElementById('eMov');
  mov.addEventListener('click',function(ev){
    if(ev.target===mov||ev.target.id==='eMMx')mov.remove();
    var b=ev.target.closest&&ev.target.closest('.emmPick');
    if(b&&!b.disabled){mov.remove();doLink(b.getAttribute('data-mm'));}
  });
  var q2=document.getElementById('eMMq');
  q2.addEventListener('input',function(){
    var v=this.value.toLowerCase();
    Array.prototype.forEach.call(document.querySelectorAll('#eMMlist .emmPick'),function(b){
      b.style.display=(!v||b.textContent.toLowerCase().indexOf(v)>=0)?'':'none';});
  });
  setTimeout(function(){q2.focus();},40);
}

function doLink(mm){
  var q=S(),t=E._totals(),c=carryFigures(q,t),now=new Date().toISOString();
  q.mm_ref=mm; q.linked_by=(window.cUser&&window.cUser.name)||E._who(); q.linked_at=now;
  q.status='Linked';

  /* the five figures onto the job, plus which quote they came from, so the
     Job File and the dashboard's quoted column stop being blank */
  var patch={
    est_value:Math.round(t.excl*100)/100,
    est_hrs:Math.round(c.hours*10)/10,
    est_kg:Math.round(c.kg*10)/10,
    est_material:Math.round(c.material*100)/100,
    est_labour:Math.round(c.labour*100)/100,
    est_quote_no:q.quote_no+(num(q.rev)>1?' r'+num(q.rev):'')
  };
  saveQuote(true).then(function(){
    return window.dbPatch('orders','job_ref=eq.'+encodeURIComponent(mm),patch);
  }).then(function(){
    var o=(window.orders||[]).filter(function(x){return x.job_ref===mm;})[0];
    if(o)Object.keys(patch).forEach(function(k){o[k]=patch[k];});
    toast(q.quote_no+' linked to '+mm,'s');
    window.go('est');
  }).catch(function(e){
    q.mm_ref='';q.status='Approved';
    toast('Could not link: '+e.message,'e');
    window.go('est');
  });
}

/* A linked quote is locked. Changing it makes a new revision, which carries
   the same number with r2 after it, leaves the original in the history, and
   has to be approved and linked again on its own merits. */
function startRevision(){
  var q=S();
  var n=JSON.parse(JSON.stringify(q));
  n.id=null; n.rev=num(q.rev)+1; n.parent_no=q.quote_no;
  n.status='Draft'; n.mm_ref=''; n.linked_by=''; n.linked_at='';
  n.approved_by=''; n.approved_at=''; n.submitted_by=''; n.submitted_at='';
  E._set(n);
  saveQuote(true).then(function(){
    toast('Revision r'+n.rev+' started — '+q.quote_no+' stays on '+q.mm_ref,'s');
    window.go('est');
  });
}

/* ───────────────────────── exports ─────────────────────────
   Excel through the XLSX already loaded by index.html, PDF through jsPDF.
   Both on white, because a quote gets printed. */
function toExcel(){
  if(!window.XLSX){toast('The spreadsheet library did not load','e');return;}
  var q=S(),t=E._totals();
  var wb=XLSX.utils.book_new();
  var head=[['Quote',q.quote_no+(num(q.rev)>1?' r'+num(q.rev):'')],['Entity',E._ENT[q.entity].name],
    ['Client',q.setup.client],['Project',q.setup.project],['Date',q.setup.date],
    ['Prepared by',q.setup.preparedBy],['Status',q.status],['MM number',q.mm_ref||'not linked'],[]];
  var rows=[['#','Description','Business unit','Qty','Unit','Cost/unit','Cost','Opex + margin','Sell']];
  (q.lines||[]).forEach(function(l,i){
    var c=E._lineCost(l);
    rows.push([i+1,l.desc,E._BUNAME[l.bu]||l.bu,num(l.qty),l.unit,
               num(l.cost),c.cost,c.opex+c.marg,c.sell]);});
  rows.push([],['','','','','','Net',t.sell]);
  if(num(q.setup.risk))rows.push(['','','','','','Risk '+num(q.setup.risk)+'%',t.risk]);
  if(num(q.setup.esc)) rows.push(['','','','','','Escalation '+num(q.setup.esc)+'%',t.esc]);
  rows.push(['','','','','','Total excl VAT',t.excl],
            ['','','','','','VAT '+num(q.setup.vat)+'%',t.vat],
            ['','','','','','Total incl VAT',t.incl],[],
            ['','','','','','Gross margin %',Math.round(t.gp*10)/10]);
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(head.concat(rows)),'Quote');

  var rl=[['Section','Code','Description','Unit','Rate','Cutting loss %','Process R/kg','Labour %']];
  E._sections.forEach(function(sec){
    E._rows(sec.id).forEach(function(r){
      rl.push([sec.n,r.k,r.l,r.u||'',num(r.v),
               r.loss==null?'':num(r.loss),r.proc==null?'':num(r.proc),r.lab==null?'':num(r.lab)]);});});
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rl),'Rates used');
  XLSX.writeFile(wb,q.quote_no+(num(q.rev)>1?'_r'+num(q.rev):'')+'.xlsx');
}

function toPdf(){
  var J=window.jspdf&&window.jspdf.jsPDF;
  if(!J){toast('The PDF library did not load','e');return;}
  var q=S(),t=E._totals(),d=new J({unit:'mm',format:'a4'});
  var M=15,W=210,y=M;
  d.setFillColor(255,255,255);d.rect(0,0,210,297,'F');

  d.setFillColor(31,77,120);d.rect(0,0,210,26,'F');
  d.setTextColor(255,255,255);d.setFont('helvetica','bold');d.setFontSize(13);
  d.text(E._ENT[q.entity].name,M,13);
  d.setFont('helvetica','normal');d.setFontSize(8.5);
  d.text('Quotation '+q.quote_no+(num(q.rev)>1?' r'+num(q.rev):''),M,19.5);
  d.text(q.setup.date||'',W-M,19.5,{align:'right'});
  y=36;d.setTextColor(22,41,59);

  d.setFont('helvetica','bold');d.setFontSize(10);
  d.text(q.setup.client||'Client',M,y);y+=5;
  d.setFont('helvetica','normal');d.setFontSize(9);
  [q.setup.project,q.setup.contact,q.setup.email,q.setup.site].forEach(function(x){
    if(x){d.text(String(x),M,y);y+=4.4;}});
  if(q.mm_ref){d.setFont('helvetica','bold');d.text('Our reference: '+q.mm_ref,M,y);y+=4.4;}
  y+=4;

  d.setFillColor(237,244,250);d.rect(M,y-4,W-2*M,7,'F');
  d.setFont('helvetica','bold');d.setFontSize(8);
  d.text('DESCRIPTION',M+2,y);d.text('QTY',130,y,{align:'right'});
  d.text('UNIT',142,y);d.text('AMOUNT',W-M-2,y,{align:'right'});
  y+=7;d.setFont('helvetica','normal');d.setFontSize(8.5);

  (q.lines||[]).forEach(function(l){
    if(y>262){d.addPage();d.setFillColor(255,255,255);d.rect(0,0,210,297,'F');y=M+6;}
    var c=E._lineCost(l),txt=d.splitTextToSize(String(l.desc||''),110);
    d.text(txt,M+2,y);
    d.text(num(l.qty).toLocaleString('en-ZA'),130,y,{align:'right'});
    d.text(String(l.unit||''),142,y);
    d.text(R2(c.sell).replace(/ | /g,' '),W-M-2,y,{align:'right'});
    y+=Math.max(5,txt.length*4.2);
  });

  y+=3;d.setDrawColor(209,224,238);d.line(M,y,W-M,y);y+=6;
  var row=function(l,v,b){
    if(y>272){d.addPage();y=M+6;}
    d.setFont('helvetica',b?'bold':'normal');
    d.text(l,140,y,{align:'right'});
    d.text(R2(v).replace(/ | /g,' '),W-M-2,y,{align:'right'});y+=5.4;};
  row('Net',t.sell);
  if(num(q.setup.risk))row('Risk '+num(q.setup.risk)+'%',t.risk);
  if(num(q.setup.esc)) row('Escalation '+num(q.setup.esc)+'%',t.esc);
  row('Total excl VAT',t.excl,true);
  row('VAT '+num(q.setup.vat)+'%',t.vat);
  row('Total incl VAT',t.incl,true);

  y+=6;d.setFontSize(8);d.setTextColor(91,115,137);
  [['Validity',num(q.setup.validity)+' days'],['Payment',q.setup.payTerms],
   ['Delivery',q.setup.delivery]].forEach(function(p){
    if(y>278){d.addPage();y=M+6;}
    d.setFont('helvetica','bold');d.text(p[0]+':',M,y);
    d.setFont('helvetica','normal');d.text(String(p[1]||''),M+24,y);y+=4.4;});
  if(q.setup.exclusions){
    if(y>266){d.addPage();y=M+6;}
    d.setFont('helvetica','bold');d.text('Exclusions:',M,y);y+=4.2;
    d.setFont('helvetica','normal');
    d.text(d.splitTextToSize(String(q.setup.exclusions),W-2*M),M,y);
  }
  d.save(q.quote_no+(num(q.rev)>1?'_r'+num(q.rev):'')+'.pdf');
}

/* ───────────────────────── wiring ─────────────────────────
   One delegated listener on the body, rebound on every render the same way
   every other tab in the platform does it. */
function bind(){
  var body=document.getElementById('body');
  if(!body)return;
  /* go() calls this on every render, but #body itself is never replaced —
     only its innerHTML is. Without this guard each render stacked another
     set of listeners, and one click on Push became four pushes, four
     approvals, four links. The delegated handlers survive the re-render on
     their own, so they only ever need attaching once. */
  if(body.__estBound)return;
  body.__estBound=true;

  body.addEventListener('click',function(ev){
    var el=ev.target.closest?ev.target.closest('[data-ep],[data-eent],[data-edel],[data-ersave],[data-eopen],button'):null;
    if(!el)return;
    var q=S();

    var p=el.getAttribute&&el.getAttribute('data-ep');
    if(p){E._pane(p);window.go('est');return;}

    var ent=el.getAttribute&&el.getAttribute('data-eent');
    if(ent&&ent!==q.entity){
      if(q.mm_ref){toast('This quote is linked. Start a revision to change it.','e');return;}
      q.entity=ent;q.quote_no=E._quoteNo(ent);window.go('est');return;
    }

    var del=el.getAttribute&&el.getAttribute('data-edel');
    if(del!==null&&del!==undefined&&del!==''){
      if(q.mm_ref){toast('Locked — start a revision first','e');return;}
      q.lines.splice(+del,1);window.go('est');return;
    }

    var rs=el.getAttribute&&el.getAttribute('data-ersave');
    if(rs){
      E._saveSection(rs).then(function(){
        delete E._ratesDirty[rs];toast('Rates saved — everyone sees these','s');window.go('est');
      }).catch(function(e){toast('Could not save rates: '+e.message,'e');});
      return;
    }

    var open=el.getAttribute&&el.getAttribute('data-eopen');
    if(open){
      var hit=E._quotes().filter(function(x){return String(x.id)===String(open);})[0];
      if(hit){
        E._set({id:hit.id,entity:hit.entity,quote_no:hit.quote_no,rev:num(hit.rev)||1,
          parent_no:hit.parent_no||'',status:hit.status,mm_ref:hit.mm_ref||'',
          linked_by:hit.linked_by||'',linked_at:hit.linked_at||'',
          submitted_by:hit.submitted_by||'',submitted_at:hit.submitted_at||'',
          approved_by:hit.approved_by||'',approved_at:hit.approved_at||'',
          setup:hit.setup||E._blank(hit.entity).setup,
          lines:hit.lines||[],calc:hit.calc||E._blank(hit.entity).calc});
        E._pane('boq');window.go('est');
      }
      return;
    }

    switch(el.id){
      case 'eNew':
        E._set(E._blank(q.entity));E._pane('setup');window.go('est');break;
      case 'eSave':   saveQuote();break;
      case 'eXls':    toExcel();break;
      case 'ePdf':    toPdf();break;
      case 'eLink':   linkOpen();break;
      case 'eRevise': startRevision();break;
      case 'ePush':   pushToBOQ();break;
      case 'eClear':
        q.calc.fab={desc:'Structural steelwork',cat:'ss_m',kg:2500,mode:'full',paint:'none'};
        window.go('est');break;
      case 'eClSave': saveClient();break;
      case 'eSubmit':
        q.status='Submitted';q.submitted_by=(window.cUser&&window.cUser.name)||E._who();
        q.submitted_at=new Date().toISOString();
        saveQuote(true).then(function(){toast('Submitted for approval','s');window.go('est');});
        break;
      case 'eApprove':
        q.status='Approved';
        q.approved_by=((q.approved_by&&q.approved_by+' + ')||'')+((window.cUser&&window.cUser.name)||E._who());
        q.approved_at=new Date().toISOString();
        saveQuote(true).then(function(){toast('Approved','s');window.go('est');});
        break;
      case 'eReject':
        q.status='Draft';q.approved_by='';q.approved_at='';
        saveQuote(true).then(function(){toast('Sent back to draft','s');window.go('est');});
        break;
    }
  });

  /* typing: setup fields, the calculator, the per-unit percentages, rates */
  body.addEventListener('input',function(ev){
    var el=ev.target,q=S();
    if(el.hasAttribute&&el.hasAttribute('data-s')){
      q.setup[el.getAttribute('data-s')]=el.value;
      if(el.getAttribute('data-s')==='client')matchClient(el.value);
      return;
    }
    if(el.hasAttribute&&el.hasAttribute('data-c')){
      if(q.mm_ref){toast('Locked — start a revision first','e');return;}
      q.calc.fab[el.getAttribute('data-c')]=el.value;
      if(!el.hasAttribute('data-re'))redrawEst();
      return;
    }
    if(el.classList&&el.classList.contains('eIn')){
      var b=el.getAttribute('data-bu'),f=el.getAttribute('data-f');
      q.setup.bu[b]=q.setup.bu[b]||{opex:15,margin:20};
      q.setup.bu[b][f]=num(el.value);
      return;
    }
    if(el.classList&&el.classList.contains('eRin')){
      var sec=el.getAttribute('data-rs'),k=el.getAttribute('data-rk'),fl=el.getAttribute('data-rf');
      var row=E._rrow(sec,k);
      if(row){row[fl]=num(el.value);E._ratesDirty[sec]=true;
        var btn=document.querySelector('[data-ersave="'+sec+'"]');
        if(btn){btn.disabled=false;btn.style.opacity='';btn.className='btn btn-sm btn-p';
                btn.textContent='Save these rates';}}
      return;
    }
  });

  /* a dropdown that changes the shape of the answer redraws the whole tab */
  body.addEventListener('change',function(ev){
    var el=ev.target;
    if(el.hasAttribute&&el.hasAttribute('data-c')&&el.hasAttribute('data-re')){
      S().calc.fab[el.getAttribute('data-c')]=el.value;
      window.go('est');
    }
  });
}

/* Retyping the whole tab on every keystroke loses the caret, so the estimate
   tab redraws only its two result tables while you type. */
function redrawEst(){
  if(E._pane()!=='est')return;
  var holder=document.querySelector('#body .card');
  if(!holder)return;
  var open=document.activeElement,id=open&&open.id,pos=open&&open.selectionStart;
  var wrap=document.createElement('div');
  wrap.innerHTML=rEst();
  var oldT=document.querySelectorAll('#body .tw'),newT=wrap.querySelectorAll('.tw');
  for(var i=0;i<oldT.length&&i<newT.length;i++)oldT[i].innerHTML=newT[i].innerHTML;
  if(id){var again=document.getElementById(id);
    if(again&&again!==document.activeElement){again.focus();
      try{again.setSelectionRange(pos,pos);}catch(e){}}}
}

function pushToBOQ(){
  var q=S();
  if(q.mm_ref){toast('Locked — start a revision first','e');return;}
  var out=E._fabRun(q.calc.fab);
  if(!out.lines.length){toast('Nothing to push','e');return;}
  out.lines.forEach(function(l){
    q.lines.push({id:uid(),bu:l.bu,desc:l.desc,qty:num(l.qty),unit:l.unit,
                  cost:num(l.cost),cat:l.cat||'',kind:l.kind});
  });
  if(q.status!=='Draft'){q.status='Draft';q.approved_by='';q.approved_at='';
    toast('Pushed — the quote went back to draft, so it needs approving again','s');}
  else toast(out.lines.length+' line'+(out.lines.length===1?'':'s')+' pushed','s');
  E._pane('boq');window.go('est');
}

/* clients */
function matchClient(v){
  var hit=E._clients().filter(function(c){
    return String(c.client||'').toLowerCase()===String(v||'').toLowerCase();})[0];
  if(!hit)return;
  var q=S();
  ['contact','role','email','phone','site','address','vatNo','regNo'].forEach(function(k){
    if(hit[k])q.setup[k]=hit[k];});
  window.go('est');
  toast('Client loaded: '+hit.client,'s');
}
function saveClient(){
  var s=S().setup;
  if(!s.client){toast('Give the client a name first','e');return;}
  var rec={client:s.client,contact:s.contact,role:s.role,email:s.email,phone:s.phone,
           site:s.site,address:s.address,vatNo:s.vatNo,regNo:s.regNo,
           updated_by:E._who(),updated_at:new Date().toISOString()};
  window.dbUpsert('est_clients',[rec],'client').then(function(){
    return window.dbGetAll('est_clients');
  }).then(function(a){E._setClients(a||[]);toast('Client saved','s');})
   .catch(function(e){toast('Could not save the client: '+e.message,'e');});
}

E.render=render;
E.bind=bind;
E.carryFigures=carryFigures;
E.toExcel=toExcel;
E.toPdf=toPdf;

})();
