/* ══════════════════════════════════════════════════════════════════════
   MM Platform — Quality Control  (qc.js)  v1

   The control, in one sentence: a job cannot move to the next business
   unit until the QC Supervisor has signed every hold point for the unit
   it is in. The gate sits on the release the platform already has, so
   there is nothing anyone has to remember to open.

   This module READS Fabrication Control and Paint Calculations and never
   writes to them. Both keep everything in one JSON record that is
   rewritten whole on every save, last write wins; a sign-off stored in
   there would be wiped the next time Eben saved his board. The join is
   the MM number.
   ══════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';

/* Who may sign a hold point and release a gate. Jason is the signer; Tian
   and Eben stand in when he is not there, and what they sign is recorded in
   their own name, not his. Take a login off and the control narrows. */
var QC_SUP   = ['jason','tian','draughting'];
/* Eben signs in on the draughting login, whose name is only "Draughting".
   A signature has to name the person. */
var SIGN_AS  = {draughting:'Eben Terblanche'};
var QC_BOSS  = ['tian','draughting','martin'];  /* who may concede       */
var QC_BLIND = ['sales','sales1','sales2'];     /* who sees none of it   */

/* the sequence a job walks. A job only gets gates for the units its
   work actually touches — see gatesFor(). */
var QC_BUS = ['Laser Cutting','Fabrication','Wear Protection','Construction'];

var QC_TPL = {'Laser Cutting':'MMSS-QCP-LAS-01 Rev 1','Fabrication':'MMSS-QCP-FAB-04 Rev 3',
  'Wear Protection':'MMSS-QCP-WEAR-02 Rev 1','Construction':'MMSS-QCP-CON-01 Rev 2'};

var PT  = {H:'Hold',W:'Witness',R:'Review',S:'Surveillance'};
var SRC = {
  fab  :{l:'Fabrication Control',s:'Fab',     c:'s-fab'},
  paint:{l:'Paint Calculations', s:'Paint',   c:'s-paint'},
  reg  :{l:'QC registers',       s:'Register',c:'s-reg'},
  man  :{l:'Raised by hand',     s:'Manual',  c:'s-man'}
};
var CATS=['Quality plan','Welding','Material','Consumable','Inspection',
          'NDT','Coating','Close-out'];

/* ── state ──────────────────────────────────────────────────────────── */
var gates=[],itp=[],tpl=[],docs=[],ncrs=[],welders=[],wpss=[],grades=[];
var loaded=false, qcTab='board', qcMM=null, qcReg='wps', qcBusy=false;

/* ── helpers ────────────────────────────────────────────────────────── */
function esc(s){return window.esc?window.esc(s):String(s==null?'':s)
  .replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;',
    '"':'&quot;',"'":'&#39;'})[c];});}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7);}
function iso(d){return new Date(d||Date.now()).toISOString();}
function today(){return iso().slice(0,10);}
function num(v){var n=parseFloat(v);return isFinite(n)?n:0;}
function me(){return window.cUser||null;}
function uname(){return (me()&&String(me().u||'').toLowerCase())||'';}
function isSup(){return QC_SUP.indexOf(uname())>=0;}
function isBoss(){return QC_BOSS.indexOf(uname())>=0;}
function canSee(){return !!me()&&QC_BLIND.indexOf(uname())<0;}
function myName(){return SIGN_AS[uname()]||(me()&&me().name)||'';}
function initials(n){return String(n||'').split(/\s+/).map(function(w){
  return w[0]||'';}).join('').slice(0,3).toUpperCase();}
function days(d){if(!d)return null;
  return Math.round((new Date(d)-new Date(today()))/86400000);}

/* ── what Fabrication Control holds, read only ──────────────────────── */
function fabJobs(){
  var d=null;
  try{d=window.fabState?JSON.parse(window.fabState):null;}catch(e){}
  if(!d||!Array.isArray(d.jobs))return [];
  return d.jobs.map(function(j){
    var rows=j.rows||[];
    return {mm:String(j.id||''),desc:j.desc||'',rows:rows,
      kg:rows.reduce(function(a,r){return a+num(r.kg);},0)};
  }).filter(function(j){return j.mm;});
}
function fabJob(mm){
  return fabJobs().filter(function(j){return j.mm===String(mm);})[0]||null;
}
/* fabStage: 0 not started, 1 fitted, 2 welded, 3 complete */
function asmOf(mm){
  var j=fabJob(mm);if(!j)return [];
  return j.rows.map(function(r,i){
    return {mark:String(r.mark||('row '+(i+1))),desc:String(r.desc||''),
      kg:num(r.kg),qty:num(r.qty)||1,team:r.team,
      stage:num(r.fabStage),delivered:!!r.delivered,
      cat:String(r.category||'')};
  });
}
/* ── and what the Paint sheet holds ─────────────────────────────────── */
function paintJob(mm){
  var d=null;
  try{d=window.paintState?JSON.parse(window.paintState):null;}catch(e){}
  if(!d||!Array.isArray(d.jobs))return null;
  return d.jobs.filter(function(j){
    return String(j.jobNo||j.id||'').toUpperCase()===String(mm).toUpperCase();})[0]||null;
}
/* the acceptance criteria the coating spec already carries, so the ITP
   quotes the spec instead of somebody retyping a number */
function paintCrit(mm,which){
  var p=paintJob(mm);if(!p)return null;
  var sp=p.spec||p.coatingSpec||'', rev=p.rev||p.revision||'';
  if(which==='prep'){
    var prof=p.profile||p.blastProfile;
    return (p.prep||'ISO 8501-1 Sa 2½')+(prof?', profile '+prof+' µm':'')
      +(sp?' — '+sp+(rev?' '+rev:''):'');
  }
  var dft=p.dft||p.totalDft;
  return (dft?'Total DFT '+dft+' µm':'DFT per the specification')
    +(sp?' — '+sp+(rev?' '+rev:''):'')+', 80/20 rule';
}

/* ── which units a job actually touches ─────────────────────────────── */
function gatesFor(mm){
  var g=gates.filter(function(x){return String(x.mm)===String(mm);});
  g.sort(function(a,b){return num(a.seq)-num(b.seq);});
  return g;
}
function liveGate(mm){
  var g=gatesFor(mm);
  return g.filter(function(x){return x.state==='awaiting'||x.state==='blocked';})[0]||null;
}
function nextGate(mm){
  var g=gatesFor(mm),i=g.indexOf(liveGate(mm));
  return (i>=0&&g[i+1])?g[i+1]:null;
}

/* ── the ITP for a job ──────────────────────────────────────────────── */
function itpFor(mm,bu){
  return itp.filter(function(x){
    return String(x.mm)===String(mm)&&(!bu||x.bu===bu);})
    .sort(function(a,b){
      return num(a.step)-num(b.step)||String(a.asm).localeCompare(String(b.asm));});
}
function holdsOpen(mm,bu){
  return itpFor(mm,bu).filter(function(s){
    return s.point_type==='H'&&(s.state==='open'||s.state==='fail');}).length;
}
function ncrOpen(mm){
  return ncrs.filter(function(n){
    return String(n.mm)===String(mm)&&n.state==='open';});
}
function docsFor(mm){return docs.filter(function(d){return String(d.mm)===String(mm);});}

/* ══════════════════ loading ══════════════════ */
function load(){
  var g=function(t){return window.dbGetAll(t).catch(function(){return[];});};
  return Promise.all([g('qc_gates'),g('qc_itp'),g('qc_itp_tpl'),g('qc_docs'),
                      g('qc_ncr'),g('qc_welders'),g('qc_wps'),g('qc_grades')])
  .then(function(r){
    gates=r[0];itp=r[1];tpl=r[2];docs=r[3];ncrs=r[4];
    welders=r[5];wpss=r[6];grades=r[7];loaded=true;
    return refreshTriggers();
  });
}

/* The heart of the link. Fabrication Control says what stage each
   assembly is at; this turns that into QC points that are due. It only
   ever opens points and adds assemblies — it never signs, never closes,
   and never touches a point somebody has already signed. */
function refreshTriggers(){
  if(!isSup()&&!isBoss())return Promise.resolve();   /* one writer */
  var jobs=fabJobs(),puts=[],news=[];
  jobs.forEach(function(j){
    var gs=gatesFor(j.mm);
    if(!gs.length)return;                       /* job not opened in QC yet */
    var fabG=gs.filter(function(x){return x.bu==='Fabrication';})[0];
    if(!fabG)return;
    var asm=asmOf(j.mm);
    /* step -> the fabStage that makes it due */
    var when={4:1,6:2,8:3};
    tpl.filter(function(t){return t.tpl===QC_TPL.Fabrication&&t.per_assembly;})
      .forEach(function(t){
        var need=when[num(t.step)];if(!need)return;
        asm.forEach(function(a){
          if(a.stage<need)return;
          var id='i-'+j.mm+'-'+t.step+'-'+a.mark.replace(/[^\w-]/g,'');
          var ex=itp.filter(function(x){return x.id===id;})[0];
          if(ex){
            if(ex.state==='na'){ex.state='open';
              puts.push({id:id,state:'open'});}
            return;
          }
          var row={id:id,mm:j.mm,bu:'Fabrication',asm:a.mark,step:num(t.step),
            activity:t.activity,ref:t.ref,criteria:t.criteria,
            point_type:t.point_type,resp:t.resp,src:'fab',
            trigger_note:t.trigger_note,state:'open',created_at:iso()};
          news.push(row);itp.push(row);
        });
      });
    /* and the job-level points, opened once the job has any assemblies */
    if(asm.length){
      tpl.filter(function(t){return t.tpl===QC_TPL.Fabrication&&!t.per_assembly;})
        .forEach(function(t){
          var id='i-'+j.mm+'-'+t.step;
          var ex=itp.filter(function(x){return x.id===id;})[0];
          if(ex){if(ex.state==='na'){ex.state='open';puts.push({id:id,state:'open'});}return;}
          var row={id:id,mm:j.mm,bu:'Fabrication',asm:'',step:num(t.step),
            activity:t.activity,ref:t.ref,criteria:t.criteria,
            point_type:t.point_type,resp:t.resp,src:t.src,
            trigger_note:t.trigger_note,state:'open',created_at:iso()};
          news.push(row);itp.push(row);
        });
    }
  });
  var jobsP=[];
  if(news.length)jobsP.push(window.dbPost('qc_itp',news).catch(function(){}));
  puts.forEach(function(p){
    jobsP.push(window.dbPatch('qc_itp','id=eq.'+encodeURIComponent(p.id),
      {state:p.state}).catch(function(){}));});
  if(jobsP.length)return Promise.all(jobsP).then(function(){return syncGates();});
  return syncGates();
}

