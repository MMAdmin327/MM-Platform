var SB='https://egcmleyqbtjdwuspgbsi.supabase.co';
var KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVnY21sZXlxYnRqZHd1c3BnYnNpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkwOTQ3MDgsImV4cCI6MjA5NDY3MDcwOH0.Bc43J1OzmTKaVNCdKT1bXvIfak1jcxmCqVuyJKZINfw';
var RHDRS={'apikey':KEY,'Authorization':'Bearer '+KEY};
var WHDRS={'apikey':KEY,'Authorization':'Bearer '+KEY,'Content-Type':'application/json','Prefer':'return=representation'};
var BUS=['Fabrication','Construction','Projects','Pumps','TMM','Motors','Wear Protection','Mining Supplies','Laser Cutting','Consumables','PPE','Stock','Draughting'];
function buScoped(){return !!(cUser&&(cUser.role==='HOD'||cUser.role==='End User'));}
/* unrestricted: sees Finance, Job Costing, Labour Rates and Break-even */
function canAll(){return !!(cUser&&(cUser.full===true||cUser.role==='CEO'||cUser.role==='Finance'));}
/* Keeping the labour rates and booking production is its own job. Johan runs
   production: he is not a WIP owner, but he maintains the rates, writes the
   Work Instructions and books the tonnage. can_labour on the end-user record
   carries that, so it belongs to the person rather than to a shared login. */
function canLabour(){
  if(!cUser)return false;
  if(canAll())return true;                       /* CEO, Finance, full access */
  if(cUser.canLabour===true)return true;         /* carried from the sign-in */
  var me=(typeof euSelf==='function')?euSelf():null;
  return !!(me&&me.can_labour===true);
}
/* booking production figures: the WIP owners and whoever runs production */
function canCaptureProd(){return canUpdateWIP()||canLabour();}

/* Updating the WIP is a named responsibility, not something every login has.
   can_edit on the end-user record decides it; the owners and the CEO always
   have it. Everyone else sees the same WIP, read only. */
function canUpdateWIP(){
  if(!cUser)return false;
  if(cUser.role==='CEO'||cUser.full===true)return true;   /* Martin, Tian */
  /* The right belongs to the PERSON, not to the door they came in through.
     Whichever way they signed in, if the platform can tell who they are on
     the end-user register, that record decides. A shared role login that
     matches nobody is read only. */
  if(cUser.role==='End User'&&cUser.canEdit===true)return true;
  var me=(typeof euSelf==='function')?euSelf():null;
  return !!(me&&me.can_edit===true);
}
var CAPTAINS=['Leon Kotse','Mandla Zulu','Isaac Modutoane'];
var TEAM_TARGETS={'Leon Kotse':13333.33,'Mandla Zulu':13333.33,'Isaac Modutoane':13333.33};
var BU_KG_TARGETS={'Laser Cutting':18000};
var USERS=[
  {u:'martin',p:'MM@Admin2026',name:'Martin Spies',role:'CEO'},
  {u:'estimator',p:'MM@Est2026',name:'Estimator',role:'Estimator'},
  {u:'sales',p:'MM@Sales2026',name:'Internal Sales',role:'Sales'},
  {u:'sales1',p:'MM@Rep1_2026',name:'Sales Rep 1',role:'Sales'},
  {u:'sales2',p:'MM@Rep2_2026',name:'Sales Rep 2',role:'Sales'},
  {u:'ops',p:'MM@Ops2026',name:'Operations Manager',role:'Operations'},
  {u:'finance',p:'MM@Fin2026',name:'Finance',role:'Finance'},
  {u:'buyer',p:'MM@Buy2026',name:'Buyer',role:'Buyer'},
  {u:'fabhod',p:'MM@Fab2026',name:'FAB HOD',role:'HOD',bu:'Fabrication'},
  {u:'pumpshod',p:'MM@Pumps2026',name:'Pumps HOD',role:'HOD',bu:'Pumps',bu2:'Motors'},
  {u:'consthod',p:'MM@Const2026',name:'Const HOD',role:'HOD',bu:'Construction'},
  {u:'wearhod',p:'MM@Wear2026',name:'Wear HOD',role:'HOD',bu:'Wear Protection'},
  {u:'planner',p:'MM@Plan2026',name:'Planner',role:'Planner'},
  {u:'draughting',p:'MM@Draw2026',name:'Draughting',role:'Draughting'},
  {u:'tian',p:'MM@Tian2026',name:'Tian Joubert',role:'Project Manager',full:true}
];
var leads=[],orders=[],spos=[],jcs=[],invs=[],lrates=[],wis=[],msettings=[],planr=[],drws=[],bepd=[],projects=[],sis=[],pclaims=[],cUser=null;
var plView='week';

function dbGet(t,q){
  var url=SB+'/rest/v1/'+t+'?order=created_at.desc'+(q?'&'+q:'');
  return fetch(url,{headers:RHDRS}).then(function(r){return r.ok?r.json():[];});
}
// PostgREST caps a single response at 1000 rows — page until the table is exhausted
/* Reads a whole table, a thousand rows at a time.

   It used to sort every table by created_at and, when a table had no such
   column, the database rejected the request and this handed back an empty
   list. A table that could not be read looked exactly like a table with
   nothing in it: no error, no warning, just a module that appeared empty
   forever. Now the ordering is dropped and the table re-read, and a real
   failure is raised rather than disguised as no data. */
function dbGetAll(t,q){
  var out=[],step=1000,ordered=true;
  function page(off){
    var url=SB+'/rest/v1/'+t+'?'+(ordered?'order=created_at.desc&':'')
      +(q?q+'&':'')+'limit='+step+'&offset='+off;
    return fetch(url,{headers:RHDRS}).then(function(r){
      if(r.ok)return r.json();
      return r.text().then(function(txt){
        if(ordered&&/created_at/.test(txt)){
          ordered=false;                       /* this table is not stamped */
          console.warn(t+' has no created_at column — reading it unsorted.');
          return null;                         /* ask for the same page again */
        }
        throw new Error(t+' could not be read \u2014 '+String(txt).slice(0,160));
      });
    }).then(function(rows){
      if(rows===null)return page(off);
      out=out.concat(rows||[]);
      if((rows||[]).length<step||off>60000)return out;
      return page(off+step);
    });
  }
  return page(0);
}
/* Some tables have a natural key — the process figures are one row per stage
   per day per unit. Deciding insert-or-update in the browser means guessing
   from whatever happens to be in memory, and a stale copy produced a
   duplicate-key error the person could do nothing about. This hands the
   decision to the database: it writes the row if it is new and merges into it
   if it is not. */
function dbUpsert(t,b,keyCols){
  var h={};Object.keys(WHDRS).forEach(function(k){h[k]=WHDRS[k];});
  h['Prefer']='resolution=merge-duplicates,return=representation';
  return fetch(SB+'/rest/v1/'+t+'?on_conflict='+encodeURIComponent(keyCols),
    {method:'POST',headers:h,body:JSON.stringify(b)}).then(function(r){
      if(!r.ok)return r.json().then(function(e){throw new Error(e.message||'Error');});
      return r.json();
    });
}
function dbPost(t,b){
  return fetch(SB+'/rest/v1/'+t,{method:'POST',headers:WHDRS,body:JSON.stringify(b)}).then(function(r){
    if(!r.ok)return r.json().then(function(e){throw new Error(e.message||'Error');});
    return r.json();
  });
}
function dbPatch(t,q,b){
  return fetch(SB+'/rest/v1/'+t+'?'+q,{method:'PATCH',headers:WHDRS,body:JSON.stringify(b)}).then(function(r){
    if(!r.ok)return r.json().then(function(e){throw new Error(e.message||'Error');});
    return r.json();
  });
}
function dbDel(t,q){
  return fetch(SB+'/rest/v1/'+t+'?'+q,{method:'DELETE',headers:RHDRS});
}

/* A Work Instruction keeps its labour, standing time and materials as JSON in
   one column. A single sheet saved badly used to throw and take a whole report
   down with it, so every read goes through here: a row that cannot be read is
   skipped and the rest of the month still adds up. */
function jrows(v){
  if(!v)return [];
  if(Array.isArray(v))return v;
  try{var r=JSON.parse(v);return Array.isArray(r)?r:[];}catch(e){return [];}
}

/* Money and quantities are shown South African style, 1 250,00 — a space for
   the thousands and a comma for the decimal. Typed back into an <input
   type="text" inputmode="decimal"> the browser rejects it and hands back an empty string, so a
   rate keyed in exactly as the platform prints it used to save as zero without
   a word. Every numeric field is now plain text with a numeric keypad, read
   through here, so 1250, 1250.50, "1 250,00" and "R1 250,00" all mean the same
   thing. A comma is read as the decimal point when it is clearly one, and as a
   thousands separator when it is not. */
function num(v){
  if(v===null||v===undefined)return 0;
  if(typeof v==='number')return isFinite(v)?v:0;
  var t=String(v).trim();
  if(!t)return 0;
  var neg=/^\(.*\)$/.test(t)||/^-/.test(t);
  t=t.replace(/[^\d.,]/g,'');            /* drop R, spaces, brackets, letters */
  if(!t)return 0;
  var lastC=t.lastIndexOf(','),lastD=t.lastIndexOf('.');
  if(lastC>-1&&lastD>-1){
    /* both present: whichever comes last is the decimal point */
    if(lastC>lastD)t=t.replace(/\./g,'').replace(',','.');
    else t=t.replace(/,/g,'');
  }else if(lastC>-1){
    /* only commas. One comma with 1 or 2 digits after it is a decimal comma;
       anything else (1,250 or 1,250,000) is grouping. */
    var after=t.length-lastC-1;
    t=(t.split(',').length===2&&after>0&&after<=2)?t.replace(',','.')
                                                  :t.replace(/,/g,'');
  }
  var n=parseFloat(t);
  if(!isFinite(n))return 0;
  return neg?-Math.abs(n):n;
}
/* the numeric reader for form fields */
function gvn(id){return num(gv(id));}

function loadAll(){
  sync(true,'Loading...');
  return Promise.all([dbGetAll('leads'),dbGetAll('orders'),dbGetAll('supplier_pos'),dbGetAll('invoices'),dbGet('labour_rates').catch(function(){return[];}),dbGetAll('work_instructions').catch(function(){return[];}),dbGet('month_settings').catch(function(){return[];}),dbGetAll('planner_items').catch(function(){return[];}),dbGetAll('drawings').catch(function(){return[];}),dbGet('bep_data').catch(function(){return[];}),dbGet('projects').catch(function(){return[];}),dbGet('site_instructions').catch(function(){return[];}),dbGet('progress_claims').catch(function(){return[];})]).then(function(res){
    leads=res[0];orders=res[1];spos=res[2];jcs=[];invs=res[3];lrates=res[4]||[];wis=res[5]||[];msettings=res[6]||[];planr=(res[7]||[]).sort(function(a,b){return (+a.seq||0)-(+b.seq||0);});drws=res[8]||[];bepd=res[9]||[];projects=res[10]||[];sis=res[11]||[];pclaims=res[12]||[];
    return Promise.all([loadProc(),loadFin(),loadEU(),loadHO(),loadFleet(),loadFab(),
      loadProcess()]);
  }).then(function(){
    sync(false,'Live');
  }).catch(function(e){sync(false,'Error',true);toast('Load error: '+e.message,'e');});
}

function doLogin(){
  var u=document.getElementById('lu').value.trim().toLowerCase();
  var p=document.getElementById('lp').value;
  var m=null;
  for(var i=0;i<USERS.length;i++){if(USERS[i].u===u&&USERS[i].p===p){m=USERS[i];break;}}
  if(m){
    cUser=m;
    try{sessionStorage.setItem('mm',JSON.stringify(m));}catch(e){}
    logAudit('sign in','session','',m.name+' ('+m.role+')');
    launch();return;
  }
  /* not a platform login - try the end-user register (email + access code) */
  var btn=document.getElementById('loginBtn');
  if(btn){btn.disabled=true;btn.textContent='Checking...';}
  dbGetAll('end_users').catch(function(){return[];}).then(function(rows){
    if(btn){btn.disabled=false;btn.textContent='Sign in';}
    var hit=null;
    (rows||[]).forEach(function(r){
      if(hit||!r.active)return;
      var em=String(r.email||'').trim().toLowerCase();
      var loc=em.split('@')[0];
      var code=String(r.access_code||'').trim();
      if(!code)return;
      if((em===u||(loc&&loc===u))&&code===p)hit=r;
    });
    if(!hit){document.getElementById('lerr').style.display='block';return;}
    cUser={u:u,name:hit.name,role:'End User',bu:hit.bu||'',bu2:hit.bu2||'',
           bus:hit.bus||euBUs(hit).join(', '),
           euid:hit.id,email:hit.email||'',canEdit:hit.can_edit!==false,
           canLabour:hit.can_labour===true};
    try{sessionStorage.setItem('mm',JSON.stringify(cUser));}catch(e){}
    logAudit('sign in','session','',hit.name+' (End User \u00b7 '+(hit.bu||'no BU')+')');
    launch();
  });
}

function logout(){
  try{sessionStorage.removeItem('mm');}catch(e){}
  cUser=null;
  document.getElementById('app').style.display='none';
  document.getElementById('login').style.display='flex';
  document.getElementById('lp').value='';
  document.getElementById('lerr').style.display='none';
}

function applyTabRights(){
  if(!cUser)return;
  var isHOD=buScoped();
  var show=function(id,on){var e=document.getElementById(id);if(e)e.style.display=on?'':'none';};
  show('finTab',!isHOD);
  show('jcostTab',!isHOD);
  show('lratesTab',!isHOD||canLabour());     /* whoever keeps the rates */
  show('euTab',cUser.role!=='End User');
}

function launch(){
  document.getElementById('login').style.display='none';
  document.getElementById('app').style.display='block';
  document.getElementById('hdate').textContent=new Date().toLocaleDateString('en-ZA',{weekday:'short',day:'2-digit',month:'short',year:'numeric'});
  document.getElementById('uname').textContent=cUser.name;
  document.getElementById('urole').textContent=cUser.role+(cUser.bu?' — '+cUser.bu:'')
    +(cUser.full===true?' · Full access':'');
  applyTabRights();
  /* Rights can depend on the end-user register, which is not here yet at
     sign-in, so they are applied again once it has loaded. Without that a
     right carried on someone's record never opened its tab. */
  loadAll().then(function(){applyTabRights();go('dash');});
}

document.getElementById('loginBtn').addEventListener('click',doLogin);
document.getElementById('logoutBtn').addEventListener('click',logout);
document.addEventListener('keydown',function(e){if(e.key==='Enter'&&document.getElementById('login').style.display!=='none')doLogin();});

document.getElementById('nav').addEventListener('click',function(e){
  var btn=e.target.closest('.nbtn');
  if(!btn)return;
  document.querySelectorAll('.nbtn').forEach(function(b){b.classList.remove('active');});
  btn.classList.add('active');
  go(btn.getAttribute('data-tab'));
});

var R=function(v){return 'R\u202f'+(Math.round(v||0)).toLocaleString('en-ZA');};
var td=function(){return new Date().toISOString().split('T')[0];};
var dd=function(d){return Math.round((new Date(d)-new Date(td()))/86400000);};
var fd=function(d){return d?String(d).split('-').reverse().join('/'):'—';};
var gv=function(id){var e=document.getElementById(id);return e?e.value:'';};
var fmtD=function(v){if(!v)return null;try{var d=new Date(v);if(isNaN(d.getTime()))return null;return d.toISOString().split('T')[0];}catch(e){return null;}};
var buO=function(s){return BUS.map(function(b){return '<option'+(b===s?' selected':'')+'>'+b+'</option>';}).join('');};
var buS=function(id,s){return '<select id="'+id+'">'+buO(s)+'</select>';};

function sla(due,status){
  if(!due||['Completed','Won','Lost','Moved'].indexOf(status)>=0)return '';
  var d=dd(due);
  if(d<0)return '<span class="sla-late">'+Math.abs(d)+'d late</span>';
  if(d===0)return '<span class="sla-warn">Today</span>';
  return '<span class="sla-ok">'+d+'d left</span>';
}
function lbadge(s){var m={Lead:'b-lead',Quoted:'b-quoted',Won:'b-won',Lost:'b-lost',Moved:'b-inv'};return '<span class="badge '+(m[s]||'b-lead')+'">'+s+'</span>';}
// Match job references tolerantly — trims spaces, ignores case
function normRef(r){return String(r||'').trim().toUpperCase().replace(/\s+/g,'');}
function sameRef(a,b){var x=normRef(a),y=normRef(b);return x!==''&&x===y;}

function obadge(s){var m={Open:'b-open','In progress':'b-prog',Completed:'b-done',Cancelled:'b-lost','On hold':'b-inv'};return '<span class="badge '+(m[s]||'b-open')+'">'+s+'</span>';}

var _tt;
function toast(msg,type){
  var t=document.getElementById('toast');
  t.textContent=msg;t.className='show t'+(type||'i');
  clearTimeout(_tt);_tt=setTimeout(function(){t.className='';},3000);
}
function sync(on,lbl,err){
  var d=document.getElementById('sdot'),l=document.getElementById('slbl');
  if(!d)return;
  d.className='sdot'+(on?' syncing':err?' err':'');
  l.textContent=lbl;
}
function openM(html,wide){
  closeM();
  var el=document.createElement('div');
  el.className='mov';el.id='mov';
  el.innerHTML='<div class="mbox"'+(wide?' style="max-width:'+(wide===true?1060:wide)+'px"':'')+'>'+html+'</div>';
  /* Only a press that BEGINS on the backdrop closes the window. Selecting
     text inside the box and dragging past its edge ends the drag on the
     backdrop, and the browser then reports the click against their common
     parent - which used to read as a click on the backdrop and shut it. */
  var downOnBack=false;
  el.addEventListener('pointerdown',function(e){downOnBack=(e.target===el);});
  el.addEventListener('click',function(e){
    var sel=window.getSelection&&window.getSelection();
    if(sel&&String(sel).length)return;          /* mid-selection, never close */
    if(downOnBack&&e.target===el)closeM();
    downOnBack=false;
  });
  document.body.appendChild(el);
}
function closeM(){var e=document.getElementById('mov');if(e)e.remove();}
function cfm(title,msg,cb,okLabel){
  var el=document.createElement('div');el.className='cov';el.id='cov';
  var lbl=okLabel||'Delete';
  var cls=okLabel?'btn-p':'btn-del';
  el.innerHTML='<div class="cbox"><h4>'+title+'</h4><p>'+msg+'</p><div class="cbtns"><button class="btn" id="cfmNo">Cancel</button><button class="btn '+cls+'" id="cfmYes">'+lbl+'</button></div></div>';
  document.body.appendChild(el);
  document.getElementById('cfmNo').addEventListener('click',function(){el.remove();});
  document.getElementById('cfmYes').addEventListener('click',function(){el.remove();cb();});
}

function xlx(data,cols,file,sheet){
  var ws=XLSX.utils.aoa_to_sheet([cols.map(function(c){return c.l;}),].concat(data.map(function(r){return cols.map(function(c){return r[c.k]!==undefined?r[c.k]:'';})})));
  ws['!cols']=cols.map(function(c){return {wch:c.w||14};});
  var wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,sheet);
  XLSX.writeFile(wb,file);toast('Excel exported','s');
}

document.addEventListener('click',function(e){
  var b=(e.target&&e.target.closest)?e.target.closest('[data-action="openJob"]'):null;
  if(b){e.stopPropagation();e.preventDefault();
    openJob(b.getAttribute('data-ref'),b.getAttribute('data-from')||'orders');}
},true);


/* ---------- top horizontal scrollbar, synced and sticky ---------- */
/* a two-row thead pins its second row under the first. The first row's
   height varies (supplier banners wrap), so it is measured, never assumed. */
function syncStickyHead(){
  try{
    Array.prototype.forEach.call(document.querySelectorAll('.tw table'),function(t){
      var th=t.tHead;
      if(!th||th.rows.length<2){t.style.removeProperty('--th1');return;}
      var h=Math.round(th.rows[0].getBoundingClientRect().height);
      if(h>0)t.style.setProperty('--th1',h+'px');
    });
  }catch(e){}
}
function queueStickyHead(){
  setTimeout(syncStickyHead,0);
  setTimeout(syncStickyHead,160);
  setTimeout(syncStickyHead,600);
}
function syncTopScroll(){
  Array.prototype.forEach.call(document.querySelectorAll('#body .tw'),function(tw){
    var prev=tw.previousElementSibling;
    var bar=(prev&&prev.classList&&prev.classList.contains('twtop'))?prev:null;
    var tbl=tw.querySelector('table');
    if(!tbl){if(bar)bar.remove();return;}
    if(tbl.scrollWidth<=tw.clientWidth+2){if(bar)bar.remove();return;}
    if(!bar){
      bar=document.createElement('div');
      bar.className='twtop';
      bar.title='Drag to scroll the table sideways';
      bar.innerHTML='<i><b></b></i>';
      tw.parentNode.insertBefore(bar,tw);
      var track=bar.firstChild,thumb=track.firstChild,dragging=false,grab=0;
      var maxScroll=function(){return tw.scrollWidth-tw.clientWidth;};
      var maxThumb=function(){return track.clientWidth-thumb.offsetWidth;};
      var setFromX=function(x){
        var r=track.getBoundingClientRect();
        var left=Math.max(0,Math.min(maxThumb(),x-r.left-grab));
        tw.scrollLeft=maxThumb()>0?(left/maxThumb())*maxScroll():0;
      };
      thumb.addEventListener('pointerdown',function(ev){
        dragging=true;grab=ev.clientX-thumb.getBoundingClientRect().left;
        bar.classList.add('drag');thumb.setPointerCapture(ev.pointerId);ev.preventDefault();});
      thumb.addEventListener('pointermove',function(ev){if(dragging)setFromX(ev.clientX);});
      thumb.addEventListener('pointerup',function(ev){
        dragging=false;bar.classList.remove('drag');
        try{thumb.releasePointerCapture(ev.pointerId);}catch(x){}});
      bar.addEventListener('pointerdown',function(ev){
        if(ev.target===thumb)return;
        grab=thumb.offsetWidth/2;setFromX(ev.clientX);});
      tw.addEventListener('scroll',function(){paintTopScroll(tw,bar);});
    }
    paintTopScroll(tw,bar);
  });
}
function paintTopScroll(tw,bar){
  var track=bar.firstChild,thumb=track.firstChild;
  var tw2=track.clientWidth,ratio=tw.clientWidth/tw.scrollWidth;
  var w=Math.max(34,Math.round(tw2*ratio));
  thumb.style.width=w+'px';
  var maxS=tw.scrollWidth-tw.clientWidth;
  thumb.style.left=(maxS>0?Math.round((tw.scrollLeft/maxS)*(tw2-w)):0)+'px';
}
var _sts;
function queueTopScroll(){clearTimeout(_sts);_sts=setTimeout(function(){syncTopScroll();syncStickyHead();},60);}
window.addEventListener('resize',queueTopScroll);
document.addEventListener('DOMContentLoaded',function(){
  var body=document.getElementById('body');
  if(body&&window.MutationObserver){
    new MutationObserver(queueTopScroll).observe(body,{childList:true,subtree:true});
  }
});

function go(tab){
  var renders={dash:rDash,leads:rLeads,orders:rOrders,buyer:rBuyer,fin:rFin,wi:rWI,jcosting:rJobCosting,lrates:rLRates,reports:rReports,planner:rPlanner,drawings:rDrawings,projects:rProjects,wip:rWIP,fleet:rFleet,catalogue:rCatalogue,suppliers:rSuppliers,endusers:rEndUsers,job:rJob};
  var body=document.getElementById('body');
  body.innerHTML=renders[tab]?renders[tab]():'';
  if(tab==='planner'&&plTab==='schedule')setTimeout(renderPlanner,0);
  if(tab==='leads')setTimeout(fLeads,0);
  if(tab==='orders')setTimeout(function(){
    fOrders();
    var sb=document.getElementById('sageImpBtn');
    if(sb)sb.addEventListener('click',oSageImport);
    var sv=document.getElementById('sageInvBtn');
    if(sv)sv.addEventListener('click',oSageInv);
  },0);
  if(tab==='wip')setTimeout(function(){wipBind();fWIP();},0);
  if(tab==='catalogue')setTimeout(function(){catBind();fCat();},0);
  if(tab==='dash')setTimeout(dashBind,0);
  if(tab==='suppliers')setTimeout(function(){supBind();fSup();},0);
  if(tab==='endusers')setTimeout(function(){euBind();fEU();fLog();},0);
  if(tab==='fleet')setTimeout(fleetBind,0);
  if(tab==='planner')setTimeout(plannerTabBind,0);
  if(tab==='job')setTimeout(jobBind,0);
  queueTopScroll();queueStickyHead();setTimeout(syncTopScroll,260);setTimeout(syncTopScroll,700);
}

function getJobCostPct(ref,quoteVal){
  var ord=null;for(var i=0;i<orders.length;i++){if(sameRef(orders[i].ref,ref)){ord=orders[i];break;}}
  // If order value is 0 or missing, percentages are meaningless
  if(!quoteVal||quoteVal<=0)return {matPct:-1,labPct:-1,matSpent:0,labCost:0,matBudget:0,labBudget:0};
  var matBudget=ord&&+ord.mat_budget>0?+ord.mat_budget:0;
  var labBudget=ord&&+ord.lab_budget>0?+ord.lab_budget:0;
  // Materials from buyer sheet
  var matSpent=spos.filter(function(p){return sameRef(p.job_ref,ref);}).reduce(function(s,p){return s+(+p.amount||0);},0);
  // Labour from WIs
  var jobWIs=wis.filter(function(w){return sameRef(w.job_ref,ref);});
  var labCost=0;
  jobWIs.forEach(function(w){
    var labData=jrows(w&&w.labour_data);
    labData.forEach(function(e){
      if(!e.emp)return;
      var hrs=(+e.mon||0)+(+e.tue||0)+(+e.wed||0)+(+e.thu||0)+(+e.fri||0)+(+e.sat||0);
      var rate=0;for(var i=0;i<lrates.length;i++){if(lrates[i].emp_name===e.emp){rate=+lrates[i].rate||0;break;}}
      labCost+=hrs*rate;
    });
  });
  var matPct=matBudget>0?Math.round(matSpent/matBudget*100):-1;
  var labPct=labBudget>0?Math.round(labCost/labBudget*100):-1;
  return {matPct:matPct,labPct:labPct,matSpent:matSpent,labCost:Math.round(labCost),matBudget:matBudget,labBudget:labBudget};
}

/* ══════════════════ DASHBOARD ══════════════════ */
var dashPeriod='12m', dashBU='', dashView=null;
function dashViewMode(){
  if(dashView)return dashView;
  /* a project manager lands on delivery, everyone else on the money */
  return (cUser&&(cUser.role==='Project Manager'||cUser.role==='Operations'))?'delivery':'money';
}
var MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function dashMonths(n){
  var out=[],now=new Date();
  for(var i=n-1;i>=0;i--){
    var x=new Date(now.getFullYear(),now.getMonth()-i,1);
    out.push({y:x.getFullYear(),m:x.getMonth(),label:MON[x.getMonth()],
      key:x.getFullYear()+'-'+('0'+(x.getMonth()+1)).slice(-2)});
  }
  return out;
}
function dashSpan(){
  if(dashPeriod==='m')return 1;
  if(dashPeriod==='q')return 3;
  if(dashPeriod==='ytd')return new Date().getMonth()+1;
  return 12;
}
function mKey(d){return d?String(d).slice(0,7):'';}
function dashBUok(x){return !dashBU||x===dashBU;}
/* every figure honours the BU filter and, where it is a HOD or end user, their own scope */
function dashOrders(){
  /* money reporting stays on the selling BU; the delivery view follows the holder */
  var byHolder=(dashViewMode()==='delivery');
  return orders.filter(function(o){
    var b=byHolder?jobHeldBy(o):o.bu;
    if(!dashBUok(b))return false;
    if(buScoped()&&cUser&&!inMyBUs(b))return false;
    return true;
  });
}
function dashLive(){return dashOrders().filter(wipIsLive);}
function dashLeads(){
  return leads.filter(function(l){
    if(!dashBUok(l.bu))return false;
    if(buScoped()&&cUser&&!inMyBUs(l.bu))return false;
    return true;
  });
}
function dashInvs(){
  return invs.filter(function(i){
    if(!dashBUok(i.bu))return false;
    if(buScoped()&&cUser&&!inMyBUs(i.bu))return false;
    return true;
  });
}
function pctOfD(a,b){return b>0?Math.round(a/b*100):0;}
function dRound(n){return Math.round(n*10)/10;}
/* R 3.18m / R 412k / R 980 — short form for a tile */
function Rs(v){
  v=+v||0;
  if(Math.abs(v)>=1e6)return 'R '+(v/1e6).toFixed(2)+'m';
  if(Math.abs(v)>=1e3)return 'R '+Math.round(v/1e3)+'k';
  return 'R '+Math.round(v);
}
function sparkline(vals,colour,h){
  h=h||26;
  if(!vals.length)return '';
  var mx=Math.max.apply(null,vals),mn=Math.min.apply(null,vals);
  if(mx===mn){mx=mn+1;}
  var w=160,step=vals.length>1?w/(vals.length-1):w;
  var pts=vals.map(function(v,i){
    return Math.round(i*step)+','+dRound(h-3-((v-mn)/(mx-mn))*(h-7));
  });
  var last=pts[pts.length-1].split(',');
  return '<svg viewBox="0 0 '+w+' '+h+'" style="width:100%;height:'+h+'px;margin-top:8px;display:block" aria-hidden="true">'
   +'<polyline points="'+pts.join(' ')+'" fill="none" stroke="'+colour+'" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>'
   +'<circle cx="'+last[0]+'" cy="'+last[1]+'" r="2.6" fill="'+colour+'"/></svg>';
}
function dTile(o){
  return '<div style="background:#fff;border:1px solid var(--border);border-top:3px solid '+o.c+';border-radius:9px;padding:14px 15px 12px">'
   +'<div style="font-size:9.5px;font-weight:700;color:#6B7682;text-transform:uppercase;letter-spacing:.09em">'+o.l+'</div>'
   +'<div class="dnum" style="font-size:25px;font-weight:700;color:'+(o.vc||'var(--navy)')+';letter-spacing:-.7px;margin-top:5px;line-height:1.1">'+o.v+'</div>'
   +'<div style="display:flex;align-items:center;gap:6px;margin-top:6px;flex-wrap:wrap">'+(o.sub||'')+'</div>'
   +(o.extra||'')+(o.spark||'')+'</div>';
}
function dDelta(n,unit,goodUp){
  if(n===null||n===undefined||isNaN(n))return '';
  var up=n>0, good=goodUp?up:!up;
  if(Math.abs(n)<0.05)return '<span style="font-size:10.5px;font-weight:700;color:#6B7682">no change</span>';
  return '<span style="font-size:10.5px;font-weight:700;color:'+(good?'#2F7A4F':'#C0392B')+'">'
   +(up?'&#9650; ':'&#9660; ')+Math.abs(dRound(n))+unit+'</span>';
}
function dMuted(t){return '<span style="font-size:10.5px;color:#6B7682">'+t+'</span>';}
function dCard(title,sub,body,right){
  return '<div style="background:#fff;border:1px solid var(--border);border-radius:9px">'
   +'<div style="display:flex;align-items:flex-start;gap:14px;flex-wrap:wrap;padding:15px 18px 11px;border-bottom:1px solid #EDF1F5">'
   +'<div style="flex:1 1 200px;min-width:0"><div style="font-size:13.5px;font-weight:600;color:var(--navy)">'+title+'</div>'
   +'<div style="font-size:11px;color:#6B7682;margin-top:2px">'+sub+'</div></div>'
   +(right||'')+'</div>'+body+'</div>';
}
function dLeg(c,t,line){
  return '<span style="display:flex;align-items:center;gap:5px;font-size:10.5px;color:#58595B">'
   +'<i style="'+(line?'width:14px;height:2.5px':'width:10px;height:10px;border-radius:2px')+';background:'+c+';display:block;border-radius:2px"></i>'+t+'</span>';
}
function dNote(t,tone){
  var c={warn:['#FFFBEB','#FBE3A2','#7A5A12'],bad:['#FFF5F5','#FBD5D5','#8C2B22'],
         info:['#F0F7FC','#C6E2F3','#1A4C6E'],good:['#F0FFF4','#C3E6CE','#1F5B38']}[tone||'info'];
  return '<div style="background:'+c[0]+';border:1px solid '+c[1]+';border-radius:7px;padding:10px 12px">'
   +'<div style="font-size:11px;color:'+c[2]+';line-height:1.55">'+t+'</div></div>';
}
function dFoot(t){
  return '<div style="font-size:11px;color:#58595B;padding:11px 18px 14px;line-height:1.55;border-top:1px solid #EDF1F5">'+t+'</div>';
}

/* ══════════════════ DELIVERY RISK ══════════════════
   The platform already knows when material lands (supplier ETA on the
   procurement ledger) and when the job is promised (planned date on the
   WIP). Nothing compared them. This does. */
function wdSub(dateStr,n){
  if(!dateStr)return null;
  var x=new Date(dateStr),left=Math.ceil(n);
  while(left>0){x.setDate(x.getDate()-1);if(x.getDay()!==0)left--;}
  return x.toISOString().slice(0,10);
}
function wdBetween(a,b){
  if(!a||!b)return null;
  var s=new Date(a),e=new Date(b),sign=1;
  if(s>e){var t=s;s=e;e=t;sign=-1;}
  var n=0,x=new Date(s.getTime());
  while(x<e){x.setDate(x.getDate()+1);if(x.getDay()!==0)n++;}
  return n*sign;
}
function plannerFor(ref){
  for(var i=0;i<planr.length;i++){if(sameRef(planr[i].job_ref,ref))return planr[i];}
  return null;
}
/* the stages that cannot start until material is on site */
function shopStages(it){
  var st=getStages(it),idx=-1;
  st.forEach(function(s,i){if(idx<0&&/procure|buy|material|order/i.test(s.name||''))idx=i;});
  if(idx<0)st.forEach(function(s,i){if(idx<0&&/draught|drawing|design/i.test(s.name||''))idx=i;});
  return st.slice(idx+1);
}
function shopDaysLeft(it){
  var st=shopStages(it);
  if(!st.length)return null;
  var d=0;
  st.forEach(function(s){
    var dur=+s.dur||0,pct=Math.max(0,Math.min(100,+s.pct||0));
    d+=dur*(1-pct/100);
  });
  return Math.ceil(d*10)/10;
}
/* when the last outstanding line is due to land */
function materialReady(ref){
  var L=jobLines(ref);
  if(!L.length)return {state:'none'};
  var out=L.filter(function(l){return !l.actual_delivery;});
  if(!out.length)return {state:'in',date:null};
  var withEta=out.filter(function(l){return l.eta;});
  if(!withEta.length)return {state:'blind',n:out.length};
  var worst=withEta.slice().sort(function(a,b){return a.eta<b.eta?1:-1;})[0];
  return {state:'due',date:worst.eta,n:out.length,line:worst,
          late:out.filter(function(l){return l.eta&&l.eta<td();}).length};
}
/* can this job still make its date? */
function deliveryRisk(o){
  var r={ref:o.ref,o:o,level:'unknown',why:'',slack:null,shop:null,need:null,mat:null};
  if(o.actual_delivery){r.level='done';r.why='Delivered '+fd(o.actual_delivery);return r;}
  var it=plannerFor(o.ref);
  r.plan=it;
  r.shop=it?shopDaysLeft(it):null;
  r.mat=materialReady(o.ref);
  if(!o.planned_date){r.level='noplan';r.why='No planned delivery date';return r;}
  if(r.mat.state==='none'){r.level='nolines';r.why='Nothing on the procurement ledger';return r;}
  if(r.shop===null){r.level='nostages';r.why='Not on the planner, so shop time is unknown';return r;}
  r.need=wdSub(o.planned_date,r.shop);
  if(r.mat.state==='blind'){r.level='blind';r.why=r.mat.n+' line'+(r.mat.n===1?'':'s')+' outstanding with no ETA';return r;}
  if(r.mat.state==='in'){
    r.slack=wdBetween(td(),r.need);
    r.level=r.slack<0?'late':'ok';
    r.why=r.slack<0?'Material is in but the shop is '+Math.abs(r.slack)+' days behind'
                   :'Material in &middot; '+r.slack+' days of slack';
    return r;
  }
  r.slack=wdBetween(r.mat.date,r.need);
  if(r.slack<0){r.level='cannot';r.why='Material lands '+Math.abs(r.slack)+' working days too late';}
  else if(r.slack<=2){r.level='tight';r.why='Only '+r.slack+' day'+(r.slack===1?'':'s')+' of slack';}
  else {r.level='ok';r.why=r.slack+' days of slack';}
  return r;
}
var RISK_ORDER={cannot:0,tight:1,blind:2,late:3,noplan:4,nolines:5,nostages:6,ok:7,done:8,unknown:9};
var RISK_LBL={cannot:'Cannot make it',tight:'No slack',blind:'No ETA',late:'Shop behind',
  noplan:'No date set',nolines:'Nothing ordered',nostages:'Not planned',ok:'On track',done:'Delivered',unknown:'—'};
var RISK_COL={cannot:'#C0392B',tight:'#D4663A',blind:'#C8891A',late:'#C0392B',
  noplan:'#8A6D3B',nolines:'#8A6D3B',nostages:'#8A6D3B',ok:'#2F7A4F',done:'#6B7682',unknown:'#6B7682'};
function riskPill(lv){
  return '<span style="font-size:9.5px;font-weight:700;padding:3px 8px;border-radius:4px;white-space:nowrap;'
   +'background:'+RISK_COL[lv]+'18;color:'+RISK_COL[lv]+'">'+RISK_LBL[lv]+'</span>';
}
/* stages that should have started and have not */
function lateStages(){
  var out=[],today=td();
  planr.forEach(function(it){
    var o=findOrder(it.job_ref);
    if(o&&!wipIsLive(o))return;
    if(!dashBUok(o?o.bu:''))return;
    getStages(it).forEach(function(s,i){
      if(!s.start||(+s.pct||0)>0)return;
      if(s.start>=today)return;
      out.push({job:it.job_ref,o:o,stage:s.name||('Stage '+(i+1)),who:s.who||it.assigned_to||'',
        start:s.start,finish:s.finish,dur:+s.dur||0,
        days:Math.abs(wdBetween(s.start,today)||0)});
    });
  });
  return out.sort(function(a,b){return b.days-a.days;});
}
/* who is carrying what over the next two weeks */
function loadByPerson(){
  var m={},today=td(),horizon=new Date();horizon.setDate(horizon.getDate()+14);
  var hz=horizon.toISOString().slice(0,10);
  planr.forEach(function(it){
    var o=findOrder(it.job_ref);
    if(o&&!wipIsLive(o))return;
    if(!dashBUok(o?o.bu:''))return;
    getStages(it).forEach(function(s){
      if((+s.pct||0)>=100)return;
      if(!s.start||s.start>hz)return;
      var who=s.who||it.assigned_to||'Unassigned';
      if(!m[who])m[who]={who:who,days:0,stages:0,jobs:{},late:0};
      m[who].days+=(+s.dur||0)*(1-Math.max(0,Math.min(100,+s.pct||0))/100);
      m[who].stages++;
      m[who].jobs[it.job_ref]=1;
      if(s.start<today&&(+s.pct||0)===0)m[who].late++;
    });
  });
  return Object.keys(m).map(function(k){
    m[k].nJobs=Object.keys(m[k].jobs).length;
    m[k].days=Math.round(m[k].days*10)/10;
    return m[k];
  }).sort(function(a,b){return b.days-a.days;});
}

function rDeliveryView(){
  var L=dashLive(),today=td();
  var R2=L.map(deliveryRisk).sort(function(a,b){
    var d=RISK_ORDER[a.level]-RISK_ORDER[b.level];
    if(d)return d;
    if(a.slack!==null&&b.slack!==null)return a.slack-b.slack;
    return (+b.o.order_val||0)-(+a.o.order_val||0);});
  var cnt=function(lv){return R2.filter(function(r){return r.level===lv;}).length;};
  var valOf=function(lv){return R2.filter(function(r){return r.level===lv;})
    .reduce(function(a,r){return a+(+r.o.order_val||0);},0);};
  var cannot=R2.filter(function(r){return r.level==='cannot';});
  var daysShort=cannot.reduce(function(a,r){return a+Math.abs(r.slack||0);},0);
  var unknown=R2.filter(function(r){return ['noplan','nolines','nostages','blind'].indexOf(r.level)>=0;});
  var LS=lateStages(), LP=loadByPerson();
  var allLines=[];L.forEach(function(o){allLines=allLines.concat(jobLines(o.ref));});
  var lateLines=allLines.filter(function(l){return !l.actual_delivery&&l.eta&&l.eta<today;});

  /* ---- KPI strip ---- */
  var kp='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(186px,1fr));gap:13px;margin-bottom:18px">'
   +dTile({l:'Cannot make the date',c:'#C0392B',v:cannot.length,vc:cannot.length?'#C0392B':'var(--navy)',
      sub:(cannot.length?'<span style="font-size:10.5px;font-weight:700;color:#C0392B">'+R(valOf('cannot'))+'</span>'
            +dMuted(daysShort+' days short in total')
          :dMuted('every planned job can still land'))})
   +dTile({l:'No slack left',c:'#D4663A',v:cnt('tight'),
      sub:dMuted('two days or less in hand')})
   +dTile({l:'Shop behind',c:'#C0392B',v:cnt('late'),
      sub:dMuted('material in, work not keeping up')})
   +dTile({l:'Stages overdue to start',c:'#C8891A',v:LS.length,
      sub:(LS.length?dMuted('worst is '+LS[0].days+' days late'):dMuted('nothing has slipped its start'))})
   +dTile({l:'Supplier lines past ETA',c:'#C8891A',v:lateLines.length,
      sub:dMuted(lateLines.length
        ?(function(){var n=Object.keys(lateLines.reduce(function(m,l){m[normRef(l.job_ref)]=1;return m;},{})).length;
           return 'across '+n+' job'+(n===1?'':'s');})()
        :'all suppliers on time')})
   +dTile({l:'Cannot be assessed',c:'#8A6D3B',v:unknown.length,
      sub:dMuted('missing a date, a plan or an ETA')})
   +'</div>';

  /* ---- the risk table ---- */
  var rows=R2.map(function(r){
    var o=r.o,blk='';
    if(r.mat&&r.mat.state==='due'&&r.mat.line){
      var l=r.mat.line;
      blk=esc(l.supplier||'no supplier')+(l.po_no?' &middot; PO '+esc(l.po_no):' &middot; no PO')
        +'<span style="display:block;font-size:10px;color:var(--muted)">'+esc((l.descr||l.mm_code||'').slice(0,42))
        +(r.mat.n>1?' +'+(r.mat.n-1)+' more line'+(r.mat.n===2?'':'s'):'')+'</span>';
    }else if(r.mat&&r.mat.state==='blind')blk='<span style="color:#8A6D3B">'+r.mat.n+' line'+(r.mat.n===1?'':'s')+' with no ETA</span>';
    else if(r.mat&&r.mat.state==='in')blk='<span style="color:#2F7A4F">all material received</span>';
    else blk='<span style="color:#cbd5e0">&mdash;</span>';
    return '<tr style="border-top:1px solid #EDF1F5'+(r.level==='cannot'?';background:#FFF8F8':'')+'">'
     +'<td style="padding:10px 18px"><button class="btn-g" style="font-family:ui-monospace,Menlo,monospace;font-size:11.5px;font-weight:600;color:var(--navy);padding:2px 4px" data-ref="'+esc(o.ref||'')+'" data-action="openJob">'+esc(o.ref||'')+'</button></td>'
     +'<td style="padding:10px 12px;font-size:11.5px;color:#232323">'+esc((o.client||'').slice(0,30))+'</td>'
     +'<td style="padding:10px 12px"><span style="font-size:10px;font-weight:600;background:#EEF3F8;color:var(--navy);padding:3px 8px;border-radius:4px">'+esc(o.bu||'')+'</span></td>'
     +'<td class="dnum" style="padding:10px 12px;text-align:right;font-size:11.5px;font-weight:600">'+((+o.order_val)?R(+o.order_val):'&mdash;')+'</td>'
     +'<td class="mono" style="padding:10px 12px;font-size:11px">'+(o.planned_date?fd(o.planned_date):'<span style="color:#C0392B;font-weight:600">not set</span>')+'</td>'
     +'<td class="mono" style="padding:10px 12px;font-size:11px">'+(r.mat&&r.mat.date?fd(r.mat.date):(r.mat&&r.mat.state==='in'?'<span style="color:#2F7A4F">in</span>':'<span style="color:#cbd5e0">&mdash;</span>'))+'</td>'
     +'<td class="dnum" style="padding:10px 12px;text-align:center;font-size:11px">'+(r.shop===null?'<span style="color:#cbd5e0">&mdash;</span>':r.shop+'d')+'</td>'
     +'<td class="mono" style="padding:10px 12px;font-size:11px">'+(r.need?fd(r.need):'<span style="color:#cbd5e0">&mdash;</span>')+'</td>'
     +'<td class="dnum" style="padding:10px 12px;text-align:center;font-size:11.5px;font-weight:700;color:'
       +(r.slack===null?'#cbd5e0':r.slack<0?'#C0392B':r.slack<=2?'#D4663A':'#2F7A4F')+'">'
       +(r.slack===null?'&mdash;':(r.slack>0?'+':'')+r.slack+'d')+'</td>'
     +'<td style="padding:10px 12px">'+riskPill(r.level)+'</td>'
     +'<td style="padding:10px 18px;font-size:11px;color:#4a5568">'+blk+'</td></tr>';}).join('');
  var riskTbl='<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;min-width:1120px">'
   +'<thead><tr style="background:#F7F9FB">'
   +[['Job','left'],['Client','left'],['BU','left'],['Value','right'],['Promised','left'],
     ['Material ready','left'],['Shop left','center'],['Must start','left'],['Slack','center'],
     ['Status','left'],['What is holding it','left']].map(function(h,i){
      return '<th style="text-align:'+h[1]+';font-size:9.5px;font-weight:700;color:#6B7682;text-transform:uppercase;'
       +'letter-spacing:.08em;padding:9px '+(i===0||i===10?'18px':'12px')+'">'+h[0]+'</th>';}).join('')
   +'</tr></thead><tbody>'+(rows||'<tr><td colspan="11" class="empty">No live jobs in this scope</td></tr>')+'</tbody></table></div>'
   +'<div style="font-size:11px;color:#58595B;padding:12px 18px;background:#FAFBFC;border-top:1px solid #EDF1F5;line-height:1.6">'
   +'<b>Must start</b> is the promised date less the shop days still outstanding on the planner, counted Monday to Saturday. '
   +'<b>Slack</b> is the working days between material landing and that date. Negative means the job cannot make its '
   +'promise as things stand &mdash; either the date moves, the material is expedited, or the work is resequenced.'
   +(unknown.length?' <b>'+unknown.length+' job'+(unknown.length===1?'':'s')+' cannot be assessed</b> until a planned date, a planner entry and supplier ETAs are in place.':'')
   +'</div>';

  /* ---- blocking suppliers ---- */
  var bySup={};
  L.forEach(function(o){
    jobLines(o.ref).forEach(function(l){
      if(l.actual_delivery)return;
      var k=l.supplier||'(no supplier)';
      if(!bySup[k])bySup[k]={n:k,lines:0,jobs:{},late:0,worst:0,val:0,noEta:0};
      var b=bySup[k];b.lines++;b.jobs[normRef(l.job_ref)]=1;b.val+=lineTotal(l);
      if(!l.eta)b.noEta++;
      else if(l.eta<today){b.late++;var d=Math.abs(dd(l.eta));if(d>b.worst)b.worst=d;}
    });});
  var supArr=Object.keys(bySup).map(function(k){var b=bySup[k];b.nJobs=Object.keys(b.jobs).length;return b;})
    .sort(function(a,b){return (b.late-a.late)||(b.worst-a.worst)||(b.val-a.val);});
  var supBody='<div class="tw" style="max-height:320px"><table><thead><tr>'
   +'<th>Supplier</th><th class="ctr">Lines out</th><th class="ctr">Jobs</th><th class="ctr">Past ETA</th>'
   +'<th class="ctr">Worst slip</th><th class="ctr">No ETA</th><th class="num">Value</th></tr></thead><tbody>'
   +(supArr.length?supArr.map(function(b){
      return '<tr><td style="font-weight:500">'+esc(b.n)+'</td>'
       +'<td class="ctr">'+b.lines+'</td><td class="ctr">'+b.nJobs+'</td>'
       +'<td class="ctr">'+(b.late?'<b style="color:#C0392B">'+b.late+'</b>':'<span style="color:#cbd5e0">&mdash;</span>')+'</td>'
       +'<td class="ctr">'+(b.worst?'<b style="color:#C0392B">'+b.worst+'d</b>':'<span style="color:#cbd5e0">&mdash;</span>')+'</td>'
       +'<td class="ctr">'+(b.noEta?'<b style="color:#C8891A">'+b.noEta+'</b>':'<span style="color:#cbd5e0">&mdash;</span>')+'</td>'
       +'<td class="num mono">'+R(b.val)+'</td></tr>';}).join('')
     :'<tr><td colspan="7" class="empty">Nothing outstanding with suppliers</td></tr>')
   +'</tbody></table></div>';

  /* ---- stages overdue to start ---- */
  var lsBody='<div class="tw" style="max-height:320px"><table><thead><tr>'
   +'<th>Job</th><th>Stage</th><th>Who</th><th>Should have started</th><th class="ctr">Days late</th><th class="ctr">Duration</th></tr></thead><tbody>'
   +(LS.length?LS.slice(0,40).map(function(x){
      return '<tr><td class="mono"><button class="btn-g" style="font-family:monospace;font-size:11px;font-weight:600;color:var(--navy);padding:2px 4px" data-ref="'+esc(x.job)+'" data-action="openJob">'+esc(x.job)+'</button></td>'
       +'<td style="font-weight:500">'+esc(x.stage)+'</td>'
       +'<td style="font-size:11px;color:'+(x.who?'#232323':'#C0392B')+'">'+esc(x.who||'Unassigned')+'</td>'
       +'<td class="mono" style="font-size:11px">'+fd(x.start)+'</td>'
       +'<td class="ctr"><b style="color:'+(x.days>7?'#C0392B':'#C8891A')+'">'+x.days+'d</b></td>'
       +'<td class="ctr mono" style="font-size:11px">'+x.dur+'d</td></tr>';}).join('')
     :'<tr><td colspan="6" class="empty">Every planned stage has started on time</td></tr>')
   +'</tbody></table></div>';

  /* ---- load by person ---- */
  var maxLoad=LP.length?Math.max.apply(null,LP.map(function(x){return x.days;})):1;
  var loadBody='<div style="padding:15px 18px 16px">'
   +(LP.length?LP.map(function(x){
      return '<div style="display:flex;align-items:center;gap:11px;margin-bottom:11px">'
       +'<span style="flex:0 0 118px;font-size:11px;font-weight:500;color:'+(x.who==='Unassigned'?'#C0392B':'#232323')+'">'+esc(x.who)+'</span>'
       +'<div style="flex:1;min-width:40px;height:19px;background:#F4F6F8;border-radius:3px;overflow:hidden">'
       +'<div style="width:'+Math.max(3,pctOfD(x.days,maxLoad))+'%;height:19px;background:'+(x.days>12?'#C0392B':x.days>8?'#C8891A':'#2E74B5')+';border-radius:3px"></div></div>'
       +'<span class="dnum" style="flex:0 0 52px;text-align:right;font-size:11px;font-weight:700">'+x.days+'d</span>'
       +'<span style="flex:0 0 96px;font-size:10px;color:var(--muted)">'+x.nJobs+' job'+(x.nJobs===1?'':'s')
       +(x.late?' &middot; <b style="color:#C0392B">'+x.late+' late</b>':'')+'</span></div>';}).join('')
     +'<div style="font-size:10.5px;color:var(--muted);margin-top:8px;line-height:1.5">Working days of incomplete stages starting within the next fortnight. Ten days is a full two-week load.</div>'
     :'<div class="empty">Nobody is assigned to a planner stage</div>')
   +'</div>';

  /* ---- the narrative ---- */
  var nar;
  if(cannot.length)
    nar='<b>'+cannot.length+' job'+(cannot.length===1?'':'s')+' worth '+R(valOf('cannot'))+' cannot make the promised date</b> '
      +'as things stand, by '+daysShort+' working days in total. Each one needs a decision this morning: move the date, '
      +'expedite the material, or resequence the shop.';
  else if(cnt('tight'))
    nar='Nothing is beyond saving, but <b>'+cnt('tight')+' job'+(cnt('tight')===1?' has':'s have')+' two days or less of slack</b>. '
      +'One supplier slip and they go red.';
  else if(unknown.length===R2.length&&R2.length)
    nar='<b>Nothing can be assessed yet.</b> Delivery risk needs three things per job: a planned delivery date on the WIP, '
      +'a planner entry with stage durations, and supplier ETAs on the procurement ledger. Fill those in and this page does the rest.';
  else
    nar='Every job that can be assessed is on track to make its promised date.';
  if(unknown.length&&unknown.length<R2.length)
    nar+=' <b>'+unknown.length+' of '+R2.length+'</b> still cannot be assessed &mdash; '
      +[['noplan','with no planned date'],['nostages','not on the planner'],
      ['nolines','with nothing ordered'],['blind','with no supplier ETA']]
        .filter(function(p){return cnt(p[0]);}).map(function(p){return cnt(p[0])+' '+p[1];}).join(', ')+'.';

  return kp
   +'<div style="background:#fff;border:1px solid var(--border);border-left:4px solid '+(cannot.length?'#C0392B':'#29ABE2')+';border-radius:9px;padding:14px 18px;margin-bottom:18px">'
   +'<div style="font-size:12.5px;line-height:1.65;color:#2d3340">'+nar+'</div></div>'
   +dCard('Delivery risk &mdash; can each job still make its date?',
      'Material ready against the latest the shop can start, worst first',riskTbl)
   +'<div style="height:13px"></div>'
   +'<div style="display:flex;flex-wrap:wrap;gap:13px;margin-bottom:13px">'
   +'<div style="flex:1 1 420px;min-width:0">'+dCard('What suppliers are holding up','Outstanding lines on live jobs',supBody)+'</div>'
   +'<div style="flex:1 1 320px;min-width:0">'+dCard('Load over the next fortnight','Working days of incomplete stages per person',loadBody)+'</div>'
   +'</div>'
   +dCard('Stages overdue to start','On the planner, past their start date with no progress recorded',lsBody);
}

/* ══ BREAK-EVEN ON THE DASHBOARD ══════════════════════════════════════════
   The Break-even Analysis report already holds the month's revenue, variable
   and fixed cost per unit. These read the same records so the dashboard and
   the report can never disagree, and draw the one picture the report does
   not: how far through the month the business paid for itself. */
function dashBepOK(){
  /* the same gate the report uses — the money view is wider than this */
  return !!(cUser&&(cUser.role==='CEO'||cUser.role==='Finance'||cUser.full===true));
}
function dashBepFig(y,m,bu){
  var rec=bepRec(y,m,bu);
  var rev=(rec&&+rec.rev_override>=0)?+rec.rev_override:bepFinanceRev(y,m,bu);
  var vc=rec?+rec.variable_cost||0:0;
  var fc=rec?+rec.fixed_cost||0:0;
  var cmPct=rev>0?(rev-vc)/rev:0;                 /* contribution margin */
  var bep=cmPct>0?fc/cmPct:null;                  /* revenue needed to cover fixed cost */
  var profit=rev-vc-fc;
  return {bu:bu,rev:rev,vc:vc,fc:fc,cmPct:cmPct,bep:bep,profit:profit,
          over:(bep!==null&&rev>=bep),
          pct:(bep!==null&&bep>0)?rev/bep:null,have:!!rec||rev>0};
}
function dashBepBody(){
  var n=new Date(),y=n.getFullYear(),m=n.getMonth();
  var F=dashBepFig(y,m,'Total Company');
  var MN=['January','February','March','April','May','June','July','August',
          'September','October','November','December'];
  if(!F.have||F.fc<=0)
    return '<div style="padding:26px 18px;text-align:center;color:#8A94A0;font-size:12px;line-height:1.7">'
     +'No fixed or variable cost is captured for '+MN[m]+' yet, so there is nothing to break even '
     +'against.<br><span style="font-size:11px">Reports \u2192 Break-even Analysis is where the '
     +'month\u2019s costs go in.</span></div>';

  var dim=new Date(y,m+1,0).getDate();
  var dayNow=(n.getFullYear()===y&&n.getMonth()===m)?n.getDate():dim;
  var bepDay=(F.bep!==null&&F.rev>0)?Math.ceil(F.bep/(F.rev/dayNow)):null;
  /* the bar runs to whichever is larger, revenue or break-even */
  var top=Math.max(F.rev,F.bep||0)||1;
  var wRev=Math.round(F.rev/top*100), wBep=Math.round((F.bep||0)/top*100);

  var h='<div style="padding:4px 0 2px">'
   /* the three numbers */
   +'<div style="display:flex;gap:9px;flex-wrap:wrap;margin-bottom:15px">'
   +[['Invoiced',R(F.rev),MN[m]+' to date','#1F4D78'],
     ['Break-even',F.bep===null?'\u2014':R(F.bep),
       F.cmPct>0?Math.round(F.cmPct*100)+'% contribution':'no margin yet','#2E74B5'],
     [F.profit>=0?'Profit':'Loss',R(Math.abs(F.profit)),
       F.over?'past break-even':'still short',F.profit>=0?'#2F7A4F':'#C0392B']]
     .map(function(t){return '<div style="flex:1 1 118px;background:#F7F9FC;border:1px solid #EDF1F5;'
       +'border-radius:9px;padding:10px 12px"><div style="font-size:9.5px;font-weight:700;color:#6B7682;'
       +'text-transform:uppercase;letter-spacing:.06em">'+t[0]+'</div>'
       +'<div class="dnum" style="font-size:19px;font-weight:700;color:'+t[3]+'">'+t[1]+'</div>'
       +'<div style="font-size:10px;color:#8A94A0">'+t[2]+'</div></div>';}).join('')
   +'</div>'

   /* the bar: invoiced against the line it has to clear */
   +'<div style="margin-bottom:6px;font-size:10px;font-weight:700;color:#6B7682;'
   +'text-transform:uppercase;letter-spacing:.06em">Invoiced against the line</div>'
   +'<div style="position:relative;background:#EEF2F6;border-radius:7px;height:30px;'
   +'margin-bottom:9px;overflow:hidden">'
   +'<div style="position:absolute;inset:0 auto 0 0;width:'+wRev+'%;'
   +'background:linear-gradient(90deg,'+(F.over?'#2F7A4F,#3E9B66':'#C0392B,#D4654F')+');'
   +'border-radius:7px"></div>'
   +(F.bep!==null?'<div style="position:absolute;top:-2px;bottom:-2px;left:'+wBep+'%;width:2px;'
     +'background:#1F4D78"></div>'
     +'<div style="position:absolute;top:50%;transform:translateY(-50%);left:calc('+wBep+'% + 6px);'
     +'font-size:10px;font-weight:700;color:#1F4D78;white-space:nowrap">break-even</div>':'')
   +'</div>'
   +'<div style="display:flex;justify-content:space-between;font-size:10.5px;color:#8A94A0;'
   +'margin-bottom:15px"><span>R0</span><span class="dnum">'+R(top)+'</span></div>'

   /* the month as a line: cumulative invoicing against the fixed-cost line */
   +dashBepSpark(y,m,F)

   +'<div style="margin-top:13px;padding:10px 12px;background:'
   +(F.over?'#F0F7F2':'#FDF2F0')+';border-left:3px solid '+(F.over?'#2F7A4F':'#C0392B')
   +';border-radius:0 7px 7px 0;font-size:11.5px;line-height:1.7;color:#4A5560">'
   +(F.over
     ?'The month is paid for. Every rand invoiced from here contributes '
      +Math.round(F.cmPct*100)+' cents of profit.'
     :(F.bep===null
       ?'There is no contribution margin on this month\u2019s invoicing, so a break-even point '
        +'cannot be worked out.'
       :'Another '+R(F.bep-F.rev)+' has to be invoiced before the month pays for itself'
        +(bepDay&&bepDay<=dim?' \u2014 at the current run rate that lands around day '+bepDay
          +' of '+dim:'')+'.'))
   +'</div></div>';
  return h;
}
/* cumulative invoicing through the month, drawn against the break-even line */
function dashBepSpark(y,m,F){
  var dim=new Date(y,m+1,0).getDate();
  var n=new Date();
  var last=(n.getFullYear()===y&&n.getMonth()===m)?n.getDate():dim;
  var cum=[],run=0;
  for(var d=1;d<=dim;d++){
    if(d<=last){
      var key=y+'-'+String(m+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');
      invs.forEach(function(i){
        if(String(i.invoiced_date||'').slice(0,10)===key)run+=(+i.order_val||0);});
    }
    cum.push(d<=last?run:null);
  }
  var top=Math.max(run,F.bep||0,1)*1.08;
  var W=100,H=46;
  var x=function(d){return (d-1)/(dim-1||1)*W;};
  var yv=function(v){return H-(v/top*H);};
  var pts=cum.map(function(v,i){return v===null?null:x(i+1).toFixed(2)+','+yv(v).toFixed(2);})
             .filter(function(v){return v!==null;});
  var bepY=F.bep!==null?yv(F.bep).toFixed(2):null;
  var crossed=null;
  if(F.bep!==null)for(var k=0;k<cum.length;k++)if(cum[k]!==null&&cum[k]>=F.bep){crossed=k+1;break;}
  return '<div style="font-size:10px;font-weight:700;color:#6B7682;text-transform:uppercase;'
   +'letter-spacing:.06em;margin-bottom:5px">The month so far</div>'
   +'<svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" role="img" '
   +'aria-label="Cumulative invoicing against break-even" '
   +'style="width:100%;height:76px;display:block;overflow:visible">'
   +(bepY!==null?'<line x1="0" y1="'+bepY+'" x2="'+W+'" y2="'+bepY+'" stroke="#1F4D78" '
     +'stroke-width="0.6" stroke-dasharray="2 1.6"/>':'')
   +(pts.length>1?'<polyline points="'+pts.join(' ')+'" fill="none" stroke="'
     +(F.over?'#2F7A4F':'#C0392B')+'" stroke-width="1.5" stroke-linejoin="round" '
     +'stroke-linecap="round" vector-effect="non-scaling-stroke"/>':'')
   +(pts.length?'<circle cx="'+pts[pts.length-1].split(',')[0]+'" cy="'
     +pts[pts.length-1].split(',')[1]+'" r="1.6" fill="'+(F.over?'#2F7A4F':'#C0392B')+'"/>':'')
   +(crossed?'<line x1="'+x(crossed).toFixed(2)+'" y1="0" x2="'+x(crossed).toFixed(2)+'" y2="'+H+'" '
     +'stroke="#2F7A4F" stroke-width="0.5" stroke-dasharray="1.5 1.5"/>':'')
   +'</svg>'
   +'<div style="display:flex;justify-content:space-between;font-size:10px;color:#8A94A0;margin-top:3px">'
   +'<span>day 1</span>'
   +(crossed?'<span style="color:#2F7A4F;font-weight:700">cleared on day '+crossed+'</span>':'')
   +'<span>day '+dim+'</span></div>';
}
/* each unit against its own line */
function dashBepBU(){
  var n=new Date(),y=n.getFullYear(),m=n.getMonth();
  var rows=BEP_BUS.filter(function(b){return b!=='Total Company';})
    .map(function(b){return dashBepFig(y,m,b);})
    .filter(function(f){return f.have&&(f.fc>0||f.rev>0);})
    .sort(function(a,b){return (b.pct||0)-(a.pct||0);});
  if(!rows.length)return '<div style="padding:26px 18px;text-align:center;color:#8A94A0;'
   +'font-size:12px;line-height:1.7">No unit has this month\u2019s costs captured yet.</div>';
  return '<div style="padding:4px 0">'
   +fabBars(rows.map(function(f){
      return {k:f.bu,v:f.pct===null?0:Math.min(f.pct,2),
              t:f.pct===null?'\u2014':Math.round(f.pct*100)+'%',
              c:f.pct===null?'#8A94A0':f.pct>=1?'#2F7A4F':f.pct>=0.8?'#C8891A':'#C0392B'};}),
      {labelW:112,valW:54})
   +'<div style="margin-top:12px;font-size:11px;color:#8A94A0;line-height:1.65">'
   +'Each bar is the unit\u2019s invoicing as a share of its own break-even. '
   +'100% is the line; anything short of it is being carried by the others.</div>'
   +'</div>';
}

function rDash(){
  var VIEW=dashViewMode();
  var M=dashMonths(12), span=dashSpan(), MS=M.slice(12-span);
  var L=dashLive(), O=dashOrders(), LD=dashLeads(), IV=dashInvs();
  var today=td();

  /* ---- monthly series ---- */
  var intake=M.map(function(x){
    return O.filter(function(o){return mKey(o.received)===x.key;})
            .reduce(function(a,o){return a+(+o.order_val||0);},0);});
  var invoiced=M.map(function(x){
    return IV.filter(function(i){return mKey(i.invoiced_date)===x.key;})
             .reduce(function(a,i){return a+(+i.order_val||0);},0);});
  var marginPct=M.map(function(x){
    var r=IV.filter(function(i){return mKey(i.invoiced_date)===x.key;});
    var rev=r.reduce(function(a,i){return a+(+i.order_val||0);},0);
    var pr=r.reduce(function(a,i){return a+(+i.order_val||0)-(+i.mat_cost||0)-(+i.labour_cost||0)-(+i.overheads||0);},0);
    return rev>0?dRound(pr/rev*100):null;});
  var delivered=M.map(function(x){
    return O.filter(function(o){return o.actual_delivery&&mKey(o.actual_delivery)===x.key;});});
  var onTime=delivered.map(function(g){
    if(!g.length)return null;
    var ok=g.filter(function(o){
      var vs=o.planned_first||o.planned_date;
      return vs&&new Date(o.actual_delivery)<=new Date(vs);}).length;
    return Math.round(ok/g.length*100);});

  /* ---- headline figures ---- */
  var bookV=L.reduce(function(a,o){return a+(+o.order_val||0);},0);
  var pastDue=L.filter(function(o){return o.due&&o.due<today;}).length;
  var pipeL=LD.filter(function(l){return l.status==='Lead'||l.status==='Quoted';});
  var pipeV=pipeL.reduce(function(a,l){return a+(+l.quote_val||0);},0);
  var quotedAll=LD.filter(function(l){return ['Quoted','Won','Lost','Moved'].indexOf(l.status)>=0;}).length;
  var wonAll=LD.filter(function(l){return l.status==='Won'||l.status==='Moved';}).length;
  var winPct=quotedAll>0?Math.round(wonAll/quotedAll*100):0;
  /* conversion by rand, which is the one that decides whether the year works.
     The count sits next to it because a single big job can flatter either. */
  var quotedV=LD.filter(function(l){return ['Quoted','Won','Lost','Moved'].indexOf(l.status)>=0;})
                .reduce(function(a,l){return a+(+l.quote_val||0);},0);
  var wonV=LD.filter(function(l){return l.status==='Won'||l.status==='Moved';})
             .reduce(function(a,l){return a+(+l.quote_val||0);},0);
  var winPctV=quotedV>0?Math.round(wonV/quotedV*100):0;
  var lostV=LD.filter(function(l){return l.status==='Lost';})
              .reduce(function(a,l){return a+(+l.quote_val||0);},0);

  var thisM=invoiced[11], lastM=invoiced[10];
  var invDelta=lastM>0?dRound((thisM-lastM)/lastM*100):null;
  var mgNow=marginPct[11], mgPrev=marginPct[10];
  var mgDelta=(mgNow!==null&&mgPrev!==null)?dRound(mgNow-mgPrev):null;

  /* debtors from the claims ledger */
  var JC=jclaims.filter(function(c){
    var o=findOrder(c.job_ref);
    return !o||(dashBUok(o.bu)&&(!buScoped()||!cUser||inMyBUs(o.bu)));});
  var debt={cur:0,b1:0,b2:0,b3:0};
  JC.forEach(function(c){
    var val=(+c.invoice_value||+c.value_certified||0)-(+c.amount_paid||0);
    if(val<=0)return;
    var due=c.due_date||c.invoice_date;
    var d=due?Math.round((new Date(today)-new Date(due))/86400000):0;
    if(d<=0)debt.cur+=val; else if(d<=30)debt.b1+=val; else if(d<=60)debt.b2+=val; else debt.b3+=val;});
  var debtT=debt.cur+debt.b1+debt.b2+debt.b3, debtOver=debt.b1+debt.b2+debt.b3;
  var paid=JC.filter(function(c){return c.date_paid&&c.invoice_date;});
  var avgPay=paid.length?Math.round(paid.reduce(function(a,c){
    return a+Math.round((new Date(c.date_paid)-new Date(c.invoice_date))/86400000);},0)/paid.length):null;

  /* on-time, last 3 months against the 3 before */
  var otVals=onTime.filter(function(v){return v!==null;});
  var otNow=otVals.length?otVals[otVals.length-1]:null;
  var recent=onTime.slice(9).filter(function(v){return v!==null;});
  var before=onTime.slice(6,9).filter(function(v){return v!==null;});
  var avg=function(a){return a.length?a.reduce(function(x,y){return x+y;},0)/a.length:null;};
  var otDelta=(avg(recent)!==null&&avg(before)!==null)?dRound(avg(recent)-avg(before)):null;

  /* ---- KPI strip ---- */
  var kpis='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(186px,1fr));gap:13px;margin-bottom:18px">'
   +dTile({l:'Order book',c:'#1F4D78',v:Rs(bookV),
      sub:dMuted(L.length+' live job'+(L.length===1?'':'s'))
        +(pastDue?'<span style="font-size:10.5px;font-weight:700;color:#C0392B">'+pastDue+' past due</span>':''),
      spark:sparkline(intake,'#1F4D78')})
   +dTile({l:'Pipeline',c:'#2E74B5',v:Rs(pipeV),
      sub:dMuted(pipeL.length+' open quote'+(pipeL.length===1?'':'s'))
        +dMuted('&middot; '+winPct+'% win rate'),
      spark:sparkline(LD.length?M.map(function(x){
        return LD.filter(function(l){return mKey(l.quote_due)===x.key;})
                 .reduce(function(a,l){return a+(+l.quote_val||0);},0);}):[0],'#2E74B5')})
   +dTile({l:'Invoiced this month',c:'#29ABE2',v:Rs(thisM),
      sub:(invDelta===null?dMuted('no invoices last month'):dDelta(invDelta,'%',true))
        +dMuted('vs '+Rs(lastM)+' last month'),
      spark:sparkline(invoiced,'#29ABE2')})
   +dTile({l:'Gross margin',c:(mgNow!==null&&mgNow<20)?'#C0392B':'#2F7A4F',
      v:(mgNow===null?'&mdash;':mgNow+'<span style="font-size:15px;font-weight:600">%</span>'),
      vc:(mgNow!==null&&mgNow<20)?'#C0392B':'var(--navy)',
      sub:(mgDelta===null?dMuted('needs two months of invoices'):dDelta(mgDelta,' pts',true))
        +dMuted('this month'),
      spark:sparkline(marginPct.map(function(v){return v===null?0:v;}),'#C8891A')})
   +dTile({l:'With debtors',c:'#C8891A',v:Rs(debtT),
      sub:(debtOver?'<span style="font-size:10.5px;font-weight:700;color:#C0392B">'+Rs(debtOver)+' overdue</span>'
           :dMuted('nothing overdue')),
      extra:(debtT>0?'<div style="display:flex;gap:2px;margin-top:9px;height:7px;border-radius:4px;overflow:hidden">'
        +'<div style="flex:'+(debt.cur||0.001)+';background:#2F7A4F"></div>'
        +'<div style="flex:'+(debt.b1||0.001)+';background:#C8891A"></div>'
        +'<div style="flex:'+(debt.b2||0.001)+';background:#D4663A"></div>'
        +'<div style="flex:'+(debt.b3||0.001)+';background:#C0392B"></div></div>'
        +'<div style="font-size:9.5px;color:#6B7682;margin-top:4px">'+pctOfD(debtOver,debtT)+'% of it past due'
        +(avgPay!==null?' &middot; '+avgPay+' days to pay':'')+'</div>':'')})
   +dTile({l:'On-time delivery',c:'#2F7A4F',
      v:(otNow===null?'&mdash;':otNow+'<span style="font-size:15px;font-weight:600">%</span>'),
      sub:(otNow===null
            ?dMuted('no deliveries recorded yet')
            :(otDelta===null?dMuted('first period with deliveries'):dDelta(otDelta,' pts',true))
              +dMuted('against the first promise')),
      spark:sparkline(onTime.map(function(v){return v===null?0:v;}),'#2F7A4F')})
   +'</div>';

  /* ---- chart 1: intake vs invoiced vs margin ---- */
  var W=800,PH=206,PT=20,X0=56,X1=784;
  var slots=MS.length, sw=(X1-X0)/slots;
  var mx=Math.max.apply(null,[1].concat(intake.slice(12-span)).concat(invoiced.slice(12-span)));
  var step=Math.pow(10,Math.floor(Math.log(mx)/Math.LN10))/2;
  var top=Math.ceil(mx/step)*step||1;
  var sc=function(v){return (PH-PT)*(v/top);};
  var bars='',labs='',line=[];
  MS.forEach(function(x,i){
    var gi=12-span+i, bx=X0+i*sw;
    var bw=Math.max(6,Math.min(20,sw/3.4)), gap=2;
    var h1=sc(intake[gi]), h2=sc(invoiced[gi]);
    var cx=bx+sw/2;
    bars+='<rect x="'+dRound(cx-bw-gap/2)+'" y="'+dRound(PH-h1)+'" width="'+dRound(bw)+'" height="'+dRound(h1)+'" fill="#1F4D78" rx="2"/>'
        +'<rect x="'+dRound(cx+gap/2)+'" y="'+dRound(PH-h2)+'" width="'+dRound(bw)+'" height="'+dRound(h2)+'" fill="'+(i===slots-1?'#9BD3EE':'#29ABE2')+'" rx="2"/>';
    labs+='<text x="'+dRound(cx)+'" y="222" text-anchor="middle" font-size="9.5" fill="'+(i===slots-1?'#58595B':'#6B7682')+'"'
        +(i===slots-1?' font-weight="600"':'')+'>'+x.label+'</text>';
    if(marginPct[gi]!==null)line.push({x:cx,v:marginPct[gi]});
  });
  var mgTop=Math.max(30,Math.ceil((Math.max.apply(null,[10].concat(line.map(function(p){return p.v;})))+5)/10)*10);
  var mline=line.map(function(p){return dRound(p.x)+','+dRound(PH-(PH-PT)*(p.v/mgTop));}).join(' ');
  var grid='';
  for(var g=0;g<=4;g++){
    var gy=PH-(PH-PT)*(g/4);
    grid+='<line x1="'+X0+'" y1="'+dRound(gy)+'" x2="'+X1+'" y2="'+dRound(gy)+'" stroke="'+(g?'#EDF1F5':'#C9D2DB')+'" stroke-width="1"/>'
      +'<text x="50" y="'+dRound(gy+4)+'" text-anchor="end" font-size="9.5" fill="#6B7682">'+(g?Rs(top*g/4).replace('R ',''):'0')+'</text>'
      +'<text x="790" y="'+dRound(gy+4)+'" font-size="9.5" fill="#C8891A">'+Math.round(mgTop*g/4)+'%</text>';
  }
  var chart1='<div style="padding:12px 10px 6px"><svg viewBox="0 0 830 240" style="width:100%;height:auto;display:block" role="img" '
   +'aria-label="Order intake against invoiced revenue by month, with gross margin percentage">'
   +'<g font-family="Inter,sans-serif">'+grid+bars
   +(mline?'<polyline points="'+mline+'" fill="none" stroke="#C8891A" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>':'')
   +line.map(function(p){return '<circle cx="'+dRound(p.x)+'" cy="'+dRound(PH-(PH-PT)*(p.v/mgTop))+'" r="3" fill="#fff" stroke="#C8891A" stroke-width="2"/>';}).join('')
   +labs+'</g></svg></div>';
  var gapNote='';
  var i3=intake.slice(9).reduce(function(a,b){return a+b;},0), v3=invoiced.slice(9).reduce(function(a,b){return a+b;},0);
  if(i3>v3*1.05)gapNote='Intake has outrun invoicing over the last three months by <b>'+Rs(i3-v3)+'</b>. That gap is the order book growing — and the reason the ageing alongside is climbing.';
  else if(v3>i3*1.05)gapNote='Invoicing has outrun intake over the last three months by <b>'+Rs(v3-i3)+'</b>. The book is being worked down faster than it is being replaced.';
  else gapNote='Intake and invoicing have run close to level over the last three months, so the order book is holding its size.';

  /* ---- ageing ---- */
  var bc=[0,0,0,0],bv=[0,0,0,0];
  L.forEach(function(o){var i=wipBucketOf(wipAge(o));bc[i]++;bv[i]+=(+o.order_val||0);});
  var bmax=Math.max.apply(null,[1].concat(bv));
  var ageBody='<div style="padding:16px 18px 6px">'
   +[0,1,2,3].map(function(i){
      var bad=(i===3);
      return '<div style="margin-bottom:15px">'
       +'<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:5px">'
       +'<span style="font-size:11.5px;font-weight:'+(bad?'700':'600')+';color:'+(bad?'#C0392B':'#232323')+'">'+WIP_BLBL[i]+'</span>'
       +'<span class="dnum" style="font-size:11.5px;font-weight:'+(bad?'700':'600')+';color:'+(bad?'#C0392B':'#232323')+'">'+R(bv[i])+'</span></div>'
       +'<div style="height:12px;background:#EDF1F5;border-radius:3px;overflow:hidden">'
       +'<div style="width:'+pctOfD(bv[i],bmax)+'%;height:12px;background:'+WIP_BCOL[i]+';border-radius:3px"></div></div>'
       +'<div style="font-size:10px;color:#6B7682;margin-top:3px">'+bc[i]+' job'+(bc[i]===1?'':'s')+' &middot; '+pctOfD(bv[i],bookV)+'% of the book</div></div>';
     }).join('');
  var oldest=L.slice().sort(function(a,b){return wipAge(b)-wipAge(a);})[0];
  ageBody+=(oldest&&wipAge(oldest)>90
    ?dNote('<b>'+esc(oldest.ref||'')+' has been open '+wipAge(oldest)+' days</b> at '+R(+oldest.order_val||0)
       +' &mdash; on its own '+pctOfD(+oldest.order_val||0,bookV)+'% of everything in the book.','bad')
    :dNote('Nothing in the book has passed 90 days. That is where it should stay.','good'))
   +'</div>';

  /* ---- by business unit ---- */
  var buRows=BUS.map(function(bu){
    var g=L.filter(function(o){return o.bu===bu;});
    if(!g.length)return null;
    return {bu:bu,n:g.length,v:g.reduce(function(a,o){return a+(+o.order_val||0);},0),
            late:g.filter(function(o){return o.due&&o.due<today;}).length};
  }).filter(Boolean).sort(function(a,b){return b.v-a.v;});
  var buMax=buRows.length?buRows[0].v:1;
  var shades=['#1F4D78','#2E74B5','#29ABE2','#5EC2EC','#8ED3F0','#B4E2F6','#CDEBF9','#DDF2FB'];
  var buBody='<div style="padding:15px 18px 16px">'
   +(buRows.length?buRows.map(function(r,i){
      return '<div style="display:flex;align-items:center;gap:11px;margin-bottom:11px">'
       +'<span style="flex:0 0 100px;font-size:11px;color:#232323;font-weight:500">'+esc(r.bu)+'</span>'
       +'<div style="flex:1;min-width:40px;height:19px;background:#F4F6F8;border-radius:3px;overflow:hidden">'
       +'<div style="width:'+Math.max(2,pctOfD(r.v,buMax))+'%;height:19px;background:'+shades[Math.min(i,7)]+';border-radius:3px"></div></div>'
       +'<span class="dnum" style="flex:0 0 88px;text-align:right;font-size:11px;font-weight:600;color:#232323">'+R(r.v)+'</span>'
       +'<span style="flex:0 0 62px;font-size:10px;font-weight:'+(r.late?'700':'600')+';color:'+(r.late?'#C0392B':'#2F7A4F')+'">'
       +(r.late?r.late+' overdue':'On track')+'</span></div>';
     }).join('')
     +'<div style="border-top:1px solid #EDF1F5;padding-top:10px;display:flex;justify-content:space-between;align-items:baseline">'
     +'<span style="font-size:11px;font-weight:700;color:var(--navy)">Total</span>'
     +'<span class="dnum" style="font-size:13px;font-weight:700;color:var(--navy)">'+R(bookV)+'</span></div>'
     +(function(){
        var idle=BUS.filter(function(b){return !L.some(function(o){return o.bu===b;});});
        return idle.length?'<div style="font-size:10.5px;color:#6B7682;margin-top:6px;line-height:1.5">'
          +esc(idle.join(', '))+' carr'+(idle.length===1?'ies':'y')+' nothing live.</div>':'';})()
     :'<div class="empty">No live jobs in this scope</div>')
   +'</div>';

  /* ---- funnel ---- */
  var fEnq=LD.length, fQuo=quotedAll, fWon=wonAll,
      fBook=LD.filter(function(l){return l.status==='Moved';}).length;
  var noQuote=LD.filter(function(l){return l.status==='Lead';}).length;
  var avgJob=fBook>0?bookV/Math.max(1,L.length):0;
  var fStep=function(lbl,n,base,col){
    return '<div style="width:'+Math.max(26,pctOfD(n,base||1))+'%;background:'+col+';border-radius:4px;padding:9px 13px;'
     +'display:flex;justify-content:space-between;align-items:center;gap:10px">'
     +'<span style="font-size:11.5px;color:#fff;font-weight:600">'+lbl+'</span>'
     +'<span class="dnum" style="font-size:14px;color:#fff;font-weight:700">'+n+'</span></div>';};
  var fArrow=function(p,t){return '<div style="text-align:center;font-size:10px;color:#6B7682;padding:3px 0 4px">&#9660; '+p+'% '+t+'</div>';};
  var convCol=winPctV>=50?'#2F7A4F':winPctV>=30?'#C8891A':'#C0392B';
  var funBody='<div style="padding:18px 18px 16px">'
   +'<div style="display:flex;align-items:flex-end;gap:14px;flex-wrap:wrap;background:#F7F9FC;'
     +'border:1px solid #EDF1F5;border-radius:9px;padding:13px 15px;margin-bottom:15px">'
     +'<div><div style="font-size:9.5px;font-weight:700;color:#6B7682;text-transform:uppercase;letter-spacing:.07em">Quote conversion</div>'
     +'<div class="dnum" style="font-size:31px;font-weight:700;line-height:1.05;color:'+convCol+'">'+winPctV+'%</div>'
     +'<div style="font-size:10px;color:#6B7682;margin-top:1px">of the rands quoted</div></div>'
     +'<div style="flex:1;min-width:140px;font-size:11px;color:#58595B;line-height:1.75">'
     +'<div><b>'+R(wonV)+'</b> won of <b>'+R(quotedV)+'</b> quoted</div>'
     +'<div>'+winPct+'% by count \u2014 '+fWon+' of '+fQuo+' quote'+(fQuo===1?'':'s')+'</div>'
     +(lostV>0?'<div style="color:#C0392B">'+R(lostV)+' lost</div>':'')
     +'</div></div>'
   +fStep('Enquiries received',fEnq,fEnq,'#1F4D78')
   +fArrow(pctOfD(fQuo,fEnq),'quoted')
   +fStep('Quoted',fQuo,fEnq,'#2E74B5')
   +fArrow(pctOfD(fWon,fQuo),'won')
   +fStep('Won',fWon,fEnq,'#29ABE2')
   +fArrow(pctOfD(fBook,fWon),'on the book')
   +'<div style="margin-bottom:14px">'+fStep('On the order book',fBook,fEnq,'#2F7A4F')+'</div>'
   +(noQuote
     ?dNote('<b>'+noQuote+' enquir'+(noQuote===1?'y has':'ies have')+' never been quoted.</b> '
        +(avgJob>0?'At your average job value that is roughly '+Rs(noQuote*avgJob)+' sitting untouched.':'')+' The biggest leak in the funnel.','warn')
     :dNote('Every enquiry on file has been quoted.','good'))
   +'</div>';

  /* ---- debtor ageing chart ---- */
  var dvals=[debt.cur,debt.b1,debt.b2,debt.b3],
      dlab=['Current','1&ndash;30','31&ndash;60','60+'],
      dcol=['#2F7A4F','#C8891A','#D4663A','#C0392B'];
  var dmax=Math.max.apply(null,[1].concat(dvals));
  var dbars='';
  dvals.forEach(function(v,i){
    var h=Math.round(118*(v/dmax)), x=60+i*70;
    dbars+='<rect x="'+x+'" y="'+(160-h)+'" width="48" height="'+Math.max(2,h)+'" fill="'+dcol[i]+'" rx="3"/>'
      +'<text x="'+(x+24)+'" y="'+(160-h-7)+'" text-anchor="middle" font-size="10.5" font-weight="700" fill="'+(i===3&&v>0?'#C0392B':'#232323')+'">'+(v>0?Rs(v).replace('R ',''):'0')+'</text>'
      +'<text x="'+(x+24)+'" y="176" text-anchor="middle" font-size="9.5" fill="#6B7682">'+dlab[i]+'</text>';});
  var debtBody='<div style="padding:14px 10px 6px"><svg viewBox="0 0 340 196" style="width:100%;height:auto;display:block" role="img" '
   +'aria-label="Debtor ageing by days past the invoice due date">'
   +'<g font-family="Inter,sans-serif">'
   +'<line x1="46" y1="160" x2="330" y2="160" stroke="#C9D2DB" stroke-width="1"/>'
   +'<line x1="46" y1="120" x2="330" y2="120" stroke="#EDF1F5" stroke-width="1"/>'
   +'<line x1="46" y1="81" x2="330" y2="81" stroke="#EDF1F5" stroke-width="1"/>'
   +'<line x1="46" y1="42" x2="330" y2="42" stroke="#EDF1F5" stroke-width="1"/>'
   +'<text x="40" y="164" text-anchor="end" font-size="9.5" fill="#6B7682">0</text>'
   +'<text x="40" y="124" text-anchor="end" font-size="9.5" fill="#6B7682">'+Rs(dmax/3).replace('R ','')+'</text>'
   +'<text x="40" y="85" text-anchor="end" font-size="9.5" fill="#6B7682">'+Rs(dmax*2/3).replace('R ','')+'</text>'
   +'<text x="40" y="46" text-anchor="end" font-size="9.5" fill="#6B7682">'+Rs(dmax).replace('R ','')+'</text>'
   +dbars+'<text x="188" y="191" text-anchor="middle" font-size="9" fill="#9AA4AE">Days past the invoice due date</text>'
   +'</g></svg></div>'
   +'<div style="padding:6px 18px 15px;border-top:1px solid #EDF1F5;margin-top:4px;padding-top:11px">'
   +'<div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:5px"><span style="color:#6B7682">Total with debtors</span><span class="dnum" style="font-weight:700;color:var(--navy)">'+R(debtT)+'</span></div>'
   +'<div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:5px"><span style="color:#6B7682">Overdue</span><span class="dnum" style="font-weight:700;color:'+(debtOver?'#C0392B':'#2F7A4F')+'">'+R(debtOver)+'</span></div>'
   +'<div style="display:flex;justify-content:space-between;font-size:11px"><span style="color:#6B7682">Average days to pay</span><span class="dnum" style="font-weight:700;color:#232323">'+(avgPay===null?'no payments yet':avgPay+' days')+'</span></div>'
   +'</div>';

  /* ---- delivery trend ---- */
  var dw=700,dx0=46,dx1=684,dy0=180,dy1=20;
  var dpts=[],dlabs='';
  MS.forEach(function(x,i){
    var gi=12-span+i, px=dx0+(slots>1?(dx1-dx0)*(i/(slots-1)):0);
    if(onTime[gi]!==null)dpts.push({x:px,v:onTime[gi]});
    if(slots<=6||i%2===0)dlabs+='<text x="'+dRound(px)+'" y="198" text-anchor="middle" font-size="9.5" fill="#6B7682">'+x.label+'</text>';
  });
  var dyOf=function(v){return dy0-(dy0-dy1)*(v/100);};
  var dpoly=dpts.map(function(p){return dRound(p.x)+','+dRound(dyOf(p.v));}).join(' ');
  var delBody='<div style="padding:12px 10px 6px"><svg viewBox="0 0 710 210" style="width:100%;height:auto;display:block" role="img" '
   +'aria-label="On-time delivery percentage by month against an 85 percent target">'
   +'<g font-family="Inter,sans-serif">'
   +[0,25,50,75].map(function(v){return '<line x1="46" y1="'+dRound(dyOf(v))+'" x2="684" y2="'+dRound(dyOf(v))+'" stroke="'+(v?'#EDF1F5':'#C9D2DB')+'" stroke-width="1"/>'
      +'<text x="40" y="'+dRound(dyOf(v)+4)+'" text-anchor="end" font-size="9.5" fill="#6B7682">'+v+'%</text>';}).join('')
   +'<line x1="46" y1="'+dRound(dyOf(85))+'" x2="684" y2="'+dRound(dyOf(85))+'" stroke="#2F7A4F" stroke-width="1.6" stroke-dasharray="5 4"/>'
   +'<text x="688" y="'+dRound(dyOf(85)+4)+'" font-size="9.5" fill="#2F7A4F" font-weight="600">85%</text>'
   +(dpoly?'<polyline points="'+dpoly+'" fill="none" stroke="#2E74B5" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>':'')
   +dpts.map(function(p,i){return '<circle cx="'+dRound(p.x)+'" cy="'+dRound(dyOf(p.v))+'" r="'+(i===dpts.length-1?4:3)+'" fill="'+(i===dpts.length-1?'#2E74B5':'#fff')+'" stroke="#2E74B5" stroke-width="2"/>';}).join('')
   +(dpts.length?'<text x="684" y="'+dRound(dyOf(dpts[dpts.length-1].v)-10)+'" text-anchor="end" font-size="10.5" font-weight="700" fill="#2E74B5">'+dpts[dpts.length-1].v+'%</text>':'')
   +dlabs
   +(dpts.length?'':'<text x="365" y="100" text-anchor="middle" font-size="11" fill="#9AA4AE">No deliveries recorded in this period</text>')
   +'</g></svg></div>';

  /* ---- procurement pipeline ---- */
  var PL=[];L.forEach(function(o){PL=PL.concat(jobLines(o.ref));});
  var pCom=PL.reduce(function(a,l){return a+lineTotal(l);},0);
  var pDel=PL.filter(function(l){return l.actual_delivery;}).reduce(function(a,l){return a+lineTotal(l);},0);
  var pInv=PL.filter(function(l){return l.inv_no;}).reduce(function(a,l){return a+(+l.inv_value||lineTotal(l));},0);
  var pPaid=PL.filter(function(l){return l.pay_date;}).reduce(function(a,l){return a+(+l.pay_amount||+l.inv_value||lineTotal(l));},0);
  var pLate=PL.filter(function(l){return !l.actual_delivery&&l.eta&&l.eta<today;}).length;
  var pBar=function(lbl,v,base,col,sub){
    return '<div style="margin-bottom:14px">'
     +'<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:5px">'
     +'<span style="font-size:11.5px;color:#232323;font-weight:500">'+lbl+'</span>'
     +'<span class="dnum" style="font-size:11.5px;font-weight:700;color:#232323">'+R(v)+'</span></div>'
     +'<div style="height:14px;background:#EDF1F5;border-radius:3px;overflow:hidden">'
     +'<div style="width:'+pctOfD(v,base||1)+'%;height:14px;background:'+col+';border-radius:3px"></div></div>'
     +'<div style="font-size:10px;color:#6B7682;margin-top:3px">'+sub+'</div></div>';};
  var procBody='<div style="padding:16px 18px 16px">'
   +(PL.length
     ?pBar('Committed on orders',pCom,pCom,'#1F4D78',PL.length+' line'+(PL.length===1?'':'s')+' on '+L.filter(function(o){return jobLines(o.ref).length;}).length+' jobs')
      +pBar('Delivered',pDel,pCom,'#2E74B5',pctOfD(pDel,pCom)+'%'+(pLate?' &middot; <b style="color:#C0392B">'+pLate+' line'+(pLate===1?'':'s')+' past supplier ETA</b>':''))
      +pBar('Supplier invoiced',pInv,pCom,'#29ABE2',pctOfD(pInv,pCom)+'%')
      +pBar('Paid',pPaid,pCom,'#2F7A4F',pctOfD(pPaid,pCom)+'% &middot; '+R(Math.max(0,pInv-pPaid))+' payable')
      +dNote('Material is '+pctOfD(pCom,bookV)+'% of the order value in this scope. '
        +(pCom>bookV*0.6?'That is high — worth checking the costing on the biggest jobs.':'That sits inside the usual range.'),'info')
     :'<div class="empty">Nothing captured on the procurement ledger yet</div>')
   +'</div>';

  /* ---- attention table ---- */
  var attWhy=function(o){
    var w=[];
    if(o.due&&o.due<today)w.push('Past due '+Math.abs(dd(o.due))+'d');
    if(!o.actual_delivery&&o.planned_date&&o.planned_date<today)w.push('Delivery late '+Math.abs(dd(o.planned_date))+'d');
    if(wipSlip(o)>0)w.push('moved +'+wipSlip(o)+'d');
    if(wipMoved(o)>=30)w.push('stalled '+wipMoved(o)+'d');
    if(!o.due)w.push('no due date');
    if(!o.next_action)w.push('no action set');
    if(!(+o.order_val))w.push('no value');
    return w;
  };
  var attAll=L.filter(function(o){return attWhy(o).length;});
  var att=attAll.slice().sort(function(a,b){return euUrg(b)-euUrg(a);}).slice(0,6);
  var attV=att.reduce(function(a,o){return a+(+o.order_val||0);},0);
  var attRows=att.map(function(o,i){
    var why=attWhy(o);
    var tone=(o.due&&o.due<today)||wipMoved(o)>=30?'#8C2B22':'#7A5A12';
    return '<tr style="border-top:1px solid #EDF1F5'+(i%2?';background:#FCFDFE':'')+'">'
     +'<td style="padding:11px 18px"><button class="btn-g" style="font-family:ui-monospace,Menlo,monospace;font-size:11.5px;font-weight:600;color:var(--navy);padding:2px 4px" data-ref="'+esc(o.ref||'')+'" data-action="openJob">'+esc(o.ref||'')+'</button></td>'
     +'<td style="padding:11px 12px;font-size:11.5px;color:#232323">'+esc(o.client||'')+'</td>'
     +'<td style="padding:11px 12px"><span style="font-size:10px;font-weight:600;background:#EEF3F8;color:var(--navy);padding:3px 8px;border-radius:4px">'+esc(o.bu||'')+'</span></td>'
     +'<td class="dnum" style="padding:11px 12px;text-align:right;font-size:11.5px;font-weight:600;color:#232323">'+((+o.order_val)?R(+o.order_val):'&mdash;')+'</td>'
     +'<td style="padding:11px 12px;text-align:center"><span class="dnum" style="font-size:11px;font-weight:700;color:'+(wipAge(o)>90?'#C0392B':wipAge(o)>60?'#C8891A':'#2F7A4F')+'">'+wipAge(o)+'d</span></td>'
     +'<td style="padding:11px 12px;text-align:center"><span class="dnum" style="font-size:11px;font-weight:700;color:'+(wipMoved(o)>=30?'#C0392B':wipMoved(o)>=14?'#C8891A':'#2F7A4F')+'">'+wipMoved(o)+'d</span></td>'
     +'<td style="padding:11px 12px;font-size:11px;color:'+tone+';font-weight:600">'+why.join(' &middot; ')+'</td>'
     +'<td style="padding:11px 18px;font-size:11.5px;color:'+(o.wip_owner?'#232323':'#C0392B')+';font-weight:'+(o.wip_owner?'400':'600')+'">'+esc(o.wip_owner||'Unassigned')+'</td></tr>';
  }).join('');
  var attBody='<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;min-width:980px">'
   +'<thead><tr style="background:#F7F9FB">'
   +['Job','Client','Business unit','Value','Age','Last moved','Why it is here','Owner'].map(function(h,i){
      return '<th style="text-align:'+(i===3?'right':i===4||i===5?'center':'left')+';font-size:9.5px;font-weight:700;color:#6B7682;'
       +'text-transform:uppercase;letter-spacing:.08em;padding:9px '+(i===0||i===7?'18px':'12px')+'">'+h+'</th>';}).join('')
   +'</tr></thead><tbody>'+(attRows||'<tr><td colspan="8" class="empty">Nothing needs a decision — every live job has a date, an owner and an action</td></tr>')+'</tbody></table></div>'
   +(att.length?'<div style="font-size:11px;color:#58595B;padding:12px 18px;background:#FAFBFC;border-top:1px solid #EDF1F5;line-height:1.55">'
     +attAll.length+' of '+L.length+' live jobs need attention, carrying <b>'
     +R(attAll.reduce(function(a,o){return a+(+o.order_val||0);},0))+'</b> &mdash; '
     +pctOfD(attAll.reduce(function(a,o){return a+(+o.order_val||0);},0),bookV)+'% of the order book. '
     +(function(){var st=attAll.filter(function(o){return wipMoved(o)>=30;}).length;
        return st?st+' of them '+(st===1?'has':'have')+' had nothing agreed in over a month.':'All of them have moved in the last month.';})()
     +(attAll.length>6?' The six most costly to leave are shown.':'')
     +'</div>':'');

  /* ---- the page ---- */
  var logo=mmLogo();
  var perBtn=function(id,lbl){
    var on=(dashPeriod===id);
    return '<button class="dper" data-p="'+id+'" style="font-family:inherit;font-size:11px;font-weight:'+(on?'600':'500')+';padding:6px 13px;'
     +'border-radius:15px;border:1px solid '+(on?'#29ABE2':'#3D6A96')+';background:'+(on?'#29ABE2':'transparent')+';color:'+(on?'#fff':'#D4E4F2')+';cursor:pointer;min-height:30px">'+lbl+'</button>';};
  var buBtn=function(v,lbl){
    var on=(dashBU===v);
    return '<button class="dbu" data-b="'+esc(v)+'" style="font-family:inherit;font-size:11px;font-weight:'+(on?'600':'500')+';padding:5px 12px;'
     +'border-radius:5px;border:1px solid '+(on?'#29ABE2':'#3D6A96')+';background:'+(on?'rgba(41,171,226,.22)':'transparent')+';color:'+(on?'#fff':'#C8DCEE')+';cursor:pointer;min-height:28px">'+lbl+'</button>';};

  return '<div style="background:var(--navy);border-radius:11px;padding:0 20px;margin:-2px 0 18px">'
   +'<div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;padding:15px 0 13px">'
   +'<div style="display:flex;align-items:center;gap:13px;flex:0 0 auto">'
   +(logo?'<img src="'+logo+'" alt="MMSS" style="height:40px;width:auto;background:#fff;padding:5px 9px;border-radius:8px;display:block">':'')
   +'<div><div style="font-size:16px;font-weight:600;color:#fff;letter-spacing:-.2px">Operations Dashboard</div>'
   +'<div style="font-size:11px;color:#A8C4DD;margin-top:1px">'+(dashBU?esc(dashBU):'All business units')
   +' &middot; '+(VIEW==='delivery'?'delivery risk on live jobs'
       :({'12m':'rolling 12 months','ytd':'year to date','q':'last 3 months','m':'this month'}[dashPeriod]))+'</div></div></div>'
   +'<div style="flex:1 1 30px"></div>'
   +'<div style="display:flex;align-items:center;gap:0;flex:0 0 auto;background:rgba(0,0,0,.18);border-radius:8px;padding:3px">'
   +['money|Money','delivery|Delivery'].map(function(x){
      var q=x.split('|'),on=(VIEW===q[0]);
      return '<button class="dview" data-v="'+q[0]+'" style="font-family:inherit;font-size:11.5px;font-weight:600;padding:6px 16px;'
       +'border-radius:6px;border:none;background:'+(on?'#fff':'transparent')+';color:'+(on?'#1F4D78':'#C8DCEE')+';cursor:pointer;min-height:30px">'+q[1]+'</button>';}).join('')
   +'</div>'
   +(VIEW==='money'?'<div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">'
   +'<span style="font-size:11px;color:#A8C4DD;margin-right:2px">Period</span>'
   +perBtn('12m','12 months')+perBtn('ytd','YTD')+perBtn('q','Quarter')+perBtn('m','Month')+'</div>':'')
   +'<div style="width:1px;height:26px;background:#3D6A96;flex:0 0 auto"></div>'
   +'<div style="font-size:11px;color:#A8C4DD;flex:0 0 auto;line-height:1.5">'
   +new Date().toLocaleDateString('en-ZA',{weekday:'short',day:'2-digit',month:'short',year:'numeric'})
   +'<br><span style="color:#7FA8CC">'+L.length+' live jobs &middot; '+R(bookV)+'</span></div></div>'
   +'<div style="display:flex;gap:6px;flex-wrap:wrap;padding-bottom:14px">'
   +buBtn('','All business units')+BUS.map(function(b){return buBtn(b,esc(b));}).join('')+'</div></div>'

   +(VIEW==='delivery'?rDeliveryView():kpis

   +'<div style="display:flex;flex-wrap:wrap;gap:13px;margin-bottom:18px">'
   +'<div style="flex:999 1 620px;min-width:0">'
   +dCard('Order intake against invoiced revenue',
      'Excl. VAT, with gross margin on the right axis',
      chart1+dFoot(gapNote),
      '<div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center">'
       +dLeg('#1F4D78','Intake')+dLeg('#29ABE2','Invoiced')+dLeg('#C8891A','Margin %',true)+'</div>')
   +'</div>'
   +'<div style="flex:1 1 300px;min-width:0">'
   +dCard('Order book ageing','Days since the order was received',ageBody)
   +'</div></div>'

   +'<div style="display:flex;flex-wrap:wrap;gap:13px;margin-bottom:18px">'
   +'<div style="flex:1 1 360px;min-width:0">'+dCard('Order book by business unit','Live value, with jobs past the client due date marked',buBody)+'</div>'
   +'<div style="flex:1 1 290px;min-width:0">'+dCard('Quote conversion','Won against quoted, by rand and by count',funBody)+'</div>'
   +'<div style="flex:1 1 290px;min-width:0">'+dCard('Debtor ageing','Invoiced and certified, not yet received',debtBody)+'</div>'
   +'</div>'

   +(dashBepOK()?'<div style="display:flex;flex-wrap:wrap;gap:13px;margin-bottom:18px">'
     +'<div style="flex:999 1 520px;min-width:0">'
     +dCard('Break-even',
        'Where this month\u2019s invoicing sits against the cost of keeping the doors open',
        dashBepBody())+'</div>'
     +'<div style="flex:1 1 300px;min-width:0">'
     +dCard('By business unit','Each unit against its own break-even this month',dashBepBU())
     +'</div></div>':'')

   +'<div style="display:flex;flex-wrap:wrap;gap:13px;margin-bottom:18px">'
   +'<div style="flex:999 1 560px;min-width:0">'
   +dCard('Tonnage out, day by day',
      'What each business unit put out, from the Work Instructions',
      dashDailyBody())
   +'</div>'
   +'<div style="flex:1 1 280px;min-width:0">'
   +dCard('Today','Tonnage booked against today\u2019s date',dashTodayBody())
   +'</div></div>'

   +'<div style="display:flex;flex-wrap:wrap;gap:13px;margin-bottom:18px">'
   +'<div style="flex:999 1 560px;min-width:0">'
   +dCard('Delivery performance',
      'Jobs delivered on or before the <b>first</b> promised date, not the date it was moved to',
      delBody+dFoot(dpts.length
        ?(otNow!==null&&otNow<85?'Still '+(85-otNow)+' points short of target. Measured against the first promise, so moving a date in the morning meeting does not quietly fix the number.'
          :'On or above target. Measured against the first promise, so a moved date cannot flatter the number.')
        :'Nothing has been delivered in this period yet. The number fills in as actual delivery dates are captured on the WIP.'),
      '<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">'+dLeg('#2E74B5','On time',true)+dLeg('#2F7A4F','Target 85%',true)+'</div>')
   +'</div>'
   +'<div style="flex:1 1 340px;min-width:0">'+dCard('Procurement pipeline','Where committed spend has got to, across live jobs',procBody)+'</div>'
   +'</div>'

   +dCard('Needs a decision this morning',
      'Ranked by what it costs to leave alone &mdash; value, age and how long since anything moved',
      attBody,
      '<button class="btn btn-sm" id="dashWip" style="flex:0 0 auto">Open the WIP</button>'));
}

function dashBind(){
  Array.prototype.forEach.call(document.querySelectorAll('.dper'),function(b){
    b.addEventListener('click',function(){dashPeriod=b.getAttribute('data-p');go('dash');});});
  Array.prototype.forEach.call(document.querySelectorAll('.dbu'),function(b){
    b.addEventListener('click',function(){dashBU=b.getAttribute('data-b')||'';go('dash');});});
  Array.prototype.forEach.call(document.querySelectorAll('.dview'),function(b){
    b.addEventListener('click',function(){dashView=b.getAttribute('data-v');go('dash');});});
  var w=document.getElementById('dashWip');
  if(w)w.addEventListener('click',function(){go('wip');});
}

function rLeads(){
  var lQ=leads.filter(function(l){return l.status==='Lead'&&l.quote_due<td();}).length;
  var pipe=leads.filter(function(l){return l.status==='Quoted';}).reduce(function(s,l){return s+(+l.quote_val||0);},0);
  return '<div class="kpis"><div class="kpi cn"><div class="kpi-l">Active leads</div><div class="kpi-v">'+leads.filter(function(l){return l.status!=='Moved';}).length+'</div></div><div class="kpi '+(lQ>0?'cr':'cg')+'"><div class="kpi-l">Overdue quotes</div><div class="kpi-v">'+lQ+'</div><div class="kpi-s">3-day SLA</div></div><div class="kpi cg"><div class="kpi-l">Won</div><div class="kpi-v">'+leads.filter(function(l){return l.status==='Won'||l.status==='Moved';}).length+'</div></div><div class="kpi cr"><div class="kpi-l">Lost</div><div class="kpi-v">'+leads.filter(function(l){return l.status==='Lost';}).length+'</div></div><div class="kpi cgo"><div class="kpi-l">Pipeline value</div><div class="kpi-v">'+R(pipe)+'</div></div></div>'
  +'<div class="card"><div class="card-hd"><h3>Leads &amp; quotes register</h3><div class="card-hd-r"><button class="btn btn-p btn-sm" id="addLeadBtn">+ Add lead</button><button class="btn btn-e" id="expLeadsBtn">&#8595; Excel</button></div></div>'
  +'<div class="toolbar"><input type="text" id="ls" placeholder="Search..."><select id="lbu"><option value="">All BUs</option>'+BUS.map(function(b){return '<option>'+b+'</option>';}).join('')+'</select><select id="lst"><option value="">All statuses</option><option>Lead</option><option>Quoted</option><option>Won</option><option>Lost</option></select></div>'
  +'<div class="tw"><table class="leadgrid"><thead><tr><th>Ref</th><th>Client</th><th>Description</th><th>BU</th><th>Quote due</th><th>SLA</th><th>Value</th><th>Status</th><th>Actions</th></tr></thead><tbody id="ltb"><tr><td colspan="9" class="empty">Loading...</td></tr></tbody></table></div></div>';
}

function fLeads(){
  var s=(document.getElementById('ls')||{}).value?document.getElementById('ls').value.toLowerCase():'';
  var bu=gv('lbu'),st=gv('lst');
  var f=leads.filter(function(l){
    if(l.status==='Moved')return false;
    if(s&&(l.client+l.ref+l.type+l.bu).toLowerCase().indexOf(s)<0)return false;
    if(bu&&l.bu!==bu)return false;
    if(st&&l.status!==st)return false;
    return true;
  });
  var tb=document.getElementById('ltb');if(!tb)return;
  if(!f.length){tb.innerHTML='<tr><td colspan="9" class="empty">No records match</td></tr>';return;}
  tb.innerHTML=f.map(function(l){
    var moveBtn=(l.status==='Quoted'||l.status==='Won')?'<button class="btn btn-won btn-sm" data-id="'+l.id+'" data-action="wonToOrder">&rarr; Order Book</button> ':'';
    return '<tr><td class="mono"><button class="btn-g" style="font-family:monospace;font-size:11px;font-weight:600;color:var(--navy);padding:2px 4px" data-ref="'+(l.ref||'')+'" data-action="openJob" data-from="leads" title="Open the costing sheet for this quote">'+l.ref+'</button></td><td class="cl" title="'+esc(l.client||'')+'">'+esc(l.client||'')+'</td><td class="ty" title="'+esc(l.type||'')+'">'+esc(l.type||'')+'</td><td><span class="badge b-bu">'+l.bu+'</span></td><td class="mono">'+fd(l.quote_due)+'</td><td>'+sla(l.quote_due,l.status)+'</td><td class="mono">'+(+l.quote_val>0?R(+l.quote_val):'TBD')+'</td><td>'+lbadge(l.status)+'</td><td>'+moveBtn+'<button class="btn-g" data-id="'+l.id+'" data-action="editLead">&#9998;</button><button class="btn-d" data-id="'+l.id+'" data-action="delLead">&#10005;</button></td></tr>';
  }).join('');
}

function rOrders(){
  var open=orders.filter(function(o){return !o.invoiced&&o.status!=='Cancelled';});
  var openV=open.reduce(function(s,o){return s+(+o.order_val||0);},0);
  var late=open.filter(function(o){return o.due<td();}).length;
  return '<div class="kpis"><div class="kpi cn"><div class="kpi-l">Open orders</div><div class="kpi-v">'+open.length+'</div></div><div class="kpi cgo"><div class="kpi-l">Order book value</div><div class="kpi-v">'+R(openV)+'</div></div><div class="kpi '+(late>0?'cr':'cg')+'"><div class="kpi-l">Overdue</div><div class="kpi-v">'+late+'</div><div class="kpi-s">Past due date</div></div><div class="kpi cg"><div class="kpi-l">Completed</div><div class="kpi-v">'+orders.filter(function(o){return o.status==='Completed';}).length+'</div></div>'
  +(function(){var cn=orders.filter(function(o){return o.status==='Cancelled';});if(!cn.length)return '';var cv=cn.reduce(function(s,o){return s+(+o.order_val||0);},0);return '<div class="kpi cr"><div class="kpi-l">Cancelled</div><div class="kpi-v">'+cn.length+'</div><div class="kpi-s">'+R(cv)+' lost</div></div>';})()
  +'</div>'
  +'<div class="card"><div class="card-hd"><h3>Order book register</h3><div class="card-hd-r"><button class="btn btn-p btn-sm" id="addOrderBtn">+ Add order</button><button class="btn btn-sm" id="addSubJobBtn" style="background:#f0fff4;color:#276749;border-color:#c6f6d5">+ Add sub-job</button><button class="btn btn-sm" id="sageImpBtn">&#8681; Import Sage POs</button><button class="btn btn-sm" id="sageInvBtn" style="background:#f0fff4;color:#276749;border-color:#c6f6d5">&#8681; Import Sage INV</button><button class="btn btn-e" id="expOrdersBtn">&#8595; Excel</button></div></div>'
  +'<div class="toolbar"><input type="text" id="os" placeholder="Search job, client, description or client PO..."><select id="obu"><option value="">All BUs</option>'+BUS.map(function(b){return '<option>'+b+'</option>';}).join('')+'</select><select id="ost"><option value="">All active</option><option>Open</option><option>In progress</option><option>On hold</option><option>Completed</option><option>Cancelled</option></select></div>'
  +'<div class="tw"><table class="ordgrid"><thead><tr><th>Job #</th><th>Client</th><th>Description</th><th>Client PO #</th><th>BU</th><th>Value</th><th>Due</th><th>SLA</th><th style="text-align:center">Drawings</th><th style="text-align:center">Mat %</th><th style="text-align:center">Lab %</th><th>Status</th><th>Notes</th><th>Actions</th></tr></thead><tbody id="otb"><tr><td colspan="14" class="empty">Loading...</td></tr></tbody></table></div></div>';
}

// ── CANCEL ORDER / RETURN TO QUOTING ─────────────────────────────────────────
function orderLinks(ref){
  var pos=spos.filter(function(p){return sameRef(p.job_ref,ref);});
  var jw=wis.filter(function(w){return sameRef(w.job_ref,ref);});
  var dw=drws.filter(function(d){return sameRef(d.job_ref,ref);});
  var pl=planr.filter(function(p){return sameRef(p.job_ref,ref);});
  var subs=orders.filter(function(o){return sameRef(o.master_ref,ref);});
  var matSpent=pos.reduce(function(s,p){return s+(+p.amount||0);},0);
  var labHrs=0;
  jw.forEach(function(w){
    var ld=jrows(w&&w.labour_data);
    ld.forEach(function(e){labHrs+=(+e.mon||0)+(+e.tue||0)+(+e.wed||0)+(+e.thu||0)+(+e.fri||0)+(+e.sat||0);});
  });
  return {pos:pos,wis:jw,drws:dw,planr:pl,subs:subs,matSpent:Math.round(matSpent),labHrs:labHrs,
          any:pos.length+jw.length+dw.length+pl.length+subs.length};
}

function linkSummary(L){
  var bits=[];
  if(L.pos.length)bits.push(L.pos.length+' supplier PO'+(L.pos.length!==1?'s':'')+' &mdash; '+R(L.matSpent));
  if(L.wis.length)bits.push(L.wis.length+' work instruction'+(L.wis.length!==1?'s':'')+' &mdash; '+L.labHrs+' hrs');
  if(L.drws.length)bits.push(L.drws.length+' drawing'+(L.drws.length!==1?'s':''));
  if(L.planr.length)bits.push('on the planner');
  if(L.subs.length)bits.push(L.subs.length+' sub-job'+(L.subs.length!==1?'s':''));
  return bits;
}

function oCancelOrder(id){
  var o=null;for(var i=0;i<orders.length;i++){if(orders[i].id===id){o=orders[i];break;}}
  if(!o)return;
  var L=orderLinks(o.ref);
  var bits=linkSummary(L);
  var isCancelled=o.status==='Cancelled';

  if(isCancelled){
    openM('<div class="mtitle">Reinstate order &mdash; '+o.ref+'</div>'
    +'<div style="background:#f4f6f9;border-radius:6px;padding:10px 13px;font-size:12px;margin-bottom:13px">'+o.client+' &nbsp;|&nbsp; '+o.bu+' &nbsp;|&nbsp; '+R(+o.order_val||0)+'</div>'
    +'<p style="font-size:12px;color:#718096;margin-bottom:13px">This will put '+o.ref+' back into the live order book. Any linked POs, WIs and drawings are untouched.</p>'
    +'<div class="mfr"><label>Reinstate with status</label><select id="coStatus"><option>Open</option><option>In progress</option><option>On hold</option></select></div>'
    +'<div class="mfoot"><button class="btn" id="coCancel">Close</button><button class="btn btn-p" id="coDo">Reinstate order</button></div>');
    document.getElementById('coCancel').addEventListener('click',closeM);
    document.getElementById('coDo').addEventListener('click',function(){
      dbPatch('orders','id=eq.'+id,{status:gv('coStatus'),cancel_reason:'',cancelled_date:null})
      .then(function(){closeM();return loadAll();}).then(function(){go('orders');toast(o.ref+' reinstated','s');}).catch(function(e){toast(e.message,'e');});
    });
    return;
  }

  openM('<div class="mtitle">Cancel order &mdash; '+o.ref+'</div>'
  +'<div style="background:#f4f6f9;border-radius:6px;padding:10px 13px;font-size:12px;margin-bottom:13px">'+o.client+' &nbsp;|&nbsp; '+o.bu+' &nbsp;|&nbsp; '+R(+o.order_val||0)+(o.client_po?' &nbsp;|&nbsp; PO '+o.client_po:'')+'</div>'
  +(bits.length?'<div style="background:#fffbeb;border:1px solid #fcd34d;border-radius:6px;padding:10px 13px;font-size:11px;color:#92400e;margin-bottom:13px"><strong>&#9888; This job already has activity against it</strong><div style="margin-top:5px;line-height:1.7">'+bits.join('<br>')+'</div><div style="margin-top:6px">Cancelling keeps all of it for the record. Costs already incurred stay visible in Job Costing.</div></div>':'')
  +'<div class="mfr"><label>Reason for cancellation</label><select id="coReasonSel" onchange="coToggleOther()"><option>Client cancelled</option><option>Client postponed indefinitely</option><option>Lost to competitor</option><option>Scope withdrawn</option><option>Raised in error</option><option value="Other">Other &mdash; specify</option></select></div>'
  +'<div class="mfr" id="coOtherBox" style="display:none"><label>Specify reason</label><input id="coOther" placeholder="Reason"></div>'
  +'<div class="mfr"><label>Date cancelled</label><input type="date" id="coDate" value="'+td()+'"></div>'
  +'<div style="background:#ebf4ff;border:1px solid #bee3f8;border-radius:6px;padding:9px 12px;font-size:11px;color:#1e3a5f;margin-bottom:11px">The order stays in the system marked Cancelled. It drops out of the order book value, overdue counts and dashboard figures, but nothing is deleted.</div>'
  +'<div class="mfoot"><button class="btn" id="coCancel">Keep order</button><button class="btn btn-del" id="coDo">Cancel this order</button></div>');

  document.getElementById('coCancel').addEventListener('click',closeM);
  document.getElementById('coDo').addEventListener('click',function(){
    var sel=gv('coReasonSel');
    var reason=sel==='Other'?(gv('coOther')||'Other'):sel;
    dbPatch('orders','id=eq.'+id,{status:'Cancelled',cancel_reason:reason,cancelled_date:fmtD(gv('coDate'))})
    .then(function(){closeM();return loadAll();}).then(function(){go('orders');toast(o.ref+' cancelled','s');}).catch(function(e){toast(e.message,'e');});
  });
}

function coToggleOther(){
  var b=document.getElementById('coOtherBox');
  if(b)b.style.display=gv('coReasonSel')==='Other'?'block':'none';
}

function oReturnToQuote(id){
  var o=null;for(var i=0;i<orders.length;i++){if(orders[i].id===id){o=orders[i];break;}}
  if(!o)return;
  if(o.master_ref){toast('Sub-jobs cannot be returned to quoting — delete the sub-job instead','e');return;}
  var L=orderLinks(o.ref);
  var bits=linkSummary(L);

  // Is there a matching lead to restore?
  var lead=null;
  for(var j=0;j<leads.length;j++){
    if(leads[j].ref&&leads[j].ref.trim().toLowerCase()===String(o.ref).trim().toLowerCase()){lead=leads[j];break;}
  }

  openM('<div class="mtitle">Return to quoting &mdash; '+o.ref+'</div>'
  +'<div style="background:#f4f6f9;border-radius:6px;padding:10px 13px;font-size:12px;margin-bottom:13px">'+o.client+' &nbsp;|&nbsp; '+o.bu+' &nbsp;|&nbsp; '+R(+o.order_val||0)+'</div>'
  +'<p style="font-size:12px;color:#718096;margin-bottom:12px">This moves '+o.ref+' out of the Order Book and back into New Business so it can be re-quoted. The MM number stays the same.</p>'
  +(L.subs.length?'<div style="background:#fff5f5;border:1px solid #fed7d7;border-radius:6px;padding:10px 13px;font-size:11px;color:#9b1c1c;margin-bottom:13px"><strong>&#9888; This job has '+L.subs.length+' sub-job'+(L.subs.length!==1?'s':'')+'</strong><div style="margin-top:4px">Remove the sub-jobs first, or cancel the order instead.</div></div>':'')
  +(bits.length&&!L.subs.length?'<div style="background:#fffbeb;border:1px solid #fcd34d;border-radius:6px;padding:10px 13px;font-size:11px;color:#92400e;margin-bottom:13px"><strong>&#9888; Work has already been booked against this job</strong><div style="margin-top:5px;line-height:1.7">'+bits.join('<br>')+'</div><div style="margin-top:6px">These records stay linked to '+o.ref+' but will have no order behind them. If real cost has been incurred, <strong>cancel the order instead</strong> so the history stays intact.</div></div>':'')
  +'<div class="mfr"><label>Return with lead status</label><select id="rqStatus"><option value="Quoted">Quoted &mdash; awaiting client decision</option><option value="Lead">Lead &mdash; needs re-quoting</option></select></div>'
  +'<div class="mfr"><label>Note (optional)</label><input id="rqNote" placeholder="e.g. Client revised scope, re-quote required"></div>'
  +'<div style="font-size:11px;color:#718096;margin-bottom:11px">'+(lead?'The original lead record will be restored.':'A new lead will be created from this order’s details.')+'</div>'
  +'<div class="mfoot"><button class="btn" id="rqCancel">Cancel</button><button class="btn btn-p" id="rqDo"'+(L.subs.length?' disabled style="opacity:.4;cursor:not-allowed"':'')+'>Return to New Business</button></div>');

  document.getElementById('rqCancel').addEventListener('click',closeM);
  if(L.subs.length)return;

  document.getElementById('rqDo').addEventListener('click',function(){
    var st=gv('rqStatus');
    var note=gv('rqNote');
    var p;
    if(lead){
      var ln=(lead.notes||'');
      if(note)ln=(ln?ln+' | ':'')+'Returned from Order Book '+td()+': '+note;
      p=dbPatch('leads','id=eq.'+lead.id,{status:st,notes:ln,quote_val:+o.order_val||0});
    }else{
      p=dbPost('leads',{ref:o.ref,client:o.client,bu:o.bu,type:o.type||'',contact:'',
        received:o.received||td(),quote_due:td(),status:st,quote_val:+o.order_val||0,
        notes:'Returned from Order Book '+td()+(note?': '+note:'')});
    }
    p.then(function(){
      return dbDel('orders','id=eq.'+id);
    }).then(function(){
      closeM();return loadAll();
    }).then(function(){
      go('leads');toast(o.ref+' returned to New Business','s');
    }).catch(function(e){toast(e.message,'e');});
  });
}

// ── PROJECTS / TENDER CONTRACTS ──────────────────────────────────────────────
var SI_STATUS=['Received','Priced','Submitted','Approved','Rejected'];
var SI_SB={'Received':'background:#fffbeb;color:#92400e;border-color:#fcd34d','Priced':'background:#ebf4ff;color:#1e3a5f;border-color:#bee3f8','Submitted':'background:#faf5ff;color:#44337a;border-color:#d6bcfa','Approved':'background:#f0fff4;color:#276749;border-color:#c6f6d5','Rejected':'background:#fff5f5;color:#9b1c1c;border-color:#fed7d7'};
function siBadge(s){return '<span class="badge" style="'+(SI_SB[s]||SI_SB.Received)+'">'+s+'</span>';}

var CLAIM_STATUS=['Draft','Submitted','Certified','Paid'];
var CLAIM_SB={'Draft':'background:#f7fafc;color:#4a5568;border-color:#e2e8f0','Submitted':'background:#fffbeb;color:#92400e;border-color:#fcd34d','Certified':'background:#ebf4ff;color:#1e3a5f;border-color:#bee3f8','Paid':'background:#f0fff4;color:#276749;border-color:#c6f6d5'};
function claimBadge(s){return '<span class="badge" style="'+(CLAIM_SB[s]||CLAIM_SB.Draft)+'">'+s+'</span>';}

var curProj=null;

function projOrders(ref){return orders.filter(function(o){return sameRef(o.project_ref,ref);});}
function projSIs(ref){return sis.filter(function(s){return sameRef(s.proj_ref,ref);});}
function projClaims(ref){return pclaims.filter(function(c){return sameRef(c.proj_ref,ref);}).sort(function(a,b){return (+a.claim_no||0)-(+b.claim_no||0);});}

// Actual cost to date across every job on the project
function projActualCost(ref){
  var jobs=projOrders(ref);
  var mat=0,lab=0,hrs=0,tons=0;
  jobs.forEach(function(o){
    mat+=spos.filter(function(p){return sameRef(p.job_ref,o.ref);}).reduce(function(s,p){return s+(+p.amount||0);},0);
    wis.filter(function(w){return sameRef(w.job_ref,o.ref);}).forEach(function(w){
      var ld=jrows(w&&w.labour_data);
      ld.forEach(function(e){
        if(!e.emp)return;
        var h=(+e.mon||0)+(+e.tue||0)+(+e.wed||0)+(+e.thu||0)+(+e.fri||0)+(+e.sat||0);
        var rt=0;for(var i=0;i<lrates.length;i++){if(lrates[i].emp_name===e.emp){rt=+lrates[i].rate||0;break;}}
        hrs+=h;lab+=h*rt;tons+=(+e.kg||0);
      });
      var sd=jrows(w&&w.standing_data);
      sd.forEach(function(e){
        if(!e.emp)return;
        var h=(+e.mon||0)+(+e.tue||0)+(+e.wed||0)+(+e.thu||0)+(+e.fri||0)+(+e.sat||0);
        var rt=0;for(var i=0;i<lrates.length;i++){if(lrates[i].emp_name===e.emp){rt=+lrates[i].rate||0;break;}}
        lab+=h*rt;
      });
    });
  });
  return {mat:Math.round(mat),lab:Math.round(lab),total:Math.round(mat+lab),hrs:Math.round(hrs*10)/10,kg:Math.round(tons),jobs:jobs.length};
}

// The whole earned-value picture for a project
function projMetrics(p){
  var ref=p.proj_ref;
  var ac=projActualCost(ref);
  var si=projSIs(ref);
  var apprSI=si.filter(function(s){return s.status==='Approved';});
  var pendSI=si.filter(function(s){return s.status==='Received'||s.status==='Priced'||s.status==='Submitted';});

  var siVal=apprSI.reduce(function(s,x){return s+(num(x.value)||0);},0);
  var siCost=apprSI.reduce(function(s,x){return s+(+x.cost_est||0);},0);
  var siTons=apprSI.reduce(function(s,x){return s+(+x.tonnage||0);},0);
  var pendVal=pendSI.reduce(function(s,x){return s+(num(x.value)||0);},0);
  var pendCost=pendSI.reduce(function(s,x){return s+(+x.cost_est||0);},0);

  // Contract and budget grow with approved SIs
  var contract=(+p.contract_value||0)+siVal;
  var budget=(+p.budget_cost||0)+siCost;
  var totTons=(+p.total_tonnage||0)+siTons;

  var pct=totTons>0?Math.min(1,ac.kg/totTons):0;
  var ev=budget*pct;                                  // earned value
  var cpi=ac.total>0?ev/ac.total:(ev>0?99:0);         // cost performance index
  var eac=cpi>0?budget/cpi:budget;                    // forecast final cost
  var fcMargin=contract-eac;
  var fcMarginPct=contract>0?fcMargin/contract*100:0;
  var planMargin=contract-budget;
  var planMarginPct=contract>0?planMargin/contract*100:0;

  // Claims and cash
  var cl=projClaims(ref);
  var claimed=cl.reduce(function(s,c){return s+(+c.value_claimed||0);},0);
  var certified=cl.filter(function(c){return c.status==='Certified'||c.status==='Paid';}).reduce(function(s,c){return s+(+c.value_certified||0);},0);
  var paid=cl.filter(function(c){return c.status==='Paid';}).reduce(function(s,c){return s+(+c.value_certified||0);},0);
  var retention=cl.reduce(function(s,c){return s+(+c.retention_held||0);},0);
  var outstanding=certified-paid;
  var uncertified=claimed-certified;

  return {ac:ac,contract:contract,budget:budget,totTons:totTons,pct:pct,ev:Math.round(ev),
          cpi:cpi,eac:Math.round(eac),fcMargin:Math.round(fcMargin),fcMarginPct:fcMarginPct,
          planMargin:Math.round(planMargin),planMarginPct:planMarginPct,
          siVal:siVal,siCost:siCost,pendVal:pendVal,pendCost:pendCost,pendCount:pendSI.length,
          baseContract:+p.contract_value||0,baseBudget:+p.budget_cost||0,
          claimed:claimed,certified:certified,paid:paid,retention:retention,
          outstanding:outstanding,uncertified:uncertified,claims:cl.length,
          unbilled:Math.round(ev>0?(contract*pct)-claimed:0)};
}

function cpiColour(c){return c>=1?'#276749':c>=0.9?'#d97706':'#c53030';}

function rProjects(){
  if(curProj)return rProjectDetail();
  var act=projects.filter(function(p){return p.status==='Active';});
  var tv=act.reduce(function(s,p){return s+projMetrics(p).contract;},0);
  var atRisk=act.filter(function(p){var m=projMetrics(p);return m.cpi>0&&m.cpi<0.95&&m.ac.total>0;});
  var totRet=act.reduce(function(s,p){return s+projMetrics(p).retention;},0);
  var totOut=act.reduce(function(s,p){return s+projMetrics(p).outstanding;},0);

  var rows=projects.map(function(p){
    var m=projMetrics(p);
    var hasCost=m.ac.total>0;
    return '<tr'+(p.status!=='Active'?' style="opacity:.55"':'')+'>'
    +'<td class="mono"><button class="btn-g" style="font-family:monospace;font-size:11px;font-weight:700;color:var(--navy);padding:2px 4px" data-id="'+p.id+'" data-action="openProj">'+p.proj_ref+'</button></td>'
    +'<td style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+(p.name||'')+'">'+(p.name||'—')+'</td>'
    +'<td>'+(p.client||'—')+'</td>'
    +'<td style="text-align:center;font-family:monospace">'+m.ac.jobs+'</td>'
    +'<td class="mono">'+R(m.contract)+(m.siVal?'<div style="font-size:9px;color:#276749">+'+R(m.siVal)+' SI</div>':'')+'</td>'
    +'<td style="text-align:center;font-family:monospace;font-weight:600">'+Math.round(m.pct*100)+'%</td>'
    +'<td class="mono">'+R(m.ac.total)+'</td>'
    +'<td style="text-align:center;font-family:monospace;font-weight:700;color:'+(hasCost?cpiColour(m.cpi):'#cbd5e0')+'">'+(hasCost?m.cpi.toFixed(2):'—')+'</td>'
    +'<td class="mono" style="font-weight:600;color:'+(m.fcMargin>=0?'#276749':'#c53030')+'">'+(hasCost?R(m.fcMargin):'—')+(hasCost?'<div style="font-size:9px;color:#718096">'+m.fcMarginPct.toFixed(1)+'%</div>':'')+'</td>'
    +'<td>'+(p.status==='Active'?'<span class="badge b-open">Active</span>':p.status==='Complete'?'<span class="badge b-done">Complete</span>':'<span class="badge b-inv">'+p.status+'</span>')+'</td>'
    +'<td style="white-space:nowrap"><button class="btn-g" style="padding:2px 3px" data-id="'+p.id+'" data-action="editProj">&#9998;</button><button class="btn-d" style="padding:2px 3px" data-id="'+p.id+'" data-action="delProj">&#10005;</button></td>'
    +'</tr>';
  }).join('');

  return '<div class="kpis">'
  +'<div class="kpi cn"><div class="kpi-l">Active projects</div><div class="kpi-v">'+act.length+'</div></div>'
  +'<div class="kpi cgo"><div class="kpi-l">Contract value</div><div class="kpi-v">'+R(tv)+'</div><div class="kpi-s">Incl. approved SIs</div></div>'
  +'<div class="kpi '+(atRisk.length?'cr':'cg')+'"><div class="kpi-l">Overrunning</div><div class="kpi-v">'+atRisk.length+'</div><div class="kpi-s">CPI below 0.95</div></div>'
  +'<div class="kpi '+(totOut>0?'ca':'cg')+'"><div class="kpi-l">Certified unpaid</div><div class="kpi-v">'+R(totOut)+'</div></div>'
  +'<div class="kpi cb"><div class="kpi-l">Retention held</div><div class="kpi-v">'+R(totRet)+'</div><div class="kpi-s">Earned, not banked</div></div>'
  +'</div>'
  +'<div class="card"><div class="card-hd"><h3>Project register</h3><div class="card-hd-r"><button class="btn btn-p btn-sm" id="addProjBtn">+ New project</button></div></div>'
  +'<div class="tw tw-compact"><table><thead><tr>'
  +'<th style="width:92px">Project</th><th>Name</th><th style="width:120px">Client</th>'
  +'<th style="width:40px;text-align:center">Jobs</th><th style="width:104px">Contract</th>'
  +'<th style="width:54px;text-align:center">Prog</th><th style="width:96px">Cost to date</th>'
  +'<th style="width:46px;text-align:center">CPI</th><th style="width:100px">Forecast margin</th>'
  +'<th style="width:76px">Status</th><th style="width:52px">Actions</th>'
  +'</tr></thead><tbody>'+(rows||'<tr><td colspan="11" class="empty">No projects yet — click <strong>+ New project</strong> to set one up</td></tr>')+'</tbody></table></div></div>';
}

function rProjectDetail(){
  var p=curProj;
  var m=projMetrics(p);
  var jobs=projOrders(p.proj_ref);
  var si=projSIs(p.proj_ref);
  var cl=projClaims(p.proj_ref);
  var hasCost=m.ac.total>0;

  function tile(lbl,val,sub,col,bord){
    return '<div style="background:#fff;border:1.5px solid '+(bord||'var(--border)')+';border-radius:8px;padding:12px"><div style="font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em;margin-bottom:4px">'+lbl+'</div><div style="font-size:19px;font-weight:700;font-family:monospace'+(col?';color:'+col:'')+'">'+val+'</div>'+(sub?'<div style="font-size:10px;color:#718096;margin-top:2px">'+sub+'</div>':'')+'</div>';
  }
  function bar(pct,col){
    var w=Math.min(Math.max(pct,0),100);
    return '<div style="background:#f0f2f5;border-radius:4px;height:7px;width:100%;margin-top:5px"><div style="background:'+col+';width:'+w+'%;height:7px;border-radius:4px"></div></div>';
  }

  // Jobs table
  var jobRows=jobs.map(function(o){
    var mat=spos.filter(function(x){return sameRef(x.job_ref,o.ref);}).reduce(function(s,x){return s+(+x.amount||0);},0);
    var lab=0,kg=0;
    wis.filter(function(w){return sameRef(w.job_ref,o.ref);}).forEach(function(w){
      var ld=jrows(w&&w.labour_data);
      ld.forEach(function(e){
        if(!e.emp)return;
        var h=(+e.mon||0)+(+e.tue||0)+(+e.wed||0)+(+e.thu||0)+(+e.fri||0)+(+e.sat||0);
        var rt=0;for(var i=0;i<lrates.length;i++){if(lrates[i].emp_name===e.emp){rt=+lrates[i].rate||0;break;}}
        lab+=h*rt;kg+=(+e.kg||0);
      });
    });
    return '<tr><td class="mono" style="font-weight:600">'+o.ref+'</td>'
    +'<td><span class="badge b-bu">'+o.bu+'</span></td>'
    +'<td style="max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+(o.type||o.notes||'—')+'</td>'
    +'<td class="mono">'+R(+o.order_val||0)+'</td>'
    +'<td class="mono">'+R(mat)+'</td>'
    +'<td class="mono">'+R(lab)+'</td>'
    +'<td style="text-align:center;font-family:monospace">'+(kg?Math.round(kg).toLocaleString('en-ZA'):'—')+'</td>'
    +'<td>'+obadge(o.status)+'</td></tr>';
  }).join('');

  // SI table
  var siRows=si.map(function(s){
    var marg=(num(s.value)||0)-(+s.cost_est||0);
    var mp=(num(s.value)||0)>0?marg/(num(s.value))*100:0;
    return '<tr><td class="mono" style="font-weight:600">'+(s.si_ref||'—')+'</td>'
    +'<td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+(s.description||'')+'">'+(s.description||'—')+'</td>'
    +'<td class="mono" style="font-size:10px">'+fd(s.date_received)+'</td>'
    +'<td class="mono">'+R(num(s.value)||0)+'</td>'
    +'<td class="mono" style="color:#718096">'+R(+s.cost_est||0)+'</td>'
    +'<td class="mono" style="font-weight:600;color:'+(marg>=0?'#276749':'#c53030')+'">'+R(marg)+(s.value?'<div style="font-size:9px;color:#718096">'+mp.toFixed(0)+'%</div>':'')+'</td>'
    +'<td style="text-align:center;font-family:monospace">'+((+s.tonnage||0)?Math.round(+s.tonnage).toLocaleString('en-ZA'):'—')+'</td>'
    +'<td>'+siBadge(s.status||'Received')+'</td>'
    +'<td style="white-space:nowrap"><button class="btn-g" style="padding:2px 3px" data-id="'+s.id+'" data-action="editSI">&#9998;</button><button class="btn-d" style="padding:2px 3px" data-id="'+s.id+'" data-action="delSI">&#10005;</button></td></tr>';
  }).join('');

  // Claims table
  var clRows=cl.map(function(c){
    var diff=(+c.value_certified||0)-(+c.value_claimed||0);
    var cert=c.status==='Certified'||c.status==='Paid';
    return '<tr><td style="text-align:center;font-family:monospace;font-weight:700">'+(c.claim_no||'—')+'</td>'
    +'<td class="mono" style="font-size:10px">'+fd(c.period_end)+'</td>'
    +'<td class="mono">'+R(+c.value_claimed||0)+'</td>'
    +'<td class="mono">'+(cert?R(+c.value_certified||0):'<span style="color:#cbd5e0">—</span>')+(cert&&diff?'<div style="font-size:9px;color:'+(diff<0?'#c53030':'#276749')+'">'+(diff>0?'+':'')+R(diff)+'</div>':'')+'</td>'
    +'<td class="mono" style="color:#718096">'+R(+c.retention_held||0)+'</td>'
    +'<td class="mono" style="font-size:10px">'+fd(c.date_submitted)+'</td>'
    +'<td class="mono" style="font-size:10px">'+fd(c.date_paid)+'</td>'
    +'<td>'+claimBadge(c.status||'Draft')+'</td>'
    +'<td style="white-space:nowrap"><button class="btn-g" style="padding:2px 3px" data-id="'+c.id+'" data-action="editClaim">&#9998;</button><button class="btn-d" style="padding:2px 3px" data-id="'+c.id+'" data-action="delClaim">&#10005;</button></td></tr>';
  }).join('');

  return '<div class="card"><div class="card-hd" style="background:var(--navy)">'
  +'<h3 style="color:#fff">'+p.proj_ref+' &mdash; '+(p.name||'')+'</h3>'
  +'<div class="card-hd-r"><button class="btn btn-sm" id="projBackBtn">&larr; All projects</button><button class="btn btn-sm" id="projEditBtn" style="background:var(--gold);color:var(--navy);border-color:var(--gold);font-weight:600">&#9998; Edit project</button></div></div>'
  +'<div style="background:#f4f6f9;padding:10px 14px;font-size:12px;display:flex;gap:22px;flex-wrap:wrap;border-bottom:1px solid var(--border)">'
  +'<span><strong>Client:</strong> '+(p.client||'—')+'</span>'
  +'<span><strong>Entity:</strong> '+(p.entity||'MMSS')+'</span>'
  +(p.tender_ref?'<span><strong>Tender:</strong> '+p.tender_ref+'</span>':'')
  +'<span><strong>Period:</strong> '+fd(p.start_date)+' &rarr; '+fd(p.end_date)+'</span>'
  +'<span><strong>Retention:</strong> '+(+p.retention_pct||0)+'%</span>'
  +'</div>'

  // Earned value block
  +'<div style="padding:14px;background:#f8fafc;border-bottom:1px solid var(--border)">'
  +'<div style="font-size:10px;font-weight:700;color:var(--navy);text-transform:uppercase;letter-spacing:.07em;margin-bottom:9px">Cost performance</div>'
  +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(142px,1fr));gap:10px">'
  +tile('Contract value',R(m.contract),m.siVal?'Base '+R(m.baseContract)+' + SI '+R(m.siVal):'Tender value')
  +tile('Progress',Math.round(m.pct*100)+'%',Math.round(m.ac.kg).toLocaleString('en-ZA')+' of '+Math.round(m.totTons).toLocaleString('en-ZA')+' kg')
  +tile('Earned value',R(m.ev),'Budget &times; progress')
  +tile('Actual cost',R(m.ac.total),'Mat '+R(m.ac.mat)+' &middot; Lab '+R(m.ac.lab))
  +tile('Cost performance',hasCost?m.cpi.toFixed(2):'—',hasCost?(m.cpi>=1?'R1 buys R'+m.cpi.toFixed(2):'R1 of work costs R'+(1/m.cpi).toFixed(2)):'No cost booked',hasCost?cpiColour(m.cpi):'#cbd5e0',hasCost&&m.cpi<0.95?'#fed7d7':null)
  +tile('Forecast final cost',hasCost?R(m.eac):R(m.budget),'Budget '+R(m.budget))
  +tile('Forecast margin',hasCost?R(m.fcMargin):R(m.planMargin),(hasCost?m.fcMarginPct:m.planMarginPct).toFixed(1)+'% &middot; planned '+m.planMarginPct.toFixed(1)+'%',(hasCost?m.fcMargin:m.planMargin)>=0?'#276749':'#c53030',hasCost&&m.fcMargin<0?'#fed7d7':null)
  +'</div>'
  +'<div style="margin-top:10px"><div style="display:flex;justify-content:space-between;font-size:10px;color:#718096;margin-bottom:2px"><span>Progress '+Math.round(m.pct*100)+'%</span><span>Budget spent '+(m.budget>0?Math.round(m.ac.total/m.budget*100):0)+'%</span></div>'
  +bar(m.pct*100,'#276749')
  +bar(m.budget>0?m.ac.total/m.budget*100:0,m.budget>0&&m.ac.total/m.budget>m.pct?'#c53030':'#3182ce')
  +'</div>'
  +(hasCost&&m.cpi<0.95?'<div style="background:#fff5f5;border:1px solid #fed7d7;border-radius:6px;padding:10px 13px;margin-top:11px;font-size:11px;color:#9b1c1c"><strong>&#9888; Running over.</strong> At '+Math.round(m.pct*100)+'% complete you have spent '+R(m.ac.total)+' against '+R(m.ev)+' of earned value. If nothing changes the job finishes at '+R(m.eac)+' &mdash; '+(m.fcMargin<0?'a loss of '+R(Math.abs(m.fcMargin)):'a margin of '+R(m.fcMargin)+' instead of the '+R(m.planMargin)+' tendered')+'.</div>':'')
  +(m.pendCount?'<div style="background:#fffbeb;border:1px solid #fcd34d;border-radius:6px;padding:10px 13px;margin-top:9px;font-size:11px;color:#92400e"><strong>&#9888; '+m.pendCount+' site instruction'+(m.pendCount!==1?'s':'')+' not yet approved</strong> &mdash; '+R(m.pendVal)+' of work at risk, '+R(m.pendCost)+' of cost already exposed. Chase approval before the work is done.</div>':'')
  +'</div>'

  // Cash block
  +'<div style="padding:14px;border-bottom:1px solid var(--border)">'
  +'<div style="font-size:10px;font-weight:700;color:var(--navy);text-transform:uppercase;letter-spacing:.07em;margin-bottom:9px">Cash position</div>'
  +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(142px,1fr));gap:10px">'
  +tile('Work done, unclaimed',R(Math.max(0,m.unbilled)),'Value earned not yet claimed',m.unbilled>0?'#d97706':null)
  +tile('Claimed',R(m.claimed),m.claims+' claim'+(m.claims!==1?'s':''))
  +tile('Certified',R(m.certified),m.uncertified>0?R(m.uncertified)+' in dispute':'All claims certified',m.uncertified>0?'#d97706':null)
  +tile('Certified unpaid',R(m.outstanding),'Awaiting payment',m.outstanding>0?'#d97706':'#276749')
  +tile('Retention held',R(m.retention),(+p.retention_pct||0)+'% &mdash; earned, not banked','#3182ce')
  +'</div></div>'

  // Jobs
  +'<div style="padding:11px 14px;font-size:12px;font-weight:600;color:var(--navy);background:#fafbfc;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center">'
  +'<span>Jobs on this project ('+jobs.length+')</span>'
  +'<button class="btn btn-sm" id="linkJobBtn">+ Link a job</button></div>'
  +'<div class="tw tw-compact"><table><thead><tr><th style="width:84px">Job #</th><th style="width:94px">BU</th><th>Description</th><th style="width:94px">Value</th><th style="width:94px">Materials</th><th style="width:94px">Labour</th><th style="width:66px;text-align:center">KG</th><th style="width:78px">Status</th></tr></thead><tbody>'
  +(jobRows||'<tr><td colspan="8" class="empty">No jobs linked yet &mdash; link MM numbers to roll their costs into this project</td></tr>')+'</tbody></table></div>'

  // Site instructions
  +'<div style="padding:11px 14px;font-size:12px;font-weight:600;color:var(--navy);background:#fafbfc;border-top:1px solid var(--border);border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center">'
  +'<span>Site instructions ('+si.length+')</span>'
  +'<button class="btn btn-sm" id="addSIBtn">+ New SI</button></div>'
  +'<div class="tw tw-compact"><table><thead><tr><th style="width:84px">SI ref</th><th>Description</th><th style="width:66px">Received</th><th style="width:94px">Value</th><th style="width:94px">Est. cost</th><th style="width:88px">Margin</th><th style="width:60px;text-align:center">KG</th><th style="width:86px">Status</th><th style="width:52px">Actions</th></tr></thead><tbody>'
  +(siRows||'<tr><td colspan="9" class="empty">No site instructions recorded</td></tr>')+'</tbody></table></div>'

  // Claims
  +'<div style="padding:11px 14px;font-size:12px;font-weight:600;color:var(--navy);background:#fafbfc;border-top:1px solid var(--border);border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center">'
  +'<span>Progress claims ('+cl.length+')</span>'
  +'<button class="btn btn-sm" id="addClaimBtn">+ New claim</button></div>'
  +'<div class="tw tw-compact"><table><thead><tr><th style="width:44px;text-align:center">No</th><th style="width:72px">Period end</th><th style="width:100px">Claimed</th><th style="width:100px">Certified</th><th style="width:90px">Retention</th><th style="width:70px">Submitted</th><th style="width:70px">Paid</th><th style="width:80px">Status</th><th style="width:52px">Actions</th></tr></thead><tbody>'
  +(clRows||'<tr><td colspan="9" class="empty">No claims submitted</td></tr>')+'</tbody></table></div>'
  +'</div>';
}

// ── FORMS ────────────────────────────────────────────────────────────────────
function oProj(id){
  var p=id?(function(){for(var i=0;i<projects.length;i++){if(projects[i].id===id)return projects[i];}return null;})():null;
  openM('<div class="mtitle">'+(id?'Edit project':'New project')+'</div>'
  +'<div class="f2"><div class="mfr"><label>Project reference</label><input id="pjRef" value="'+(p?p.proj_ref||'':'')+'" placeholder="e.g. PRJ-2026-01"></div><div class="mfr"><label>Entity</label><select id="pjEntity"><option'+(p&&p.entity==='MMSS'?' selected':'')+'>MMSS</option><option'+(p&&p.entity==='Bokamoso'?' selected':'')+'>Bokamoso</option></select></div></div>'
  +'<div class="mfr"><label>Project name</label><input id="pjName" value="'+(p?(p.name||'').replace(/"/g,'&quot;'):'')+'"></div>'
  +'<div class="f2"><div class="mfr"><label>Client</label><input id="pjClient" value="'+(p?(p.client||'').replace(/"/g,'&quot;'):'')+'"></div><div class="mfr"><label>Tender reference</label><input id="pjTender" value="'+(p?p.tender_ref||'':'')+'"></div></div>'
  +'<div style="background:#f4f6f9;border-radius:8px;padding:12px;margin-bottom:11px">'
  +'<div style="font-size:10px;font-weight:700;color:var(--navy);text-transform:uppercase;letter-spacing:.07em;margin-bottom:8px">Tender figures</div>'
  +'<div class="f2"><div class="mfr"><label>Contract value (R)</label><input type="text" inputmode="decimal" id="pjVal" value="'+(p?+p.contract_value||0:0)+'" oninput="pjCalc()"></div><div class="mfr"><label>Budget cost (R)</label><input type="text" inputmode="decimal" id="pjBud" value="'+(p?+p.budget_cost||0:0)+'" oninput="pjCalc()"></div></div>'
  +'<div class="f2"><div class="mfr"><label>Total contract tonnage (kg)</label><input type="text" inputmode="decimal" id="pjTons" value="'+(p?+p.total_tonnage||0:0)+'"></div><div class="mfr"><label>Retention (%)</label><input type="text" inputmode="decimal" id="pjRet" value="'+(p?+p.retention_pct||0:0)+'" min="0" max="100" step="0.5"></div></div>'
  +'<div style="font-size:11px;color:#718096">Planned margin: <strong id="pjMarg" style="color:var(--navy)">—</strong></div>'
  +'</div>'
  +'<div class="f2"><div class="mfr"><label>Start date</label><input type="date" id="pjStart" value="'+(p?p.start_date||'':td())+'"></div><div class="mfr"><label>End date</label><input type="date" id="pjEnd" value="'+(p?p.end_date||'':'')+'"></div></div>'
  +'<div class="f2"><div class="mfr"><label>Status</label><select id="pjStatus">'+['Active','On hold','Complete','Cancelled'].map(function(s){return '<option'+(p&&p.status===s?' selected':'')+'>'+s+'</option>';}).join('')+'</select></div><div class="mfr"><label>Notes</label><input id="pjNotes" value="'+(p?(p.notes||'').replace(/"/g,'&quot;'):'')+'"></div></div>'
  +'<div class="mfoot"><button class="btn" id="pjCancel">Cancel</button><button class="btn btn-p" id="pjSave">'+(id?'Update':'Create project')+'</button></div>');
  setTimeout(pjCalc,40);
  document.getElementById('pjCancel').addEventListener('click',closeM);
  document.getElementById('pjSave').addEventListener('click',function(){
    var ref=gv('pjRef').trim();
    if(!ref){toast('Please enter a project reference','e');return;}
    if(!id){
      for(var i=0;i<projects.length;i++){if(sameRef(projects[i].proj_ref,ref)){toast('Project '+ref+' already exists','e');return;}}
    }
    var b={proj_ref:ref,name:gv('pjName'),client:gv('pjClient'),tender_ref:gv('pjTender'),entity:gv('pjEntity'),
      contract_value:gvn('pjVal'),budget_cost:gvn('pjBud'),total_tonnage:gvn('pjTons'),
      retention_pct:gvn('pjRet'),start_date:fmtD(gv('pjStart')),end_date:fmtD(gv('pjEnd')),
      status:gv('pjStatus'),notes:gv('pjNotes')};
    var pr=id?dbPatch('projects','id=eq.'+id,b):dbPost('projects',b);
    pr.then(function(){closeM();return loadAll();}).then(function(){
      if(curProj&&curProj.id===id){for(var i=0;i<projects.length;i++){if(projects[i].id===id)curProj=projects[i];}}
      go('projects');toast('Project saved','s');
    }).catch(function(e){toast(e.message,'e');});
  });
}

function pjCalc(){
  var v=gvn('pjVal'),b=gvn('pjBud');
  var m=v-b, pc=v>0?m/v*100:0;
  var el=document.getElementById('pjMarg');
  if(el){el.textContent=R(m)+' ('+pc.toFixed(1)+'%)';el.style.color=m>=0?'#276749':'#c53030';}
}

function oSI(id){
  if(!curProj)return;
  var s=id?(function(){for(var i=0;i<sis.length;i++){if(sis[i].id===id)return sis[i];}return null;})():null;
  var jobs=projOrders(curProj.proj_ref);
  var jobOpts='<option value="">— Not yet allocated —</option>'+jobs.map(function(o){return '<option value="'+o.ref+'"'+(s&&s.job_ref===o.ref?' selected':'')+'>'+o.ref+' — '+(o.type||o.bu)+'</option>';}).join('');
  var nextRef=curProj.proj_ref+'/SI'+String(projSIs(curProj.proj_ref).length+1).padStart(2,'0');

  openM('<div class="mtitle">'+(id?'Edit site instruction':'New site instruction')+'</div>'
  +'<div style="background:#f4f6f9;border-radius:6px;padding:9px 12px;font-size:11px;color:#718096;margin-bottom:12px">'+curProj.proj_ref+' &mdash; '+(curProj.name||'')+'</div>'
  +'<div class="f2"><div class="mfr"><label>SI reference</label><input id="siRef" value="'+(s?s.si_ref||'':nextRef)+'"></div><div class="mfr"><label>Issued by</label><input id="siBy" value="'+(s?(s.issued_by||'').replace(/"/g,'&quot;'):'')+'" placeholder="Client representative"></div></div>'
  +'<div class="mfr"><label>Description of instructed work</label><input id="siDesc" value="'+(s?(s.description||'').replace(/"/g,'&quot;'):'')+'"></div>'
  +'<div class="f2"><div class="mfr"><label>Value to client (R)</label><input type="text" inputmode="decimal" id="siVal" value="'+(s?num(s.value)||0:0)+'" oninput="siCalc()"></div><div class="mfr"><label>Estimated cost (R)</label><input type="text" inputmode="decimal" id="siCost" value="'+(s?+s.cost_est||0:0)+'" oninput="siCalc()"></div></div>'
  +'<div style="background:#f8fafc;border:1px solid var(--border);border-radius:6px;padding:9px 12px;font-size:11px;color:#718096;margin-bottom:11px">Margin on this SI: <strong id="siMarg" style="color:var(--navy)">—</strong></div>'
  +'<div class="f2"><div class="mfr"><label>Additional tonnage (kg)</label><input type="text" inputmode="decimal" id="siTons" value="'+(s?+s.tonnage||0:0)+'"></div><div class="mfr"><label>Allocated to job</label><select id="siJob">'+jobOpts+'</select></div></div>'
  +'<div class="mfr"><label>Status</label><select id="siStatus" onchange="siToggleDates()">'+SI_STATUS.map(function(x){return '<option'+(s&&s.status===x?' selected':(!s&&x==='Received'?' selected':''))+'>'+x+'</option>';}).join('')+'</select></div>'
  +'<div class="f2"><div class="mfr"><label>Date received</label><input type="date" id="siRecv" value="'+(s?s.date_received||td():td())+'"></div><div class="mfr" id="siApprBox"><label>Date approved</label><input type="date" id="siAppr" value="'+(s?s.date_approved||'':'')+'"></div></div>'
  +'<div class="mfr"><label>Notes</label><input id="siNotes" value="'+(s?(s.notes||'').replace(/"/g,'&quot;'):'')+'"></div>'
  +'<div style="background:#fffbeb;border:1px solid #fcd34d;border-radius:6px;padding:9px 12px;font-size:11px;color:#92400e;margin-bottom:11px">Only <strong>Approved</strong> SIs add to the contract value and budget. Anything else counts as exposure.</div>'
  +'<div class="mfoot"><button class="btn" id="siCancel">Cancel</button><button class="btn btn-p" id="siSave">'+(id?'Update SI':'Save SI')+'</button></div>');

  setTimeout(function(){siCalc();siToggleDates();},40);
  document.getElementById('siCancel').addEventListener('click',closeM);
  document.getElementById('siSave').addEventListener('click',function(){
    if(!gv('siRef')){toast('Please enter an SI reference','e');return;}
    var st=gv('siStatus');
    if(st==='Approved'&&!gv('siAppr')){toast('Please set the approval date','e');return;}
    var b={proj_ref:curProj.proj_ref,si_ref:gv('siRef'),description:gv('siDesc'),issued_by:gv('siBy'),
      date_received:fmtD(gv('siRecv')),date_approved:fmtD(gv('siAppr')),
      value:gvn('siVal'),cost_est:gvn('siCost'),tonnage:gvn('siTons'),
      status:st,job_ref:gv('siJob'),notes:gv('siNotes')};
    var pr=id?dbPatch('site_instructions','id=eq.'+id,b):dbPost('site_instructions',b);
    pr.then(function(){closeM();return loadAll();}).then(function(){go('projects');toast('SI saved','s');}).catch(function(e){toast(e.message,'e');});
  });
}

function siCalc(){
  var v=gvn('siVal'),c=gvn('siCost');
  var m=v-c, pc=v>0?m/v*100:0;
  var el=document.getElementById('siMarg');
  if(el){el.textContent=R(m)+(v>0?' ('+pc.toFixed(1)+'%)':'');el.style.color=m>=0?'#276749':'#c53030';}
}
function siToggleDates(){
  var b=document.getElementById('siApprBox');
  if(!b)return;
  var st=gv('siStatus');
  b.style.visibility=(st==='Approved'||st==='Rejected')?'visible':'hidden';
  if(st==='Approved'){var a=document.getElementById('siAppr');if(a&&!a.value)a.value=td();}
}

function oClaim(id){
  if(!curProj)return;
  var c=id?(function(){for(var i=0;i<pclaims.length;i++){if(pclaims[i].id===id)return pclaims[i];}return null;})():null;
  var existing=projClaims(curProj.proj_ref);
  var nextNo=c?c.claim_no:(existing.length?Math.max.apply(null,existing.map(function(x){return +x.claim_no||0;}))+1:1);
  var m=projMetrics(curProj);
  var retPct=+curProj.retention_pct||0;

  openM('<div class="mtitle">'+(id?'Edit progress claim':'New progress claim')+'</div>'
  +'<div style="background:#f4f6f9;border-radius:6px;padding:9px 12px;font-size:11px;color:#718096;margin-bottom:12px">'+curProj.proj_ref+' &mdash; work done to date '+R(Math.round(m.contract*m.pct))+', claimed so far '+R(m.claimed)+'</div>'
  +'<div class="f2"><div class="mfr"><label>Claim number</label><input type="text" inputmode="decimal" id="clNo" value="'+nextNo+'" min="1"></div><div class="mfr"><label>Period end</label><input type="date" id="clPeriod" value="'+(c?c.period_end||td():td())+'"></div></div>'
  +'<div class="mfr"><label>Value claimed (R)</label><input type="text" inputmode="decimal" id="clVal" value="'+(c?+c.value_claimed||0:Math.max(0,m.unbilled))+'" oninput="clCalc()"></div>'
  +'<div class="mfr"><label>Status</label><select id="clStatus" onchange="clToggle()">'+CLAIM_STATUS.map(function(x){return '<option'+(c&&c.status===x?' selected':(!c&&x==='Draft'?' selected':''))+'>'+x+'</option>';}).join('')+'</select></div>'
  +'<div id="clCertBox" style="display:none">'
  +'<div class="mfr"><label>Value certified (R)</label><input type="text" inputmode="decimal" id="clCert" value="'+(c?+c.value_certified||0:0)+'" oninput="clCalc()"></div>'
  +'<div class="mfr"><label>Retention held (R)</label><input type="text" inputmode="decimal" id="clRet" value="'+(c?+c.retention_held||0:0)+'"></div>'
  +'</div>'
  +'<div style="background:#f8fafc;border:1px solid var(--border);border-radius:6px;padding:9px 12px;font-size:11px;color:#718096;margin-bottom:11px" id="clPrev">Retention at '+retPct+'% would be <strong style="color:var(--navy)" id="clRetSug">—</strong></div>'
  +'<div class="f2"><div class="mfr"><label>Date submitted</label><input type="date" id="clSub" value="'+(c?c.date_submitted||'':'')+'"></div><div class="mfr"><label>Date certified</label><input type="date" id="clCertD" value="'+(c?c.date_certified||'':'')+'"></div></div>'
  +'<div class="f2"><div class="mfr"><label>Date paid</label><input type="date" id="clPaid" value="'+(c?c.date_paid||'':'')+'"></div><div class="mfr"><label>Notes</label><input id="clNotes" value="'+(c?(c.notes||'').replace(/"/g,'&quot;'):'')+'"></div></div>'
  +'<div class="mfoot"><button class="btn" id="clCancel">Cancel</button><button class="btn btn-p" id="clSave">'+(id?'Update claim':'Save claim')+'</button></div>');

  setTimeout(function(){clToggle();clCalc();},40);
  document.getElementById('clCancel').addEventListener('click',closeM);
  document.getElementById('clSave').addEventListener('click',function(){
    var st=gv('clStatus');
    var b={proj_ref:curProj.proj_ref,claim_no:gvn('clNo')||1,period_end:fmtD(gv('clPeriod')),
      value_claimed:gvn('clVal'),
      value_certified:(st==='Certified'||st==='Paid')?(gvn('clCert')):0,
      retention_held:(st==='Certified'||st==='Paid')?(gvn('clRet')):0,
      date_submitted:fmtD(gv('clSub')),date_certified:fmtD(gv('clCertD')),date_paid:fmtD(gv('clPaid')),
      status:st,notes:gv('clNotes')};
    var pr=id?dbPatch('progress_claims','id=eq.'+id,b):dbPost('progress_claims',b);
    pr.then(function(){closeM();return loadAll();}).then(function(){go('projects');toast('Claim saved','s');}).catch(function(e){toast(e.message,'e');});
  });
}

function clToggle(){
  var st=gv('clStatus');
  var b=document.getElementById('clCertBox');
  if(b)b.style.display=(st==='Certified'||st==='Paid')?'block':'none';
  if(st==='Submitted'||st==='Certified'||st==='Paid'){var s=document.getElementById('clSub');if(s&&!s.value)s.value=td();}
  if(st==='Certified'||st==='Paid'){var cd=document.getElementById('clCertD');if(cd&&!cd.value)cd.value=td();
    var cv=document.getElementById('clCert');if(cv&&!num(cv.value))cv.value=gvn('clVal');clCalc();}
  if(st==='Paid'){var p=document.getElementById('clPaid');if(p&&!p.value)p.value=td();}
}
function clCalc(){
  if(!curProj)return;
  var base=gvn('clCert')||gvn('clVal');
  var r=base*((+curProj.retention_pct||0)/100);
  var el=document.getElementById('clRetSug');
  if(el)el.textContent=R(r);
  var rf=document.getElementById('clRet');
  if(rf&&!num(rf.value)&&r>0)rf.value=Math.round(r);
}

function oLinkJob(){
  if(!curProj)return;
  var avail=orders.filter(function(o){return !o.invoiced&&o.status!=='Cancelled'&&!o.master_ref&&!sameRef(o.project_ref,curProj.proj_ref);});
  if(!avail.length){toast('No unlinked open jobs available','i');return;}
  openM('<div class="mtitle">Link a job to '+curProj.proj_ref+'</div>'
  +'<p style="font-size:12px;color:#718096;margin-bottom:12px">Linking a job rolls its supplier POs, WI labour and tonnage into this project’s cost performance.</p>'
  +'<div class="mfr"><label>Job (MM number)</label><select id="ljJob" style="width:100%">'+avail.map(function(o){
    return '<option value="'+o.id+'">'+o.ref+' — '+o.client+' ('+o.bu+') — '+R(+o.order_val||0)+(o.project_ref?' [currently on '+o.project_ref+']':'')+'</option>';
  }).join('')+'</select></div>'
  +'<div class="mfoot"><button class="btn" id="ljCancel">Cancel</button><button class="btn btn-p" id="ljSave">Link job</button></div>');
  document.getElementById('ljCancel').addEventListener('click',closeM);
  document.getElementById('ljSave').addEventListener('click',function(){
    dbPatch('orders','id=eq.'+gv('ljJob'),{project_ref:curProj.proj_ref})
    .then(function(){closeM();return loadAll();}).then(function(){go('projects');toast('Job linked','s');}).catch(function(e){toast(e.message,'e');});
  });
}

function orderRow(o,isSubJob){
  var slaTd=sla(o.due,o.status);
  var finBtn=o.status==='Completed'&&!isSubJob?'<button class="btn btn-won btn-sm" data-id="'+o.id+'" data-action="toFinance">&rarr; Finance</button> ':'';
  var jobBtn='<button class="btn btn-sm" data-ref="'+(o.ref||'')+'" data-action="openJob" title="Costing sheet, procurement ledger and document pack">Job</button> ';
  var cp=getJobCostPct(o.ref,+o.order_val||1);
  var noBudget=(!o.mat_budget||+o.mat_budget===0)&&(!o.lab_budget||+o.lab_budget===0);
  var noBadge='<span style="background:#f4f6f9;color:#a0aec0;border:1px solid #e2e8f0;padding:1px 6px;border-radius:10px;font-size:10px;font-weight:600">No budget</span>';
  function pBadge(p){if(noBudget)return noBadge;if(p<0)return '<span style="color:#a0aec0;font-size:11px">—</span>';return p>=100?'<span style="color:#c53030;font-weight:700;font-size:11px">'+p+'%</span>':p>=85?'<span style="color:#d97706;font-weight:700;font-size:11px">'+p+'%</span>':'<span style="color:#276749;font-size:11px">'+p+'%</span>';}
  var subStyle=(isSubJob?'background:#f8fafc;':'')+(o.status==='Cancelled'?'opacity:.55;':'');
  var refDisplay=isSubJob?'<span style="color:#a0aec0;margin-right:3px">&#8627;</span><button class="btn-g" style="font-family:monospace;font-size:11px;font-weight:600;color:#4a6741;padding:2px 4px" data-ref="'+(o.ref||'')+'" data-action="openJob" title="Costing sheet, procurement ledger and document pack">'+o.ref+'</button>':'<button class="btn-g" style="font-family:monospace;font-size:11px;font-weight:600;color:var(--navy);padding:2px 4px" data-ref="'+(o.ref||'')+'" data-action="openJob" title="Costing sheet, procurement ledger and document pack">'+o.ref+'</button>';
  return '<tr style="'+subStyle+'"><td class="mono">'+refDisplay+'</td><td class="cl" title="'+esc(o.client||'')+'">'+(isSubJob?'<span style="color:#718096;font-size:11px">'+esc(o.client||'')+'</span>':esc(o.client||''))+'</td>'
   +'<td class="ty" title="'+esc(o.type||o.descr||'')+'">'+esc(o.type||o.descr||'')+'</td>'
   +'<td class="mono" style="font-size:11px">'+(o.client_po||'—')+(o.project_ref?'<div style="font-size:9px;color:#805ad5;font-weight:600" title="Project '+o.project_ref+'">'+o.project_ref+'</div>':'')+'</td><td><span class="badge b-bu">'+o.bu+'</span></td><td class="mono">'+R(+o.order_val)+'</td><td class="mono">'+fd(o.due)+'</td><td>'+slaTd+'</td><td style="text-align:center">'+jobDrwPill(o.ref)+'</td><td style="text-align:center">'+pBadge(cp.matPct)+'</td><td style="text-align:center">'+pBadge(cp.labPct)+'</td><td>'+obadge(o.status)+'</td><td style="white-space:normal;font-size:11px;color:#718096;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+((o.status==='Cancelled'&&o.cancel_reason)?o.cancel_reason:(o.notes||''))+'">'+((o.status==='Cancelled'&&o.cancel_reason)?'<span style="color:#9b1c1c">'+o.cancel_reason+'</span>':(o.notes||'—'))+'</td><td style="white-space:nowrap">'+finBtn+(o.status==='Cancelled'?'<button class="btn-g" style="padding:2px 3px;color:#276749;font-weight:700" data-id="'+o.id+'" data-action="cancelOrder" title="Reinstate order">&#8635;</button>':'<button class="btn-g" style="padding:2px 3px" data-id="'+o.id+'" data-action="cancelOrder" title="Cancel order">&#8856;</button>'+(isSubJob?'':'<button class="btn-g" style="padding:2px 3px" data-id="'+o.id+'" data-action="returnQuote" title="Return to quoting">&#8617;</button>'))+'<button class="btn-g" style="padding:2px 3px" data-id="'+o.id+'" data-action="editOrder">&#9998;</button><button class="btn-d" style="padding:2px 3px" data-id="'+o.id+'" data-action="delOrder">&#10005;</button></td></tr>';
}

function fOrders(){
  var s=(document.getElementById('os')||{}).value?document.getElementById('os').value.toLowerCase():'';
  var bu=gv('obu'),st=gv('ost');
  var f=orders.filter(function(o){
    if(o.invoiced)return false;
    if(o.status==='Cancelled'&&st!=='Cancelled')return false;
    if(buScoped()&&!inMyBUs(o.bu))return false;
    if(s&&(o.client+o.ref+o.bu+(o.type||'')+(o.client_po||'')+(o.master_ref||'')).toLowerCase().indexOf(s)<0)return false;
    if(bu&&o.bu!==bu)return false;
    if(st&&o.status!==st)return false;
    return true;
  });
  var tb=document.getElementById('otb');if(!tb)return;
  if(!f.length){tb.innerHTML='<tr><td colspan="14" class="empty">No records match</td></tr>';return;}
  // Separate masters and sub-jobs
  var masters=f.filter(function(o){return !o.master_ref;});
  var subJobs=f.filter(function(o){return !!o.master_ref;});
  var rows='';
  masters.forEach(function(o){
    rows+=orderRow(o,false);
    // Append sub-jobs under this master
    var subs=subJobs.filter(function(s){return s.master_ref===o.ref;});
    subs.forEach(function(sub){rows+=orderRow(sub,true);});
  });
  // Any sub-jobs whose master is not in current filter — show them too
  subJobs.forEach(function(sub){
    var masterInList=masters.some(function(m){return m.ref===sub.master_ref;});
    if(!masterInList)rows+=orderRow(sub,true);
  });
  tb.innerHTML=rows||'<tr><td colspan="14" class="empty">No records match</td></tr>';
}

function rBuyer(){
  var tot=spos.reduce(function(s,p){return s+(+p.amount||0);},0);
  var pend=spos.filter(function(p){return !p.received;}).reduce(function(s,p){return s+(+p.amount||0);},0);
  return '<div class="kpis"><div class="kpi cn"><div class="kpi-l">Supplier POs</div><div class="kpi-v">'+spos.length+'</div></div><div class="kpi cgo"><div class="kpi-l">Total committed</div><div class="kpi-v">'+R(tot)+'</div></div><div class="kpi ca"><div class="kpi-l">Pending delivery</div><div class="kpi-v">'+spos.filter(function(p){return !p.received;}).length+'</div><div class="kpi-s">'+R(pend)+'</div></div><div class="kpi cg"><div class="kpi-l">Received</div><div class="kpi-v">'+spos.filter(function(p){return p.received;}).length+'</div></div></div>'
  +'<div class="card"><div class="card-hd"><h3>Supplier purchase orders</h3><div class="card-hd-r"><button class="btn btn-p btn-sm" id="addSPOBtn">+ Add PO</button><button class="btn btn-e" id="expBuyerBtn">&#8595; Excel</button></div></div>'
  +'<div class="toolbar"><input type="text" id="bs" placeholder="Search SPO, job, supplier..."><select id="bbu"><option value="">All BUs</option>'+BUS.map(function(b){return '<option>'+b+'</option>';}).join('')+'</select><select id="bst"><option value="">All statuses</option><option value="received">Received</option><option value="pending">Pending</option></select></div>'
  +'<div class="tw"><table><thead><tr><th>SPO ref</th><th>Job #</th><th>BU</th><th>Supplier</th><th>Description</th><th>Amount</th><th>Ordered</th><th>Status</th><th>Actions</th></tr></thead><tbody id="btb">'+rSPOrows()+'</tbody></table></div></div>';
}

function rSPOrows(){
  var s=document.getElementById('bs')?document.getElementById('bs').value.toLowerCase():'';
  var bu=gv('bbu');
  var st=gv('bst');
  var f=spos.filter(function(p){
    if(s&&(p.spref+p.job_ref+p.supplier+p.description).toLowerCase().indexOf(s)<0)return false;
    if(bu&&p.bu!==bu)return false;
    if(st==='received'&&!p.received)return false;
    if(st==='pending'&&p.received)return false;
    return true;
  });
  if(!f.length)return '<tr><td colspan="9" class="empty">No supplier POs</td></tr>';
  return f.map(function(p){
    return '<tr><td class="mono">'+p.spref+'</td><td class="mono">'+p.job_ref+'</td><td><span class="badge b-bu">'+p.bu+'</span></td><td>'+p.supplier+'</td><td style="white-space:normal;font-size:11px;line-height:1.4">'+p.description+'</td><td class="mono">'+R(+p.amount)+'</td><td class="mono">'+fd(p.ordered)+'</td><td><span class="badge '+(p.received?'b-recv':'b-pend')+'">'+(p.received?'Received':'Pending')+'</span></td><td><button class="btn-g" data-id="'+p.id+'" data-action="togSPO" title="'+(p.received?'Mark pending':'Mark received')+'">'+(p.received?'&#8617;':'&#10003;')+'</button>&nbsp;<button class="btn-g" data-id="'+p.id+'" data-action="editSPO">&#9998;</button>&nbsp;<button class="btn-d" data-id="'+p.id+'" data-action="delSPO">&#10005;</button></td></tr>';
  }).join('');
}

function rJC(){
  var over=jcs.filter(function(j){return (+j.actual_hrs||0)>(+j.budget_hrs||0)||(+j.mat_actual||0)>(+j.mat_budget||0);}).length;
  var totB=jcs.reduce(function(s,j){return s+(+j.budget_hrs||0);},0);
  var totA=jcs.reduce(function(s,j){return s+(+j.actual_hrs||0);},0);
  return '<div class="kpis"><div class="kpi cn"><div class="kpi-l">Total job cards</div><div class="kpi-v">'+jcs.length+'</div></div><div class="kpi '+(over>0?'cr':'cg')+'"><div class="kpi-l">Over budget</div><div class="kpi-v">'+over+'</div><div class="kpi-s">Hours or material</div></div><div class="kpi cb"><div class="kpi-l">Budget hours</div><div class="kpi-v">'+totB+'</div></div><div class="kpi '+(totA>totB?'cr':'cg')+'"><div class="kpi-l">Actual hours</div><div class="kpi-v">'+totA+'</div><div class="kpi-s">'+(totA>totB?'+'+(totA-totB)+' over':(totB-totA)+' left')+'</div></div></div>'
  +'<div class="card"><div class="card-hd"><h3>Job card register</h3><div class="card-hd-r"><button class="btn btn-p btn-sm" id="addJCBtn">+ Add job card</button><button class="btn btn-e" id="expJCBtn">&#8595; Excel</button></div></div>'
  +'<div class="toolbar"><input type="text" id="js" placeholder="Search JC ref, MM number, description..."><select id="jbu"><option value="">All BUs</option>'+BUS.map(function(b){return '<option>'+b+'</option>';}).join('')+'</select><select id="jst"><option value="">All statuses</option><option>Open</option><option>In progress</option><option>Completed</option></select></div>'
  +'<div class="tw"><table><thead><tr><th>JC ref</th><th>Job #</th><th>BU</th><th>Description</th><th>Assigned</th><th>Bdg Hr</th><th>Act Hr</th><th>Hr Var</th><th>Mat Bdg</th><th>Mat Act</th><th>Mat Var</th><th>Status</th><th class="sticky-col">Actions</th></tr></thead><tbody id="jtb"><tr><td colspan="13" class="empty">Loading...</td></tr></tbody></table></div></div>';
}

function fJCs(){
  var s=document.getElementById('js')?document.getElementById('js').value.toLowerCase():'';
  var bu=gv('jbu'),st=gv('jst');
  var f=jcs.filter(function(j){
    if(s&&(j.jcref+j.job_ref+j.description+j.assigned).toLowerCase().indexOf(s)<0)return false;
    if(bu&&j.bu!==bu)return false;
    if(st&&j.status!==st)return false;
    return true;
  });
  var tb=document.getElementById('jtb');if(!tb)return;
  if(!f.length){tb.innerHTML='<tr><td colspan="13" class="empty">No job cards match</td></tr>';return;}
  tb.innerHTML=f.map(function(j){
    var bH=+j.budget_hrs||0,aH=+j.actual_hrs||0,bM=+j.mat_budget||0,aM=+j.mat_actual||0;
    var hV=aH-bH,mV=aM-bM;
    return '<tr><td class="mono">'+j.jcref+'</td><td class="mono">'+j.job_ref+'</td><td><span class="badge b-bu">'+j.bu+'</span></td><td style="white-space:normal;font-size:11px;line-height:1.4">'+j.description+'</td><td>'+j.assigned+'</td><td class="mono">'+bH+'</td><td class="mono '+(aH>bH?'ob':'')+'">'+aH+'</td><td class="'+(hV>0?'pn':hV<0?'pp':'mono')+'">'+(hV===0?'—':(hV>0?'+':'')+hV)+'</td><td class="mono">'+R(bM)+'</td><td class="mono '+(aM>bM?'ob':'')+'">'+R(aM)+'</td><td class="'+(mV>0?'pn':mV<0?'pp':'mono')+'">'+(mV===0?'—':(mV>0?'+':'')+R(Math.abs(mV)))+'</td><td>'+obadge(j.status)+(aH>bH||aM>bM?' <span style="color:#c53030;font-size:11px">&#9888;</span>':'')+'</td><td class="sticky-col" style="white-space:nowrap"><button class="btn-g" data-id="'+j.id+'" data-action="editJC">&#9998;</button> <button class="btn-d" data-id="'+j.id+'" data-action="delJC">&#10005;</button></td></tr>';
  }).join('');
}

// Compare an invoice against what the platform now holds
// Figures actually used for profit — live from POs and WIs unless locked
function invEff(i){
  if(i.cost_locked){
    return {mat:+i.mat_cost||0,lab:+i.labour_cost||0,locked:true,
            liveMat:+i.mat_cost||0,liveLab:+i.labour_cost||0};
  }
  var L=calcInvLive(i.job_ref);
  return {mat:L.matSpent,lab:L.labCost,locked:false,liveMat:L.matSpent,liveLab:L.labCost,live:L};
}
function invProfit(i){
  var e=invEff(i);
  return (+i.order_val||0)-e.mat-e.lab-(+i.overheads||0);
}

function invVariance(i){
  var L=calcInvLive(i.job_ref);
  var dMat=Math.round(L.matSpent-(+i.mat_cost||0));
  var dLab=Math.round(L.labCost-(+i.labour_cost||0));
  // Ignore sub-rand rounding noise
  if(Math.abs(dMat)<1)dMat=0;
  if(Math.abs(dLab)<1)dLab=0;
  return {live:L,dMat:dMat,dLab:dLab,total:dMat+dLab,stale:(dMat!==0||dLab!==0)};
}

function rFin(){
  var comp=orders.filter(function(o){return o.status==='Completed'&&!o.invoiced;});
  var invT=invs.reduce(function(s,i){return s+(+i.order_val||0);},0);
  var invC=invs.reduce(function(s,i){var e=invEff(i);return s+e.mat+e.lab+(+i.overheads||0);},0);
  var prof=invT-invC;var mg=invT>0?Math.round(prof/invT*100):0;
  var stale=invs.filter(function(i){return invVariance(i).stale;});
  var staleAmt=stale.reduce(function(s,i){return s+invVariance(i).total;},0);
  return '<div class="kpis"><div class="kpi cgo"><div class="kpi-l">Total invoiced</div><div class="kpi-v">'+R(invT)+'</div></div><div class="kpi cn"><div class="kpi-l">Total cost</div><div class="kpi-v">'+R(invC)+'</div></div><div class="kpi '+(prof>0?'cg':'cr')+'"><div class="kpi-l">Gross profit</div><div class="kpi-v">'+R(prof)+'</div></div><div class="kpi '+(mg>20?'cg':mg>10?'ca':'cr')+'"><div class="kpi-l">Gross margin</div><div class="kpi-v">'+mg+'%</div></div><div class="kpi '+(comp.length>0?'ca':'cg')+'"><div class="kpi-l">Ready to invoice</div><div class="kpi-v">'+comp.length+'</div></div>'
  +(stale.length?'<div class="kpi cb"><div class="kpi-l">Costs moved</div><div class="kpi-v">'+stale.length+'</div><div class="kpi-s">'+(staleAmt>=0?'+':'')+R(staleAmt)+' since invoicing</div></div>':'')
  +'</div>'
  +(stale.length?'<div style="background:#ebf4ff;border:1px solid #bee3f8;border-radius:var(--r);padding:10px 15px;margin-bottom:13px;font-size:11px;color:#1e3a5f"><strong>&#8505; '+stale.length+' job'+(stale.length!==1?'s have':' has')+' picked up costs since invoicing.</strong> Profit and margin below already reflect the current figures &mdash; the original invoiced amount is shown in grey where it differs. <button class="btn btn-sm" data-action="syncAllInv" style="margin-left:6px">Write back to invoices</button></div>':'')
  +(comp.length>0?'<div class="alert-a">&#9888; '+comp.length+' completed order'+(comp.length>1?'s':'')+' ready — '+comp.map(function(o){return o.ref;}).join(', ')+'<div style="display:flex;gap:6px;flex-wrap:wrap">'+comp.map(function(o){return '<button class="btn btn-sm" data-id="'+o.id+'" data-action="toFinance">&rarr; Invoice '+o.ref+'</button>';}).join('')+'</div></div>':'')
  +'<div class="card"><div class="card-hd"><h3>Invoice register &amp; profitability</h3><div class="card-hd-r"><select id="fbu" style="font-size:12px;padding:5px 9px;border:1px solid var(--border);border-radius:var(--r);background:#fff;outline:none"><option value="">All BUs</option>'+BUS.map(function(b){return '<option>'+b+'</option>';}).join('')+'</select><button class="btn btn-e" id="expFinBtn">&#8595; Excel</button></div></div>'
  +'<div class="tw"><table><thead><tr><th>Invoice ref</th><th>Job #</th><th>Client</th><th>BU</th><th>Value</th><th>Mat cost</th><th>Labour</th><th>OH</th><th>Profit</th><th>Margin</th><th>Date</th><th>Status</th><th>Actions</th></tr></thead><tbody>'+invs.map(function(i){var p=invProfit(i);var m=(+i.order_val||0)>0?Math.round(p/(+i.order_val||1)*100):0;var e=invEff(i);var vv=invVariance(i);var moved=!e.locked&&vv.stale;return '<tr>'
    +'<td class="mono">'+i.inv_ref+'</td>'
    +'<td class="mono">'+i.job_ref+(e.locked?' <span style="background:#f7fafc;color:#718096;border:1px solid #e2e8f0;font-size:8px;font-weight:700;padding:1px 4px;border-radius:8px" title="Costs locked — live changes ignored">&#128274;</span>':'')+'</td>'
    +'<td>'+i.client+'</td>'
    +'<td><span class="badge b-bu">'+i.bu+'</span></td>'
    +'<td class="mono">'+R(+i.order_val)+'</td>'
    +'<td class="mono"'+(moved&&vv.dMat?' title="Was invoiced at '+R(+i.mat_cost||0)+'"':'')+'>'+R(e.mat)+(moved&&vv.dMat?' <span style="font-size:9px;color:#a0aec0">was '+R(+i.mat_cost||0)+'</span>':'')+'</td>'
    +'<td class="mono"'+(moved&&vv.dLab?' title="Was invoiced at '+R(+i.labour_cost||0)+'"':'')+'>'+R(e.lab)+(moved&&vv.dLab?' <span style="font-size:9px;color:#a0aec0">was '+R(+i.labour_cost||0)+'</span>':'')+'</td><td class="mono">'+R(+i.overheads)+'</td><td class="'+(p>0?'pp':'pn')+'">'+R(p)+'</td><td><span class="badge '+(m>20?'b-won':'b-lost')+'">'+m+'%</span></td><td class="mono">'+fd(i.invoiced_date)+'</td><td><span class="badge '+(i.status==='Paid'?'b-paid':'b-out')+'">'+i.status+'</span></td><td style="white-space:nowrap"><button class="btn-g" style="padding:2px 3px'+(e.locked?';color:#718096':'')+'" data-id="'+i.id+'" data-action="lockInv" title="'+(e.locked?'Unlock — follow live costs':'Lock costs at these figures')+'">'+(e.locked?'&#128274;':'&#128275;')+'</button><button class="btn-g" style="padding:2px 3px" data-id="'+i.id+'" data-action="editInv">&#9998;</button><button class="btn-d" style="padding:2px 3px" data-id="'+i.id+'" data-action="delInv">&#10005;</button></td></tr>';}).join('')+(invs.length===0?'<tr><td colspan="13" class="empty">No invoices yet</td></tr>':'')+'</tbody></table></div></div>';
}

/* the units a job will pass through, chosen in order, as it enters the
   Order Book. The WIP release button then offers only the next one. */
var woRoute=[];
function woRouteChips(){
  if(!woRoute.length)return '<span style="font-size:11px;color:#C05621">No units chosen yet \u2014 '
    +'the job will sit with its own business unit and cannot be released onward.</span>';
  return woRoute.map(function(b,i){
    return '<span style="display:inline-flex;align-items:center;gap:5px;background:'
     +(i===0?'var(--navy)':'#EAF1F8')+';color:'+(i===0?'#fff':'#2E5C8A')
     +';border-radius:13px;padding:3px 5px 3px 10px;font-size:10.5px;font-weight:600">'
     +(i+1)+'. '+esc(b)
     +'<button type="button" class="woDel" data-i="'+i+'" title="Remove"'
     +' style="border:0;background:transparent;cursor:pointer;font-size:12px;line-height:1;padding:0 3px;color:'
     +(i===0?'#9EC4E4':'#7FA6C9')+'">\u00d7</button></span>';}).join('');
}
function woRouteHtml(){
  return '<div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:11px 13px;margin-bottom:11px">'
   +'<div style="font-size:10px;font-weight:700;color:var(--navy);text-transform:uppercase;letter-spacing:.07em;margin-bottom:7px">'
   +'Business units this job passes through</div>'
   +'<div style="font-size:11px;color:var(--muted);line-height:1.6;margin-bottom:9px">'
   +'Click them in the order the job travels. The first one holds it to start with, and each unit '
   +'can only release it to the next one on this list \u2014 nothing else is offered.</div>'
   +'<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:9px">'+woRouteChips()+'</div>'
   +'<div style="display:flex;flex-wrap:wrap;gap:5px">'
   +BUS.filter(function(b){return b!=='Draughting';}).map(function(b){
      var on=woRoute.indexOf(b)>=0;
      return '<button type="button" class="btn btn-sm woAdd" data-b="'+esc(b)+'"'
       +(on?' disabled':'')+' style="font-size:10.5px;padding:3px 9px'
       +(on?';opacity:.35':'')+'">'+esc(b)+'</button>';}).join('')
   +'</div></div>';
}
function woRouteBind(){
  var redraw=function(){
    var c=document.getElementById('woRwrap');
    if(!c)return;
    c.innerHTML=woRouteHtml();
    woRouteBind();
  };
  Array.prototype.forEach.call(document.querySelectorAll('.woAdd'),function(b){
    b.addEventListener('click',function(){
      var v=b.getAttribute('data-b');
      if(woRoute.indexOf(v)<0)woRoute.push(v);
      redraw();});});
  Array.prototype.forEach.call(document.querySelectorAll('.woDel'),function(b){
    b.addEventListener('click',function(){
      woRoute.splice(+b.getAttribute('data-i'),1);
      redraw();});});
}
function wonToOrder(id){
  var l=null;for(var i=0;i<leads.length;i++){if(leads[i].id===id){l=leads[i];break;}}
  if(!l)return;
  openM('<div class="mtitle">Move to Order Book</div>'
  +'<p style="font-size:12px;color:#718096;margin-bottom:14px">Review and confirm the order details pulled from the quote.</p>'
  +'<div class="f2"><div class="mfr"><label>Job number (MM ref — locked)</label><input id="wOr" value="'+(l.ref||'')+'" readonly style="background:#f4f6f9;font-weight:600;color:var(--navy)"></div><div class="mfr"><label>Business unit</label>'+buS('wOb',l.bu)+'</div></div>'
  +'<div class="f2"><div class="mfr"><label>Client</label><input id="wOc" value="'+(l.client||'')+'"></div><div class="mfr"><label>Client PO number</label><input id="wOcpo" value=""></div></div>'
  +'<div class="mfr"><label>Description of work</label><input id="wOt" value="'+(l.type||'')+'"></div>'
  +'<div class="mfr"><label>Order value (R) — from quote</label><input type="text" inputmode="decimal" id="wOv" value="'+(l.quote_val||0)+'" oninput="calcWOTotal()"></div>'
  +'<div style="background:#f4f6f9;border-radius:8px;padding:12px;margin-bottom:11px">'
  +'<div style="font-size:10px;font-weight:700;color:var(--navy);text-transform:uppercase;letter-spacing:.07em;margin-bottom:8px">Quote Budget Split</div>'
  +'<div class="f2"><div class="mfr"><label>Material budget (R)</label><input type="text" inputmode="decimal" id="wOmb" value="0" oninput="calcWOTotal()"></div><div class="mfr"><label>Labour budget (R)</label><input type="text" inputmode="decimal" id="wOlb" value="0" oninput="calcWOTotal()"></div></div>'
  +'<div style="font-size:11px;color:#718096;margin-top:4px">Total budget: <strong id="wOtotal" style="color:var(--navy)">R 0</strong> &nbsp;|&nbsp; Remaining unallocated: <strong id="wOunalloc" style="color:#718096">R 0</strong></div>'
  +'</div>'
  +'<div class="f2"><div class="mfr"><label>Date received</label><input type="date" id="wOrec" value="'+td()+'"></div><div class="mfr"><label>Due date</label><input type="date" id="wOd"></div></div>'
  +'<div id="woRwrap"></div>'
  +'<div class="mfr"><label>Notes</label><textarea id="wOn">'+(l.notes||'')+'</textarea></div>'
  +'<div class="mfoot"><button class="btn" id="cancelWon">Cancel</button><button class="btn btn-p" id="confirmWon">Confirm — move to Order Book</button></div>');
  woRoute=(l.bu?[l.bu]:[]);
  document.getElementById('woRwrap').innerHTML=woRouteHtml();
  woRouteBind();
  document.getElementById('cancelWon').addEventListener('click',closeM);
  document.getElementById('confirmWon').addEventListener('click',function(){
    var order={ref:gv('wOr'),client:gv('wOc'),client_po:gv('wOcpo'),bu:gv('wOb'),type:gv('wOt'),order_val:gvn('wOv'),mat_budget:gvn('wOmb'),lab_budget:gvn('wOlb'),received:fmtD(gv('wOrec')),due:fmtD(gv('wOd')),status:'Open',job_cards:0,invoiced:false,notes:gv('wOn'),
      route:woRoute.join(', '),current_bu:woRoute[0]||gv('wOb')||''};
    dbPost('orders',order).then(function(){
      return dbPatch('leads','id=eq.'+id,{status:'Moved'});
    }).then(function(){
      closeM();return loadAll();
    }).then(function(){
      go('leads');toast('Moved to Order Book','s');
    }).catch(function(e){toast(e.message,'e');});
  });
}

function toFinance(id){
  var o=null;for(var i=0;i<orders.length;i++){if(orders[i].id===id){o=orders[i];break;}}
  if(!o)return;
  // Materials from Buyer Sheet
  var linked=spos.filter(function(p){return sameRef(p.job_ref,o.ref);});
  var matCost=linked.reduce(function(s,p){return s+(+p.amount||0);},0);
  // Labour from WI forms — per employee × their individual rate
  var jobWIs=wis.filter(function(w){return sameRef(w.job_ref,o.ref);});
  var empTotals={};
  jobWIs.forEach(function(w){
    var labData=jrows(w&&w.labour_data);
    labData.forEach(function(e){
      if(!e.emp)return;
      var hrs=(+e.mon||0)+(+e.tue||0)+(+e.wed||0)+(+e.thu||0)+(+e.fri||0)+(+e.sat||0);
      if(!empTotals[e.emp])empTotals[e.emp]=0;
      empTotals[e.emp]+=hrs;
    });
  });
  var labCost=0;
  var labHrs=0;
  Object.keys(empTotals).forEach(function(empName){
    var rate=0;
    for(var i=0;i<lrates.length;i++){if(lrates[i].emp_name===empName){rate=+lrates[i].rate||0;break;}}
    var hrs=empTotals[empName];
    labHrs+=hrs;
    labCost+=hrs*rate;
  });
  labCost=Math.round(labCost);
  // Standing time cost
  var stCost=0;
  jobWIs.forEach(function(w){
    var stData=jrows(w&&w.standing_data);
    stData.forEach(function(e){
      if(!e.emp)return;
      var hrs=(+e.mon||0)+(+e.tue||0)+(+e.wed||0)+(+e.thu||0)+(+e.fri||0)+(+e.sat||0);
      var rate=0;
      for(var i=0;i<lrates.length;i++){if(lrates[i].emp_name===e.emp){rate=+lrates[i].rate||0;break;}}
      stCost+=hrs*rate;
    });
  });
  stCost=Math.round(stCost);
  var oh=Math.round((+o.order_val||0)*0.08);
  var nr='INV-'+new Date().getFullYear()+'-'+String(invs.length+1).padStart(3,'0');
  var wiInfo=jobWIs.length>0?jobWIs.length+' WI'+(jobWIs.length!==1?'s':'')+' | '+labHrs+' hrs = '+R(labCost):'No WIs — labour R0';
  openM('<div class="mtitle">Move to Finance</div>'
  +'<div class="info-box"><div class="info-box-title">Auto-calculated from job '+o.ref+'</div><div class="info-box-sub">📦 '+linked.length+' supplier PO'+(linked.length!==1?'s':'')+' = '+R(matCost)+' &nbsp;|&nbsp; 🔧 '+wiInfo+(stCost>0?' &nbsp;|&nbsp; ⚠ Standing time = '+R(stCost):'')+'</div></div>'
  +'<div class="f2"><div class="mfr"><label>Invoice ref</label><input id="iRef" value="'+nr+'"></div><div class="mfr"><label>Invoice date</label><input type="date" id="iDate" value="'+td()+'"></div></div>'
  +'<div class="f2"><div class="mfr"><label>Client</label><input id="iCl" value="'+o.client+'" readonly style="background:#f4f6f9"></div><div class="mfr"><label>Invoice value (R)</label><input type="text" inputmode="decimal" id="iVal" value="'+(o.order_val||0)+'"></div></div>'
  +'<div class="f2"><div class="mfr"><label>Material cost (R) — from Buyer Sheet</label><input type="text" inputmode="decimal" id="iMat" value="'+matCost+'"></div><div class="mfr"><label>Labour cost (R) — from WI forms</label><input type="text" inputmode="decimal" id="iLab" value="'+labCost+'"></div></div>'
  +'<div class="f2"><div class="mfr"><label>Standing time cost (R)</label><input type="text" inputmode="decimal" id="iST" value="'+stCost+'"></div><div class="mfr"><label>Overheads (R)</label><input type="text" inputmode="decimal" id="iOH" value="'+oh+'"></div></div>'
  +'<div class="mfr"><label>Status</label><select id="iSt"><option>Outstanding</option><option>Paid</option></select></div>'
  +'<div class="mfoot"><button class="btn" id="cancelInv">Cancel</button><button class="btn btn-p" id="confirmInv">Confirm — move to Finance</button></div>');
  document.getElementById('cancelInv').addEventListener('click',closeM);
  document.getElementById('confirmInv').addEventListener('click',function(){
    var inv={inv_ref:gv('iRef'),job_ref:o.ref,client:gv('iCl'),bu:o.bu,order_val:gvn('iVal'),mat_cost:gvn('iMat'),labour_cost:gvn('iLab'),overheads:(gvn('iST'))+(gvn('iOH')),invoiced_date:fmtD(gv('iDate')),status:gv('iSt')};
    dbPost('invoices',inv).then(function(){
      return dbPatch('orders','id=eq.'+id,{invoiced:true,status:'Completed'});
    }).then(function(){
      closeM();return loadAll();
    }).then(function(){
      go('orders');toast('Invoice created in Finance','s');
    }).catch(function(e){toast(e.message,'e');});
  });
}

function oLead(id){
  var l=id?(function(){for(var i=0;i<leads.length;i++){if(leads[i].id===id)return leads[i];}return null;})():{};
  if(!l)l={};
  var nr='LB-'+new Date().getFullYear()+'-'+String(leads.length+1).padStart(3,'0');
  openM('<div class="mtitle">'+(id?'Edit lead':'New lead')+'</div>'
  +'<div class="f2"><div class="mfr"><label>Lead ref</label><input id="mLr" value="'+(l.ref||nr)+'"></div><div class="mfr"><label>Business unit</label>'+buS('mLb',l.bu)+'</div></div>'
  +'<div class="mfr"><label>Client name</label><input id="mLc" value="'+(l.client||'')+'"></div>'
  +'<div class="f2"><div class="mfr"><label>Description of work</label><input id="mLt" value="'+(l.type||'')+'"></div><div class="mfr"><label>Contact</label><input id="mLct" value="'+(l.contact||'')+'"></div></div>'
  +'<div class="f2"><div class="mfr"><label>Date received</label><input type="date" id="mLrec" value="'+(l.received||td())+'"></div><div class="mfr"><label>Quote due (3-day SLA)</label><input type="date" id="mLd" value="'+(l.quote_due||'')+'"></div></div>'
  +'<div class="f2"><div class="mfr"><label>Status</label><select id="mLs">'+['Lead','Quoted','Won','Lost'].map(function(s){return '<option'+(l.status===s?' selected':'')+'>'+s+'</option>';}).join('')+'</select></div><div class="mfr"><label>Quote value (R)</label><input type="text" inputmode="decimal" id="mLv" value="'+(l.quote_val||0)+'"></div></div>'
  +'<div class="mfr"><label>Notes</label><textarea id="mLn">'+(l.notes||'')+'</textarea></div>'
  +'<div class="mfoot"><button class="btn" id="cancelLead">Cancel</button><button class="btn btn-p" id="saveLead">Save lead</button></div>');
  document.getElementById('cancelLead').addEventListener('click',closeM);
  document.getElementById('saveLead').addEventListener('click',function(){
    var newRef=gv('mLr').trim();
    if(!newRef){toast('Please enter a job reference number','e');return;}
    // Duplicate MM Number check — only on new leads, not edits
    if(!id){
      var dupLead=leads.filter(function(l){return l.ref&&l.ref.trim().toLowerCase()===newRef.toLowerCase()&&l.status!=='Moved';});
      var dupOrder=orders.filter(function(o){return o.ref&&o.ref.trim().toLowerCase()===newRef.toLowerCase();});
      if(dupLead.length>0||dupOrder.length>0){
        toast('⚠ Job number '+newRef+' already exists — please use a unique MM number','e');
        document.getElementById('mLr').style.border='2px solid #c53030';
        return;
      }
    }
    var b={ref:newRef,client:gv('mLc'),bu:gv('mLb'),type:gv('mLt'),contact:gv('mLct'),received:fmtD(gv('mLrec')),quote_due:fmtD(gv('mLd')),status:gv('mLs'),quote_val:gvn('mLv'),notes:gv('mLn')};
    var p=id?dbPatch('leads','id=eq.'+id,b):dbPost('leads',b);
    p.then(function(){closeM();return loadAll();}).then(function(){go('leads');toast('Lead saved','s');}).catch(function(e){toast(e.message,'e');});
  });
}

function oOrder(id){
  var o=id?(function(){for(var i=0;i<orders.length;i++){if(orders[i].id===id)return orders[i];}return null;})():{};
  if(!o)o={};
  var nr='MM'+String(orders.length+1).padStart(3,'0');
  openM('<div class="mtitle">'+(id?'Edit order':'New order')+'</div>'
  +'<div class="f2"><div class="mfr"><label>Job number</label><input id="mOr" value="'+(o.ref||nr)+'"></div><div class="mfr"><label>Business unit</label>'+buS('mOb',o.bu)+'</div></div>'
  +'<div class="f2"><div class="mfr"><label>Client</label><input id="mOc" value="'+(o.client||'')+'"></div><div class="mfr"><label>Client PO number</label><input id="mOcpo" value="'+(o.client_po||'')+'"></div></div>'
  +'<div class="mfr"><label>Description of work</label><input id="mOt" value="'+(o.type||'')+'"></div>'
  +'<div class="f2"><div class="mfr"><label>Order value (R)</label><input type="text" inputmode="decimal" id="mOv" value="'+(o.order_val||0)+'"></div><div class="mfr"><label>Status</label><select id="mOs">'+['Open','In progress','On hold','Completed','Cancelled'].map(function(s){return '<option'+(o.status===s?' selected':'')+'>'+s+'</option>';}).join('')+'</select></div></div>'
  +'<div class="mfr"><label>Part of project (optional)</label><select id="mOproj"><option value="">— Standalone job —</option>'+projects.filter(function(x){return x.status==='Active';}).map(function(x){return '<option value="'+x.proj_ref+'"'+(o.project_ref===x.proj_ref?' selected':'')+'>'+x.proj_ref+' — '+(x.name||x.client)+'</option>';}).join('')+'</select></div>'
  +'<div style="background:#f4f6f9;border-radius:8px;padding:12px;margin-bottom:11px"><div style="font-size:10px;font-weight:700;color:var(--navy);text-transform:uppercase;letter-spacing:.07em;margin-bottom:8px">Quote Budget Split</div><div class="f2"><div class="mfr"><label>Material budget (R)</label><input type="text" inputmode="decimal" id="mOmb" value="'+(o.mat_budget||0)+'"></div><div class="mfr"><label>Labour budget (R)</label><input type="text" inputmode="decimal" id="mOlb" value="'+(o.lab_budget||0)+'"></div></div></div>'
  +'<div class="f2"><div class="mfr"><label>Date received</label><input type="date" id="mOrec" value="'+(o.received||td())+'"></div><div class="mfr"><label>Due date</label><input type="date" id="mOd" value="'+(o.due||'')+'"></div></div>'
  +'<div class="mfr"><label>Notes</label><textarea id="mOn">'+(o.notes||'')+'</textarea></div>'
  +'<div class="mfoot"><button class="btn" id="cancelOrd">Cancel</button><button class="btn btn-p" id="saveOrd">Save order</button></div>');
  document.getElementById('cancelOrd').addEventListener('click',closeM);
  document.getElementById('saveOrd').addEventListener('click',function(){
    var b={ref:gv('mOr'),client:gv('mOc'),client_po:gv('mOcpo'),project_ref:gv('mOproj'),bu:gv('mOb'),type:gv('mOt'),order_val:gvn('mOv'),mat_budget:gvn('mOmb'),lab_budget:gvn('mOlb'),received:fmtD(gv('mOrec')),due:fmtD(gv('mOd')),status:gv('mOs'),job_cards:id?(function(){for(var i=0;i<orders.length;i++){if(orders[i].id===id)return orders[i].job_cards||0;}return 0;})():0,invoiced:false,notes:gv('mOn')};
    var p=id?dbPatch('orders','id=eq.'+id,b):dbPost('orders',b);
    p.then(function(){closeM();return loadAll();}).then(function(){go('orders');toast('Order saved','s');}).catch(function(e){toast(e.message,'e');});
  });
}

function oSPO(){
  var nr='SPO-'+String(spos.length+1).padStart(3,'0');
  // Step 1: Show entry method selection
  openM('<div class="mtitle">New Supplier PO</div>'
  +'<p style="font-size:12px;color:#718096;margin-bottom:18px">How would you like to capture this PO?</p>'
  +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:8px">'
  +'<button id="spoManualBtn" style="padding:18px 12px;border:2px solid var(--border);border-radius:10px;background:#fff;cursor:pointer;font-family:\'DM Sans\',sans-serif;transition:border-color .2s">'
  +'<div style="font-size:22px;margin-bottom:8px">✏️</div>'
  +'<div style="font-size:13px;font-weight:600;color:var(--navy);margin-bottom:4px">Manual Entry</div>'
  +'<div style="font-size:11px;color:#718096">Fill in the form fields yourself</div>'
  +'</button>'
  +'<button id="spoPDFBtn" style="padding:18px 12px;border:2px solid var(--border);border-radius:10px;background:#fff;cursor:pointer;font-family:\'DM Sans\',sans-serif;transition:border-color .2s">'
  +'<div style="font-size:22px;margin-bottom:8px">📄</div>'
  +'<div style="font-size:13px;font-weight:600;color:var(--navy);margin-bottom:4px">Upload PDF</div>'
  +'<div style="font-size:11px;color:#718096">AI reads your PO and auto-fills</div>'
  +'</button>'
  +'</div>'
  +'<div class="mfoot"><button class="btn" id="cancelSPO">Cancel</button></div>');

  document.getElementById('cancelSPO').addEventListener('click',closeM);

  // Manual entry path
  document.getElementById('spoManualBtn').addEventListener('click',function(){
    oSPOForm({spref:nr,job_ref:'',bu:'',supplier:'',description:'',amount:0,ordered:td()});
  });

  // PDF upload path
  document.getElementById('spoPDFBtn').addEventListener('click',function(){
    closeM();
    openM('<div class="mtitle">Upload Supplier PO — PDF</div>'
    +'<div id="spoDropZone" style="border:2px dashed var(--border);border-radius:10px;padding:32px;text-align:center;cursor:pointer;transition:border-color .2s;margin-bottom:14px">'
    +'<div style="font-size:32px;margin-bottom:10px">📄</div>'
    +'<div style="font-size:13px;font-weight:600;color:var(--navy);margin-bottom:4px">Click to select PO PDF</div>'
    +'<div style="font-size:11px;color:#718096">Claude AI will read the document and auto-populate the form</div>'
    +'<input type="file" id="spoPDFInput" accept=".pdf" style="display:none">'
    +'</div>'
    +'<div id="spoAIStatus" style="display:none;background:#f4f6f9;border-radius:8px;padding:12px;font-size:12px;color:#718096;text-align:center;margin-bottom:14px">'
    +'<span id="spoAIMsg">Reading PDF...</span>'
    +'</div>'
    +'<div class="mfoot"><button class="btn" id="cancelSPOPDF">Cancel</button></div>');

    document.getElementById('cancelSPOPDF').addEventListener('click',closeM);

    var dz=document.getElementById('spoDropZone');
    var fi=document.getElementById('spoPDFInput');

    dz.addEventListener('click',function(){fi.click();});
    dz.addEventListener('dragover',function(e){e.preventDefault();dz.style.borderColor='var(--navy)';});
    dz.addEventListener('dragleave',function(){dz.style.borderColor='var(--border)';});
    dz.addEventListener('drop',function(e){e.preventDefault();dz.style.borderColor='var(--border)';if(e.dataTransfer.files[0])processPDFPO(e.dataTransfer.files[0]);});
    fi.addEventListener('change',function(){if(fi.files[0])processPDFPO(fi.files[0]);});
  });
}

function processPDFPO(file){
  var status=document.getElementById('spoAIStatus');
  var msg=document.getElementById('spoAIMsg');
  if(!status||!msg)return;
  status.style.display='block';
  msg.textContent='Reading your PDF...';

  var fileURL=URL.createObjectURL(file);
  pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  pdfjsLib.getDocument(fileURL).promise.then(function(pdf){
    var pages=[];
    for(var i=1;i<=pdf.numPages;i++){pages.push(i);}
    return Promise.all(pages.map(function(n){
      return pdf.getPage(n).then(function(page){
        return page.getTextContent().then(function(tc){
          return tc.items.map(function(it){return it.str;}).join(' ');
        });
      });
    }));
  }).then(function(pageTexts){
    var txt=pageTexts.join(' ');
    msg.textContent='Extracting fields...';

    var parsed={spref:'SPO-'+String(spos.length+1).padStart(3,'0'),job_ref:'',bu:'',supplier:'',description:'',amount:0,ordered:td()};

    // PO Number
    var m1=txt.match(/NUMBER[:\s]+([A-Z0-9\-]+)/i);
    if(m1)parsed.spref=m1[1].trim();

    // MM Reference
    var m2=txt.match(/REFERENCE[:\s]+(MM\d+)/i)||txt.match(/\b(MM\d{3,})\b/);
    if(m2)parsed.job_ref=m2[1].trim();

    // Supplier name — on MM POs appears between SERVICES and VAT NO: (supplier side)
    var m3=txt.match(/SERVICES\s+([A-Z][A-Z\s&]{2,30}?)\s+SUPPLIER\s+VAT/);
    if(!m3)m3=txt.match(/AND\s+SERVICES\s+([A-Z][A-Z\s&]{2,30}?)\s+VAT/);
    if(m3)parsed.supplier=m3[1].trim();

    // Date
    var m4=txt.match(/(?:^|\s)DATE[:\s]+(\d{2}\/\d{2}\/\d{4})/i);
    if(m4){var pt=m4[1].split('/');parsed.ordered=pt[2]+'-'+pt[1]+'-'+pt[0];}

    // Excl Total
    var m5=txt.match(/Total\s+Exclusive[:\s]+R?\s*([\d\s,]+\.?\d*)/i);
    if(m5)parsed.amount=parseFloat(m5[1].replace(/[\s,]/g,''))||0;

    // Description
    var m6=txt.match(/\d+\s+OFF\s+(.{10,80}?)(?:\s+R\d|\s+\d+\.)/);
    if(m6)parsed.description=m6[1].trim().substring(0,120);
    else if(parsed.supplier)parsed.description='Supplier PO from '+parsed.supplier;

    closeM();
    oSPOForm(parsed,true);
  }).catch(function(e){
    msg.textContent='Error: '+e.message;
    toast('PDF read failed — try manual entry','e');
  });
}

function oSPOForm(d,fromPDF){
  openM('<div class="mtitle">New Supplier PO'+(fromPDF?' <span style="background:#f0fff4;color:#276749;border:1px solid #c6f6d5;font-size:10px;font-weight:600;padding:2px 8px;border-radius:20px;margin-left:8px">✓ AI Auto-filled</span>':'')+'</div>'
  +(fromPDF?'<div style="background:#f0fff4;border:1px solid #c6f6d5;border-radius:6px;padding:9px 12px;font-size:11px;color:#276749;margin-bottom:14px">✓ Fields populated from PDF — please review before saving</div>':'')
  +'<div class="f2"><div class="mfr"><label>SPO ref</label><input id="mSr" value="'+(d.spref||'')+'"></div><div class="mfr"><label>Job number (MM ref)</label><input id="mSj" value="'+(d.job_ref||'')+'"></div></div>'
  +'<div class="f2"><div class="mfr"><label>Business unit</label>'+buS('mSb',d.bu||'')+'</div><div class="mfr"><label>Supplier</label><input id="mSs" value="'+(d.supplier||'')+'"></div></div>'
  +'<div class="mfr"><label>Description</label><textarea id="mSd">'+(d.description||'')+'</textarea></div>'
  +'<div class="f2"><div class="mfr"><label>Excl. Amount (R)</label><input type="text" inputmode="decimal" id="mSa" value="'+(d.amount||0)+'"></div><div class="mfr"><label>Date ordered</label><input type="date" id="mSdt" value="'+(d.ordered||td())+'"></div></div>'
  +'<div class="mfoot"><button class="btn" id="cancelSPO">Cancel</button><button class="btn btn-p" id="saveSPO">Save PO</button></div>');

  document.getElementById('cancelSPO').addEventListener('click',closeM);
  document.getElementById('saveSPO').addEventListener('click',function(){
    dbPost('supplier_pos',{spref:gv('mSr'),job_ref:gv('mSj'),bu:gv('mSb'),supplier:gv('mSs'),description:gv('mSd'),amount:gvn('mSa'),ordered:fmtD(gv('mSdt')),received:false})
    .then(function(){closeM();return loadAll();}).then(function(){go('buyer');toast('PO saved','s');}).catch(function(e){toast(e.message,'e');});
  });
}

function oJC(editId){
  var j=editId?(function(){for(var i=0;i<jcs.length;i++){if(jcs[i].id===editId)return jcs[i];}return null;})():null;
  var availOrds=editId?orders:getOpenOrders();
  var ordOpts=availOrds.map(function(o){return '<option value="'+o.ref+'"'+(j&&j.job_ref===o.ref?' selected':'')+'>'+o.ref+' — '+o.client+'</option>';}).join('');
  if(!ordOpts)ordOpts='<option value="">No open orders available</option>';
  var initJob=j?j.job_ref:(availOrds.length?availOrds[0].ref:'');
  var initBU=j?j.bu:(availOrds.length?availOrds[0].bu:'');
  var initRef=j?j.jcref:autoJCRef(initJob);
  openM('<div class="mtitle">'+(editId?'Edit job card':'New job card')+'</div>'
  +'<div class="mfr"><label>Order number (MM ref)</label><select id="mJj" onchange="onJCOrderChange()"><option value="">Select open order...</option>'+ordOpts+'</select></div>'
  +'<div class="f2"><div class="mfr"><label>JC ref (auto-generated)</label><input id="mJr" value="'+initRef+'"></div><div class="mfr"><label>Business unit (auto)</label><input id="mJb" value="'+initBU+'" readonly style="background:#f4f6f9"></div></div>'
  +'<div class="mfr"><label>Assigned to</label><input id="mJa" value="'+(j?j.assigned||'':'')+'"></div>'
  +'<div class="mfr"><label>Description</label><input id="mJd" value="'+(j?j.description||'':'')+'"></div>'
  +'<div class="f2"><div class="mfr"><label>Budget hours</label><input type="text" inputmode="decimal" id="mJbh" value="'+(j?j.budget_hrs||0:0)+'"></div><div class="mfr"><label>Actual hours</label><input type="text" inputmode="decimal" id="mJah" value="'+(j?j.actual_hrs||0:0)+'"></div></div>'
  +'<div class="f2"><div class="mfr"><label>Material budget (R)</label><input type="text" inputmode="decimal" id="mJmb" value="'+(j?j.mat_budget||0:0)+'"></div><div class="mfr"><label>Material actual (R)</label><input type="text" inputmode="decimal" id="mJma" value="'+(j?j.mat_actual||0:0)+'"></div></div>'
  +'<div class="mfr"><label>Status</label><select id="mJs">'+['Open','In progress','Completed'].map(function(s){return '<option'+(j&&j.status===s?' selected':'')+'>'+s+'</option>';}).join('')+'</select></div>'
  +'<div class="mfoot"><button class="btn" id="cancelJC">Cancel</button><button class="btn btn-p" id="saveJC">'+(editId?'Update job card':'Save job card')+'</button></div>');
  document.getElementById('cancelJC').addEventListener('click',closeM);
  document.getElementById('saveJC').addEventListener('click',function(){
    var jobRef=gv('mJj');
    if(!jobRef){toast('Please select an open order','e');return;}
    var ord=null;for(var i=0;i<orders.length;i++){if(sameRef(orders[i].ref,jobRef)){ord=orders[i];break;}}
    var data={jcref:gv('mJr'),job_ref:jobRef,bu:ord?ord.bu:gv('mJb'),description:gv('mJd'),assigned:gv('mJa'),budget_hrs:gvn('mJbh'),actual_hrs:gvn('mJah'),mat_budget:gvn('mJmb'),mat_actual:gvn('mJma'),status:gv('mJs')};
    var pr=editId?dbPatch('job_cards','id=eq.'+editId,data):dbPost('job_cards',data);
    pr.then(function(){closeM();return loadAll();}).then(function(){go('jc');toast(editId?'Job card updated':'Job card saved','s');}).catch(function(e){toast(e.message,'e');});
  });
}

function onJCOrderChange(){
  var jobRef=gv('mJj');
  var ord=null;for(var i=0;i<orders.length;i++){if(sameRef(orders[i].ref,jobRef)){ord=orders[i];break;}}
  if(ord){
    document.getElementById('mJb').value=ord.bu;
    document.getElementById('mJr').value=autoJCRef(jobRef);
  }
}

function expLeads(){
  var bu=gv('lbu'),st=gv('lst');
  var f=leads.filter(function(l){return l.status!=='Moved'&&(!bu||l.bu===bu)&&(!st||l.status===st);});
  xlx(f.map(function(l){return {a:l.ref,b:l.client,c:l.bu,d:l.type,e:l.contact,f:fd(l.received),g:fd(l.quote_due),h:l.status,i:+l.quote_val||0,j:l.notes};}),
  [{k:'a',l:'Ref',w:14},{k:'b',l:'Client',w:22},{k:'c',l:'BU',w:18},{k:'d',l:'Description',w:40},{k:'e',l:'Contact',w:18},{k:'f',l:'Received',w:13},{k:'g',l:'Quote Due',w:12},{k:'h',l:'Status',w:10},{k:'i',l:'Quote Value',w:14},{k:'j',l:'Notes',w:30}],
  'MM_Leads.xlsx','New Business');
}
function expOrders(){
  var bu=gv('obu'),st=gv('ost');
  var f=orders.filter(function(o){return !o.invoiced&&(o.status!=='Cancelled'||st==='Cancelled')&&(!bu||o.bu===bu)&&(!st||o.status===st);});
  xlx(f.map(function(o){return {a:o.ref,b:o.client,c:o.bu,d:o.type,e:+o.order_val||0,f:fd(o.received),g:fd(o.due),h:o.status,i:o.invoiced?'Yes':'No',j:o.notes};}),
  [{k:'a',l:'Job #',w:10},{k:'b',l:'Client',w:22},{k:'c',l:'BU',w:18},{k:'d',l:'Description',w:40},{k:'e',l:'Value',w:14},{k:'f',l:'Received',w:13},{k:'g',l:'Due',w:12},{k:'h',l:'Status',w:12},{k:'i',l:'Invoiced',w:9},{k:'j',l:'Notes',w:30}],
  'MM_Orders.xlsx','Order Book');
}
function expBuyer(){
  var bu=gv('bbu');
  var f=spos.filter(function(p){return !bu||p.bu===bu;});
  xlx(f.map(function(p){return {a:p.spref,b:p.job_ref,c:p.bu,d:p.supplier,e:p.description,f:+p.amount||0,g:fd(p.ordered),h:p.received?'Received':'Pending'};}),
  [{k:'a',l:'SPO Ref',w:12},{k:'b',l:'Job #',w:10},{k:'c',l:'BU',w:18},{k:'d',l:'Supplier',w:22},{k:'e',l:'Description',w:30},{k:'f',l:'Amount',w:14},{k:'g',l:'Ordered',w:13},{k:'h',l:'Status',w:12}],
  'MM_Buyer.xlsx','Supplier POs');
}
function expJC(){
  var bu=gv('jbu'),st=gv('jst');
  var f=jcs.filter(function(j){return (!bu||j.bu===bu)&&(!st||j.status===st);});
  xlx(f.map(function(j){var hV=(+j.actual_hrs||0)-(+j.budget_hrs||0),mV=(+j.mat_actual||0)-(+j.mat_budget||0);return {a:j.jcref,b:j.job_ref,c:j.bu,d:j.description,e:j.assigned,f:+j.budget_hrs||0,g:+j.actual_hrs||0,h:hV,i:+j.mat_budget||0,j:+j.mat_actual||0,k:mV,l:j.status};}),
  [{k:'a',l:'JC Ref',w:12},{k:'b',l:'Job #',w:10},{k:'c',l:'BU',w:18},{k:'d',l:'Description',w:28},{k:'e',l:'Assigned',w:18},{k:'f',l:'Bdg Hrs',w:10},{k:'g',l:'Act Hrs',w:10},{k:'h',l:'Hrs Var',w:10},{k:'i',l:'Mat Bdg',w:14},{k:'j',l:'Mat Act',w:14},{k:'k',l:'Mat Var',w:14},{k:'l',l:'Status',w:12}],
  'MM_JobCards.xlsx','Job Cards');
}
function calcInvLive(jobRef){
  var matSpent=spos.filter(function(p){return sameRef(p.job_ref,jobRef);}).reduce(function(s,p){return s+(+p.amount||0);},0);
  var jobWIs=wis.filter(function(w){return sameRef(w.job_ref,jobRef);});
  var empTotals={},stTotals={};
  jobWIs.forEach(function(w){
    var labData=jrows(w&&w.labour_data);
    labData.forEach(function(e){
      if(!e.emp)return;
      var hrs=(+e.mon||0)+(+e.tue||0)+(+e.wed||0)+(+e.thu||0)+(+e.fri||0)+(+e.sat||0);
      if(!empTotals[e.emp])empTotals[e.emp]=0;
      empTotals[e.emp]+=hrs;
    });
    var stData=jrows(w&&w.standing_data);
    stData.forEach(function(e){
      if(!e.emp)return;
      var hrs=(+e.mon||0)+(+e.tue||0)+(+e.wed||0)+(+e.thu||0)+(+e.fri||0)+(+e.sat||0);
      if(!stTotals[e.emp])stTotals[e.emp]=0;
      stTotals[e.emp]+=hrs;
    });
  });
  function rateOf(n){for(var i=0;i<lrates.length;i++){if(lrates[i].emp_name===n)return +lrates[i].rate||0;}return 0;}
  var labHrs=0,labCost=0,stHrs=0,stCost=0;
  Object.keys(empTotals).forEach(function(n){labHrs+=empTotals[n];labCost+=empTotals[n]*rateOf(n);});
  Object.keys(stTotals).forEach(function(n){stHrs+=stTotals[n];stCost+=stTotals[n]*rateOf(n);});
  return {matSpent:Math.round(matSpent),labHrs:labHrs,labCost:Math.round(labCost),stHrs:stHrs,stCost:Math.round(stCost),poCount:spos.filter(function(p){return sameRef(p.job_ref,jobRef);}).length,wiCount:jobWIs.length};
}

function oInv(id){
  var i=null;for(var x=0;x<invs.length;x++){if(invs[x].id===id){i=invs[x];break;}}
  if(!i)return;
  var live=calcInvLive(i.job_ref);
  openM('<div class="mtitle">Edit invoice — '+(i.job_ref||'')+'</div>'
  +'<div style="background:#f4f6f9;border-radius:8px;padding:11px 13px;margin-bottom:13px;font-size:11px">'
  +'<div style="font-weight:700;color:var(--navy);margin-bottom:5px">Live platform data for '+(i.job_ref||'')+'</div>'
  +'<div style="color:#718096;line-height:1.7">Buyer Sheet: '+live.poCount+' PO'+(live.poCount!==1?'s':'')+' = <strong style="color:var(--navy)">'+R(live.matSpent)+'</strong><br>'
  +'Work Instructions: '+live.wiCount+' WI'+(live.wiCount!==1?'s':'')+' | '+live.labHrs+' hrs = <strong style="color:var(--navy)">'+R(live.labCost)+'</strong>'
  +(live.stHrs>0?'<br>Standing time: '+live.stHrs+' hrs = <strong style="color:#c53030">'+R(live.stCost)+'</strong>':'')+'</div>'
  +'<button class="btn btn-sm" id="pullLiveBtn" style="margin-top:8px;background:var(--navy);color:#fff;border-color:var(--navy)">&#8635; Pull live figures into form</button>'
  +'</div>'
  +'<div class="f2"><div class="mfr"><label>Invoice ref</label><input id="eIr" value="'+(i.inv_ref||'')+'"></div><div class="mfr"><label>Invoice date</label><input type="date" id="eId" value="'+(i.invoiced_date||'')+'"></div></div>'
  +'<div class="f2"><div class="mfr"><label>Client</label><input id="eIc" value="'+(i.client||'')+'" readonly style="background:#f4f6f9"></div><div class="mfr"><label>Invoice value (R)</label><input type="text" inputmode="decimal" id="eIv" value="'+(i.order_val||0)+'" oninput="calcInvProfit()"></div></div>'
  +'<div style="margin:13px 0 6px;font-size:10px;font-weight:700;color:var(--navy);text-transform:uppercase;letter-spacing:.07em;border-bottom:2px solid var(--navy);padding-bottom:4px">Cost Capture — Backlog Entry</div>'
  +(i.cost_locked?'<div style="background:#f7fafc;border:1px solid #e2e8f0;border-radius:6px;padding:8px 11px;font-size:11px;color:#4a5568;margin-bottom:11px">&#128274; Costs are <strong>locked</strong> on this invoice. Live changes on the Buyer Sheet and WIs are ignored. Unlock from the register to follow live costs again.</div>'
      :'<div style="background:#ebf4ff;border:1px solid #bee3f8;border-radius:6px;padding:8px 11px;font-size:11px;color:#1e3a5f;margin-bottom:11px">This invoice follows live costs from the Buyer Sheet and WIs. Saving a different figure below will <strong>lock</strong> it at what you enter.</div>')
  +'<div class="f2"><div class="mfr"><label>Material cost (R)</label><input type="text" inputmode="decimal" id="eIm" value="'+(i.cost_locked?(i.mat_cost||0):live.matSpent)+'" oninput="calcInvProfit()"></div><div class="mfr"><label>Labour cost (R)</label><input type="text" inputmode="decimal" id="eIl" value="'+(i.cost_locked?(i.labour_cost||0):live.labCost)+'" oninput="calcInvProfit()"></div></div>'
  +'<div class="f2"><div class="mfr"><label>Labour hours (record only)</label><input type="text" inputmode="decimal" id="eIlh" value="'+(i.labour_hrs||0)+'"></div><div class="mfr"><label>Standing hours (record only)</label><input type="text" inputmode="decimal" id="eIsh" value="'+(i.standing_hrs||0)+'"></div></div>'
  +'<div class="f2"><div class="mfr"><label>Overheads (R)</label><input type="text" inputmode="decimal" id="eIo" value="'+(i.overheads||0)+'" oninput="calcInvProfit()"></div><div class="mfr"><label>Status</label><select id="eIs"><option'+(i.status==='Outstanding'?' selected':'')+'>Outstanding</option><option'+(i.status==='Paid'?' selected':'')+'>Paid</option></select></div></div>'
  +'<div style="background:#f8fafc;border:2px solid var(--navy);border-radius:8px;padding:11px 13px;margin-bottom:11px">'
  +'<div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span style="color:#718096">Total cost</span><strong class="mono" id="invTotCost">R 0</strong></div>'
  +'<div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700"><span>Gross profit</span><strong class="mono" id="invProfit">R 0</strong></div>'
  +'<div style="display:flex;justify-content:space-between;font-size:12px;margin-top:3px"><span style="color:#718096">Margin</span><strong class="mono" id="invMargin">0%</strong></div>'
  +'</div>'
  +'<div class="mfoot"><button class="btn" id="cancelInvE">Cancel</button><button class="btn btn-p" id="saveInvE">Update invoice</button></div>');

  setTimeout(calcInvProfit,50);
  document.getElementById('cancelInvE').addEventListener('click',closeM);
  document.getElementById('pullLiveBtn').addEventListener('click',function(){
    document.getElementById('eIm').value=live.matSpent;
    document.getElementById('eIl').value=live.labCost;
    document.getElementById('eIlh').value=live.labHrs;
    document.getElementById('eIsh').value=live.stHrs;
    calcInvProfit();
    toast('Live figures pulled in','s');
  });
  document.getElementById('saveInvE').addEventListener('click',function(){
    var newMat=gvn('eIm'),newLab=gvn('eIl');
    var lockNow=i.cost_locked||Math.abs(newMat-live.matSpent)>=1||Math.abs(newLab-live.labCost)>=1;
    var data={inv_ref:gv('eIr'),order_val:gvn('eIv'),mat_cost:newMat,labour_cost:newLab,labour_hrs:gvn('eIlh'),standing_hrs:gvn('eIsh'),overheads:gvn('eIo'),invoiced_date:fmtD(gv('eId')),status:gv('eIs'),cost_locked:lockNow};
    dbPatch('invoices','id=eq.'+id,data).then(function(){closeM();return loadAll();}).then(function(){go('fin');toast('Invoice updated','s');}).catch(function(e){toast(e.message,'e');});
  });
}

function calcInvProfit(){
  var v=gvn('eIv'),m=gvn('eIm'),l=gvn('eIl'),o=gvn('eIo');
  var tot=m+l+o, p=v-tot, mg=v>0?Math.round(p/v*100):0;
  var tc=document.getElementById('invTotCost'),pr=document.getElementById('invProfit'),mr=document.getElementById('invMargin');
  if(tc)tc.textContent=R(tot);
  if(pr){pr.textContent=R(p);pr.style.color=p>=0?'#276749':'#c53030';}
  if(mr){mr.textContent=mg+'%';mr.style.color=mg>=15?'#276749':mg>=0?'#d97706':'#c53030';}
}

function expFin(){
  var bu=gv('fbu');
  var f=invs.filter(function(i){return !bu||i.bu===bu;});
  xlx(f.map(function(i){var ef=invEff(i);var p=invProfit(i);var m=(+i.order_val||0)>0?Math.round(p/(+i.order_val||1)*100):0;return {a:i.inv_ref,b:i.job_ref,c:i.client,d:i.bu,e:+i.order_val||0,f:ef.mat,g:ef.lab,h:+i.overheads||0,i:p,j:m+'%',k:fd(i.invoiced_date),l:i.status};}),
  [{k:'a',l:'Invoice Ref',w:14},{k:'b',l:'Job #',w:10},{k:'c',l:'Client',w:22},{k:'d',l:'BU',w:18},{k:'e',l:'Value',w:16},{k:'f',l:'Mat Cost',w:14},{k:'g',l:'Labour',w:14},{k:'h',l:'Overhead',w:14},{k:'i',l:'Profit',w:14},{k:'j',l:'Margin',w:10},{k:'k',l:'Date',w:13},{k:'l',l:'Status',w:12}],
  'MM_Finance.xlsx','Finance');
}


// ── LABOUR RATES ─────────────────────────────────────────────────────────────

// ── UPGRADED JOB CARD FORM ────────────────────────────────────────────────────
function oJCFull(editId){
  var j=editId?(function(){for(var i=0;i<jcs.length;i++){if(jcs[i].id===editId)return jcs[i];}return null;})():null;
  var availOrds=editId?orders:getOpenOrders();
  var ordOpts=availOrds.map(function(o){return '<option value="'+o.ref+'"'+(j&&j.job_ref===o.ref?' selected':'')+'>'+o.ref+' — '+o.client+'</option>';}).join('');
  if(!ordOpts)ordOpts='<option value="">No open orders available</option>';
  var initJob=j?j.job_ref:(availOrds.length?availOrds[0].ref:'');
  var initBU=j?j.bu:(availOrds.length?availOrds[0].bu:'');
  var initRef=j?j.jcref:autoJCRef(initJob);
  // Build employee dropdowns from labour rates
  var empOpts='<option value="">Select employee...</option>'+lrates.filter(function(r){return r.active;}).map(function(r){return '<option value="'+r.emp_name+'">'+r.emp_name+' ('+r.trade+') — '+R(+r.rate)+'/hr</option>';}).join('');
  // Labour rows — 10 rows
  var labRows='';
  var labData=jrows(j&&j.labour_data);
  for(var i=0;i<10;i++){
    var ld=labData[i]||{emp:'',trade:'',mon:0,tue:0,wed:0,thu:0,fri:0,sat:0};
    labRows+='<tr><td><select class="lab-emp" data-row="'+i+'" style="width:100%;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px"><option value="">—</option>'+lrates.filter(function(r){return r.active;}).map(function(r){return '<option value="'+r.emp_name+'"'+(ld.emp===r.emp_name?' selected':'')+'>'+r.emp_name+'</option>';}).join('')+'</select></td>'
    +'<td><input type="text" inputmode="decimal" class="lab-mon" data-row="'+i+'" value="'+(ld.mon||0)+'" style="width:38px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0" max="24"></td>'
    +'<td><input type="text" inputmode="decimal" class="lab-tue" data-row="'+i+'" value="'+(ld.tue||0)+'" style="width:38px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0" max="24"></td>'
    +'<td><input type="text" inputmode="decimal" class="lab-wed" data-row="'+i+'" value="'+(ld.wed||0)+'" style="width:38px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0" max="24"></td>'
    +'<td><input type="text" inputmode="decimal" class="lab-thu" data-row="'+i+'" value="'+(ld.thu||0)+'" style="width:38px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0" max="24"></td>'
    +'<td><input type="text" inputmode="decimal" class="lab-fri" data-row="'+i+'" value="'+(ld.fri||0)+'" style="width:38px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0" max="24"></td>'
    +'<td><input type="text" inputmode="decimal" class="lab-sat" data-row="'+i+'" value="'+(ld.sat||0)+'" style="width:38px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0" max="24"></td>'
    +'<td class="mono" id="labTot'+i+'" style="font-size:11px;text-align:center;font-weight:600">0</td></tr>';
  }
  // Standing time rows — 5 rows
  var stRows='';
  var stData=jrows(j&&j.standing_data);
  for(var k=0;k<5;k++){
    var sd=stData[k]||{emp:'',reason:'',mon:0,tue:0,wed:0,thu:0,fri:0,sat:0};
    stRows+='<tr><td><select class="st-emp" style="width:100%;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px"><option value="">—</option>'+lrates.filter(function(r){return r.active;}).map(function(r){return '<option value="'+r.emp_name+'"'+(sd.emp===r.emp_name?' selected':'')+'>'+r.emp_name+'</option>';}).join('')+'</select></td>'
    +'<td><input type="text" class="st-rsn" value="'+(sd.reason||'')+'" placeholder="Reason" style="width:90px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px"></td>'
    +'<td><input type="text" inputmode="decimal" class="st-mon" value="'+(sd.mon||0)+'" style="width:38px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0" max="24"></td>'
    +'<td><input type="text" inputmode="decimal" class="st-tue" value="'+(sd.tue||0)+'" style="width:38px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0" max="24"></td>'
    +'<td><input type="text" inputmode="decimal" class="st-wed" value="'+(sd.wed||0)+'" style="width:38px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0" max="24"></td>'
    +'<td><input type="text" inputmode="decimal" class="st-thu" value="'+(sd.thu||0)+'" style="width:38px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0" max="24"></td>'
    +'<td><input type="text" inputmode="decimal" class="st-fri" value="'+(sd.fri||0)+'" style="width:38px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0" max="24"></td>'
    +'<td><input type="text" inputmode="decimal" class="st-sat" value="'+(sd.sat||0)+'" style="width:38px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0" max="24"></td></tr>';
  }
  // Material rows — 10 rows
  var matRows='';
  var matData=jrows(j&&j.mat_data);
  for(var m=0;m<10;m++){
    var md=matData[m]||{desc:'',qty:0,unit:'',cost:0};
    matRows+='<tr><td style="width:30px;color:#a0aec0;font-size:11px;text-align:center">'+(m+1)+'</td>'
    +'<td><input type="text" class="mat-desc" value="'+(md.desc||'')+'" style="width:100%;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px"></td>'
    +'<td><input type="text" inputmode="decimal" class="mat-qty" value="'+(md.qty||0)+'" style="width:50px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0"></td>'
    +'<td><input type="text" class="mat-unit" value="'+(md.unit||'')+'" placeholder="kg/m/ea" style="width:50px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center"></td>'
    +'<td><input type="text" inputmode="decimal" class="mat-cost" value="'+(md.cost||0)+'" style="width:70px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:right" min="0"></td>'
    +'<td class="mono" id="matTot'+m+'" style="font-size:11px;text-align:right;font-weight:600">R 0</td></tr>';
  }

  openM('<div class="mtitle">'+(editId?'Edit job card':'New job card — Daily Capture')+'</div>'
  // Job Info
  +'<div class="mfr"><label>Order number (MM ref)</label><select id="mJj" onchange="onJCOrderChange()"><option value="">Select order...</option>'+ordOpts+'</select></div>'
  +'<div class="f2"><div class="mfr"><label>JC ref</label><input id="mJr" value="'+initRef+'"></div><div class="mfr"><label>Business unit</label><input id="mJb" value="'+initBU+'" readonly style="background:#f4f6f9"></div></div>'
  +'<div class="f2"><div class="mfr"><label>Foreman</label><input id="mJfm" value="'+(j?j.foreman||'':'')+'"></div><div class="mfr"><label>Priority</label><select id="mJpri"><option'+(j&&j.priority==='High'?' selected':'')+'>High</option><option'+((!j||j.priority==='Normal')?' selected':'')+'>Normal</option><option'+(j&&j.priority==='Low'?' selected':'')+'>Low</option></select></div></div>'
  +'<div class="mfr"><label>Description</label><input id="mJd" value="'+(j?j.description||'':'')+'"></div>'
  // Material Cost section
  +'<div style="margin:14px 0 6px;font-size:11px;font-weight:700;color:var(--navy);text-transform:uppercase;letter-spacing:.07em;border-bottom:2px solid var(--navy);padding-bottom:4px">3. Material Cost</div>'
  +'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr><th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);width:30px">#</th><th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:left">Description</th><th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:center">Qty</th><th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:center">Unit</th><th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:right">Unit Cost</th><th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:right">Total</th></tr></thead><tbody id="matBody">'+matRows+'</tbody><tfoot><tr><td colspan="5" style="padding:6px 5px;font-weight:700;text-align:right;font-size:11px">TOTAL MATERIAL COST:</td><td id="matGrandTotal" style="padding:6px 5px;font-weight:700;font-family:\'DM Mono\',monospace;text-align:right;color:var(--navy)">R 0</td></tr></tfoot></table></div>'
  +'<div class="f2" style="margin-top:8px"><div class="mfr"><label>Material budget (R)</label><input type="text" inputmode="decimal" id="mJmb" value="'+(j?j.mat_budget||0:0)+'"></div><div class="mfr"><label>Material actual (R) — auto from above</label><input type="text" inputmode="decimal" id="mJma" value="'+(j?j.mat_actual||0:0)+'" style="background:#f4f6f9" readonly></div></div>'
  // Labour Hours section
  +'<div style="margin:14px 0 6px;font-size:11px;font-weight:700;color:var(--navy);text-transform:uppercase;letter-spacing:.07em;border-bottom:2px solid var(--navy);padding-bottom:4px">4. Labour Hours</div>'
  +'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr><th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:left;min-width:120px">Employee</th><th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:center;width:42px">Mon</th><th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:center;width:42px">Tue</th><th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:center;width:42px">Wed</th><th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:center;width:42px">Thu</th><th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:center;width:42px">Fri</th><th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:center;width:42px">Sat</th><th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:center;width:42px">Total</th></tr></thead><tbody id="labBody">'+labRows+'</tbody><tfoot><tr><td style="padding:6px 5px;font-weight:700;font-size:11px">TOTAL HOURS:</td><td colspan="6"></td><td id="labGrandTotal" style="padding:6px 5px;font-weight:700;font-family:\'DM Mono\',monospace;text-align:center;color:var(--navy)">0</td></tr></tfoot></table></div>'
  +'<div class="f2" style="margin-top:8px"><div class="mfr"><label>Budget hours</label><input type="text" inputmode="decimal" id="mJbh" value="'+(j?j.budget_hrs||0:0)+'"></div><div class="mfr"><label>Actual hours — auto from above</label><input type="text" inputmode="decimal" id="mJah" value="'+(j?j.actual_hrs||0:0)+'" style="background:#f4f6f9" readonly></div></div>'
  // Standing Time section
  +'<div style="margin:14px 0 6px;font-size:11px;font-weight:700;color:#9b1c1c;text-transform:uppercase;letter-spacing:.07em;border-bottom:2px solid #9b1c1c;padding-bottom:4px">5. Standing Time</div>'
  +'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr><th style="padding:5px;background:#fff5f5;border-bottom:1px solid var(--border);text-align:left;min-width:120px">Employee</th><th style="padding:5px;background:#fff5f5;border-bottom:1px solid var(--border);text-align:left;min-width:100px">Reason</th><th style="padding:5px;background:#fff5f5;border-bottom:1px solid var(--border);text-align:center;width:42px">Mon</th><th style="padding:5px;background:#fff5f5;border-bottom:1px solid var(--border);text-align:center;width:42px">Tue</th><th style="padding:5px;background:#fff5f5;border-bottom:1px solid var(--border);text-align:center;width:42px">Wed</th><th style="padding:5px;background:#fff5f5;border-bottom:1px solid var(--border);text-align:center;width:42px">Thu</th><th style="padding:5px;background:#fff5f5;border-bottom:1px solid var(--border);text-align:center;width:42px">Fri</th><th style="padding:5px;background:#fff5f5;border-bottom:1px solid var(--border);text-align:center;width:42px">Sat</th></tr></thead><tbody id="stBody">'+stRows+'</tbody></table></div>'
  // Status and save
  +'<div class="f2" style="margin-top:12px"><div class="mfr"><label>Status</label><select id="mJs">'+['Open','In progress','Completed'].map(function(s){return '<option'+(j&&j.status===s?' selected':'')+'>'+s+'</option>';}).join('')+'</select></div><div class="mfr"><label>Week starting (date)</label><input type="date" id="mJwk" value="'+(j?j.week_start||td():td())+'"></div></div>'
  +'<div class="mfoot"><button class="btn" id="cancelJC">Cancel</button><button class="btn btn-p" id="saveJC">'+(editId?'Update job card':'Save job card')+'</button></div>');

  // Wire up totals calculators
  setTimeout(function(){
    function calcLabRow(i){
      var days=['mon','tue','wed','thu','fri','sat'];
      var tot=0;
      days.forEach(function(d){var el=document.querySelector('.lab-'+d+'[data-row="'+i+'"]');if(el)tot+=(num(el.value)||0);});
      var tEl=document.getElementById('labTot'+i);if(tEl)tEl.textContent=tot;
      calcLabTotal();
    }
    function calcLabTotal(){
      var total=0;
      for(var i=0;i<10;i++){var el=document.getElementById('labTot'+i);if(el)total+=(+el.textContent||0);}
      var gt=document.getElementById('labGrandTotal');if(gt)gt.textContent=total;
      var ah=document.getElementById('mJah');if(ah)ah.value=total;
    }
    function calcMatRow(m){
      var qty=num((document.querySelectorAll('.mat-qty')[m]||{}).value);
      var cost=num((document.querySelectorAll('.mat-cost')[m]||{}).value);
      var tot=qty*cost;
      var tEl=document.getElementById('matTot'+m);if(tEl)tEl.textContent='R '+Math.round(tot).toLocaleString('en-ZA');
      calcMatTotal();
    }
    function calcMatTotal(){
      var total=0;
      for(var m=0;m<10;m++){var qty=num((document.querySelectorAll('.mat-qty')[m]||{}).value);var cost=num((document.querySelectorAll('.mat-cost')[m]||{}).value);total+=qty*cost;}
      var gt=document.getElementById('matGrandTotal');if(gt)gt.textContent='R '+Math.round(total).toLocaleString('en-ZA');
      var ma=document.getElementById('mJma');if(ma)ma.value=Math.round(total);
    }
    // Init totals
    for(var i=0;i<10;i++){calcLabRow(i);}
    for(var m=0;m<10;m++){calcMatRow(m);}
    // Event listeners
    document.querySelectorAll('.lab-mon,.lab-tue,.lab-wed,.lab-thu,.lab-fri,.lab-sat').forEach(function(el){
      el.addEventListener('input',function(){calcLabRow(+this.getAttribute('data-row'));});
    });
    document.querySelectorAll('.mat-qty,.mat-cost').forEach(function(el,idx){
      el.addEventListener('input',function(){calcMatRow(Math.floor(idx/2));});
    });

    document.getElementById('cancelJC').addEventListener('click',closeM);
    document.getElementById('saveJC').addEventListener('click',function(){
      var jobRef=gv('mJj');
      if(!jobRef){toast('Please select an order','e');return;}
      var ord=null;for(var i=0;i<orders.length;i++){if(sameRef(orders[i].ref,jobRef)){ord=orders[i];break;}}
      // Collect labour data
      var labArr=[];
      for(var i=0;i<10;i++){
        var emp=document.querySelectorAll('.lab-emp')[i];
        if(emp&&emp.value){
          labArr.push({emp:emp.value,mon:num((document.querySelectorAll('.lab-mon')[i]||{}).value),tue:num((document.querySelectorAll('.lab-tue')[i]||{}).value),wed:num((document.querySelectorAll('.lab-wed')[i]||{}).value),thu:num((document.querySelectorAll('.lab-thu')[i]||{}).value),fri:num((document.querySelectorAll('.lab-fri')[i]||{}).value),sat:num((document.querySelectorAll('.lab-sat')[i]||{}).value)});
        }
      }
      // Collect standing time
      var stArr=[];
      var stEmps=document.querySelectorAll('.st-emp');
      var stRsns=document.querySelectorAll('.st-rsn');
      for(var k=0;k<5;k++){
        if(stEmps[k]&&stEmps[k].value){
          stArr.push({emp:stEmps[k].value,reason:stRsns[k]?stRsns[k].value:'',mon:num((document.querySelectorAll('.st-mon')[k]||{}).value),tue:num((document.querySelectorAll('.st-tue')[k]||{}).value),wed:num((document.querySelectorAll('.st-wed')[k]||{}).value),thu:num((document.querySelectorAll('.st-thu')[k]||{}).value),fri:num((document.querySelectorAll('.st-fri')[k]||{}).value),sat:num((document.querySelectorAll('.st-sat')[k]||{}).value)});
        }
      }
      // Collect material data
      var matArr=[];
      for(var m=0;m<10;m++){
        var desc=document.querySelectorAll('.mat-desc')[m];
        if(desc&&desc.value){
          matArr.push({desc:desc.value,qty:num((document.querySelectorAll('.mat-qty')[m]||{}).value),unit:document.querySelectorAll('.mat-unit')[m]?(document.querySelectorAll('.mat-unit')[m].value||''):'',cost:num((document.querySelectorAll('.mat-cost')[m]||{}).value)});
        }
      }
      var totalActHrs=gvn('mJah');
      var totalMatActual=gvn('mJma');
      var data={jcref:gv('mJr'),job_ref:jobRef,bu:ord?ord.bu:gv('mJb'),description:gv('mJd'),foreman:gv('mJfm'),priority:gv('mJpri'),assigned:gv('mJfm'),budget_hrs:gvn('mJbh'),actual_hrs:totalActHrs,mat_budget:gvn('mJmb'),mat_actual:totalMatActual,status:gv('mJs'),week_start:fmtD(gv('mJwk')),labour_data:JSON.stringify(labArr),standing_data:JSON.stringify(stArr),mat_data:JSON.stringify(matArr)};
      var pr=editId?dbPatch('job_cards','id=eq.'+editId,data):dbPost('job_cards',data);
      pr.then(function(){closeM();return loadAll();}).then(function(){go('jc');toast(editId?'Job card updated':'Job card saved','s');}).catch(function(e){toast(e.message,'e');});
    });
  },100);
}

function oAPIKey(){
  var cur=localStorage.getItem('mm_anthropic_key')||'';
  openM('<div class="mtitle">🔑 Anthropic API Key</div>'
  +'<p style="font-size:12px;color:#718096;margin-bottom:14px">Enter your Anthropic API key. It is stored only in this browser and never sent anywhere except Anthropic.</p>'
  +'<div class="mfr"><label>API Key (starts with sk-ant-...)</label><input id="apiKeyInput" type="password" value="'+cur+'" placeholder="sk-ant-api03-..." style="font-family:monospace;font-size:11px"></div>'
  +(cur?'<p style="font-size:11px;color:#276749;margin-bottom:8px">✓ Key is set</p>':'<p style="font-size:11px;color:#c53030;margin-bottom:8px">⚠ No key set — PDF upload will not work</p>')
  +'<div class="mfoot"><button class="btn" id="cancelAPIKey">Cancel</button><button class="btn btn-p" id="saveAPIKey">Save key</button></div>');
  document.getElementById('cancelAPIKey').addEventListener('click',closeM);
  document.getElementById('saveAPIKey').addEventListener('click',function(){
    var k=document.getElementById('apiKeyInput').value.trim();
    if(!k){toast('Please enter a key','e');return;}
    localStorage.setItem('mm_anthropic_key',k);
    closeM();
    toast('API key saved — PDF upload ready','s');
  });
}

// BU Labour Rates
var BU_RATES={'Fabrication':114.00,'Construction':102.66,'Pumps':207.13,'TMM':105.97,'Motors':60.44,'Wear Protection':73.54,'Mining Supplies':135.02,'Laser Cutting':68.95,
  /* awaiting the rand/hour recovery rate for these three - labour recovers at R0 until set */
  'Consumables':0,'PPE':0,'Stock':0};

function showJobCost(id){
  var o=null;for(var i=0;i<orders.length;i++){if(orders[i].id===id){o=orders[i];break;}}
  if(!o)return;

  // Calculate actuals
  var matSpent=spos.filter(function(p){return sameRef(p.job_ref,o.ref);}).reduce(function(s,p){return s+(+p.amount||0);},0);
  var linkedJCs=jcs.filter(function(j){return sameRef(j.job_ref,o.ref);});
  var totalHrs=linkedJCs.reduce(function(s,j){return s+(+j.actual_hrs||0);},0);
  var buRate=BU_RATES[o.bu]||0;
  var labSpent=Math.round(totalHrs*buRate);
  var totalSpent=matSpent+labSpent;
  var quoteVal=+o.order_val||0;
  var matBudget=linkedJCs.reduce(function(s,j){return s+(+j.mat_budget||0);},0);
  var labBudget=linkedJCs.reduce(function(s,j){return s+(+j.budget_hrs||0);},0)*buRate;
  var totalBudget=matBudget+labBudget||quoteVal;

  // Percentages
  var matPct=matBudget>0?Math.round(matSpent/matBudget*100):0;
  var labPct=labBudget>0?Math.round(labSpent/labBudget*100):0;
  var totPct=totalBudget>0?Math.round(totalSpent/totalBudget*100):0;
  var margin=quoteVal-totalSpent;
  var marginPct=quoteVal>0?Math.round(margin/quoteVal*100):0;

  function tl(pct){
    if(pct>=95)return '<span style="background:#fff5f5;color:#9b1c1c;border:1px solid #fed7d7;padding:2px 8px;border-radius:20px;font-size:10px;font-weight:700">🔴 OVER BUDGET</span>';
    if(pct>=75)return '<span style="background:#fffbeb;color:#92400e;border:1px solid #fcd34d;padding:2px 8px;border-radius:20px;font-size:10px;font-weight:700">🟡 WATCH</span>';
    return '<span style="background:#f0fff4;color:#276749;border:1px solid #c6f6d5;padding:2px 8px;border-radius:20px;font-size:10px;font-weight:700">🟢 ON TRACK</span>';
  }
  function bar(pct){
    var c=pct>=95?'#e53e3e':pct>=75?'#d69e2e':'#38a169';
    var w=Math.min(pct,100);
    return '<div style="background:#f0f2f5;border-radius:4px;height:8px;width:100%;margin-top:4px"><div style="background:'+c+';width:'+w+'%;height:8px;border-radius:4px;transition:width .3s"></div></div>';
  }

  openM('<div class="mtitle">Job Cost Dashboard — '+o.ref+'</div>'
  +'<div style="background:#f4f6f9;border-radius:8px;padding:10px 14px;margin-bottom:14px;font-size:12px;display:flex;gap:20px;flex-wrap:wrap">'
  +'<span><strong>Client:</strong> '+o.client+'</span>'
  +'<span><strong>BU:</strong> '+o.bu+'</span>'
  +'<span><strong>Quote Value:</strong> '+R(quoteVal)+'</span>'
  +'<span><strong>Labour Rate:</strong> '+R(buRate)+'/hr</span>'
  +'</div>'

  // Materials row
  +'<div style="border:1px solid var(--border);border-radius:8px;padding:14px;margin-bottom:10px">'
  +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">'
  +'<span style="font-weight:600;font-size:13px">Materials</span>'+tl(matPct)+'</div>'
  +'<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;font-size:12px;margin-bottom:6px">'
  +'<div><div style="color:#718096;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:2px">Budget</div><div class="mono" style="font-size:14px;font-weight:600">'+R(matBudget)+'</div></div>'
  +'<div><div style="color:#718096;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:2px">Actual Spent</div><div class="mono" style="font-size:14px;font-weight:600;color:'+(matPct>=95?'#c53030':matPct>=75?'#d97706':'#276749')+'">'+R(matSpent)+'</div></div>'
  +'<div><div style="color:#718096;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:2px">% Used</div><div class="mono" style="font-size:14px;font-weight:600">'+matPct+'%</div></div>'
  +'</div>'+bar(matPct)+'</div>'

  // Labour row
  +'<div style="border:1px solid var(--border);border-radius:8px;padding:14px;margin-bottom:10px">'
  +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">'
  +'<span style="font-weight:600;font-size:13px">Labour <span style="font-size:11px;color:#718096;font-weight:400">('+totalHrs+' hrs × '+R(buRate)+'/hr)</span></span>'+tl(labPct)+'</div>'
  +'<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;font-size:12px;margin-bottom:6px">'
  +'<div><div style="color:#718096;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:2px">Budget</div><div class="mono" style="font-size:14px;font-weight:600">'+R(labBudget)+'</div></div>'
  +'<div><div style="color:#718096;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:2px">Actual Cost</div><div class="mono" style="font-size:14px;font-weight:600;color:'+(labPct>=95?'#c53030':labPct>=75?'#d97706':'#276749')+'">'+R(labSpent)+'</div></div>'
  +'<div><div style="color:#718096;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:2px">% Used</div><div class="mono" style="font-size:14px;font-weight:600">'+labPct+'%</div></div>'
  +'</div>'+bar(labPct)+'</div>'

  // Total & Margin
  +'<div style="border:2px solid var(--navy);border-radius:8px;padding:14px;margin-bottom:10px;background:#f8fafc">'
  +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">'
  +'<span style="font-weight:700;font-size:13px;color:var(--navy)">Total Job Cost</span>'+tl(totPct)+'</div>'
  +'<div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:10px;font-size:12px">'
  +'<div><div style="color:#718096;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:2px">Total Spent</div><div class="mono" style="font-size:15px;font-weight:700">'+R(totalSpent)+'</div></div>'
  +'<div><div style="color:#718096;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:2px">Quote Value</div><div class="mono" style="font-size:15px;font-weight:700">'+R(quoteVal)+'</div></div>'
  +'<div><div style="color:#718096;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:2px">Gross Profit</div><div class="mono" style="font-size:15px;font-weight:700;color:'+(margin>=0?'#276749':'#c53030')+'">'+R(margin)+'</div></div>'
  +'<div><div style="color:#718096;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:2px">Margin</div><div class="mono" style="font-size:15px;font-weight:700;color:'+(marginPct>=15?'#276749':marginPct>=0?'#d97706':'#c53030')+'">'+marginPct+'%</div></div>'
  +'</div></div>'

  +'<div style="font-size:11px;color:#718096;margin-bottom:10px">📦 '+spos.filter(function(p){return sameRef(p.job_ref,o.ref);}).length+' supplier POs on Buyer Sheet &nbsp;|&nbsp; 🔧 '+linkedJCs.length+' job card'+(linkedJCs.length!==1?'s':'')+' linked</div>'
  +'<div class="mfoot"><button class="btn" id="closeJobCost">Close</button>'+(o.status==='Completed'&&!o.invoiced?'<button class="btn btn-p" data-id="'+o.id+'" data-action="toFinance">&rarr; Move to Finance</button>':'')+'</div>');

  document.getElementById('closeJobCost').addEventListener('click',closeM);
}


// ── LABOUR RATES ─────────────────────────────────────────────────────────────
function rLRates(){
  /* whoever keeps the rates gets in, not only the full-access logins */
  var canView=canAll()||canLabour();
  if(!canView)return '<div class="empty">Access restricted — CEO, Finance and whoever keeps the labour rates.</div>';
  return '<div class="kpis"><div class="kpi cn"><div class="kpi-l">Active employees</div><div class="kpi-v">'+lrates.filter(function(r){return r.active;}).length+'</div></div><div class="kpi cgo"><div class="kpi-l">Total employees</div><div class="kpi-v">'+lrates.length+'</div></div></div>'
  +'<div class="card"><div class="card-hd"><h3>Employee labour rates</h3><div class="card-hd-r"><button class="btn btn-p btn-sm" id="addLRBtn">+ Add employee</button></div></div>'
  +'<div class="tw"><table><thead><tr><th>Employee name</th><th>Trade / Role</th><th>Business unit</th><th>Team</th><th>Rate per hour (R)</th><th>Status</th><th>Actions</th></tr></thead><tbody>'
  +lrates.map(function(r){var isCap=CAPTAINS.indexOf(r.emp_name)>=0;return '<tr><td style="font-weight:500">'+r.emp_name+(isCap?' <span style="background:#fffbeb;color:#92400e;border:1px solid #fcd34d;font-size:9px;font-weight:700;padding:1px 5px;border-radius:10px;margin-left:4px">CAPTAIN</span>':'')+'</td><td>'+r.trade+'</td><td><span class="badge b-bu">'+r.bu+'</span></td><td style="font-size:11px">'+(r.team?r.team:'<span style="color:#cbd5e0">—</span>')+'</td><td class="mono" style="font-weight:600">'+R(+r.rate)+'</td><td><span class="badge '+(r.active?'b-done':'b-lost')+'">'+(r.active?'Active':'Inactive')+'</span></td><td style="white-space:nowrap"><button class="btn-g" data-id="'+r.id+'" data-action="editLR">&#9998;</button> <button class="btn-d" data-id="'+r.id+'" data-action="delLR">&#10005;</button></td></tr>';}).join('')
  +(lrates.length===0?'<tr><td colspan="7" class="empty">No employees loaded yet — add employees to enable WI labour costing</td></tr>':'')
  +'</tbody></table></div></div>';
}

function oLR(id){
  var r=id?(function(){for(var i=0;i<lrates.length;i++){if(lrates[i].id===id)return lrates[i];}return null;})():{};
  if(!r)r={};
  openM('<div class="mtitle">'+(id?'Edit employee rate':'Add employee')+'</div>'
  +'<div class="mfr"><label>Employee full name</label><input id="mLRn" value="'+(r.emp_name||'')+'"></div>'
  +'<div class="f2"><div class="mfr"><label>Trade / Role</label>'
  +'<input id="mLRt" list="tradeList" value="'+(r.trade||'')+'" '
  +'placeholder="Boilermaker, Welder, Fettler...">'
  +'<datalist id="tradeList">'+TRADES.map(function(t){
      return '<option value="'+t+'">';}).join('')+'</datalist>'
  +'<div style="font-size:10px;color:#8A94A0;margin-top:3px">The Production Report groups '
  +'people by this, so keep to the list where one fits.</div></div><div class="mfr"><label>Business unit</label>'+buS('mLRb',r.bu)+'</div></div>'
  +'<div class="mfr"><label>Team (Fabrication only)</label><select id="mLRteam"><option value="">— No team —</option>'+CAPTAINS.map(function(c){return '<option value="'+c+'"'+(r.team===c?' selected':'')+'>'+c+'\u2019s team</option>';}).join('')+'</select></div>'
  +'<div class="f2"><div class="mfr"><label>Rate per hour (R excl VAT)</label><input type="text" inputmode="decimal" id="mLRr" value="'+(r.rate||0)+'"></div><div class="mfr"><label>Status</label><select id="mLRs"><option value="true"'+(r.active!==false?' selected':'')+'>Active</option><option value="false"'+(r.active===false?' selected':'')+'>Inactive</option></select></div></div>'
  +'<div class="mfoot"><button class="btn" id="cancelLR">Cancel</button><button class="btn btn-p" id="saveLR">'+(id?'Update employee':'Save employee')+'</button></div>');
  document.getElementById('cancelLR').addEventListener('click',closeM);
  document.getElementById('saveLR').addEventListener('click',function(){
    var n=gv('mLRn').trim();
    if(!n){toast('Please enter employee name','e');return;}
    var b={emp_name:n,trade:gv('mLRt'),bu:gv('mLRb'),team:gv('mLRteam'),rate:gvn('mLRr'),active:gv('mLRs')==='true'};
    var p=id?dbPatch('labour_rates','id=eq.'+id,b):dbPost('labour_rates',b);
    p.then(function(){closeM();return loadAll();}).then(function(){go('lrates');toast('Employee saved','s');}).catch(function(e){toast(e.message,'e');});
  });
}

// ── WORK INSTRUCTIONS ────────────────────────────────────────────────────────
function rWI(){
  var myWIs=buScoped()?wis.filter(function(w){return inMyBUs(w.bu);}):wis;
  var noOrderCount=myWIs.filter(function(w){return w.job_ref==='NO_ORDER';}).length;
  return '<div class="kpis"><div class="kpi cn"><div class="kpi-l">Total WIs</div><div class="kpi-v">'+myWIs.length+'</div></div><div class="kpi ca"><div class="kpi-l">In progress</div><div class="kpi-v">'+myWIs.filter(function(w){return w.status==="In progress";}).length+'</div></div><div class="kpi cg"><div class="kpi-l">Completed</div><div class="kpi-v">'+myWIs.filter(function(w){return w.status==="Completed";}).length+'</div></div><div class="kpi '+(noOrderCount>0?'ca':'cg')+'"><div class="kpi-l">Awaiting order</div><div class="kpi-v">'+noOrderCount+'</div><div class="kpi-s">Not yet linked to MM</div></div></div>'
  +'<div class="card"><div class="card-hd"><h3>Work instruction register</h3><div class="card-hd-r"><button class="btn btn-p btn-sm" id="addWIBtn">+ New WI</button></div></div>'
  +'<div class="toolbar"><input type="text" id="wis" placeholder="Search WI number, MM number, description..."><select id="wibu"><option value="">All BUs</option>'+BUS.map(function(b){return '<option>'+b+'</option>';}).join('')+'</select><select id="wist"><option value="">All statuses</option><option>Open</option><option>In progress</option><option>Completed</option></select></div>'
  +'<div class="tw tw-compact"><table><thead><tr><th style="width:88px">WI #</th><th style="width:76px">MM #</th><th style="width:82px">BU</th><th>Description</th><th style="width:80px">Foreman</th><th style="width:70px">Trade</th><th style="width:64px">Start</th><th style="width:64px">Target</th><th style="width:38px;text-align:center">Est</th><th style="width:38px;text-align:center">Act</th><th style="width:44px;text-align:center">Stand</th><th style="width:74px">Status</th><th style="width:74px">Actions</th></tr></thead><tbody id="witb">'
  +rWIRows()+'</tbody></table></div></div>';
}

function rWIRows(){
  var s=document.getElementById('wis')?document.getElementById('wis').value.toLowerCase():'';
  var bu=gv('wibu'),st=gv('wist');
  var f=wis.filter(function(w){
    if(s&&(w.wi_ref+w.job_ref+w.description+w.foreman).toLowerCase().indexOf(s)<0)return false;
    if(bu&&w.bu!==bu)return false;
    if(st&&w.status!==st)return false;
    return true;
  });
  if(!f.length)return '<tr><td colspan="13" class="empty">No work instructions found</td></tr>';
  return f.map(function(w){
    var labData=jrows(w&&w.labour_data);
    var stData=jrows(w&&w.standing_data);
    var actHrs=labData.reduce(function(s,e){return s+(+e.mon||0)+(+e.tue||0)+(+e.wed||0)+(+e.thu||0)+(+e.fri||0)+(+e.sat||0);},0);
    var stHrs=stData.reduce(function(s,e){return s+(+e.mon||0)+(+e.tue||0)+(+e.wed||0)+(+e.thu||0)+(+e.fri||0)+(+e.sat||0);},0);
    var jobCell=w.job_ref==='NO_ORDER'
      ? '<span style="background:#fffbeb;color:#92400e;border:1px solid #fcd34d;padding:1px 6px;border-radius:10px;font-size:10px;font-weight:700">No order</span>'+(w.waybill?'<div style="font-size:10px;color:#718096;margin-top:2px">'+w.waybill+'</div>':'')
      : w.job_ref;
    var shortD=function(d){if(!d)return '\u2014';var p=String(d).split('-');return p.length===3?p[2]+'/'+p[1]:fd(d);};
    return '<tr>'
    +'<td class="mono" style="font-weight:600">'+w.wi_ref+'</td>'
    +'<td class="mono">'+jobCell+'</td>'
    +'<td><span class="badge b-bu">'+w.bu+'</span></td>'
    +'<td title="'+(w.description||'')+'" style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+(w.description||'\u2014')+'</td>'
    +'<td title="'+(w.foreman||'')+'" style="max-width:80px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+(w.foreman||'\u2014')+'</td>'
    +'<td title="'+(w.trade||'')+'" style="max-width:70px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+(w.trade||'\u2014')+'</td>'
    +'<td class="mono">'+shortD(w.start_date)+'</td>'
    +'<td class="mono">'+shortD(w.target_date)+'</td>'
    +'<td class="mono" style="text-align:center">'+w.est_hrs+'</td>'
    +'<td class="mono '+(actHrs>w.est_hrs?'ob':'')+'" style="text-align:center">'+actHrs+'</td>'
    +'<td class="mono '+(stHrs>0?'sla-warn':'')+'" style="text-align:center">'+stHrs+'</td>'
    +'<td>'+obadge(w.status)+'</td>'
    +'<td style="white-space:nowrap"><button class="btn-g" style="padding:2px 3px" data-id="'+w.id+'" data-action="editWI">&#9998;</button><button class="btn-g" style="padding:2px 3px" data-id="'+w.id+'" data-action="printWI" title="Print WI">&#128438;</button><button class="btn-d" style="padding:2px 3px" data-id="'+w.id+'" data-action="delWI">&#10005;</button></td>'
    +'</tr>';
  }).join('');
}

function oWI(editId){
  var w=editId?(function(){for(var i=0;i<wis.length;i++){if(wis[i].id===editId)return wis[i];}return null;})():null;
  var availOrds=getOpenOrders();

  // Auto-generate WI number
  var initJob=w?w.job_ref:(availOrds.length?availOrds[0].ref:'');
  var autoWIRef=function(jobRef){
    if(!jobRef)return '';
    var existing=wis.filter(function(x){return x.job_ref===jobRef;});
    var nextNum=existing.length+1;
    return jobRef+'/'+String(nextNum).padStart(2,'0');
  };
  var initRef=w?w.wi_ref:autoWIRef(initJob);
  var initBU=w?w.bu:(availOrds.length?availOrds[0].bu:'');

  var ordOpts=availOrds.map(function(o){return '<option value="'+o.ref+'"'+(w&&w.job_ref===o.ref?' selected':'')+'>'+o.ref+' — '+o.client+'</option>';}).join('');

  // Employee rows for labour
  var labData=jrows(w&&w.labour_data);
  var labRows='';
  for(var i=0;i<12;i++){
    var ld=labData[i]||{emp:'',mon:0,tue:0,wed:0,thu:0,fri:0,sat:0,kg:0,done:false};
    var empOpts='<option value="">— Select —</option>'+lrates.filter(function(r){return r.active;}).map(function(r){return '<option value="'+r.emp_name+'"'+(ld.emp===r.emp_name?' selected':'')+'>'+r.emp_name+' ('+r.trade+')</option>';}).join('');
    labRows+='<tr>'
    +'<td style="width:20px;color:#a0aec0;font-size:11px;text-align:center">'+(i+1)+'</td>'
    +'<td><select class="wi-emp" data-row="'+i+'" style="width:100%;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px">'+empOpts+'</select></td>'
    /* Two sets of six boxes share the same columns: the hours a person worked
       that day, and the kilograms they put out that day. The toggle above the
       table decides which set is on show, so the row stays the width it was
       and the tonnage is captured against the day it was made, not the week. */
    +WI_DAYS.map(function(d){
      return '<td><input type="text" inputmode="decimal" class="wi-'+d+' wiH" data-row="'+i+'" value="'+(+ld[d]||0)
       +'" style="width:36px;font-size:11px;padding:3px;border:1px solid var(--border);'
       +'border-radius:4px;text-align:center" min="0">'
       +'<input type="text" inputmode="decimal" class="wi-kg'+d+' wiK" data-row="'+i+'" value="'+(+ld['kg'+d]||0)
       +'" style="width:56px;font-size:11px;padding:3px 2px;border:1px solid #cbd5e0;'
       +'border-radius:4px;text-align:center;background:#F7FBF8" min="0" hidden></td>';}).join('')
    +'<td><input type="text" inputmode="decimal" class="wi-kg" data-row="'+i+'" value="'+(ld.kg||0)+'" style="width:44px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0" title="The week\u2019s total. Filled in for you from the daily boxes."></td>'
    +'<td style="text-align:center"><input type="checkbox" class="wi-done" data-row="'+i+'"'+(ld.done?' checked':'')+' style="width:16px;height:16px;cursor:pointer"></td>'
    +'<td class="mono" id="wiLabTot'+i+'" style="font-size:11px;text-align:center;font-weight:600;color:var(--navy)">0</td>'
    +'</tr>';
  }

  // Standing time rows
  var stData=jrows(w&&w.standing_data);
  var stRows='';
  for(var k=0;k<5;k++){
    var sd=stData[k]||{emp:'',reason:'',mon:0,tue:0,wed:0,thu:0,fri:0,sat:0};
    var stEmpOpts='<option value="">— Select —</option>'+lrates.filter(function(r){return r.active;}).map(function(r){return '<option value="'+r.emp_name+'"'+(sd.emp===r.emp_name?' selected':'')+'>'+r.emp_name+'</option>';}).join('');
    stRows+='<tr>'
    +'<td><select class="st-emp" style="width:100%;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px">'+stEmpOpts+'</select></td>'
    +'<td><input type="text" class="st-rsn" value="'+(sd.reason||'')+'" placeholder="Reason" style="width:80px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px"></td>'
    +'<td><input type="text" inputmode="decimal" class="st-mon" value="'+(sd.mon||0)+'" style="width:36px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0"></td>'
    +'<td><input type="text" inputmode="decimal" class="st-tue" value="'+(sd.tue||0)+'" style="width:36px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0"></td>'
    +'<td><input type="text" inputmode="decimal" class="st-wed" value="'+(sd.wed||0)+'" style="width:36px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0"></td>'
    +'<td><input type="text" inputmode="decimal" class="st-thu" value="'+(sd.thu||0)+'" style="width:36px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0"></td>'
    +'<td><input type="text" inputmode="decimal" class="st-fri" value="'+(sd.fri||0)+'" style="width:36px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0"></td>'
    +'<td><input type="text" inputmode="decimal" class="st-sat" value="'+(sd.sat||0)+'" style="width:36px;font-size:11px;padding:3px;border:1px solid var(--border);border-radius:4px;text-align:center" min="0"></td>'
    +'</tr>';
  }

  openM('<div class="mtitle">'+(editId?'Edit Work Instruction':'New Work Instruction')+'</div>'
  // Job details
  +'<div class="mfr"><label>MM Number (Order)</label><select id="wiJob" onchange="onWIOrderChange()"><option value="">Select order...</option><option value="NO_ORDER"'+(w&&w.job_ref==='NO_ORDER'?' selected':'')+'>&#9888; No order yet — Assessment / Strip work</option>'+ordOpts+'</select></div>'
  +'<div id="wiNoOrderBox" style="display:none;background:#fffbeb;border:1px solid #fcd34d;border-radius:8px;padding:12px;margin-bottom:11px">'
  +'<div style="font-size:10px;font-weight:700;color:#92400e;text-transform:uppercase;letter-spacing:.07em;margin-bottom:8px">No Order — Waybill Details</div>'
  +'<div class="f2"><div class="mfr"><label>Waybill number</label><input id="wiWaybill" value="'+(w?w.waybill||'':'')+'" placeholder="e.g. WB-4471"></div><div class="mfr"><label>Client</label><input id="wiClient" value="'+(w?w.client||'':'')+'" placeholder="Client sending the item"></div></div>'
  +'<div class="mfr"><label>Item received / description</label><input id="wiItem" value="'+(w?w.item_desc||'':'')+'" placeholder="e.g. 30kW motor for strip &amp; assess"></div>'
  +'<div style="font-size:11px;color:#92400e">Hours captured here will be linked to an MM Number later once the order is received. Edit this WI and select the MM Number when it comes through.</div>'
  +'</div>'
  +'<div class="f2"><div class="mfr"><label>WI Number (auto)</label><input id="wiRef" value="'+initRef+'"></div><div class="mfr"><label>Business unit — doing the work</label>'+buS('wiBU',initBU)+'</div></div>'
  +'<div id="wiBUNote" style="display:none;background:#ebf4ff;border:1px solid #bee3f8;border-radius:6px;padding:8px 11px;font-size:11px;color:#1e3a5f;margin-bottom:11px"></div>'
  +'<div class="f2"><div class="mfr"><label>Description / Task</label><input id="wiDesc" value="'+(w?w.description||'':'')+'"></div><div class="mfr"><label>Trade / Skill</label><input id="wiTrade" value="'+(w?w.trade||'':'')+'"></div></div>'
  +'<div class="f2"><div class="mfr"><label>Foreman / Issued by</label><input id="wiForeman" value="'+(w?w.foreman||'':'')+'"></div><div class="mfr"><label>Priority</label><select id="wiPri"><option'+((!w||w.priority==="Normal")?" selected":"")+'>Normal</option><option'+(w&&w.priority==="High"?" selected":"")+'>High</option><option'+(w&&w.priority==="Low"?" selected":"")+'>Low</option></select></div></div>'
  +'<div class="f2"><div class="mfr"><label>Start date</label><input type="date" id="wiStart" value="'+(w?w.start_date||td():td())+'"></div><div class="mfr"><label>Target completion</label><input type="date" id="wiTarget" value="'+(w?w.target_date||'':'')+'"></div></div>'
  +'<div class="f2"><div class="mfr"><label>Estimated hours</label><input type="text" inputmode="decimal" id="wiEstHrs" value="'+(w?w.est_hrs||0:0)+'"></div><div class="mfr"><label>Status</label><select id="wiStatus">'+['Open','In progress','Completed'].map(function(s){return '<option'+(w&&w.status===s?' selected':'')+'>'+s+'</option>';}).join('')+'</select></div></div>'
  // Labour section
  +'<div style="margin:14px 0 6px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;'
  +'border-bottom:2px solid var(--navy);padding-bottom:5px">'
  +'<span style="font-size:11px;font-weight:700;color:var(--navy);text-transform:uppercase;'
  +'letter-spacing:.07em">Labour</span>'
  +'<div style="display:flex;gap:3px;margin-left:auto">'
  +'<button type="button" class="btn btn-sm wiMode" data-m="h" id="wiModeH" '
  +'style="background:var(--navy);color:#fff;border-color:var(--navy);font-weight:600">Hours</button>'
  +'<button type="button" class="btn btn-sm wiMode" data-m="k" id="wiModeK" '
  +'style="background:#EAF1F8;color:#2E5C8A;border-color:transparent">Kilograms</button>'
  +'</div></div>'
  +'<div id="wiModeNote" style="font-size:10.5px;color:#718096;margin-bottom:6px;line-height:1.55">'
  +'Hours worked per day. Switch to <b>Kilograms</b> to book the tonnage each person put out '
  +'on each day \u2014 that is what feeds the daily figures on the dashboard.</div>'
  +'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr>'
  +'<th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);width:20px">#</th>'
  +'<th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:left;min-width:130px">Employee</th>'
  +['Mon','Tue','Wed','Thu','Fri','Sat'].map(function(d){
     return '<th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);'
      +'text-align:center;width:58px">'+d+'</th>';}).join('')
  +'<th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:center;width:44px">KG</th>'
  +'<th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:center;width:30px">Done</th>'
  +'<th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:center;width:44px">Total</th>'
  +'</tr></thead><tbody>'+labRows+'</tbody>'
  +'<tfoot><tr><td colspan="10" style="padding:6px 5px;font-weight:700;text-align:right;font-size:11px">TOTAL LABOUR HOURS:</td><td id="wiLabGrand" style="padding:6px;font-weight:700;font-family:monospace;text-align:center;color:var(--navy)">0</td></tr></tfoot>'
  +'</table></div>'
  // Standing time section
  +'<div style="margin:14px 0 6px;font-size:11px;font-weight:700;color:#9b1c1c;text-transform:uppercase;letter-spacing:.07em;border-bottom:2px solid #9b1c1c;padding-bottom:4px">Standing Time</div>'
  +'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr>'
  +'<th style="padding:5px;background:#fff5f5;border-bottom:1px solid var(--border);text-align:left;min-width:130px">Employee</th>'
  +'<th style="padding:5px;background:#fff5f5;border-bottom:1px solid var(--border);text-align:left;min-width:80px">Reason</th>'
  +'<th style="padding:5px;background:#fff5f5;border-bottom:1px solid var(--border);text-align:center;width:40px">Mon</th>'
  +'<th style="padding:5px;background:#fff5f5;border-bottom:1px solid var(--border);text-align:center;width:40px">Tue</th>'
  +'<th style="padding:5px;background:#fff5f5;border-bottom:1px solid var(--border);text-align:center;width:40px">Wed</th>'
  +'<th style="padding:5px;background:#fff5f5;border-bottom:1px solid var(--border);text-align:center;width:40px">Thu</th>'
  +'<th style="padding:5px;background:#fff5f5;border-bottom:1px solid var(--border);text-align:center;width:40px">Fri</th>'
  +'<th style="padding:5px;background:#fff5f5;border-bottom:1px solid var(--border);text-align:center;width:40px">Sat</th>'
  +'</tr></thead><tbody>'+stRows+'</tbody></table></div>'
  // Sign off
  +'<div style="margin:14px 0 6px;font-size:11px;font-weight:700;color:var(--navy);text-transform:uppercase;letter-spacing:.07em;border-bottom:2px solid var(--navy);padding-bottom:4px">Sign-off</div>'
  +'<div class="f2"><div class="mfr"><label>Artisan name</label><input id="wiArtisan" value="'+(w?w.artisan||'':'')+'"></div><div class="mfr"><label>HOD name</label><input id="wiHOD" value="'+(w?w.hod||'':'')+'"></div></div>'
  +'<div class="mfr"><label>Completion status</label><select id="wiComplete"><option value="Partial"'+(w&&w.complete_status==="Partial"?" selected":"")+'>Partial</option><option value="Yes"'+(w&&w.complete_status==="Yes"?" selected":"")+'>Yes — All complete</option><option value="No"'+(w&&w.complete_status==="No"?" selected":"")+'>No</option></select></div>'
  +'<div class="mfoot"><button class="btn" id="cancelWI">Cancel</button><button class="btn btn-p" id="saveWI">'+(editId?'Update WI':'Save WI')+'</button></div>');

  // Wire up calculators
  setTimeout(function(){
    function calcLabRow(i){
      var days=['mon','tue','wed','thu','fri','sat'];
      var tot=0;
      days.forEach(function(d){var el=document.querySelector('.wi-'+d+'[data-row="'+i+'"]');if(el)tot+=(num(el.value)||0);});
      var tEl=document.getElementById('wiLabTot'+i);if(tEl)tEl.textContent=tot;
      calcLabTotal();
    }
    function calcLabTotal(){
      var total=0;
      for(var i=0;i<12;i++){var el=document.getElementById('wiLabTot'+i);if(el)total+=(+el.textContent||0);}
      var gt=document.getElementById('wiLabGrand');if(gt)gt.textContent=total;
    }
    for(var i=0;i<12;i++){calcLabRow(i);}
    document.querySelectorAll('.wi-mon,.wi-tue,.wi-wed,.wi-thu,.wi-fri,.wi-sat').forEach(function(el){
      el.addEventListener('input',function(){calcLabRow(+this.getAttribute('data-row'));});
    });

    // WI order change
    var wiJobEl=document.getElementById('wiJob');
    if(wiJobEl&&!editId){
      onWIOrderChange();
    }
    if(editId&&w&&w.job_ref==='NO_ORDER'){
      var nb=document.getElementById('wiNoOrderBox');
      if(nb)nb.style.display='block';
    }
    var wiBUEl=document.getElementById('wiBU');
    if(wiBUEl)wiBUEl.addEventListener('change',checkWIBUMatch);
    setTimeout(checkWIBUMatch,60);

    /* Hours or kilograms in the same six columns */
    var wiSetMode=function(m){
      Array.prototype.forEach.call(document.querySelectorAll('.wiH'),
        function(e){e.hidden=(m==='k');});
      Array.prototype.forEach.call(document.querySelectorAll('.wiK'),
        function(e){e.hidden=(m!=='k');});
      var H=document.getElementById('wiModeH'),K=document.getElementById('wiModeK');
      var on='background:var(--navy);color:#fff;border-color:var(--navy);font-weight:600',
          off='background:#EAF1F8;color:#2E5C8A;border-color:transparent';
      if(H)H.style.cssText=(m==='k'?off:on);
      if(K)K.style.cssText=(m==='k'?on:off);
      var n=document.getElementById('wiModeNote');
      if(n)n.innerHTML=(m==='k')
        ?'Kilograms each person put out on each day. The <b>KG</b> column adds them up for the '
         +'week, and the daily figures feed the tonnage per business unit on the dashboard.'
        :'Hours worked per day. Switch to <b>Kilograms</b> to book the tonnage each person put '
         +'out on each day \u2014 that is what feeds the daily figures on the dashboard.';
      var hd=document.getElementById('wiDayHd');
      if(hd)hd.textContent=(m==='k')?'kilograms per day':'hours per day';
    };
    Array.prototype.forEach.call(document.querySelectorAll('.wiMode'),function(b){
      b.addEventListener('click',function(){wiSetMode(b.getAttribute('data-m'));});});
    /* typing a daily kilogram keeps the week's total in step on screen too */
    Array.prototype.forEach.call(document.querySelectorAll('.wiK'),function(e){
      e.addEventListener('input',function(){
        var i=e.getAttribute('data-row'),t=0;
        WI_DAYS.forEach(function(d){
          var x=document.querySelector('.wi-kg'+d+'[data-row="'+i+'"]');
          t+=x?(num(x.value)||0):0;});
        var k=document.querySelectorAll('.wi-kg')[+i];
        if(k)k.value=t;});});

    document.getElementById('cancelWI').addEventListener('click',closeM);
    document.getElementById('saveWI').addEventListener('click',function(){
      var jobRef=gv('wiJob');
      if(!jobRef){toast('Please select an order, or choose No order yet','e');return;}
      var isNoOrder=jobRef==='NO_ORDER';
      if(isNoOrder&&!gv('wiWaybill')){toast('Please enter the waybill number','e');return;}
      var ord=null;for(var i=0;i<orders.length;i++){if(sameRef(orders[i].ref,jobRef)){ord=orders[i];break;}}
      // Collect labour data
      var labArr=[];
      var wiEmps=document.querySelectorAll('.wi-emp');
      for(var i=0;i<12;i++){
        if(wiEmps[i]&&wiEmps[i].value){
          labArr.push({
            emp:wiEmps[i].value,
            mon:num((document.querySelectorAll('.wi-mon')[i]||{}).value),
            tue:num((document.querySelectorAll('.wi-tue')[i]||{}).value),
            wed:num((document.querySelectorAll('.wi-wed')[i]||{}).value),
            thu:num((document.querySelectorAll('.wi-thu')[i]||{}).value),
            fri:num((document.querySelectorAll('.wi-fri')[i]||{}).value),
            sat:num((document.querySelectorAll('.wi-sat')[i]||{}).value),
            kg:num((document.querySelectorAll('.wi-kg')[i]||{}).value),
            done:!!(document.querySelectorAll('.wi-done')[i]||{}).checked
          });
          /* the kilograms each day, and the week's total kept in step with them
             so everything that already reads `kg` carries on working */
          var row=labArr[labArr.length-1],dayKg=0,anyKg=false;
          WI_DAYS.forEach(function(d){
            var v=num((document.querySelectorAll('.wi-kg'+d)[i]||{}).value);
            row['kg'+d]=v;if(v)anyKg=true;dayKg+=v;});
          if(anyKg)row.kg=dayKg;
        }
      }
      // Collect standing time
      var stArr=[];
      var stEmps=document.querySelectorAll('.st-emp');
      var stRsns=document.querySelectorAll('.st-rsn');
      for(var k=0;k<5;k++){
        if(stEmps[k]&&stEmps[k].value){
          stArr.push({
            emp:stEmps[k].value,
            reason:stRsns[k]?stRsns[k].value:'',
            mon:num((document.querySelectorAll('.st-mon')[k]||{}).value),
            tue:num((document.querySelectorAll('.st-tue')[k]||{}).value),
            wed:num((document.querySelectorAll('.st-wed')[k]||{}).value),
            thu:num((document.querySelectorAll('.st-thu')[k]||{}).value),
            fri:num((document.querySelectorAll('.st-fri')[k]||{}).value),
            sat:num((document.querySelectorAll('.st-sat')[k]||{}).value)
          });
        }
      }
      var data={
        wi_ref:gv('wiRef'),job_ref:jobRef,bu:gv('wiBU'),
        waybill:isNoOrder?gv('wiWaybill'):'',client:isNoOrder?gv('wiClient'):(ord?ord.client:''),item_desc:isNoOrder?gv('wiItem'):'',
        description:gv('wiDesc'),trade:gv('wiTrade'),foreman:gv('wiForeman'),
        priority:gv('wiPri'),start_date:fmtD(gv('wiStart')),
        target_date:fmtD(gv('wiTarget')),est_hrs:gvn('wiEstHrs'),
        status:gv('wiStatus'),artisan:gv('wiArtisan'),hod:gv('wiHOD'),
        complete_status:gv('wiComplete'),
        labour_data:JSON.stringify(labArr),
        standing_data:JSON.stringify(stArr)
      };
      var pr=editId?dbPatch('work_instructions','id=eq.'+editId,data):dbPost('work_instructions',data);
      pr.then(function(){closeM();return loadAll();}).then(function(){go('wi');toast(editId?'WI updated':'WI saved','s');}).catch(function(e){toast(e.message,'e');});
    });
  },100);
}

function onWIOrderChange(){
  var jobRef=gv('wiJob');
  var box=document.getElementById('wiNoOrderBox');
  var buEl=document.getElementById('wiBU');
  var refEl=document.getElementById('wiRef');
  if(jobRef==='NO_ORDER'){
    if(box)box.style.display='block';
    var noOrderWIs=wis.filter(function(x){return x.job_ref==='NO_ORDER';});
    if(refEl)refEl.value='NOPO/'+String(noOrderWIs.length+1).padStart(3,'0');
    checkWIBUMatch();
    return;
  }
  if(box)box.style.display='none';
  var ord=null;for(var i=0;i<orders.length;i++){if(sameRef(orders[i].ref,jobRef)){ord=orders[i];break;}}
  if(ord){
    if(buEl)buEl.value=ord.bu;
    var existing=wis.filter(function(x){return x.job_ref===jobRef;});
    if(refEl)refEl.value=jobRef+'/'+String(existing.length+1).padStart(2,'0');
  }
  checkWIBUMatch();
}

function checkWIBUMatch(){
  var jobRef=gv('wiJob');
  var selBU=gv('wiBU');
  var note=document.getElementById('wiBUNote');
  if(!note)return;
  if(!jobRef||jobRef==='NO_ORDER'){note.style.display='none';return;}
  var ord=null;for(var i=0;i<orders.length;i++){if(sameRef(orders[i].ref,jobRef)){ord=orders[i];break;}}
  if(ord&&selBU&&selBU!==ord.bu){
    note.style.display='block';
    note.innerHTML='&#8505; Order <strong>'+jobRef+'</strong> sits under <strong>'+ord.bu+'</strong>, but this WI is assigned to <strong>'+selBU+'</strong>. Labour hours will be costed to '+selBU+' in the Labour Report.';
  }else{
    note.style.display='none';
  }
}

// ── JOB COSTING (LIVE) ───────────────────────────────────────────────────────
function rJobCosting(){
  var live=orders.filter(function(o){return !o.invoiced&&o.status!=='Cancelled';});
  var closed=orders.filter(function(o){return o.invoiced||o.status==='Cancelled';});
  return '<div class="card"><div class="card-hd"><h3>Live job costing — select MM Number</h3></div>'
  +'<div class="toolbar"><select id="jcostMM" onchange="loadJobCost()" style="min-width:240px"><option value="">Select MM Number...</option>'
  +'<optgroup label="Active jobs">'+live.map(function(o){return '<option value="'+o.id+'">'+o.ref+' — '+o.client+'</option>';}).join('')+'</optgroup>'
  +(closed.length?'<optgroup label="Invoiced / closed">'+closed.map(function(o){return '<option value="'+o.id+'">'+o.ref+' — '+o.client+(o.invoiced?' (invoiced)':' (cancelled)')+'</option>';}).join('')+'</optgroup>':'')
  +'</select></div>'
  +'<div id="jcostBody" style="padding:17px"><div class="empty">Select an MM Number above to view live job costing</div></div>'
  +'</div>';
}

function loadJobCost(){
  var id=gv('jcostMM');
  var body=document.getElementById('jcostBody');
  if(!id||!body){return;}
  var o=null;for(var i=0;i<orders.length;i++){if(orders[i].id===id){o=orders[i];break;}}
  if(!o)return;

  // Materials from Buyer Sheet
  var matSpent=spos.filter(function(p){return sameRef(p.job_ref,o.ref);}).reduce(function(s,p){return s+(+p.amount||0);},0);

  // Labour from WI forms — per employee × their rate
  var jobWIs=wis.filter(function(w){return sameRef(w.job_ref,o.ref);});
  var labCost=0;
  var labHrs=0;
  var labBreakdown=[];
  var empTotals={};
  jobWIs.forEach(function(w){
    var labData=jrows(w&&w.labour_data);
    labData.forEach(function(e){
      if(!e.emp)return;
      var hrs=(+e.mon||0)+(+e.tue||0)+(+e.wed||0)+(+e.thu||0)+(+e.fri||0)+(+e.sat||0);
      if(!empTotals[e.emp])empTotals[e.emp]=0;
      empTotals[e.emp]+=hrs;
    });
  });
  Object.keys(empTotals).forEach(function(empName){
    var rate=0;
    for(var i=0;i<lrates.length;i++){if(lrates[i].emp_name===empName){rate=+lrates[i].rate||0;break;}}
    var hrs=empTotals[empName];
    var cost=hrs*rate;
    labHrs+=hrs;
    labCost+=cost;
    labBreakdown.push({emp:empName,hrs:hrs,rate:rate,cost:cost});
  });

  // Standing time cost — per employee × their rate
  var stCost=0;
  var stHrs=0;
  var stBreakdown=[];
  var stEmpTotals={};
  jobWIs.forEach(function(w){
    var stData=jrows(w&&w.standing_data);
    stData.forEach(function(e){
      if(!e.emp)return;
      var hrs=(+e.mon||0)+(+e.tue||0)+(+e.wed||0)+(+e.thu||0)+(+e.fri||0)+(+e.sat||0);
      if(!stEmpTotals[e.emp])stEmpTotals[e.emp]={hrs:0,reason:e.reason};
      stEmpTotals[e.emp].hrs+=hrs;
    });
  });
  Object.keys(stEmpTotals).forEach(function(empName){
    var rate=0;
    for(var i=0;i<lrates.length;i++){if(lrates[i].emp_name===empName){rate=+lrates[i].rate||0;break;}}
    var hrs=stEmpTotals[empName].hrs;
    var cost=hrs*rate;
    stHrs+=hrs;
    stCost+=cost;
    stBreakdown.push({emp:empName,hrs:hrs,rate:rate,cost:cost,reason:stEmpTotals[empName].reason});
  });

  var totalCost=matSpent+labCost+stCost;
  var quoteVal=+o.order_val||0;
  var grossProfit=quoteVal-totalCost;
  var margin=quoteVal>0?Math.round(grossProfit/quoteVal*100):0;

  function tl(pct){
    if(pct>=95)return '<span style="background:#fff5f5;color:#9b1c1c;border:1px solid #fed7d7;padding:2px 8px;border-radius:20px;font-size:10px;font-weight:700">🔴 CRITICAL</span>';
    if(pct>=75)return '<span style="background:#fffbeb;color:#92400e;border:1px solid #fcd34d;padding:2px 8px;border-radius:20px;font-size:10px;font-weight:700">🟡 WATCH</span>';
    return '<span style="background:#f0fff4;color:#276749;border:1px solid #c6f6d5;padding:2px 8px;border-radius:20px;font-size:10px;font-weight:700">🟢 ON TRACK</span>';
  }

  var matPct=quoteVal>0?Math.round(matSpent/quoteVal*100):0;
  var labPct=quoteVal>0?Math.round(labCost/quoteVal*100):0;
  var stPct=quoteVal>0?Math.round(stCost/quoteVal*100):0;
  var totPct=quoteVal>0?Math.round(totalCost/quoteVal*100):0;

  body.innerHTML=
  // Header
  '<div style="background:#f4f6f9;border-radius:8px;padding:12px 16px;margin-bottom:16px;display:flex;gap:24px;flex-wrap:wrap;font-size:12px">'
  +'<span><strong>Client:</strong> '+o.client+'</span>'
  +'<span><strong>BU:</strong> '+o.bu+'</span>'
  +'<span><strong>Status:</strong> '+o.status+'</span>'
  +'<span><strong>Quote Value:</strong> <strong style="color:var(--navy)">'+R(quoteVal)+'</strong></span>'
  +'<span><strong>WIs:</strong> '+jobWIs.length+'</span>'
  +'</div>'

  // KPI tiles
  +'<div class="kpis" style="margin-bottom:16px">'
  +'<div class="kpi cgo"><div class="kpi-l">Quote value</div><div class="kpi-v">'+R(quoteVal)+'</div></div>'
  +'<div class="kpi cn"><div class="kpi-l">Total cost</div><div class="kpi-v">'+R(totalCost)+'</div><div class="kpi-s">'+totPct+'% of quote</div></div>'
  +'<div class="kpi '+(grossProfit>=0?'cg':'cr')+'"><div class="kpi-l">Gross profit</div><div class="kpi-v">'+R(grossProfit)+'</div></div>'
  +'<div class="kpi '+(margin>=15?'cg':margin>=0?'ca':'cr')+'"><div class="kpi-l">Margin</div><div class="kpi-v">'+margin+'%</div></div>'
  +'</div>'

  // Materials
  +'<div style="border:1px solid var(--border);border-radius:8px;padding:14px;margin-bottom:10px">'
  +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">'
  +'<span style="font-weight:700;font-size:13px">📦 Materials</span>'+tl(matPct)+'</div>'
  +'<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;font-size:12px">'
  +'<div><div style="color:#718096;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:2px">Buyer Sheet Total</div><div class="mono" style="font-size:16px;font-weight:700">'+R(matSpent)+'</div><div style="font-size:10px;color:#718096">'+spos.filter(function(p){return sameRef(p.job_ref,o.ref);}).length+' supplier POs</div></div>'
  +'<div><div style="color:#718096;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:2px">% of Quote</div><div class="mono" style="font-size:16px;font-weight:700">'+matPct+'%</div></div>'
  +'<div><div style="color:#718096;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:2px">Remaining</div><div class="mono" style="font-size:16px;font-weight:700">'+R(quoteVal-matSpent)+'</div></div>'
  +'</div></div>'

  // Labour
  +'<div style="border:1px solid var(--border);border-radius:8px;padding:14px;margin-bottom:10px">'
  +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">'
  +'<span style="font-weight:700;font-size:13px">🔧 Labour ('+labHrs+' hrs)</span>'+tl(labPct)+'</div>'
  +(labBreakdown.length>0?'<div style="overflow-x:auto;margin-bottom:10px"><table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr><th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:left">Employee</th><th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:center">Hours</th><th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:right">Rate/hr</th><th style="padding:5px;background:#fafbfc;border-bottom:1px solid var(--border);text-align:right">Cost</th></tr></thead><tbody>'+labBreakdown.map(function(e){return '<tr><td style="padding:5px;font-weight:500">'+e.emp+'</td><td style="padding:5px;text-align:center;font-family:monospace">'+e.hrs+'</td><td style="padding:5px;text-align:right;font-family:monospace">'+R(e.rate)+'</td><td style="padding:5px;text-align:right;font-family:monospace;font-weight:600">'+R(e.cost)+'</td></tr>';}).join('')+'<tr style="background:#f4f6f9"><td style="padding:5px;font-weight:700">TOTAL</td><td style="padding:5px;text-align:center;font-family:monospace;font-weight:700">'+labHrs+'</td><td></td><td style="padding:5px;text-align:right;font-family:monospace;font-weight:700">'+R(labCost)+'</td></tr></tbody></table></div>':'<div style="color:#a0aec0;font-size:12px;margin-bottom:10px">No WI labour entries yet</div>')
  +'</div>'

  // Standing time
  +(stHrs>0?'<div style="border:1px solid #fed7d7;border-radius:8px;padding:14px;margin-bottom:10px;background:#fff5f5">'
  +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">'
  +'<span style="font-weight:700;font-size:13px;color:#9b1c1c">⚠ Standing Time ('+stHrs+' hrs)</span></div>'
  +'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr><th style="padding:5px;background:#fff5f5;border-bottom:1px solid #fed7d7;text-align:left">Employee</th><th style="padding:5px;background:#fff5f5;border-bottom:1px solid #fed7d7;text-align:left">Reason</th><th style="padding:5px;background:#fff5f5;border-bottom:1px solid #fed7d7;text-align:center">Hours</th><th style="padding:5px;background:#fff5f5;border-bottom:1px solid #fed7d7;text-align:right">Cost</th></tr></thead><tbody>'+stBreakdown.map(function(e){return '<tr><td style="padding:5px;font-weight:500">'+e.emp+'</td><td style="padding:5px;color:#718096">'+e.reason+'</td><td style="padding:5px;text-align:center;font-family:monospace">'+e.hrs+'</td><td style="padding:5px;text-align:right;font-family:monospace;font-weight:600;color:#c53030">'+R(e.cost)+'</td></tr>';}).join('')+'</tbody></table></div>'
  +'</div>':'')

  // Profit summary
  +'<div style="border:2px solid var(--navy);border-radius:8px;padding:16px;background:#f8fafc">'
  +'<div style="font-weight:700;font-size:13px;color:var(--navy);margin-bottom:12px">Profit Summary</div>'
  +'<table style="width:100%;font-size:12px;border-collapse:collapse">'
  +'<tr><td style="padding:5px 0">Quote / Contract Value</td><td style="text-align:right;font-family:monospace;font-weight:600">'+R(quoteVal)+'</td></tr>'
  +'<tr><td style="padding:5px 0;color:#718096">Less: Material Cost</td><td style="text-align:right;font-family:monospace;color:#718096">− '+R(matSpent)+'</td></tr>'
  +'<tr><td style="padding:5px 0;color:#718096">Less: Labour Cost</td><td style="text-align:right;font-family:monospace;color:#718096">− '+R(labCost)+'</td></tr>'
  +(stCost>0?'<tr><td style="padding:5px 0;color:#c53030">Less: Standing Time Cost</td><td style="text-align:right;font-family:monospace;color:#c53030">− '+R(stCost)+'</td></tr>':'')
  +'<tr style="border-top:2px solid var(--navy)"><td style="padding:8px 0;font-weight:700;font-size:14px">GROSS PROFIT</td><td style="text-align:right;font-family:monospace;font-weight:700;font-size:14px;color:'+(grossProfit>=0?'#276749':'#c53030')+'">'+R(grossProfit)+'</td></tr>'
  +'<tr><td style="padding:3px 0;color:#718096">Profit Margin</td><td style="text-align:right;font-family:monospace;font-weight:600;color:'+(margin>=15?'#276749':margin>=0?'#d97706':'#c53030')+'">'+margin+'%</td></tr>'
  +'<tr><td style="padding:3px 0;color:#718096">Job Status</td><td style="text-align:right;font-weight:600;color:'+(grossProfit>=0?'#276749':'#c53030')+'">'+(grossProfit>0?'Profitable':grossProfit===0?'Break-Even':'Loss')+'</td></tr>'
  +'</table></div>';
}

function oSPOEditForm(id,p){
  openM('<div class="mtitle">Edit Supplier PO</div>'
  +'<div class="f2"><div class="mfr"><label>SPO ref</label><input id="mSr" value="'+(p.spref||'')+'"></div><div class="mfr"><label>Job number (MM ref)</label><input id="mSj" value="'+(p.job_ref||'')+'"></div></div>'
  +'<div class="f2"><div class="mfr"><label>Business unit</label>'+buS('mSb',p.bu)+'</div><div class="mfr"><label>Supplier</label><input id="mSs" value="'+(p.supplier||'')+'"></div></div>'
  +'<div class="mfr"><label>Description</label><textarea id="mSd">'+(p.description||'')+'</textarea></div>'
  +'<div class="f2"><div class="mfr"><label>Excl. Amount (R)</label><input type="text" inputmode="decimal" id="mSa" value="'+(p.amount||0)+'"></div><div class="mfr"><label>Date ordered</label><input type="date" id="mSdt" value="'+(p.ordered||td())+'"></div></div>'
  +'<div class="mfoot"><button class="btn" id="cancelSPOE">Cancel</button><button class="btn btn-p" id="saveSPOE">Update PO</button></div>');
  document.getElementById('cancelSPOE').addEventListener('click',closeM);
  document.getElementById('saveSPOE').addEventListener('click',function(){
    var b={spref:gv('mSr'),job_ref:gv('mSj'),bu:gv('mSb'),supplier:gv('mSs'),description:gv('mSd'),amount:gvn('mSa'),ordered:fmtD(gv('mSdt'))};
    dbPatch('supplier_pos','id=eq.'+id,b).then(function(){closeM();return loadAll();}).then(function(){go('buyer');toast('PO updated','s');}).catch(function(e){toast(e.message,'e');});
  });
}

function printWI(w){
  var labData=jrows(w&&w.labour_data);
  var stData=jrows(w&&w.standing_data);

  // Build labour rows
  var labRows='';
  var labTotal=0;
  for(var i=0;i<12;i++){
    var ld=labData[i]||null;
    var emp=ld?ld.emp:'';
    var mon=ld?(+ld.mon||0):0,tue=ld?(+ld.tue||0):0,wed=ld?(+ld.wed||0):0;
    var thu=ld?(+ld.thu||0):0,fri=ld?(+ld.fri||0):0,sat=ld?(+ld.sat||0):0;
    var tot=mon+tue+wed+thu+fri+sat;
    var kg=ld?(+ld.kg||0):0;
    var done=ld&&ld.done?'✓':'';
    labTotal+=tot;
    labRows+='<tr>'
    +'<td style="text-align:center;color:#718096">'+(i+1)+'</td>'
    +'<td>'+emp+'</td>'
    +'<td style="text-align:center">'+(mon||'')+'</td>'
    +'<td style="text-align:center">'+(tue||'')+'</td>'
    +'<td style="text-align:center">'+(wed||'')+'</td>'
    +'<td style="text-align:center">'+(thu||'')+'</td>'
    +'<td style="text-align:center">'+(fri||'')+'</td>'
    +'<td style="text-align:center">'+(sat||'')+'</td>'
    +'<td style="text-align:center">'+(kg||'')+'</td>'
    +'<td style="text-align:center;font-weight:700;color:#276749">'+done+'</td>'
    +'</tr>';
  }

  // Build standing time rows
  var stRows='';
  var stTotal=0;
  for(var k=0;k<5;k++){
    var sd=stData[k]||null;
    var semp=sd?sd.emp:'';
    var sreason=sd?sd.reason:'';
    var smon=sd?(+sd.mon||0):0,stue=sd?(+sd.tue||0):0,swed=sd?(+sd.wed||0):0;
    var sthu=sd?(+sd.thu||0):0,sfri=sd?(+sd.fri||0):0,ssat=sd?(+sd.sat||0):0;
    var stot=smon+stue+swed+sthu+sfri+ssat;
    stTotal+=stot;
    stRows+='<tr>'
    +'<td>'+(k+1)+'</td>'
    +'<td>'+sreason+'</td>'
    +'<td>'+semp+'</td>'
    +'<td style="text-align:center">'+(smon||'')+'</td>'
    +'<td style="text-align:center">'+(stue||'')+'</td>'
    +'<td style="text-align:center">'+(swed||'')+'</td>'
    +'<td style="text-align:center">'+(sthu||'')+'</td>'
    +'<td style="text-align:center">'+(sfri||'')+'</td>'
    +'<td style="text-align:center">'+(ssat||'')+'</td>'
    +'<td style="text-align:center;font-weight:700">'+(stot||'')+'</td>'
    +'</tr>';
  }

  var html='<!DOCTYPE html><html><head><meta charset="UTF-8">'
  +'<title>WI '+w.wi_ref+'</title>'
  +'<style>'
  +'*{box-sizing:border-box;margin:0;padding:0}'
  +'body{font-family:Arial,sans-serif;font-size:11px;color:#000;padding:20px}'
  +'.header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #0f1923;padding-bottom:12px;margin-bottom:14px}'
  +'.logo-area{display:flex;flex-direction:column}'
  +'.company{font-size:16px;font-weight:700;color:#0f1923}'
  +'.sub{font-size:10px;color:#718096;margin-top:2px}'
  +'.doc-title{font-size:22px;font-weight:700;color:#0f1923;text-align:right}'
  +'.doc-ref{font-size:10px;color:#718096;text-align:right;margin-top:2px}'
  +'.section-title{background:#0f1923;color:#fff;font-weight:700;font-size:11px;padding:5px 8px;margin:12px 0 6px;letter-spacing:.05em;text-transform:uppercase}'
  +'.grid2{display:grid;grid-template-columns:1fr 1fr;gap:0;border:1px solid #ccc}'
  +'.grid4{display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:0;border:1px solid #ccc}'
  +'.field{padding:5px 8px;border-right:1px solid #ccc;border-bottom:1px solid #ccc}'
  +'.field:last-child{border-right:none}'
  +'.field-label{font-size:9px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em;margin-bottom:2px}'
  +'.field-value{font-size:11px;font-weight:500;min-height:14px}'
  +'table{width:100%;border-collapse:collapse;font-size:10px}'
  +'th{background:#0f1923;color:#fff;padding:5px 6px;text-align:left;font-size:9px;text-transform:uppercase;letter-spacing:.04em}'
  +'th.c{text-align:center}'
  +'td{padding:5px 6px;border-bottom:1px solid #e2e8f0}'
  +'td.c{text-align:center}'
  +'tr:nth-child(even) td{background:#f9fafb}'
  +'.totrow td{background:#f0f0f0;font-weight:700;border-top:2px solid #0f1923}'
  +'.signoff{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:8px}'
  +'.sign-box{border:1px solid #ccc;padding:10px;border-radius:4px}'
  +'.sign-line{border-bottom:1px solid #333;margin:20px 0 4px;height:1px}'
  +'.footer{margin-top:16px;padding-top:8px;border-top:1px solid #ccc;display:flex;justify-content:space-between;font-size:9px;color:#718096}'
  +'@media print{body{padding:10px}}'
  +'</style></head><body>'

  // Header
  +'<div class="header">'
  +'<div class="logo-area"><div class="company">Mine Minerals Supplies &amp; Services</div><div class="sub">Rustenburg · 066 212 2225 · info@mineminerals.co.za</div></div>'
  +'<div><div class="doc-title">WORK INSTRUCTION</div><div class="doc-ref">Doc Ref: MM-WI-001 | Rev: 00</div></div>'
  +'</div>'

  // Section 1 — Job Details
  +'<div class="section-title">1. Job Details</div>'
  +'<div class="grid4">'
  +'<div class="field"><div class="field-label">WI Number</div><div class="field-value">'+w.wi_ref+'</div></div>'
  +'<div class="field"><div class="field-label">MM Job Number</div><div class="field-value">'+w.job_ref+'</div></div>'
  +'<div class="field"><div class="field-label">Date Issued</div><div class="field-value">'+fd(w.start_date)+'</div></div>'
  +'<div class="field"><div class="field-label">Target Completion</div><div class="field-value">'+fd(w.target_date)+'</div></div>'
  +'</div>'
  +'<div class="grid2">'
  +'<div class="field"><div class="field-label">Job Description</div><div class="field-value">'+w.description+'</div></div>'
  +'<div class="field"><div class="field-label">Business Unit</div><div class="field-value">'+w.bu+'</div></div>'
  +'</div>'
  +'<div class="grid4">'
  +'<div class="field"><div class="field-label">Foreman / Issued By</div><div class="field-value">'+w.foreman+'</div></div>'
  +'<div class="field"><div class="field-label">Trade / Skill</div><div class="field-value">'+w.trade+'</div></div>'
  +'<div class="field"><div class="field-label">Estimated Hours</div><div class="field-value">'+w.est_hrs+'</div></div>'
  +'<div class="field"><div class="field-label">Priority</div><div class="field-value">'+w.priority+'</div></div>'
  +'</div>'

  // Section 2 — Labour Hours
  +'<div class="section-title">2. Labour Hours</div>'
  +'<table><thead><tr>'
  +'<th style="width:24px" class="c">#</th>'
  +'<th>Employee</th>'
  +'<th class="c">Mon</th><th class="c">Tue</th><th class="c">Wed</th><th class="c">Thu</th><th class="c">Fri</th><th class="c">Sat</th>'
  +'<th class="c">KG</th><th class="c">Done ✓</th>'
  +'</tr></thead><tbody>'+labRows
  +'<tr class="totrow"><td></td><td>TOTAL LABOUR HOURS</td><td colspan="6"></td><td></td><td class="c">'+labTotal+'</td></tr>'
  +'</tbody></table>'

  // Section 3 — Standing Time
  +'<div class="section-title">3. Standing Time</div>'
  +'<table><thead><tr>'
  +'<th style="width:24px" class="c">#</th>'
  +'<th>Reason for Standing Time</th>'
  +'<th>Employee</th>'
  +'<th class="c">Mon</th><th class="c">Tue</th><th class="c">Wed</th><th class="c">Thu</th><th class="c">Fri</th><th class="c">Sat</th>'
  +'<th class="c">Total</th>'
  +'</tr></thead><tbody>'+stRows
  +'<tr class="totrow"><td colspan="9" style="text-align:right">TOTAL STANDING TIME (hrs):</td><td class="c">'+stTotal+'</td></tr>'
  +'</tbody></table>'

  // Section 4 — Sign off
  +'<div class="section-title">4. Sign-Off</div>'
  +'<div style="border:1px solid #ccc;padding:8px;margin-bottom:8px;font-size:10px;background:#fffbeb">'
  +'<strong>ARTISAN ACKNOWLEDGEMENT:</strong> I confirm that I have read, understood, and accept the work instructions detailed above and will carry out the work accordingly.'
  +'</div>'
  +'<div class="signoff">'
  +'<div class="sign-box">'
  +'<div class="field-label" style="margin-bottom:4px">Artisan Name</div>'
  +'<div style="font-weight:600;margin-bottom:8px">'+w.artisan+'</div>'
  +'<div class="sign-line"></div>'
  +'<div class="field-label">Artisan Signature &nbsp;&nbsp;&nbsp; Date: _______________</div>'
  +'</div>'
  +'<div class="sign-box">'
  +'<div class="field-label" style="margin-bottom:4px">HOD Name</div>'
  +'<div style="font-weight:600;margin-bottom:8px">'+w.hod+'</div>'
  +'<div class="sign-line"></div>'
  +'<div class="field-label">HOD Signature &nbsp;&nbsp;&nbsp; Date: _______________</div>'
  +'<div style="margin-top:8px"><span class="field-label">All Steps Complete: </span>'
  +'<span style="margin-left:8px">☐ Yes &nbsp; ☐ No &nbsp; ☐ Partial</span></div>'
  +'</div>'
  +'</div>'

  // Footer
  +'<div class="footer">'
  +'<span>Mine Minerals Supplies &amp; Services | Work Instruction Form | Doc Ref: MM-WI-001 | Rev: 00</span>'
  +'<span>Printed: '+new Date().toLocaleDateString('en-ZA')+'</span>'
  +'</div>'

  +'<script>window.onload=function(){window.print();}<\/script>'
  +'</body></html>';

  var win=window.open('','_blank');
  if(win){win.document.write(html);win.document.close();}
  else{toast('Allow popups to print','e');}
}

function calcWOTotal(){
  var mb=+document.getElementById('wOmb').value||0;
  var lb=+document.getElementById('wOlb').value||0;
  var ov=+document.getElementById('wOv').value||0;
  var tot=mb+lb;
  var unalloc=ov-tot;
  var totEl=document.getElementById('wOtotal');
  var unEl=document.getElementById('wOunalloc');
  if(totEl)totEl.textContent='R '+Math.round(tot).toLocaleString('en-ZA');
  if(unEl){unEl.textContent='R '+Math.round(unalloc).toLocaleString('en-ZA');unEl.style.color=unalloc<0?'#c53030':unalloc===0?'#276749':'#718096';}
}

function oSubJob(masterId){
  // Get master order
  var master=null;
  if(masterId){for(var i=0;i<orders.length;i++){if(orders[i].id===masterId){master=orders[i];break;}}}
  // Build master options
  var masterOrds=orders.filter(function(o){return !o.invoiced&&o.status!=='Cancelled'&&!o.master_ref;});
  var masterOpts=masterOrds.map(function(o){return '<option value="'+o.ref+'"'+(master&&master.ref===o.ref?' selected':'')+'>'+o.ref+' — '+o.client+'</option>';}).join('');

  openM('<div class="mtitle">Add Sub-job</div>'
  +'<div style="background:#f0fff4;border:1px solid #c6f6d5;border-radius:6px;padding:9px 12px;font-size:11px;color:#276749;margin-bottom:14px">A sub-job splits a master MM Number across multiple BUs. Each sub-job gets its own budget, WIs and Buyer Sheet entries.</div>'
  +'<div class="mfr"><label>Master MM Number</label><select id="sjMaster" onchange="onSubJobMasterChange()"><option value="">Select master order...</option>'+masterOpts+'</select></div>'
  +'<div class="f2"><div class="mfr"><label>Sub-job ref (auto)</label><input id="sjRef" value="" readonly style="background:#f4f6f9;font-weight:600;color:#276749"></div><div class="mfr"><label>Business unit</label>'+buS('sjBU','')+'</div></div>'
  +'<div class="mfr"><label>Scope description</label><input id="sjDesc" placeholder="e.g. Fabrication scope — skid base"></div>'
  +'<div style="background:#f4f6f9;border-radius:8px;padding:12px;margin-bottom:11px"><div style="font-size:10px;font-weight:700;color:var(--navy);text-transform:uppercase;letter-spacing:.07em;margin-bottom:8px">Budget Split for this BU</div>'
  +'<div class="f2"><div class="mfr"><label>Sub-job value (R)</label><input type="text" inputmode="decimal" id="sjVal" value="0"></div><div class="mfr"><label>Due date</label><input type="date" id="sjDue"></div></div>'
  +'<div class="f2"><div class="mfr"><label>Material budget (R)</label><input type="text" inputmode="decimal" id="sjMB" value="0"></div><div class="mfr"><label>Labour budget (R)</label><input type="text" inputmode="decimal" id="sjLB" value="0"></div></div>'
  +'</div>'
  +'<div class="mfoot"><button class="btn" id="cancelSJ">Cancel</button><button class="btn btn-p" id="saveSJ">Create sub-job</button></div>');

  document.getElementById('cancelSJ').addEventListener('click',closeM);
  if(masterId)setTimeout(function(){onSubJobMasterChange();},50);

  document.getElementById('saveSJ').addEventListener('click',function(){
    var masterRef=gv('sjMaster');
    if(!masterRef){toast('Please select a master order','e');return;}
    var masterOrd=null;for(var i=0;i<orders.length;i++){if(orders[i].ref===masterRef){masterOrd=orders[i];break;}}
    var sjRef=gv('sjRef');
    if(!sjRef){toast('Sub-job ref not generated — select master first','e');return;}
    var data={
      ref:sjRef,
      master_ref:masterRef,
      client:masterOrd?masterOrd.client:'',
      client_po:masterOrd?masterOrd.client_po:'',
      bu:gv('sjBU'),
      type:gv('sjDesc'),
      order_val:gvn('sjVal'),
      mat_budget:gvn('sjMB'),
      lab_budget:gvn('sjLB'),
      received:td(),
      due:fmtD(gv('sjDue')),
      status:'Open',
      job_cards:0,
      invoiced:false,
      notes:'Sub-job of '+masterRef+' — '+gv('sjDesc')
    };
    dbPost('orders',data).then(function(){
      closeM();return loadAll();
    }).then(function(){
      go('orders');toast('Sub-job '+sjRef+' created','s');
    }).catch(function(e){toast(e.message,'e');});
  });
}

function onSubJobMasterChange(){
  var masterRef=gv('sjMaster');
  if(!masterRef)return;
  // Count existing sub-jobs for this master
  var existing=orders.filter(function(o){return o.master_ref===masterRef;});
  var nextNum=existing.length+1;
  var buEl=document.getElementById('sjBU');
  var bu=buEl?buEl.value:'';
  // Auto ref: MM1350/FAB or MM1350/01 if no BU selected
  var buCode=bu?bu.substring(0,3).toUpperCase():String(nextNum).padStart(2,'0');
  var autoRef=masterRef+'/'+buCode;
  var refEl=document.getElementById('sjRef');
  if(refEl)refEl.value=autoRef;
}


// ── REPORTS ──────────────────────────────────────────────────────────────────
function rReports(){
  return '<div class="card"><div class="card-hd"><h3>Reports</h3></div>'
  +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px;padding:17px">'
  +'<button class="report-card" id="rptWipBtn" style="background:#fff;border:1px solid var(--blue);border-radius:10px;padding:20px;text-align:left;cursor:pointer;transition:box-shadow .2s;box-shadow:0 1px 3px rgba(0,0,0,.05)">'
  +'<div style="font-size:28px;margin-bottom:8px">&#128196;</div>'
  +'<div style="font-size:13px;font-weight:700;color:var(--navy);margin-bottom:4px">WIP Executive Summary</div>'
  +'<div style="font-size:11px;color:#718096">Branded PDF of every live job \u2014 headline position, ageing, business units, exceptions, money, then the detailed register with full PO and invoice traceability per line.</div>'
  +'</button>'
  +'<button class="report-card" id="rptLabourBtn" style="background:#fff;border:1px solid var(--border);border-radius:10px;padding:20px;text-align:left;cursor:pointer;transition:box-shadow .2s;box-shadow:0 1px 3px rgba(0,0,0,.05)">'
  +'<div style="font-size:28px;margin-bottom:8px">👷</div>'
  +'<div style="font-size:13px;font-weight:700;color:var(--navy);margin-bottom:4px">Labour Efficiency Report</div>'
  +'<div style="font-size:11px;color:#718096">Available vs worked hours per employee per month. Identifies productivity and standing time patterns.</div>'
  +'</button>'
  +'<button class="report-card" id="rptProdBtn" style="background:#fff;border:1px solid var(--border);border-radius:10px;padding:20px;text-align:left;cursor:pointer;transition:box-shadow .2s;box-shadow:0 1px 3px rgba(0,0,0,.05)">'
  +'<div style="font-size:28px;margin-bottom:8px">&#9874;</div>'
  +'<div style="font-size:13px;font-weight:700;color:var(--navy);margin-bottom:4px">Production Report</div>'
  +'<div style="font-size:11px;color:#718096">KG produced vs target for Fabrication teams and Laser Cutting. Shows KG per hour.</div>'
  +'</button>'
  +'<button class="report-card" id="rptBepBtn" style="background:#fff;border:1px solid var(--border);border-radius:10px;padding:20px;text-align:left;cursor:pointer;transition:box-shadow .2s;box-shadow:0 1px 3px rgba(0,0,0,.05)">'
  +'<div style="font-size:28px;margin-bottom:8px">&#128200;</div>'
  +'<div style="font-size:13px;font-weight:700;color:var(--navy);margin-bottom:4px">Break-even Analysis</div>'
  +'<div style="font-size:11px;color:#718096">Revenue against break-even per business unit, with profit and loss zones. CEO and Finance only.</div>'
  +'</button>'
  +'<button class="report-card" id="rptBuBtn" style="background:#fff;border:1px solid var(--border);border-radius:10px;padding:20px;text-align:left;cursor:pointer;transition:box-shadow .2s;box-shadow:0 1px 3px rgba(0,0,0,.05)">'
  +'<div style="font-size:28px;margin-bottom:8px">📊</div>'
  +'<div style="font-size:13px;font-weight:700;color:var(--navy);margin-bottom:4px">BU Performance Report</div>'
  +'<div style="font-size:11px;color:#718096">Every business unit on one page \u2014 what it sold, what it invoiced, what it still carries in the WIP, and for the units that fabricate, the tonnage and the hours behind it.</div>'
  +'</button>'
  +'</div></div>'
  +'<div id="reportContent"></div>';
}

function rLabourReport(){
  var now=new Date();
  var selMonth=document.getElementById('rptMonth')?+document.getElementById('rptMonth').value:now.getMonth();
  var selYear=document.getElementById('rptYear')?+document.getElementById('rptYear').value:now.getFullYear();
  var selBU=document.getElementById('rptBU')?document.getElementById('rptBU').value:'';

  // Working days in the month (Mon-Sat, 8hrs each) — full month and to date
  var daysInMonth=new Date(selYear,selMonth+1,0).getDate();
  var tNow=new Date();tNow.setHours(0,0,0,0);
  var isCurrentMonth=(selMonth===tNow.getMonth()&&selYear===tNow.getFullYear());
  var isFutureMonth=(selYear>tNow.getFullYear())||(selYear===tNow.getFullYear()&&selMonth>tNow.getMonth());
  var lastDay=isCurrentMonth?tNow.getDate():daysInMonth;
  var workDaysFull=0,workDaysToDate=0;
  for(var d=1;d<=daysInMonth;d++){
    var day=new Date(selYear,selMonth,d).getDay();
    if(day>=1&&day<=6){workDaysFull++;if(d<=lastDay)workDaysToDate++;}
  }
  if(isFutureMonth)workDaysToDate=0;
  var workDays=workDaysToDate;
  var autoHrsFull=workDaysFull*8;
  var autoHrs=workDaysToDate*8;
  // Check for a manual override saved for this month
  var override=null;
  for(var mi=0;mi<msettings.length;mi++){
    if(+msettings[mi].month===selMonth&&+msettings[mi].year===selYear){override=msettings[mi];break;}
  }
  var isOverride=!!(override&&+override.available_hrs>0);
  var availHrsFull=isOverride?+override.available_hrs:autoHrsFull;
  // Pro-rate the override by working days elapsed
  var availHrsPerEmp=isOverride
    ? (workDaysFull>0?Math.round(availHrsFull*workDaysToDate/workDaysFull):0)
    : autoHrs;

  // Filter WIs for selected month/year
  var monthWIs=wis.filter(function(w){
    if(!w.start_date)return false;
    var d=new Date(w.start_date);
    return d.getMonth()===selMonth&&d.getFullYear()===selYear&&(!selBU||w.bu===selBU);
  });

  // Aggregate per employee
  var empData={};
  monthWIs.forEach(function(w){
    var labData=jrows(w&&w.labour_data);
    var stData=jrows(w&&w.standing_data);
    labData.forEach(function(e){
      if(!e.emp)return;
      if(!empData[e.emp])empData[e.emp]={emp:e.emp,prodHrs:0,standHrs:0,bu:''};
      var hrs=(+e.mon||0)+(+e.tue||0)+(+e.wed||0)+(+e.thu||0)+(+e.fri||0)+(+e.sat||0);
      empData[e.emp].prodHrs+=hrs;
      // Get BU from lrates
      for(var i=0;i<lrates.length;i++){if(lrates[i].emp_name===e.emp){empData[e.emp].bu=lrates[i].bu;break;}}
    });
    stData.forEach(function(e){
      if(!e.emp)return;
      if(!empData[e.emp])empData[e.emp]={emp:e.emp,prodHrs:0,standHrs:0,bu:''};
      var hrs=(+e.mon||0)+(+e.tue||0)+(+e.wed||0)+(+e.thu||0)+(+e.fri||0)+(+e.sat||0);
      empData[e.emp].standHrs+=hrs;
    });
  });

  var emps=Object.values(empData);
  if(selBU)emps=emps.filter(function(e){return e.bu===selBU;});

  // Sort by efficiency ascending (worst first)
  emps.sort(function(a,b){return (a.prodHrs/availHrsPerEmp)-(b.prodHrs/availHrsPerEmp);});

  // BU totals
  var buTotals={};
  emps.forEach(function(e){
    if(!buTotals[e.bu])buTotals[e.bu]={prodHrs:0,standHrs:0,count:0};
    buTotals[e.bu].prodHrs+=e.prodHrs;
    buTotals[e.bu].standHrs+=e.standHrs;
    buTotals[e.bu].count++;
  });

  var rnd1=function(n){return Math.round(n*10)/10;};
  emps.forEach(function(e){e.prodHrs=rnd1(e.prodHrs);e.standHrs=rnd1(e.standHrs);});
  Object.keys(buTotals).forEach(function(k){buTotals[k].prodHrs=rnd1(buTotals[k].prodHrs);buTotals[k].standHrs=rnd1(buTotals[k].standHrs);});
  var totalProd=rnd1(emps.reduce(function(s,e){return s+e.prodHrs;},0));
  var totalStand=rnd1(emps.reduce(function(s,e){return s+e.standHrs;},0));
  var totalAvail=emps.length*availHrsPerEmp;
  var overallEff=totalAvail>0?Math.round(totalProd/totalAvail*100):0;

  var monthNames=['January','February','March','April','May','June','July','August','September','October','November','December'];

  function effColor(pct){return pct>=80?'#276749':pct>=60?'#d97706':'#c53030';}
  function effBar(pct){
    var c=effColor(pct);
    var w=Math.min(pct,100);
    return '<div style="background:#f0f2f5;border-radius:4px;height:6px;width:100%;margin-top:3px"><div style="background:'+c+';width:'+w+'%;height:6px;border-radius:4px"></div></div>';
  }

  var empRows=emps.map(function(e){
    var avail=availHrsPerEmp;
    var unaccounted=Math.max(0,avail-e.prodHrs-e.standHrs);
    var eff=avail>0?Math.round(e.prodHrs/avail*100):0;
    var effC=effColor(eff);
    return '<tr>'
    +'<td style="padding:8px 12px;font-weight:500;border-bottom:1px solid #f0f2f5">'+e.emp+'</td>'
    +'<td style="padding:8px 12px;border-bottom:1px solid #f0f2f5"><span class="badge b-bu">'+e.bu+'</span></td>'
    +'<td style="padding:8px 12px;text-align:center;font-family:monospace;border-bottom:1px solid #f0f2f5">'+avail+'</td>'
    +'<td style="padding:8px 12px;text-align:center;font-family:monospace;font-weight:600;color:#276749;border-bottom:1px solid #f0f2f5">'+e.prodHrs+'</td>'
    +'<td style="padding:8px 12px;text-align:center;font-family:monospace;color:#c53030;border-bottom:1px solid #f0f2f5">'+e.standHrs+'</td>'
    +'<td style="padding:8px 12px;text-align:center;font-family:monospace;color:#718096;border-bottom:1px solid #f0f2f5">'+unaccounted+'</td>'
    +'<td style="padding:8px 12px;border-bottom:1px solid #f0f2f5;min-width:100px">'
    +'<div style="display:flex;align-items:center;gap:6px">'
    +'<span style="font-weight:700;font-family:monospace;color:'+effC+'">'+eff+'%</span>'
    +effBar(eff)
    +'</div></td>'
    +'</tr>';
  }).join('');

  // BU summary rows
  var buRows=Object.keys(buTotals).map(function(bu){
    var bt=buTotals[bu];
    var avail=bt.count*availHrsPerEmp;
    var eff=avail>0?Math.round(bt.prodHrs/avail*100):0;
    var unaccounted=Math.max(0,avail-bt.prodHrs-bt.standHrs);
    return '<tr style="background:#f8fafc">'
    +'<td style="padding:8px 12px;font-weight:700;border-bottom:1px solid #e2e8f0" colspan="2"><span class="badge b-bu">'+bu+'</span> Total ('+bt.count+' employees)</td>'
    +'<td style="padding:8px 12px;text-align:center;font-family:monospace;font-weight:700;border-bottom:1px solid #e2e8f0">'+avail+'</td>'
    +'<td style="padding:8px 12px;text-align:center;font-family:monospace;font-weight:700;color:#276749;border-bottom:1px solid #e2e8f0">'+bt.prodHrs+'</td>'
    +'<td style="padding:8px 12px;text-align:center;font-family:monospace;font-weight:700;color:#c53030;border-bottom:1px solid #e2e8f0">'+bt.standHrs+'</td>'
    +'<td style="padding:8px 12px;text-align:center;font-family:monospace;font-weight:700;color:#718096;border-bottom:1px solid #e2e8f0">'+unaccounted+'</td>'
    +'<td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-weight:700;color:'+effColor(eff)+'">'+eff+'%</td>'
    +'</tr>';
  }).join('');

  var content='<div class="card" style="margin-top:14px">'
  // Header
  +'<div class="card-hd" style="background:var(--navy)">'
  +'<h3 style="color:#fff">👷 Labour Efficiency Report — '+monthNames[selMonth]+' '+selYear+'</h3>'
  +'<div class="card-hd-r">'
  +'<select id="rptBU" onchange="refreshLabourReport()" style="font-size:12px;padding:5px 9px;border:1px solid rgba(255,255,255,.2);border-radius:var(--r);background:rgba(255,255,255,.1);color:#fff"><option value="">All BUs</option>'+BUS.map(function(b){return '<option value="'+b+'"'+(selBU===b?' selected':'')+'>'+b+'</option>';}).join('')+'</select>'
  +'<select id="rptMonth" onchange="refreshLabourReport()" style="font-size:12px;padding:5px 9px;border:1px solid rgba(255,255,255,.2);border-radius:var(--r);background:rgba(255,255,255,.1);color:#fff">'+monthNames.map(function(m,i){return '<option value="'+i+'"'+(i===selMonth?' selected':'')+'>'+m+'</option>';}).join('')+'</select>'
  +'<select id="rptYear" onchange="refreshLabourReport()" style="font-size:12px;padding:5px 9px;border:1px solid rgba(255,255,255,.2);border-radius:var(--r);background:rgba(255,255,255,.1);color:#fff">'
  +[2024,2025,2026,2027].map(function(y){return '<option value="'+y+'"'+(y===selYear?' selected':'')+'>'+y+'</option>';}).join('')
  +'</select>'
  +'<button class="btn btn-sm" id="setHrsBtn" style="background:var(--gold);color:var(--navy);border-color:var(--gold);font-weight:600">&#9881; Set available hours</button>'
  +'</div></div>'
  // KPI tiles
  +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(142px,1fr));gap:10px;padding:14px;background:#f8fafc;border-bottom:1px solid var(--border)">'
  +'<div style="background:#fff;border:1px solid '+(isOverride?'#c8a45a':'var(--border)')+';border-radius:8px;padding:12px;text-align:center"><div style="font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;margin-bottom:4px">Available hrs '+(isCurrentMonth?'to date':'/ employee')+'</div><div style="font-size:22px;font-weight:700;font-family:monospace">'+availHrsPerEmp+'</div><div style="font-size:10px;color:'+(isOverride?'#92400e':'#718096')+'">'+workDaysToDate+' of '+workDaysFull+' days'+(isOverride?' &middot; &#9881; pro-rated':'')+'</div></div>'
  +'<div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:12px;text-align:center"><div style="font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;margin-bottom:4px">Employees tracked</div><div style="font-size:22px;font-weight:700;font-family:monospace">'+emps.length+'</div><div style="font-size:10px;color:#718096">From WI entries</div></div>'
  +'<div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:12px;text-align:center"><div style="font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;margin-bottom:4px">Total productive hrs</div><div style="font-size:22px;font-weight:700;font-family:monospace;color:#276749">'+totalProd+'</div><div style="font-size:10px;color:#718096">of '+totalAvail+' available</div></div>'
  +'<div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:12px;text-align:center"><div style="font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;margin-bottom:4px">Overall efficiency</div><div style="font-size:22px;font-weight:700;font-family:monospace;color:'+effColor(overallEff)+'">'+overallEff+'%</div><div style="font-size:10px;color:#718096;margin-top:3px">'+effBar(overallEff)+'</div></div>'
  +'</div>'
  // Standing time alert
  +(totalStand>0?'<div style="background:#fff5f5;border-bottom:1px solid #fed7d7;padding:10px 14px;font-size:12px;color:#c53030;font-weight:500">⚠ '+totalStand+' standing time hours recorded this month — review reasons with HODs</div>':'')
  // Table
  +'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px">'
  +'<thead><tr style="background:#fafbfc">'
  +'<th style="padding:10px 12px;text-align:left;font-size:11px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.06em;border-bottom:2px solid var(--border)">Employee</th>'
  +'<th style="padding:10px 12px;text-align:left;font-size:11px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.06em;border-bottom:2px solid var(--border)">BU</th>'
  +'<th style="padding:10px 12px;text-align:center;font-size:11px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.06em;border-bottom:2px solid var(--border)">Available Hrs'+(isCurrentMonth?' to date':'')+'</th>'
  +'<th style="padding:10px 12px;text-align:center;font-size:11px;font-weight:700;color:#276749;text-transform:uppercase;letter-spacing:.06em;border-bottom:2px solid var(--border)">Productive Hrs</th>'
  +'<th style="padding:10px 12px;text-align:center;font-size:11px;font-weight:700;color:#c53030;text-transform:uppercase;letter-spacing:.06em;border-bottom:2px solid var(--border)">Standing Hrs</th>'
  +'<th style="padding:10px 12px;text-align:center;font-size:11px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.06em;border-bottom:2px solid var(--border)">Unaccounted Hrs</th>'
  +'<th style="padding:10px 12px;text-align:left;font-size:11px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.06em;border-bottom:2px solid var(--border)">Efficiency %</th>'
  +'</tr></thead>'
  +'<tbody>'+empRows+'</tbody>'
  +(emps.length>0?'<tfoot>'+buRows+'<tr style="background:var(--navy)"><td style="padding:10px 12px;font-weight:700;color:#fff" colspan="2">GRAND TOTAL</td><td style="padding:10px 12px;text-align:center;font-family:monospace;font-weight:700;color:#fff">'+totalAvail+'</td><td style="padding:10px 12px;text-align:center;font-family:monospace;font-weight:700;color:#a8f0c6">'+totalProd+'</td><td style="padding:10px 12px;text-align:center;font-family:monospace;font-weight:700;color:#fca5a5">'+totalStand+'</td><td style="padding:10px 12px;text-align:center;font-family:monospace;font-weight:700;color:#fde68a">'+Math.max(0,totalAvail-totalProd-totalStand)+'</td><td style="padding:10px 12px;font-weight:700;color:'+(overallEff>=80?'#a8f0c6':overallEff>=60?'#fde68a':'#fca5a5')+'">'+overallEff+'%</td></tr></tfoot>':'')
  +'</table></div>'
  +(emps.length===0?'<div class="empty">No WI labour data found for '+monthNames[selMonth]+' '+selYear+(selBU?' — '+selBU:'')+'</div>':'')
  +'</div>'
  +labFabBand(selYear,selMonth,selBU);

  var rc=document.getElementById('reportContent');
  if(rc)rc.innerHTML=content;
}

/* ── the fabrication floor, measured against its own standard ──────────────
   Work Instructions say how many hours a person was paid for. The fabrication
   tab says how many hours the work should have taken. Putting the two side by
   side is the only way to tell a slow month from a busy one. */
function labFabBand(y,m,bu){
  if(bu&&bu!=='Fabrication')return '';
  var M=fabMonth(y,m);
  var tot=M.total;
  if(!tot.marks)return '<div class="card" style="margin-top:14px">'
   +'<div class="card-hd"><h3>Fabrication against the standard</h3></div>'
   +'<div class="empty">No assembly marks were booked as fettled in this month, so there is '
   +'nothing to measure the hours against. Marks are booked on the '
   +'<b>Fabrication control</b> tab under Planner.</div></div>';

  var rate=BU_RATES['Fabrication']||0;
  var pc=function(x){return x===null?'\u2014':Math.round(x*100)+'%';};
  var effCol=function(e){return e===null?'#8A94A0':e>=1?'#2F7A4F':e>=0.85?'#C8891A':'#C0392B';};
  var slipHrs=tot.hours-tot.allowed;

  return '<div class="card" style="margin-top:14px">'
   +'<div class="card-hd" style="background:var(--navy)">'
   +'<h3 style="color:#fff">\u2699 Fabrication against the standard</h3>'
   +'<div class="card-hd-r"><span style="font-size:11px;color:rgba(255,255,255,.75)">'
   +'from the Fabrication control tab</span></div></div>'
   +'<div style="display:flex;gap:9px;flex-wrap:wrap;padding:14px;background:#f8fafc;'
   +'border-bottom:1px solid var(--border)">'
   +[['Fettled',ton(tot.kg)+' t',tot.marks+' marks','#1F4D78'],
     ['Hours booked',Math.round(tot.hours).toLocaleString('en-ZA'),'on the marks','#58595B'],
     ['Hours allowed',Math.round(tot.allowed).toLocaleString('en-ZA'),'at the standard','#2E74B5'],
     ['Against the standard',pc(tot.eff),
       slipHrs>0?Math.round(slipHrs)+' hrs over':Math.round(-slipHrs)+' hrs inside',effCol(tot.eff)],
     ['What that is worth',R(Math.abs(slipHrs)*rate),
       slipHrs>0?'lost at '+R0(rate)+'/hr':'gained at '+R0(rate)+'/hr',
       slipHrs>0?'#C0392B':'#2F7A4F']]
     .map(function(t){return '<div style="flex:1 1 148px;background:#fff;border:1px solid var(--border);'
       +'border-radius:8px;padding:11px 13px;text-align:center">'
       +'<div style="font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;'
       +'margin-bottom:4px">'+t[0]+'</div>'
       +'<div class="dnum" style="font-size:20px;font-weight:700;color:'+t[3]+'">'+t[1]+'</div>'
       +'<div style="font-size:10px;color:#718096">'+t[2]+'</div></div>';}).join('')
   +'</div>'
   +'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px">'
   +'<thead><tr style="background:#fafbfc">'
   +['Team','Crew','Marks','Tonnage','Hours booked','Hours allowed','Against standard','Worth']
     .map(function(t,i){return '<th style="padding:10px 12px;text-align:'+(i?'right':'left')
      +';font-size:11px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.06em;'
      +'border-bottom:2px solid var(--border)">'+t+'</th>';}).join('')
   +'</tr></thead><tbody>'
   +M.teams.filter(function(t){return t.marks>0;}).map(function(t){
      var e=t.hours>0?t.allowed/t.hours:null;
      var sl=t.hours-t.allowed;
      return '<tr><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-weight:600">'
       +esc(t.name)+(t.night?' <span style="font-size:9.5px;color:#8A94A0">night</span>':'')+'</td>'
       +'<td class="dnum" style="padding:8px 12px;text-align:right;border-bottom:1px solid #e2e8f0">'+(t.crew||'\u2014')+'</td>'
       +'<td class="dnum" style="padding:8px 12px;text-align:right;border-bottom:1px solid #e2e8f0">'+t.marks+'</td>'
       +'<td class="dnum" style="padding:8px 12px;text-align:right;border-bottom:1px solid #e2e8f0;font-weight:700">'+ton(t.kg)+' t</td>'
       +'<td class="dnum" style="padding:8px 12px;text-align:right;border-bottom:1px solid #e2e8f0">'+Math.round(t.hours)+'</td>'
       +'<td class="dnum" style="padding:8px 12px;text-align:right;border-bottom:1px solid #e2e8f0;color:#2E74B5">'+Math.round(t.allowed)+'</td>'
       +'<td class="dnum" style="padding:8px 12px;text-align:right;border-bottom:1px solid #e2e8f0;'
       +'font-weight:700;color:'+effCol(e)+'">'+pc(e)+'</td>'
       +'<td class="dnum" style="padding:8px 12px;text-align:right;border-bottom:1px solid #e2e8f0;'
       +'color:'+(sl>0?'#C0392B':'#2F7A4F')+'">'+(sl>0?'-':'+')+R(Math.abs(sl)*rate)+'</td></tr>';}).join('')
   +'</tbody></table></div>'
   +'<div style="padding:10px 14px;background:#fcfcfd;border-top:1px solid var(--border);'
   +'font-size:11px;color:#718096;line-height:1.65">The hours allowed are each mark\u2019s weight at its '
   +'team\u2019s own standard \u2014 the daily tonnage divided by crew \u00d7 shift hours, which the '
   +'<b>Teams &amp; standards</b> page sets. A team over 100% did the work in fewer hours than the '
   +'standard allows. The money column puts the difference at the Fabrication labour rate.</div>'
   +'</div>';
}

// ── PRODUCTION REPORT ────────────────────────────────────────────────────────
function empTeam(name){for(var i=0;i<lrates.length;i++){if(lrates[i].emp_name===name)return lrates[i].team||'';}return '';}
function empBU(name){for(var i=0;i<lrates.length;i++){if(lrates[i].emp_name===name)return lrates[i].bu||'';}return '';}

function rProdReport(){
  var now=new Date();
  var selMonth=document.getElementById('prdMonth')?+document.getElementById('prdMonth').value:now.getMonth();
  var selYear=document.getElementById('prdYear')?+document.getElementById('prdYear').value:now.getFullYear();
  var selBU=document.getElementById('prdBU')?document.getElementById('prdBU').value:'Fabrication';

  // Working days elapsed — same basis as the Labour Report
  var daysInMonth=new Date(selYear,selMonth+1,0).getDate();
  var tNow=new Date();tNow.setHours(0,0,0,0);
  var isCurrentMonth=(selMonth===tNow.getMonth()&&selYear===tNow.getFullYear());
  var isFuture=(selYear>tNow.getFullYear())||(selYear===tNow.getFullYear()&&selMonth>tNow.getMonth());
  var lastDay=isCurrentMonth?tNow.getDate():daysInMonth;
  var wdFull=0,wdToDate=0;
  for(var d=1;d<=daysInMonth;d++){
    var dow=new Date(selYear,selMonth,d).getDay();
    if(dow>=1&&dow<=6){wdFull++;if(d<=lastDay)wdToDate++;}
  }
  if(isFuture)wdToDate=0;
  var proRata=wdFull>0?wdToDate/wdFull:0;

  /* Each day is counted in the month it fell in.
     A Work Instruction opened on a Monday that belongs to the month before
     used to drop out of this month altogether, hours, tonnage and all, which
     is why figures captured at the turn of a month never appeared. The daily
     rows carry their own date, so a week that straddles month-end now shows
     part in each, and this table, the daily band above it and the dashboard
     all read the same source. */
  var dayRows=wiDailyIn(selYear,selMonth,selBU);

  // Aggregate hours and KG per employee
  var rows={};
  dayRows.forEach(function(r){
    if(!rows[r.emp])rows[r.emp]={emp:r.emp,hrs:0,kg:0,team:r.team||empTeam(r.emp)};
    rows[r.emp].hrs+=r.hours;
    rows[r.emp].kg+=r.kg;
  });
  var emps=Object.keys(rows).map(function(k){return rows[k];});
  var r1=function(n){return Math.round(n*10)/10;};
  emps.forEach(function(e){e.hrs=r1(e.hrs);e.kg=r1(e.kg);});

  var isTeamBU=(selBU==='Fabrication');
  var monthNames=['January','February','March','April','May','June','July','August','September','October','November','December'];

  function pctCol(p){return p>=100?'#276749':p>=85?'#d97706':'#c53030';}
  function bar(p){
    var w=Math.min(p,100);
    return '<div style="background:#f0f2f5;border-radius:4px;height:6px;width:70px;display:inline-block;vertical-align:middle;margin-left:6px"><div style="background:'+pctCol(p)+';width:'+w+'%;height:6px;border-radius:4px"></div></div>';
  }

  var bodyHTML='';
  var totKg=0,totHrs=0,totTarget=0;

  if(isTeamBU){
    // Group by team captain
    var teams={};
    CAPTAINS.forEach(function(c){teams[c]={cap:c,hrs:0,kg:0,members:[]};});
    var unassigned={cap:'',hrs:0,kg:0,members:[]};
    emps.forEach(function(e){
      var t=e.team&&teams[e.team]?teams[e.team]:unassigned;
      t.hrs+=e.hrs;t.kg+=e.kg;t.members.push(e);
    });

    var teamBlocks='';
    CAPTAINS.forEach(function(c){
      var t=teams[c];
      var target=r1((TEAM_TARGETS[c]||0)*proRata);
      var pct=target>0?Math.round(t.kg/target*100):0;
      var kgh=t.hrs>0?r1(t.kg/t.hrs):0;
      totKg+=t.kg;totHrs+=t.hrs;totTarget+=target;
      var memberRows=t.members.sort(function(a,b){return b.kg-a.kg;}).map(function(m){
        var isCap=m.emp===c;
        return '<tr><td style="padding:7px 12px;border-bottom:1px solid #f4f6f9;'+(isCap?'font-weight:600':'padding-left:24px')+'">'+(isCap?'':'&mdash; ')+m.emp+(isCap?' <span style="background:#fffbeb;color:#92400e;border:1px solid #fcd34d;font-size:9px;font-weight:700;padding:1px 5px;border-radius:10px">CAPTAIN</span>':'')+'</td>'
        +'<td style="padding:7px 12px;text-align:center;font-family:monospace;border-bottom:1px solid #f4f6f9">'+m.hrs+'</td>'
        +'<td style="padding:7px 12px;text-align:center;font-family:monospace;border-bottom:1px solid #f4f6f9;color:'+(m.kg>0?'#276749':'#cbd5e0')+';font-weight:'+(m.kg>0?'600':'400')+'">'+(m.kg>0?m.kg:'—')+'</td>'
        +'<td colspan="3" style="border-bottom:1px solid #f4f6f9"></td></tr>';
      }).join('');
      teamBlocks+='<tr style="background:#f8fafc">'
      +'<td style="padding:9px 12px;font-weight:700;color:var(--navy);border-bottom:1px solid var(--border)">'+c+'’s team <span style="color:#718096;font-weight:400;font-size:11px">('+t.members.length+')</span></td>'
      +'<td style="padding:9px 12px;text-align:center;font-family:monospace;font-weight:700;border-bottom:1px solid var(--border)">'+r1(t.hrs)+'</td>'
      +'<td style="padding:9px 12px;text-align:center;font-family:monospace;font-weight:700;color:#276749;border-bottom:1px solid var(--border)">'+r1(t.kg)+'</td>'
      +'<td style="padding:9px 12px;text-align:center;font-family:monospace;font-weight:600;border-bottom:1px solid var(--border)">'+kgh+'</td>'
      +'<td style="padding:9px 12px;text-align:center;font-family:monospace;border-bottom:1px solid var(--border);color:#718096">'+target+'</td>'
      +'<td style="padding:9px 12px;border-bottom:1px solid var(--border);white-space:nowrap"><span style="font-family:monospace;font-weight:700;color:'+pctCol(pct)+'">'+pct+'%</span>'+bar(pct)+'</td></tr>'
      +memberRows;
    });
    if(unassigned.members.length){
      teamBlocks+='<tr style="background:#fffbeb"><td style="padding:9px 12px;font-weight:700;color:#92400e;border-bottom:1px solid var(--border)">&#9888; No team assigned <span style="font-weight:400;font-size:11px">('+unassigned.members.length+')</span></td>'
      +'<td style="padding:9px 12px;text-align:center;font-family:monospace;font-weight:700;border-bottom:1px solid var(--border)">'+r1(unassigned.hrs)+'</td>'
      +'<td style="padding:9px 12px;text-align:center;font-family:monospace;font-weight:700;border-bottom:1px solid var(--border)">'+r1(unassigned.kg)+'</td>'
      +'<td colspan="3" style="padding:9px 12px;border-bottom:1px solid var(--border);font-size:11px;color:#92400e">Assign these people to a team on the Labour Rates tab</td></tr>';
      totHrs+=unassigned.hrs;totKg+=unassigned.kg;
      teamBlocks+=unassigned.members.map(function(m){
        return '<tr><td style="padding:7px 12px 7px 24px;border-bottom:1px solid #f4f6f9">&mdash; '+m.emp+'</td>'
        +'<td style="padding:7px 12px;text-align:center;font-family:monospace;border-bottom:1px solid #f4f6f9">'+m.hrs+'</td>'
        +'<td style="padding:7px 12px;text-align:center;font-family:monospace;border-bottom:1px solid #f4f6f9">'+(m.kg>0?m.kg:'—')+'</td>'
        +'<td colspan="3" style="border-bottom:1px solid #f4f6f9"></td></tr>';
      }).join('');
    }
    bodyHTML=teamBlocks;
  }else{
    // Flat BU view — Laser and anything else with a KG target
    var buTarget=r1((BU_KG_TARGETS[selBU]||0)*proRata);
    totTarget=buTarget;
    emps.sort(function(a,b){return b.kg-a.kg;});
    bodyHTML=emps.map(function(e){
      totKg+=e.kg;totHrs+=e.hrs;
      var kgh=e.hrs>0?r1(e.kg/e.hrs):0;
      return '<tr><td style="padding:8px 12px;font-weight:500;border-bottom:1px solid #f4f6f9">'+e.emp+'</td>'
      +'<td style="padding:8px 12px;text-align:center;font-family:monospace;border-bottom:1px solid #f4f6f9">'+e.hrs+'</td>'
      +'<td style="padding:8px 12px;text-align:center;font-family:monospace;font-weight:600;color:'+(e.kg>0?'#276749':'#cbd5e0')+';border-bottom:1px solid #f4f6f9">'+(e.kg>0?e.kg:'—')+'</td>'
      +'<td style="padding:8px 12px;text-align:center;font-family:monospace;border-bottom:1px solid #f4f6f9">'+kgh+'</td>'
      +'<td colspan="2" style="border-bottom:1px solid #f4f6f9"></td></tr>';
    }).join('');
  }

  totKg=r1(totKg);totHrs=r1(totHrs);totTarget=r1(totTarget);
  var overallPct=totTarget>0?Math.round(totKg/totTarget*100):0;
  var overallKgh=totHrs>0?r1(totKg/totHrs):0;
  var fullTarget=isTeamBU?r1(CAPTAINS.reduce(function(s,c){return s+(TEAM_TARGETS[c]||0);},0)):(BU_KG_TARGETS[selBU]||0);

  /* Johan's figures stay Johan's. Eben's fabrication calculations sit beside
     them on their own tab, read only, with a place for Johan's comment. */
  var subNav='<div style="display:flex;gap:4px;flex-wrap:wrap;padding:11px 14px 0;'
   +'background:#f8fafc;border-bottom:1px solid var(--border)">'
   +[['own','Johan\u2019s figures'],['proc','By process'],
     ['fab','Eben\u2019s fabrication calculations']]
     .map(function(t){var on=(prodTab===t[0]);
       return '<button class="btn btn-sm prodTab" data-t="'+t[0]+'" style="border-radius:7px 7px 0 0;'
        +'margin-bottom:-1px;'+(on?'background:#fff;color:var(--navy);border-color:var(--border);'
        +'border-bottom-color:#fff;font-weight:600':'background:#EAF1F8;color:#2E5C8A;border-color:transparent')
        +'">'+t[1]+'</button>';}).join('')
   +'</div>';

  var content='<div class="card" style="margin-top:14px">'
  +'<div class="card-hd" style="background:var(--navy)">'
  +'<h3 style="color:#fff">&#9874; Production Report &mdash; '+monthNames[selMonth]+' '+selYear+'</h3>'
  +'<div class="card-hd-r">'
  +'<select id="prdBU" onchange="rProdReport()" style="font-size:12px;padding:5px 9px;border:1px solid rgba(255,255,255,.2);border-radius:var(--r);background:rgba(255,255,255,.1);color:#fff">'
  +['Fabrication','Laser Cutting'].map(function(b){return '<option value="'+b+'"'+(selBU===b?' selected':'')+'>'+b+'</option>';}).join('')
  +'</select>'
  +'<select id="prdMonth" onchange="rProdReport()" style="font-size:12px;padding:5px 9px;border:1px solid rgba(255,255,255,.2);border-radius:var(--r);background:rgba(255,255,255,.1);color:#fff">'+monthNames.map(function(m,i){return '<option value="'+i+'"'+(i===selMonth?' selected':'')+'>'+m+'</option>';}).join('')+'</select>'
  +'<select id="prdYear" onchange="rProdReport()" style="font-size:12px;padding:5px 9px;border:1px solid rgba(255,255,255,.2);border-radius:var(--r);background:rgba(255,255,255,.1);color:#fff">'+[2025,2026,2027].map(function(y){return '<option value="'+y+'"'+(y===selYear?' selected':'')+'>'+y+'</option>';}).join('')+'</select>'
  +'</div></div><!--PRODHEAD-->'
  // KPIs
  +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(142px,1fr));gap:10px;padding:14px;background:#f8fafc;border-bottom:1px solid var(--border)">'
  +'<div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:12px;text-align:center"><div style="font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;margin-bottom:4px">KG produced</div><div style="font-size:22px;font-weight:700;font-family:monospace;color:#276749">'+totKg.toLocaleString('en-ZA')+'</div><div style="font-size:10px;color:#718096">'+wdToDate+' of '+wdFull+' days</div></div>'
  +'<div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:12px;text-align:center"><div style="font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;margin-bottom:4px">Target to date</div><div style="font-size:22px;font-weight:700;font-family:monospace">'+totTarget.toLocaleString('en-ZA')+'</div><div style="font-size:10px;color:#718096">of '+fullTarget.toLocaleString('en-ZA')+' full month</div></div>'
  +'<div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:12px;text-align:center"><div style="font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;margin-bottom:4px">KG per hour</div><div style="font-size:22px;font-weight:700;font-family:monospace">'+overallKgh+'</div><div style="font-size:10px;color:#718096">'+totHrs.toLocaleString('en-ZA')+' hrs booked</div></div>'
  +'<div style="background:#fff;border:1px solid '+(overallPct>=100?'#c6f6d5':overallPct>=85?'#fcd34d':'#fed7d7')+';border-radius:8px;padding:12px;text-align:center"><div style="font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;margin-bottom:4px">Against target</div><div style="font-size:22px;font-weight:700;font-family:monospace;color:'+pctCol(overallPct)+'">'+overallPct+'%</div><div style="font-size:10px;color:#718096;margin-top:3px">'+bar(overallPct)+'</div></div>'
  +'</div>'
  // Table
  +'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px">'
  +'<thead><tr style="background:#fafbfc">'
  +'<th style="padding:10px 12px;text-align:left;font-size:11px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.06em;border-bottom:2px solid var(--border)">'+(isTeamBU?'Team / Employee':'Employee')+'</th>'
  +'<th style="padding:10px 12px;text-align:center;font-size:11px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.06em;border-bottom:2px solid var(--border)">Hours</th>'
  +'<th style="padding:10px 12px;text-align:center;font-size:11px;font-weight:700;color:#276749;text-transform:uppercase;letter-spacing:.06em;border-bottom:2px solid var(--border)">KG</th>'
  +'<th style="padding:10px 12px;text-align:center;font-size:11px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.06em;border-bottom:2px solid var(--border)">KG/hr</th>'
  +'<th style="padding:10px 12px;text-align:center;font-size:11px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.06em;border-bottom:2px solid var(--border)">Target</th>'
  +'<th style="padding:10px 12px;text-align:left;font-size:11px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.06em;border-bottom:2px solid var(--border)">vs Target</th>'
  +'</tr></thead><tbody>'+bodyHTML+'</tbody>'
  +(emps.length?'<tfoot><tr style="background:var(--navy)"><td style="padding:10px 12px;font-weight:700;color:#fff">'+selBU.toUpperCase()+' TOTAL</td>'
  +'<td style="padding:10px 12px;text-align:center;font-family:monospace;font-weight:700;color:#fff">'+totHrs+'</td>'
  +'<td style="padding:10px 12px;text-align:center;font-family:monospace;font-weight:700;color:#a8f0c6">'+totKg.toLocaleString('en-ZA')+'</td>'
  +'<td style="padding:10px 12px;text-align:center;font-family:monospace;font-weight:700;color:#fff">'+overallKgh+'</td>'
  +'<td style="padding:10px 12px;text-align:center;font-family:monospace;font-weight:700;color:#cbd5e0">'+totTarget.toLocaleString('en-ZA')+'</td>'
  +'<td style="padding:10px 12px;font-family:monospace;font-weight:700;color:'+(overallPct>=100?'#a8f0c6':overallPct>=85?'#fde68a':'#fca5a5')+'">'+overallPct+'%</td></tr></tfoot>':'')
  +'</table></div>'
  +(emps.length===0?'<div class="empty">No WI data for '+selBU+' in '+monthNames[selMonth]+' '+selYear+'</div>':'')
  +'<div style="padding:10px 14px;background:#fcfcfd;border-top:1px solid var(--border);font-size:11px;color:#718096">KG and hours are captured per person per day on the Work Instruction &mdash; open one and switch the labour grid to <b>Kilograms</b>. Each day counts in the month it fell in, so a week running over month-end is split between the two months rather than landing wholly in one.</div>'
  +'</div>';

  /* the head and the selectors stay put; only the body below them changes */
  var cut=content.indexOf('<!--PRODHEAD-->');
  var head=content.slice(0,cut);
  var own=content.slice(cut+15);
  var body=(prodTab==='fab')?prodFabTab(selYear,selMonth,selBU)
          :(prodTab==='proc')?prodProcTab(selYear,selMonth,selBU)
          :(prodDailyBand(selYear,selMonth,selBU)+own
            +prodTradeBand(selYear,selMonth,selBU));

  var rc=document.getElementById('reportContent');
  if(rc){
    rc.innerHTML=head+subNav+body;
    Array.prototype.forEach.call(rc.querySelectorAll('.prodTab'),function(b){
      b.addEventListener('click',function(){prodTab=b.getAttribute('data-t');rProdReport();});});
    if(prodTab==='fab')prodFabBind(selYear,selMonth);
    if(prodTab==='proc')prodProcBind(selYear,selMonth,selBU);
    if(prodTab==='own')prodTradeBind();
  }
}

/* ── daily tonnage on the dashboard ────────────────────────────────────────
   The last two weeks, a bar a day, split by business unit underneath. It
   reads the same Work Instruction figures the Production Report does. */
/* Tonnage reaches the platform two ways: off the Work Instructions, person by
   person, and off the By process tab, where Johan books each stage a day at a
   time. They count different things — one is who did the work, the other is
   what came off each machine — so the card shows whichever is being kept and
   says which it is drawing on rather than adding them together. */
function dashDailySrc(){
  var W=dailyByBU(13),P=procDailyByBU(13);
  if(P.grand>W.grand)return {B:P,src:'process',other:W};
  return {B:W,src:'wi',other:P};
}
function dashDailyBody(){
  var S=dashDailySrc(),B=S.B;
  if(!(B.grand>0))return '<div style="padding:26px 18px;text-align:center;color:#8A94A0;'
   +'font-size:12px;line-height:1.7">No tonnage has been booked in the last two weeks.<br>'
   +'<span style="font-size:11px">Book it per person on a Work Instruction, with the labour '
   +'grid switched to <b>Kilograms</b>, or per process on '
   +'<b>Reports \u2192 Production Report \u2192 By process</b>.</span></div>';
  var max=B.totals.reduce(function(a,x){return Math.max(a,x);},0)||1;
  var COLS=['#1F4D78','#2E74B5','#16816d','#93642e','#795799','#995774','#5168a6','#C8891A'];
  var ci={};B.bus.forEach(function(b,i){ci[b.bu]=COLS[i%COLS.length];});

  /* one stacked bar a day */
  var bars=B.dates.map(function(d){
    var segs=B.bus.map(function(b){
      var v=b.byDate[d]||0;
      return v>0?'<div title="'+esc(b.bu)+' — '+ton(v)+' t" style="background:'+ci[b.bu]
       +';height:'+(v/max*100)+'%;border-radius:1px"></div>':'';}).join('');
    var tot=B.totals[B.dates.indexOf(d)];
    var dow=fdDow(d);
    return '<div title="'+fd(d)+' — '+ton(tot)+' t" style="flex:1 1 0;min-width:0;'
     +'display:flex;flex-direction:column;justify-content:flex-end;height:108px;gap:1px'
     +(d===fdNow()?';outline:1px solid #1F4D78;outline-offset:2px;border-radius:3px':'')+'">'
     +(segs||'<div style="background:'+(dow===0?'#F2F4F7':'#EEF2F6')+';height:2px;'
       +'border-radius:1px"></div>')+'</div>';}).join('');
  var lbls=B.dates.map(function(d){
    return '<div style="flex:1 1 0;min-width:0;text-align:center;font-size:9px;color:#A8B2BC;'
     +'white-space:nowrap;overflow:hidden">'+fd(d).slice(0,2)+'</div>';}).join('');

  return '<div style="padding:4px 0 2px">'
   +'<div style="display:flex;gap:3px;align-items:flex-end">'+bars+'</div>'
   +'<div style="display:flex;gap:3px;margin-top:4px">'+lbls+'</div>'
   +'<div style="display:flex;justify-content:space-between;font-size:10.5px;color:#8A94A0;'
   +'margin:6px 0 13px"><span>'+fd(B.from)+'</span>'
   +'<span class="dnum">peak '+ton(max)+' t in a day</span>'
   +'<span>'+fd(B.to)+'</span></div>'
   +fabBars(B.bus.map(function(b){
      return {k:b.bu,v:b.kg,t:ton(b.kg)+' t',c:ci[b.bu]};}),{labelW:120,valW:72})
   +'<div style="margin-top:11px;font-size:11.5px;color:#718096;line-height:1.7">'
   +'<b>'+ton(B.grand)+' t</b> out across '+B.bus.length+' business unit'
   +(B.bus.length===1?'':'s')+' in the last two weeks'
   +(B.bus.length?', led by <b>'+esc(B.bus[0].bu)+'</b> on '+ton(B.bus[0].kg)+' t':'')+'. '
   +'Counted from '+(S.src==='process'?'the <b>By process</b> bookings'
      :'the <b>Work Instruction</b> sheets')
   +(S.other.grand>0?', with '+ton(S.other.grand)+' t on the other count'
      +(Math.abs(S.other.grand-B.grand)>Math.max(B.grand*0.05,50)
        ?' — the two disagree, worth a look':''):'')+'.</div>'
   +'</div>';
}

/* today on its own, because that is the number asked for in the morning */
function dashTodayBody(){
  var today=fdNow();
  var src=dashDailySrc().src;
  var rows,kg,hrs,heads={},byBU={};
  if(src==='process'){
    rows=pproc.filter(function(x){return String(x.pdate||'').slice(0,10)===today;});
    kg=rows.reduce(function(a,x){return a+num(x.kg);},0);
    hrs=rows.reduce(function(a,x){return a+num(x.hours);},0);
    rows.forEach(function(x){
      var b=x.bu||'Fabrication';byBU[b]=(byBU[b]||0)+num(x.kg);
      for(var i=0;i<num(x.crew);i++)heads['crew'+b+i]=1;});
  }else{
    rows=wiDaily().filter(function(r){return r.date===today;});
    kg=rows.reduce(function(a,r){return a+r.kg;},0);
    hrs=rows.reduce(function(a,r){return a+r.hours;},0);
    rows.forEach(function(r){heads[r.emp]=1;
      var b=r.bu||'Unassigned';byBU[b]=(byBU[b]||0)+r.kg;});
  }
  var L=Object.keys(byBU).map(function(k){return {bu:k,kg:byBU[k]};})
    .sort(function(a,b){return b.kg-a.kg;});

  /* yesterday, so today has something to be read against */
  var prev=fdAdd(today,-1);
  if(fdDow(prev)===0)prev=fdAdd(prev,-1);
  var pKg=(src==='process')
    ?pproc.filter(function(x){return String(x.pdate||'').slice(0,10)===prev;})
       .reduce(function(a,x){return a+num(x.kg);},0)
    :wiDaily().filter(function(r){return r.date===prev;})
       .reduce(function(a,r){return a+r.kg;},0);
  var dKg=kg-pKg;

  if(!rows.length)return '<div style="padding:26px 16px;text-align:center;color:#8A94A0;'
   +'font-size:12px;line-height:1.7">Nothing booked against '+fd(today)+' yet.<br>'
   +'<span style="font-size:11px">The sheets are usually caught up at the end of the '
   +'day.</span></div>';

  return '<div style="padding:6px 0">'
   +'<div style="text-align:center;margin-bottom:13px">'
   +'<div class="dnum" style="font-size:34px;font-weight:700;color:#1F4D78;line-height:1.1">'
   +ton(kg)+' t</div>'
   +'<div style="font-size:11px;color:#8A94A0">'+fd(today)+' · '
   +Object.keys(heads).length+' people · '+Math.round(hrs)+' hours</div>'
   +'<div style="font-size:10px;color:#A8B2BC">'
   +(src==='process'?'booked by process':'off the Work Instructions')+'</div>'
   +(pKg>0?'<div style="font-size:11.5px;font-weight:600;margin-top:5px;color:'
     +(dKg>=0?'#2F7A4F':'#C0392B')+'">'+(dKg>=0?'▲ ':'▼ ')+ton(Math.abs(dKg))
     +' t on '+fd(prev)+'</div>':'')
   +'</div>'
   +fabBars(L.map(function(x){return {k:x.bu,v:x.kg,t:ton(x.kg)+' t',c:'#2E74B5'};}),
       {labelW:96,valW:62,h:11})
   +(hrs>0?'<div style="margin-top:11px;text-align:center;font-size:11px;color:#718096">'
     +'<b class="dnum">'+(kg/hrs).toFixed(1)+'</b> kg an hour today</div>':'')
   +'</div>';
}

/* ══════════════════════════════════════════════════════════════════════════
   DAILY PRODUCTION
   A Work Instruction is captured a week at a time, but the question Martin
   asks is a daily one: what came out of each business unit today. These turn
   the weekly sheets into one dated row per person per day, and everything
   that shows daily figures reads from here so they cannot disagree.
   ══════════════════════════════════════════════════════════════════════════ */

var WI_DAYS=['mon','tue','wed','thu','fri','sat'];

/* The trades a person can carry. Free text is still accepted, so nothing
   already captured is lost, but these are offered on the Labour Rates form
   and are the headings the Production Report groups under. */
var TRADES=['Boilermaker','Welder','Fettler','Sandblaster','Painter',
            'Fitter','Rigger','Grinder','Laser Operator','Saw Operator',
            'Crane Operator','Supervisor','General Worker'];

function tradeOf(name){
  for(var i=0;i<lrates.length;i++)
    if(lrates[i].emp_name===name)return String(lrates[i].trade||'').trim();
  return '';
}
/* Tidy a trade onto the standard list where it plainly matches, so
   "boilermaker", "Boiler Maker" and "B/Maker" all land in one place. */
function tradeNorm(t){
  var raw=String(t||'').trim();
  if(!raw)return 'No trade set';
  var flat=raw.toLowerCase().replace(/[^a-z]/g,'');
  var hit=null;
  TRADES.forEach(function(x){
    if(x.toLowerCase().replace(/[^a-z]/g,'')===flat)hit=x;});
  if(hit)return hit;
  /* the common shorthands */
  var alias={bmaker:'Boilermaker',boilermkr:'Boilermaker',bm:'Boilermaker',
             wldr:'Welder',weld:'Welder',
             fettle:'Fettler',grinderfettler:'Fettler',
             blaster:'Sandblaster',sandblast:'Sandblaster',
             paint:'Painter',spraypainter:'Painter',
             genworker:'General Worker',labourer:'General Worker',
             laser:'Laser Operator',saw:'Saw Operator',bandsaw:'Saw Operator'};
  return alias[flat]||raw;
}

/* the Monday a Work Instruction's week starts on */
function wiWeekStart(w){
  var d=String(w.week_start||w.start_date||'').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return null;
  return fdMonday(d);
}

/* One row per person per day: {date, bu, job_ref, wi_ref, emp, trade, team,
   hours, kg, split}. `split` is true where the tonnage was spread from a
   weekly figure rather than booked against the day itself. */
function wiDaily(){
  var out=[];
  wis.forEach(function(w){
    var mon=wiWeekStart(w);
    if(!mon)return;
    var ld=jrows(w&&w.labour_data);
    ld.forEach(function(e){
      if(!e||!e.emp)return;
      var hrs=WI_DAYS.map(function(d){return +e[d]||0;});
      var kgs=WI_DAYS.map(function(d){return +e['kg'+d]||0;});
      var dayKg=kgs.reduce(function(a,x){return a+x;},0);
      var wkKg=+e.kg||0;
      var split=false;
      /* A sheet filled in before the daily boxes existed carries one weekly
         figure. Rather than drop it or pin it all on the Monday, spread it
         across the days the person actually worked and say so. */
      if(dayKg<=0&&wkKg>0){
        var th=hrs.reduce(function(a,x){return a+x;},0);
        if(th>0){kgs=hrs.map(function(h){return wkKg*h/th;});split=true;}
        else {kgs=kgs.slice();kgs[0]=wkKg;split=true;}
      }
      WI_DAYS.forEach(function(d,i){
        if(!hrs[i]&&!kgs[i])return;
        out.push({date:fdAdd(mon,i),bu:w.bu||'',job_ref:w.job_ref||'',
          wi_ref:w.wi_ref||'',emp:e.emp,trade:tradeNorm(tradeOf(e.emp)),
          team:empTeam(e.emp)||'',hours:hrs[i],kg:kgs[i],split:split});
      });
    });
  });
  return out;
}

/* the daily rows inside one month, optionally for one business unit */
function wiDailyIn(y,m,bu){
  return wiDaily().filter(function(r){
    if(bu&&r.bu!==bu)return false;
    return +r.date.slice(0,4)===+y&&(+r.date.slice(5,7)-1)===+m;});
}

/* tonnage and hours per calendar day */
function dailyTotals(rows){
  var by={};
  rows.forEach(function(r){
    if(!by[r.date])by[r.date]={date:r.date,kg:0,hours:0,people:{}};
    by[r.date].kg+=r.kg;by[r.date].hours+=r.hours;by[r.date].people[r.emp]=1;});
  return Object.keys(by).sort().map(function(k){
    var x=by[k];x.heads=Object.keys(x.people).length;
    x.rate=x.hours>0?x.kg/x.hours:0;return x;});
}

/* tonnage per business unit per day, for the dashboard */
function dailyByBU(days){
  var rows=wiDaily();
  var last=fdNow(),from=fdAdd(last,-(days||13));
  rows=rows.filter(function(r){return r.date>=from&&r.date<=last;});
  var bus={},dates={};
  rows.forEach(function(r){
    var b=r.bu||'Unassigned';
    if(!bus[b])bus[b]={bu:b,kg:0,hours:0,byDate:{}};
    bus[b].kg+=r.kg;bus[b].hours+=r.hours;
    bus[b].byDate[r.date]=(bus[b].byDate[r.date]||0)+r.kg;
    dates[r.date]=(dates[r.date]||0)+r.kg;});
  var D=[];
  for(var d=from;d<=last;d=fdAdd(d,1))D.push(d);
  return {dates:D,
    totals:D.map(function(d){return dates[d]||0;}),
    bus:Object.keys(bus).map(function(k){return bus[k];})
          .sort(function(a,b){return b.kg-a.kg;}),
    from:from,to:last,
    grand:D.reduce(function(a,d){return a+(dates[d]||0);},0)};
}

/* the month grouped by trade, each trade holding its people and their days */
function tradeBreakdown(y,m,bu){
  var rows=wiDailyIn(y,m,bu);
  var T={};
  rows.forEach(function(r){
    if(!T[r.trade])T[r.trade]={trade:r.trade,kg:0,hours:0,emps:{}};
    var t=T[r.trade];
    t.kg+=r.kg;t.hours+=r.hours;
    if(!t.emps[r.emp])t.emps[r.emp]={emp:r.emp,team:r.team,kg:0,hours:0,days:{},split:false};
    var e=t.emps[r.emp];
    e.kg+=r.kg;e.hours+=r.hours;
    e.days[r.date]=(e.days[r.date]||0)+r.kg;
    if(r.split)e.split=true;});
  return Object.keys(T).map(function(k){
    var t=T[k];
    t.people=Object.keys(t.emps).map(function(n){
      var e=t.emps[n];
      e.rate=e.hours>0?e.kg/e.hours:0;
      e.dayList=Object.keys(e.days).sort().map(function(d){return {date:d,kg:e.days[d]};});
      e.best=e.dayList.reduce(function(a,x){return (!a||x.kg>a.kg)?x:a;},null);
      return e;}).sort(function(a,b){return b.kg-a.kg;});
    t.heads=t.people.length;
    t.rate=t.hours>0?t.kg/t.hours:0;
    delete t.emps;
    return t;}).sort(function(a,b){return b.kg-a.kg;});
}

/* ── the daily summary that sits on top of Johan's figures ─────────────────
   The table below it is the month in one lump. This is the same month day by
   day, so a bad week shows up while there is still time to do something. */
function prodDailyBand(y,m,bu){
  var rows=wiDailyIn(y,m,bu);
  var D=dailyTotals(rows);
  var MN=['January','February','March','April','May','June','July','August',
          'September','October','November','December'];
  if(!D.length)return '<div style="padding:15px 15px 0">'
   +'<div style="background:#FDF8EE;border-left:3px solid #C8891A;border-radius:0 8px 8px 0;'
   +'padding:11px 14px;font-size:11.5px;line-height:1.7;color:#7A5B1E">'
   +'No tonnage has been booked for '+esc(bu)+' in '+MN[m]+' yet. Book it on the Work '
   +'Instruction: open one, switch the labour grid to <b>Kilograms</b>, and fill in what each '
   +'person put out on each day. Those are the figures this report and the dashboard run on.'
   +'</div></div>';

  var today=fdNow();
  var todayKg=D.filter(function(d){return d.date===today;})
    .reduce(function(a,d){return a+d.kg;},0);
  var wkStart=fdMonday(today);
  var weekKg=D.filter(function(d){return d.date>=wkStart&&d.date<=today;})
    .reduce(function(a,d){return a+d.kg;},0);
  var monthKg=D.reduce(function(a,d){return a+d.kg;},0);
  var monthHrs=D.reduce(function(a,d){return a+d.hours;},0);
  var best=D.reduce(function(a,d){return (!a||d.kg>a.kg)?d:a;},null);
  var worked=D.filter(function(d){return d.kg>0;}).length;
  var anySplit=rows.some(function(r){return r.split;});

  var h='<div style="padding:15px 15px 0">'
   +'<div style="display:flex;gap:9px;flex-wrap:wrap;margin-bottom:13px">'
   +[['Today',ton(todayKg)+' t',fd(today),'#1F4D78'],
     ['This week',ton(weekKg)+' t','since Monday','#2E74B5'],
     [MN[m],ton(monthKg)+' t',worked+' day'+(worked===1?'':'s')+' with output','#2E74B5'],
     ['Best day',best?ton(best.kg)+' t':'—',best?fd(best.date):'','#2F7A4F'],
     ['Average',monthHrs>0?(monthKg/monthHrs).toFixed(1)+' kg/hr':'—',
       Math.round(monthHrs)+' hours booked','#58595B']]
     .map(function(t){return '<div style="flex:1 1 140px;background:#F7F9FC;border:1px solid #EDF1F5;'
       +'border-radius:9px;padding:10px 12px"><div style="font-size:9.5px;font-weight:700;'
       +'color:#6B7682;text-transform:uppercase;letter-spacing:.06em">'+t[0]+'</div>'
       +'<div class="dnum" style="font-size:19px;font-weight:700;color:'+t[3]+'">'+t[1]+'</div>'
       +'<div style="font-size:10px;color:#8A94A0">'+t[2]+'</div></div>';}).join('')
   +'</div>';

  /* the month day by day */
  h+='<div style="font-size:11px;font-weight:700;color:#6B7682;text-transform:uppercase;'
   +'letter-spacing:.06em;margin-bottom:7px">'+MN[m]+' day by day</div>'
   +dailyChart(y,m,D)
   +(anySplit?'<div style="font-size:10.5px;color:#8A94A0;margin-top:7px;line-height:1.6">'
     +'Some of this month’s tonnage was captured as a weekly total rather than per day. '
     +'Those kilograms are spread across the days the person worked, so the daily shape is '
     +'an estimate until the sheets are filled in day by day.</div>':'')
   +'</div>';
  return h;
}

/* one bar a day across the whole month, weekends shaded */
function dailyChart(y,m,D){
  var dim=new Date(y,m+1,0).getDate();
  var by={};D.forEach(function(d){by[d.date]=d;});
  var max=D.reduce(function(a,d){return Math.max(a,d.kg);},0)||1;
  var today=fdNow();
  var cells='';
  for(var i=1;i<=dim;i++){
    var ds=y+'-'+String(m+1).padStart(2,'0')+'-'+String(i).padStart(2,'0');
    var rec=by[ds],kg=rec?rec.kg:0;
    var dow=fdDow(ds);
    var hpct=Math.round(kg/max*100);
    var col=dow===0?'#C8CFD6':(dow===6?'#7FA8CC':'#2E74B5');
    cells+='<div title="'+fd(ds)+' — '+ton(kg)+' t'
     +(rec?' over '+Math.round(rec.hours)+' hrs, '+rec.heads+' people':'')+'" '
     +'style="flex:1 1 0;min-width:5px;display:flex;flex-direction:column;'
     +'justify-content:flex-end;align-items:stretch;height:92px;'
     +(ds===today?'outline:1px solid #1F4D78;outline-offset:1px;border-radius:3px;':'')+'">'
     +'<div style="background:'+(kg>0?col:'#EEF2F6')+';height:'+Math.max(hpct,kg>0?3:1)+'%;'
     +'border-radius:2px 2px 0 0"></div></div>';
  }
  var lbl='';
  for(var j=1;j<=dim;j++){
    lbl+='<div style="flex:1 1 0;min-width:5px;text-align:center;font-size:8px;color:#A8B2BC">'
     +((j===1||j%5===0||j===dim)?j:'')+'</div>';
  }
  return '<div style="border:1px solid var(--border);border-radius:9px;padding:11px 12px 8px;'
   +'background:#fff"><div style="display:flex;gap:2px;align-items:flex-end">'+cells+'</div>'
   +'<div style="display:flex;gap:2px;margin-top:3px">'+lbl+'</div>'
   +'<div style="display:flex;gap:13px;margin-top:8px;font-size:10px;color:#8A94A0">'
   +'<span><span style="display:inline-block;width:8px;height:8px;background:#2E74B5;'
   +'border-radius:2px;margin-right:4px"></span>weekday</span>'
   +'<span><span style="display:inline-block;width:8px;height:8px;background:#7FA8CC;'
   +'border-radius:2px;margin-right:4px"></span>Saturday</span>'
   +'<span style="margin-left:auto">peak '+ton(max)+' t</span></div></div>';
}

/* ── by trade, with each trade opening onto its people and their days ──── */
var tradeOpen={};
function prodTradeBand(y,m,bu){
  var T=tradeBreakdown(y,m,bu);
  var MN=['January','February','March','April','May','June','July','August',
          'September','October','November','December'];
  if(!T.length)return '';
  var tot=T.reduce(function(a,t){a.kg+=t.kg;a.hours+=t.hours;a.heads+=t.heads;return a;},
    {kg:0,hours:0,heads:0});

  var h='<div style="padding:15px">'
   +'<div style="display:flex;align-items:baseline;gap:9px;margin-bottom:9px;flex-wrap:wrap">'
   +'<span style="font-size:12px;font-weight:700;color:var(--navy)">By trade</span>'
   +'<span style="font-size:11px;color:#8A94A0">Click a trade to see who did what, '
   +'day by day</span></div>'
   +'<div style="overflow-x:auto;border:1px solid var(--border);border-radius:9px">'
   +'<table style="width:100%;border-collapse:collapse;font-size:12px">'
   +'<thead><tr style="background:#FAFBFC">'
   +['Trade','People','Hours','Tonnage','kg / hour','Share of the month']
     .map(function(t,i){return '<th style="padding:9px 11px;text-align:'+(i===0||i===5?'left':'right')
      +';font-size:10px;font-weight:700;color:#6B7682;text-transform:uppercase;'
      +'letter-spacing:.06em;border-bottom:2px solid var(--border);white-space:nowrap">'
      +t+'</th>';}).join('')
   +'</tr></thead><tbody>';

  T.forEach(function(t){
    var open=!!tradeOpen[t.trade];
    var share=tot.kg>0?t.kg/tot.kg:0;
    var td=function(v,st){return '<td class="dnum" style="padding:8px 11px;text-align:right;'
      +'border-bottom:1px solid #EEF1F5;white-space:nowrap;'+(st||'')+'">'+v+'</td>';};
    h+='<tr class="trRow" data-t="'+esc(t.trade)+'" style="cursor:pointer;background:'
     +(open?'#F2F7FC':'#fff')+'">'
     +'<td style="padding:8px 11px;border-bottom:1px solid #EEF1F5;font-weight:600;'
     +'color:var(--navy);white-space:nowrap">'
     +'<span style="display:inline-block;width:12px;color:#8A94A0">'+(open?'▾':'▸')+'</span> '
     +esc(t.trade)+'</td>'
     +td(t.heads)+td(Math.round(t.hours))
     +td(ton(t.kg)+' t','font-weight:700')
     +td(t.rate?t.rate.toFixed(1):'—')
     +'<td style="padding:8px 11px;border-bottom:1px solid #EEF1F5;min-width:150px">'
     +'<div style="display:flex;align-items:center;gap:8px">'
     +'<div style="flex:1;background:#EEF2F6;border-radius:5px;height:10px;min-width:50px">'
     +'<div style="background:#2E74B5;width:'+Math.round(share*100)+'%;height:100%;'
     +'border-radius:5px"></div></div>'
     +'<span class="dnum" style="font-size:11px;color:#6B7682;flex:0 0 34px;text-align:right">'
     +Math.round(share*100)+'%</span></div></td></tr>';

    if(open){
      h+='<tr><td colspan="6" style="padding:0;border-bottom:1px solid #EEF1F5;background:#F8FAFC">'
       +'<div style="padding:11px 11px 13px 34px">'
       +'<table style="width:100%;border-collapse:collapse;font-size:11.5px">'
       +'<thead><tr>'
       +['Name','Team','Days worked','Hours','Tonnage','kg / hour','Best day']
         .map(function(x,i){return '<th style="padding:5px 9px;text-align:'+(i<2?'left':'right')
          +';font-size:9.5px;font-weight:700;color:#8A94A0;text-transform:uppercase;'
          +'letter-spacing:.05em;border-bottom:1px solid #E3E9EF;white-space:nowrap">'
          +x+'</th>';}).join('')
       +'</tr></thead><tbody>'
       +t.people.map(function(e){
          var pd=function(v,st){return '<td class="dnum" style="padding:5px 9px;text-align:right;'
            +'border-bottom:1px solid #EDF1F5;white-space:nowrap;'+(st||'')+'">'+v+'</td>';};
          return '<tr><td style="padding:5px 9px;border-bottom:1px solid #EDF1F5;'
           +'font-weight:600">'+esc(e.emp)
           +(e.split?' <span title="Spread from a weekly figure" '
             +'style="color:#C8891A;font-size:10px">~</span>':'')+'</td>'
           +'<td style="padding:5px 9px;border-bottom:1px solid #EDF1F5;color:#718096">'
           +esc(e.team||'—')+'</td>'
           +pd(e.dayList.filter(function(d){return d.kg>0;}).length)
           +pd(Math.round(e.hours))
           +pd(ton(e.kg)+' t','font-weight:700;color:#2F7A4F')
           +pd(e.rate?e.rate.toFixed(1):'—')
           +pd(e.best&&e.best.kg>0?(fd(e.best.date)+' · '+ton(e.best.kg)+' t'):'—',
               'color:#718096')
           +'</tr>'
           /* the person's month, day by day */
           +'<tr><td colspan="7" style="padding:0 9px 7px 9px;border-bottom:1px solid #EDF1F5">'
           +'<div style="display:flex;gap:4px;flex-wrap:wrap">'
           +e.dayList.filter(function(d){return d.kg>0;}).map(function(d){
              return '<span style="font-size:10px;background:#fff;border:1px solid #DDE4EB;'
               +'border-radius:11px;padding:1px 8px;color:#4A5560;white-space:nowrap">'
               +fd(d.date).slice(0,6)+' <b class="dnum">'+ton(d.kg)+' t</b></span>';}).join('')
           +'</div></td></tr>';}).join('')
       +'</tbody></table></div></td></tr>';
    }
  });

  h+='</tbody><tfoot><tr style="background:var(--navy)">'
   +'<td style="padding:9px 11px;font-weight:700;color:#fff">ALL TRADES</td>'
   +[tot.heads,Math.round(tot.hours),ton(tot.kg)+' t',
     tot.hours>0?(tot.kg/tot.hours).toFixed(1):'—']
     .map(function(v){return '<td class="dnum" style="padding:9px 11px;text-align:right;'
      +'font-weight:700;color:#fff;white-space:nowrap">'+v+'</td>';}).join('')
   +'<td style="border-bottom:0"></td></tr></tfoot></table></div></div>';
  return h;
}
function prodTradeBind(){
  Array.prototype.forEach.call(document.querySelectorAll('.trRow'),function(r){
    r.addEventListener('click',function(){
      var k=r.getAttribute('data-t');
      tradeOpen[k]=!tradeOpen[k];
      rProdReport();});});
}

/* ══════════════════════════════════════════════════════════════════════════
   PRODUCTION BY PROCESS
   The route a mark takes through the shop. Johan captures the tonnage and
   the hours against each stage for the month; the platform works out the
   kilograms an hour, says where the shop is sitting right now, and puts
   Eben's own fettling record beside Johan's as a check.
   ══════════════════════════════════════════════════════════════════════════ */

/* The stages in the order the steel passes through them. `test` says when a
   mark has cleared that stage, read off the fields Eben already books, so the
   live position needs nothing new captured. */
var PROC_STAGES=[
  {k:'Bandsaw',     lbl:'Bandsaw',      c:'#237ca5',
   hint:'Sections cut to length',
   test:function(r){return +r.saw>0;}},
  {k:'Laser',       lbl:'Laser',        c:'#2E74B5',
   hint:'Plate nested and cut',
   test:function(r){return +r.laser>=3;}},
  {k:'Fabrication', lbl:'Fabrication',  c:'#5168a6',
   hint:'Fitted up',
   test:function(r){return +r.fab_stage>=1;}},
  {k:'Welding',     lbl:'Welding',      c:'#16816d',
   hint:'Welded out',
   test:function(r){return +r.fab_stage>=2;}},
  {k:'Fettling',    lbl:'Fettling',     c:'#93642e',
   hint:'Ground, dressed and signed off',
   test:function(r){return +r.fab_stage>=3;}},
  {k:'Sandblasting',lbl:'Sandblasting', c:'#795799',
   hint:'Blasted to profile',
   test:function(r){return !!r.blast;}},
  {k:'Corrosion',   lbl:'Corrosion protection', c:'#995774',
   hint:'Primer, final coat or galvanised',
   test:function(r){return r.paint==='Primer'||r.paint==='Final'||r.paint==='Galvanised';}}
];

var pproc=[];
var pprocFailed=false;
function loadProcess(){
  return dbGetAll('prod_process').then(function(r){
      pproc=r||[];pprocFailed=false;})
    .catch(function(e){
      /* An empty month and a month that could not be read look identical on
         screen, and the second one used to send every save in as a fresh row.
         Remember which it was and say so. */
      pproc=[];pprocFailed=true;
      console.warn('prod_process could not be read:',e&&e.message);
    });
}
/* one row per stage per day per business unit */
function procRec(d,bu,stage){
  var hit=null;
  pproc.forEach(function(x){
    if(String(x.pdate||'').slice(0,10)===d&&(x.bu||'Fabrication')===bu&&x.stage===stage)hit=x;});
  return hit;
}
/* every row captured inside one month, for one unit */
function procMonth(y,m,bu){
  return pproc.filter(function(x){
    var d=String(x.pdate||'').slice(0,10);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;
    if((x.bu||'Fabrication')!==bu)return false;
    return +d.slice(0,4)===+y&&(+d.slice(5,7)-1)===+m;});
}
/* the month added up, stage by stage */
function procMonthStages(y,m,bu){
  var R=procMonth(y,m,bu),by={};
  R.forEach(function(x){
    if(!by[x.stage])by[x.stage]={kg:0,hours:0,crew:0,days:0,notes:[]};
    var t=by[x.stage];
    t.kg+=num(x.kg);t.hours+=num(x.hours);
    t.crew=Math.max(t.crew,num(x.crew));
    t.days++;
    if(x.note)t.notes.push(fd(x.pdate)+': '+x.note);});
  return by;
}
/* what each unit put through, per day — for the dashboard */
function procDailyByBU(days){
  var last=fdNow(),from=fdAdd(last,-(days||13));
  var R=pproc.filter(function(x){
    var d=String(x.pdate||'').slice(0,10);return d>=from&&d<=last;});
  var bus={},dates={};
  R.forEach(function(x){
    var b=x.bu||'Fabrication',d=String(x.pdate).slice(0,10),kg=num(x.kg);
    if(!bus[b])bus[b]={bu:b,kg:0,hours:0,byDate:{}};
    bus[b].kg+=kg;bus[b].hours+=num(x.hours);
    bus[b].byDate[d]=(bus[b].byDate[d]||0)+kg;
    dates[d]=(dates[d]||0)+kg;});
  var D=[];for(var d=from;d<=last;d=fdAdd(d,1))D.push(d);
  return {dates:D,totals:D.map(function(d){return dates[d]||0;}),
    bus:Object.keys(bus).map(function(k){return bus[k];})
          .sort(function(a,b){return b.kg-a.kg;}),
    from:from,to:last,
    grand:D.reduce(function(a,d){return a+(dates[d]||0);},0)};
}

/* where the live jobs are sitting right now, stage by stage */
function procLive(){
  var open={};
  fjobs.forEach(function(j){if(!j.closed)open[j.id]=1;});
  var R=frows.filter(function(r){return open[r.fab_job_id];});
  var total=R.reduce(function(a,r){return a+(+r.kg||0);},0);
  return {total:total,rows:R.length,
    stages:PROC_STAGES.map(function(st){
      var thru=R.filter(st.test);
      var kg=thru.reduce(function(a,r){return a+(+r.kg||0);},0);
      return {k:st.k,lbl:st.lbl,c:st.c,hint:st.hint,
        kg:kg,marks:thru.length,left:total-kg,
        pct:total>0?kg/total:null};})};
}

var procDay=null;
function procDayOf(y,m){
  /* the day being captured, kept inside the month on show */
  var t=fdNow();
  var inMonth=function(d){return +d.slice(0,4)===+y&&(+d.slice(5,7)-1)===+m;};
  if(procDay&&inMonth(procDay))return procDay;
  if(inMonth(t))return t;
  return y+'-'+String(+m+1).padStart(2,'0')+'-'
    +String(new Date(y,+m+1,0).getDate()).padStart(2,'0');
}
function prodProcTab(y,m,bu){
  var MN=['January','February','March','April','May','June','July','August',
          'September','October','November','December'];
  var L=procLive();
  var day=procDayOf(y,m);
  var MS=procMonthStages(y,m,bu);
  var rows=PROC_STAGES.map(function(st){
    var rec=procRec(day,bu,st.k);
    var kg=rec?num(rec.kg):0, hrs=rec?num(rec.hours):0, crew=rec?num(rec.crew):0;
    var ms=MS[st.k]||{kg:0,hours:0,days:0};
    return {k:st.k,lbl:st.lbl,c:st.c,hint:st.hint,
      kg:kg,hours:hrs,crew:crew,note:(rec&&rec.note)||'',
      rate:hrs>0?kg/hrs:null, has:!!rec,
      mKg:ms.kg,mHours:ms.hours,mDays:ms.days,
      mRate:ms.hours>0?ms.kg/ms.hours:null};
  });
  var T=rows.reduce(function(a,r){
    a.kg+=r.kg;a.hours+=r.hours;a.crew+=r.crew;
    a.mKg+=r.mKg;a.mHours+=r.mHours;return a;},
    {kg:0,hours:0,crew:0,mKg:0,mHours:0});
  var captured=rows.filter(function(r){return r.kg>0||r.hours>0;}).length;
  var mCaptured=rows.filter(function(r){return r.mKg>0||r.mHours>0;}).length;

  /* Eben's own fettling figure for the same month, as the one cross-check
     the platform can make without anybody typing it twice */
  var eben=fabMonth(y,m).total;
  var fett=rows.filter(function(r){return r.k==='Fettling';})[0];
  var gap=(fett.mKg>0&&eben.kg>0)?fett.mKg-eben.kg:null;

  var pc=function(x){return x===null?'—':Math.round(x*100)+'%';};

  var h='<div style="padding:15px">'
   +'<div style="background:#EAF1F8;border-left:3px solid var(--navy);border-radius:0 8px 8px 0;'
   +'padding:11px 14px;margin-bottom:15px;font-size:11.5px;line-height:1.7;color:#2E5C8A">'
   +'The route a mark takes through the shop, for <b>'+esc(bu)+'</b>. Figures are booked a '
   +'day at a time and added up for the month. Pick the day below, capture the tonnage and '
   +'the hours against each stage, and the kilograms an hour fall out of them. '
   +'The <b>Where the shop is sitting</b> column is read straight off the assembly registers '
   +'on the Fabrication control tab — nothing to type for that one.</div>'

   /* the day being booked */
   +'<div style="display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin-bottom:14px;'
   +'padding:10px 12px;background:#F7F9FC;border:1px solid #EDF1F5;border-radius:9px">'
   +'<span style="font-size:10px;font-weight:700;color:#6B7682;text-transform:uppercase;'
   +'letter-spacing:.06em">Booking for</span>'
   +'<button class="btn btn-sm" id="pcPrev">&lsaquo;</button>'
   +'<input type="date" id="pcDay" value="'+day+'" style="font-size:12px;padding:5px 9px;'
   +'border:1px solid var(--border);border-radius:var(--r)">'
   +'<button class="btn btn-sm" id="pcNext">&rsaquo;</button>'
   +'<button class="btn btn-sm" id="pcToday">Today</button>'
   +'<span style="font-size:11.5px;color:'+(fdDow(day)===0?'#C0392B':'#718096')+'">'
   +fd(day)+' · '
   +['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][fdDow(day)]
   +(fdDow(day)===0?' — the shop does not normally run':'')+'</span>'
   +'<span style="margin-left:auto;font-size:11px;color:#8A94A0">'
   +MN[m]+' '+y+' so far: <b class="dnum" style="color:#1F4D78">'+ton(T.mKg)+' t</b>'
   +' over '+Math.round(T.mHours)+' hours</span>'
   +'</div>';

  /* the day, then the month */
  h+='<div style="display:flex;gap:9px;flex-wrap:wrap;margin-bottom:15px">'
   +[['This day',ton(T.kg)+' t',captured+' of 7 stages booked','#1F4D78'],
     ['Hours that day',Math.round(T.hours).toLocaleString('en-ZA'),
       T.hours>0?(T.kg/T.hours).toFixed(1)+' kg/hr':'nothing booked yet','#58595B'],
     [MN[m]+' total',ton(T.mKg)+' t',mCaptured+' of 7 stages used','#2E74B5'],
     ['Month kg/hour',T.mHours>0?(T.mKg/T.mHours).toFixed(1):'—',
       Math.round(T.mHours)+' hours in the month','#2E74B5'],
     ['On the floor now',ton(L.total)+' t',L.rows+' marks on live jobs','#2E74B5']]
     .map(function(t){return '<div style="flex:1 1 150px;background:#F7F9FC;border:1px solid #EDF1F5;'
       +'border-radius:9px;padding:11px 13px"><div style="font-size:9.5px;font-weight:700;'
       +'color:#6B7682;text-transform:uppercase;letter-spacing:.06em">'+t[0]+'</div>'
       +'<div class="dnum" style="font-size:20px;font-weight:700;color:'+t[3]+'">'+t[1]+'</div>'
       +'<div style="font-size:10px;color:#8A94A0">'+t[2]+'</div></div>';}).join('')
   +'</div>';

  /* the capture table */
  h+='<div style="overflow-x:auto;border:1px solid var(--border);border-radius:9px">'
   +'<table style="width:100%;border-collapse:collapse;font-size:12px">'
   +'<thead><tr style="background:#FAFBFC">'
   +[['Process',''],['Tonnage','this day'],['Hours','this day'],['Crew','this day'],
     ['kg / hour','this day'],[MN[m],'month to date'],['kg / hour','for the month'],
     ['Where the shop is sitting',''],['','']]
     .map(function(t,i){return '<th style="padding:9px 11px;text-align:'+(i===0||i===7?'left':'right')
      +';font-size:10px;font-weight:700;color:'+(i>=5&&i<=6?'#2E74B5':'#6B7682')
      +';text-transform:uppercase;letter-spacing:.06em;'
      +'border-bottom:2px solid var(--border);white-space:nowrap'
      +(i===5?';border-left:1px solid var(--border)':'')+'">'+t[0]
      +(t[1]?'<div style="font-size:8.5px;font-weight:600;color:#A8B2BC;text-transform:none;'
        +'letter-spacing:0">'+t[1]+'</div>':'')+'</th>';}).join('')
   +'</tr></thead><tbody>'
   +rows.map(function(r,i){
      var lv=L.stages[i];
      var td=function(v,st){return '<td class="dnum" style="padding:8px 11px;text-align:right;'
        +'border-bottom:1px solid #EEF1F5;white-space:nowrap;'+(st||'')+'">'+v+'</td>';};
      return '<tr>'
       +'<td style="padding:8px 11px;border-bottom:1px solid #EEF1F5">'
       +'<span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:'+r.c
       +';margin-right:7px;vertical-align:middle"></span>'
       +'<b>'+esc(r.lbl)+'</b>'
       +'<div style="font-size:10px;color:#8A94A0;margin-left:15px">'+esc(r.hint)+'</div></td>'
       +td(r.kg?ton(r.kg)+' t':'—',r.kg?'font-weight:700':'color:#B8C0C8')
       +td(r.hours?Math.round(r.hours):'—',r.hours?'':'color:#B8C0C8')
       +td(r.crew||'—',r.crew?'':'color:#B8C0C8')
       +td(r.rate===null?'—':r.rate.toFixed(1),
           r.rate===null?'color:#B8C0C8':'font-weight:700;color:'+r.c)
       +td(r.mKg?ton(r.mKg)+' t':'—',
           'border-left:1px solid var(--border);'
           +(r.mKg?'font-weight:700;color:#2E74B5':'color:#B8C0C8'))
       +td(r.mRate===null?'—':r.mRate.toFixed(1),
           r.mRate===null?'color:#B8C0C8':'color:#2E74B5')
       +'<td style="padding:8px 11px;border-bottom:1px solid #EEF1F5;min-width:190px">'
       +'<div style="display:flex;align-items:center;gap:8px">'
       +'<div style="flex:1;background:#EEF2F6;border-radius:5px;height:11px;min-width:60px">'
       +'<div style="background:'+r.c+';width:'+Math.round((lv.pct||0)*100)+'%;height:100%;'
       +'border-radius:5px"></div></div>'
       +'<span class="dnum" style="font-size:11px;font-weight:700;color:'+r.c+';flex:0 0 40px;'
       +'text-align:right">'+pc(lv.pct)+'</span></div>'
       +'<div style="font-size:10px;color:#8A94A0;margin-top:2px">'+ton(lv.kg)+' t through · '
       +ton(lv.left)+' t to come</div></td>'
       +'<td style="padding:8px 11px;text-align:right;border-bottom:1px solid #EEF1F5">'
       +(canCaptureProd()
         ?'<button class="btn btn-sm procE" data-k="'+esc(r.k)+'">Capture</button>'
         :'')+'</td>'
       +'</tr>'
       +(r.note?'<tr><td colspan="9" style="padding:0 11px 8px 34px;border-bottom:1px solid #EEF1F5;'
         +'font-size:11px;color:#718096;font-style:italic">'+esc(r.note)+'</td></tr>':'');}).join('')
   +'</tbody><tfoot><tr style="background:var(--navy)">'
   +'<td style="padding:9px 11px;font-weight:700;color:#fff">ALL PROCESSES</td>'
   +[T.kg?ton(T.kg)+' t':'—',T.hours?Math.round(T.hours):'—',T.crew||'—',
     T.hours>0?(T.kg/T.hours).toFixed(1):'—',
     T.mKg?ton(T.mKg)+' t':'—',
     T.mHours>0?(T.mKg/T.mHours).toFixed(1):'—']
     .map(function(v,i){return '<td class="dnum" style="padding:9px 11px;text-align:right;'
      +'font-weight:700;color:#fff;white-space:nowrap'
      +(i===4?';border-left:1px solid rgba(255,255,255,.25)':'')+'">'+v+'</td>';}).join('')
   +'<td colspan="2" style="padding:9px 11px;color:rgba(255,255,255,.7);font-size:11px">'
   +ton(L.total)+' t on live jobs</td></tr></tfoot></table></div>';

  /* the one check the platform can make by itself */
  h+='<div style="margin-top:13px;padding:11px 13px;border-radius:0 8px 8px 0;border-left:3px solid '
   +(gap===null?'#8A94A0':(Math.abs(gap)<=Math.max(eben.kg*0.02,50)?'#2F7A4F':'#C8891A'))
   +';background:'+(gap===null?'#F7F9FC':(Math.abs(gap)<=Math.max(eben.kg*0.02,50)?'#F0F7F2':'#FDF8EE'))
   +';font-size:11.5px;line-height:1.7;color:#4A5560">'
   +(eben.kg<=0
     ?'Eben has not booked any marks as fettled in '+MN[m]+', so there is nothing to check the '
      +'fettling figure against yet.'
     :(fett.mKg<=0
       ?'Eben’s register has <b>'+ton(eben.kg)+' t</b> fettled in '+MN[m]
        +'. Book the fettling tonnage on the days it was done and the two will be compared.'
       :(Math.abs(gap)<=Math.max(eben.kg*0.02,50)
         ?MN[m]+' fettling agrees with Eben’s register: <b>'+ton(fett.mKg)+' t</b> against '
          +'<b>'+ton(eben.kg)+' t</b> booked on the assembly marks.'
         :MN[m]+' fettling is <b>'+ton(Math.abs(gap))+' t '+(gap>0?'above':'below')+'</b> '
          +'Eben’s register — '+ton(fett.mKg)+' t here against '+ton(eben.kg)+' t '
          +'booked on the assembly marks. Worth agreeing which is right before the month '
          +'closes.')))
   +'</div>';

  /* the bottleneck, in words */
  var tight=L.stages.filter(function(x){return x.pct!==null;})
    .sort(function(a,b){return a.pct-b.pct;})[0];
  if(tight&&L.total>0)h+='<div style="margin-top:10px;font-size:11.5px;color:#718096;'
   +'line-height:1.7">Of the '+ton(L.total)+' t on live jobs, <b>'+esc(tight.lbl)+'</b> has the '
   +'least through it at '+pc(tight.pct)+' — '+ton(tight.left)+' t still to pass that stage. '
   +'That is where the queue is.</div>';

  return h+'</div>';
}

function prodProcBind(y,m,bu){
  var day=procDayOf(y,m);
  var go2=function(d){procDay=d;rProdReport();};
  var g=function(id,fn,ev){var e=document.getElementById(id);if(e)e.addEventListener(ev||'click',fn);};
  g('pcPrev',function(){go2(fdAdd(day,-1));});
  g('pcNext',function(){go2(fdAdd(day,1));});
  g('pcToday',function(){go2(fdNow());});
  g('pcDay',function(){var v=(document.getElementById('pcDay')||{}).value;if(v)go2(v);},'change');
  Array.prototype.forEach.call(document.querySelectorAll('.procE'),function(b){
    b.addEventListener('click',function(){oProcCapture(day,bu,b.getAttribute('data-k'));});});
}

function oProcCapture(day,bu,key){
  var st=null;PROC_STAGES.forEach(function(x){if(x.k===key)st=x;});
  if(!st)return;
  if(!canCaptureProd()){toast('You do not have rights to book production figures','e');return;}
  var rec=procRec(day,bu,key);
  openM('<div class="mtitle">'+esc(st.lbl)+' — '+fd(day)+'</div>'
   +'<div style="font-size:11.5px;color:#718096;margin:-6px 0 13px;line-height:1.6">'
   +esc(st.hint)+' in <b>'+esc(bu)+'</b>, on '
   +['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][fdDow(day)]
   +'. The kilograms an hour are worked out from what you put in here.</div>'
   +'<div class="f2"><div class="mfr"><label>Tonnage through (kg)</label>'
   +'<input type="text" inputmode="decimal" id="pcKg" value="'+(rec?+rec.kg||0:'')+'" placeholder="0"></div>'
   +'<div class="mfr"><label>Hours booked</label>'
   +'<input type="text" inputmode="decimal" id="pcHr" value="'+(rec?+rec.hours||0:'')+'" placeholder="0"></div></div>'
   +'<div class="f2"><div class="mfr"><label>Crew on the stage</label>'
   +'<input type="text" inputmode="decimal" id="pcCr" value="'+(rec?+rec.crew||0:'')+'" placeholder="0"></div>'
   +'<div class="mfr"><label>Kilograms an hour</label>'
   +'<input id="pcRate" disabled style="background:#F4F6F9;font-weight:700"></div></div>'
   +'<div class="mfr"><label>Note</label>'
   +'<textarea id="pcNote" rows="3" placeholder="Standing time, a machine down, '
   +'a job that skewed the day...">'+esc((rec&&rec.note)||'')+'</textarea></div>'
   +'<div class="mfoot"><button class="btn" id="pcCan">Cancel</button>'
   +'<button class="btn btn-p" id="pcGo">Save</button></div>');
  var calc=function(){
    var kg=gvn('pcKg'),hr=gvn('pcHr');
    var e=document.getElementById('pcRate');
    if(e)e.value=hr>0?(kg/hr).toFixed(1)+' kg/hr':'—';};
  ['pcKg','pcHr'].forEach(function(id){
    var e=document.getElementById(id);if(e)e.addEventListener('input',calc);});
  calc();
  document.getElementById('pcCan').addEventListener('click',closeM);
  document.getElementById('pcGo').addEventListener('click',function(){
    var body={pdate:day,year:+day.slice(0,4),month:+day.slice(5,7)-1,bu:bu,stage:key,
      kg:gvn('pcKg'),hours:gvn('pcHr'),crew:gvn('pcCr'),note:gv('pcNote'),
      updated_by:(cUser&&cUser.name)||'',updated_at:new Date().toISOString()};
    /* The day, the unit and the stage are the key. Whether a row is already
       there is the database's business, not something to infer from a copy
       that may be out of date. */
    var pr=dbUpsert('prod_process',body,'pdate,bu,stage');
    pr.then(function(){
        logAudit('production booked','reports',st.lbl+' '+day,
          ton(body.kg)+' t over '+Math.round(body.hours)+' hrs in '+bu);
        return loadProcess();})
      .then(function(){closeM();rProdReport();
        toast(st.lbl+' · '+fd(day)+' saved','s');})
      .catch(function(e){toast(e.message,'e');});});
}

var prodTab='own';

/* ── Eben's calculations, as Johan sees them ──────────────────────────────
   Read only: the marks, the tonnage and the hours come from the fabrication
   tab, and the only thing Johan writes here is his comment. */
function prodFabTab(y,m,bu){
  var M=fabMonth(y,m);
  var tot=M.total;
  var note=pset('fab_note_'+y+'-'+String(+m+1).padStart(2,'0'),'');
  var adj=+pset('fab_adj_'+y+'-'+String(+m+1).padStart(2,'0'),'0')||0;
  var monthNames=['January','February','March','April','May','June','July','August',
                  'September','October','November','December'];
  var pc=function(x){return x===null?'\u2014':Math.round(x*100)+'%';};
  var effCol=function(e){return e===null?'#8A94A0':e>=1?'#2F7A4F':e>=0.85?'#C8891A':'#C0392B';};

  var h='<div style="padding:15px">'
   +'<div style="background:#EAF1F8;border-left:3px solid var(--navy);border-radius:0 8px 8px 0;'
   +'padding:11px 14px;margin-bottom:15px;font-size:11.5px;line-height:1.7;color:#2E5C8A">'
   +'These figures come straight off the <b>Fabrication control</b> tab under Planner, where Eben '
   +'books each assembly mark as it is fettled. Nothing here can be changed from this page \u2014 '
   +'tonnage and hours belong to the shop floor. What you can add is your comment and, if your own '
   +'count differs, the adjustment you would apply.</div>';

  /* the month in five numbers */
  var tiles=[
    ['Fettled',ton(tot.kg)+' t',tot.marks+' marks','#1F4D78'],
    ['Hours booked',Math.round(tot.hours).toLocaleString('en-ZA'),'by the teams','#58595B'],
    ['Hours allowed',Math.round(tot.allowed).toLocaleString('en-ZA'),'at the standard','#2E74B5'],
    ['Against the standard',pc(tot.eff),
      tot.eff===null?'nothing booked':(tot.eff>=1?'inside the hours':'over the hours'),effCol(tot.eff)],
    ['Of calendar capacity',pc(tot.ofCapacity),ton(tot.capacity)+' t possible','#2E74B5']];
  h+='<div style="display:flex;gap:9px;flex-wrap:wrap;margin-bottom:15px">'
   +tiles.map(function(t){return '<div style="flex:1 1 150px;background:#F7F9FC;'
     +'border:1px solid #EDF1F5;border-radius:9px;padding:11px 13px">'
     +'<div style="font-size:9.5px;font-weight:700;color:#6B7682;text-transform:uppercase;'
     +'letter-spacing:.06em">'+t[0]+'</div>'
     +'<div class="dnum" style="font-size:20px;font-weight:700;color:'+t[3]+'">'+t[1]+'</div>'
     +'<div style="font-size:10px;color:#8A94A0">'+t[2]+'</div></div>';}).join('')
   +'</div>';

  /* per team */
  var live=M.teams.filter(function(t){return t.marks>0;});
  h+='<div style="font-size:12px;font-weight:700;color:var(--navy);margin-bottom:9px">'
   +'Tonnage fettled by team</div>';
  h+=live.length
    ?fabBars(live.map(function(t){return {k:t.name,v:t.kg,t:ton(t.kg)+' t',
        c:t.night?'#5168a6':'#2E74B5'};}),{labelW:116})
    :'<div class="empty" style="padding:22px">No marks were fettled in '+monthNames[m]+'.</div>';

  if(live.length){
    h+='<div style="overflow-x:auto;margin-top:15px;border:1px solid var(--border);border-radius:9px">'
     +'<table style="width:100%;border-collapse:collapse;font-size:12px">'
     +'<thead><tr style="background:#FAFBFC">'
     +['Team','Marks','Tonnage','Hours booked','Hours allowed','Against standard','kg / hour']
       .map(function(t,i){return '<th style="padding:9px 12px;text-align:'+(i?'right':'left')
        +';font-size:10px;font-weight:700;color:#6B7682;text-transform:uppercase;letter-spacing:.06em;'
        +'border-bottom:2px solid var(--border)">'+t+'</th>';}).join('')
     +'</tr></thead><tbody>'
     +live.map(function(t){
       var e=t.hours>0?t.allowed/t.hours:null;
       var std=fabValidTeam(t.idx)?fabKgPerHour(t.idx):0;
       var act=t.hours>0?t.kg/t.hours:0;
       return '<tr><td style="padding:8px 12px;border-bottom:1px solid #EEF1F5;font-weight:600">'
        +esc(t.name)+(t.night?' <span style="font-size:9.5px;color:#8A94A0">night</span>':'')+'</td>'
        +'<td class="dnum" style="padding:8px 12px;text-align:right;border-bottom:1px solid #EEF1F5">'+t.marks+'</td>'
        +'<td class="dnum" style="padding:8px 12px;text-align:right;border-bottom:1px solid #EEF1F5;font-weight:700">'+ton(t.kg)+' t</td>'
        +'<td class="dnum" style="padding:8px 12px;text-align:right;border-bottom:1px solid #EEF1F5">'+Math.round(t.hours)+'</td>'
        +'<td class="dnum" style="padding:8px 12px;text-align:right;border-bottom:1px solid #EEF1F5;color:#2E74B5">'+Math.round(t.allowed)+'</td>'
        +'<td class="dnum" style="padding:8px 12px;text-align:right;border-bottom:1px solid #EEF1F5;'
        +'font-weight:700;color:'+effCol(e)+'">'+pc(e)+'</td>'
        +'<td class="dnum" style="padding:8px 12px;text-align:right;border-bottom:1px solid #EEF1F5">'
        +(act?act.toFixed(1):'\u2014')+'<span style="color:#8A94A0;font-size:10px"> / '
        +(std?std.toFixed(1):'\u2014')+'</span></td></tr>';}).join('')
     +'</tbody></table>'
     +'<div style="padding:9px 13px;background:#FCFCFD;border-top:1px solid var(--border);'
     +'font-size:11px;color:#718096;line-height:1.6"><b>Hours allowed</b> is each mark\u2019s weight '
     +'at its team\u2019s standard. <b>Against standard</b> over 100% means the work came out in fewer '
     +'hours than the standard allows. The second figure under kg/hour is the team\u2019s standard.</div>'
     +'</div>';
  }

  /* the jobs behind the tonnage */
  var byJob={};
  M.rows.forEach(function(r){
    if(!byJob[r.job_ref])byJob[r.job_ref]={ref:r.job_ref,kg:0,hours:0,marks:0};
    byJob[r.job_ref].kg+=(+r.kg||0);byJob[r.job_ref].hours+=(+r.hours||0);
    byJob[r.job_ref].marks++;});
  var J=Object.keys(byJob).map(function(k){return byJob[k];})
        .sort(function(a,b){return b.kg-a.kg;});
  if(J.length){
    h+='<div style="font-size:12px;font-weight:700;color:var(--navy);margin:17px 0 9px">'
     +'Which jobs the tonnage came off</div>'
     +fabBars(J.slice(0,12).map(function(j){
        var F=fabFeas(j.ref);
        return {k:j.ref,v:j.kg,t:ton(j.kg)+' t',
                c:F?FAB_FEAS_COL[F.level]:'#2E74B5'};}),{labelW:96});
    if(J.length>12)h+='<div style="font-size:11px;color:#8A94A0;margin-top:7px">'
     +'and '+(J.length-12)+' more. The colour is the job\u2019s labour verdict against what it was sold for.</div>';
  }

  /* Johan's own part */
  h+='<div style="margin-top:19px;border:1px solid var(--border);border-radius:9px;overflow:hidden">'
   +'<div style="background:var(--navy);color:#fff;padding:9px 13px;font-size:12px;font-weight:600">'
   +'Johan\u2019s review \u2014 '+monthNames[m]+' '+y+'</div>'
   +'<div style="padding:13px">'
   +'<div class="mfr"><label>Comment on these figures</label>'
   +'<textarea id="prodNote" rows="4" placeholder="What the numbers do not show \u2014 standing time, '
   +'rework, a job that skewed the month...">'+esc(note)+'</textarea></div>'
   +'<div class="f2"><div class="mfr"><label>Adjustment to the tonnage (kg)</label>'
   +'<input type="text" inputmode="decimal" id="prodAdj" value="'+adj+'" placeholder="0"></div>'
   +'<div class="mfr"><label>Adjusted tonnage</label>'
   +'<input value="'+ton(tot.kg+adj)+' t" disabled style="background:#F4F6F9;font-weight:700"></div></div>'
   +'<div style="font-size:11px;color:#718096;line-height:1.6;margin-bottom:11px">'
   +'The adjustment does not touch Eben\u2019s record \u2014 it is carried alongside it, so the two '
   +'counts and the difference between them are both on the page.</div>'
   +'<button class="btn btn-p btn-sm" id="prodNoteSave">Save my review</button>'
   +'</div></div>';

  return h+'</div>';
}
function prodFabBind(y,m){
  var k='-'+y+'-'+String(+m+1).padStart(2,'0');
  var b=document.getElementById('prodNoteSave');
  if(!b)return;
  b.addEventListener('click',function(){
    var set=function(key,v){
      var has=psettings.some(function(x){return x.k===key;});
      return has?dbPatch('platform_settings','k=eq.'+key,{v:String(v)})
                :dbPost('platform_settings',{k:key,v:String(v)});};
    Promise.all([set('fab_note'+k,gv('prodNote')),
                 set('fab_adj'+k,gvn('prodAdj'))])
    .then(function(){logAudit('production review saved','reports',
            'Fabrication '+y+'-'+String(+m+1).padStart(2,'0'),gv('prodNote').slice(0,120));
          return loadEU();})
    .then(function(){rProdReport();toast('Your review is saved','s');})
    .catch(function(e){toast(e.message,'e');});});
}

// ── BU PERFORMANCE REPORT ────────────────────────────────────────────────────
var buPerfMonth=null,buPerfYear=null;

function rBUPerf(){
  var now=new Date();
  if(buPerfMonth===null)buPerfMonth=now.getMonth();
  if(buPerfYear===null)buPerfYear=now.getFullYear();
  var y=buPerfYear,m=buPerfMonth;
  var monthNames=['January','February','March','April','May','June','July','August',
                  'September','October','November','December'];

  /* what each unit has on the books, this month and still live */
  var FAB=fabMonthBU(y,m),fabBy={};
  FAB.forEach(function(x){fabBy[x.bu]=x;});

  var rows=BUS.map(function(bu){
    var live=orders.filter(wipIsLive).filter(function(o){return o.bu===bu;});
    var wonM=orders.filter(function(o){
      var d=pDate(o.received);
      return o.bu===bu&&d&&d.getFullYear()===y&&d.getMonth()===m;});
    var quoted=leads.filter(function(l){
      var d=pDate(l.received);
      return l.bu===bu&&d&&d.getFullYear()===y&&d.getMonth()===m;});
    var invM=invs.filter(function(i){
      var d=pDate(i.invoiced_date);
      return i.bu===bu&&d&&d.getFullYear()===y&&d.getMonth()===m;});
    var sum=function(L,k){return L.reduce(function(a,x){return a+(+x[k]||0);},0);};
    var F=fabBy[bu]||null;
    var over=live.filter(function(o){
      return o.planned_date&&String(o.planned_date).slice(0,10)<fdNow();}).length;
    return {bu:bu,
      live:live.length, liveVal:sum(live,'order_val'),
      won:wonM.length, wonVal:sum(wonM,'order_val'),
      quoted:quoted.length, quotedVal:sum(quoted,'quote_val'),
      conv:quoted.length?wonM.length/quoted.length:null,
      invoiced:sum(invM,'order_val'), invCount:invM.length,
      over:over,
      kg:F?F.kg:0, hours:F?F.hours:0, allowed:F?F.allowed:0,
      eff:F?F.eff:null, labour:F?F.costBooked:0,
      rate:BU_RATES[bu]||0};
  });
  var live=rows.filter(function(r){
    return r.live||r.won||r.quoted||r.invoiced||r.kg;});
  var T=live.reduce(function(a,r){
    ['live','liveVal','won','wonVal','quoted','quotedVal','invoiced','over','kg','hours','allowed','labour']
      .forEach(function(k){a[k]=(a[k]||0)+(r[k]||0);});
    return a;},{});
  T.conv=T.quoted?T.won/T.quoted:null;
  T.eff=T.hours>0?T.allowed/T.hours:null;

  var pc=function(x){return x===null?'\u2014':Math.round(x*100)+'%';};
  var effCol=function(e){return e===null?'#8A94A0':e>=1?'#2F7A4F':e>=0.85?'#C8891A':'#C0392B';};
  var sel=function(id,opts,v){
    return '<select id="'+id+'" style="font-size:12px;padding:5px 9px;'
     +'border:1px solid rgba(255,255,255,.2);border-radius:var(--r);'
     +'background:rgba(255,255,255,.1);color:#fff">'
     +opts.map(function(o){return '<option value="'+o[0]+'"'
       +(String(o[0])===String(v)?' selected':'')+'>'+o[1]+'</option>';}).join('')+'</select>';};

  var content='<div class="card" style="margin-top:14px">'
   +'<div class="card-hd" style="background:var(--navy)">'
   +'<h3 style="color:#fff">\uD83D\uDCCA BU Performance Report \u2014 '+monthNames[m]+' '+y+'</h3>'
   +'<div class="card-hd-r">'
   +sel('bpM',monthNames.map(function(x,i){return [i,x];}),m)
   +sel('bpY',[2025,2026,2027].map(function(x){return [x,x];}),y)
   +'<button class="btn btn-sm" id="bpPrint" style="background:var(--gold);color:var(--navy);'
   +'border-color:var(--gold);font-weight:600">\uD83D\uDCC4 Print</button>'
   +'</div></div>';

  if(!live.length){
    content+='<div class="empty">Nothing on the books for any business unit in '
     +monthNames[m]+' '+y+'.</div></div>';
    var rc0=document.getElementById('reportContent');
    if(rc0){rc0.innerHTML=content;buPerfBind();}
    return;
  }

  /* the month in five numbers */
  content+='<div style="display:flex;gap:9px;flex-wrap:wrap;padding:14px;background:#f8fafc;'
   +'border-bottom:1px solid var(--border)">'
   +[['Invoiced',R(T.invoiced),'this month','#2F7A4F'],
     ['Won',R(T.wonVal),T.won+' order'+(T.won===1?'':'s'),'#1F4D78'],
     ['Quoted',R(T.quotedVal),T.quoted+' quote'+(T.quoted===1?'':'s'),'#2E74B5'],
     ['Conversion',pc(T.conv),'orders out of quotes','#2E74B5'],
     ['Still live',R(T.liveVal),T.live+' job'+(T.live===1?'':'s')
       +(T.over?' \u00b7 '+T.over+' past date':''),T.over?'#C0392B':'#58595B']]
     .map(function(t){return '<div style="flex:1 1 148px;background:#fff;border:1px solid var(--border);'
       +'border-radius:8px;padding:11px 13px;text-align:center">'
       +'<div style="font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;'
       +'margin-bottom:4px">'+t[0]+'</div>'
       +'<div class="dnum" style="font-size:19px;font-weight:700;color:'+t[3]+'">'+t[1]+'</div>'
       +'<div style="font-size:10px;color:#718096">'+t[2]+'</div></div>';}).join('')
   +'</div>';

  /* invoiced per unit, as a chart */
  var chart=live.filter(function(r){return r.invoiced>0;})
    .sort(function(a,b){return b.invoiced-a.invoiced;});
  if(chart.length)content+='<div style="padding:15px 15px 4px">'
   +'<div style="font-size:12px;font-weight:700;color:var(--navy);margin-bottom:10px">'
   +'Invoiced by business unit</div>'
   +fabBars(chart.map(function(r){return {k:r.bu,v:r.invoiced,t:R(r.invoiced),
      c:'#2E74B5'};}),{labelW:128,valW:92})
   +'</div>';

  /* the table */
  content+='<div style="overflow-x:auto;margin-top:12px"><table style="width:100%;'
   +'border-collapse:collapse;font-size:12px">'
   +'<thead><tr style="background:#fafbfc">'
   +['Business unit','Quoted','Won','Conv.','Invoiced','Live WIP','Past date',
     'Tonnage','Hrs booked','Hrs allowed','Against std']
     .map(function(t,i){return '<th style="padding:10px 10px;text-align:'+(i?'right':'left')
      +';font-size:10.5px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em;'
      +'border-bottom:2px solid var(--border);white-space:nowrap">'+t+'</th>';}).join('')
   +'</tr></thead><tbody>'
   +live.sort(function(a,b){return b.invoiced-a.invoiced||b.liveVal-a.liveVal;})
     .map(function(r){
      var td=function(v,st){return '<td class="dnum" style="padding:8px 10px;text-align:right;'
        +'border-bottom:1px solid #e2e8f0;white-space:nowrap;'+(st||'')+'">'+v+'</td>';};
      return '<tr><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-weight:600">'
       +esc(r.bu)+'</td>'
       +td(r.quoted?R(r.quotedVal):'\u2014','color:#718096')
       +td(r.won?R(r.wonVal):'\u2014')
       +td(pc(r.conv),'font-weight:700;color:'+(r.conv===null?'#8A94A0':r.conv>=0.5?'#2F7A4F':'#C8891A'))
       +td(r.invoiced?R(r.invoiced):'\u2014','font-weight:700;color:#2F7A4F')
       +td(r.live?R(r.liveVal)+' <span style="color:#8A94A0;font-size:10px">('+r.live+')</span>':'\u2014')
       +td(r.over||'\u2014',r.over?'color:#C0392B;font-weight:700':'color:#8A94A0')
       +td(r.kg?ton(r.kg)+' t':'\u2014')
       +td(r.hours?Math.round(r.hours):'\u2014')
       +td(r.allowed?Math.round(r.allowed):'\u2014','color:#2E74B5')
       +td(pc(r.eff),'font-weight:700;color:'+effCol(r.eff))
       +'</tr>';}).join('')
   +'</tbody><tfoot><tr style="background:var(--navy)">'
   +'<td style="padding:10px 12px;font-weight:700;color:#fff">ALL UNITS</td>'
   +[r0(T.quotedVal),r0(T.wonVal),pc(T.conv),r0(T.invoiced),r0(T.liveVal),
     T.over||'\u2014',T.kg?ton(T.kg)+' t':'\u2014',
     T.hours?Math.round(T.hours):'\u2014',T.allowed?Math.round(T.allowed):'\u2014',pc(T.eff)]
     .map(function(v){return '<td class="dnum" style="padding:10px 10px;text-align:right;'
      +'font-weight:700;color:#fff;white-space:nowrap">'+v+'</td>';}).join('')
   +'</tr></tfoot></table></div>'
   +'<div style="padding:10px 14px;background:#fcfcfd;border-top:1px solid var(--border);'
   +'font-size:11px;color:#718096;line-height:1.65">'
   +'<b>Quoted</b> and <b>Won</b> count what was dated into this month; <b>Conv.</b> is orders out of '
   +'quotes for the same month, so a quote won later shows in the month it was won. <b>Live WIP</b> is '
   +'everything still open, whenever it came in. The last four columns come from the '
   +'<b>Fabrication control</b> tab and only fill for units whose work passes through the shop.</div>'
   +'</div>';

  var rc=document.getElementById('reportContent');
  if(rc){rc.innerHTML=content;buPerfBind();}
}
function r0(v){return v?R(v):'\u2014';}
function buPerfBind(){
  var m=document.getElementById('bpM'),y=document.getElementById('bpY'),
      p=document.getElementById('bpPrint');
  if(m)m.addEventListener('change',function(){buPerfMonth=num(m.value);rBUPerf();});
  if(y)y.addEventListener('change',function(){buPerfYear=num(y.value);rBUPerf();});
  if(p)p.addEventListener('click',buPerfPrint);
}
function buPerfPrint(){
  var el=document.getElementById('reportContent');
  if(!el)return;
  var monthNames=['January','February','March','April','May','June','July','August',
                  'September','October','November','December'];
  var w=window.open('','_blank');
  if(!w){toast('Allow pop-ups to print the report','e');return;}
  w.document.write('<!doctype html><html><head><meta charset="utf-8">'
   +'<title>MM BU Performance '+monthNames[buPerfMonth]+' '+buPerfYear+'</title>'
   +'<style>body{font-family:Segoe UI,Arial,sans-serif;color:#58595B;margin:16px;font-size:11px}'
   +'table{width:100%;border-collapse:collapse;font-size:10px}'
   +'th{text-align:right;color:#2E74B5;font-size:9px;text-transform:uppercase}'
   +'th:first-child,td:first-child{text-align:left}'
   +'td{padding:3px 5px;border-bottom:1px solid #eef1f5;text-align:right}'
   +'tfoot td{background:#1F4D78;color:#fff;font-weight:700}'
   +'button,select{display:none!important}@page{size:A4 landscape;margin:11mm}</style></head><body>'
   +'<div style="border-bottom:3px solid #1F4D78;padding-bottom:7px;margin-bottom:12px">'
   +'<b style="color:#1F4D78;font-size:16px">MMSS \u2014 BU Performance Report</b><br>'
   +'<span style="font-size:11px">'+monthNames[buPerfMonth]+' '+buPerfYear+' \u00b7 printed '+fd(fdNow())+'</span></div>'
   +el.innerHTML
   +'<div style="margin-top:14px;font-size:9px;color:#8A94A0">'
   +'Mine Minerals Supplies &amp; Services (Pty) Ltd \u00b7 Built for the Mine</div></body></html>');
  w.document.close();
  setTimeout(function(){try{w.print();}catch(e){}},400);
}

// ── BREAK-EVEN ANALYSIS ──────────────────────────────────────────────────────
var BEP_BUS=['Total Company','Fabrication','Construction','Pumps','Motors','TMM','Mining Supplies','Wear Protection','Laser Cutting','Consumables','PPE','Stock','Corporate'];
var bepBU='Total Company',bepMonth=null,bepYear=null;

function bepRec(y,m,bu){
  for(var i=0;i<bepd.length;i++){
    if(+bepd[i].year===y&&+bepd[i].month===m&&bepd[i].bu===bu)return bepd[i];
  }
  return null;
}

// Revenue pulled from Finance for a BU in a given month
function bepFinanceRev(y,m,bu){
  var t=0;
  invs.forEach(function(i){
    if(!i.invoiced_date)return;
    var d=pDate(i.invoiced_date);
    if(!d||d.getFullYear()!==y||d.getMonth()!==m)return;
    if(bu!=='Total Company'&&i.bu!==bu)return;
    t+=(+i.order_val||0);
  });
  return Math.round(t);
}

// Aggregate figures for the selected BU — Total Company sums the parts
function bepFigures(y,m,bu){
  if(bu==='Total Company'){
    var rev=0,vc=0,fc=0,found=false;
    bepd.forEach(function(r){
      if(+r.year!==y||+r.month!==m)return;
      if(r.bu==='TOTAL')return;
      found=true;
      rev+=(+r.revenue||0);vc+=(+r.variable_cost||0);fc+=(+r.fixed_cost||0);
    });
    var ovr=bepRec(y,m,'Total Company');
    var ovrV=ovr&&+ovr.rev_override>=0?+ovr.rev_override:-1;
    return {rev:rev,vc:vc,fc:fc,found:found,ovr:ovrV,rec:ovr};
  }
  var r=bepRec(y,m,bu);
  if(!r)return {rev:0,vc:0,fc:0,found:false,ovr:-1,rec:null};
  return {rev:+r.revenue||0,vc:+r.variable_cost||0,fc:+r.fixed_cost||0,found:true,
          ovr:+r.rev_override>=0?+r.rev_override:-1,rec:r};
}

function rBEP(){
  var canView=canAll();
  if(!canView){var rc0=document.getElementById('reportContent');if(rc0)rc0.innerHTML='<div class="card" style="margin-top:14px"><div class="empty">Break-even analysis is restricted to CEO and Finance.</div></div>';return;}

  var now=new Date();
  if(bepMonth===null)bepMonth=now.getMonth();
  if(bepYear===null)bepYear=now.getFullYear();
  var selM=document.getElementById('bepMonth')?+document.getElementById('bepMonth').value:bepMonth;
  var selY=document.getElementById('bepYear')?+document.getElementById('bepYear').value:bepYear;
  bepMonth=selM;bepYear=selY;

  var f=bepFigures(selY,selM,bepBU);
  var finRev=bepFinanceRev(selY,selM,bepBU);
  var rev=f.ovr>=0?f.ovr:f.rev;
  var vc=f.vc,fc=f.fc;
  var vRate=rev>0?vc/rev:0;
  var cm=1-vRate;
  var totalCost=vc+fc;
  var profit=rev-totalCost;
  var margin=rev>0?profit/rev*100:0;
  var bep=cm>0?fc/cm:0;
  var gap=rev-bep;
  var aboveBEP=rev>=bep&&bep>0;

  var monthNames=['January','February','March','April','May','June','July','August','September','October','November','December'];
  var mAbbr=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  // Day of month BEP is crossed at current run rate
  var daysInM=new Date(selY,selM+1,0).getDate();
  var bepDay=(rev>0&&bep>0)?Math.ceil(bep/rev*daysInM):0;

  function money(v){
    var a=Math.abs(v);
    if(a>=1e6)return 'R'+(v/1e6).toFixed(2)+'M';
    if(a>=1e3)return 'R'+Math.round(v/1e3)+'k';
    return 'R'+Math.round(v);
  }
  function fullR(v){return 'R '+Math.round(v).toLocaleString('en-ZA');}

  // ── Chart ──
  var W=900,H=380,PL=76,PR=24,PT=18,PB=44;
  var pw=W-PL-PR,ph=H-PT-PB;
  var maxX=Math.max(rev*1.35,bep*1.5,1);
  var maxY=Math.max(rev*1.35,totalCost*1.2,fc*2,1);
  function X(v){return PL+(v/maxX)*pw;}
  function Y(v){return PT+ph-(v/maxY)*ph;}

  var chart='';
  if(rev>0||fc>0){
    var bx=X(bep),by=Y(bep);
    // Profit zone (revenue above total cost, right of BEP)
    var profPoly='';
    if(bep>0&&bep<maxX){
      profPoly='<polygon points="'+bx+','+by+' '+X(maxX)+','+Y(maxX)+' '+X(maxX)+','+Y(fc+maxX*vRate)+'" fill="#276749" opacity=".10"/>';
    }
    var lossPoly='';
    if(bep>0&&bep<maxX){
      lossPoly='<polygon points="'+X(0)+','+Y(0)+' '+bx+','+by+' '+X(0)+','+Y(fc)+'" fill="#c53030" opacity=".10"/>';
    }
    // Gridlines
    var grid='';
    for(var g=0;g<=4;g++){
      var gv=maxY*g/4;
      grid+='<line x1="'+PL+'" y1="'+Y(gv)+'" x2="'+(W-PR)+'" y2="'+Y(gv)+'" stroke="#eef1f5" stroke-width="1"/>';
      grid+='<text x="'+(PL-8)+'" y="'+(Y(gv)+4)+'" text-anchor="end" font-size="10" fill="#a0aec0" font-family="monospace">'+money(gv)+'</text>';
    }
    for(var g2=0;g2<=4;g2++){
      var gx=maxX*g2/4;
      grid+='<text x="'+X(gx)+'" y="'+(H-PB+18)+'" text-anchor="middle" font-size="10" fill="#a0aec0" font-family="monospace">'+money(gx)+'</text>';
    }
    chart='<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto;display:block">'
    +grid+lossPoly+profPoly
    // Fixed cost line
    +'<line x1="'+X(0)+'" y1="'+Y(fc)+'" x2="'+X(maxX)+'" y2="'+Y(fc)+'" stroke="#3182ce" stroke-width="2" stroke-dasharray="7,4"/>'
    // Total cost line
    +'<line x1="'+X(0)+'" y1="'+Y(fc)+'" x2="'+X(maxX)+'" y2="'+Y(fc+maxX*vRate)+'" stroke="#c8a45a" stroke-width="2.5"/>'
    // Revenue line
    +'<line x1="'+X(0)+'" y1="'+Y(0)+'" x2="'+X(maxX)+'" y2="'+Y(maxX)+'" stroke="#276749" stroke-width="2.5"/>'
    // BEP marker
    +(bep>0&&bep<maxX?'<line x1="'+bx+'" y1="'+PT+'" x2="'+bx+'" y2="'+(PT+ph)+'" stroke="#718096" stroke-width="1.5" stroke-dasharray="4,4"/>'
      +'<circle cx="'+bx+'" cy="'+by+'" r="6" fill="#fff" stroke="#0f1923" stroke-width="2.5"/>'
      +'<rect x="'+(bx-52)+'" y="'+(PT-2)+'" width="104" height="19" rx="4" fill="#0f1923"/>'
      +'<text x="'+bx+'" y="'+(PT+12)+'" text-anchor="middle" font-size="11" font-weight="700" fill="#fff" font-family="monospace">BEP '+money(bep)+'</text>':'')
    // Actual position
    +(rev>0?'<line x1="'+X(rev)+'" y1="'+PT+'" x2="'+X(rev)+'" y2="'+(PT+ph)+'" stroke="#3182ce" stroke-width="1" stroke-dasharray="3,3" opacity=".6"/>'
      +'<path d="M'+(X(rev)-6)+','+(Y(rev)-6)+'L'+(X(rev)+6)+','+(Y(rev)+6)+'M'+(X(rev)+6)+','+(Y(rev)-6)+'L'+(X(rev)-6)+','+(Y(rev)+6)+'" stroke="#3182ce" stroke-width="3" stroke-linecap="round"/>'
      +'<path d="M'+(X(rev)-6)+','+(Y(totalCost)-6)+'L'+(X(rev)+6)+','+(Y(totalCost)+6)+'M'+(X(rev)+6)+','+(Y(totalCost)-6)+'L'+(X(rev)-6)+','+(Y(totalCost)+6)+'" stroke="#c8a45a" stroke-width="3" stroke-linecap="round"/>':'')
    +'<line x1="'+PL+'" y1="'+(PT+ph)+'" x2="'+(W-PR)+'" y2="'+(PT+ph)+'" stroke="#cbd5e0" stroke-width="1.5"/>'
    +'<line x1="'+PL+'" y1="'+PT+'" x2="'+PL+'" y2="'+(PT+ph)+'" stroke="#cbd5e0" stroke-width="1.5"/>'
    +'<text x="'+(PL+pw/2)+'" y="'+(H-6)+'" text-anchor="middle" font-size="11" fill="#718096">Revenue (R)</text>'
    +'</svg>';
  }

  // ── Trend across the year ──
  var trend='';
  var tMonths=[];
  for(var tm=0;tm<12;tm++){
    var tf=bepFigures(selY,tm,bepBU);
    if(!tf.found)continue;
    var tr=tf.ovr>=0?tf.ovr:tf.rev;
    var tcm=tr>0?1-(tf.vc/tr):0;
    var tbep=tcm>0?tf.fc/tcm:0;
    tMonths.push({m:tm,rev:tr,bep:tbep,profit:tr-tf.vc-tf.fc});
  }
  if(tMonths.length>1){
    var tMax=Math.max.apply(null,tMonths.map(function(t){return Math.max(t.rev,t.bep);}))*1.15;
    var TW=900,TH=170,TPL=76,TPR=24,TPT=12,TPB=30;
    var tpw=TW-TPL-TPR,tph=TH-TPT-TPB;
    var bw=tpw/tMonths.length;
    var bars='';
    tMonths.forEach(function(t,i){
      var cx=TPL+i*bw+bw/2;
      var rh=(t.rev/tMax)*tph, bh=(t.bep/tMax)*tph;
      var above=t.rev>=t.bep;
      bars+='<rect x="'+(cx-bw*0.28)+'" y="'+(TPT+tph-rh)+'" width="'+(bw*0.56)+'" height="'+rh+'" rx="3" fill="'+(above?'#276749':'#c53030')+'" opacity=".85"/>';
      bars+='<line x1="'+(cx-bw*0.36)+'" y1="'+(TPT+tph-bh)+'" x2="'+(cx+bw*0.36)+'" y2="'+(TPT+tph-bh)+'" stroke="#0f1923" stroke-width="2.5" stroke-dasharray="5,3"/>';
      bars+='<text x="'+cx+'" y="'+(TH-10)+'" text-anchor="middle" font-size="10" fill="#718096">'+mAbbr[t.m]+'</text>';
      bars+='<text x="'+cx+'" y="'+(TPT+tph-rh-5)+'" text-anchor="middle" font-size="9" font-weight="700" fill="'+(above?'#276749':'#c53030')+'" font-family="monospace">'+money(t.rev)+'</text>';
    });
    trend='<div class="card"><div class="card-hd"><h3>Revenue vs break-even &mdash; '+selY+'</h3><div style="font-size:11px;color:#718096">Bar = revenue &middot; dashed line = break-even point</div></div>'
    +'<div style="padding:14px"><svg viewBox="0 0 '+TW+' '+TH+'" style="width:100%;height:auto;display:block">'+bars+'</svg></div></div>';
  }

  var noData=!f.found&&rev===0&&fc===0;

  var html='<div class="card" style="margin-top:14px">'
  +'<div class="card-hd" style="background:var(--navy)">'
  +'<h3 style="color:#fff">&#128200; Break-even Analysis &mdash; '+monthNames[selM]+' '+selY+'</h3>'
  +'<div class="card-hd-r">'
  +'<select id="bepMonth" onchange="rBEP()" style="font-size:12px;padding:5px 9px;border:1px solid rgba(255,255,255,.2);border-radius:var(--r);background:rgba(255,255,255,.1);color:#fff">'+monthNames.map(function(m,i){return '<option value="'+i+'"'+(i===selM?' selected':'')+'>'+m+'</option>';}).join('')+'</select>'
  +'<select id="bepYear" onchange="rBEP()" style="font-size:12px;padding:5px 9px;border:1px solid rgba(255,255,255,.2);border-radius:var(--r);background:rgba(255,255,255,.1);color:#fff">'+[2025,2026,2027].map(function(y){return '<option value="'+y+'"'+(y===selY?' selected':'')+'>'+y+'</option>';}).join('')+'</select>'
  +'<button class="btn btn-sm" id="bepEditBtn" style="background:var(--gold);color:var(--navy);border-color:var(--gold);font-weight:600">&#9998; Edit inputs</button>'
  +'</div></div>'
  // BU tabs
  +'<div style="display:flex;gap:5px;padding:11px 14px;background:#f8fafc;border-bottom:1px solid var(--border);flex-wrap:wrap">'
  +BEP_BUS.map(function(b){
    var on=b===bepBU;
    return '<button class="btn btn-sm bepbu" data-bu="'+b+'" style="'+(on?'background:var(--navy);color:#fff;border-color:var(--navy);font-weight:600':'')+'">'+b+'</button>';
  }).join('')
  +'</div>';

  if(noData){
    html+='<div class="empty">No data captured for '+bepBU+' in '+monthNames[selM]+' '+selY+'. Click <strong>Edit inputs</strong> to add it.</div></div>';
    var rc1=document.getElementById('reportContent');
    if(rc1)rc1.innerHTML=html;
    bepWire();
    return;
  }

  html+=
  // KPI tiles
  '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(132px,1fr));gap:10px;padding:14px;background:#f8fafc;border-bottom:1px solid var(--border)">'
  +'<div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:12px"><div style="font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em;margin-bottom:4px">Revenue</div><div style="font-size:20px;font-weight:700;font-family:monospace">'+money(rev)+'</div>'+(f.ovr>=0?'<div style="font-size:9px;color:#92400e">&#9998; Manual override</div>':'')+'</div>'
  +'<div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:12px"><div style="font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em;margin-bottom:4px">Fixed cost</div><div style="font-size:20px;font-weight:700;font-family:monospace">'+money(fc)+'</div></div>'
  +'<div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:12px"><div style="font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em;margin-bottom:4px">Total cost</div><div style="font-size:20px;font-weight:700;font-family:monospace">'+money(totalCost)+'</div><div style="font-size:9px;color:#718096">Var rate '+(vRate*100).toFixed(1)+'%</div></div>'
  +'<div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:12px"><div style="font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em;margin-bottom:4px">Net profit</div><div style="font-size:20px;font-weight:700;font-family:monospace;color:'+(profit>=0?'#276749':'#c53030')+'">'+money(profit)+'</div></div>'
  +'<div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:12px"><div style="font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em;margin-bottom:4px">Margin</div><div style="font-size:20px;font-weight:700;font-family:monospace;color:'+(margin>=10?'#276749':margin>=0?'#d97706':'#c53030')+'">'+margin.toFixed(1)+'%</div></div>'
  +'<div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:12px"><div style="font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em;margin-bottom:4px">Break-even</div><div style="font-size:20px;font-weight:700;font-family:monospace">'+(cm>0?money(bep):'&mdash;')+'</div>'+(bepDay>0&&bepDay<=daysInM?'<div style="font-size:9px;color:#718096">~day '+bepDay+' of '+daysInM+'</div>':'')+'</div>'
  +'<div style="background:'+(aboveBEP?'#f0fff4':'#fff5f5')+';border:1.5px solid '+(aboveBEP?'#c6f6d5':'#fed7d7')+';border-radius:8px;padding:12px"><div style="font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em;margin-bottom:4px">Status</div><div style="font-size:15px;font-weight:700;color:'+(aboveBEP?'#276749':'#9b1c1c')+'">'+(cm<=0?'&#9888; No margin':aboveBEP?'&#10003; Above BEP':'&#9888; Below BEP')+'</div><div style="font-size:10px;color:#718096;font-family:monospace">'+(gap>=0?'+':'')+money(gap)+'</div></div>'
  +'</div>';

  // Warning when contribution margin is negative
  if(cm<=0){
    html+='<div style="background:#fff5f5;border-bottom:1px solid #fed7d7;padding:11px 14px;font-size:12px;color:#9b1c1c"><strong>&#9888; Variable cost exceeds revenue</strong> &mdash; at a '+(vRate*100).toFixed(1)+'% variable rate there is no contribution margin, so no break-even point exists. Every additional rand of sales loses money at this cost structure.</div>';
  }

  // Finance comparison
  if(finRev>0){
    var diff=finRev-rev;
    var pctDiff=rev>0?Math.abs(diff/rev*100):0;
    html+='<div style="background:'+(pctDiff>5?'#fffbeb':'#f8fafc')+';border-bottom:1px solid var(--border);padding:9px 14px;font-size:11px;color:#718096;display:flex;gap:18px;flex-wrap:wrap;align-items:center">'
    +'<span>Finance tab invoiced '+bepBU.toLowerCase()+' revenue for this month: <strong style="color:var(--navy);font-family:monospace">'+fullR(finRev)+'</strong></span>'
    +'<span style="color:'+(pctDiff>5?'#92400e':'#718096')+'">Variance to captured figure: <strong style="font-family:monospace">'+(diff>=0?'+':'')+fullR(diff)+'</strong> ('+pctDiff.toFixed(1)+'%)</span>'
    +'<button class="btn btn-sm" id="bepPullBtn" style="margin-left:auto">&#8635; Use Finance figure</button>'
    +'</div>';
  }

  html+='<div style="padding:16px 14px">'+chart+'</div>'
  +'<div style="display:flex;gap:20px;padding:0 14px 14px;font-size:11px;color:#718096;flex-wrap:wrap">'
  +'<span><span style="display:inline-block;width:22px;height:3px;background:#276749;vertical-align:middle"></span> Revenue</span>'
  +'<span><span style="display:inline-block;width:22px;height:3px;background:#c8a45a;vertical-align:middle"></span> Total cost</span>'
  +'<span><span style="display:inline-block;width:22px;height:2px;background:#3182ce;vertical-align:middle"></span> Fixed cost</span>'
  +'<span><span style="display:inline-block;width:11px;height:11px;background:#276749;opacity:.15;vertical-align:middle;border:1px solid #276749"></span> Profit zone</span>'
  +'<span><span style="display:inline-block;width:11px;height:11px;background:#c53030;opacity:.15;vertical-align:middle;border:1px solid #c53030"></span> Loss zone</span>'
  +'</div>';

  // BU breakdown when viewing Total Company
  if(bepBU==='Total Company'){
    var buRows='';
    BEP_BUS.forEach(function(b){
      if(b==='Total Company')return;
      var bf=bepFigures(selY,selM,b);
      if(!bf.found)return;
      var br=bf.ovr>=0?bf.ovr:bf.rev;
      var bcm=br>0?1-(bf.vc/br):0;
      var bbep=bcm>0?bf.fc/bcm:0;
      var bp=br-bf.vc-bf.fc;
      var bm=br>0?bp/br*100:0;
      var ok=br>=bbep&&bbep>0;
      buRows+='<tr><td style="padding:8px 12px;font-weight:500;border-bottom:1px solid #f4f6f9">'+b+'</td>'
      +'<td style="padding:8px 12px;text-align:right;font-family:monospace;border-bottom:1px solid #f4f6f9">'+fullR(br)+'</td>'
      +'<td style="padding:8px 12px;text-align:right;font-family:monospace;border-bottom:1px solid #f4f6f9;color:#718096">'+fullR(bf.vc)+'</td>'
      +'<td style="padding:8px 12px;text-align:center;font-family:monospace;border-bottom:1px solid #f4f6f9">'+(br>0?(bf.vc/br*100).toFixed(1)+'%':'—')+'</td>'
      +'<td style="padding:8px 12px;text-align:right;font-family:monospace;border-bottom:1px solid #f4f6f9;color:#718096">'+fullR(bf.fc)+'</td>'
      +'<td style="padding:8px 12px;text-align:right;font-family:monospace;border-bottom:1px solid #f4f6f9">'+(bcm>0?fullR(bbep):'—')+'</td>'
      +'<td style="padding:8px 12px;text-align:right;font-family:monospace;font-weight:600;border-bottom:1px solid #f4f6f9;color:'+(bp>=0?'#276749':'#c53030')+'">'+fullR(bp)+'</td>'
      +'<td style="padding:8px 12px;text-align:center;border-bottom:1px solid #f4f6f9"><span style="font-family:monospace;font-weight:700;font-size:11px;color:'+(bm>=10?'#276749':bm>=0?'#d97706':'#c53030')+'">'+bm.toFixed(1)+'%</span></td>'
      +'<td style="padding:8px 12px;text-align:center;border-bottom:1px solid #f4f6f9">'+(bcm<=0?'<span style="background:#fff5f5;color:#9b1c1c;border:1px solid #fed7d7;padding:1px 6px;border-radius:10px;font-size:9px;font-weight:700">NO MARGIN</span>':ok?'<span style="background:#f0fff4;color:#276749;border:1px solid #c6f6d5;padding:1px 6px;border-radius:10px;font-size:9px;font-weight:700">&#10003; ABOVE</span>':'<span style="background:#fff5f5;color:#9b1c1c;border:1px solid #fed7d7;padding:1px 6px;border-radius:10px;font-size:9px;font-weight:700">BELOW</span>')+'</td></tr>';
    });
    if(buRows){
      html+='<div style="border-top:1px solid var(--border)"><div style="padding:11px 14px;font-size:12px;font-weight:600;color:var(--navy);background:#fafbfc;border-bottom:1px solid var(--border)">Business unit breakdown</div>'
      +'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px">'
      +'<thead><tr style="background:#fafbfc">'
      +'<th style="padding:9px 12px;text-align:left;font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em;border-bottom:2px solid var(--border)">Business unit</th>'
      +'<th style="padding:9px 12px;text-align:right;font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em;border-bottom:2px solid var(--border)">Revenue</th>'
      +'<th style="padding:9px 12px;text-align:right;font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em;border-bottom:2px solid var(--border)">Variable</th>'
      +'<th style="padding:9px 12px;text-align:center;font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em;border-bottom:2px solid var(--border)">Var %</th>'
      +'<th style="padding:9px 12px;text-align:right;font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em;border-bottom:2px solid var(--border)">Fixed</th>'
      +'<th style="padding:9px 12px;text-align:right;font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em;border-bottom:2px solid var(--border)">Break-even</th>'
      +'<th style="padding:9px 12px;text-align:right;font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em;border-bottom:2px solid var(--border)">Net profit</th>'
      +'<th style="padding:9px 12px;text-align:center;font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em;border-bottom:2px solid var(--border)">Margin</th>'
      +'<th style="padding:9px 12px;text-align:center;font-size:10px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em;border-bottom:2px solid var(--border)">Status</th>'
      +'</tr></thead><tbody>'+buRows+'</tbody></table></div></div>';
    }
  }

  html+='</div>'+trend;

  var rc=document.getElementById('reportContent');
  if(rc)rc.innerHTML=html;
  bepWire();
}

function bepWire(){
  document.querySelectorAll('.bepbu').forEach(function(b){
    b.addEventListener('click',function(){bepBU=this.getAttribute('data-bu');rBEP();});
  });
  var eb=document.getElementById('bepEditBtn');
  if(eb)eb.addEventListener('click',function(){oBEPEdit();});
  var pb=document.getElementById('bepPullBtn');
  if(pb)pb.addEventListener('click',function(){bepPullFinance();});
}

function bepPullFinance(){
  var y=bepYear,m=bepMonth;
  var fin=bepFinanceRev(y,m,bepBU);
  var rec=bepRec(y,m,bepBU);
  var p;
  if(rec)p=dbPatch('bep_data','id=eq.'+rec.id,{rev_override:fin});
  else p=dbPost('bep_data',{year:y,month:m,bu:bepBU,revenue:0,variable_cost:0,fixed_cost:0,rev_override:fin});
  p.then(function(){return loadAll();}).then(function(){go('reports');setTimeout(rBEP,80);toast('Revenue set from Finance','s');}).catch(function(e){toast(e.message,'e');});
}

function oBEPEdit(){
  var y=bepYear,m=bepMonth,bu=bepBU;
  var monthNames=['January','February','March','April','May','June','July','August','September','October','November','December'];
  var rec=bepRec(y,m,bu);
  var f=bepFigures(y,m,bu);
  var fin=bepFinanceRev(y,m,bu);
  var isTotal=bu==='Total Company';

  openM('<div class="mtitle">Break-even inputs &mdash; '+bu+' &middot; '+monthNames[m]+' '+y+'</div>'
  +(isTotal?'<div style="background:#ebf4ff;border:1px solid #bee3f8;border-radius:6px;padding:9px 12px;font-size:11px;color:#1e3a5f;margin-bottom:13px">Total Company sums the business units automatically. You can only override revenue here &mdash; edit costs on each BU.</div>':'')
  +(fin>0?'<div style="background:#f4f6f9;border-radius:6px;padding:9px 12px;font-size:11px;color:#718096;margin-bottom:13px">Finance tab shows <strong style="color:var(--navy);font-family:monospace">R '+Math.round(fin).toLocaleString('en-ZA')+'</strong> invoiced for this month. <button class="btn btn-sm" id="bepUseFin" style="margin-left:6px">Use this</button></div>':'')
  +'<div class="mfr"><label>Actual revenue (R)'+(isTotal?' &mdash; override':'')+'</label><input type="text" inputmode="decimal" id="bepRev" value="'+(f.ovr>=0?f.ovr:(isTotal?'':f.rev))+'" placeholder="'+(isTotal?Math.round(f.rev):'0')+'" oninput="bepCalcPrev()"></div>'
  +(isTotal?'':'<div class="f2"><div class="mfr"><label>Variable cost (R)</label><input type="text" inputmode="decimal" id="bepVar" value="'+f.vc+'" oninput="bepCalcPrev()"></div><div class="mfr"><label>Fixed cost / Opex (R)</label><input type="text" inputmode="decimal" id="bepFix" value="'+f.fc+'" oninput="bepCalcPrev()"></div></div>')
  +'<div style="background:#f8fafc;border:2px solid var(--navy);border-radius:8px;padding:12px;margin-bottom:11px;font-size:12px">'
  +'<div style="display:flex;justify-content:space-between;margin-bottom:3px"><span style="color:#718096">Variable rate</span><strong class="mono" id="bepPvr">&mdash;</strong></div>'
  +'<div style="display:flex;justify-content:space-between;margin-bottom:3px"><span style="color:#718096">Break-even</span><strong class="mono" id="bepPbep">&mdash;</strong></div>'
  +'<div style="display:flex;justify-content:space-between;font-weight:700;font-size:13px"><span>Net profit</span><strong class="mono" id="bepPprofit">&mdash;</strong></div>'
  +'</div>'
  +(isTotal?'':'<div class="mfr"><label>Notes</label><input id="bepNotes" value="'+(rec&&rec.notes?rec.notes.replace(/"/g,'&quot;'):'')+'"></div>')
  +'<div class="mfoot">'
  +(rec&&+rec.rev_override>=0?'<button class="btn btn-del" id="bepClearOvr">Clear override</button>':'')
  +'<button class="btn" id="bepCancel">Cancel</button><button class="btn btn-p" id="bepSave">Save</button></div>');

  setTimeout(bepCalcPrev,40);
  document.getElementById('bepCancel').addEventListener('click',closeM);
  var uf=document.getElementById('bepUseFin');
  if(uf)uf.addEventListener('click',function(){document.getElementById('bepRev').value=fin;bepCalcPrev();});
  var co=document.getElementById('bepClearOvr');
  if(co)co.addEventListener('click',function(){
    dbPatch('bep_data','id=eq.'+rec.id,{rev_override:-1}).then(function(){return loadAll();}).then(function(){closeM();go('reports');setTimeout(rBEP,80);toast('Override cleared','s');}).catch(function(e){toast(e.message,'e');});
  });

  document.getElementById('bepSave').addEventListener('click',function(){
    var revV=gv('bepRev');
    var data;
    if(isTotal){
      data={rev_override:revV===''?-1:(+revV||0)};
      var p=rec?dbPatch('bep_data','id=eq.'+rec.id,data)
               :dbPost('bep_data',{year:y,month:m,bu:bu,revenue:0,variable_cost:0,fixed_cost:0,rev_override:revV===''?-1:(+revV||0)});
      p.then(function(){return loadAll();}).then(function(){closeM();go('reports');setTimeout(rBEP,80);toast('Saved','s');}).catch(function(e){toast(e.message,'e');});
      return;
    }
    data={year:y,month:m,bu:bu,revenue:+revV||0,variable_cost:gvn('bepVar'),fixed_cost:gvn('bepFix'),notes:gv('bepNotes')};
    var p2=rec?dbPatch('bep_data','id=eq.'+rec.id,data):dbPost('bep_data',data);
    p2.then(function(){return loadAll();}).then(function(){closeM();go('reports');setTimeout(rBEP,80);toast('Saved','s');}).catch(function(e){toast(e.message,'e');});
  });
}

function bepCalcPrev(){
  var rev=gvn('bepRev');
  var vEl=document.getElementById('bepVar');
  var vc=vEl?(num(vEl.value)||0):bepFigures(bepYear,bepMonth,bepBU).vc;
  var fEl=document.getElementById('bepFix');
  var fc=fEl?(num(fEl.value)||0):bepFigures(bepYear,bepMonth,bepBU).fc;
  var vr=rev>0?vc/rev:0, cm=1-vr;
  var bep=cm>0?fc/cm:0, profit=rev-vc-fc;
  var a=document.getElementById('bepPvr'),b=document.getElementById('bepPbep'),c=document.getElementById('bepPprofit');
  if(a)a.textContent=(vr*100).toFixed(1)+'%';
  if(b)b.textContent=cm>0?R(bep):'No margin';
  if(c){c.textContent=R(profit);c.style.color=profit>=0?'#276749':'#c53030';}
}

function refreshLabourReport(){
  rLabourReport();
}

function oSetHours(){
  var now=new Date();
  var selMonth=document.getElementById('rptMonth')?+document.getElementById('rptMonth').value:now.getMonth();
  var selYear=document.getElementById('rptYear')?+document.getElementById('rptYear').value:now.getFullYear();
  var monthNames=['January','February','March','April','May','June','July','August','September','October','November','December'];

  // Auto calc
  var daysInMonth=new Date(selYear,selMonth+1,0).getDate();
  var workDays=0;
  for(var d=1;d<=daysInMonth;d++){
    var day=new Date(selYear,selMonth,d).getDay();
    if(day>=1&&day<=6)workDays++;
  }
  var autoHrs=workDays*8;

  var existing=null,existingId=null;
  for(var mi=0;mi<msettings.length;mi++){
    if(+msettings[mi].month===selMonth&&+msettings[mi].year===selYear){existing=msettings[mi];existingId=msettings[mi].id;break;}
  }
  var curHrs=existing&&+existing.available_hrs>0?+existing.available_hrs:autoHrs;

  openM('<div class="mtitle">&#9881; Set Available Hours — '+monthNames[selMonth]+' '+selYear+'</div>'
  +'<div style="background:#f4f6f9;border-radius:8px;padding:11px 13px;margin-bottom:13px;font-size:11px;color:#718096;line-height:1.7">'
  +'<strong style="color:var(--navy)">Auto-calculated:</strong> '+workDays+' working days (Mon\u2013Sat) &times; 8 hrs = <strong style="color:var(--navy)">'+autoHrs+' hrs</strong> for the full month<br>'
  +'Adjust below to account for public holidays, shutdowns or short weeks. The report pro-rates this figure by working days elapsed.'
  +'</div>'
  +'<div class="mfr"><label>Available hours per employee &mdash; full month</label><input type="text" inputmode="decimal" id="shHrs" value="'+curHrs+'" min="0"></div>'
  +'<div class="mfr"><label>Note (optional)</label><input id="shNote" value="'+(existing&&existing.note?existing.note:'')+'" placeholder="e.g. 2 public holidays, 1 week shutdown"></div>'
  +'<div class="mfoot">'
  +(existingId?'<button class="btn btn-del" id="resetHrs">Reset to auto</button>':'')
  +'<button class="btn" id="cancelSH">Cancel</button><button class="btn btn-p" id="saveSH">Save hours</button></div>');

  document.getElementById('cancelSH').addEventListener('click',closeM);

  if(existingId){
    document.getElementById('resetHrs').addEventListener('click',function(){
      dbDel('month_settings','id=eq.'+existingId).then(function(){return loadAll();}).then(function(){
        closeM();go('reports');setTimeout(rLabourReport,100);toast('Reset to auto-calculated hours','s');
      }).catch(function(e){toast(e.message,'e');});
    });
  }

  document.getElementById('saveSH').addEventListener('click',function(){
    var hrs=gvn('shHrs');
    if(hrs<=0){toast('Please enter a valid number of hours','e');return;}
    var data={month:selMonth,year:selYear,available_hrs:hrs,note:gv('shNote')};
    var p=existingId?dbPatch('month_settings','id=eq.'+existingId,data):dbPost('month_settings',data);
    p.then(function(){return loadAll();}).then(function(){
      closeM();go('reports');setTimeout(rLabourReport,100);toast('Available hours saved','s');
    }).catch(function(e){toast(e.message,'e');});
  });
}

// ── PLANNER ──────────────────────────────────────────────────────────────────
var BU_COLOURS={'Fabrication':'#2E5FA3','Construction':'#C87A2E','Pumps':'#276749','TMM':'#9B2C2C','Motors':'#6B46C1','Wear Protection':'#B7791F','Mining Supplies':'#2C7A7B','Laser Cutting':'#4A5568','Consumables':'#B83280','PPE':'#5F7A1A','Stock':'#0E7490','Draughting':'#805AD5'};
function buColour(bu){return BU_COLOURS[bu]||'#718096';}

function pDate(s){if(!s)return null;var p=String(s).split('-');if(p.length!==3)return null;return new Date(+p[0],+p[1]-1,+p[2]);}
function pISO(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function pAdd(d,n){var x=new Date(d.getTime());x.setDate(x.getDate()+n);return x;}
function pDiff(a,b){return Math.round((b-a)/86400000);}
function pMonday(d){var x=new Date(d.getTime());var g=x.getDay();var diff=g===0?-6:1-g;x.setDate(x.getDate()+diff);return x;}

function plannerOrder(ref){for(var i=0;i<orders.length;i++){if(sameRef(orders[i].ref,ref))return orders[i];}return null;}

function plannerAutoPct(ref){
  var jobWIs=wis.filter(function(w){return sameRef(w.job_ref,ref);});
  if(!jobWIs.length)return 0;
  var est=0,act=0;
  jobWIs.forEach(function(w){
    est+=(+w.est_hrs||0);
    var ld=jrows(w&&w.labour_data);
    ld.forEach(function(e){act+=(+e.mon||0)+(+e.tue||0)+(+e.wed||0)+(+e.thu||0)+(+e.fri||0)+(+e.sat||0);});
  });
  if(est<=0)return 0;
  return Math.min(100,Math.round(act/est*100));
}

function plannerPct(it){
  var ov=+it.progress_override;
  if(!isNaN(ov)&&ov>=0)return Math.min(100,ov);
  return plannerAutoPct(it.job_ref);
}

/* ══════════════ FABRICATION PRODUCTION CONTROL ══════════════
   Eben's control sheet, on the platform. Scheduling is in kilograms -
   630 a team-day, 945 on a booked Saturday - and every team carries a crew
   size and a shift length, so the same plan reads as hours on a job card.
   The forecast places unfinished marks forward day by day; where a job's
   last kilogram lands is its fabrication finish date, which is what the
   WIP is told. */
var fteams=[], fjobs=[], frows=[], fot=[], fcards=[];
var fabSel=null, fabPage='calendar', fabFocus=null, fabView='month',
    fabTeamF='all', fabQ='', fabStageF='', fabRowTeam='', fabChecks={};
var FAB_PAINT=['Pending','Primer','Final','Galvanised'];
var FAB_DRAW=['Modeling','In progress','Done'];
var FAB_STAGES=['Awaiting cutting','Cutting / nesting','Ready to pack','Packed',
                'Fitted','Welded','Fettled','Sandblasted','Primer','Final coating','Delivered'];

function loadFab(){
  return Promise.all([
    dbGetAll('fab_teams').catch(function(){return[];}),
    dbGetAll('fab_jobs').catch(function(){return[];}),
    dbGetAll('fab_rows').catch(function(){return[];}),
    dbGetAll('fab_ot').catch(function(){return[];}),
    dbGetAll('fab_cards').catch(function(){return[];})
  ]).then(function(r){
    fteams=(r[0]||[]).sort(function(a,b){return (+a.idx||0)-(+b.idx||0);});
    fjobs=(r[1]||[]).sort(function(a,b){return (a.job_ref||'')<(b.job_ref||'')?-1:1;});
    frows=(r[2]||[]).sort(function(a,b){return (+a.seq||0)-(+b.seq||0);});
    fot=r[3]||[]; fcards=r[4]||[];
    if(!fabSel&&fjobs.length)fabSel=fjobs[0].id;
  });
}
/* ── the standards ── */
function fabKgDay(){return +pset('fab_kg_day','630')||630;}
function fabKgSat(){return +pset('fab_kg_sat','945')||945;}
function fabWeekTarget(){return +pset('fab_week_target','3200')||3200;}
function fabOTTarget(){return +pset('fab_ot_target','4800')||4800;}
function fabTeam(t){
  var h=null;fteams.forEach(function(x){if(+x.idx===+t)h=x;});
  return h||{idx:+t,name:'Team '+t,crew:4,shift_hours:9,sat_hours:5,colour:'#58595B'};
}
function fabTeamName(t){return fabTeam(t).name;}
function fabValidTeam(t){return t!==''&&t!==null&&t!==undefined&&!isNaN(+t)&&+t>=0&&+t<=6;}
function fabActiveTeams(){
  return fteams.filter(function(t){return t.active!==false;}).map(function(t){return +t.idx;});
}
/* ── dates, kept local so nothing shifts a day over a timezone ── */
function fdStr(d){return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);}
function fdNow(){return fdStr(new Date());}
function fdParse(s){return new Date(String(s).slice(0,10)+'T12:00:00');}
function fdAdd(s,n){var d=fdParse(s);d.setDate(d.getDate()+n);return fdStr(d);}
function fdDow(s){return fdParse(s).getDay();}
function fdMonday(s){return fdAdd(s,-((fdDow(s)+6)%7));}
function fdMonthStart(s){return String(s).slice(0,7)+'-01';}
function fdMonthEnd(s){var d=fdParse(s);return fdStr(new Date(d.getFullYear(),d.getMonth()+1,0,12));}
function fabFoc(){return fabFocus||fdNow();}
function ton(x){return (Number(x||0)/1000).toFixed(2);}
function fkg(x){return Math.round(Number(x||0)).toLocaleString('en-ZA');}

/* ── capacity, in kilograms and in hours ── */
function fabOTon(d,t){
  return fot.some(function(o){return String(o.ot_date).slice(0,10)===d&&+o.team===+t;});
}
function fabCapacity(t,d){
  var w=fdDow(d);
  if(w===0)return 0;
  if(w===6)return fabOTon(d,t)?fabKgSat():0;
  return fabKgDay();
}
/* what the crew is allowed to book against that day */
function fabHours(t,d){
  var w=fdDow(d),T=fabTeam(t);
  if(w===0)return 0;
  if(w===6)return fabOTon(d,t)?(+T.crew||0)*(+T.sat_hours||0):0;
  return (+T.crew||0)*(+T.shift_hours||0);
}
/* the standard this team is held to */
function fabKgPerHour(t){
  var h=(+fabTeam(t).crew||0)*(+fabTeam(t).shift_hours||0);
  return h>0?fabKgDay()/h:0;
}
function fabRowsOf(jid){return frows.filter(function(r){return r.fab_job_id===jid;});}
function fabDone(r){return +r.fab_stage===3;}
function fabSum(rows,f){
  return rows.reduce(function(a,r){return a+((!f||f(r))?(+r.kg||0):0);},0);
}
/* ── the forecast: place every unfinished mark forward ── */
function fabPlace(map,t,start,weight,entry,apply){
  var d=start,left=weight,slots=[],guard=0;
  while(left>0.000001&&guard++<4000){
    var free=Math.max(0,fabCapacity(t,d)-fabUsed(map,t,d));
    if(free>0){
      var w=Math.min(left,free);
      slots.push({d:d,kg:w});
      if(apply!==false){if(!map[t][d])map[t][d]=[];map[t][d].push(Object.assign({},entry,{kg:w}));}
      left-=w;
    }
    if(left>0.000001)d=fdAdd(d,1);
  }
  return slots;
}
function fabUsed(map,t,d){
  return (map[t][d]||[]).reduce(function(a,e){return a+(+e.kg||0);},0);
}
function fabEmptyMap(){
  var m=[];for(var i=0;i<7;i++)m.push({});
  return m;
}
/* what each team actually fettled between two dates */
function fabActual(t,a,b){
  return frows.reduce(function(s,r){
    if(!fabDone(r)||!fabValidTeam(r.done_team)||+r.done_team!==+t)return s;
    var d=String(r.done_date||'').slice(0,10);
    return (d>=a&&d<=b)?s+(+r.kg||0):s;
  },0);
}
function fabActualHours(t,a,b){
  return frows.reduce(function(s,r){
    if(!fabDone(r)||!fabValidTeam(r.done_team)||+r.done_team!==+t)return s;
    var d=String(r.done_date||'').slice(0,10);
    return (d>=a&&d<=b)?s+(+r.hours||0):s;
  },0);
}
function fabForecast(excludeJobId){
  var map=fabEmptyMap(),ends={},starts={},today=fdNow();
  for(var t=0;t<7;t++){
    var a=fabActual(t,today,today);
    if(a){if(!map[t][today])map[t][today]=[];map[t][today].push({ref:'Actual today',kg:a,actual:true});}
  }
  fjobs.forEach(function(j){
    if(j.closed)return;
    if(excludeJobId&&j.id===excludeJobId)return;
    fabRowsOf(j.id).forEach(function(r){
      if(!fabValidTeam(r.team)||fabDone(r))return;
      var st=String(j.start_date||'').slice(0,10)||today;
      if(st<today)st=today;
      var slots=fabPlace(map,+r.team,st,+r.kg||0,{
        ref:j.job_ref,mark:r.mark,rowId:r.id,
        ready:(r.packed&&j.approved&&j.ordered&&j.drawing==='Done')});
      if(slots.length){
        var a0=slots[0].d,b0=slots[slots.length-1].d;
        if(!starts[j.job_ref]||starts[j.job_ref]>a0)starts[j.job_ref]=a0;
        if(!ends[j.job_ref]||ends[j.job_ref]<b0)ends[j.job_ref]=b0;
      }
    });
  });
  return {map:map,ends:ends,starts:starts};
}
/* the fabrication finish date the WIP is told about */
function fabFinish(ref){
  if(!window._fabFc)window._fabFc=fabForecast();
  return window._fabFc.ends[normRef?ref:ref]||window._fabFc.ends[ref]||null;
}
function fabRecalc(){window._fabFc=fabForecast();return window._fabFc;}
/* ══════════════ IS THE LABOUR FEASIBLE? ══════════════
   The calendar says how many kilograms a job is, and each team's crew and
   shift say how many hours those kilograms are allowed to take. Costed at
   the unit's recovery rate that gives a labour figure, which is then held
   against what the job was sold for and what was budgeted for labour.
   Hours actually booked at fettling are compared with hours allowed, so a
   job that is running long shows up while it is still running. */
function fabFeas(ref){
  var o=null;orders.forEach(function(x){if(sameRef(x.ref,ref))o=x;});
  var J=null;fjobs.forEach(function(j){if(sameRef(j.job_ref,ref))J=j;});
  if(!J)return null;
  var R=fabRowsOf(J.id);
  var kg=fabSum(R), kgDone=fabSum(R,fabDone), kgLeft=kg-kgDone;

  /* hours allowed: each mark at the standard of the team carrying it,
     and anything unallocated at the average of the teams on the job */
  var onJob=String(J.assigned||'').split(',').map(function(x){return x.trim();})
              .filter(function(x){return x!=='';});
  var avgKgH=(function(){
    var L=onJob.length?onJob:fabActiveTeams();
    var t=0,n=0;
    L.forEach(function(x){var k=fabKgPerHour(+x);if(k>0){t+=k;n++;}});
    return n?t/n:0;
  })();
  var allowed=0, allowedDone=0;
  R.forEach(function(r){
    var k=fabValidTeam(r.team)?fabKgPerHour(+r.team):avgKgH;
    if(!(k>0))return;
    var h=(+r.kg||0)/k;
    allowed+=h;
    if(fabDone(r))allowedDone+=h;
  });
  var booked=R.reduce(function(a,r){return a+(+r.hours||0);},0);

  var rate=(BU_RATES[(o&&o.bu)||'Fabrication'])||BU_RATES['Fabrication']||0;
  var costAllowed=allowed*rate, costBooked=booked*rate;
  var val=+((o&&o.order_val)||0), lab=+((o&&o.lab_budget)||0);

  /* the yardstick: the labour budget if there is one, else what was sold */
  var against=lab>0?lab:val;
  var basis=lab>0?'labour budget':(val>0?'order value':'nothing to measure against');
  var pct=against>0?costAllowed/against:null;

  /* What the crews have actually booked so far, plus the standard hours still
     owed on the unfinished marks. The plan can look healthy while the floor is
     already past the money, so the verdict goes on whichever reads worse. */
  var allowedLeft=allowed-allowedDone;
  var costReal=(booked+allowedLeft)*rate;
  var pctReal=against>0?costReal/against:null;
  var worst=(pct===null||pctReal===null)?pct:Math.max(pct,pctReal);
  var onPlan=(worst===pct);

  /* hours actually booked against hours the finished work was allowed */
  var eff=(allowedDone>0&&booked>0)?allowedDone/booked:null;

  var level='unknown',why='';
  var W=function(){return Math.round(worst*100)+'% of the '+basis
    +(onPlan?'':' once the hours already booked are counted');};
  if(!o){level='nojob';why='No order on the platform for '+ref;}
  else if(against<=0){level='novalue';why='The job carries no order value or labour budget, so nothing can be judged';}
  else if(worst===null){level='unknown';why='';}
  else if(worst>1){level='over';why='Labour alone comes to '+W();}
  else if(worst>0.6){level='tight';why='Labour is '+W()+', leaving little for material';}
  else {level='ok';why='Labour is '+W();}

  return {ref:ref,o:o,job:J,rows:R,kg:kg,kgDone:kgDone,kgLeft:kgLeft,
    allowed:allowed,allowedDone:allowedDone,booked:booked,rate:rate,
    costAllowed:costAllowed,costBooked:costBooked,
    val:val,lab:lab,against:against,basis:basis,pct:pct,eff:eff,
    allowedLeft:allowedLeft,costReal:costReal,pctReal:pctReal,worst:worst,onPlan:onPlan,
    level:level,why:why,
    finish:(window._fabFc||fabRecalc()).ends[J.job_ref]||null};
}
var FAB_FEAS_COL={ok:'#2F7A4F',tight:'#C8891A',over:'#C0392B',
                  novalue:'#8A94A0',nojob:'#8A94A0',unknown:'#8A94A0'};
var FAB_FEAS_LBL={ok:'Within the quote',tight:'Tight',over:'Over the quote',
                  novalue:'No value to judge',nojob:'Not on the order book',unknown:'—'};

/* ── the fabrication finish date, pushed onto the WIP ────────────────── */
function fabPushETA(ref,silent){
  var fc=fabRecalc();
  var fin=fc.ends[ref];
  if(!fin)return Promise.resolve(null);
  var o=null;orders.forEach(function(x){if(sameRef(x.ref,ref))o=x;});
  if(!o)return Promise.resolve(null);
  if(String(o.planned_date||'').slice(0,10)===fin)return Promise.resolve(null);
  var was=o.planned_date||null;
  return dbPatch('orders','id=eq.'+o.id,{
    planned_date:fin,
    plan_reason:'Fabrication forecast'+(was?' (was '+fd(was)+')':''),
    updated_by:(cUser&&cUser.name)||'',updated_at:new Date().toISOString()})
   .then(function(){
     o.planned_date=fin;o.plan_reason='Fabrication forecast';
     logAudit('planned date from fabrication','wip',ref,
       (was?fd(was)+' → ':'set to ')+fd(fin));
     if(!silent)toast(ref+' planned delivery set to '+fd(fin),'s');
     return fin;});
}
/* every job at once, after a day's updating */
function fabPushAllETA(){
  var fc=fabRecalc(),refs=Object.keys(fc.ends),done=0,skip=0;
  if(!refs.length){toast('Nothing to forecast yet','i');return;}
  var changed=refs.filter(function(ref){
    var o=null;orders.forEach(function(x){if(sameRef(x.ref,ref))o=x;});
    return o&&String(o.planned_date||'').slice(0,10)!==fc.ends[ref];
  });
  if(!changed.length){toast('Every planned date already matches the forecast','i');return;}
  cfm('Send the fabrication forecast to the WIP',
    changed.length+' job'+(changed.length===1?'':'s')+' would have their planned delivery date '
    +'changed to what the fabrication calendar says. The old date is kept in the reason and in the log.',
    function(){
      var chain=Promise.resolve();
      changed.forEach(function(ref){
        chain=chain.then(function(){return fabPushETA(ref,true).then(function(r){
          if(r)done++;else skip++;});});
      });
      chain.then(function(){
        toast(done+' planned date'+(done===1?'':'s')+' updated','s');
        go('planner');});
    });
}
/* ══════════════ FABRICATION — THE SCREENS ══════════════ */
function fabSubNav(){
  var tabs=[['calendar','Production calendar'],['jobs','Assembly register'],
            ['cards','Job cards'],['feas','Against the quote'],['setup','Teams & standards']];
  return '<div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:14px;border-bottom:2px solid var(--border);padding-bottom:0">'
   +tabs.map(function(t){
      var on=(fabPage===t[0]);
      return '<button class="btn btn-sm fabNav" data-p="'+t[0]+'" style="border-radius:7px 7px 0 0;margin-bottom:-2px;'
       +(on?'background:var(--navy);color:#fff;border-color:var(--navy);font-weight:600'
           :'background:#EAF1F8;color:#2E5C8A;border-color:transparent')+'">'+t[1]+'</button>';}).join('')
   +'</div>';
}
function fabHeader(){
  var fc=fabRecalc();
  var live=fjobs.filter(function(j){return !j.closed;});
  var kg=0,kgDone=0,unalloc=0;
  live.forEach(function(j){
    var R=fabRowsOf(j.id);
    kg+=fabSum(R);kgDone+=fabSum(R,fabDone);
    unalloc+=fabSum(R,function(r){return !fabDone(r)&&!fabValidTeam(r.team);});
  });
  var wk=fdMonday(fabFoc()),wkEnd=fdAdd(wk,6);
  var wkAct=0;fabActiveTeams().forEach(function(t){wkAct+=fabActual(t,wk,wkEnd);});
  var wkTgt=fabWeekTarget()*fabActiveTeams().filter(function(t){return !fabTeam(t).night;}).length/5*5;
  var over=0;
  live.forEach(function(j){var f=fabFeas(j.job_ref);if(f&&f.level==='over')over++;});
  return '<div class="kpis">'
   +'<div class="kpi cn"><div class="kpi-l">On the floor</div><div class="kpi-v">'+ton(kg-kgDone)+' t</div>'
     +'<div class="kpi-s">'+live.length+' project'+(live.length===1?'':'s')+' · '+ton(kg)+' t total</div></div>'
   +'<div class="kpi cg"><div class="kpi-l">Fabricated</div><div class="kpi-v">'+ton(kgDone)+' t</div>'
     +'<div class="kpi-s">'+(kg>0?Math.round(kgDone/kg*100):0)+'% of everything booked</div></div>'
   +'<div class="kpi '+(wkAct>=wkTgt?'cg':'cgo')+'"><div class="kpi-l">This week</div><div class="kpi-v">'+ton(wkAct)+' t</div>'
     +'<div class="kpi-s">target '+ton(wkTgt)+' t</div></div>'
   +'<div class="kpi '+(unalloc?'cgo':'cg')+'"><div class="kpi-l">Unallocated</div><div class="kpi-v">'+ton(unalloc)+' t</div>'
     +'<div class="kpi-s">no team carrying it</div></div>'
   +'<div class="kpi '+(over?'cr':'cg')+'"><div class="kpi-l">Labour over the quote</div><div class="kpi-v">'+over+'</div>'
     +'<div class="kpi-s">jobs where hours cost more than sold</div></div>'
   +'</div>';
}

/* ── the calendar ── */
function fabCalendar(){
  var fc=window._fabFc||fabRecalc();
  var f=fabFoc(),teams=fabCalTeams();
  var a,b;
  if(fabView==='month'){a=fdMonthStart(f);b=fdMonthEnd(f);}
  else {a=fdMonday(f);b=fdAdd(a,6);}
  var h=fabHeader();
  h+='<div class="card"><div class="card-hd"><h3>Production calendar</h3><div class="card-hd-r">'
   +'<button class="btn btn-sm" id="fabPrev">&lsaquo;</button>'
   +'<input type="date" id="fabDate" value="'+f+'" style="font-family:inherit;font-size:12px;padding:4px 8px;border:1px solid var(--border);border-radius:6px">'
   +'<button class="btn btn-sm" id="fabNext">&rsaquo;</button>'
   +'<button class="btn btn-sm" id="fabToday">Today</button>'
   +'<button class="btn btn-sm" id="fabWk" style="'+(fabView==='week'?'background:var(--navy);color:#fff;border-color:var(--navy)':'')+'">Week</button>'
   +'<button class="btn btn-sm" id="fabMo" style="'+(fabView==='month'?'background:var(--navy);color:#fff;border-color:var(--navy)':'')+'">Month</button>'
   +'<select id="fabTeamF" style="font-size:12px"><option value="all">All seven teams</option>'
     +'<option value="day"'+(fabTeamF==='day'?' selected':'')+'>Day teams</option>'
     +'<option value="night"'+(fabTeamF==='night'?' selected':'')+'>Night shifts</option>'
     +fteams.map(function(t){return '<option value="'+t.idx+'"'+(String(t.idx)===fabTeamF?' selected':'')+'>'+esc(t.name)+'</option>';}).join('')
   +'</select></div></div>'
   +'<div style="padding:10px 15px;display:flex;gap:12px;flex-wrap:wrap;font-size:10.5px;color:var(--muted);align-items:center">'
   +teams.map(function(t){return '<span><i style="display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:4px;background:'
      +esc(fabTeam(t).colour||'#58595B')+'"></i>'+esc(fabTeamName(t))+'</span>';}).join('')
   +'<span>* booked but not released</span><span>✓ actually fettled</span></div>'
   +'<div style="padding:0 15px 15px">'+fabGrid(fc.map,a,b,teams)+'</div></div>';
  h+=fabWeekPanel();
  return h;
}
function fabCalTeams(){
  if(fabTeamF==='all')return fabActiveTeams();
  if(fabTeamF==='day')return fabActiveTeams().filter(function(t){return !fabTeam(t).night;});
  if(fabTeamF==='night')return fabActiveTeams().filter(function(t){return fabTeam(t).night;});
  return [+fabTeamF];
}
function fabGrid(map,a,b,teams){
  var days=[],d=a;
  while(d<=b){days.push(d);d=fdAdd(d,1);}
  var today=fdNow();
  var h='<div style="overflow-x:auto"><table class="fabcal" style="width:100%;border-collapse:collapse;font-size:11px">'
   +'<thead><tr><th style="text-align:left;position:sticky;left:0;background:#fafbfc;z-index:2;min-width:108px">Team</th>'
   +days.map(function(x){
      var w=fdDow(x),off=(w===0||(w===6));
      return '<th style="min-width:62px;text-align:center;background:'+(x===today?'#EBF4FF':(off?'#F4F6F9':'#fafbfc'))+'">'
       +'<div style="font-size:9px;color:var(--muted)">'+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][w]+'</div>'
       +'<div style="font-weight:700">'+String(x).slice(8,10)+'</div></th>';}).join('')
   +'<th style="text-align:right;min-width:74px;background:#fafbfc">Total</th></tr></thead><tbody>';
  teams.forEach(function(t){
    var rowTot=0;
    h+='<tr><td style="position:sticky;left:0;background:#fff;font-weight:600;border-right:1px solid var(--border);white-space:nowrap">'
      +'<i style="display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:5px;background:'+esc(fabTeam(t).colour||'#58595B')+'"></i>'
      +esc(fabTeamName(t))+'</td>';
    days.forEach(function(x){
      var e=map[t][x]||[],kgv=e.reduce(function(s,y){return s+(+y.kg||0);},0);
      rowTot+=kgv;
      var cap=fabCapacity(t,x),pct=cap>0?kgv/cap:0;
      var w=fdDow(x),off=(w===0||(w===6&&!fabOTon(x,t)));
      var bg=off?'#F7F8FA':(pct>0.99?'#FDECEC':pct>0.7?'#FFF7ED':kgv>0?'#EFF6FF':'#fff');
      var anyActual=e.some(function(y){return y.actual;});
      var anyProv=e.some(function(y){return y.ready===false;});
      h+='<td class="fabCell" data-t="'+t+'" data-d="'+x+'" style="text-align:center;border:1px solid #EEF1F5;'
        +'background:'+bg+';cursor:'+(w===6?'pointer':'default')+'" title="'
        +esc(e.map(function(y){return (y.ref||'')+(y.mark?' '+y.mark:'')+' '+fkg(y.kg)+' kg';}).join('\n')||'nothing booked')+'">'
        +(kgv>0?'<b>'+fkg(kgv)+'</b>'+(anyActual?' ✓':'')+(anyProv?'<span style="color:#C8891A">*</span>':''):
          (off?'<span style="color:#CBD5E0">—</span>':'<span style="color:#D7DEE6">0</span>'))
        +'</td>';
    });
    h+='<td style="text-align:right;font-weight:700;background:#fafbfc">'+ton(rowTot)+' t</td></tr>';
  });
  h+='</tbody></table></div>'
   +'<div style="font-size:10.5px;color:var(--muted);margin-top:8px;line-height:1.6">'
   +fabKgDay()+' kg a team-day, '+fabKgSat()+' kg on a booked Saturday, Sundays off. '
   +'Click a Saturday cell to book or unbook that team. This is a fabrication capacity forecast, '
   +'not a delivery promise — cutting, packing and coating are not inferred from tonnage.</div>';
  return h;
}
/* ── the week, per team, in tonnes and hours ── */
function fabWeekPanel(){
  var wk=fdMonday(fabFoc()),teams=fabCalTeams();
  var h='<div class="card"><div class="card-hd"><h3>Weekly plan per team '
   +'<span style="font-weight:400;color:var(--muted);font-size:11px">'+fd(wk)+' – '+fd(fdAdd(wk,6))+'</span></h3>'
   +'<div class="card-hd-r"><button class="btn btn-sm" id="fabCardsBtn">Open the job cards</button></div></div>'
   +'<div class="tw"><table><thead><tr><th>Team</th><th>Crew</th>'
   +'<th class="num">Hours allowed</th><th class="num">Tonnage allowed</th>'
   +'<th class="num">Actual</th><th class="num">Hours booked</th>'
   +'<th class="num">Variance</th><th>Standard</th></tr></thead><tbody>';
  var tp=0,ta=0,th=0,tb=0;
  teams.forEach(function(t){
    var planKg=0,planH=0;
    for(var i=0;i<7;i++){var d=fdAdd(wk,i);planKg+=fabCapacity(t,d);planH+=fabHours(t,d);}
    var act=fabActual(t,wk,fdAdd(wk,6)),bh=fabActualHours(t,wk,fdAdd(wk,6));
    var v=act-planKg;
    tp+=planKg;ta+=act;th+=planH;tb+=bh;
    h+='<tr><td style="font-weight:600"><i style="display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:5px;background:'
      +esc(fabTeam(t).colour||'#58595B')+'"></i>'+esc(fabTeamName(t))+'</td>'
      +'<td class="mono">'+(+fabTeam(t).crew||0)+'</td>'
      +'<td class="num mono">'+planH.toFixed(0)+'</td>'
      +'<td class="num mono">'+ton(planKg)+' t</td>'
      +'<td class="num mono">'+ton(act)+' t</td>'
      +'<td class="num mono">'+(bh?bh.toFixed(0):'—')+'</td>'
      +'<td class="num mono" style="font-weight:700;color:'+(v>=0?'#2F7A4F':'#C0392B')+'">'
        +(v>=0?'+':'')+ton(v)+' t</td>'
      +'<td style="font-size:11px;color:var(--muted)">'+fabKgPerHour(t).toFixed(1)+' kg/hr</td></tr>';
  });
  h+='<tr style="background:#f7f9fc;font-weight:700"><td>Total</td><td></td>'
   +'<td class="num mono">'+th.toFixed(0)+'</td><td class="num mono">'+ton(tp)+' t</td>'
   +'<td class="num mono">'+ton(ta)+' t</td><td class="num mono">'+(tb?tb.toFixed(0):'—')+'</td>'
   +'<td class="num mono" style="color:'+(ta-tp>=0?'#2F7A4F':'#C0392B')+'">'+(ta-tp>=0?'+':'')+ton(ta-tp)+' t</td>'
   +'<td></td></tr>'
   +'</tbody></table></div>'
   +'<div style="padding:11px 15px 14px;font-size:11px;color:var(--muted);line-height:1.65">'
   +'Hours allowed is the crew multiplied by the shift length, set per team under Teams &amp; standards. '
   +'That is what makes the daily card measurable: the tonnage says what to build, the hours say what it '
   +'may cost. Actual is credited once, at fettling, against the team and the date.</div></div>';
  return h;
}
function fabStageName(r){
  if(r.delivered)return 'Delivered';
  if(r.paint==='Final'||r.paint==='Galvanised')return 'Final coating';
  if(r.paint==='Primer')return 'Primer';
  if(r.blast)return 'Sandblasted';
  if(fabDone(r))return 'Fettled';
  if(+r.fab_stage===2)return 'Welded';
  if(+r.fab_stage===1)return 'Fitted';
  if(r.packed)return 'Packed';
  if([3,4].indexOf(+r.laser)>=0&&[1,2].indexOf(+r.saw)>=0)return 'Ready to pack';
  if(+r.laser||+r.saw)return 'Cutting / nesting';
  return 'Awaiting cutting';
}
/* ── the assembly register ── */
function fabJobs(){
  var h=fabHeader();
  h+='<div class="card"><div class="card-hd"><h3>Fabrication projects</h3>'
   +'<div class="card-hd-r">'
   +'<button class="btn btn-sm" id="fabETAAll" title="Set every planned delivery date from the calendar">&#8599; Send forecast to WIP</button>'
   +'<button class="btn btn-p btn-sm" id="fabAddJob">+ Add a project</button></div></div>';
  if(!fjobs.length){
    h+='<div class="empty" style="padding:26px">No fabrication projects yet. Add one, or bring Eben’s '
      +'list across under <b>Teams &amp; standards</b>.</div></div>';
    return h;
  }
  h+='<div class="tw"><table><thead><tr><th>MM</th><th>Description</th><th>Teams</th>'
   +'<th class="num">Total</th><th class="num">Fabricated</th><th>Progress</th>'
   +'<th>Release</th><th>Forecast finish</th><th>WIP date</th><th>Labour</th><th>Actions</th>'
   +'</tr></thead><tbody>';
  var fc=window._fabFc||fabRecalc();
  fjobs.forEach(function(j){
    var R=fabRowsOf(j.id),kg=fabSum(R),dn=fabSum(R,fabDone);
    var pct=kg>0?dn/kg*100:0;
    var rel=(j.approved&&j.ordered&&j.drawing==='Done');
    var fin=fc.ends[j.job_ref]||null;
    var o=null;orders.forEach(function(x){if(sameRef(x.ref,j.job_ref))o=x;});
    var wipd=o&&o.planned_date?String(o.planned_date).slice(0,10):null;
    var drift=(fin&&wipd&&fin!==wipd);
    var F=fabFeas(j.job_ref);
    var fcol=F?FAB_FEAS_COL[F.level]:'#8A94A0';
    h+='<tr'+(j.closed?' style="opacity:.5"':'')+'>'
     +'<td class="mono" style="font-weight:700">'+esc(j.job_ref||'')+'</td>'
     +'<td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'
       +esc(j.descr||'')+'">'+esc(j.descr||'')+'</td>'
     +'<td style="font-size:10.5px">'+esc(String(j.assigned||'').split(',').filter(Boolean)
        .map(function(t){return fabTeamName(+t);}).join(', ')||'—')+'</td>'
     +'<td class="num mono">'+ton(kg)+' t</td>'
     +'<td class="num mono">'+ton(dn)+' t</td>'
     +'<td><div style="height:7px;background:#EDF2F7;border-radius:4px;overflow:hidden;min-width:70px">'
       +'<i style="display:block;height:100%;width:'+pct.toFixed(0)+'%;background:'+(pct>=100?'#2F7A4F':'#2E74B5')+'"></i></div>'
       +'<span style="font-size:10px;color:var(--muted)">'+pct.toFixed(0)+'%</span></td>'
     +'<td><span class="badge" style="background:'+(rel?'#E5F4E4':'#FFF7ED')+';color:'+(rel?'#276749':'#7B341E')+'">'
       +(rel?'Released':'Locked')+'</span></td>'
     +'<td class="mono" style="font-size:11px">'+(fin?fd(fin):'—')+'</td>'
     +'<td class="mono" style="font-size:11px'+(drift?';color:#C0392B;font-weight:700':'')+'">'
       +(wipd?fd(wipd):(o?'not set':'no order'))+(drift?' ≠':'')+'</td>'
     +'<td><span class="badge" style="background:'+fcol+'18;color:'+fcol+'" title="'+esc(F?F.why:'')+'">'
       +(F?FAB_FEAS_LBL[F.level]:'—')+'</span></td>'
     +'<td style="white-space:nowrap">'
       +'<button class="btn-g fabOpen" data-id="'+esc(j.id)+'" title="Open the assembly register">&#9998;</button>'
       +(fin&&o?' <button class="btn-g fabETA" data-ref="'+esc(j.job_ref)+'" title="Set the WIP planned date to '+fd(fin)+'" style="color:#2E74B5;font-weight:700">&#8599;</button>':'')
     +'</td></tr>';
  });
  h+='</tbody></table></div>'
   +'<div style="padding:11px 15px 14px;font-size:11px;color:var(--muted);line-height:1.65">'
   +'<b>Forecast finish</b> is where the calendar puts the job’s last kilogram. '
   +'<b>WIP date</b> is what the Work in Progress tab currently promises — a red date with ≠ means the two '
   +'disagree. <b>Labour</b> holds the hours the job is allowed, costed at the unit’s rate, against what it '
   +'was sold for.</div></div>';
  if(fabSel)h+=fabRegister(fabSel);
  return h;
}
function fabRegister(jid){
  var j=null;fjobs.forEach(function(x){if(x.id===jid)j=x;});
  if(!j)return '';
  var RW=fabRowsOf(j.id),fc=window._fabFc||fabRecalc();
  var q=(fabQ||'').toLowerCase();
  var V=RW.filter(function(r){
    if(fabRowTeam==='none'&&fabValidTeam(r.team))return false;
    if(fabRowTeam!==''&&fabRowTeam!=='none'&&String(r.team)!==fabRowTeam)return false;
    if(fabStageF&&fabStageName(r)!==fabStageF)return false;
    if(q&&((r.mark||'')+(r.descr||'')).toLowerCase().indexOf(q)<0)return false;
    return true;});
  var kg=fabSum(RW),dn=fabSum(RW,fabDone),un=fabSum(RW,function(r){return !fabDone(r)&&!fabValidTeam(r.team);});
  var F=fabFeas(j.job_ref);
  var h='<div class="card"><div class="card-hd"><h3>'+esc(j.job_ref)+' — assembly register '
   +'<span style="font-weight:400;color:var(--muted);font-size:11px">'+esc(j.descr||'')+'</span></h3>'
   +'<div class="card-hd-r">'
   +'<button class="btn btn-sm" id="fabImportRows">Import assembly list</button>'
   +'<button class="btn btn-sm" id="fabAddRow">+ Add a mark</button>'
   +'<button class="btn btn-sm" id="fabJobEdit">Project settings</button>'
   +'<button class="btn btn-sm" id="fabClose">Close</button></div></div>'
   +'<div style="padding:13px 15px 4px;display:flex;gap:9px;flex-wrap:wrap">'
   +[['Total weight',ton(kg)+' t','#1F4D78'],
     ['Fabricated',ton(dn)+' t','#2F7A4F'],
     ['Unallocated',ton(un)+' t',un?'#C8891A':'#2F7A4F'],
     ['Forecast finish',fc.ends[j.job_ref]?fd(fc.ends[j.job_ref]):'—','#2E74B5'],
     ['Hours allowed',F?F.allowed.toFixed(0):'—','#58595B'],
     ['Labour at '+(F?R0(F.rate):'—')+'/hr',F?R(F.costAllowed):'—',F?FAB_FEAS_COL[F.level]:'#58595B']]
     .map(function(t){return '<div style="flex:1 1 128px;background:#F7F9FC;border:1px solid #EDF1F5;'
       +'border-radius:8px;padding:9px 12px"><div style="font-size:9.5px;font-weight:700;color:#6B7682;'
       +'text-transform:uppercase;letter-spacing:.06em">'+t[0]+'</div>'
       +'<div class="dnum" style="font-size:17px;font-weight:700;color:'+t[2]+'">'+t[1]+'</div></div>';}).join('')
   +'</div>'
   +(F&&F.why?'<div style="margin:10px 15px 0;background:'+FAB_FEAS_COL[F.level]+'12;border:1px solid '
      +FAB_FEAS_COL[F.level]+'44;color:'+FAB_FEAS_COL[F.level]+';border-radius:8px;padding:10px 13px;'
      +'font-size:11.5px;line-height:1.6"><b>'+FAB_FEAS_LBL[F.level]+'.</b> '+esc(F.why)
      +(F.val>0?' Sold for '+R(F.val)+'.':'')
      +(F.eff?' Finished work came in at '+Math.round(F.eff*100)+'% of the hours it was allowed.':'')
      +'</div>':'')
   +'<div class="toolbar"><input id="fabQ" placeholder="Search mark or description..." value="'+esc(fabQ)+'">'
   +'<select id="fabRowTeam"><option value="">All teams</option><option value="none"'+(fabRowTeam==='none'?' selected':'')+'>Unallocated</option>'
     +fteams.map(function(t){return '<option value="'+t.idx+'"'+(String(t.idx)===fabRowTeam?' selected':'')+'>'+esc(t.name)+'</option>';}).join('')
   +'</select>'
   +'<select id="fabStageF"><option value="">All stages</option>'
     +FAB_STAGES.map(function(x){return '<option'+(fabStageF===x?' selected':'')+'>'+x+'</option>';}).join('')
   +'</select></div>'
   +'<div class="tw"><table><thead><tr><th>Mark</th><th>Description</th><th class="num">Qty</th>'
   +'<th class="num">Kg</th><th>Team</th><th>Stage</th><th>Fettled</th>'
   +'<th class="num">Hours</th><th>Actions</th></tr></thead><tbody>';
  if(!V.length)h+='<tr><td colspan="9" class="empty">Nothing matches</td></tr>';
  V.forEach(function(r){
    var st=fabStageName(r),done=fabDone(r);
    h+='<tr'+(done?' style="background:#FAFDFA"':'')+'>'
     +'<td class="mono" style="font-weight:600">'+esc(r.mark||'')+'</td>'
     +'<td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'
       +esc(r.descr||'')+'">'+esc(r.descr||'')+'</td>'
     +'<td class="num mono">'+(+r.qty||1)+'</td>'
     +'<td class="num mono">'+fkg(r.kg)+'</td>'
     +'<td style="font-size:11px">'+(fabValidTeam(r.team)
        ?'<i style="display:inline-block;width:7px;height:7px;border-radius:2px;margin-right:4px;background:'
         +esc(fabTeam(r.team).colour||'#58595B')+'"></i>'+esc(fabTeamName(r.team))
        :'<span style="color:#C05621">unallocated</span>')+'</td>'
     +'<td><span class="badge" style="background:'+(done?'#E5F4E4':'#EAF1F8')+';color:'+(done?'#276749':'#2E5C8A')+'">'
       +esc(st)+'</span></td>'
     +'<td class="mono" style="font-size:11px">'+(r.done_date?fd(r.done_date):'—')+'</td>'
     +'<td class="num mono" style="font-size:11px">'+(+r.hours?(+r.hours).toFixed(1):'—')+'</td>'
     +'<td><button class="btn-g fabRowE" data-id="'+esc(r.id)+'" title="Update this mark">&#9998;</button></td>'
     +'</tr>';
  });
  h+='</tbody></table></div>'
   +'<div style="padding:11px 15px 14px;font-size:11px;color:var(--muted);line-height:1.65">'
   +'Tonnage is credited once, at fettling, against the team that did it and the date it was done — '
   +'no double counting through the later stages. Hours are what the team actually booked, and are what '
   +'the job is judged on.</div></div>';
  return h;
}
function R0(x){return 'R'+Math.round(+x||0);}
/* ── the daily job card: tonnage to build and hours it may take ── */
function fabCards(){
  var d=fabFoc(),teams=fabCalTeams(),fc=window._fabFc||fabRecalc();
  var h=fabHeader();
  h+='<div class="card"><div class="card-hd"><h3>Daily job cards '
   +'<span style="font-weight:400;color:var(--muted);font-size:11px">'+fd(d)+'</span></h3>'
   +'<div class="card-hd-r"><button class="btn btn-sm" id="fabCPrev">&lsaquo;</button>'
   +'<input type="date" id="fabCDate" value="'+d+'" style="font-family:inherit;font-size:12px;padding:4px 8px;border:1px solid var(--border);border-radius:6px">'
   +'<button class="btn btn-sm" id="fabCNext">&rsaquo;</button>'
   +'<button class="btn btn-sm" id="fabCToday">Today</button>'
   +'<button class="btn btn-p btn-sm" id="fabCPrint">&#128196; Print the cards</button></div></div>'
   +'<div style="padding:13px 15px 15px" id="fabCardBody">';
  if(fdDow(d)===0){
    h+='<div class="empty" style="padding:24px">Sunday — no cards issued.</div>';
  }else{
    teams.forEach(function(t){
      var cap=fabCapacity(t,d),hrs=fabHours(t,d);
      var booked=(fc.map[t][d]||[]).filter(function(e){return !e.actual;});
      var card=fcards.filter(function(c){return String(c.card_date).slice(0,10)===d&&+c.team===+t;})[0]||null;
      var act=fabActual(t,d,d);
      var actH=card?(+card.actual_hours||0):0;
      var T=fabTeam(t);
      if(cap<=0&&!booked.length&&!act)return;
      var vKg=act-cap, eff=(actH>0&&hrs>0)?act/actH:null;
      h+='<div style="border:1px solid var(--border);border-left:4px solid '+esc(T.colour||'#58595B')
       +';border-radius:9px;margin-bottom:11px;overflow:hidden">'
       +'<div style="background:#FAFBFC;padding:9px 13px;border-bottom:1px solid var(--border);'
         +'display:flex;gap:12px;align-items:center;flex-wrap:wrap">'
       +'<b style="color:var(--navy)">'+esc(T.name)+'</b>'
       +'<span style="font-size:11px;color:var(--muted)">'+(+T.crew||0)+' men · '
         +(fdDow(d)===6?(+T.sat_hours||0):(+T.shift_hours||0))+' hrs each</span>'
       +'<span style="flex:1"></span>'
       +'<span style="font-size:11px"><b>'+fkg(cap)+' kg</b> allowed</span>'
       +'<span style="font-size:11px"><b>'+hrs.toFixed(0)+' hrs</b> allowed</span>'
       +'<span style="font-size:11px;color:var(--muted)">'+fabKgPerHour(t).toFixed(1)+' kg/hr standard</span>'
       +'<button class="btn btn-sm fabCardE" data-t="'+t+'" data-d="'+d+'">'
         +(card?'Update the card':'Close the card off')+'</button>'
       +'</div>'
       +'<div style="padding:10px 13px">';
      if(booked.length){
        h+='<table style="width:100%;border-collapse:collapse;font-size:11.5px">'
         +'<thead><tr style="color:var(--muted);font-size:10px;text-transform:uppercase;letter-spacing:.05em">'
         +'<th style="text-align:left;padding:3px 0">MM</th><th style="text-align:left">Mark</th>'
         +'<th style="text-align:right">Kg</th><th style="text-align:right">Hours</th>'
         +'<th style="text-align:right">Released</th></tr></thead><tbody>';
        booked.forEach(function(e){
          var kh=fabKgPerHour(t);
          h+='<tr><td class="mono" style="padding:3px 0">'+esc(e.ref||'')+'</td>'
           +'<td class="mono">'+esc(e.mark||'')+'</td>'
           +'<td class="num mono">'+fkg(e.kg)+'</td>'
           +'<td class="num mono">'+(kh>0?((+e.kg||0)/kh).toFixed(1):'—')+'</td>'
           +'<td style="text-align:right">'+(e.ready
              ?'<span style="color:#2F7A4F">yes</span>'
              :'<span style="color:#C8891A">not yet *</span>')+'</td></tr>';
        });
        h+='</tbody></table>';
      }else{
        h+='<div style="font-size:11.5px;color:#8A94A0">Nothing booked for this team on this day.</div>';
      }
      if(card||act){
        h+='<div style="margin-top:9px;padding-top:9px;border-top:1px dashed var(--border);'
          +'display:flex;gap:16px;flex-wrap:wrap;font-size:11.5px">'
         +'<span>Fettled <b>'+fkg(act)+' kg</b></span>'
         +(actH?'<span>Hours booked <b>'+actH.toFixed(1)+'</b></span>':'')
         +(card&&+card.crew?'<span>Crew on site <b>'+(+card.crew)+'</b></span>':'')
         +'<span style="color:'+(vKg>=0?'#2F7A4F':'#C0392B')+'">Variance <b>'+(vKg>=0?'+':'')+fkg(vKg)+' kg</b></span>'
         +(eff!==null?'<span style="color:'+(eff>=fabKgPerHour(t)?'#2F7A4F':'#C0392B')+'">Rate <b>'
            +eff.toFixed(1)+' kg/hr</b></span>':'')
         +(card&&card.note?'<span style="color:var(--muted)">'+esc(card.note)+'</span>':'')
         +'</div>';
      }
      h+='</div></div>';
    });
  }
  h+='</div><div style="padding:0 15px 15px;font-size:11px;color:var(--muted);line-height:1.65">'
   +'The card is the measurable: it says what the team may build and how many hours it may take. '
   +'Closing it off records what actually came back, which is what the Labour and Production reports read. '
   +'* means the mark is booked but not yet released for cutting.</div></div>';
  return h;
}
/* ── every job against what it was sold for ── */
function fabFeasPage(){
  var h=fabHeader();
  var rows=fjobs.filter(function(j){return !j.closed;}).map(function(j){return fabFeas(j.job_ref);})
    .filter(Boolean).sort(function(a,b){return (b.pct||0)-(a.pct||0);});
  h+='<div class="card"><div class="card-hd"><h3>Fabrication against the quote</h3></div>'
   +'<div class="tw"><table><thead><tr><th>MM</th><th>Client</th><th class="num">Tonnage</th>'
   +'<th class="num">Hours allowed</th><th class="num">Hours booked</th><th class="num">Labour cost</th>'
   +'<th class="num">Sold for</th><th class="num">Labour as %</th><th>Verdict</th></tr></thead><tbody>';
  if(!rows.length)h+='<tr><td colspan="9" class="empty">No fabrication projects yet</td></tr>';
  rows.forEach(function(F){
    var c=FAB_FEAS_COL[F.level];
    h+='<tr><td class="mono" style="font-weight:700">'+esc(F.ref)+'</td>'
     +'<td style="max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'
       +esc(F.o?(F.o.client||''):'')+'</td>'
     +'<td class="num mono">'+ton(F.kg)+' t</td>'
     +'<td class="num mono">'+F.allowed.toFixed(0)+'</td>'
     +'<td class="num mono">'+(F.booked?F.booked.toFixed(0):'—')+'</td>'
     +'<td class="num mono">'+R(F.costAllowed)+'</td>'
     +'<td class="num mono">'+(F.val>0?R(F.val):'—')+'</td>'
     +'<td class="num mono" style="font-weight:700;color:'+c+'">'
       +(F.pct!==null?Math.round(F.pct*100)+'%':'—')+'</td>'
     +'<td><span class="badge" style="background:'+c+'18;color:'+c+'">'+FAB_FEAS_LBL[F.level]+'</span>'
       +(F.why?'<div style="font-size:10px;color:var(--muted);margin-top:2px">'+esc(F.why)+'</div>':'')+'</td>'
     +'</tr>';
  });
  h+='</tbody></table></div>'
   +'<div style="padding:11px 15px 14px;font-size:11px;color:var(--muted);line-height:1.65">'
   +'Hours allowed comes from the tonnage at each team’s standard rate, costed at the business unit’s '
   +'recovery rate. It is held against the labour budget where one was set, otherwise against the order '
   +'value — so a job showing over 100% is spending more on labour alone than the whole job was sold for.'
   +'</div></div>';
  return h;
}
/* ── teams, standards and bringing Eben's file across ── */
function fabSetup(){
  var h='<div class="card"><div class="card-hd"><h3>Teams &amp; what a team-day is worth</h3></div>'
   +'<div class="tw"><table><thead><tr><th>Team</th><th class="num">Crew</th>'
   +'<th class="num">Weekday hrs each</th><th class="num">Saturday hrs each</th>'
   +'<th class="num">Hours a day</th><th class="num">Standard</th><th>Shift</th><th>Notes</th><th></th>'
   +'</tr></thead><tbody>';
  fteams.forEach(function(t){
    var hrs=(+t.crew||0)*(+t.shift_hours||0);
    h+='<tr><td style="font-weight:600"><i style="display:inline-block;width:8px;height:8px;border-radius:2px;'
       +'margin-right:5px;background:'+esc(t.colour||'#58595B')+'"></i>'+esc(t.name)+'</td>'
     +'<td class="num mono">'+(+t.crew||0)+'</td>'
     +'<td class="num mono">'+(+t.shift_hours||0)+'</td>'
     +'<td class="num mono">'+(+t.sat_hours||0)+'</td>'
     +'<td class="num mono" style="font-weight:700">'+hrs.toFixed(0)+'</td>'
     +'<td class="num mono">'+fabKgPerHour(+t.idx).toFixed(1)+' kg/hr</td>'
     +'<td>'+(t.night?'<span class="badge" style="background:#EDE9FE;color:#5B21B6">Night</span>':'Day')+'</td>'
     +'<td style="font-size:11px;color:var(--muted)">'+esc(t.notes||'')+'</td>'
     +'<td><button class="btn-g fabTeamE" data-id="'+esc(t.id)+'">&#9998;</button></td></tr>';
  });
  h+='</tbody></table></div>'
   +'<div style="padding:11px 15px 14px;font-size:11px;color:var(--muted);line-height:1.65">'
   +'<b>Hours a day</b> is the crew multiplied by the shift, and it is what the daily job card allows. '
   +'<b>Standard</b> is '+fabKgDay()+' kg divided by those hours — the kilograms an hour the team is held '
   +'to. Change the crew and both move.</div></div>';

  h+='<div class="card"><div class="card-hd"><h3>Production standards</h3>'
   +'<div class="card-hd-r"><button class="btn btn-sm" id="fabStdE">Change them</button></div></div>'
   +'<div style="padding:13px 15px;display:flex;gap:9px;flex-wrap:wrap">'
   +[['A team-day',fkg(fabKgDay())+' kg'],['A booked Saturday',fkg(fabKgSat())+' kg'],
     ['Weekly target per team',ton(fabWeekTarget())+' t'],['With overtime',ton(fabOTTarget())+' t']]
     .map(function(t){return '<div style="flex:1 1 150px;background:#F7F9FC;border:1px solid #EDF1F5;'
       +'border-radius:8px;padding:9px 12px"><div style="font-size:9.5px;font-weight:700;color:#6B7682;'
       +'text-transform:uppercase;letter-spacing:.06em">'+t[0]+'</div>'
       +'<div class="dnum" style="font-size:19px;font-weight:700;color:var(--navy)">'+t[1]+'</div></div>';}).join('')
   +'</div>'
   +'<div style="padding:0 15px 15px;font-size:11px;color:var(--muted);line-height:1.65">'
   +'Monday to Friday is scheduled automatically. Saturday only where a team is booked on the calendar. '
   +'Sundays are off and public holidays are not excluded automatically.</div></div>';

  var imported=pset('fab_imported','');
  h+='<div class="card"><div class="card-hd"><h3>Bring Eben’s control sheet across</h3></div>'
   +'<div style="padding:14px 15px">'
   +(imported?'<div style="background:#F0FFF4;border:1px solid #C6F6D5;color:#276749;border-radius:8px;'
      +'padding:10px 13px;font-size:11.5px;margin-bottom:12px">Already brought across on '
      +esc(imported)+'. Importing again adds anything new and leaves what is already here alone.</div>':'')
   +'<div style="font-size:12px;line-height:1.7;color:#58595B;margin-bottom:12px">'
   +'In the standalone sheet, open <b>Teams &amp; responsibilities → Data &amp; backup</b> and press '
   +'<b>Export production backup</b>. Load that file here. Projects, assembly marks, team allocations, '
   +'fabrication dates and Saturday bookings all come across. '
   +'<b>Once this is done the platform is the only place to work</b> — the standalone should be retired, '
   +'or the two will drift apart.'
   +'</div>'
   +'<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">'
   +'<label class="btn btn-p" style="cursor:pointer">Choose the backup file'
   +'<input type="file" id="fabImpFile" accept=".json,application/json" style="display:none"></label>'
   +'<span id="fabImpMsg" style="font-size:11.5px;color:var(--muted)"></span>'
   +'</div><div id="fabImpPrev"></div></div></div>';
  return h;
}
/* ── reading Eben's backup (Rev13-15, and the older Rev08-12 shape) ── */
function fabImportParse(o){
  var OLDMAP=[0,2,1,3,4,5,6];
  var legacy=!(o&&o.version>=13);
  var jobs=(o&&o.jobs)||[];
  var teams=(o&&o.teams)||[];
  var out={jobs:[],ot:[],teams:teams,legacy:legacy,marks:0,kg:0};
  var tm=function(t){
    if(t===''||t===null||t===undefined||isNaN(+t))return null;
    var n=+t;if(n<0||n>6)return null;
    return legacy?OLDMAP[n]:n;
  };
  jobs.forEach(function(j){
    var rows=(j.rows||[]).map(function(r,i){
      var st=legacy?(+r.stage||0):null;
      var row={
        mark:String(r.mark||''),descr:String(r.desc||r.descr||''),
        qty:+r.qty||1,kg:+r.kg||0,seq:i,
        team:tm(r.team),
        laser:legacy?(st>=2?3:st>=1?2:0):(+r.laser||0),
        saw:legacy?(st>=2?1:0):(+r.saw||0),
        packed:legacy?(st>=3):!!r.packed,
        fab_stage:legacy?(st>=6?3:st>=5?2:st>=4?1:0):(+r.fabStage||0),
        blast:legacy?(st>=7):!!r.blast,
        paint:legacy?(st===9?'Galvanised':st>=8?'Final':'Pending'):(r.paint||'Pending'),
        delivered:legacy?(st>=10):!!r.delivered,
        done_date:(legacy?(st>=6?(r.fab||''):''):(r.doneDate||''))||null,
        done_team:tm(legacy?(r.fabTeam!==undefined?r.fabTeam:r.team):r.doneTeam),
        hours:+r.hours||0
      };
      out.marks++;out.kg+=row.kg;
      return row;
    });
    out.jobs.push({
      job_ref:String(j.id||'').trim(),
      descr:String(j.desc||''),
      start_date:(j.start||'')||null,
      drawing:j.drawing||'Modeling',
      approved:!!j.approved,
      ordered:!!j.ordered,
      assigned:((j.assigned||[]).map(function(x){return tm(x);})
                .filter(function(x){return x!==null;}).join(', ')),
      rows:rows
    });
  });
  /* Eben's tool keeps booked Saturdays as {date: [team, team]}. An older
     backup, or one edited by hand, can hold a plain list of {date, team}
     instead, so read whichever shape turns up rather than throwing. */
  var ot=(o&&o.ot)||{};
  var push=function(d,t){var n=tm(t);
    if(n!==null&&/^\d{4}-\d{2}-\d{2}/.test(String(d||'')))
      out.ot.push({ot_date:String(d).slice(0,10),team:n});};
  if(Array.isArray(ot)){
    ot.forEach(function(x){
      if(!x||typeof x!=='object')return;
      var d=x.date||x.ot_date||x.d;
      var T=(x.team===undefined?x.teams:x.team);
      if(Array.isArray(T))T.forEach(function(t){push(d,t);});
      else push(d,T);});
  }else{
    Object.keys(ot).forEach(function(d){
      var v=ot[d];
      if(Array.isArray(v))v.forEach(function(t){push(d,t);});
      else if(v!==null&&v!==undefined&&typeof v!=='object')push(d,v);});
  }
  return out;
}
function fabImportShow(parsed){
  var el=document.getElementById('fabImpPrev');
  if(!el)return;
  var have={};fjobs.forEach(function(j){have[normRef(j.job_ref)]=1;});
  var neu=parsed.jobs.filter(function(j){return !have[normRef(j.job_ref)];});
  var dup=parsed.jobs.length-neu.length;
  el.innerHTML='<div style="margin-top:14px;border:1px solid var(--border);border-radius:9px;overflow:hidden">'
   +'<div style="background:#FAFBFC;padding:10px 13px;border-bottom:1px solid var(--border);font-size:12px">'
   +'<b>'+parsed.jobs.length+' project'+(parsed.jobs.length===1?'':'s')+'</b> · '
   +parsed.marks+' assembly marks · '+ton(parsed.kg)+' t'
   +(parsed.ot.length?' · '+parsed.ot.length+' Saturday bookings':'')
   +(parsed.legacy?' <span style="color:#C8891A">· older Rev08–12 file, team numbering corrected</span>':'')
   +'</div>'
   +'<div class="tw" style="max-height:260px"><table><thead><tr><th>MM</th><th>Description</th>'
   +'<th class="num">Marks</th><th class="num">Tonnage</th><th>On the platform</th></tr></thead><tbody>'
   +parsed.jobs.map(function(j){
      var exists=have[normRef(j.job_ref)];
      var k=j.rows.reduce(function(a,r){return a+(+r.kg||0);},0);
      return '<tr'+(exists?' style="opacity:.45"':'')+'><td class="mono" style="font-weight:700">'
       +esc(j.job_ref)+'</td><td style="max-width:230px;overflow:hidden;text-overflow:ellipsis;'
       +'white-space:nowrap">'+esc(j.descr)+'</td><td class="num mono">'+j.rows.length+'</td>'
       +'<td class="num mono">'+ton(k)+' t</td><td>'+(exists
          ?'<span style="color:#C05621">already here — skipped</span>'
          :'<span style="color:#2F7A4F">will be added</span>')+'</td></tr>';}).join('')
   +'</tbody></table></div>'
   +'<div style="padding:11px 13px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">'
   +(neu.length
     ?'<button class="btn btn-p" id="fabImpGo">Bring '+neu.length+' project'+(neu.length===1?'':'s')+' across</button>'
     :'<span style="font-size:12px;color:var(--muted)">Everything in this file is already on the platform.</span>')
   +(dup?'<span style="font-size:11px;color:var(--muted)">'+dup+' already here and left untouched</span>':'')
   +'</div></div>';
  var go2=document.getElementById('fabImpGo');
  if(go2)go2.addEventListener('click',function(){fabImportRun(neu,parsed);});
}
function fabImportRun(neu,parsed){
  var btn=document.getElementById('fabImpGo');
  if(btn){btn.disabled=true;btn.textContent='Bringing it across...';}
  var chain=Promise.resolve(),added=0,marks=0;
  neu.forEach(function(j){
    chain=chain.then(function(){
      return dbPost('fab_jobs',{job_ref:j.job_ref,descr:j.descr,start_date:j.start_date,
        drawing:j.drawing,approved:j.approved,ordered:j.ordered,assigned:j.assigned,
        created_by:(cUser&&cUser.name)||''})
      .then(function(){return dbGetAll('fab_jobs');})
      .then(function(all){
        var mine=null;(all||[]).forEach(function(x){if(sameRef(x.job_ref,j.job_ref))mine=x;});
        if(!mine||!j.rows.length)return null;
        var body=j.rows.map(function(r){
          return Object.assign({},r,{fab_job_id:mine.id,job_ref:j.job_ref,
            updated_by:(cUser&&cUser.name)||''});});
        marks+=body.length;added++;
        return dbPost('fab_rows',body);
      });
    });
  });
  /* Saturday bookings, only the ones not already there */
  chain=chain.then(function(){
    var want=parsed.ot.filter(function(o){
      return !fot.some(function(x){return String(x.ot_date).slice(0,10)===o.ot_date&&+x.team===+o.team;});});
    if(!want.length)return null;
    return dbPost('fab_ot',want.map(function(o){
      return {ot_date:o.ot_date,team:o.team,booked_by:(cUser&&cUser.name)||''};})).catch(function(){});
  });
  /* team names as Eben had them */
  chain=chain.then(function(){
    var notes=parsed.teams||[];
    var ch=Promise.resolve();
    notes.forEach(function(n,i){
      if(!n)return;
      var t=null;fteams.forEach(function(x){if(+x.idx===i)t=x;});
      if(t&&!t.notes)ch=ch.then(function(){
        return dbPatch('fab_teams','id=eq.'+t.id,{notes:String(n)}).catch(function(){});});
    });
    return ch;
  });
  chain.then(function(){
    var k='fab_imported',v=fd(td())+' by '+((cUser&&cUser.name)||'');
    var has=psettings.some(function(x){return x.k===k;});
    return (has?dbPatch('platform_settings','k=eq.'+k,{v:v})
               :dbPost('platform_settings',{k:k,v:v})).catch(function(){});
  })
  .then(function(){
    logAudit('fabrication control imported','fabrication','',
      added+' projects, '+marks+' assembly marks');
    return Promise.all([loadFab(),loadEU()]);
  })
  .then(function(){
    toast(added+' project'+(added===1?'':'s')+' and '+marks+' marks brought across','s');
    fabPage='jobs';go('planner');
  })
  .catch(function(e){
    if(btn){btn.disabled=false;btn.textContent='Bring them across';}
    toast(e.message,'e');});
}
/* ── forms ── */
function oFabJob(id){
  var j=null;fjobs.forEach(function(x){if(x.id===id)j=x;});
  j=j||{drawing:'Modeling',start_date:td(),assigned:''};
  var sel=String(j.assigned||'').split(',').map(function(x){return x.trim();}).filter(Boolean);
  var live=orders.filter(wipIsLive).sort(function(a,b){return (a.ref||'')<(b.ref||'')?-1:1;});
  openM('<div class="mtitle">'+(id?'Project settings':'Add a fabrication project')+'</div>'
   +'<div class="f2"><div class="mfr"><label>MM number</label>'
   +(id?'<input value="'+esc(j.job_ref||'')+'" disabled>'
       :'<select id="fjRef"><option value="">Choose the job...</option>'
        +live.map(function(o){return '<option value="'+esc(o.ref)+'">'+esc(o.ref)+' · '+esc(o.client||'')+'</option>';}).join('')
        +'</select>')+'</div>'
   +'<div class="mfr"><label>Earliest fabrication date</label>'
   +'<input type="date" id="fjStart" value="'+esc(String(j.start_date||td()).slice(0,10))+'"></div></div>'
   +'<div class="mfr"><label>Description</label><input id="fjDesc" value="'+esc(j.descr||'')+'"></div>'
   +'<div class="f2"><div class="mfr"><label>Drawing status</label>'
   +'<select id="fjDraw">'+FAB_DRAW.map(function(x){return '<option'+(j.drawing===x?' selected':'')+'>'+x+'</option>';}).join('')+'</select></div>'
   +'<div class="mfr"><label>Material</label><select id="fjOrd">'
   +'<option value="0"'+(j.ordered?'':' selected')+'>Not ordered</option>'
   +'<option value="1"'+(j.ordered?' selected':'')+'>Ordered</option></select></div></div>'
   +'<div class="mfr"><label>Client approval</label><select id="fjApp">'
   +'<option value="0"'+(j.approved?'':' selected')+'>Not passed</option>'
   +'<option value="1"'+(j.approved?' selected':'')+'>Passed</option></select></div>'
   +'<div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:11px 13px;margin-bottom:12px">'
   +'<div style="font-size:10px;font-weight:700;color:var(--navy);text-transform:uppercase;letter-spacing:.07em;margin-bottom:8px">Teams on this project</div>'
   +'<div style="display:flex;flex-wrap:wrap;gap:9px">'
   +fteams.map(function(t){return '<label class="inline" style="font-size:11.5px"><input type="checkbox" class="fjT" value="'
      +t.idx+'"'+(sel.indexOf(String(t.idx))>=0?' checked':'')+'> '+esc(t.name)+'</label>';}).join('')
   +'</div></div>'
   +(id?'<div class="mfr"><label>Project state</label><select id="fjCl">'
      +'<option value="0"'+(j.closed?'':' selected')+'>Live</option>'
      +'<option value="1"'+(j.closed?' selected':'')+'>Closed</option></select></div>':'')
   +'<div class="mfoot"><button class="btn" id="fjCan">Cancel</button>'
   +'<button class="btn btn-p" id="fjGo">Save</button></div>');
  document.getElementById('fjCan').addEventListener('click',closeM);
  document.getElementById('fjGo').addEventListener('click',function(){
    var ref=id?j.job_ref:gv('fjRef');
    if(!ref){toast('Choose the MM number this is for','e');return;}
    var body={job_ref:ref,descr:gv('fjDesc'),start_date:gv('fjStart')||null,
      drawing:gv('fjDraw'),approved:gv('fjApp')==='1',ordered:gv('fjOrd')==='1',
      assigned:Array.prototype.slice.call(document.querySelectorAll('.fjT:checked'))
        .map(function(c){return c.value;}).join(', '),
      updated_by:(cUser&&cUser.name)||'',updated_at:new Date().toISOString()};
    if(id)body.closed=(gv('fjCl')==='1');
    (id?dbPatch('fab_jobs','id=eq.'+id,body)
       :dbPost('fab_jobs',Object.assign({created_by:(cUser&&cUser.name)||''},body)))
    .then(function(){logAudit(id?'fabrication project updated':'fabrication project added','fabrication',ref,'');
      return loadFab();})
    .then(function(){closeM();go('planner');toast('Saved','s');})
    .catch(function(e){toast(e.message,'e');});});
}
function oFabRow(id){
  var r=null;frows.forEach(function(x){if(x.id===id)r=x;});
  if(!r)return;
  openM('<div class="mtitle">'+esc(r.mark||'mark')+' — '+esc(r.job_ref||'')+'</div>'
   +'<div style="background:#f4f6f9;border-radius:8px;padding:10px 13px;margin-bottom:12px;font-size:12px;line-height:1.7">'
   +esc(r.descr||'')+'<br><b>'+fkg(r.kg)+' kg</b> · qty '+(+r.qty||1)
   +(fabValidTeam(r.team)?' · '+esc(fabTeamName(r.team)):' · unallocated')+'</div>'
   +'<div class="f2"><div class="mfr"><label>Team carrying it</label><select id="frT">'
   +'<option value="">Unallocated</option>'
   +fteams.map(function(t){return '<option value="'+t.idx+'"'+(String(r.team)===String(t.idx)?' selected':'')+'>'+esc(t.name)+'</option>';}).join('')
   +'</select></div>'
   +'<div class="mfr"><label>Weight (kg)</label><input type="text" inputmode="decimal" id="frKg" value="'+(+r.kg||0)+'"></div></div>'
   +'<div class="f2"><div class="mfr"><label>Laser</label><select id="frL">'
   +[[0,'Not cut'],[2,'Nested'],[3,'Cut']].map(function(x){return '<option value="'+x[0]+'"'+(+r.laser===x[0]?' selected':'')+'>'+x[1]+'</option>';}).join('')
   +'</select></div><div class="mfr"><label>Band saw</label><select id="frS">'
   +[[0,'Not cut'],[1,'Cut']].map(function(x){return '<option value="'+x[0]+'"'+(+r.saw===x[0]?' selected':'')+'>'+x[1]+'</option>';}).join('')
   +'</select></div></div>'
   +'<div class="f2"><div class="mfr"><label>Packed</label><select id="frP">'
   +'<option value="0"'+(r.packed?'':' selected')+'>No</option><option value="1"'+(r.packed?' selected':'')+'>Yes</option></select></div>'
   +'<div class="mfr"><label>Fabrication</label><select id="frF">'
   +[[0,'Not started'],[1,'Fitted'],[2,'Welded'],[3,'Fettled']].map(function(x){return '<option value="'+x[0]+'"'+(+r.fab_stage===x[0]?' selected':'')+'>'+x[1]+'</option>';}).join('')
   +'</select></div></div>'
   +'<div style="background:#EBF4FF;border:1px solid #BEE3F8;border-radius:8px;padding:11px 13px;margin-bottom:12px">'
   +'<div style="font-size:10px;font-weight:700;color:#2C5282;text-transform:uppercase;letter-spacing:.07em;margin-bottom:7px">Credited at fettling</div>'
   +'<div class="f2"><div class="mfr"><label>Date fettled</label>'
   +'<input type="date" id="frD" value="'+esc(String(r.done_date||'').slice(0,10))+'"></div>'
   +'<div class="mfr"><label>Hours actually booked</label>'
   +'<input type="text" inputmode="decimal" step="0.5" id="frH" value="'+(+r.hours||'')+'"></div></div>'
   +'<div style="font-size:11px;color:#2C5282;line-height:1.55">The tonnage counts once, here. The hours are '
   +'what this mark is judged on against the '+( fabValidTeam(r.team)?fabKgPerHour(r.team).toFixed(1):'team')+' kg/hr standard.</div></div>'
   +'<div class="f2"><div class="mfr"><label>Sandblasted</label><select id="frB">'
   +'<option value="0"'+(r.blast?'':' selected')+'>No</option><option value="1"'+(r.blast?' selected':'')+'>Yes</option></select></div>'
   +'<div class="mfr"><label>Paint</label><select id="frPa">'
   +FAB_PAINT.map(function(x){return '<option'+(r.paint===x?' selected':'')+'>'+x+'</option>';}).join('')
   +'</select></div></div>'
   +'<div class="mfr"><label>Delivered</label><select id="frDl">'
   +'<option value="0"'+(r.delivered?'':' selected')+'>No</option><option value="1"'+(r.delivered?' selected':'')+'>Yes</option></select></div>'
   +'<div class="mfoot"><button class="btn btn-d" id="frDel">Delete</button>'
   +'<button class="btn" id="frCan">Cancel</button><button class="btn btn-p" id="frGo">Save</button></div>');
  document.getElementById('frCan').addEventListener('click',closeM);
  document.getElementById('frDel').addEventListener('click',function(){
    cfm('Delete '+(r.mark||'this mark'),'It comes off the project and its tonnage with it.',function(){
      dbDel('fab_rows','id=eq.'+id).then(function(){return loadFab();})
      .then(function(){closeM();go('planner');toast('Deleted','s');})
      .catch(function(e){toast(e.message,'e');});});});
  document.getElementById('frGo').addEventListener('click',function(){
    var fs=gvn('frF'),dd2=gv('frD');
    if(fs===3&&!dd2){toast('A fettled mark needs the date it was done','e');return;}
    var body={team:gv('frT')===''?null:gvn('frT'),kg:gvn('frKg'),
      laser:gvn('frL'),saw:gvn('frS'),packed:gv('frP')==='1',fab_stage:fs,
      blast:gv('frB')==='1',paint:gv('frPa'),delivered:gv('frDl')==='1',
      done_date:fs===3?(dd2||null):null,
      done_team:fs===3?(gv('frT')===''?null:gvn('frT')):null,
      hours:gvn('frH'),
      updated_by:(cUser&&cUser.name)||'',updated_at:new Date().toISOString()};
    dbPatch('fab_rows','id=eq.'+id,body)
    .then(function(){logAudit('assembly updated','fabrication',r.job_ref||'',
       (r.mark||'')+' → '+gv('frF'));return loadFab();})
    .then(function(){
      closeM();go('planner');toast('Saved','s');
      /* the forecast has moved, so offer the WIP the new date */
      var fin=fabRecalc().ends[r.job_ref];
      var o=null;orders.forEach(function(x){if(sameRef(x.ref,r.job_ref))o=x;});
      if(fin&&o&&String(o.planned_date||'').slice(0,10)!==fin){
        cfm('The forecast finish has moved',
          esc(r.job_ref)+' now finishes '+fd(fin)+(o.planned_date?', not '+fd(o.planned_date):'')
          +'. Update the planned delivery date on the WIP?',
          function(){fabPushETA(r.job_ref);});
      }
    })
    .catch(function(e){toast(e.message,'e');});});
}
function oFabTeam(id){
  var t=null;fteams.forEach(function(x){if(x.id===id)t=x;});
  if(!t)return;
  openM('<div class="mtitle">'+esc(t.name)+'</div>'
   +'<div class="f2"><div class="mfr"><label>Team leader</label><input id="ftN" value="'+esc(t.name)+'"></div>'
   +'<div class="mfr"><label>Men on the team</label><input type="text" inputmode="decimal" id="ftC" value="'+(+t.crew||0)+'"></div></div>'
   +'<div class="f2"><div class="mfr"><label>Hours each, Monday to Friday</label>'
   +'<input type="text" inputmode="decimal" step="0.5" id="ftH" value="'+(+t.shift_hours||0)+'"></div>'
   +'<div class="mfr"><label>Hours each on a booked Saturday</label>'
   +'<input type="text" inputmode="decimal" step="0.5" id="ftS" value="'+(+t.sat_hours||0)+'"></div></div>'
   +'<div class="mfr"><label>Notes</label><input id="ftNo" value="'+esc(t.notes||'')+'"></div>'
   +'<div class="f2"><div class="mfr"><label>Shift</label><select id="ftNi">'
   +'<option value="0"'+(t.night?'':' selected')+'>Day</option>'
   +'<option value="1"'+(t.night?' selected':'')+'>Night</option></select></div>'
   +'<div class="mfr"><label>On the floor</label><select id="ftA">'
   +'<option value="1"'+(t.active!==false?' selected':'')+'>Yes</option>'
   +'<option value="0"'+(t.active===false?' selected':'')+'>No</option></select></div></div>'
   +'<div id="ftCalc" style="background:#f4f6f9;border-radius:8px;padding:11px 13px;font-size:12px;line-height:1.7"></div>'
   +'<div class="mfoot"><button class="btn" id="ftCan">Cancel</button>'
   +'<button class="btn btn-p" id="ftGo">Save</button></div>');
  var calc=function(){
    var c=gvn('ftC'),h=gvn('ftH'),tot=c*h;
    document.getElementById('ftCalc').innerHTML=
      '<b>'+tot.toFixed(0)+' hours a day</b> allowed on the job card ('+c+' men × '+h+' hours).<br>'
      +'At '+fkg(fabKgDay())+' kg a day that is a standard of <b>'
      +(tot>0?(fabKgDay()/tot).toFixed(1):'—')+' kg an hour</b>.';
  };
  ['ftC','ftH'].forEach(function(i){document.getElementById(i).addEventListener('input',calc);});
  calc();
  document.getElementById('ftCan').addEventListener('click',closeM);
  document.getElementById('ftGo').addEventListener('click',function(){
    dbPatch('fab_teams','id=eq.'+id,{name:gv('ftN').trim()||t.name,crew:gvn('ftC'),
      shift_hours:gvn('ftH'),sat_hours:gvn('ftS'),notes:gv('ftNo'),
      night:gv('ftNi')==='1',active:gv('ftA')==='1',
      updated_by:(cUser&&cUser.name)||'',updated_at:new Date().toISOString()})
    .then(function(){return loadFab();})
    .then(function(){closeM();go('planner');toast('Saved','s');})
    .catch(function(e){toast(e.message,'e');});});
}
function oFabCard(t,d){
  var c=fcards.filter(function(x){return String(x.card_date).slice(0,10)===d&&+x.team===+t;})[0]||null;
  var fc=window._fabFc||fabRecalc();
  var cap=fabCapacity(t,d),hrs=fabHours(t,d),act=fabActual(t,d,d);
  var marks=(fc.map[t][d]||[]).filter(function(e){return !e.actual;})
    .map(function(e){return (e.ref||'')+' '+(e.mark||'');}).join(', ');
  openM('<div class="mtitle">'+esc(fabTeamName(t))+' — '+fd(d)+'</div>'
   +'<div style="background:#f4f6f9;border-radius:8px;padding:11px 13px;margin-bottom:12px;font-size:12px;line-height:1.8">'
   +'Allowed: <b>'+fkg(cap)+' kg</b> in <b>'+hrs.toFixed(0)+' hours</b> '
   +'(standard '+fabKgPerHour(t).toFixed(1)+' kg/hr)<br>'
   +'Fettled against this day so far: <b>'+fkg(act)+' kg</b>'
   +(marks?'<br><span style="color:var(--muted);font-size:11px">'+esc(marks)+'</span>':'')+'</div>'
   +'<div class="f2"><div class="mfr"><label>Hours actually worked</label>'
   +'<input type="text" inputmode="decimal" step="0.5" id="fcH" value="'+(c?(+c.actual_hours||''):'')+'"></div>'
   +'<div class="mfr"><label>Men who turned up</label>'
   +'<input type="text" inputmode="decimal" id="fcC" value="'+(c?(+c.crew||''):(+fabTeam(t).crew||''))+'"></div></div>'
   +'<div class="mfr"><label>Note for the morning meeting</label>'
   +'<textarea id="fcN" placeholder="e.g. crane down from 10h00, two men on another job">'+esc(c?(c.note||''):'')+'</textarea></div>'
   +'<div class="mfoot"><button class="btn" id="fcCan">Cancel</button>'
   +'<button class="btn btn-p" id="fcGo">Close the card off</button></div>');
  document.getElementById('fcCan').addEventListener('click',closeM);
  document.getElementById('fcGo').addEventListener('click',function(){
    var body={card_date:d,team:+t,plan_kg:cap,plan_hours:hrs,actual_kg:act,
      actual_hours:gvn('fcH'),crew:gvn('fcC'),marks:marks,note:gv('fcN'),
      closed_by:(cUser&&cUser.name)||'',closed_at:new Date().toISOString()};
    (c?dbPatch('fab_cards','id=eq.'+c.id,body)
      :dbPost('fab_cards',Object.assign({issued_by:(cUser&&cUser.name)||''},body)))
    .then(function(){logAudit('job card closed','fabrication',fabTeamName(t),
       fd(d)+' · '+fkg(act)+' kg in '+(gvn('fcH'))+' hrs');return loadFab();})
    .then(function(){closeM();go('planner');toast('Card closed off','s');})
    .catch(function(e){toast(e.message,'e');});});
}
/* ══════════════════════════════════════════════════════════════════════════
   FABRICATION FIGURES FOR THE REPORTS
   The fabrication tab is where the work is recorded; these read it back so
   the month-end reports, the break-even page and the WIP summary all run off
   the same numbers instead of each keeping its own.
   ══════════════════════════════════════════════════════════════════════════ */

/* every mark fettled inside one calendar month */
function fabDoneIn(y,m){
  return frows.filter(function(r){
    var d=String(r.done_date||'').slice(0,10);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;
    return +d.slice(0,4)===+y && (+d.slice(5,7)-1)===+m;
  });
}

/* the month, per team: tonnage out, hours booked, hours the standard allowed */
function fabMonth(y,m){
  var R=fabDoneIn(y,m);
  var T={};
  fteams.forEach(function(t){
    T[t.idx]={idx:t.idx,name:t.name,crew:+t.crew||0,night:!!t.night,
      kg:0,hours:0,allowed:0,marks:0,jobs:{}};
  });
  var loose={idx:null,name:'Not allocated',crew:0,night:false,
             kg:0,hours:0,allowed:0,marks:0,jobs:{}};
  R.forEach(function(r){
    var t=(r.done_team!==null&&r.done_team!==undefined&&T[r.done_team])?T[r.done_team]
         :(fabValidTeam(r.team)&&T[r.team])?T[r.team]:loose;
    var kgh=fabValidTeam(t.idx)?fabKgPerHour(t.idx):0;
    t.kg+=(+r.kg||0);
    t.hours+=(+r.hours||0);
    t.allowed+=kgh>0?((+r.kg||0)/kgh):0;
    t.marks++;
    t.jobs[r.job_ref]=(t.jobs[r.job_ref]||0)+(+r.kg||0);
  });
  var list=fteams.map(function(t){return T[t.idx];});
  if(loose.marks)list.push(loose);
  var tot=list.reduce(function(a,t){
    a.kg+=t.kg;a.hours+=t.hours;a.allowed+=t.allowed;a.marks+=t.marks;return a;},
    {kg:0,hours:0,allowed:0,marks:0});
  tot.kgPerHour=tot.hours>0?tot.kg/tot.hours:0;
  tot.eff=tot.hours>0?tot.allowed/tot.hours:null;   /* 1.0 = on the standard */
  /* the month's calendar capacity, so tonnage can be read against what the
     shop could physically have produced rather than only against a target */
  var cap=0,dim=new Date(y,+m+1,0).getDate();
  for(var d=1;d<=dim;d++){
    var ds=y+'-'+String(+m+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');
    fteams.forEach(function(t){if(t.active!==false)cap+=fabCapacity(t.idx,ds);});
  }
  tot.capacity=cap;
  tot.ofCapacity=cap>0?tot.kg/cap:null;
  return {teams:list,total:tot,rows:R,year:+y,month:+m};
}

/* the same month split by business unit, through each mark's MM number */
function fabMonthBU(y,m){
  var R=fabDoneIn(y,m),out={};
  var put=function(bu,kg,hrs,alw){
    if(!out[bu])out[bu]={bu:bu,kg:0,hours:0,allowed:0,marks:0,jobs:{}};
    out[bu].kg+=kg;out[bu].hours+=hrs;out[bu].allowed+=alw;out[bu].marks++;
  };
  R.forEach(function(r){
    var o=null;orders.forEach(function(x){if(sameRef(x.ref,r.job_ref))o=x;});
    var bu=(o&&o.bu)||'Fabrication';
    var t=(r.done_team!==null&&r.done_team!==undefined)?+r.done_team
         :(fabValidTeam(r.team)?+r.team:null);
    var kgh=fabValidTeam(t)?fabKgPerHour(t):0;
    put(bu,+r.kg||0,+r.hours||0,kgh>0?((+r.kg||0)/kgh):0);
    out[bu].jobs[r.job_ref]=1;
  });
  return Object.keys(out).map(function(k){
    var x=out[k];
    x.jobCount=Object.keys(x.jobs).length;
    x.rate=(BU_RATES[x.bu]||BU_RATES['Fabrication']||0);
    x.costBooked=x.hours*x.rate;
    x.costAllowed=x.allowed*x.rate;
    x.eff=x.hours>0?x.allowed/x.hours:null;
    x.kgPerHour=x.hours>0?x.kg/x.hours:0;
    return x;}).sort(function(a,b){return b.kg-a.kg;});
}

/* every live fabrication job, with its forecast and its labour verdict —
   what the WIP summary and the break-even page both want */
function fabLiveFeas(){
  return fjobs.filter(function(j){return !j.closed;})
    .map(function(j){return fabFeas(j.job_ref);})
    .filter(function(f){return !!f;})
    .sort(function(a,b){return (b.worst||0)-(a.worst||0);});
}

/* what fabrication has absorbed and earned this month, for break-even */
function fabBEP(y,m){
  var BU=fabMonthBU(y,m);
  var labour=BU.reduce(function(a,x){return a+x.costBooked;},0);
  var allowed=BU.reduce(function(a,x){return a+x.costAllowed;},0);
  return {labour:labour,allowed:allowed,slip:labour-allowed,
          kg:BU.reduce(function(a,x){return a+x.kg;},0),bus:BU};
}

/* a small inline bar chart, used on the dashboard and in the reports */
function fabBars(rows,opt){
  opt=opt||{};
  var max=0;rows.forEach(function(r){if(Math.abs(+r.v||0)>max)max=Math.abs(+r.v||0);});
  if(!(max>0))max=1;
  return '<div style="display:flex;flex-direction:column;gap:'+(opt.gap||7)+'px">'
   +rows.map(function(r){
     var w=Math.round(Math.abs(+r.v||0)/max*100);
     return '<div style="display:flex;align-items:center;gap:9px">'
      +'<div style="flex:0 0 '+(opt.labelW||104)+'px;font-size:11px;color:'+(opt.labelCol||'#58595B')
      +';overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+esc(r.k)+'">'+esc(r.k)+'</div>'
      +'<div style="flex:1;background:'+(opt.track||'#EEF2F6')+';border-radius:5px;height:'+(opt.h||13)+'px;'
      +'position:relative;min-width:0"><div style="background:'+(r.c||'#2E74B5')+';width:'+w+'%;'
      +'height:100%;border-radius:5px"></div></div>'
      +'<div class="dnum" style="flex:0 0 '+(opt.valW||74)+'px;text-align:right;font-size:11.5px;'
      +'font-weight:700;color:'+(r.c||'#1F4D78')+'">'+r.t+'</div></div>';}).join('')
   +'</div>';
}

var plTab='schedule';
function rPlanner(){
  var nav='<div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:14px;border-bottom:2px solid var(--border)">'
   +[['schedule','Job schedule'],['fab','Fabrication control']].map(function(t){
      var on=(plTab===t[0]);
      return '<button class="btn btn-sm plTab" data-t="'+t[0]+'" style="border-radius:7px 7px 0 0;margin-bottom:-2px;'
       +(on?'background:var(--navy);color:#fff;border-color:var(--navy);font-weight:600'
           :'background:#EAF1F8;color:#2E5C8A;border-color:transparent')+'">'+t[1]+'</button>';}).join('')
   +'</div>';
  if(plTab==='fab')return nav+fabSubNav()+fabRender();
  return nav+rPlannerSchedule();
}
function fabRender(){
  if(fabPage==='jobs')return fabJobs();
  if(fabPage==='cards')return fabCards();
  if(fabPage==='feas')return fabFeasPage();
  if(fabPage==='setup')return fabSetup();
  return fabCalendar();
}
function rPlannerSchedule(){
  return '<div class="card"><div class="card-hd"><h3>Planner &mdash; job schedule</h3><div class="card-hd-r">'
  +'<button class="btn btn-sm" id="plWeekBtn" style="'+(plView==='week'?'background:var(--navy);color:#fff;border-color:var(--navy)':'')+'">Week view</button>'
  +'<button class="btn btn-sm" id="plMonthBtn" style="'+(plView==='month'?'background:var(--navy);color:#fff;border-color:var(--navy)':'')+'">Month view</button>'
  +'<button class="btn btn-sm" id="plExpandBtn">&#9660; Expand all</button>'
  +'<button class="btn btn-sm" id="plCollapseBtn">&#9654; Collapse all</button>'
  +'<button class="btn btn-p btn-sm" id="plAddBtn">+ Add job to planner</button>'
  +'</div></div>'
  +'<div id="plBody"></div></div>';
}

// ── JOB STAGES ───────────────────────────────────────────────────────────────
var DEFAULT_STAGES=['Draughting','Procurement','Saw','Laser','Fit up','Weld','Fettle','Sandblast','Paint','QC','Delivery'];

function stageLibrary(){
  var lib=DEFAULT_STAGES.slice();
  planr.forEach(function(p){
    var st=p.stages?JSON.parse(p.stages):[];
    st.forEach(function(s){if(s.name&&lib.indexOf(s.name)<0)lib.push(s.name);});
  });
  return lib;
}

function getStages(it){
  if(!it||!it.stages)return [];
  try{var s=JSON.parse(it.stages);return Array.isArray(s)?s:[];}catch(e){return [];}
}

// Add n working days (Mon-Sat) to a date
function addWork(d,n){
  var x=new Date(d.getTime());
  var added=0;
  if(n<=0)return x;
  while(added<n-1){
    x=pAdd(x,1);
    if(x.getDay()!==0)added++;
  }
  return x;
}
function nextWork(d){
  var x=pAdd(d,1);
  while(x.getDay()===0)x=pAdd(x,1);
  return x;
}

// Recalculate the chain: each stage starts after its predecessor unless pinned
function chainStages(stages,jobStart){
  var cur=pDate(jobStart)||new Date();
  while(cur.getDay()===0)cur=pAdd(cur,1);
  stages.forEach(function(s,i){
    var dur=Math.max(0,+s.dur||0);
    if(s.pinned&&s.start){
      var ps=pDate(s.start);
      if(ps)cur=ps;
    }
    s.start=pISO(cur);
    if(dur===0){s.finish=pISO(cur);}
    else{
      var fin=addWork(cur,dur);
      s.finish=pISO(fin);
      cur=nextWork(fin);
    }
  });
  return stages;
}

function jobSpan(it){
  var st=getStages(it);
  if(!st.length)return {start:it.start_date,finish:it.finish_date};
  var mn=null,mx=null;
  st.forEach(function(s){
    var a=pDate(s.start),b=pDate(s.finish);
    if(a&&(!mn||a<mn))mn=a;
    if(b&&(!mx||b>mx))mx=b;
  });
  return {start:mn?pISO(mn):it.start_date,finish:mx?pISO(mx):it.finish_date};
}

function stagePct(it){
  var st=getStages(it);
  if(!st.length)return null;
  var totDur=0,doneDur=0;
  st.forEach(function(s){
    var d=Math.max(+s.dur||0,0.5);
    totDur+=d;
    doneDur+=d*((+s.pct||0)/100);
  });
  return totDur>0?Math.round(doneDur/totDur*100):0;
}

// ── STAGE EDITOR ─────────────────────────────────────────────────────────────
var _stageBuf=[],_stageItemId=null;
var plOpen={};

function oStages(id){
  var it=null;for(var i=0;i<planr.length;i++){if(planr[i].id===id){it=planr[i];break;}}
  if(!it)return;
  _stageItemId=id;
  _stageBuf=getStages(it);
  if(!_stageBuf.length){
    _stageBuf=[];
  }
  var o=plannerOrder(it.job_ref);
  openM('<div class="mtitle">Job plan &mdash; '+it.job_ref+'</div>'
  +'<style>#mov .mbox{max-width:760px}</style>'
  +'<div style="background:#f4f6f9;border-radius:6px;padding:9px 12px;font-size:11px;color:#718096;margin-bottom:12px">'+(o?o.client+' &nbsp;|&nbsp; '+o.bu+' &nbsp;|&nbsp; '+R(+o.order_val||0):it.job_ref)+'</div>'
  +'<div class="f2"><div class="mfr"><label>Job start date</label><input type="date" id="stJobStart" value="'+(it.start_date||td())+'" onchange="stageRecalc()"></div><div class="mfr"><label>Assigned to</label><input id="stAssign" value="'+(it.assigned_to||'')+'"></div></div>'
  +'<div style="display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap">'
  +'<button class="btn btn-sm" id="stAddBtn">+ Add stage</button>'
  +'<button class="btn btn-sm" id="stTemplateBtn">&#9776; Load standard sequence</button>'
  +'<span style="margin-left:auto;font-size:11px;color:#718096;align-self:center">Durations in working days (Mon&ndash;Sat)</span>'
  +'</div>'
  +'<div id="stageTable"></div>'
  +'<div id="stageSummary" style="background:#f8fafc;border:2px solid var(--navy);border-radius:8px;padding:11px 13px;margin:11px 0;font-size:12px"></div>'
  +'<div class="mfoot"><button class="btn" id="stCancel">Cancel</button><button class="btn" id="stPrintBtn">&#128438; Print plan</button><button class="btn btn-p" id="stSave">Save job plan</button></div>');

  renderStageTable();
  document.getElementById('stCancel').addEventListener('click',closeM);
  document.getElementById('stAddBtn').addEventListener('click',function(){stageAdd();});
  document.getElementById('stTemplateBtn').addEventListener('click',function(){
    if(_stageBuf.length&&!confirm('Replace the current stages with the standard sequence?'))return;
    _stageBuf=DEFAULT_STAGES.map(function(n){return {name:n,dur:1,pct:0,who:'',pinned:false,start:'',finish:''};});
    stageRecalc();
  });
  document.getElementById('stPrintBtn').addEventListener('click',function(){printJobPlan(id,_stageBuf,gv('stJobStart'),gv('stAssign'));});
  document.getElementById('stSave').addEventListener('click',function(){
    stageRecalc(true);
    var span=_stageBuf.length?(function(){
      var mn=null,mx=null;
      _stageBuf.forEach(function(s){var a=pDate(s.start),b=pDate(s.finish);if(a&&(!mn||a<mn))mn=a;if(b&&(!mx||b>mx))mx=b;});
      return {s:mn?pISO(mn):gv('stJobStart'),f:mx?pISO(mx):gv('stJobStart')};
    })():{s:gv('stJobStart'),f:it.finish_date||gv('stJobStart')};
    dbPatch('planner_items','id=eq.'+id,{stages:JSON.stringify(_stageBuf),start_date:span.s,finish_date:span.f,assigned_to:gv('stAssign')})
    .then(function(){closeM();return loadAll();}).then(function(){go('planner');setTimeout(renderPlanner,60);toast('Job plan saved','s');}).catch(function(e){toast(e.message,'e');});
  });
}

function stageAdd(){
  _stageBuf.push({name:'',dur:1,pct:0,who:'',pinned:false,start:'',finish:''});
  stageRecalc();
}

function stageDel(i){_stageBuf.splice(i,1);stageRecalc();}
function stageMove(i,dir){
  var j=dir==='up'?i-1:i+1;
  if(j<0||j>=_stageBuf.length)return;
  var t=_stageBuf[i];_stageBuf[i]=_stageBuf[j];_stageBuf[j]=t;
  stageRecalc();
}

function stageRecalc(silent){
  // Read current field values back into the buffer
  document.querySelectorAll('.st-name').forEach(function(el,i){if(_stageBuf[i])_stageBuf[i].name=el.value;});
  document.querySelectorAll('.st-dur').forEach(function(el,i){if(_stageBuf[i])_stageBuf[i].dur=num(el.value)||0;});
  document.querySelectorAll('.st-pct').forEach(function(el,i){if(_stageBuf[i])_stageBuf[i].pct=Math.min(100,Math.max(0,num(el.value)||0));});
  document.querySelectorAll('.st-who').forEach(function(el,i){if(_stageBuf[i])_stageBuf[i].who=el.value;});
  document.querySelectorAll('.st-start').forEach(function(el,i){
    if(!_stageBuf[i])return;
    var orig=el.getAttribute('data-orig')||'';
    if(el.value&&orig&&el.value!==orig){_stageBuf[i].pinned=true;_stageBuf[i].start=el.value;}
  });
  chainStages(_stageBuf,gv('stJobStart'));
  if(!silent)renderStageTable();
}

function stageUnpin(i){
  if(_stageBuf[i]){_stageBuf[i].pinned=false;stageRecalc();}
}

function renderStageTable(){
  var host=document.getElementById('stageTable');
  if(!host)return;
  var lib=stageLibrary();
  var dl='<datalist id="stageLib">'+lib.map(function(n){return '<option value="'+n+'">';}).join('')+'</datalist>';
  var emps=lrates.filter(function(r){return r.active;}).map(function(r){return '<option value="'+r.emp_name+'">';}).join('');

  if(!_stageBuf.length){
    host.innerHTML=dl+'<div style="border:1px dashed var(--border);border-radius:8px;padding:22px;text-align:center;color:#a0aec0;font-size:12px">No stages yet &mdash; click <strong>+ Add stage</strong> or load the standard sequence.</div>';
    updateStageSummary();
    return;
  }

  var rows=_stageBuf.map(function(s,i){
    var pinIcon=s.pinned?' <button class="btn-g" style="padding:0 2px;color:#d97706;font-size:11px" onclick="stageUnpin('+i+')" title="Date pinned — click to release">&#128204;</button>':'';
    return '<tr>'
    +'<td style="padding:4px 2px;text-align:center;width:32px"><button class="btn-g" style="padding:0 2px;font-size:10px" onclick="stageMove('+i+',\'up\')">&#9650;</button><button class="btn-g" style="padding:0 2px;font-size:10px" onclick="stageMove('+i+',\'down\')">&#9660;</button></td>'
    +'<td style="padding:4px 3px;min-width:150px"><input class="st-name" list="stageLib" value="'+(s.name||'')+'" onchange="stageRecalc()" placeholder="Stage name" style="width:100%;font-size:13px;font-weight:500;padding:6px 8px;border:1px solid var(--border);border-radius:4px"></td>'
    +'<td style="padding:4px 3px;width:54px"><input type="text" inputmode="decimal" class="st-dur" value="'+(s.dur||0)+'" min="0" onchange="stageRecalc()" style="width:100%;font-size:13px;font-weight:600;padding:6px 4px;border:1px solid var(--border);border-radius:4px;text-align:center"></td>'
    +'<td style="padding:4px 3px;width:132px;white-space:nowrap"><input type="date" class="st-start" data-orig="'+(s.start||'')+'" value="'+(s.start||'')+'" onchange="stageRecalc()" style="width:112px;font-size:11px;padding:5px 4px;border:1px solid '+(s.pinned?'#fcd34d':'var(--border)')+';border-radius:4px;background:'+(s.pinned?'#fffbeb':'#fff')+'">'+pinIcon+'</td>'
    +'<td style="padding:4px 3px;width:78px;font-family:monospace;font-size:12px;color:#4a5568;text-align:center;font-weight:600">'+(s.finish?s.finish.split('-').reverse().slice(0,2).join('/'):'—')+'</td>'
    +'<td style="padding:4px 3px;width:112px"><input class="st-who" list="stEmpLib" value="'+(s.who||'')+'" onchange="stageRecalc()" placeholder="Who" style="width:100%;font-size:12px;padding:6px 8px;border:1px solid var(--border);border-radius:4px"></td>'
    +'<td style="padding:4px 3px;width:56px"><input type="text" inputmode="decimal" class="st-pct" value="'+(s.pct||0)+'" min="0" max="100" onchange="stageRecalc()" style="width:100%;font-size:12px;padding:6px 4px;border:1px solid var(--border);border-radius:4px;text-align:center"></td>'
    +'<td style="padding:4px 2px;width:26px;text-align:center"><button class="btn-d" style="padding:2px 3px" onclick="stageDel('+i+')">&#10005;</button></td>'
    +'</tr>';
  }).join('');

  host.innerHTML=dl+'<datalist id="stEmpLib">'+emps+'</datalist>'
  +'<div style="border:1px solid var(--border);border-radius:8px;overflow:hidden">'
  +'<table style="width:100%;border-collapse:collapse;font-size:11px">'
  +'<thead><tr style="background:#fafbfc">'
  +'<th style="padding:7px 2px;font-size:9px;color:#718096;text-transform:uppercase;letter-spacing:.05em;border-bottom:1px solid var(--border);width:32px">Seq</th>'
  +'<th style="padding:7px;font-size:9px;color:#718096;text-transform:uppercase;letter-spacing:.05em;text-align:left;border-bottom:1px solid var(--border);min-width:150px">Stage</th>'
  +'<th style="padding:7px 3px;font-size:9px;color:#718096;text-transform:uppercase;letter-spacing:.05em;border-bottom:1px solid var(--border);width:54px">Days</th>'
  +'<th style="padding:7px 3px;font-size:9px;color:#718096;text-transform:uppercase;letter-spacing:.05em;border-bottom:1px solid var(--border);width:132px">Start</th>'
  +'<th style="padding:7px 3px;font-size:9px;color:#718096;text-transform:uppercase;letter-spacing:.05em;border-bottom:1px solid var(--border);width:78px">Finish</th>'
  +'<th style="padding:7px 3px;font-size:9px;color:#718096;text-transform:uppercase;letter-spacing:.05em;border-bottom:1px solid var(--border);width:112px">Who</th>'
  +'<th style="padding:7px 3px;font-size:9px;color:#718096;text-transform:uppercase;letter-spacing:.05em;border-bottom:1px solid var(--border);width:56px">%</th>'
  +'<th style="border-bottom:1px solid var(--border);width:26px"></th>'
  +'</tr></thead><tbody>'+rows+'</tbody></table></div>';
  updateStageSummary();
}

function updateStageSummary(){
  var el=document.getElementById('stageSummary');
  if(!el)return;
  if(!_stageBuf.length){el.innerHTML='<span style="color:#718096">Add stages to build the job plan.</span>';return;}
  var mn=null,mx=null,totDur=0,doneDur=0;
  _stageBuf.forEach(function(s){
    var a=pDate(s.start),b=pDate(s.finish);
    if(a&&(!mn||a<mn))mn=a;
    if(b&&(!mx||b>mx))mx=b;
    var d=Math.max(+s.dur||0,0.5);
    totDur+=d;doneDur+=d*((+s.pct||0)/100);
  });
  var span=(mn&&mx)?pDiff(mn,mx)+1:0;
  var pct=totDur>0?Math.round(doneDur/totDur*100):0;
  el.innerHTML='<div style="display:flex;justify-content:space-between;margin-bottom:3px"><span style="color:#718096">Stages</span><strong class="mono">'+_stageBuf.length+'</strong></div>'
  +'<div style="display:flex;justify-content:space-between;margin-bottom:3px"><span style="color:#718096">Job window</span><strong class="mono">'+(mn?fd(pISO(mn)):'—')+' &rarr; '+(mx?fd(pISO(mx)):'—')+'</strong></div>'
  +'<div style="display:flex;justify-content:space-between;margin-bottom:3px"><span style="color:#718096">Calendar span</span><strong class="mono">'+span+' days</strong></div>'
  +'<div style="display:flex;justify-content:space-between;font-weight:700"><span>Progress</span><strong class="mono" style="color:'+(pct>=100?'#276749':pct>=50?'#d97706':'#718096')+'">'+pct+'%</strong></div>';
}

// ── PRINT JOB PLAN ───────────────────────────────────────────────────────────
function printJobPlan(id,stages,jobStart,assign){
  var it=null;for(var i=0;i<planr.length;i++){if(planr[i].id===id){it=planr[i];break;}}
  if(!it)return;
  var o=plannerOrder(it.job_ref);
  stages=stages||getStages(it);
  if(!stages.length){toast('No stages to print','e');return;}

  var mn=null,mx=null;
  stages.forEach(function(s){
    var a=pDate(s.start),b=pDate(s.finish);
    if(a&&(!mn||a<mn))mn=a;
    if(b&&(!mx||b>mx))mx=b;
  });
  var span=pDiff(mn,mx)+1;
  var totDur=0,doneDur=0;
  stages.forEach(function(s){var d=Math.max(+s.dur||0,0.5);totDur+=d;doneDur+=d*((+s.pct||0)/100);});
  var overall=totDur>0?Math.round(doneDur/totDur*100):0;

  var CW=760;
  var rows=stages.map(function(s,i){
    var a=pDate(s.start),b=pDate(s.finish);
    var off=a?pDiff(mn,a):0;
    var len=(a&&b)?pDiff(a,b)+1:1;
    var left=(off/span)*CW, w=Math.max(4,(len/span)*CW);
    return '<tr>'
    +'<td class="c">'+(i+1)+'</td>'
    +'<td><strong>'+(s.name||'&mdash;')+'</strong></td>'
    +'<td class="c">'+(s.dur||0)+'</td>'
    +'<td class="c mono">'+(s.start?fd(s.start):'&mdash;')+'</td>'
    +'<td class="c mono">'+(s.finish?fd(s.finish):'&mdash;')+'</td>'
    +'<td>'+(s.who||'&mdash;')+'</td>'
    +'<td class="c">'+(s.pct||0)+'%</td>'
    +'<td class="bar"><div class="track"><div class="seg" style="left:'+left+'px;width:'+w+'px"><div class="fill" style="width:'+(s.pct||0)+'%"></div></div></div></td>'
    +'</tr>';
  }).join('');

  // Month scale
  var scale='';
  var cur=new Date(mn.getTime());
  var groups=[];
  while(cur<=mx){
    var k=cur.getFullYear()+'-'+cur.getMonth();
    if(!groups.length||groups[groups.length-1].k!==k)groups.push({k:k,label:['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][cur.getMonth()],n:1});
    else groups[groups.length-1].n++;
    cur=pAdd(cur,1);
  }
  groups.forEach(function(g){
    scale+='<div style="width:'+((g.n/span)*CW)+'px;border-right:1px solid #ccc;font-size:8px;color:#666;padding:2px 3px;overflow:hidden;white-space:nowrap">'+g.label+'</div>';
  });

  var html='<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Job Plan '+it.job_ref+'</title><style>'
  +'*{box-sizing:border-box;margin:0;padding:0}'
  +'body{font-family:Arial,sans-serif;font-size:10px;color:#000;padding:18px}'
  +'.hd{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #0f1923;padding-bottom:10px;margin-bottom:12px}'
  +'.co{font-size:15px;font-weight:700;color:#0f1923}'
  +'.sub{font-size:9px;color:#718096;margin-top:2px}'
  +'.dt{font-size:20px;font-weight:700;color:#0f1923;text-align:right}'
  +'.dr{font-size:9px;color:#718096;text-align:right;margin-top:2px}'
  +'.st{background:#0f1923;color:#fff;font-weight:700;font-size:10px;padding:4px 8px;margin:10px 0 5px;letter-spacing:.05em;text-transform:uppercase}'
  +'.g4{display:grid;grid-template-columns:1fr 1fr 1fr 1fr;border:1px solid #ccc}'
  +'.f{padding:5px 8px;border-right:1px solid #ccc}'
  +'.f:last-child{border-right:none}'
  +'.fl{font-size:8px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.04em;margin-bottom:2px}'
  +'.fv{font-size:11px;font-weight:600}'
  +'table{width:100%;border-collapse:collapse;font-size:9px;margin-top:4px}'
  +'th{background:#0f1923;color:#fff;padding:5px 6px;text-align:left;font-size:8px;text-transform:uppercase;letter-spacing:.04em}'
  +'th.c,td.c{text-align:center}'
  +'td{padding:5px 6px;border-bottom:1px solid #e2e8f0;vertical-align:middle}'
  +'tr:nth-child(even) td{background:#f9fafb}'
  +'.mono{font-family:monospace}'
  +'.bar{width:'+CW+'px;padding:4px 0!important}'
  +'.track{position:relative;height:13px;width:'+CW+'px;background:#f0f2f5;border-radius:3px}'
  +'.seg{position:absolute;top:0;height:13px;background:#c8d8ee;border:1px solid #2E5FA3;border-radius:3px;overflow:hidden}'
  +'.fill{height:100%;background:#2E5FA3;opacity:.85}'
  +'.scale{display:flex;width:'+CW+'px;margin-left:0;border-bottom:1px solid #ccc}'
  +'.sign{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:16px}'
  +'.sb{border:1px solid #ccc;padding:9px;border-radius:4px}'
  +'.sl{border-bottom:1px solid #333;margin:18px 0 3px;height:1px}'
  +'.ft{margin-top:14px;padding-top:7px;border-top:1px solid #ccc;display:flex;justify-content:space-between;font-size:8px;color:#718096}'
  +'@page{size:A4 landscape;margin:10mm}'
  +'</style></head><body>'
  +'<div class="hd"><div><div class="co">Mine Minerals Supplies &amp; Services</div><div class="sub">Rustenburg &middot; 066 212 2225 &middot; info@mineminerals.co.za</div></div>'
  +'<div><div class="dt">JOB PLAN</div><div class="dr">'+it.job_ref+' &middot; Rev 00</div></div></div>'
  +'<div class="st">Job details</div>'
  +'<div class="g4">'
  +'<div class="f"><div class="fl">Job number</div><div class="fv">'+it.job_ref+'</div></div>'
  +'<div class="f"><div class="fl">Client</div><div class="fv">'+(o?o.client:'&mdash;')+'</div></div>'
  +'<div class="f"><div class="fl">Business unit</div><div class="fv">'+(o?o.bu:'&mdash;')+'</div></div>'
  +'<div class="f"><div class="fl">Order value</div><div class="fv">'+(o?R(+o.order_val||0):'&mdash;')+'</div></div>'
  +'</div>'
  +'<div class="g4">'
  +'<div class="f"><div class="fl">Planned start</div><div class="fv">'+fd(pISO(mn))+'</div></div>'
  +'<div class="f"><div class="fl">Planned finish</div><div class="fv">'+fd(pISO(mx))+'</div></div>'
  +'<div class="f"><div class="fl">Duration</div><div class="fv">'+span+' calendar days</div></div>'
  +'<div class="f"><div class="fl">Responsible</div><div class="fv">'+(assign||it.assigned_to||'&mdash;')+'</div></div>'
  +'</div>'
  +'<div class="st">Programme &mdash; '+stages.length+' stages &middot; '+overall+'% complete</div>'
  +'<table><thead><tr>'
  +'<th class="c" style="width:22px">#</th><th style="width:110px">Stage</th><th class="c" style="width:36px">Days</th>'
  +'<th class="c" style="width:62px">Start</th><th class="c" style="width:62px">Finish</th>'
  +'<th style="width:80px">Responsible</th><th class="c" style="width:34px">%</th>'
  +'<th><div class="scale">'+scale+'</div></th>'
  +'</tr></thead><tbody>'+rows+'</tbody></table>'
  +'<div class="st">Sign-off</div>'
  +'<div class="sign">'
  +'<div class="sb"><div class="fl">Planner</div><div class="sl"></div><div class="fl">Signature &nbsp;&nbsp; Date: ______________</div></div>'
  +'<div class="sb"><div class="fl">Operations Manager</div><div class="sl"></div><div class="fl">Signature &nbsp;&nbsp; Date: ______________</div></div>'
  +'</div>'
  +'<div class="ft"><span>Mine Minerals Supplies &amp; Services &middot; Job Plan &middot; '+it.job_ref+'</span><span>Printed: '+new Date().toLocaleDateString('en-ZA')+'</span></div>'
  +'<script>window.onload=function(){window.print();}<\/script>'
  +'</body></html>';

  var w=window.open('','_blank');
  if(w){w.document.write(html);w.document.close();}
  else toast('Allow popups to print','e');
}

function renderPlanner(){
  var host=document.getElementById('plBody');
  if(!host)return;
  var items=planr.slice();
  if(buScoped()){
    items=items.filter(function(it){var o=plannerOrder(it.job_ref);return o&&(inMyBUs(o.bu));});
  }
  if(!items.length){host.innerHTML='<div class="empty">No jobs on the planner yet &mdash; click <strong>+ Add job to planner</strong> to start scheduling.</div>';return;}

  var today=new Date();today.setHours(0,0,0,0);

  // Determine date range
  var minD=null,maxD=null;
  items.forEach(function(it){
    var sp=jobSpan(it);
    var s=pDate(sp.start),f=pDate(sp.finish);
    if(s&&(!minD||s<minD))minD=s;
    if(f&&(!maxD||f>maxD))maxD=f;
    if(s&&(!maxD||s>maxD))maxD=s;
  });
  if(!minD)minD=pAdd(today,-3);
  if(!maxD)maxD=pAdd(today,21);
  if(today<minD)minD=today;
  if(today>maxD)maxD=today;
  minD=pAdd(minD,-2);maxD=pAdd(maxD,4);

  var ROW=36,LEFTW=560;
  var cols=[],colW;
  if(plView==='week'){
    colW=30;
    var c=new Date(minD.getTime());
    while(c<=maxD){cols.push(new Date(c.getTime()));c=pAdd(c,1);}
  }else{
    colW=44;
    var w=pMonday(minD);
    while(w<=maxD){cols.push(new Date(w.getTime()));w=pAdd(w,7);}
  }
  var totalW=cols.length*colW;

  function colIndexFor(d){
    if(plView==='week')return pDiff(minD,d);
    return Math.floor(pDiff(pMonday(minD),d)/7);
  }

  // ── Timeline header ──
  var monthBar='',dayBar='';
  var mGroups=[];
  cols.forEach(function(d,i){
    var key=d.getFullYear()+'-'+d.getMonth();
    if(!mGroups.length||mGroups[mGroups.length-1].key!==key)mGroups.push({key:key,label:['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]+' '+d.getFullYear(),n:1});
    else mGroups[mGroups.length-1].n++;
  });
  mGroups.forEach(function(g){
    monthBar+='<div style="width:'+(g.n*colW)+'px;flex-shrink:0;border-right:1px solid var(--border);font-size:10px;font-weight:700;color:var(--navy);padding:3px 6px;white-space:nowrap;overflow:hidden;background:#fafbfc">'+g.label+'</div>';
  });
  cols.forEach(function(d){
    var isWknd=plView==='week'&&(d.getDay()===0);
    var isToday=plView==='week'&&d.getTime()===today.getTime();
    var lbl=plView==='week'?d.getDate():d.getDate()+'/'+(d.getMonth()+1);
    dayBar+='<div style="width:'+colW+'px;flex-shrink:0;border-right:1px solid #eef1f5;text-align:center;font-size:9px;padding:4px 0;'
    +(isToday?'background:#fffbeb;font-weight:700;color:#92400e;':isWknd?'background:#f7fafc;color:#a0aec0;':'color:#718096;')+'">'+lbl+'</div>';
  });

  // ── Rows ──
  var leftRows='',ganttRows='';
  items.forEach(function(it,idx){
    var o=plannerOrder(it.job_ref);
    var bu=o?o.bu:'';
    var client=o?o.client:(it.job_ref==='NO_ORDER'?'—':'');
    var col=buColour(bu);
    var sp=jobSpan(it);
    var s=pDate(sp.start),f=pDate(sp.finish);
    var days=(s&&f)?pDiff(s,f)+1:0;
    var stg=getStages(it);
    var sPct=stagePct(it);
    var pct=sPct!==null?sPct:plannerPct(it);
    var late=f&&f<today&&pct<100;
    var zebra=idx%2?'background:#fbfcfd;':'';

    leftRows+='<div style="display:flex;align-items:center;height:'+ROW+'px;border-bottom:1px solid #f0f2f5;'+zebra+'">'
    +'<div style="width:52px;flex-shrink:0;text-align:center;display:flex;gap:1px;justify-content:center">'
    +'<button class="btn-g" style="padding:0 3px;font-size:11px;line-height:1" data-id="'+it.id+'" data-action="plUp" title="Move up">&#9650;</button>'
    +'<button class="btn-g" style="padding:0 3px;font-size:11px;line-height:1" data-id="'+it.id+'" data-action="plDown" title="Move down">&#9660;</button>'
    +'</div>'
    +'<div style="width:86px;flex-shrink:0;font-family:monospace;font-size:11px;font-weight:600;color:var(--navy);overflow:hidden;white-space:nowrap">'
    +(stg.length?'<button class="btn-g" style="padding:0 3px;font-size:10px;color:#718096" data-id="'+it.id+'" data-action="plToggle" title="'+(plOpen[it.id]?'Collapse':'Expand')+' stages">'+(plOpen[it.id]?'&#9660;':'&#9654;')+'</button>':'<span style="display:inline-block;width:15px"></span>')
    +it.job_ref+'</div>'
    +'<div style="width:118px;flex-shrink:0;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding-right:6px" title="'+client+'">'+client+'</div>'
    +'<div style="width:96px;flex-shrink:0"><span style="background:'+col+';color:#fff;font-size:9px;font-weight:700;padding:2px 6px;border-radius:10px;white-space:nowrap">'+(bu||'—')+'</span></div>'
    +'<div style="width:104px;flex-shrink:0;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding-right:6px" title="'+(it.assigned_to||'')+'">'+(it.assigned_to||'<span style="color:#cbd5e0">Unassigned</span>')+'</div>'
    +'<div style="width:40px;flex-shrink:0;text-align:center;font-family:monospace;font-size:11px">'+(days||'—')+(stg.length?'<div style="font-size:8px;color:#a0aec0">'+stg.length+' stg</div>':'')+'</div>'
    +'<div style="width:44px;flex-shrink:0;text-align:center;font-family:monospace;font-size:11px;font-weight:700;color:'+(pct>=100?'#276749':pct>=50?'#d97706':'#718096')+'">'+pct+'%</div>'
    +'<div style="width:52px;flex-shrink:0;text-align:center;white-space:nowrap">'
    +'<button class="btn-g" style="padding:2px 2px" data-id="'+it.id+'" data-action="plStages" title="Job plan / stages">&#9776;</button>'
    +'<button class="btn-g" style="padding:2px 2px" data-id="'+it.id+'" data-action="plEdit">&#9998;</button>'
    +'<button class="btn-d" style="padding:2px 2px" data-id="'+it.id+'" data-action="plDel">&#10005;</button>'
    +'</div></div>';

    var bar='';
    if(s&&f){
      var si=colIndexFor(s),ei=colIndexFor(f);
      var left,width;
      if(plView==='week'){left=si*colW;width=Math.max(colW,(ei-si+1)*colW);}
      else{left=si*colW;width=Math.max(colW,(ei-si+1)*colW);}
      // When collapsed, draw each stage as a segment inside the job bar
      var segs='';
      if(stg.length&&!plOpen[it.id]){
        stg.forEach(function(sg){
          var gs=pDate(sg.start),gf=pDate(sg.finish);
          if(!gs||!gf)return;
          var gi=colIndexFor(gs),ge=colIndexFor(gf);
          var gl=gi*colW-left, gw=Math.max(3,(ge-gi+1)*colW);
          var done=(+sg.pct||0)>=100;
          segs+='<div style="position:absolute;left:'+gl+'px;top:0;width:'+gw+'px;height:100%;border-right:1px solid #fff;background:'+col+';opacity:'+(done?'.9':(+sg.pct||0)>0?'.55':'.18')+'" title="'+(sg.name||'')+' — '+(sg.dur||0)+'d — '+(sg.pct||0)+'%"></div>';
        });
      }
      bar='<div style="position:absolute;left:'+left+'px;top:7px;width:'+width+'px;height:22px;background:'+col+'22;border:1.5px solid '+(late?'#c53030':col)+';border-radius:5px;overflow:hidden" title="'+it.job_ref+' — '+days+' days — '+pct+'%">'
      +(segs||'<div style="width:'+pct+'%;height:100%;background:'+col+';opacity:.85"></div>')
      +'<div style="position:absolute;inset:0;display:flex;align-items:center;padding:0 6px;font-size:9px;font-weight:700;color:'+(pct>45?'#fff':'#2d3748')+';white-space:nowrap;overflow:hidden;text-shadow:0 0 3px rgba(255,255,255,.7)">'+(it.assigned_to||it.job_ref)+'</div>'
      +'</div>';
    }
    ganttRows+='<div style="position:relative;height:'+ROW+'px;border-bottom:1px solid #f0f2f5;'+zebra+'">'+bar+'</div>';
    // Stage sub-rows
    if(stg.length&&plOpen[it.id]){
      stg.forEach(function(sg){
        var ss=pDate(sg.start),sf=pDate(sg.finish);
        leftRows+='<div style="display:flex;align-items:center;height:26px;border-bottom:1px solid #f4f6f9;background:#fcfdfe">'
        +'<div style="width:52px;flex-shrink:0"></div>'
        +'<div style="width:86px;flex-shrink:0;font-size:10px;color:#a0aec0;padding-left:8px">&#8627;</div>'
        +'<div style="width:214px;flex-shrink:0;font-size:11px;color:#4a5568;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+(sg.name||'\u2014')+'</div>'
        +'<div style="width:104px;flex-shrink:0;font-size:10px;color:#718096;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+(sg.who||'')+'</div>'
        +'<div style="width:40px;flex-shrink:0;text-align:center;font-family:monospace;font-size:10px;color:#718096">'+(sg.dur||0)+'</div>'
        +'<div style="width:44px;flex-shrink:0;text-align:center;font-family:monospace;font-size:10px;color:'+((+sg.pct||0)>=100?'#276749':'#a0aec0')+'">'+(sg.pct||0)+'%</div>'
        +'<div style="width:52px;flex-shrink:0"></div></div>';
        var sbar='';
        if(ss&&sf){
          var ssi=colIndexFor(ss),sei=colIndexFor(sf);
          var sl=ssi*colW, sw=Math.max(colW*0.5,(sei-ssi+1)*colW);
          sbar='<div style="position:absolute;left:'+sl+'px;top:6px;width:'+sw+'px;height:14px;background:'+col+'1a;border:1px solid '+col+'66;border-radius:3px;overflow:hidden" title="'+(sg.name||'')+' — '+(sg.dur||0)+'d — '+(sg.pct||0)+'%">'
          +'<div style="width:'+(sg.pct||0)+'%;height:100%;background:'+col+';opacity:.7"></div>'
          +'<div style="position:absolute;inset:0;display:flex;align-items:center;padding:0 4px;font-size:8px;font-weight:600;color:#2d3748;white-space:nowrap;overflow:hidden">'+(sg.name||'')+'</div></div>';
        }
        ganttRows+='<div style="position:relative;height:26px;border-bottom:1px solid #f4f6f9;background:#fcfdfe">'+sbar+'</div>';
      });
    }
  });

  // Today marker
  var todayLine='';
  if(today>=minD&&today<=maxD){
    var tl=plView==='week'?colIndexFor(today)*colW+colW/2:colIndexFor(today)*colW+(pDiff(pMonday(today),today)/7)*colW;
    todayLine='<div style="position:absolute;left:'+tl+'px;top:0;bottom:0;width:2px;background:#e53e3e;z-index:3;pointer-events:none"></div>';
  }

  // ── Capacity strip ──
  var busInUse=[];
  items.forEach(function(it){var o=plannerOrder(it.job_ref);if(o&&o.bu&&busInUse.indexOf(o.bu)<0)busInUse.push(o.bu);});
  var capLeft='',capRight='';
  busInUse.forEach(function(bu){
    capLeft+='<div style="display:flex;align-items:center;height:26px;border-bottom:1px solid #f0f2f5;padding-left:10px"><span style="background:'+buColour(bu)+';color:#fff;font-size:9px;font-weight:700;padding:2px 6px;border-radius:10px">'+bu+'</span></div>';
    var cells='';
    cols.forEach(function(d){
      var n=0;
      items.forEach(function(it){
        var o=plannerOrder(it.job_ref);
        if(!o||o.bu!==bu)return;
        var s=pDate(it.start_date),f=pDate(it.finish_date);
        if(!s||!f)return;
        if(plView==='week'){if(d>=s&&d<=f)n++;}
        else{var we=pAdd(d,6);if(s<=we&&f>=d)n++;}
      });
      var bg=n===0?'transparent':n===1?buColour(bu)+'33':n===2?buColour(bu)+'77':buColour(bu);
      cells+='<div style="width:'+colW+'px;flex-shrink:0;border-right:1px solid #f4f6f9;height:26px;display:flex;align-items:center;justify-content:center;background:'+bg+';font-size:9px;font-weight:700;color:'+(n>2?'#fff':'#4a5568')+'">'+(n||'')+'</div>';
    });
    capRight+='<div style="display:flex;height:26px;border-bottom:1px solid #f0f2f5">'+cells+'</div>';
  });

  host.innerHTML=
  '<div style="display:flex;align-items:center;gap:14px;padding:9px 14px;background:#fcfcfd;border-bottom:1px solid var(--border);font-size:11px;color:#718096;flex-wrap:wrap">'
  +'<span><span style="display:inline-block;width:20px;height:8px;background:#2E5FA3;border-radius:2px;vertical-align:middle"></span> Bar fill = % complete</span>'
  +'<span><span style="display:inline-block;width:2px;height:12px;background:#e53e3e;vertical-align:middle"></span> Today</span>'
  +'<span><span style="display:inline-block;width:12px;height:10px;border:1.5px solid #c53030;border-radius:2px;vertical-align:middle"></span> Overdue</span>'
  +'<span style="margin-left:auto">'+items.length+' job'+(items.length!==1?'s':'')+' scheduled</span>'
  +'</div>'
  +'<div style="overflow-y:auto;max-height:560px">'
  +'<div style="display:flex;min-width:100%">'
  // LEFT
  +'<div style="width:'+LEFTW+'px;flex-shrink:0;border-right:2px solid var(--border);background:#fff;position:sticky;left:0;z-index:2">'
  +'<div style="height:22px;background:#fafbfc;border-bottom:1px solid var(--border)"></div>'
  +'<div style="display:flex;align-items:center;height:'+ROW+'px;background:#fafbfc;border-bottom:2px solid var(--border);font-size:9px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em">'
  +'<div style="width:52px;flex-shrink:0;text-align:center">Seq</div>'
  +'<div style="width:86px;flex-shrink:0">Job #</div>'
  +'<div style="width:118px;flex-shrink:0">Client</div>'
  +'<div style="width:96px;flex-shrink:0">BU</div>'
  +'<div style="width:104px;flex-shrink:0">Assigned</div>'
  +'<div style="width:40px;flex-shrink:0;text-align:center">Days</div>'
  +'<div style="width:44px;flex-shrink:0;text-align:center">%</div>'
  +'<div style="width:52px;flex-shrink:0;text-align:center">Edit</div>'
  +'</div>'
  +leftRows
  +(busInUse.length?'<div style="height:28px;display:flex;align-items:center;padding-left:10px;background:#f4f6f9;border-top:2px solid var(--border);border-bottom:1px solid var(--border);font-size:9px;font-weight:700;color:#718096;text-transform:uppercase;letter-spacing:.05em">BU load</div>'+capLeft:'')
  +'</div>'
  // RIGHT
  +'<div style="flex:1;overflow-x:auto" id="plScroll">'
  +'<div style="width:'+totalW+'px;position:relative">'
  +todayLine
  +'<div style="display:flex;height:22px;border-bottom:1px solid var(--border)">'+monthBar+'</div>'
  +'<div style="display:flex;height:'+ROW+'px;background:#fafbfc;border-bottom:2px solid var(--border);align-items:center">'+dayBar+'</div>'
  +ganttRows
  +(busInUse.length?'<div style="height:28px;background:#f4f6f9;border-top:2px solid var(--border);border-bottom:1px solid var(--border)"></div>'+capRight:'')
  +'</div></div>'
  +'</div></div>';
}

function oPlannerAdd(){
  var onPlanner=planr.map(function(p){return p.job_ref;});
  var avail=orders.filter(function(o){return !o.invoiced&&o.status!=='Completed'&&o.status!=='Cancelled'&&onPlanner.indexOf(o.ref)<0;});
  if(buScoped())avail=avail.filter(function(o){return inMyBUs(o.bu);});
  if(!avail.length){toast('No unscheduled open jobs available','i');return;}
  var opts=avail.map(function(o){return '<option value="'+o.ref+'">'+o.ref+' — '+o.client+' ('+o.bu+')</option>';}).join('');
  var empList=lrates.filter(function(r){return r.active;}).map(function(r){return '<option value="'+r.emp_name+'">';}).join('');

  openM('<div class="mtitle">Add job to planner</div>'
  +'<div class="mfr"><label>Job (MM Number)</label><select id="plJob">'+opts+'</select></div>'
  +'<div class="mfr"><label>Assign to</label><input id="plAssign" list="plEmpList" placeholder="Name of person responsible"><datalist id="plEmpList">'+empList+'</datalist></div>'
  +'<div class="f2"><div class="mfr"><label>Start date</label><input type="date" id="plStart" value="'+td()+'" oninput="plCalcDays()"></div><div class="mfr"><label>Finish date</label><input type="date" id="plFinish" oninput="plCalcDays()"></div></div>'
  +'<div style="background:#f4f6f9;border-radius:6px;padding:9px 12px;font-size:11px;color:#718096;margin-bottom:11px">Duration: <strong id="plDays" style="color:var(--navy)">—</strong></div>'
  +'<div class="mfr"><label>Notes</label><input id="plNotes" placeholder="Optional"></div>'
  +'<div class="mfoot"><button class="btn" id="plCancel">Cancel</button><button class="btn btn-p" id="plSave">Add to planner</button></div>');

  document.getElementById('plCancel').addEventListener('click',closeM);
  document.getElementById('plSave').addEventListener('click',function(){
    var s=gv('plStart'),f=gv('plFinish');
    if(!s||!f){toast('Please set both start and finish dates','e');return;}
    if(pDate(f)<pDate(s)){toast('Finish date cannot be before start date','e');return;}
    var maxSeq=planr.reduce(function(m,p){return Math.max(m,+p.seq||0);},0);
    dbPost('planner_items',{job_ref:gv('plJob'),assigned_to:gv('plAssign'),start_date:fmtD(s),finish_date:fmtD(f),progress_override:-1,seq:maxSeq+1,notes:gv('plNotes')})
    .then(function(){closeM();return loadAll();}).then(function(){go('planner');setTimeout(renderPlanner,60);toast('Added to planner','s');}).catch(function(e){toast(e.message,'e');});
  });
}

function plCalcDays(){
  var s=pDate(gv('plStart')),f=pDate(gv('plFinish'));
  var el=document.getElementById('plDays');
  if(!el)return;
  if(s&&f&&f>=s){var d=pDiff(s,f)+1;el.textContent=d+' day'+(d!==1?'s':'');}
  else el.textContent='—';
}

function oPlannerEdit(id){
  var it=null;for(var i=0;i<planr.length;i++){if(planr[i].id===id){it=planr[i];break;}}
  if(!it)return;
  var o=plannerOrder(it.job_ref);
  var autoP=plannerAutoPct(it.job_ref);
  var ov=+it.progress_override;
  var hasOv=!isNaN(ov)&&ov>=0;
  var empList=lrates.filter(function(r){return r.active;}).map(function(r){return '<option value="'+r.emp_name+'">';}).join('');

  openM('<div class="mtitle">Edit planner entry — '+it.job_ref+'</div>'
  +'<div style="background:#f4f6f9;border-radius:6px;padding:9px 12px;font-size:11px;color:#718096;margin-bottom:13px">'+(o?o.client+' &nbsp;|&nbsp; '+o.bu+' &nbsp;|&nbsp; '+R(+o.order_val||0):'Order not found')+'</div>'
  +'<div class="mfr"><label>Assign to</label><input id="plAssign" list="plEmpList2" value="'+(it.assigned_to||'')+'"><datalist id="plEmpList2">'+empList+'</datalist></div>'
  +'<div class="f2"><div class="mfr"><label>Start date</label><input type="date" id="plStart" value="'+(it.start_date||'')+'" oninput="plCalcDays()"></div><div class="mfr"><label>Finish date</label><input type="date" id="plFinish" value="'+(it.finish_date||'')+'" oninput="plCalcDays()"></div></div>'
  +'<div style="background:#f4f6f9;border-radius:6px;padding:9px 12px;font-size:11px;color:#718096;margin-bottom:11px">Duration: <strong id="plDays" style="color:var(--navy)">—</strong></div>'
  +'<div class="mfr"><label>Progress</label><select id="plPMode" onchange="plToggleP()"><option value="auto"'+(hasOv?'':' selected')+'>Auto from WI hours ('+autoP+'%)</option><option value="man"'+(hasOv?' selected':'')+'>Set manually</option></select></div>'
  +'<div class="mfr" id="plPManBox" style="display:'+(hasOv?'block':'none')+'"><label>Progress %</label><input type="text" inputmode="decimal" id="plPct" value="'+(hasOv?ov:autoP)+'" min="0" max="100"></div>'
  +'<div class="mfr"><label>Notes</label><input id="plNotes" value="'+(it.notes||'')+'"></div>'
  +'<div class="mfoot"><button class="btn" id="plCancel">Cancel</button><button class="btn btn-p" id="plSave">Update</button></div>');

  setTimeout(plCalcDays,40);
  document.getElementById('plCancel').addEventListener('click',closeM);
  document.getElementById('plSave').addEventListener('click',function(){
    var s=gv('plStart'),f=gv('plFinish');
    if(!s||!f){toast('Please set both dates','e');return;}
    if(pDate(f)<pDate(s)){toast('Finish date cannot be before start date','e');return;}
    var pov=gv('plPMode')==='man'?(gvn('plPct')):-1;
    dbPatch('planner_items','id=eq.'+id,{assigned_to:gv('plAssign'),start_date:fmtD(s),finish_date:fmtD(f),progress_override:pov,notes:gv('plNotes')})
    .then(function(){closeM();return loadAll();}).then(function(){go('planner');setTimeout(renderPlanner,60);toast('Planner updated','s');}).catch(function(e){toast(e.message,'e');});
  });
}

function plToggleP(){
  var b=document.getElementById('plPManBox');
  if(b)b.style.display=gv('plPMode')==='man'?'block':'none';
}

function plannerMove(id,dir){
  var idx=-1;
  for(var i=0;i<planr.length;i++){if(planr[i].id===id){idx=i;break;}}
  if(idx<0)return;
  var swap=dir==='up'?idx-1:idx+1;
  if(swap<0||swap>=planr.length)return;
  var a=planr[idx],b=planr[swap];
  var sa=+a.seq||0,sb=+b.seq||0;
  if(sa===sb){sa=idx;sb=swap;}
  Promise.all([
    dbPatch('planner_items','id=eq.'+a.id,{seq:sb}),
    dbPatch('planner_items','id=eq.'+b.id,{seq:sa})
  ]).then(function(){return loadAll();}).then(function(){go('planner');setTimeout(renderPlanner,60);}).catch(function(e){toast(e.message,'e');});
}

// ── DRAWINGS ─────────────────────────────────────────────────────────────────
var DRW_STATUS=['Not started','In progress','Internal check','Complete','Issued to client','Approved','Issued for Procurement','Superseded'];
var DRW_SB={'Not started':'background:#f7fafc;color:#4a5568;border-color:#e2e8f0','In progress':'background:#ebf4ff;color:#1e3a5f;border-color:#bee3f8','Internal check':'background:#faf5ff;color:#44337a;border-color:#d6bcfa','Complete':'background:#e6fffa;color:#234e52;border-color:#b2f5ea','Issued to client':'background:#fffbeb;color:#92400e;border-color:#fcd34d','Approved':'background:#f0fff4;color:#276749;border-color:#c6f6d5','Issued for Procurement':'background:#f0fff4;color:#22543d;border-color:#9ae6b4','Superseded':'background:#f7fafc;color:#a0aec0;border-color:#e2e8f0'};
// Statuses that clear the fabrication gate
var DRW_PASSED=['Approved','Issued for Procurement'];
function drwBadge(s){return '<span class="badge" style="'+(DRW_SB[s]||DRW_SB['Not started'])+'">'+s+'</span>';}

function drwAge(d){if(!d)return 0;var a=pDate(d);if(!a)return 0;var t=new Date();t.setHours(0,0,0,0);return Math.max(0,Math.round((t-a)/86400000));}

// Drawing gate status for a job: none | pending | approved
function jobDrwStatus(ref){
  var jd=drws.filter(function(d){return sameRef(d.job_ref,ref)&&d.status!=='Superseded';});
  if(!jd.length)return {state:'none',total:0,approved:0,oldest:0};
  var appr=jd.filter(function(d){return DRW_PASSED.indexOf(d.status)>=0;}).length;
  var oldest=0;
  jd.forEach(function(d){if(d.status==='Issued to client'){var a=drwAge(d.issued_date);if(a>oldest)oldest=a;}});
  return {state:appr===jd.length?'approved':'pending',total:jd.length,approved:appr,oldest:oldest};
}

function jobDrwPill(ref){
  var s=jobDrwStatus(ref);
  if(s.state==='none')return '<span style="background:#f7fafc;color:#a0aec0;border:1px solid #e2e8f0;padding:1px 6px;border-radius:10px;font-size:9px;font-weight:600;white-space:nowrap">No drawings</span>';
  if(s.state==='approved')return '<span style="background:#f0fff4;color:#276749;border:1px solid #c6f6d5;padding:1px 6px;border-radius:10px;font-size:9px;font-weight:700;white-space:nowrap">&#10003; Approved</span>';
  var col=s.oldest>=14?'background:#fff5f5;color:#9b1c1c;border-color:#fed7d7':'background:#fffbeb;color:#92400e;border-color:#fcd34d';
  return '<span style="'+col+';border-width:1px;border-style:solid;padding:1px 6px;border-radius:10px;font-size:9px;font-weight:700;white-space:nowrap" title="'+s.approved+' of '+s.total+' approved">'+s.approved+'/'+s.total+' appr'+(s.oldest>=7?' &middot; '+s.oldest+'d':'')+'</span>';
}

function autoDrwNo(jobRef){
  if(!jobRef)return '';
  var ex=drws.filter(function(d){return d.job_ref===jobRef;});
  return jobRef+'-'+String(ex.length+1).padStart(2,'0');
}

function rDrawings(){
  var active=drws.filter(function(d){return d.status!=='Superseded';});
  var inProg=active.filter(function(d){return d.status==='In progress'||d.status==='Internal check';}).length;
  var issued=active.filter(function(d){return d.status==='Issued to client';});
  var appr=active.filter(function(d){return DRW_PASSED.indexOf(d.status)>=0;}).length;
  var drawn=active.filter(function(d){return d.status==='Complete';}).length;
  var overdue=issued.filter(function(d){return drwAge(d.issued_date)>=7;}).length;

  // Blocked jobs: open orders with drawings not all approved
  var blocked=orders.filter(function(o){
    if(o.invoiced||o.status==='Completed')return false;
    return jobDrwStatus(o.ref).state==='pending';
  });
  var blockedVal=blocked.reduce(function(s,o){return s+(+o.order_val||0);},0);

  // Workload per draughtsman
  var byPerson={};
  active.forEach(function(d){
    var p=d.draughtsman||'Unassigned';
    if(!byPerson[p])byPerson[p]={p:p,prog:0,chk:0,done:0,iss:0,appr:0,tot:0};
    byPerson[p].tot++;
    if(d.status==='In progress')byPerson[p].prog++;
    else if(d.status==='Internal check')byPerson[p].chk++;
    else if(d.status==='Issued to client')byPerson[p].iss++;
    else if(d.status==='Complete')byPerson[p].done=(byPerson[p].done||0)+1;
    else if(DRW_PASSED.indexOf(d.status)>=0)byPerson[p].appr++;
  });
  var people=Object.keys(byPerson).map(function(k){return byPerson[k];});

  return '<div class="kpis">'
  +'<div class="kpi cn"><div class="kpi-l">Active drawings</div><div class="kpi-v">'+active.length+'</div></div>'
  +'<div class="kpi cb"><div class="kpi-l">On the board</div><div class="kpi-v">'+inProg+'</div><div class="kpi-s">In progress or checking</div></div>'
  +'<div class="kpi '+(overdue>0?'cr':'ca')+'"><div class="kpi-l">Awaiting client</div><div class="kpi-v">'+issued.length+'</div><div class="kpi-s">'+(overdue>0?overdue+' over 7 days':'All within 7 days')+'</div></div>'
  +'<div class="kpi cb"><div class="kpi-l">Drawn &amp; complete</div><div class="kpi-v">'+drawn+'</div><div class="kpi-s">Ready to issue</div></div>'
  +'<div class="kpi cg"><div class="kpi-l">Approved / released</div><div class="kpi-v">'+appr+'</div></div>'
  +'<div class="kpi '+(blocked.length>0?'cr':'cg')+'"><div class="kpi-l">Jobs blocked</div><div class="kpi-v">'+blocked.length+'</div><div class="kpi-s">'+R(blockedVal)+' held up</div></div>'
  +'</div>'
  // Workload
  +(people.length?'<div class="card"><div class="card-hd"><h3>Draughtsman workload</h3></div><div class="tw"><table><thead><tr><th>Draughtsman</th><th style="text-align:center">In progress</th><th style="text-align:center">Internal check</th><th style="text-align:center">Complete</th><th style="text-align:center">With client</th><th style="text-align:center">Approved</th><th style="text-align:center">Total</th></tr></thead><tbody>'
  +people.map(function(p){return '<tr><td style="font-weight:500">'+p.p+'</td><td style="text-align:center;font-family:monospace;color:#1e3a5f;font-weight:600">'+(p.prog||'—')+'</td><td style="text-align:center;font-family:monospace;color:#44337a">'+(p.chk||'—')+'</td><td style="text-align:center;font-family:monospace;color:#234e52">'+(p.done||'—')+'</td><td style="text-align:center;font-family:monospace;color:#92400e">'+(p.iss||'—')+'</td><td style="text-align:center;font-family:monospace;color:#276749">'+(p.appr||'—')+'</td><td style="text-align:center;font-family:monospace;font-weight:700">'+p.tot+'</td></tr>';}).join('')
  +'</tbody></table></div></div>':'')
  // Blocked jobs alert
  +(blocked.length?'<div class="card"><div class="card-hd" style="background:#fff5f5;border-bottom:2px solid #fed7d7"><h3 style="color:#9b1c1c">&#9888; Jobs blocked &mdash; drawings not approved</h3></div><div class="tw"><table><thead><tr><th>Job #</th><th>Client</th><th>BU</th><th>Value</th><th>Due</th><th>Drawings</th></tr></thead><tbody>'
  +blocked.map(function(o){var s=jobDrwStatus(o.ref);return '<tr><td class="mono" style="font-weight:600">'+o.ref+'</td><td>'+o.client+'</td><td><span class="badge b-bu">'+o.bu+'</span></td><td class="mono">'+R(+o.order_val)+'</td><td class="mono" style="font-size:11px">'+fd(o.due)+'</td><td>'+jobDrwPill(o.ref)+'</td></tr>';}).join('')
  +'</tbody></table></div></div>':'')
  // Register
  +'<div class="card"><div class="card-hd"><h3>Drawing register</h3><div class="card-hd-r"><button class="btn btn-p btn-sm" id="addDrwBtn">+ New drawing</button></div></div>'
  +'<div class="toolbar"><input type="text" id="ds" placeholder="Search drawing no, title, job, draughtsman..."><select id="dst"><option value="">All statuses</option>'+DRW_STATUS.map(function(s){return '<option>'+s+'</option>';}).join('')+'</select><select id="ddm"><option value="">All draughtsmen</option>'+people.map(function(p){return '<option>'+p.p+'</option>';}).join('')+'</select></div>'
  +'<div class="tw tw-compact"><table><thead><tr><th style="width:96px">Drawing no</th><th>Title</th><th style="width:76px">Job / Lead</th><th style="width:96px">Draughtsman</th><th style="width:40px;text-align:center">Rev</th><th style="width:104px">Status</th><th style="width:64px">Issued</th><th style="width:54px;text-align:center">Age</th><th style="width:40px;text-align:center">Hrs</th><th style="width:54px">Actions</th></tr></thead><tbody id="dtb">'+rDrwRows()+'</tbody></table></div></div>';
}

function rDrwRows(){
  var s=document.getElementById('ds')?document.getElementById('ds').value.toLowerCase():'';
  var st=gv('dst'),dm=gv('ddm');
  var f=drws.filter(function(d){
    if(s&&((d.drw_no||'')+(d.title||'')+(d.job_ref||'')+(d.draughtsman||'')).toLowerCase().indexOf(s)<0)return false;
    if(st&&d.status!==st)return false;
    if(dm&&d.draughtsman!==dm)return false;
    return true;
  });
  if(!f.length)return '<tr><td colspan="10" class="empty">No drawings found</td></tr>';
  return f.map(function(d){
    var age=d.status==='Issued to client'?drwAge(d.issued_date):0;
    var ageCell=age===0?'<span style="color:#cbd5e0">—</span>':'<span style="font-family:monospace;font-weight:700;color:'+(age>=14?'#c53030':age>=7?'#d97706':'#276749')+'">'+age+'d</span>';
    var shortD=function(x){if(!x)return '—';var p=String(x).split('-');return p.length===3?p[2]+'/'+p[1]:x;};
    var jobCell=d.job_ref?'<span class="mono">'+d.job_ref+'</span>':(d.lead_ref?'<span class="mono" style="color:#805ad5" title="Quote stage">'+d.lead_ref+'</span>':'<span style="color:#cbd5e0">—</span>');
    return '<tr'+(d.status==='Superseded'?' style="opacity:.5"':'')+'>'
    +'<td class="mono" style="font-weight:600">'+(d.drw_no||'')+'</td>'
    +'<td title="'+(d.title||'')+'" style="max-width:210px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+(d.title||'—')+'</td>'
    +'<td>'+jobCell+'</td>'
    +'<td title="'+(d.draughtsman||'')+'" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+(d.draughtsman||'—')+'</td>'
    +'<td style="text-align:center;font-family:monospace;font-weight:600">'+(d.revision||'0')+'</td>'
    +'<td>'+drwBadge(d.status||'Not started')+'</td>'
    +'<td class="mono">'+shortD(d.issued_date)+'</td>'
    +'<td style="text-align:center">'+ageCell+'</td>'
    +'<td style="text-align:center;font-family:monospace">'+(+d.hours||0)+'</td>'
    +'<td style="white-space:nowrap"><button class="btn-g" style="padding:2px 3px" data-id="'+d.id+'" data-action="editDrw">&#9998;</button><button class="btn-d" style="padding:2px 3px" data-id="'+d.id+'" data-action="delDrw">&#10005;</button></td>'
    +'</tr>';
  }).join('');
}

function oDrw(id){
  var d=id?(function(){for(var i=0;i<drws.length;i++){if(drws[i].id===id)return drws[i];}return null;})():null;
  var openOrds=orders.filter(function(o){return !o.invoiced&&o.status!=='Cancelled';});
  var openLeads=leads.filter(function(l){return l.status==='Lead'||l.status==='Quoted';});
  var ordOpts=openOrds.map(function(o){return '<option value="'+o.ref+'"'+(d&&d.job_ref===o.ref?' selected':'')+'>'+o.ref+' — '+o.client+'</option>';}).join('');
  var leadOpts=openLeads.map(function(l){return '<option value="'+l.ref+'"'+(d&&d.lead_ref===l.ref?' selected':'')+'>'+l.ref+' — '+l.client+'</option>';}).join('');
  var isLead=d&&!d.job_ref&&d.lead_ref;
  var dmList=lrates.filter(function(r){return r.active&&r.bu==='Draughting';}).map(function(r){return '<option value="'+r.emp_name+'">';}).join('');

  openM('<div class="mtitle">'+(id?'Edit drawing':'New drawing')+'</div>'
  +'<div class="mfr"><label>Linked to</label><select id="dLinkType" onchange="drwToggleLink()"><option value="job"'+(isLead?'':' selected')+'>A job (MM number)</option><option value="lead"'+(isLead?' selected':'')+'>A quote / lead &mdash; no order yet</option></select></div>'
  +'<div class="mfr" id="dJobBox" style="display:'+(isLead?'none':'block')+'"><label>MM number</label><select id="dJob" onchange="drwAutoNo()"><option value="">Select job...</option>'+ordOpts+'</select></div>'
  +'<div class="mfr" id="dLeadBox" style="display:'+(isLead?'block':'none')+'"><label>Lead reference</label><select id="dLead"><option value="">Select lead...</option>'+leadOpts+'</select></div>'
  +'<div class="f2"><div class="mfr"><label>Drawing number</label><input id="dNo" value="'+(d?d.drw_no||'':'')+'"></div><div class="mfr"><label>Revision</label><input id="dRev" value="'+(d?d.revision||'0':'0')+'" placeholder="0, A, B..."></div></div>'
  +'<div class="mfr"><label>Drawing title</label><input id="dTitle" value="'+(d?(d.title||'').replace(/"/g,'&quot;'):'')+'"></div>'
  +'<div class="f2"><div class="mfr"><label>Draughtsman</label><input id="dDm" list="dDmList" value="'+(d?d.draughtsman||'':'')+'"><datalist id="dDmList">'+dmList+'</datalist></div><div class="mfr"><label>Hours spent</label><input type="text" inputmode="decimal" id="dHrs" value="'+(d?+d.hours||0:0)+'" min="0"></div></div>'
  +'<div class="mfr"><label>Status</label><select id="dSt" onchange="drwToggleDates()">'+DRW_STATUS.map(function(s){return '<option'+(d&&d.status===s?' selected':(!d&&s==='Not started'?' selected':''))+'>'+s+'</option>';}).join('')+'</select></div>'
  +'<div class="f2" id="dDateBox"><div class="mfr"><label>Issued to client</label><input type="date" id="dIss" value="'+(d?d.issued_date||'':'')+'"></div><div class="mfr"><label>Approved date</label><input type="date" id="dAppr" value="'+(d?d.approved_date||'':'')+'"></div></div>'
  +'<div class="mfr"><label>Notes</label><input id="dNotes" value="'+(d?(d.notes||'').replace(/"/g,'&quot;'):'')+'"></div>'
  +'<div class="mfoot"><button class="btn" id="dCancel">Cancel</button><button class="btn btn-p" id="dSave">'+(id?'Update drawing':'Save drawing')+'</button></div>');

  setTimeout(drwToggleDates,40);
  document.getElementById('dCancel').addEventListener('click',closeM);
  document.getElementById('dSave').addEventListener('click',function(){
    var isL=gv('dLinkType')==='lead';
    var jobRef=isL?'':gv('dJob');
    var leadRef=isL?gv('dLead'):'';
    if(!jobRef&&!leadRef){toast('Please select a job or a lead','e');return;}
    if(!gv('dNo')){toast('Please enter a drawing number','e');return;}
    var st=gv('dSt');
    var iss=fmtD(gv('dIss')),appr=fmtD(gv('dAppr'));
    if(st==='Issued to client'&&!iss){toast('Please set the issued date','e');return;}
    if(st==='Approved'&&!appr){toast('Please set the approved date','e');return;}
    var data={drw_no:gv('dNo'),title:gv('dTitle'),job_ref:jobRef,lead_ref:leadRef,draughtsman:gv('dDm'),revision:gv('dRev'),status:st,issued_date:iss,approved_date:appr,hours:gvn('dHrs'),notes:gv('dNotes')};
    var p=id?dbPatch('drawings','id=eq.'+id,data):dbPost('drawings',data);
    p.then(function(){closeM();return loadAll();}).then(function(){go('drawings');toast('Drawing saved','s');}).catch(function(e){toast(e.message,'e');});
  });
}

function drwToggleLink(){
  var isL=gv('dLinkType')==='lead';
  var jb=document.getElementById('dJobBox'),lb=document.getElementById('dLeadBox');
  if(jb)jb.style.display=isL?'none':'block';
  if(lb)lb.style.display=isL?'block':'none';
}

function drwAutoNo(){
  var el=document.getElementById('dNo');
  if(el&&!el.value)el.value=autoDrwNo(gv('dJob'));
}

function drwToggleDates(){
  var st=gv('dSt');
  var box=document.getElementById('dDateBox');
  if(!box)return;
  box.style.display=(st==='Issued to client'||st==='Approved'||st==='Issued for Procurement'||st==='Superseded')?'grid':'none';
  if(st==='Issued to client'){var i=document.getElementById('dIss');if(i&&!i.value)i.value=td();}
  if(st==='Approved'){var a=document.getElementById('dAppr');if(a&&!a.value)a.value=td();}
}

document.addEventListener('click',function(e){
  var tid=e.target.id;
  /* report cards hold inner divs - resolve the click back to the card */
  if(!tid&&e.target.closest){var _rc=e.target.closest('.report-card');if(_rc&&_rc.id)tid=_rc.id;}
  if(tid==='addLeadBtn'){oLead(null);return;}
  if(tid==='addOrderBtn'){oOrder(null);return;}
  if(tid==='addSubJobBtn'){oSubJob(null);return;}
  if(tid==='addSPOBtn'){oSPO(null);return;}

  if(tid==='expLeadsBtn'){expLeads();return;}
  if(tid==='expOrdersBtn'){expOrders();return;}
  if(tid==='expBuyerBtn'){expBuyer();return;}

  if(tid==='expFinBtn'){expFin();return;}
  if(tid==='refreshBtn'){loadAll().then(function(){go('dash');});return;}
  if(tid==='apiKeyBtn'){oAPIKey();return;}
  if(tid==='addLRBtn'){oLR(null);return;}
  if(tid==='rptWipBtn'){wipReport(true);return;}
  if(tid==='rptLabourBtn'){rLabourReport();return;}
  if(tid==='rptProdBtn'){rProdReport();return;}
  if(tid==='rptBepBtn'){rBEP();return;}
  if(tid==='rptBuBtn'){rBUPerf();return;}
  if(tid==='setHrsBtn'){oSetHours();return;}
  if(tid==='addProjBtn'){oProj(null);return;}
  if(tid==='projBackBtn'){curProj=null;go('projects');return;}
  if(tid==='projEditBtn'){if(curProj)oProj(curProj.id);return;}
  if(tid==='addSIBtn'){oSI(null);return;}
  if(tid==='addClaimBtn'){oClaim(null);return;}
  if(tid==='linkJobBtn'){oLinkJob();return;}
  if(tid==='addDrwBtn'){oDrw(null);return;}
  if(tid==='plExpandBtn'){planr.forEach(function(p){plOpen[p.id]=true;});renderPlanner();return;}
  if(tid==='plCollapseBtn'){plOpen={};renderPlanner();return;}
  if(tid==='plAddBtn'){oPlannerAdd();return;}
  if(tid==='plWeekBtn'){plView='week';renderPlanner();document.getElementById('plWeekBtn').style.cssText='background:var(--navy);color:#fff;border-color:var(--navy)';document.getElementById('plMonthBtn').style.cssText='';return;}
  if(tid==='plMonthBtn'){plView='month';renderPlanner();document.getElementById('plMonthBtn').style.cssText='background:var(--navy);color:#fff;border-color:var(--navy)';document.getElementById('plWeekBtn').style.cssText='';return;}
  if(tid==='addWIBtn'){oWI(null);return;}
  if(tid==='addLRBtn'){oLR(null);return;}
  var el=e.target.closest('[data-action]');
  if(!el)return;
  var action=el.getAttribute('data-action');
  var id=el.getAttribute('data-id');
  if(action==='wonToOrder')wonToOrder(id);
  if(action==='showJobCost')showJobCost(id);
  if(action==='toFinance')toFinance(id);
  if(action==='editLead')oLead(id);
  if(action==='delLead')cfm('Delete lead','Permanently delete this lead?',function(){dbDel('leads','id=eq.'+id).then(function(){return loadAll();}).then(function(){go('leads');toast('Deleted','s');});});
  if(action==='cancelOrder'){oCancelOrder(id);return;}
  if(action==='returnQuote'){oReturnToQuote(id);return;}
  if(action==='editOrder')oOrder(id);
  if(action==='delOrder')cfm('Delete order','Permanently delete this order?',function(){dbDel('orders','id=eq.'+id).then(function(){return loadAll();}).then(function(){go('orders');toast('Deleted','s');});});
  if(action==='togSPO'){var p=null;for(var i=0;i<spos.length;i++){if(spos[i].id===id){p=spos[i];break;}}if(p)dbPatch('supplier_pos','id=eq.'+id,{received:!p.received}).then(function(){return loadAll();}).then(function(){go('buyer');toast('Updated','s');});}
  if(action==='editSPO'){
    var sp=null;for(var i=0;i<spos.length;i++){if(spos[i].id===id){sp=spos[i];break;}}
    if(sp)oSPOEditForm(id,sp);
    return;
  }
  if(action==='delSPO')cfm('Delete PO','Permanently delete?',function(){dbDel('supplier_pos','id=eq.'+id).then(function(){return loadAll();}).then(function(){go('buyer');toast('Deleted','s');});});

  if(action==='lockInv'){
    var iv=null;for(var q=0;q<invs.length;q++){if(invs[q].id===id){iv=invs[q];break;}}
    if(!iv)return;
    if(iv.cost_locked){
      dbPatch('invoices','id=eq.'+id,{cost_locked:false}).then(function(){return loadAll();}).then(function(){go('fin');toast('Following live costs','s');}).catch(function(e){toast(e.message,'e');});
    }else{
      var L=calcInvLive(iv.job_ref);
      dbPatch('invoices','id=eq.'+id,{cost_locked:true,mat_cost:L.matSpent,labour_cost:L.labCost,labour_hrs:L.labHrs,standing_hrs:L.stHrs})
      .then(function(){return loadAll();}).then(function(){go('fin');toast('Costs locked at current figures','s');}).catch(function(e){toast(e.message,'e');});
    }
    return;
  }
  if(action==='syncAllInv'){
    var st=invs.filter(function(x){return invVariance(x).stale;});
    if(!st.length){toast('Nothing to update','i');return;}
    cfm('Update '+st.length+' invoice'+(st.length!==1?'s':''),'Bring all flagged invoices in line with the current platform figures?',function(){
      Promise.all(st.map(function(x){
        var v=invVariance(x);
        return dbPatch('invoices','id=eq.'+x.id,{mat_cost:v.live.matSpent,labour_cost:v.live.labCost,labour_hrs:v.live.labHrs,standing_hrs:v.live.stHrs});
      })).then(function(){return loadAll();}).then(function(){go('fin');toast(st.length+' invoices updated','s');}).catch(function(e){toast(e.message,'e');});
    },'Update all');
    return;
  }
  if(action==='editInv')oInv(id);
  if(action==='editLR')oLR(id);
  if(action==='delLR')cfm('Delete employee','Remove this employee?',function(){dbDel('labour_rates','id=eq.'+id).then(function(){return loadAll();}).then(function(){go('lrates');toast('Deleted','s');});});
  if(action==='openProj'){for(var pq=0;pq<projects.length;pq++){if(projects[pq].id===id){curProj=projects[pq];break;}}go('projects');return;}
  if(action==='editProj'){oProj(id);return;}
  if(action==='delProj'){
    var pd=null;for(var pz=0;pz<projects.length;pz++){if(projects[pz].id===id){pd=projects[pz];break;}}
    if(!pd)return;
    var lj=projOrders(pd.proj_ref).length,ls=projSIs(pd.proj_ref).length,lc=projClaims(pd.proj_ref).length;
    cfm('Delete project '+pd.proj_ref,(lj||ls||lc)?'This project has '+lj+' linked job(s), '+ls+' SI(s) and '+lc+' claim(s).<br><br>Jobs stay in the Order Book but are unlinked. SIs and claims are deleted permanently.':'Delete this project?',function(){
      Promise.all(projOrders(pd.proj_ref).map(function(o){return dbPatch('orders','id=eq.'+o.id,{project_ref:''});}))
      .then(function(){return Promise.all(projSIs(pd.proj_ref).map(function(s){return dbDel('site_instructions','id=eq.'+s.id);}));})
      .then(function(){return Promise.all(projClaims(pd.proj_ref).map(function(c){return dbDel('progress_claims','id=eq.'+c.id);}));})
      .then(function(){return dbDel('projects','id=eq.'+id);})
      .then(function(){curProj=null;return loadAll();}).then(function(){go('projects');toast('Project deleted','s');});
    });
    return;
  }
  if(action==='editSI'){oSI(id);return;}
  if(action==='delSI'){cfm('Delete site instruction','Permanently delete this SI?',function(){dbDel('site_instructions','id=eq.'+id).then(function(){return loadAll();}).then(function(){go('projects');toast('Deleted','s');});});return;}
  if(action==='editClaim'){oClaim(id);return;}
  if(action==='delClaim'){cfm('Delete progress claim','Permanently delete this claim?',function(){dbDel('progress_claims','id=eq.'+id).then(function(){return loadAll();}).then(function(){go('projects');toast('Deleted','s');});});return;}
  if(action==='editDrw'){oDrw(id);return;}
  if(action==='delDrw'){cfm('Delete drawing','Permanently delete this drawing record?',function(){dbDel('drawings','id=eq.'+id).then(function(){return loadAll();}).then(function(){go('drawings');toast('Deleted','s');});});return;}
  if(action==='plToggle'){plOpen[id]=!plOpen[id];renderPlanner();return;}
  if(action==='plStages'){oStages(id);return;}
  if(action==='plPrint'){printJobPlan(id);return;}
  if(action==='plEdit'){oPlannerEdit(id);return;}
  if(action==='plDel'){cfm('Remove from planner','Remove this job from the planner? The job itself is not deleted.',function(){dbDel('planner_items','id=eq.'+id).then(function(){return loadAll();}).then(function(){go('planner');setTimeout(renderPlanner,60);toast('Removed from planner','s');});});return;}
  if(action==='plUp'){plannerMove(id,'up');return;}
  if(action==='plDown'){plannerMove(id,'down');return;}
  if(action==='editWI')oWI(id);
  if(action==='printWI'){var pw=null;for(var i=0;i<wis.length;i++){if(wis[i].id===id){pw=wis[i];break;}}if(pw)printWI(pw);return;}
  if(action==='delWI')cfm('Delete WI','Permanently delete this work instruction?',function(){dbDel('work_instructions','id=eq.'+id).then(function(){return loadAll();}).then(function(){go('wi');toast('Deleted','s');});});
  if(action==='editLR')oLR(id);
  if(action==='delLR')cfm('Delete employee','Remove this employee rate?',function(){dbDel('labour_rates','id=eq.'+id).then(function(){return loadAll();}).then(function(){go('lrates');toast('Deleted','s');});});
  if(action==='delInv')cfm('Delete invoice','Permanently delete?',function(){dbDel('invoices','id=eq.'+id).then(function(){return loadAll();}).then(function(){go('fin');toast('Deleted','s');});});
  if(action==='addLead')oLead(null);
  if(action==='addOrder')oOrder(null);
  if(action==='addSPO')oSPO();

  if(action==='expLeads')expLeads();
  if(action==='expOrders')expOrders();
  if(action==='expBuyer')expBuyer();

  if(action==='expFin')expFin();
  if(action==='refresh')loadAll().then(function(){go('dash');});
});

document.addEventListener('change',function(e){
  var el=e.target;
  if(el.id==='ls'||el.id==='lbu'||el.id==='lst')fLeads();
  if(el.id==='os'||el.id==='obu'||el.id==='ost')fOrders();

  if(el.id==='bbu'||el.id==='bst'){var tb=document.getElementById('btb');if(tb)tb.innerHTML=rSPOrows();}
  if(el.id==='wibu'||el.id==='wist'){var wtb=document.getElementById('witb');if(wtb)wtb.innerHTML=rWIRows();}
  if(el.id==='dst'||el.id==='ddm'){var dtb=document.getElementById('dtb');if(dtb)dtb.innerHTML=rDrwRows();}
});
document.addEventListener('input',function(e){
  var el=e.target;
  if(el.id==='ls')fLeads();
  if(el.id==='os')fOrders();
  if(el.id==='js')fJCs();
  if(el.id==='bs'){var tb=document.getElementById('btb');if(tb)tb.innerHTML=rSPOrows();}
  if(el.id==='wis'){var wtb=document.getElementById('witb');if(wtb)wtb.innerHTML=rWIRows();}
  if(el.id==='ds'){var dtb=document.getElementById('dtb');if(dtb)dtb.innerHTML=rDrwRows();}
});

function getOpenOrders(){return orders.filter(function(o){return !o.invoiced&&o.status!=='Completed'&&o.status!=='Cancelled';});}
function autoJCRef(jobRef){if(!jobRef)return 'JC-001';var existing=jcs.filter(function(j){return j.job_ref===jobRef;});return jobRef+'-JC'+String(existing.length+1).padStart(2,'0');}

window.onload=function(){
  var s=null;try{s=sessionStorage.getItem('mm');}catch(e){}
  if(s){try{
    cUser=JSON.parse(s);
    /* re-read the permissions from USERS so a changed role takes effect
       on the next page load, not only after a fresh sign-in */
    for(var ui=0;ui<USERS.length;ui++){if(USERS[ui].u===cUser.u){cUser=USERS[ui];break;}}
    launch();
  }catch(e){}}
};

/* ============================================================
   WORK IN PROGRESS  (ageing-led morning meeting view)
   ============================================================ */
var wipBucket=null,wipOpen={};
function wipSlip(o){
  if(!o.planned_first||!o.planned_date)return 0;
  return Math.round((new Date(o.planned_date)-new Date(o.planned_first))/86400000);
}
function wipLinePanel(o){
  var L=jobLines(o.ref);
  if(!L.length)return '<div style="padding:12px 16px 14px 34px;border-left:3px solid var(--navy)">'
    +'<div style="font-size:11px;color:var(--muted)"><b style="color:var(--text)">No order lines captured for '+(o.ref||'')+' yet.</b><br>'
    +'Capture them on the Order Book, or bring them in with <b>Import Sage POs</b>.</div>'
    +wipFinanceBlock(o)+'</div>';
  var tot=L.reduce(function(s,l){return s+lineTotal(l);},0);
  var del=L.filter(function(l){return l.actual_delivery;}).length;
  var late=L.filter(function(l){return !l.actual_delivery&&l.eta&&dd(l.eta)<0;}).length;
  var unpaid=L.filter(function(l){return !l.pay_date;}).length;
  var invd=L.filter(function(l){return l.inv_no;}).length;
  var paidV=L.reduce(function(a,l){return a+(+l.pay_amount||0);},0);
  var outV=L.filter(function(l){return !l.pay_date;}).reduce(function(a,l){return a+(+l.inv_value||0);},0);
  var h='<div style="padding:12px 16px 14px 34px;border-left:3px solid var(--navy)">'
   +'<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:9px;align-items:center">'
   +'<span style="font-size:11px;font-weight:700;color:var(--navy);text-transform:uppercase;letter-spacing:.06em">Order lines &mdash; '+(o.ref||'')+'</span>'
   +'<span class="mono" style="font-size:11px;color:var(--muted)">'+L.length+' lines &middot; '+R(tot)+' committed &middot; '
   +del+' delivered'+(late?' &middot; <b style="color:#c53030">'+late+' late</b>':'')
   +' &middot; '+invd+' invoiced &middot; '+(L.length-unpaid)+' paid'
   +(outV?' &middot; <b style="color:#9b1c1c">'+R(outV)+' payable</b>':'')+'</span></div>'
   +(canRelease(o)
      ?'<div style="display:flex;align-items:center;gap:11px;flex-wrap:wrap;background:#F7F9FB;border:1px solid var(--border);'
       +'border-radius:7px;padding:10px 13px;margin-bottom:10px">'
       +'<span style="font-size:10px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.07em">Business unit</span>'
       +routeChips(o,true)
       +'<span style="flex:1"></span>'
       +(nextBU(o)
         ?'<button class="btn btn-sm wipRel" data-id="'+o.id+'" style="background:#276749;color:#fff;border-color:#276749;font-weight:600">&#10140; Release to '+esc(nextBU(o))+'</button>'
         :'<button class="btn btn-sm wipRel" data-id="'+o.id+'">&#8644; Set the route</button>')
       +'</div>'
      :'')
   +handoverTrail(o.ref)
   +'<div class="tw" style="max-height:none"><table style="min-width:1860px;background:#fff;border:1px solid var(--border);border-radius:6px">'
   +'<thead><tr><th>#</th><th>Code</th><th>Description</th><th class="num">Qty</th><th>Supplier</th>'
   +'<th class="num">Value</th><th>PO No</th><th>PO Date</th><th>ETA</th><th>Delivered</th>'
   +'<th>INV No</th><th>INV Date</th><th class="num">INV Value</th><th>Paid</th><th class="num">Outstanding</th>'
   +'<th>Stage</th><th>Status</th><th class="ctr">Docs</th><th>Comments</th><th>Last update</th></tr></thead><tbody>';
  L.forEach(function(l){
    var lateL=(!l.actual_delivery&&l.eta&&dd(l.eta)<0);
    var nd=pdocs.filter(function(d){return d.line_id===l.id;}).length;
    var slip=(l.eta&&l.eta_original&&l.eta!==l.eta_original)
      ? Math.round((new Date(l.eta)-new Date(l.eta_original))/86400000) : 0;
    var notes=[];
    if(l.delivery_reason)notes.push(esc(l.delivery_reason));
    if(l.why_supplier)notes.push('<span style="color:#805ad5">'+esc(l.why_supplier)+'</span>');
    if(slip>0)notes.push('<span style="color:#44337a;font-weight:600">ETA moved +'+slip+'d</span>');
    h+='<tr><td class="mono">'+(l.seq||'')+'</td><td class="mono">'+esc(l.mm_code)+'</td>'
     +'<td>'+esc(l.descr)+'</td><td class="num">'+(+l.qty||0)+'</td>'
     +'<td>'+esc(l.supplier)+'</td><td class="num">'+N2(lineTotal(l))+'</td>'
     +'<td class="mono">'+(l.po_no?esc(l.po_no):'<span style="color:#cbd5e0">not raised</span>')+'</td>'
     +'<td class="mono">'+(l.po_date?fd(l.po_date):'<span style="color:#cbd5e0">&mdash;</span>')+'</td>'
     +'<td class="mono"'+(lateL?' style="color:#c53030;font-weight:700"':'')+'>'+fd(l.eta)
       +(lateL?' <span style="font-size:9px">('+Math.abs(dd(l.eta))+'d late)</span>':'')+'</td>'
     +'<td class="mono">'+(l.actual_delivery?'<b>'+fd(l.actual_delivery)+'</b>'
       +(l.inv_date&&l.inv_date===l.actual_delivery?'<span style="display:block;font-size:9px;color:#a0aec0">per invoice</span>':'')
       :'<span style="color:#cbd5e0">&mdash;</span>')+'</td>'
     +'<td class="mono">'+(l.inv_no?esc(l.inv_no)
       +(l.inv_source==='sage'?'<span style="display:block;font-size:9px;color:#a0aec0">Sage</span>':'')
       :'<span style="color:#cbd5e0">&mdash;</span>')+'</td>'
     +'<td class="mono">'+(l.inv_date?fd(l.inv_date):'<span style="color:#cbd5e0">&mdash;</span>')+'</td>'
     +'<td class="num mono">'+((+l.inv_value)?N2(l.inv_value):'<span style="color:#cbd5e0">&mdash;</span>')+'</td>'
     +'<td>'+payPill(l)+'</td>'
     +'<td class="num mono">'+((+l.outstanding)?'<span style="color:#9b1c1c;font-weight:600">'+N2(l.outstanding)+'</span>':'<span style="color:#cbd5e0">&mdash;</span>')+'</td>'
     +'<td>'+pipe7(plStage(l),lateL)+'</td>'
     +'<td>'+plBadge(plStatus(l))+'</td>'
     +'<td class="ctr"><span class="badge '+(nd?'b-done':'b-lost')+'">'+nd+'</span></td>'
     +'<td style="font-size:11px;color:#4a5568">'+(notes.length?notes.join('<br>'):'<span style="color:#cbd5e0">&mdash;</span>')+'</td>'
     +'<td style="font-size:10px;color:#a0aec0;white-space:nowrap">'+(l.updated_by
        ?esc(String(l.updated_by).split(' ')[0])+'<span style="display:block">'+stampAgo(l.updated_at)+'</span>'
        :'&mdash;')+'</td></tr>';
  });
  return h+'</tbody></table></div>'
   +'<div style="font-size:10px;color:var(--muted);margin-top:7px;line-height:1.5">'
   +'Stage bar: Quote &middot; IR &middot; PO &middot; Cert &middot; Delivery &middot; Invoice &middot; Payment. '
   +'Read-only here &mdash; capture happens on the Order Book. Invoice and payment detail marked <b>Sage</b> came in '
   +'through <b>Import Sage INV</b>; where no delivery date was in that file the invoice date is used, since suppliers '
   +'invoice on delivery.</div>'
   +wipFinanceBlock(o)+'</div>';
}

var WIP_BUCKETS=[[0,30],[31,60],[61,90],[91,99999]];
var WIP_BCOL=['#38a169','#d69e2e','#dd6b20','#c53030'];
var WIP_BLBL=['0 – 30 days','31 – 60 days','61 – 90 days','90+ days'];

function wipAge(o){
  if(!o.received)return 0;
  var d=dd(o.received);
  return d<0?Math.abs(d):0;
}
function wipMoved(o){
  var base=o.action_updated||o.received;
  if(!base)return 0;
  var d=dd(base);
  return d<0?Math.abs(d):0;
}
var WIP_STATUSES=['Open','In progress','On hold'];
var wipF={q:'',bu:'',st:'',fl:''};
(function(){try{var st=document.createElement('style');
 st.textContent='.dnum{font-variant-numeric:tabular-nums}';
 document.head.appendChild(st);}catch(e){}})();
function wipKeep(){
  var g=function(id){var e=document.getElementById(id);return e?e.value:null;},v;
  v=g('wipQ'); if(v!==null)wipF.q=v;
  v=g('wipBU');if(v!==null)wipF.bu=v;
  v=g('wipSt');if(v!==null)wipF.st=v;
  v=g('wipFl');if(v!==null)wipF.fl=v;
}
function selOpt(v,sel){return '<option'+(String(v)===String(sel)?' selected':'')+'>'+v+'</option>';}
function wipIsLive(o){
  return WIP_STATUSES.indexOf(o.status)>=0;
}
/* The WIP is the whole company's picture, so everyone signed in sees all of
   it, whatever unit they sit in. What a person may CHANGE is a separate
   question, decided by canUpdateWIP(), and which jobs count as THEIRS for
   the daily update is decided by euJobsFor() - neither depends on this. */
function wipBase(){
  return orders.filter(wipIsLive);
}
/* what the person has actually got selected, in words */
function wipSelLabel(){
  var p=[];
  if(wipBucket!==null)p.push(WIP_BLBL[wipBucket]);
  if(wipF.fl)p.push(wipF.fl);
  if(wipF.bu)p.push(wipF.bu);
  if(wipF.st)p.push(wipF.st);
  if(wipF.q)p.push('"'+wipF.q+'"');
  return p.join(' + ')||'filtered';
}
function wipBucketOf(a){return a<=30?0:a<=60?1:a<=90?2:3;}
function wipAgePill(a){
  var i=wipBucketOf(a);
  var bg=['#f0fff4','#fffbeb','#fffaf0','#fff5f5'][i];
  var fg=['#276749','#92400e','#c05621','#9b1c1c'][i];
  return '<span class="mono" style="font-weight:700;padding:2px 7px;border-radius:4px;display:inline-block;min-width:44px;text-align:right;background:'+bg+';color:'+fg+'">'+a+'d</span>';
}
function wipFlags(o){
  var a=wipAge(o),mv=wipMoved(o),f=[];
  var s='font-size:9px;font-weight:700;padding:1px 5px;border-radius:3px;margin-right:3px;white-space:nowrap;';
  if(o.actual_delivery){
    var vs=o.planned_first||o.planned_date;
    var lt=vs?Math.round((new Date(o.actual_delivery)-new Date(vs))/86400000):0;
    f.push(lt>0?'<span style="'+s+'background:#fff5f5;color:#9b1c1c">LATE '+lt+'d</span>'
               :'<span style="'+s+'background:#f0fff4;color:#276749">ON TIME</span>');
  }else if(o.planned_date){
    var d2=dd(o.planned_date);
    if(d2<0)f.push('<span style="'+s+'background:#fff5f5;color:#9b1c1c">LATE '+Math.abs(d2)+'d</span>');
    else if(d2===0)f.push('<span style="'+s+'background:#fffbeb;color:#92400e">DUE TODAY</span>');
    else if(d2<=7)f.push('<span style="'+s+'background:#ebf4ff;color:#1e3a5f">DUE '+d2+'d</span>');
  }
  var sl=wipSlip(o);
  if(sl>0)f.push('<span style="'+s+'background:#faf5ff;color:#44337a">MOVED +'+sl+'d'+((+o.plan_moves||0)>1?' \u00d7'+o.plan_moves:'')+'</span>');
  if(!o.due)f.push('<span style="'+s+'background:#fff5f5;color:#9b1c1c" title="No due date">NO DUE</span>');
  if(!(+o.order_val))f.push('<span style="'+s+'background:#fffaf0;color:#c05621" title="No value captured">R0</span>');
  if(!o.planned_date&&a>60)f.push('<span style="'+s+'background:#fffbeb;color:#92400e" title="No planned date">NO PLAN</span>');
  if(mv>=30)f.push('<span style="'+s+'background:#f7fafc;color:#4a5568" title="No movement in '+mv+' days">STALLED</span>');
  return f.length?f.join(''):'<span style="color:#cbd5e0">—</span>';
}

/* the band an end user sees at the top of their WIP */
function euDayBanner(){
  if(!canUpdateWIP()){
    /* say WHY rather than just hiding the buttons - the usual reason is a
       shared role login, which the register cannot tie to a person */
    var known=(typeof euSelf==='function')?euSelf():null;
    if(known)return '';                      /* a real person, simply read only */
    if(!cUser||cUser.role==='CEO'||cUser.full===true)return '';
    return '<div style="background:#F7F9FC;border:1px solid var(--border);color:#58595B;'
     +'border-radius:10px;padding:11px 15px;margin-bottom:14px;font-size:11.5px;line-height:1.65">'
     +'You are signed in as <b>'+esc(cUser.name||cUser.u||'')+'</b>, which is a shared role login, '
     +'so the platform cannot tell who you are. The WIP is read only this way. '
     +'<b>Sign in with your own email address and access code</b> to update your jobs and submit them '
     +'\u2014 that is also how the platform records who made each change.'
     +'</div>';
  }
  var u=euSelfOrSelf();
  if(!u||!u.name)return '';
  var viaLogin=(cUser&&cUser.role!=='End User'&&euSelf());
  var st=cutoffState(),jobs=euJobsFor(u),conf=euConfirmedToday(u);
  var done=euSubmittedToday(u.id);
  var col=done?['#F0FFF4','#C6F6D5','#276749']
          :st.weekend?['#F4F6F9','#D6DEE8','#58595B']
          :st.late?['#FFF7ED','#FDBA74','#7B341E']
          :['#EBF4FF','#BEE3F8','#2C5282'];
  var head=done
    ?'Submitted today at '+new Date(done.submitted_at).toLocaleTimeString('en-ZA',{hour:'2-digit',minute:'2-digit'})
      +(done.late?' \u2014 logged late':' \u2014 on time')
    :st.weekend?'No cut-off at the weekend'
    :st.late?'Past the '+st.cut+' cut-off by '+st.by+' minute'+(st.by===1?'':'s')
    :st.left+' minute'+(st.left===1?'':'s')+' until the '+st.cut+' cut-off';
  return '<div style="background:'+col[0]+';border:1px solid '+col[1]+';color:'+col[2]
   +';border-radius:10px;padding:12px 15px;margin-bottom:14px;display:flex;align-items:center;'
   +'gap:14px;flex-wrap:wrap">'
   +'<div style="flex:1;min-width:230px">'
   +'<div style="font-size:13px;font-weight:700">'+head+'</div>'
   +(viaLogin?'<div style="font-size:10.5px;opacity:.75;margin-bottom:1px">Signed in as '
      +esc(cUser.name||cUser.u)+', working as <b>'+esc(u.name)+'</b></div>':'')
   +'<div style="font-size:11.5px;line-height:1.6;margin-top:3px">'
   +'<b>'+conf+' of '+jobs.length+'</b> of your actions confirmed today. '
   +(conf<jobs.length
      ?'Tick the circle beside each job once you have brought its action up to date.'
      :'All of them are up to date.')
   +'</div></div>'
   +'<button class="btn btn-p" id="euSubBtn" style="flex:0 0 auto">'
   +(done?'Submit again':'Mark my actions as updated')+'</button>'
   +'</div>';
}
/* ══════════════ MORNING MEETING ══════════════
   One screen for the stand-up: where the work stands, where time is going,
   and where money is sitting still. Everything is drawn from the live WIP -
   nothing here is typed in or kept separately. */
var mmView=false;
function mmWhat(o){
  return [o.client||'',o.type||o.descr||''].filter(Boolean).join(' \u00b7 ');
}
function mmMoney(o){
  var v=+o.order_val||0;
  var c=getJobCostPct(o.ref,v);
  var spent=(c.matSpent||0)+(c.labCost||0);
  var budget=(+o.mat_budget||0)+(+o.lab_budget||0);
  return {val:v,spent:spent,budget:budget,
    over:budget>0?spent-budget:0,
    overPct:budget>0?(spent-budget)/budget:0,
    mat:c.matSpent||0,lab:c.labCost||0,
    matB:+o.mat_budget||0,labB:+o.lab_budget||0};
}
function mmFacts(){
  var L=wipBase();
  var f={jobs:L.length,val:0,risk:[],late:[],noplan:[],stalled:[],noact:[],
         slipped:[],waiting:[],over:[],uninv:[],unpaid:[],done7:0,doneVal:0};
  L.forEach(function(o){
    var v=+o.order_val||0; f.val+=v;
    var r=deliveryRisk(o);
    if(r.level==='cannot')f.risk.push({o:o,r:r,v:v});
    if(o.due&&dd(o.due)<0)f.late.push({o:o,days:Math.abs(dd(o.due)),v:v});
    if(!o.planned_date)f.noplan.push({o:o,v:v});
    var mv=wipMoved(o);
    if(mv>=30)f.stalled.push({o:o,days:mv,v:v});
    if(!o.next_action)f.noact.push({o:o,v:v});
    var sl=wipSlip(o);
    if(sl>0)f.slipped.push({o:o,days:sl,v:v,why:o.plan_reason||''});
    var mat=materialReady(o.ref);
    if(mat&&mat.state==='waiting')f.waiting.push({o:o,v:v,date:mat.date});
    var m=mmMoney(o);
    if(m.budget>0&&m.over>0)f.over.push({o:o,m:m});
    /* money the platform is sitting on */
    if(o.actual_delivery&&!o.invoiced)f.uninv.push({o:o,v:v,days:Math.abs(dd(o.actual_delivery))});
  });
  [f.risk,f.late,f.noplan,f.stalled,f.noact,f.slipped,f.waiting,f.uninv].forEach(function(A){
    A.sort(function(a,b){return (b.v||0)-(a.v||0);});});
  f.over.sort(function(a,b){return b.m.over-a.m.over;});
  f.lateVal=f.late.reduce(function(a,x){return a+x.v;},0);
  f.riskVal=f.risk.reduce(function(a,x){return a+x.v;},0);
  f.stalledVal=f.stalled.reduce(function(a,x){return a+x.v;},0);
  f.noactVal=f.noact.reduce(function(a,x){return a+x.v;},0);
  f.waitVal=f.waiting.reduce(function(a,x){return a+x.v;},0);
  f.overVal=f.over.reduce(function(a,x){return a+x.m.over;},0);
  f.uninvVal=f.uninv.reduce(function(a,x){return a+x.v;},0);
  f.noplanVal=f.noplan.reduce(function(a,x){return a+x.v;},0);
  return f;
}
function mmTile(label,val,sub,col,tone){
  return '<div style="flex:1 1 190px;background:'+(tone||'#fff')+';border:1px solid '
   +(tone?'transparent':'var(--border)')+';border-top:3px solid '+col+';border-radius:9px;padding:12px 14px">'
   +'<div style="font-size:9.5px;font-weight:700;color:#6B7682;text-transform:uppercase;letter-spacing:.07em">'
   +esc(label)+'</div>'
   +'<div class="dnum" style="font-size:25px;font-weight:700;line-height:1.15;color:'+col+'">'+val+'</div>'
   +'<div style="font-size:10.5px;color:#6B7682;margin-top:1px">'+sub+'</div></div>';
}
/* a short list of jobs under a heading, biggest value first */
function mmList(title, rows, note, col){
  if(!rows.length)return '';
  return '<div style="margin-bottom:14px">'
   +'<div style="display:flex;align-items:baseline;gap:9px;margin-bottom:6px">'
   +'<div style="font-size:12px;font-weight:700;color:var(--navy)">'+esc(title)+'</div>'
   +'<div style="font-size:11px;color:var(--muted)">'+note+'</div></div>'
   +'<div style="border:1px solid var(--border);border-left:3px solid '+col+';border-radius:7px;overflow:hidden">'
   +rows.slice(0,6).map(function(r,i){
      return '<div class="mmRow" data-id="'+esc(r.id||'')+'" style="display:flex;gap:11px;align-items:baseline;'
       +'padding:7px 12px;font-size:11.5px;cursor:pointer;'
       +(i?'border-top:1px solid #F2F5F8':'')+'">'
       +'<span class="mono" style="font-weight:700;min-width:70px">'+esc(r.ref)+'</span>'
       +'<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'
         +esc(r.what)+'</span>'
       +'<span style="color:'+col+';font-weight:700;white-space:nowrap">'+r.flag+'</span>'
       +'<span class="mono" style="color:var(--muted);min-width:92px;text-align:right">'+r.money+'</span>'
       +'</div>';}).join('')
   +(rows.length>6?'<div style="padding:6px 12px;font-size:10.5px;color:var(--muted);'
      +'border-top:1px solid #F2F5F8">and '+(rows.length-6)+' more</div>':'')
   +'</div></div>';
}
function rMorning(){
  var f=mmFacts(),ns=nowStamp();
  var h='';

  h+='<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px">'
   +'<div><div style="font-size:17px;font-weight:700;color:var(--navy)">Morning meeting</div>'
   +'<div style="font-size:11.5px;color:var(--muted)">'+ns.d+' at '+ns.t
     +' · '+f.jobs+' live jobs · '+R(f.val)+' on the book</div></div>'
   +'<span style="flex:1"></span>'
   +'<button class="btn btn-sm" id="mmBack">← Back to the job list</button>'
   +'<button class="btn btn-p btn-sm" id="mmPrint">&#128196; Print the agenda</button>'
   +'</div>';

  /* ---- where we stand ---- */
  h+='<div class="card"><div class="card-hd"><h3>Where we stand</h3></div>'
   +'<div style="padding:14px 15px;display:flex;gap:10px;flex-wrap:wrap">'
   +mmTile('Cannot make the date',f.risk.length,R(f.riskVal)+' at risk',
      f.risk.length?'#C0392B':'#2F7A4F',f.risk.length?'#FDF3F3':'')
   +mmTile('Past the client date',f.late.length,R(f.lateVal)+' overdue',
      f.late.length?'#C0392B':'#2F7A4F',f.late.length?'#FDF3F3':'')
   +mmTile('No delivery date set',f.noplan.length,R(f.noplanVal)+' unplanned',
      f.noplan.length?'#C8891A':'#2F7A4F')
   +mmTile('Waiting on material',f.waiting.length,R(f.waitVal)+' held up',
      f.waiting.length?'#C8891A':'#2F7A4F')
   +'</div></div>';

  /* ---- where time is going ---- */
  var timeRows=function(A,fmt){return A.map(function(x){
    return {ref:x.o.ref,id:x.o.id,what:mmWhat(x.o),
            flag:fmt(x),money:R(x.v)};});};
  var hTime=''
   +mmList('Stalled — no action movement',
      timeRows(f.stalled,function(x){return x.days+' days still';}),
      f.stalled.length+' jobs · '+R(f.stalledVal)+' standing still',' #C0392B'.trim())
   +mmList('No action agreed',
      timeRows(f.noact,function(){return 'nothing agreed';}),
      f.noact.length+' jobs · '+R(f.noactVal)+' with nobody committed','#C8891A')
   +mmList('Dates moved out',
      timeRows(f.slipped,function(x){return '+'+x.days+' days'+(x.why?' · '+x.why:'');}),
      f.slipped.length+' jobs have moved since they were planned','#C8891A')
   +mmList('Material lands too late to make the date',
      f.risk.map(function(x){return {ref:x.o.ref,id:x.o.id,
        what:mmWhat(x.o),
        flag:x.r.why,money:R(x.v)};}),
      'the shop cannot start in time','#C0392B');
  h+='<div class="card"><div class="card-hd"><h3>Where time is going</h3></div>'
   +'<div style="padding:14px 15px">'
   +(hTime||'<div class="empty">Nothing is stalled, every job has an action and no date has moved.</div>')
   +'</div></div>';

  /* ---- where money is sitting ---- */
  var hMoney=''
   +mmList('Spending past the quoted budget',
      f.over.map(function(x){return {ref:x.o.ref,id:x.o.id,
        what:mmWhat(x.o),
        flag:'over by '+Math.round(x.m.overPct*100)+'%',
        money:R(x.m.over)};}),
      f.over.length+' jobs · '+R(f.overVal)+' spent above budget','#C0392B')
   +mmList('Delivered but not invoiced',
      f.uninv.map(function(x){return {ref:x.o.ref,id:x.o.id,
        what:mmWhat(x.o),
        flag:x.days+' days since delivery',money:R(x.v)};}),
      f.uninv.length+' jobs · '+R(f.uninvVal)+' earned and not billed','#C0392B')
   +mmList('On the book with no value',
      wipBase().filter(function(o){return !(+o.order_val>0);})
        .map(function(o){return {ref:o.ref,id:o.id,
          what:mmWhat(o),
          flag:'no order value',money:'—'};}),
      'these jobs count for nothing in any figure above','#C8891A');
  h+='<div class="card"><div class="card-hd"><h3>Where money is sitting</h3></div>'
   +'<div style="padding:14px 15px">'
   +(hMoney||'<div class="empty">Nothing is over budget and everything delivered has been invoiced.</div>')
   +'</div></div>';

  /* ---- what to decide today ---- */
  var D=[];
  f.risk.slice(0,3).forEach(function(x){
    D.push(['Move the date or chase the supplier',x.o.ref+' — '+x.r.why+'. '+R(x.v)+' at stake.']);});
  f.late.slice(0,3).forEach(function(x){
    D.push(['Tell the client, or commit to a date',x.o.ref+' is '+x.days+' days past what they were promised. '+R(x.v)+'.']);});
  f.stalled.slice(0,2).forEach(function(x){
    D.push(['Nothing has moved in '+x.days+' days',x.o.ref+' — '+(x.o.client||'')+'. Agree the next step or close it. '+R(x.v)+'.']);});
  f.uninv.slice(0,2).forEach(function(x){
    D.push(['Invoice it',x.o.ref+' was delivered '+x.days+' days ago and has not been billed. '+R(x.v)+'.']);});
  f.over.slice(0,2).forEach(function(x){
    D.push(['Spending is past the quote',x.o.ref+' is '+R(x.m.over)+' over its budget. Decide whether to claim or absorb it.']);});
  h+='<div class="card"><div class="card-hd"><h3>What to decide today '
   +'<span style="font-weight:400;color:var(--muted);font-size:11px">ranked by what it costs to leave it</span></h3></div>'
   +'<div style="padding:14px 15px">'
   +(D.length?D.slice(0,8).map(function(d,i){
      return '<div style="display:flex;gap:11px;padding:9px 0'+(i?';border-top:1px solid #F2F5F8':'')+'">'
       +'<span style="flex:0 0 22px;height:22px;border-radius:50%;background:var(--navy);color:#fff;'
         +'font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center">'+(i+1)+'</span>'
       +'<div style="flex:1;min-width:0"><div style="font-size:12.5px;font-weight:700;color:var(--navy)">'
         +esc(d[0])+'</div>'
       +'<div style="font-size:11.5px;color:#58595B;line-height:1.55;margin-top:1px">'+esc(d[1])+'</div></div>'
       +'</div>';}).join('')
     :'<div class="empty">Nothing needs a decision this morning.</div>')
   +'</div></div>';

  /* ---- by business unit ---- */
  var byBU={};
  wipBase().forEach(function(o){
    var b=jobHeldBy(o)||o.bu||'Unallocated';
    if(!byBU[b])byBU[b]={n:0,v:0,late:0,stall:0,noact:0};
    var x=byBU[b];x.n++;x.v+=+o.order_val||0;
    if(o.due&&dd(o.due)<0)x.late++;
    if(wipMoved(o)>=30)x.stall++;
    if(!o.next_action)x.noact++;
  });
  var buRows=Object.keys(byBU).sort(function(a,b){return byBU[b].v-byBU[a].v;});
  h+='<div class="card"><div class="card-hd"><h3>By business unit</h3></div>'
   +'<div class="tw"><table><thead><tr><th>Business unit</th><th style="text-align:center">Jobs</th>'
   +'<th class="num">Value</th><th style="text-align:center">Past due</th>'
   +'<th style="text-align:center">Stalled</th><th style="text-align:center">No action</th></tr></thead><tbody>'
   +buRows.map(function(b){
      var x=byBU[b];
      var bad=function(n){return n?'<b style="color:#C0392B">'+n+'</b>':'<span style="color:#CBD5E0">0</span>';};
      return '<tr><td><span class="badge b-bu">'+esc(b)+'</span></td>'
       +'<td style="text-align:center" class="mono">'+x.n+'</td>'
       +'<td class="num mono">'+R(x.v)+'</td>'
       +'<td style="text-align:center">'+bad(x.late)+'</td>'
       +'<td style="text-align:center">'+bad(x.stall)+'</td>'
       +'<td style="text-align:center">'+bad(x.noact)+'</td></tr>';}).join('')
   +'</tbody></table></div></div>';
  return h;
}
/* the same screen, on paper, for the people round the table */
function morningPrint(){
  var el=document.getElementById('view');
  if(!el)return;
  var w=window.open('','_blank');
  if(!w){toast('Allow pop-ups to print the agenda','e');return;}
  var ns=nowStamp();
  w.document.write('<!doctype html><html><head><meta charset="utf-8">'
   +'<title>Morning meeting '+ns.d+'</title><style>'
   +'body{font-family:Segoe UI,Arial,sans-serif;color:#58595B;margin:22px;font-size:12px}'
   +'h3{color:#1F4D78;font-size:14px;margin:16px 0 7px;border-bottom:2px solid #29ABE2;padding-bottom:4px}'
   +'table{width:100%;border-collapse:collapse;font-size:11px}'
   +'th{background:#2E74B5;color:#fff;text-align:left;padding:5px 7px;font-size:10px}'
   +'td{padding:4px 7px;border-bottom:1px solid #e8edf3}'
   +'.card-hd-r,.btn,button{display:none!important}'
   +'.dnum{font-size:18px;font-weight:700}'
   +'@page{size:A4;margin:12mm}</style></head><body>'
   +'<div style="border-bottom:3px solid #1F4D78;padding-bottom:7px;margin-bottom:12px">'
   +'<b style="color:#1F4D78;font-size:16px">MMSS \u2014 Morning meeting</b><br>'
   +'<span style="font-size:11px">'+ns.d+' at '+ns.t+'</span></div>'
   +el.innerHTML
   +'<div style="margin-top:18px;border-top:1px solid #d6dee8;padding-top:7px;font-size:9.5px;color:#8A94A0">'
   +'Mine Minerals Supplies &amp; Services \u00b7 Built for the Mine \u00b7 taken from the live WIP'
   +'</div></body></html>');
  w.document.close();
  setTimeout(function(){try{w.print();}catch(e){}},400);
}
function morningBind(){
  var bk=document.getElementById('mmBack');
  if(bk)bk.addEventListener('click',function(){mmView=false;go('wip');});
  var pr=document.getElementById('mmPrint');
  if(pr)pr.addEventListener('click',morningPrint);
  Array.prototype.forEach.call(document.querySelectorAll('.mmRow'),function(r){
    r.addEventListener('click',function(){
      var id=r.getAttribute('data-id');
      if(id&&canUpdateWIP())oWIP(id);});});
}
function rWIP(){
  if(mmView)return rMorning();
  var L=wipBase();
  var tot=L.reduce(function(s,o){return s+(+o.order_val||0);},0);
  var byStatus={};
  L.forEach(function(o){byStatus[o.status]=(byStatus[o.status]||0)+1;});
  var aged=L.filter(function(o){return wipAge(o)>90;});
  var agedV=aged.reduce(function(s,o){return s+(+o.order_val||0);},0);
  var noDue=L.filter(function(o){return !o.due;}).length;
  var late=L.filter(function(o){return o.due&&dd(o.due)<0;});
  var lateV=late.reduce(function(s,o){return s+(+o.order_val||0);},0);
  var noPlan=L.filter(function(o){return !o.planned_date;}).length;
  var stalled=L.filter(function(o){return wipMoved(o)>=30;}).length;

  /* The ageing strip answers "where is the age", so it carries every filter
     except the bucket itself - otherwise picking one bucket would empty the
     other three and you could not switch. */
  var _kb=wipBucket;wipBucket=null;
  var AG=wipFiltered();
  wipBucket=_kb;
  var bc=[0,0,0,0],bv=[0,0,0,0];
  AG.forEach(function(o){var i=wipBucketOf(wipAge(o));bc[i]++;bv[i]+=(+o.order_val||0);});
  var agTot=AG.reduce(function(a,o){return a+(+o.order_val||0);},0);
  var maxV=Math.max(agTot,1);

  /* a tile is a selector: clicking it narrows the list AND every chart below.
     `sel` marks the one in force so it is obvious what is being looked at. */
  var kSel=function(kind,val){
    if(kind==='all')return false;        /* this one clears, it never selects */
    return (kind==='bucket')?(wipBucket===val):(wipF.fl===val);
  };
  var kTile=function(cls,label,value,sub,kind,val){
    var on=kSel(kind,val);
    return '<button class="kpi wipKpi '+cls+(on?' kpiOn':'')+'" data-k="'+kind+'" data-v="'+esc(String(val))+'"'
     +' title="'+(on?'Showing only these \u2014 click to show everything':'Show only these, everywhere on this tab')+'">'
     +'<div class="kpi-l">'+label+(on?' <span style="font-size:9px">\u25c0 showing</span>':'')+'</div>'
     +'<div class="kpi-v">'+value+'</div><div class="kpi-s">'+sub+'</div></button>';
  };
  var h=euDayBanner()+'<div class="kpis">'
  +kTile('cn','Live WIP'+(wipBucket!==null||wipF.fl||wipF.bu||wipF.st||wipF.q
      ?' <span style="font-size:9px;color:#C05621">\u21ba show all</span>':''),
    R(tot),L.length+' jobs &middot; '
    +WIP_STATUSES.map(function(s){return (byStatus[s]||0)+' '+s.toLowerCase();}).join(' &middot; '),'all','')
  +kTile(aged.length?'cr':'cg','Aged 90+ days',R(agedV),
     aged.length+' jobs &middot; '+(tot>0?Math.round(agedV/tot*100):0)+'% of WIP','bucket',3)
  +kTile(noDue?'ca':'cg','No due date',noDue,
     (L.length?Math.round(noDue/L.length*100):0)+'% of the book','fl','No due date')
  +kTile(late.length?'cr':'cg','Past due',late.length,R(lateV),'fl','Past client due')
  +kTile(noPlan?'ca':'cg','No planned date',noPlan,'Set in the meeting','fl','No planned date')
  +kTile(stalled?'cgo':'cg','Stalled 30+ days',stalled,'No action movement','fl','Stalled 30+ days')
  +(function(){
     var dl=L.filter(function(x){return !x.actual_delivery&&x.planned_date&&dd(x.planned_date)<0;}).length;
     var mo=L.filter(function(x){return wipSlip(x)>0;});
     var av=mo.length?Math.round(mo.reduce(function(s,x){return s+wipSlip(x);},0)/mo.length):0;
     return kTile(dl?'cr':'cg','Delivery late',dl,'Past planned, not delivered','fl','Delivery late')
      +kTile(mo.length?'cgo':'cg','Dates moved out',mo.length,
         (av?'Avg slip '+av+' days':'None'),'fl','Date moved out');})()
  +'</div>';

  // ageing strip
  h+='<div class="card"><div class="card-hd"><h3>Ageing &mdash; days since order received</h3>'
   +'<div class="card-hd-r"><span style="font-size:11px;color:var(--muted)">Click a bucket to filter</span>'
   +'<button class="btn btn-sm" id="wipClr">Show all</button></div></div>'
   +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">';
  for(var i=0;i<4;i++){
    var selc=(wipBucket===i);
    h+='<button class="wipab" data-b="'+i+'" style="text-align:left;background:'+(selc?'#ebf4ff':'#fff')+';border:none;border-right:1px solid var(--border);border-top:3px solid '+WIP_BCOL[i]+';padding:12px 15px;cursor:pointer;font-family:inherit;width:100%">'
     +'<div class="kpi-l">'+WIP_BLBL[i]+'</div>'
     +'<div class="kpi-v" style="font-size:17px">'+R(bv[i])+'</div>'
     +'<div class="kpi-s">'+bc[i]+' jobs &middot; '+(agTot>0?Math.round(bv[i]/agTot*100):0)+'%</div>'
     +'<div style="height:4px;background:#edf2f7;border-radius:3px;margin-top:8px;overflow:hidden"><i style="display:block;height:100%;border-radius:3px;width:'+(tot>0?bv[i]/maxV*100:0)+'%;background:'+WIP_BCOL[i]+'"></i></div>'
     +'</button>';
  }
  h+='</div></div>';

  // BU bars - drawn from exactly what is selected, not the whole book
  var BUSET=wipFiltered();
  var bus={};
  BUSET.forEach(function(o){
    var k=o.bu||'Unassigned';
    if(!bus[k])bus[k]={v:0,n:0,b:[0,0,0,0]};
    bus[k].v+=(+o.order_val||0);bus[k].n++;
    bus[k].b[wipBucketOf(wipAge(o))]+=((+o.order_val||0)||1);
  });
  var arr=Object.keys(bus).map(function(k){return [k,bus[k]];}).sort(function(a,b){return b[1].v-a[1].v;});
  var bmax=arr.length?(arr[0][1].v||1):1;
  var selV=BUSET.reduce(function(a,o){return a+(+o.order_val||0);},0);
  var narrowed=(BUSET.length!==L.length);
  h+='<div class="card"><div class="card-hd"><h3>WIP by business unit'
   +(narrowed?' <span style="font-weight:400;color:#C05621;font-size:11px">\u2014 '+wipSelLabel()
      +' only &middot; '+BUSET.length+' of '+L.length+' jobs &middot; '+R(selV)+'</span>':'')
   +'</h3><div class="card-hd-r">'
   +(narrowed?'<button class="btn btn-sm" id="wipClr2">Show all</button>':'')
   +'<span style="font-size:11px;color:var(--muted)">Segments are ageing buckets</span></div></div>'
   +'<div style="padding:12px 17px;display:flex;flex-direction:column;gap:9px">';
  if(!arr.length)h+='<div class="empty" style="padding:22px">Nothing matches what you have selected</div>';
  arr.forEach(function(x){
    var k=x[0],d=x[1],bt=d.b.reduce(function(s,y){return s+y;},0)||1;
    var segs='';
    for(var j=0;j<4;j++){if(d.b[j])segs+='<i style="display:block;height:100%;width:'+(d.b[j]/bt*100)+'%;background:'+WIP_BCOL[j]+'"></i>';}
    h+='<div style="display:grid;grid-template-columns:120px 1fr 110px 44px;gap:10px;align-items:center;font-size:12px">'
     +'<div style="font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+k+'</div>'
     +'<div style="height:17px;background:#f1f5f9;border-radius:4px;overflow:hidden;display:flex;width:'+Math.max(8,d.v/bmax*100)+'%">'+segs+'</div>'
     +'<div class="mono" style="text-align:right">'+R(d.v)+'</div>'
     +'<div class="mono" style="text-align:right;color:var(--muted)">'+d.n+'</div></div>';
  });
  h+='</div><div style="display:flex;gap:14px;flex-wrap:wrap;font-size:10px;color:var(--muted);padding:0 17px 12px">';
  for(var g=0;g<4;g++){h+='<span><i style="display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:4px;background:'+WIP_BCOL[g]+'"></i>'+WIP_BLBL[g].replace(' days','').replace(' – ','–')+'</span>';}
  h+='</div></div>';

  // job list
  h+='<div class="card"><div class="card-hd"><h3>Job list <span id="wipCnt" style="font-weight:400;color:var(--muted);font-size:11px"></span></h3>'
   +'<div class="card-hd-r"><button class="btn btn-sm" id="wipSub" title="Email every end user their agreed actions" style="background:#276749;color:#fff;border-color:#276749;font-weight:600">&#10003; Submit to End Users</button>'
   +'<button class="btn btn-sm" id="wipMM" title="One screen for the stand-up" style="background:var(--navy);color:#fff;border-color:var(--navy);font-weight:600">&#9728; Morning Meeting</button>'
   +'<button class="btn btn-p btn-sm" id="wipRep" title="Branded executive summary of the WIP, in PDF">&#128196; Executive Summary</button>'
   +'<button class="btn btn-sm" id="wipPrint">Print agenda</button>'
   +'<button class="btn btn-sm" id="wipXl">Excel</button></div></div>'
   +'<div class="toolbar"><input id="wipQ" placeholder="Search job, client or owner..." value="'+esc(wipF.q)+'">'
   +'<select id="wipBU"><option value=""'+(wipF.bu?'':' selected')+'>All BUs</option>'+BUS.map(function(b){return selOpt(b,wipF.bu);}).join('')+'</select>'
   +'<select id="wipSt"><option value=""'+(wipF.st?'':' selected')+'>All statuses</option>'
   +WIP_STATUSES.map(function(s){return selOpt(s,wipF.st);}).join('')+'</select>'
   +'<select id="wipFl"><option value=""'+(wipF.fl?'':' selected')+'>All jobs</option>'
   +['Due this week','Past client due','Delivery late','Date moved out','No due date','No planned date','Needs a date','Stalled 30+ days','No value','No owner'].map(function(s){return selOpt(s,wipF.fl);}).join('')+'</select>'
   +(wipF.bu||wipF.st||wipF.fl||wipF.q?'<button class="btn btn-sm" id="wipFclr" style="background:#fffbeb;border-color:#fcd34d;color:#92400e">\u2715 Clear filters</button>':'')
   +'</div>'
   +'<div class="tw"><table class="wipgrid"><thead><tr>'
   +'<th>Job #</th><th>Client</th><th>Value</th><th style="text-align:center">Age</th>'
   +'<th>Due</th><th>Planned</th><th>Actual</th><th>Status</th><th>Owner</th><th>Next action</th>'
   +'<th style="text-align:center">Last moved</th><th>Flags</th>'
   +'<th class="acts-pin">Actions</th>'
   +'</tr></thead><tbody id="wtb"><tr><td colspan="13" class="empty">Loading...</td></tr></tbody></table></div>'
   +'<div class="hint" style="font-size:11px;color:var(--muted);padding:9px 17px;background:#fcfcfd;border-top:1px solid var(--border);line-height:1.5">'
   +'Open, in progress and on hold jobs from the Order Book, grouped by business unit, oldest first. Completed, invoiced and cancelled jobs drop off automatically. <strong>Last moved</strong> is days since the next action was changed &mdash; it shows which jobs are being carried rather than worked.</div>'
   +'</div>';
  return h;
}

function wipFiltered(){
  var s=(wipF.q||'').toLowerCase(),bu=wipF.bu,st=wipF.st,fl=wipF.fl;
  var f=wipBase().filter(function(o){
    var a=wipAge(o);
    if(wipBucket!==null){var b=WIP_BUCKETS[wipBucket];if(a<b[0]||a>b[1])return false;}
    if(bu&&o.bu!==bu)return false;
    if(st&&o.status!==st)return false;
    if(fl==='Due this week'){if(o.actual_delivery||!o.planned_date)return false;var dw=dd(o.planned_date);if(dw<0||dw>7)return false;}
    if(fl==='Delivery late'){if(o.actual_delivery||!o.planned_date||dd(o.planned_date)>=0)return false;}
    if(fl==='Date moved out'&&wipSlip(o)<=0)return false;
    if(fl==='Needs a date'&&o.due)return false;
    if(fl==='Stalled 30+ days'&&wipMoved(o)<30)return false;
    if(fl==='No value'&&(+o.order_val))return false;
    if(fl==='No owner'&&o.wip_owner)return false;
    if(fl==='Past client due'&&!(o.due&&dd(o.due)<0))return false;
    if(fl==='No planned date'&&o.planned_date)return false;
    if(fl==='No due date'&&o.due)return false;
    if(s&&((o.ref||'')+(o.client||'')+(o.wip_owner||'')+(o.bu||'')).toLowerCase().indexOf(s)<0)return false;
    return true;
  });
  f.sort(function(a,b){
    var ab=(a.bu||'zz'),bb=(b.bu||'zz');
    if(ab!==bb)return ab<bb?-1:1;
    return wipAge(b)-wipAge(a);
  });
  return f;
}
function wipScopeLabel(){
  var p=[];
  if(wipF.bu)p.push(wipF.bu);
  if(wipF.st)p.push(wipF.st);
  if(wipF.fl)p.push(wipF.fl);
  if(wipBucket!==null)p.push(WIP_BLBL[wipBucket]);
  if(wipF.q)p.push('search "'+wipF.q+'"');
  return p.length?p.join(' \u00b7 '):'All live jobs \u00b7 all business units';
}
function fWIP(){
  if(mmView)return;                 /* the meeting view has no job table */
  if(!document.getElementById('wtb'))return;
  wipKeep();
  var f=wipFiltered();
  var rows='',cur='__';
  f.forEach(function(o){
    var k=o.bu||'Unassigned';
    if(k!==cur){
      cur=k;
      var g=f.filter(function(x){return (x.bu||'Unassigned')===k;});
      var gv2=g.reduce(function(s2,x){return s2+(+x.order_val||0);},0);
      rows+='<tr><td colspan="13" style="background:#f1f5f9;font-weight:600;font-size:11px;color:var(--navy);padding:7px 16px">'+k+' &nbsp;&middot;&nbsp; '+g.length+' job'+(g.length===1?'':'s')+' &nbsp;&middot;&nbsp; '+R(gv2)+'</td></tr>';
    }
    var a=wipAge(o),mv=wipMoved(o);
    var nL=jobLines(o.ref).length;
    rows+='<tr>'
     +'<td><button class="btn-g wipJ" data-ref="'+(o.ref||'')+'" style="font-family:monospace;font-size:11px;font-weight:600;color:var(--navy);padding:2px 4px">'
       +'<span style="font-size:9px;color:#a0aec0;display:inline-block;transform:rotate('+(wipOpen[o.ref]?'90':'0')+'deg)">&#9654;</span> '+(o.ref||'')
       +(nL?' <span style="font-size:9px;font-weight:700;background:#edf2f7;color:#4a5568;border-radius:9px;padding:0 5px">'+nL+'</span>':'')+'</button></td>'
     +'<td style="max-width:160px" title="'+(o.client||'').replace(/"/g,'')+'">'
       +'<span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+(o.client||'')+'</span>'
       +(jobRoute(o).length>1?'<span style="display:block;margin-top:3px">'+routeChips(o,true)+'</span>':'')+'</td>'
     +'<td class="mono">'+((+o.order_val)?R(o.order_val):'<span style="color:#cbd5e0">—</span>')+'</td>'
     +'<td style="text-align:center">'+wipAgePill(a)+'</td>'
     +'<td class="mono">'+(o.due?fd(o.due):'<span style="color:#cbd5e0">—</span>')+'</td>'
     +'<td class="mono">'+(o.planned_date?'<span style="color:#276749;font-weight:500">'+fd(o.planned_date)+'</span>'+(wipSlip(o)>0?'<span style="display:block;font-size:9px;color:#805ad5;font-weight:700">was '+fd(o.planned_first)+'</span>':''):'<span style="color:#cbd5e0">—</span>')+'</td>'
     +'<td class="mono">'+(o.actual_delivery?'<span style="font-weight:600">'+fd(o.actual_delivery)+'</span>':'<span style="color:#cbd5e0">—</span>')+'</td>'
     +'<td>'+obadge(o.status)+'</td>'
     +'<td style="font-size:11px'+(o.wip_owner?'':';color:#cbd5e0;font-style:italic')+'">'+(o.wip_owner||'unassigned')+'</td>'
     +'<td style="max-width:186px;overflow:hidden;text-overflow:ellipsis;font-size:11px;color:#4a5568'+(o.next_action?'':';color:#cbd5e0;font-style:italic')+'" title="'+(o.next_action||'').replace(/"/g,'')+'">'+(o.next_action||'none set')+'</td>'
     +'<td style="text-align:center"><span class="mono"'+(mv>=30?' style="color:#c53030;font-weight:700"':'')+'>'+mv+'d</span>'
       +(o.updated_by?'<span style="display:block;font-size:9px;color:#a0aec0" title="'+esc(stampFull(o.updated_at))+'">'+esc(String(o.updated_by).split(' ')[0])+' \u00b7 '+stampAgo(o.updated_at)+'</span>':'')+'</td>'
     +'<td>'+wipFlags(o)+'</td>'
     +'<td class="acts-pin">'
     +(function(){
        if(!canUpdateWIP())return '';
        var mine=euSelfOrSelf();
        if(!mine||!mine.name)return '';
        if(euJobsFor(mine).indexOf(o)<0)return '';
        var on=o.action_confirmed_at&&String(o.action_confirmed_at).slice(0,10)===td();
        return '<button class="btn-g wipCf" data-id="'+o.id+'" data-on="'+(on?1:0)+'"'
         +' title="'+(on?'Confirmed today \u2014 click to undo':'Mark this action as updated today')+'"'
         +' style="font-size:13px;color:'+(on?'#276749':'#CBD5E0')+';font-weight:700">'
         +(on?'&#10003;':'&#9711;')+'</button> ';})()
     +(canUpdateWIP()
        ?'<button class="btn-g wipE" data-id="'+o.id+'" title="Update planned date, owner and action">&#9998;</button>'
        :'<span title="You can see the WIP but not change it" style="color:#CBD5E0;font-size:13px">&#9998;</span>')
     +(canRelease(o)
        ?(nextBU(o)
          ?' <button class="btn-g wipRel" data-id="'+o.id+'" title="Release to '+esc(nextBU(o))+'" style="color:#276749;font-weight:700;font-size:14px">&#10140;</button>'
          :' <button class="btn-g wipRel" data-id="'+o.id+'" title="Set the route through the business units" style="color:#a0aec0;font-size:13px">&#8644;</button>')
        :'')
     +'</td>'
     +'</tr>';
    if(wipOpen[o.ref])rows+='<tr><td colspan="13" style="background:#fbfcfe;padding:0">'+wipLinePanel(o)+'</td></tr>';
  });
  var tv=f.reduce(function(s2,o){return s2+(+o.order_val||0);},0);
  document.getElementById('wtb').innerHTML=rows||'<tr><td colspan="13" class="empty">No jobs match</td></tr>';
  var c=document.getElementById('wipCnt');
  if(c)c.textContent='— '+f.length+' shown · '+R(tv);
  Array.prototype.forEach.call(document.querySelectorAll('.wipRel'),function(b){
    b.addEventListener('click',function(e){e.stopPropagation();oRelease(b.getAttribute('data-id'));});});
  Array.prototype.forEach.call(document.querySelectorAll('.wipCf'),function(b){
    b.addEventListener('click',function(e){e.stopPropagation();
      if(b.getAttribute('data-on')==='1')unconfirmAction(b.getAttribute('data-id'));
      else confirmAction(b.getAttribute('data-id'));});});
  Array.prototype.forEach.call(document.querySelectorAll('.wipE'),function(b){
    b.addEventListener('click',function(){oWIP(b.getAttribute('data-id'));});
  });
  Array.prototype.forEach.call(document.querySelectorAll('.finClaim'),function(b){
    b.addEventListener('click',function(e){e.stopPropagation();oClaim(null,b.getAttribute('data-ref'));});
  });
  Array.prototype.forEach.call(document.querySelectorAll('.finEdit'),function(b){
    b.addEventListener('click',function(e){e.stopPropagation();oClaim(b.getAttribute('data-id'));});
  });
  Array.prototype.forEach.call(document.querySelectorAll('.wipJ'),function(b){
    b.addEventListener('click',function(){var r=b.getAttribute('data-ref');wipOpen[r]=!wipOpen[r];fWIP();});
  });

}

function wipBind(){
  if(mmView){morningBind();return;}
  /* a tile toggles: click it to narrow everything, click it again to undo */
  Array.prototype.forEach.call(document.querySelectorAll('.wipKpi'),function(b){
    b.addEventListener('click',function(){
      var k=b.getAttribute('data-k'),v=b.getAttribute('data-v');
      if(k==='all'){wipBucket=null;wipF.fl='';wipF.bu='';wipF.st='';wipF.q='';}
      else if(k==='bucket'){
        var n=+v;
        wipBucket=(wipBucket===n)?null:n;
        wipF.fl='';                       /* the two would fight each other */
      }else{
        wipF.fl=(wipF.fl===v)?'':v;
        wipBucket=null;
      }
      go('wip');
    });});
  var c2=document.getElementById('wipClr2');
  if(c2)c2.addEventListener('click',function(){
    wipBucket=null;wipF.fl='';wipF.bu='';wipF.st='';wipF.q='';go('wip');});
  var mb=document.getElementById('wipMM');
  if(mb)mb.addEventListener('click',function(){mmView=true;go('wip');});
  var sb=document.getElementById('euSubBtn');
  if(sb)sb.addEventListener('click',function(){
    var u=euSelfOrSelf();if(u)oEUSubmit(u.id,u);});
  Array.prototype.forEach.call(document.querySelectorAll('.wipab'),function(b){
    b.addEventListener('click',function(){
      var i=+b.getAttribute('data-b');
      wipBucket=(wipBucket===i)?null:i;
      go('wip');
    });
  });
  var c=document.getElementById('wipClr');
  if(c)c.addEventListener('click',function(){wipBucket=null;go('wip');});
  ['wipQ','wipBU','wipSt','wipFl'].forEach(function(id){
    var e=document.getElementById(id);
    if(e)e.addEventListener(id==='wipQ'?'input':'change',fWIP);
  });
  var p=document.getElementById('wipPrint');
  if(p)p.addEventListener('click',printWIP);
  var rp=document.getElementById('wipRep');
  if(rp)rp.addEventListener('click',function(){wipReport(false);});
  var sb2=document.getElementById('wipSub');
  if(sb2)sb2.addEventListener('click',oWipSubmit);
  var fc=document.getElementById('wipFclr');
  if(fc)fc.addEventListener('click',function(){wipF={q:'',bu:'',st:'',fl:''};go('wip');});
  var x=document.getElementById('wipXl');
  if(x)x.addEventListener('click',function(){
    var L=wipBase().slice().sort(function(a,b){return wipAge(b)-wipAge(a);});
    xlx(L.map(function(o){return {ref:o.ref,client:o.client,bu:o.bu,val:+o.order_val||0,
      age:wipAge(o),due:o.due||'',plan:o.planned_date||'',st:o.status,
      own:o.wip_owner||'',act:o.next_action||'',mv:wipMoved(o)};}),
      [{l:'Job #',k:'ref',w:12},{l:'Client',k:'client',w:34},{l:'BU',k:'bu',w:16},
       {l:'Value',k:'val',w:14},{l:'Age (days)',k:'age',w:11},{l:'Due',k:'due',w:12},
       {l:'Planned',k:'plan',w:12},{l:'Status',k:'st',w:13},{l:'Owner',k:'own',w:14},
       {l:'Next action',k:'act',w:40},{l:'Last moved',k:'mv',w:11}],
      'MM_WIP_'+td()+'.xlsx','WIP');
  });
}

function oWIP(id){
  if(!canUpdateWIP()){toast('You can see the WIP but not change it','i');return;}
  var o=null;for(var i=0;i<orders.length;i++){if(orders[i].id===id){o=orders[i];break;}}
  if(!o)return;
  var owners={},reg={};
  eusers.forEach(function(u){if(u.active&&u.name){owners[u.name]=1;reg[u.name]=u;}});
  orders.forEach(function(x){if(x.wip_owner)owners[x.wip_owner]=1;});
  CAPTAINS.forEach(function(x){owners[x]=1;});
  var olist=Object.keys(owners).sort();
  var cw=o.wip_owner||'';
  var warn=cw&&!reg[cw]
    ?'<div style="background:#fffbeb;border:1px solid #fcd34d;color:#92400e;border-radius:7px;padding:8px 11px;font-size:11px;line-height:1.5;margin-bottom:11px">'
     +'<b>'+esc(cw)+'</b> is not on the End Users register, so this job will not be included when you submit the WIP. '
     +'Pick a registered name, or add them under End Users.</div>':'';
  openM('<div class="mtitle">'+(o.ref||'')+' &mdash; WIP update</div>'
   +'<div style="background:#f4f6f9;border-radius:8px;padding:11px;margin-bottom:12px;font-size:12px;line-height:1.7">'
   +'<strong>'+(o.client||'')+'</strong><br>'
   +(o.bu||'')+' &middot; '+((+o.order_val)?R(o.order_val):'no value captured')+' &middot; '
   +wipAge(o)+' days old'+(o.due?' &middot; due '+fd(o.due):' &middot; <span style="color:#9b1c1c">no due date</span>')+'</div>'
   +'<div class="f2">'
   +'<div class="mfr"><label>Planned delivery</label><input type="date" id="wPlan" value="'+(o.planned_date||'')+'"></div>'
   +'<div class="mfr"><label>Actual delivery</label><input type="date" id="wAct" value="'+(o.actual_delivery||'')+'"></div></div>'
   +'<div class="f2">'
   +'<div class="mfr"><label>Client due date</label><input type="date" id="wDue" value="'+(o.due||'')+'"></div>'
   +'<div class="mfr"><label>First promised</label><input value="'+(o.planned_first?fd(o.planned_first):'set on first save')+'" readonly></div></div>'
   +(wipSlip(o)>0?'<div style="background:#faf5ff;border:1px solid #d6bcfa;color:#44337a;border-radius:8px;padding:9px 12px;font-size:11px;margin-bottom:11px;line-height:1.5">'
     +'Planned delivery has moved out <b>'+wipSlip(o)+' days</b> across '+(+o.plan_moves||0)+' change'+((+o.plan_moves||0)===1?'':'s')+'. First promise was '+fd(o.planned_first)+'.</div>':'')
   +'<div class="f2">'
   +'<div class="mfr"><label>Owner &mdash; who this is assigned to</label><input id="wOwn" list="wOwnL" value="'+(o.wip_owner||'').replace(/"/g,'')+'" placeholder="Who owns this">'
   +'<datalist id="wOwnL">'+olist.map(function(n){return '<option value="'+n+'">'+(reg[n]?' ':'')+'</option>';}).join('')+'</datalist></div>'
   +'<div class="mfr"><label>Status</label><select id="wSt">'+['Open','In progress','On hold'].map(function(s){return '<option'+(o.status===s?' selected':'')+'>'+s+'</option>';}).join('')+'</select></div></div>'
   +'<div class="mfr"><label>Next action</label><textarea id="wNext" placeholder="One thing that moves this job forward">'+(o.next_action||'')+'</textarea></div>'
   +'<div class="mfr"><label>Reason, if the planned date is moving</label><input id="wRsn" value="'+(o.plan_reason||'').replace(/"/g,'')+'"></div>'
   +warn+routeEditor(o)+handoverTrail(o.ref)
   +'<div style="font-size:11px;color:var(--muted);margin-bottom:4px">Last moved '+wipMoved(o)+' days ago. Saving a changed action resets that counter.</div>'
   +'<div class="mfoot"><button class="btn" id="wCan">Cancel</button><button class="btn btn-p" id="wSav">Save</button></div>');
  document.getElementById('wCan').addEventListener('click',closeM);
  routeBind(o,null);
  document.getElementById('wSav').addEventListener('click',function(){
    var act=gv('wNext'),np=fmtD(gv('wPlan'));
    var b={planned_date:np,actual_delivery:fmtD(gv('wAct')),due:fmtD(gv('wDue')),
           wip_owner:gv('wOwn'),next_action:act,status:gv('wSt'),plan_reason:gv('wRsn')};
    if(np&&!o.planned_first)b.planned_first=np;
    else if(np&&o.planned_first&&np!==o.planned_date)b.plan_moves=(+o.plan_moves||0)+1;
    if(act!==(o.next_action||''))b.action_updated=td();
    b.updated_by=(cUser&&cUser.name)||'';
    b.updated_at=new Date().toISOString();
    var chg=[];
    ['planned_date','actual_delivery','due','wip_owner','next_action','status','plan_reason'].forEach(function(k){
      var was=o[k]||'',now=b[k]||'';
      if(String(was)!==String(now))chg.push(k.replace(/_/g,' ')+': '+(was||'blank')+' \u2192 '+(now||'blank'));
    });
    dbPatch('orders','id=eq.'+id,b)
      .then(function(){if(chg.length)return logAudit('WIP update','order',o.ref,chg.join('; '));})
      .then(function(){closeM();return loadAll();})
      .then(function(){go('wip');toast('WIP updated'+(chg.length?' \u00b7 '+chg.length+' change'+(chg.length===1?'':'s')+' logged':''),'s');})
      .catch(function(e){toast(e.message,'e');});
  });
}

/* ══════════════════ WIP EXECUTIVE SUMMARY REPORT ══════════════════ */
function mmLogo(){return (document.querySelector('.hdr-logo')||{}).src||'';}
function nowStamp(){
  var d=new Date();
  return {d:d.toLocaleDateString('en-ZA',{weekday:'long',day:'2-digit',month:'long',year:'numeric'}),
          t:d.toLocaleTimeString('en-ZA',{hour:'2-digit',minute:'2-digit'})};
}
function pctOf(a,b){return b>0?Math.round(a/b*100):0;}

/* ── what the fabrication floor says about the live jobs ───────────────────
   The register above carries the date the business has promised. This says
   what the fabrication calendar actually forecasts, and whether the labour
   the job needs still fits inside what it was sold for. */
function wipFabSection(){
  var F=fabLiveFeas();
  if(!F.length)return '';
  var live={};orders.filter(wipIsLive).forEach(function(o){live[normRef(o.ref)]=o;});
  var mine=F.filter(function(f){return live[normRef(f.ref)];});
  if(!mine.length)return '';

  var pc=function(x){return x===null?'&mdash;':Math.round(x*100)+'%';};
  var drift=mine.filter(function(f){
    var o=live[normRef(f.ref)];
    return f.finish&&o.planned_date&&f.finish!==String(o.planned_date).slice(0,10);});
  var over=mine.filter(function(f){return f.level==='over';});
  var tight=mine.filter(function(f){return f.level==='tight';});
  var kgLeft=mine.reduce(function(a,f){return a+(f.kgLeft||0);},0);
  var hrsLeft=mine.reduce(function(a,f){return a+Math.max(0,(f.allowed||0)-(f.allowedDone||0));},0);

  return '<h2>The fabrication floor</h2>'
   +'<table><thead><tr><th class="dh">Where it stands</th><th class="ch">Jobs</th>'
   +'<th class="nh">Still to fabricate</th><th class="dh">What it means</th></tr></thead><tbody>'
   +'<tr><td class="d">Jobs through the shop</td><td class="c">'+mine.length+'</td>'
   +'<td class="n">'+ton(kgLeft)+' t</td>'
   +'<td class="d">'+Math.round(hrsLeft)+' standard hours of work still owed on the floor.</td></tr>'
   +'<tr><td class="d">Forecast date differs from the promise</td>'
   +'<td class="c'+(drift.length?' hi':'')+'">'+drift.length+'</td><td class="n">&mdash;</td>'
   +'<td class="d">'+(drift.length
      ?'The calendar and the WIP disagree on these. Push the forecast across from the Fabrication '
       +'control tab, or move the calendar.'
      :'Every job’s promised date matches what the calendar forecasts.')+'</td></tr>'
   +'<tr><td class="d">Labour past what the job was sold for</td>'
   +'<td class="c'+(over.length?' hi':'')+'">'+over.length+'</td><td class="n">&mdash;</td>'
   +'<td class="d">'+(over.length
      ?'On these the labour alone exceeds the order value, before a rand of material.'
      :'No job is carrying more labour than it was sold for.')+'</td></tr>'
   +'<tr><td class="d">Labour tight against the value</td>'
   +'<td class="c">'+tight.length+'</td><td class="n">&mdash;</td>'
   +'<td class="d">Labour is over 60% of what the job was sold for — little room left for material.</td></tr>'
   +'</tbody></table>'

   +'<table><thead><tr><th class="dh">MM number</th><th class="dh">Business unit</th>'
   +'<th class="nh">Still to fabricate</th><th class="ch">WIP date</th><th class="ch">Forecast</th>'
   +'<th class="ch">Labour</th><th class="dh">Note</th></tr></thead><tbody>'
   +mine.slice(0,30).map(function(f){
      var o=live[normRef(f.ref)];
      var dif=f.finish&&o.planned_date&&f.finish!==String(o.planned_date).slice(0,10);
      return '<tr><td class="d"><b>'+esc(f.ref)+'</b></td>'
       +'<td class="d">'+esc((o&&o.bu)||'&mdash;')+'</td>'
       +'<td class="n">'+(f.kgLeft?ton(f.kgLeft)+' t':'&mdash;')+'</td>'
       +'<td class="c">'+(o.planned_date?fd(o.planned_date):'&mdash;')+'</td>'
       +'<td class="c'+(dif?' hi':'')+'">'+(f.finish?fd(f.finish):'&mdash;')+(dif?' &ne;':'')+'</td>'
       +'<td class="c'+(f.level==='over'?' hi':'')+'">'+pc(f.worst)+'</td>'
       +'<td class="d">'+esc(f.why||'')+'</td></tr>';}).join('')
   +(mine.length>30?'<tr><td class="d" colspan="7">and '+(mine.length-30)
      +' more, on the Fabrication control tab.</td></tr>':'')
   +'</tbody></table>';
}
function wipReport(allScope){
  var _sf=wipF,_sb=wipBucket;
  if(allScope){wipF={q:'',bu:'',st:'',fl:''};wipBucket=null;}
  try{wipReportBuild();}finally{if(allScope){wipF=_sf;wipBucket=_sb;}}
}
function wipReportBuild(){
  var L=wipFiltered();
  if(!L.length){toast('Nothing in scope to report on','e');return;}
  var ns=nowStamp(),logo=mmLogo();
  var tot=L.reduce(function(a,o){return a+(+o.order_val||0);},0);

  /* ---- aggregates ---- */
  var bc=[0,0,0,0],bv=[0,0,0,0];
  L.forEach(function(o){var i=wipBucketOf(wipAge(o));bc[i]++;bv[i]+=(+o.order_val||0);});
  var aged=L.filter(function(o){return wipAge(o)>90;});
  var agedV=aged.reduce(function(a,o){return a+(+o.order_val||0);},0);
  var late=L.filter(function(o){return o.due&&dd(o.due)<0;});
  var lateV=late.reduce(function(a,o){return a+(+o.order_val||0);},0);
  var dlate=L.filter(function(o){return !o.actual_delivery&&o.planned_date&&dd(o.planned_date)<0;});
  var dlateV=dlate.reduce(function(a,o){return a+(+o.order_val||0);},0);
  var moved=L.filter(function(o){return wipSlip(o)>0;});
  var avgSlip=moved.length?Math.round(moved.reduce(function(a,o){return a+wipSlip(o);},0)/moved.length):0;
  var noDue=L.filter(function(o){return !o.due;});
  var noPlan=L.filter(function(o){return !o.planned_date;});
  var noVal=L.filter(function(o){return !(+o.order_val);});
  var noOwn=L.filter(function(o){return !o.wip_owner;});
  var noAct=L.filter(function(o){return !o.next_action;});
  var stalled=L.filter(function(o){return wipMoved(o)>=30;});
  var stalledV=stalled.reduce(function(a,o){return a+(+o.order_val||0);},0);
  var delivered=L.filter(function(o){return o.actual_delivery;});
  var onTime=delivered.filter(function(o){
    var vs=o.planned_first||o.planned_date;
    return vs&&new Date(o.actual_delivery)<=new Date(vs);});
  var avgAge=Math.round(L.reduce(function(a,o){return a+wipAge(o);},0)/L.length);
  var byStatus={};L.forEach(function(o){byStatus[o.status]=(byStatus[o.status]||0)+1;});

  /* ---- finance roll-up ---- */
  var fin={ov:0,inv:0,rec:0,comm:0,sinv:0,spaid:0,od:0,odv:0};
  L.forEach(function(o){
    var f=jobFinance(o.ref);
    fin.ov+=f.orderVal;fin.inv+=f.invoiced;fin.rec+=f.received;
    fin.comm+=f.committed;fin.sinv+=f.supInv;fin.spaid+=f.supPaid;
    fin.od+=f.overdue;fin.odv+=f.overdueVal;});

  /* ---- procurement roll-up ---- */
  var allL=[];L.forEach(function(o){allL=allL.concat(jobLines(o.ref));});
  var pc={n:allL.length,
    po:allL.filter(function(l){return l.po_no;}).length,
    del:allL.filter(function(l){return l.actual_delivery;}).length,
    inv:allL.filter(function(l){return l.inv_no;}).length,
    paid:allL.filter(function(l){return l.pay_date;}).length,
    lateL:allL.filter(function(l){return !l.actual_delivery&&l.eta&&dd(l.eta)<0;}).length};
  pc.unpaidV=allL.filter(function(l){return !l.pay_date;}).reduce(function(a,l){return a+(+l.inv_value||0);},0);

  /* ---- by business unit ---- */
  var bus={};
  L.forEach(function(o){
    var k=o.bu||'Unassigned';
    if(!bus[k])bus[k]={v:0,n:0,age:0,late:0,np:0,st:0,b:[0,0,0,0]};
    var b=bus[k];
    b.v+=(+o.order_val||0);b.n++;b.age+=wipAge(o);
    if(o.due&&dd(o.due)<0)b.late++;
    if(!o.planned_date)b.np++;
    if(wipMoved(o)>=30)b.st++;
    b.b[wipBucketOf(wipAge(o))]++;});
  var buArr=Object.keys(bus).map(function(k){return [k,bus[k]];}).sort(function(a,b){return b[1].v-a[1].v;});

  /* ---- narrative ---- */
  var nar=[];
  nar.push('The book in scope carries <b>'+R(tot)+'</b> across <b>'+L.length+' live jobs</b>, '
   +'averaging '+avgAge+' days since the order was received. '
   +Object.keys(byStatus).sort().map(function(k){return byStatus[k]+' '+k.toLowerCase();}).join(', ')+'.');
  if(aged.length)nar.push('<b>'+R(agedV)+' ('+pctOf(agedV,tot)+'% of the book)</b> has been open longer than 90 days across '
   +aged.length+' job'+(aged.length===1?'':'s')+'. That is the single largest call on working capital and the first thing to work through.');
  else nar.push('Nothing in scope has been open longer than 90 days, which is where this book should stay.');
  if(dlate.length)nar.push(dlate.length+' job'+(dlate.length===1?' is':'s are')+' past the planned delivery date without a delivery recorded, worth '+R(dlateV)+'.');
  if(moved.length)nar.push('Planned dates have moved out on '+moved.length+' job'+(moved.length===1?'':'s')+', by an average of '+avgSlip+' days. Dates move only in the morning meeting, so each of these was a decision taken with a reason attached.');
  if(stalled.length)nar.push('<b>'+stalled.length+' job'+(stalled.length===1?'':'s')+' worth '+R(stalledV)+'</b> have had no change of next action for 30 days or more. These are being carried rather than worked.');
  if(noDue.length||noPlan.length)nar.push('Data gaps remain: '+noDue.length+' without a client due date and '+noPlan.length+' without a planned delivery date. Neither can be reported on until they are set.');
  if(fin.inv>0)nar.push('On the money, '+R(fin.inv)+' has been invoiced and '+R(fin.rec)+' received, leaving '+R(fin.inv-fin.rec)+' with debtors'
   +(fin.od?' of which <b>'+R(fin.odv)+' is overdue</b>':'')+'. '+R(fin.ov-fin.inv)+' of the order value is still to be invoiced.');
  if(pc.n)nar.push('Procurement shows '+pc.n+' order lines captured: '+pc.po+' on order, '+pc.del+' delivered, '+pc.inv+' invoiced and '+pc.paid+' paid'
   +(pc.lateL?', with '+pc.lateL+' line'+(pc.lateL===1?'':'s')+' past the supplier ETA':'')+'.');

  /* ---- tiles ---- */
  var tile=function(l,v,s2,cls){return '<div class="tl '+(cls||'')+'"><div class="tl-l">'+l+'</div>'
    +'<div class="tl-v">'+v+'</div><div class="tl-s">'+(s2||'&nbsp;')+'</div></div>';};
  var tiles=tile('Live WIP value',R(tot),L.length+' jobs in scope')
   +tile('Average age',avgAge+' days','Since order received')
   +tile('Aged 90+ days',R(agedV),aged.length+' jobs · '+pctOf(agedV,tot)+'% of book',aged.length?'bad':'good')
   +tile('Past client due',late.length,R(lateV),late.length?'bad':'good')
   +tile('Delivery late',dlate.length,'Past planned, not delivered',dlate.length?'bad':'good')
   +tile('Stalled 30+ days',stalled.length,R(stalledV),stalled.length?'warn':'good');

  /* ---- ageing table ---- */
  var ageRows='';
  for(var i=0;i<4;i++){
    ageRows+='<tr><td class="d"><i class="sw" style="background:'+WIP_BCOL[i]+'"></i>'+WIP_BLBL[i]+'</td>'
     +'<td class="c">'+bc[i]+'</td><td class="n">'+N2(bv[i])+'</td><td class="c">'+pctOf(bv[i],tot)+'%</td>'
     +'<td class="bar"><i style="width:'+pctOf(bv[i],tot)+'%;background:'+WIP_BCOL[i]+'"></i></td></tr>';
  }
  ageRows+='<tr class="tot"><td class="d">Total</td><td class="c">'+L.length+'</td><td class="n">'+N2(tot)+'</td><td class="c">100%</td><td></td></tr>';

  /* ---- BU table ---- */
  var buRows=buArr.map(function(x){
    var k=x[0],b=x[1];
    return '<tr><td class="d">'+esc(k)+'</td><td class="c">'+b.n+'</td><td class="n">'+N2(b.v)+'</td>'
     +'<td class="c">'+pctOf(b.v,tot)+'%</td><td class="c">'+Math.round(b.age/b.n)+'d</td>'
     +'<td class="c'+(b.late?' hi':'')+'">'+(b.late||'–')+'</td>'
     +'<td class="c'+(b.np?' hi':'')+'">'+(b.np||'–')+'</td>'
     +'<td class="c'+(b.st?' hi':'')+'">'+(b.st||'–')+'</td>'
     +'<td class="bar"><i style="width:'+pctOf(b.v,tot)+'%;background:#2E74B5"></i></td></tr>';}).join('');

  /* ---- exceptions ---- */
  var exc=[
    ['Open longer than 90 days',aged.length,agedV,'Working capital tied up the longest'],
    ['Past the client due date',late.length,lateV,'Client-facing commitment already missed'],
    ['Past planned delivery, not delivered',dlate.length,dlateV,'Delivery promise at risk now'],
    ['Planned date moved out',moved.length,moved.reduce(function(a,o){return a+(+o.order_val||0);},0),'Average slip '+avgSlip+' days'],
    ['No change of action for 30+ days',stalled.length,stalledV,'Being carried, not worked'],
    ['No client due date captured',noDue.length,noDue.reduce(function(a,o){return a+(+o.order_val||0);},0),'Cannot be measured until set'],
    ['No planned delivery date',noPlan.length,noPlan.reduce(function(a,o){return a+(+o.order_val||0);},0),'Set in the morning meeting'],
    ['No order value captured',noVal.length,0,'Distorts every value in this report'],
    ['No owner assigned',noOwn.length,noOwn.reduce(function(a,o){return a+(+o.order_val||0);},0),'Nobody accountable'],
    ['No next action set',noAct.length,noAct.reduce(function(a,o){return a+(+o.order_val||0);},0),'Nothing agreed to move it']
  ].filter(function(e){return e[1]>0;});
  var excRows=exc.map(function(e){
    return '<tr><td class="d">'+e[0]+'</td><td class="c hi">'+e[1]+'</td>'
     +'<td class="n">'+(e[2]?N2(e[2]):'–')+'</td><td class="c">'+pctOf(e[1],L.length)+'%</td>'
     +'<td class="d sm">'+e[3]+'</td></tr>';}).join('')
   ||'<tr><td class="d" colspan="5">No exceptions in scope.</td></tr>';

  /* ---- detailed register ---- */
  var det='',cur='__';
  L.forEach(function(o){
    var k=o.bu||'Unassigned';
    if(k!==cur){
      cur=k;
      var g=L.filter(function(x){return (x.bu||'Unassigned')===k;});
      det+='<tr class="g"><td colspan="11">'+esc(k)+' &nbsp;·&nbsp; '+g.length+' job'+(g.length===1?'':'s')+' &nbsp;·&nbsp; '
        +N2(g.reduce(function(a,x){return a+(+x.order_val||0);},0))+'</td></tr>';
    }
    var fl=[];
    if(o.due&&dd(o.due)<0)fl.push('PAST DUE '+Math.abs(dd(o.due))+'d');
    if(!o.actual_delivery&&o.planned_date&&dd(o.planned_date)<0)fl.push('DEL LATE '+Math.abs(dd(o.planned_date))+'d');
    if(wipSlip(o)>0)fl.push('MOVED +'+wipSlip(o)+'d');
    if(wipMoved(o)>=30)fl.push('STALLED '+wipMoved(o)+'d');
    if(!o.due)fl.push('NO DUE');
    if(!(+o.order_val))fl.push('NO VALUE');
    var lines=jobLines(o.ref);
    det+='<tr><td class="m">'+esc(o.ref||'')+'</td><td class="d">'+esc(o.client||'')+'</td>'
     +'<td class="n">'+((+o.order_val)?N2(o.order_val):'–')+'</td>'
     +'<td class="c'+(wipAge(o)>90?' hi':'')+'">'+wipAge(o)+'d</td>'
     +'<td class="m">'+(o.due?fd(o.due):'–')+'</td>'
     +'<td class="m">'+(o.planned_date?fd(o.planned_date)+(wipSlip(o)>0?' <span class="was">was '+fd(o.planned_first)+'</span>':''):'–')+'</td>'
     +'<td class="m">'+(o.actual_delivery?'<b>'+fd(o.actual_delivery)+'</b>':'–')+'</td>'
     +'<td class="c">'+esc(o.status||'')+'</td>'
     +'<td class="d">'+esc(o.wip_owner||'—')+'</td>'
     +'<td class="d">'+esc(o.next_action||'none set')+'</td>'
     +'<td class="d sm">'+(fl.length?fl.join(' · '):'–')+'</td></tr>';
    if(lines.length){
      var lt=lines.reduce(function(a,l){return a+lineTotal(l);},0);
      det+='<tr class="sub"><td></td><td colspan="10">'
       +'<table class="inner"><thead><tr><th>Code</th><th class="dh">Description</th><th class="ch">Qty</th>'
       +'<th class="dh">Supplier</th><th class="nh">Value</th><th>PO No</th><th>PO Date</th>'
       +'<th>ETA</th><th>Delivered</th><th>INV No</th><th>INV Date</th><th class="nh">INV Value</th>'
       +'<th>Paid</th><th class="ch">Status</th></tr></thead><tbody>'
       +lines.map(function(l){
          var lateL=(!l.actual_delivery&&l.eta&&dd(l.eta)<0);
          return '<tr><td class="m">'+esc(l.mm_code||'')+'</td><td class="d">'+esc(l.descr||'')+'</td>'
           +'<td class="c">'+(+l.qty||0)+'</td><td class="d">'+esc(l.supplier||'')+'</td>'
           +'<td class="n">'+N2(lineTotal(l))+'</td>'
           +'<td class="m">'+(l.po_no?esc(l.po_no):'–')+'</td>'
           +'<td class="m">'+(l.po_date?fd(l.po_date):'–')+'</td>'
           +'<td class="m'+(lateL?' hi':'')+'">'+(l.eta?fd(l.eta):'–')+'</td>'
           +'<td class="m">'+(l.actual_delivery?'<b>'+fd(l.actual_delivery)+'</b>':'–')+'</td>'
           +'<td class="m">'+(l.inv_no?esc(l.inv_no):'–')+'</td>'
           +'<td class="m">'+(l.inv_date?fd(l.inv_date):'–')+'</td>'
           +'<td class="n">'+((+l.inv_value)?N2(l.inv_value):'–')+'</td>'
           +'<td class="m">'+(l.pay_date?'<b class="ok">'+fd(l.pay_date)+'</b>':'<span class="hi">unpaid</span>')+'</td>'
           +'<td class="c">'+plStatus(l)+'</td></tr>';}).join('')
       +'<tr class="itot"><td colspan="4">'+lines.length+' line'+(lines.length===1?'':'s')+' committed</td><td class="n">'+N2(lt)+'</td>'
       +'<td colspan="9">'+lines.filter(function(l){return l.actual_delivery;}).length+' delivered · '
       +lines.filter(function(l){return l.pay_date;}).length+' paid</td></tr>'
       +'</tbody></table></td></tr>';
    }
  });

  /* ---- document ---- */
  var w=window.open('','_blank');
  if(!w){toast('Allow pop-ups for this site to generate the report','e');return;}
  w.document.write('<html><head><meta charset="utf-8"><title>MM WIP Executive Summary '+td()+'</title><style>'
  +'@page{size:A4 landscape;margin:11mm 10mm 15mm}'
  +'*{box-sizing:border-box;margin:0;padding:0}'
  +'body{font-family:Calibri,Candara,Segoe,Arial,sans-serif;font-size:8pt;line-height:1.45;color:#58595B;'
   +'-webkit-print-color-adjust:exact;print-color-adjust:exact;padding-bottom:7mm}'
  +'thead{display:table-header-group}tfoot{display:table-footer-group}'
  +'tr{page-break-inside:avoid;break-inside:avoid}'
  +'h2{page-break-after:avoid;break-after:avoid}'
  +'table{page-break-inside:auto}'
  /* header */
  +'.hd{display:flex;align-items:flex-start;gap:15px;border-bottom:2.5px solid #1F4D78;padding-bottom:8px;margin-bottom:10px}'
  +'.hd img{width:106px;flex:0 0 auto}'
  +'.hd .t{flex:1}'
  +'.hd h1{font-size:17pt;line-height:1.05;color:#1F4D78;font-weight:bold;letter-spacing:-.2px}'
  +'.hd .co{font-size:7.4pt;color:#2E74B5;margin-top:3px}'
  +'.hd .st{text-align:right;font-size:7pt;line-height:1.6;color:#58595B;flex:0 0 auto}'
  +'.hd .st b{color:#1F4D78;font-weight:bold}'
  /* scope strip */
  +'.scope{display:flex;border:1px solid #d7dde5;border-radius:3px;overflow:hidden;margin-bottom:11px}'
  +'.scope div{flex:1;padding:5px 10px;border-right:1px solid #d7dde5}'
  +'.scope div:last-child{border-right:none}'
  +'.scope .l{font-size:6pt;color:#8a9099;text-transform:uppercase;letter-spacing:.8px;font-weight:bold}'
  +'.scope .v{font-size:8.2pt;color:#1F4D78;font-weight:bold;margin-top:1px}'
  /* section heading */
  +'h2{font-size:8.6pt;color:#1F4D78;text-transform:uppercase;letter-spacing:1px;font-weight:bold;'
   +'border-bottom:1px solid #29ABE2;padding-bottom:3px;margin:13px 0 7px}'
  +'h2:first-of-type{margin-top:0}'
  /* tiles */
  +'.tiles{display:flex;gap:6px;margin-bottom:11px}'
  +'.tl{flex:1;border:1px solid #d7dde5;border-top:3px solid #1F4D78;border-radius:3px;padding:7px 9px}'
  +'.tl.good{border-top-color:#38a169}.tl.warn{border-top-color:#c8a45a}.tl.bad{border-top-color:#c0392b}'
  +'.tl-l{font-size:6pt;color:#8a9099;text-transform:uppercase;letter-spacing:.8px;font-weight:bold}'
  +'.tl-v{font-size:14pt;font-weight:bold;color:#1F4D78;line-height:1.15;margin-top:2px}'
  +'.tl.bad .tl-v{color:#c0392b}.tl.good .tl-v{color:#2f7a4f}'
  +'.tl-s{font-size:6.4pt;color:#8a9099;margin-top:2px}'
  /* narrative */
  +'.nar{border-left:3px solid #29ABE2;background:#f6fafd;border-radius:0 3px 3px 0;padding:9px 12px;margin-bottom:4px}'
  +'.nar p{font-size:8.2pt;line-height:1.6;color:#44505f;margin-bottom:5px}'
  +'.nar p:last-child{margin-bottom:0}'
  +'.nar b{color:#1F4D78}'
  /* tables */
  +'table{width:100%;border-collapse:collapse}'
  +'th{background:#1F4D78;color:#fff;font-size:6.2pt;text-transform:uppercase;letter-spacing:.5px;'
   +'padding:4px 5px;text-align:center;font-weight:bold;vertical-align:bottom}'
  +'th.dh{text-align:left}th.nh{text-align:right}th.ch{text-align:center}'
  +'td{padding:3.4px 5px;border-bottom:.4px solid #e8ecf1;font-size:7.4pt;text-align:center;vertical-align:top}'
  +'td.d{text-align:left;color:#2d3340}td.n{text-align:right;font-variant-numeric:tabular-nums}'
  +'td.c{text-align:center}td.m{text-align:left;font-size:7pt;font-family:Consolas,monospace}'
  +'td.sm{font-size:6.6pt;color:#8a9099}'
  +'td.hi,.hi{color:#c0392b;font-weight:bold}'
  +'.ok{color:#2f7a4f}'
  +'tr.tot td{border-top:1.2px solid #1F4D78;font-weight:bold;background:#f6f8fa}'
  +'tr.g td{background:#eaeef3;color:#1F4D78;font-weight:bold;font-size:7.6pt;padding:5px}'
  +'.sw{display:inline-block;width:7px;height:7px;border-radius:2px;margin-right:5px;vertical-align:middle}'
  +'td.bar{width:110px;padding:3.4px 5px}'
  +'td.bar i{display:block;height:7px;border-radius:2px;min-width:1px}'
  +'.was{font-size:6pt;color:#7a5ba8;font-family:Calibri,Arial,sans-serif}'
  /* inner traceability table */
  +'tr.sub td{padding:0 5px 7px 0;border-bottom:.4px solid #e8ecf1}'
  +'table.inner{border:.5px solid #dde3ea;border-radius:2px;overflow:hidden}'
  +'table.inner th{background:#2E74B5;font-size:5.7pt;padding:3px 4px}'
  +'table.inner td{font-size:6.7pt;padding:2.6px 4px;border-bottom:.3px solid #eef1f5}'
  +'table.inner td.m{font-size:6.5pt}'
  +'table.inner tr.itot td{background:#f6f8fa;font-weight:bold;border-top:.8px solid #2E74B5;text-align:left;font-size:6.5pt}'
  /* footer */
  +'.ft{position:fixed;bottom:0;left:0;right:0;border-top:.8px solid #d7dde5;padding-top:3px;'
   +'font-size:6.2pt;color:#9aa2ab;display:flex;justify-content:space-between;background:#fff}'
  +'.pb{page-break-before:always}'
  +'.note{font-size:6.6pt;color:#8a9099;margin-top:6px;line-height:1.55}'
  +'</style></head><body>'

  /* --- header --- */
  +'<div class="hd">'+(logo?'<img src="'+logo+'">':'')
  +'<div class="t"><h1>WORK IN PROGRESS</h1>'
  +'<div class="co">Executive Summary &nbsp;·&nbsp; Mine Minerals Supplies &amp; Services (Pty) Ltd '
  +'&nbsp;·&nbsp; 14 Vanadium Street, Rustenburg</div></div>'
  +'<div class="st"><b>'+ns.d+'</b><br>Generated '+ns.t
  +'<br>By '+esc((cUser&&cUser.name)||'')+'<br>'+esc((cUser&&cUser.role)||'')+'</div></div>'

  /* --- scope --- */
  +'<div class="scope">'
  +'<div><div class="l">Report scope</div><div class="v">'+esc(wipScopeLabel())+'</div></div>'
  +'<div><div class="l">Jobs</div><div class="v">'+L.length+'</div></div>'
  +'<div><div class="l">Value excl. VAT</div><div class="v">'+R(tot)+'</div></div>'
  +'<div><div class="l">Average age</div><div class="v">'+avgAge+' days</div></div>'
  +'<div><div class="l">Order lines</div><div class="v">'+pc.n+'</div></div></div>'

  /* --- tiles --- */
  +'<div class="tiles">'+tiles+'</div>'

  /* --- narrative --- */
  +'<h2>The position</h2>'
  +'<div class="nar">'+nar.map(function(x){return '<p>'+x+'</p>';}).join('')+'</div>'

  /* --- ageing --- */
  +'<h2>Ageing profile — days since the order was received</h2>'
  +'<table><thead><tr><th class="dh">Bucket</th><th class="ch">Jobs</th><th class="nh">Value excl.</th>'
  +'<th class="ch">% of book</th><th class="ch">Share</th></tr></thead><tbody>'+ageRows+'</tbody></table>'

  /* --- BU --- */
  +'<h2>By business unit</h2>'
  +'<table><thead><tr><th class="dh">Business unit</th><th class="ch">Jobs</th><th class="nh">Value excl.</th>'
  +'<th class="ch">% of book</th><th class="ch">Avg age</th><th class="ch">Past due</th>'
  +'<th class="ch">No plan</th><th class="ch">Stalled</th><th class="ch">Share</th></tr></thead>'
  +'<tbody>'+buRows+'</tbody></table>'

  /* --- exceptions --- */
  +'<h2>Exceptions requiring a decision</h2>'
  +'<table><thead><tr><th class="dh">Exception</th><th class="ch">Jobs</th><th class="nh">Value excl.</th>'
  +'<th class="ch">% of jobs</th><th class="dh">Why it matters</th></tr></thead><tbody>'+excRows+'</tbody></table>'

  /* --- the shop floor --- */
  +wipFabSection()

  /* --- finance + procurement --- */
  +'<h2>Money position</h2>'
  +'<table><thead><tr><th class="dh">Client side</th><th class="nh">Value excl.</th>'
  +'<th class="dh">Supplier side</th><th class="nh">Value excl.</th>'
  +'<th class="dh">Procurement progress</th><th class="ch">Lines</th></tr></thead><tbody>'
  +'<tr><td class="d">Order value in scope</td><td class="n">'+N2(fin.ov)+'</td>'
  +'<td class="d">Committed on orders</td><td class="n">'+N2(fin.comm)+'</td>'
  +'<td class="d">Captured</td><td class="c">'+pc.n+'</td></tr>'
  +'<tr><td class="d">Invoiced to client</td><td class="n">'+N2(fin.inv)+'</td>'
  +'<td class="d">Supplier invoices received</td><td class="n">'+N2(fin.sinv)+'</td>'
  +'<td class="d">PO raised</td><td class="c">'+pc.po+'</td></tr>'
  +'<tr><td class="d">Still to invoice</td><td class="n'+((fin.ov-fin.inv)>0?' hi':'')+'">'+N2(fin.ov-fin.inv)+'</td>'
  +'<td class="d">Paid to suppliers</td><td class="n">'+N2(fin.spaid)+'</td>'
  +'<td class="d">Delivered</td><td class="c">'+pc.del+'</td></tr>'
  +'<tr><td class="d">Received from client</td><td class="n">'+N2(fin.rec)+'</td>'
  +'<td class="d">Payable to suppliers</td><td class="n'+((fin.sinv-fin.spaid)>0?' hi':'')+'">'+N2(fin.sinv-fin.spaid)+'</td>'
  +'<td class="d">Invoiced by supplier</td><td class="c">'+pc.inv+'</td></tr>'
  +'<tr class="tot"><td class="d">With debtors</td><td class="n">'+N2(fin.inv-fin.rec)+'</td>'
  +'<td class="d">Of which overdue</td><td class="n'+(fin.odv>0?' hi':'')+'">'+N2(fin.odv)+'</td>'
  +'<td class="d">Paid</td><td class="c">'+pc.paid+'</td></tr>'
  +'</tbody></table>'
  +'<div class="note">Client side is invoice based, except Projects which are certificate based. '
  +'Supplier side is built from the procurement ledger and the Sage PO and invoice imports. '
  +(pc.lateL?'<b class="hi">'+pc.lateL+' supplier line'+(pc.lateL===1?'':'s')+' past ETA.</b> ':'')
  +(pc.unpaidV?'Unpaid supplier invoices in scope: '+R(pc.unpaidV)+'. ':'')
  +(delivered.length?'Delivery performance: '+onTime.length+' of '+delivered.length+' delivered jobs hit the first promised date ('
   +pctOf(onTime.length,delivered.length)+'%).':'No deliveries recorded in scope yet.')
  +'</div>'

  /* --- detail --- */
  +'<div class="pb"></div>'
  +'<h2>Detailed WIP register — grouped by business unit, oldest first</h2>'
  +'<table><thead><tr><th class="dh">Job #</th><th class="dh">Client</th><th class="nh">Value excl.</th>'
  +'<th class="ch">Age</th><th class="dh">Client due</th><th class="dh">Planned</th><th class="dh">Actual</th>'
  +'<th class="ch">Status</th><th class="dh">Owner</th><th class="dh">Next action</th>'
  +'<th class="dh">Flags</th></tr></thead><tbody>'+det+'</tbody></table>'
  +'<div class="note">Age is days since the order was received. <b>Planned</b> shows the current promise with the '
  +'first promise beneath it where the date has moved. Indented tables are the procurement ledger for that job — '
  +'purchase order, supplier ETA, delivery, supplier invoice and payment per line. All values exclude VAT. '
  +'Open, in progress and on hold jobs only; completed, invoiced and cancelled work drops off automatically.</div>'

  +'<div class="ft"><span>Mine Minerals Supplies &amp; Services (Pty) Ltd · WIP Executive Summary · '
  +esc(wipScopeLabel())+'</span><span>Generated '+ns.d+' at '+ns.t+' by '+esc((cUser&&cUser.name)||'')
  +' · Confidential — internal use</span></div>'
  +'</body></html>');
  w.document.close();
  setTimeout(function(){try{w.print();}catch(e){}},500);
  logAudit('generate','WIP executive summary','',L.length+' jobs · '+R(tot)+' · '+wipScopeLabel());
}

function printWIP(){
  var L=wipFiltered();
  if(!L.length){toast('Nothing in scope to print','e');return;}
  var ns=nowStamp(),logo=mmLogo();
  var tot=L.reduce(function(a,o){return a+(+o.order_val||0);},0);
  var rows='',cur='__';
  L.forEach(function(o){
    var k=o.bu||'Unassigned';
    if(k!==cur){
      cur=k;
      var g=L.filter(function(x){return (x.bu||'Unassigned')===k;});
      rows+='<tr class="g"><td colspan="10">'+esc(k)+' &nbsp;·&nbsp; '+g.length+' job'+(g.length===1?'':'s')+' &nbsp;·&nbsp; '
       +N2(g.reduce(function(a,x){return a+(+x.order_val||0);},0))+'</td></tr>';
    }
    var fl=[];
    if(o.due&&dd(o.due)<0)fl.push('PAST DUE '+Math.abs(dd(o.due))+'d');
    if(!o.actual_delivery&&o.planned_date&&dd(o.planned_date)<0)fl.push('DEL LATE '+Math.abs(dd(o.planned_date))+'d');
    if(wipSlip(o)>0)fl.push('MOVED +'+wipSlip(o)+'d');
    if(wipMoved(o)>=30)fl.push('STALLED');
    if(!o.due)fl.push('NO DUE');
    rows+='<tr><td class="m">'+esc(o.ref||'')+'</td><td class="d">'+esc(o.client||'')+'</td>'
     +'<td class="n">'+((+o.order_val)?N2(o.order_val):'–')+'</td>'
     +'<td class="c'+(wipAge(o)>90?' hi':'')+'">'+wipAge(o)+'d</td>'
     +'<td class="m">'+(o.due?fd(o.due):'–')+'</td>'
     +'<td class="m">'+(o.planned_date?fd(o.planned_date):'–')+'</td>'
     +'<td class="c">'+esc(o.status||'')+'</td>'
     +'<td class="d">'+esc(o.wip_owner||'—')+'</td>'
     +'<td class="d">'+esc(o.next_action||'')+'</td>'
     +'<td class="d sm">'+(fl.length?fl.join(' · '):'')+'</td></tr>'
     +'<tr class="wr"><td></td><td colspan="9"><span class="wl">Agreed today</span>'
     +'<span class="rule"></span><span class="wl">By when</span><span class="rule" style="width:90px"></span></td></tr>';
  });
  var w=window.open('','_blank');
  if(!w){toast('Allow pop-ups for this site to print','e');return;}
  w.document.write('<html><head><meta charset="utf-8"><title>MM WIP Morning Meeting '+td()+'</title><style>'
  +'@page{size:A4 landscape;margin:11mm 10mm 14mm}'
  +'*{box-sizing:border-box;margin:0;padding:0}'
  +'body{font-family:Calibri,Candara,Segoe,Arial,sans-serif;font-size:8pt;line-height:1.45;color:#58595B;'
   +'-webkit-print-color-adjust:exact;print-color-adjust:exact;padding-bottom:7mm}'
  +'thead{display:table-header-group}tfoot{display:table-footer-group}'
  +'tr{page-break-inside:avoid;break-inside:avoid}'
  +'h2{page-break-after:avoid;break-after:avoid}'
  +'table{page-break-inside:auto}'
  +'.hd{display:flex;align-items:flex-start;gap:15px;border-bottom:2.5px solid #1F4D78;padding-bottom:8px;margin-bottom:10px}'
  +'.hd img{width:106px;flex:0 0 auto}.hd .t{flex:1}'
  +'.hd h1{font-size:17pt;line-height:1.05;color:#1F4D78;font-weight:bold;letter-spacing:-.2px}'
  +'.hd .co{font-size:7.4pt;color:#2E74B5;margin-top:3px}'
  +'.hd .st{text-align:right;font-size:7pt;line-height:1.6;flex:0 0 auto}.hd .st b{color:#1F4D78}'
  +'.scope{display:flex;border:1px solid #d7dde5;border-radius:3px;overflow:hidden;margin-bottom:10px}'
  +'.scope div{flex:1;padding:5px 10px;border-right:1px solid #d7dde5}.scope div:last-child{border-right:none}'
  +'.scope .l{font-size:6pt;color:#8a9099;text-transform:uppercase;letter-spacing:.8px;font-weight:bold}'
  +'.scope .v{font-size:8.2pt;color:#1F4D78;font-weight:bold;margin-top:1px}'
  +'table{width:100%;border-collapse:collapse}'
  +'th{background:#1F4D78;color:#fff;font-size:6.2pt;text-transform:uppercase;letter-spacing:.5px;'
   +'padding:4px 5px;text-align:center;font-weight:bold;vertical-align:bottom}'
  +'th.dh{text-align:left}th.nh{text-align:right}'
  +'td{padding:3.6px 5px;border-bottom:.4px solid #e8ecf1;font-size:7.4pt;text-align:center;vertical-align:top}'
  +'td.d{text-align:left;color:#2d3340}td.n{text-align:right}td.c{text-align:center}'
  +'td.m{text-align:left;font-size:7pt;font-family:Consolas,monospace}'
  +'td.sm{font-size:6.6pt;color:#8a9099}.hi{color:#c0392b;font-weight:bold}'
  +'tr.g td{background:#eaeef3;color:#1F4D78;font-weight:bold;font-size:7.6pt;padding:5px}'
  +'tr.wr td{border-bottom:.8px solid #dde3ea;padding:2px 5px 6px}'
  +'.wl{font-size:5.8pt;color:#b2b9c1;text-transform:uppercase;letter-spacing:.7px;font-weight:bold;margin-right:5px}'
  +'.rule{display:inline-block;border-bottom:.5px dotted #c5ccd4;width:330px;margin-right:16px;vertical-align:bottom;height:9px}'
  +'.ft{position:fixed;bottom:0;left:0;right:0;border-top:.8px solid #d7dde5;padding-top:3px;'
   +'font-size:6.2pt;color:#9aa2ab;display:flex;justify-content:space-between;background:#fff}'
  +'.note{font-size:6.6pt;color:#8a9099;margin-top:6px;line-height:1.55}'
  +'</style></head><body>'
  +'<div class="hd">'+(logo?'<img src="'+logo+'">':'')
  +'<div class="t"><h1>MORNING MEETING AGENDA</h1>'
  +'<div class="co">Work in Progress &nbsp;·&nbsp; Mine Minerals Supplies &amp; Services (Pty) Ltd '
  +'&nbsp;·&nbsp; 14 Vanadium Street, Rustenburg</div></div>'
  +'<div class="st"><b>'+ns.d+'</b><br>Printed '+ns.t+'<br>By '+esc((cUser&&cUser.name)||'')+'</div></div>'
  +'<div class="scope">'
  +'<div><div class="l">Scope</div><div class="v">'+esc(wipScopeLabel())+'</div></div>'
  +'<div><div class="l">Jobs</div><div class="v">'+L.length+'</div></div>'
  +'<div><div class="l">Value excl. VAT</div><div class="v">'+R(tot)+'</div></div>'
  +'<div><div class="l">Past due</div><div class="v">'+L.filter(function(o){return o.due&&dd(o.due)<0;}).length+'</div></div>'
  +'</div>'
  +'<table><thead><tr><th class="dh">Job #</th><th class="dh">Client</th><th class="nh">Value excl.</th>'
  +'<th>Age</th><th class="dh">Client due</th><th class="dh">Planned</th><th>Status</th>'
  +'<th class="dh">Owner</th><th class="dh">Next action</th><th class="dh">Flags</th></tr></thead>'
  +'<tbody>'+rows+'</tbody></table>'
  +'<div class="note">Write the agreed action and the date it is due against each job as the meeting runs, then capture it on '
  +'the platform afterwards. Planned dates change only in this meeting. All values exclude VAT.</div>'
  +'<div class="ft"><span>Mine Minerals Supplies &amp; Services (Pty) Ltd · WIP Morning Meeting Agenda</span>'
  +'<span>'+ns.d+' at '+ns.t+' · '+esc((cUser&&cUser.name)||'')+' · Confidential — internal use</span></div>'
  +'</body></html>');
  w.document.close();
  setTimeout(function(){try{w.print();}catch(e){}},450);
}

function loadProc(){
  return Promise.all([
    dbGetAll('suppliers').catch(function(){return[];}),
    dbGetAll('item_catalogue').catch(function(){return[];}),
    dbGetAll('costing_sheets').catch(function(){return[];}),
    dbGetAll('costing_lines').catch(function(){return[];}),
    dbGetAll('procurement_lines').catch(function(){return[];}),
    dbGetAll('procurement_docs').catch(function(){return[];})
  ]).then(function(r){
    sups=r[0]||[];icat=r[1]||[];csheets=r[2]||[];
    clines=(r[3]||[]).sort(function(a,b){return (+a.seq||0)-(+b.seq||0);});
    plines=(r[4]||[]).sort(function(a,b){return (+a.seq||0)-(+b.seq||0);});
    pdocs=r[5]||[];
  });
}

/* ---------- shared helpers ---------- */
var N2=function(v){return Number(v||0).toLocaleString('en-ZA',{minimumFractionDigits:2,maximumFractionDigits:2});};
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function jobLines(ref){return plines.filter(function(l){return sameRef(l.job_ref,ref);});}
function jobDocs(ref){return pdocs.filter(function(d){return sameRef(d.job_ref,ref);});}
function jobSheets(ref){return csheets.filter(function(s){return sameRef(s.job_ref,ref);})
  .sort(function(a,b){return (+b.rev||0)-(+a.rev||0);});}
function sheetLines(id){return clines.filter(function(l){return l.sheet_id===id;});}
function findOrder(ref){for(var i=0;i<orders.length;i++){if(sameRef(orders[i].ref,ref))return orders[i];}return null;}
function lineTotal(l){return (+l.unit_price||0)*(+l.qty||0);}

function plStage(l){
  if(l.pay_date)return 8;
  if(l.inv_no)return 7;
  if(l.actual_delivery)return 6;
  if(l.po_no)return 5;
  if(l.ir_status==='Approved')return 4;
  if(l.supplier&&+l.unit_price>0)return 3;
  return 2;
}
function plStatus(l){
  if(l.pay_date)return 'Paid';
  if(l.inv_no)return 'Invoiced';
  if(l.actual_delivery)return 'Delivered';
  if(l.po_no)return 'On order';
  if(String(l.supplier||'').toLowerCase().indexOf('internal')>=0)return 'In-house';
  if(l.supplier&&+l.unit_price>0)return 'Awaiting PO';
  return 'Quoting';
}
function payPill(l){
  var st='font-size:9px;font-weight:700;padding:2px 6px;border-radius:3px;white-space:nowrap;display:inline-block;';
  if(l.pay_date)return '<span style="'+st+'background:#f0fff4;color:#276749">PAID '+fd(l.pay_date)+'</span>';
  if(+l.outstanding)return '<span style="'+st+'background:#fff5f5;color:#9b1c1c">OUTSTANDING</span>';
  if(l.inv_no)return '<span style="'+st+'background:#fffbeb;color:#92400e">UNPAID</span>';
  if(l.po_no)return '<span style="'+st+'background:#ebf4ff;color:#1e3a5f">NOT INVOICED</span>';
  return '<span style="color:#cbd5e0">&mdash;</span>';
}
function plBadge(s){
  var m={'Paid':'b-done','Invoiced':'b-done','Delivered':'b-done','On order':'b-prog',
         'In-house':'b-inv','Awaiting PO':'b-open','Quoting':'b-open'};
  return '<span class="badge '+(m[s]||'b-open')+'">'+s+'</span>';
}
function pipe7(st,late){
  var h='<div style="display:flex;gap:3px;align-items:center">';
  for(var i=2;i<=8;i++){
    var c=i<st?'#38a169':(i===st?(late?'#e53e3e':'#c8a45a'):'#e2e8f0');
    h+='<span style="width:15px;height:5px;border-radius:3px;background:'+c+'"></span>';
  }
  return h+'</div>';
}

/* ══════════════ HOW DRAFTS ARE OPENED ══════════════
   mailto: hands the draft to whatever Windows has set as the default mail
   app, which may not be the Outlook you actually use. These are the ways
   round that; the choice is remembered in this browser.                  */
var MAIL_MODES=[
  ['eml',   'Outlook desktop (draft file)'],
  ['mailto','Default mail app'],
  ['owa',   'Outlook on the web'],
  ['gmail', 'Gmail'],
  ['copy',  'Copy to clipboard only']
];
function mailMode(){
  try{var v=localStorage.getItem('mm_mailmode');
    if(v&&MAIL_MODES.some(function(m){return m[0]===v;}))return v;}catch(e){}
  return 'eml';
}
function setMailMode(v){try{localStorage.setItem('mm_mailmode',v);}catch(e){}}
function mailModeLabel(){
  var m=mailMode(),l='';
  MAIL_MODES.forEach(function(x){if(x[0]===m)l=x[1];});
  return l;
}
function mailSelect(id){
  var cur=mailMode();
  return '<select id="'+id+'" title="How the draft is opened" '
   +'style="font-size:11px;padding:5px 7px;border:1px solid var(--border);border-radius:6px;background:#fff;max-width:205px">'
   +MAIL_MODES.map(function(m){return '<option value="'+m[0]+'"'+(m[0]===cur?' selected':'')+'>'+m[1]+'</option>';}).join('')
   +'</select>';
}
function bindMailSelect(id){
  var e=document.getElementById(id);
  if(e)e.addEventListener('change',function(){setMailMode(e.value);toast('Drafts will open with: '+mailModeLabel(),'i');});
}
function b64utf8(t){
  try{return btoa(unescape(encodeURIComponent(String(t))));}
  catch(e){return btoa(String(t).replace(/[^\x00-\x7F]/g,'?'));}
}
function safeName(t){return String(t||'draft').replace(/[^A-Za-z0-9 _.-]/g,'').slice(0,60).trim()||'draft';}
/* an .eml carrying X-Unsent opens as an editable, sendable draft in
   classic Outlook, Thunderbird and most desktop clients */
function emlDraft(to,subj,body,fname,att){
  var b64=b64utf8(body),wrapped=b64.replace(/(.{76})/g,'$1\r\n');
  var head='To: '+to+'\r\n'
   +'Subject: =?utf-8?B?'+b64utf8(subj)+'?=\r\n'
   +'X-Unsent: 1\r\n'
   +'MIME-Version: 1.0\r\n';
  var eml;
  if(att&&att.b64){
    /* multipart so the action sheet travels with the draft */
    var bd='----MM'+Date.now().toString(36);
    eml=head
     +'Content-Type: multipart/mixed; boundary="'+bd+'"\r\n\r\n'
     +'--'+bd+'\r\n'
     +'Content-Type: text/plain; charset=utf-8\r\n'
     +'Content-Transfer-Encoding: base64\r\n\r\n'+wrapped+'\r\n'
     +'--'+bd+'\r\n'
     +'Content-Type: application/pdf; name="'+att.name+'"\r\n'
     +'Content-Transfer-Encoding: base64\r\n'
     +'Content-Disposition: attachment; filename="'+att.name+'"\r\n\r\n'
     +att.b64.replace(/(.{76})/g,'$1\r\n')+'\r\n'
     +'--'+bd+'--\r\n';
  }else{
    eml=head
     +'Content-Type: text/plain; charset=utf-8\r\n'
     +'Content-Transfer-Encoding: base64\r\n\r\n'+wrapped+'\r\n';
  }
  var blob=new Blob([eml],{type:'message/rfc822'});
  var url=URL.createObjectURL(blob);
  var a=document.createElement('a');
  a.href=url;a.download=safeName(fname)+'.eml';
  document.body.appendChild(a);a.click();
  setTimeout(function(){document.body.removeChild(a);URL.revokeObjectURL(url);},1500);
}
/* one way in for every draft on the platform */
function mailOpen(to,subj,body,fname,att){
  var m=mailMode();
  if(m==='copy'||!to){
    var t='To: '+(to||'')+'\nSubject: '+subj+'\n\n'+body;
    if(navigator.clipboard&&navigator.clipboard.writeText)
      navigator.clipboard.writeText(t).then(function(){toast('Copied — paste into your email','s');})
        .catch(function(){mailShowText(to,subj,body);});
    else mailShowText(to,subj,body);
    return;
  }
  if(m==='eml'){
    emlDraft(to,subj,body,fname,att);
    toast('Draft downloaded — open it to edit and send','s');
    return;
  }
  var cap=function(n){return body.length>n?body.slice(0,n-80)+'\n\n[ shortened for the browser. Full list on the platform. ]\n':body;};
  if(m==='owa'){
    window.open('https://outlook.office.com/mail/deeplink/compose?to='+encodeURIComponent(to)
      +'&subject='+encodeURIComponent(subj)+'&body='+encodeURIComponent(cap(1900)),'_blank');
    return;
  }
  if(m==='gmail'){
    window.open('https://mail.google.com/mail/?view=cm&fs=1&to='+encodeURIComponent(to)
      +'&su='+encodeURIComponent(subj)+'&body='+encodeURIComponent(cap(1900)),'_blank');
    return;
  }
  try{window.location.href='mailto:'+encodeURIComponent(to)
    +'?subject='+encodeURIComponent(subj)+'&body='+encodeURIComponent(cap(1750));}catch(e){}
}
function mailShowText(to,subj,body){
  openM('<div class="mtitle">Email text</div>'
   +'<div style="font-size:11.5px;color:var(--muted);margin-bottom:8px">To: <b style="color:var(--text)">'+esc(to||'')+'</b>'
   +'<br>Subject: <b style="color:var(--text)">'+esc(subj)+'</b></div>'
   +'<textarea readonly style="width:100%;height:320px;font-family:Consolas,monospace;font-size:11px;line-height:1.5;'
   +'border:1px solid var(--border);border-radius:7px;padding:10px">'+esc(body)+'</textarea>'
   +'<div class="mfoot"><button class="btn" id="mtC">Close</button></div>');
  document.getElementById('mtC').addEventListener('click',closeM);
  var ta=document.querySelector('#mov textarea');if(ta)ta.select();
}

/* ══════════════════ HANDOVER BETWEEN BUSINESS UNITS ══════════════════
   A job can pass through several BUs. `bu` stays the SELLING unit so the
   money reports do not move; `current_bu` is whoever physically holds it,
   and that is what the work queues scope on. */
var handovers=[];
function loadHO(){
  return dbGetAll('job_handovers').catch(function(){return[];}).then(function(r){
    handovers=(r||[]).sort(function(a,b){return new Date(a.created_at)-new Date(b.created_at);});});
}
function jobRoute(o){
  var r=String(o.route||'').split(',').map(function(x){return x.trim();}).filter(Boolean);
  if(!r.length)r=[o.bu||''].filter(Boolean);
  return r;
}
function jobHeldBy(o){
  var cb=o.current_bu||'';
  var R=jobRoute(o);
  if(cb&&R.indexOf(cb)>=0)return cb;
  return R[0]||o.bu||'';
}
function routeIdx(o){return jobRoute(o).indexOf(jobHeldBy(o));}
function nextBU(o){
  var R=jobRoute(o),i=routeIdx(o);
  return (i>=0&&i<R.length-1)?R[i+1]:null;
}
function jobHandovers(ref){
  return handovers.filter(function(h){return sameRef(h.job_ref,ref);});
}
/* how long the current unit has held it */
function heldDays(o){
  var H=jobHandovers(o.ref);
  var since=H.length?H[H.length-1].created_at:(o.received||o.created_at);
  if(!since)return null;
  return Math.max(0,Math.round((Date.now()-new Date(since).getTime())/86400000));
}
/* may this user release this job? */
function canRelease(o){
  if(!cUser)return false;
  if(canAll()||cUser.role==='CEO'||cUser.role==='Operations')return true;
  var held=jobHeldBy(o);
  if(inMyBUs(held))return true;
  return false;
}
function routeChips(o,small){
  var R=jobRoute(o),cur=jobHeldBy(o),ci=R.indexOf(cur);
  if(!R.length)return '<span style="font-size:11px;color:#cbd5e0">no route set</span>';
  return '<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap">'
   +R.map(function(b,i){
      var done=(i<ci),now=(i===ci);
      return (i?'<span style="color:#cbd5e0;font-size:'+(small?'10':'11')+'px">&rarr;</span>':'')
       +'<span style="font-size:'+(small?'9.5':'10.5')+'px;font-weight:'+(now?'700':'500')+';padding:'+(small?'2px 7px':'3px 9px')+';border-radius:4px;'
       +(now?'background:#1F4D78;color:#fff'
            :done?'background:#E8F3EC;color:#2F7A4F'
                 :'background:#EEF1F5;color:#8A94A0')+'">'
       +(done?'&#10003; ':'')+esc(b)+'</span>';}).join('')
   +'</div>';
}
/* the release itself */
function releaseJob(id,note){
  if(!canUpdateWIP())return Promise.reject(new Error('You can see the WIP but not change it'));
  var o=null;orders.forEach(function(x){if(x.id===id)o=x;});
  if(!o)return Promise.resolve();
  var from=jobHeldBy(o),to=nextBU(o);
  if(!to){toast('This job is at the last unit on its route','e');return Promise.resolve();}
  var held=heldDays(o)||0;
  var body={current_bu:to,stage_note:note||'',
    updated_by:(cUser&&cUser.name)||'',updated_at:new Date().toISOString()};
  return dbPatch('orders','id=eq.'+o.id,body)
    .then(function(){
      return dbPost('job_handovers',[{job_ref:o.ref,seq:jobHandovers(o.ref).length+1,
        from_bu:from,to_bu:to,released_by:(cUser&&cUser.name)||'',
        released_role:(cUser&&cUser.role)||'',notes:note||'',days_held:held}]);})
    .then(function(){return logAudit('released to '+to,'order',o.ref,
      from+' → '+to+' after '+held+' days'+(note?' · '+note:''));})
    .then(function(){return Promise.all([loadAll(),loadHO()]);})
    .then(function(){
      var eu=null;
      eusers.forEach(function(u){if(!eu&&u.active&&euBUs(u).indexOf(to)>=0)eu=u;});
      toast(o.ref+' released to '+to+(eu?' · '+eu.name+' now carries it':' · nobody is registered for '+to),'s');});
}
function oRelease(id){
  var o=null;orders.forEach(function(x){if(x.id===id)o=x;});
  if(!o)return;
  var from=jobHeldBy(o),to=nextBU(o),held=heldDays(o);
  if(!to){
    var only=(jobRoute(o).length<2);
    openM('<div class="mtitle">'+esc(o.ref||'')+' &mdash; route through the business units</div>'
     +'<div style="background:#f4f6f9;border-radius:8px;padding:11px;margin-bottom:12px;font-size:12px;line-height:1.7">'
     +'<strong>'+esc(o.client||'')+'</strong><br>'+esc(o.bu||'')+' &middot; '
     +((+o.order_val)?R(o.order_val):'no value')+' &middot; '+esc(from)+' holds it now</div>'
     +(only
       ?'<div style="background:#ebf4ff;border:1px solid #bee3f8;color:#2c5282;border-radius:8px;padding:11px 13px;font-size:12px;line-height:1.6;margin-bottom:12px">'
        +'This job only passes through <b>'+esc(from)+'</b>, so there is nothing to release it to yet. '
        +'Add the units it still has to go through below, in the order it travels, and a green release button appears on the WIP row.</div>'
       :'<div style="background:#f0fff4;border:1px solid #c6f6d5;color:#276749;border-radius:8px;padding:11px 13px;font-size:12px;line-height:1.6;margin-bottom:12px">'
        +'<b>'+esc(from)+'</b> is the last unit on this route. Add another below if the job still has to go somewhere.</div>')
     +routeEditor(o)+handoverTrail(o.ref)
     +'<div class="mfoot"><button class="btn" id="hoC">Close</button></div>');
    document.getElementById('hoC').addEventListener('click',closeM);
    routeBind(o,function(){oRelease(id);});
    return;}
  var nextOwner=null;
  eusers.forEach(function(u){if(!nextOwner&&u.active&&euBUs(u).indexOf(to)>=0)nextOwner=u;});
  var L=jobLines(o.ref);
  openM('<div class="mtitle">'+esc(o.ref||'')+' &mdash; release to the next unit</div>'
   +'<div style="margin-bottom:13px">'+routeChips(o)+'</div>'
   +'<div style="background:#f4f6f9;border-radius:8px;padding:12px;margin-bottom:12px;font-size:12px;line-height:1.75">'
   +'<b style="font-size:13px;color:var(--navy)">'+esc(from)+' &rarr; '+esc(to)+'</b><br>'
   +esc(o.client||'')+' &middot; '+((+o.order_val)?R(o.order_val):'no value')
   +(held!==null?' &middot; held by '+esc(from)+' for <b>'+held+' day'+(held===1?'':'s')+'</b>':'')+'<br>'
   +'<span style="color:var(--muted)">Everything on the job travels with it — '
   +L.length+' order line'+(L.length===1?'':'s')+', its documents, dates, costing and history. '
   +'Nothing is copied or retyped.</span></div>'
   +(nextOwner
     ?'<div style="background:#f0fff4;border:1px solid #c6f6d5;color:#276749;border-radius:8px;padding:10px 13px;font-size:11.5px;line-height:1.6;margin-bottom:12px">'
      +'<b>'+esc(nextOwner.name)+'</b> carries '+esc(to)+' and will see this job on their WIP as soon as you release it'
      +(nextOwner.email?', and in their next action summary':'')+'.</div>'
     :'<div style="background:#fffbeb;border:1px solid #fcd34d;color:#92400e;border-radius:8px;padding:10px 13px;font-size:11.5px;line-height:1.6;margin-bottom:12px">'
      +'<b>Nobody is registered for '+esc(to)+'.</b> The job will move, but no one gets told. '
      +'Add someone for '+esc(to)+' on the End Users tab.</div>')
   +'<div class="mfr"><label>Anything the next unit needs to know</label>'
   +'<textarea id="hoNote" placeholder="e.g. weld test certs attached, two brackets still to come from Robor"></textarea></div>'
   +'<div class="mfoot"><button class="btn" id="hoCan">Cancel</button>'
   +'<button class="btn btn-p" id="hoGo" style="background:#276749;border-color:#276749">Release to '+esc(to)+'</button></div>');
  document.getElementById('hoCan').addEventListener('click',closeM);
  document.getElementById('hoGo').addEventListener('click',function(){
    var n=gv('hoNote');
    releaseJob(id,n).then(function(){closeM();go('wip');});});
}
/* route editor, shown inside the WIP update modal */
function routeEditor(o){
  var R=jobRoute(o),cur=jobHeldBy(o);
  return '<div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:11px 13px;margin-bottom:12px">'
   +'<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:9px">'
   +'<span style="font-size:11px;font-weight:700;color:var(--navy);text-transform:uppercase;letter-spacing:.06em">Route through the business units</span>'
   +'<span style="font-size:10.5px;color:var(--muted)">'+esc(cur)+' holds it now</span></div>'
   +'<div id="rtChips" style="margin-bottom:9px">'
   +R.map(function(b,i){
      return '<span style="display:inline-flex;align-items:center;gap:5px;font-size:10.5px;font-weight:'+(b===cur?'700':'500')+';'
       +'padding:4px 8px;border-radius:5px;margin:0 5px 5px 0;'
       +(b===cur?'background:#1F4D78;color:#fff':'background:#EEF1F5;color:#4A5568')+'">'
       +(i+1)+'. '+esc(b)
       +(R.length>1?'<button class="rtDel" data-i="'+i+'" title="Remove from the route" style="border:none;background:none;cursor:pointer;color:inherit;opacity:.65;font-size:12px;line-height:1;padding:0">&times;</button>':'')
       +'</span>';}).join('')
   +'</div>'
   +'<div style="display:flex;gap:7px;flex-wrap:wrap;align-items:center">'
   +'<select id="rtAdd" style="font-size:11px;padding:5px 8px;border:1px solid var(--border);border-radius:6px">'
   +'<option value="">+ add a unit to the end&hellip;</option>'
   +BUS.filter(function(b){return R.indexOf(b)<0;}).map(function(b){return '<option>'+esc(b)+'</option>';}).join('')
   +'</select>'
   +(nextBU(o)?'<button class="btn btn-sm" id="rtRel" style="background:#276749;color:#fff;border-color:#276749;font-weight:600">&#10140; Release to '+esc(nextBU(o))+'</button>'
     :'<span style="font-size:10.5px;color:#2F7A4F;font-weight:600">Last unit on the route</span>')
   +'</div>'
   +'<div style="font-size:10.5px;color:var(--muted);line-height:1.55;margin-top:8px">'
   +'The job stays on <b>'+esc(o.bu||'')+'</b> for revenue and margin. The route only decides who sees it in their work queue.</div>'
   +'</div>';
}
function routeBind(o,reopen){
  var saveRoute=function(R){
    var body={route:R.join(',')};
    if(R.indexOf(jobHeldBy(o))<0)body.current_bu=R[0]||'';
    return dbPatch('orders','id=eq.'+o.id,body)
      .then(function(){return logAudit('route changed','order',o.ref,R.join(' \u2192 '));})
      .then(loadAll)
      .then(function(){
        closeM();go('wip');
        toast(R.length>1?'Route set \u00b7 '+R.join(' \u2192 '):'Route updated','s');
        if(reopen)setTimeout(reopen,80);})
      .catch(function(e){
        toast(/route|current_bu|column|schema/i.test(e.message||'')
          ?'Run handover_setup.sql in Supabase first \u2014 the route columns are not there yet'
          :e.message,'e');});};
  var sel=document.getElementById('rtAdd');
  if(sel)sel.addEventListener('change',function(){
    if(!sel.value)return;
    saveRoute(jobRoute(o).concat([sel.value]));});
  Array.prototype.forEach.call(document.querySelectorAll('.rtDel'),function(b){
    b.addEventListener('click',function(){
      var R=jobRoute(o).slice();R.splice(+b.getAttribute('data-i'),1);
      saveRoute(R);});});
  var rl=document.getElementById('rtRel');
  if(rl)rl.addEventListener('click',function(){closeM();oRelease(o.id);});
}
/* the trail, for the job view and the WIP drop-down */
function handoverTrail(ref){
  var H=jobHandovers(ref);
  if(!H.length)return '';
  return '<div style="background:#F7F9FB;border:1px solid var(--border);border-radius:7px;padding:10px 13px;margin-bottom:10px">'
   +'<div style="font-size:10px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.07em;margin-bottom:7px">Handover trail</div>'
   +H.map(function(h){
      return '<div style="font-size:11px;color:#4a5568;line-height:1.6;margin-bottom:3px">'
       +'<b style="color:var(--navy)">'+esc(h.from_bu||'')+' &rarr; '+esc(h.to_bu||'')+'</b> '
       +'&middot; '+esc(h.released_by||'')+' &middot; '+stampFull(h.created_at)
       +(h.days_held?' &middot; held '+h.days_held+' day'+(h.days_held===1?'':'s'):'')
       +(h.notes?'<span style="display:block;color:var(--muted);padding-left:2px">&ldquo;'+esc(h.notes)+'&rdquo;</span>':'')
       +'</div>';}).join('')
   +'</div>';
}

/* ══════════════ SUBMIT THE WIP TO ITS END USERS ══════════════ */
/* one job goes to exactly one person: the named owner if they are on the
   register, otherwise whoever carries that business unit */
function wipAssignee(o){
  var nm=String(o.wip_owner||'').trim().toLowerCase();
  var hit=null;
  if(nm)eusers.forEach(function(u){
    if(!hit&&u.active&&String(u.name||'').trim().toLowerCase()===nm)hit=u;});
  if(hit)return hit;
  var bu=String(jobHeldBy(o)).toLowerCase();
  if(bu)eusers.forEach(function(u){
    if(!hit&&u.active&&euBUs(u).some(function(b){return String(b).toLowerCase()===bu;}))hit=u;});
  return hit;
}
function euLastSubmit(u){
  var t=null;
  alog.forEach(function(a){
    if(a.action==='WIP submitted'&&a.entity_ref===u.name){
      var d=new Date(a.created_at);
      if(!t||d>t)t=d;}});
  return t;
}
function wipSubmitGroups(scopeAll){
  var L=scopeAll?orders.filter(wipIsLive):wipFiltered();
  var g={},orphan=[];
  L.forEach(function(o){
    var u=wipAssignee(o);
    if(!u){orphan.push(o);return;}
    if(!g[u.id])g[u.id]={u:u,jobs:[]};
    g[u.id].jobs.push(o);
  });
  var out=Object.keys(g).map(function(k){
    var x=g[k],last=euLastSubmit(x.u);
    x.jobs.sort(function(a,b){return euUrg(b)-euUrg(a);});
    x.val=x.jobs.reduce(function(a,o){return a+(+o.order_val||0);},0);
    x.late=x.jobs.filter(function(o){return o.due&&dd(o.due)<0;}).length;
    x.noact=x.jobs.filter(function(o){return !o.next_action;}).length;
    x.last=last;
    x.changed=x.jobs.filter(function(o){
      return o.updated_at&&(!last||new Date(o.updated_at)>last);}).length;
    return x;
  }).sort(function(a,b){return b.val-a.val;});
  return {groups:out,orphans:orphan,total:L.length};
}
/* the minute each person receives */
function wipSubmitText(x){
  var u=x.u,ns=nowStamp(),L=[];
  L.push(String(u.name||'').split(' ')[0]+',');
  L.push('');
  L.push('These are your actions from the WIP meeting of '+ns.d+' at '+ns.t+'.');
  L.push('Please complete them by the dates shown, or update them on the platform yourself.');
  L.push('');
  var bits=[x.jobs.length+' live job'+(x.jobs.length===1?'':'s'),R(x.val)+' excl. VAT'];
  if(x.late)bits.push(x.late+' past the client due date');
  if(x.noact)bits.push(x.noact+' with no action agreed');
  L.push(bits.join('  |  '));
  L.push('');
  L.push('============================================================');
  x.jobs.forEach(function(o,i){
    var isNew=o.updated_at&&(!x.last||new Date(o.updated_at)>x.last);
    L.push('');
    L.push((i+1)+'. '+(o.ref||'')+'  |  '+(o.client||'')+'  |  '
      +((+o.order_val)?R(o.order_val):'no value')+'  |  '+wipAge(o)+' days old'
      +(isNew?'      ** UPDATED IN THIS MEETING **':''));
    L.push('   Status: '+(o.status||'')+(o.bu?'  |  '+o.bu:''));
    L.push('   Client due: '+(o.due?fd(o.due)+(dd(o.due)<0?'   ('+Math.abs(dd(o.due))+' days late)':''):'not set'));
    var pl='   Planned delivery: '+(o.planned_date?fd(o.planned_date):'not set');
    if(wipSlip(o)>0)pl+='   (moved out '+wipSlip(o)+' days'+(o.plan_reason?' - '+o.plan_reason:'')+')';
    L.push(pl);
    if(o.actual_delivery)L.push('   Delivered: '+fd(o.actual_delivery));
    L.push('   ACTION: '+(o.next_action||'** none agreed - please set one **'));
    var lines=jobLines(o.ref);
    if(lines.length&&euSeeLines(u)){
      var nd=lines.filter(function(l){return !l.actual_delivery;}).length;
      var np=lines.filter(function(l){return !l.pay_date;}).length;
      L.push('   Orders: '+lines.length+' line'+(lines.length===1?'':'s')+', '+nd+' not yet delivered, '+np+' unpaid');
      lines.forEach(function(l){
        var lateL=(!l.actual_delivery&&l.eta&&dd(l.eta)<0);
        L.push('      - '+(l.mm_code||'')+' '+(l.descr||'')
          +'  |  '+(l.supplier||'no supplier')
          +'  |  '+(l.po_no?'PO '+l.po_no:'no PO')
          +'  |  '+(l.actual_delivery?'delivered '+fd(l.actual_delivery)
              :(l.eta?'ETA '+fd(l.eta)+(lateL?' ('+Math.abs(dd(l.eta))+'d late)':''):'no ETA'))
          +'  |  '+(l.pay_date?'paid':(l.inv_no?'invoiced, unpaid':'not invoiced')));
      });
    }
    L.push('   Committed by: ______________________   Date: ______________');
  });
  L.push('');
  L.push('============================================================');
  L.push('');
  L.push('Planned delivery dates change only in the morning meeting.');
  L.push('Update your jobs here: https://mmadmin327.github.io/MM-Platform/');
  L.push('Every change you make is time stamped against your name.');
  L.push('');
  L.push('Issued from the MM Operations Platform by '+((cUser&&cUser.name)||'')+'.');
  L.push('Mine Minerals Supplies & Services (Pty) Ltd');
  return L.join('\n');
}
/* ══════════════ MMSS BRANDED PDF ══════════════
   Brand Book v1.0 — Navy #1F4D78, Primary Blue #29ABE2, Mid Blue #2E74B5,
   Charcoal #58595B. Montserrat/Open Sans are not embeddable without shipping
   font files, so Helvetica stands in for them at the same weights. */
var BRAND={navy:[31,77,120],pblue:[41,171,226],mblue:[46,116,181],
           char:[88,89,91],soft:[244,246,249],line:[214,222,232],
           red:[192,57,43],amber:[200,137,26],green:[47,122,79]};
/* the logo with its dimensions, for placing into a PDF.
   Distinct from mmLogo(), which returns the src on its own for HTML. */
function mmLogoImg(){
  var im=document.querySelector('.llogo')||document.querySelector('.hdr-logo');
  if(!im||!im.src||im.src.indexOf('data:image')!==0)return null;
  var w=im.naturalWidth||im.width||300,h=im.naturalHeight||im.height||100;
  return {src:im.src,w:w,h:h};
}
function pdfAscii(t){
  return String(t==null?'':t)
    .replace(/[\u202f\u00a0\u2007\u2009\u200a]/g,' ')   /* exotic spaces */
    .replace(/[\u2018\u2019\u2032]/g,"'").replace(/[\u201c\u201d]/g,'"')
    .replace(/\u2192/g,'->').replace(/\u2190/g,'<-')
    .replace(/\u2026/g,'...').replace(/[\u2212\u2013]/g,'-')
    .replace(/[^\x20-\x7E\u00a1-\u00ff\u2014\u00b7]/g,'');
}
function mmPdf(){
  var J=(window.jspdf&&window.jspdf.jsPDF)||window.jsPDF;
  if(!J)return null;
  var doc=new J({unit:'pt',format:'a4',compress:true});
  var _tx=doc.text.bind(doc),_sp=doc.splitTextToSize.bind(doc);
  doc.text=function(t,x,y,o){return _tx(Array.isArray(t)?t.map(pdfAscii):pdfAscii(t),x,y,o);};
  doc.splitTextToSize=function(t,w,o){return _sp(pdfAscii(t),w,o);};
  doc.M={l:42,r:42,top:112,bot:58,w:595.28,h:841.89};
  doc.M.cw=doc.M.w-doc.M.l-doc.M.r;
  return doc;
}
function mmHead(doc,title,sub){
  var M=doc.M,lg=mmLogoImg();
  if(lg){
    var lw=132,lh=Math.round(lw*(lg.h/lg.w));
    if(lh>44){lh=44;lw=Math.round(lh*(lg.w/lg.h));}
    try{doc.addImage(lg.src,'PNG',M.l,34,lw,lh);}catch(e){}
  }else{
    doc.setFont('helvetica','bold');doc.setFontSize(17);
    doc.setTextColor.apply(doc,BRAND.navy);
    doc.text('MMSS',M.l,58);
  }
  doc.setFont('helvetica','bold');doc.setFontSize(14);
  doc.setTextColor.apply(doc,BRAND.navy);
  doc.text(String(title).toUpperCase(),M.w-M.r,48,{align:'right'});
  if(sub){
    doc.setFont('helvetica','normal');doc.setFontSize(9);
    doc.setTextColor.apply(doc,BRAND.char);
    doc.text(String(sub),M.w-M.r,63,{align:'right'});
  }
  doc.setFillColor.apply(doc,BRAND.navy);
  doc.rect(M.l,84,M.cw,3,'F');
  doc.setFillColor.apply(doc,BRAND.pblue);
  doc.rect(M.l,84,Math.round(M.cw*0.34),3,'F');
}
function mmFoot(doc){
  var M=doc.M,n=doc.internal.getNumberOfPages();
  for(var i=1;i<=n;i++){
    doc.setPage(i);
    doc.setDrawColor.apply(doc,BRAND.line);doc.setLineWidth(0.6);
    doc.line(M.l,M.h-M.bot+18,M.w-M.r,M.h-M.bot+18);
    doc.setFont('helvetica','normal');doc.setFontSize(7.6);
    doc.setTextColor.apply(doc,BRAND.char);
    doc.text('Mine Minerals Supplies & Services  ·  14 Vanadium Street, Rustenburg  ·  Built for the Mine',
      M.l,M.h-M.bot+32);
    doc.text('Page '+i+' of '+n,M.w-M.r,M.h-M.bot+32,{align:'right'});
  }
}
function mmPage(doc,y,need,title,sub){
  if(y+(need||0)<=doc.M.h-doc.M.bot)return y;
  doc.addPage();mmHead(doc,title,sub);
  return doc.M.top;
}
/* the whole of one end user's WIP, nothing left out */
function euActionPdf(x){
  var doc=mmPdf();if(!doc)return null;
  var M=doc.M,ns=nowStamp();
  var T='End User Action Sheet',S=x.u.name+'  ·  '+ns.d;
  mmHead(doc,T,S);
  var y=M.top;

  doc.setFont('helvetica','bold');doc.setFontSize(15);
  doc.setTextColor.apply(doc,BRAND.navy);
  doc.text(x.u.name,M.l,y);y+=15;
  doc.setFont('helvetica','normal');doc.setFontSize(9.4);
  doc.setTextColor.apply(doc,BRAND.char);
  doc.text((euBUs(x.u).join('  /  ')||'—')+(x.u.role?'   ·   '+x.u.role:''),M.l,y);y+=20;

  var sum=[x.jobs.length+' live job'+(x.jobs.length===1?'':'s'),R(x.val)+' excl. VAT'];
  if(x.late)sum.push(x.late+' past the client due date');
  if(x.noact)sum.push(x.noact+' with no action agreed');
  var sumL=doc.splitTextToSize(sum.join('     \u00b7     '),M.cw-24);
  var noteL=doc.splitTextToSize('Actions agreed at the WIP meeting of '+ns.d+' at '+ns.t
    +'. Complete them by the dates shown, or update them on the platform yourself.',M.cw-24);
  var bh=12+sumL.length*12+noteL.length*10.5;
  doc.setFillColor.apply(doc,BRAND.soft);
  doc.roundedRect(M.l,y-11,M.cw,bh,4,4,'F');
  doc.setFont('helvetica','normal');doc.setFontSize(9);
  doc.setTextColor.apply(doc,BRAND.char);
  doc.text(sumL,M.l+12,y+3);
  doc.setFontSize(8.2);
  doc.text(noteL,M.l+12,y+3+sumL.length*12);
  y+=bh+12;

  x.jobs.forEach(function(o){
    var lines=jobLines(o.ref);
    y=mmPage(doc,y,96,T,S);
    /* job bar */
    doc.setFillColor.apply(doc,BRAND.navy);
    doc.rect(M.l,y-11,M.cw,21,'F');
    doc.setFont('helvetica','bold');doc.setFontSize(10);
    doc.setTextColor(255,255,255);
    doc.text(String(o.ref||''),M.l+9,y+3);
    doc.setFont('helvetica','normal');doc.setFontSize(8.8);
    var cl=doc.splitTextToSize(String(o.client||''),M.cw-230)[0]||'';
    doc.text(cl,M.l+86,y+3);
    doc.text(String(o.bu||''),M.w-M.r-9,y+3,{align:'right'});
    y+=26;

    var row=function(lbl,val,col,bold){
      y=mmPage(doc,y,16,T,S);
      doc.setFont('helvetica','normal');doc.setFontSize(8.6);
      doc.setTextColor.apply(doc,BRAND.mblue);
      doc.text(lbl,M.l+9,y);
      doc.setFont('helvetica',bold?'bold':'normal');
      doc.setTextColor.apply(doc,col||BRAND.char);
      var tx=doc.splitTextToSize(String(val==null?'':val),M.cw-120);
      doc.text(tx,M.l+108,y);
      y+=Math.max(13,tx.length*11);
    };
    row('Description',o.descr||o.type||'—');
    row('Status',(o.status||'')+(o.client_po?'     Client PO '+o.client_po:''));
    var late=o.due&&dd(o.due)<0;
    row('Client due',o.due?fd(o.due)+(late?'   ('+Math.abs(dd(o.due))+' days late)':''):'not set',
        late?BRAND.red:null,!!late);
    var pl=o.planned_date?fd(o.planned_date):'not set';
    if(wipSlip(o)>0)pl+='   (moved out '+wipSlip(o)+' days'+(o.plan_reason?' — '+o.plan_reason:'')+')';
    row('Planned delivery',pl);
    if(o.actual_delivery)row('Delivered',fd(o.actual_delivery),BRAND.green);
    row('Order value',R(+o.order_val||0));

    /* the agreed action, given its own block */
    y=mmPage(doc,y,34,T,S);
    var act=o.next_action||'** no action agreed — please set one **';
    var at=doc.splitTextToSize(act,M.cw-120);
    var ah=Math.max(22,at.length*11+11);
    doc.setFillColor(o.next_action?240:253,o.next_action?247:245,o.next_action?255:240);
    doc.roundedRect(M.l,y-10,M.cw,ah,3,3,'F');
    doc.setFillColor.apply(doc,o.next_action?BRAND.pblue:BRAND.amber);
    doc.rect(M.l,y-10,3,ah,'F');
    doc.setFont('helvetica','bold');doc.setFontSize(8.6);
    doc.setTextColor.apply(doc,BRAND.navy);
    doc.text('ACTION',M.l+9,y+1);
    doc.setFont('helvetica',o.next_action?'normal':'bold');
    doc.setTextColor.apply(doc,o.next_action?BRAND.char:BRAND.amber);
    doc.text(at,M.l+62,y+1);
    y+=ah+8;

    /* every order line, none dropped - for the people entitled to see them */
    if(lines.length&&euSeeLines(x.u)){
      var nd=lines.filter(function(l){return !l.actual_delivery;}).length;
      var np=lines.filter(function(l){return !l.pay_date;}).length;
      y=mmPage(doc,y,46,T,S);
      doc.setFont('helvetica','bold');doc.setFontSize(8.4);
      doc.setTextColor.apply(doc,BRAND.navy);
      doc.text('Order lines — '+lines.length+' total, '+nd+' not yet delivered, '+np+' unpaid',M.l+9,y);
      y+=11;
      var CW=[0.128,0.272,0.188,0.128,0.148,0.136].map(function(f){return M.cw*f;});
      var HD=['Code','Description','Supplier','PO','Delivery','Invoice'];
      var hdr=function(){
        doc.setFillColor.apply(doc,BRAND.mblue);
        doc.rect(M.l,y-9,M.cw,15,'F');
        doc.setFont('helvetica','bold');doc.setFontSize(7.4);
        doc.setTextColor(255,255,255);
        var cx=M.l+6;
        HD.forEach(function(hh,i){doc.text(hh,cx,y+1);cx+=CW[i];});
        y+=18;
      };
      hdr();
      lines.forEach(function(l,ix){
        var lateL=(!l.actual_delivery&&l.eta&&dd(l.eta)<0);
        var cells=[String(l.mm_code||''),String(l.descr||''),String(l.supplier||'no supplier'),
          l.po_no?String(l.po_no):'no PO',
          l.actual_delivery?fd(l.actual_delivery):(l.eta?fd(l.eta)+(lateL?' late':''):'no ETA'),
          l.pay_date?'paid':(l.inv_no?'unpaid':'not invoiced')];
        var wrapped=cells.map(function(c,i){return doc.splitTextToSize(c,CW[i]-8);});
        var rh=Math.max.apply(null,wrapped.map(function(w){return w.length;}))*8.6+7;
        if(y+rh>M.h-M.bot){y=mmPage(doc,y,9999,T,S);hdr();}
        if(ix%2===1){doc.setFillColor(249,250,252);doc.rect(M.l,y-8,M.cw,rh,'F');}
        doc.setFont('helvetica','normal');doc.setFontSize(7.4);
        var cx2=M.l+6;
        wrapped.forEach(function(w,i){
          doc.setTextColor.apply(doc,(i===4&&lateL)?BRAND.red:BRAND.char);
          doc.text(w,cx2,y);cx2+=CW[i];
        });
        y+=rh;
      });
      doc.setDrawColor.apply(doc,BRAND.line);doc.setLineWidth(0.5);
      doc.line(M.l,y-6,M.w-M.r,y-6);
      y+=6;
    }
    y=mmPage(doc,y,26,T,S);
    doc.setFont('helvetica','normal');doc.setFontSize(8);
    doc.setTextColor.apply(doc,BRAND.char);
    doc.text('Committed by: ______________________        Date: ______________',M.l+9,y+2);
    y+=26;
  });

  y=mmPage(doc,y,54,T,S);
  doc.setDrawColor.apply(doc,BRAND.line);doc.line(M.l,y-6,M.w-M.r,y-6);y+=8;
  doc.setFont('helvetica','normal');doc.setFontSize(8);
  doc.setTextColor.apply(doc,BRAND.char);
  ['Planned delivery dates change only in the morning meeting.',
   'Update your jobs at https://mmadmin327.github.io/MM-Platform/',
   'Every change you make is time stamped against your name.'].forEach(function(t2){
    doc.text(t2,M.l,y);y+=11;});
  mmFoot(doc);
  return doc;
}
function rWIProws(){if(typeof fWIP==='function')fWIP();}
/* Most people only need their MM numbers and the action agreed. The supplier
   order lines, POs and invoice state are commercial detail, so only the people
   whose work needs them get them on their sheet. */
function euSeeLines(u){
  if(!u)return false;
  if(u.see_lines===false)return false;   /* only an explicit no withholds it */
  return true;                           /* everyone else sees it, new people included */
}
/* the end-user record behind the signed-in person, if they are one */
function euSelf(){
  if(!cUser)return null;
  var hit=null,low=function(x){return String(x||'').trim().toLowerCase();};
  if(cUser.euid)eusers.forEach(function(u){if(u.id===cUser.euid)hit=u;});
  /* A register entry may name the platform login that person signs in with,
     so a role login such as pumpshod resolves to whoever currently holds the
     role. Move the login to someone else's row and the rights move with it. */
  if(!hit&&cUser.u)eusers.forEach(function(u){
    if(!hit&&low(u.login)&&low(u.login)===low(cUser.u))hit=u;});
  if(!hit&&cUser.email)eusers.forEach(function(u){
    if(!hit&&low(u.email)&&low(u.email)===low(cUser.email))hit=u;});
  if(!hit&&cUser.name)eusers.forEach(function(u){
    if(!hit&&low(u.name)===low(cUser.name))hit=u;});
  /* the sign-in name against the part of their address before the @ */
  if(!hit&&cUser.u)eusers.forEach(function(u){
    if(!hit&&low(String(u.email||'').split('@')[0])===low(cUser.u))hit=u;});
  /* first name and surname initial, which is how most of these were typed in */
  if(!hit&&cUser.name){
    var a=low(cUser.name).split(/\s+/);
    eusers.forEach(function(u){
      if(hit||!u.active)return;
      var b=low(u.name).split(/\s+/);
      if(a[0]&&b[0]&&a[0]===b[0]&&(a.length<2||b.length<2||a[1][0]===b[1][0]))hit=u;});
  }
  return hit;
}
/* Everyone signed in has a day to account for, whether or not they are on the
   end-user register. Someone who is not on it still gets the band and can
   submit - the submission is logged against their name. */
function euSelfOrSelf(){
  var u=euSelf();
  if(u)return u;
  if(!cUser)return null;
  return {id:null,name:cUser.name||cUser.u||'',email:cUser.email||'',
          bu:cUser.bu||'',bu2:cUser.bu2||'',bus:cUser.bus||'',unregistered:true};
}
/* ══════════════ DAILY ACTION UPDATES ══════════════
   End users update their actions during the day and submit them. The cut-off
   is 15:30 Monday to Friday - nothing is blocked after it, but the submission
   is stamped late, and that stamp is what the End Users tab reports on. */
function pset(k,d){
  var r=null;psettings.forEach(function(x){if(x.k===k)r=x;});
  return (r&&r.v)||d||'';
}
function cutoffMins(){
  var t=String(pset('update_cutoff','15:30')).split(':');
  return (+t[0]||15)*60+(+t[1]||30);
}
function isWorkday(d){var n=(d||new Date()).getDay();return n>=1&&n<=5;}
/* how the clock stands against today's cut-off */
function cutoffState(now){
  now=now||new Date();
  var mins=now.getHours()*60+now.getMinutes(), co=cutoffMins();
  var hh=Math.floor(co/60), mm=co%60;
  var label=('0'+hh).slice(-2)+':'+('0'+mm).slice(-2);
  if(!isWorkday(now))return {weekend:true,late:false,left:null,cut:label};
  if(mins<=co)return {weekend:false,late:false,left:co-mins,cut:label};
  return {weekend:false,late:true,by:mins-co,left:null,cut:label};
}
function euUpdatesFor(id,onDate){
  return euUpdates.filter(function(u){
    if(u.eu_id!==id)return false;
    if(onDate&&String(u.for_date||'').slice(0,10)!==onDate)return false;
    return true;});
}
function euSubmittedToday(id){return euUpdatesFor(id,td())[0]||null;}
/* The jobs this person answers for: the ones named to them, plus any job in
   a unit they cover that nobody has been named on. Two people covering the
   same unit therefore both see its work, instead of only the first on file. */
function euJobsFor(u){
  if(!u)return [];
  var mine=euBUs(u).map(function(b){return String(b).toLowerCase();});
  return orders.filter(wipIsLive).filter(function(o){
    var a=wipAssignee(o);
    if(a&&a.id===u.id)return true;
    if(String(o.wip_owner||'').trim())return false;   /* someone else is named */
    return mine.indexOf(String(jobHeldBy(o)).toLowerCase())>=0;
  });
}
function euConfirmedToday(u){
  return euJobsFor(u).filter(function(o){
    return o.action_confirmed_at&&String(o.action_confirmed_at).slice(0,10)===td();}).length;
}
/* one job's action confirmed for today */
function confirmAction(id){
  if(!canUpdateWIP()){toast('You can see the WIP but not change it','i');return Promise.resolve();}
  var o=null;orders.forEach(function(x){if(x.id===id)o=x;});
  if(!o)return Promise.resolve();
  var now=new Date().toISOString();
  var who=(cUser&&cUser.name)||'';
  return dbPatch('orders','id=eq.'+id,{action_confirmed_at:now,action_confirmed_by:who})
    .then(function(){o.action_confirmed_at=now;o.action_confirmed_by=who;
      toast(o.ref+' confirmed','s');rWIProws();});
}
function unconfirmAction(id){
  if(!canUpdateWIP())return Promise.resolve();
  var o=null;orders.forEach(function(x){if(x.id===id)o=x;});
  if(!o)return Promise.resolve();
  return dbPatch('orders','id=eq.'+id,{action_confirmed_at:null,action_confirmed_by:''})
    .then(function(){o.action_confirmed_at=null;o.action_confirmed_by='';rWIProws();});
}
/* who the day's report goes to */
function reportRecipients(){
  var raw=pset('update_report_to','');
  return raw.split(/[,;]/).map(function(x){return x.trim();}).filter(Boolean);
}
/* submit the day - log it, stamp it, and send the sheet upward */
function euSubmitUpdates(u,note){
  var st=cutoffState(),now=new Date();
  var jobs=euJobsFor(u);
  var changed=jobs.filter(function(o){
    return o.action_confirmed_at&&String(o.action_confirmed_at).slice(0,10)===td();}).length;
  var row={eu_id:u.id||null,eu_name:u.name||'',eu_bus:euBUs(u).join(', '),
    submitted_at:now.toISOString(),for_date:td(),
    late:!!st.late,minutes_late:st.late?st.by:0,
    jobs:jobs.length,job_refs:jobs.map(function(o){return o.ref;}).join(' '),
    changed:changed,note:note||'',sent_to:reportRecipients().join(', ')};
  return dbPost('eu_updates',row)
    .then(function(){
      if(!u.id)return null;                 /* not on the register - the log row stands alone */
      return dbPatch('end_users','id=eq.'+u.id,
        {last_updated:now.toISOString(),last_update_late:!!st.late}).catch(function(){});})
    .then(function(){
      logAudit('actions updated','end user',u.name||'',
        jobs.length+' jobs · '+changed+' confirmed today'
        +(st.late?' · LATE by '+st.by+' min':' · on time')
        +(note?' · '+note:''));
      return loadEU();});
}
/* the report Martin and Tian receive */
function euUpdateReport(u,note){
  var st=cutoffState(),ns=nowStamp();
  var jobs=euJobsFor(u),L=[];
  L.push(u.name+' has submitted their action updates for '+ns.d+'.');
  L.push('');
  L.push('Submitted at '+ns.t+(st.late?'  ** AFTER the '+st.cut+' cut-off, late by '+st.by+' minutes **'
                                      :'  (on time, cut-off '+st.cut+')'));
  L.push('Business unit: '+(euBUs(u).join(' / ')||'not set'));
  L.push(jobs.length+' live job'+(jobs.length===1?'':'s')
    +'  ·  '+euConfirmedToday(u)+' confirmed today');
  if(note){L.push('');L.push('Their note: '+note);}
  L.push('');
  L.push('The full detail of every job is in the attached action sheet.');
  L.push('');
  L.push('============================================================');
  jobs.forEach(function(o){
    var conf=o.action_confirmed_at&&String(o.action_confirmed_at).slice(0,10)===td();
    L.push('');
    L.push(o.ref+'   '+(o.client||''));
    L.push('   '+(o.descr||o.type||'no description'));
    L.push('   Due '+(o.due?fd(o.due):'not set')
      +(o.due&&dd(o.due)<0?'  ('+Math.abs(dd(o.due))+' days late)':'')
      +'   Planned '+(o.planned_date?fd(o.planned_date):'not set'));
    L.push('   ACTION: '+(o.next_action||'** none agreed **'));
    if(euSeeLines(u)){
      var ln=jobLines(o.ref);
      if(ln.length){
        var nd2=ln.filter(function(l){return !l.actual_delivery;}).length;
        var np2=ln.filter(function(l){return !l.pay_date;}).length;
        L.push('   Orders: '+ln.length+' line'+(ln.length===1?'':'s')+', '
          +nd2+' not yet delivered, '+np2+' unpaid');
      }
    }
    L.push('   '+(conf?'Confirmed today by '+(o.action_confirmed_by||u.name):'NOT confirmed today'));
  });
  L.push('');
  L.push('============================================================');
  L.push('Logged against '+u.name+' on the End Users tab, time stamped.');
  return L.join('\n');
}
function oEUSubmit(uid,fallback){
  var u=null;eusers.forEach(function(x){if(x.id===uid)u=x;});
  u=u||fallback||null;
  if(!u)return;
  var st=cutoffState(),jobs=euJobsFor(u),conf=euConfirmedToday(u);
  var already=u.id?euSubmittedToday(u.id):null;
  var to=reportRecipients();
  var band=st.weekend
    ?['#F4F6F9','#D6DEE8','#58595B','Saturday and Sunday sit outside the Monday to Friday cut-off. '
      +'This will be logged with its time, and not marked late.']
    :st.late
      ?['#FFF7ED','#FDBA74','#7B341E','<b>It is past the '+st.cut+' cut-off.</b> You can still submit — '
        +'nothing is blocked — but it will be logged as late by '+st.by+' minute'+(st.by===1?'':'s')+'.']
      :['#F0FFF4','#C6F6D5','#276749','<b>'+st.left+' minute'+(st.left===1?'':'s')+' before the '+st.cut
        +' cut-off.</b> Submit now and it is logged on time.'];
  openM('<div class="mtitle">'+esc(u.name)+' &mdash; submit today’s action updates</div>'
   +'<div style="background:'+band[0]+';border:1px solid '+band[1]+';color:'+band[2]
     +';border-radius:8px;padding:11px 13px;font-size:12px;line-height:1.6;margin-bottom:12px">'+band[3]+'</div>'
   +'<div style="background:#f4f6f9;border-radius:8px;padding:12px;margin-bottom:12px;font-size:12px;line-height:1.8">'
   +'<b>'+jobs.length+' live job'+(jobs.length===1?'':'s')+'</b> &middot; '
   +'<b>'+conf+'</b> confirmed today'
   +(conf<jobs.length?' <span style="color:#C05621">&middot; '+(jobs.length-conf)
      +' still unconfirmed</span>':' <span style="color:#276749">&middot; all confirmed</span>')
   +'<div style="color:var(--muted);font-size:11px;margin-top:5px">'
   +(to.length?'Goes to '+esc(to.join(', ')):'<b style="color:#C05621">No recipients set.</b> '
     +'Add them on the End Users tab and the report will address itself automatically.')
   +'</div></div>'
   +(already?'<div style="background:#EBF4FF;border:1px solid #BEE3F8;color:#2C5282;border-radius:8px;'
     +'padding:10px 13px;font-size:11.5px;line-height:1.6;margin-bottom:12px">'
     +'Already submitted today at '+new Date(already.submitted_at).toLocaleTimeString('en-ZA',{hour:'2-digit',minute:'2-digit'})
     +'. Submitting again adds a second entry to the log — the first one is not replaced.</div>':'')
   +'<div class="mfr"><label>Anything to add for Martin and Tian</label>'
   +'<textarea id="euNote" placeholder="e.g. MM2081 handrail tube only lands Thursday, client told"></textarea></div>'
   +'<div class="mfoot"><button class="btn" id="euSCan">Cancel</button>'
   +'<button class="btn btn-p" id="euSGo">Submit and send</button></div>');
  document.getElementById('euSCan').addEventListener('click',closeM);
  document.getElementById('euSGo').addEventListener('click',function(){
    var note=gv('euNote');
    var btn=document.getElementById('euSGo');
    btn.disabled=true;btn.textContent='Sending...';
    euSubmitUpdates(u,note).then(function(){
      var x={u:u,jobs:euJobsFor(u),val:euJobsFor(u).reduce(function(a,o){return a+(+o.order_val||0);},0),
             late:euJobsFor(u).filter(function(o){return o.due&&dd(o.due)<0;}).length,
             noact:euJobsFor(u).filter(function(o){return !o.next_action;}).length};
      var att=euPdfAttach(x);
      var cs=cutoffState();
      mailOpen(reportRecipients().join(', '),
        'Action updates — '+u.name+' — '+fd(td())+(cs.late?' (LATE)':''),
        euUpdateReport(u,note),
        'Action updates - '+u.name+' - '+td(), att);
      closeM();
      toast('Logged'+(cs.late?' as late':' on time')+' — report drafted','s');
      if(typeof rWIProws==='function')rWIProws();
    }).catch(function(e){
      btn.disabled=false;btn.textContent='Submit and send';
      toast(e.message,'e');});
  });
}
function wipSubmitSubject(x){
  return 'WIP actions \u2014 '+(euBUs(x.u).join(' / ')||x.u.name)+' \u2014 '+fd(td())
   +' ('+x.jobs.length+' job'+(x.jobs.length===1?'':'s')+(x.late?', '+x.late+' past due':'')+')';
}
function euPdfAttach(x){
  try{
    var doc=euActionPdf(x);
    if(!doc)return null;
    return {name:safeName('MM WIP Actions - '+x.u.name+' - '+td())+'.pdf',
            b64:doc.output('datauristring').split(',')[1]};
  }catch(e){return null;}
}
function wipSubmitOpen(x){
  var att=euPdfAttach(x);
  var body=wipSubmitText(x);
  if(att)body=body.replace('============================================================',
    'The same actions are attached as a PDF action sheet you can print or sign.\n'
    +'============================================================');
  else toast('The PDF could not be built \u2014 the draft carries the full text instead','i');
  mailOpen(x.u.email||'',wipSubmitSubject(x),body,
    'WIP actions - '+x.u.name+' - '+td(),att);
}
/* the sheet on its own, to check or print */
function euPdfOpen(x){
  var doc=euActionPdf(x);
  if(!doc){toast('PDF builder not loaded \u2014 refresh the page','e');return;}
  doc.save(safeName('MM WIP Actions - '+x.u.name+' - '+td())+'.pdf');
}

function oWipSubmit(){
  var scopeAll=true;
  var build=function(){
    var r=wipSubmitGroups(scopeAll);
    var filtered=wipFiltered().length,live=orders.filter(wipIsLive).length;
    var rows=r.groups.map(function(x,i){
      var noMail=!x.u.email;
      return '<tr'+(noMail?' style="background:#fffbf5"':'')+'>'
       +'<td style="text-align:center"><input type="checkbox" class="wsChk" data-i="'+i+'"'
         +(noMail?' disabled':' checked')+'></td>'
       +'<td style="font-weight:600;color:var(--navy)">'+esc(x.u.name)
         +'<span style="display:block;font-size:10px;color:var(--muted);font-weight:400">'
         +esc(euBUs(x.u).join(' / ')||'no BU')+'</span></td>'
       +'<td style="font-size:11px">'+(x.u.email?esc(x.u.email)
         :'<span style="color:#9b1c1c;font-weight:600">no email on file</span>')+'</td>'
       +'<td class="ctr"><b>'+x.jobs.length+'</b></td>'
       +'<td class="num mono">'+R(x.val)+'</td>'
       +'<td class="ctr">'+(x.changed?'<b style="color:#276749">'+x.changed+'</b>':'<span style="color:#cbd5e0">—</span>')+'</td>'
       +'<td class="ctr">'+(x.late?'<b style="color:#c53030">'+x.late+'</b>':'<span style="color:#cbd5e0">—</span>')+'</td>'
       +'<td class="ctr">'+(x.noact?'<b style="color:#c05621">'+x.noact+'</b>':'<span style="color:#cbd5e0">—</span>')+'</td>'
       +'<td style="font-size:10px;color:var(--muted);white-space:nowrap">'
         +(x.last?stampAgo(x.last.toISOString()):'never')+'</td></tr>';}).join('');
    var sendable=r.groups.filter(function(x){return x.u.email;}).length;
    return '<div class="mtitle">Submit the WIP to end users</div>'
     +'<div style="display:flex;gap:7px;margin-bottom:12px">'
     +'<button class="btn btn-sm'+(scopeAll?' btn-p':'')+'" id="wsAll">All live jobs ('+live+')</button>'
     +'<button class="btn btn-sm'+(scopeAll?'':' btn-p')+'" id="wsFil">Current filter ('+filtered+')</button></div>'
     +(r.groups.length?'<div class="tw" style="max-height:290px;border:1px solid var(--border);border-radius:8px;margin-bottom:11px">'
       +'<table><thead><tr><th class="ctr"><input type="checkbox" id="wsAllChk" checked></th>'
       +'<th>End user</th><th>Email</th><th class="ctr">Jobs</th><th class="num">Value</th>'
       +'<th class="ctr">Updated</th><th class="ctr">Past due</th><th class="ctr">No action</th>'
       +'<th>Last submitted</th></tr></thead><tbody>'+rows+'</tbody></table></div>'
       :'<div style="background:#fff5f5;border:1px solid #fed7d7;color:#9b1c1c;border-radius:8px;padding:12px;font-size:12px;line-height:1.6;margin-bottom:11px">'
        +'Nothing can be submitted. No live job has an owner on the End Users register, and no end user covers these '
        +'business units. Add people under <b>End Users</b> first.</div>')
     +(r.orphans.length?'<div style="background:#fffbeb;border:1px solid #fcd34d;color:#92400e;border-radius:8px;padding:10px 13px;font-size:11.5px;line-height:1.6;margin-bottom:11px">'
       +'<b>'+r.orphans.length+' job'+(r.orphans.length===1?'':'s')+' will reach nobody.</b> '
       +'The owner is not on the register and no end user carries that business unit: '
       +r.orphans.slice(0,6).map(function(o){return esc(o.ref||'')+' ('+esc(o.bu||'no BU')
         +(o.wip_owner?', '+esc(o.wip_owner):', unassigned')+')';}).join(', ')
       +(r.orphans.length>6?' and '+(r.orphans.length-6)+' more':'')+'.</div>':'')
     +'<div style="font-size:11.5px;color:var(--muted);line-height:1.6;margin-bottom:4px">'
     +'Each person gets their own jobs with the action agreed today, the reason any date moved, and their order lines '
     +'with PO, delivery and payment status. Jobs updated since their last submission are marked. '
     +'Drafts open in your mail client one at a time — send each, then click Next.</div>'
     +'<div class="mfoot"><button class="btn" id="wsCan">Cancel</button>'
     +'<button class="btn btn-p" id="wsGo"'+(sendable?'':' disabled')+'>Submit to '+sendable+' end user'+(sendable===1?'':'s')+'</button></div>';
  };
  var wire=function(){
    document.getElementById('wsCan').addEventListener('click',closeM);
    var a=document.getElementById('wsAll'),f=document.getElementById('wsFil');
    if(a)a.addEventListener('click',function(){scopeAll=true;openM(build());wire();});
    if(f)f.addEventListener('click',function(){scopeAll=false;openM(build());wire();});
    var ac=document.getElementById('wsAllChk');
    if(ac)ac.addEventListener('change',function(){
      Array.prototype.forEach.call(document.querySelectorAll('.wsChk'),function(c){
        if(!c.disabled)c.checked=ac.checked;});});
    var go=document.getElementById('wsGo');
    if(go)go.addEventListener('click',function(){
      var r=wipSubmitGroups(scopeAll),pick=[];
      Array.prototype.forEach.call(document.querySelectorAll('.wsChk'),function(c){
        if(c.checked&&!c.disabled)pick.push(r.groups[+c.getAttribute('data-i')]);});
      if(!pick.length){toast('Nobody selected','e');return;}
      wipSubmitQueue(pick,0,0);});
  };
  openM(build());wire();
}
function wipSubmitQueue(P,i,sent){
  if(i>=P.length){
    loadEU().then(function(){
      closeM();go('wip');
      toast(sent?'WIP submitted to '+sent+' end user'+(sent===1?'':'s'):'Nothing was sent',sent?'s':'i');});
    return;
  }
  var x=P[i];
  openM('<div class="mtitle">Submitting the WIP — '+(i+1)+' of '+P.length+'</div>'
   +'<div style="background:#f4f6f9;border-radius:8px;padding:12px;margin-bottom:12px;font-size:12px;line-height:1.75">'
   +'<b style="font-size:13.5px;color:var(--navy)">'+esc(x.u.name)+'</b>'
   +(x.u.job_title?' · '+esc(x.u.job_title):'')+'<br>'
   +esc(x.u.email)+'<br>'
   +'<b>'+x.jobs.length+' job'+(x.jobs.length===1?'':'s')+'</b> · '+R(x.val)
   +(x.changed?' · <b style="color:#276749">'+x.changed+' updated today</b>':'')
   +(x.late?' · <b style="color:#9b1c1c">'+x.late+' past due</b>':'')
   +(x.noact?' · <b style="color:#c05621">'+x.noact+' with no action</b>':'')+'</div>'
   +'<div class="tw" style="max-height:170px;border:1px solid var(--border);border-radius:7px;margin-bottom:11px">'
   +'<table><thead><tr><th>Job</th><th>Client</th><th>Action agreed</th></tr></thead><tbody>'
   +x.jobs.map(function(o){return '<tr><td class="mono">'+esc(o.ref||'')+'</td>'
     +'<td style="font-size:11px">'+esc((o.client||'').slice(0,34))+'</td>'
     +'<td style="font-size:11px'+(o.next_action?'':';color:#c05621;font-weight:600')+'">'
     +esc(o.next_action||'none agreed')+'</td></tr>';}).join('')
   +'</tbody></table></div>'
   +'<div style="font-size:11.5px;color:var(--muted);line-height:1.6;margin-bottom:4px">'
   +'<b>Open draft</b> uses the method picked below \u2014 <b>Outlook desktop</b> downloads a .eml you double-click, '
   +'which opens an editable draft in whichever Outlook handles .eml files. Send it, come back, then click <b>Next</b>.</div>'
   +'<div class="mfoot" style="flex-wrap:wrap;gap:7px"><button class="btn" id="wqStop">Stop</button>'
   +'<button class="btn" id="wqSkip">Skip</button>'
   +'<button class="btn" id="wqCopy">Copy text</button>'
   +'<button class="btn" id="wqPdf" title="Open the branded action sheet on its own">&#128196; PDF</button>'
   +'<span style="flex:1"></span>'+mailSelect('wqMode')
   +'<button class="btn" id="wqOpen">Open draft</button>'
   +'<button class="btn btn-p" id="wqNext">Next</button></div>');
  bindMailSelect('wqMode');
  document.getElementById('wqStop').addEventListener('click',function(){
    closeM();go('wip');toast('Stopped after '+sent+' of '+P.length,'i');});
  document.getElementById('wqSkip').addEventListener('click',function(){wipSubmitQueue(P,i+1,sent);});
  document.getElementById('wqPdf').addEventListener('click',function(){euPdfOpen(x);});
  document.getElementById('wqCopy').addEventListener('click',function(){
    var t=wipSubmitText(x);
    if(navigator.clipboard&&navigator.clipboard.writeText)
      navigator.clipboard.writeText(t).then(function(){toast('Copied','s');}).catch(function(){euShowText(x.u,t);});
    else euShowText(x.u,t);});
  document.getElementById('wqOpen').addEventListener('click',function(){
    wipSubmitOpen(x);
    sent++;
    dbPatch('end_users','id=eq.'+x.u.id,{last_notified:new Date().toISOString()}).catch(function(){});
    logAudit('WIP submitted','end user',x.u.name,
      x.jobs.length+' jobs · '+R(x.val)+' · '+x.jobs.map(function(o){return o.ref;}).join(' ')
      +(x.late?' · '+x.late+' past due':''));
    toast('Draft opened for '+x.u.name,'s');});
  document.getElementById('wqNext').addEventListener('click',function(){wipSubmitQueue(P,i+1,sent);});
}

/* ══════════════ FLEET MANAGEMENT ══════════════
   A vehicle and driver register, collections and deliveries booked against
   MM numbers, and a day planner that sets what the fleet is committed to
   against what the WIP actually needs moved. */
var fveh=[], fdrv=[], ftrips=[];
var FL_TYPES=['LDV','Flatbed','Crane truck','Tipper','Trailer','Forklift','TLB','Bakkie & trailer','Other'];
var FL_STATUS=['In service','In workshop','Off road','Sold'];
var FL_KIND=['Delivery','Collection','Transfer','Other'];
var FL_SLOT=['Morning','Afternoon','Full day'];
var FL_TSTAT=['Planned','Loaded','On route','Done','Cancelled'];
var flDay=null, flKindF='', flVehF='', flStatF='';

function loadFleet(){
  return Promise.all([
    dbGetAll('fleet_vehicles').catch(function(){return[];}),
    dbGetAll('fleet_drivers').catch(function(){return[];}),
    dbGetAll('fleet_trips').catch(function(){return[];})
  ]).then(function(r){
    fveh=(r[0]||[]).sort(function(a,b){return (a.reg||'')<(b.reg||'')?-1:1;});
    fdrv=(r[1]||[]).sort(function(a,b){return (a.name||'')<(b.name||'')?-1:1;});
    ftrips=(r[2]||[]).sort(function(a,b){
      var d=String(a.trip_date||'')<String(b.trip_date||'')?-1:1;return d;});
  });
}
function vehById(id){var v=null;fveh.forEach(function(x){if(x.id===id)v=x;});return v;}
function drvById(id){var d=null;fdrv.forEach(function(x){if(x.id===id)d=x;});return d;}
function vehLabel(id){var v=vehById(id);return v?(v.reg+(v.descr?' · '+v.descr:'')):'not allocated';}
function drvLabel(id){var d=drvById(id);return d?d.name:'no driver';}
function flToday(){return flDay||td();}
function tripsOn(dt){return ftrips.filter(function(t){
  return String(t.trip_date||'').slice(0,10)===dt&&t.status!=='Cancelled';});}
function vehAvailable(v){return v.active!==false&&v.status==='In service';}
/* a document that expires inside 30 days wants attention */
function expSoon(d){
  if(!d)return null;
  var n=dd(String(d).slice(0,10));
  return n<=30?n:null;
}
function fleetAlerts(){
  var out=[];
  fveh.filter(function(v){return v.active!==false;}).forEach(function(v){
    [['licence',v.licence_due],['service',v.service_due],['certificate of fitness',v.cof_due]]
      .forEach(function(t){
        var n=expSoon(t[1]);
        if(n===null)return;
        out.push({who:v.reg,what:t[0],days:n,date:t[1],kind:'vehicle'});});
  });
  fdrv.filter(function(d){return d.active!==false;}).forEach(function(d){
    [['licence',d.lic_expiry],['PrDP',d.prdp?d.prdp_expiry:null]].forEach(function(t){
      var n=expSoon(t[1]);
      if(n===null)return;
      out.push({who:d.name,what:t[0],days:n,date:t[1],kind:'driver'});});
  });
  return out.sort(function(a,b){return a.days-b.days;});
}
/* what the WIP says has to move, that the fleet has not been told about */
function fleetUnbooked(){
  return orders.filter(wipIsLive).filter(function(o){
    if(!o.planned_date)return false;
    var n=dd(o.planned_date);
    if(n<-7||n>21)return false;
    return !ftrips.some(function(t){
      return sameRef(t.job_ref,o.ref)&&t.status!=='Cancelled';});
  }).sort(function(a,b){return String(a.planned_date||'')<String(b.planned_date||'')?-1:1;});
}
function dayLoad(dt){
  var T=tripsOn(dt);
  var avail=fveh.filter(vehAvailable);
  var used={};
  T.forEach(function(t){
    if(!t.vehicle_id)return;
    used[t.vehicle_id]=(used[t.vehicle_id]||0)+(t.slot==='Full day'?2:1);});
  var slots=avail.length*2;
  var taken=Object.keys(used).reduce(function(a,k){return a+Math.min(2,used[k]);},0);
  return {trips:T,avail:avail,used:used,slots:slots,taken:taken,
    free:Math.max(0,slots-taken),
    clash:Object.keys(used).filter(function(k){return used[k]>2;}).length,
    noVeh:T.filter(function(t){return !t.vehicle_id;}).length,
    mass:T.reduce(function(a,t){return a+(+t.mass_kg||0);},0)};
}
function plannerTabBind(){
  Array.prototype.forEach.call(document.querySelectorAll('.plTab'),function(b){
    b.addEventListener('click',function(){plTab=b.getAttribute('data-t');go('planner');});});
  if(plTab==='fab')fabBind();
}
function fabBind(){
  var g=function(id,fn,ev){var e=document.getElementById(id);if(e)e.addEventListener(ev||'click',fn);};
  Array.prototype.forEach.call(document.querySelectorAll('.fabNav'),function(b){
    b.addEventListener('click',function(){fabPage=b.getAttribute('data-p');go('planner');});});
  /* calendar */
  g('fabPrev',function(){fabFocus=fabView==='month'
    ?fdMonthStart(fdAdd(fdMonthStart(fabFoc()),-1)):fdAdd(fabFoc(),-7);go('planner');});
  g('fabNext',function(){fabFocus=fabView==='month'
    ?fdAdd(fdMonthEnd(fabFoc()),1):fdAdd(fabFoc(),7);go('planner');});
  g('fabToday',function(){fabFocus=null;go('planner');});
  g('fabDate',function(){var v=(document.getElementById('fabDate')||{}).value;if(v){fabFocus=v;go('planner');}},'change');
  g('fabWk',function(){fabView='week';go('planner');});
  g('fabMo',function(){fabView='month';go('planner');});
  g('fabTeamF',function(){fabTeamF=(document.getElementById('fabTeamF')||{}).value;go('planner');},'change');
  g('fabCardsBtn',function(){fabPage='cards';go('planner');});
  /* a Saturday cell books or unbooks that team */
  Array.prototype.forEach.call(document.querySelectorAll('.fabCell'),function(c){
    c.addEventListener('click',function(){
      var d=c.getAttribute('data-d'),t=+c.getAttribute('data-t');
      if(fdDow(d)!==6)return;
      var ex=fot.filter(function(o){return String(o.ot_date).slice(0,10)===d&&+o.team===t;})[0];
      var pr=ex?dbDel('fab_ot','id=eq.'+ex.id):dbPost('fab_ot',{ot_date:d,team:t,
        booked_by:(cUser&&cUser.name)||''});
      pr.then(function(){return loadFab();})
        .then(function(){go('planner');
          toast(fabTeamName(t)+(ex?' taken off ':' booked for ')+fd(d),'s');})
        .catch(function(e){toast(e.message,'e');});});});
  /* register */
  g('fabAddJob',function(){oFabJob(null);});
  g('fabETAAll',fabPushAllETA);
  g('fabJobEdit',function(){oFabJob(fabSel);});
  g('fabClose',function(){fabSel=null;go('planner');});
  g('fabAddRow',function(){oFabRowNew(fabSel);});
  g('fabImportRows',function(){oFabRowsImport(fabSel);});
  Array.prototype.forEach.call(document.querySelectorAll('.fabOpen'),function(b){
    b.addEventListener('click',function(){fabSel=b.getAttribute('data-id');go('planner');});});
  Array.prototype.forEach.call(document.querySelectorAll('.fabETA'),function(b){
    b.addEventListener('click',function(){fabPushETA(b.getAttribute('data-ref'));});});
  Array.prototype.forEach.call(document.querySelectorAll('.fabRowE'),function(b){
    b.addEventListener('click',function(){oFabRow(b.getAttribute('data-id'));});});
  g('fabQ',function(){fabQ=(document.getElementById('fabQ')||{}).value;go('planner');},'change');
  g('fabRowTeam',function(){fabRowTeam=(document.getElementById('fabRowTeam')||{}).value;go('planner');},'change');
  g('fabStageF',function(){fabStageF=(document.getElementById('fabStageF')||{}).value;go('planner');},'change');
  /* cards */
  g('fabCPrev',function(){fabFocus=fdAdd(fabFoc(),-1);go('planner');});
  g('fabCNext',function(){fabFocus=fdAdd(fabFoc(),1);go('planner');});
  g('fabCToday',function(){fabFocus=null;go('planner');});
  g('fabCDate',function(){var v=(document.getElementById('fabCDate')||{}).value;if(v){fabFocus=v;go('planner');}},'change');
  g('fabCPrint',fabPrintCards);
  Array.prototype.forEach.call(document.querySelectorAll('.fabCardE'),function(b){
    b.addEventListener('click',function(){oFabCard(+b.getAttribute('data-t'),b.getAttribute('data-d'));});});
  /* setup */
  Array.prototype.forEach.call(document.querySelectorAll('.fabTeamE'),function(b){
    b.addEventListener('click',function(){oFabTeam(b.getAttribute('data-id'));});});
  g('fabStdE',oFabStandards);
  g('fabImpFile',function(e){
    var f=e.target.files&&e.target.files[0];
    if(!f)return;
    var msg=document.getElementById('fabImpMsg');
    if(msg)msg.textContent='Reading '+f.name+'...';
    var rd=new FileReader();
    rd.onload=function(){
      try{
        var o=JSON.parse(rd.result);
        var parsed=fabImportParse(o);
        if(!parsed.jobs.length){if(msg)msg.textContent='That file holds no projects.';return;}
        if(msg)msg.textContent=f.name;
        fabImportShow(parsed);
      }catch(err){if(msg)msg.textContent='That is not a readable backup file.';}
    };
    rd.readAsText(f);
  },'change');
}
function oFabStandards(){
  openM('<div class="mtitle">Production standards</div>'
   +'<div class="f2"><div class="mfr"><label>Kilograms a team-day</label>'
   +'<input type="text" inputmode="decimal" id="fsD" value="'+fabKgDay()+'"></div>'
   +'<div class="mfr"><label>Kilograms on a booked Saturday</label>'
   +'<input type="text" inputmode="decimal" id="fsS" value="'+fabKgSat()+'"></div></div>'
   +'<div class="f2"><div class="mfr"><label>Weekly target per team (kg)</label>'
   +'<input type="text" inputmode="decimal" id="fsW" value="'+fabWeekTarget()+'"></div>'
   +'<div class="mfr"><label>With overtime (kg)</label>'
   +'<input type="text" inputmode="decimal" id="fsO" value="'+fabOTTarget()+'"></div></div>'
   +'<div style="font-size:11.5px;color:var(--muted);line-height:1.6">Changing the daily figure moves every '
   +'forecast date and every team’s kg/hr standard with it.</div>'
   +'<div class="mfoot"><button class="btn" id="fsCan">Cancel</button>'
   +'<button class="btn btn-p" id="fsGo">Save</button></div>');
  document.getElementById('fsCan').addEventListener('click',closeM);
  document.getElementById('fsGo').addEventListener('click',function(){
    var set=function(k,v){
      var has=psettings.some(function(x){return x.k===k;});
      return has?dbPatch('platform_settings','k=eq.'+k,{v:String(v)})
                :dbPost('platform_settings',{k:k,v:String(v)});};
    Promise.all([set('fab_kg_day',gvn('fsD')||630),set('fab_kg_sat',gvn('fsS')||945),
      set('fab_week_target',gvn('fsW')||3200),set('fab_ot_target',gvn('fsO')||4800)])
    .then(function(){return loadEU();})
    .then(function(){closeM();go('planner');toast('Saved','s');})
    .catch(function(e){toast(e.message,'e');});});
}
function oFabRowNew(jid){
  var j=null;fjobs.forEach(function(x){if(x.id===jid)j=x;});
  if(!j){toast('Open a project first','i');return;}
  openM('<div class="mtitle">Add a mark to '+esc(j.job_ref)+'</div>'
   +'<div class="f2"><div class="mfr"><label>Mark</label><input id="nrM" placeholder="e.g. C14"></div>'
   +'<div class="mfr"><label>Weight (kg)</label><input type="text" inputmode="decimal" id="nrK"></div></div>'
   +'<div class="mfr"><label>Description</label><input id="nrD"></div>'
   +'<div class="f2"><div class="mfr"><label>Quantity</label><input type="text" inputmode="decimal" id="nrQ" value="1"></div>'
   +'<div class="mfr"><label>Team</label><select id="nrT"><option value="">Unallocated</option>'
   +fteams.map(function(t){return '<option value="'+t.idx+'">'+esc(t.name)+'</option>';}).join('')
   +'</select></div></div>'
   +'<div class="mfoot"><button class="btn" id="nrCan">Cancel</button>'
   +'<button class="btn btn-p" id="nrGo">Add it</button></div>');
  document.getElementById('nrCan').addEventListener('click',closeM);
  document.getElementById('nrGo').addEventListener('click',function(){
    if(!gv('nrM').trim()){toast('A mark needs a name','e');return;}
    dbPost('fab_rows',{fab_job_id:j.id,job_ref:j.job_ref,mark:gv('nrM').trim(),
      descr:gv('nrD'),qty:gvn('nrQ')||1,kg:gvn('nrK'),
      team:gv('nrT')===''?null:gvn('nrT'),seq:fabRowsOf(j.id).length,
      updated_by:(cUser&&cUser.name)||''})
    .then(function(){return loadFab();})
    .then(function(){closeM();go('planner');toast('Added','s');})
    .catch(function(e){toast(e.message,'e');});});
}
function oFabRowsImport(jid){
  var j=null;fjobs.forEach(function(x){if(x.id===jid)j=x;});
  if(!j){toast('Open a project first','i');return;}
  openM('<div class="mtitle">Import the assembly list for '+esc(j.job_ref)+'</div>'
   +'<div style="background:#f4f6f9;border-radius:8px;padding:11px 13px;margin-bottom:12px;font-size:12px;line-height:1.7">'
   +'Paste the list, one assembly a line, as <b>Mark, Description, Quantity, Kg</b>. '
   +'Copying straight out of Excel works — tabs are read the same as commas.</div>'
   +'<div class="mfr"><textarea id="riTxt" rows="9" style="font-family:ui-monospace,monospace;font-size:11.5px" '
   +'placeholder="C14&#9;Column 203x203&#9;4&#9;1240"></textarea></div>'
   +'<div id="riPrev"></div>'
   +'<div class="mfoot"><button class="btn" id="riCan">Cancel</button>'
   +'<button class="btn btn-p" id="riGo">Import</button></div>');
  document.getElementById('riCan').addEventListener('click',closeM);
  var parse=function(){
    return gv('riTxt').split(/\r?\n/).map(function(l){return l.trim();}).filter(Boolean)
      .map(function(l){
        var c=l.split(/\t|,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(function(x){
          return String(x).trim().replace(/^"|"$/g,'');});
        return {mark:c[0]||'',descr:c[1]||'',qty:+String(c[2]||'1').replace(/[^\d.]/g,'')||1,
                kg:+String(c[3]||'0').replace(/[^\d.\-]/g,'')||0};})
      .filter(function(r){return r.mark;});
  };
  document.getElementById('riTxt').addEventListener('input',function(){
    var R=parse(),k=R.reduce(function(a,r){return a+r.kg;},0);
    document.getElementById('riPrev').innerHTML=R.length
      ?'<div style="font-size:11.5px;color:var(--muted);margin-bottom:10px">'
       +'<b>'+R.length+' marks</b> · '+ton(k)+' t'
       +(R.some(function(r){return !r.kg;})?' · <span style="color:#C05621">'
          +R.filter(function(r){return !r.kg;}).length+' with no weight</span>':'')+'</div>':'';
  });
  document.getElementById('riGo').addEventListener('click',function(){
    var R=parse();
    if(!R.length){toast('Nothing to import','e');return;}
    var n=fabRowsOf(j.id).length;
    dbPost('fab_rows',R.map(function(r,i){
      return Object.assign({},r,{fab_job_id:j.id,job_ref:j.job_ref,seq:n+i,
        updated_by:(cUser&&cUser.name)||''});}))
    .then(function(){logAudit('assembly list imported','fabrication',j.job_ref,R.length+' marks');
      return loadFab();})
    .then(function(){closeM();go('planner');toast(R.length+' marks imported','s');})
    .catch(function(e){toast(e.message,'e');});});
}
function fabPrintCards(){
  var el=document.getElementById('fabCardBody');
  if(!el){toast('Open the job cards first','i');return;}
  var w=window.open('','_blank');
  if(!w){toast('Allow pop-ups to print the cards','e');return;}
  w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Job cards '+fd(fabFoc())+'</title>'
   +'<style>body{font-family:Segoe UI,Arial,sans-serif;color:#58595B;margin:18px;font-size:12px}'
   +'table{width:100%;border-collapse:collapse;font-size:11px}th{text-align:left;color:#2E74B5;font-size:10px}'
   +'td{padding:3px 0;border-bottom:1px solid #eef1f5}button{display:none!important}'
   +'@page{size:A4;margin:12mm}</style></head><body>'
   +'<div style="border-bottom:3px solid #1F4D78;padding-bottom:7px;margin-bottom:12px">'
   +'<b style="color:#1F4D78;font-size:16px">MMSS — Fabrication job cards</b><br>'
   +'<span style="font-size:11px">'+fd(fabFoc())+'</span></div>'
   +el.innerHTML
   +'<div style="margin-top:16px;font-size:9.5px;color:#8A94A0">'
   +'Mine Minerals Supplies &amp; Services · Built for the Mine</div></body></html>');
  w.document.close();
  setTimeout(function(){try{w.print();}catch(e){}},400);
}
function rFleet(){
  var dt=flToday(), L=dayLoad(dt), AL=fleetAlerts(), UB=fleetUnbooked();
  var inSvc=fveh.filter(vehAvailable).length;
  var offRoad=fveh.filter(function(v){return v.active!==false&&v.status!=='In service';}).length;
  var openTrips=ftrips.filter(function(t){
    return t.status!=='Done'&&t.status!=='Cancelled';}).length;
  var lateTrips=ftrips.filter(function(t){
    return t.status!=='Done'&&t.status!=='Cancelled'&&t.trip_date&&dd(t.trip_date)<0;}).length;

  var h='<div class="kpis">'
   +'<div class="kpi cn"><div class="kpi-l">Vehicles in service</div><div class="kpi-v">'+inSvc+'</div>'
     +'<div class="kpi-s">'+(offRoad?offRoad+' in workshop or off road':'none off road')+'</div></div>'
   +'<div class="kpi cb"><div class="kpi-l">Moves outstanding</div><div class="kpi-v">'+openTrips+'</div>'
     +'<div class="kpi-s">'+(lateTrips?lateTrips+' past their date':'none overdue')+'</div></div>'
   +'<div class="kpi '+(L.free>0?'cgo':'cr')+'"><div class="kpi-l">Spare slots '+fd(dt)+'</div>'
     +'<div class="kpi-v">'+L.free+'</div><div class="kpi-s">of '+L.slots+' half days</div></div>'
   +'<div class="kpi '+(UB.length?'cw':'cgo')+'"><div class="kpi-l">WIP not booked in</div>'
     +'<div class="kpi-v">'+UB.length+'</div><div class="kpi-s">jobs due inside three weeks</div></div>'
   +'</div>';

  /* ---- the day planner ---- */
  h+='<div class="card"><div class="card-hd"><h3>Day planner</h3>'
   +'<div class="card-hd-r">'
   +'<button class="btn btn-sm" id="flPrev">&larr;</button>'
   +'<input type="date" id="flDate" value="'+dt+'" style="font-family:inherit;font-size:12px;padding:4px 8px;'
     +'border:1px solid var(--border);border-radius:6px">'
   +'<button class="btn btn-sm" id="flNext">&rarr;</button>'
   +'<button class="btn btn-sm" id="flToday">Today</button>'
   +'<button class="btn btn-p btn-sm" id="flAddTrip">+ Book a move</button></div></div>'
   +'<div style="padding:13px 15px 4px;display:flex;gap:9px;flex-wrap:wrap">'
   +[['Moves booked',L.trips.length,'#2E74B5'],
     ['Vehicles committed',Object.keys(L.used).length+' of '+L.avail.length,'#1F4D78'],
     ['No vehicle yet',L.noVeh,L.noVeh?'#C8891A':'#2F7A4F'],
     ['Double booked',L.clash,L.clash?'#C0392B':'#2F7A4F'],
     ['Mass on the road',L.mass?Math.round(L.mass).toLocaleString('en-ZA')+' kg':'—','#58595B']]
     .map(function(t){return '<div style="flex:1 1 124px;background:#F7F9FC;border:1px solid #EDF1F5;'
       +'border-radius:8px;padding:9px 12px"><div style="font-size:9.5px;font-weight:700;color:#6B7682;'
       +'text-transform:uppercase;letter-spacing:.06em">'+t[0]+'</div>'
       +'<div class="dnum" style="font-size:18px;font-weight:700;color:'+t[2]+'">'+t[1]+'</div></div>';}).join('')
   +'</div>';

  /* every available vehicle, and what it is doing that day */
  h+='<div style="padding:12px 15px 15px">';
  if(!L.avail.length){
    h+='<div class="empty">No vehicles in service. Add them to the register below.</div>';
  }else{
    h+=L.avail.map(function(v){
      var mine=L.trips.filter(function(t){return t.vehicle_id===v.id;});
      var load=mine.reduce(function(a,t){return a+(+t.mass_kg||0);},0);
      var over=(+v.payload_kg>0&&load>+v.payload_kg);
      return '<div style="border:1px solid '+(over?'#F5C6C6':'var(--border)')+';border-radius:9px;'
       +'margin-bottom:9px;overflow:hidden">'
       +'<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:'
         +(over?'#FDF3F3':'#FAFBFC')+';padding:8px 12px;border-bottom:1px solid var(--border)">'
       +'<span class="mono" style="font-weight:700;font-size:12px;color:var(--navy)">'+esc(v.reg||'')+'</span>'
       +'<span style="font-size:11px;color:var(--muted)">'+esc(v.descr||v.vtype||'')+'</span>'
       +(+v.payload_kg>0?'<span style="font-size:10.5px;color:'+(over?'#C0392B':'#6B7682')+'">'
          +Math.round(load).toLocaleString('en-ZA')+' / '+Math.round(+v.payload_kg).toLocaleString('en-ZA')+' kg'
          +(over?'  OVERLOADED':'')+'</span>':'')
       +'<span style="flex:1"></span>'
       +'<span style="font-size:10.5px;color:var(--muted)">'+esc(drvLabel(v.driver_id))+'</span>'
       +'</div>'
       +(mine.length
         ?'<div style="padding:4px 0">'+mine.map(function(t){return flTripLine(t);}).join('')+'</div>'
         :'<div style="padding:10px 12px;font-size:11px;color:#8A94A0">Nothing booked — free all day</div>')
       +'</div>';}).join('');
    var loose=L.trips.filter(function(t){return !t.vehicle_id;});
    if(loose.length){
      h+='<div style="border:1px dashed #FDBA74;border-radius:9px;overflow:hidden;background:#FFFBF5">'
       +'<div style="padding:8px 12px;font-size:11.5px;font-weight:700;color:#7B341E;'
         +'border-bottom:1px solid #FDBA74">'+loose.length+' move'+(loose.length===1?'':'s')
       +' with no vehicle allocated</div>'
       +'<div style="padding:4px 0">'+loose.map(function(t){return flTripLine(t);}).join('')+'</div></div>';
    }
  }
  h+='</div></div>';

  /* ---- what the WIP needs moved that nobody has booked ---- */
  if(UB.length){
    h+='<div class="card"><div class="card-hd"><h3>Due from the WIP, not booked in '
     +'<span style="font-weight:400;color:var(--muted);font-size:11px">'+UB.length+' job'
     +(UB.length===1?'':'s')+'</span></h3></div>'
     +'<div class="tw"><table><thead><tr><th>Job #</th><th>Client</th><th>Description</th><th>BU</th>'
     +'<th>Planned</th><th>Client due</th><th>Actions</th></tr></thead><tbody>'
     +UB.slice(0,40).map(function(o){
        var n=dd(o.planned_date);
        return '<tr><td class="mono">'+esc(o.ref||'')+'</td>'
         +'<td style="max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'
           +esc(o.client||'')+'">'+esc(o.client||'')+'</td>'
         +'<td style="max-width:230px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'
           +esc(o.type||o.descr||'')+'">'+esc(o.type||o.descr||'')+'</td>'
         +'<td><span class="badge b-bu">'+esc(o.bu||'')+'</span></td>'
         +'<td class="mono" style="font-size:11px'+(n<0?';color:#C0392B;font-weight:700':'')+'">'
           +fd(o.planned_date)+(n<0?' ('+Math.abs(n)+'d late)':n<=3?' ('+n+'d)':'')+'</td>'
         +'<td class="mono" style="font-size:11px">'+(o.due?fd(o.due):'—')+'</td>'
         +'<td><button class="btn btn-p btn-sm flBook" data-ref="'+esc(o.ref||'')+'">Book a move</button></td>'
         +'</tr>';}).join('')
     +'</tbody></table></div>'
     +'<div style="padding:11px 15px 14px;font-size:11px;color:var(--muted);line-height:1.65">'
     +'Every live job with a planned delivery date inside the next three weeks that has no collection or '
     +'delivery against it. Booking one here links it to the MM number, so the WIP and the fleet agree.</div>'
     +'</div>';
  }

  /* ---- licences and services falling due ---- */
  if(AL.length){
    h+='<div class="card"><div class="card-hd"><h3>Coming due</h3></div>'
     +'<div style="padding:12px 15px 15px;display:flex;flex-wrap:wrap;gap:8px">'
     +AL.slice(0,24).map(function(a){
        var c=a.days<0?['#FDE8E8','#F5C6C6','#C0392B']:a.days<=7?['#FFF7ED','#FDBA74','#7B341E']
              :['#F7F9FC','#EDF1F5','#58595B'];
        return '<div style="flex:0 1 auto;background:'+c[0]+';border:1px solid '+c[1]+';color:'+c[2]
         +';border-radius:7px;padding:7px 11px;font-size:11px;line-height:1.5">'
         +'<b>'+esc(a.who)+'</b> · '+esc(a.what)+'<br>'
         +(a.days<0?Math.abs(a.days)+' days overdue':a.days===0?'today':'in '+a.days+' days')
         +' · '+fd(String(a.date).slice(0,10))+'</div>';}).join('')
     +'</div></div>';
  }

  /* ---- all moves ---- */
  h+='<div class="card"><div class="card-hd"><h3>Collections and deliveries '
   +'<span id="flTCnt" style="font-weight:400;color:var(--muted);font-size:11px"></span></h3>'
   +'<div class="card-hd-r"><button class="btn btn-sm" id="flTXl">Excel</button></div></div>'
   +'<div class="toolbar"><input id="flQ" placeholder="Search job, client, driver, registration or place...">'
   +'<select id="flKind"><option value="">All kinds</option>'
     +FL_KIND.map(function(k){return '<option>'+k+'</option>';}).join('')+'</select>'
   +'<select id="flStat"><option value="">Outstanding</option><option value="__all">Everything</option>'
     +FL_TSTAT.map(function(k){return '<option>'+k+'</option>';}).join('')+'</select>'
   +'<select id="flVeh"><option value="">All vehicles</option>'
     +fveh.map(function(v){return '<option value="'+esc(v.id)+'">'+esc(v.reg)+'</option>';}).join('')+'</select>'
   +'</div>'
   +'<div class="tw"><table><thead><tr><th>Date</th><th>Slot</th><th>Kind</th><th>Job #</th><th>Client</th>'
   +'<th>From</th><th>To</th><th>Vehicle</th><th>Driver</th><th>Mass</th><th>Status</th><th>Actions</th>'
   +'</tr></thead><tbody id="fltb"><tr><td colspan="12" class="empty">Loading...</td></tr></tbody></table></div>'
   +'</div>';

  /* ---- vehicle register ---- */
  h+='<div class="card"><div class="card-hd"><h3>Vehicle register</h3>'
   +'<div class="card-hd-r"><button class="btn btn-p btn-sm" id="flAddVeh">+ Add vehicle</button>'
   +'<button class="btn btn-sm" id="flVXl">Excel</button></div></div>'
   +'<div class="tw"><table><thead><tr><th>Registration</th><th>Description</th><th>Type</th>'
   +'<th>Payload</th><th>Deck</th><th>Business unit</th><th>Usual driver</th><th>Status</th>'
   +'<th>Licence</th><th>Service</th><th>CoF</th><th>Actions</th></tr></thead>'
   +'<tbody id="fvtb"><tr><td colspan="12" class="empty">Loading...</td></tr></tbody></table></div></div>';

  /* ---- driver register ---- */
  h+='<div class="card"><div class="card-hd"><h3>Driver register</h3>'
   +'<div class="card-hd-r"><button class="btn btn-p btn-sm" id="flAddDrv">+ Add driver</button></div></div>'
   +'<div class="tw"><table><thead><tr><th>Name</th><th>Phone</th><th>Licence code</th><th>Licence expiry</th>'
   +'<th>PrDP</th><th>PrDP expiry</th><th>Business unit</th><th>Actions</th></tr></thead>'
   +'<tbody id="fdtb"><tr><td colspan="8" class="empty">Loading...</td></tr></tbody></table></div></div>';

  return h;
}
/* one booked move, as it appears under its vehicle in the planner */
function flTripLine(t){
  var o=null;orders.forEach(function(x){if(sameRef(x.ref,t.job_ref))o=x;});
  var col={Planned:'#2E74B5',Loaded:'#C8891A','On route':'#29ABE2',Done:'#2F7A4F',Cancelled:'#8A94A0'}[t.status]||'#58595B';
  return '<div class="flTrip" data-id="'+esc(t.id)+'" style="display:flex;align-items:center;gap:10px;'
   +'flex-wrap:wrap;padding:7px 12px;border-bottom:1px solid #F2F5F8;cursor:pointer;font-size:11.5px">'
   +'<span style="width:3px;align-self:stretch;background:'+col+';border-radius:2px"></span>'
   +'<span style="font-weight:700;color:'+col+';font-size:10px;text-transform:uppercase;letter-spacing:.05em;'
     +'min-width:62px">'+esc(t.slot||'')+'</span>'
   +'<span class="badge" style="background:#EAF1F8;color:#2E5C8A;border:1px solid #D4E3F2">'+esc(t.kind||'')+'</span>'
   +'<span class="mono" style="font-weight:600">'+esc(t.job_ref||'no job')+'</span>'
   +'<span style="color:var(--muted);max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'
     +esc(t.descr||(o?(o.client||''):''))+'</span>'
   +'<span style="flex:1"></span>'
   +(t.from_loc||t.to_loc?'<span style="color:var(--muted);font-size:10.5px">'
      +esc(t.from_loc||'?')+' → '+esc(t.to_loc||'?')+'</span>':'')
   +(+t.mass_kg>0?'<span class="mono" style="font-size:10.5px;color:var(--muted)">'
      +Math.round(+t.mass_kg).toLocaleString('en-ZA')+' kg</span>':'')
   +'<span class="badge" style="background:'+col+'18;color:'+col+'">'+esc(t.status||'')+'</span>'
   +'</div>';
}
function fFleetTrips(){
  var tb=document.getElementById('fltb');if(!tb)return;
  var q=((document.getElementById('flQ')||{}).value||'').toLowerCase();
  var k=gv('flKind'),st=gv('flStat'),vh=gv('flVeh');
  var f=ftrips.filter(function(t){
    if(k&&t.kind!==k)return false;
    if(vh&&t.vehicle_id!==vh)return false;
    if(st===''){if(t.status==='Done'||t.status==='Cancelled')return false;}
    else if(st!=='__all'&&t.status!==st)return false;
    if(q){
      var o=null;orders.forEach(function(x){if(sameRef(x.ref,t.job_ref))o=x;});
      var hay=[t.job_ref,t.descr,t.from_loc,t.to_loc,vehLabel(t.vehicle_id),drvLabel(t.driver_id),
               o?o.client:''].join(' ').toLowerCase();
      if(hay.indexOf(q)<0)return false;}
    return true;
  }).sort(function(a,b){return String(b.trip_date||'')<String(a.trip_date||'')?1:-1;});
  var c=document.getElementById('flTCnt');
  if(c)c.textContent='— '+f.length+' shown';
  if(!f.length){tb.innerHTML='<tr><td colspan="12" class="empty">No moves match</td></tr>';return;}
  tb.innerHTML=f.slice(0,300).map(function(t){
    var o=null;orders.forEach(function(x){if(sameRef(x.ref,t.job_ref))o=x;});
    var late=t.status!=='Done'&&t.status!=='Cancelled'&&t.trip_date&&dd(t.trip_date)<0;
    var col={Planned:'#2E74B5',Loaded:'#C8891A','On route':'#29ABE2',Done:'#2F7A4F',Cancelled:'#8A94A0'}[t.status]||'#58595B';
    return '<tr'+(t.status==='Cancelled'?' style="opacity:.5"':'')+'>'
     +'<td class="mono" style="font-size:11px'+(late?';color:#C0392B;font-weight:700':'')+'">'
       +fd(t.trip_date)+(late?' late':'')+'</td>'
     +'<td style="font-size:11px">'+esc(t.slot||'')+'</td>'
     +'<td><span class="badge" style="background:#EAF1F8;color:#2E5C8A;border:1px solid #D4E3F2">'
       +esc(t.kind||'')+'</span></td>'
     +'<td class="mono">'+esc(t.job_ref||'—')+'</td>'
     +'<td style="max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'
       +esc(o?(o.client||''):'')+'">'+esc(o?(o.client||''):'')+'</td>'
     +'<td style="font-size:11px">'+esc(t.from_loc||'—')+'</td>'
     +'<td style="font-size:11px">'+esc(t.to_loc||'—')+'</td>'
     +'<td style="font-size:11px">'+esc(vehLabel(t.vehicle_id))+'</td>'
     +'<td style="font-size:11px">'+esc(drvLabel(t.driver_id))+'</td>'
     +'<td class="mono" style="font-size:11px">'+(+t.mass_kg>0?Math.round(+t.mass_kg).toLocaleString('en-ZA'):'—')+'</td>'
     +'<td><span class="badge" style="background:'+col+'18;color:'+col+'">'+esc(t.status||'')+'</span></td>'
     +'<td style="white-space:nowrap">'
       +'<button class="btn-g flTE" data-id="'+esc(t.id)+'" title="Edit">&#9998;</button>'
       +(t.status!=='Done'&&t.status!=='Cancelled'
          ?' <button class="btn-g flTD" data-id="'+esc(t.id)+'" title="Mark done" style="color:#276749;font-weight:700">&#10003;</button>':'')
     +'</td></tr>';}).join('');
  Array.prototype.forEach.call(document.querySelectorAll('.flTE'),function(b){
    b.addEventListener('click',function(){oTrip(b.getAttribute('data-id'));});});
  Array.prototype.forEach.call(document.querySelectorAll('.flTD'),function(b){
    b.addEventListener('click',function(){
      dbPatch('fleet_trips','id=eq.'+b.getAttribute('data-id'),
        {status:'Done',done_at:new Date().toISOString(),
         updated_by:(cUser&&cUser.name)||'',updated_at:new Date().toISOString()})
      .then(function(){logAudit('move completed','fleet',b.getAttribute('data-id'),'');
        return loadFleet();})
      .then(function(){go('fleet');toast('Marked done','s');})
      .catch(function(e){toast(e.message,'e');});});});
}
function fFleetVeh(){
  var tb=document.getElementById('fvtb');if(!tb)return;
  var f=fveh.filter(function(v){return v.active!==false;});
  if(!f.length){tb.innerHTML='<tr><td colspan="12" class="empty">No vehicles yet — add the first one</td></tr>';return;}
  var dcell=function(d){
    if(!d)return '<span style="color:#CBD5E0">—</span>';
    var n=dd(String(d).slice(0,10));
    var c=n<0?'#C0392B':n<=30?'#C8891A':'var(--muted)';
    return '<span class="mono" style="font-size:11px;color:'+c+(n<=30?';font-weight:700':'')+'">'
      +fd(String(d).slice(0,10))+'</span>';};
  tb.innerHTML=f.map(function(v){
    var sc={'In service':'#2F7A4F','In workshop':'#C8891A','Off road':'#C0392B','Sold':'#8A94A0'}[v.status]||'#58595B';
    return '<tr><td class="mono" style="font-weight:700">'+esc(v.reg||'')+'</td>'
     +'<td style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'
       +esc(v.descr||'')+'">'+esc(v.descr||'')+'</td>'
     +'<td style="font-size:11px">'+esc(v.vtype||'')+'</td>'
     +'<td class="mono" style="font-size:11px">'+(+v.payload_kg>0?Math.round(+v.payload_kg).toLocaleString('en-ZA')+' kg':'—')+'</td>'
     +'<td class="mono" style="font-size:11px">'+(+v.deck_m>0?(+v.deck_m)+' m':'—')+'</td>'
     +'<td>'+(v.bu?'<span class="badge b-bu">'+esc(v.bu)+'</span>':'—')+'</td>'
     +'<td style="font-size:11px">'+esc(drvLabel(v.driver_id))+'</td>'
     +'<td><span class="badge" style="background:'+sc+'18;color:'+sc+'">'+esc(v.status||'')+'</span></td>'
     +'<td>'+dcell(v.licence_due)+'</td><td>'+dcell(v.service_due)+'</td><td>'+dcell(v.cof_due)+'</td>'
     +'<td><button class="btn-g flVE" data-id="'+esc(v.id)+'" title="Edit">&#9998;</button></td></tr>';}).join('');
  Array.prototype.forEach.call(document.querySelectorAll('.flVE'),function(b){
    b.addEventListener('click',function(){oVehicle(b.getAttribute('data-id'));});});
}
function fFleetDrv(){
  var tb=document.getElementById('fdtb');if(!tb)return;
  var f=fdrv.filter(function(d){return d.active!==false;});
  if(!f.length){tb.innerHTML='<tr><td colspan="8" class="empty">No drivers yet</td></tr>';return;}
  var dcell=function(d){
    if(!d)return '<span style="color:#CBD5E0">—</span>';
    var n=dd(String(d).slice(0,10));
    var c=n<0?'#C0392B':n<=30?'#C8891A':'var(--muted)';
    return '<span class="mono" style="font-size:11px;color:'+c+(n<=30?';font-weight:700':'')+'">'
      +fd(String(d).slice(0,10))+'</span>';};
  tb.innerHTML=f.map(function(d){
    return '<tr><td style="font-weight:600">'+esc(d.name||'')+'</td>'
     +'<td class="mono" style="font-size:11px">'+esc(d.phone||'—')+'</td>'
     +'<td class="mono">'+esc(d.lic_code||'—')+'</td>'
     +'<td>'+dcell(d.lic_expiry)+'</td>'
     +'<td>'+(d.prdp?'<span class="badge b-done">Yes</span>':'<span style="color:#CBD5E0">—</span>')+'</td>'
     +'<td>'+(d.prdp?dcell(d.prdp_expiry):'<span style="color:#CBD5E0">—</span>')+'</td>'
     +'<td>'+(d.bu?'<span class="badge b-bu">'+esc(d.bu)+'</span>':'—')+'</td>'
     +'<td><button class="btn-g flDE" data-id="'+esc(d.id)+'" title="Edit">&#9998;</button></td></tr>';}).join('');
  Array.prototype.forEach.call(document.querySelectorAll('.flDE'),function(b){
    b.addEventListener('click',function(){oDriver(b.getAttribute('data-id'));});});
}
function fleetBind(){
  var g=function(id,fn,ev){var e=document.getElementById(id);if(e)e.addEventListener(ev||'click',fn);};
  g('flPrev',function(){flDay=wdShift(flToday(),-1);go('fleet');});
  g('flNext',function(){flDay=wdShift(flToday(),1);go('fleet');});
  g('flToday',function(){flDay=null;go('fleet');});
  g('flDate',function(){var v=(document.getElementById('flDate')||{}).value;if(v){flDay=v;go('fleet');}},'change');
  g('flAddTrip',function(){oTrip(null);});
  g('flAddVeh',function(){oVehicle(null);});
  g('flAddDrv',function(){oDriver(null);});
  ['flQ'].forEach(function(id){var e=document.getElementById(id);if(e)e.addEventListener('input',fFleetTrips);});
  ['flKind','flStat','flVeh'].forEach(function(id){
    var e=document.getElementById(id);if(e)e.addEventListener('change',fFleetTrips);});
  Array.prototype.forEach.call(document.querySelectorAll('.flBook'),function(b){
    b.addEventListener('click',function(){oTrip(null,b.getAttribute('data-ref'));});});
  Array.prototype.forEach.call(document.querySelectorAll('.flTrip'),function(b){
    b.addEventListener('click',function(){oTrip(b.getAttribute('data-id'));});});
  g('flTXl',function(){
    xlx(ftrips.map(function(t){
      var o=null;orders.forEach(function(x){if(sameRef(x.ref,t.job_ref))o=x;});
      return {a:String(t.trip_date||'').slice(0,10),b:t.slot||'',c:t.kind||'',d:t.job_ref||'',
        e:o?(o.client||''):'',f:t.from_loc||'',g:t.to_loc||'',h:vehLabel(t.vehicle_id),
        i:drvLabel(t.driver_id),j:+t.mass_kg||0,k:t.status||'',l:t.notes||''};}),
    [{k:'a',l:'Date',w:12},{k:'b',l:'Slot',w:11},{k:'c',l:'Kind',w:12},{k:'d',l:'Job #',w:11},
     {k:'e',l:'Client',w:24},{k:'f',l:'From',w:20},{k:'g',l:'To',w:20},{k:'h',l:'Vehicle',w:24},
     {k:'i',l:'Driver',w:18},{k:'j',l:'Mass (kg)',w:11},{k:'k',l:'Status',w:11},{k:'l',l:'Notes',w:34}],
    'MM_Fleet_Moves.xlsx','Fleet');});
  g('flVXl',function(){
    xlx(fveh.map(function(v){return {a:v.reg||'',b:v.descr||'',c:v.vtype||'',d:+v.payload_kg||0,
      e:+v.deck_m||0,f:v.bu||'',g:drvLabel(v.driver_id),h:v.status||'',
      i:String(v.licence_due||'').slice(0,10),j:String(v.service_due||'').slice(0,10),
      k:String(v.cof_due||'').slice(0,10),l:v.notes||''};}),
    [{k:'a',l:'Registration',w:14},{k:'b',l:'Description',w:28},{k:'c',l:'Type',w:15},
     {k:'d',l:'Payload (kg)',w:12},{k:'e',l:'Deck (m)',w:10},{k:'f',l:'Business unit',w:18},
     {k:'g',l:'Driver',w:18},{k:'h',l:'Status',w:13},{k:'i',l:'Licence due',w:13},
     {k:'j',l:'Service due',w:13},{k:'k',l:'CoF due',w:13},{k:'l',l:'Notes',w:30}],
    'MM_Fleet_Vehicles.xlsx','Vehicles');});
  fFleetTrips();fFleetVeh();fFleetDrv();
}
function wdShift(dt,n){
  var d=new Date(dt+'T00:00:00');
  d.setDate(d.getDate()+n);
  return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
}
function flSel(id,list,cur,blank){
  return '<select id="'+id+'">'+(blank?'<option value="">'+blank+'</option>':'')
   +list.map(function(x){
      var v=(typeof x==='object')?x.v:x, l=(typeof x==='object')?x.l:x;
      return '<option value="'+esc(v)+'"'+(String(cur||'')===String(v)?' selected':'')+'>'+esc(l)+'</option>';
    }).join('')+'</select>';
}
function oTrip(id,presetRef){
  var t=null;ftrips.forEach(function(x){if(x.id===id)t=x;});
  t=t||{trip_date:flToday(),slot:'Morning',kind:'Delivery',status:'Planned',job_ref:presetRef||''};
  var live=orders.filter(wipIsLive).sort(function(a,b){return (a.ref||'')<(b.ref||'')?-1:1;});
  var o=null;orders.forEach(function(x){if(sameRef(x.ref,t.job_ref))o=x;});
  openM('<div class="mtitle">'+(id?'Edit the move':'Book a collection or delivery')+'</div>'
   +(o?'<div style="background:#f4f6f9;border-radius:8px;padding:11px 13px;margin-bottom:12px;'
      +'font-size:12px;line-height:1.7"><b>'+esc(o.ref)+'</b> · '+esc(o.client||'')+'<br>'
      +'<span style="color:var(--muted)">'+esc(o.type||o.descr||'')+'</span><br>'
      +'Planned '+(o.planned_date?fd(o.planned_date):'not set')
      +' · client due '+(o.due?fd(o.due):'not set')+'</div>':'')
   +'<div class="f2"><div class="mfr"><label>Job number</label>'
   +'<select id="tJob"><option value="">Not tied to a job</option>'
     +live.map(function(x){return '<option value="'+esc(x.ref)+'"'
       +(sameRef(x.ref,t.job_ref)?' selected':'')+'>'+esc(x.ref)+' · '+esc(x.client||'')+'</option>';}).join('')
   +'</select></div>'
   +'<div class="mfr"><label>What kind of move</label>'+flSel('tKind',FL_KIND,t.kind)+'</div></div>'
   +'<div class="f2"><div class="mfr"><label>Date</label>'
   +'<input type="date" id="tDate" value="'+esc(String(t.trip_date||'').slice(0,10))+'"></div>'
   +'<div class="mfr"><label>Slot</label>'+flSel('tSlot',FL_SLOT,t.slot)+'</div></div>'
   +'<div class="f2"><div class="mfr"><label>Vehicle</label>'
   +flSel('tVeh',fveh.filter(vehAvailable).map(function(v){
      return {v:v.id,l:v.reg+(v.descr?' · '+v.descr:'')
        +(+v.payload_kg>0?'  ('+Math.round(+v.payload_kg).toLocaleString('en-ZA')+' kg)':'')};}),
      t.vehicle_id,'Not allocated yet')+'</div>'
   +'<div class="mfr"><label>Driver</label>'
   +flSel('tDrv',fdrv.filter(function(d){return d.active!==false;}).map(function(d){
      return {v:d.id,l:d.name+(d.lic_code?' · '+d.lic_code:'')};}),t.driver_id,'No driver yet')+'</div></div>'
   +'<div class="f2"><div class="mfr"><label>From</label>'
   +'<input id="tFrom" value="'+esc(t.from_loc||'')+'" placeholder="e.g. Rustenburg workshop"></div>'
   +'<div class="mfr"><label>To</label>'
   +'<input id="tTo" value="'+esc(t.to_loc||'')+'" placeholder="e.g. Impala Shaft 14"></div></div>'
   +'<div class="mfr"><label>What is being moved</label>'
   +'<input id="tDesc" value="'+esc(t.descr||'')+'" placeholder="e.g. 6 handrail panels and fixings"></div>'
   +'<div class="f2"><div class="mfr"><label>Mass (kg)</label>'
   +'<input type="text" inputmode="decimal" id="tMass" value="'+(+t.mass_kg||'')+'"></div>'
   +'<div class="mfr"><label>Longest piece (m)</label>'
   +'<input type="text" inputmode="decimal" step="0.1" id="tLen" value="'+(+t.length_m||'')+'"></div></div>'
   +'<div class="f2"><div class="mfr"><label>Status</label>'+flSel('tStat',FL_TSTAT,t.status)+'</div>'
   +'<div class="mfr"><label>Waybill or POD reference</label>'
   +'<input id="tPod" value="'+esc(t.pod_ref||'')+'"></div></div>'
   +'<div class="mfr"><label>Notes</label><textarea id="tNotes">'+esc(t.notes||'')+'</textarea></div>'
   +'<div class="mfoot">'
   +(id?'<button class="btn btn-d" id="tDel">Delete</button>':'')
   +'<button class="btn" id="tCan">Cancel</button>'
   +'<button class="btn btn-p" id="tGo">'+(id?'Save':'Book it')+'</button></div>');
  document.getElementById('tCan').addEventListener('click',closeM);
  if(id)document.getElementById('tDel').addEventListener('click',function(){
    cfm('Delete this move','It is removed from the planner and the register. This cannot be undone.',
      function(){
        dbDel('fleet_trips','id=eq.'+id).then(function(){
          logAudit('move deleted','fleet',t.job_ref||'','');
          return loadFleet();})
        .then(function(){closeM();go('fleet');toast('Deleted','s');})
        .catch(function(e){toast(e.message,'e');});});});
  document.getElementById('tGo').addEventListener('click',function(){
    var dtv=gv('tDate');
    if(!dtv){toast('A move needs a date','e');return;}
    var veh=gv('tVeh'), mass=gvn('tMass');
    var v=vehById(veh);
    var go2=function(){
      var body={job_ref:gv('tJob'),kind:gv('tKind'),trip_date:dtv,slot:gv('tSlot'),
        vehicle_id:veh||null,driver_id:gv('tDrv')||null,
        from_loc:gv('tFrom'),to_loc:gv('tTo'),descr:gv('tDesc'),
        mass_kg:mass,length_m:gvn('tLen'),status:gv('tStat'),
        pod_ref:gv('tPod'),notes:gv('tNotes'),
        bu:(function(){var oo=null;orders.forEach(function(x){
          if(sameRef(x.ref,gv('tJob')))oo=x;});return oo?(oo.bu||''):'';})(),
        updated_by:(cUser&&cUser.name)||'',updated_at:new Date().toISOString()};
      if(body.status==='Done'&&!t.done_at)body.done_at=new Date().toISOString();
      var pr=id?dbPatch('fleet_trips','id=eq.'+id,body)
               :dbPost('fleet_trips',Object.assign({created_by:(cUser&&cUser.name)||''},body));
      pr.then(function(){
        logAudit(id?'move updated':'move booked','fleet',body.job_ref||'',
          body.kind+' · '+fd(dtv)+' · '+vehLabel(veh));
        return loadFleet();})
      .then(function(){closeM();go('fleet');toast(id?'Saved':'Booked','s');})
      .catch(function(e){toast(e.message,'e');});
    };
    /* an overload is worth stopping for, but it is the planner's call */
    if(v&&+v.payload_kg>0){
      var other=tripsOn(dtv).filter(function(x){return x.vehicle_id===veh&&x.id!==id;})
        .reduce(function(a,x){return a+(+x.mass_kg||0);},0);
      if(other+mass>+v.payload_kg){
        cfm('That puts '+v.reg+' over its payload',
          'It is rated for '+Math.round(+v.payload_kg).toLocaleString('en-ZA')+' kg and this day comes to '
          +Math.round(other+mass).toLocaleString('en-ZA')+' kg. Book it anyway?',go2);
        return;}
    }
    go2();
  });
}
function oVehicle(id){
  var v=null;fveh.forEach(function(x){if(x.id===id)v=x;});
  v=v||{status:'In service',vtype:'LDV'};
  var D=function(x){return esc(String(x||'').slice(0,10));};
  openM('<div class="mtitle">'+(id?'Edit vehicle':'Add a vehicle')+'</div>'
   +'<div class="f2"><div class="mfr"><label>Registration</label>'
   +'<input id="vReg" value="'+esc(v.reg||'')+'" placeholder="e.g. JX 12 CD NW"></div>'
   +'<div class="mfr"><label>Type</label>'+flSel('vType',FL_TYPES,v.vtype)+'</div></div>'
   +'<div class="mfr"><label>Description</label>'
   +'<input id="vDesc" value="'+esc(v.descr||'')+'" placeholder="e.g. Isuzu FTR 850 flatbed with tail lift"></div>'
   +'<div class="f2"><div class="mfr"><label>Payload (kg)</label>'
   +'<input type="text" inputmode="decimal" id="vPay" value="'+(+v.payload_kg||'')+'"></div>'
   +'<div class="mfr"><label>Usable deck length (m)</label>'
   +'<input type="text" inputmode="decimal" step="0.1" id="vDeck" value="'+(+v.deck_m||'')+'"></div></div>'
   +'<div class="f2"><div class="mfr"><label>Business unit</label>'
   +flSel('vBu',BUS,v.bu,'Shared across the group')+'</div>'
   +'<div class="mfr"><label>Usual driver</label>'
   +flSel('vDrv',fdrv.filter(function(d){return d.active!==false;}).map(function(d){
      return {v:d.id,l:d.name};}),v.driver_id,'None')+'</div></div>'
   +'<div class="f2"><div class="mfr"><label>Status</label>'+flSel('vStat',FL_STATUS,v.status)+'</div>'
   +'<div class="mfr"><label>Odometer (km)</label>'
   +'<input type="text" inputmode="decimal" id="vOdo" value="'+(+v.odo_km||'')+'"></div></div>'
   +'<div style="background:#f4f6f9;border-radius:8px;padding:12px;margin-bottom:11px">'
   +'<div style="font-size:10px;font-weight:700;color:var(--navy);text-transform:uppercase;'
     +'letter-spacing:.07em;margin-bottom:8px">Renewals</div>'
   +'<div class="f2"><div class="mfr"><label>Licence due</label>'
   +'<input type="date" id="vLic" value="'+D(v.licence_due)+'"></div>'
   +'<div class="mfr"><label>Next service</label>'
   +'<input type="date" id="vSrv" value="'+D(v.service_due)+'"></div></div>'
   +'<div class="mfr"><label>Certificate of fitness due</label>'
   +'<input type="date" id="vCof" value="'+D(v.cof_due)+'"></div>'
   +'<div style="font-size:11px;color:var(--muted);margin-top:2px">'
   +'Anything inside 30 days is flagged on the Fleet tab.</div></div>'
   +'<div class="mfr"><label>Notes</label><textarea id="vNotes">'+esc(v.notes||'')+'</textarea></div>'
   +'<div class="mfoot">'
   +(id?'<button class="btn btn-d" id="vDel">Retire</button>':'')
   +'<button class="btn" id="vCan">Cancel</button>'
   +'<button class="btn btn-p" id="vGo">Save</button></div>');
  document.getElementById('vCan').addEventListener('click',closeM);
  if(id)document.getElementById('vDel').addEventListener('click',function(){
    cfm('Retire '+(v.reg||'this vehicle'),
      'It comes off the register and the planner. Moves already booked against it are kept.',
      function(){
        dbPatch('fleet_vehicles','id=eq.'+id,{active:false})
        .then(function(){logAudit('vehicle retired','fleet',v.reg||'','');return loadFleet();})
        .then(function(){closeM();go('fleet');toast('Retired','s');})
        .catch(function(e){toast(e.message,'e');});});});
  document.getElementById('vGo').addEventListener('click',function(){
    var reg=gv('vReg').trim();
    if(!reg){toast('A vehicle needs a registration','e');return;}
    var body={reg:reg,descr:gv('vDesc'),vtype:gv('vType'),payload_kg:gvn('vPay'),
      deck_m:gvn('vDeck'),bu:gv('vBu'),driver_id:gv('vDrv')||null,status:gv('vStat'),
      odo_km:gvn('vOdo'),licence_due:gv('vLic')||null,service_due:gv('vSrv')||null,
      cof_due:gv('vCof')||null,notes:gv('vNotes'),active:true};
    (id?dbPatch('fleet_vehicles','id=eq.'+id,body):dbPost('fleet_vehicles',body))
      .then(function(){logAudit(id?'vehicle updated':'vehicle added','fleet',reg,body.vtype);
        return loadFleet();})
      .then(function(){closeM();go('fleet');toast('Saved','s');})
      .catch(function(e){toast(e.message,'e');});});
}
function oDriver(id){
  var d=null;fdrv.forEach(function(x){if(x.id===id)d=x;});
  d=d||{};
  var D=function(x){return esc(String(x||'').slice(0,10));};
  openM('<div class="mtitle">'+(id?'Edit driver':'Add a driver')+'</div>'
   +'<div class="f2"><div class="mfr"><label>Name</label>'
   +'<input id="dName" value="'+esc(d.name||'')+'"></div>'
   +'<div class="mfr"><label>Phone</label><input id="dPhone" value="'+esc(d.phone||'')+'"></div></div>'
   +'<div class="f2"><div class="mfr"><label>Licence code</label>'
   +flSel('dCode',['A','B','C1','C','EB','EC1','EC'],d.lic_code,'Not recorded')+'</div>'
   +'<div class="mfr"><label>Licence expiry</label>'
   +'<input type="date" id="dLic" value="'+D(d.lic_expiry)+'"></div></div>'
   +'<div class="f2"><div class="mfr"><label>Has a PrDP</label>'
   +'<select id="dPr"><option value="">No</option><option value="1"'+(d.prdp?' selected':'')+'>Yes</option></select></div>'
   +'<div class="mfr"><label>PrDP expiry</label>'
   +'<input type="date" id="dPrE" value="'+D(d.prdp_expiry)+'"></div></div>'
   +'<div class="mfr"><label>Business unit</label>'+flSel('dBu',BUS,d.bu,'Shared across the group')+'</div>'
   +'<div class="mfr"><label>Notes</label><textarea id="dNotes">'+esc(d.notes||'')+'</textarea></div>'
   +'<div class="mfoot">'
   +(id?'<button class="btn btn-d" id="dDel">Remove</button>':'')
   +'<button class="btn" id="dCan">Cancel</button>'
   +'<button class="btn btn-p" id="dGo">Save</button></div>');
  document.getElementById('dCan').addEventListener('click',closeM);
  if(id)document.getElementById('dDel').addEventListener('click',function(){
    cfm('Remove '+(d.name||'this driver'),'They come off the register. Past moves keep their name.',
      function(){
        dbPatch('fleet_drivers','id=eq.'+id,{active:false})
        .then(function(){return loadFleet();})
        .then(function(){closeM();go('fleet');toast('Removed','s');})
        .catch(function(e){toast(e.message,'e');});});});
  document.getElementById('dGo').addEventListener('click',function(){
    var nm=gv('dName').trim();
    if(!nm){toast('A driver needs a name','e');return;}
    var body={name:nm,phone:gv('dPhone'),lic_code:gv('dCode'),lic_expiry:gv('dLic')||null,
      prdp:gv('dPr')==='1',prdp_expiry:gv('dPrE')||null,bu:gv('dBu'),notes:gv('dNotes'),active:true};
    (id?dbPatch('fleet_drivers','id=eq.'+id,body):dbPost('fleet_drivers',body))
      .then(function(){logAudit(id?'driver updated':'driver added','fleet',nm,'');return loadFleet();})
      .then(function(){closeM();go('fleet');toast('Saved','s');})
      .catch(function(e){toast(e.message,'e');});});
}
/* ══════════════════ END USERS ══════════════════ */
/* the units the signed-in person covers - any number of them */
function myBUs(){
  if(!cUser)return [];
  if(cUser.bus){
    var L=String(cUser.bus).split(',').map(function(x){return x.trim();}).filter(Boolean);
    if(L.length)return L;
  }
  return [cUser.bu,cUser.bu2].filter(function(x){return x;});
}
function inMyBUs(b){
  var t=String(b||'').trim().toLowerCase();
  if(!t)return false;
  return myBUs().some(function(x){return String(x).trim().toLowerCase()===t;});
}
function euBUs(u){
  if(!u)return [];
  if(u.bus){
    var L=String(u.bus).split(',').map(function(x){return x.trim();}).filter(Boolean);
    if(L.length)return L;
  }
  return [u.bu,u.bu2].filter(function(x){return x;});
}
function euUrg(o){
  var n=0;
  if(o.due&&dd(o.due)<0)n+=Math.abs(dd(o.due))*3;
  if(!o.actual_delivery&&o.planned_date&&dd(o.planned_date)<0)n+=Math.abs(dd(o.planned_date))*2;
  if(wipMoved(o)>=30)n+=40;
  if(!o.next_action)n+=25;
  return n+wipAge(o);
}
/* jobs that belong to an end user: their business units, plus anything owned in their name */
function euJobs(u){
  var bu=euBUs(u).map(function(x){return String(x).toLowerCase();});
  var nm=String(u.name||'').trim().toLowerCase();
  var base=orders.filter(function(o){return wipIsLive(o);});
  return base.filter(function(o){
    if(nm&&String(o.wip_owner||'').trim().toLowerCase()===nm)return true;
    return bu.length>0&&bu.indexOf(String(jobHeldBy(o)).toLowerCase())>=0;
  }).sort(function(a,b){return euUrg(b)-euUrg(a);});
}
function euStats(u){
  var J=euJobs(u);
  return {n:J.length,jobs:J,
    val:J.reduce(function(a,o){return a+(+o.order_val||0);},0),
    late:J.filter(function(o){return o.due&&dd(o.due)<0;}).length,
    dlate:J.filter(function(o){return !o.actual_delivery&&o.planned_date&&dd(o.planned_date)<0;}).length,
    noact:J.filter(function(o){return !o.next_action;}).length,
    stall:J.filter(function(o){return wipMoved(o)>=30;}).length};
}
/* plain-text action summary, for email or the clipboard */
function euSummaryText(u){
  var st=euStats(u),ns=nowStamp(),L=[];
  L.push(String(u.name||'').split(' ')[0]+',');
  L.push('');
  if(!st.n){
    L.push('You have no live jobs on the WIP as at '+ns.d+' at '+ns.t+'.');
  }else{
    L.push('These are the '+st.n+' live job'+(st.n===1?'':'s')+' on your name as at '+ns.d+' at '+ns.t
      +', worth '+R(st.val)+' excl. VAT.');
    L.push('');
    L.push('Please confirm the action and the completion date against each one, or update them on the platform yourself.');
    if(st.late||st.dlate||st.noact||st.stall){
      var w=[];
      if(st.late)w.push(st.late+' past the client due date');
      if(st.dlate)w.push(st.dlate+' past planned delivery');
      if(st.noact)w.push(st.noact+' with no action set');
      if(st.stall)w.push(st.stall+' untouched for 30 days or more');
      L.push('');
      L.push('Needs attention: '+w.join(', ')+'.');
    }
    L.push('');
    L.push('------------------------------------------------------------');
    st.jobs.forEach(function(o,i){
      var tags=[];
      if(o.due&&dd(o.due)<0)tags.push('PAST DUE '+Math.abs(dd(o.due))+'d');
      if(!o.actual_delivery&&o.planned_date&&dd(o.planned_date)<0)tags.push('DELIVERY LATE '+Math.abs(dd(o.planned_date))+'d');
      if(wipSlip(o)>0)tags.push('DATE MOVED +'+wipSlip(o)+'d');
      if(wipMoved(o)>=30)tags.push('STALLED '+wipMoved(o)+'d');
      L.push('');
      L.push((i+1)+'. '+(o.ref||'')+'  |  '+(o.client||'')+'  |  '+((+o.order_val)?R(o.order_val):'no value')+'  |  '+wipAge(o)+' days old');
      L.push('   Status: '+(o.status||'')+(o.bu?'  |  '+o.bu:'')
        +(o.due?'  |  Client due '+fd(o.due):'  |  no client due date')
        +(o.planned_date?'  |  Planned '+fd(o.planned_date):'  |  no planned date'));
      L.push('   Action: '+(o.next_action||'** none set - please set one **'));
      if(tags.length)L.push('   Flags:  '+tags.join('  |  '));
      var lines=jobLines(o.ref);
      if(lines.length){
        var op=lines.filter(function(l){return !l.actual_delivery;}).length;
        var up=lines.filter(function(l){return !l.pay_date;}).length;
        L.push('   Orders: '+lines.length+' lines, '+op+' not yet delivered, '+up+' unpaid');
      }
      L.push('   Committed by: ____________________   Date: ____________');
    });
    L.push('');
    L.push('------------------------------------------------------------');
  }
  L.push('');
  L.push('Platform: https://mmadmin327.github.io/MM-Platform/');
  L.push('Every change you make on the platform is time stamped against your name.');
  L.push('');
  L.push('Generated from the MM Operations Platform by '+((cUser&&cUser.name)||'')+'.');
  L.push('Mine Minerals Supplies & Services (Pty) Ltd');
  return L.join('\n');
}
function euSubject(u){
  var st=euStats(u);
  return 'MM WIP actions \u2014 '+(euBUs(u).join(' / ')||u.name)+' \u2014 '+fd(td())
    +' ('+st.n+' job'+(st.n===1?'':'s')+(st.late?', '+st.late+' past due':'')+')';
}
function euOpenMail(u){
  mailOpen(u.email||'',euSubject(u),euSummaryText(u),'MM WIP actions - '+u.name+' - '+td());
}

function euSend(id){
  var u=null;eusers.forEach(function(x){if(x.id===id)u=x;});
  if(!u)return;
  if(!u.email){toast('No email address on file for '+u.name,'e');return;}
  var st=euStats(u);
  euOpenMail(u);
  dbPatch('end_users','id=eq.'+id,{last_notified:new Date().toISOString()})
    .then(function(){return logAudit('action summary sent','end user',u.name,
        st.n+' jobs · '+R(st.val)+' · to '+u.email);})
    .then(loadEU).then(function(){go('endusers');toast('Summary opened in your mail client','s');})
    .catch(function(){});
}
function euCopy(id){
  var u=null;eusers.forEach(function(x){if(x.id===id)u=x;});
  if(!u)return;
  var t=euSummaryText(u);
  var done=function(){toast('Summary copied — paste it into an email or WhatsApp','s');};
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(t).then(done).catch(function(){euShowText(u,t);});
  }else euShowText(u,t);
}
function euShowText(u,t){
  openM('<div class="mtitle">'+esc(u.name)+' — action summary</div>'
   +'<textarea readonly style="width:100%;height:340px;font-family:Consolas,monospace;font-size:11px;line-height:1.5;'
   +'border:1px solid var(--border);border-radius:7px;padding:10px">'+esc(t)+'</textarea>'
   +'<div class="mfoot"><button class="btn" id="euTxC">Close</button></div>');
  document.getElementById('euTxC').addEventListener('click',closeM);
  var ta=document.querySelector('#mov textarea');if(ta)ta.select();
}
/* branded one-page action sheet for an end user */
function euPrint(id){
  var u=null;eusers.forEach(function(x){if(x.id===id)u=x;});
  if(!u)return;
  var st=euStats(u),ns=nowStamp(),logo=mmLogo();
  var rows=st.jobs.map(function(o){
    var tags=[];
    if(o.due&&dd(o.due)<0)tags.push('PAST DUE '+Math.abs(dd(o.due))+'d');
    if(!o.actual_delivery&&o.planned_date&&dd(o.planned_date)<0)tags.push('DEL LATE '+Math.abs(dd(o.planned_date))+'d');
    if(wipSlip(o)>0)tags.push('MOVED +'+wipSlip(o)+'d');
    if(wipMoved(o)>=30)tags.push('STALLED '+wipMoved(o)+'d');
    if(!o.next_action)tags.push('NO ACTION');
    return '<tr><td class="m">'+esc(o.ref||'')+'</td><td class="d">'+esc(o.client||'')+'</td>'
     +'<td class="n">'+((+o.order_val)?N2(o.order_val):'–')+'</td>'
     +'<td class="c'+(wipAge(o)>90?' hi':'')+'">'+wipAge(o)+'d</td>'
     +'<td class="m">'+(o.due?fd(o.due):'–')+'</td>'
     +'<td class="m">'+(o.planned_date?fd(o.planned_date):'–')+'</td>'
     +'<td class="c">'+esc(o.status||'')+'</td>'
     +'<td class="d">'+esc(o.next_action||'none set')+'</td>'
     +'<td class="d sm">'+(tags.length?tags.join(' · '):'–')+'</td></tr>'
     +'<tr class="wr"><td></td><td colspan="8"><span class="wl">Committed action</span><span class="rule"></span>'
     +'<span class="wl">By when</span><span class="rule" style="width:90px"></span>'
     +'<span class="wl">Signed</span><span class="rule" style="width:110px"></span></td></tr>';}).join('')
   ||'<tr><td colspan="9" class="d">No live jobs on this name.</td></tr>';
  var w=window.open('','_blank');
  if(!w){toast('Allow pop-ups for this site to print','e');return;}
  w.document.write('<html><head><meta charset="utf-8"><title>Action Sheet '+esc(u.name)+' '+td()+'</title><style>'
  +'@page{size:A4 landscape;margin:11mm 10mm 14mm}'
  +'*{box-sizing:border-box;margin:0;padding:0}'
  +'body{font-family:Calibri,Candara,Segoe,Arial,sans-serif;font-size:8pt;line-height:1.45;color:#58595B;'
   +'-webkit-print-color-adjust:exact;print-color-adjust:exact;padding-bottom:7mm}'
  +'thead{display:table-header-group}tfoot{display:table-footer-group}'
  +'tr{page-break-inside:avoid;break-inside:avoid}'
  +'h2{page-break-after:avoid;break-after:avoid}'
  +'table{page-break-inside:auto}'
  +'.hd{display:flex;align-items:flex-start;gap:15px;border-bottom:2.5px solid #1F4D78;padding-bottom:8px;margin-bottom:10px}'
  +'.hd img{width:106px;flex:0 0 auto}.hd .t{flex:1}'
  +'.hd h1{font-size:17pt;line-height:1.05;color:#1F4D78;font-weight:bold;letter-spacing:-.2px}'
  +'.hd .co{font-size:7.4pt;color:#2E74B5;margin-top:3px}'
  +'.hd .st{text-align:right;font-size:7pt;line-height:1.6;flex:0 0 auto}.hd .st b{color:#1F4D78}'
  +'.scope{display:flex;border:1px solid #d7dde5;border-radius:3px;overflow:hidden;margin-bottom:10px}'
  +'.scope div{flex:1;padding:5px 10px;border-right:1px solid #d7dde5}.scope div:last-child{border-right:none}'
  +'.scope .l{font-size:6pt;color:#8a9099;text-transform:uppercase;letter-spacing:.8px;font-weight:bold}'
  +'.scope .v{font-size:8.2pt;color:#1F4D78;font-weight:bold;margin-top:1px}'
  +'.nar{border-left:3px solid #29ABE2;background:#f6fafd;padding:9px 12px;margin-bottom:10px;font-size:8.2pt;line-height:1.6;color:#44505f}'
  +'table{width:100%;border-collapse:collapse}'
  +'th{background:#1F4D78;color:#fff;font-size:6.2pt;text-transform:uppercase;letter-spacing:.5px;'
   +'padding:4px 5px;text-align:center;font-weight:bold;vertical-align:bottom}'
  +'th.dh{text-align:left}th.nh{text-align:right}'
  +'td{padding:3.6px 5px;border-bottom:.4px solid #e8ecf1;font-size:7.4pt;text-align:center;vertical-align:top}'
  +'td.d{text-align:left;color:#2d3340}td.n{text-align:right}td.c{text-align:center}'
  +'td.m{text-align:left;font-size:7pt;font-family:Consolas,monospace}'
  +'td.sm{font-size:6.6pt;color:#8a9099}.hi{color:#c0392b;font-weight:bold}'
  +'tr.wr td{border-bottom:.8px solid #dde3ea;padding:2px 5px 6px}'
  +'.wl{font-size:5.8pt;color:#b2b9c1;text-transform:uppercase;letter-spacing:.7px;font-weight:bold;margin-right:5px}'
  +'.rule{display:inline-block;border-bottom:.5px dotted #c5ccd4;width:250px;margin-right:14px;vertical-align:bottom;height:9px}'
  +'.ft{position:fixed;bottom:0;left:0;right:0;border-top:.8px solid #d7dde5;padding-top:3px;'
   +'font-size:6.2pt;color:#9aa2ab;display:flex;justify-content:space-between;background:#fff}'
  +'</style></head><body>'
  +'<div class="hd">'+(logo?'<img src="'+logo+'">':'')
  +'<div class="t"><h1>ACTION SHEET</h1><div class="co">Work in Progress &nbsp;·&nbsp; '
  +esc(u.name)+(u.job_title?' — '+esc(u.job_title):'')+'&nbsp;·&nbsp; Mine Minerals Supplies &amp; Services (Pty) Ltd</div></div>'
  +'<div class="st"><b>'+ns.d+'</b><br>Generated '+ns.t+'<br>By '+esc((cUser&&cUser.name)||'')+'</div></div>'
  +'<div class="scope">'
  +'<div><div class="l">Responsible</div><div class="v">'+esc(u.name)+'</div></div>'
  +'<div><div class="l">Business unit</div><div class="v">'+esc(euBUs(u).join(' / ')||'—')+'</div></div>'
  +'<div><div class="l">Live jobs</div><div class="v">'+st.n+'</div></div>'
  +'<div><div class="l">Value excl. VAT</div><div class="v">'+R(st.val)+'</div></div>'
  +'<div><div class="l">Past due</div><div class="v">'+st.late+'</div></div>'
  +'<div><div class="l">No action set</div><div class="v">'+st.noact+'</div></div></div>'
  +'<div class="nar">Confirm the action and the completion date against each job below and sign it off, or update it '
  +'on the platform yourself — every change is time stamped against your name. '
  +(st.late||st.noact?'<b>'+(st.late?st.late+' job'+(st.late===1?'':'s')+' already past the client due date. ':'')
    +(st.noact?st.noact+' with no action set. ':'')+'</b>':'')
  +'Planned delivery dates change only in the morning meeting.</div>'
  +'<table><thead><tr><th class="dh">Job #</th><th class="dh">Client</th><th class="nh">Value excl.</th>'
  +'<th>Age</th><th class="dh">Client due</th><th class="dh">Planned</th><th>Status</th>'
  +'<th class="dh">Next action</th><th class="dh">Flags</th></tr></thead><tbody>'+rows+'</tbody></table>'
  +'<div class="ft"><span>Mine Minerals Supplies &amp; Services (Pty) Ltd · WIP Action Sheet · '+esc(u.name)+'</span>'
  +'<span>'+ns.d+' at '+ns.t+' · Confidential — internal use</span></div>'
  +'</body></html>');
  w.document.close();
  setTimeout(function(){try{w.print();}catch(e){}},450);
  logAudit('action sheet printed','end user',u.name,st.n+' jobs · '+R(st.val));
}

function rEUUpdates(){
  var tb=document.getElementById('euutb');
  if(!tb)return;
  var U=euUpdates.slice(0,120);
  if(!U.length){tb.innerHTML='<tr><td colspan="9" class="empty">Nothing submitted yet</td></tr>';return;}
  tb.innerHTML=U.map(function(x){
    var d=new Date(x.submitted_at);
    return '<tr><td class="mono" style="font-size:11px">'+fd(String(x.for_date||'').slice(0,10))
     +' <span style="color:var(--muted)">'+d.toLocaleTimeString('en-ZA',{hour:'2-digit',minute:'2-digit'})+'</span></td>'
     +'<td>'+esc(x.eu_name||'')+'</td>'
     +'<td style="font-size:11px;color:var(--muted)">'+esc(x.eu_bus||'')+'</td>'
     +'<td style="text-align:center" class="mono">'+(x.jobs||0)+'</td>'
     +'<td style="text-align:center" class="mono">'+(x.changed||0)+'</td>'
     +'<td>'+(x.late
        ?'<span class="badge" style="background:#FDE8E8;color:#C0392B;border:1px solid #F5C6C6">Late by '
          +(x.minutes_late||0)+' min</span>'
        :'<span class="badge b-done">On time</span>')+'</td>'
     +'<td style="font-size:11px;max-width:230px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'
       +esc(x.note||'')+'">'+esc(x.note||'')+'</td>'
     +'<td style="font-size:10.5px;color:var(--muted)">'+esc(x.sent_to||'nobody set')+'</td>'
     +'<td><button class="btn-g euuPdf" data-eu="'+esc(x.eu_id||'')+'" title="Build this person’s action sheet again">&#128196;</button></td>'
     +'</tr>';}).join('');
  Array.prototype.forEach.call(document.querySelectorAll('.euuPdf'),function(b){
    b.addEventListener('click',function(){
      var id=b.getAttribute('data-eu'),u=null;
      eusers.forEach(function(x){if(x.id===id)u=x;});
      if(!u){toast('That person is no longer on the register','i');return;}
      var J=euJobsFor(u);
      euPdfOpen({u:u,jobs:J,val:J.reduce(function(a,o){return a+(+o.order_val||0);},0),
        late:J.filter(function(o){return o.due&&dd(o.due)<0;}).length,
        noact:J.filter(function(o){return !o.next_action;}).length});});});
}
/* who the daily reports are addressed to */
function oReportTo(){
  var cur=pset('update_report_to','');
  openM('<div class="mtitle">Who receives the daily action updates</div>'
   +'<div style="background:#f4f6f9;border-radius:8px;padding:11px 13px;margin-bottom:12px;font-size:12px;line-height:1.65">'
   +'When an end user submits their updates, a draft is addressed to these people with their action sheet attached. '
   +'Separate several addresses with a comma.</div>'
   +'<div class="mfr"><label>Email addresses</label>'
   +'<input id="rtTo" value="'+esc(cur)+'" placeholder="martin@mmss.co.za, tian@mmss.co.za"></div>'
   +'<div class="mfr"><label>Cut-off time (24 hour)</label>'
   +'<input id="rtCut" value="'+esc(pset('update_cutoff','15:30'))+'" placeholder="15:30" style="max-width:120px"></div>'
   +'<div class="mfoot"><button class="btn" id="rtCan">Cancel</button>'
   +'<button class="btn btn-p" id="rtGo">Save</button></div>');
  document.getElementById('rtCan').addEventListener('click',closeM);
  document.getElementById('rtGo').addEventListener('click',function(){
    var to=gv('rtTo').trim(),cut=gv('rtCut').trim()||'15:30';
    if(!/^\d{1,2}:\d{2}$/.test(cut)){toast('Write the cut-off as 15:30','e');return;}
    var save=function(k,v){
      var has=psettings.some(function(x){return x.k===k;});
      var body={k:k,v:v,updated_by:(cUser&&cUser.name)||'',updated_at:new Date().toISOString()};
      return has?dbPatch('platform_settings','k=eq.'+encodeURIComponent(k),body)
                :dbPost('platform_settings',body);
    };
    Promise.all([save('update_report_to',to),save('update_cutoff',cut)])
      .then(function(){return loadEU();})
      .then(function(){closeM();go('endusers');toast('Saved','s');})
      .catch(function(e){toast(e.message,'e');});
  });
}
function rEndUsers(){
  var act=eusers.filter(function(u){return u.active;});
  var withMail=act.filter(function(u){return u.email;}).length;
  var canEd=act.filter(function(u){return u.can_edit!==false&&u.access_code;}).length;
  var live=orders.filter(function(o){return wipIsLive(o);});
  var covered={};
  act.forEach(function(u){euBUs(u).forEach(function(b){covered[String(b).toLowerCase()]=1;});});
  var gapBU=[];
  live.forEach(function(o){
    var k=String(o.bu||'Unassigned').toLowerCase();
    if(!covered[k]&&gapBU.indexOf(o.bu||'Unassigned')<0)gapBU.push(o.bu||'Unassigned');
  });
  var openAct=0;
  act.forEach(function(u){openAct+=euStats(u).noact;});

  var h='<div class="kpis">'
   +'<div class="kpi cn"><div class="kpi-l">End users</div><div class="kpi-v">'+act.length+'</div><div class="kpi-s">'
     +(eusers.length-act.length?(eusers.length-act.length)+' inactive':'all active')+'</div></div>'
   +'<div class="kpi '+(withMail===act.length?'cg':'ca')+'"><div class="kpi-l">With an email address</div><div class="kpi-v">'+withMail+'</div><div class="kpi-s">Can be sent a summary</div></div>'
   +'<div class="kpi cb"><div class="kpi-l">Platform access</div><div class="kpi-v">'+canEd+'</div><div class="kpi-s">Can sign in and update</div></div>'
   +'<div class="kpi '+(gapBU.length?'cr':'cg')+'"><div class="kpi-l">Uncovered business units</div><div class="kpi-v">'+gapBU.length+'</div><div class="kpi-s">'
     +(gapBU.length?esc(gapBU.slice(0,3).join(', ')):'every live job has an end user')+'</div></div>'
   +'<div class="kpi '+(openAct?'ca':'cg')+'"><div class="kpi-l">Jobs with no action</div><div class="kpi-v">'+openAct+'</div><div class="kpi-s">Across all end users</div></div>'
   +'<div class="kpi cgo"><div class="kpi-l">Changes logged</div><div class="kpi-v">'+alog.length+'</div><div class="kpi-s">'
     +(alog.length?'last '+stampAgo(alog[0].created_at):'nothing yet')+'</div></div>'
   +'</div>';

  h+='<div class="card"><div class="card-hd"><h3>End user register <span id="euCnt" style="font-weight:400;color:var(--muted);font-size:11px"></span></h3>'
   +'<div class="card-hd-r">'+mailSelect('euMode')
   +'<button class="btn btn-p btn-sm" id="euAdd">+ Add end user</button>'
   +'<button class="btn btn-sm" id="euAll">&#9993; Send all summaries</button>'
   +'<button class="btn btn-sm" id="euXl">Excel</button></div></div>'
   +'<div class="toolbar"><input id="euQ" placeholder="Search name, email or business unit...">'
   +'<select id="euBU"><option value="">All BUs</option>'+BUS.map(function(b){return '<option>'+b+'</option>';}).join('')+'</select>'
   +'<select id="euSt"><option value="">Active only</option><option>Include inactive</option></select></div>'
   +'<div class="tw"><table><thead><tr>'
   +'<th>Name</th><th>Job title</th><th>Business unit</th><th>Email</th><th>Phone</th>'
   +'<th class="ctr">Live jobs</th><th class="num">Value</th><th class="ctr">Past due</th>'
   +'<th class="ctr">No action</th><th class="ctr">Stalled</th><th>Access</th><th>Last summary</th><th>Actions</th>'
   +'</tr></thead><tbody id="eutb"><tr><td colspan="13" class="empty">Loading...</td></tr></tbody></table></div>'
   +'<div class="hint" style="font-size:11px;color:var(--muted);padding:9px 17px;background:#fcfcfd;border-top:1px solid var(--border);line-height:1.5">'
   +'A job belongs to an end user when its business unit matches theirs, or when the WIP owner is their name. '
   +'<b>&#9993;</b> opens a summary of their live jobs in your mail client, <b>&#128203;</b> copies it, and '
   +'<b>&#9113;</b> prints a signed action sheet. The dropdown above sets how drafts open \u2014 '
   +'<b>Outlook desktop</b> downloads a .eml file that opens as an editable draft in classic Outlook, which avoids '
   +'Windows sending everything to the new Outlook. Giving someone an access code lets them sign in with their email '
   +'address and update their own jobs — every change is time stamped against their name in the change log below.</div>'
   +'</div>';

  /* change log */
  var whos={};alog.forEach(function(a){if(a.who)whos[a.who]=1;});
  /* ---- daily action updates ---- */
  var todayU=euUpdates.filter(function(x){return String(x.for_date||'').slice(0,10)===td();});
  var onTime=todayU.filter(function(x){return !x.late;}).length;
  var lateN=todayU.filter(function(x){return x.late;}).length;
  var owed=act.filter(function(u){return euJobsFor(u).length&&!euSubmittedToday(u.id);});
  var cs=cutoffState();
  h+='<div class="card"><div class="card-hd"><h3>Daily action updates '
   +'<span style="font-weight:400;color:var(--muted);font-size:11px">cut-off '+cs.cut+', Monday to Friday</span></h3>'
   +'<div class="card-hd-r"><button class="btn btn-sm" id="euRecip">Who gets the reports</button>'
   +'<button class="btn btn-sm" id="euUXl">Excel</button></div></div>'
   +'<div style="padding:13px 15px 4px;display:flex;gap:9px;flex-wrap:wrap">'
   +[['Submitted today',todayU.length,'#2E74B5'],
     ['On time',onTime,'#2F7A4F'],
     ['Late',lateN,lateN?'#C0392B':'#8A94A0'],
     ['Still owed',owed.length,owed.length?'#C8891A':'#2F7A4F']]
     .map(function(t){return '<div style="flex:1 1 130px;background:#F7F9FC;border:1px solid #EDF1F5;'
       +'border-radius:8px;padding:9px 12px"><div style="font-size:9.5px;font-weight:700;color:#6B7682;'
       +'text-transform:uppercase;letter-spacing:.06em">'+t[0]+'</div>'
       +'<div class="dnum" style="font-size:21px;font-weight:700;color:'+t[2]+'">'+t[1]+'</div></div>';}).join('')
   +'</div>'
   +(owed.length
     ?'<div style="margin:10px 15px 0;background:'+(cs.late?'#FFF7ED':'#F7F9FC')+';border:1px solid '
       +(cs.late?'#FDBA74':'#EDF1F5')+';color:'+(cs.late?'#7B341E':'#58595B')
       +';border-radius:8px;padding:10px 13px;font-size:11.5px;line-height:1.6">'
       +'<b>'+owed.length+' still to submit'+(cs.late?' and the cut-off has passed':'')+':</b> '
       +esc(owed.map(function(u){return u.name;}).join(', '))+'</div>'
     :(todayU.length?'<div style="margin:10px 15px 0;background:#F0FFF4;border:1px solid #C6F6D5;color:#276749;'
       +'border-radius:8px;padding:10px 13px;font-size:11.5px">Everyone with live work has submitted today.</div>':''))
   +'<div class="tw"><table><thead><tr><th>Submitted</th><th>Who</th><th>Business unit</th>'
   +'<th style="text-align:center">Jobs</th><th style="text-align:center">Confirmed</th>'
   +'<th>On time</th><th>Note</th><th>Sent to</th><th>Actions</th></tr></thead>'
   +'<tbody id="euutb"><tr><td colspan="9" class="empty">Loading...</td></tr></tbody></table></div>'
   +'<div style="padding:11px 15px 14px;font-size:11px;color:var(--muted);line-height:1.65">'
   +'Every submission is stamped with its date and time and kept here permanently. Nothing is blocked after '
   +cs.cut+' — a late submission still goes through, and is recorded as late.</div>'
   +'</div>';

  h+='<div class="card"><div class="card-hd"><h3>Change log <span id="logCnt" style="font-weight:400;color:var(--muted);font-size:11px"></span></h3>'
   +'<div class="card-hd-r"><button class="btn btn-sm" id="logXl">Excel</button></div></div>'
   +'<div class="toolbar"><input id="logQ" placeholder="Search job number, action or detail...">'
   +'<select id="logWho"><option value="">Everyone</option>'+Object.keys(whos).sort().map(function(w){return '<option>'+esc(w)+'</option>';}).join('')+'</select>'
   +'<select id="logDays"><option value="7">Last 7 days</option><option value="30" selected>Last 30 days</option>'
   +'<option value="90">Last 90 days</option><option value="0">Everything</option></select></div>'
   +'<div class="tw"><table><thead><tr><th>When</th><th>Who</th><th>Role</th><th>Action</th>'
   +'<th>Area</th><th>Reference</th><th>What changed</th></tr></thead>'
   +'<tbody id="logtb"><tr><td colspan="7" class="empty">Loading...</td></tr></tbody></table></div>'
   +'<div class="hint" style="font-size:11px;color:var(--muted);padding:9px 17px;background:#fcfcfd;border-top:1px solid var(--border);line-height:1.5">'
   +'Every WIP update, Sage import, summary sent and report generated is recorded here with the name and the time. '
   +'It is append-only — nothing on this list can be edited or removed from the platform.</div>'
   +'</div>';
  return h;
}

function fEU(){
  var q=(gv('euQ')||'').toLowerCase(),bu=gv('euBU'),inc=gv('euSt')==='Include inactive';
  var f=eusers.filter(function(u){
    if(!inc&&!u.active)return false;
    if(bu&&euBUs(u).indexOf(bu)<0)return false;
    if(q&&((u.name||'')+(u.email||'')+euBUs(u).join(' ')+(u.job_title||'')).toLowerCase().indexOf(q)<0)return false;
    return true;
  });
  var rows=f.map(function(u){
    var st=euStats(u);
    var ac=u.access_code?'<span class="badge b-done" title="Can sign in with '+esc(u.email||'')+'">Sign-in</span>'
          :'<span class="badge b-lost" title="Notification only">Notify only</span>';
    return '<tr'+(u.active?'':' style="opacity:.55"')+'>'
     +'<td style="font-weight:600;color:var(--navy)">'+esc(u.name)+(u.active?'':' <span class="badge b-lost">inactive</span>')+'</td>'
     +'<td style="font-size:11px">'+esc(u.job_title||'')+'</td>'
     +'<td style="font-size:11px">'+esc(euBUs(u).join(' / ')||'<span style="color:#cbd5e0">none set</span>')+'</td>'
     +'<td style="font-size:11px">'+(u.email?'<a href="mailto:'+esc(u.email)+'" style="color:var(--blue)">'+esc(u.email)+'</a>':'<span style="color:#cbd5e0">—</span>')+'</td>'
     +'<td class="mono" style="font-size:11px">'+esc(u.phone||'')+'</td>'
     +'<td class="ctr"><b>'+st.n+'</b></td>'
     +'<td class="num mono">'+(st.val?R(st.val):'<span style="color:#cbd5e0">—</span>')+'</td>'
     +'<td class="ctr">'+(st.late?'<b style="color:#c53030">'+st.late+'</b>':'<span style="color:#cbd5e0">—</span>')+'</td>'
     +'<td class="ctr">'+(st.noact?'<b style="color:#c05621">'+st.noact+'</b>':'<span style="color:#cbd5e0">—</span>')+'</td>'
     +'<td class="ctr">'+(st.stall?'<b style="color:#92400e">'+st.stall+'</b>':'<span style="color:#cbd5e0">—</span>')+'</td>'
     +'<td>'+ac+'</td>'
     +'<td style="font-size:10px;color:var(--muted);white-space:nowrap">'+(u.last_notified?stampFull(u.last_notified):'—')+'</td>'
     +'<td style="white-space:nowrap">'
       +'<button class="btn-g euMail" data-id="'+u.id+'" title="Email this summary">&#9993;</button> '
       +'<button class="btn-g euCp" data-id="'+u.id+'" title="Copy the summary">&#128203;</button> '
       +'<button class="btn-g euPr" data-id="'+u.id+'" title="Print a signed action sheet">&#9113;</button> '
       +'<button class="btn-g euEd" data-id="'+u.id+'" title="Edit">&#9998;</button></td></tr>';
  }).join('');
  document.getElementById('eutb').innerHTML=rows||'<tr><td colspan="13" class="empty">No end users match. Add one with <b>+ Add end user</b>.</td></tr>';
  var c=document.getElementById('euCnt');
  if(c)c.textContent='— '+f.length+' shown';
  var bind=function(cls,fn){Array.prototype.forEach.call(document.querySelectorAll(cls),function(b){
    b.addEventListener('click',function(){fn(b.getAttribute('data-id'));});});};
  bind('.euMail',euSend);bind('.euCp',euCopy);bind('.euPr',euPrint);bind('.euEd',oEndUser);
}

function fLog(){
  var q=(gv('logQ')||'').toLowerCase(),who=gv('logWho'),days=+(gv('logDays')||30);
  var cut=days?Date.now()-days*86400000:0;
  var f=alog.filter(function(a){
    if(cut&&new Date(a.created_at).getTime()<cut)return false;
    if(who&&a.who!==who)return false;
    if(q&&((a.entity_ref||'')+(a.action||'')+(a.detail||'')+(a.entity||'')).toLowerCase().indexOf(q)<0)return false;
    return true;
  });
  document.getElementById('logtb').innerHTML=f.slice(0,500).map(function(a){
    return '<tr><td class="mono" style="font-size:11px;white-space:nowrap">'+stampFull(a.created_at)
     +'<span style="display:block;font-size:9px;color:#a0aec0">'+stampAgo(a.created_at)+'</span></td>'
     +'<td style="font-weight:500">'+esc(a.who||'')+'</td>'
     +'<td style="font-size:11px;color:var(--muted)">'+esc(a.who_role||'')+'</td>'
     +'<td style="font-size:11px">'+esc(a.action||'')+'</td>'
     +'<td style="font-size:11px;color:var(--muted)">'+esc(a.entity||'')+'</td>'
     +'<td class="mono" style="font-size:11px;color:var(--navy);font-weight:600">'+esc(a.entity_ref||'')+'</td>'
     +'<td style="font-size:11px;color:#4a5568">'+esc(a.detail||'')+'</td></tr>';
  }).join('')||'<tr><td colspan="7" class="empty">Nothing logged in this window</td></tr>';
  var c=document.getElementById('logCnt');
  if(c)c.textContent='— '+f.length+' entr'+(f.length===1?'y':'ies')+(f.length>500?' (showing 500)':'');
}

function euBind(){
  rEUUpdates();
  var rc=document.getElementById('euRecip');
  if(rc)rc.addEventListener('click',oReportTo);
  var ux=document.getElementById('euUXl');
  if(ux)ux.addEventListener('click',function(){
    xlx(euUpdates.map(function(x){return {a:String(x.for_date||'').slice(0,10),
      b:new Date(x.submitted_at).toLocaleTimeString('en-ZA',{hour:'2-digit',minute:'2-digit'}),
      c:x.eu_name||'',d:x.eu_bus||'',e:x.jobs||0,f:x.changed||0,
      g:x.late?'Late by '+(x.minutes_late||0)+' min':'On time',h:x.note||'',i:x.job_refs||'',j:x.sent_to||''};}),
    [{k:'a',l:'Date',w:12},{k:'b',l:'Time',w:9},{k:'c',l:'End user',w:22},{k:'d',l:'Business unit',w:20},
     {k:'e',l:'Jobs',w:7},{k:'f',l:'Confirmed',w:10},{k:'g',l:'On time',w:16},{k:'h',l:'Note',w:40},
     {k:'i',l:'Job numbers',w:34},{k:'j',l:'Sent to',w:28}],
    'MM_Action_Updates.xlsx','Daily updates');});
  var a=document.getElementById('euAdd');
  if(a)a.addEventListener('click',function(){oEndUser(null);});
  bindMailSelect('euMode');
  ['euQ','euBU','euSt'].forEach(function(id){
    var e=document.getElementById(id);
    if(e)e.addEventListener(id==='euQ'?'input':'change',fEU);});
  ['logQ','logWho','logDays'].forEach(function(id){
    var e=document.getElementById(id);
    if(e)e.addEventListener(id==='logQ'?'input':'change',fLog);});
  var sa=document.getElementById('euAll');
  if(sa)sa.addEventListener('click',euSendAll);
  var x=document.getElementById('euXl');
  if(x)x.addEventListener('click',function(){
    xlx(eusers.map(function(u){var st=euStats(u);
      return {n:u.name,t:u.job_title||'',b:euBUs(u).join(' / '),e:u.email||'',p:u.phone||'',
        j:st.n,v:st.val,l:st.late,na:st.noact,s:st.stall,
        ac:u.access_code?'Sign-in':'Notify only',a:u.active?'Active':'Inactive',
        ln:u.last_notified?stampFull(u.last_notified):''};}),
      [{l:'Name',k:'n',w:22},{l:'Job title',k:'t',w:20},{l:'Business unit',k:'b',w:24},
       {l:'Email',k:'e',w:30},{l:'Phone',k:'p',w:15},{l:'Live jobs',k:'j',w:10},
       {l:'Value excl.',k:'v',w:15},{l:'Past due',k:'l',w:10},{l:'No action',k:'na',w:10},
       {l:'Stalled',k:'s',w:10},{l:'Access',k:'ac',w:13},{l:'Status',k:'a',w:11},
       {l:'Last summary',k:'ln',w:20}],
      'MM_End_Users_'+td()+'.xlsx','End Users');});
  var lx=document.getElementById('logXl');
  if(lx)lx.addEventListener('click',function(){
    xlx(alog.map(function(l){return {w:stampFull(l.created_at),n:l.who||'',r:l.who_role||'',
      a:l.action||'',e:l.entity||'',f:l.entity_ref||'',d:l.detail||''};}),
      [{l:'When',k:'w',w:22},{l:'Who',k:'n',w:20},{l:'Role',k:'r',w:16},{l:'Action',k:'a',w:24},
       {l:'Area',k:'e',w:16},{l:'Reference',k:'f',w:14},{l:'What changed',k:'d',w:70}],
      'MM_Change_Log_'+td()+'.xlsx','Change Log');});
}

function euSendAll(){
  var T=eusers.filter(function(u){return u.active&&u.email&&u.notify!==false&&euStats(u).n>0;});
  if(!T.length){toast('Nobody active has an email address and live jobs','e');return;}
  var tot=T.reduce(function(a,u){return a+euStats(u).n;},0);
  cfm('Send all action summaries',
    'Open '+T.length+' draft email'+(T.length===1?'':'s')+' covering '+tot+' live jobs? '
     +'Your mail client opens one at a time — send each one, then click Next.',
    function(){closeM();euSendQueue(T,0);},'Start with '+T.length);
}
function euSendQueue(T,i){
  if(i>=T.length){
    loadEU().then(function(){go('endusers');toast('All '+T.length+' summaries drafted','s');});
    return;
  }
  var u=T[i],st=euStats(u);
  openM('<div class="mtitle">Send summaries — '+(i+1)+' of '+T.length+'</div>'
   +'<div style="background:#f4f6f9;border-radius:8px;padding:12px;margin-bottom:12px;font-size:12px;line-height:1.7">'
   +'<b style="font-size:13px;color:var(--navy)">'+esc(u.name)+'</b>'+(u.job_title?' · '+esc(u.job_title):'')+'<br>'
   +esc(u.email)+'<br>'+esc(euBUs(u).join(' / ')||'no BU set')+' · '+st.n+' live jobs · '+R(st.val)
   +(st.late?' · <b style="color:#9b1c1c">'+st.late+' past due</b>':'')
   +(st.noact?' · <b style="color:#c05621">'+st.noact+' with no action</b>':'')+'</div>'
   +'<div style="font-size:11.5px;color:var(--muted);line-height:1.6;margin-bottom:11px">'
   +'Clicking <b>Open draft</b> opens this summary in your mail client. Send it there, come back, then click <b>Next</b>.</div>'
   +'<div class="mfoot" style="flex-wrap:wrap;gap:7px"><button class="btn" id="eqStop">Stop</button>'
   +'<button class="btn" id="eqSkip">Skip</button>'
   +'<span style="flex:1"></span>'+mailSelect('eqMode')
   +'<button class="btn" id="eqOpen">Open draft</button>'
   +'<button class="btn btn-p" id="eqNext">Next</button></div>');
  bindMailSelect('eqMode');
  document.getElementById('eqStop').addEventListener('click',function(){
    closeM();loadEU().then(function(){go('endusers');toast('Stopped after '+i+' of '+T.length,'i');});});
  document.getElementById('eqSkip').addEventListener('click',function(){euSendQueue(T,i+1);});
  document.getElementById('eqOpen').addEventListener('click',function(){
    euOpenMail(u);
    dbPatch('end_users','id=eq.'+u.id,{last_notified:new Date().toISOString()}).catch(function(){});
    logAudit('action summary sent','end user',u.name,st.n+' jobs · '+R(st.val)+' · to '+u.email);});
  document.getElementById('eqNext').addEventListener('click',function(){euSendQueue(T,i+1);});
}

/* a person's business units, as many as they cover */
var euPick=[];
function euPickChips(){
  if(!euPick.length)return '<span style="font-size:11px;color:#C05621">'
    +'No unit chosen \u2014 they will see no work and nothing to update.</span>';
  return euPick.map(function(b,i){
    return '<span style="display:inline-flex;align-items:center;gap:5px;background:#EAF1F8;'
     +'color:#2E5C8A;border-radius:13px;padding:3px 5px 3px 10px;font-size:10.5px;font-weight:600">'
     +esc(b)+'<button type="button" class="euPDel" data-i="'+i+'" title="Remove"'
     +' style="border:0;background:transparent;cursor:pointer;font-size:12px;line-height:1;'
     +'padding:0 3px;color:#7FA6C9">\u00d7</button></span>';}).join('');
}
function euPickHtml(){
  return '<div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:11px 13px;margin-bottom:12px">'
   +'<div style="font-size:10px;font-weight:700;color:var(--navy);text-transform:uppercase;'
     +'letter-spacing:.07em;margin-bottom:7px">Business units they cover</div>'
   +'<div style="font-size:11px;color:var(--muted);line-height:1.6;margin-bottom:9px">'
   +'As many as they are responsible for. They see the work of every unit listed here, and answer '
   +'for any job in those units that nobody else is named on.</div>'
   +'<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:9px">'+euPickChips()+'</div>'
   +'<div style="display:flex;flex-wrap:wrap;gap:5px">'
   +BUS.map(function(b){
      var on=euPick.indexOf(b)>=0;
      return '<button type="button" class="btn btn-sm euPAdd" data-b="'+esc(b)+'"'
       +(on?' disabled':'')+' style="font-size:10.5px;padding:3px 9px'+(on?';opacity:.35':'')+'">'
       +esc(b)+'</button>';}).join('')
   +'</div></div>';
}
function euPickBind(){
  var redraw=function(){
    var c=document.getElementById('euPwrap');
    if(!c)return;
    c.innerHTML=euPickHtml();euPickBind();};
  Array.prototype.forEach.call(document.querySelectorAll('.euPAdd'),function(b){
    b.addEventListener('click',function(){
      var v=b.getAttribute('data-b');
      if(euPick.indexOf(v)<0)euPick.push(v);
      redraw();});});
  Array.prototype.forEach.call(document.querySelectorAll('.euPDel'),function(b){
    b.addEventListener('click',function(){
      euPick.splice(+b.getAttribute('data-i'),1);redraw();});});
}
function oEndUser(id){
  var u=null;eusers.forEach(function(x){if(x.id===id)u=x;});
  var isNew=!u;
  u=u||{name:'',email:'',phone:'',bu:'',bu2:'',job_title:'',can_edit:true,notify:true,active:true,access_code:'',notes:''};
  var buSel=function(idd,val){
    return '<select id="'+idd+'"><option value="">— none —</option>'
     +BUS.map(function(b){return '<option'+(val===b?' selected':'')+'>'+b+'</option>';}).join('')+'</select>';};
  var st=isNew?null:euStats(u);
  openM('<div class="mtitle">'+(isNew?'Add an end user':esc(u.name)+' — end user')+'</div>'
   +(st?'<div style="background:#f4f6f9;border-radius:8px;padding:11px;margin-bottom:12px;font-size:12px;line-height:1.7">'
     +'<b>'+st.n+' live jobs</b> · '+R(st.val)
     +(st.late?' · <span style="color:#9b1c1c;font-weight:600">'+st.late+' past due</span>':'')
     +(st.noact?' · <span style="color:#c05621;font-weight:600">'+st.noact+' with no action</span>':'')
     +(u.last_notified?'<br>Last summary sent '+stampFull(u.last_notified):'<br>No summary sent yet')+'</div>':'')
   +'<div class="f2">'
   +'<div class="mfr"><label>Name <span style="color:#c53030">*</span></label><input id="euN" value="'+esc(u.name)+'" placeholder="Gerhard Venter"></div>'
   +'<div class="mfr"><label>Job title</label><input id="euT" value="'+esc(u.job_title||'')+'" placeholder="Pumps Manager"></div></div>'
   +'<div class="f2">'
   +'<div class="mfr"><label>Email <span style="color:#c53030">*</span></label><input id="euE" value="'+esc(u.email||'')+'" placeholder="gerhard@mineminerals.co.za"></div>'
   +'<div class="mfr"><label>Phone</label><input id="euP" value="'+esc(u.phone||'')+'" placeholder="066 212 2225"></div></div>'
   +'<div id="euPwrap"></div>'
   +'<div style="background:#ebf4ff;border:1px solid #bee3f8;border-radius:8px;padding:11px 13px;margin-bottom:12px">'
   +'<div style="font-size:11px;font-weight:700;color:#1e3a5f;text-transform:uppercase;letter-spacing:.06em;margin-bottom:7px">Platform access</div>'
   +'<div class="mfr" style="margin-bottom:7px"><label>Access code — leave blank for notification only</label>'
   +'<input id="euC" value="'+esc(u.access_code||'')+'" placeholder="e.g. Pumps#2026"></div>'
   +'<div style="font-size:11px;color:#2c5282;line-height:1.55">With a code they sign in with their email address '
   +'(or the part before the @) and that code. They see only their own business units, and every change they make is '
   +'time stamped against their name in the change log.</div></div>'
   +'<div class="f2">'
   +'<div class="mfr"><label>Can edit on the platform</label><select id="euCE">'
     +'<option value="1"'+(u.can_edit!==false?' selected':'')+'>Yes — may update their jobs</option>'
     +'<option value="0"'+(u.can_edit===false?' selected':'')+'>No — view only</option></select></div>'
   +'<div class="mfr"><label>Include in bulk summaries</label><select id="euNo">'
     +'<option value="1"'+(u.notify!==false?' selected':'')+'>Yes</option>'
     +'<option value="0"'+(u.notify===false?' selected':'')+'>No</option></select></div></div>'
   +'<div class="mfr"><label>Platform login they sign in with</label>'
   +'<input id="euLg" value="'+esc(u.login||'')+'" placeholder="e.g. pumpshod \u2014 leave blank if they use their own email">'
   +'<div style="font-size:11px;color:var(--muted);line-height:1.55;margin-top:4px">'
   +'Fill this in only where someone signs in with a shared role login rather than their own email. '
   +'The platform then treats that login as this person, so their units and rights apply and their '
   +'updates are recorded in their name. Move it to someone else when the role changes hands.</div></div>'
   +'<div class="mfr"><label>Supplier detail on their action sheet</label><select id="euSL">'
     +'<option value="1"'+(euSeeLines(u)?' selected':'')+'>Yes \u2014 show order lines, POs and invoice state</option>'
     +'<option value="0"'+(euSeeLines(u)?'':' selected')+'>No \u2014 MM numbers and the agreed action only</option>'
   +'</select><div style="font-size:11px;color:var(--muted);line-height:1.55;margin-top:4px">'
   +'What a supplier was paid is commercial detail. Leave this off for anyone who only needs to know '
   +'what to do and by when.</div></div>'
   +'<div class="mfr"><label>Status</label><select id="euA">'
     +'<option value="1"'+(u.active!==false?' selected':'')+'>Active</option>'
     +'<option value="0"'+(u.active===false?' selected':'')+'>Inactive — keep on file, stop assigning</option></select></div>'
   +'<div class="mfr"><label>Notes</label><textarea id="euNt" placeholder="Anything worth knowing">'+esc(u.notes||'')+'</textarea></div>'
   +'<div class="mfoot">'
   +(isNew?'':'<button class="btn" id="euDel" style="background:#fff5f5;color:#9b1c1c;border-color:#fed7d7">Remove</button>')
   +'<button class="btn" id="euCan">Cancel</button><button class="btn btn-p" id="euSav">Save</button></div>');
  euPick=euBUs(u).slice();
  document.getElementById('euPwrap').innerHTML=euPickHtml();
  euPickBind();
  document.getElementById('euCan').addEventListener('click',closeM);
  var dl=document.getElementById('euDel');
  if(dl)dl.addEventListener('click',function(){
    cfm('Remove end user','Remove '+u.name+' from the end user register? Their jobs are not affected, and the change log keeps every entry.',function(){
      dbDel('end_users','id=eq.'+id)
        .then(function(){return logAudit('end user removed','end user',u.name,(u.email||'')+' · '+euBUs(u).join(' / '));})
        .then(loadEU).then(function(){closeM();go('endusers');toast(u.name+' removed','s');})
        .catch(function(e){toast(e.message,'e');});},'Remove');});
  document.getElementById('euSav').addEventListener('click',function(){
    var b={name:gv('euN').trim(),job_title:gv('euT').trim(),email:gv('euE').trim(),
           phone:gv('euP').trim(),
           /* bus is the real list; bu and bu2 stay in step for anything still reading them */
           bus:euPick.join(', '),bu:euPick[0]||'',bu2:euPick[1]||'',
           access_code:gv('euC').trim(),can_edit:gv('euCE')==='1',
           notify:gv('euNo')==='1',active:gv('euA')==='1',notes:gv('euNt'),
           see_lines:gv('euSL')==='1',login:gv('euLg').trim().toLowerCase()};
    if(!b.name){toast('A name is needed','e');return;}
    if(!b.email){toast('An email address is needed — that is how summaries reach them','e');return;}
    if(b.bu2&&b.bu2===b.bu)b.bu2='';
    var chg=[];
    if(!isNew)['name','job_title','email','phone','bu','bu2','access_code','can_edit','notify','active'].forEach(function(k){
      var was=u[k]===undefined?'':u[k],now=b[k];
      if(String(was)!==String(now))chg.push(k.replace(/_/g,' ')+': '+(String(was)||'blank')+' → '+(String(now)||'blank'));});
    var q=isNew?dbPost('end_users',[b]):dbPatch('end_users','id=eq.'+id,b);
    q.then(function(){return logAudit(isNew?'end user added':'end user updated','end user',b.name,
        isNew?(b.email+' · '+[b.bu,b.bu2].filter(function(x){return x;}).join(' / ')
          +(b.access_code?' · platform access granted':' · notification only'))
        :(chg.join('; ')||'no field changes'));})
     .then(loadEU).then(function(){closeM();go('endusers');toast(b.name+(isNew?' added':' updated'),'s');})
     .catch(function(e){toast(e.message,'e');});});
}

/* ══════════════════ ITEM CATALOGUE ══════════════════ */
function rCatalogue(){
  var priced={},lastSup={},buys={};
  plines.forEach(function(l){
    if(!l.mm_code||!(+l.unit_price))return;
    var k=normRef(l.mm_code);
    buys[k]=(buys[k]||0)+1;
    if(!priced[k]||new Date(l.created_at)>new Date(priced[k].d)){
      priced[k]={p:+l.unit_price,d:l.created_at};lastSup[k]=l.supplier;}
  });
  var withPrice=icat.filter(function(c){return priced[normRef(c.mm_code)];}).length;
  return '<div class="kpis">'
   +'<div class="kpi cn"><div class="kpi-l">Codes</div><div class="kpi-v">'+icat.length+'</div><div class="kpi-s">Item catalogue</div></div>'
   +'<div class="kpi cg"><div class="kpi-l">With price history</div><div class="kpi-v">'+withPrice+'</div><div class="kpi-s">'+(icat.length?Math.round(withPrice/icat.length*100):0)+'%</div></div>'
   +'<div class="kpi cb"><div class="kpi-l">Never bought</div><div class="kpi-v">'+(icat.length-withPrice)+'</div><div class="kpi-s">No price yet</div></div>'
   +'<div class="kpi cgo"><div class="kpi-l">Suppliers on file</div><div class="kpi-v">'+sups.length+'</div><div class="kpi-s">'+sups.filter(function(s){return s.active;}).length+' active</div></div>'
   +'</div>'
   +'<div class="card"><div class="card-hd"><h3>Item Catalogue</h3>'
   +'<div class="card-hd-r"><button class="btn btn-sm" id="catImp">Import Excel</button>'
   +'<button class="btn btn-sm" id="catXl">Export</button>'
   +'<button class="btn btn-p btn-sm" id="catNew">+ New code</button></div></div>'
   +'<div id="catImpPane" style="display:none"><div style="border:2px dashed var(--border);border-radius:10px;padding:16px;text-align:center;margin:12px 16px;background:#fcfcfd">'
   +'<div style="font-size:13px;color:var(--navy);font-weight:600;margin-bottom:4px">Import from the Procurement Tracker</div>'
   +'<input type="file" id="catFile" accept=".xlsx,.xls,.csv" style="margin-top:7px">'
   +'<div style="font-size:11px;color:var(--muted);line-height:1.6;margin-top:7px">Needs a sheet named <b>Item Catalogue</b> with headers on row 5.<br>'
   +'Existing MM Codes are updated, new ones added. Nothing is deleted. Last price and supplier are ignored on import &mdash; they are calculated here.</div>'
   +'<div id="catImpLog" style="font-size:11px;margin-top:9px"></div></div></div>'
   +'<div class="toolbar"><input id="catQ" placeholder="Search code, description, spec or standard...">'
   +'<select id="catEl"><option value="">All cost elements</option>'
   +Object.keys(icat.reduce(function(a,c){if(c.element)a[c.element]=1;return a;},{})).sort().map(function(e){return '<option>'+esc(e)+'</option>';}).join('')
   +'</select>'
   +'<select id="catFl"><option value="">All items</option><option>Priced</option><option>Never bought</option></select></div>'
   +'<div class="tw"><table style="min-width:1500px"><thead><tr>'
   +'<th>MM Code</th><th>Short Desc</th><th>Final Description</th><th>Spec</th><th>Standard</th>'
   +'<th>Cost Element</th><th>GL</th><th>UOM</th><th class="num">kg / unit</th><th class="num">m&sup2; / unit</th>'
   +'<th class="num">Last Price</th><th>Last Supplier</th><th class="ctr">Buys</th><th>Edit</th>'
   +'</tr></thead><tbody id="catRows"><tr><td colspan="14" class="empty">Loading...</td></tr></tbody></table></div>'
   +'<div class="hint" style="font-size:11px;color:var(--muted);padding:9px 16px;background:#fcfcfd;border-top:1px solid var(--border);line-height:1.5">'
   +'<b>Last Price</b>, <b>Last Supplier</b> and <b>Buys</b> are calculated from captured procurement lines &mdash; they cannot be typed, so pricing always reflects what you actually paid.</div></div>';
}
function fCat(){
  var q=(gv('catQ')||'').toLowerCase(),el=gv('catEl'),fl=gv('catFl');
  var priced={},lastSup={},buys={};
  plines.forEach(function(l){
    if(!l.mm_code||!(+l.unit_price))return;
    var k=normRef(l.mm_code);
    buys[k]=(buys[k]||0)+1;
    if(!priced[k]||new Date(l.created_at)>new Date(priced[k].d)){
      priced[k]={p:+l.unit_price,d:l.created_at};lastSup[k]=l.supplier;}
  });
  var rows=icat.filter(function(c){
    var k=normRef(c.mm_code);
    if(el&&c.element!==el)return false;
    if(fl==='Priced'&&!priced[k])return false;
    if(fl==='Never bought'&&priced[k])return false;
    if(q&&((c.mm_code||'')+' '+(c.final_desc||'')+' '+(c.short_desc||'')+' '+(c.spec||'')+' '+(c.standard||'')).toLowerCase().indexOf(q)<0)return false;
    return true;
  }).slice(0,400);
  document.getElementById('catRows').innerHTML=rows.map(function(c){
    var k=normRef(c.mm_code),p=priced[k];
    return '<tr><td class="mono">'+esc(c.mm_code)+'</td>'
     +'<td>'+esc(c.short_desc)+'</td><td>'+esc(c.final_desc)+'</td>'
     +'<td>'+(c.spec?'<span class="badge b-inv">'+esc(c.spec)+'</span>':'')+'</td>'
     +'<td class="mono">'+esc(c.standard)+'</td>'
     +'<td>'+esc(c.element)+'</td><td class="mono">'+esc(c.gl_code)+'</td><td class="mono">'+esc(c.uom)+'</td>'
     +'<td class="num">'+(c.kg_per_unit!=null?N2(c.kg_per_unit):'')+'</td>'
     +'<td class="num">'+(c.m2_per_unit!=null?N2(c.m2_per_unit):'')+'</td>'
     +'<td class="num" style="background:#eef6fb;font-weight:600">'+(p?N2(p.p):'<span style="color:#cbd5e0">—</span>')+'</td>'
     +'<td>'+(lastSup[k]?esc(lastSup[k]):'<span style="color:#cbd5e0">—</span>')+'</td>'
     +'<td class="ctr mono">'+(buys[k]||0)+'</td>'
     +'<td><button class="btn-g catE" data-id="'+c.id+'">&#9998;</button></td></tr>';
  }).join('')||'<tr><td colspan="14" class="empty">No items match</td></tr>';
  Array.prototype.forEach.call(document.querySelectorAll('.catE'),function(b){
    b.addEventListener('click',function(){oCatItem(b.getAttribute('data-id'));});});
}
function catBind(){
  ['catQ','catEl','catFl'].forEach(function(id){
    var e=document.getElementById(id);
    if(e)e.addEventListener(id==='catQ'?'input':'change',fCat);});
  var i=document.getElementById('catImp');
  if(i)i.addEventListener('click',function(){
    var p=document.getElementById('catImpPane');p.style.display=p.style.display==='none'?'block':'none';});
  var f=document.getElementById('catFile');
  if(f)f.addEventListener('change',importCatalogue);
  var x=document.getElementById('catXl');
  if(x)x.addEventListener('click',function(){
    xlx(icat.map(function(c){return {a:c.mm_code,b:c.short_desc,c:c.final_desc,d:c.spec,e:c.standard,
      f:c.element,g:c.gl_code,h:c.uom,i:c.kg_per_unit,j:c.m2_per_unit};}),
      [{l:'MM Code',k:'a',w:16},{l:'Short Desc',k:'b',w:20},{l:'Final Description',k:'c',w:48},
       {l:'Spec',k:'d',w:14},{l:'Standard',k:'e',w:16},{l:'Element',k:'f',w:24},
       {l:'GL Code',k:'g',w:12},{l:'UOM',k:'h',w:8},{l:'kg/unit',k:'i',w:10},{l:'m2/unit',k:'j',w:10}],
      'MM_Item_Catalogue_'+td()+'.xlsx','Catalogue');});
  var n=document.getElementById('catNew');
  if(n)n.addEventListener('click',function(){oCatItem(null);});
}
function oCatItem(id){
  var c=id?icat.filter(function(x){return x.id===id;})[0]:{};
  if(!c)c={};
  openM('<div class="mtitle">'+(id?'Edit catalogue item':'New catalogue code')+'</div>'
   +'<div class="f2"><div class="mfr"><label>MM Code</label><input id="ciCode" value="'+esc(c.mm_code)+'"></div>'
   +'<div class="mfr"><label>Short description</label><input id="ciShort" value="'+esc(c.short_desc)+'"></div></div>'
   +'<div class="mfr"><label>Final description</label><input id="ciDesc" value="'+esc(c.final_desc)+'"></div>'
   +'<div class="f2"><div class="mfr"><label>Spec</label><input id="ciSpec" value="'+esc(c.spec)+'"></div>'
   +'<div class="mfr"><label>Standard</label><input id="ciStd" value="'+esc(c.standard)+'"></div></div>'
   +'<div class="f2"><div class="mfr"><label>Cost element</label><input id="ciEl" value="'+esc(c.element)+'"></div>'
   +'<div class="mfr"><label>GL code</label><input id="ciGl" value="'+esc(c.gl_code)+'"></div></div>'
   +'<div class="f2"><div class="mfr"><label>UOM</label><input id="ciUom" value="'+esc(c.uom||'EA')+'"></div>'
   +'<div class="mfr"><label>EUM</label><input id="ciEum" value="'+esc(c.eum)+'"></div></div>'
   +'<div class="f2"><div class="mfr"><label>kg per unit</label><input type="text" inputmode="decimal" step="0.001" id="ciKg" value="'+(c.kg_per_unit!=null?c.kg_per_unit:'')+'"></div>'
   +'<div class="mfr"><label>m&sup2; per unit</label><input type="text" inputmode="decimal" step="0.001" id="ciM2" value="'+(c.m2_per_unit!=null?c.m2_per_unit:'')+'"></div></div>'
   +'<div class="mfoot">'+(id?'<button class="btn btn-del" id="ciDel">Delete</button>':'')
   +'<button class="btn" id="ciCan">Cancel</button><button class="btn btn-p" id="ciSav">Save</button></div>');
  document.getElementById('ciCan').addEventListener('click',closeM);
  if(id)document.getElementById('ciDel').addEventListener('click',function(){
    cfm('Delete code','Remove '+c.mm_code+' from the catalogue? Procurement lines already captured keep their code.',function(){
      dbDel('item_catalogue','id=eq.'+id).then(function(){closeM();return loadProc();})
        .then(function(){go('catalogue');toast('Code deleted','s');});});});
  document.getElementById('ciSav').addEventListener('click',function(){
    var code=gv('ciCode').trim();
    if(!code){toast('MM Code is required','e');return;}
    var dup=icat.filter(function(x){return normRef(x.mm_code)===normRef(code)&&x.id!==id;});
    if(dup.length){toast('That MM Code already exists','e');return;}
    var b={mm_code:code,short_desc:gv('ciShort'),final_desc:gv('ciDesc'),spec:gv('ciSpec'),
      standard:gv('ciStd'),element:gv('ciEl'),gl_code:gv('ciGl'),uom:gv('ciUom'),eum:gv('ciEum'),
      kg_per_unit:gv('ciKg')===''?null:gvn('ciKg'),m2_per_unit:gv('ciM2')===''?null:gvn('ciM2')};
    (id?dbPatch('item_catalogue','id=eq.'+id,b):dbPost('item_catalogue',b))
      .then(function(){closeM();return loadProc();})
      .then(function(){go('catalogue');toast('Catalogue saved','s');})
      .catch(function(e){toast(e.message,'e');});
  });
}
function importCatalogue(ev){
  var f=ev.target.files[0];if(!f)return;
  var log=document.getElementById('catImpLog');
  log.innerHTML='<span style="color:var(--muted)">Reading '+esc(f.name)+'...</span>';
  var rd=new FileReader();
  rd.onload=function(e){
    try{
      var wb=XLSX.read(new Uint8Array(e.target.result),{type:'array'});
      var sn=wb.SheetNames.filter(function(n){return n.toLowerCase().indexOf('item')>=0&&n.toLowerCase().indexOf('cat')>=0;})[0]||wb.SheetNames[0];
      var aoa=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,defval:''});
      var hr=-1;
      for(var i=0;i<Math.min(12,aoa.length);i++){
        var row=aoa[i].map(function(x){return String(x).trim().toLowerCase();});
        if(row.indexOf('mm code')>=0){hr=i;break;}
      }
      if(hr<0){log.innerHTML='<span style="color:#9b1c1c">Could not find a header row containing "MM Code".</span>';return;}
      var H=aoa[hr].map(function(x){return String(x).trim().toLowerCase();});
      var col=function(n){return H.indexOf(n);};
      var ci={code:col('mm code'),sd:col('short description'),fd:col('final description'),
        sp:col('spec'),el:col('element'),ced:col('cost element description'),
        gl:col('gl code'),ga:col('gl account'),uom:col('uom'),eum:col('eum'),cwt:col('class wt thick'),
        std:col('standard')};
      var rows=[];
      for(var r=hr+1;r<aoa.length;r++){
        var a=aoa[r];if(!a)continue;
        var code=String(a[ci.code]==null?'':a[ci.code]).trim();
        if(!code)continue;
        var kg=null,cw=ci.cwt>=0?String(a[ci.cwt]||'').replace(/[^\d.]/g,''):'';
        if(cw&&!isNaN(parseFloat(cw)))kg=parseFloat(cw);
        rows.push({mm_code:code,
          short_desc:ci.sd>=0?String(a[ci.sd]||''):'',
          final_desc:ci.fd>=0?String(a[ci.fd]||''):'',
          spec:ci.sp>=0?String(a[ci.sp]||''):'',
          standard:ci.std>=0?String(a[ci.std]||''):'',
          element:ci.el>=0?String(a[ci.el]||''):'',
          cost_element_desc:ci.ced>=0?String(a[ci.ced]||''):'',
          gl_code:ci.gl>=0?String(a[ci.gl]||''):'',
          gl_account:ci.ga>=0?String(a[ci.ga]||''):'',
          uom:ci.uom>=0?String(a[ci.uom]||'EA'):'EA',
          eum:ci.eum>=0?String(a[ci.eum]||''):'',
          class_wt_thick:ci.cwt>=0?String(a[ci.cwt]||''):'',
          kg_per_unit:kg});
      }
      if(!rows.length){log.innerHTML='<span style="color:#9b1c1c">No rows with an MM Code found.</span>';return;}
      var have={};icat.forEach(function(c){have[normRef(c.mm_code)]=c.id;});
      var add=rows.filter(function(r){return !have[normRef(r.mm_code)];});
      var upd=rows.filter(function(r){return have[normRef(r.mm_code)];});
      log.innerHTML='<span style="color:var(--muted)">Sheet "'+esc(sn)+'": '+rows.length+' rows &middot; '
        +add.length+' new, '+upd.length+' to update. Writing...</span>';
      var chunks=[];
      for(var k=0;k<add.length;k+=400)chunks.push(add.slice(k,k+400));
      var p=Promise.resolve();
      chunks.forEach(function(c){p=p.then(function(){return dbPost('item_catalogue',c);});});
      upd.forEach(function(r){p=p.then(function(){
        return dbPatch('item_catalogue','id=eq.'+have[normRef(r.mm_code)],r);});});
      p.then(function(){return loadProc();})
       .then(function(){
         log.innerHTML='<span style="color:#276749;font-weight:600">Done &mdash; '+add.length+' added, '+upd.length+' updated.</span>';
         go('catalogue');toast('Catalogue imported','s');})
       .catch(function(err){log.innerHTML='<span style="color:#9b1c1c">'+esc(err.message)+'</span>';});
    }catch(err){log.innerHTML='<span style="color:#9b1c1c">Could not read that file: '+esc(err.message)+'</span>';}
  };
  rd.readAsArrayBuffer(f);
}

/* ══════════════════ SUPPLIER DATABASE ══════════════════ */
function supSpend(name){
  return plines.filter(function(l){return (l.supplier||'')===name;})
    .reduce(function(a,l){return a+lineTotal(l);},0);
}
function supOnTime(name){
  var d=plines.filter(function(l){return (l.supplier||'')===name&&l.actual_delivery&&l.eta_original;});
  if(!d.length)return null;
  var ok=d.filter(function(l){return new Date(l.actual_delivery)<=new Date(l.eta_original);}).length;
  return ok/d.length;
}
function supBlocked(s){return !s.active||String(s.verification_status||'').indexOf('Suspended')>=0;}
function riskBadge(r){
  var m={'Low Risk':'b-done','Medium Risk':'b-prog','High Risk':'b-lost'};
  return r?'<span class="badge '+(m[r]||'b-open')+'">'+esc(r.replace(' Risk',''))+'</span>':'';
}
function verBadge(v){
  if(!v)return '';
  if(v.indexOf('Suspended')>=0)return '<span class="badge b-lost">Suspended</span>';
  if(v.indexOf('Fully')>=0)return '<span class="badge b-done">Fully verified</span>';
  return '<span class="badge b-prog">'+esc(v)+'</span>';
}
function relBar(v){
  if(v==null||!+v)return '<span style="color:#cbd5e0">—</span>';
  var pct=Math.round(+v*(+v<=1?100:1)),c=pct>=90?'#38a169':pct>=75?'#d69e2e':'#c53030';
  return '<div style="display:flex;align-items:center;gap:6px;justify-content:flex-end">'
   +'<div style="width:38px;height:5px;background:#edf2f7;border-radius:3px;overflow:hidden">'
   +'<i style="display:block;height:100%;width:'+Math.min(100,pct)+'%;background:'+c+'"></i></div>'
   +'<span class="mono" style="color:'+c+';font-weight:600">'+pct+'%</span></div>';
}
function rSuppliers(){
  var act=sups.filter(function(s){return s.active;}).length;
  var susp=sups.filter(function(s){return String(s.verification_status||'').indexOf('Suspended')>=0;}).length;
  var hi=sups.filter(function(s){return s.risk_level==='High Risk';}).length;
  return '<div class="kpis">'
   +'<div class="kpi cn"><div class="kpi-l">Suppliers</div><div class="kpi-v">'+sups.length+'</div></div>'
   +'<div class="kpi cg"><div class="kpi-l">Active</div><div class="kpi-v">'+act+'</div><div class="kpi-s">'+(sups.length?Math.round(act/sups.length*100):0)+'%</div></div>'
   +'<div class="kpi cr"><div class="kpi-l">Suspended</div><div class="kpi-v">'+susp+'</div><div class="kpi-s">Blocked from new lines</div></div>'
   +'<div class="kpi ca"><div class="kpi-l">High risk</div><div class="kpi-v">'+hi+'</div></div>'
   +'</div>'
   +'<div class="card"><div class="card-hd"><h3>Supplier database</h3>'
   +'<div class="card-hd-r"><button class="btn btn-sm" id="supImp">Import Excel</button>'
   +'<button class="btn btn-sm" id="supXl">Export</button>'
   +'<button class="btn btn-p btn-sm" id="supNew">+ New supplier</button></div></div>'
   +'<div id="supImpPane" style="display:none"><div style="border:2px dashed var(--border);border-radius:10px;padding:16px;text-align:center;margin:12px 16px;background:#fcfcfd">'
   +'<div style="font-size:13px;color:var(--navy);font-weight:600;margin-bottom:4px">Import from the Procurement Tracker</div>'
   +'<input type="file" id="supFile" accept=".xlsx,.xls,.csv" style="margin-top:7px">'
   +'<div style="font-size:11px;color:var(--muted);line-height:1.6;margin-top:7px">Needs a sheet named <b>Supplier Database</b>. Existing names are updated, new ones added.<br>'
   +'Spend, on-time and ageing are ignored on import &mdash; they are calculated from the ledger.</div>'
   +'<div id="supImpLog" style="font-size:11px;margin-top:9px"></div></div></div>'
   +'<div class="toolbar"><input id="supQ" placeholder="Search name, city, contact or commodity...">'
   +'<select id="supAct"><option value="">All accounts</option><option>Active</option><option>Inactive</option></select>'
   +'<select id="supCat"><option value="">All categories</option>'
   +Object.keys(sups.reduce(function(a,s){if(s.material_category)a[s.material_category]=1;return a;},{})).sort().map(function(e){return '<option>'+esc(e)+'</option>';}).join('')
   +'</select>'
   +'<select id="supRisk"><option value="">All risk levels</option><option>Low Risk</option><option>Medium Risk</option><option>High Risk</option></select></div>'
   +'<div class="tw"><table style="min-width:1420px"><thead><tr>'
   +'<th>Supplier</th><th class="ctr">Account</th><th>Terms</th><th class="num">Days</th>'
   +'<th>City</th><th>Contact</th><th>Category</th><th>BEE</th><th class="ctr">Risk</th>'
   +'<th class="num">Reliability</th><th>Verification</th><th class="num">Spend</th><th class="num">On time</th><th>Edit</th>'
   +'</tr></thead><tbody id="supRows"><tr><td colspan="14" class="empty">Loading...</td></tr></tbody></table></div>'
   +'<div class="hint" style="font-size:11px;color:var(--muted);padding:9px 16px;background:#fcfcfd;border-top:1px solid var(--border);line-height:1.5">'
   +'<b>Spend</b> and <b>On time</b> are calculated from captured procurement lines. A supplier that is inactive or suspended is blocked from being picked on a new line.</div></div>';
}
function fSup(){
  var q=(gv('supQ')||'').toLowerCase(),ac=gv('supAct'),ct=gv('supCat'),rk=gv('supRisk');
  var rows=sups.filter(function(s){
    if(ac==='Active'&&!s.active)return false;
    if(ac==='Inactive'&&s.active)return false;
    if(ct&&s.material_category!==ct)return false;
    if(rk&&s.risk_level!==rk)return false;
    if(q&&((s.name||'')+' '+(s.city||'')+' '+(s.contact_person||'')+' '+(s.material_category||'')+' '+(s.core_commodities||'')).toLowerCase().indexOf(q)<0)return false;
    return true;
  }).sort(function(a,b){return (a.name||'')<(b.name||'')?-1:1;}).slice(0,400);
  document.getElementById('supRows').innerHTML=rows.map(function(s){
    var sp=supSpend(s.name),ot=supOnTime(s.name);
    return '<tr><td style="font-weight:500">'+esc(s.name)+'</td>'
     +'<td class="ctr">'+(s.active?'<span class="badge b-done">Active</span>':'<span class="badge b-open">Inactive</span>')+'</td>'
     +'<td>'+esc(s.terms)+'</td><td class="num">'+(s.terms_days||0)+'</td>'
     +'<td>'+esc(s.city)+'</td><td>'+esc(s.contact_person)+'</td>'
     +'<td>'+esc(s.material_category)+'</td><td class="mono">'+esc(s.bee_level)+'</td>'
     +'<td class="ctr">'+riskBadge(s.risk_level)+'</td>'
     +'<td class="num">'+relBar(s.reliability)+'</td>'
     +'<td>'+verBadge(s.verification_status)+'</td>'
     +'<td class="num">'+(sp?R(sp):'<span style="color:#cbd5e0">—</span>')+'</td>'
     +'<td class="num">'+(ot!=null?Math.round(ot*100)+'%':'<span style="color:#cbd5e0">—</span>')+'</td>'
     +'<td><button class="btn-g supE" data-id="'+s.id+'">&#9998;</button></td></tr>';
  }).join('')||'<tr><td colspan="14" class="empty">No suppliers match</td></tr>';
  Array.prototype.forEach.call(document.querySelectorAll('.supE'),function(b){
    b.addEventListener('click',function(){oSupplier(b.getAttribute('data-id'));});});
}
function supBind(){
  ['supQ','supAct','supCat','supRisk'].forEach(function(id){
    var e=document.getElementById(id);
    if(e)e.addEventListener(id==='supQ'?'input':'change',fSup);});
  var i=document.getElementById('supImp');
  if(i)i.addEventListener('click',function(){
    var p=document.getElementById('supImpPane');p.style.display=p.style.display==='none'?'block':'none';});
  var f=document.getElementById('supFile');
  if(f)f.addEventListener('change',importSuppliers);
  var n=document.getElementById('supNew');
  if(n)n.addEventListener('click',function(){oSupplier(null);});
  var x=document.getElementById('supXl');
  if(x)x.addEventListener('click',function(){
    xlx(sups.map(function(s){return {a:s.name,b:s.active?'YES':'NO',c:s.terms,d:s.terms_days,
      e:s.city,f:s.contact_person,g:s.phone,h:s.email,i:s.material_category,j:s.risk_level,
      k:s.verification_status,l:supSpend(s.name)};}),
      [{l:'Supplier',k:'a',w:34},{l:'Active',k:'b',w:8},{l:'Terms',k:'c',w:12},{l:'Days',k:'d',w:7},
       {l:'City',k:'e',w:18},{l:'Contact',k:'f',w:20},{l:'Phone',k:'g',w:16},{l:'Email',k:'h',w:26},
       {l:'Category',k:'i',w:30},{l:'Risk',k:'j',w:14},{l:'Verification',k:'k',w:26},{l:'Spend',k:'l',w:14}],
      'MM_Suppliers_'+td()+'.xlsx','Suppliers');});
}
function oSupplier(id){
  var s=id?sups.filter(function(x){return x.id===id;})[0]:{};
  if(!s)s={};
  var sp=supSpend(s.name||''),ot=supOnTime(s.name||'');
  openM('<div class="mtitle">'+(id?esc(s.name):'New supplier')+'</div>'
   +'<div class="mfr"><label>Supplier name</label><input id="sNm" value="'+esc(s.name)+'"></div>'
   +'<div class="f2"><div class="mfr"><label>Account active</label><select id="sAct">'
     +'<option value="1"'+(s.active!==false?' selected':'')+'>Yes</option>'
     +'<option value="0"'+(s.active===false?' selected':'')+'>No</option></select></div>'
   +'<div class="mfr"><label>Payment terms</label><input id="sTm" value="'+esc(s.terms)+'"></div></div>'
   +'<div class="f2"><div class="mfr"><label>Terms days</label><input type="text" inputmode="decimal" id="sTd" value="'+(s.terms_days||0)+'"></div>'
   +'<div class="mfr"><label>Geographic class</label><input id="sGeo" value="'+esc(s.geo_class)+'"></div></div>'
   +'<div class="f2"><div class="mfr"><label>City / town</label><input id="sCity" value="'+esc(s.city)+'"></div>'
   +'<div class="mfr"><label>Province</label><input id="sProv" value="'+esc(s.province)+'"></div></div>'
   +'<div class="mfr"><label>Street address</label><input id="sStr" value="'+esc(s.street)+'"></div>'
   +'<div class="f2"><div class="mfr"><label>Contact person</label><input id="sCp" value="'+esc(s.contact_person)+'"></div>'
   +'<div class="mfr"><label>Contact number</label><input id="sPh" value="'+esc(s.phone)+'"></div></div>'
   +'<div class="f2"><div class="mfr"><label>Email</label><input id="sEm" value="'+esc(s.email)+'"></div>'
   +'<div class="mfr"><label>Website</label><input id="sWeb" value="'+esc(s.website)+'"></div></div>'
   +'<div class="f2"><div class="mfr"><label>VAT registered</label><input id="sVr" value="'+esc(s.vat_reg)+'"></div>'
   +'<div class="mfr"><label>VAT number</label><input id="sVn" value="'+esc(s.vat_no)+'"></div></div>'
   +'<div class="f2"><div class="mfr"><label>CIPC reg no</label><input id="sCr" value="'+esc(s.cipc_reg)+'"></div>'
   +'<div class="mfr"><label>BEE status level</label><input id="sBee" value="'+esc(s.bee_level)+'"></div></div>'
   +'<div class="f2"><div class="mfr"><label>Bank</label><input id="sBank" value="'+esc(s.bank)+'"></div>'
   +'<div class="mfr"><label>Branch code</label><input id="sBr" value="'+esc(s.branch_code)+'"></div></div>'
   +'<div class="mfr"><label>Material category</label><input id="sMc" value="'+esc(s.material_category)+'"></div>'
   +'<div class="mfr"><label>Core commodities</label><input id="sCc" value="'+esc(s.core_commodities)+'"></div>'
   +'<div class="f2"><div class="mfr"><label>Risk level</label><select id="sRl">'
     +['','Low Risk','Medium Risk','High Risk'].map(function(r){return '<option'+(s.risk_level===r?' selected':'')+'>'+r+'</option>';}).join('')
     +'</select></div>'
   +'<div class="mfr"><label>Verification status</label><select id="sVs">'
     +['','Fully Verified','Verified (Transactional)','Not Yet Verified','Suspended / Re-Audit Required']
       .map(function(r){return '<option'+(s.verification_status===r?' selected':'')+'>'+r+'</option>';}).join('')
     +'</select></div></div>'
   +'<div class="mfr"><label>Reliability (0 to 1)</label><input type="text" inputmode="decimal" step="0.001" id="sRel" value="'+(s.reliability||'')+'"></div>'
   +(id?'<div style="background:#f4f6f9;border-radius:8px;padding:11px;margin-bottom:11px;font-size:11px;line-height:1.7;color:var(--muted)">'
     +'<b style="color:var(--navy)">Calculated from the ledger:</b><br>Spend '+R(sp)
     +' &nbsp;·&nbsp; On time '+(ot!=null?Math.round(ot*100)+'%':'no deliveries yet')
     +' &nbsp;·&nbsp; '+plines.filter(function(l){return l.supplier===s.name;}).length+' lines</div>':'')
   +'<div class="mfoot">'+(id?'<button class="btn btn-del" id="sDel">Delete</button>':'')
   +'<button class="btn" id="sCan">Cancel</button><button class="btn btn-p" id="sSav">Save supplier</button></div>');
  document.getElementById('sCan').addEventListener('click',closeM);
  if(id)document.getElementById('sDel').addEventListener('click',function(){
    cfm('Delete supplier','Remove '+s.name+'? Lines already captured keep the name.',function(){
      dbDel('suppliers','id=eq.'+id).then(function(){closeM();return loadProc();})
        .then(function(){go('suppliers');toast('Supplier deleted','s');});});});
  document.getElementById('sSav').addEventListener('click',function(){
    var nm=gv('sNm').trim();
    if(!nm){toast('Supplier name is required','e');return;}
    var b={name:nm,active:gv('sAct')==='1',terms:gv('sTm'),terms_days:gvn('sTd'),
      geo_class:gv('sGeo'),city:gv('sCity'),province:gv('sProv'),street:gv('sStr'),
      contact_person:gv('sCp'),phone:gv('sPh'),email:gv('sEm'),website:gv('sWeb'),
      vat_reg:gv('sVr'),vat_no:gv('sVn'),cipc_reg:gv('sCr'),bee_level:gv('sBee'),
      bank:gv('sBank'),branch_code:gv('sBr'),material_category:gv('sMc'),core_commodities:gv('sCc'),
      risk_level:gv('sRl'),verification_status:gv('sVs'),reliability:gvn('sRel')};
    (id?dbPatch('suppliers','id=eq.'+id,b):dbPost('suppliers',b))
      .then(function(){closeM();return loadProc();})
      .then(function(){go('suppliers');toast('Supplier saved','s');})
      .catch(function(e){toast(e.message,'e');});
  });
}
function importSuppliers(ev){
  var f=ev.target.files[0];if(!f)return;
  var log=document.getElementById('supImpLog');
  log.innerHTML='<span style="color:var(--muted)">Reading '+esc(f.name)+'...</span>';
  var rd=new FileReader();
  rd.onload=function(e){
    try{
      var wb=XLSX.read(new Uint8Array(e.target.result),{type:'array'});
      var sn=wb.SheetNames.filter(function(n){return n.toLowerCase().indexOf('supplier')>=0;})[0]||wb.SheetNames[0];
      var aoa=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,defval:''});
      var hr=-1;
      for(var i=0;i<Math.min(20,aoa.length);i++){
        var row=aoa[i].map(function(x){return String(x).trim().toLowerCase();});
        if(row.indexOf('supplier name')>=0){hr=i;break;}
      }
      if(hr<0){log.innerHTML='<span style="color:#9b1c1c">Could not find a header row containing "Supplier Name".</span>';return;}
      var H=aoa[hr].map(function(x){return String(x).trim().toLowerCase();});
      var c=function(n){return H.indexOf(n);};
      var g=function(a,i){return i>=0?String(a[i]==null?'':a[i]).trim():'';};
      var rows=[];
      for(var r=hr+1;r<aoa.length;r++){
        var a=aoa[r];if(!a)continue;
        var nm=g(a,c('supplier name'));if(!nm)continue;
        var rel=g(a,c('reliability rating'));
        rows.push({name:nm,
          active:/^y/i.test(g(a,c('account active'))),
          terms:g(a,c('payment terms')),terms_days:parseInt(g(a,c('terms days')))||0,
          geo_class:g(a,c('geographic class')),street:g(a,c('street address')),
          city:g(a,c('city town')),province:g(a,c('province')),postal:g(a,c('postal code')),
          phone:g(a,c('contact number')),email:g(a,c('email address')),website:g(a,c('website')),
          contact_person:g(a,c('contact person')),director:g(a,c('director details')),
          director_contact:g(a,c('director contact')),director_email:g(a,c('director email')),
          ownership:g(a,c('ownership structure')),cipc_date:g(a,c('cipc date')),cipc_reg:g(a,c('cipc reg no')),
          vat_reg:g(a,c('vat registered')),vat_no:g(a,c('vat number')),
          bee_level:g(a,c('bee status level')),bee_category:g(a,c('bbbee category')),
          bee_issue:g(a,c('bee issue date')),bee_expiry:g(a,c('bee expiry date')),
          bank:g(a,c('bank')),acc_no:g(a,c('account number')),branch_code:g(a,c('branch code')),
          core_commodities:g(a,c('core commodities')),material_category:g(a,c('material category')),
          risk_level:g(a,c('risk level')),
          reliability:rel&&!isNaN(parseFloat(rel))?parseFloat(rel):0,
          verification_status:g(a,c('verification status'))});
      }
      if(!rows.length){log.innerHTML='<span style="color:#9b1c1c">No supplier rows found.</span>';return;}
      var have={};sups.forEach(function(s){have[String(s.name).trim().toUpperCase()]=s.id;});
      var add=rows.filter(function(r){return !have[r.name.toUpperCase()];});
      var upd=rows.filter(function(r){return have[r.name.toUpperCase()];});
      log.innerHTML='<span style="color:var(--muted)">Sheet "'+esc(sn)+'": '+rows.length+' rows &middot; '
       +add.length+' new, '+upd.length+' to update. Writing...</span>';
      var chunks=[];
      for(var k=0;k<add.length;k+=300)chunks.push(add.slice(k,k+300));
      var p=Promise.resolve();
      chunks.forEach(function(ch){p=p.then(function(){return dbPost('suppliers',ch);});});
      upd.forEach(function(r){p=p.then(function(){
        return dbPatch('suppliers','id=eq.'+have[r.name.toUpperCase()],r);});});
      p.then(function(){return loadProc();})
       .then(function(){
         log.innerHTML='<span style="color:#276749;font-weight:600">Done &mdash; '+add.length+' added, '+upd.length+' updated.</span>';
         go('suppliers');toast('Suppliers imported','s');})
       .catch(function(err){log.innerHTML='<span style="color:#9b1c1c">'+esc(err.message)+'</span>';});
    }catch(err){log.innerHTML='<span style="color:#9b1c1c">Could not read that file: '+esc(err.message)+'</span>';}
  };
  rd.readAsArrayBuffer(f);
}

/* ══════════════════ JOB VIEW ══════════════════ */
var jobFrom='orders';
function findLead(ref){
  for(var i=0;i<leads.length;i++){if(sameRef(leads[i].ref,ref))return leads[i];}
  return null;
}
/* a job is at quote stage until it reaches the Order Book. Costing happens
   at quote stage; procurement only once the order is real. */
function jobStage(ref){return findOrder(ref)?'order':'lead';}
/* the order if it exists, otherwise the lead it is still quoting as */
function jobParty(ref){return findOrder(ref)||findLead(ref)||{};}
/* a draft's totals are not stored until it is submitted, so work them out live */
/* at quote stage the costing sheet IS the quote, so the lead's value follows it */
function syncQuoteValue(){
  if(!curJob||jobStage(curJob)!=='lead')return Promise.resolve();
  var ld=findLead(curJob);
  if(!ld||!ld.id)return Promise.resolve();
  var sh=curSheet();
  if(!sh)return Promise.resolve();
  var v=Math.round(sheetTotals(sh).sell*100)/100;
  if(!(v>0))return Promise.resolve();
  if(Math.abs((+ld.quote_val||0)-v)<0.01)return Promise.resolve();
  ld.quote_val=v;
  return dbPatch('leads','id=eq.'+ld.id,{quote_val:v}).catch(function(){});
}
function csSaved(){
  return loadProc().then(syncQuoteValue).then(function(){go('job');});
}
/* a line may carry its own divisor; otherwise it follows the sheet */
function lineMK(l,sh){
  var m=+((l&&l.markup)||0);
  if(m>0&&m<1)return m;
  return +(sh&&sh.markup)||0.8;
}
function sheetTotals(sh){
  var out={cost:0,sell:0,sav:0,lines:0,picked:0};
  if(!sh)return out;
  sheetLines(sh.id).forEach(function(l){
    var MK=lineMK(l,sh);
    out.lines++;
    var q=l.quotes||[],vals=q.map(function(x){return +x.p;}).filter(function(x){return x>0;});
    var pk=q.filter(function(x){return x.s===l.picked;})[0];
    if(!pk||!(+pk.p))return;
    out.picked++;
    var up=+pk.p,lt=up*(+l.qty||0);
    out.cost+=lt;out.sell+=lt/MK;
    if(vals.length)out.sav+=(Math.max.apply(null,vals)-up)*(+l.qty||0);
  });
  return out;
}
function jobPanes(ref){
  return jobStage(ref)==='lead'
    ? [['cost','Quote comparison','Costing Sheet']]
    : [['ledger','What we actually bought','Procurement Ledger'],
       ['pack','Scanned documents','Procurement Pack']];
}
function openJob(ref,from){
  curJob=ref;
  jobFrom=from||'orders';
  var P=jobPanes(ref);
  jobPaneCur=P[0][0];
  csCur=null;
  go('job');
}

function rJob(){
  if(!curJob)return '<div class="empty">No job selected</div>';
  var stage=jobStage(curJob),isLead=(stage==='lead');
  var ld=findLead(curJob)||{};
  var o=findOrder(curJob)||{};
  var cl=o.client||ld.client||'', bu=o.bu||ld.bu||'';
  var L=jobLines(curJob),D=jobDocs(curJob),S=jobSheets(curJob);
  var committed=L.reduce(function(a,l){return a+lineTotal(l);},0);
  var back=(jobFrom==='leads'||isLead)?'leads':'orders';
  var h='<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:11px">'
   +'<button class="btn btn-sm" id="jBack">&larr; '+(back==='leads'?'New Business':'Order Book')+'</button>'
   +'<span class="mono" style="font-size:18px;font-weight:500;color:var(--navy)">'+esc(curJob)+'</span>'
   +'<span style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.07em;padding:3px 8px;border-radius:4px;'
   +(isLead?'background:#fffbeb;color:#92400e">Quote stage':'background:#ebf4ff;color:#1e3a5f">Order')+'</span>'
   +'<span style="font-size:12px;color:var(--muted)">'+esc(cl)
   +' &nbsp;·&nbsp; <b style="color:var(--text)">'+esc(bu)+'</b>'
   +(isLead&&ld.quote_due?' &nbsp;·&nbsp; Quote due <b style="color:var(--text)">'+fd(ld.quote_due)+'</b>':'')
   +(!isLead&&o.client_po?' &nbsp;·&nbsp; PO <b style="color:var(--text)">'+esc(o.client_po)+'</b>':'')
   +(!isLead&&o.due?' &nbsp;·&nbsp; Due <b style="color:var(--text)">'+fd(o.due)+'</b>':'')
   +'</span></div>';

  var PANES=jobPanes(curJob);
  if(!PANES.some(function(x){return x[0]===jobPaneCur;}))jobPaneCur=PANES[0][0];
  if(PANES.length>1)
    h+='<div style="display:flex;margin-bottom:12px;background:#fff;border:1px solid var(--border);border-radius:10px;overflow:hidden;flex-wrap:wrap">'
     +PANES.map(function(p){var on=(jobPaneCur===p[0]);
       return '<button class="jpane" data-p="'+p[0]+'" style="flex:1;min-width:150px;padding:9px 14px;border:none;border-right:1px solid var(--border);cursor:pointer;text-align:left;font-family:inherit;background:'+(on?'var(--navy)':'#fff')+'">'
        +'<span style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.07em;display:block;color:'+(on?'rgba(255,255,255,.6)':'var(--muted)')+'">'+p[1]+'</span>'
        +'<span style="font-size:12px;font-weight:600;display:block;margin-top:2px;color:'+(on?'#fff':'var(--navy)')+'">'+p[2]+'</span></button>';}).join('')
     +'</div>';

  if(isLead){
    var sub=S.filter(function(x){return x.status==='Submitted';});
    var latest=curSheet();
    var tt=sheetTotals(latest);
    var qv=tt.sell>0?tt.sell:(+ld.quote_val||0);
    var fromSheet=(tt.sell>0);
    var marg=tt.sell>0?Math.round((tt.sell-tt.cost)/tt.sell*100):0;
    h+='<div class="kpis">'
     +'<div class="kpi cgo"><div class="kpi-l">Quoted value</div><div class="kpi-v">'
       +(qv?R(qv):'<span style="font-size:14px;color:#a0aec0">not set</span>')+'</div>'
       +'<div class="kpi-s">'+(fromSheet?'From the costing sheet &middot; excl. VAT'
          :qv?'Set on New Business &middot; excl. VAT':'Price a line and it fills in')+'</div></div>'
     +'<div class="kpi cb"><div class="kpi-l">Costed sell</div><div class="kpi-v">'+R(tt.sell)+'</div>'
       +'<div class="kpi-s">'+(latest?'Rev '+latest.rev+' &middot; '+marg+'% margin':'No sheet yet')+'</div></div>'
     +'<div class="kpi cn"><div class="kpi-l">Costed buy</div><div class="kpi-v">'+R(tt.cost)+'</div>'
       +'<div class="kpi-s">'+(tt.lines?tt.picked+' of '+tt.lines+' lines priced':'Cheapest quoted')+'</div></div>'
     +'<div class="kpi '+(sub.length?'cg':'ca')+'"><div class="kpi-l">Revisions</div>'
       +'<div class="kpi-v">'+S.length+'</div>'
       +'<div class="kpi-s">'+sub.length+' submitted'
       +(tt.lines&&tt.picked<tt.lines?' &middot; '+(tt.lines-tt.picked)+' line'+((tt.lines-tt.picked)===1?'':'s')+' unpriced':'')
       +'</div></div>'
     +'</div>';
  }else{
    h+='<div class="kpis">'
     +'<div class="kpi cgo"><div class="kpi-l">Order value</div><div class="kpi-v">'+R(o.order_val||0)+'</div><div class="kpi-s">Excl. VAT</div></div>'
     +'<div class="kpi cb"><div class="kpi-l">Committed</div><div class="kpi-v">'+R(committed)+'</div><div class="kpi-s">'+L.length+' procurement lines</div></div>'
     +'<div class="kpi cn"><div class="kpi-l">Costing sheets</div><div class="kpi-v">'+S.length+'</div><div class="kpi-s">'+(S.length?'From quote stage \u00b7 rev '+S[0].rev:'None were done')+'</div></div>'
     +'<div class="kpi '+(D.length?'cg':'cr')+'"><div class="kpi-l">Documents</div><div class="kpi-v">'+D.length+'</div><div class="kpi-s">Scanned to the pack</div></div>'
     +'</div>';
  }

  if(jobPaneCur==='cost')h+=rCostPane();
  else if(jobPaneCur==='ledger')h+=rLedgerPane();
  else h+=rCostRecord()+rPackPane();
  return h;
}
function jobBind(){
  var b=document.getElementById('jBack');
  if(b)b.addEventListener('click',function(){
    go((jobFrom==='leads'||jobStage(curJob)==='lead')?'leads':'orders');});

  Array.prototype.forEach.call(document.querySelectorAll('.jpane'),function(x){
    x.addEventListener('click',function(){jobPaneCur=x.getAttribute('data-p');go('job');});});
  if(jobPaneCur==='cost'){costBind();setTimeout(syncQuoteValue,0);}
  if(jobPaneCur==='ledger')ledgerBind();
  if(jobPaneCur==='pack')packBind();
}

/* ---------- COSTING SHEET ---------- */
function curSheet(){
  var S=jobSheets(curJob);
  if(csCur){var m=S.filter(function(s){return s.id===csCur;});if(m.length)return m[0];}
  return S.length?S[0]:null;
}
function rCostPane(){
  var sh=curSheet(),S=jobSheets(curJob),PARTY=jobParty(curJob);
  var h='';
  if(!sh){
    h+='<div class="card"><div class="card-hd"><h3>Costing sheet</h3></div>'
     +'<div style="padding:26px;text-align:center">'
     +'<div style="font-size:13px;color:var(--muted);margin-bottom:13px;line-height:1.6">No costing sheet for this job yet.<br>'
     +'Start one to compare supplier quotes before anything is bought.</div>'
     +'<button class="btn btn-p" id="csNew">Start a costing sheet</button></div></div>';
    return h;
  }
  var SUP=sh.suppliers||[],CL=sheetLines(sh.id),MK=+sh.markup||0.8;
  var cost=0,sell=0,sav=0,noPick=0,used={},suptot=SUP.map(function(){return 0;});
  CL.forEach(function(l){
    var q=l.quotes||[],vals=q.map(function(x){return +x.p;}).filter(function(x){return x>0;});
    q.forEach(function(x){if(+x.p>0&&x.s<suptot.length)suptot[x.s]+=(+x.p)*(+l.qty||0);});
    var pk=q.filter(function(x){return x.s===l.picked;})[0];
    if(!pk||!(+pk.p)){noPick++;return;}
    var up=+pk.p,lt=up*(+l.qty||0);
    cost+=lt;sell+=lt/lineMK(l,sh);
    if(vals.length)sav+=(Math.max.apply(null,vals)-up)*(+l.qty||0);
    if(SUP[l.picked])used[SUP[l.picked].n]=1;
  });
  var prof=sell-cost,marg=sell>0?prof/sell*100:0;
  var locked=(sh.status==='Submitted');

  h+='<div class="card"><div class="card-hd"><h3>Costing sheet</h3><div class="card-hd-r">'
   +(S.length>1?'<select id="csPick" style="font-size:11px;padding:3px 8px;border:1px solid var(--border);border-radius:6px">'
     +S.map(function(x){return '<option value="'+x.id+'"'+(x.id===sh.id?' selected':'')+'>Rev '+x.rev+' · '+x.status+'</option>';}).join('')+'</select>':'')
   +'<span style="font-size:11px;color:var(--muted)">Rev '+sh.rev+' · '+esc(sh.prepared_by||'')+'</span>'
   +(locked?'<span class="badge b-done">Submitted</span>':'<span class="badge b-prog">Draft</span>')
   +'<button class="btn btn-sm" id="csSup">+ Supplier</button>'
   +'<button class="btn btn-sm" id="csRow">+ Item</button>'
   +'<button class="btn btn-sm" id="csPdf">PDF</button>'
   +'<button class="btn btn-sm" id="csXl">Excel</button></div></div>';

  h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(168px,1fr));border-bottom:1px solid var(--border)">'
   +'<div style="padding:9px 15px;border-right:1px solid var(--border)"><div class="kpi-l">Job Nr</div><div class="mono" style="font-size:12px;font-weight:600;color:var(--navy)">'+esc(curJob)+'</div></div>'
   +'<div style="padding:9px 15px;border-right:1px solid var(--border)"><div class="kpi-l">Client</div><div style="font-size:12px;font-weight:500">'
     +(esc(sh.client||PARTY.client||'')||'<span style="color:#cbd5e0">not set</span>')+'</div></div>'
   +'<div style="padding:9px 15px;border-right:1px solid var(--border)"><div class="kpi-l">Business unit</div><div style="font-size:12px;font-weight:500">'
     +(esc(PARTY.bu||'')||'<span style="color:#cbd5e0">not set</span>')+'</div></div>'
   +'<div style="padding:9px 15px;border-right:1px solid var(--border);grid-column:span 2"><div class="kpi-l">Description</div><div style="font-size:12px;font-weight:500">'
     +(esc(sh.descr||PARTY.type||'')||'<span style="color:#cbd5e0">not set</span>')+'</div></div>'
   +'<div style="padding:9px 15px"><div class="kpi-l">Markup divisor</div>'
   +'<div style="display:flex;align-items:center;gap:7px"><input id="csMk" value="'+MK+'" style="width:58px;font-family:var(--mono);font-size:12px;padding:3px 7px;border:1px solid var(--border);border-radius:6px;text-align:center"'+(locked?' disabled':'')+'>'
   +'<span style="font-size:10px;color:var(--muted)">= '+Math.round((1/MK-1)*100)+'% markup · '+Math.round((1-MK)*100)+'% margin</span></div></div></div>';

  // table
  var w=620+SUP.length*170;
  h+='<div class="tw"><table style="min-width:'+w+'px"><thead><tr>'
   +'<th rowspan="2" style="vertical-align:bottom;min-width:210px">Description</th>'
   +'<th rowspan="2" class="num" style="vertical-align:bottom">Qty</th>';
  SUP.forEach(function(s,i){
    h+='<th colspan="2" style="text-align:center;border-left:2px solid #fff;background:#2E74B5;color:#fff">'
     +'<button class="csSupHd" data-i="'+i+'" style="background:none;border:none;color:#fff;font-family:inherit;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;cursor:pointer;width:100%;line-height:1.3">'
     +esc(s.n)+'<span style="display:block;font-size:9px;font-weight:400;opacity:.8;text-transform:none;letter-spacing:0">'
     +(s.ref?esc(s.ref)+(s.date?' · '+fd(s.date):''):'no quote ref')+'</span></button>'
     +(locked?'':'<button class="csSupX" data-i="'+i+'" title="Remove '+esc(s.n)+' and all its prices from this sheet" '
       +'style="position:absolute;top:3px;right:5px;background:none;border:none;color:#fff;opacity:.55;cursor:pointer;font-size:13px;line-height:1;padding:2px 4px">&times;</button>')
     +'</th>';});
  h+='<th rowspan="2" class="num" style="vertical-align:bottom;background:#29ABE2;color:#fff">MM Cost /item</th>'
   +'<th rowspan="2" class="num" style="vertical-align:bottom;background:#29ABE2;color:#fff">MM Total Cost</th>'
   +'<th rowspan="2" class="num" style="vertical-align:bottom;background:#c8a45a;color:#fff">Selling /item</th>'
   +'<th rowspan="2" class="num" style="vertical-align:bottom;background:#c8a45a;color:#fff">Selling Total</th>'
   +'<th rowspan="2" style="vertical-align:bottom;background:#c8a45a;color:#fff;font-size:9px;min-width:66px">Margin</th>'
   +'<th rowspan="2" style="vertical-align:bottom"></th></tr><tr>';
  SUP.forEach(function(s,i){
    h+='<th class="num" style="border-left:2px solid #fff;background:#2E74B5;color:#fff;font-size:9px">Price</th>'
     +'<th style="text-align:center;background:#2E74B5;color:#fff;font-size:9px;min-width:70px">ETA</th>';});
  h+='</tr></thead><tbody>';

  CL.forEach(function(l){
    var q=l.quotes||[],vals=q.map(function(x){return +x.p;}).filter(function(x){return x>0;});
    var lo=vals.length?Math.min.apply(null,vals):null;
    h+='<tr><td><input class="csD" data-id="'+l.id+'" value="'+esc(l.descr)+'" style="width:100%;border:1px solid transparent;background:none;font-size:12px;padding:3px 5px;border-radius:4px"'+(locked?' disabled':'')+'></td>'
     +'<td class="num"><input class="csQ" data-id="'+l.id+'" value="'+(+l.qty||0)+'" style="width:48px;border:1px solid transparent;background:none;font-family:var(--mono);font-size:11px;padding:3px 5px;text-align:right;border-radius:4px"'+(locked?' disabled':'')+'></td>';
    SUP.forEach(function(s,si){
      var cell=q.filter(function(x){return x.s===si;})[0];
      var v=(cell&&+cell.p>0)?+cell.p:null;
      var win=(v!=null&&v===lo&&vals.length>1);
      h+='<td style="border-left:2px solid var(--border)'
       +(l.picked===si?';background:#eaf2fa;box-shadow:inset 0 0 0 1px #bcd6ec':win?';background:#f0fff4':'')+'">'
       +'<div style="display:flex;align-items:center;gap:6px">'
       +'<input type="checkbox" class="csTick" data-id="'+l.id+'" data-s="'+si+'"'+(l.picked===si?' checked':'')
         +(locked||v==null?' disabled':'')+' title="Use this supplier for this item"'
         +' style="flex:0 0 auto;width:15px;height:15px;cursor:'+(locked||v==null?'default':'pointer')+';accent-color:#1F4D78'+(v==null?';opacity:.3':'')+'">'
       +'<input class="csP" data-id="'+l.id+'" data-s="'+si+'" value="'+(v!=null?N2(v):'')+'" style="flex:1;min-width:0;border:1px solid transparent;background:none;font-family:var(--mono);font-size:11px;padding:3px 5px;text-align:right;border-radius:4px'+(l.picked===si?';font-weight:700;color:#1F4D78':win?';font-weight:700;color:#276749':'')+'"'+(locked?' disabled':'')+'>'
       +'</div>'
       +'</td><td style="padding:0;min-width:70px'+(win?';background:#f0fff4':'')+'">'
       +'<input class="csE" data-id="'+l.id+'" data-s="'+si+'" value="'+esc(cell&&cell.e?cell.e:'')+'" placeholder="'+esc(s.eta||'ETA')+'" '
       +'style="width:100%;border:1px solid transparent;background:none;font-size:10.5px;padding:4px 5px;text-align:center;border-radius:4px;color:var(--text)"'
       +(locked?' disabled':'')+'>'
       +'</td>';
    });
    var pk=q.filter(function(x){return x.s===l.picked;})[0],up=pk?+pk.p:null;
    var lt=up!=null?up*(+l.qty||0):null;
    h+='<td class="num" style="background:#eef6fb;font-weight:600">'+(up!=null?N2(up):'<span style="color:#cbd5e0">—</span>')+'</td>'
     +'<td class="num" style="background:#eef6fb;font-weight:600">'+(lt!=null?N2(lt):'<span style="color:#cbd5e0">—</span>')+'</td>'
     +'<td class="num" style="background:#fffdf5;color:#7c5c1e">'+(up!=null?N2(up/lineMK(l,sh)):'')+'</td>'
     +'<td class="num" style="background:#fffdf5;color:#7c5c1e">'+(lt!=null?N2(lt/lineMK(l,sh)):'')+'</td>'
     +'<td style="padding:0;background:#fffdf5;min-width:66px">'
       +'<input class="csMkL" data-id="'+l.id+'" value="'+(l.markup?(+l.markup):'')+'" placeholder="'+MK+'" title="Leave blank to follow the sheet divisor of '+MK+'" '
       +'style="width:100%;border:1px solid transparent;background:none;font-family:var(--mono);font-size:10.5px;padding:3px 5px;text-align:center;border-radius:4px;'
       +(l.markup?'font-weight:700;color:#7c5c1e':'color:var(--muted)')+'"'+(locked?' disabled':'')+'>'
       +'<span style="display:block;text-align:center;font-size:8.5px;color:#a89668;margin-top:-2px">'+Math.round((1-lineMK(l,sh))*100)+'%</span>'
       +'</td>'
     +'<td>'+(locked?'':'<button class="btn-g csDel" data-id="'+l.id+'">&times;</button>')+'</td></tr>';
  });
  if(!CL.length)h+='<tr><td colspan="'+(7+SUP.length*2)+'" class="empty">No items yet — use + Item</td></tr>';
  h+='<tr style="background:#fafbfc;font-weight:600"><td colspan="2" class="num" style="border-top:2px solid var(--border)">Totals if all from one supplier &rarr;</td>';
  SUP.forEach(function(s,i){h+='<td class="num" style="border-top:2px solid var(--border);border-left:2px solid var(--border)">'+(suptot[i]?N2(suptot[i]):'')+'</td><td style="border-top:2px solid var(--border)"></td>';});
  h+='<td style="border-top:2px solid var(--border)"></td><td class="num" style="border-top:2px solid var(--border);background:#eef6fb">'+N2(cost)+'</td>'
   +'<td style="border-top:2px solid var(--border)"></td><td class="num" style="border-top:2px solid var(--border);background:#fffdf5">'+N2(sell)+'</td>'
   +'<td style="border-top:2px solid var(--border)"></td></tr>';
  h+='</tbody></table></div>';

  if(noPick)h+='<div style="background:#fff5f5;border:1px solid #fed7d7;color:#9b1c1c;border-radius:6px;padding:10px 13px;margin:11px 16px;font-size:12px;line-height:1.55">'
   +'<b>'+noPick+' line'+(noPick===1?'':'s')+' with no price picked.</b> Excluded from the cost total, so the margin shown covers only what has been quoted.</div>';

  h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));border-top:1px solid var(--border)">'
   +['MM Cost excl.|'+R(cost)+'|#3182ce|From the picked supplier on each line',
     'MM Selling excl.|'+R(sell)+'|#c8a45a|Cost ÷ '+MK,
     'Profit excl.|'+R(prof)+'|#38a169|',
     'Margin|'+marg.toFixed(1)+'%|#805ad5|',
     'Saving vs highest|'+R(sav)+'|#38a169|Banked on submit']
    .map(function(x){var p=x.split('|');
      return '<div style="padding:12px 15px;border-right:1px solid var(--border);border-top:3px solid '+p[2]+'">'
       +'<div class="kpi-l">'+p[0]+'</div><div class="kpi-v">'+p[1]+'</div>'
       +(p[3]?'<div class="kpi-s">'+p[3]+'</div>':'')+'</div>';}).join('')
   +'</div>';
  h+='<div class="hint" style="font-size:11px;color:var(--muted);padding:9px 16px;background:#fcfcfd;border-top:1px solid var(--border);line-height:1.5">'
   +'<b>MM Cost per item</b> is never typed — it is the price of whichever supplier is picked on that line.</div></div>';

  if(!locked){
    h+='<div class="card"><div class="card-hd"><h3>Submit this costing sheet</h3></div>'
     +'<div style="background:#f0fff4;border:1px solid #c6f6d5;color:#276749;border-radius:6px;padding:10px 13px;margin:11px 16px;font-size:12px;line-height:1.55">'
     +'<b>'+(CL.length-noPick)+' of '+CL.length+' lines priced</b> across '+Object.keys(used).length+' supplier'+(Object.keys(used).length===1?'':'s')
     +'. Cost '+R(cost)+', selling '+R(sell)+' at '+marg.toFixed(1)+'% margin.</div>'
     +'<div style="padding:0 16px 14px;display:flex;gap:8px;flex-wrap:wrap">'
     +'<button class="btn btn-p" id="csSubmit" style="background:#276749;border-color:#276749">Submit &amp; lock revision</button>'
     +'<button class="btn" id="csDelSheet" style="color:#9b1c1c;border-color:#fed7d7">Delete draft</button></div>'
     +'<div class="hint" style="font-size:11px;color:var(--muted);padding:9px 16px;background:#fcfcfd;border-top:1px solid var(--border);line-height:1.5">'
     +'Submitting locks the revision and banks the saving. It does <b>not</b> create procurement lines — what you actually buy is captured separately.</div></div>';
  }else{
    h+='<div class="card"><div class="card-hd"><h3>Revision '+sh.rev+' is submitted</h3>'
     +'<div class="card-hd-r"><button class="btn btn-p btn-sm" id="csRevise">Start revision '+(sh.rev+1)+'</button></div></div>'
     +'<div class="hint" style="font-size:11px;color:var(--muted);padding:11px 16px;line-height:1.5">'
     +'Locked on '+(sh.submitted_at?fd(String(sh.submitted_at).split('T')[0]):'')+'. A new revision copies these lines and quotes so you can change them without losing the record.</div></div>';
  }

  if(S.length){
    h+='<div class="card"><div class="card-hd"><h3>Filed costing sheets</h3></div>'
     +'<div class="tw"><table><thead><tr><th>Revision</th><th>Status</th><th>Submitted</th><th>By</th>'
     +'<th class="num">Cost excl.</th><th class="num">Selling excl.</th><th class="num">Margin</th><th class="num">Saving</th><th>Actions</th></tr></thead><tbody>'
     +S.map(function(x){
        var m=(+x.total_sell>0)?((+x.total_sell-+x.total_cost)/+x.total_sell*100).toFixed(1)+'%':'—';
        return '<tr><td><span class="badge '+(x.status==='Submitted'?'b-done':'b-prog')+'">Rev '+x.rev+'</span></td>'
         +'<td>'+esc(x.status)+'</td>'
         +'<td class="mono">'+(x.submitted_at?fd(String(x.submitted_at).split('T')[0]):'—')+'</td>'
         +'<td>'+esc(x.prepared_by)+'</td>'
         +'<td class="num">'+N2(x.total_cost)+'</td><td class="num">'+N2(x.total_sell)+'</td>'
         +'<td class="num">'+m+'</td>'
         +'<td class="num" style="color:#276749">'+(+x.total_saving?N2(x.total_saving):'—')+'</td>'
         +'<td><button class="btn btn-sm csOpen" data-id="'+x.id+'">Open</button> '
         +'<button class="btn btn-sm csPdfRow" data-id="'+x.id+'">PDF</button></td></tr>';}).join('')
     +'</tbody></table></div></div>';
  }
  return h;
}
function costBind(){
  var n=document.getElementById('csNew');
  if(n)n.addEventListener('click',newSheet);
  var sh=curSheet();if(!sh)return;
  var p=document.getElementById('csPick');
  if(p)p.addEventListener('change',function(){csCur=p.value;go('job');});
  var sb=document.getElementById('csSup');
  if(sb)sb.addEventListener('click',supPicker);
  var rb=document.getElementById('csRow');
  if(rb)rb.addEventListener('click',addSheetLine);
  var mk=document.getElementById('csMk');
  if(mk)mk.addEventListener('change',function(){
    var v=parseFloat(mk.value);
    if(isNaN(v)||v<=0||v>=1){mk.value=sh.markup;return;}
    dbPatch('costing_sheets','id=eq.'+sh.id,{markup:v}).then(csSaved);});
  Array.prototype.forEach.call(document.querySelectorAll('.csSupX'),function(b){
    b.addEventListener('click',function(e){e.stopPropagation();removeSheetSupplier(+b.getAttribute('data-i'));});});
  Array.prototype.forEach.call(document.querySelectorAll('.csSupHd'),function(b){
    b.addEventListener('click',function(){editSheetSupplier(+b.getAttribute('data-i'));});});
  Array.prototype.forEach.call(document.querySelectorAll('.csP'),function(inp){
    inp.addEventListener('change',function(){
      var id=inp.getAttribute('data-id'),si=+inp.getAttribute('data-s');
      var l=clines.filter(function(x){return x.id===id;})[0];if(!l)return;
      var v=parseFloat(String(inp.value).replace(/[^\d.\-]/g,''));
      var prev=(l.quotes||[]).filter(function(x){return x.s===si;})[0];
      var keepE=prev&&prev.e?prev.e:'';
      var q=(l.quotes||[]).filter(function(x){return x.s!==si;});
      if(!isNaN(v)&&v>0)q.push({s:si,p:v,e:keepE});
      else if(keepE)q.push({s:si,p:0,e:keepE});
      var body={quotes:q};
      if(isNaN(v)&&l.picked===si)body.picked=-1;
      if(!isNaN(v)&&v>0&&(l.picked==null||l.picked<0))body.picked=si;
      dbPatch('costing_lines','id=eq.'+id,body).then(csSaved);});});
  Array.prototype.forEach.call(document.querySelectorAll('.csMkL'),function(inp){
    inp.addEventListener('change',function(){
      var id=inp.getAttribute('data-id'),raw=String(inp.value||'').trim();
      if(raw===''){dbPatch('costing_lines','id=eq.'+id,{markup:null}).then(csSaved);return;}
      var v=parseFloat(raw.replace(',','.'));
      /* 20 and 0.2 both mean a 20% margin */
      if(v>1&&v<100)v=1-v/100;
      if(isNaN(v)||v<=0||v>=1){toast('Enter a divisor between 0 and 1, or a margin like 20','e');
        inp.value=inp.getAttribute('data-was')||'';return;}
      dbPatch('costing_lines','id=eq.'+id,{markup:Math.round(v*10000)/10000}).then(csSaved);});});
  Array.prototype.forEach.call(document.querySelectorAll('.csTick'),function(cb){
    cb.addEventListener('change',function(){
      var id=cb.getAttribute('data-id'),si=+cb.getAttribute('data-s');
      dbPatch('costing_lines','id=eq.'+id,{picked:cb.checked?si:-1}).then(csSaved);});});
  Array.prototype.forEach.call(document.querySelectorAll('.csE'),function(inp){
    inp.addEventListener('change',function(){
      var id=inp.getAttribute('data-id'),si=+inp.getAttribute('data-s');
      var l=clines.filter(function(x){return x.id===id;})[0];if(!l)return;
      var e=String(inp.value||'').trim();
      var prev=(l.quotes||[]).filter(function(x){return x.s===si;})[0];
      var q=(l.quotes||[]).filter(function(x){return x.s!==si;});
      if(prev)q.push({s:si,p:+prev.p||0,e:e});
      else if(e)q.push({s:si,p:0,e:e});
      dbPatch('costing_lines','id=eq.'+id,{quotes:q})
        .then(csSaved);});});
  Array.prototype.forEach.call(document.querySelectorAll('.csD'),function(inp){
    inp.addEventListener('change',function(){
      dbPatch('costing_lines','id=eq.'+inp.getAttribute('data-id'),{descr:inp.value})
        .then(loadProc);});});
  Array.prototype.forEach.call(document.querySelectorAll('.csQ'),function(inp){
    inp.addEventListener('change',function(){
      dbPatch('costing_lines','id=eq.'+inp.getAttribute('data-id'),{qty:num(inp.value)||0})
        .then(csSaved);});});
  Array.prototype.forEach.call(document.querySelectorAll('.csDel'),function(b){
    b.addEventListener('click',function(){
      dbDel('costing_lines','id=eq.'+b.getAttribute('data-id')).then(csSaved);});});
  var sub=document.getElementById('csSubmit');
  if(sub)sub.addEventListener('click',submitSheet);
  var dl=document.getElementById('csDelSheet');
  if(dl)dl.addEventListener('click',function(){
    cfm('Delete draft','Delete costing sheet revision '+sh.rev+' and its lines?',function(){
      dbDel('costing_lines','sheet_id=eq.'+sh.id)
        .then(function(){return dbDel('costing_sheets','id=eq.'+sh.id);})
        .then(function(){csCur=null;return loadProc();}).then(function(){go('job');toast('Draft deleted','s');});});});
  var rv=document.getElementById('csRevise');
  if(rv)rv.addEventListener('click',reviseSheet);
  var pdf=document.getElementById('csPdf');
  if(pdf)pdf.addEventListener('click',function(){printCosting(sh.id);});
  Array.prototype.forEach.call(document.querySelectorAll('.csPdfRow'),function(b){
    b.addEventListener('click',function(){printCosting(b.getAttribute('data-id'));});});
  Array.prototype.forEach.call(document.querySelectorAll('.csOpen'),function(b){
    b.addEventListener('click',function(){csCur=b.getAttribute('data-id');go('job');});});
  var xl=document.getElementById('csXl');
  if(xl)xl.addEventListener('click',function(){exportCosting(sh.id);});
}
function newSheet(){
  var o=jobParty(curJob);
  var S=jobSheets(curJob);
  dbPost('costing_sheets',{job_ref:curJob,rev:(S.length?Math.max.apply(null,S.map(function(x){return +x.rev||0;}))+1:1),
    status:'Draft',client:o.client||'',descr:o.type||'',markup:0.8,suppliers:[],
    prepared_by:cUser?cUser.name:''})
   .then(function(r){csCur=r&&r[0]?r[0].id:null;return loadProc();})
   .then(function(){go('job');toast('Costing sheet started','s');})
   .catch(function(e){toast(e.message,'e');});
}
function reviseSheet(){
  var sh=curSheet(),CL=sheetLines(sh.id);
  var S=jobSheets(curJob);
  dbPost('costing_sheets',{job_ref:curJob,rev:Math.max.apply(null,S.map(function(x){return +x.rev||0;}))+1,
    status:'Draft',client:sh.client,descr:sh.descr,markup:sh.markup,suppliers:sh.suppliers,
    prepared_by:cUser?cUser.name:''})
   .then(function(r){
     var nid=r[0].id;csCur=nid;
     if(!CL.length)return;
     return dbPost('costing_lines',CL.map(function(l){
       return {sheet_id:nid,seq:l.seq,mm_code:l.mm_code,descr:l.descr,qty:l.qty,quotes:l.quotes,picked:l.picked};}));})
   .then(loadProc).then(function(){go('job');toast('New revision started','s');})
   .catch(function(e){toast(e.message,'e');});
}
function submitSheet(){
  var sh=curSheet(),SUP=sh.suppliers||[],CL=sheetLines(sh.id),MK=+sh.markup||0.8;
  var cost=0,sell=0,sav=0,prices=[];
  CL.forEach(function(l){
    var q=l.quotes||[],vals=q.map(function(x){return +x.p;}).filter(function(x){return x>0;});
    var pk=q.filter(function(x){return x.s===l.picked;})[0];
    if(!pk||!(+pk.p))return;
    var up=+pk.p,lt=up*(+l.qty||0);
    cost+=lt;sell+=lt/lineMK(l,sh);
    if(vals.length)sav+=(Math.max.apply(null,vals)-up)*(+l.qty||0);
    if(l.mm_code)prices.push({code:l.mm_code,price:up,sup:SUP[l.picked]?SUP[l.picked].n:''});
  });
  cfm('Submit costing sheet',
    'Lock revision '+sh.rev+' at cost '+R(cost)+', selling '+R(sell)+' and saving '+R(sav)+'? It cannot be edited afterwards — a new revision copies it instead.',
    function(){
      dbPatch('costing_sheets','id=eq.'+sh.id,{status:'Submitted',submitted_at:new Date().toISOString(),
        total_cost:cost,total_sell:sell,total_saving:sav,prepared_by:sh.prepared_by||(cUser?cUser.name:'')})
       .then(loadProc).then(syncQuoteValue)
       .then(function(){go('job');toast('Costing sheet submitted \u00b7 quote value set to '+R(sell),'s');})
       .catch(function(e){toast(e.message,'e');});
    },'Submit');
}
function removeSheetSupplier(i){
  var sh=curSheet(),SUP=(sh.suppliers||[]).slice(),su=SUP[i];
  if(!su)return;
  var CL=sheetLines(sh.id);
  var used=CL.filter(function(l){return l.picked===i;}).length;
  cfm('Remove '+su.n,
    'Remove '+su.n+' and all its prices from this sheet?'
     +(used?' <b>'+used+' line'+(used===1?' is':'s are')+' currently costed against them</b> and will be left unpriced until you tick another supplier.':''),
    function(){
      SUP.splice(i,1);
      var p=dbPatch('costing_sheets','id=eq.'+sh.id,{suppliers:SUP});
      CL.forEach(function(l){
        var q=(l.quotes||[]).filter(function(x){return x.s!==i;})
          .map(function(x){return {s:x.s>i?x.s-1:x.s,p:x.p,e:x.e};});
        var pick=l.picked===i?-1:(l.picked>i?l.picked-1:l.picked);
        p=p.then(function(){return dbPatch('costing_lines','id=eq.'+l.id,{quotes:q,picked:pick});});});
      p.then(function(){return logAudit('supplier removed','costing',sh.job_ref,su.n+' removed from rev '+sh.rev);})
       .then(function(){closeM();return csSaved();})
       .then(function(){toast(su.n+' removed from the sheet','s');});},
    'Remove '+su.n);
}
function editSheetSupplier(i){
  var sh=curSheet(),SUP=(sh.suppliers||[]).slice(),s=SUP[i]||{};
  openM('<div class="mtitle">Quote header — '+esc(s.n)+'</div>'
   +'<div style="background:#f4f6f9;border-radius:8px;padding:10px;margin-bottom:12px;font-size:11px;color:var(--muted);line-height:1.6">'
   +'Captured once for the whole quote. Every line picked from '+esc(s.n)+' inherits these details on the PDF.</div>'
   +'<div class="f2"><div class="mfr"><label>Quote reference</label><input id="qRef" value="'+esc(s.ref)+'"></div>'
   +'<div class="mfr"><label>Quote date</label><input type="date" id="qDate" value="'+esc(s.date)+'"></div></div>'
   +'<div class="f2"><div class="mfr"><label>Payment terms</label><input id="qTerms" value="'+esc(s.terms)+'"></div>'
   +'<div class="mfr"><label>Quoted ETA</label><input id="qEta" value="'+esc(s.eta)+'"></div></div>'
   +'<div class="mfoot"><button class="btn btn-del" id="qDel">Remove column</button>'
   +'<button class="btn" id="qCan">Cancel</button><button class="btn btn-p" id="qSav">Save</button></div>');
  document.getElementById('qCan').addEventListener('click',closeM);
  document.getElementById('qDel').addEventListener('click',function(){removeSheetSupplier(i);});
  document.getElementById('qSav').addEventListener('click',function(){
    SUP[i]={n:s.n,ref:gv('qRef'),date:gv('qDate'),terms:gv('qTerms'),eta:gv('qEta')};
    dbPatch('costing_sheets','id=eq.'+sh.id,{suppliers:SUP})
      .then(function(){closeM();return loadProc();}).then(function(){go('job');});});
}
function supPicker(){
  var sh=curSheet(),SUP=sh.suppliers||[];
  var have={};SUP.forEach(function(s){have[String(s.n).toUpperCase()]=1;});
  var render=function(q){
    var list=sups.filter(function(s){
      if(have[String(s.name).toUpperCase()])return false;
      if(q&&((s.name||'')+' '+(s.city||'')+' '+(s.material_category||'')).toLowerCase().indexOf(q.toLowerCase())<0)return false;
      return true;}).sort(function(a,b){
        var ab=supBlocked(a)?1:0,bb=supBlocked(b)?1:0;
        if(ab!==bb)return ab-bb;return (a.name||'')<(b.name||'')?-1:1;}).slice(0,25);
    return list.map(function(s){
      var bl=supBlocked(s);
      return '<tr'+(bl?' style="background:#fff9f9"':'')+'><td><div style="font-weight:500">'+esc(s.name)+'</div>'
       +'<div style="font-size:10px;color:var(--muted)">'+esc(s.city)+(s.material_category?' · '+esc(s.material_category):'')+'</div></td>'
       +'<td class="mono">'+esc(s.terms)+'</td><td class="ctr">'+riskBadge(s.risk_level)+'</td>'
       +'<td class="num mono">'+(s.reliability?Math.round(s.reliability*100)+'%':'—')+'</td>'
       +'<td>'+(bl?'<span class="badge b-lost" title="'+esc(s.verification_status||'Inactive')+'">Blocked</span>'
                  :'<button class="btn btn-sm spAdd" data-n="'+esc(s.name)+'" data-t="'+esc(s.terms)+'">Add</button>')+'</td></tr>';
    }).join('')||'<tr><td colspan="5" class="empty">No suppliers match</td></tr>';
  };
  openM('<div class="mtitle">Add a supplier column</div>'
   +'<div class="mfr"><label>Search the supplier database ('+sups.length+' on file)</label><input id="spQ" placeholder="Name, city or commodity"></div>'
   +'<div class="tw" style="max-height:330px;overflow-y:auto;border:1px solid var(--border);border-radius:8px">'
   +'<table><thead><tr><th>Supplier</th><th>Terms</th><th class="ctr">Risk</th><th class="num">Rel.</th><th></th></tr></thead>'
   +'<tbody id="spRows">'+render('')+'</tbody></table></div>'
   +'<div style="background:#f4f6f9;border-radius:8px;padding:10px;margin-top:11px;font-size:11px;color:var(--muted);line-height:1.6">'
   +'Suppliers that are inactive or suspended show as <b>Blocked</b> and cannot be added. Change that on the Suppliers tab if the account should be live again.</div>'
   +'<div class="mfoot"><button class="btn" id="spCan">Close</button></div>');
  var bind=function(){
    Array.prototype.forEach.call(document.querySelectorAll('.spAdd'),function(b){
      b.addEventListener('click',function(){
        SUP.push({n:b.getAttribute('data-n'),ref:'',date:'',terms:b.getAttribute('data-t'),eta:''});
        dbPatch('costing_sheets','id=eq.'+sh.id,{suppliers:SUP})
          .then(function(){closeM();return loadProc();}).then(function(){go('job');});});});
  };
  bind();
  document.getElementById('spCan').addEventListener('click',closeM);
  document.getElementById('spQ').addEventListener('input',function(){
    document.getElementById('spRows').innerHTML=render(this.value);bind();});
}
function addSheetLine(){
  var sh=curSheet(),CL=sheetLines(sh.id);
  catPicker(function(it){
    dbPost('costing_lines',{sheet_id:sh.id,seq:CL.length+1,
      mm_code:it?it.mm_code:'',descr:it?(it.final_desc||it.short_desc):'New item',qty:1,quotes:[],picked:-1})
     .then(function(){closeM();return loadProc();}).then(function(){go('job');});
  });
}
function catPicker(cb){
  var render=function(q){
    var list=icat.filter(function(c){
      if(!q)return true;
      return ((c.mm_code||'')+' '+(c.final_desc||'')+' '+(c.short_desc||'')+' '+(c.spec||'')).toLowerCase().indexOf(q.toLowerCase())>=0;
    });
    var total=list.length;
    list=list.slice(0,60);
    window._cpTotal=total;
    var last={};
    plines.forEach(function(l){if(l.mm_code&&+l.unit_price)last[normRef(l.mm_code)]={p:+l.unit_price,s:l.supplier};});
    /* The code is the thing you are choosing, so clicking it is the way to
       choose it, and the whole row answers too. Two columns instead of five:
       the five used to run 900px wide inside a 450px box, so the spec and the
       last price were off the right-hand edge where nobody saw them. */
    return list.map(function(c){
      var lp=last[normRef(c.mm_code)];
      return '<tr class="cpAdd" data-id="'+c.id+'" style="cursor:pointer">'
       +'<td style="padding:8px 11px">'
       +'<div class="mono" style="color:var(--navy);font-weight:600;'
       +'text-decoration:underline;text-underline-offset:2px">'+esc(c.mm_code)+'</div>'
       +'<div style="font-size:11.5px;color:#4A5560;line-height:1.45">'
       +esc(c.final_desc||c.short_desc)+'</div>'
       +(c.spec?'<div class="mono" style="font-size:10px;color:#8A94A0">'+esc(c.spec)+'</div>':'')
       +'</td>'
       +'<td style="padding:8px 11px;text-align:right;white-space:nowrap;vertical-align:top">'
       +(lp?'<div class="dnum" style="font-weight:600;color:#1F4D78">'+N2(lp.p)+'</div>'
            +'<div style="font-size:10px;color:#8A94A0;max-width:150px;overflow:hidden;'
            +'text-overflow:ellipsis">'+esc(lp.s)+'</div>'
          :'<span style="font-size:11px;color:#B8C0C8">not bought yet</span>')
       +'</td></tr>';}).join('')
      ||'<tr><td colspan="2" class="empty">No items match</td></tr>';
  };
  var foot=function(){
    var t=window._cpTotal||0;
    return t>60?'<div style="font-size:11px;color:var(--muted);padding:7px 2px">Showing the first 60 of '+t+' matches — type more to narrow it down.</div>':'';
  };
  openM('<div class="mtitle">Pick from the item catalogue</div>'
   +'<div class="mfr"><label>Search ('+icat.length+' codes)</label>'
   +'<input id="cpQ" placeholder="Code, description or spec"></div>'
   +'<div style="font-size:11px;color:var(--muted);margin:-6px 0 9px">Click a code to use it.</div>'
   +'<div class="tw tw-compact" style="max-height:330px;overflow-y:auto;'
   +'border:1px solid var(--border);border-radius:8px">'
   +'<table style="width:100%"><thead><tr>'
   +'<th style="padding:7px 11px">Code and description</th>'
   +'<th style="padding:7px 11px;text-align:right">Last paid</th></tr></thead>'
   +'<tbody id="cpRows">'+render('')+'</tbody></table></div>'
   +'<div id="cpFoot">'+foot()+'</div>'
   +'<div class="mfoot"><button class="btn" id="cpBlank">Add without a code</button>'
   +'<button class="btn" id="cpCan">Cancel</button></div>',620);
  var bind=function(){
    Array.prototype.forEach.call(document.querySelectorAll('.cpAdd'),function(b){
      b.addEventListener('click',function(){
        cb(icat.filter(function(x){return x.id===b.getAttribute('data-id');})[0]);});});};
  bind();
  document.getElementById('cpCan').addEventListener('click',closeM);
  document.getElementById('cpBlank').addEventListener('click',function(){cb(null);});
  document.getElementById('cpQ').addEventListener('input',function(){
    document.getElementById('cpRows').innerHTML=render(this.value);
    document.getElementById('cpFoot').innerHTML=foot();bind();});
}

/* ---------- PROCUREMENT LEDGER ---------- */
function rLedgerPane(){
  var L=jobLines(curJob),D=jobDocs(curJob);
  var tot=L.reduce(function(a,l){return a+lineTotal(l);},0);
  var h='<div class="card"><div class="card-hd"><h3>Procurement lines</h3>'
   +'<div class="card-hd-r"><span style="font-size:11px;color:var(--muted)">Captured by hand — independent of the costing sheet</span>'
   +'<button class="btn btn-sm" id="plXl">Excel</button>'
   +'<button class="btn btn-p btn-sm" id="plAdd">+ Add line</button></div></div>'
   +'<div class="tw"><table style="min-width:1420px"><thead><tr>'
   +'<th>#</th><th>Material Code</th><th>Description</th><th class="num">Qty</th><th>Supplier</th>'
   +'<th>Quote Ref</th><th class="num">Unit Price</th><th class="num">Line Total</th>'
   +'<th>PO No</th><th>PO Date</th><th>ETA</th><th>Actual</th><th class="ctr">Docs</th><th>Stage</th><th>Status</th>'
   +'</tr></thead><tbody>';
  L.forEach(function(l){
    var nd=D.filter(function(d){return d.line_id===l.id;}).length;
    var st=plStage(l),stt=plStatus(l);
    var late=(!l.actual_delivery&&l.eta&&dd(l.eta)<0);
    h+='<tr class="plRow" data-id="'+l.id+'" style="cursor:pointer">'
     +'<td class="mono">'+(l.seq||'')+'</td>'
     +'<td><span class="mono" style="color:var(--navy);font-weight:600;text-decoration:underline;text-underline-offset:2px">'
       +(l.mm_code?esc(l.mm_code):'open')+'</span></td>'
     +'<td>'+esc(l.descr)+'</td><td class="num">'+(+l.qty||0)+'</td>'
     +'<td>'+esc(l.supplier)+'</td><td class="mono">'+esc(l.quote_ref)+'</td>'
     +'<td class="num">'+N2(l.unit_price)+'</td><td class="num" style="font-weight:600">'+N2(lineTotal(l))+'</td>'
     +'<td class="mono">'+(l.po_no?esc(l.po_no):'<span style="color:#cbd5e0">to capture</span>')+'</td>'
     +'<td class="mono">'+fd(l.po_date)+'</td>'
     +'<td class="mono"'+(late?' style="color:#c53030;font-weight:600"':'')+'>'+fd(l.eta)+'</td>'
     +'<td class="mono">'+fd(l.actual_delivery)+'</td>'
     +'<td class="ctr"><span class="badge '+(nd?'b-done':'b-lost')+'">'+nd+'</span></td>'
     +'<td>'+pipe7(st,late)+'</td><td>'+plBadge(stt)+'</td></tr>';
  });
  if(!L.length)h+='<tr><td colspan="15" class="empty">No procurement lines yet — use + Add line</td></tr>';
  else h+='<tr style="background:#fafbfc;font-weight:600"><td colspan="7" class="num" style="border-top:2px solid var(--border)">Committed on this job &rarr;</td>'
   +'<td class="num" style="border-top:2px solid var(--border)">'+N2(tot)+'</td><td colspan="7" style="border-top:2px solid var(--border)"></td></tr>';
  h+='</tbody></table></div>'
   +'<div class="hint" style="font-size:11px;color:var(--muted);padding:9px 16px;background:#fcfcfd;border-top:1px solid var(--border);line-height:1.5">'
   +'<b>Stage bar:</b> Quote · IR · PO · Cert · Delivery · Invoice · Payment. Click the <b>material code</b> (or anywhere on the line) to open the capture drawer and scan documents against each stage. '
   +'One order covering several codes only needs capturing once &mdash; use <b>Duplicate</b> in the drawer and change the code, the quantity and the price.</div></div>';
  return h;
}
function ledgerBind(){
  var a=document.getElementById('plAdd');
  if(a)a.addEventListener('click',function(){
    catPicker(function(it){
      var L=jobLines(curJob);
      dbPost('procurement_lines',{job_ref:curJob,seq:L.length+1,
        mm_code:it?it.mm_code:'',descr:it?(it.final_desc||it.short_desc):'',
        cost_element:it?it.element:'',uom:it?it.uom:'EA',qty:1,status:'Quoting'})
       .then(function(r){closeM();return loadProc().then(function(){
          if(r&&r[0])oPLine(r[0].id);else go('job');});});
    });});
  Array.prototype.forEach.call(document.querySelectorAll('.plRow'),function(tr){
    tr.addEventListener('click',function(){oPLine(tr.getAttribute('data-id'));});});
  var x=document.getElementById('plXl');
  if(x)x.addEventListener('click',function(){
    xlx(jobLines(curJob).map(function(l){return {a:l.seq,b:l.mm_code,c:l.descr,d:l.qty,e:l.supplier,
      f:l.quote_ref,g:+l.unit_price||0,h:lineTotal(l),i:l.po_no,j:l.po_date||'',k:l.eta||'',
      l:l.actual_delivery||'',m:plStatus(l)};}),
      [{l:'#',k:'a',w:5},{l:'Code',k:'b',w:16},{l:'Description',k:'c',w:44},{l:'Qty',k:'d',w:8},
       {l:'Supplier',k:'e',w:28},{l:'Quote Ref',k:'f',w:16},{l:'Unit Price',k:'g',w:13},
       {l:'Line Total',k:'h',w:14},{l:'PO No',k:'i',w:13},{l:'PO Date',k:'j',w:12},
       {l:'ETA',k:'k',w:12},{l:'Actual',k:'l',w:12},{l:'Status',k:'m',w:13}],
      'MM_Procurement_'+curJob+'.xlsx','Lines');});
}
function oPLine(id){
  var l=plines.filter(function(x){return x.id===id;})[0];
  if(!l)return;
  var st=plStage(l);
  var stg=function(n,title,sum,body,open){
    var state=n<st?'done':(n===st?'cur':'');
    var col=state==='done'?'#38a169':(state==='cur'?'#c8a45a':'#e2e8f0');
    var fg=state?'#fff':'var(--muted)';
    return '<div class="pstg'+(open?' open':'')+'" style="border:1px solid var(--border);border-radius:10px;margin-bottom:9px;overflow:hidden">'
     +'<div class="pstgh" style="padding:9px 13px;background:#fafbfc;display:flex;align-items:center;gap:9px;cursor:pointer">'
     +'<span style="width:19px;height:19px;border-radius:50%;background:'+col+';color:'+fg+';font-size:10px;font-weight:700;display:flex;align-items:center;justify-content:center;flex:0 0 auto">'+(state==='done'?'&#10003;':n)+'</span>'
     +'<span style="font-size:12px;font-weight:600;color:var(--navy);flex:1">'+title+'</span>'
     +'<span class="mono" style="font-size:10px;color:var(--muted)">'+sum+'</span>'
     +'<span style="color:var(--muted);font-size:11px">&rsaquo;</span></div>'
     +'<div class="pstgb" style="padding:12px 13px;display:'+(open?'block':'none')+'">'+body+'</div></div>';
  };
  var f=function(lb,id2,v,ty,ro){
    /* a numeric field keeps the numeric keypad but stays plain text, so a rate
       typed South African style (1 250,00) is not thrown away by the browser */
    var at=(ty==='number')?'type="text" inputmode="decimal" '
          :(ty?'type="'+ty+'" ':'');
    return '<div class="mfr"><label>'+lb+'</label><input id="'+id2+'" '+at
     +(ro?'readonly ':'')+'value="'+esc(v)+'"></div>';};

  var h='';
  h+=stg(2,'Item &amp; quote',(l.quote_ref||'no ref')+' · '+(l.supplier||'no supplier'),
     '<div class="f2">'+f('Material code','pCode',l.mm_code)+f('Cost element','pEl',l.cost_element)+'</div>'
    +'<div class="mfr"><label>Description</label><input id="pDesc" value="'+esc(l.descr)+'"></div>'
    +'<div class="mfr"><label>Supplier</label><input id="pSup" list="pSupL" value="'+esc(l.supplier)+'">'
    +'<datalist id="pSupL">'+sups.filter(function(s){return !supBlocked(s);}).slice(0,300)
       .map(function(s){return '<option value="'+esc(s.name)+'">';}).join('')+'</datalist></div>'
    +'<div class="f2">'+f('Quote reference','pQref',l.quote_ref)+f('Quote date','pQdate',l.quote_date,'date')+'</div>'
    +'<div class="f2">'+f('Payment terms','pTerms',l.terms)+f('UOM','pUom',l.uom)+'</div>'
    +'<div class="f2">'+f('Qty','pQty',+l.qty||0,'number')+f('Unit price excl VAT','pUp',+l.unit_price||0,'number')+'</div>'
    +lastPaidHint(l)
    +'<div class="mfr"><label>Why this supplier</label><input id="pWhy" value="'+esc(l.why_supplier)+'" placeholder="Only needed if this is not the cheapest quote"></div>'
    +docBlock(l,2,'Supplier quote'),st===2);

  h+=stg(3,'IR — Internal Request',l.ir_no||'not raised',
     '<div class="f2">'+f('IR number','pIr',l.ir_no)
    +'<div class="mfr"><label>IR status</label><select id="pIrs">'
      +['Open','Approved','Rejected'].map(function(s){return '<option'+(l.ir_status===s?' selected':'')+'>'+s+'</option>';}).join('')
      +'</select></div></div>'
    +docBlock(l,3,'Internal request form'),st===3);

  h+=stg(4,'Purchase order',l.po_no?('PO '+l.po_no):'not raised',
     '<div class="f2">'+f('PO number','pPo',l.po_no)+f('PO date','pPod',l.po_date,'date')+'</div>'
    +'<div class="f2">'+f('Order value excl VAT','pOv',N2(lineTotal(l)))+f('Supplier code','pSc',l.supplier_code)+'</div>'
    +'<div style="font-size:10.5px;color:#8A94A0;margin:-6px 0 10px;line-height:1.55">'
    +'The order value follows the quantity times the unit price. Type over it only when the '
    +'supplier has priced the line as a lump sum \u2014 the unit price is then worked back from it.'
    +'</div>'
    +'<div class="f2">'+f('RCC','pRcc',l.rcc)+f('Network activity','pNa',l.network_activity)+'</div>'
    +docBlock(l,4,'Purchase order PDF')
    +'<div style="background:#f4f6f9;border-radius:8px;padding:10px;font-size:11px;color:var(--muted);line-height:1.6">'
    +'Raised in Sage. Drop the PO PDF below and the number, date, supplier and value are read off it automatically \u2014 anything you have already typed is left alone.</div>',st===4);

  h+=stg(5,'Certification',l.cert_no||'—',
     '<div class="f2">'+f('Certificate number','pCert',l.cert_no)+f('Mill / issuer','pMill',l.cert_mill)+'</div>'
    +'<div class="mfr"><label>Heat number</label><input id="pHeat" value="'+esc(l.heat_no)+'"></div>'
    +docBlock(l,5,'Mill certificates'),false);

  var etaLate=(!l.actual_delivery&&l.eta&&dd(l.eta)<0);
  h+=stg(6,'Delivery',l.actual_delivery?('Received '+fd(l.actual_delivery)):(l.eta?('ETA '+fd(l.eta)):'—'),
     '<div class="f2">'+f('ETA','pEta',l.eta,'date')+f('Actual delivery','pAct',l.actual_delivery,'date')+'</div>'
    +'<div class="f2">'+f('Qty delivered','pQd',+l.qty_delivered||0,'number')
    +f('First promised ETA','pEta0',l.eta_original?fd(l.eta_original):'(set on first save)','',1)+'</div>'
    +(l.eta_original&&l.eta&&l.eta!==l.eta_original
      ? '<div style="background:#faf5ff;border:1px solid #d6bcfa;color:#44337a;border-radius:6px;padding:8px 11px;font-size:11px;margin-bottom:9px">'
        +'Moved out '+Math.round((new Date(l.eta)-new Date(l.eta_original))/86400000)+' days across '+(l.eta_moves||0)+' change'+((l.eta_moves||0)===1?'':'s')+'.</div>':'')
    +'<div class="mfr"><label>Reason, if the ETA is moving out</label><input id="pDr" value="'+esc(l.delivery_reason)+'"></div>'
    +docBlock(l,6,'Delivery note / waybill / GRN'),st===6||!!etaLate);

  h+=stg(7,'Invoice',l.inv_no||'—',
     '<div class="f2">'+f('Invoice number','pInv',l.inv_no)+f('Invoice date','pInvd',l.inv_date,'date')+'</div>'
    +'<div class="f2">'+f('Invoice value excl VAT','pInvv',+l.inv_value||0,'number')+f('GRN number','pGrn',l.grn_no)+'</div>'
    +docBlock(l,7,'Supplier invoice'),st===7);

  h+=stg(8,'Payment',l.pay_date?('Paid '+fd(l.pay_date)):'—',
     '<div class="f2">'+f('Due date','pPd',l.pay_due,'date')+f('Date paid','pPdt',l.pay_date,'date')+'</div>'
    +'<div class="mfr"><label>Amount paid</label><input type="text" inputmode="decimal" id="pPa" value="'+(+l.pay_amount||0)+'"></div>'
    +docBlock(l,8,'Proof of payment'),st===8);

  openM('<div class="mtitle">Line '+(l.seq||'')+' — '+esc(l.descr||l.mm_code||'new line')+'</div>'
   +'<div style="max-height:62vh;overflow-y:auto;margin-bottom:11px">'+h+'</div>'
   +'<div class="mfoot"><button class="btn btn-del" id="pDel">Delete line</button>'
   +'<button class="btn" id="pDup" title="Save this line, then start another just like it">'
   +'Duplicate</button>'
   +'<button class="btn" id="pCan">Close</button><button class="btn btn-p" id="pSav">Save line</button></div>');

  Array.prototype.forEach.call(document.querySelectorAll('.pstgh'),function(hd){
    hd.addEventListener('click',function(e){
      if(e.target.closest('.docAct'))return;
      var b=hd.parentNode.querySelector('.pstgb');
      b.style.display=b.style.display==='none'?'block':'none';});});
  bindDocs(l);
  document.getElementById('pCan').addEventListener('click',closeM);
  document.getElementById('pDel').addEventListener('click',function(){
    /* Documents shared with a duplicated line keep their files; only this
       line's references go. */
    var mine=pdocs.filter(function(d){return d.line_id===l.id;});
    var sharedN=mine.filter(function(d){
      return pdocs.some(function(o){return o.file_path===d.file_path&&o.line_id!==l.id;});
    }).length;
    cfm('Delete line',
      'Delete this procurement line'
      +(mine.length?' and its '+mine.length+' document'+(mine.length===1?'':'s'):'')+'?'
      +(sharedN?' '+sharedN+' of them '+(sharedN===1?'is':'are')+' shared with another line '
        +'and will stay there.':''),
      function(){
      dbDel('procurement_docs','line_id=eq.'+l.id)
        .then(function(){return dbDel('procurement_lines','id=eq.'+l.id);})
        .then(function(){closeM();return loadProc();})
        .then(function(){go('job');toast('Line deleted','s');});});});
  var ovEl0=document.getElementById('pOv');
  if(ovEl0)ovEl0.setAttribute('data-orig',String(ovEl0.value));
  /* quantity x unit price keeps the order value honest as you type */
  var syncOv=function(){
    var e=document.getElementById('pOv');
    if(!e)return;
    var t=num(gv('pQty'))*num(gv('pUp'));
    e.value=N2(t);e.setAttribute('data-orig',String(e.value));
  };
  ['pQty','pUp'].forEach(function(id){
    var e=document.getElementById(id);
    if(e)e.addEventListener('input',syncOv);});

  var useLast=document.getElementById('pUseLast');
  if(useLast)useLast.addEventListener('click',function(){
    var p=lastPaid(gv('pCode'),l.id);
    if(!p)return;
    var e=document.getElementById('pUp');
    if(e){e.value=p.price;e.dispatchEvent(new Event('input',{bubbles:true}));}
    toast('Unit price set to '+R(p.price),'s');});

  /* Reading the form is the same job whether the line is being saved or
     duplicated, so both go through here. */
  var readForm=function(){
    var newEta=fmtD(gv('pEta'));
    var b={mm_code:gv('pCode'),descr:gv('pDesc'),cost_element:gv('pEl'),uom:gv('pUom'),
      supplier:gv('pSup'),quote_ref:gv('pQref'),quote_date:fmtD(gv('pQdate')),terms:gv('pTerms'),
      qty:gvn('pQty'),unit_price:gvn('pUp'),why_supplier:gv('pWhy'),
      ir_no:gv('pIr'),ir_status:gv('pIrs'),
      po_no:gv('pPo'),po_date:fmtD(gv('pPod')),supplier_code:gv('pSc'),rcc:gv('pRcc'),network_activity:gv('pNa'),
      cert_no:gv('pCert'),cert_mill:gv('pMill'),heat_no:gv('pHeat'),
      eta:newEta,actual_delivery:fmtD(gv('pAct')),qty_delivered:gvn('pQd'),delivery_reason:gv('pDr'),
      inv_no:gv('pInv'),inv_date:fmtD(gv('pInvd')),inv_value:gvn('pInvv'),grn_no:gv('pGrn'),
      pay_due:fmtD(gv('pPd')),pay_date:fmtD(gv('pPdt')),pay_amount:gvn('pPa')};
    /* The order value box is a convenience for a lump-sum quote. It used to
       win every time it disagreed with quantity times unit price, which meant
       a rate typed into the unit price was overwritten by the stale total
       sitting beside it and saved as whatever that box still said \u2014 usually
       zero. It now only has a say when it was actually edited. */
    var ovEl=document.getElementById('pOv');
    var ovTouched=!!(ovEl&&ovEl.getAttribute('data-orig')!==null
                     &&String(ovEl.value).trim()!==ovEl.getAttribute('data-orig'));
    if(ovTouched){
      var typedVal=num(gv('pOv'));
      if(Math.abs(typedVal-(b.qty*b.unit_price))>0.01){
        if(!(b.qty>0))b.qty=1;
        b.unit_price=typedVal/b.qty;
      }
    }
    if(newEta&&!l.eta_original)b.eta_original=newEta;
    else if(newEta&&l.eta_original&&newEta!==l.eta)b.eta_moves=(+l.eta_moves||0)+1;
    b.status=plStatus(Object.assign({},l,b));
    return b;
  };
  var saveLine=function(){
    return dbPatch('procurement_lines','id=eq.'+l.id,readForm());
  };
  document.getElementById('pSav').addEventListener('click',function(){
    saveLine()
      .then(function(){closeM();return loadProc();})
      .then(function(){go('job');toast('Line saved','s');})
      .catch(function(e){toast(e.message,'e');});
  });
  document.getElementById('pDup').addEventListener('click',function(){
    saveLine()
      .then(function(){return loadProc();})
      .then(function(){oPLineDup(l.id);})
      .catch(function(e){toast(e.message,'e');});
  });
}

/* ── duplicate a line ──────────────────────────────────────────────────────
   One order often covers a dozen codes off the same quote, the same PO and
   the same delivery note. Capture that once, then copy the line and change
   the three things that actually differ: the code, the quantity and the
   price. Everything else rides along, documents included — the copy points
   at the same stored files rather than asking for them again. */
function oPLineDup(id){
  var l=plines.filter(function(x){return x.id===id;})[0];
  if(!l){toast('That line is no longer here','e');return;}
  var docs=pdocs.filter(function(d){return d.line_id===l.id;});
  var picked=null;                      /* the new code, once chosen */
  var codeLine=function(){
    var c=picked?picked.mm_code:l.mm_code;
    var d=picked?(picked.final_desc||picked.short_desc):l.descr;
    return '<div style="font-family:ui-monospace,monospace;font-weight:600;color:var(--navy)">'
     +esc(c||'no code')+'</div>'
     +'<div style="font-size:11px;color:#718096">'+esc(d||'')+'</div>';
  };
  var carried=[
    ['Supplier',l.supplier],['Quote ref',l.quote_ref],['PO number',l.po_no],
    ['PO date',l.po_date?fd(l.po_date):''],['ETA',l.eta?fd(l.eta):''],
    ['Cost element',l.cost_element]
  ].filter(function(x){return x[1];});

  var draw=function(){
    openM('<div class="mtitle">Duplicate line '+(l.seq||'')+'</div>'
     +'<div style="font-size:11.5px;color:#718096;margin:-6px 0 13px;line-height:1.6">'
     +'The new line keeps everything captured on this one. Change the code, the quantity '
     +'and the price — those are the three that differ.</div>'

     +'<div class="mfr"><label>Material code</label>'
     +'<div style="display:flex;align-items:center;gap:10px;border:1px solid var(--border);'
     +'border-radius:var(--r);padding:8px 11px;background:#F7F9FC">'
     +'<div style="flex:1;min-width:0">'+codeLine()+'</div>'
     +'<button type="button" class="btn btn-sm" id="dupPick">Change code</button></div></div>'

     +'<div class="f2"><div class="mfr"><label>Quantity</label>'
     +'<input id="dupQty" inputmode="decimal" value="'+(+l.qty||1)+'"></div>'
     +'<div class="mfr"><label>Unit price excl VAT</label>'
     +'<input id="dupUp" inputmode="decimal" placeholder="0,00"></div></div>'
     +'<div class="mfr"><label>Order value excl VAT</label>'
     +'<input id="dupTot" disabled style="background:#F4F6F9;font-weight:700"></div>'

     +(carried.length?'<div style="background:#F7F9FC;border:1px solid #EDF1F5;border-radius:8px;'
       +'padding:10px 12px;margin-bottom:11px;font-size:11.5px;line-height:1.75;color:#4A5560">'
       +'<b>Carried across</b><br>'
       +carried.map(function(x){return esc(x[0])+': <b>'+esc(x[1])+'</b>';}).join(' · ')
       +'</div>':'')

     +(docs.length?'<label style="display:flex;align-items:flex-start;gap:9px;font-size:12px;'
       +'cursor:pointer;margin-bottom:12px"><input type="checkbox" id="dupDocs" checked '
       +'style="margin-top:2px">'
       +'<span>Carry the '+docs.length+' document'+(docs.length===1?'':'s')+' across '
       +'<span style="color:#718096">— '
       +docs.map(function(d){return esc(d.doc_type||d.file_name||'file');}).join(', ')
       +'. The copy points at the same files, so they are on both lines without '
       +'uploading them again.</span></span></label>':'')

     +'<div class="mfoot"><button class="btn" id="dupCan">Cancel</button>'
     +'<button class="btn btn-p" id="dupGo">Create the line</button></div>');

    var sync=function(){
      var e=document.getElementById('dupTot');
      if(e)e.value=N2(num(gv('dupQty'))*num(gv('dupUp')));
    };
    ['dupQty','dupUp'].forEach(function(i){
      var e=document.getElementById(i);if(e)e.addEventListener('input',sync);});
    sync();

    document.getElementById('dupPick').addEventListener('click',function(){
      var keepQty=gv('dupQty'),keepUp=gv('dupUp'),
          keepDocs=!!(document.getElementById('dupDocs')||{checked:true}).checked;
      catPicker(function(it){
        picked=it||null;
        draw();
        var q=document.getElementById('dupQty'),u=document.getElementById('dupUp'),
            d=document.getElementById('dupDocs');
        if(q)q.value=keepQty;
        if(u)u.value=keepUp;
        if(d)d.checked=keepDocs;
        /* a code just chosen often has a price history worth offering */
        var lp=picked?lastPaid(picked.mm_code):null;
        if(lp&&u&&!num(keepUp)){u.value=lp.price;
          toast('Last paid '+R(lp.price)+(lp.supplier?' to '+lp.supplier:''),'i');}
        sync();
      });
    });
    document.getElementById('dupCan').addEventListener('click',closeM);
    document.getElementById('dupGo').addEventListener('click',function(){
      var L=jobLines(l.job_ref||curJob);
      var b={};
      /* everything on the line travels except what identifies it or what the
         copy must be given afresh */
      var skip={id:1,seq:1,created_at:1,updated_at:1,
                qty:1,unit_price:1,inv_value:1,pay_amount:1,
                mm_code:1,descr:1,cost_element:1,uom:1};
      Object.keys(l).forEach(function(k){if(!skip[k])b[k]=l[k];});
      b.job_ref=l.job_ref||curJob;
      b.seq=L.length+1;
      b.mm_code=picked?picked.mm_code:l.mm_code;
      b.descr=picked?(picked.final_desc||picked.short_desc):l.descr;
      b.cost_element=picked?(picked.element||l.cost_element):l.cost_element;
      b.uom=picked?(picked.uom||l.uom):l.uom;
      b.qty=num(gv('dupQty'))||1;
      b.unit_price=num(gv('dupUp'));
      /* money that belongs to the original line's own invoice is not copied */
      b.inv_value=0;b.pay_amount=0;
      b.status=plStatus(b);
      var takeDocs=!!(document.getElementById('dupDocs')||{}).checked&&docs.length>0;
      var newId=null;
      dbPost('procurement_lines',b)
        .then(function(r){
          newId=(r&&r[0])?r[0].id:null;
          if(!takeDocs||!newId)return null;
          return dbPost('procurement_docs',docs.map(function(d){
            return {job_ref:d.job_ref,line_id:newId,stage:d.stage,doc_type:d.doc_type,
              file_name:d.file_name,file_path:d.file_path,file_url:d.file_url,
              file_size:d.file_size,uploaded_by:d.uploaded_by};}));
        })
        .then(function(){
          logAudit('procurement line duplicated','procurement',b.job_ref,
            'line '+(l.seq||'')+' → '+b.seq+' · '+(b.mm_code||'no code')
            +(takeDocs?' with '+docs.length+' documents':''));
          return loadProc();})
        .then(function(){
          closeM();
          toast('Line '+b.seq+' created'+(takeDocs?' with its documents':''),'s');
          if(newId)oPLine(newId);else go('job');})
        .catch(function(e){toast(e.message,'e');});
    });
  };
  draw();
}

/* ── what this code last cost ──────────────────────────────────────────────
   There is no price on the catalogue, so the only honest rate to offer is
   what was actually paid last time. Shown as a suggestion with the supplier
   and the date behind it, never written in by itself. */
function lastPaid(code,exceptId){
  var k=normRef(code||'');
  if(!k)return null;
  var hits=plines.filter(function(x){
    if(exceptId&&x.id===exceptId)return false;
    if(normRef(x.mm_code||'')!==k)return false;
    return num(x.unit_price)>0;});
  if(!hits.length)return null;
  var dt=function(x){return String(x.po_date||x.quote_date||x.created_at||'').slice(0,10);};
  hits.sort(function(a,b){return dt(a)<dt(b)?1:-1;});
  var prices=hits.map(function(x){return num(x.unit_price);}).sort(function(a,b){return a-b;});
  return {price:num(hits[0].unit_price),supplier:hits[0].supplier||'',
    date:dt(hits[0]),n:hits.length,
    low:prices[0],high:prices[prices.length-1]};
}
function lastPaidHint(l){
  var p=lastPaid(l.mm_code,l.id);
  if(!p)return '';
  var cur=num(l.unit_price);
  var diff=(cur>0&&p.price>0)?(cur-p.price)/p.price:null;
  return '<div id="pLastBox" style="background:#F7F9FC;border:1px solid #EDF1F5;border-radius:8px;'
   +'padding:9px 11px;margin:-4px 0 11px;font-size:11.5px;line-height:1.6;color:#4A5560;'
   +'display:flex;align-items:center;gap:10px;flex-wrap:wrap">'
   +'<span>Last paid <b class="dnum">'+R(p.price)+'</b>'
   +(p.supplier?' to '+esc(p.supplier):'')+(p.date?' on '+fd(p.date):'')
   +(p.n>1?' \u00b7 '+p.n+' lines on file, '+R(p.low)+' to '+R(p.high):'')+'</span>'
   +(diff!==null&&Math.abs(diff)>0.1
     ?'<span style="font-weight:700;color:'+(diff>0?'#C0392B':'#2F7A4F')+'">'
      +(diff>0?'+':'')+Math.round(diff*100)+'% on this line</span>':'')
   +'<button type="button" class="btn btn-sm" id="pUseLast" style="margin-left:auto">'
   +'Use '+R(p.price)+'</button></div>';
}

/* ---------- DOCUMENTS ---------- */
function lineDocs(l,stage){
  return pdocs.filter(function(d){return d.line_id===l.id&&+d.stage===+stage;});
}
function docBlock(l,stage,label){
  var list=lineDocs(l,stage);
  var h='<div style="margin-bottom:9px"><div style="font-size:9px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.07em;margin-bottom:5px;display:flex;justify-content:space-between">'
   +'<span>'+label+'</span><span style="font-weight:400;text-transform:none;letter-spacing:0">'+(list.length?list.length+' on file':'none yet')+'</span></div>';
  list.forEach(function(d){
    var img=/\.(jpg|jpeg|png|gif|webp)$/i.test(d.file_name||'');
    h+='<div style="display:flex;align-items:center;gap:8px;border:1px solid var(--border);border-radius:6px;padding:6px 9px;margin-bottom:5px;background:#fff">'
     +'<span style="width:22px;height:26px;border-radius:3px;background:'+(img?'#3182ce':'#e53e3e')+';color:#fff;font-size:7px;font-weight:700;display:flex;align-items:center;justify-content:center;flex:0 0 auto">'+(img?'IMG':'PDF')+'</span>'
     +'<div style="flex:1;min-width:0;font-size:11px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(d.file_name)
     +'<span style="display:block;font-size:9px;color:var(--muted);font-weight:400">'+Math.round((+d.file_size||0)/1024)+' KB · '
     +fd(String(d.created_at||'').split('T')[0])+' · '+esc(d.uploaded_by)+'</span></div>'
     +'<div class="docAct" style="display:flex;gap:4px;flex:0 0 auto">'
     +'<a class="btn btn-sm" href="'+esc(d.file_url)+'" target="_blank" rel="noopener">View</a>'
     +'<button class="btn btn-sm docDel" data-id="'+d.id+'" data-p="'+esc(d.file_path)+'" style="color:#9b1c1c;border-color:#fed7d7">&times;</button></div></div>';
  });
  h+='<div class="docAct"><input type="file" class="docUp" data-line="'+l.id+'" data-stage="'+stage+'" data-type="'+esc(label)+'" '
   +'accept=".pdf,.jpg,.jpeg,.png" style="font-size:11px;width:100%"></div>'
   +'<div class="docProg" style="font-size:10px;color:var(--muted);margin-top:3px"></div></div>';
  return h;
}
function bindDocs(l){
  Array.prototype.forEach.call(document.querySelectorAll('.docUp'),function(inp){
    inp.addEventListener('change',function(){uploadDoc(inp,l);});});
  Array.prototype.forEach.call(document.querySelectorAll('.docDel'),function(b){
    b.addEventListener('click',function(){
      var id=b.getAttribute('data-id'),path=b.getAttribute('data-p');
      /* A duplicated line points at the same stored file. Deleting the file
         itself would break the other line's copy, so the file only goes when
         this was the last line referencing it. */
      var shared=pdocs.filter(function(d){
        return d.file_path===path&&d.id!==id;}).length;
      cfm('Remove document',
        shared
          ? 'Take this document off this line? It stays on '+shared+' other line'
            +(shared===1?'':'s')+', so the file itself is kept.'
          : 'Delete this file from the pack?',
        function(){
          var first=shared?Promise.resolve()
            :fetch(SB+'/storage/v1/object/procurement-docs/'+path,
                   {method:'DELETE',headers:RHDRS}).catch(function(){});
          first
            .then(function(){return dbDel('procurement_docs','id=eq.'+id);})
            .then(function(){return loadProc();})
            .then(function(){closeM();go('job');
              toast(shared?'Taken off this line':'Document removed','s');});});});});
}
function readPOPdf(file){
  return new Promise(function(res){
    var out={},nm=file.name||'';
    var fm=nm.toUpperCase().match(/PO\s*0*(\d{5,})/);                 if(fm)out.po_no=fm[1];
    var fj=nm.toUpperCase().match(/\b(MM\s*\d{3,}(?:\/[A-Z]+)?)\b/);  if(fj)out.job=normRef(fj[1]);
    if(typeof pdfjsLib==='undefined'){res(out);return;}
    var url=URL.createObjectURL(file);
    try{pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';}catch(e){}
    pdfjsLib.getDocument(url).promise.then(function(pdf){
      var pg=[];for(var i=1;i<=pdf.numPages;i++)pg.push(i);
      return Promise.all(pg.map(function(n){
        return pdf.getPage(n).then(function(p){
          return p.getTextContent().then(function(tc){
            return tc.items.map(function(x){return x.str;}).join(' ');});});}));
    }).then(function(parts){
      var txt=parts.join(' ');
      var m=txt.match(/NUMBER[:\s]+([A-Z0-9\-]{4,})/i);                       if(m)out.po_no=m[1].trim();
      var j=txt.match(/REFERENCE[:\s]+(MM\s*\d+)/i)||txt.match(/\b(MM\d{3,})\b/); if(j)out.job=normRef(j[1]);
      var d=txt.match(/(?:^|\s)DATE[:\s]+(\d{2}\/\d{2}\/\d{4})/i);
      if(d){var p2=d[1].split('/');out.po_date=p2[2]+'-'+p2[1]+'-'+p2[0];}
      var s=txt.match(/SERVICES\s+([A-Z][A-Z\s&]{2,30}?)\s+SUPPLIER\s+VAT/)
          ||txt.match(/AND\s+SERVICES\s+([A-Z][A-Z\s&]{2,30}?)\s+VAT/);
      if(s)out.supplier=s[1].trim().replace(/\s+/g,' ');
      var v=txt.match(/Total\s+Exclusive[:\s]+R?\s*([\d\s,]+\.?\d*)/i)
          ||txt.match(/Excl(?:usive)?[^\d]{0,12}R?\s*([\d\s,]+\.\d{2})/i);
      if(v)out.value=parseFloat(v[1].replace(/[\s,]/g,''))||0;
      var c=txt.match(/SUPPLIER\s+CODE[:\s]+([A-Z0-9\-]{2,})/i);              if(c)out.supplier_code=c[1].trim();
      res(out);
    }).catch(function(){res(out);});
  });
}
function uploadDoc(inp,l){
  var f=inp.files[0];if(!f)return;
  var prog=inp.parentNode.parentNode.querySelector('.docProg');
  if(f.size>15*1024*1024){prog.innerHTML='<span style="color:#9b1c1c">File is larger than 15 MB — scan at a lower resolution.</span>';return;}
  prog.innerHTML='Uploading '+esc(f.name)+'...';
  var stage=inp.getAttribute('data-stage'),dtype=inp.getAttribute('data-type');
  var safe=f.name.replace(/[^\w.\-]+/g,'_');
  var path=normRef(curJob)+'/'+l.id+'/'+stage+'_'+Date.now()+'_'+safe;
  fetch(SB+'/storage/v1/object/procurement-docs/'+path,{
    method:'POST',
    headers:{'apikey':KEY,'Authorization':'Bearer '+KEY,'Content-Type':f.type||'application/octet-stream','x-upsert':'true'},
    body:f
  }).then(function(r){
    if(!r.ok)return r.text().then(function(t){throw new Error('Upload failed — '+t.slice(0,140));});
    return dbPost('procurement_docs',{job_ref:curJob,line_id:l.id,stage:+stage,doc_type:dtype,
      file_name:f.name,file_path:path,
      file_url:SB+'/storage/v1/object/public/procurement-docs/'+path,
      file_size:f.size,uploaded_by:cUser?cUser.name:''});
  }).then(function(){
    if(+stage!==4||!/\.pdf$/i.test(f.name))return null;
    prog.innerHTML='Reading the PO...';
    return readPOPdf(f).then(function(x){
      var b={},hit=[];
      if(x.po_no&&!l.po_no){b.po_no=x.po_no;hit.push('PO number');}
      if(x.po_date&&!l.po_date){b.po_date=x.po_date;hit.push('PO date');}
      if(x.supplier&&!l.supplier){b.supplier=x.supplier;hit.push('supplier');}
      if(x.supplier_code&&!l.supplier_code){b.supplier_code=x.supplier_code;hit.push('supplier code');}
      if(x.value&&!(+l.unit_price)){b.unit_price=(+l.qty>0)?x.value/(+l.qty):x.value;hit.push('value');}
      window._poHit=hit;
      return Object.keys(b).length?dbPatch('procurement_lines','id=eq.'+l.id,b):null;
    });
  }).then(function(){return loadProc();})
    .then(function(){
      var hit=window._poHit||[];window._poHit=null;
      prog.innerHTML='<span style="color:#276749">Uploaded.</span>';
      var id=l.id;closeM();oPLine(id);
      toast(hit.length?('PO read \u2014 filled '+hit.join(', ')):'Document added','s');})
    .catch(function(e){prog.innerHTML='<span style="color:#9b1c1c">'+esc(e.message)+'</span>';});
}

/* ---------- PROCUREMENT PACK ---------- */
function rCostRecord(){
  var S=jobSheets(curJob);
  if(!S.length)return '<div class="card"><div class="card-hd"><h3>Costing record</h3></div>'
   +'<div style="padding:16px 17px;font-size:12px;color:var(--muted);line-height:1.6">'
   +'No costing sheet was done for this job at quote stage. Costing happens on the '
   +'<b>New Business</b> tab before a quote goes out \u2014 click the MM number there.</div></div>';
  return '<div class="card"><div class="card-hd"><h3>Costing record <span style="font-weight:400;color:var(--muted);font-size:11px">'
   +'\u2014 from quote stage, read only</span></h3></div>'
   +'<div class="tw"><table><thead><tr><th>Rev</th><th>Status</th><th>Prepared</th><th>Suppliers</th>'
   +'<th class="num">Cost</th><th class="num">Sell</th><th class="num">Margin</th><th class="num">Saving</th>'
   +'<th>Actions</th></tr></thead><tbody>'
   +S.map(function(x){
      var cost=+x.total_cost||0,sell=+x.total_sell||0;
      var mg=sell>0?Math.round((sell-cost)/sell*100):0;
      return '<tr><td class="mono">Rev '+(x.rev||1)+'</td>'
       +'<td>'+(x.status==='Submitted'?'<span class="badge b-done">Submitted</span>':'<span class="badge b-open">Draft</span>')+'</td>'
       +'<td style="font-size:11px">'+esc(x.prepared_by||'')
         +'<span style="display:block;font-size:10px;color:var(--muted)">'+fd(x.submitted_at||x.created_at)+'</span></td>'
       +'<td class="ctr">'+((x.suppliers||[]).length)+'</td>'
       +'<td class="num mono">'+N2(cost)+'</td><td class="num mono">'+N2(sell)+'</td>'
       +'<td class="num mono"'+(mg<15?' style="color:#c53030;font-weight:600"':'')+'>'+mg+'%</td>'
       +'<td class="num mono">'+((+x.total_saving)?N2(x.total_saving):'\u2013')+'</td>'
       +'<td style="white-space:nowrap"><button class="btn-g csPdfP" data-id="'+x.id+'" title="Print or save as PDF">&#9113;</button> '
       +'<button class="btn-g csXlP" data-id="'+x.id+'" title="Export to Excel">&#8681;</button></td></tr>';}).join('')
   +'</tbody></table></div>'
   +'<div class="hint" style="font-size:11px;color:var(--muted);padding:9px 17px;background:#fcfcfd;border-top:1px solid var(--border);line-height:1.5">'
   +'This is what was quoted and costed before the order landed. It cannot be edited here \u2014 '
   +'the costing sheet lives on the <b>New Business</b> tab, where the job is still a quote. '
   +'What was actually bought is on the <b>Procurement Ledger</b>, which is captured independently.</div></div>';
}
function rPackPane(){
  var L=jobLines(curJob),D=jobDocs(curJob);
  var size=D.reduce(function(a,d){return a+(+d.file_size||0);},0);
  var need=[{s:2,t:'Supplier quote',w:'No evidence of what was agreed or at what price',
             has:function(l){return true;}},
            {s:4,t:'Purchase order PDF',w:'No authority on file for the commitment',
             has:function(l){return !!l.po_no;}},
            {s:5,t:'Mill certificate',w:'Material traceability for the client QCP',
             has:function(l){return !!l.actual_delivery&&!!l.cert_no;}},
            {s:6,t:'Delivery note',w:'Cannot prove the goods arrived or when',
             has:function(l){return !!l.actual_delivery;}}];
  var gaps=[];
  L.forEach(function(l){
    need.forEach(function(n){
      if(!n.has(l))return;
      if(lineDocs(l,n.s).length)return;
      gaps.push({l:l,n:n});});});
  var full=L.filter(function(l){
    return need.every(function(n){return !n.has(l)||lineDocs(l,n.s).length;});}).length;

  var h='<div class="kpis">'
   +'<div class="kpi cn"><div class="kpi-l">Documents on file</div><div class="kpi-v">'+D.length+'</div><div class="kpi-s">Across '+L.length+' lines</div></div>'
   +'<div class="kpi '+(L.length&&full===L.length?'cg':'ca')+'"><div class="kpi-l">Lines fully documented</div><div class="kpi-v">'+full+' of '+L.length+'</div></div>'
   +'<div class="kpi '+(gaps.length?'cr':'cg')+'"><div class="kpi-l">Missing documents</div><div class="kpi-v">'+gaps.length+'</div><div class="kpi-s">Listed below</div></div>'
   +'<div class="kpi cgo"><div class="kpi-l">Pack size</div><div class="kpi-v">'+(size>1048576?(size/1048576).toFixed(1)+' MB':Math.round(size/1024)+' KB')+'</div></div>'
   +'</div>';

  h+='<div class="card"><div class="card-hd"><h3>Procurement pack — <span class="mono" style="font-size:12px">'+esc(curJob)+'</span></h3>'
   +'<div class="card-hd-r"><button class="btn btn-sm" id="pkOpen">Open all in tabs</button>'
   +'<button class="btn btn-p btn-sm" id="pkPrint">Print cover sheet</button></div></div>'
   +'<div class="tw"><table style="min-width:1120px"><thead><tr>'
   +'<th>Document</th><th>Type</th><th class="ctr">Line</th><th>Item</th><th>Supplier</th>'
   +'<th>Reference</th><th>Uploaded</th><th>By</th><th class="num">Size</th><th>Actions</th>'
   +'</tr></thead><tbody>';
  D.slice().sort(function(a,b){
    var la=plines.filter(function(x){return x.id===a.line_id;})[0]||{seq:0};
    var lb=plines.filter(function(x){return x.id===b.line_id;})[0]||{seq:0};
    if((la.seq||0)!==(lb.seq||0))return (la.seq||0)-(lb.seq||0);
    return (+a.stage||0)-(+b.stage||0);
  }).forEach(function(d){
    var l=plines.filter(function(x){return x.id===d.line_id;})[0]||{};
    var img=/\.(jpg|jpeg|png|gif|webp)$/i.test(d.file_name||'');
    var ref=(+d.stage===4)?l.po_no:(+d.stage===2?l.quote_ref:(+d.stage===5?l.cert_no:''));
    h+='<tr><td><span style="display:inline-block;width:26px;font-size:8px;font-weight:700;color:#fff;background:'+(img?'#3182ce':'#e53e3e')+';border-radius:3px;text-align:center;margin-right:7px">'+(img?'IMG':'PDF')+'</span>'+esc(d.file_name)+'</td>'
     +'<td><span class="badge b-inv">'+esc(d.doc_type||STAGE_NAMES[d.stage]||'')+'</span></td>'
     +'<td class="ctr mono">'+(l.seq||'')+'</td><td>'+esc(l.descr)+'</td><td>'+esc(l.supplier)+'</td>'
     +'<td class="mono">'+esc(ref)+'</td>'
     +'<td class="mono">'+fd(String(d.created_at||'').split('T')[0])+'</td><td>'+esc(d.uploaded_by)+'</td>'
     +'<td class="num">'+Math.round((+d.file_size||0)/1024)+' KB</td>'
     +'<td><a class="btn btn-sm" href="'+esc(d.file_url)+'" target="_blank" rel="noopener">View</a> '
     +'<a class="btn btn-sm" href="'+esc(d.file_url)+'" download target="_blank" rel="noopener">Download</a></td></tr>';
  });
  if(!D.length)h+='<tr><td colspan="10" class="empty">Nothing scanned yet — upload against a line in the Procurement Ledger</td></tr>';
  h+='</tbody></table></div>'
   +'<div class="hint" style="font-size:11px;color:var(--muted);padding:9px 16px;background:#fcfcfd;border-top:1px solid var(--border);line-height:1.5">'
   +'Every document scanned against this job, in line and stage order. <b>Print cover sheet</b> gives you an index to staple to the front of the hard-copy pack.</div></div>';

  h+='<div class="card"><div class="card-hd"><h3>What is still missing</h3>'
   +'<div class="card-hd-r"><span style="font-size:11px;color:var(--muted)">Checked against the stage each line has reached</span></div></div>'
   +'<div class="tw"><table style="min-width:900px"><thead><tr>'
   +'<th class="ctr">Line</th><th>Item</th><th>Supplier</th><th>Stage reached</th><th>Missing</th><th>Why it matters</th>'
   +'</tr></thead><tbody>';
  gaps.forEach(function(g){
    h+='<tr><td class="ctr mono">'+(g.l.seq||'')+'</td><td>'+esc(g.l.descr)+'</td><td>'+esc(g.l.supplier)+'</td>'
     +'<td>'+plBadge(plStatus(g.l))+'</td>'
     +'<td><span class="badge b-lost">'+g.n.t+'</span></td>'
     +'<td style="color:#4a5568;font-size:11px">'+g.n.w+'</td></tr>';});
  if(!gaps.length)h+='<tr><td colspan="6" style="padding:22px;text-align:center;color:#276749">Nothing missing — every line that reached a stage has its document.</td></tr>';
  h+='</tbody></table></div></div>';
  return h;
}
function packBind(){
  var o=document.getElementById('pkOpen');
  if(o)o.addEventListener('click',function(){
    var D=jobDocs(curJob);
    if(!D.length){toast('Nothing to open','e');return;}
    D.forEach(function(d){window.open(d.file_url,'_blank');});});
  var p=document.getElementById('pkPrint');
  if(p)p.addEventListener('click',printPackIndex);
  Array.prototype.forEach.call(document.querySelectorAll('.csPdfP'),function(b){
    b.addEventListener('click',function(){printCosting(b.getAttribute('data-id'));});});
  Array.prototype.forEach.call(document.querySelectorAll('.csXlP'),function(b){
    b.addEventListener('click',function(){exportCosting(b.getAttribute('data-id'));});});
}
function printPackIndex(){
  var o=findOrder(curJob)||{},D=jobDocs(curJob),L=jobLines(curJob);
  var rows=D.slice().sort(function(a,b){return (+a.stage||0)-(+b.stage||0);}).map(function(d,i){
    var l=plines.filter(function(x){return x.id===d.line_id;})[0]||{};
    return '<tr><td class="c">'+(i+1)+'</td><td>'+esc(STAGE_NAMES[d.stage]||d.doc_type)+'</td>'
     +'<td class="c">'+(l.seq||'')+'</td><td>'+esc(l.descr)+'</td><td>'+esc(l.supplier)+'</td>'
     +'<td class="m">'+esc(d.file_name)+'</td><td class="m">'+fd(String(d.created_at||'').split('T')[0])+'</td></tr>';}).join('');
  var w=window.open('','_blank');
  w.document.write('<html><head><title>Procurement Pack '+esc(curJob)+'</title><style>'
   +'body{font-family:Arial,Helvetica,sans-serif;font-size:9.5pt;margin:16mm 14mm;color:#58595B}'
   +'h1{font-size:16pt;color:#1F4D78;margin:0}'
   +'.sub{font-size:9pt;color:#718096;border-bottom:2px solid #1F4D78;padding-bottom:8px;margin-bottom:14px}'
   +'table{width:100%;border-collapse:collapse}'
   +'th{text-align:left;font-size:7.5pt;text-transform:uppercase;letter-spacing:.05em;color:#718096;border-bottom:1px solid #cbd5e0;padding:6px 5px}'
   +'td{padding:6px 5px;border-bottom:1px solid #edf2f7;vertical-align:top}'
   +'.m{font-family:Consolas,monospace;font-size:8pt}.c{text-align:center}'
   +'.sig{display:flex;gap:30px;margin-top:26px}.sig div{flex:1;border-top:.8px solid #58595B;padding-top:4px;font-size:7.5pt;color:#8a9099}'
   +'@page{size:A4 portrait;margin:14mm}</style></head><body>'
   +'<h1>PROCUREMENT PACK</h1><div class="sub">Mine Minerals Supplies &amp; Services &nbsp;·&nbsp; '
   +esc(curJob)+' &nbsp;·&nbsp; '+esc(o.client||'')+' &nbsp;·&nbsp; '+L.length+' lines &nbsp;·&nbsp; '
   +D.length+' documents &nbsp;·&nbsp; printed '+fd(td())+'</div>'
   +'<table><thead><tr><th>#</th><th>Document type</th><th>Line</th><th>Item</th><th>Supplier</th><th>File</th><th>Scanned</th></tr></thead>'
   +'<tbody>'+(rows||'<tr><td colspan="7">No documents scanned.</td></tr>')+'</tbody></table>'
   +'<div class="sig"><div>Compiled by</div><div>Checked by</div><div>Date</div></div>'
   +'</body></html>');
  w.document.close();setTimeout(function(){w.print();},400);
}

/* ---------- COSTING SHEET PDF / EXCEL ---------- */
function printCosting(sheetId){
  var sh=csheets.filter(function(x){return x.id===sheetId;})[0];
  if(!sh){toast('Sheet not found','e');return;}
  var SUP=sh.suppliers||[],CL=sheetLines(sh.id),MK=+sh.markup||0.8;
  var o=findOrder(sh.job_ref)||findLead(sh.job_ref)||{};
  var cost=0,sell=0,sav=0,suptot=SUP.map(function(){return 0;});
  var body=CL.map(function(l){
    var q=l.quotes||[],vals=q.map(function(x){return +x.p;}).filter(function(x){return x>0;});
    var lo=vals.length?Math.min.apply(null,vals):null,hi=vals.length?Math.max.apply(null,vals):null;
    var cells='';
    SUP.forEach(function(s,si){
      var c=q.filter(function(x){return x.s===si;})[0],v=c?+c.p:null;
      if(v==null){cells+='<td class="e">&ndash;</td>';return;}
      suptot[si]+=v*(+l.qty||0);
      cells+='<td'+(v===lo&&vals.length>1?' class="win"':'')+'>'+N2(v)+(l.picked===si?' &#9679;':'')+'</td>';});
    var pk=q.filter(function(x){return x.s===l.picked;})[0],up=pk?+pk.p:null;
    var lt=up!=null?up*(+l.qty||0):null;
    if(up!=null){cost+=lt;sell+=lt/lineMK(l,sh);if(hi!=null)sav+=(hi-up)*(+l.qty||0);}
    return '<tr><td class="d">'+esc(l.descr)+'</td><td class="c">'+(+l.qty||0)+'</td>'+cells
     +'<td class="k">'+(up!=null?N2(up):'')+'</td><td class="k">'+(lt!=null?N2(lt):'')+'</td>'
     +'<td class="s">'+(up!=null?N2(up/lineMK(l,sh)):'')+'</td><td class="s">'+(lt!=null?N2(lt/lineMK(l,sh)):'')+'</td>'
     +'<td class="s" style="font-size:6pt">'+Math.round((1-lineMK(l,sh))*100)+'%</td></tr>';
  }).join('');
  var foot='<tr class="tot"><td colspan="2">Totals if all from one supplier &rarr;</td>'
   +SUP.map(function(s,i){return '<td>'+(suptot[i]?N2(suptot[i]):'')+'</td>';}).join('')
   +'<td class="k"></td><td class="k">'+N2(cost)+'</td><td class="s"></td><td class="s">'+N2(sell)+'</td></tr>';
  var prof=sell-cost,marg=sell>0?prof/sell*100:0;
  var suphd=SUP.map(function(s){return '<th class="sg"><div class="sn">'+esc(s.n)+'</div>'
    +'<div class="sr">'+(s.ref?esc(s.ref):'no ref')+(s.date?' · '+fd(s.date):'')+'</div></th>';}).join('');
  var logo=(document.querySelector('.hdr-logo')||{}).src||'';

  var w=window.open('','_blank');
  w.document.write('<html><head><meta charset="utf-8"><title>Costing Sheet '+esc(sh.job_ref)+' Rev '+sh.rev+'</title><style>'
   +'@page{size:A4 landscape;margin:11mm 10mm 14mm}'
   +'*{box-sizing:border-box}body{font-family:Calibri,Arial,sans-serif;font-size:7.6pt;color:#58595B;margin:0}'
   +'.hd{display:flex;align-items:flex-start;gap:14px;border-bottom:2.5px solid #1F4D78;padding-bottom:7px;margin-bottom:9px}'
   +'.hd img{width:104px}.ttl{flex:1}.ttl h1{font-size:16pt;color:#1F4D78;margin:0;font-weight:bold}'
   +'.ttl .s{font-size:7.4pt;color:#2E74B5;margin-top:2px}'
   +'.ref{text-align:right;font-size:7.4pt;line-height:1.55}.ref b{color:#1F4D78}'
   +'.meta{display:flex;border:1px solid #d7dde5;border-radius:3px;margin-bottom:9px;overflow:hidden}'
   +'.meta div{flex:1;padding:5px 9px;border-right:1px solid #d7dde5}.meta div:last-child{border-right:none}'
   +'.meta .l{font-size:6.2pt;color:#8a9099;text-transform:uppercase;letter-spacing:.7px;font-weight:bold}'
   +'.meta .v{font-size:8.4pt;color:#1F4D78;font-weight:bold;margin-top:1px}'
   +'table{width:100%;border-collapse:collapse}'
   +'th{background:#1F4D78;color:#fff;font-size:6.3pt;text-transform:uppercase;letter-spacing:.5px;padding:4px;text-align:right;font-weight:bold;vertical-align:bottom}'
   +'th.dh{text-align:left;width:160px}th.ch{text-align:center;width:24px}'
   +'th.sg{background:#2E74B5;text-align:center;border-left:1px solid #fff}'
   +'.sn{font-size:6.6pt;line-height:1.2}.sr{font-size:5.4pt;font-weight:normal;opacity:.78;text-transform:none;letter-spacing:0;margin-top:1px}'
   +'th.kh{background:#29ABE2}th.sh{background:#c8a45a}'
   +'td{padding:3.1px 4px;text-align:right;border-bottom:.4px solid #e8ecf1;font-size:7.3pt}'
   +'td.d{text-align:left;color:#2d3340}td.c{text-align:center}td.e{color:#cfd5dd;text-align:center}'
   +'td.win{background:#eef8f1;color:#276749;font-weight:bold}'
   +'td.k{background:#eef6fb;font-weight:bold;color:#15405f}td.s{background:#fdf8ec;color:#7c5c1e}'
   +'tr.tot td{border-top:1.2px solid #1F4D78;font-weight:bold;background:#f6f8fa;padding-top:4.5px}'
   +'.sum{display:flex;margin-top:10px;border:1px solid #d7dde5;border-radius:3px;overflow:hidden}'
   +'.sum div{flex:1;padding:7px 11px;border-right:1px solid #d7dde5}.sum div:last-child{border-right:none}'
   +'.sum .l{font-size:6.2pt;color:#8a9099;text-transform:uppercase;letter-spacing:.7px;font-weight:bold}'
   +'.sum .v{font-size:12.5pt;font-weight:bold;margin-top:2px;color:#1F4D78}.sum .g .v{color:#276749}'
   +'.lg{margin-top:7px;font-size:6.4pt;color:#8a9099}'
   +'.nt{margin-top:9px;border:1px solid #d7dde5;border-radius:3px;padding:6px 9px;font-size:7pt;min-height:28px}'
   +'.nt .l{font-size:6.2pt;color:#8a9099;text-transform:uppercase;letter-spacing:.7px;font-weight:bold;margin-bottom:2px}'
   +'.sig{display:flex;gap:26px;margin-top:11px}'
   +'.sig div{flex:1;border-top:.8px solid #58595B;padding-top:3px;font-size:6.4pt;color:#8a9099}'
   +'</style></head><body>'
   +'<div class="hd">'+(logo?'<img src="'+logo+'">':'')
   +'<div class="ttl"><h1>COSTING SHEET</h1><div class="s">Mine Minerals Supplies &amp; Services (Pty) Ltd '
   +'&nbsp;·&nbsp; 14 Vanadium Street, Rustenburg &nbsp;·&nbsp; 066 212 2225</div></div>'
   +'<div class="ref"><b>Revision '+sh.rev+'</b><br>'+esc(sh.prepared_by||'')+'<br>'
   +(sh.submitted_at?fd(String(sh.submitted_at).split('T')[0]):fd(td()))+'</div></div>'
   +'<div class="meta">'
   +'<div><div class="l">Job Number</div><div class="v">'+esc(sh.job_ref)+'</div></div>'
   +'<div><div class="l">Client</div><div class="v">'+esc(sh.client||o.client||'')+'</div></div>'
   +'<div><div class="l">Business unit</div><div class="v">'+esc(o.bu||'')+'</div></div>'
   +'<div style="flex:2"><div class="l">Description</div><div class="v">'+esc(sh.descr||o.type||'')+'</div></div>'
   +'<div><div class="l">Business Unit</div><div class="v">'+esc(o.bu||'')+'</div></div>'
   +'<div><div class="l">Status</div><div class="v">'+esc(sh.status)+'</div></div></div>'
   +'<table><thead><tr><th class="dh">Description</th><th class="ch">Qty</th>'+suphd
   +'<th class="kh">MM Cost /item</th><th class="kh">MM Total Cost</th>'
   +'<th class="sh">Selling /item</th><th class="sh">Selling Total</th><th class="sh">Margin</th></tr></thead>'
   +'<tbody>'+body+foot+'</tbody></table>'
   +'<div class="lg">Shaded green = lowest quote received on that line. &nbsp;&#9679; = supplier selected. '
   +'&nbsp;Markup divisor '+MK+' ('+Math.round((1/MK-1)*100)+'% markup, '+Math.round((1-MK)*100)+'% margin). &nbsp;All values exclude VAT.</div>'
   +'<div class="sum"><div><div class="l">MM Cost excl.</div><div class="v">R '+N2(cost)+'</div></div>'
   +'<div><div class="l">MM Selling excl.</div><div class="v">R '+N2(sell)+'</div></div>'
   +'<div class="g"><div class="l">Profit excl.</div><div class="v">R '+N2(prof)+'</div></div>'
   +'<div><div class="l">Margin</div><div class="v">'+marg.toFixed(1)+'%</div></div>'
   +'<div class="g"><div class="l">Saving vs highest</div><div class="v">R '+N2(sav)+'</div></div></div>'
   +'<div class="nt"><div class="l">Notes</div>'+esc(sh.notes||'')+'</div>'
   +'<div class="sig"><div>Prepared by — '+esc(sh.prepared_by||'')+'</div><div>Checked by</div><div>Approved by</div><div>Date</div></div>'
   +'</body></html>');
  w.document.close();setTimeout(function(){w.print();},500);
}
function exportCosting(sheetId){
  var sh=csheets.filter(function(x){return x.id===sheetId;})[0];
  if(!sh)return;
  var SUP=sh.suppliers||[],CL=sheetLines(sh.id),MK=+sh.markup||0.8;
  var cols=[{l:'Description',k:'d',w:44},{l:'Qty',k:'q',w:7}];
  SUP.forEach(function(s,i){cols.push({l:s.n,k:'s'+i,w:14});});
  cols.push({l:'MM Cost /item',k:'ci',w:14},{l:'MM Total Cost',k:'ct',w:15},
            {l:'Selling /item',k:'si',w:14},{l:'Selling Total',k:'st',w:15},
            {l:'Margin',k:'mg',w:9,f:'0%'});
  var rows=CL.map(function(l){
    var r={d:l.descr,q:+l.qty||0},q=l.quotes||[];
    SUP.forEach(function(s,i){var c=q.filter(function(x){return x.s===i;})[0];r['s'+i]=c?+c.p:'';});
    var pk=q.filter(function(x){return x.s===l.picked;})[0],up=pk?+pk.p:null;
    r.ci=up!=null?up:'';r.ct=up!=null?up*(+l.qty||0):'';
    r.si=up!=null?up/lineMK(l,sh):'';r.st=up!=null?up*(+l.qty||0)/lineMK(l,sh):'';
    r.mg=Math.round((1-lineMK(l,sh))*100)/100;
    return r;});
  xlx(rows,cols,'MM_Costing_'+sh.job_ref+'_Rev'+sh.rev+'.xlsx','Costing');
}

/* ---------- JOB COSTING PANE (live: POs, procurement lines, WI labour) ---------- */
function jobCostFigures(ref){
  var o=findOrder(ref)||{};
  var legacy=spos.filter(function(p){return sameRef(p.job_ref,ref);})
    .reduce(function(s,p){return s+(+p.amount||0);},0);
  var L=jobLines(ref);
  var ledger=L.reduce(function(s,l){return s+lineTotal(l);},0);
  var matSpent=legacy+ledger;

  var jobWIs=wis.filter(function(w){return sameRef(w.job_ref,ref);});
  var labCost=0,labHrs=0,crew={};
  jobWIs.forEach(function(w){
    var ld=[];try{ld=jrows(w&&w.labour_data);}catch(e){}
    ld.forEach(function(en){
      if(!en.emp)return;
      var hrs=(+en.mon||0)+(+en.tue||0)+(+en.wed||0)+(+en.thu||0)+(+en.fri||0)+(+en.sat||0);
      if(!hrs)return;
      var rate=0;for(var i=0;i<lrates.length;i++){if(lrates[i].emp_name===en.emp){rate=+lrates[i].rate||0;break;}}
      labHrs+=hrs;labCost+=hrs*rate;
      if(!crew[en.emp])crew[en.emp]={h:0,c:0,r:rate};
      crew[en.emp].h+=hrs;crew[en.emp].c+=hrs*rate;
    });
  });
  var quote=+o.order_val||0;
  var matBud=+o.mat_budget||0, labBud=+o.lab_budget||0;
  var totBud=matBud+labBud;
  var tot=matSpent+labCost;
  return {o:o,quote:quote,matSpent:matSpent,legacy:legacy,ledger:ledger,labCost:labCost,labHrs:labHrs,
    crew:crew,matBud:matBud,labBud:labBud,totBud:totBud,tot:tot,
    gp:quote-tot,gpPct:quote>0?(quote-tot)/quote*100:0,
    matPct:matBud>0?matSpent/matBud*100:-1,labPct:labBud>0?labCost/labBud*100:-1,
    totPct:totBud>0?tot/totBud*100:-1,lines:L.length,wis:jobWIs.length};
}
function jcLight(p){
  if(p<0)return '<span class="badge b-open">No budget set</span>';
  if(p>=100)return '<span class="badge b-lost">Over budget</span>';
  if(p>=85)return '<span class="badge b-prog">Watch</span>';
  return '<span class="badge b-done">On track</span>';
}
function jcBar(p){
  var c=p>=100?'#e53e3e':p>=85?'#d69e2e':'#38a169';
  return '<div style="background:#f0f2f5;border-radius:4px;height:8px;margin-top:7px;overflow:hidden">'
   +'<div style="background:'+c+';width:'+Math.max(0,Math.min(p<0?0:p,100))+'%;height:8px;border-radius:4px"></div></div>';
}
function rJobCostPane(){
  var f=jobCostFigures(curJob);
  var blk=function(title,sub,bud,act,pct,extra){
    return '<div class="card" style="margin-bottom:11px"><div class="card-hd">'
     +'<h3>'+title+(sub?' <span style="font-weight:400;color:var(--muted);font-size:11px">'+sub+'</span>':'')+'</h3>'
     +'<div class="card-hd-r">'+jcLight(pct)+'</div></div>'
     +'<div style="padding:12px 16px">'
     +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px">'
     +'<div><div class="kpi-l">Budget</div><div class="kpi-v">'+R(bud)+'</div></div>'
     +'<div><div class="kpi-l">Actual</div><div class="kpi-v" style="color:'+(pct>=100?'#c53030':'#276749')+'">'+R(act)+'</div></div>'
     +'<div><div class="kpi-l">% used</div><div class="kpi-v">'+(pct<0?'&mdash;':Math.round(pct)+'%')+'</div></div>'
     +(bud>0?'<div><div class="kpi-l">Remaining</div><div class="kpi-v">'+R(bud-act)+'</div></div>':'')
     +'</div>'+jcBar(pct)+(extra||'')+'</div></div>';
  };
  var h='<div class="card" style="margin-bottom:11px"><div class="card-hd">'
   +'<h3>Job costing &mdash; <span class="mono" style="font-size:12px">'+esc(curJob)+'</span></h3>'
   +'<div class="card-hd-r"><button class="btn btn-sm" id="jcXl">Excel</button>'
   +'<button class="btn btn-p btn-sm" id="jcPdf">Print / PDF</button></div></div>'
   +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr))">'
   +[['Quote value',R(f.quote),'Excl. VAT','var(--gold)'],
     ['Total spent',R(f.tot),(f.totBud>0?'of '+R(f.totBud)+' budget':'no budget set'),'var(--navy)'],
     ['Gross profit',R(f.gp),'Quote less spend','#38a169'],
     ['Margin',(f.quote>0?f.gpPct.toFixed(1)+'%':'&mdash;'),(f.gpPct<15&&f.quote>0?'below 15%':''),'#805ad5']]
     .map(function(x){return '<div style="padding:12px 16px;border-right:1px solid var(--border);border-top:3px solid '+x[3]+'">'
       +'<div class="kpi-l">'+x[0]+'</div><div class="kpi-v">'+x[1]+'</div>'
       +(x[2]?'<div class="kpi-s">'+x[2]+'</div>':'')+'</div>';}).join('')
   +'</div></div>';

  h+=blk('Materials','',f.matBud,f.matSpent,f.matPct,
    '<div style="margin-top:11px;font-size:11px;color:var(--muted);line-height:1.7">'
    +'Procurement ledger &mdash; '+f.lines+' line'+(f.lines===1?'':'s')+': <b style="color:var(--text)">'+R(f.ledger)+'</b><br>'
    +'Buyer sheet POs (legacy): <b style="color:var(--text)">'+R(f.legacy)+'</b></div>');

  var crewRows=Object.keys(f.crew).sort(function(a,b){return f.crew[b].c-f.crew[a].c;}).map(function(n){
    var c=f.crew[n];
    return '<tr><td>'+esc(n)+'</td><td class="num">'+c.h.toFixed(1)+'</td>'
     +'<td class="num">'+R(c.r)+'</td><td class="num" style="font-weight:600">'+R(c.c)+'</td></tr>';}).join('');
  h+=blk('Labour','('+f.labHrs.toFixed(1)+' hrs from '+f.wis+' work instruction'+(f.wis===1?'':'s')+')',
    f.labBud,f.labCost,f.labPct,
    crewRows?'<div class="tw" style="max-height:230px;margin-top:11px;border:1px solid var(--border);border-radius:8px">'
      +'<table><thead><tr><th>Employee</th><th class="num">Hours</th><th class="num">Rate</th><th class="num">Cost</th></tr></thead>'
      +'<tbody>'+crewRows+'</tbody></table></div>'
      :'<div style="margin-top:11px;font-size:11px;color:var(--muted)">No labour booked against this job yet.</div>');

  h+=blk('Total job cost','',f.totBud,f.tot,f.totPct,'');
  h+='<div class="card"><div class="hint" style="font-size:11px;color:var(--muted);padding:11px 16px;line-height:1.6">'
   +'Materials come from captured <b>procurement lines</b> plus any legacy Buyer Sheet POs. Labour comes from <b>work instructions</b> priced at each employee&rsquo;s own rate. '
   +'Budgets come from the quote split on the order. Nothing here is typed &mdash; it recalculates every time the page loads.</div></div>';
  return h;
}
function jcostBind(){
  var p=document.getElementById('jcPdf');
  if(p)p.addEventListener('click',printJobCost);
  var x=document.getElementById('jcXl');
  if(x)x.addEventListener('click',function(){
    var f=jobCostFigures(curJob);
    var rows=[{a:'Quote value',b:f.quote},{a:'Materials budget',b:f.matBud},{a:'Materials actual',b:f.matSpent},
      {a:'  of which procurement ledger',b:f.ledger},{a:'  of which buyer sheet (legacy)',b:f.legacy},
      {a:'Labour budget',b:f.labBud},{a:'Labour actual',b:f.labCost},{a:'Labour hours',b:f.labHrs},
      {a:'Total budget',b:f.totBud},{a:'Total spent',b:f.tot},{a:'Gross profit',b:f.gp}];
    Object.keys(f.crew).forEach(function(n){rows.push({a:'Labour — '+n,b:f.crew[n].c});});
    xlx(rows,[{l:'Item',k:'a',w:40},{l:'Value',k:'b',w:16}],'MM_JobCost_'+curJob+'.xlsx','Job cost');});
}
function printJobCost(){
  var f=jobCostFigures(curJob),o=f.o;
  var logo=(document.querySelector('.hdr-logo')||{}).src||'';
  var pctTxt=function(p){return p<0?'&ndash;':Math.round(p)+'%';};
  var crew=Object.keys(f.crew).sort(function(a,b){return f.crew[b].c-f.crew[a].c;}).map(function(n){
    var c=f.crew[n];
    return '<tr><td>'+esc(n)+'</td><td class="r">'+c.h.toFixed(1)+'</td><td class="r">'+N2(c.r)+'</td><td class="r b">'+N2(c.c)+'</td></tr>';}).join('')
    ||'<tr><td colspan="4" style="color:#a0aec0">No labour booked.</td></tr>';
  var lines=jobLines(curJob).map(function(l){
    return '<tr><td class="m">'+esc(l.mm_code)+'</td><td>'+esc(l.descr)+'</td><td class="r">'+(+l.qty||0)+'</td>'
     +'<td>'+esc(l.supplier)+'</td><td class="m">'+esc(l.po_no)+'</td><td class="r b">'+N2(lineTotal(l))+'</td></tr>';}).join('')
    ||'<tr><td colspan="6" style="color:#a0aec0">No procurement lines captured.</td></tr>';
  var w=window.open('','_blank');
  w.document.write('<html><head><meta charset="utf-8"><title>Job Costing '+esc(curJob)+'</title><style>'
   +'@page{size:A4 portrait;margin:13mm}*{box-sizing:border-box}'
   +'body{font-family:Calibri,Arial,sans-serif;font-size:9pt;color:#58595B;margin:0}'
   +'.hd{display:flex;align-items:flex-start;gap:14px;border-bottom:2.5px solid #1F4D78;padding-bottom:7px;margin-bottom:10px}'
   +'.hd img{width:104px}.t h1{font-size:16pt;color:#1F4D78;margin:0;font-weight:bold}'
   +'.t{flex:1}.t .s{font-size:7.6pt;color:#2E74B5;margin-top:2px}'
   +'.ref{text-align:right;font-size:7.6pt;line-height:1.55}.ref b{color:#1F4D78}'
   +'.meta{display:flex;border:1px solid #d7dde5;border-radius:3px;margin-bottom:11px;overflow:hidden}'
   +'.meta div{flex:1;padding:5px 9px;border-right:1px solid #d7dde5}.meta div:last-child{border-right:none}'
   +'.meta .l{font-size:6.3pt;color:#8a9099;text-transform:uppercase;letter-spacing:.7px;font-weight:bold}'
   +'.meta .v{font-size:8.6pt;color:#1F4D78;font-weight:bold;margin-top:1px}'
   +'h2{font-size:9.5pt;color:#1F4D78;margin:13px 0 5px;border-bottom:1px solid #d7dde5;padding-bottom:3px}'
   +'table{width:100%;border-collapse:collapse;margin-bottom:4px}'
   +'th{background:#1F4D78;color:#fff;font-size:6.6pt;text-transform:uppercase;letter-spacing:.5px;padding:4px 5px;text-align:left}'
   +'th.r{text-align:right}td{padding:3.6px 5px;border-bottom:.4px solid #e8ecf1;font-size:8pt}'
   +'td.r{text-align:right}td.b{font-weight:bold;color:#15405f}td.m{font-family:Consolas,monospace;font-size:7.4pt}'
   +'.sum{display:flex;margin-top:12px;border:1px solid #d7dde5;border-radius:3px;overflow:hidden}'
   +'.sum div{flex:1;padding:8px 11px;border-right:1px solid #d7dde5}.sum div:last-child{border-right:none}'
   +'.sum .l{font-size:6.3pt;color:#8a9099;text-transform:uppercase;letter-spacing:.7px;font-weight:bold}'
   +'.sum .v{font-size:13pt;font-weight:bold;margin-top:2px;color:#1F4D78}.sum .g .v{color:#276749}.sum .r2 .v{color:#9b1c1c}'
   +'.sig{display:flex;gap:26px;margin-top:20px}.sig div{flex:1;border-top:.8px solid #58595B;padding-top:3px;font-size:6.8pt;color:#8a9099}'
   +'</style></head><body>'
   +'<div class="hd">'+(logo?'<img src="'+logo+'">':'')
   +'<div class="t"><h1>JOB COSTING</h1><div class="s">Mine Minerals Supplies &amp; Services (Pty) Ltd '
   +'&nbsp;&middot;&nbsp; 14 Vanadium Street, Rustenburg &nbsp;&middot;&nbsp; 066 212 2225</div></div>'
   +'<div class="ref"><b>'+esc(curJob)+'</b><br>'+(cUser?esc(cUser.name):'')+'<br>'+fd(td())+'</div></div>'
   +'<div class="meta">'
   +'<div><div class="l">Job Number</div><div class="v">'+esc(curJob)+'</div></div>'
   +'<div style="flex:2"><div class="l">Client</div><div class="v">'+esc(o.client||'')+'</div></div>'
   +'<div><div class="l">Business Unit</div><div class="v">'+esc(o.bu||'')+'</div></div>'
   +'<div><div class="l">Status</div><div class="v">'+esc(o.status||'')+'</div></div>'
   +'<div><div class="l">Due</div><div class="v">'+fd(o.due)+'</div></div></div>'
   +'<h2>Materials &mdash; procurement lines</h2>'
   +'<table><thead><tr><th>Code</th><th>Description</th><th class="r">Qty</th><th>Supplier</th><th>PO No</th><th class="r">Value excl.</th></tr></thead>'
   +'<tbody>'+lines+'</tbody></table>'
   +(f.legacy?'<div style="font-size:7.6pt;color:#8a9099">Plus legacy Buyer Sheet purchase orders: R '+N2(f.legacy)+'</div>':'')
   +'<h2>Labour &mdash; from work instructions</h2>'
   +'<table><thead><tr><th>Employee</th><th class="r">Hours</th><th class="r">Rate</th><th class="r">Cost</th></tr></thead>'
   +'<tbody>'+crew+'</tbody></table>'
   +'<h2>Budget versus actual</h2>'
   +'<table><thead><tr><th>Element</th><th class="r">Budget</th><th class="r">Actual</th><th class="r">Variance</th><th class="r">% used</th></tr></thead><tbody>'
   +'<tr><td>Materials</td><td class="r">'+N2(f.matBud)+'</td><td class="r">'+N2(f.matSpent)+'</td><td class="r">'+N2(f.matBud-f.matSpent)+'</td><td class="r">'+pctTxt(f.matPct)+'</td></tr>'
   +'<tr><td>Labour</td><td class="r">'+N2(f.labBud)+'</td><td class="r">'+N2(f.labCost)+'</td><td class="r">'+N2(f.labBud-f.labCost)+'</td><td class="r">'+pctTxt(f.labPct)+'</td></tr>'
   +'<tr><td class="b">Total</td><td class="r b">'+N2(f.totBud)+'</td><td class="r b">'+N2(f.tot)+'</td><td class="r b">'+N2(f.totBud-f.tot)+'</td><td class="r b">'+pctTxt(f.totPct)+'</td></tr>'
   +'</tbody></table>'
   +'<div class="sum"><div><div class="l">Quote value excl.</div><div class="v">R '+N2(f.quote)+'</div></div>'
   +'<div><div class="l">Total spent excl.</div><div class="v">R '+N2(f.tot)+'</div></div>'
   +'<div class="'+(f.gp>=0?'g':'r2')+'"><div class="l">Gross profit excl.</div><div class="v">R '+N2(f.gp)+'</div></div>'
   +'<div class="'+(f.gpPct>=15?'g':'r2')+'"><div class="l">Margin</div><div class="v">'+(f.quote>0?f.gpPct.toFixed(1)+'%':'&ndash;')+'</div></div></div>'
   +'<div class="sig"><div>Prepared by</div><div>Checked by</div><div>Approved by</div><div>Date</div></div>'
   +'</body></html>');
  w.document.close();setTimeout(function(){w.print();},450);
}

/* ══════════════════════════════════════════════════════════════════
   SAGE PO IMPORT  +  JOB FINANCE (claims & payments)
   ══════════════════════════════════════════════════════════════════ */
/* procurement module state - these were implicit globals, so csCur threw
   a ReferenceError the first time a job was opened */
var sups=[], icat=[], csheets=[], clines=[], plines=[], pdocs=[];
var curJob=null, jobPaneCur='cost', csCur=null;
var jclaims=[], sageRows=null, sageMap={}, sageHdrs=[];
var eusers=[], alog=[], sgiRows=null, sgiMap={}, sgiHdrs=[];
var euUpdates=[], psettings=[];

function loadFin(){
  return dbGetAll('job_claims').catch(function(){return[];}).then(function(r){
    jclaims=(r||[]).sort(function(a,b){return (+a.claim_no||0)-(+b.claim_no||0);});});
}
function jobClaims(ref){return jclaims.filter(function(c){return sameRef(c.job_ref,ref);});}

/* ══════════════════ END USERS & AUDIT TRAIL ══════════════════ */
function loadEU(){
  return Promise.all([
    dbGetAll('end_users').catch(function(){return[];}),
    dbGetAll('audit_log').catch(function(){return[];}),
    dbGetAll('eu_updates').catch(function(){return[];}),
    dbGetAll('platform_settings').catch(function(){return[];})
  ]).then(function(r){
    eusers=(r[0]||[]).sort(function(a,b){return (a.name||'')<(b.name||'')?-1:1;});
    alog=(r[1]||[]).sort(function(a,b){return new Date(b.created_at)-new Date(a.created_at);});
    euUpdates=(r[2]||[]).sort(function(a,b){return new Date(b.submitted_at)-new Date(a.submitted_at);});
    psettings=r[3]||[];
  });
}
/* fire-and-forget: never let a log write break the task in hand */
function logAudit(action,entity,ref,detail){
  var row={who:(cUser&&cUser.name)||'unknown',who_role:(cUser&&cUser.role)||'',
    action:action||'',entity:entity||'',entity_ref:ref||'',detail:String(detail||'').slice(0,900)};
  try{
    return dbPost('audit_log',[row]).then(function(){
      row.created_at=new Date().toISOString();
      alog.unshift(row);
    }).catch(function(){});
  }catch(e){return Promise.resolve();}
}
function auditFor(ref){
  return alog.filter(function(a){return a.entity_ref&&sameRef(a.entity_ref,ref);});
}
function stampAgo(ts){
  if(!ts)return '';
  var ms=Date.now()-new Date(ts).getTime();
  var mi=Math.round(ms/60000);
  if(mi<1)return 'just now';
  if(mi<60)return mi+' min ago';
  var hr=Math.round(mi/60);
  if(hr<24)return hr+' hour'+(hr===1?'':'s')+' ago';
  var dy=Math.round(hr/24);
  return dy+' day'+(dy===1?'':'s')+' ago';
}
function stampFull(ts){
  if(!ts)return '\u2014';
  var d=new Date(ts);
  return d.toLocaleDateString('en-ZA',{day:'2-digit',month:'short',year:'numeric'})
   +' '+d.toLocaleTimeString('en-ZA',{hour:'2-digit',minute:'2-digit'});
}

function jobFinance(ref){
  var o=findOrder(ref)||{}, L=jobLines(ref), C=jobClaims(ref);
  var committed=L.reduce(function(s,l){return s+lineTotal(l);},0);
  var supInv=L.reduce(function(s,l){return s+(+l.inv_value||0);},0);
  var supPaid=L.reduce(function(s,l){return s+(+l.pay_amount||0);},0);
  var legacy=spos.filter(function(p){return sameRef(p.job_ref,ref);})
    .reduce(function(s,p){return s+(+p.amount||0);},0);
  var iv=function(c){return +c.invoice_value||+c.value_claimed||0;};
  var invoiced=C.reduce(function(s,c){return s+iv(c);},0);
  var received=C.reduce(function(s,c){return s+(+c.amount_paid||0);},0);
  var val=+o.order_val||0;
  var od=C.filter(function(c){return !c.date_paid&&c.due_date&&dd(c.due_date)<0;});
  return {o:o,lines:L,claims:C,committed:committed,legacy:legacy,supInv:supInv,supPaid:supPaid,
    supPayable:supInv-supPaid,invoiced:invoiced,received:received,
    orderVal:val,uninvoiced:val-invoiced,debtor:invoiced-received,
    overdue:od.length,overdueVal:od.reduce(function(s,c){return s+(iv(c)-(+c.amount_paid||0));},0)};
}


/* ---------- finance block inside the WIP job panel ---------- */
function wipFinanceBlock(o){
  var f=jobFinance(o.ref);
  var iv=function(c){return +c.invoice_value||+c.value_claimed||0;};
  var cell=function(l,v,s,col){
    return '<div style="padding:10px 14px;border-right:1px solid var(--border);border-top:3px solid '+col+'">'
     +'<div class="kpi-l">'+l+'</div><div class="kpi-v" style="font-size:16px">'+v+'</div>'
     +(s?'<div class="kpi-s">'+s+'</div>':'')+'</div>';};
  var h='<div style="margin-top:12px;border:1px solid var(--border);border-radius:8px;overflow:hidden;background:#fff">'
   +'<div style="padding:8px 14px;background:#fafbfc;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">'
   +'<span style="font-size:11px;font-weight:700;color:var(--navy);text-transform:uppercase;letter-spacing:.06em">Finance &mdash; '+(o.ref||'')+'</span>'
   +'<span><button class="btn btn-sm finClaim" data-ref="'+(o.ref||'')+'">+ Invoice</button></span></div>'
   +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(132px,1fr))">'
   + cell('Order value',R(f.orderVal),'Excl. VAT','var(--gold)')
   + cell('Invoiced',R(f.invoiced),(f.uninvoiced>0?R(f.uninvoiced)+' still to invoice':'fully invoiced'),'#3182ce')
   + cell('Received',R(f.received),'','#38a169')
   + cell('Outstanding',R(f.debtor),(f.overdue?f.overdue+' overdue · '+R(f.overdueVal):'none overdue'),(f.overdue?'#e53e3e':'#805ad5'))
   + cell('Supplier payable',R(f.supPayable),R(f.supInv)+' invoiced to us','#d69e2e')
   + cell('Committed',R(f.committed+f.legacy),f.lines.length+' lines','var(--navy)')
   +'</div>';
  if(f.claims.length){
    h+='<div class="tw" style="max-height:none;border-top:1px solid var(--border)"><table style="min-width:980px">'
     +'<thead><tr><th>Invoice</th><th>Invoice date</th><th>Due</th><th class="num">Value excl.</th>'
     +'<th>Date paid</th><th class="num">Amount paid</th><th class="num">Outstanding</th>'
     +'<th>Status</th><th>Notes</th><th></th></tr></thead><tbody>';
    f.claims.forEach(function(c){
      var v=iv(c),paid=+c.amount_paid||0,out=v-paid;
      var late=!c.date_paid&&c.due_date&&dd(c.due_date)<0;
      h+='<tr><td class="mono" style="font-weight:600">'+(c.invoice_no?esc(c.invoice_no):'#'+(c.claim_no||''))+'</td>'
       +'<td class="mono">'+fd(c.invoice_date||c.date_submitted)+'</td>'
       +'<td class="mono"'+(late?' style="color:#c53030;font-weight:700"':'')+'>'+fd(c.due_date)
         +(late?' <span style="font-size:9px">('+Math.abs(dd(c.due_date))+'d late)</span>':'')+'</td>'
       +'<td class="num">'+N2(v)+'</td>'
       +'<td class="mono">'+(c.date_paid?fd(c.date_paid):'<span style="color:#cbd5e0">&mdash;</span>')+'</td>'
       +'<td class="num">'+(paid?N2(paid):'<span style="color:#cbd5e0">&mdash;</span>')+'</td>'
       +'<td class="num"'+(out>0.5?' style="color:#c53030;font-weight:600"':'')+'>'+(out>0.5?N2(out):'&mdash;')+'</td>'
       +'<td>'+claimBadge(c)+'</td>'
       +'<td style="font-size:11px;color:#4a5568">'+esc(c.notes)+'</td>'
       +'<td><button class="btn-g finEdit" data-id="'+c.id+'">&#9998;</button></td></tr>';
    });
    h+='</tbody></table></div>';
  }else{
    h+='<div style="padding:11px 14px;font-size:11px;color:var(--muted)">No invoices raised against this job yet.</div>';
  }
  return h+'</div>';
}

function claimBadge(c){
  var paid=+c.amount_paid||0, v=+c.invoice_value||+c.value_claimed||0;
  var s;
  if(c.date_paid&&paid>=v-0.5)s='Paid';
  else if(c.date_paid||paid>0)s='Part paid';
  else if(c.due_date&&dd(c.due_date)<0)s='Overdue';
  else if(c.invoice_no||c.invoice_date||c.date_submitted)s='Invoiced';
  else s='Draft';
  var m={'Paid':'b-done','Part paid':'b-prog','Overdue':'b-lost','Invoiced':'b-open','Draft':'b-inv'};
  return '<span class="badge '+m[s]+'">'+s+'</span>';
}

function oClaim(id,ref){
  var c=id?jclaims.filter(function(x){return x.id===id;})[0]:null;
  var job=c?c.job_ref:ref;
  var f=jobFinance(job);
  var o=findOrder(job)||{};
  if(!c){
    var nos=f.claims.map(function(x){return +x.claim_no||0;});
    c={claim_no:(nos.length?Math.max.apply(null,nos):0)+1,job_ref:job,
       invoice_value:Math.max(0,f.uninvoiced),invoice_date:td(),
       due_date:(function(){var d=new Date();d.setDate(d.getDate()+30);return d.toISOString().split('T')[0];})()};
  }
  var v=+c.invoice_value||+c.value_claimed||0;
  openM('<div class="mtitle">'+(id?'Invoice '+(c.invoice_no||('#'+c.claim_no)):'New invoice')+' &mdash; '+esc(job)+'</div>'
   +'<div style="background:#f4f6f9;border-radius:8px;padding:10px;margin-bottom:12px;font-size:11px;line-height:1.7;color:var(--muted)">'
   +esc(o.client||'')+'<br>Order value <b style="color:var(--text)">'+R(f.orderVal)+'</b>'
   +' &middot; invoiced to date <b style="color:var(--text)">'+R(f.invoiced)+'</b>'
   +' &middot; still to invoice <b style="color:var(--text)">'+R(f.uninvoiced)+'</b></div>'
   +'<div class="f2"><div class="mfr"><label>Invoice number</label><input id="clNo2" value="'+esc(c.invoice_no)+'" placeholder="e.g. INV-4182"></div>'
   +'<div class="mfr"><label>Invoice date</label><input type="date" id="clId" value="'+(c.invoice_date||c.date_submitted||'')+'"></div></div>'
   +'<div class="f2"><div class="mfr"><label>Invoice value (excl. VAT)</label><input type="text" inputmode="decimal" step="0.01" id="clVal" value="'+v+'"></div>'
   +'<div class="mfr"><label>Due date</label><input type="date" id="clDue" value="'+(c.due_date||'')+'"></div></div>'
   +'<div class="f2"><div class="mfr"><label>Date paid</label><input type="date" id="clPd" value="'+(c.date_paid||'')+'"></div>'
   +'<div class="mfr"><label>Amount received</label><input type="text" inputmode="decimal" step="0.01" id="clPa" value="'+(+c.amount_paid||0)+'"></div></div>'
   +'<div class="mfr"><label>Client order / reference</label><input id="clRef" value="'+esc(c.client_ref||o.client_po||'')+'"></div>'
   +'<div class="mfr"><label>Notes</label><input id="clNt" value="'+esc(c.notes)+'"></div>'
   +'<div style="font-size:11px;color:var(--muted);margin-bottom:4px;line-height:1.5">'
   +'Ordinary jobs are invoiced. Tender projects stay certification-based and are claimed on the Projects tab.</div>'
   +'<div class="mfoot">'+(id?'<button class="btn btn-del" id="clDel">Delete</button>':'')
   +'<button class="btn" id="clCan">Cancel</button><button class="btn btn-p" id="clSav">Save invoice</button></div>');
  document.getElementById('clCan').addEventListener('click',closeM);
  if(id)document.getElementById('clDel').addEventListener('click',function(){
    cfm('Delete invoice','Delete this invoice record?',function(){
      dbDel('job_claims','id=eq.'+id).then(function(){closeM();return loadFin();})
        .then(function(){go('wip');toast('Invoice deleted','s');});});});
  document.getElementById('clSav').addEventListener('click',function(){
    var b={job_ref:job,claim_no:+c.claim_no||1,invoice_no:gv('clNo2'),
      invoice_date:fmtD(gv('clId')),due_date:fmtD(gv('clDue')),
      invoice_value:gvn('clVal'),value_claimed:gvn('clVal'),
      date_submitted:fmtD(gv('clId')),
      date_paid:fmtD(gv('clPd')),amount_paid:gvn('clPa'),
      client_ref:gv('clRef'),notes:gv('clNt')};
    var paid=b.amount_paid,val=b.invoice_value;
    b.status=(b.date_paid&&paid>=val-0.5)?'Paid':(b.date_paid||paid>0)?'Part paid'
      :(b.due_date&&dd(b.due_date)<0)?'Overdue':(b.invoice_no||b.invoice_date)?'Invoiced':'Draft';
    (id?dbPatch('job_claims','id=eq.'+id,b):dbPost('job_claims',b))
      .then(function(){closeM();return loadFin();})
      .then(function(){go('wip');toast('Invoice saved','s');})
      .catch(function(e){toast(e.message,'e');});
  });
}


/* ---------- Sage purchase-order import ---------- */
var SAGE_FIELDS=[
  ['job','MM number / job reference',1],
  ['po','PO number',1],
  ['podate','PO date',0],
  ['supplier','Supplier name',0],
  ['supcode','Supplier code',0],
  ['descr','Description',0],
  ['qty','Quantity',0],
  ['unit','Unit price excl.',0],
  ['value','Line value excl.',0],
  ['eta','Expected / ETA date',0],
  ['status','Order status',0],
  ['code','Material / stock code',0]
];
function guessCol(hdrs,names){
  for(var i=0;i<names.length;i++){
    for(var j=0;j<hdrs.length;j++){
      if(String(hdrs[j]).trim().toLowerCase()===names[i])return j;
    }
  }
  for(var k=0;k<names.length;k++){
    for(var m=0;m<hdrs.length;m++){
      if(String(hdrs[m]).trim().toLowerCase().indexOf(names[k])>=0)return m;
    }
  }
  return -1;
}
function oSageImport(){
  openM('<div class="mtitle">Import Sage purchase orders</div>'
   +'<div style="border:2px dashed var(--border);border-radius:10px;padding:16px;text-align:center;background:#fcfcfd;margin-bottom:12px">'
   +'<div style="font-size:13px;color:var(--navy);font-weight:600;margin-bottom:5px">Drop your Sage export here, or browse</div>'
   +'<input type="file" id="sgFile" accept=".xlsx,.xls,.csv">'
   +'<div style="font-size:11px;color:var(--muted);line-height:1.6;margin-top:8px">'
   +'Any .xlsx or .csv straight out of Sage. You map the columns on the next step, and the mapping is remembered.</div></div>'
   +'<div id="sgBody"></div>'
   +'<div class="mfoot"><button class="btn" id="sgCan">Close</button>'
   +'<button class="btn btn-p" id="sgGo" style="display:none">Import lines</button></div>');
  document.getElementById('sgCan').addEventListener('click',closeM);
  document.getElementById('sgFile').addEventListener('change',sageRead);
}
function sageRead(ev){
  var f=ev.target.files[0];if(!f)return;
  var body=document.getElementById('sgBody');
  body.innerHTML='<div style="font-size:12px;color:var(--muted)">Reading '+esc(f.name)+'...</div>';
  var rd=new FileReader();
  rd.onload=function(e){
    try{
      var wb=XLSX.read(new Uint8Array(e.target.result),{type:'array',cellDates:true});
      var sn=wb.SheetNames[0];
      var aoa=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,defval:'',raw:false});
      var hr=-1,best=0;
      for(var i=0;i<Math.min(15,aoa.length);i++){
        var filled=(aoa[i]||[]).filter(function(x){return String(x).trim()!=='';}).length;
        if(filled>best){best=filled;hr=i;}
      }
      if(hr<0){body.innerHTML='<div style="color:#9b1c1c;font-size:12px">Could not find a header row.</div>';return;}
      sageHdrs=aoa[hr].map(function(x){return String(x).trim();});
      sageRows=aoa.slice(hr+1).filter(function(r){return (r||[]).some(function(x){return String(x).trim()!=='';});});
      var g={
        job:guessCol(sageHdrs,['order reference','job','mm number','reference','our ref','project']),
        po:guessCol(sageHdrs,['order no','purchase order','po number','po no','document no','order number']),
        podate:guessCol(sageHdrs,['order date','po date','date','document date']),
        supplier:guessCol(sageHdrs,['supplier name','supplier','vendor','account name','creditor']),
        supcode:guessCol(sageHdrs,['supplier code','account code','vendor code','account']),
        descr:guessCol(sageHdrs,['description','item description','details','narration']),
        qty:guessCol(sageHdrs,['quantity','qty','order qty']),
        unit:guessCol(sageHdrs,['unit price','price','rate','unit cost']),
        value:guessCol(sageHdrs,['net value','line total','amount','total excl','value','net amount']),
        eta:guessCol(sageHdrs,['expected date','delivery date','due date','eta']),
        status:guessCol(sageHdrs,['order status','status']),
        code:guessCol(sageHdrs,['stock code','item code','material code','code'])
      };
      sageMap=g;
      var opts=function(sel){
        return '<option value="-1">— not in file —</option>'
         +sageHdrs.map(function(hh,ix){return '<option value="'+ix+'"'+(ix===sel?' selected':'')+'>'+esc(hh||('Column '+(ix+1)))+'</option>';}).join('');};
      var h='<div style="font-size:12px;color:var(--muted);margin-bottom:9px">Sheet <b style="color:var(--text)">'+esc(sn)
       +'</b> &middot; '+sageRows.length+' rows &middot; '+sageHdrs.length+' columns. Check the mapping below.</div>'
       +'<div class="tw" style="max-height:260px;border:1px solid var(--border);border-radius:8px;margin-bottom:11px">'
       +'<table><thead><tr><th>Platform field</th><th>Your column</th><th>First value</th></tr></thead><tbody>';
      SAGE_FIELDS.forEach(function(fd2){
        var sel=g[fd2[0]];
        var sample=(sel>=0&&sageRows[0])?String(sageRows[0][sel]||''):'';
        h+='<tr><td>'+fd2[1]+(fd2[2]?' <span style="color:#c53030">*</span>':'')+'</td>'
         +'<td><select class="sgSel" data-f="'+fd2[0]+'" style="font-size:11px;padding:3px 6px;border:1px solid var(--border);border-radius:5px;max-width:220px">'
         +opts(sel)+'</select></td>'
         +'<td class="mono" style="color:var(--muted)">'+esc(sample.slice(0,30))+'</td></tr>';
      });
      h+='</tbody></table></div><div id="sgPrev"></div>';
      document.getElementById('sgBody').innerHTML=h;
      Array.prototype.forEach.call(document.querySelectorAll('.sgSel'),function(s){
        s.addEventListener('change',function(){sageMap[s.getAttribute('data-f')]=num(s.value);sagePreview();});});
      document.getElementById('sgGo').style.display='';
      document.getElementById('sgGo').addEventListener('click',sageCommit);
      sagePreview();
    }catch(err){body.innerHTML='<div style="color:#9b1c1c;font-size:12px">Could not read that file: '+esc(err.message)+'</div>';}
  };
  rd.readAsArrayBuffer(f);
}
function sageParse(){
  var g=sageMap,out=[],skipped=0,unmatched=[];
  var refs={};orders.forEach(function(o){refs[normRef(o.ref)]=o.ref;});
  var getv=function(r,i){return i>=0?String(r[i]==null?'':r[i]).trim():'';};
  var num=function(s){var v=parseFloat(String(s).replace(/[^\d.\-]/g,''));return isNaN(v)?0:v;};
  (sageRows||[]).forEach(function(r){
    var rawJob=getv(r,g.job),po=getv(r,g.po);
    if(!po){skipped++;return;}
    var m=String(rawJob).toUpperCase().match(/MM\s*\d+(\s*\/\s*[A-Z]+)?/);
    var job=m?normRef(m[0]):'';
    if(!job||!refs[job]){unmatched.push({po:po,job:rawJob,sup:getv(r,g.supplier),val:num(getv(r,g.value))});return;}
    var qty=num(getv(r,g.qty))||1;
    var val=num(getv(r,g.value));
    var unit=num(getv(r,g.unit))||(qty?val/qty:0);
    if(!val)val=unit*qty;
    out.push({job_ref:refs[job],po_no:po,po_date:fmtZA(getv(r,g.podate)),
      supplier:getv(r,g.supplier),supplier_code:getv(r,g.supcode),
      descr:getv(r,g.descr)||'Sage PO '+po,mm_code:getv(r,g.code),
      qty:qty,unit_price:unit,eta:fmtZA(getv(r,g.eta)),
      sage_status:getv(r,g.status)});
  });
  return {rows:out,skipped:skipped,unmatched:unmatched};
}
function sagePreview(){
  var p=sageParse(),el=document.getElementById('sgPrev');
  if(!el)return;
  var have={};
  plines.forEach(function(l){have[normRef(l.job_ref)+'|'+String(l.po_no||'').trim()+'|'+String(l.descr||'').trim()]=1;});
  var fresh=p.rows.filter(function(r){return !have[normRef(r.job_ref)+'|'+r.po_no+'|'+r.descr];});
  var dup=p.rows.length-fresh.length;
  var val=fresh.reduce(function(s,r){return s+r.unit_price*r.qty;},0);
  window._sageFresh=fresh;
  el.innerHTML='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:9px;margin-bottom:10px">'
   +[['Will import',fresh.length,'#38a169'],['Already on file',dup,'#718096'],
     ['No matching MM',p.unmatched.length,'#d69e2e'],['No PO number',p.skipped,'#718096'],
     ['Value',R(val),'#1F4D78']]
    .map(function(x){return '<div style="border:1px solid var(--border);border-radius:8px;padding:8px 11px;border-top:3px solid '+x[2]+'">'
      +'<div class="kpi-l">'+x[0]+'</div><div class="kpi-v" style="font-size:16px">'+x[1]+'</div></div>';}).join('')
   +'</div>'
   +(fresh.length?'<div class="tw" style="max-height:200px;border:1px solid var(--border);border-radius:8px">'
     +'<table><thead><tr><th>MM</th><th>PO No</th><th>PO Date</th><th>Supplier</th><th>Description</th>'
     +'<th class="num">Qty</th><th class="num">Unit</th><th class="num">Value</th></tr></thead><tbody>'
     +fresh.slice(0,40).map(function(r){
        return '<tr><td class="mono">'+esc(r.job_ref)+'</td><td class="mono">'+esc(r.po_no)+'</td>'
         +'<td class="mono">'+fd(r.po_date)+'</td><td>'+esc(r.supplier)+'</td><td>'+esc(r.descr)+'</td>'
         +'<td class="num">'+r.qty+'</td><td class="num">'+N2(r.unit_price)+'</td>'
         +'<td class="num">'+N2(r.unit_price*r.qty)+'</td></tr>';}).join('')
     +'</tbody></table></div>':'<div style="font-size:12px;color:var(--muted)">Nothing new to import with the current mapping.</div>')
   +(p.unmatched.length?'<div style="background:#fffbeb;border:1px solid #fcd34d;color:#92400e;border-radius:8px;padding:9px 12px;font-size:11px;margin-top:10px;line-height:1.55">'
     +'<b>'+p.unmatched.length+' POs carry no MM number that matches an order.</b> They are skipped. Examples: '
     +p.unmatched.slice(0,3).map(function(u){return esc(u.po)+' ('+esc(u.job||'blank')+')';}).join(', ')
     +'. Fixing the reference in Sage at capture is the permanent cure.</div>':'');
}
/* ══════════════ SAGE INVOICE IMPORT (closes the loop on each PO) ══════════════ */
/* ══════════════ MATCHING SAGE INVOICES WITH NO PO NUMBER ══════════════
   Sage's supplier invoice export carries supplier, invoice number, date
   and total - no purchase order and no MM number. These work out which
   open PO each invoice belongs to, and never write anything until the
   user has confirmed. */
/* Sage writes dates day first. new Date('13/11/2026') is invalid, and
   new Date('05/12/2026') silently reads as 12 May instead of 5 December,
   so Sage dates are parsed here, never by the browser. */
function fmtZA(v){
  if(v===null||v===undefined||v==='')return null;
  /* local parts, never toISOString: SAST midnight would roll back a day */
  var iso=function(d){return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);};
  if(v instanceof Date)return isNaN(v.getTime())?null:iso(v);
  var t=String(v).trim();
  if(!t)return null;
  if(/^\d{4}-\d{2}-\d{2}/.test(t))return t.slice(0,10);
  var m=t.match(/^(\d{1,2})[\/\-. ](\d{1,2})[\/\-. ](\d{2,4})$/);
  if(m){
    var a=+m[1],b=+m[2],y=+m[3];
    if(y<100)y+=2000;
    var d=a,mo=b;
    if(a>12&&b<=12){d=a;mo=b;}          /* unambiguous day first */
    else if(b>12&&a<=12){d=b;mo=a;}     /* unambiguous month first */
    if(d<1||d>31||mo<1||mo>12)return null;
    return y+'-'+('0'+mo).slice(-2)+'-'+('0'+d).slice(-2);
  }
  /* 13 Nov 2026 and similar */
  var dt=new Date(t);
  return isNaN(dt.getTime())?null:iso(dt);
}
var sgiLink={};          /* row index -> the PO the user settled on */
/* Sage's supplier invoice export carries the VAT-inclusive total. Every
   figure on this platform is excl VAT, so VAT comes off once, as the row is
   read, and everything downstream - matching, the patches, the totals on the
   review screen - works in net rands. */
var SAGE_VAT=0.15;
/* One-off correction mode. Off by default. When on, an invoice already on the
   ledger has its figures rewritten from the file - but it keeps the PO it is
   already linked to, so a correction pass can never re-link an invoice to a
   different order. Fill-blanks-only is restored the moment it is switched off. */
var sgiOverride=false;
function exVat(x){
  var v=parseFloat(String(x).replace(/[^\d.\-]/g,''));
  if(isNaN(v))return 0;
  return Math.round((v/(1+SAGE_VAT))*100)/100;
}
/* corrections made on the review screen, keyed by procurement line id.
   They are re-applied after every re-parse, so changing a match does not
   throw away what has been typed, and they win over whatever Sage sent. */
var sgiEdit={},sgiSkip={};
var SGI_EDITABLE=['inv_no','inv_date','inv_value','actual_delivery'];
function sgiApplyEdits(P){
  return P.filter(function(p){
    p.skip=!!sgiSkip[p.id];
    var e=sgiEdit[p.id];
    if(e)SGI_EDITABLE.forEach(function(k){
      if(!(k in e))return;
      var v=e[k];
      if(v===''||v===null)delete p.body[k];
      else p.body[k]=(k==='inv_value')?+v:v;
      if(k==='inv_no')p.newInv=p.body.inv_no!==undefined;
      if(k==='actual_delivery')p.newDel=p.body.actual_delivery!==undefined;
    });
    p.edited=!!(e&&SGI_EDITABLE.some(function(k){return k in e;}));
    /* a row that would now write nothing at all is not worth sending */
    return p.skip||['inv_no','inv_date','inv_value','actual_delivery','pay_date','pay_amount','pay_status']
      .some(function(k){return p.body[k]!==undefined;});
  });
}
var SUP_NOISE=/\b(PTY|LTD|LIMITED|CC|INC|T\/A|TA|RTB|GROUP|HOLDINGS|SA|RSA|AFRICA|SUPPLIES|SUPPLY|ENGINEERING|TRADING|PROJECTS|SERVICES|INDUSTRIAL|STEEL|AND|THE)\b/g;
function supNorm(s){
  return String(s||'').toUpperCase().replace(/[^A-Z0-9 ]/g,' ')
    .replace(/\s+/g,' ').trim();
}
function supTokens(s){
  return supNorm(s).replace(SUP_NOISE,' ').replace(/\s+/g,' ').trim().split(' ')
    .filter(function(t){return t.length>2;});
}
/* Sage and the platform rarely spell a supplier the same way */
function supSame(a,b){
  var A=supNorm(a),B=supNorm(b);
  if(!A||!B)return 0;
  if(A===B)return 1;
  if(A.indexOf(B)===0||B.indexOf(A)===0)return 0.9;
  var ta=supTokens(a),tb=supTokens(b);
  if(!ta.length||!tb.length)return 0;
  var hit=0;
  ta.forEach(function(t){if(tb.indexOf(t)>=0)hit++;});
  if(!hit)return 0;
  return 0.5+0.4*(hit/Math.max(ta.length,tb.length));
}
/* every PO on the ledger that has not been invoiced yet */
function openPOIndex(){
  var m={};
  plines.forEach(function(l){
    var po=normRef(l.po_no);
    if(!po)return;
    if(!m[po])m[po]={po:l.po_no,key:po,supplier:l.supplier||'',date:l.po_date||'',
      lines:[],total:0,invoiced:0,jobs:{}};
    var b=m[po];
    b.lines.push(l);
    b.total+=lineTotal(l);
    if(l.inv_no)b.invoiced+=(+l.inv_value||lineTotal(l));
    b.jobs[normRef(l.job_ref)]=1;
    if(!b.date&&l.po_date)b.date=l.po_date;
    if(!b.supplier&&l.supplier)b.supplier=l.supplier;
  });
  return Object.keys(m).map(function(k){
    var b=m[k];
    b.remaining=Math.round((b.total-b.invoiced)*100)/100;
    b.open=b.lines.some(function(l){return !l.inv_no;});
    b.nJobs=Object.keys(b.jobs).length;
    b.job=Object.keys(b.jobs)[0]||'';
    return b;
  });
}
/* score one invoice against one PO */
function scorePO(b,sup,val,date){
  var sc=supSame(sup,b.supplier);
  if(sc<0.5)return null;
  var why=[],score=sc*40;                       /* supplier is worth 40 */
  /* val arrives net - VAT was taken off when the row was read */
  var best=null;
  [['order total',b.total],['still to invoice',b.remaining]].forEach(function(t){
    if(!(t[1]>0))return;
    var d=Math.abs(val-t[1]), rel=d/t[1];
    var s=rel<=0.005?55:rel<=0.02?42:rel<=0.05?26:0;
    if(s&&(!best||s>best.s))best={s:s,how:t[0],rel:rel};
  });
  if(!best)return null;
  score+=best.s;
  why.push('matches the '+best.how
    +(best.rel<=0.005?' exactly':' to within '+Math.round(best.rel*1000)/10+'%'));
  /* an invoice cannot predate its order */
  if(b.date&&date){
    if(date<b.date)return null;
    var gap=Math.round((new Date(date)-new Date(b.date))/86400000);
    if(gap<=120)score+=5; else score-=10;
  }
  if(b.open)score+=5; else score-=25;           /* prefer POs still open */
  if(sc===1)why.unshift('same supplier');
  else why.unshift('supplier looks like '+b.supplier);
  return {po:b.po,key:b.key,score:Math.round(score),why:why.join(', '),b:b};
}
function matchInvoice(sup,val,date,IDX){
  var out=[];
  IDX.forEach(function(b){
    var r=scorePO(b,sup,val,date);
    if(r)out.push(r);
  });
  out.sort(function(a,b){return b.score-a.score;});
  var top=out[0],second=out[1];
  var conf='none';
  if(top){
    if(top.score>=90&&(!second||top.score-second.score>=15))conf='high';
    else if(top.score>=70)conf='likely';
    else if(top.score>=55)conf='possible';
    else conf='weak';
  }
  return {best:top||null,all:out.slice(0,8),conf:conf,
          ambiguous:!!(top&&second&&top.score-second.score<10)};
}
/* a PO or MM number hiding in any column */
function sageScanRef(row){
  var hay=(row||[]).map(function(c){return String(c==null?'':c);}).join(' ').toUpperCase();
  var m=hay.match(/\bPO\s*0*(\d{4,})\b/);
  if(m)return {kind:'po',v:m[0].replace(/\s+/g,'')};
  var j=hay.match(/\bMM\s*\d{3,}(?:\/[A-Z]+)?\b/);
  if(j)return {kind:'mm',v:normRef(j[0])};
  return null;
}
var CONF_COL={high:'#2F7A4F',likely:'#2E74B5',possible:'#C8891A',weak:'#D4663A',none:'#C0392B'};
var CONF_LBL={high:'Confident',likely:'Likely',possible:'Possible',weak:'Weak',none:'No match'};
function confPill(c){
  return '<span style="font-size:9.5px;font-weight:700;padding:2px 7px;border-radius:4px;white-space:nowrap;'
   +'background:'+CONF_COL[c]+'18;color:'+CONF_COL[c]+'">'+CONF_LBL[c]+'</span>';
}

var SGI_FIELDS=[
  ['po','Purchase order number &mdash; leave blank if Sage has none',0],
  ['inv','Supplier invoice number',1],
  ['invdate','Invoice date',0],
  ['invvalue','Invoice total as Sage exports it \u2014 VAT inclusive',0],
  ['deliv','Delivery / GRN date',0],
  ['paydate','Payment date',0],
  ['paystatus','Payment status',0],
  ['outstanding','Outstanding / balance \u2014 VAT inclusive',0],
  ['supplier','Supplier name',0]
];
function oSageInv(){
  openM('<div class="mtitle">Import Sage supplier invoices</div>'
   +'<div style="background:#f0fff4;border:1px solid #c6f6d5;color:#276749;border-radius:8px;padding:10px 13px;font-size:11.5px;line-height:1.6;margin-bottom:12px">'
   +'This closes the loop on purchase orders already on the platform. Where Sage exports a <b>PO number</b> it matches on that. '
   +'Where it does not \u2014 the supplier invoice list has no PO column \u2014 each invoice is matched on <b>supplier, value and date</b> '
   +'against the orders already on the ledger, and you confirm every one before anything is written. '
   +'It fills in the invoice number, invoice date, delivery date and whether it has been paid, so the WIP stops showing a PO '
   +'as open at the supplier once it is settled. Nothing is created or deleted. '
   +'<b>Sage exports VAT-inclusive totals and this platform runs on excl-VAT figures, so VAT at '
   +Math.round(SAGE_VAT*100)+'% is taken off every value as it is read</b> \u2014 the figures you review below are already net.</div>'
   +'<div style="border:2px dashed var(--border);border-radius:10px;padding:16px;text-align:center;background:#fcfcfd;margin-bottom:12px">'
   +'<div style="font-size:13px;color:var(--navy);font-weight:600;margin-bottom:5px">Drop your Sage invoice / creditors export here, or browse</div>'
   +'<input type="file" id="sviFile" accept=".xlsx,.xls,.csv">'
   +'<div style="font-size:11px;color:var(--muted);line-height:1.6;margin-top:8px">'
   +'Any .xlsx or .csv. You map the columns on the next step.</div></div>'
   +'<div id="sviBody"></div>'
   +'<div class="mfoot"><button class="btn" id="sviCan">Close</button>'
   +'<button class="btn btn-p" id="sviGo" style="display:none">Update lines</button></div>',true);
  document.getElementById('sviCan').addEventListener('click',closeM);
  document.getElementById('sviFile').addEventListener('change',sageInvRead);
}
function sageInvRead(ev){
  var f=ev.target.files[0];if(!f)return;
  var body=document.getElementById('sviBody');
  body.innerHTML='<div style="font-size:12px;color:var(--muted)">Reading '+esc(f.name)+'...</div>';
  var rd=new FileReader();
  rd.onload=function(e){
    try{
      var wb=XLSX.read(new Uint8Array(e.target.result),{type:'array',cellDates:true});
      var sn=wb.SheetNames[0];
      var aoa=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,defval:'',raw:false});
      var hr=-1,best=0;
      for(var i=0;i<Math.min(15,aoa.length);i++){
        var filled=(aoa[i]||[]).filter(function(x){return String(x).trim()!=='';}).length;
        if(filled>best){best=filled;hr=i;}
      }
      if(hr<0){body.innerHTML='<div style="color:#9b1c1c;font-size:12px">Could not find a header row.</div>';return;}
      sgiHdrs=aoa[hr].map(function(x){return String(x).trim();});
      sgiRows=aoa.slice(hr+1).filter(function(r){return (r||[]).some(function(x){return String(x).trim()!=='';});});
      sgiMap={
        po:guessCol(sgiHdrs,['order no','purchase order','po number','po no','purchase order no','our order','order number']),
        inv:guessCol(sgiHdrs,['invoice no','invoice number','supplier invoice','document no','tax invoice','inv no','reference']),
        invdate:guessCol(sgiHdrs,['invoice date','document date','date','tax invoice date']),
        invvalue:guessCol(sgiHdrs,['total excl','net amount','amount excl','invoice value','net value','amount','total']),
        deliv:guessCol(sgiHdrs,['delivery date','grn date','received date','goods received','delivered']),
        paydate:guessCol(sgiHdrs,['payment date','paid date','date paid','settled']),
        paystatus:guessCol(sgiHdrs,['payment status','status','paid','settlement status']),
        outstanding:guessCol(sgiHdrs,['outstanding','balance','amount due','due','open amount']),
        supplier:guessCol(sgiHdrs,['supplier name','supplier','vendor','account name','creditor'])
      };
      var opts=function(sel){
        return '<option value="-1">— not in file —</option>'
         +sgiHdrs.map(function(hh,ix){return '<option value="'+ix+'"'+(ix===sel?' selected':'')+'>'+esc(hh||('Column '+(ix+1)))+'</option>';}).join('');};
      var h='<div style="font-size:12px;color:var(--muted);margin-bottom:9px">Sheet <b style="color:var(--text)">'+esc(sn)
       +'</b> &middot; '+sgiRows.length+' rows &middot; '+sgiHdrs.length+' columns. Check the mapping below.</div>'
       +'<div class="tw" style="max-height:250px;border:1px solid var(--border);border-radius:8px;margin-bottom:10px">'
       +'<table><thead><tr><th>Platform field</th><th>Your column</th><th>First value</th></tr></thead><tbody>';
      SGI_FIELDS.forEach(function(fd2){
        var sel=sgiMap[fd2[0]];
        var sample=(sel>=0&&sgiRows[0])?String(sgiRows[0][sel]||''):'';
        h+='<tr><td>'+fd2[1]+(fd2[2]?' <span style="color:#c53030">*</span>':'')+'</td>'
         +'<td><select class="sviSel" data-f="'+fd2[0]+'" style="font-size:11px;padding:3px 6px;border:1px solid var(--border);border-radius:5px;max-width:220px">'
         +opts(sel)+'</select></td>'
         +'<td class="mono" style="color:var(--muted)">'+esc(sample.slice(0,30))+'</td></tr>';
      });
      h+='</tbody></table></div>'
       +'<label style="display:flex;gap:8px;align-items:flex-start;font-size:11.5px;color:#2d3340;background:#f4f6f9;border-radius:7px;padding:9px 11px;margin-bottom:11px;cursor:pointer">'
       +'<input type="checkbox" id="sviEta" checked style="margin-top:2px">'
       +'<span>Where no delivery date is in the file, use the <b>invoice date</b> as the actual delivery date. '
       +'Suppliers invoice on delivery, so the invoice date is the closest real record of when the goods landed.</span></label>'
       +'<label style="display:flex;gap:8px;align-items:flex-start;font-size:11.5px;color:#7B341E;background:#FFF7ED;'
       +'border:1px solid #FDBA74;border-radius:7px;padding:9px 11px;margin-bottom:11px;cursor:pointer">'
       +'<input type="checkbox" id="sviOvr" style="margin-top:2px">'
       +'<span><b>Correction pass \u2014 overwrite figures already imported.</b> Normally an invoice already on the '
       +'platform is left exactly as it is. Tick this and the invoice date, value, delivery date and payment are '
       +'rewritten from this file. The purchase order each invoice is linked to does <b>not</b> change, so this cannot '
       +'re-link anything. Every change is shown as <i>was \u2192 now</i> below before anything is written. '
       +'Use it to put right a batch that came in wrong, then untick it.</span></label>'
       +'<div id="sviPrev"></div>';
      document.getElementById('sviBody').innerHTML=h;
      Array.prototype.forEach.call(document.querySelectorAll('.sviSel'),function(x){
        x.addEventListener('change',function(){sgiMap[x.getAttribute('data-f')]=num(x.value);sageInvPreview();});});
      var ck=document.getElementById('sviEta');
      if(ck)ck.addEventListener('change',sageInvPreview);
      var ov=document.getElementById('sviOvr');
      if(ov)ov.addEventListener('change',function(){
        sgiOverride=ov.checked;sgiEdit={};sgiSkip={};sageInvPreview();});
      sgiLink={};sgiEdit={};sgiSkip={};sgiOverride=false;
      document.getElementById('sviGo').style.display='';
      document.getElementById('sviGo').addEventListener('click',sageInvCommit);
      sageInvPreview();
    }catch(err){body.innerHTML='<div style="color:#9b1c1c;font-size:12px">Could not read that file: '+esc(err.message)+'</div>';}
  };
  rd.readAsArrayBuffer(f);
}
function sageInvParse(){
  var g=sgiMap;
  var useInvAsEta=!!(document.getElementById('sviEta')||{}).checked;
  var getv=function(r,i){return i>=0?String(r[i]==null?'':r[i]).trim():'';};
  var num=function(x){var v=parseFloat(String(x).replace(/[^\d.\-]/g,''));return isNaN(v)?0:v;};
  /* index the procurement ledger by PO number */
  var byPO={};
  plines.forEach(function(l){
    var k=normRef(l.po_no);
    if(!k)return;
    if(!byPO[k])byPO[k]=[];
    byPO[k].push(l);
  });
  var hits=[],noPO=[],noMatch=[],blank=0,repeat=[];
  var IDX=openPOIndex();
  window._sgiRows=[];
  /* an invoice already on the ledger was linked once and settled once.
     It is never re-matched - only its payment state is allowed to move on. */
  var patchesRepeat=[];
  var haveInv={};
  plines.forEach(function(l){
    var k=normRef(l.inv_no);
    if(!k)return;
    if(!haveInv[k])haveInv[k]=[];
    haveInv[k].push(l);
  });
  (sgiRows||[]).forEach(function(r,ri){
    var po=getv(r,g.po),inv=getv(r,g.inv);
    var sup=getv(r,g.supplier),val=exVat(getv(r,g.invvalue)),dt=fmtZA(getv(r,g.invdate));
    if(!po&&!inv){blank++;return;}
    /* seen this invoice before? leave the link and the detail alone */
    var prior=inv?haveInv[normRef(inv)]:null;
    if(prior&&prior.length){
      repeat.push({inv:inv,sup:sup,po:prior[0].po_no||'',n:prior.length});
      var pstatR=getv(r,g.paystatus),psR=pstatR.toLowerCase();
      var payR=fmtZA(getv(r,g.paydate));
      var outRawR=getv(r,g.outstanding),outR=exVat(outRawR);
      var saysPaidR=(psR.indexOf('paid')>=0&&psR.indexOf('unpaid')<0&&psR.indexOf('not paid')<0&&psR.indexOf('part')<0)
                 ||psR==='y'||psR==='yes'||psR==='true'||psR.indexOf('settled')>=0;
      var balNilR=(g.outstanding>=0&&outRawR!==''&&num(outRawR)===0);
      var paidR=!!payR||saysPaidR||balNilR;
      var delivR=fmtZA(getv(r,g.deliv))||(useInvAsEta?dt:'');
      var valR=exVat(getv(r,g.invvalue));
      if(sgiOverride){
        /* correction pass - rewrite the figures on the lines this invoice
           already sits on, apportioned the same way the first import did */
        var baseR=prior.reduce(function(a,l){return a+(+l.inv_value||lineTotal(l));},0);
        prior.forEach(function(l){
          var shareR=baseR>0?((+l.inv_value||lineTotal(l))/baseR):1/prior.length;
          var bb={inv_source:'sage',updated_by:(cUser&&cUser.name)||'',
                  updated_at:new Date().toISOString()};
          var was={};
          if(dt&&l.inv_date!==dt){was.inv_date=l.inv_date;bb.inv_date=dt;}
          if(valR){
            var nv=Math.round(valR*shareR*100)/100;
            if(+l.inv_value!==nv){was.inv_value=+l.inv_value||0;bb.inv_value=nv;}
          }
          if(delivR&&l.actual_delivery!==delivR){was.actual_delivery=l.actual_delivery;bb.actual_delivery=delivR;}
          if(paidR){
            var pd=payR||bb.inv_date||l.inv_date||dt||td();
            if(l.pay_date!==pd){was.pay_date=l.pay_date;bb.pay_date=pd;}
            var pa=Math.round((valR||lineTotal(l))*shareR*100)/100;
            if(+l.pay_amount!==pa){was.pay_amount=+l.pay_amount||0;bb.pay_amount=pa;}
            bb.pay_status='Paid';bb.outstanding=0;
          }else{
            bb.pay_status=pstatR||'Unpaid';
            var no=Math.round(outR*shareR*100)/100;
            if(outRawR!==''&&+l.outstanding!==no){was.outstanding=+l.outstanding||0;bb.outstanding=no;}
          }
          if(!Object.keys(was).length)return;     /* nothing actually moves */
          patchesRepeat.push({id:l.id,job:l.job_ref,po:l.po_no,inv:inv,body:bb,was:was,
            paid:paidR,line:l,newInv:false,newDel:bb.actual_delivery!==undefined,
            newPay:bb.pay_date!==undefined,repeat:true,ovr:true});
        });
        return;
      }
      if(!paidR)return;                      /* still unpaid, nothing new */
      prior.forEach(function(l){
        if(l.pay_date)return;                /* already settled here */
        var bb={pay_status:'Paid',inv_source:'sage',
          updated_by:(cUser&&cUser.name)||'',updated_at:new Date().toISOString()};
        bb.pay_date=payR||l.inv_date||dt||td();
        if(!(+l.pay_amount))bb.pay_amount=+l.inv_value||lineTotal(l);
        bb.outstanding=0;
        patchesRepeat.push({id:l.id,job:l.job_ref,po:l.po_no,inv:inv,body:bb,
          paid:true,line:l,newInv:false,newDel:false,newPay:true,repeat:true});
      });
      return;
    }
    /* no PO column? look for one hiding in any other column */
    var found=null;
    if(!po){
      var sc=sageScanRef(r);
      if(sc&&sc.kind==='po'){po=sc.v;found='found in the file';}
    }
    /* still nothing? work it out from supplier, value and date */
    var mi=null;
    if(!po){
      mi=matchInvoice(sup,val,dt,IDX);
      var chosen=sgiLink[ri];
      if(chosen===undefined&&mi.best&&(mi.conf==='high'||mi.conf==='likely'))chosen=mi.best.po;
      if(chosen&&chosen!=='__skip')po=chosen;
      window._sgiRows.push({ri:ri,inv:inv,sup:sup,val:val,dt:dt,m:mi,chosen:chosen});
    }
    if(!po){noPO.push({inv:inv,sup:sup,val:val,m:mi});return;}
    var k=normRef(po);
    var L=byPO[k];
    if(!L||!L.length){noMatch.push({po:po,inv:inv,sup:sup,val:val});return;}
    var invDate=fmtZA(getv(r,g.invdate));
    var delivDate=fmtZA(getv(r,g.deliv))||(useInvAsEta?invDate:'');
    var payDate=fmtZA(getv(r,g.paydate));
    var pstat=getv(r,g.paystatus);
    var outRaw=getv(r,g.outstanding);
    var out=exVat(outRaw);
    var value=exVat(getv(r,g.invvalue));
    /* paid when there is a payment date, or the status says so, or the balance is nil */
    var ps=pstat.toLowerCase();
    var saysPaid=(ps.indexOf('paid')>=0&&ps.indexOf('unpaid')<0&&ps.indexOf('not paid')<0&&ps.indexOf('part')<0)
              ||ps==='y'||ps==='yes'||ps==='true'||ps.indexOf('settled')>=0;
    var balNil=(g.outstanding>=0&&outRaw!==''&&num(outRaw)===0);
    var paid=!!payDate||saysPaid||balNil;
    if(paid&&!payDate)payDate=invDate;
    hits.push({po:po,key:k,inv:inv,invDate:invDate,delivDate:delivDate,payDate:payDate,
      paid:paid,pstat:pstat,out:out,value:value,lines:L,sup:getv(r,g.supplier)});
  });
  /* one invoice row can cover several ledger lines — apportion on line value */
  var patches=patchesRepeat.slice(),touched={};
  hits.forEach(function(h){
    var base=h.lines.reduce(function(a,l){return a+lineTotal(l);},0);
    h.lines.forEach(function(l){
      var share=base>0?lineTotal(l)/base:1/h.lines.length;
      var b={};
      /* fill blanks only - a value already on the ledger was either
         imported once or corrected by hand, and an import never undoes it */
      if(h.inv&&!l.inv_no)b.inv_no=h.inv;
      if(h.invDate&&!l.inv_date)b.inv_date=h.invDate;
      if(h.value&&!(+l.inv_value))b.inv_value=Math.round(h.value*share*100)/100;
      if(h.delivDate&&!l.actual_delivery)b.actual_delivery=h.delivDate;
      if(h.paid){
        if(h.payDate&&!l.pay_date)b.pay_date=h.payDate;
        if(!(+l.pay_amount))b.pay_amount=Math.round((h.value||lineTotal(l))*share*100)/100;
      }
      if(!l.pay_status||(h.paid&&l.pay_status!=='Paid'))b.pay_status=h.paid?'Paid':(h.pstat||'Unpaid');
      if(h.out&&!(+l.outstanding))b.outstanding=Math.round(h.out*share*100)/100;
      b.inv_source='sage';
      b.updated_by=(cUser&&cUser.name)||'';
      b.updated_at=new Date().toISOString();
      /* skip rows where nothing meaningful actually changes */
      var real=['inv_no','inv_date','inv_value','actual_delivery','pay_date','pay_amount'].some(function(k2){return b[k2]!==undefined;});
      if(!real&&String(l.pay_status||'')===b.pay_status)return;
      patches.push({id:l.id,job:l.job_ref,po:h.po,inv:h.inv,body:b,
        paid:h.paid,line:l,newInv:b.inv_no!==undefined,newDel:b.actual_delivery!==undefined,newPay:b.pay_date!==undefined});
      touched[l.id]=1;
    });
  });
  return {patches:patches,hits:hits,noPO:noPO,noMatch:noMatch,blank:blank,repeat:repeat};
}
function R2(v){return 'R '+N2(+v||0);}
/* the confirm screen for invoices Sage gave us no PO for */
function sageMatchBlock(){
  var R=window._sgiRows||[];
  if(!R.length)return '';
  var IDX=openPOIndex();
  var settled=R.filter(function(x){return x.chosen&&x.chosen!=='__skip';}).length;
  var rows=R.map(function(x){
    var opts=['<option value="__skip"'+(x.chosen==='__skip'?' selected':'')+'>&mdash; leave it for now &mdash;</option>'];
    var seen={};
    (x.m?x.m.all:[]).forEach(function(c){
      seen[c.key]=1;
      opts.push('<option value="'+esc(c.po)+'"'+(x.chosen===c.po?' selected':'')+'>'
        +esc(c.po)+' &middot; '+esc(c.b.supplier||'')+' &middot; '+R2(c.b.remaining||c.b.total)
        +(c.b.job?' &middot; '+esc(c.b.job):'')+'  ('+c.score+')</option>');});
    var rest=IDX.filter(function(b){return !seen[b.key]&&b.open;})
      .sort(function(a,b){return (a.po<b.po?-1:1);});
    if(rest.length){
      opts.push('<option disabled>&mdash; every other open PO &mdash;</option>');
      rest.forEach(function(b){
        opts.push('<option value="'+esc(b.po)+'"'+(x.chosen===b.po?' selected':'')+'>'
          +esc(b.po)+' &middot; '+esc(b.supplier||'no supplier')+' &middot; '+R2(b.remaining||b.total)
          +(b.job?' &middot; '+esc(b.job):'')+'</option>');});}
    var conf=x.m?x.m.conf:'none';
    return '<tr'+(x.chosen&&x.chosen!=='__skip'?' style="background:#F7FBF8"':'')+'>'
     +'<td class="mono" style="font-size:11px">'+esc(x.inv||'')+'</td>'
     +'<td style="font-size:11px">'+esc(x.sup||'')+'</td>'
     +'<td class="mono" style="font-size:11px">'+(x.dt?fd(x.dt):'&mdash;')+'</td>'
     +'<td class="num mono" style="font-size:11px">'+(x.val?N2(x.val):'&mdash;')+'</td>'
     +'<td>'+confPill(conf)+(x.m&&x.m.ambiguous?'<span style="display:block;font-size:9px;color:#C0392B;font-weight:600">two look alike</span>':'')+'</td>'
     +'<td><select class="sgiSel" data-ri="'+x.ri+'" style="font-size:11px;padding:4px 6px;border:1px solid var(--border);border-radius:5px;max-width:340px">'
       +opts.join('')+'</select>'
       +(x.m&&x.m.best?'<span style="display:block;font-size:10px;color:var(--muted);margin-top:2px">'+esc(x.m.best.why)+'</span>':'')
       +'</td></tr>';}).join('');
  return '<div style="background:#fffbeb;border:1px solid #fcd34d;border-radius:8px;padding:11px 13px;font-size:11.5px;color:#92400e;line-height:1.6;margin-bottom:9px">'
   +'<b>'+R.length+' invoice'+(R.length===1?'':'s')+' came in with no purchase order number.</b> '
   +'Sage does not export one, so each has been matched on supplier, value and date against the purchase orders already on the ledger. '
   +'<b>'+settled+' of '+R.length+'</b> have been worked out &mdash; check them and correct any that are wrong. '
   +'Nothing is written until you press the button at the bottom.</div>'
   +'<div class="tw" style="max-height:270px;border:1px solid var(--border);border-radius:8px;margin-bottom:11px">'
   +'<table><thead><tr><th>Invoice</th><th>Supplier</th><th>Date</th><th class="num">Value</th>'
   +'<th>Match</th><th>Purchase order it belongs to</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
}
function sageInvPreview(){
  var r=sageInvParse(),el=document.getElementById('sviPrev');
  if(!el)return;
  r.patches=sgiApplyEdits(r.patches);
  var live=r.patches.filter(function(p2){return !p2.skip;});
  window._sgiPatch=live;
  var nEdit=live.filter(function(p2){return p2.edited;}).length;
  var nSkip=r.patches.length-live.length;
  var jobs={};live.forEach(function(p2){jobs[normRef(p2.job)]=1;});
  var invV=r.hits.reduce(function(a,h){return a+num(h.value);},0);
  var paidN=live.filter(function(p2){return p2.paid;}).length;
  el.innerHTML=sageMatchBlock()
   +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:9px;margin-bottom:10px">'
   +[['Lines to update',live.length,'#38a169'],
     ['MM numbers',Object.keys(jobs).length,'#1F4D78'],
     ['Marked paid',paidN,'#276749'],
     ['PO not on platform',r.noMatch.length,'#d69e2e'],
     ['No PO number',r.noPO.length,'#718096'],
     [sgiOverride?'Corrected':'Already captured',(r.repeat||[]).length,sgiOverride?'#C05621':'#58595B'],
     ['Invoice value excl VAT',R(invV),'#2E74B5'],
     ['Same, VAT inclusive',R(invV*(1+SAGE_VAT)),'#718096']]
    .map(function(x){return '<div style="border:1px solid var(--border);border-radius:8px;padding:8px 11px;border-top:3px solid '+x[2]+'">'
      +'<div class="kpi-l">'+x[0]+'</div><div class="kpi-v" style="font-size:16px">'+x[1]+'</div></div>';}).join('')
   +'</div>'
   +(r.patches.length?'<div class="tw" style="max-height:220px;border:1px solid var(--border);border-radius:8px">'
     +'<table><thead><tr><th>Use</th><th>MM</th><th>PO No</th><th>Code</th><th>Supplier</th><th>INV No</th><th>INV Date</th>'
     +'<th class="num">INV Value</th><th>Delivered</th><th>Paid</th><th>Writes</th></tr></thead><tbody>'
     +r.patches.slice(0,60).map(function(p2){
        var b=p2.body,wr=[];
        if(p2.newInv)wr.push('invoice');
        if(p2.newDel)wr.push('delivery');
        if(p2.newPay)wr.push('payment');
        var ed=sgiEdit[p2.id]||{};
        var inp=function(k,v,ty,w){
          var at=(ty==='number')?'type="text" inputmode="decimal"':'type="'+ty+'"';
          return '<input class="sgiE" data-id="'+esc(p2.id)+'" data-k="'+k+'" '+at+' value="'+esc(v==null?'':v)+'"'
           +' style="width:'+w+';font-size:11px;padding:3px 5px;border:1px solid '+((k in ed)?'#F0B429':'var(--border)')+';'
           +'border-radius:4px;background:'+((k in ed)?'#FFF8E1':'#fff')+'">';};
        return '<tr style="'+(p2.skip?'opacity:.42':(p2.edited?'background:#FFFDF5':''))+'">'
         +'<td><input type="checkbox" class="sgiUse" data-id="'+esc(p2.id)+'"'+(p2.skip?'':' checked')
           +' title="Untick to leave this line out of the import"></td>'
         +'<td class="mono">'+esc(p2.job)+'</td><td class="mono">'+esc(p2.po)+'</td>'
         +'<td class="mono">'+esc(p2.line.mm_code||'')+'</td><td>'+esc(p2.line.supplier||'')+'</td>'
         +'<td>'+inp('inv_no',b.inv_no!==undefined?b.inv_no:(p2.line.inv_no||''),'text','96px')+'</td>'
         +'<td>'+inp('inv_date',b.inv_date!==undefined?b.inv_date:(p2.line.inv_date||''),'date','128px')+'</td>'
         +'<td class="num">'+inp('inv_value',b.inv_value!==undefined?b.inv_value:((+p2.line.inv_value)||''),'number','92px')+'</td>'
         +'<td>'+inp('actual_delivery',b.actual_delivery!==undefined?b.actual_delivery:(p2.line.actual_delivery||''),'date','128px')+'</td>'
         +'<td>'+(p2.paid?'<span class="badge b-done">Paid</span>':'<span class="badge b-open">Unpaid</span>')+'</td>'
         +'<td style="font-size:10px;color:var(--muted)">'+(wr.join(', ')||'status only')
           +(p2.skip?' \u00b7 <b>skipped</b>':(p2.edited?' \u00b7 <b style="color:#92400e">edited</b>':''))
           +(p2.was?'<div style="color:#7B341E;margin-top:2px">'+Object.keys(p2.was).map(function(k){
               var wv=p2.was[k],nv=p2.body[k];
               var f2=function(x){return (k==='inv_value'||k==='pay_amount'||k==='outstanding')
                 ?(x?N2(x):'0.00'):(x?fd(x):'\u2014');};
               return k.replace(/_/g,' ')+' '+f2(wv)+' \u2192 <b>'+f2(nv)+'</b>';}).join('<br>')+'</div>':'')
           +'</td></tr>';}).join('')
     +'</tbody></table></div>'
     +'<div style="font-size:11px;color:var(--muted);margin-top:7px;line-height:1.55">'
     +'Every figure above can be typed over before anything is written \u2014 what is in these boxes is what goes to the platform, not what Sage sent. '
     +'Clear a box to leave that field untouched. Untick <b>Use</b> to skip a line.'
     +(nEdit?' <b style="color:#92400e">'+nEdit+' line'+(nEdit===1?'':'s')+' edited by hand.</b>':'')
     +(nSkip?' <b>'+nSkip+' skipped.</b>':'')
     +'</div>':'<div style="font-size:12px;color:var(--muted)">Nothing to update with the current mapping — either the POs are not on the platform yet, or these invoices are already captured.</div>')
   +(r.noMatch.length?'<div style="background:#fffbeb;border:1px solid #fcd34d;color:#92400e;border-radius:8px;padding:9px 12px;font-size:11px;margin-top:10px;line-height:1.55">'
     +'<b>'+r.noMatch.length+' invoice'+(r.noMatch.length===1?'':'s')+' reference a PO that is not on the platform.</b> '
     +'Run <b>Import Sage POs</b> first, then this again. Examples: '
     +r.noMatch.slice(0,3).map(function(u){return esc(u.po)+' → inv '+esc(u.inv||'blank');}).join(', ')+'.</div>':'')
   +((r.repeat||[]).length?'<div style="background:#f3f4f6;border:1px solid var(--border);color:var(--muted);border-radius:8px;padding:9px 12px;font-size:11px;margin-top:10px;line-height:1.55">'
     +'<b>'+r.repeat.length+' invoice'+(r.repeat.length===1?' is':'s are')+' already on the platform.</b> '
     +(sgiOverride
       ? 'Correction pass is on, so their figures are being rewritten from this file \u2014 every change is listed as was \u2192 now above. Their PO links are untouched. '
       : 'Their link to a PO and everything captured against them is left exactly as it is, including any correction you made by hand. '
        +'The only thing an import still changes on them is an unpaid line turning Paid. ')
     +'Examples: '
     +r.repeat.slice(0,3).map(function(u){return esc(u.inv)+' on '+esc(u.po||'?');}).join(', ')+'.</div>':'');
  Array.prototype.forEach.call(document.querySelectorAll('.sgiSel'),function(sel){
    sel.addEventListener('change',function(){
      sgiLink[+sel.getAttribute('data-ri')]=sel.value;
      sageInvPreview();});});
  /* typing in the review grid - stored against the line, re-applied on every
     re-parse, and NOT re-rendered on each keystroke so the caret stays put */
  Array.prototype.forEach.call(document.querySelectorAll('.sgiE'),function(ip){
    ip.addEventListener('change',function(){
      var id=ip.getAttribute('data-id'),k=ip.getAttribute('data-k');
      if(!sgiEdit[id])sgiEdit[id]={};
      sgiEdit[id][k]=ip.value;
      sageInvPreview();});});
  Array.prototype.forEach.call(document.querySelectorAll('.sgiUse'),function(cb){
    cb.addEventListener('change',function(){
      sgiSkip[cb.getAttribute('data-id')]=!cb.checked;
      sageInvPreview();});});
}
function sageInvCommit(){
  var P=window._sgiPatch||[];
  if(!P.length){toast('Nothing to update','e');return;}
  var jobs={};P.forEach(function(p2){jobs[normRef(p2.job)]=1;});
  var paidN=P.filter(function(p2){return p2.paid;}).length;
  var ovN=P.filter(function(p2){return p2.ovr;}).length;
  cfm(ovN?'Correction pass \u2014 overwrite imported figures':'Import Sage invoices',
    'Update '+P.length+' procurement line'+(P.length===1?'':'s')+' across '+Object.keys(jobs).length
     +' MM number'+(Object.keys(jobs).length===1?'':'s')+'? '+paidN+' will be marked paid. Nothing is created or deleted.'
     +(ovN?' \u26a0 '+ovN+' of these overwrite figures already on the platform. The old values are not kept anywhere, '
          +'so check the was \u2192 now list before you go ahead.':''),
    function(){
      var i=0,done=0,fail=0;
      function step(){
        if(i>=P.length){
          return logAudit(ovN?'Sage invoice correction pass':'Sage invoice import','procurement',Object.keys(jobs).join(' '),
              done+' lines updated, '+paidN+' marked paid, '+ovN+' overwritten, '+fail+' failed')
            .then(function(){return loadProc();})
            .then(function(){
              closeM();go('orders');
              toast(done+' lines updated from Sage'+(fail?' · '+fail+' failed':''),fail?'e':'s');
            });
        }
        var batch=P.slice(i,i+25);i+=25;
        return Promise.all(batch.map(function(p2){
          return dbPatch('procurement_lines','id=eq.'+p2.id,p2.body)
            .then(function(){done++;}).catch(function(){fail++;});
        })).then(step);
      }
      step().catch(function(e){toast(e.message,'e');});
    },'Update '+P.length+' lines');
}

function sageCommit(){
  var fresh=window._sageFresh||[];
  if(!fresh.length){toast('Nothing new to import','e');return;}
  cfm('Import Sage POs','Create '+fresh.length+' procurement lines? Existing lines are not touched.',function(){
    var seqBy={};
    plines.forEach(function(l){
      var k=normRef(l.job_ref);
      seqBy[k]=Math.max(seqBy[k]||0,+l.seq||0);});
    var payload=fresh.map(function(r){
      var k=normRef(r.job_ref);
      seqBy[k]=(seqBy[k]||0)+1;
      return {job_ref:r.job_ref,seq:seqBy[k],mm_code:r.mm_code,descr:r.descr,
        qty:r.qty,supplier:r.supplier,supplier_code:r.supplier_code,
        unit_price:r.unit_price,po_no:r.po_no,po_date:r.po_date,eta:r.eta,
        eta_original:r.eta,ir_status:'Approved',status:'On order',
        source:'sage',sage_ref:r.po_no};});
    var chunks=[];
    for(var i=0;i<payload.length;i+=300)chunks.push(payload.slice(i,i+300));
    var p=Promise.resolve();
    chunks.forEach(function(c){p=p.then(function(){return dbPost('procurement_lines',c);});});
    p.then(function(){return loadProc();})
     .then(function(){closeM();go('orders');toast(payload.length+' lines imported from Sage','s');})
     .catch(function(e){toast(e.message,'e');});
  },'Import');
}
