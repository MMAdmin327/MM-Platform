/* ══════════════════════════════════════════════════════════════════════
   MM Platform — Platform Usage  (activity.js)  v1

   What this measures, and what it deliberately does not.

   A browser tab left open is not work, so a minute is only counted when
   the tab is in front AND there has been some input — a key, a click, a
   scroll — within the last five minutes. Everything else is counted as
   idle and reported separately. The figure called "active time" is
   therefore a floor: someone reading a long drawing without touching
   anything for six minutes stops counting. Better to under-report than
   to tell Martin somebody worked eight hours because they forgot to
   close a tab.

   What is recorded: when a session started and ended, which pages were
   open and for how long, and the count of actions already written to
   audit_log. What is not recorded: keystrokes, screen contents, mouse
   paths, or anything a person typed. Adding any of those would turn an
   adoption tool into surveillance, and would need a different
   conversation with staff than the one this notice supports.

   Everyone can see their own figures. Only the CEO sees everyone's.
   ══════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';

var BEAT_MS   = 60000;        /* how often the open session is written   */
var IDLE_MS   = 5*60000;      /* no input for this long and it goes idle */
var STALE_MIN = 10;           /* no beat for this long and it is closed  */

/* Who sees everybody's figures, and who may set targets and export.    */
var USAGE_ADMINS = ['martin','tian'];
/* Turning recording off and changing how long it is kept are governance
   decisions rather than management ones, so they stay with the CEO. The
   notice shown to staff is part of what makes the monitoring defensible,
   and it should not be editable by the person the figures are about.    */
var USAGE_OWNER  = ['martin'];

var MODULES = {
  dash:'Dashboard', leads:'New Business', est:'Estimator', orders:'Order Book',
  buyer:'Buyer Sheet', fin:'Finance', budget:'Budget', projects:'Projects',
  planner:'Planner', wip:'WIP', lrates:'Labour Rates', drawings:'Drawings',
  laser:'Laser Optimizer', reports:'Reports', wi:'Work Instructions',
  fleet:'Fleet', catalogue:'Catalogue', suppliers:'Suppliers',
  endusers:'End Users', job:'Job card', usage:'Platform Usage'
};

var METRICS = [
  {k:'active_hours',  l:'Active hours',        u:'hrs',  dir:'min',
   h:'Time signed in with the tab in front and something happening.'},
  {k:'days_active',   l:'Days used',           u:'days', dir:'min',
   h:'Separate days with at least one session.'},
  {k:'sessions',      l:'Sign-ins',            u:'',     dir:'min',
   h:'How many times they came to the platform.'},
  {k:'modules_used',  l:'Parts of the platform used', u:'', dir:'min',
   h:'How many different pages they opened. A low number against high hours '
    +'means somebody living in one screen.'},
  {k:'actions',       l:'Actions recorded',    u:'',     dir:'min',
   h:'Entries in the audit trail — things created, changed or approved. '
    +'This is the one that separates using the platform from looking at it.'},
  {k:'avg_session',   l:'Average session',     u:'min',  dir:'min',
   h:'Active minutes divided by sign-ins.'}
];
var METRIC = {}; METRICS.forEach(function(m){METRIC[m.k]=m;});

/* ── state ──────────────────────────────────────────────────────────── */
var sess=null, lastInput=Date.now(), curMod='', timer=null, booted=false;
var asess=[], amonth=[], ktargets=[], apolicy=null, loaded=false;
var uPeriod='month', uWho=null, uTab='people';

/* ── small helpers ──────────────────────────────────────────────────── */
function esc(s){return (window.esc?window.esc(s):String(s==null?'':s)
  .replace(/[&<>"']/g,function(c){return ({'&':'&amp;','<':'&lt;','>':'&gt;',
    '"':'&quot;',"'":'&#39;'})[c];}));}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,8);}