/* a gate's state follows its points, so nobody maintains it by hand */
function syncGates(){
  var puts=[];
  gates.forEach(function(g){
    if(g.state==='released'||g.state==='conceded')return;
    var h=holdsOpen(g.mm,g.bu), n=ncrOpen(g.mm)
      .filter(function(x){return x.severity==='Critical';}).length;
    var want = n ? 'blocked' : (itpFor(g.mm,g.bu).length ? 'awaiting' : g.state);
    /* a gate whose earlier units are not released is still queued */
    var gs=gatesFor(g.mm), i=gs.indexOf(g);
    var ready = gs.slice(0,i).every(function(x){
      return x.state==='released'||x.state==='conceded';});
    if(!ready)want='queued';
    if(want!==g.state){g.state=want;
      puts.push(window.dbPatch('qc_gates','id=eq.'+encodeURIComponent(g.id),
        {state:want}).catch(function(){}));}
  });
  return puts.length?Promise.all(puts):Promise.resolve();
}

/* ══════════════════ opening a job into QC ══════════════════ */
function openJob(mm,bus){
  var rows=[],itpRows=[];
  bus.forEach(function(bu,i){
    rows.push({id:mm+'|'+bu,mm:mm,bu:bu,seq:i,
      state:i===0?'awaiting':'queued',created_at:iso()});
    var t=tpl.filter(function(x){return x.tpl===QC_TPL[bu]&&!x.per_assembly;});
    t.forEach(function(x){
      itpRows.push({id:'i-'+mm+'-'+(bu==='Fabrication'?x.step:bu.slice(0,3)+x.step),
        mm:mm,bu:bu,asm:'',step:num(x.step),activity:x.activity,ref:x.ref,
        criteria:x.criteria,point_type:x.point_type,resp:x.resp,src:x.src,
        trigger_note:x.trigger_note,state:i===0?'open':'na',created_at:iso()});
    });
  });
  /* the paint points quote the coating spec the Paint sheet already read */
  itpRows.forEach(function(r){
    if(r.src!=='paint')return;
    var c=paintCrit(mm,/prep|preparation|blast/i.test(r.activity)?'prep':'dft');
    if(c)r.criteria=c;
  });
  /* and the data book starts with the sections this job will need */
  var dRows=[['Quality plan','Signed ITP','ITP-'+mm],
             ['Welding','WPS and supporting PQR','WPS'],
             ['Material','Mill certificates','EN 10204 3.1'],
             ['Consumable','Consumable batch certificates',''],
             ['Inspection','Dimensional and visual reports',''],
             ['NDT','NDT report and operator certificate',''],
             ['Coating','Blast profile, salts and DFT records',''],
             ['Close-out','As-built drawings',''],
             ['Close-out','Certificate of Conformity','COC-'+mm]]
    .map(function(d,i){return {id:'d-'+mm+'-'+i,mm:mm,cat:d[0],title:d[1],
      doc_ref:d[2],state:'out',created_at:iso()};});

  return Promise.all([
    window.dbPost('qc_gates',rows),
    window.dbPost('qc_itp',itpRows),
    window.dbPost('qc_docs',dRows)
  ]).then(function(){
    gates=gates.concat(rows);itp=itp.concat(itpRows);docs=docs.concat(dRows);
    if(window.logAudit)window.logAudit('opened QC file','qc',mm,bus.join(' → '));
    return refreshTriggers();
  });
}

/* ══════════════════ pages ══════════════════ */
function CSS(){
  if(document.getElementById('qcCss'))return '';
  return '<style id="qcCss">'
  +'#qcRoot .note{font-size:11px;color:var(--muted);line-height:1.6}'
  +'#qcRoot .chain{display:flex;align-items:center;flex-wrap:wrap}'
  +'#qcRoot .gate{display:flex;align-items:center;gap:5px;padding:3px 9px;border-radius:13px;'
  +'font-size:10px;font-weight:600;border:1px solid transparent;white-space:nowrap}'
  +'#qcRoot .g-done{background:var(--green-bg);color:var(--green);border-color:#C6E8D3}'
  +'#qcRoot .g-now{background:var(--amber-bg);color:var(--amber);border-color:#F3D9A6}'
  +'#qcRoot .g-hold{background:var(--red-bg);color:var(--red);border-color:#F2C4C4}'
  +'#qcRoot .g-next{background:#F1F5F9;color:var(--muted);border-color:#E3EAF2}'
  +'#qcRoot .lnk{width:13px;height:2px;background:var(--border);flex:none}'
  +'#qcRoot .lnk.on{background:#9CC3A8}'
  +'#qcRoot .dot{width:6px;height:6px;border-radius:50%;background:currentColor;flex:none}'
  +'#qcRoot .src{display:inline-block;padding:1px 7px;border-radius:4px;font-size:10px;'
  +'font-weight:700;white-space:nowrap;border:1px solid}'
  +'#qcRoot .s-fab{color:#1e3a5f;background:#ebf4ff;border-color:#C5DCF5}'
  +'#qcRoot .s-paint{color:#44337a;background:#faf5ff;border-color:#d6bcfa}'
  +'#qcRoot .s-reg{color:#276749;background:#f0fff4;border-color:#C6E8D3}'
  +'#qcRoot .s-man{color:var(--muted);background:#F1F5F9;border-color:#E3EAF2}'
  +'#qcRoot .itp-h{background:#FFF8EC}'
  +'#qcRoot .jrow{cursor:pointer}#qcRoot .jrow:hover{background:#F2F8FD}'
  +'#qcRoot .bar{height:7px;background:#EDF2F7;border-radius:4px;overflow:hidden}'
  +'#qcRoot .bar>div{height:100%;border-radius:4px}'
  +'#qcRoot .co{border-left:3px solid var(--amber);background:var(--amber-bg);padding:9px 12px;'
  +'border-radius:0 6px 6px 0;font-size:11px;color:var(--amber);margin:10px 0}'
  +'#qcRoot .co.red{border-color:var(--red);background:var(--red-bg);color:var(--red)}'
  +'#qcRoot .co.green{border-color:var(--green);background:var(--green-bg);color:var(--green)}'
  +'#qcRoot .co.blue{border-color:var(--blue);background:var(--blue-bg);color:var(--blue)}'
  +'#qcRoot .grp{font-weight:700;background:#F7FAFD;color:var(--navy)}'
  +'#qcRoot .half{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:13px}'
  +'</style>';
}
function pill(cls,txt){return '<span class="pill '+cls+'">'+esc(txt)+'</span>';}

function chain(mm,small){
  var gs=gatesFor(mm);
  if(!gs.length)return '<span class="note">Not opened in QC</span>';
  return '<div class="chain">'+gs.map(function(g,i){
    var cls=(g.state==='released'||g.state==='conceded')?'g-done'
      :g.state==='blocked'?'g-hold':g.state==='awaiting'?'g-now':'g-next';
    var tip=g.state==='released'?('Released by '+g.released_by+' on '+String(g.released_at||'').slice(0,16).replace('T',' '))
      :g.state==='conceded'?('Concession by '+g.conceded_by+' — '+(g.concession_no||''))
      :g.state==='blocked'?'Blocked — critical NCR open'
      :g.state==='awaiting'?(holdsOpen(g.mm,g.bu)+' hold point(s) outstanding')
      :'Not started';
    var fed=(g.bu==='Fabrication'||g.bu==='Wear Protection');
    var mark=g.state==='conceded'?'&#9888;':g.state==='released'?'&#10003;':'';
    return (i?'<span class="lnk '+((gs[i-1].state==='released'||gs[i-1].state==='conceded')?'on':'')+'"></span>':'')
      +'<span class="gate '+cls+'" title="'+esc(tip)+(fed?'':' — raised by hand, no feeding module')+'"'
      +(fed?'':' style="border-style:dashed"')+'>'
      +(mark?'<span>'+mark+'</span>':'<span class="dot"></span>')
      +esc(small?g.bu.split(' ')[0]:g.bu)+'</span>';
  }).join('')+'</div>';
}

/* ── the board ── */
function pBoard(){
  var mms={};
  gates.forEach(function(g){mms[g.mm]=1;});
  var list=Object.keys(mms).sort();
  var awaiting=0,blocked=0;
  list.forEach(function(m){var g=liveGate(m);
    if(!g)return;if(g.state==='blocked')blocked++;else awaiting++;});
  var nOpen=ncrs.filter(function(n){return n.state==='open';}).length;
  var dOut=docs.filter(function(d){return d.state==='out';}).length;
  var expiring=welders.filter(function(w){var d=days(w.valid_until);
    return d!==null&&d<=30;}).length;

  var h='<div class="kpis">'
   +kpi('Awaiting QC release',awaiting,'jobs that cannot move on')
   +kpi('Blocked',blocked,'held by a critical NCR',blocked?'var(--red)':null)
   +kpi('NCRs open',nOpen,'across all jobs',nOpen?'var(--amber)':null)
   +kpi('Documents outstanding',dOut,'across all QC files')
   +kpi('Certs expiring',expiring,'within 30 days',expiring?'var(--amber)':null)
   +'</div>';

  h+='<div class="card"><div class="card-hd"><h3>Live jobs and their QC gates</h3>'
   +'<div class="card-hd-r">Click a job for its QC file'
   +(isSup()?' &middot; <button class="btn btn-sm" id="qcOpen">+ Open a job into QC</button>':'')
   +'</div></div><div class="tw"><table><thead><tr>'
   +'<th>MM number</th><th>Description</th><th class="n">Tons</th>'
   +'<th>QC gate chain</th><th>Standing at</th></tr></thead><tbody>';
  if(!list.length)h+='<tr><td colspan="5" class="empty">No jobs opened into QC yet.'
    +(isSup()?' Use <b>Open a job into QC</b> above.':'')+'</td></tr>';
  list.forEach(function(m){
    var fj=fabJob(m),g=liveGate(m);
    var st=!g?pill('p-ok','All gates released')
      :g.state==='blocked'?pill('p-no','Blocked \u00b7 NCR open')
      :pill('p-wait',holdsOpen(g.mm,g.bu)+' hold point'+(holdsOpen(g.mm,g.bu)===1?'':'s')+' outstanding');
    h+='<tr class="jrow" data-qcmm="'+esc(m)+'"><td><b class="mono">'+esc(m)+'</b></td>'
     +'<td>'+esc(fj?fj.desc:'')+'</td>'
     +'<td class="n">'+(fj?(fj.kg/1000).toFixed(1):'\u2014')+'</td>'
     +'<td>'+chain(m,true)+'</td><td>'+st+'</td></tr>';
  });
  h+='</tbody></table></div><div class="cb"><p class="note">'
   +'<b>Linked on the MM number.</b> Jobs, assemblies and their build state come from '
   +'Fabrication Control; coating specs and DFT criteria come from Paint Calculations. '
   +'Laser Cutting and Construction have no module of their own, so their gates are raised '
   +'by hand \u2014 shown with a dotted edge.</p>'
   +'<p class="note"><b>How the gate works.</b> Until every hold point for the unit a job is '
   +'in is signed, the job cannot move to the next unit.</p></div></div>';

  /* what is stuck, and who owns it */
  var stuck=list.map(function(m){return {mm:m,g:liveGate(m)};})
    .filter(function(x){return x.g;});
  h+='<div class="card"><div class="card-hd"><h3>What is holding work up</h3></div><div class="cb">';
  if(!stuck.length)h+='<div class="empty">Nothing is waiting on QC.</div>';
  stuck.forEach(function(x){
    var n=ncrOpen(x.mm)[0], fj=fabJob(x.mm), nx=nextGate(x.mm);
    h+='<div style="display:flex;gap:11px;align-items:flex-start;padding:9px 0;'
     +'border-bottom:1px solid #F0F5FA">'
     +'<span class="pill '+(x.g.state==='blocked'?'p-no':'p-wait')
     +'" style="min-width:78px;justify-content:center">'+esc(x.g.bu.split(' ')[0])+'</span>'
     +'<div style="flex:1;min-width:0"><b class="mono">'+esc(x.mm)+'</b>'
     +(fj?' &middot; '+esc(fj.desc):'')+'<div class="note">'
     +(n?esc(n.ncr_no)+' ('+esc(n.severity)+') &mdash; '+esc(n.what)
        +' <b>Owner: '+esc(n.owner||'unassigned')+(n.due_on?', due '+esc(n.due_on):'')+'.</b>'
       :holdsOpen(x.mm,x.g.bu)+' hold point(s) outstanding at '+esc(x.g.bu)
        +'. Cannot release to '+esc(nx?nx.bu:'completion')+'.')
     +'</div></div></div>';
  });
  h+='</div></div>';
  return h;
}
function kpi(l,v,s,c){
  return '<div class="kpi"><div class="kpi-l">'+esc(l)+'</div>'
   +'<div class="kpi-v"'+(c?' style="color:'+c+'"':'')+'>'+esc(String(v))+'</div>'
   +'<div class="kpi-s">'+esc(s)+'</div></div>';
}

/* ── one job's QC file ── */
function pJob(){
  var mm=qcMM, gs=gatesFor(mm);
  if(!gs.length)return '<div class="card"><div class="empty">'
    +esc(mm)+' is not opened into QC.</div></div>';
  var fj=fabJob(mm), g=liveGate(mm);
  var mms=Object.keys(gates.reduce(function(a,x){a[x.mm]=1;return a;},{})).sort();

  var h='<div class="card"><div class="card-hd">'
   +'<div><h3 class="mono">'+esc(mm)+(fj?' &middot; '+esc(fj.desc):'')+'</h3>'
   +'<div class="note">'+(fj?(fj.kg/1000).toFixed(1)+' t &middot; '+fj.rows.length+' assemblies':'')
   +'</div></div><div class="card-hd-r">'
   +'<button class="btn btn-sm" id="qcBack">&larr; Board</button>'
   +'<select class="btn btn-sm" id="qcPick">'+mms.map(function(x){
      return '<option'+(x===mm?' selected':'')+'>'+esc(x)+'</option>';}).join('')+'</select>'
   +'</div></div><div class="cb">'+chain(mm)+'</div></div>';

  /* the ITP for the unit the job is in */
  var bu=g?g.bu:gs[gs.length-1].bu;
  var rows=itpFor(mm,bu);
  var auto=rows.filter(function(s){return s.src!=='man';}).length;
  var pass=rows.filter(function(s){return s.state==='pass';}).length;
  var open=rows.filter(function(s){return s.state==='open'||s.state==='fail';}).length;

  h+='<div class="card"><div class="card-hd"><h3>Inspection &amp; Test Plan &mdash; '+esc(bu)+'</h3>'
   +'<div class="card-hd-r">'+pass+' signed &middot; '+open+' outstanding &middot; '
   +pill('p-info','H = hold point, work stops')+'</div></div>'
   +'<div class="cb" style="border-bottom:1px solid var(--border);padding-bottom:11px">'
   +'<div style="display:flex;gap:7px;flex-wrap:wrap;align-items:center">'
   +'<b style="font-size:11px">Fires from:</b>'
   +Object.keys(SRC).map(function(k){
      var n=rows.filter(function(s){return s.src===k;}).length;
      return n?'<span class="src '+SRC[k].c+'">'+esc(SRC[k].s)+' \u00b7 '+n+'</span>':'';}).join('')
   +'</div><p class="note" style="margin:7px 0 0">'+auto+' of '+rows.length
   +' points raise themselves off data the platform already holds.</p></div>'
   +'<div class="tw"><table><thead><tr><th style="width:26px">#</th><th>Activity</th>'
   +'<th>Assembly</th><th>Reference</th><th>Acceptance criteria</th><th>Point</th>'
   +'<th>Fires from</th><th>Status</th><th></th></tr></thead><tbody>';
  if(!rows.length)h+='<tr><td colspan="9" class="empty">No ITP points yet. They open as '
    +'Eben\u2019s board moves assemblies through fit-up and welding.</td></tr>';
  rows.forEach(function(s){
    var hold=s.point_type==='H'&&(s.state==='open'||s.state==='fail');
    var st=s.state==='pass'?pill('p-ok','Signed '+initials(s.signed_by)+' \u00b7 '+String(s.signed_at||'').slice(0,10))
      :s.state==='fail'?pill('p-no','FAILED \u2014 NCR')
      :s.state==='open'?pill(s.point_type==='H'?'p-no':'p-wait',
          s.point_type==='H'?'HOLD \u2014 not signed':'Outstanding')
      :pill('p-idle','Not yet due');
    h+='<tr'+(hold?' class="itp-h"':'')+'><td class="n">'+esc(String(s.step))+'</td>'
     +'<td><b>'+esc(s.activity)+'</b></td>'
     +'<td class="mono">'+(s.asm?esc(s.asm):'<span class="note">job</span>')+'</td>'
     +'<td class="note">'+esc(s.ref||'')+'</td>'
     +'<td class="note">'+esc(s.criteria||'')+'</td>'
     +'<td>'+pill(s.point_type==='H'?'p-no':s.point_type==='W'?'p-wait':'p-idle',PT[s.point_type]||s.point_type)+'</td>'
     +'<td><span class="src '+(SRC[s.src]||SRC.man).c+'" title="'+esc(s.trigger_note||'')+'">'
       +esc((SRC[s.src]||SRC.man).s)+'</span></td>'
     +'<td>'+st+'</td><td>'
     +((s.state==='open'||s.state==='fail')
        ?(isSup()?'<button class="btn btn-sm btn-p" data-qcsign="'+esc(s.id)+'">Sign off</button>'
                 :'<span class="note">'+esc(supName())+' to sign</span>')
        :'')+'</td></tr>';
  });
  h+='</tbody></table></div><div class="cb">'+releaseBox(mm,bu)+'</div></div>';

  h+='<div class="half">'+cardDocs(mm)+cardNcr(mm)+'</div>';
  h+=cardBook(mm);
  return h;
}
/* The name shown to everybody else as the person whose signature is
   needed. It follows the QC Supervisor role, not the order of the login
   list — otherwise adding a second signer silently renames the job. */
function supUsers(){
  return (window.USERS||[]).filter(function(x){
    return QC_SUP.indexOf(String(x.u||'').toLowerCase())>=0;});
}
function supName(){
  var us=supUsers();
  var u=us.filter(function(x){return /QC Supervisor/i.test(x.role||'');})[0]||us[0];
  return u?u.name.split(' ')[0]:'QC';
}