function iso(d){return new Date(d).toISOString();}
function dayOf(d){var x=new Date(d);return x.getFullYear()+'-'
  +String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0');}
function ymOf(d){return dayOf(d).slice(0,7);}
function num(v){var n=parseFloat(v);return isFinite(n)?n:0;}

/* 6h 42m — the unit people actually say out loud */
function dur(sec){
  sec=Math.max(0,Math.round(num(sec)));
  var h=Math.floor(sec/3600), m=Math.round((sec-h*3600)/60);
  if(m===60){h++;m=0;}
  if(h&&m)return h+'h '+m+'m';
  if(h)return h+'h';
  if(m)return m+'m';
  return sec?'<1m':'—';
}
function who(){
  var u=window.cUser;if(!u)return null;
  var e=(typeof window.euSelf==='function')?window.euSelf():null;
  return {euid:u.euid||(e&&e.id)||'', login:String(u.u||'').toLowerCase(),
          name:u.name||'', role:u.role||'', bu:u.bu||(e&&e.bu)||''};
}
function isAdmin(){
  var u=window.cUser;if(!u)return false;
  return USAGE_ADMINS.indexOf(String(u.u||'').toLowerCase())>=0;
}
function isOwner(){
  var u=window.cUser;if(!u)return false;
  return USAGE_OWNER.indexOf(String(u.u||'').toLowerCase())>=0;
}
function trackingOn(){return !apolicy || apolicy.tracking_on!==false;}

/* ══════════════════ THE RECORDER ══════════════════ */

function start(){
  var me=who();if(!me)return;
  if(sess&&!sess.ended_at)return;             /* already running         */
  sess={id:uid(),euid:me.euid,login:me.login,name:me.name,role:me.role,
        bu:me.bu,day:dayOf(new Date()),started_at:iso(new Date()),
        last_beat:iso(new Date()),ended_at:null,end_reason:null,
        active_sec:0,idle_sec:0,module_sec:{},
        ua:String(navigator.userAgent||'').slice(0,180)};
  curMod=window.curTab||'';
  lastInput=Date.now();
  /* The row is written once up front so that "who is on right now" works
     from the first minute, not from the second. */
  post();
  if(timer)clearInterval(timer);
  timer=setInterval(beat,BEAT_MS);
  booted=true;
}

function post(){
  if(!sess)return Promise.resolve();
  try{return window.dbPost('activity_sessions',[sess]).catch(function(){});}
  catch(e){return Promise.resolve();}
}
function patch(){
  if(!sess)return Promise.resolve();
  var b={last_beat:sess.last_beat,ended_at:sess.ended_at,end_reason:sess.end_reason,
         active_sec:sess.active_sec,idle_sec:sess.idle_sec,module_sec:sess.module_sec};
  try{return window.dbPatch('activity_sessions','id=eq.'+encodeURIComponent(sess.id),b)
    .catch(function(){});}catch(e){return Promise.resolve();}
}

function beat(){
  if(!sess||sess.ended_at)return;
  if(!window.cUser){stop('signed out');return;}
  var mins=BEAT_MS/1000;
  var present = (document.visibilityState!=='hidden')
             && (Date.now()-lastInput < IDLE_MS);
  if(present){
    sess.active_sec+=mins;
    var k=curMod||'(none)';
    sess.module_sec[k]=(sess.module_sec[k]||0)+mins;
  }else{
    sess.idle_sec+=mins;
  }
  sess.last_beat=iso(new Date());
  patch();
}

function stop(reason){
  if(!sess||sess.ended_at)return;
  /* Credit the part-minute since the last beat, so a two-minute visit is
     not reported as nothing at all. */
  var since=(Date.now()-new Date(sess.last_beat).getTime())/1000;
  if(since>0&&since<BEAT_MS/1000&&(Date.now()-lastInput<IDLE_MS)){
    sess.active_sec+=Math.round(since);
    var k=curMod||'(none)';
    sess.module_sec[k]=(sess.module_sec[k]||0)+Math.round(since);
  }
  sess.ended_at=iso(new Date());
  sess.end_reason=reason||'closed';
  sess.last_beat=sess.ended_at;
  if(timer){clearInterval(timer);timer=null;}
  patch();
}

function note(tab){
  if(!sess||sess.ended_at)return;
  /* Credit what has run on the page being left, then switch. Without this
     a person who sits on one screen for 50 seconds and moves on would have
     every one of those stretches land on whichever page they happened to
     be on when the minute struck. */
  var since=(Date.now()-new Date(sess.last_beat).getTime())/1000;
  if(since>3&&since<BEAT_MS/1000&&document.visibilityState!=='hidden'
     &&(Date.now()-lastInput<IDLE_MS)){
    var k=curMod||'(none)';
    sess.module_sec[k]=(sess.module_sec[k]||0)+Math.round(since);
    sess.active_sec+=Math.round(since);
    sess.last_beat=iso(new Date());
  }
  curMod=tab||'';
}

/* ── hooks into the platform ────────────────────────────────────────── */
function hook(){
  ['mousedown','keydown','touchstart','scroll','wheel'].forEach(function(ev){
    document.addEventListener(ev,function(){lastInput=Date.now();},
      {passive:true,capture:true});
  });
  document.addEventListener('visibilitychange',function(){
    if(document.visibilityState==='hidden'&&sess&&!sess.ended_at){
      sess.last_beat=iso(new Date());patch();
    }else{lastInput=Date.now();}
  });
  window.addEventListener('pagehide',function(){stop('closed');});

  var _launch=window.launch;
  if(typeof _launch==='function')window.launch=function(){
    var r=_launch.apply(this,arguments);
    try{if(trackingOn())start();}catch(e){}
    return r;
  };
  var _logout=window.logout;
  if(typeof _logout==='function')window.logout=function(){
    try{stop('signed out');}catch(e){}
    return _logout.apply(this,arguments);
  };
  var _go=window.go;
  if(typeof _go==='function')window.go=function(t){
    try{note(t);}catch(e){}
    return _go.apply(this,arguments);
  };
}

/* ══════════════════ LOADING AND HOUSEKEEPING ══════════════════ */

function load(){
  return Promise.all([
    window.dbGetAll('activity_sessions').catch(function(){return[];}),
    window.dbGetAll('activity_monthly').catch(function(){return[];}),
    window.dbGetAll('kpi_targets').catch(function(){return[];}),
    window.dbGetAll('activity_policy').catch(function(){return[];})
  ]).then(function(r){
    asess=r[0]||[];amonth=r[1]||[];ktargets=r[2]||[];
    apolicy=(r[3]||[])[0]||null;loaded=true;
    return sweep();
  });
}

/* A session whose browser was closed without warning never gets an end.
   It is closed at its last beat — not at "now", which would hand somebody
   a weekend of active time. Only the admin's page run does this, so it is
   one writer, not fifteen racing. */
function sweep(){
  /* one writer only — with two people able to open this page, letting
     both close stale sessions and roll up months invites a race */
  if(!isOwner())return Promise.resolve();
  var cut=Date.now()-STALE_MIN*60000, jobs=[];
  asess.forEach(function(s){
    if(s.ended_at||!s.last_beat)return;
    if(sess&&s.id===sess.id)return;
    if(new Date(s.last_beat).getTime()>cut)return;
    s.ended_at=s.last_beat;s.end_reason='timed out';
    jobs.push(window.dbPatch('activity_sessions','id=eq.'+encodeURIComponent(s.id),
      {ended_at:s.ended_at,end_reason:'timed out'}).catch(function(){}));
  });
  return Promise.all(jobs).then(retain);
}

/* Detail older than the retention window becomes one row a month a person,
   and the detail behind it goes. Nothing is deleted until its summary has
   been written and come back from the database. */
function retain(){
  if(!isOwner())return Promise.resolve();
  var months=(apolicy&&+apolicy.retain_months)||12;
  var cut=new Date();cut.setMonth(cut.getMonth()-months);
  var old=asess.filter(function(s){
    return s.started_at && new Date(s.started_at)<cut;});
  if(!old.length)return Promise.resolve();
  var roll={};
  old.forEach(function(s){
    var k=(s.login||'')+'|'+ymOf(s.started_at);
    var r=roll[k]||(roll[k]={id:k,login:s.login,euid:s.euid,name:s.name,
      role:s.role,ym:ymOf(s.started_at),active_sec:0,idle_sec:0,
      sessions:0,actions:0,module_sec:{},_days:{}});
    r.active_sec+=num(s.active_sec);r.idle_sec+=num(s.idle_sec);
    r.sessions++;r._days[s.day||dayOf(s.started_at)]=1;
    var ms=s.module_sec||{};
    Object.keys(ms).forEach(function(m){r.module_sec[m]=(r.module_sec[m]||0)+num(ms[m]);});
  });
  var rows=Object.keys(roll).map(function(k){
    var r=roll[k];r.days=Object.keys(r._days).length;delete r._days;
    r.rolled_at=iso(new Date());return r;});
  return window.dbUpsert('activity_monthly',rows,'id').then(function(){
    var ids=old.map(function(s){return s.id;});
    var jobs=[];
    for(var i=0;i<ids.length;i+=100){
      var inList=ids.slice(i,i+100).map(encodeURIComponent).join(',');
      jobs.push(window.dbDel('activity_sessions','id=in.('+inList+')').catch(function(){}));
    }
    return Promise.all(jobs).then(function(){
      amonth=amonth.filter(function(m){return rows.every(function(r){return r.id!==m.id;});})
        .concat(rows);
      asess=asess.filter(function(s){return ids.indexOf(s.id)<0;});
    });
  }).catch(function(){/* leave the detail alone if the summary did not land */});
}

/* ══════════════════ THE FIGURES ══════════════════ */

function periodStart(p){
  var d=new Date();d.setHours(0,0,0,0);
  if(p==='week'){var wd=(d.getDay()+6)%7;d.setDate(d.getDate()-wd);}      /* Mon */
  else if(p==='month')d.setDate(1);
  else if(p==='q')d.setMonth(d.getMonth()-3);
  else if(p==='year')d.setMonth(d.getMonth()-12);
  return d;
}
function periodLabel(p){
  return {week:'This week',month:'This month',q:'Last 3 months',
          year:'Last 12 months'}[p]||p;
}
/* How many weeks or months the window covers, so a target set per week can
   be judged over three months without pretending one week's figure is the
   whole story. */
function periodSpan(p,tp){
  var from=periodStart(p), days=Math.max(1,(Date.now()-from.getTime())/86400000);
  return tp==='week' ? Math.max(1,days/7) : Math.max(1,days/30.44);
}

function actionsFor(login,name,from){
  var log=window.alog||[];
  var ln=String(name||'').toLowerCase();
  return log.filter(function(a){
    if(!a.created_at||new Date(a.created_at)<from)return false;
    return String(a.who||'').toLowerCase()===ln;
  }).length;
}

/* Everything the page needs about one person over one window. */
function figures(key,p){
  var from=periodStart(p);
  var rows=asess.filter(function(s){
    return s.started_at && new Date(s.started_at)>=from
      && (String(s.login||'')===key || String(s.euid||'')===key);});
  var act=0,idle=0,mods={},days={},last=null,nm='',rl='';
  rows.forEach(function(s){
    act+=num(s.active_sec);idle+=num(s.idle_sec);
    days[s.day||dayOf(s.started_at)]=1;
    nm=nm||s.name;rl=rl||s.role;
    var t=s.last_beat||s.started_at;
    if(!last||new Date(t)>new Date(last))last=t;
    var ms=s.module_sec||{};
    Object.keys(ms).forEach(function(m){mods[m]=(mods[m]||0)+num(ms[m]);});
  });
  var dayList=Object.keys(days).sort();
  return {key:key,name:nm,sessions:rows.length,
    active_sec:act,idle_sec:idle,modules:mods,days:dayList,
    days_active:dayList.length,modules_used:Object.keys(mods).length,
    actions:actionsFor(key,nm,from),last:last,rows:rows,
    role:roleOf(key,rl),
    active_hours:act/3600,
    avg_session:rows.length?(act/60)/rows.length:0};
}

/* A person's role is whatever the register or their login says it is
   TODAY — never what was stamped on a session months ago. The platform
   login 'draughting' carries the role "Draughting" while older sessions
   recorded "Draughtsman"; left alone, a target set against one spelling
   would quietly never apply to the other. The session's role is used only
   for somebody who has since been removed from both lists. */
/* The same problem as roleOf, for names. The login 'draughting' is
   labelled "Draughting" in USERS while his sessions carry "Eben
   Terblanche". A report that calls him one thing in the header and
   another in the body is not a record anybody will trust, so the
   register wins, then whatever the sessions recorded, then the login. */
function nameOf(key,fallback){
  var k=String(key||'').toLowerCase(),hit='';
  (window.eusers||[]).forEach(function(u){
    if(hit)return;
    if(String(u.login||'').toLowerCase()===k||String(u.id||'').toLowerCase()===k)
      hit=u.name||'';});
  if(!hit)for(var i=asess.length-1;i>=0;i--){
    var x=asess[i];
    if(String(x.login||'').toLowerCase()===k||String(x.euid||'').toLowerCase()===k){
      if(x.name&&/\s/.test(x.name)){hit=x.name;break;}}}
  if(!hit)(window.USERS||[]).forEach(function(u){
    if(!hit&&String(u.u||'').toLowerCase()===k)hit=u.name||'';});
  return hit||fallback||key;
}
function roleOf(key,fallback){
  var k=String(key||'').toLowerCase(),hit='';
  (window.eusers||[]).forEach(function(u){
    if(hit)return;
    if(String(u.login||'').toLowerCase()===k||String(u.id||'').toLowerCase()===k)
      hit=u.role||'End User';});
  if(!hit)(window.USERS||[]).forEach(function(u){
    if(!hit&&String(u.u||'').toLowerCase()===k)hit=u.role||'';});
  return hit||fallback||'';
}

/* Who the page knows about: the register, the platform logins, and anyone
   who has a session but is in neither (somebody removed from the register
   still has history worth seeing). */
function people(){
  var out=[],seen={};
  var add=function(key,name,role,src){
    key=String(key||'').toLowerCase();if(!key||seen[key])return;
    seen[key]=1;out.push({key:key,name:name||key,role:role||'',src:src});};
  (window.eusers||[]).forEach(function(u){
    if(u.active===false)return;
    add(u.login||u.id,u.name,u.role||'End User','register');});
  (window.USERS||[]).forEach(function(u){add(u.u,u.name,u.role,'login');});
  asess.forEach(function(s){
    add(s.login||s.euid,s.name,roleOf(s.login||s.euid,s.role),'history');});
  return out.sort(function(a,b){return (a.name||'')<(b.name||'')?-1:1;});
}

/* ── targets ────────────────────────────────────────────────────────── */
function targetsFor(role,key){
  /* role first, then the person's own, which wins */
  var out={};
  ktargets.forEach(function(t){
    if(t.active===false)return;
    if(t.scope==='role'&&String(t.key||'').toLowerCase()===String(role||'').toLowerCase())
      out[t.metric]=t;});
  ktargets.forEach(function(t){
    if(t.active===false)return;
    if(t.scope==='user'&&String(t.key||'').toLowerCase()===String(key||'').toLowerCase())
      out[t.metric]=t;});
  return out;
}
function scoreOne(t,f,p){
  var got=num(f[t.metric]);
  var want=num(t.target)*periodSpan(p,t.period||'month');
  if(t.metric==='avg_session')want=num(t.target);   /* an average, not a total */
  var ok=(t.dir==='max')?got<=want:got>=want;
  var pct=want>0?(got/want*100):(got>0?100:0);
  if(t.dir==='max')pct=want>0?Math.min(200,(want?got/want*100:0)):0;
  return {t:t,got:got,want:want,ok:ok,pct:pct};
}
function scoreAll(f,p){
  var ts=targetsFor(f.role,f.key),out=[],met=0;
  Object.keys(ts).forEach(function(m){
    var s=scoreOne(ts[m],f,p);out.push(s);if(s.ok)met++;});
  out.sort(function(a,b){return a.ok===b.ok?0:(a.ok?1:-1);});
  return {list:out,met:met,of:out.length};
}

/* ══════════════════ THE PAGE ══════════════════ */

function fmtMetric(k,v){
  if(k==='active_hours')return dur(v*3600);
  if(k==='avg_session')return Math.round(v)+' min';
  return String(Math.round(v));
}
function pill(ok,txt){
  /* the state is in the word, not only in the colour */
  var c=ok?'#276749':'#9b1c1c', b=ok?'#E6F3EC':'#FBE9E9';
  return '<span style="display:inline-block;padding:1px 7px;border-radius:9px;'
    +'font-size:var(--fs-xs,10px);font-weight:700;color:'+c+';background:'+b+'">'
    +esc(txt)+'</span>';
}
function bar(pct,color){
  pct=Math.max(0,Math.min(100,pct||0));
  return '<div style="height:7px;background:#EDF2F7;border-radius:4px;overflow:hidden">'
    +'<div style="height:100%;width:'+pct.toFixed(1)+'%;background:'+(color||'#5B8CB8')
    +';border-radius:4px"></div></div>';
}

var CSS=''
 +'#usageRoot .note{font-size:11px;color:var(--muted);line-height:1.6}'
 +'#usageRoot h2{font-family:inherit;font-size:18px;font-weight:700;color:var(--navy)}'
 +'#usageRoot .card{margin-bottom:13px}'
 +'#usageRoot table{width:100%;border-collapse:collapse}'
 +'#usageRoot .ubar{display:flex;justify-content:space-between;align-items:center;'
 +'gap:9px;flex-wrap:wrap;margin-bottom:13px}';
function style(){
  if(document.getElementById('usageCss'))return '';
  return '<style id="usageCss">'+CSS+'</style>';
}
function rUsage(){
  if(!loaded)return '<div class="empty">Loading activity…</div>';
  if(!isAdmin())return '<div id="usageRoot">'+style()+personPage(meKey(),true)+'</div>';
  return '<div id="usageRoot">'+style()+'<div class="ubar">'
    +'<div style="display:flex;gap:4px;flex-wrap:wrap">'
      +tabBtn('people','People')+tabBtn('modules','What gets used')
      +tabBtn('kpi','KPI builder')
      +(isOwner()?tabBtn('policy','Policy &amp; notice'):'')
    +'</div>'
    +'<div style="display:flex;gap:4px;flex-wrap:wrap">'
      +['week','month','q','year'].map(function(p){
        return '<button class="btn btn-sm'+(uPeriod===p?' btn-p':'')+'" data-per="'+p+'">'
          +esc(periodLabel(p))+'</button>';}).join('')
    +'</div></div>'
    +(uWho?personPage(uWho,false)
      :uTab==='people'?peoplePage()
      :uTab==='modules'?modulesPage()
      :uTab==='kpi'?kpiPage()
      :isOwner()?policyPage()
      :peoplePage())
    +'</div>';
}
function tabBtn(k,l){
  return '<button class="btn btn-sm'+(uTab===k&&!uWho?' btn-p':'')
    +'" data-utab="'+k+'">'+l+'</button>';
}
function meKey(){var m=who();return m?(m.login||m.euid):'';}

function peoplePage(){
  var ps=people(),p=uPeriod;
  var rows=ps.map(function(x){
    var f=figures(x.key,p);f.role=roleOf(x.key,x.role||f.role);
    f.name=nameOf(x.key,x.name);
    return {x:x,f:f,s:scoreAll(f,p)};});
  var max=Math.max(1,Math.max.apply(null,rows.map(function(r){return r.f.active_sec;})));
  var used=rows.filter(function(r){return r.f.sessions>0;});
  var cold=rows.filter(function(r){return r.f.sessions===0;});
  var tot=used.reduce(function(a,r){return a+r.f.active_sec;},0);

  var h='<div class="kpis" style="margin-bottom:13px">'
    +card('People on the platform',used.length+' of '+rows.length,
          periodLabel(p).toLowerCase())
    +card('Active time, everyone',dur(tot),
          used.length?('average '+dur(tot/used.length)+' each'):'nobody signed in')
    +card('Not signed in at all',String(cold.length),
          cold.length?cold.slice(0,3).map(function(r){return r.x.name;}).join(', ')
            +(cold.length>3?' and '+(cold.length-3)+' more':'')
          :'everyone has been on')
    +'</div>';

  h+='<div class="card"><div class="card-hd"><h3>Each person, '
    +esc(periodLabel(p).toLowerCase())+'</h3>'
    +'<div class="card-hd-r"><span style="margin-right:9px">Click a name for the '
    +'detail</span><button class="btn btn-sm" id="uPdfAll">Export all (PDF)</button>'
    +'</div></div><div style="padding:12px 14px">'
    +'<div class="tw"><table><thead><tr>'
    +'<th>Person</th><th>Role</th><th class="n">Active time</th>'
    +'<th style="min-width:120px"></th><th class="n">Days</th><th class="n">Sign-ins</th>'
    +'<th class="n">Pages</th><th class="n">Actions</th><th>KPIs</th><th>Last seen</th>'
    +'</tr></thead><tbody>';
  if(!rows.length)h+='<tr><td colspan="10" class="empty">No activity recorded yet.</td></tr>';
  rows.forEach(function(r){
    var f=r.f,s=r.s;
    h+='<tr style="cursor:pointer" data-uwho="'+esc(r.x.key)+'">'
      +'<td><b>'+esc(f.name||r.x.name)+'</b></td>'
      +'<td>'+esc(f.role||r.x.role||'—')+'</td>'
      +'<td class="n">'+(f.active_sec?dur(f.active_sec):'<span style="color:#9b1c1c">none</span>')+'</td>'
      +'<td>'+bar(f.active_sec/max*100)+'</td>'
      +'<td class="n">'+(f.days_active||'—')+'</td>'
      +'<td class="n">'+(f.sessions||'—')+'</td>'
      +'<td class="n">'+(f.modules_used||'—')+'</td>'
      +'<td class="n">'+(f.actions||'—')+'</td>'
      +'<td>'+(s.of?pill(s.met===s.of,s.met+' of '+s.of):'<span class="note">none set</span>')+'</td>'
      +'<td>'+(f.last?esc(window.stampAgo?window.stampAgo(f.last):f.last):'—')+'</td>'
      +'</tr>';
  });
  h+='</tbody></table></div>'
    +'<p class="note" style="margin-top:10px">Active time counts only the minutes the '
    +'platform was the tab in front with something happening. A tab left open is not '
    +'counted. Idle time is kept separately and shown on each person\u2019s page.</p>'
    +'</div></div>';
  return h;
}
/* the platform's own stat tile — .kpis / .kpi / .kpi-l / .kpi-v / .kpi-s */
function card(t,v,s,c){
  return '<div class="kpi"><div class="kpi-l">'+esc(t)+'</div>'
    +'<div class="kpi-v" style="color:'+(c||'var(--navy)')+'">'+v+'</div>'
    +'<div class="kpi-s">'+esc(s||'')+'</div></div>';
}

function modulesPage(){
  var ps=people(),p=uPeriod,tot={},by={};
  ps.forEach(function(x){
    var f=figures(x.key,p);
    Object.keys(f.modules).forEach(function(m){
      tot[m]=(tot[m]||0)+f.modules[m];
      (by[m]=by[m]||{})[f.name||x.name]=1;});
  });
  var keys=Object.keys(MODULES);
  Object.keys(tot).forEach(function(m){if(keys.indexOf(m)<0)keys.push(m);});
  var list=keys.map(function(m){
    return {m:m,l:MODULES[m]||m,sec:tot[m]||0,n:Object.keys(by[m]||{}).length};})
    .sort(function(a,b){return b.sec-a.sec;});
  var max=Math.max(1,list[0]?list[0].sec:1);
  var dead=list.filter(function(x){return !x.sec;});
  var h='<div class="card"><div class="card-hd"><h3>Where the time goes, '
    +esc(periodLabel(p).toLowerCase())+'</h3>'
    +'<div class="card-hd-r">'+list.filter(function(x){return x.sec;}).length
    +' of '+list.length+' pages used</div></div><div style="padding:12px 14px">'
    +'<div class="tw"><table><thead><tr><th>Page</th><th class="n">Active time</th>'
    +'<th style="min-width:200px"></th><th class="n">People</th></tr></thead><tbody>';
  list.forEach(function(x){
    h+='<tr'+(x.sec?'':' style="opacity:.5"')+'><td>'+esc(x.l)+'</td>'
      +'<td class="n">'+(x.sec?dur(x.sec):'—')+'</td>'
      +'<td>'+bar(x.sec/max*100)+'</td>'
      +'<td class="n">'+(x.n||'—')+'</td></tr>';
  });
  h+='</tbody></table></div>';
  if(dead.length)h+='<p class="note" style="margin-top:10px"><b>Nobody opened:</b> '
    +dead.map(function(x){return esc(x.l);}).join(', ')
    +'. Either it is not needed, or the people who need it do not know it is there.</p>';
  h+='</div></div>';
  return h;
}

function personPage(key,selfOnly){
  var p=uPeriod, f=figures(key,p), s=scoreAll(f,p);
  var pp=people().filter(function(x){return x.key===String(key).toLowerCase();})[0];
  var nm=nameOf(key,(pp&&pp.name)||''), rl=f.role||(pp&&pp.role)||'';
  var h='';
  if(selfOnly){
    h+='<div class="ubar"><div><h2 style="margin:0">Your activity</h2>'
      +'<div class="note">What the platform records about your own use of it.</div></div>'
      +'<button class="btn btn-sm" data-updf="'+esc(key)+'">Export (PDF)</button>'
      +'<div style="display:flex;gap:4px;flex-wrap:wrap">'
      +['week','month','q','year'].map(function(x){
        return '<button class="btn btn-sm'+(uPeriod===x?' btn-p':'')+'" data-per="'+x+'">'
          +esc(periodLabel(x))+'</button>';}).join('')+'</div></div>';
  }else{
    h+='<div class="ubar"><div style="display:flex;align-items:center;gap:10px">'
      +'<button class="btn btn-sm" id="uBack">\u2190 Everyone</button>'
      +'<h2 style="margin:0">'+esc(nm)+'</h2>'
      +'<span class="note">'+esc(rl)+'</span></div>'
      +'<button class="btn btn-sm" data-updf="'+esc(key)+'">Export '
      +esc(nm.split(' ')[0])+' (PDF)</button></div>';
  }
  h+='<div class="kpis" style="margin-bottom:13px">'
    +card('Active time',dur(f.active_sec),periodLabel(p).toLowerCase())
    +card('Days used',String(f.days_active),f.sessions+' sign-in'+(f.sessions===1?'':'s'))
    +card('Actions recorded',String(f.actions),'things created or changed')
    +card('Idle while open',dur(f.idle_sec),'not counted as active')
    +'</div>';

  /* a column a day, which is where a pattern shows up */
  h+=dayChart(f,p);

  /* what they actually open */
  var ms=Object.keys(f.modules).map(function(m){
    return {m:m,l:MODULES[m]||m,sec:f.modules[m]};})
    .sort(function(a,b){return b.sec-a.sec;});
  var mx=Math.max(1,ms[0]?ms[0].sec:1);
  h+='<div class="card" style="margin-top:14px"><div class="card-hd"><h3>'
    +'What '+esc(selfOnly?'you use':nm.split(' ')[0]+' uses')+'</h3></div><div style="padding:12px 14px">';
  if(!ms.length)h+='<div class="empty">Nothing recorded in this period.</div>';
  else{
    h+='<div class="tw"><table><tbody>';
    ms.forEach(function(x){
      h+='<tr><td style="width:170px">'+esc(x.l)+'</td>'
        +'<td class="n" style="width:90px">'+dur(x.sec)+'</td>'
        +'<td>'+bar(x.sec/mx*100)+'</td>'
        +'<td class="n" style="width:60px">'+Math.round(x.sec/Math.max(1,f.active_sec)*100)+'%</td></tr>';
    });
    h+='</tbody></table></div>';
  }
  h+='</div></div>';

  /* the KPIs */
  h+='<div class="card" style="margin-top:14px"><div class="card-hd"><h3>KPIs</h3>'
    +'<div class="card-hd-r">'+(s.of?s.met+' of '+s.of+' met':'none set for this role')+'</div></div>'
    +'<div style="padding:12px 14px">';
  if(!s.of){
    h+='<div class="empty">No targets set for '+esc(rl||'this role')+'.'
      +(isAdmin()?' Set them under the KPI builder.':'')+'</div>';
  }else{
    h+='<div class="tw"><table><thead><tr><th>Measure</th><th class="n">Target</th>'
      +'<th class="n">Actual</th><th style="min-width:140px"></th><th></th></tr></thead><tbody>';
    s.list.forEach(function(r){
      var m=METRIC[r.t.metric]||{l:r.t.metric,u:''};
      h+='<tr><td>'+esc(m.l)
        +(r.t.scope==='user'?' <span class="note">(set for '+esc(nm.split(' ')[0])+')</span>':'')
        +'</td>'
        +'<td class="n">'+(r.t.dir==='max'?'at most ':'at least ')
        +fmtMetric(r.t.metric,r.want)+'</td>'
        +'<td class="n"><b>'+fmtMetric(r.t.metric,r.got)+'</b></td>'
        +'<td>'+bar(Math.min(100,r.pct),r.ok?'#276749':'#9b1c1c')+'</td>'
        +'<td>'+pill(r.ok,r.ok?'met':'below')+'</td></tr>';
    });
    h+='</tbody></table></div>';
  }
  h+='</div></div>';

  /* the sessions themselves, so a figure can always be traced back */
  h+='<div class="card" style="margin-top:14px"><div class="card-hd"><h3>Sessions</h3>'
    +'<div class="card-hd-r">'+f.rows.length+'</div></div><div style="padding:12px 14px"><div class="tw">'
    +'<table><thead><tr><th>Started</th><th class="n">Active</th><th class="n">Idle</th>'
    +'<th>Ended</th><th>Pages</th></tr></thead><tbody>';
  if(!f.rows.length)h+='<tr><td colspan="5" class="empty">No sessions in this period.</td></tr>';
  f.rows.slice().sort(function(a,b){return new Date(b.started_at)-new Date(a.started_at);})
    .slice(0,60).forEach(function(r){
    var ms2=Object.keys(r.module_sec||{}).sort(function(a,b){
      return r.module_sec[b]-r.module_sec[a];}).slice(0,4)
      .map(function(m){return MODULES[m]||m;}).join(', ');
    h+='<tr><td>'+esc(window.stampFull?window.stampFull(r.started_at):r.started_at)+'</td>'
      +'<td class="n">'+dur(r.active_sec)+'</td>'
      +'<td class="n">'+dur(r.idle_sec)+'</td>'
      +'<td>'+(r.ended_at?esc(r.end_reason||'closed'):'<b>on now</b>')+'</td>'
      +'<td class="note">'+esc(ms2||'—')+'</td></tr>';
  });
  h+='</tbody></table></div></div></div>';
  return h;
}

/* A column a day. One series, so no legend — the axis carries it. */
function dayChart(f,p){
  var from=periodStart(p), days=[], d=new Date(from);
  var span=Math.round((Date.now()-from.getTime())/86400000)+1;
  if(span>70){                      /* a year of columns is unreadable */
    var byW={};
    f.rows.forEach(function(r){
      var dt=new Date(r.started_at);var wd=(dt.getDay()+6)%7;
      var ws=new Date(dt);ws.setDate(ws.getDate()-wd);ws.setHours(0,0,0,0);
      var k=dayOf(ws);byW[k]=(byW[k]||0)+num(r.active_sec);});
    days=Object.keys(byW).sort().map(function(k){
      return {k:k,v:byW[k],l:k.slice(8)+'/'+k.slice(5,7)};});
  }else{
    var byD={};
    f.rows.forEach(function(r){var k=r.day||dayOf(r.started_at);
      byD[k]=(byD[k]||0)+num(r.active_sec);});
    while(d<=new Date()){var k=dayOf(d);
      days.push({k:k,v:byD[k]||0,l:k.slice(8)});d.setDate(d.getDate()+1);}
  }
  if(!days.length)return '';
  /* an empty chart box says nothing; the words do */
  var tot=days.reduce(function(a,x){return a+x.v;},0);
  if(!tot)return '<div class="card"><div class="card-hd"><h3>Active time by day</h3></div>'
    +'<div class="empty">Nothing recorded in this period.</div></div>';
  var mx=Math.max.apply(null,days.map(function(x){return x.v;}))||1;
  var H=110;
  var h='<div class="card"><div class="card-hd"><h3>Active time '
    +(span>70?'by week':'by day')+'</h3><div class="card-hd-r">peak '+dur(mx)+'</div></div>'
    +'<div style="padding:12px 14px"><div style="display:flex;align-items:flex-end;gap:3px;height:'
    +H+'px;padding-top:4px">';
  days.forEach(function(x){
    var ht=Math.max(x.v?2:1,Math.round(x.v/mx*H));
    h+='<div title="'+esc(x.k)+' — '+dur(x.v)+'" style="flex:1;min-width:3px;height:'
      +ht+'px;background:'+(x.v?'#5B8CB8':'#E8EEF4')
      +';border-radius:3px 3px 0 0"></div>';
  });
  h+='</div><div style="display:flex;gap:3px;margin-top:4px">';
  days.forEach(function(x,i){
    var show=days.length<=16||i===0||i===days.length-1||i%Math.ceil(days.length/10)===0;
    h+='<div style="flex:1;min-width:3px;text-align:center;font-size:var(--fs-xs,10px);'
      +'color:var(--muted,#5B7389)">'+(show?esc(x.l):'')+'</div>';
  });
  h+='</div></div></div>';
  return h;
}

/* ── the KPI builder ────────────────────────────────────────────────── */
function roles(){
  var seen={},out=[];
  people().forEach(function(x){var r=(x.role||'').trim();
    if(r&&!seen[r]){seen[r]=1;out.push(r);}});
  ktargets.forEach(function(t){if(t.scope==='role'){var r=(t.key||'').trim();
    if(r&&!seen[r]){seen[r]=1;out.push(r);}}});
  return out.sort();
}
function kpiPage(){
  var rs=roles();
  var h='<div class="card"><div class="card-hd"><h3>KPI builder</h3>'
    +'<div class="card-hd-r">Set a target once for a role; override it for one person where '
    +'the job is different</div></div><div style="padding:12px 14px">'
    +'<p class="note" style="margin-bottom:12px">A target is a number a person should '
    +'reach in a week or a month. Leave a measure blank and it is not judged — an empty '
    +'row is better than a target nobody believes in.</p>';
  rs.forEach(function(r){
    var ts=targetsFor(r,'__none__');
    var n=people().filter(function(x){return (x.role||'')===r;}).length;
    h+='<div style="border:1px solid var(--border,#E1E9F1);border-radius:8px;'
      +'padding:12px;margin-bottom:10px">'
      +'<div class="ubar" style="margin-bottom:8px"><div><b>'+esc(r)+'</b> <span class="note">'+n+' '
      +(n===1?'person':'people')+'</span></div>'
      +'<button class="btn btn-sm" data-kedit="role|'+esc(r)+'">Set targets</button></div>';
    var set=Object.keys(ts);
    if(!set.length)h+='<div class="note">No targets set.</div>';
    else{h+='<div style="display:flex;flex-wrap:wrap;gap:6px">';
      set.forEach(function(m){var t=ts[m],mm=METRIC[m]||{l:m};
        h+='<span class="badge" style="background:#EDF3F9;color:#1e3a5f;padding:3px 9px;'
          +'border-radius:10px;font-size:var(--fs-xs,10px)">'+esc(mm.l)+' '
          +(t.dir==='max'?'\u2264':'\u2265')+' '+esc(String(t.target))
          +' / '+esc(t.period)+'</span>';});
      h+='</div>';}
    h+='</div>';
  });
  h+='<div style="margin-top:16px"><b>Overrides for one person</b>'
    +'<div class="note" style="margin-bottom:8px">Only where somebody\u2019s job differs '
    +'from the rest of their role.</div><div class="tw"><table><thead><tr>'
    +'<th>Person</th><th>Role</th><th>Own targets</th><th></th></tr></thead><tbody>';
  people().forEach(function(x){
    var own=ktargets.filter(function(t){return t.scope==='user'&&t.active!==false
      &&String(t.key||'').toLowerCase()===x.key;});
    h+='<tr><td>'+esc(x.name)+'</td><td>'+esc(x.role||'—')+'</td>'
      +'<td>'+(own.length?own.map(function(t){
        return esc((METRIC[t.metric]||{l:t.metric}).l);}).join(', ')
        :'<span class="note">follows the role</span>')+'</td>'
      +'<td><button class="btn btn-sm" data-kedit="user|'+esc(x.key)+'">'
      +(own.length?'Edit':'Override')+'</button></td></tr>';
  });
  h+='</tbody></table></div></div></div></div>';
  return h;
}

function kpiEdit(scope,key){
  var cur=scope==='role'?targetsFor(key,'__none__')
    :(function(){var o={};ktargets.forEach(function(t){
        if(t.scope==='user'&&t.active!==false
          &&String(t.key||'').toLowerCase()===String(key).toLowerCase())o[t.metric]=t;});
      return o;})();
  var pp=people().filter(function(x){return x.key===String(key).toLowerCase();})[0];
  var title=scope==='role'?('Targets for '+key)
    :('Targets for '+((pp&&pp.name)||key));
  var h='<div class="mtitle">'+esc(title)+'</div>'
    +'<div style="font-size:12px;color:#4a5568;line-height:1.7;margin-bottom:12px">'
    +(scope==='user'
      ?'These override the targets set for '+esc((pp&&pp.role)||'their role')
       +'. Clear a figure to go back to the role\u2019s.'
      :'Everyone in this role is judged against these unless they have their own.')
    +'</div><div class="tw"><table><thead><tr><th>Measure</th><th>Direction</th>'
    +'<th class="n">Target</th><th>Per</th></tr></thead><tbody>';
  METRICS.forEach(function(m){
    var t=cur[m.k]||{};
    h+='<tr><td><b>'+esc(m.l)+'</b>'+(m.u?' <span class="note">'+esc(m.u)+'</span>':'')
      +'<div class="note" style="max-width:320px">'+esc(m.h)+'</div></td>'
      +'<td><select data-kf="dir" data-km="'+m.k+'">'
        +'<option value="min"'+((t.dir||'min')==='min'?' selected':'')+'>at least</option>'
        +'<option value="max"'+(t.dir==='max'?' selected':'')+'>at most</option></select></td>'
      +'<td class="n"><input type="number" step="0.5" min="0" style="width:90px;text-align:right" '
        +'data-kf="target" data-km="'+m.k+'" value="'+(t.target!=null?esc(String(t.target)):'')+'"></td>'
      +'<td><select data-kf="period" data-km="'+m.k+'">'
        +'<option value="week"'+((t.period||'month')==='week'?' selected':'')+'>week</option>'
        +'<option value="month"'+((t.period||'month')==='month'?' selected':'')+'>month</option>'
        +'</select></td></tr>';
  });
  h+='</tbody></table></div>'
    +'<div class="mfoot"><button class="btn" id="kCancel">Cancel</button>'
    +'<button class="btn btn-p" id="kSave">Save targets</button></div>';
  window.openM(h,true);
  document.getElementById('kCancel').addEventListener('click',window.closeM);
  document.getElementById('kSave').addEventListener('click',function(){
    var rows=[],drop=[];
    METRICS.forEach(function(m){
      var g=function(f){var el=document.querySelector('[data-km="'+m.k+'"][data-kf="'+f+'"]');
        return el?el.value:'';};
      var v=g('target');
      var id=scope+'|'+String(key).toLowerCase()+'|'+m.k+'|'+(g('period')||'month');
      if(String(v).trim()===''){
        /* every period for this measure goes, so a target cannot be left
           behind under a period the person has since changed */
        ktargets.forEach(function(t){
          if(t.scope===scope&&String(t.key||'').toLowerCase()===String(key).toLowerCase()
            &&t.metric===m.k)drop.push(t.id);});
        return;
      }
      ktargets.forEach(function(t){
        if(t.scope===scope&&String(t.key||'').toLowerCase()===String(key).toLowerCase()
          &&t.metric===m.k&&t.id!==id)drop.push(t.id);});
      rows.push({id:id,scope:scope,key:String(key).toLowerCase(),metric:m.k,
        period:g('period')||'month',target:num(v),dir:g('dir')||'min',active:true,
        updated_by:(window.cUser&&window.cUser.name)||'',updated_at:iso(new Date())});
    });
    var jobs=[];
    if(drop.length)jobs.push(window.dbDel('kpi_targets',
      'id=in.('+drop.map(encodeURIComponent).join(',')+')').catch(function(){}));
    if(rows.length)jobs.push(window.dbUpsert('kpi_targets',rows,'id'));
    Promise.all(jobs).then(function(){
      ktargets=ktargets.filter(function(t){return drop.indexOf(t.id)<0;})
        .filter(function(t){return !rows.some(function(r){return r.id===t.id;});})
        .concat(rows);
      if(window.logAudit)window.logAudit('set KPI targets','kpi',scope+':'+key,
        rows.length+' target'+(rows.length===1?'':'s'));
      window.closeM();window.go('usage');
      if(window.toast)window.toast('Targets saved');
    }).catch(function(e){
      if(window.toast)window.toast('Could not save — '+e.message,'e');});
  });
}

/* ── the policy page ────────────────────────────────────────────────── */
function policyPage(){
  var p=apolicy||{};
  return '<div class="card"><div class="card-hd"><h3>Policy &amp; notice</h3></div>'
   +'<div style="padding:12px 14px">'
   +'<p class="note" style="line-height:1.8;margin-bottom:14px">'
   +'Monitoring how staff use a system is lawful in South Africa, but under POPIA it '
   +'has to be something they know about, proportionate to a real purpose, and kept no '
   +'longer than it is needed for. The notice below is what people see on their own '
   +'activity page. Keeping it accurate is what makes the rest of this defensible — '
   +'and it is worth putting the same wording in front of staff once, in writing, '
   +'rather than leaving them to find it here.</p>'
   +'<div class="mfr"><label>Keep detail for</label>'
   +'<select id="pRetain" style="max-width:200px">'
   +[6,12,18,24].map(function(n){return '<option value="'+n+'"'
     +((+p.retain_months||12)===n?' selected':'')+'>'+n+' months</option>';}).join('')
   +'</select>'
   +'<div class="note">Older sessions become one line a month a person, and the detail '
   +'behind them is deleted. Nothing is deleted until its summary has been written.</div>'
   +'</div>'
   +'<div class="mfr" style="margin-top:12px"><label>Recording</label>'
   +'<select id="pOn" style="max-width:200px">'
   +'<option value="1"'+(p.tracking_on!==false?' selected':'')+'>On</option>'
   +'<option value="0"'+(p.tracking_on===false?' selected':'')+'>Off</option></select>'
   +'<div class="note">Off stops new sessions being recorded. What is already there stays.</div>'
   +'</div>'
   +'<div class="mfr" style="margin-top:12px"><label>Notice shown to staff</label>'
   +'<textarea id="pNotice" rows="6" style="width:100%">'+esc(p.notice||'')+'</textarea></div>'
   +'<div style="margin-top:12px"><button class="btn btn-p" id="pSave">'
   +'Save</button></div>'
   +'<p class="note" style="margin-top:16px"><b>What is recorded:</b> sign-in and '
   +'sign-out times, which pages were open and for how long, and a count of the actions '
   +'already in the audit trail.<br>'
   +'<b>What is not:</b> keystrokes, screen contents, mouse movement, or anything typed. '
   +'Those were deliberately left out.</p>'
   +'</div></div>';
}

/* ══════════════════ THE PDF RECORD ══════════════════
   Built on the platform's own mmPdf/mmHead/mmFoot kit, so it comes out
   looking like every other document the platform issues.

   Two things go on every copy, and they are not decoration. The first is
   what "active time" actually means, because this document may end up in
   a performance conversation and the figure is a floor, not a stopwatch.
   The second is who produced it and when, because a record without a
   provenance line is not a record. */
function pdfNote(){
  return 'Active time counts only the minutes the platform was the tab in '
   +'front with keyboard or mouse activity in the preceding five minutes. '
   +'Time spent reading without touching anything, time on another tab, and '
   +'a browser left open are all excluded, so the figure is a minimum rather '
   +'than a precise measure of effort. Keystrokes, screen contents and the '
   +'content of any work are not recorded.';
}
function pdfBand(doc,y,t){
  var M=doc.M;
  doc.setFillColor(31,77,120);doc.rect(M.l,y-10,M.cw,16,'F');
  doc.setFont('helvetica','bold');doc.setFontSize(9.5);
  doc.setTextColor(255,255,255);
  doc.text(String(t).toUpperCase(),M.l+6,y+1);
  doc.setTextColor.apply(doc,BRAND.navy);
  return y+24;
}
function pdfTable(doc,y,cols,rows,title,sub){
  var M=doc.M;
  /* the header is redrawn on each new page, so a table that runs over is
     still readable on the page it continues onto */
  var head=function(){
    doc.setFillColor(244,246,249);doc.rect(M.l,y-10,M.cw,15,'F');
    doc.setFont('helvetica','bold');doc.setFontSize(7.8);
    doc.setTextColor.apply(doc,BRAND.char);
    var x=M.l+5;
    cols.forEach(function(c){
      doc.text(String(c.t),c.a==='r'?x+c.w-10:x,y+0.5,
        c.a==='r'?{align:'right'}:undefined);
      x+=c.w;});
    y+=16;};
  head();
  doc.setFont('helvetica','normal');doc.setFontSize(8.2);
  rows.forEach(function(r,i){
    if(y>M.h-M.bot-18){doc.addPage();mmHead(doc,title,sub);y=M.top;head();
      doc.setFont('helvetica','normal');doc.setFontSize(8.2);}
    if(i%2){doc.setFillColor(250,251,253);doc.rect(M.l,y-9,M.cw,14,'F');}
    var x=M.l+5;
    cols.forEach(function(c,ci){
      var v=r[ci]==null?'':String(r[ci]);
      doc.setTextColor.apply(doc,(r.__red&&ci===r.__red)?BRAND.red:BRAND.char);
      if(c.b)doc.setFont('helvetica','bold');else doc.setFont('helvetica','normal');
      var w=c.w-12, txt=v;
      if(doc.getTextWidth(txt)>w){
        while(txt.length>2&&doc.getTextWidth(txt+'...')>w)txt=txt.slice(0,-1);
        txt+='...';}
      doc.text(txt,c.a==='r'?x+c.w-10:x,y,c.a==='r'?{align:'right'}:undefined);
      x+=c.w;});
    y+=14;
    doc.setDrawColor.apply(doc,BRAND.line);doc.setLineWidth(0.4);
    doc.line(M.l,y-9,M.l+M.cw,y-9);
  });
  doc.setFont('helvetica','normal');doc.setTextColor.apply(doc,BRAND.char);
  return y+8;
}
function pdfWrap(doc,y,txt,size){
  var M=doc.M;
  doc.setFont('helvetica','normal');doc.setFontSize(size||8);
  doc.setTextColor.apply(doc,BRAND.char);
  var ls=doc.splitTextToSize(txt,M.cw);
  ls.forEach(function(l){
    if(y>M.h-M.bot-12){doc.addPage();y=M.top;}
    doc.text(l,M.l,y);y+=11;});
  return y+4;
}

function personBlock(doc,y,key,p,title,sub){
  var M=doc.M, f=figures(key,p), s=scoreAll(f,p);
  var pp=people().filter(function(x){return x.key===String(key).toLowerCase();})[0];
  var nm=nameOf(key,(pp&&pp.name)||''), rl=f.role||(pp&&pp.role)||'';
  y=mmPage(doc,y,120,title,sub);
  y=pdfBand(doc,y,nm+'  \u00b7  '+(rl||'no role recorded'));

  /* the headline figures, as a row of boxes */
  var tiles=[['Active time',dur(f.active_sec)],['Days used',String(f.days_active)],
             ['Sign-ins',String(f.sessions)],['Pages used',String(f.modules_used)],
             ['Actions',String(f.actions)],['Idle while open',dur(f.idle_sec)]];
  var tw=M.cw/tiles.length;
  tiles.forEach(function(t,i){
    var x=M.l+i*tw;
    doc.setDrawColor.apply(doc,BRAND.line);doc.setLineWidth(0.6);
    doc.roundedRect(x+2,y-10,tw-4,34,2,2,'S');
    doc.setFont('helvetica','normal');doc.setFontSize(6.6);
    doc.setTextColor.apply(doc,BRAND.char);
    doc.text(t[0].toUpperCase(),x+8,y);
    doc.setFont('helvetica','bold');doc.setFontSize(11);
    doc.setTextColor.apply(doc,BRAND.navy);
    doc.text(t[1],x+8,y+15);});
  y+=42;

  /* where the time went */
  var ms=Object.keys(f.modules).map(function(m){
    return [MODULES[m]||m,dur(f.modules[m]),
            Math.round(f.modules[m]/Math.max(1,f.active_sec)*100)+'%'];})
    .sort(function(a,b){return 0;});
  var msRaw=Object.keys(f.modules).sort(function(a,b){
    return f.modules[b]-f.modules[a];});
  ms=msRaw.map(function(m){return [MODULES[m]||m,dur(f.modules[m]),
    Math.round(f.modules[m]/Math.max(1,f.active_sec)*100)+'%'];});
  doc.setFont('helvetica','bold');doc.setFontSize(8.6);
  doc.setTextColor.apply(doc,BRAND.navy);
  y=mmPage(doc,y,60,title,sub);
  doc.text('Where the time went',M.l,y);y+=12;
  if(!ms.length){y=pdfWrap(doc,y,'Nothing recorded in this period.');}
  else y=pdfTable(doc,y,[{t:'Page',w:M.cw-160},{t:'Active time',w:90,a:'r'},
    {t:'Share',w:70,a:'r'}],ms,title,sub);

  /* the targets */
  y=mmPage(doc,y,70,title,sub);
  doc.setFont('helvetica','bold');doc.setFontSize(8.6);
  doc.setTextColor.apply(doc,BRAND.navy);
  doc.text('KPIs'+(s.of?'  ('+s.met+' of '+s.of+' met)':''),M.l,y);y+=12;
  if(!s.of){y=pdfWrap(doc,y,'No targets set for '+(rl||'this role')+'.');}
  else{
    var kr=s.list.map(function(r){
      var m=METRIC[r.t.metric]||{l:r.t.metric};
      var row=[m.l+(r.t.scope==='user'?' (set for this person)':''),
        (r.t.dir==='max'?'at most ':'at least ')+fmtMetric(r.t.metric,r.want),
        fmtMetric(r.t.metric,r.got), r.ok?'Met':'Below'];
      if(!r.ok)row.__red=3;
      return row;});
    y=pdfTable(doc,y,[{t:'Measure',w:M.cw-280},{t:'Target',w:110,a:'r'},
      {t:'Actual',w:90,a:'r'},{t:'Result',w:80,a:'r'}],kr,title,sub);
  }
  return y+6;
}

function actPdf(mode,key){
  if(typeof mmPdf!=='function')return window.toast&&window.toast(
    'The PDF kit did not load','e');
  var doc=mmPdf();
  if(!doc)return window.toast&&window.toast('PDF library did not load','e');
  var M=doc.M, p=uPeriod;
  var one=(mode==='one');
  var pp=one?people().filter(function(x){
    return x.key===String(key).toLowerCase();})[0]:null;
  var nm=one?nameOf(key,(pp&&pp.name)||''):'All users';
  var title='Platform Activity';
  var sub=periodLabel(p)+'  \u00b7  '+(one?nm:'all users');
  mmHead(doc,title,sub);
  var y=M.top;

  /* who produced this, and over what */
  var from=periodStart(p);
  doc.setFont('helvetica','normal');doc.setFontSize(8.2);
  doc.setTextColor.apply(doc,BRAND.char);
  var meta=[['Period',periodLabel(p)+'  ('+dayOf(from)+' to '+dayOf(new Date())+')'],
            ['Report',one?('One person \u2014 '+nm):'Every end user on the platform'],
            ['Produced',new Date().toLocaleString('en-ZA')],
            ['Produced by',(window.cUser&&window.cUser.name)||'']];
  meta.forEach(function(r){
    doc.setFont('helvetica','normal');doc.setTextColor.apply(doc,BRAND.char);
    doc.text(r[0],M.l,y);
    doc.setFont('helvetica','bold');doc.setTextColor.apply(doc,BRAND.navy);
    doc.text(String(r[1]),M.l+86,y);y+=13;});
  y+=6;

  if(one){
    y=personBlock(doc,y,key,p,title,sub);
    /* the sessions behind the figure, so the record can be checked */
    var f=figures(key,p);
    y=mmPage(doc,y,70,title,sub);
    doc.setFont('helvetica','bold');doc.setFontSize(8.6);
    doc.setTextColor.apply(doc,BRAND.navy);
    doc.text('Sessions',M.l,y);y+=12;
    var sr=f.rows.slice().sort(function(a,b){
      return new Date(b.started_at)-new Date(a.started_at);}).map(function(r){
      var top=Object.keys(r.module_sec||{}).sort(function(a,b){
        return r.module_sec[b]-r.module_sec[a];}).slice(0,3)
        .map(function(m){return MODULES[m]||m;}).join(', ');
      return [new Date(r.started_at).toLocaleString('en-ZA'),dur(r.active_sec),
              dur(r.idle_sec),r.ended_at?(r.end_reason||'closed'):'open',top||'-'];});
    if(!sr.length)y=pdfWrap(doc,y,'No sessions in this period.');
    else y=pdfTable(doc,y,[{t:'Started',w:118},{t:'Active',w:60,a:'r'},
      {t:'Idle',w:52,a:'r'},{t:'Ended',w:62},{t:'Pages',w:M.cw-292}],sr,title,sub);
  }else{
    var ps=people(), rows=ps.map(function(x){
      var f=figures(x.key,p);f.role=roleOf(x.key,x.role||f.role);
      f.name=nameOf(x.key,x.name);return {x:x,f:f,s:scoreAll(f,p)};});
    var used=rows.filter(function(r){return r.f.sessions>0;});
    var cold=rows.filter(function(r){return r.f.sessions===0;});
    var tot=used.reduce(function(a,r){return a+r.f.active_sec;},0);

    y=pdfBand(doc,y,'Summary');
    y=pdfWrap(doc,y,used.length+' of '+rows.length+' people used the platform in this '
      +'period, for '+dur(tot)+' of active time between them'
      +(used.length?', an average of '+dur(tot/used.length)+' each':'')+'.'
      +(cold.length?'  '+cold.length+' did not sign in at all.':''),8.6);
    y+=4;
    var tr=rows.map(function(r){
      var row=[r.f.name||r.x.name,r.f.role||'-',
        r.f.active_sec?dur(r.f.active_sec):'none',
        String(r.f.days_active||0),String(r.f.sessions||0),
        String(r.f.modules_used||0),String(r.f.actions||0),
        r.s.of?(r.s.met+' of '+r.s.of):'-'];
      if(!r.f.sessions)row.__red=2;
      return row;});
    y=pdfTable(doc,y,[{t:'Person',w:M.cw-368,b:1},{t:'Role',w:92},
      {t:'Active time',w:64,a:'r'},{t:'Days',w:36,a:'r'},{t:'Sign-ins',w:46,a:'r'},
      {t:'Pages',w:40,a:'r'},{t:'Actions',w:46,a:'r'},{t:'KPIs',w:44,a:'r'}],
      tr,title,sub);

    if(cold.length){
      y=mmPage(doc,y,60,title,sub);
      y=pdfBand(doc,y,'Did not sign in at all');
      y=pdfWrap(doc,y,cold.map(function(r){
        return (r.f.name||r.x.name)+' ('+(r.f.role||r.x.role||'no role')+')';})
        .join('   \u00b7   '),8.6);
      y+=4;
    }

    /* which parts of the platform earn their keep */
    var tot2={},byP={};
    rows.forEach(function(r){
      Object.keys(r.f.modules).forEach(function(m){
        tot2[m]=(tot2[m]||0)+r.f.modules[m];
        (byP[m]=byP[m]||{})[r.f.name||r.x.name]=1;});});
    var keys=Object.keys(MODULES);
    Object.keys(tot2).forEach(function(m){if(keys.indexOf(m)<0)keys.push(m);});
    var ml=keys.map(function(m){return {l:MODULES[m]||m,sec:tot2[m]||0,
      n:Object.keys(byP[m]||{}).length};})
      .sort(function(a,b){return b.sec-a.sec;});
    y=mmPage(doc,y,80,title,sub);
    y=pdfBand(doc,y,'What gets used');
    y=pdfTable(doc,y,[{t:'Page',w:M.cw-200},{t:'Active time',w:110,a:'r'},
      {t:'People',w:90,a:'r'}],
      ml.map(function(x){var r=[x.l,x.sec?dur(x.sec):'none',String(x.n||0)];
        if(!x.sec)r.__red=1;return r;}),title,sub);

    /* then one block a person, which is what makes it a record */
    rows.forEach(function(r){
      if(!r.f.sessions&&!scoreAll(r.f,p).of)return;   /* nothing to show */
      y=personBlock(doc,y,r.x.key,p,title,sub);
    });
  }

  /* the caveat, last, where it is read */
  y=mmPage(doc,y,70,title,sub);
  y=pdfBand(doc,y,'How these figures are measured');
  y=pdfWrap(doc,y,pdfNote(),8);

  mmFoot(doc);
  var fn='MMSS Platform Activity - '+(one?nm:'all users')+' - '
    +periodLabel(p)+' - '+dayOf(new Date())+'.pdf';
  doc.save(fn.replace(/[\\/:*?"<>|]/g,'-'));
  if(window.logAudit)window.logAudit('exported activity report','activity',
    one?key:'all',periodLabel(p));
}

/* ── binding ────────────────────────────────────────────────────────── */
function bind(){
  var root=document.getElementById('body');if(!root)return;
  root.addEventListener('click',function(e){
    var t=e.target.closest('[data-per]');
    if(t){uPeriod=t.dataset.per;window.go('usage');return;}
    t=e.target.closest('[data-utab]');
    if(t){uTab=t.dataset.utab;uWho=null;window.go('usage');return;}
    t=e.target.closest('[data-uwho]');
    if(t){uWho=t.dataset.uwho;window.go('usage');return;}
    if(e.target.closest('#uBack')){uWho=null;window.go('usage');return;}
    t=e.target.closest('[data-kedit]');
    if(t){var b=t.dataset.kedit.split('|');kpiEdit(b[0],b.slice(1).join('|'));return;}
    if(e.target.closest('#pSave')){savePolicy();return;}
    if(e.target.closest('#uPdfAll')){actPdf('all');return;}
    t=e.target.closest('[data-updf]');
    if(t){actPdf('one',t.dataset.updf);return;}
  });
}
function savePolicy(){
  if(!isOwner())return window.toast&&window.toast(
    'Only the CEO can change the recording policy','e');
  var row={id:1,
    retain_months:+document.getElementById('pRetain').value||12,
    tracking_on:document.getElementById('pOn').value==='1',
    notice:document.getElementById('pNotice').value,
    updated_by:(window.cUser&&window.cUser.name)||'',updated_at:iso(new Date())};
  window.dbUpsert('activity_policy',[row],'id').then(function(){
    apolicy=row;
    if(window.logAudit)window.logAudit('changed activity policy','policy','',
      'retain '+row.retain_months+' months, recording '+(row.tracking_on?'on':'off'));
    if(window.toast)window.toast('Saved');
    window.go('usage');
  }).catch(function(e){if(window.toast)window.toast('Could not save — '+e.message,'e');});
}

/* ── what app.js calls ──────────────────────────────────────────────── */
window.ACT={
  render:function(){
    if(!loaded){load().then(function(){window.go('usage');});
      return '<div class="empty">Loading activity\u2026</div>';}
    return rUsage();
  },
  bind:bind,
  start:start, stop:stop, note:note,
  booted:function(){return booted;},
  canSeeAll:isAdmin,
  pdf:actPdf, _savePolicy:savePolicy,
  _f:figures, _p:people, _dur:dur     /* for the checks */
};
hook();
})();