function releaseBox(mm,bu){
  var g=liveGate(mm);if(!g)return '<div class="co green"><b>All gates released.</b></div>';
  var hold=holdsOpen(mm,bu), crit=ncrOpen(mm).filter(function(n){
    return n.severity==='Critical';}).length;
  var nx=nextGate(mm);
  if(hold||crit){
    var why=[];
    if(hold)why.push(hold+' hold point'+(hold===1?'':'s')+' unsigned');
    if(crit)why.push(crit+' critical NCR'+(crit===1?'':'s')+' open');
    return '<div class="co red"><b>Release to '+esc(nx?nx.bu:'completion')
     +' is blocked</b> \u2014 '+esc(why.join(' and '))+'.</div>'
     +(isBoss()?'<button class="btn" id="qcConcede">Record a concession &amp; release anyway</button>':'');
  }
  return '<div class="co green"><b>Ready to release to '+esc(nx?nx.bu:'completion')
   +'.</b> All hold points signed and no critical NCRs open.</div>'
   +(isSup()?'<button class="btn btn-p" id="qcRelease">Sign QC release &amp; move to '
     +esc(nx?nx.bu:'completion')+'</button>':'');
}

function cardDocs(mm){
  var ds=docsFor(mm), inn=ds.filter(function(d){return d.state!=='out';}).length;
  var h='<div class="card"><div class="card-hd"><h3>QC documents</h3>'
   +'<div class="card-hd-r">'+inn+' of '+ds.length+'</div></div><div class="tw"><table><tbody>';
  CATS.forEach(function(c){
    var cd=ds.filter(function(d){return d.cat===c;});
    if(!cd.length)return;
    h+='<tr class="grp"><td colspan="3">'+esc(c)+'</td></tr>';
    cd.forEach(function(d){
      var dd=days(d.expires_on);
      h+='<tr><td><b>'+esc(d.title)+'</b>'
       +(dd!==null&&dd<=30?'<div class="note" style="color:'+(dd<0?'var(--red)':'var(--amber)')
         +'">&#9888; '+(dd<0?'expired '+esc(d.expires_on):'expires '+esc(d.expires_on))+'</div>':'')
       +(d.doc_ref?'<div class="note mono" style="font-size:10px">'+esc(d.doc_ref)+'</div>':'')
       +'</td><td>'+(d.state==='in'?pill('p-ok','On file')
         :d.state==='warn'?pill('p-wait','Expiring'):pill('p-no','Outstanding'))+'</td>'
       +'<td class="note">'+(d.added_at
         ?esc(String(d.added_at).slice(0,10))+'<br>'+esc(d.added_by||'')
           +(d.file_url?'<br><a href="'+esc(d.file_url)+'" target="_blank" rel="noopener">open</a>':'')
         :(isSup()?'<button class="btn btn-sm" data-qcup="'+esc(d.id)+'">Upload</button>':'\u2014'))
       +'</td></tr>';
    });
  });
  h+='</tbody></table></div>'
   +(isSup()?'<div class="cb"><button class="btn btn-sm" id="qcAddDoc">+ Add a document</button></div>':'')
   +'</div>';
  return h;
}

function cardNcr(mm){
  var ns=ncrs.filter(function(n){return String(n.mm)===String(mm);})
    .sort(function(a,b){return String(b.raised_at||'').localeCompare(String(a.raised_at||''));});
  var h='<div class="card"><div class="card-hd"><h3>Non-conformance reports</h3>'
   +'<div class="card-hd-r">'+ns.filter(function(n){return n.state==='open';}).length+' open</div>'
   +'</div><div class="cb">';
  if(!ns.length)h+='<div class="empty">No NCRs raised on this job.</div>';
  ns.forEach(function(n){
    h+='<div style="border:1px solid '+(n.state==='open'?'#F2C4C4':'var(--border)')
     +';border-radius:6px;padding:11px;margin-bottom:9px;background:'
     +(n.state==='open'?'var(--red-bg)':'#fff')+'">'
     +'<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:5px">'
     +'<b class="mono">'+esc(n.ncr_no)+'</b>'
     +pill(n.state==='open'?'p-no':'p-ok',n.severity+' \u00b7 '+n.state)+'</div>'
     +'<div style="font-size:11px;margin-bottom:5px">'+esc(n.what)+'</div>'
     +(n.action?'<div class="note"><b>Action:</b> '+esc(n.action)+'</div>':'')
     +'<div class="note"><b>Owner:</b> '+esc(n.owner||'unassigned')
     +(n.due_on?' &middot; due '+esc(n.due_on):'')
     +(n.closed_at?' &middot; closed '+esc(String(n.closed_at).slice(0,10)):'')
     +' &middot; raised by '+esc(n.raised_by||'')+'</div>'
     +(n.state==='open'&&isSup()
       ?'<div style="margin-top:7px"><button class="btn btn-sm" data-qcclose="'+esc(n.id)+'">Close NCR</button></div>':'')
     +'</div>';
  });
  h+=((isSup()||isBoss())?'<button class="btn btn-sm" id="qcAddNcr">+ Raise an NCR</button>':'')
   +'</div></div>';
  return h;
}

function cardBook(mm){
  var ds=docsFor(mm), inn=ds.filter(function(d){return d.state!=='out';}).length;
  var pct=ds.length?Math.round(inn/ds.length*100):0;
  var miss=ds.filter(function(d){return d.state==='out';});
  return '<div class="card"><div class="card-hd"><h3>Client QC file (data book)</h3>'
   +'<div class="card-hd-r">'+inn+' of '+ds.length+' sections complete</div></div><div class="cb">'
   +'<div class="bar" style="margin-bottom:10px"><div style="width:'+pct+'%;background:'
   +(pct===100?'#276749':'#5B8CB8')+'"></div></div>'
   +(miss.length?'<div class="co"><b>'+miss.length+' section'+(miss.length===1?'':'s')
     +' outstanding.</b> A progress copy can be generated, watermarked <i>incomplete</i>, '
     +'so you can see what is missing \u2014 it will not pass as a handover document: '
     +esc(miss.slice(0,3).map(function(d){return d.title;}).join('; '))
     +(miss.length>3?' and '+(miss.length-3)+' more':'')+'.</div>'
     :'<div class="co green"><b>Complete.</b> Every section is on file.</div>')
   +'<div style="display:flex;gap:7px;flex-wrap:wrap">'
   +'<button class="btn btn-p" data-qcbook="'+esc(mm)+'">Generate data book (PDF)</button>'
   +'</div></div></div>';
}

/* ── registers ── */
function pReg(){
  var h='<div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:13px">'
   +[['wps','Welding procedures'],['weld','Welder qualifications'],
     ['mat','Material grades'],['tpl','ITP templates']].map(function(t){
      return '<button class="btn btn-sm'+(qcReg===t[0]?' btn-p':'')+'" data-qcreg="'+t[0]+'">'
       +t[1]+'</button>';}).join('')+'</div>';
  if(qcReg==='wps'){
    h+='<div class="card"><div class="card-hd"><h3>Welding procedure specifications</h3>'
     +'<div class="card-hd-r">A WPS without a supporting PQR cannot be used on client work'
     +(isSup()?' &middot; <button class="btn btn-sm" id="qcAddWps">+ Add</button>':'')+'</div></div>'
     +'<div class="tw"><table><thead><tr><th>WPS</th><th>Supporting PQR</th><th>Process</th>'
     +'<th>Parent material</th><th>Thickness</th><th>Joint</th><th>Positions</th>'
     +'<th>Status</th></tr></thead><tbody>';
    if(!wpss.length)h+='<tr><td colspan="8" class="empty">No WPS recorded yet.</td></tr>';
    wpss.forEach(function(w){
      var bad=!w.pqr_no||/none/i.test(w.pqr_no);
      h+='<tr><td><b class="mono">'+esc(w.wps_no)+'</b><div class="note">'+esc(w.rev||'')+'</div></td>'
       +'<td class="mono">'+esc(w.pqr_no||'\u2014')+'</td><td>'+esc(w.process||'')+'</td>'
       +'<td>'+esc(w.parent_mat||'')+'</td><td class="mono">'+esc(w.thickness||'')+'</td>'
       +'<td>'+esc(w.joint||'')+'</td><td class="mono">'+esc(w.positions||'')+'</td>'
       +'<td>'+(bad?pill('p-no','No PQR \u2014 do not use'):pill('p-ok','Qualified'))+'</td></tr>';
    });
    h+='</tbody></table></div></div>';
  }
  if(qcReg==='weld'){
    h+='<div class="co"><b>Why this register earns its place.</b> An ISO 9606-1 qualification '
     +'lapses after six months unless an authorised person signs the validation. A welder working '
     +'on a lapsed certificate makes every weld he has laid since arguable, and it is the first '
     +'thing a client\u2019s inspector checks. Flagged here 30 days out.</div>'
     +'<div class="card"><div class="card-hd"><h3>Welder qualifications</h3>'
     +(isSup()?'<div class="card-hd-r"><button class="btn btn-sm" id="qcAddWelder">+ Add</button></div>':'')
     +'</div><div class="tw"><table><thead><tr><th>Welder</th><th>Certificate</th>'
     +'<th>Standard</th><th>Process</th><th>Qualified range</th><th>Next validation</th>'
     +'<th>Status</th></tr></thead><tbody>';
    if(!welders.length)h+='<tr><td colspan="7" class="empty">No welders recorded yet.</td></tr>';
    welders.slice().sort(function(a,b){
      return String(a.valid_until||'').localeCompare(String(b.valid_until||''));})
      .forEach(function(w){
      var d=days(w.valid_until);
      var st=d===null?pill('p-idle','No date')
        :d<0?pill('p-no','LAPSED \u2014 stop work')
        :d<=30?pill('p-wait','Due in '+d+' day'+(d===1?'':'s'))
        :pill('p-ok','In date');
      h+='<tr'+(d!==null&&d<0?' style="background:var(--red-bg)"':'')+'>'
       +'<td><b>'+esc(w.name)+'</b></td><td class="mono">'+esc(w.cert_no||'')+'</td>'
       +'<td class="note">'+esc(w.standard||'')+'</td><td>'+esc(w.process||'')+'</td>'
       +'<td class="note">'+esc(w.qual_range||'')+'</td>'
       +'<td class="mono">'+esc(w.valid_until||'\u2014')+'</td><td>'+st+'</td></tr>';
    });
    h+='</tbody></table></div></div>';
  }
  if(qcReg==='mat'){
    h+='<div class="card"><div class="card-hd"><h3>Material grades and certification</h3></div>'
     +'<div class="tw"><table><thead><tr><th>Grade</th><th>Specification</th>'
     +'<th>Where it is used</th><th>Certificate required</th></tr></thead><tbody>';
    grades.forEach(function(g){
      h+='<tr><td><b class="mono">'+esc(g.grade)+'</b></td><td>'+esc(g.spec||'')+'</td>'
       +'<td class="note">'+esc(g.used_for||'')+'</td><td>'+pill('p-info',g.cert_type||'')+'</td></tr>';
    });
    h+='</tbody></table></div></div>';
  }
  if(qcReg==='tpl'){
    var tpls=Object.keys(tpl.reduce(function(a,t){a[t.tpl]=1;return a;},{})).sort();
    h+='<div class="co blue">These are the ITP templates a new job is built from. The seeded '
     +'ones are a credible SMPP sequence, not MMSS\u2019s own \u2014 replace each row with the '
     +'wording and document numbers from your QCP.</div>';
    tpls.forEach(function(t){
      var rs=tpl.filter(function(x){return x.tpl===t;})
        .sort(function(a,b){return num(a.step)-num(b.step);});
      h+='<div class="card"><div class="card-hd"><h3>'+esc(t)+'</h3>'
       +'<div class="card-hd-r">'+esc(rs[0]?rs[0].bu:'')+' &middot; '+rs.length+' points</div></div>'
       +'<div class="tw"><table><thead><tr><th style="width:26px">#</th><th>Activity</th>'
       +'<th>Reference</th><th>Acceptance criteria</th><th>Point</th><th>Fires from</th>'
       +'<th>Per</th></tr></thead><tbody>';
      rs.forEach(function(r){
        h+='<tr><td class="n">'+esc(String(r.step))+'</td><td><b>'+esc(r.activity)+'</b></td>'
         +'<td class="note">'+esc(r.ref||'')+'</td><td class="note">'+esc(r.criteria||'')+'</td>'
         +'<td>'+pill(r.point_type==='H'?'p-no':'p-wait',PT[r.point_type]||r.point_type)+'</td>'
         +'<td><span class="src '+(SRC[r.src]||SRC.man).c+'">'+esc((SRC[r.src]||SRC.man).s)+'</span></td>'
         +'<td class="note">'+(r.per_assembly?'assembly':'job')+'</td></tr>';
      });
      h+='</tbody></table></div></div>';
    });
  }
  return h;
}

/* ── who may do what ── */
function pWho(){
  var sup=supName();
  var signers=function(){
    var n=supUsers().map(function(x){return SIGN_AS[String(x.u).toLowerCase()]||x.name;});
    return n.length?n.join(', '):sup;};
  var rows=[
   ['Sign a QC hold point',signers(),
    signers().indexOf(',')<0?'A sign-off anyone can give is not a control.'
      :sup+' signs. The others stand in when he is not available, each in their own name.'],
   ['Release a job to the next BU',signers(),'The release stays unavailable until the gate is signed.'],
   ['Record a concession and release anyway','Tian, Eben, Martin',
    'Written to the job with a reason and a name. Never silent.'],
   ['Raise an NCR',signers(),'Anyone who finds a problem should be able to record it.'],
   ['Close an NCR',signers(),'Whoever set the standard verifies it was met.'],
   ['Upload QC documents',signers(),''],
   ['Generate the client data book',signers(),'Martin may view it.'],
   ['Edit the ITP templates',signers()+', Martin','Changing acceptance criteria is itself a quality decision.'],
   ['See the QC board','Everyone except Sales','']
  ];
  var h='<div class="card"><div class="card-hd"><h3>Who may do what</h3>'
   +'<div class="card-hd-r">'+esc(sup)+' reports to Tian and Eben</div></div><div class="tw"><table>'
   +'<thead><tr><th>Action</th><th>Who</th><th>Why it sits there</th></tr></thead><tbody>';
  rows.forEach(function(r){h+='<tr><td><b>'+esc(r[0])+'</b></td><td>'+pill('p-info',r[1])
   +'</td><td class="note">'+esc(r[2])+'</td></tr>';});
  h+='</tbody></table></div><div class="cb"><div class="co blue">'
   +'<b>A concession is the one way past a gate.</b> Tian, Eben or Martin can let a job move '
   +'without full sign-off, but it is recorded with a reason, it shows on the board in amber '
   +'for good, and it appears in the client data book as a concession. If you would rather it '
   +'were impossible, that is a one-line change.</div></div></div>';
  return h;
}

/* ══════════════════ actions ══════════════════ */
/* openM(html,true) opens at 1060px, which is right for a schedule and far
   too wide for a form — the fields stretch and the eye loses the label it
   is reading against. These are forms, so they get a form's width. */
function M(title,body,foot,w){window.openM(
  '<div class="mtitle">'+title+'</div>'+body
  +'<div class="mfoot">'+foot+'</div>',w||600);}
function val(id){var e=document.getElementById(id);return e?e.value:'';}
function busy(on){qcBusy=on;}

function doSign(id){
  var s=itp.filter(function(x){return x.id===id;})[0];if(!s)return;
  M('Sign off: '+esc(s.activity),
    '<div class="co blue">'+esc(PT[s.point_type]||s.point_type)+' point'
    +(s.asm?' &middot; assembly <b>'+esc(s.asm)+'</b>':'')+'<br>'
    +(s.ref?'<b>Reference:</b> '+esc(s.ref)+'<br>':'')
    +'<b>Acceptance criteria:</b> '+esc(s.criteria||'\u2014')+'</div>'
    +'<div class="mfr"><label>Result</label><select id="qsRes">'
    +'<option value="pass">Pass</option>'
    +'<option value="pass-obs">Pass with observation</option>'
    +'<option value="fail">Fail \u2014 raise an NCR</option></select></div>'
    +'<div class="mfr"><label>Evidence / report reference</label>'
    +'<input id="qsEv" placeholder="e.g. VT-1849-01"></div>'
    +'<div class="mfr"><label>Remarks</label><textarea id="qsRem" rows="3" '
    +'placeholder="What was checked, and against what"></textarea></div>'
    +'<p class="note">Signed as <b>'+esc(myName())+'</b> on '+today()
    +'. The signature and the time are written to the job and cannot be edited afterwards '
    +'\u2014 only superseded by a later entry, which also shows.</p>',
    '<button class="btn" onclick="closeM()">Cancel</button>'
    +'<button class="btn btn-p" id="qsGo">Sign off</button>');
  document.getElementById('qsGo').addEventListener('click',function(){
    var res=val('qsRes');
    var body={state:res==='fail'?'fail':'pass',result:res,
      evidence:val('qsEv'),remarks:val('qsRem'),
      signed_by:myName(),signed_at:iso()};
    window.dbPatch('qc_itp','id=eq.'+encodeURIComponent(id),body).then(function(){
      Object.assign(s,body);
      if(window.logAudit)window.logAudit('signed QC point','qc',s.mm,
        s.activity+(s.asm?' ('+s.asm+')':'')+' \u2014 '+res);
      window.closeM();
      return syncGates();
    }).then(function(){window.go('planner');window.toast&&window.toast('Signed off');})
     .catch(function(e){window.toast&&window.toast('Could not save \u2014 '+e.message,'e');});
  });
}

function doRelease(mm){
  var g=liveGate(mm);if(!g)return;
  var nx=nextGate(mm);
  var no='QCR-'+String(mm).replace(/^MM/,'')+'-'
    +String(gatesFor(mm).filter(function(x){return x.release_no;}).length+1).padStart(2,'0');
  M('QC release \u2014 '+esc(mm),
    '<div class="co green">All hold points for '+esc(g.bu)
    +' are signed and no critical NCRs are open.</div>'
    +'<div class="mfr"><label>Release note number</label><input id="qrNo" value="'+esc(no)+'"></div>'
    +'<div class="mfr"><label>Releasing to</label><input value="'
    +esc(nx?nx.bu:'Completion')+'" readonly></div>'
    +'<div class="mfr"><label>Remarks to the receiving unit</label><textarea id="qrRem" rows="3" '
    +'placeholder="Protected surfaces, handling, outstanding items"></textarea></div>',
    '<button class="btn" onclick="closeM()">Cancel</button>'
    +'<button class="btn btn-p" id="qrGo">Sign and release</button>');
  document.getElementById('qrGo').addEventListener('click',function(){
    var body={state:'released',released_by:myName(),released_at:iso(),
      release_no:val('qrNo'),remarks:val('qrRem')};
    var jobs=[window.dbPatch('qc_gates','id=eq.'+encodeURIComponent(g.id),body)];
    /* the release note joins the data book */
    var d={id:'d-'+mm+'-rel-'+uid(),mm:mm,cat:'Close-out',
      title:'QC release note \u2014 '+g.bu,doc_ref:val('qrNo'),state:'in',
      added_by:myName(),added_at:iso(),created_at:iso()};
    jobs.push(window.dbPost('qc_docs',[d]));
    /* and the next unit's points come alive */
    if(nx){
      itpFor(mm,nx.bu).forEach(function(s){
        if(s.state==='na'){s.state='open';
          jobs.push(window.dbPatch('qc_itp','id=eq.'+encodeURIComponent(s.id),{state:'open'}));}
      });
      nx.state='awaiting';
      jobs.push(window.dbPatch('qc_gates','id=eq.'+encodeURIComponent(nx.id),{state:'awaiting'}));
    }
    Promise.all(jobs).then(function(){
      Object.assign(g,body);docs.push(d);
      if(window.logAudit)window.logAudit('released QC gate','qc',mm,
        g.bu+' \u2192 '+(nx?nx.bu:'completion')+' ('+body.release_no+')');
      window.closeM();window.go('planner');
      window.toast&&window.toast('Released to '+(nx?nx.bu:'completion'));
    }).catch(function(e){window.toast&&window.toast('Could not save \u2014 '+e.message,'e');});
  });
}

function doConcede(mm){
  var g=liveGate(mm);if(!g)return;
  var no='CN-'+String(mm).replace(/^MM/,'')+'-01';
  M('Record a concession',
    '<div class="co red"><b>This lets a job past a QC gate that is not satisfied.</b> '
    +'It is recorded against the job permanently, appears in the client data book as a '
    +'concession, and shows in amber on the QC board.</div>'
    +'<div class="mfr"><label>Concession number</label><input id="qcnNo" value="'+esc(no)+'"></div>'
    +'<div class="mfr"><label>Reason the gate cannot be met</label>'
    +'<textarea id="qcnWhy" rows="3"></textarea></div>'
    +'<div class="mfr"><label>What mitigates the risk</label>'
    +'<textarea id="qcnMit" rows="2"></textarea></div>'
    +'<div class="mfr"><label>Has the client accepted this in writing?</label>'
    +'<select id="qcnAcc"><option value="1">Yes</option><option value="0">No \u2014 internal only</option>'
    +'</select></div>'
    +'<p class="note">Recorded by <b>'+esc(myName())+'</b>. '+esc(supName())
    +' is notified and it stays on his board whether or not he agrees with it.</p>',
    '<button class="btn" onclick="closeM()">Cancel</button>'
    +'<button class="btn btn-p" id="qcnGo">Record concession</button>');
  document.getElementById('qcnGo').addEventListener('click',function(){
    if(!val('qcnWhy').trim())return window.toast&&window.toast('A reason is required','e');
    var nx=nextGate(mm);
    var body={state:'conceded',conceded_by:myName(),conceded_at:iso(),
      concession_no:val('qcnNo'),concession_why:val('qcnWhy'),
      concession_mitigation:val('qcnMit'),client_accepted:val('qcnAcc')==='1'};
    var jobs=[window.dbPatch('qc_gates','id=eq.'+encodeURIComponent(g.id),body)];
    var d={id:'d-'+mm+'-cn-'+uid(),mm:mm,cat:'Close-out',
      title:'Concession \u2014 '+g.bu,doc_ref:body.concession_no,state:'in',
      added_by:myName(),added_at:iso(),created_at:iso()};
    jobs.push(window.dbPost('qc_docs',[d]));
    if(nx){nx.state='awaiting';
      itpFor(mm,nx.bu).forEach(function(s){
        if(s.state==='na'){s.state='open';
          jobs.push(window.dbPatch('qc_itp','id=eq.'+encodeURIComponent(s.id),{state:'open'}));}});
      jobs.push(window.dbPatch('qc_gates','id=eq.'+encodeURIComponent(nx.id),{state:'awaiting'}));}
    Promise.all(jobs).then(function(){
      Object.assign(g,body);docs.push(d);
      if(window.logAudit)window.logAudit('recorded QC concession','qc',mm,
        g.bu+' \u2014 '+body.concession_no+' \u2014 '+body.concession_why.slice(0,80));
      window.closeM();window.go('planner');
      window.toast&&window.toast('Concession recorded');
    }).catch(function(e){window.toast&&window.toast('Could not save \u2014 '+e.message,'e');});
  });
}

function doNcr(mm){
  var g=liveGate(mm);
  var no='NCR-'+String(mm).replace(/^MM/,'')+'-'
    +String(ncrs.filter(function(n){return String(n.mm)===String(mm);}).length+1).padStart(2,'0');
  var who=(window.USERS||[]).map(function(u){
    return '<option>'+esc(u.name)+'</option>';}).join('');
  M('Raise a non-conformance report \u2014 '+esc(mm),
    '<div class="mfr"><label>NCR number</label><input id="qnNo" value="'+esc(no)+'"></div>'
    +'<div class="mfr"><label>Severity</label><select id="qnSev">'
    +'<option>Minor</option><option>Major</option>'
    +'<option>Critical</option></select>'
    +'<div class="note">A Critical NCR blocks the gate immediately. Minor and Major are '
    +'listed against it but do not block on their own.</div></div>'
    +'<div class="mfr"><label>What is non-conforming, and against what requirement</label>'
    +'<textarea id="qnWhat" rows="3"></textarea></div>'
    +'<div class="mfr"><label>Immediate containment</label>'
    +'<textarea id="qnCon" rows="2"></textarea></div>'
    +'<div class="mfr"><label>Corrective action</label>'
    +'<textarea id="qnAct" rows="2"></textarea></div>'
    +'<div class="mfr"><label>Owner</label><select id="qnOwn">'+who+'</select></div>'
    +'<div class="mfr"><label>Due</label><input type="date" id="qnDue"></div>',
    '<button class="btn" onclick="closeM()">Cancel</button>'
    +'<button class="btn btn-p" id="qnGo">Raise NCR</button>');
  document.getElementById('qnGo').addEventListener('click',function(){
    if(!val('qnWhat').trim())return window.toast&&window.toast('Describe the non-conformance','e');
    var row={id:'n-'+uid(),ncr_no:val('qnNo'),mm:mm,bu:g?g.bu:'',
      severity:val('qnSev'),state:'open',what:val('qnWhat'),
      containment:val('qnCon'),action:val('qnAct'),owner:val('qnOwn'),
      due_on:val('qnDue')||null,raised_by:myName(),raised_at:iso(),created_at:iso()};
    window.dbPost('qc_ncr',[row]).then(function(){
      ncrs.push(row);
      if(window.logAudit)window.logAudit('raised NCR','qc',mm,
        row.ncr_no+' ('+row.severity+') \u2014 '+row.what.slice(0,80));
      window.closeM();return syncGates();
    }).then(function(){window.go('planner');window.toast&&window.toast('NCR raised');})
     .catch(function(e){window.toast&&window.toast('Could not save \u2014 '+e.message,'e');});
  });
}

function doCloseNcr(id){
  var n=ncrs.filter(function(x){return x.id===id;})[0];if(!n)return;
  M('Close '+esc(n.ncr_no),
    '<div class="co blue">'+esc(n.what)+'</div>'
    +'<div class="mfr"><label>What was done, and how it was verified</label>'
    +'<textarea id="qxNote" rows="3"></textarea></div>'
    +'<p class="note">Closed by <b>'+esc(myName())+'</b> on '+today()+'.</p>',
    '<button class="btn" onclick="closeM()">Cancel</button>'
    +'<button class="btn btn-p" id="qxGo">Close NCR</button>');
  document.getElementById('qxGo').addEventListener('click',function(){
    if(!val('qxNote').trim())return window.toast&&window.toast('Say how it was verified','e');
    var body={state:'closed',closed_by:myName(),closed_at:iso(),closed_note:val('qxNote')};
    window.dbPatch('qc_ncr','id=eq.'+encodeURIComponent(id),body).then(function(){
      Object.assign(n,body);
      if(window.logAudit)window.logAudit('closed NCR','qc',n.mm,n.ncr_no);
      window.closeM();return syncGates();
    }).then(function(){window.go('planner');window.toast&&window.toast('NCR closed');})
     .catch(function(e){window.toast&&window.toast('Could not save \u2014 '+e.message,'e');});
  });
}

function doUpload(id){
  var d=docs.filter(function(x){return x.id===id;})[0];
  var isNew=!d;
  M(isNew?'Add a QC document':'Upload: '+esc(d.title),
    '<div class="mfr"><label>Section of the data book</label><select id="quCat">'
    +CATS.map(function(c){return '<option'+(d&&d.cat===c?' selected':'')+'>'+c+'</option>';}).join('')
    +'</select></div>'
    +'<div class="mfr"><label>Document title</label><input id="quTitle" value="'
    +esc(d?d.title:'')+'"></div>'
    +'<div class="mfr"><label>Reference / standard</label><input id="quRef" value="'
    +esc(d?d.doc_ref||'':'')+'"></div>'
    +'<div class="mfr"><label>Expiry, if it has one</label><input type="date" id="quExp" value="'
    +esc(d&&d.expires_on?d.expires_on:'')+'"></div>'
    +'<div class="mfr"><label>File</label><input type="file" id="quFile"></div>'
    +'<p class="note">Anything with an expiry joins the register and is flagged 30 days out '
    +'\u2014 welder qualifications, NDT operator certificates, calibration certificates and '
    +'adhesive shelf lives.</p>',
    '<button class="btn" onclick="closeM()">Cancel</button>'
    +'<button class="btn btn-p" id="quGo">Save</button>');
  document.getElementById('quGo').addEventListener('click',function(){
    var f=document.getElementById('quFile').files[0];
    var body={cat:val('quCat'),title:val('quTitle'),doc_ref:val('quRef'),
      expires_on:val('quExp')||null,state:'in',added_by:myName(),added_at:iso()};
    if(!body.title.trim())return window.toast&&window.toast('A title is required','e');
    upload(f,qcMM).then(function(u){
      if(u){body.file_url=u.url;body.file_name=u.name;}
      if(isNew){
        var row=Object.assign({id:'d-'+uid(),mm:qcMM,created_at:iso()},body);
        return window.dbPost('qc_docs',[row]).then(function(){docs.push(row);});
      }
      return window.dbPatch('qc_docs','id=eq.'+encodeURIComponent(id),body)
        .then(function(){Object.assign(d,body);});
    }).then(function(){
      if(window.logAudit)window.logAudit('added QC document','qc',qcMM,body.title);
      window.closeM();window.go('planner');
      window.toast&&window.toast(f?'Uploaded':'Recorded (no file attached)');
    }).catch(function(e){window.toast&&window.toast('Could not save \u2014 '+e.message,'e');});
  });
}

/* Supabase storage. If the bucket is not there the row is still written,
   with its reference and expiry, so the register and the reminders work
   — and the person is told plainly that the file itself did not attach. */
function upload(file,mm){
  if(!file)return Promise.resolve(null);
  var path=encodeURIComponent(String(mm||'misc'))+'/'+Date.now()+'-'
    +file.name.replace(/[^\w.\-]/g,'_');
  return fetch(window.SB+'/storage/v1/object/qc-docs/'+path,{
    method:'POST',
    headers:{apikey:window.KEY,Authorization:'Bearer '+window.KEY},
    body:file
  }).then(function(r){
    if(!r.ok){window.toast&&window.toast(
      'The record saved, but the file did not \u2014 the qc-docs bucket is not set up yet','e');
      return null;}
    return {url:window.SB+'/storage/v1/object/public/qc-docs/'+path,name:file.name};
  }).catch(function(){return null;});
}

function doOpenJob(){
  var mine=fabJobs().filter(function(j){return !gatesFor(j.mm).length;});
  if(!mine.length)return window.toast&&window.toast(
    'Every job on Eben\u2019s board is already open in QC','e');
  M('Open a job into QC',
    '<div class="mfr"><label>Job</label><select id="qoMM">'
    +mine.map(function(j){return '<option value="'+esc(j.mm)+'">'+esc(j.mm)+' \u2014 '
      +esc(j.desc)+' ('+(j.kg/1000).toFixed(1)+' t)</option>';}).join('')+'</select></div>'
    +'<div class="mfr"><label>Which units does this job pass through?</label>'
    +QC_BUS.map(function(b){
      return '<label style="display:flex;gap:8px;align-items:center;margin:5px 0;'
       +'font-weight:500;font-size:12px;color:var(--text);text-transform:none;'
       +'letter-spacing:0;cursor:pointer">'
       +'<input type="checkbox" class="qoBu" value="'+esc(b)+'"'
       +(b==='Fabrication'?' checked':'')
       +'>'
       +'<span>'+esc(b)+'</span></label>';}).join('')
    +'<div class="note">Only the units you tick get a gate. A job that never goes to site '
    +'should not carry a Construction gate nobody can ever sign.</div></div>',
    '<button class="btn" onclick="closeM()">Cancel</button>'
    +'<button class="btn btn-p" id="qoGo">Open QC file</button>');
  document.getElementById('qoGo').addEventListener('click',function(){
    var bus=[].slice.call(document.querySelectorAll('.qoBu:checked'))
      .map(function(x){return x.value;});
    if(!bus.length)return window.toast&&window.toast('Tick at least one unit','e');
    var mm=val('qoMM');
    openJob(mm,bus).then(function(){
      window.closeM();qcMM=mm;qcTab='job';window.go('planner');
      window.toast&&window.toast('QC file opened for '+mm);
    }).catch(function(e){window.toast&&window.toast('Could not open \u2014 '+e.message,'e');});
  });
}

function doAddWelder(){
  M('Add a welder qualification',
    '<div class="mfr"><label>Welder</label><input id="qwName"></div>'
    +'<div class="mfr"><label>Certificate number</label><input id="qwCert"></div>'
    +'<div class="mfr"><label>Standard</label><input id="qwStd" value="ISO 9606-1"></div>'
    +'<div class="mfr"><label>Process</label><input id="qwProc" placeholder="e.g. 135 (FCAW)"></div>'
    +'<div class="mfr"><label>Qualified range</label><input id="qwRange" '
    +'placeholder="positions and thickness"></div>'
    +'<div class="mfr"><label>Next validation due</label><input type="date" id="qwVal"></div>'
    +'<p class="note">The six-monthly validation, not the original qualification date. '
    +'Flagged 30 days out and shown as lapsed after it.</p>',
    '<button class="btn" onclick="closeM()">Cancel</button>'
    +'<button class="btn btn-p" id="qwGo">Save</button>');
  document.getElementById('qwGo').addEventListener('click',function(){
    var row={id:'w-'+uid(),name:val('qwName'),cert_no:val('qwCert'),
      standard:val('qwStd'),process:val('qwProc'),qual_range:val('qwRange'),
      valid_until:val('qwVal')||null,active:true,created_at:iso()};
    if(!row.name.trim())return window.toast&&window.toast('A name is required','e');
    window.dbPost('qc_welders',[row]).then(function(){
      welders.push(row);window.closeM();window.go('planner');
      window.toast&&window.toast('Added');
    }).catch(function(e){window.toast&&window.toast('Could not save \u2014 '+e.message,'e');});
  });
}

function doAddWps(){
  M('Add a welding procedure',
    '<div class="mfr"><label>WPS number</label><input id="qpNo"></div>'
    +'<div class="mfr"><label>Supporting PQR</label><input id="qpPqr"></div>'
    +'<div class="mfr"><label>Revision</label><input id="qpRev" value="Rev 1"></div>'
    +'<div class="mfr"><label>Process</label><input id="qpProc"></div>'
    +'<div class="mfr"><label>Parent material</label><input id="qpMat"></div>'
    +'<div class="mfr"><label>Thickness range</label><input id="qpThk"></div>'
    +'<div class="mfr"><label>Joint</label><input id="qpJt"></div>'
    +'<div class="mfr"><label>Positions</label><input id="qpPos"></div>'
    +'<p class="note">Leave the PQR blank and the register will mark it '
    +'<b>do not use</b> \u2014 an unqualified procedure on client work is a finding.</p>',
    '<button class="btn" onclick="closeM()">Cancel</button>'
    +'<button class="btn btn-p" id="qpGo">Save</button>');
  document.getElementById('qpGo').addEventListener('click',function(){
    var row={id:'p-'+uid(),wps_no:val('qpNo'),pqr_no:val('qpPqr'),rev:val('qpRev'),
      process:val('qpProc'),parent_mat:val('qpMat'),thickness:val('qpThk'),
      joint:val('qpJt'),positions:val('qpPos'),active:true,created_at:iso()};
    if(!row.wps_no.trim())return window.toast&&window.toast('A WPS number is required','e');
    window.dbPost('qc_wps',[row]).then(function(){
      wpss.push(row);window.closeM();window.go('planner');
      window.toast&&window.toast('Added');
    }).catch(function(e){window.toast&&window.toast('Could not save \u2014 '+e.message,'e');});
  });
}

/* ══════════════════ the data book ══════════════════ */
function bookPdf(mm){
  if(typeof window.mmPdf!=='function')return window.toast&&window.toast(
    'The PDF kit did not load','e');
  var doc=window.mmPdf();
  if(!doc)return window.toast&&window.toast('PDF library did not load','e');
  var B=window.BRAND, M2=doc.M, fj=fabJob(mm);
  var ds=docsFor(mm), inn=ds.filter(function(d){return d.state!=='out';}).length;
  var full=(inn===ds.length);
  var title='QC Data Book', sub=mm+(fj?' \u00b7 '+fj.desc:'');
  window.mmHead(doc,title,sub);
  var y=M2.top;
  var band=function(t){doc.setFillColor(31,77,120);doc.rect(M2.l,y-10,M2.cw,16,'F');
    doc.setFont('helvetica','bold');doc.setFontSize(9.5);doc.setTextColor(255,255,255);
    doc.text(String(t).toUpperCase(),M2.l+6,y+1);
    doc.setTextColor.apply(doc,B.navy);y+=24;};
  var kv=function(l,v){doc.setFont('helvetica','normal');doc.setFontSize(8.2);
    doc.setTextColor.apply(doc,B.char);doc.text(l,M2.l,y);
    doc.setFont('helvetica','bold');doc.setTextColor.apply(doc,B.navy);
    doc.text(String(v||'\u2014'),M2.l+110,y);y+=13;};

  /* a progress copy says so, on every page, because a half-finished data
     book handed over as a complete one is the worst outcome here */
  if(!full){
    doc.setTextColor(230,180,180);doc.setFontSize(46);
    doc.setFont('helvetica','bold');
    doc.text('INCOMPLETE',M2.w/2,M2.h/2,{align:'center',angle:30});
    doc.setTextColor.apply(doc,B.navy);
  }

  band('Job');
  kv('MM number:',mm);
  kv('Description:',fj?fj.desc:'');
  kv('Tonnage:',fj?(fj.kg/1000).toFixed(2)+' t':'');
  kv('Compiled by:',myName());
  kv('Compiled on:',today());
  kv('Status:',full?'Complete':(inn+' of '+ds.length+' sections on file \u2014 PROGRESS COPY'));
  y+=6;

  band('QC gates');
  gatesFor(mm).forEach(function(g){
    doc.setFont('helvetica','bold');doc.setFontSize(8.4);
    doc.setTextColor.apply(doc,B.navy);doc.text(g.bu,M2.l,y);
    doc.setFont('helvetica','normal');doc.setTextColor.apply(doc,B.char);
    var t=g.state==='released'?('Released by '+g.released_by+' on '
        +String(g.released_at||'').slice(0,10)+(g.release_no?'  ('+g.release_no+')':''))
      :g.state==='conceded'?('CONCESSION by '+g.conceded_by+' \u2014 '+(g.concession_no||'')
        +': '+String(g.concession_why||'').slice(0,90))
      :g.state;
    var w=doc.splitTextToSize(t,M2.cw-110);
    doc.text(w,M2.l+110,y);y+=Math.max(13,w.length*11);
  });
  y+=6;

  band('Index');
  doc.setFontSize(8.2);
  var n=0;
  CATS.forEach(function(c){
    var cd=ds.filter(function(d){return d.cat===c;});
    if(!cd.length)return;
    y=window.mmPage(doc,y,40,title,sub);
    doc.setFont('helvetica','bold');doc.setTextColor.apply(doc,B.navy);
    doc.text(c,M2.l,y);y+=13;
    cd.forEach(function(d){n++;
      y=window.mmPage(doc,y,16,title,sub);
      doc.setFont('helvetica','normal');doc.setTextColor.apply(doc,B.char);
      doc.text(String(n)+'.  '+d.title+(d.doc_ref?'  ('+d.doc_ref+')':''),M2.l+14,y);
      doc.setTextColor.apply(doc,d.state==='out'?B.red:B.green);
      doc.setFont('helvetica','bold');
      doc.text(d.state==='out'?'MISSING':'on file',M2.w-M2.r,y,{align:'right'});
      doc.setTextColor.apply(doc,B.char);y+=12;});
    y+=4;
  });

  /* the ITP, signed, which is the heart of the book */
  y=window.mmPage(doc,y,60,title,sub);y+=6;
  band('Inspection and test record');
  gatesFor(mm).forEach(function(g){
    var rows=itpFor(mm,g.bu);if(!rows.length)return;
    y=window.mmPage(doc,y,40,title,sub);
    doc.setFont('helvetica','bold');doc.setFontSize(8.6);
    doc.setTextColor.apply(doc,B.navy);doc.text(g.bu,M2.l,y);y+=14;
    rows.forEach(function(s){
      y=window.mmPage(doc,y,26,title,sub);
      doc.setFont('helvetica','normal');doc.setFontSize(7.8);
      doc.setTextColor.apply(doc,B.char);
      var line=s.step+'. '+s.activity+(s.asm?'  ['+s.asm+']':'');
      var w=doc.splitTextToSize(line,M2.cw-150);
      doc.text(w,M2.l,y);
      doc.setFont('helvetica','bold');
      doc.setTextColor.apply(doc,s.state==='pass'?B.green:s.state==='fail'?B.red:B.char);
      doc.text(s.state==='pass'?('Signed '+(s.signed_by||'')+'  '
          +String(s.signed_at||'').slice(0,10))
        :s.state==='fail'?'FAILED':'not signed',
        M2.w-M2.r,y,{align:'right'});
      y+=Math.max(11,w.length*10);
      if(s.criteria){doc.setFont('helvetica','normal');doc.setFontSize(7);
        doc.setTextColor.apply(doc,B.char);
        var c=doc.splitTextToSize(s.criteria,M2.cw-20);
        doc.text(c,M2.l+12,y);y+=c.length*9+3;}
    });
    y+=6;
  });

  /* NCRs and concessions, which belong in the book whether or not they
     flatter us */
  var ns=ncrs.filter(function(x){return String(x.mm)===String(mm);});
  if(ns.length){
    y=window.mmPage(doc,y,60,title,sub);
    band('Non-conformances and concessions');
    ns.forEach(function(x){
      y=window.mmPage(doc,y,40,title,sub);
      doc.setFont('helvetica','bold');doc.setFontSize(8.2);
      doc.setTextColor.apply(doc,x.state==='open'?B.red:B.navy);
      doc.text(x.ncr_no+'  \u00b7  '+x.severity+'  \u00b7  '+x.state,M2.l,y);y+=12;
      doc.setFont('helvetica','normal');doc.setFontSize(7.6);
      doc.setTextColor.apply(doc,B.char);
      [['What:',x.what],['Action:',x.action],['Closed:',x.closed_note]].forEach(function(p){
        if(!p[1])return;
        var w=doc.splitTextToSize(p[0]+' '+p[1],M2.cw-14);
        doc.text(w,M2.l+12,y);y+=w.length*10;});
      y+=6;
    });
  }

  y=window.mmPage(doc,y,70,title,sub);
  band('Declaration');
  doc.setFont('helvetica','normal');doc.setFontSize(8);
  doc.setTextColor.apply(doc,B.char);
  var dec=full
    ? 'The work described above has been inspected and tested in accordance with the '
      +'applicable quality control plan. All records listed in the index are held on file '
      +'and attached to this data book.'
    : 'THIS IS A PROGRESS COPY. '+(ds.length-inn)+' of '+ds.length+' sections are not yet '
      +'on file and are marked MISSING in the index above. It is issued for internal review '
      +'and is not a handover document.';
  var dw=doc.splitTextToSize(dec,M2.cw);
  doc.text(dw,M2.l,y);y+=dw.length*11+22;
  doc.setDrawColor.apply(doc,B.line);doc.setLineWidth(.6);
  doc.line(M2.l,y,M2.l+200,y);
  doc.line(M2.l+240,y,M2.l+400,y);
  y+=12;
  doc.setFontSize(7.6);
  doc.text(myName()+'  \u2014  QC Supervisor',M2.l,y);
  doc.text('Date',M2.l+240,y);

  window.mmFoot(doc);
  doc.save(('MMSS QC Data Book - '+mm+(full?'':' - PROGRESS')+' - '+today()+'.pdf')
    .replace(/[\\/:*?"<>|]/g,'-'));
  if(window.logAudit)window.logAudit('generated QC data book','qc',mm,
    full?'complete':(inn+' of '+ds.length+' sections'));
}

/* ══════════════════ shell ══════════════════ */
function page(){
  if(!canSee())return '<div class="card"><div class="empty">'
    +'Quality Control is not part of your access.</div></div>';
  if(!loaded){load().then(function(){window.go('planner');});
    return '<div class="empty">Loading quality control\u2026</div>';}
  var nav='<div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:13px">'
   +[['board','QC board'],['job','Job QC file'],['reg','Registers'],['who','Who may do what']]
    .map(function(t){
      return '<button class="btn btn-sm'+((qcTab===t[0])?' btn-p':'')+'" data-qctab="'+t[0]+'">'
       +t[1]+'</button>';}).join('')+'</div>';
  var body = qcTab==='job'
      ? (qcMM?pJob():'<div class="card"><div class="empty">Pick a job on the QC board.</div></div>')
    : qcTab==='reg' ? pReg()
    : qcTab==='who' ? pWho() : pBoard();
  return '<div id="qcRoot">'+CSS()+nav+body+'</div>';
}

function bind(){
  var root=document.getElementById('body');if(!root||root.__qc)return;
  root.__qc=true;
  root.addEventListener('click',function(e){
    var t=e.target.closest('[data-qctab]');
    if(t){qcTab=t.dataset.qctab;window.go('planner');return;}
    t=e.target.closest('[data-qcreg]');
    if(t){qcReg=t.dataset.qcreg;window.go('planner');return;}
    t=e.target.closest('[data-qcmm]');
    if(t){qcMM=t.dataset.qcmm;qcTab='job';window.go('planner');return;}
    if(e.target.closest('#qcBack')){qcTab='board';window.go('planner');return;}
    t=e.target.closest('[data-qcsign]');  if(t){doSign(t.dataset.qcsign);return;}
    t=e.target.closest('[data-qcup]');    if(t){doUpload(t.dataset.qcup);return;}
    t=e.target.closest('[data-qcclose]'); if(t){doCloseNcr(t.dataset.qcclose);return;}
    t=e.target.closest('[data-qcbook]');  if(t){bookPdf(t.dataset.qcbook);return;}
    if(e.target.closest('#qcRelease')) {doRelease(qcMM);return;}
    if(e.target.closest('#qcConcede')) {doConcede(qcMM);return;}
    if(e.target.closest('#qcAddNcr'))  {doNcr(qcMM);return;}
    if(e.target.closest('#qcAddDoc'))  {doUpload(null);return;}
    if(e.target.closest('#qcOpen'))    {doOpenJob();return;}
    if(e.target.closest('#qcAddWelder')){doAddWelder();return;}
    if(e.target.closest('#qcAddWps'))  {doAddWps();return;}
  });
  root.addEventListener('change',function(e){
    if(e.target.id==='qcPick'){qcMM=e.target.value;window.go('planner');}
  });
}

/* v4: what is waiting on a signature, for the Approvals button. It reads
   only what is open and leaves this module's own lists alone, so asking
   the question never opens a point or moves a gate. */
function pending(){
  if(!isSup())return Promise.resolve([]);
  return Promise.all([
    window.dbGetAll('qc_gates','state=in.(awaiting,blocked)'),
    window.dbGetAll('qc_itp','state=in.(open,fail)&point_type=eq.H'),
    window.dbGetAll('qc_ncr','state=eq.open')
  ]).then(function(r){
    var live={};
    r[0].forEach(function(g){var x=live[g.mm];
      if(!x||num(g.seq)<num(x.seq))live[g.mm]=g;});
    return Object.keys(live).map(function(mm){
      var g=live[mm];
      return {mm:mm,bu:g.bu,
        holds:r[1].filter(function(s){return String(s.mm)===mm&&s.bu===g.bu;}).length,
        crit:r[2].filter(function(n){return String(n.mm)===mm&&n.severity==='Critical';}).length};
    }).filter(function(x){return x.holds||!x.crit;});
  });
}
/* open on one job's file, or on the board, with the latest figures */
function show(mm){
  qcMM=mm||qcMM;qcTab=mm?'job':'board';
  return load();
}

window.QC={page:page,bind:bind,pending:pending,show:show,
  _g:gatesFor,_i:itpFor,_a:asmOf,_s:syncGates,_r:refreshTriggers,_load:load,
  _open:openJob,_book:bookPdf,
  isSup:isSup,isBoss:isBoss,canSee:canSee};
})();
