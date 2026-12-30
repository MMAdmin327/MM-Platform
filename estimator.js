/* ══════════════════════════════════════════════════════════════════════════
   estimator.js — the MMSS Group Estimator, inside the platform.
   v32 · GENERATED from "MMSS Group Estimator — Live (12).html" by
   build_estimator.py. Do not hand-edit: change the source estimator and
   re-run the build, or the next build will overwrite what you wrote.

   The estimator's markup and logic are carried across byte for byte.
   Four things, and only these four, are different:

     1. every CSS rule is scoped under #estRoot, so the estimator's dark
        panels and its bare header/table/td rules cannot bleed into the
        platform around it
     2. store.init() is handed the platform's Supabase instead of
        window.claude.use('db'). On GitHub Pages that call fails and the
        standalone silently fell back to this browser's localStorage, so
        Kim, Tian, Eben and Martin each had a private copy of the rates and
        the saved quotes. This is what makes it genuinely shared.
     3. it mounts into #estRoot, which the platform shows and hides. The
        estimator binds listeners on document and keeps an undo stack, so
        its DOM stays mounted for the life of the session rather than being
        rebuilt on every visit.
     4. a Link to MM button is added to its header.
   ══════════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';

/* The three calls the estimator's store makes, answered out of Supabase.
   Collections map one to one onto tables. Rates and quotes are stored the way
   the standalone stored them — the whole document as JSON — so nothing about
   its own data handling has to change. */
/* the estimator also keeps its approval setup and letterheads under
   config/workflow and config/companies */
var TBL={rates:'est_rates',clients:'est_clients',quotes:'est_quotes',
         tmmhist:'est_tmmhist',config:'est_config'};
/* A table that has not been created yet comes back from PostgREST as an
   opaque schema-cache error, which reads like a bug in the page rather than
   a migration nobody has run. This turns it into the instruction. */
function estErr(table,e){
  var m=String((e&&e.message)||e||'');
  if(/schema cache|does not exist|Could not find the table|relation .* does not exist/i.test(m))
    return new Error('The '+table+' table is not in the database yet \u2014 run '
      +'MM_Platform_v81_estimator.sql in Supabase, then try again.');
  return (e instanceof Error)?e:new Error(m);
}
window.EST_DB={
  ok:function(){return !!(window.dbGetAll&&window.dbUpsert&&window.dbDel);},
  collection:function(c){
    return {get:function(){
      return window.dbGetAll(TBL[c]||c).then(function(rows){
        return {docs:(rows||[]).map(function(r){
          var d=r.doc;
          if(typeof d==='string'){try{d=JSON.parse(d);}catch(e){d={};}}
          return {id:r.doc_id,data:function(){return d||{};}};
        })};
      }).catch(function(e){
        /* An empty list and a failed read are not the same thing, and the
           estimator cannot tell them apart from the outside. Throw, so a
           database that cannot be reached never looks like one with
           nothing in it. */
        var err=new Error('Could not read '+c+' \u2014 '+(e.message||e));
        err.est_read=c;
        throw err;
      });
    }};
  },
  doc:function(path){
    var p=path.split('/'),c=p[0],id=p.slice(1).join('/');
    return {
      set:function(data){
        var tb=TBL[c]||c;
        return window.dbUpsert(tb,
          [{doc_id:id,doc:data,updated_by:(window.cUser&&window.cUser.u)||'',
            updated_at:new Date().toISOString()}],'doc_id')
          .catch(function(e){throw estErr(tb,e);});
      },
      delete:function(){
        var tb=TBL[c]||c;
        return window.dbDel(tb,'doc_id=eq.'+encodeURIComponent(id))
          .catch(function(e){throw estErr(tb,e);});
      },
      /* the workflow setup and the letterheads are read one document at a
         time, so the adapter has to answer a single get as well as a list */
      get:function(){
        return window.dbGetAll(TBL[c]||c,'doc_id=eq.'+encodeURIComponent(id))
          .then(function(rows){
            var r=(rows||[])[0];
            if(!r)return {exists:false,data:function(){return {};}};
            var d=r.doc;
            if(typeof d==='string'){try{d=JSON.parse(d);}catch(e){d={};}}
            return {exists:true,data:function(){return d||{};}};
          }).catch(function(){return {exists:false,data:function(){return {};}};});
      }
    };
  }
};

/* ── the estimator's own stylesheet, every rule scoped to #estRoot ── */
var EST_CSS="\n/* VOICE: workshop estimating desk, dark, dense, numbers first (TSC Civils shell)\n   IDEA: one quote sheet; flow tabs left to right, frozen at the top with the business-unit headings\n   PICTURE: the live pricing ladder in the right rail\n   COLOUR and TYPE: TSC dark panels; accent follows entity \u2014 MMSS blue, Bokamoso lime, TSC orange; Bebas Neue + IBM Plex\n   LAYOUT: frozen top block (header + tabs + BU strip), working pane, 300px pricing sidebar */#estRoot{--black:#0c0e11;--dark:#12161b;--panel:#181d24;--card:#1e242d;--border:#232b35;--border2:#2a3442;\n--accent:#29ABE2;--accent2:#1F86B3;--accentbg:rgba(41,171,226,.09);--ink-on:#06131B;--topH:150px;\n--text:#c8d2dc;--muted:#6a7c8d;--muted2:#8fa3b4;--green:#25a85a;--greenbg:rgba(37,168,90,.12);--red:#e0533f;--redbg:rgba(217,64,48,.1);--amber:#d9a530;--amberbg:rgba(217,165,48,.1);color-scheme:dark}#estRoot[data-entity=BOK]{--accent:#A2CD3A;--accent2:#7FA62A;--accentbg:rgba(162,205,58,.09);--ink-on:#0E1405}#estRoot[data-entity=TSC]{--accent:#E28A29;--accent2:#AD6A1A;--accentbg:rgba(226,138,41,.09);--ink-on:#0c0e11}#estRoot *,#estRoot *::before,#estRoot *::after{box-sizing:border-box;margin:0;padding:0;min-width:0}#estRoot,#estRoot{background:var(--black)}#estRoot{font-family:'IBM Plex Sans',sans-serif;color:var(--text);font-size:13px;min-height:100vh;padding-bottom:env(safe-area-inset-bottom,0px)}#estRoot button,#estRoot input,#estRoot select,#estRoot textarea{font:inherit;color:inherit}\n@media (prefers-reduced-motion:reduce){#estRoot *,#estRoot *::before,#estRoot *::after{animation:none!important;transition:none!important}}#estRoot .sec{border:1px solid var(--border);background:var(--dark);margin-bottom:6px}#estRoot .sech{all:unset;box-sizing:border-box;width:100%;display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;padding:12px 14px;cursor:pointer;min-height:44px}#estRoot .sech:hover,#estRoot .sech:focus-visible{background:var(--accentbg);outline:none}#estRoot .sech .chev{color:var(--accent);width:14px;transition:transform .15s}#estRoot .sech[aria-expanded=\"true\"] .chev{transform:rotate(90deg)}#estRoot .sech .sn{color:var(--accent);font-weight:700;min-width:22px}#estRoot .sech .st{flex:1 1 260px;color:var(--text);font-weight:600}#estRoot .sech .sm{color:var(--muted2);font-size:12px}#estRoot .sech .sv{font-family:'IBM Plex Mono',monospace;color:var(--text);margin-left:auto}#estRoot .secb{padding:4px 14px 14px;border-top:1px solid var(--border)}#estRoot .secb h5{font-size:10px;letter-spacing:1px;color:var(--muted2);text-transform:uppercase;margin:12px 0 6px}#estRoot .addhead{display:flex;align-items:center;gap:10px;margin:14px 0 8px;color:var(--accent);font-weight:700;letter-spacing:1px;text-transform:uppercase;font-size:12px}#estRoot .addhead:after{content:'';flex:1;border-top:1px dashed var(--border2)}#estRoot .btn:disabled{opacity:.4;cursor:default}#estRoot .top{position:sticky;top:0;z-index:200;background:var(--black);box-shadow:0 6px 18px rgba(0,0,0,.45)}#estRoot header{background:var(--dark);border-bottom:2px solid var(--accent);display:flex;align-items:center;justify-content:space-between;padding:calc(8px + env(safe-area-inset-top,0px)) max(16px,env(safe-area-inset-right,0px)) 8px max(16px,env(safe-area-inset-left,0px));gap:8px 14px;flex-wrap:wrap}#estRoot .logo{display:flex;align-items:center;gap:12px}#estRoot .logo-tile{background:#fff;padding:3px 8px;display:flex;align-items:center;height:44px}#estRoot .logo-tile img{height:38px;width:auto;display:block}#estRoot .logo-sub{font-size:10.5px;color:var(--muted2);line-height:1.3}#estRoot .logo-sub b{display:block;font-family:'Bebas Neue';font-weight:400;font-size:18px;letter-spacing:1.5px;color:var(--accent)}#estRoot .ent{display:inline-flex;border:1px solid var(--border2)}#estRoot .ent button{background:var(--panel);border:0;padding:8px 13px;cursor:pointer;font-weight:700;font-size:11px;letter-spacing:1px;color:var(--muted2);min-height:36px}#estRoot .ent button+button{border-left:1px solid var(--border2)}#estRoot .ent button[aria-pressed=true]{background:var(--accent);color:var(--ink-on)}#estRoot .hdr-r{display:flex;gap:6px;align-items:center;flex-wrap:wrap}#estRoot .hdr-r>*{flex:none}#estRoot .chip{font-family:'IBM Plex Mono';font-size:10.5px;color:var(--muted2);border:1px solid var(--border);padding:4px 9px;white-space:nowrap}#estRoot .chip.ok{color:var(--green);border-color:rgba(37,168,90,.4)}#estRoot .chip.loc{color:var(--amber);border-color:rgba(217,165,48,.4)}#estRoot .btn{padding:8px 14px;cursor:pointer;font-size:11px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;border:none;display:inline-flex;align-items:center;gap:5px;min-height:34px;white-space:nowrap}#estRoot .btn-p{background:var(--accent);color:var(--ink-on)}#estRoot .btn-p:hover{background:var(--accent2);color:#fff}#estRoot .btn-g{background:transparent;border:1px solid var(--border2);color:var(--muted2)}#estRoot .btn-g:hover{border-color:var(--accent);color:var(--accent)}#estRoot .btn-sm{padding:5px 11px;font-size:10.5px;min-height:30px}#estRoot .x{background:transparent;border:1px solid var(--border);color:var(--muted);padding:3px 8px;cursor:pointer}#estRoot .x:hover{border-color:var(--red);color:var(--red)}#estRoot .tabs{display:flex;border-bottom:1px solid var(--border);overflow-x:auto;scrollbar-width:none;background:var(--panel)}#estRoot .tabs::-webkit-scrollbar{display:none}#estRoot .tab{flex:1;padding:9px 8px 8px;cursor:pointer;text-align:center;background:var(--panel);border:0;border-right:1px solid var(--border);white-space:nowrap;min-width:104px}#estRoot .tab:last-child{border-right:0}#estRoot .tab:hover{background:var(--card)}#estRoot .tab .tb{height:3px;margin:0 auto 5px;width:60%;background:transparent}#estRoot .tab .tn{font-family:'Bebas Neue';font-size:13.5px;letter-spacing:1px;color:var(--muted2)}#estRoot .tab .tn small{font-family:'IBM Plex Mono';font-size:9px;margin-left:4px;color:var(--muted)}#estRoot .tab[aria-selected=true]{background:var(--accentbg)}#estRoot .tab[aria-selected=true] .tb{background:var(--accent)}#estRoot .tab[aria-selected=true] .tn{color:var(--accent)}#estRoot .bustrip{display:none;gap:4px;padding:6px max(16px,env(safe-area-inset-left,0px));overflow-x:auto;scrollbar-width:none;background:var(--dark);border-bottom:1px solid var(--border)}#estRoot .bustrip.on{display:flex}#estRoot .bustrip::-webkit-scrollbar{display:none}#estRoot .bus{flex:1 0 auto;background:var(--panel);border:1px solid var(--border);padding:5px 10px;cursor:pointer;text-align:left;min-height:40px}#estRoot .bus b{display:block;font-family:'Bebas Neue';font-weight:400;font-size:14px;letter-spacing:1px;color:var(--text);white-space:nowrap}#estRoot .bus span{font-family:'IBM Plex Mono';font-size:9.5px;color:var(--muted);white-space:nowrap}#estRoot .bus.mech{border-top:2px solid var(--border2)}#estRoot .bus[aria-pressed=true]{background:var(--accentbg);border-color:var(--accent)}#estRoot .bus[aria-pressed=true] b{color:var(--accent)}#estRoot .bus-sep{flex:0 0 1px;background:var(--border2);margin:4px 4px}\n@media (max-width:700px){#estRoot .logo-sub span,#estRoot .chip.hide-s{display:none}#estRoot .hdr-r{width:100%;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}#estRoot .logo-tile{height:38px}#estRoot .logo-tile img{height:32px}}#estRoot .layout{display:grid;grid-template-columns:minmax(0,1fr) 300px}#estRoot .main{padding:16px max(16px,env(safe-area-inset-left,0px)) 60px 20px}#estRoot .sidebar{background:var(--dark);border-left:1px solid var(--border);padding:16px 14px;position:sticky;top:var(--topH);height:calc(100vh - var(--topH));overflow-y:auto}\n@media (max-width:1000px){#estRoot .layout{grid-template-columns:minmax(0,1fr)}#estRoot .sidebar{position:static;height:auto;border-left:0;border-top:1px solid var(--border)}}#estRoot .pane{display:none}#estRoot .pane.on{display:block}#estRoot .card{background:var(--panel);border:1px solid var(--border);margin-bottom:14px}#estRoot .ch{background:var(--dark);padding:9px 14px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--border);flex-wrap:wrap;gap:6px}#estRoot .ct{font-family:'Bebas Neue';font-size:15px;letter-spacing:1.5px;color:var(--accent)}#estRoot .cn{font-size:11px;color:var(--muted)}#estRoot .cb{padding:14px}#estRoot .grid{display:grid;gap:10px}#estRoot .g2{grid-template-columns:repeat(2,minmax(0,1fr))}#estRoot .g3{grid-template-columns:repeat(3,minmax(0,1fr))}#estRoot .g4{grid-template-columns:repeat(4,minmax(0,1fr))}\n@media (max-width:820px){#estRoot .g3,#estRoot .g4{grid-template-columns:repeat(2,minmax(0,1fr))}}\n@media (max-width:520px){#estRoot .g2,#estRoot .g3,#estRoot .g4{grid-template-columns:minmax(0,1fr)}#estRoot .f.span2{grid-column:auto}}#estRoot .f{display:flex;flex-direction:column;gap:4px}#estRoot .f label{font-size:10px;letter-spacing:.8px;text-transform:uppercase;color:var(--muted);font-family:'IBM Plex Mono'}#estRoot .f input,#estRoot .f select,#estRoot .f textarea,#estRoot td input,#estRoot td select,#estRoot .sel{background:var(--dark);border:1px solid var(--border);padding:8px;font-size:13px;width:100%;outline:none}#estRoot .f input:focus,#estRoot .f select:focus,#estRoot .f textarea:focus,#estRoot td input:focus,#estRoot td select:focus{border-color:var(--accent)}#estRoot .f textarea{min-height:56px;resize:vertical}#estRoot input[type=number]{font-family:'IBM Plex Mono';font-variant-numeric:tabular-nums}#estRoot .f.span2{grid-column:span 2}#estRoot .f.all{grid-column:1/-1}#estRoot :focus-visible{outline:2px solid var(--accent);outline-offset:1px}#estRoot .pill-row{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}#estRoot .pill{padding:8px 13px;cursor:pointer;font-size:11.5px;font-weight:600;border:1px solid var(--border);color:var(--muted2);background:var(--panel);min-height:36px}#estRoot .pill:hover{border-color:var(--accent);color:var(--accent)}#estRoot .pill[aria-pressed=true]{background:var(--accent);color:var(--ink-on);border-color:var(--accent)}#estRoot .tw{overflow:auto;border:1px solid var(--border);max-height:70vh}#estRoot table{width:100%;border-collapse:collapse;font-size:12px}#estRoot th{background:var(--dark);color:var(--muted);font-family:'IBM Plex Mono';font-size:9.5px;text-transform:uppercase;letter-spacing:.5px;text-align:left;padding:7px 8px;border-bottom:1px solid var(--border);white-space:nowrap;position:sticky;top:0;z-index:2}#estRoot td{padding:5px 8px;border-bottom:1px solid rgba(35,43,53,.7);vertical-align:middle}#estRoot td input,#estRoot td select{padding:5px 6px;font-size:12px}#estRoot td.n,#estRoot th.n{text-align:right;font-family:'IBM Plex Mono';font-variant-numeric:tabular-nums;white-space:nowrap}#estRoot tr.grp td{background:var(--dark);font-family:'Bebas Neue';letter-spacing:1px;font-size:13px;color:var(--accent)}#estRoot tfoot td{background:var(--dark);font-weight:700;color:var(--accent);border-top:2px solid var(--border2);position:sticky;bottom:0}#estRoot .ph{color:var(--amber)}#estRoot .badge{display:inline-block;padding:2px 7px;font-size:9.5px;font-weight:700;font-family:'IBM Plex Mono';text-transform:uppercase;white-space:nowrap}#estRoot .b-ph{background:var(--amberbg);color:var(--amber)}#estRoot .b-ok{background:var(--greenbg);color:var(--green)}#estRoot .b-bad{background:var(--redbg);color:var(--red)}#estRoot .b-new{background:var(--accentbg);color:var(--accent)}#estRoot .note{font-size:11px;color:var(--muted);line-height:1.5}#estRoot .out{background:var(--dark);border:1px solid var(--border);padding:10px 12px;margin-top:12px}#estRoot .out table td{border-bottom:1px solid rgba(35,43,53,.5)}#estRoot .out tr.tot td{border-top:1px solid var(--border2);font-weight:700;color:var(--accent)}#estRoot .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}#estRoot .empty{color:var(--muted);text-align:center;padding:22px}#estRoot .buhead{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;margin:2px 0 12px}#estRoot .buhead h2{font-family:'Bebas Neue';font-weight:400;font-size:34px;letter-spacing:1px;color:var(--accent);line-height:1}#estRoot .buhead p{color:var(--muted2);max-width:75ch;font-size:12.5px}#estRoot .file{position:relative;overflow:hidden}#estRoot .file input{position:absolute;inset:0;opacity:0;cursor:pointer}#estRoot .paper{background:#fff;color:#333;max-width:860px;margin:0 auto;padding:38px 42px;font-family:Calibri,'Open Sans',Arial,sans-serif;font-size:13px;box-shadow:0 10px 40px rgba(0,0,0,.45)}\n  @media (max-width:600px){#estRoot .paper{padding:20px 14px}}#estRoot .q-mmss{--q0:#1F4D78;--q1:#29ABE2;--q2:#2E74B5}#estRoot .q-bok{--q0:#000;--q1:#A2CD3A;--q2:#000}#estRoot .q-tsc{--q0:#0c0e11;--q1:#E28A29;--q2:#AD6A1A}#estRoot .paper .qh{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;align-items:center;padding-bottom:12px;border-bottom:3px solid var(--q1)}#estRoot .paper .qh img{height:78px;width:auto;display:block}#estRoot .q-tsc .qh img{height:60px}#estRoot .paper .qt{text-align:right}#estRoot .paper .qt h3{font-size:24px;color:var(--q0);letter-spacing:2px}#estRoot .paper .qt div{font-size:12px;color:#58595B}#estRoot .paper .qm{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px;margin:16px 0}#estRoot .paper .qm h4{font-size:10px;letter-spacing:1px;color:var(--q2);text-transform:uppercase;margin-bottom:3px}#estRoot .paper table{font-size:12px}#estRoot .paper th{background:var(--q0);color:#fff;font-family:Calibri,Arial,sans-serif;font-size:10px;position:static}#estRoot .paper td{border-bottom:1px solid #e3e6ea;color:#333}#estRoot .paper tr.grp td{background:#f1f4f7;color:var(--q0);font-family:Calibri,Arial,sans-serif;font-weight:700;font-size:11px;letter-spacing:.5px}#estRoot .paper .qtot{margin-left:auto;width:min(320px,100%);margin-top:12px}#estRoot .paper .qtot div{display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid #e3e6ea}#estRoot .paper .qtot span:last-child{font-family:'IBM Plex Mono';font-variant-numeric:tabular-nums}#estRoot .paper .qtot .g{border:0;border-top:2px solid var(--q1);font-weight:700;font-size:15px;color:var(--q0);padding-top:8px}#estRoot .paper .terms{margin-top:20px;font-size:11px;color:#58595B}#estRoot .paper .terms h4{color:var(--q0);font-size:11px;text-transform:uppercase;margin-bottom:4px}#estRoot .paper .terms ol{padding-left:18px}#estRoot .paper .sign{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:26px;font-size:11px}#estRoot .paper .sign div{border-top:1px solid #999;padding-top:4px}#estRoot .paper .foot{margin-top:22px;font-size:10px;color:#888;text-align:center;border-top:1px solid #e3e6ea;padding-top:8px}#estRoot .sb-h{font-family:'Bebas Neue';font-size:16px;letter-spacing:1.5px;color:var(--accent);margin-bottom:10px}#estRoot .big{background:var(--accentbg);border:1px solid var(--accent);padding:12px;margin-bottom:12px}#estRoot .big .l{font-family:'IBM Plex Mono';font-size:10px;text-transform:uppercase;color:var(--muted2)}#estRoot .big .v{font-family:'Bebas Neue';font-size:clamp(28px,3vw,36px);color:var(--accent);line-height:1.05;font-variant-numeric:tabular-nums}#estRoot .big .s{font-size:11px;color:var(--muted2)}#estRoot .wf{display:grid;grid-template-columns:96px minmax(0,1fr) 92px;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid rgba(35,43,53,.7);font-size:11.5px}#estRoot .wf .bg{height:6px;background:var(--border)}#estRoot .wf .fl{height:6px;background:var(--accent);transition:width .3s}#estRoot .wf .v{font-family:'IBM Plex Mono';text-align:right;color:var(--muted2);white-space:nowrap;font-variant-numeric:tabular-nums}#estRoot .wf.t .v,#estRoot .wf.t span:first-child{color:var(--accent);font-weight:700}#estRoot .gp{margin:12px 0;padding:10px 12px;border:1px solid var(--green);background:var(--greenbg);font-size:12px}#estRoot .gp.bad{border-color:var(--red);background:var(--redbg)}#estRoot .gp b{font-family:'Bebas Neue';font-size:22px;display:block;font-weight:400}#estRoot .mix{display:grid;grid-template-columns:96px minmax(0,1fr) 40px;gap:6px;align-items:center;font-size:11px;padding:3px 0}#estRoot .mix .v{text-align:right;font-family:'IBM Plex Mono';color:var(--muted2)}#estRoot .modal{position:fixed;inset:0;background:rgba(0,0,0,.72);z-index:400;display:none;overflow-y:auto;padding:calc(20px + env(safe-area-inset-top,0px)) 12px 40px}#estRoot .modal.on{display:block}#estRoot .modal .bar{max-width:900px;margin:0 auto 10px;display:flex;justify-content:flex-end;gap:6px;flex-wrap:wrap}#estRoot .mpanel{max-width:900px;margin:0 auto;background:var(--panel);border:1px solid var(--border2);padding:16px}#estRoot .toast{position:fixed;left:50%;bottom:calc(20px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);background:var(--accent);color:var(--ink-on);padding:9px 16px;font-weight:700;z-index:500;opacity:0;transition:opacity .2s;pointer-events:none;max-width:90vw}#estRoot .toast.on{opacity:1}#estRoot .wfwhy{margin-top:7px;border-left:3px solid #C8891A;padding:6px 0 6px 11px}#estRoot .wfwhy b{display:block;font-size:11.5px;letter-spacing:.04em;\n  text-transform:uppercase;opacity:.85;margin-bottom:4px}#estRoot .wfwhy ul{margin:0;padding-left:16px}#estRoot .wfwhy li{font-size:12px;line-height:1.55;margin:2px 0}\n\n/* ===== the quote, printed as Sage prints it =========================== */#estRoot .sageq{background:#fff;color:#000;font-family:Arial,Helvetica,sans-serif;\n  font-size:9.5px;line-height:1.35;padding:34px 38px;width:718px}#estRoot .sageq *{box-sizing:border-box}#estRoot .sageq .n{text-align:right;white-space:nowrap}#estRoot .sq-top{display:flex;justify-content:space-between;align-items:flex-start;\n  margin-bottom:18px;gap:20px}#estRoot .sq-top.bok{align-items:flex-start}#estRoot .sq-title{font-size:21px;font-weight:700;letter-spacing:.01em}#estRoot .sage-bok .sq-title{text-align:right;font-size:22px;margin-bottom:10px}#estRoot .sq-logo{height:92px;width:auto;object-fit:contain}#estRoot .sage-bok .sq-logo{height:116px}#estRoot .sq-tr{flex:1;min-width:0}#estRoot .sq-head{display:flex;justify-content:space-between;gap:26px;margin-bottom:10px}#estRoot .sq-us{flex:1 1 56%;min-width:0}#estRoot .sq-co{font-weight:700;font-size:10px;margin-bottom:9px}#estRoot .sq-vat{margin-bottom:8px}#estRoot .sq-addr2{display:grid;grid-template-columns:1fr 1fr;gap:4px 18px}#estRoot .sq-meta{flex:0 0 40%;max-width:300px}#estRoot .sq-mrow{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}#estRoot .sq-mrow span{font-weight:700}#estRoot .sq-mrow b{font-weight:400;text-align:right}#estRoot .sage-bok .sq-mrow span{font-weight:400;color:#555;text-transform:uppercase}#estRoot .sage-bok .sq-mrow b{font-weight:700}#estRoot .sage-bok .sq-mrow em{font-style:normal;text-align:right}#estRoot .sq-gap{height:9px}#estRoot .sq-rule{border:0;border-top:1px solid #000;margin:8px 0 10px}#estRoot .sq-cust{margin-bottom:26px}#estRoot .sq-caddr{margin-left:38%;margin-top:6px}\n/* Bokamoso FROM / TO */#estRoot .sq-ft{display:grid;grid-template-columns:1fr 1fr;gap:22px;margin:26px 0 16px}#estRoot .sq-lbl{color:#777;font-size:8.5px;letter-spacing:.06em;text-transform:uppercase;\n  font-weight:700;margin-bottom:3px}#estRoot .sq-party{font-size:13px;font-weight:700;margin-bottom:8px;line-height:1.2}\n/* the line table */#estRoot .sq-tbl{width:100%;border-collapse:collapse;margin-top:4px}#estRoot .sq-tbl th{font-size:9px;font-weight:700;text-align:left;padding:4px 5px;\n  border-top:1px solid #000;border-bottom:1px solid #000;white-space:nowrap;\n  background:transparent;color:#000;font-family:Arial,Helvetica,sans-serif;\n  text-transform:none;letter-spacing:0;position:static}#estRoot .sq-tbl th.n{text-align:right}#estRoot .sq-tbl td{padding:3px 5px;vertical-align:top;background:transparent;color:#000;border:0;font-family:Arial,Helvetica,sans-serif;font-size:9.5px}#estRoot .sq-tbl tbody tr:last-child td{padding-bottom:7px}#estRoot .sage-bok .sq-tbl th{font-style:italic;font-weight:400;color:#555;\n  border-top:1px solid #bbb;border-bottom:1px solid #bbb}#estRoot .sage-bok .sq-tbl tbody{border-bottom:1px solid #bbb}#estRoot .sage-bok .sq-desc{font-style:italic}#estRoot .sq-grp td{font-weight:700;padding-top:7px}#estRoot .sq-note{padding-left:22px;color:#000}#estRoot .sq-none{text-align:center;color:#888;padding:14px}\n/* the work-section summary above the detail */#estRoot .sq-sumh,#estRoot .sq-deth{font:700 11px/1.4 Arial,Helvetica,sans-serif;\n  text-transform:uppercase;letter-spacing:.4px;color:#16293B;margin:14px 0 5px}#estRoot .sq-deth{margin-top:18px;border-top:1px solid #d9dee5;padding-top:12px}#estRoot .sq-sect td,#estRoot .sq-sect th{background:transparent;color:#000;\n  font-family:Arial,Helvetica,sans-serif;text-transform:none;\n  letter-spacing:0;position:static;text-align:left}#estRoot .sq-sect th.n,#estRoot .sq-sect td.n{text-align:right}#estRoot .sq-sect thead th{border-top:1px solid #000;border-bottom:1px solid #000;font-weight:700}#estRoot .sq-sect tbody tr:last-child td{border-bottom:1px solid #000;padding-bottom:7px}#estRoot .sq-sno{width:46px}#estRoot .sq-onote{font-family:Arial,Helvetica,sans-serif;font-size:9.5px;color:#000;\n  margin:10px 0 0;white-space:normal}#estRoot .sq-squ{width:56px}\n/* the foot */#estRoot .sq-foot{display:flex;justify-content:space-between;gap:26px;\n  border-top:1px solid #000;padding-top:7px;margin-top:150px}#estRoot .sage-bok .sq-foot{border-top:1px solid #bbb}#estRoot .sq-fl{flex:1 1 56%;min-width:0}#estRoot .sq-sp{height:7px}#estRoot .sq-bh{margin-top:9px}#estRoot .sq-bank{margin-top:9px}#estRoot .sq-fr{flex:0 0 40%;max-width:300px}#estRoot .sq-trow{display:flex;justify-content:space-between;gap:12px}#estRoot .sq-trow span{font-weight:700}#estRoot .sq-trow b{font-weight:700;text-align:right}#estRoot .sage-bok .sq-trow span{font-weight:400}#estRoot .sq-bal{margin-top:26px;text-align:right}#estRoot .sq-ballbl{color:#777;font-size:9px;letter-spacing:.07em;font-weight:700}#estRoot .sq-balamt{font-size:17px;font-weight:700;margin-top:2px}\n\n/* what the estimator is saving to */#estRoot .estbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;\n  border-radius:7px;padding:8px 13px;margin:0 0 12px;font-size:12.5px}#estRoot .estbar b{font-weight:700}#estRoot .estbar.ok{background:rgba(30,127,76,.14);border:1px solid rgba(30,127,76,.45);color:#8FE3B4}#estRoot .estbar.bad{background:rgba(200,60,40,.16);border:1px solid rgba(200,60,40,.5);color:#FFB3A3}#estRoot .estbar .estbar-why{opacity:.75;font-size:11px;font-family:ui-monospace,Menlo,Consolas,monospace;\n  width:100%;word-break:break-word}#estRoot .estbar button{margin-left:auto}\n\n/* the printed strip report, procurement list and inspection record */#estRoot .qs{font-family:inherit;font-size:10.5px;color:#fff;background:#1F4D78;\n  padding:4px 8px;margin:11px 0 5px;letter-spacing:.03em;text-transform:uppercase}#estRoot .q-bok .qs{background:#000;border-left:5px solid #A2CD3A}#estRoot .qctl{width:100%;border-collapse:collapse;margin-bottom:6px}#estRoot .qctl td{padding:3px 5px;border:1px solid #C9D3DD;font-size:9.3px;text-align:left}#estRoot .qctl td.k{background:#1F4D78;color:#fff;font-weight:700;width:17%}#estRoot .q-bok .qctl td.k{background:#000}#estRoot .qt{width:100%;border-collapse:collapse;margin-bottom:4px}#estRoot .qt th{background:#EEF2F6;color:#2B2F33;font-weight:700;text-align:left;\n  padding:3px 5px;border:1px solid #C9D3DD;font-size:8.8px}#estRoot .q-bok .qt th{background:#F1F6E6}#estRoot .qt td{padding:3px 5px;border:1px solid #C9D3DD;vertical-align:top;font-size:9.3px;text-align:left}#estRoot .qt td.k{background:#F5F7F9;font-weight:700;width:22%}#estRoot .qt td.n,#estRoot .qt th.n{text-align:right;white-space:nowrap}#estRoot .qt tr.qgrp td{background:#F5F7F9;font-weight:700}#estRoot .qcd{display:inline-block;min-width:22px;text-align:center;border-radius:3px;\n  color:#fff;font-weight:700;font-size:8.5px;padding:0 3px}#estRoot .qcd.cOK{background:#2E8B57}#estRoot .qcd.cW{background:#C98200}#estRoot .qcd.cR{background:#C0392B}#estRoot .qcd.cRC{background:#7D4AB0}#estRoot .qcd.cM{background:#8E1B1B}#estRoot .qcd.cNA{background:#8A939C}#estRoot .qbox{border:1px solid #C9D3DD;padding:6px 8px;margin:4px 0;font-size:9.3px;min-height:20px}#estRoot .qrib{display:flex;gap:6px;flex-wrap:wrap;margin:2px 0 6px}#estRoot .qrib span{border:1px solid #C9D3DD;border-radius:3px;padding:1px 6px;font-size:8.6px}#estRoot .qtwo{display:grid;grid-template-columns:1fr 1fr;gap:10px}#estRoot .qsig{width:100%;border-collapse:collapse;margin-top:4px}#estRoot .qsig th{background:#EEF2F6;border:1px solid #C9D3DD;padding:3px 5px;font-size:8.8px;text-align:left}#estRoot .qsig td{border:1px solid #C9D3DD;height:26px;padding:3px 5px;font-size:8.6px;text-align:left}#estRoot .qmut{color:#6A7178}#estRoot .qok{color:#2E8B57}#estRoot .qbad{color:#C0392B}#estRoot .qnote{font-size:8.5px;color:#6A7178;margin:6px 0}#estRoot .qdiag svg{width:100%;height:auto;display:block}#estRoot .qev{display:grid;grid-template-columns:190px 1fr;gap:8px;border:1px solid #C9D3DD;\n  padding:5px;margin:0 0 6px;break-inside:avoid;page-break-inside:avoid}#estRoot .qev img{width:100%;height:140px;object-fit:cover;display:block;background:#EEF2F6}#estRoot .qev h5{margin:0 0 3px;font-size:9.5px;color:#1F4D78}#estRoot .qnoph{height:140px;display:grid;place-items:center;background:#F5F7F9;\n  color:#A93226;font-size:8.5px;border:1px dashed #C9D3DD;text-align:center;padding:6px}#estRoot .qfoot{margin-top:14px;border-top:1px solid #C9D3DD;padding-top:5px;font-size:8px;\n  color:#7A8189;display:flex;justify-content:space-between}\n";

/* ── the estimator's own markup, unchanged ── */
var EST_HTML="\n\n<div class=\"top\" id=\"top\">\n<header>\n  <div class=\"logo\"><div class=\"logo-tile\"><img id=\"lgImg\" src=\"\" alt=\"Mine Minerals\"></div><div class=\"logo-sub\"><b id=\"lgName\">MMSS GROUP ESTIMATOR</b><span>Group Quotation &amp; Estimating System</span></div></div>\n  <div class=\"ent\" role=\"group\" aria-label=\"Quoting entity\">\n    <button data-ent=\"MMSS\" aria-pressed=\"true\">MMSS</button><button data-ent=\"BOK\" aria-pressed=\"false\">BOKAMOSO</button><button data-ent=\"TSC\" aria-pressed=\"false\">TSC</button>\n  </div>\n  <div class=\"hdr-r\">\n    <button class=\"chip wf\" id=\"hWf\" hidden></button><span class=\"chip\" id=\"hSync\">Connecting\u2026</span>\n    <span class=\"chip\">QUOTE <span id=\"hQ\">\u2014</span></span><span class=\"chip hide-s\" id=\"hSell\">R 0.00</span>\n    <button class=\"btn btn-g btn-sm\" id=\"bUndo\" title=\"Undo (Ctrl+Z)\" aria-label=\"Undo\">\u21b6 Undo</button><button class=\"btn btn-g btn-sm\" id=\"bRedo\" title=\"Redo (Ctrl+Y)\" aria-label=\"Redo\">\u21b7 Redo</button>\n    <button class=\"btn btn-g btn-sm\" id=\"bNew\">New quote</button>\n    <button class=\"btn btn-g btn-sm\" id=\"bSave\">Save quote</button>\n    <button class=\"btn btn-p btn-sm\" id=\"bQuote\">Client quote</button>\n  </div>\n</header>\n<nav class=\"tabs\" id=\"tabs\" role=\"tablist\" aria-label=\"Estimator steps\"></nav>\n<div class=\"bustrip\" id=\"bustrip\" aria-label=\"Business units\"></div>\n</div>\n\n\n<div class=\"layout\"><div class=\"main\">\n\n  <!-- PROJECT SETUP -->\n  <div class=\"pane\" id=\"pane-setup\">\n    <div class=\"card\"><div class=\"ch\"><div class=\"ct\">Client &amp; Project Details</div><div class=\"cn\">Pick a client from the shared client list or type a new one</div></div>\n      <div class=\"cb\"><div class=\"grid g4\" id=\"setupClient\"></div></div></div>\n    <div class=\"card\"><div class=\"ch\"><div class=\"ct\">Commercial Settings</div><div class=\"cn\">Risk and escalation are added on top of every business unit</div></div>\n      <div class=\"cb\"><div class=\"grid g4\" id=\"setupComm\"></div></div></div>\n    <div class=\"card\"><div class=\"ch\"><div class=\"ct\">Opex &amp; Margin per Business Unit</div><div class=\"cn\">Markup on cost: cost \u00d7 (1 + opex) \u00d7 (1 + margin)</div></div>\n      <div class=\"cb\"><div class=\"tw\"><table><thead><tr><th>Business unit</th><th>Heading</th><th class=\"n\">Opex %</th><th class=\"n\">Margin %</th><th class=\"n\">Effective markup</th></tr></thead><tbody id=\"setupBU\"></tbody></table></div></div></div>\n  </div>\n\n  <!-- CLIENTS -->\n  <div class=\"pane\" id=\"pane-clients\">\n    <div class=\"card\"><div class=\"ch\"><div class=\"ct\">Client Record</div><div class=\"row\"><button class=\"btn btn-g btn-sm\" id=\"bClNew\">Clear form</button><button class=\"btn btn-p btn-sm\" id=\"bClSave\">Save client</button></div></div>\n      <div class=\"cb\"><div class=\"grid g4\" id=\"clForm\"></div></div></div>\n    <div class=\"card\"><div class=\"ch\"><div class=\"ct\">Client List <span class=\"note\" id=\"clCount\"></span></div>\n      <div class=\"row\"><input class=\"sel\" id=\"clSearch\" placeholder=\"Search clients\" style=\"width:200px\" aria-label=\"Search clients\"><label class=\"btn btn-g btn-sm file\">Import from Sage<input type=\"file\" id=\"clFile\" accept=\".xlsx,.xls,.csv\"></label><button class=\"btn btn-g btn-sm\" id=\"clExport\">Export Excel</button></div></div>\n      <div class=\"cb\"><div class=\"tw\"><table><thead><tr><th>Client</th><th>Contact</th><th>Phone</th><th>Email</th><th>Site</th><th></th></tr></thead><tbody id=\"clList\"></tbody></table></div>\n      <p class=\"note\" style=\"margin-top:8px\">One shared list for MMSS, Bokamoso and TSC quotes. Import columns: Client, Contact, Role, Email, Phone, Site, Address, VAT No, Reg No (a Sage customer export works; extra columns are ignored). Existing clients are matched by name and updated.</p></div></div>\n  </div>\n\n  <!-- ESTIMATE -->\n  <div class=\"pane\" id=\"pane-est\">\n    <div class=\"buhead\"><h2 id=\"buTitle\"></h2><p id=\"buBlurb\"></p></div>\n    <div class=\"row\" style=\"justify-content:flex-end;gap:8px;margin-bottom:10px\"><button class=\"btn btn-g btn-sm\" id=\"bEstXls\">Export estimate (Excel)</button><button class=\"btn btn-g btn-sm\" id=\"bEstPdf\">Export estimate (PDF)</button></div>\n    <div id=\"captured\"></div>\n    <div id=\"calc\"></div>\n  </div>\n\n  <!-- TENDER / RFQ -->\n  <div class=\"pane\" id=\"pane-rfq\"><div id=\"rfqWrap\"></div></div>\n\n  <!-- RATE LIBRARY -->\n  <div class=\"pane\" id=\"pane-rates\">\n    <div class=\"card\"><div class=\"ch\"><div class=\"ct\">Rate Import &amp; Export</div><div class=\"row\"><label class=\"btn btn-p btn-sm file\">Import rates from Excel<input type=\"file\" id=\"rtFile\" accept=\".xlsx,.xls,.csv\"></label><button class=\"btn btn-g btn-sm\" id=\"rtExport\">Export all rates (Excel)</button></div></div>\n      <div class=\"cb\"><p class=\"note\">Export first to get the template: one sheet per section, columns <b>Code, Description, Unit, Group, Rate</b> (plus extra columns on Fabrication Categories and Motor Work Items) and <b>Confirmed</b> (Y/N). Edit or add rows, then import. Sheets are matched to sections by name, or by a <b>Section</b> column. Rows are matched by Code (then Description): changed rates update, new rows are added. You see every change before it is applied.</p></div></div>\n    <div class=\"pill-row\" id=\"rateSec\"></div>\n    <div class=\"card\"><div class=\"ch\"><div class=\"ct\" id=\"rateTitle\">Rates</div><div class=\"row\"><span class=\"cn\"><span class=\"badge b-ph\">confirm</span> placeholder \u00b7 <span class=\"badge b-ok\">ok</span> confirmed</span><button class=\"btn btn-g btn-sm\" id=\"rtAdd\">+ Add rate</button></div></div>\n      <div class=\"cb\"><div class=\"tw\"><table><thead id=\"rateHead\"></thead><tbody id=\"rateRows\"></tbody></table></div><p class=\"note\" id=\"rateNote\" style=\"margin-top:8px\"></p></div></div>\n  </div>\n\n  <!-- BOQ -->\n  <div class=\"pane\" id=\"pane-boq\">\n    <div class=\"card\"><div class=\"ch\"><div class=\"ct\">Add from Rate Library</div><div class=\"cn\">Any rate, including ones you imported</div></div>\n      <div class=\"cb\"><div class=\"grid g4\"><div class=\"f\"><label for=\"lbSec\">Section</label><select id=\"lbSec\"></select></div><div class=\"f span2\"><label for=\"lbItem\">Item</label><select id=\"lbItem\"></select></div><div class=\"f\"><label for=\"lbQty\">Quantity</label><input id=\"lbQty\" type=\"number\" value=\"1\" step=\"0.01\"></div></div><div class=\"row\" style=\"margin-top:10px\"><button class=\"btn btn-p btn-sm\" id=\"bLbAdd\">Add to BOQ</button><button class=\"btn btn-g btn-sm\" id=\"bAddLine\">+ Blank manual line</button></div></div></div>\n    <div class=\"card\"><div class=\"ch\"><div class=\"ct\">Bill of Quantities</div><button class=\"btn btn-g btn-sm\" id=\"bBoqXls\">Export BOQ (Excel)</button></div>\n      <div class=\"cb\"><div class=\"tw\"><table><thead><tr><th>Unit</th><th style=\"min-width:240px\">Description</th><th class=\"n\">Qty</th><th>UoM</th><th class=\"n\">Unit cost</th><th class=\"n\">Cost</th><th class=\"n\">Sell</th><th class=\"n\">GP</th><th></th></tr></thead><tbody id=\"boqRows\"></tbody><tfoot id=\"boqFoot\"></tfoot></table></div></div></div>\n  </div>\n\n  <!-- SUMMARY -->\n  <div class=\"pane\" id=\"pane-sum\">\n    <div class=\"card\"><div class=\"ch\"><div class=\"ct\">Quote Summary by Business Unit</div><div class=\"cn\" id=\"sumNote\"></div></div>\n      <div class=\"cb\"><div class=\"tw\"><table><thead><tr><th>Business unit</th><th class=\"n\">Lines</th><th class=\"n\">Cost</th><th class=\"n\">Opex</th><th class=\"n\">Margin</th><th class=\"n\">Sell</th><th class=\"n\">GP %</th></tr></thead><tbody id=\"sumRows\"></tbody><tfoot id=\"sumFoot\"></tfoot></table></div></div></div>\n  </div>\n\n  <!-- CLIENT QUOTE -->\n  \n  <div class=\"pane\" id=\"pane-appr\"><div id=\"apprWrap\"></div></div>\n  <div class=\"pane\" id=\"pane-quote\"><div class=\"row\" style=\"max-width:860px;margin:0 auto 10px;justify-content:flex-end\"><button class=\"btn btn-p btn-sm\" id=\"bSubmit\">Submit for approval</button><button class=\"btn btn-p btn-sm\" id=\"bSend\">Send to client</button><label class=\"row note\"><input type=\"checkbox\" id=\"qDetail\" style=\"width:16px;height:16px;accent-color:var(--accent)\"> Show detail / breakdown</label><label class=\"row note\"><input type=\"checkbox\" id=\"qSum\" style=\"width:16px;height:16px;accent-color:var(--accent)\"> Open with a work-section summary</label><button class=\"btn btn-g btn-sm\" id=\"bQXls\">Download quote (Excel)</button><button class=\"btn btn-p btn-sm\" id=\"bQHtml\">Download quote (PDF)</button></div><div class=\"wfbar\" id=\"wfBox\"></div><div id=\"paperWrap\"></div></div>\n\n  <!-- INVOICING -->\n  <div class=\"pane\" id=\"pane-inv\">\n    <div class=\"card\"><div class=\"ch\"><div class=\"ct\">Progress Claims</div><button class=\"btn btn-g btn-sm\" id=\"bAddMs\">+ Milestone</button></div>\n      <div class=\"cb\"><div class=\"tw\"><table><thead><tr><th>Milestone</th><th class=\"n\">% of contract</th><th class=\"n\">Claim excl VAT</th><th class=\"n\">VAT</th><th class=\"n\">Claim incl VAT</th><th></th></tr></thead><tbody id=\"msRows\"></tbody><tfoot id=\"msFoot\"></tfoot></table></div></div></div>\n  </div>\n\n  <!-- SAVED -->\n  <div class=\"pane\" id=\"pane-saved\">\n    <div class=\"card\"><div class=\"ch\"><div class=\"ct\">Saved Quotes</div><input class=\"sel\" id=\"qSearch\" placeholder=\"Search quotes\" style=\"width:220px\" aria-label=\"Search quotes\"></div>\n      <div class=\"cb\"><div class=\"tw\"><table><thead><tr><th>Quote no.</th><th>Status</th><th>Client</th><th>Project</th><th class=\"n\">Sell excl VAT</th><th>Saved</th><th></th></tr></thead><tbody id=\"savedRows\"></tbody></table></div><p class=\"note\" id=\"savedNote\" style=\"margin-top:8px\"></p></div></div>\n  </div>\n</div>\n\n\n<aside class=\"sidebar\" aria-label=\"Pricing\">\n  <div class=\"sb-h\">Pricing Ladder</div>\n  <div class=\"big\"><div class=\"l\">Total incl VAT</div><div class=\"v\" id=\"sTot\">R 0.00</div><div class=\"s\" id=\"sSub\">0 lines</div></div>\n  <div id=\"sWf\"></div>\n  <div class=\"gp\" id=\"sGp\"></div>\n  <div class=\"sb-h\" style=\"margin-top:14px\">Sell by Business Unit</div>\n  <div id=\"sMix\"></div>\n</aside>\n</div>\n\n\n<div class=\"modal\" id=\"modal\" role=\"dialog\" aria-modal=\"true\" aria-label=\"Preview\"><div class=\"bar\" id=\"mBar\"></div><div id=\"mBody\"></div></div>\n<div class=\"toast\" id=\"estToast\" role=\"status\"></div>\n";

/* ── the estimator itself ──────────────────────────────────────────────
   Wrapped in a function so it runs once, after its markup is in the page.
   The body below is the standalone file's own script block. */
function EST_MAIN(){
{
/* ================= CONFIG ================= */
const SAGE={
  MMSS:{
    style:'mmss',
    title:'Quotation',
    legalName:'Mine Minerals Supplies and Services',
    vat:'4310283371', reg:'',
    postal:['PostNet Suite 295','Private Bag X82245','Rustenburg','','0300'],
    physical:['14 Vanadium Street','Zinniaville','Rustenburg','','2999'],
    bank:['FIRST NATIONAL BANK','Branch Code: 202-009','Account No: 62782881760'],
    bankHead:'Mine Minerals Supplies & Services Banking Details:',
    notes:['Assuring you of our best attention at all times.',
           'Please do not hesitate to contact us in this regard.'],
    grand:'Total:', balanceDue:false, unitCol:true},
  BOK:{
    style:'bok',
    title:'QUOTE',
    legalName:'BOKAMOSO ENGINEERING SOLUTIONS PTY LTD',
    vat:'4260292687', reg:'2014/221732/07',
    postal:['PostNet Suite 295','Private BagX82245','Rustenburg','','0300'],
    physical:['Unit 3','14 Vanadium street','Zinniaville','Rustenburg','0299'],
    bank:['FNB Business Account','Account Number : 62846315811',
          'Branch Code : 258055','Branch Name : Waterfall Mall',
          'Swift Code : FIRNZAJJ'],
    bankHead:'',
    notes:['Thank you for your valued inquiry.',
           'We assure you of our best attention at all times.','',
           'Please do not hesitate to Contact us in this regard.'],
    grand:'Grand Total:', balanceDue:true, unitCol:false},
  /* TSC has no Sage template of its own yet, so it prints on the Mine
     Minerals layout with its own name until one is supplied. */
  TSC:{
    style:'mmss',
    title:'Quotation',
    legalName:'TSC Civils & Construction',
    vat:'', reg:'',
    postal:['PostNet Suite 295','Private Bag X82245','Rustenburg','','0300'],
    physical:['14 Vanadium Street','Zinniaville','Rustenburg','','2999'],
    bank:[], bankHead:'TSC Banking Details:',
    notes:['Assuring you of our best attention at all times.',
           'Please do not hesitate to contact us in this regard.'],
    grand:'Total:', balanceDue:false, unitCol:true}
};
const ENT={MMSS:{name:'MMSS GROUP ESTIMATOR',short:'MMSS',pre:'MMSS',paper:'q-mmss',logo:'data:image/png;base64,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',alt:'Mine Minerals Supplies & Services',legal:'Mine Minerals Supplies & Services · 14 Vanadium Street, Rustenburg'},
 BOK:{name:'BOKAMOSO ESTIMATOR',short:'Bokamoso',pre:'BOK',paper:'q-bok',logo:'data:image/png;base64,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qVO9M7D5zpo1KyExEWzuDvDeUJTPPvusffv2BoMhMCiod58+8K2aU+/M2bPJycnghEIpzc3Nbdq06Z133QXJyVVPvKKiouYtWtx7332wASil77zzTnJycmqrVuDHldK0adNmzRKaNOnUuTPY6N/2dEFikyadOncGD4+srKwWLVu2TE1VL0hp2vT2IUOg5JJqJh40eHDHTp0KakK0fvnll4SEhNdee02dO/z+dcuWxMTE999/Hz6BYa9evbp3796mwECj0dihQ4cvvvzSJXe/u/V57bp1gwcPDg8PFzSaoODgPn36fD1/fmVlpXNUwty5c9PS0gxGY4DJ1L179++++w5uh7fw3xdfbNKkye7du10s1PD33n37miQlPffcc+rI4fMXXnghpWnTS7m5M559tlF8fLPmzVOaNk1t1apV69awdPGNGw++/XZwaklt1eru4cOdbz916tSYMWMio6J0en2DuLgHJ0++WFPPSU2A36xZsx07dris2/Tp05OSkg4cOKCi6Nz585OnTGmckAB+IamtWr344otQ5aPaTsSwbHzjxgkJCY0TEhonJCQlJ8fGxr766qswz0cefRQh1Cg+vqCgANYLXCRnzJiBaip3wCePT50KiG+XlgbeqaimZAxccOToUYTQHXfeCT1nZWWBW9eHH33k/JqvXLmilqeBOTzy2GMIoejoaLAaN05ISEhMjGvYsF1a2pUrV9RBerwAoHby1CmEkKDRJCQmqt/C3FevXq0uX6P4eI1WC31SSqHIgSAIagkVGM+y5csRQk8//TTkxqeUfvXVVzDfZs2bg8MYQujxxx+nnqq8VddoW7JEvaX/gAHg94QQeunll9WJT54yBT5s07atWn/tzbfeUp87ZuxYhJB7QZbqXfTrrwih+0eOVDuEz8eOHYsQyszMnDFjRmxMTJOkpPjGjcHzqFF8fJOkpAaxsf3696eUFhQUIIRapqaqfkPHjh2DoNnomJjOXbrA30nJyefPn1cUBUY1ZMgQhFD79u1tNlt13SOHAzwDEULbtm2DxTx//jzUXIyMiurdp0/PXr3Avatd+/Zms1lRFEQISU1NLSsrs1qt4P8Mf0BFMErp1CeeAIo9cdIkmB5A7b///S8h5IcffoDlgFIEMTEx27Ztg1F+/fXXHM9zHJeRkQHXHDt+nBAy4p57VF8YrU7HsGxwcHBGRoY6h7y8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',alt:'Bokamoso Engineering Solutions',legal:'Bokamoso Engineering Solutions (Pty) Ltd – Confidential'},
 TSC:{name:'TSC ESTIMATOR',short:'TSC',pre:'TSC',paper:'q-tsc',logo:'data:image/png;base64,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s88+g4ODhULc3/72twcffHDRokW77rqrUuree++96667Ntlkk912281RuD7++OO33HLLrFmz9t57b2epizSXzL7vP/nkkzfffPPTTz9NRAsWLNh111032mijgiUtjIzv+4888sgNN9wwMjKy+eab77vvvtVqNbUjBTmArAkzxgRBMDo6euuttz722GOjo6N9fX2bb775rrvuGgRBs9l015l6K3ffffe99967evVq3/cXLly4++67T5s2rdFopO3C1to//OEPa9as2X///efNm2eMUUq5RXvzzTc/9dRTu++++4YbbuiMsjNtf/3rXx944IHVq1fXarXNN998t912q9VqbjO75ZZbVq5c6c6QjRXceO677761Wm3VqlUup5TaNURcsGDBtttumzWmjz766K233jp//vy99947zU0h4v3337906dJFixa5x5RuPEop9/SfffZZZp4zZ87222+/ePFi95iGh4dvuummdDN2P3ieR0RhGM6bN2+HHXYAgAceeGDp0qXz5s3bc8890280xvi+/8ILL9x2221PPvlkFEUzZsx4/etfv+WWWzpn1gmdIeI999xz9913v/rVr95pp53cgLhp+fjjj990000bbLDBXnvtla0QjGs9O1mJXvR4JiIiogQbXN318LU3nWcevoMqFcctjRlq5nWYuZ8Q3ew6YaxUKObZh6KorqhiQUjGAaemE27TTTfdZJNN7r333lqtYm2xljU8PHzrrbfusccezKwUdTppT+zOuUtCt+QdXCzlS0+ehUykiJejc9ZaDw8Pf/Ob37z88stXrFjhQjal1Kte9aolS5Ycd9xxnudpre+5556Pf/zjCxcu/NWvfrVgwQJr7RlnnLF8+fLzzjvvbW97WxRFaSPs8PDwKaeccsstt3zxi1/ca6+9AOA3v/nNv/7rv77nPe9xu4vv+0uXLv3IRz6y3XbbXXbZZQMDA2mLbToZPM/75S9/+bWvfW3ZsmXW2jAMAWCjjTY65phjPvGJT6TwuIJ/5HneNddcc+KJJ65du7Zara5Zs+aAAw44++yzXVWwS1bK2dAbb7zxq1/96n333Vev150V6Ovr22GHHU444QRnWRDR9/3ly5efeeaZ11577erVq92j9Dxviy22+MxnPrPffvs5S6q1NsZ84xvfuP/++w855JDvfve76fzRWn/3u9/9/e9/f8EFF2y44YbNZtPzvDVr1px22mlXXnnl8PAwADgxhde97nWf//znd9ttN2b+yle+ct111w0ODopIf38/AIyOjoZh6Igc//znP/f39z/zzDOf+tSnEHFsbCxNK02bNm3PPff893//91mzZjWbzb6+vjvvvPNjH/vY7rvvvsceezgXL4qiSqXy5z//+TOf+czhhx++5557OmPtzO4555xzySWXPPPMM41Gw82ZBQsWvO1tb/vQhz60YMGCp5566n3ve1+z2VRKVatVJ6gzOjqqtV67du3b3/728847DxGvvfbaz33uc2984xvdyd1TDoLg4osvPv/885ctW5YmymbPnn3IIYd89rOfdfufY/+56qqrvvSlL2244YY/+tGPtt9++2azKSKVSuWuu+76wAc+cPDBB++zzz5Zwl/XtkNEqRJUjhEi1mIrXzidA7tuC62DiAhoUqIqswffdebybxw/3zwH5NWpUrFrSZyMHwMAgYWUj1ZyRaoc16SM07Cf0Z9K6Op7Lrk4xZMWRVeqNB3rZMSnY2nR34FYVgSrn9Krn6RZi5uAHkYoCjv7cdmYcYcddrjlllsqFT+7AYoIc6QU3nrrX5ltS8mrLLLI8t4XCwvAKE7ykJ1gZUZEW1hsVtJLEiebM8zeHNMGI6Lr3XJAXRYMEREgKGQAP/3pT//hD3+YM2fOkiVLXvva1zabzaVLl1599dWXXnrpkiVLXDjmFolT7ouiaPHixUceeeT5559/5ZVXvuUtb0njSq31DTfc8Pjjj2+77bZHH32085Wq1eqsWbOmTZuWPrVKpTJ79uzBwcF2kTvnmt15552nnXaa53nve9/7dthhh3q9fu+991588cX/+Mc/HOdWGtll/7Zer5999tmI+P3vf3/HHXf83ve+d9ZZZx100EFHH310GIYp3LVgsp0Pe/3113/84x9vNBrbbbfdwQcfPGvWrOeee+7666+/5pprtt122z333NOdYc2aNR/84AdvvvnmV73qVR//+McXL148PDx8+eWX33bbbR/72Me+9a1vHXjggVEUOS7awcHBhQsX3njjjd/5zndOOOGEMAydpahUKgMDA6lcgtb6W9/61s9//vNtt932yCOP3GCDDZ599tkbbrjhz3/+swMpW2uPOuqonXbaqVqtDg8P//GPfxwdHT300EMXLVrUaDQ8z3Njq7UeGBgQkfe9732zZ89m5pUrV1555ZWXX3657/vf+ta3nNGsVquzZ892tjg7A/v6+ubOnTs4OOisp9sezjzzzO985zt9fX3OAvq+f9ddd/32t7+9+OKL3/Wud82bN2/WrFkf+chHms1mpVJ54oknbr311g033PCggw5SSjUajS222CKdAzNnzuzv70+zIrVa7cc//vEXvvCFSqWy1157vfGNbwyCYOnSpZdffvmPfvSjlStXnnXWWWnsValU5syZIyKnnXbahRdeGASBy5MGQTBnzhwXD+USESLEzMSx04Et3QFMPJJYfYQQ83oGkqHmF2lJMqEwYydK6nIziiQEWsRa/eoDpx996uhPPjngI6FnoYYSIlsUSVQWBJASYYYunODQWdOrkzzV+Ept3c5cgLtmPxYWJBleFb7wdGXOFiAc297umIbke3feeefvfe97qeJgYtBFRPr6ag899NCqVStnzZpZwOH34n4iAiODMAIwWZRErie2Na3kQyrqk92o8hsQAoIFw4AMHiMCBl7meRtjKpXKeeedd+WVVy5YsOCMM8446KCD3K+OO+64P/3pT77vz5w5s9FouNXufJ8Ufv/Wt77117/+9Z133vn3v/996623TlT/+Ne//vXq1auPPPLI+fPnO6+kPQZPqxztNWJnVq655po1a9a84x3v+Ld/+zf3+bve9a4jjjhiYGAgm/jLZnK01kNDQ88///zGG2+83377eZ53wAEHfOc730l9xoLCSrY6vHbt2v/4j/8YGxs76KCDTj/99BkzZrjTHnvssf/zP/9z8MEHO+PrjNFf/vKXzTbb7Kyzztp1113dYe985zu/8IUv/Pa3v/3617++yy67OI+MmRuNxsjIiLOSr33ta/fdd1/n57rqUNq4MTQ0dOutt9ZqtZNOOunAAw90l3fMMccsXbr09a9/vfOjjzjiCPddo6Oj11577djY2OGHH77TTjsV0vfu4GOOOWbDDTd0n+y+++4nn3zy0qVLn3766fnz54+Lb0kP8H3/lltuueSSS2bNmvWhD33owx/+sLNTRx999CGHHLJ8+fItt9zShe2nnnqq+6vf/e53V1111VZbbXXCCSekp3Luuat3pdWwSqXy8MMPf+Mb31BKHX300f/6r//qnumRRx65++67n3766VdfffUVV1zxjne8Y3R01Lnno6Ojs2fPvueee77+9a+fdtppbq/Kwldyi5fAiBJH0SGGOALUWd2HVOBZDAgAUMvVS+xrYlRj2norwCCeIGGZ4kCX6gqSUmzD2t7vj4762pqmrYSrCHyxAGyALYowIiO9yE1gUyQqThKagGEjevZhQCBh6aFjJE1Fb7/99gsWLACIs/VJsEhKqWq1tnr1qkcffQxRTxwJywJsxSPyUHlIFSAf0UP0SAXk9Obcf1s/+MW3St8ekidUBap4JBUMfdOgyKTmw/O80dHRK664AhEPO+ywgw46qNFohGEYhqG1dr/99ttrr73SaoMrX/i+727ZWrvtttvusMMOzzzzjDuDc9buu+++G2+8cebMme94xzucf+QsRRAEhbKvq9t2UsFKQ92VK1emBmLbbbfdeOONXbCZ3ZbSIvLg4ODixYvvvPPOq6666oknnjj99NPnz5+///77O4bDbJdXWqZ3ju0111zzwAMPTJ8+/cQTT5wxY0a9XjfGhGFYq9WOO+64uXPnOuO+du3aP/3pT57nLVmyZNdddx0bGwvDcGxsrFarnXjiiXPnzn300UevvfZaZyijKGo2mwCw1157MfOZZ565atUqNyDZel1a6XaZvvQKlVI777xzttzXaDSstWvWrHGPaWhoyFrrQns3jO4Baa3XrFnTbDaHh4cbjcbrX//6wcHBRqOxdu3aNBpLkQBuBLJCjWnEDQBXXHHFyMjIzjvv/NGPftRdQL1eD8Nw7733fuc73+lG1WEG3LWNjIxYa+v1+ujoaLPZbDQaLiGbVupSq01EV1999cqVKzfbbLNPfepTLpJw5zn00EMPOOAAZr7yyiuzpfmRkZHXvva122677c9+9rPf/va3fX197ZiQllEzYyh1j0iRAlVBXWutC/KRPCTfrSPSAemA3IJSAaqAVEA6IBWQ8kkFiD6iJ1RhqhF5hKrUQuhOycoYt6G8JsvMN318SKlVF31+cGQNVysCQGDQdasjIlskJzQwmcIRtCtWJinYUrHPNhhgKsXUmWYxK+MYi8woPzLNZx8AAAIWQclG/Z1VvK21CxcuXLx48R133F6tVgtQTRf33Xfffbvssiszd7qk8vS2oBEEao4tu1MPP4NegFzBrBJnqsWWbc91MpeY3UnBtVgBoGYPpBlhvekP+Bu9XryKx+xyF0qp5557buXKlYODg/vuu68L4pyn6XwHV6xw2366RNOaNREdfPDBV1555VVXXfXe9753+vTpiHjllVe+8MIL73jHO173utelRbZ2VEoW/lJwiNwPe+21149+9KPbb7/9+OOP33vvvbfddtutttpq4cKF6Wp0BZBsNOCu/4tf/OJ99913+umnV6tVrfW55567xRZbOCOVRQW4608n+YMPPthoNLbccstXvepVYRhWKpX0V87OuhF44oknnnvuuTlz5rgEn0txuCHacMMNN9lkk4ceeujhhx9Oy1Ba67GxseOOO25wcPAnP/nJueee+4UvfMGVqlMIgaurbL311kuXLj3nnHNuu+22ffbZZ5ttttlqq62yiYv0GkTEbXXun67MnaIIfN8XkRkzZgRBEAQBAPz6179+4oknNtxww3nz5rmEiTGm0Wg4w5dtAXA7hzPKRNRoNO6+++5ms7nHHnu4y3Datymvbmri073BGWhnOt1v3XpJD3OX6gb2kUceYeadd955+vTpY2NjDpXhzr/rrrtefPHFTz755MjIiLsLz/OstZtuuulxxx334Q9/+Ktf/eprXvOaxYsXh2GYxVHF4wAYUc1Ikx78mw5XsRdBXVh7iK30I4sttlnnfSgEQKUS4TwEYJKhhol4xuLqwu0noFMfb3EgIGAjM/CG949tsM3y//5i9ZGbah74vg/CjgwPkWI501h4ccqlp1Q3rqza0naVkj2mZXEEOyEeEAEEfQRZ/SQAIAiiRuiJ8ds5Jttss80NN1xfrVazpZsU6XLzzTcff/z7mEWpCdTimJBFfGk8+7MvDf71N5U+MgqdsLpYSdUoBBylYJqFLsizgAAoAkcxKAQ+Q8PAMwt3fPWpF2Ew6Hoj3OHDw8P1er2vr2/atGlpmtKtosK4pQiV9F6MMfvuu++rX/3qBx544LrrrjvyyCPXrl174403zpgx48gjj3TL1Z3ELU5njrNheCmOx1mlPfbY4/Of//w555xz++23X3/99bVabeHChXvsscenP/3pDTbYIKsykOV7Z+Y///nP9Xp91apV1Wr1W9/61m677RZF0QUXXHDdddf953/+50YbbeRsR6GXYc2aNUqpjTfe2F129vxZpNTq1avDMJwzZ87cuXNTYqQ0KTxz5kxErNfr7qq01pVKxVnMU0455W9/+9uFF164/fbbH3LIIc6dTJGhxpjPfvazIyMjN9544+WXX/773/9+7ty5m2+++ZIlSw477DBndtM1735OQULtTwoRzzvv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',alt:'TSC Civils & Construction',legal:'TSC Civils & Construction'}};
const BUS=[
 {id:'fab',name:'Fabrication',g:'A',blurb:'Per-kg build-up from MM Assumptions V3: material → cutting loss → consumables → process → draughting → labour %. Delivery and install added by scope. Category rates live under Rate Library › Fabrication Categories.'},
 {id:'con',name:'Construction',g:'A',blurb:'Steel erection crews, plant hire, travel and mine inductions.'},
 {id:'civ',name:'Civils',g:'A',blurb:'TSC civils rate library (174 benchmark items with low / high range): preliminaries, earthworks, drainage, sewer, water, roads and paving, concrete, reinforcement, formwork, brickwork, plaster, external works, plant and labour. Price single items, trenches and earthworks, or concrete elements here. When a tender / RFQ is imported, civil lines are recognised and matched to this library automatically. Rates live under Rate Library › Civils.'},
 {id:'wear',name:'Wear Protection',g:'A',blurb:'Rubber lining at MMSS rates (SC, CC, CR, 3–12 mm, adhesive choice), tile lining with wearing compound, plus ceramic, PU and Hardox liners.'},
 {id:'cp',name:'Corrosion Protection',g:'A',blurb:'QD and epoxy paint systems per m², with blast and application hours.'},
 {id:'pipe',name:'Piping',g:'A',blurb:'Spool estimator: size and schedule, then spool, bend, lobster bend, lateral, sweep tee, tee, cross, reducer or cap; flanges (fixed, loose, weld-neck, blind) and lining. Gives black steel mass (galv basis), paint and lining m², welds, the rubber roll order and a priced build-up per spool that feeds the BOQ or a Tender / RFQ line.'},
 {id:'pul',name:'Conveyor Pulleys',g:'A',blurb:'Re-lag pulleys; lagging area worked out from diameter and face width.'},
 {id:'pump',name:'Pumps',g:'B',blurb:'Slurry Pump Strip & Quote: AH, SP or bearing assembly — repair or new supply, wet end, seal and bearing type. Tap parts on the exploded view to set their condition; parts, reconditioning, labour, consumables and the strip, procurement and final inspection documents follow. Submersible new supply included.'},
 {id:'mot',name:'Motors',g:'B',blurb:'Motor Strip & Quote: rewind, repair & service or new supply. Tap parts on the exploded view to record findings; they tick the work items (rewind, bearings, shaft, balance, fan, terminal box), price replaced parts per frame size and fill the strip report and test sheet.'},
 {id:'sup',name:'Mining Supplies',g:'B',blurb:'Buy-out and supply items at supplier price, plus opex and margin. Item rates live under Rate Library › Supply Items; importing a client RFQ adds every tender item there.'},
 {id:'tmm',name:'TMM',g:'B',blurb:'TMM Strip & Quote: condition report by section (D / M / Replace → parts), Section 25 consumables, Section 28 outsourced work, labour. Components and default prices come from Rate Library › TMM Components.'},
 {id:'ppe',name:'PPE',g:'B',blurb:'Personal protective equipment at supplier price, plus opex and margin. Item prices live under Rate Library › PPE.'},
 {id:'stock',name:'Stock',g:'B',blurb:'Items issued from MMSS stock at stock price, plus opex and margin. Item prices live under Rate Library › Stock.'},
 {id:'consum',name:'Consumables',g:'B',blurb:'Workshop and site consumables (discs, rods, gas, paint sundries) at supplier price. Item prices live under Rate Library › Consumables.'},
 {id:'plates',name:'Steel Plates',g:'B',blurb:'Plate supply priced per kg from length × width × thickness, with optional laser / profile cutting. Grade prices live under Rate Library › Steel Plates.'}];
const BU=Object.fromEntries(BUS.map(b=>[b.id,b]));
/* Rate sections. Row: [code, description, unit, rate, placeholder?, group, extras] */
const SECS=[
 {id:'fab',n:'Fabrication',bu:'fab',rows:[['fab_hr','Fabrication labour rate (loaded)','R/hr',114],['consum_t','Consumables per kg','R/kg',0.70],['draft_t','Draughting per kg','R/kg',1.00],['inst_t','Install per kg','R/kg',7.45],['del_t','Delivery per kg','R/kg',0.55]]},
 {id:'fabcat',n:'Fabrication Categories',bu:'fab',ex:[['loss','Cutting loss %'],['proc','Process R/kg'],['lab','Labour %']],vl:'Material R/kg',rows:[['ss_l','Structural steel — light (0–15 kg/m)','R/kg',15.00,0,'Band saw',{loss:10,proc:1.00,lab:50}],['ss_m','Structural steel — medium (16–42 kg/m)','R/kg',19.00,0,'Band saw',{loss:10,proc:0.45,lab:40}],['ss_h','Structural steel — heavy (>42 kg/m)','R/kg',22.00,0,'Band saw',{loss:10,proc:1.00,lab:30}],['pw_pre','Platework — pre-laser','R/kg',16.20,0,'Rolling',{loss:20,proc:1.75,lab:40}],['pw_post','Platework — post-laser','R/kg',16.20,0,'Rolling',{loss:20,proc:1.75,lab:40}],['hr','Handrail','R/kg',14.80,0,'Band saw',{loss:20,proc:1.50,lab:50}],['kf','Kickflats','R/kg',15.00,0,'Band saw',{loss:10,proc:1.00,lab:20}],['vrn','VRN400 liners 16 mm (laser cut)','R/kg',38.25,0,'Laser cutting',{loss:5,proc:8.70,lab:25}]]},
 {id:'con',n:'Construction',bu:'con',rows:[['fitter_hr','Fitter / boilermaker','R/hr',320,1],['rigger_hr','Rigger','R/hr',260,1],['assist_hr','Assistant','R/hr',140,1],['super_day','Site supervisor','R/day',3800,1],['safety_day','Safety officer','R/day',2600,1],['crane_day','Mobile crane 25 t incl operator','R/day',14500,1],['cherry_day','Cherry picker','R/day',3900,1],['km','Travel (LDV)','R/km',8.5,1],['medical','Medicals & inductions per person','R/ea',2400,1],['veh_8t','Transport — 8-ton truck','R/km',22],['veh_28t','Transport — 28-ton truck','R/km',130]]},
 {id:'civ',n:'Civils',bu:'civ',grp:1,vl:'Benchmark rate',ex:[['lo','Low R'],['hi','High R']],gh:'Group = civils category. Rate = benchmark from the TSC civils library (low / high shown for range). Confirm local supplier prices before quoting.',rows:[["PRE-001", "Small project site establishment", "item", 15000, 1, "Preliminaries", {"lo": 7500, "hi": 30000, "sub": "Mobilisation", "note": "Fence, signage, initial setup and basic welfare; scale to project duration."}], ["PRE-002", "Medium project site establishment", "item", 50000, 1, "Preliminaries", {"lo": 25000, "hi": 95000, "sub": "Mobilisation", "note": "Verify welfare, temporary services, access and security."}], ["PRE-003", "Site demobilisation and final clean", "item", 12000, 1, "Preliminaries", {"lo": 5000, "hi": 30000, "sub": "Demobilisation", "note": "Exclude specialist hazardous disposal."}], ["PRE-004", "Working foreman / supervisor", "day", 1450, 1, "Preliminaries", {"lo": 900, "hi": 2250, "sub": "Supervision", "note": "Supervisor employment day planning allowance; verify actual salary, benefits and hours; do not duplicate with overhead."}], ["PRE-005", "Site agent / contracts manager allocation", "day", 2600, 1, "Preliminaries", {"lo": 1550, "hi": 4300, "sub": "Management", "note": "Site management DIRECT allocation only when dedicated and separately charged; verify payroll allocation."}], ["PRE-006", "Basic construction safety file and induction", "item", 12000, 1, "Preliminaries", {"lo": 6000, "hi": 25000, "sub": "Health and safety", "note": "Scope depends on client, Construction Regulations and duration."}], ["PRE-007", "Safety officer", "day", 3500, 1, "Preliminaries", {"lo": 2200, "hi": 5200, "sub": "Health and safety", "note": "Verify competency and required attendance."}], ["PRE-008", "Portable toilet hire and service", "month", 1800, 1, "Preliminaries", {"lo": 1200, "hi": 2800, "sub": "Welfare", "note": "Delivery and collection may be extra."}], ["PRE-009", "Temporary fencing / hoarding", "m", 160, 1, "Preliminaries", {"lo": 90, "hi": 280, "sub": "Temporary works", "note": "Material and installation; confirm height and security standard."}], ["PRE-010", "Basic scaffold supply, erect and dismantle", "m2", 230, 1, "Preliminaries", {"lo": 150, "hi": 380, "sub": "Temporary works", "note": "Duration, height, access and engineer requirements affect rate."}], ["PRE-011", "Temporary water and electricity setup", "item", 7500, 1, "Preliminaries", {"lo": 3500, "hi": 18000, "sub": "Temporary services", "note": "Usage charges excluded unless separately allowed."}], ["PRE-012", "Night watch / site security", "day", 1300, 1, "Preliminaries", {"lo": 850, "hi": 2200, "sub": "Security", "note": "Verify shift length and statutory conditions."}], ["PRE-013", "Basic setting out and levels", "item", 7500, 1, "Preliminaries", {"lo": 3500, "hi": 15000, "sub": "Survey", "note": "Engineer / land surveyor requirements may increase cost."}], ["PRE-014", "As-built drawings and handover file", "item", 12000, 1, "Preliminaries", {"lo": 5000, "hi": 30000, "sub": "Documentation", "note": "Depends on services and contract requirements."}], ["PRE-015", "Contract works / public liability allowance", "%", 0.015, 1, "Preliminaries", {"lo": 0.008, "hi": 0.03, "sub": "Insurance", "note": "Enter quantity as insured contract value; confirm broker premium."}], ["PRO-001", "Architect / draughting allowance", "%", 0.07, 1, "Professional and statutory", {"lo": 0.04, "hi": 0.1, "sub": "Design", "note": "Apply to construction value only when included in contractor scope."}], ["PRO-002", "Structural engineer allowance", "%", 0.018, 1, "Professional and statutory", {"lo": 0.012, "hi": 0.03, "sub": "Engineering", "note": "Rational design, inspections and certificates vary."}], ["PRO-003", "Quantity surveyor allowance", "%", 0.025, 1, "Professional and statutory", {"lo": 0.015, "hi": 0.04, "sub": "Quantity surveying", "note": "Full service differs from measured BOQ only."}], ["PRO-004", "Geotechnical investigation", "item", 25000, 1, "Professional and statutory", {"lo": 12000, "hi": 60000, "sub": "Geotechnical", "note": "Critical on dolomite, expansive clay or uncontrolled fill."}], ["PRO-005", "Council plan and connection allowance", "item", 30000, 1, "Professional and statutory", {"lo": 10000, "hi": 90000, "sub": "Municipal", "note": "Municipal tariff and project dependent; do not fix without confirmation."}], ["PRO-006", "NHBRC enrolment allowance", "item", 18000, 1, "Professional and statutory", {"lo": 5000, "hi": 35000, "sub": "Home building", "note": "Sliding scale and project-specific; verify current fee."}], ["DEM-001", "Clear light vegetation and rubbish", "m2", 25, 1, "Demolition and clearance", {"lo": 12, "hi": 45, "sub": "Clearing", "note": "Excludes trees, contaminated waste and haulage."}], ["DEM-002", "Strip topsoil by machine", "m3", 85, 1, "Demolition and clearance", {"lo": 55, "hi": 130, "sub": "Topsoil", "note": "Stockpile on site; carting separate."}], ["DEM-003", "Demolish brick wall by hand", "m2", 280, 1, "Demolition and clearance", {"lo": 180, "hi": 450, "sub": "Demolition", "note": "Includes basic loading, excludes haul and disposal."}], ["DEM-004", "Break and remove unreinforced concrete", "m3", 950, 1, "Demolition and clearance", {"lo": 650, "hi": 1500, "sub": "Demolition", "note": "Plant access and thickness affect rate."}], ["DEM-005", "Break and remove reinforced concrete", "m3", 1900, 1, "Demolition and clearance", {"lo": 1200, "hi": 3200, "sub": "Demolition", "note": "Rebar density and saw cutting affect rate."}], ["DEM-006", "Concrete saw cut up to 150mm", "m", 150, 1, "Demolition and clearance", {"lo": 90, "hi": 260, "sub": "Saw cutting", "note": "Mobilisation often minimum charged."}], ["DEM-007", "Remove small tree including stump", "each", 2500, 1, "Demolition and clearance", {"lo": 1200, "hi": 5000, "sub": "Trees", "note": "Access and disposal excluded."}], ["DEM-008", "Mixed builder rubble skip 6m3", "load", 3200, 1, "Demolition and clearance", {"lo": 2200, "hi": 4800, "sub": "Disposal", "note": "Confirm prohibited waste and haul zone."}], ["EAR-001", "Bulk excavation soft material by machine", "m3", 85, 1, "Earthworks", {"lo": 55, "hi": 135, "sub": "Excavation", "note": "Machine excavation to on-site stockpile; indicative crew/productivity cost, no offsite haul, disposal or rock; measure in-situ m3."}], ["EAR-002", "Trench excavation soft material by machine", "m3", 165, 1, "Earthworks", {"lo": 110, "hi": 260, "sub": "Excavation", "note": "Mechanical trench excavation in soft soil, in-situ m3; trench depth/width, services, support and haul separate. Productivity estimate, not tender verified."}], ["EAR-003", "Excavation by hand in soil", "m3", 145, 1, "Earthworks", {"lo": 120, "hi": 260, "sub": "Excavation", "note": "Public civil specification manual earthworks 3.0-4.5m3/person-day; at R400/day => R89-133/m3 basic labour in open excavation. Higher rate for restricted or trench conditions."}], ["EAR-004", "Hard material / soft rock excavation", "m3", 1200, 1, "Earthworks", {"lo": 750, "hi": 2000, "sub": "Excavation", "note": "Provisional only; classify and price after geotechnical information."}], ["EAR-005", "Hard rock excavation / breaking", "m3", 2300, 1, "Earthworks", {"lo": 1400, "hi": 4000, "sub": "Excavation", "note": "Blasting permits, vibration and disposal excluded unless stated."}], ["EAR-006", "Load and cart spoil within 10km", "m3", 380, 1, "Earthworks", {"lo": 250, "hi": 620, "sub": "Loading and haul", "note": "Includes tipper cycle but excludes municipal dump fee."}], ["EAR-007", "Additional haul distance", "m3-km", 14, 1, "Earthworks", {"lo": 8, "hi": 24, "sub": "Loading and haul", "note": "Use quantity equal to m3 multiplied by extra km."}], ["EAR-008", "Spoil disposal / tipping fee", "m3", 200, 1, "Earthworks", {"lo": 100, "hi": 380, "sub": "Disposal", "note": "Verify legal facility and waste type."}], ["EAR-009", "Backfill with excavated material and compact", "m3", 110, 1, "Earthworks", {"lo": 65, "hi": 180, "sub": "Backfill", "note": "Backfill and compact SELECTED ON-SITE material, compacted m3; imported fill/testing separately measured."}], ["EAR-010", "G5 selected fill supplied to site", "m3", 620, 1, "Earthworks", {"lo": 430, "hi": 900, "sub": "Imported fill", "note": "G5 supplied to site, loose m3 allowance; verify quarry, tonnage, density and freight (NOT compacted m3)."}], ["EAR-011", "G7 selected fill supplied to site", "m3", 500, 1, "Earthworks", {"lo": 340, "hi": 800, "sub": "Imported fill", "note": "G7 delivered loose m3 allowance; Jan 2026 KZN quarry ex-works G7 R150/t (~R232.50/loose m3 at 1.55t/m3) before transport."}], ["EAR-012", "Building sand supplied to site", "m3", 850, 1, "Earthworks", {"lo": 650, "hi": 1150, "sub": "Imported fill", "note": "Small loads may be materially higher."}], ["EAR-013", "Crusher run / G1 supplied to site", "m3", 980, 1, "Earthworks", {"lo": 750, "hi": 1350, "sub": "Imported fill", "note": "Grading and delivery distance vary."}], ["EAR-014", "Compact formation with pedestrian plant", "m2-layer", 25, 1, "Earthworks", {"lo": 14, "hi": 42, "sub": "Compaction", "note": "Pedestrian compaction per m2 per lift, equipment+crew productivity planning assumption; do not combine with roller-compaction of same lift."}], ["EAR-015", "Compact fill with roller", "m3", 62, 1, "Earthworks", {"lo": 35, "hi": 105, "sub": "Compaction", "note": "Roller compaction excluding supply; m3 compacted. Avoid adding pedestrian compaction for same layer."}], ["EAR-016", "In-situ density test", "test", 1800, 1, "Earthworks", {"lo": 1200, "hi": 2800, "sub": "Testing", "note": "Lab call-out and quantity affect price."}], ["EAR-017", "Small pump dewatering allowance", "day", 3200, 1, "Earthworks", {"lo": 1800, "hi": 6000, "sub": "Dewatering", "note": "Discharge management and standby labour separate."}], ["EAR-018", "Temporary trench shoring", "m2", 1000, 1, "Earthworks", {"lo": 600, "hi": 1800, "sub": "Shoring", "note": "Engineer-designed systems may be substantially higher."}], ["EAR-019", "Termite treatment below slabs", "m2", 45, 1, "Earthworks", {"lo": 28, "hi": 70, "sub": "Treatment", "note": "Use approved applicator and certificate."}], ["EAR-020", "Nonwoven geotextile supply and lay", "m2", 75, 1, "Earthworks", {"lo": 45, "hi": 120, "sub": "Geotextile", "note": "Grade and overlap affect rate."}], ["CIV-001", "110mm uPVC stormwater pipe in trench", "m", 480, 1, "Civil drainage", {"lo": 300, "hi": 750, "sub": "Stormwater", "note": "Assumed pipe supply + lay + normal bedding/backfill only. Excludes excavation, rock, trench support, disposal, tests and reinstatement; confirm supplier scope."}], ["CIV-002", "160mm uPVC stormwater pipe in trench", "m", 700, 1, "Civil drainage", {"lo": 480, "hi": 1050, "sub": "Stormwater", "note": "PIPE SUPPLY + LAY + standard bedding + basic selected backfill only. EXCLUDES excavation, rock, shoring, disposal, testing and reinstatement; verify composite inclusion list."}], ["CIV-003", "315mm HDPE / concrete stormwater pipe", "m", 2100, 1, "Civil drainage", {"lo": 1400, "hi": 3300, "sub": "Stormwater", "note": "Pipe class, joints and depth vary."}], ["CIV-004", "450mm concrete stormwater pipe", "m", 3400, 1, "Civil drainage", {"lo": 2200, "hi": 5200, "sub": "Stormwater", "note": "Crane and bedding assumptions must be checked."}], ["CIV-005", "Small catchpit / yard inlet", "each", 6000, 1, "Civil drainage", {"lo": 3500, "hi": 10000, "sub": "Structures", "note": "Grating specification varies."}], ["CIV-006", "Brick manhole up to 1.2m deep", "each", 13500, 1, "Civil drainage", {"lo": 8500, "hi": 22000, "sub": "Structures", "note": "Covers, benching and depth affect cost."}], ["CIV-007", "Precast manhole 1.2m diameter", "each", 25000, 1, "Civil drainage", {"lo": 15000, "hi": 40000, "sub": "Structures", "note": "Excavation and crane access check required."}], ["CIV-008", "Concrete channel / spoon drain", "m", 550, 1, "Civil drainage", {"lo": 350, "hi": 850, "sub": "Channels", "note": "Section size and reinforcement vary."}], ["CIV-009", "110mm perforated subsoil drain with stone", "m", 620, 1, "Civil drainage", {"lo": 400, "hi": 950, "sub": "Subsoil", "note": "Geotextile and stone included."}], ["CIV-010", "CCTV survey of drainage line", "m", 90, 1, "Civil drainage", {"lo": 55, "hi": 150, "sub": "Testing", "note": "Minimum call-out likely."}], ["SEW-001", "110mm uPVC sewer pipe in trench", "m", 620, 1, "Sewer", {"lo": 420, "hi": 900, "sub": "Pipework", "note": "PIPE SUPPLY + LAY + standard bedding + basic selected backfill (provisional scope only). EXCLUDES trench excavation, deep/rock, shoring, dewatering, disposal, testing and reinstatement; confirm supplier rate build-up."}], ["SEW-002", "160mm uPVC sewer pipe in trench", "m", 900, 1, "Sewer", {"lo": 620, "hi": 1350, "sub": "Pipework", "note": "PIPE SUPPLY + LAY + standard bedding + basic selected backfill (provisional scope only). EXCLUDES trench excavation, deep/rock, shoring, dewatering, disposal, testing and reinstatement; confirm supplier rate build-up."}], ["SEW-003", "Sewer inspection eye", "each", 3000, 1, "Sewer", {"lo": 1800, "hi": 4800, "sub": "Structures", "note": "Fittings and concrete surround included."}], ["SEW-004", "Domestic sewer manhole up to 1.2m", "each", 14500, 1, "Sewer", {"lo": 9000, "hi": 24000, "sub": "Structures", "note": "Municipal standard and depth vary."}], ["SEW-005", "Drain pressure / water test", "item", 3500, 1, "Sewer", {"lo": 1800, "hi": 6500, "sub": "Testing", "note": "Allow per inspection stage."}], ["WAT-001", "20mm HDPE / PEX water pipe in trench", "m", 160, 1, "Water reticulation", {"lo": 95, "hi": 260, "sub": "Pipework", "note": "Fittings, trench and connection details vary."}], ["WAT-002", "25mm HDPE water pipe in trench", "m", 210, 1, "Water reticulation", {"lo": 130, "hi": 330, "sub": "Pipework", "note": "Domestic external reticulation."}], ["WAT-003", "50mm HDPE water pipe in trench", "m", 480, 1, "Water reticulation", {"lo": 300, "hi": 760, "sub": "Pipework", "note": "Pressure class and fittings vary."}], ["WAT-004", "Domestic stop valve and box", "each", 2000, 1, "Water reticulation", {"lo": 1200, "hi": 3200, "sub": "Valves", "note": "Meter and municipal fees excluded."}], ["WAT-005", "2500L water tank supplied and connected", "each", 14000, 1, "Water reticulation", {"lo": 9000, "hi": 22000, "sub": "Storage", "note": "Pump and engineered base excluded unless stated."}], ["WAT-006", "5000L water tank supplied and connected", "each", 23000, 1, "Water reticulation", {"lo": 15000, "hi": 36000, "sub": "Storage", "note": "Access and pump selection affect cost."}], ["ROA-001", "150mm G5 subbase compacted", "m2", 165, 1, "Roads and paving", {"lo": 115, "hi": 240, "sub": "Layerworks", "note": "150mm COMPACTED G5 including material + spreading/compaction on prepared formation; derive from local delivered per tonne and in-situ density before issue."}], ["ROA-002", "50mm concrete paving installed", "m2", 420, 1, "Roads and paving", {"lo": 300, "hi": 590, "sub": "Paving", "note": "50mm paving material+lay, prepared base, bedding/cutting; 2026 supply-only R220-R340/m2 plus lay labour R80-R150/m2."}], ["ROA-003", "60mm interlocking paving installed", "m2", 465, 1, "Roads and paving", {"lo": 345, "hi": 650, "sub": "Paving", "note": "60mm pavers installed on prepared subbase; supplier + lay labour market guide, exclude subbase and excavation."}], ["ROA-004", "80mm heavy-duty paving installed", "m2", 560, 1, "Roads and paving", {"lo": 410, "hi": 780, "sub": "Paving", "note": "80mm industrial paving installed on prepared subbase; heavy traffic specification must be confirmed."}], ["ROA-005", "Precast barrier kerb installed", "m", 450, 1, "Roads and paving", {"lo": 300, "hi": 650, "sub": "Kerbs", "note": "Includes bed and haunch, excludes excavation."}], ["ROA-006", "Precast mountable kerb installed", "m", 500, 1, "Roads and paving", {"lo": 340, "hi": 720, "sub": "Kerbs", "note": "Radius work costs more."}], ["ROA-007", "30mm premix asphalt surfacing", "m2", 450, 1, "Roads and paving", {"lo": 300, "hi": 650, "sub": "Asphalt", "note": "Minimum tonnage and mobilisation critical."}], ["ROA-008", "50mm premix asphalt surfacing", "m2", 620, 1, "Roads and paving", {"lo": 420, "hi": 900, "sub": "Asphalt", "note": "Base preparation excluded."}], ["ROA-009", "Road line marking 100mm wide", "m", 45, 1, "Roads and paving", {"lo": 25, "hi": 80, "sub": "Marking", "note": "Minimum call-out applies."}], ["ROA-010", "DCP / layerworks test", "test", 2500, 1, "Roads and paving", {"lo": 1600, "hi": 4000, "sub": "Testing", "note": "Laboratory and report requirements vary."}], ["CON-001", "10MPa blinding concrete delivered", "m3", 1700, 1, "Concrete", {"lo": 1500, "hi": 1950, "sub": "Ready-mix", "note": "2026 concrete price-guide allowance; request batching-plant delivered quote for grade, haul and load size."}], ["CON-002", "15MPa concrete delivered", "m3", 1750, 1, "Concrete", {"lo": 1650, "hi": 1850, "sub": "Ready-mix", "note": "2026 ready-mix market guide, ex VAT range; verify mix, delivery radius and minimum load."}], ["CON-003", "20MPa concrete delivered", "m3", 1900, 1, "Concrete", {"lo": 1750, "hi": 2050, "sub": "Ready-mix", "note": "2026 ready-mix market guide, ex VAT range; verify batching-plant quote."}], ["CON-004", "25MPa concrete delivered", "m3", 2050, 1, "Concrete", {"lo": 1900, "hi": 2200, "sub": "Ready-mix", "note": "2026 25MPa ready-mix price guide R1,900-R2,200/m3 ex VAT; delivery minimums extra."}], ["CON-005", "30MPa concrete delivered", "m3", 2300, 1, "Concrete", {"lo": 2100, "hi": 2500, "sub": "Ready-mix", "note": "2026 30MPa ready-mix market guide R2,100-R2,500/m3 ex VAT."}], ["CON-006", "35MPa concrete delivered", "m3", 2550, 1, "Concrete", {"lo": 2350, "hi": 2800, "sub": "Ready-mix", "note": "2026 35MPa ready-mix market guide R2,350-R2,800/m3 ex VAT."}], ["CON-007", "Small load surcharge", "load", 2800, 1, "Concrete", {"lo": 1500, "hi": 5000, "sub": "Ready-mix", "note": "Usually applies below supplier minimum load."}], ["CON-008", "Line pump mobilisation and one shift", "day", 7500, 1, "Concrete", {"lo": 5000, "hi": 11000, "sub": "Pump", "note": "Hose length, access and overtime vary."}], ["CON-009", "Boom pump mobilisation and one shift", "day", 18000, 1, "Concrete", {"lo": 12000, "hi": 28000, "sub": "Pump", "note": "Reach and boom size must be confirmed."}], ["CON-010", "Place and vibrate concrete", "m3", 220, 1, "Concrete", {"lo": 140, "hi": 380, "sub": "Placing", "note": "Labour-only placing/vibrating: illustrative 4 workers x R400 /8m3/day = R200/m3, plus minor tools; excludes pump, formwork and finishing."}], ["CON-011", "Wood-float / steel-trowel slab finish", "m2", 45, 1, "Concrete", {"lo": 30, "hi": 75, "sub": "Finishing", "note": "Labour-only hand floating/trowelling on accessible ground slab, separate from placing; productivity assumption."}], ["CON-012", "Power-float finish", "m2", 125, 1, "Concrete", {"lo": 85, "hi": 185, "sub": "Finishing", "note": "Minimum mobilisation may apply."}], ["CON-013", "Broom finish", "m2", 38, 1, "Concrete", {"lo": 25, "hi": 65, "sub": "Finishing", "note": "Labour-only broom finish to accessible slab, separate from placing; productivity assumption."}], ["CON-014", "Curing compound and application", "m2", 30, 1, "Concrete", {"lo": 18, "hi": 48, "sub": "Curing", "note": "Specification dependent."}], ["CON-015", "Saw-cut contraction joint", "m", 60, 1, "Concrete", {"lo": 35, "hi": 95, "sub": "Joints", "note": "Depth and timing affect rate."}], ["CON-016", "Joint sealant to saw cut", "m", 90, 1, "Concrete", {"lo": 55, "hi": 150, "sub": "Joints", "note": "Primer and joint geometry vary."}], ["CON-017", "Concrete cube set and laboratory test", "set", 2300, 1, "Concrete", {"lo": 1600, "hi": 3600, "sub": "Testing", "note": "Collection and reporting terms vary."}], ["CON-018", "Standard precast lintel 110mm", "m", 180, 1, "Concrete", {"lo": 110, "hi": 280, "sub": "Precast", "note": "Length and manufacturer vary."}], ["CON-019", "Standard precast lintel 220mm", "m", 280, 1, "Concrete", {"lo": 180, "hi": 430, "sub": "Precast", "note": "Check structural schedule."}], ["CON-020", "Non-shrink grout supplied and placed", "litre", 85, 1, "Concrete", {"lo": 55, "hi": 130, "sub": "Grout", "note": "Small quantities cost more."}], ["REB-001", "Reinforcing bar straight length", "kg", 19.75, 1, "Reinforcement", {"lo": 18.5, "hi": 24, "sub": "Supply", "note": "May 2026 Y12 material price tracker ~R19,750/tonne (VAT basis not independently confirmed): verify VAT and local delivered cost."}], ["REB-002", "Rebar cut and bent to schedule", "kg", 26, 1, "Reinforcement", {"lo": 22, "hi": 31, "sub": "Cut and bend", "note": "Bending schedules and delivery included subject to quote."}], ["REB-003", "Fix reinforcement including tie wire", "kg", 4.5, 1, "Reinforcement", {"lo": 3.2, "hi": 8, "sub": "Fixing", "note": "Labour-only fixing rate based on illustrative crew productivity; tie wire included, chairs and congestion to be separately assessed."}], ["REB-004", "REF193 mesh supply", "m2", 40, 1, "Reinforcement", {"lo": 32, "hi": 48, "sub": "Mesh", "note": "R193 standard 5.6mm 6x2.4m: R647.96 incl VAT -> R39.13/m2 ex VAT, without laps/freight. Do not substitute economy mesh."}], ["REB-005", "REF245 mesh supply", "m2", 68, 1, "Reinforcement", {"lo": 55, "hi": 85, "sub": "Mesh", "note": "Confirm sheet size and delivery."}], ["REB-006", "Place and tie welded mesh", "m2", 30, 1, "Reinforcement", {"lo": 18, "hi": 50, "sub": "Mesh", "note": "Labour-only placing and tying mesh (m2), material separately priced; 3 workers x R400 /40m2 = R30/m2."}], ["REB-007", "Tie wire", "kg", 38, 1, "Reinforcement", {"lo": 28, "hi": 50, "sub": "Accessories", "note": "Often included in fixing rate."}], ["REB-008", "Concrete spacer / cover block", "each", 4, 1, "Reinforcement", {"lo": 2.5, "hi": 7, "sub": "Accessories", "note": "Type and cover vary."}], ["REB-009", "Plastic bar chair", "each", 5, 1, "Reinforcement", {"lo": 3, "hi": 9, "sub": "Accessories", "note": "Height and loading vary."}], ["REB-010", "Smooth dowel bar with sleeve", "each", 110, 1, "Reinforcement", {"lo": 65, "hi": 180, "sub": "Dowels", "note": "Diameter and length vary."}], ["FOR-001", "Formwork to sides of strip footings", "m2", 350, 1, "Formwork", {"lo": 220, "hi": 600, "sub": "Foundations", "note": "Complete supply, erect and strike ground-level footing side formwork, m2 contact area. Not comparable with labour-only free-issued panels."}], ["FOR-002", "Edge formwork to ground slab", "m2", 300, 1, "Formwork", {"lo": 180, "hi": 520, "sub": "Slabs", "note": "Complete supply, erect and strike simple ground-slab edge formwork, per m2 actual CONTACT AREA, not slab floor area."}], ["FOR-003", "Formwork to concrete walls", "m2", 680, 1, "Formwork", {"lo": 450, "hi": 1100, "sub": "Walls", "note": "Full supply/erect/strike WALL shutters incl bracing and reuse; both faces measured separately. Free-issued panels need a different code."}], ["FOR-004", "Formwork to rectangular columns", "m2", 900, 1, "Formwork", {"lo": 600, "hi": 1400, "sub": "Columns", "note": "Complete supply/erect/strike columns, contact area; height and reuse affect cost."}], ["FOR-005", "Formwork to sides and soffits of beams", "m2", 1000, 1, "Formwork", {"lo": 650, "hi": 1500, "sub": "Beams", "note": "Complete beam sides+soffit including propping, contact area."}], ["FOR-006", "Formwork and propping to suspended slab", "m2", 1150, 1, "Formwork", {"lo": 700, "hi": 1850, "sub": "Suspended slabs", "note": "Complete propped suspended slab formwork, m2 underside contact area; design and backpropping quote required."}], ["FOR-007", "Formwork to concrete stairs", "m2", 1500, 1, "Formwork", {"lo": 950, "hi": 2500, "sub": "Stairs", "note": "Complex stairs formwork complete, developed contact area; temporary-works design confirm."}], ["FOR-008", "Small box-out / rebate", "each", 450, 1, "Formwork", {"lo": 250, "hi": 800, "sub": "Box-outs", "note": "Size and complexity vary."}], ["FOR-009", "Shutterply 18mm", "sheet", 460, 1, "Formwork", {"lo": 400, "hi": 580, "sub": "Materials", "note": "18mm pine film-faced shutterply 2440x1220 R524.95 incl VAT -> R456.48 ex VAT, listed store Musina; freight extra."}], ["FOR-010", "Structural pine 38x114", "m", 48, 1, "Formwork", {"lo": 42, "hi": 60, "sub": "Materials", "note": "May 2026 market anchor R48/m."}], ["FOR-011", "Form release agent", "litre", 80, 1, "Formwork", {"lo": 55, "hi": 120, "sub": "Materials", "note": "Coverage dependent."}], ["FOR-012", "Strike formwork and clean", "m2", 70, 1, "Formwork", {"lo": 45, "hi": 105, "sub": "Stripping", "note": "Labour-only stripping CLEANING (not included in composite erect/strip rate); typical crew 3 x R400/day at 18-25m2/day."}], ["EXT-001", "2.1m plastered brick boundary wall", "m", 3000, 1, "External works", {"lo": 2200, "hi": 4200, "sub": "Boundary walls", "note": "Foundations, piers and coping included at standard basis."}], ["EXT-002", "1.8m welded mesh security fence", "m", 1400, 1, "External works", {"lo": 900, "hi": 2200, "sub": "Fencing", "note": "Posts, coating and terrain vary."}], ["EXT-003", "Sliding vehicle gate manual", "each", 25000, 1, "External works", {"lo": 15000, "hi": 40000, "sub": "Gates", "note": "Steelwork size and finish vary."}], ["EXT-004", "Sliding gate motor installation", "each", 14000, 1, "External works", {"lo": 9000, "hi": 22000, "sub": "Gates", "note": "Electrical supply and safety beams vary."}], ["EXT-005", "Electric fence installed", "m", 420, 1, "External works", {"lo": 250, "hi": 650, "sub": "Security", "note": "Energizer, zoning and certificate vary."}], ["EXT-006", "Topsoil spread 100mm", "m2", 110, 1, "External works", {"lo": 70, "hi": 170, "sub": "Landscaping", "note": "Access and soil source vary."}], ["EXT-007", "Instant lawn supplied and laid", "m2", 150, 1, "External works", {"lo": 90, "hi": 230, "sub": "Landscaping", "note": "Irrigation and soil preparation separate."}], ["EXT-008", "Basic irrigation system", "m2", 140, 1, "External works", {"lo": 80, "hi": 230, "sub": "Landscaping", "note": "Zones, controller and water pressure vary."}], ["EXT-009", "Standard residential pool provisional allowance", "item", 300000, 1, "External works", {"lo": 180000, "hi": 500000, "sub": "Pools", "note": "Design, access, finishes and ground conditions dominate."}], ["EXT-010", "Final builders clean", "m2 floor", 45, 1, "External works", {"lo": 25, "hi": 75, "sub": "Cleaning", "note": "Heavy residue and windows may be extra."}], ["LAB-001", "General worker loaded direct cost", "day", 400, 1, "Labour", {"lo": 400, "hi": 400, "sub": "General", "note": "TSC supplied labour cost: R400 per worker-day, basic input, before any employer add-ons. Agreement coverage must be checked."}], ["LAB-002", "Construction hand / semi-skilled worker", "hour", 75, 1, "Labour", {"lo": 59, "hi": 95, "sub": "Semi-skilled", "note": "Loaded direct cost before project overhead."}], ["LAB-003", "Bricklayer direct cost", "hour", 95, 1, "Labour", {"lo": 66.8, "hi": 125, "sub": "Bricklayer", "note": "Productivity-based composite rate is usually safer for quoting."}], ["LAB-004", "Shutterhand / carpenter direct cost", "hour", 105, 1, "Labour", {"lo": 75, "hi": 140, "sub": "Carpenter", "note": "Skill and tools vary."}], ["LAB-005", "Reinforcing hand direct cost", "hour", 100, 1, "Labour", {"lo": 66.8, "hi": 135, "sub": "Steel fixer", "note": "Use kg productivity where possible."}], ["LAB-006", "Qualified plumber direct cost", "hour", 145, 1, "Labour", {"lo": 110, "hi": 200, "sub": "Plumber", "note": "Registered subcontractor charge-out can be much higher."}], ["LAB-007", "Qualified electrician direct cost", "hour", 160, 1, "Labour", {"lo": 120, "hi": 220, "sub": "Electrician", "note": "COC, travel and tools separate."}], ["LAB-008", "Working foreman direct cost", "hour", 160, 1, "Labour", {"lo": 120, "hi": 220, "sub": "Foreman", "note": "Project supervision overhead may also apply."}], ["LAB-009", "Overtime premium allowance", "hour", 55, 1, "Labour", {"lo": 30, "hi": 90, "sub": "Overtime", "note": "Add to normal hourly rate; legal multipliers depend on conditions."}], ["PLA-001", "TLB with operator and fuel", "hour", 785, 1, "Plant", {"lo": 740, "hi": 830, "sub": "Earthmoving", "note": "Nov 2026 wet-hire TLB R740-R830/hour (operator and diesel); mobilisation extra."}], ["PLA-002", "5t excavator with operator and fuel", "hour", 720, 1, "Plant", {"lo": 560, "hi": 950, "sub": "Earthmoving", "note": "Public wet tariff check R566.46/h before Gauteng mobilisation."}], ["PLA-003", "20t excavator with operator and fuel", "hour", 950, 1, "Plant", {"lo": 700, "hi": 1250, "sub": "Earthmoving", "note": "20-25t excavator public day-hire ~R5,200-R6,350 with operator; diesel basis must be confirmed; wet-rate hourly planning allowance, NOT verified supplier wet quote."}], ["PLA-004", "6m3 tipper truck with driver and fuel", "hour", 1000, 1, "Plant", {"lo": 850, "hi": 1250, "sub": "Haulage", "note": "Public wet tariff check R858.31/h; cycle time drives unit cost."}], ["PLA-005", "Pedestrian roller hire", "day", 1450, 1, "Plant", {"lo": 1000, "hi": 2200, "sub": "Compaction", "note": "Pedestrian roller day-hire indicative allowance, mobilisation/fuel separate; quote required."}], ["PLA-006", "Plate compactor hire", "day", 650, 1, "Plant", {"lo": 400, "hi": 950, "sub": "Compaction", "note": "Public tariff check around R502/day excluding operator/fuel."}], ["PLA-007", "Smooth drum roller with operator", "hour", 680, 1, "Plant", {"lo": 560, "hi": 900, "sub": "Compaction", "note": "10-12t roller day R4,450-R6,350 with operator /8-9h; fuel/wet terms must be confirmed."}], ["PLA-008", "Small concrete mixer hire", "day", 650, 1, "Plant", {"lo": 450, "hi": 900, "sub": "Concrete", "note": "Public tariff check around R572/day."}], ["PLA-009", "Concrete poker vibrator hire", "day", 550, 1, "Plant", {"lo": 350, "hi": 850, "sub": "Concrete", "note": "Fuel / electricity and operator separate."}], ["PLA-010", "Compressor and breakers", "hour", 850, 1, "Plant", {"lo": 650, "hi": 1150, "sub": "Breaking", "note": "Public tariff check R668.47/h excluding operator/fuel for listed item."}], ["PLA-011", "Mobile crane 20-30t", "hour", 2800, 1, "Plant", {"lo": 1800, "hi": 4500, "sub": "Lifting", "note": "Minimum shift, travel and rigging can dominate."}], ["PLA-012", "Small generator hire", "day", 500, 1, "Plant", {"lo": 300, "hi": 850, "sub": "Power", "note": "Fuel separate."}], ["PLA-013", "5000L water cart", "day", 3200, 1, "Plant", {"lo": 2200, "hi": 4800, "sub": "Water", "note": "Driver/fuel terms vary by supplier."}], ["PLA-014", "Scissor lift hire", "day", 2200, 1, "Plant", {"lo": 1400, "hi": 3500, "sub": "Access", "note": "Delivery and height vary."}], ["TRA-001", "Small local delivery / bakkie", "trip", 1100, 1, "Transport testing and logistics", {"lo": 650, "hi": 1800, "sub": "Delivery", "note": "Within metro area."}], ["TRA-002", "8t flatbed delivery", "trip", 3800, 1, "Transport testing and logistics", {"lo": 2500, "hi": 6000, "sub": "Delivery", "note": "Distance, waiting and offload vary."}], ["TRA-003", "Lowbed mobilisation for heavy plant", "trip", 10000, 1, "Transport testing and logistics", {"lo": 6000, "hi": 18000, "sub": "Mobilisation", "note": "Distance and permits vary."}], ["TRA-004", "Diesel 50ppm", "litre", 23.6, 1, "Transport testing and logistics", {"lo": 22, "hi": 27, "sub": "Fuel", "note": "May 2026 wholesale anchor R23.60/l; retail and delivery differ."}], ["TRA-005", "Soil classification / compaction lab test", "test", 2500, 1, "Transport testing and logistics", {"lo": 1600, "hi": 4000, "sub": "Testing", "note": "Test type and lab call-out vary."}], ["TRA-006", "Water pressure / leak test attendance", "item", 2800, 1, "Transport testing and logistics", {"lo": 1500, "hi": 5000, "sub": "Testing", "note": "Authority witness requirements vary."}], ["TRA-007", "Small tools and consumables allowance", "%", 0.04, 1, "Transport testing and logistics", {"lo": 0.02, "hi": 0.07, "sub": "Tools", "note": "Apply to labour-intensive work package direct cost."}], ["TRA-008", "General material wastage allowance", "%", 0.05, 1, "Transport testing and logistics", {"lo": 0.03, "hi": 0.08, "sub": "Waste", "note": "Prefer item-specific waste percentages in Rate Library."}], ["EAR-021", "Compact existing exposed formation (one pass system)", "m2", 25, 1, "Earthworks", {"lo": 12, "hi": 45, "sub": "Compaction", "note": "Formation preparation/compaction ONCE per exposed m2, separate from fill lift compaction. Confirm plant, moisture conditioning and spec."}], ["EAR-022", "Cart direct-loaded spoil within 10km (NO secondary loading)", "m3", 290, 1, "Earthworks", {"lo": 160, "hi": 470, "sub": "Loading and haul", "note": "LOOSE m3: haulage, truck driver/diesel and tipping only when excavator directly loads tipper; excludes excavation, loading plant, disposal fees; require verified tipper cycles."}], ["BRK-101", "110mm stock-brick wall complete supply and lay", "m2", 345, 1, "Brickwork", {"lo": 260, "hi": 490, "sub": "Complete 110mm", "note": "Editable composite STARTING point; brick supply, mortar, mason/assistant and normal tools. Does NOT include plaster, lintels, DPC, wall reinforcement, scaffolding, paint, foundations or carting rubble. Prefer Brickwork calculator resource build-up."}], ["BRK-201", "220mm stock-brick wall complete supply and lay", "m2", 605, 1, "Brickwork", {"lo": 455, "hi": 865, "sub": "Complete 220mm", "note": "110mm double-skin equivalent wall; masonry materials + laying labour + tools. Excludes plaster, structural items and scaffolding. Confirm bond/engineer detail."}], ["BRK-111", "Lay 110mm masonry (brick and mortar free-issued)", "m2", 155, 1, "Brickwork", {"lo": 95, "hi": 260, "sub": "Labour 110mm", "note": "Mason+assistant labour only; does not include bricks, mortar, specialist scaffold or tools unless stated in quote."}], ["BRK-211", "Lay 220mm masonry (brick and mortar free-issued)", "m2", 245, 1, "Brickwork", {"lo": 170, "hi": 365, "sub": "Labour 220mm", "note": "Labour-only brick laying; bricks and mortar must be supplied separately; confirm productivity."}], ["BRK-112", "110mm stock-brick wall materials only", "m2", 205, 1, "Brickwork", {"lo": 145, "hi": 300, "sub": "Materials 110mm", "note": "Brick + mortar ingredient supply only per finished m2; no labour, tools, scaffold or application. Material wastage already included in calculator and must not be added twice."}], ["BRK-212", "220mm stock-brick wall materials only", "m2", 395, 1, "Brickwork", {"lo": 285, "hi": 550, "sub": "Materials 220mm", "note": "Double thickness bricks and mortar materials; no labour or plant. Calculator includes its own specified wastage."}], ["PLS-101", "Cement-sand plaster complete supply and apply per finished face", "m2", 165, 1, "Plastering", {"lo": 100, "hi": 255, "sub": "Complete", "note": "Mortar material + plasterer + assistant + hand tools; single specified thickness/finish per face; excludes scaffold, paint, primer, beads, mesh and waterproofing."}], ["PLS-102", "Apply cement-sand plaster — labour and normal tools only", "m2", 87, 1, "Plastering", {"lo": 55, "hi": 150, "sub": "Labour", "note": "Plasterer/assistant and hand tools only; cement/sand supplied by others; scaffold not included."}], ["PLS-103", "Cement-sand plaster materials per finished face", "m2", 64, 1, "Plastering", {"lo": 30, "hi": 105, "sub": "Materials", "note": "Cement and sand (selected thickness) only; no labour or equipment; waste allowed inside calculator and must not be repeated."}]]},
 {id:'wear',n:'Wear Protection',bu:'wear',rows:[['sc_m2','SC Heroline 38 Red (6 mm base)','R/m²',800,0,'Rubber'],['cc_m2','CC 60A Black (6 mm base)','R/m²',520.17,0,'Rubber'],['cr_m2','CR Heroline Red (6 mm base)','R/m²',969.79,0,'Rubber'],['blast_m2','Blasting for lining','R/m²',80],['adh_chem','Adhesive — chemical cured','R/m²',180,0,'Adhesive'],['adh_steam','Adhesive — steam cured','R/m²',160,0,'Adhesive'],['adh_sheet','Adhesive — cured sheeting','R/m²',230,0,'Adhesive'],['rub_lab_m2','Rubber lining labour','R/m²',450],['til6_on','Standard tile 150x100x6 — on site','R/m²',1349.38,0,'Tile — on site'],['til12_on','Standard tile 150x100x12 — on site','R/m²',1563.11,0,'Tile — on site'],['til25_on','Standard tile 150x100x25 — on site','R/m²',3506.11,0,'Tile — on site'],['tilcmb_on','Standard tile 12 mm + 25 mm — on site','R/m²',2912.49,0,'Tile — on site'],['tilp150_on','Pipe tile 150–200NB 150x35/31x12 — on site','R/m²',1770.24,0,'Tile — on site'],['tilp200_on','Pipe tile 200–250NB 150x42/39x12 — on site','R/m²',1766.44,0,'Tile — on site'],['tilp250_on','Pipe tile 250–350NB 150x53/50x12 — on site','R/m²',1553.58,0,'Tile — on site'],['tilp350_on','Pipe tile 350–600NB 150x47/45x12 — on site','R/m²',1711.10,0,'Tile — on site'],['til12_off','Standard tile 150x100x12 — off site','R/m²',1563.11,0,'Tile — off site'],['til25_off','Standard tile 150x100x25 — off site','R/m²',3506.11,0,'Tile — off site'],['tilp150_off','Pipe tile 150–200NB 150x35/31x12 — off site','R/m²',1770.24,0,'Tile — off site'],['tilp200_off','Pipe tile 200–250NB 150x42/39x12 — off site','R/m²',1766.44,0,'Tile — off site'],['tilp250_off','Pipe tile 250–350NB 150x53/50x12 — off site','R/m²',1553.58,0,'Tile — off site'],['tilp350_off','Pipe tile 350–600NB 150x47/45x12 — off site','R/m²',1711.10,0,'Tile — off site'],['wc_bb107','Epoxy Ceramic BB107 (10 L)','R/kg',200.24,0,'Compound'],['wc_hp100','HP100 wearing compound kit 8.5 kg — 6 mm','R/kit',1209.86,0,'Compound'],['til_lab_m2','Tiling labour','R/m²',450],['cer_m2','Ceramic liner (rubber-backed)','R/m²',4800,1,'Liner'],['pu_m2','Polyurethane liner 10 mm','R/m²',2900,1,'Liner'],['hdx_m2','Hardox 450 plate 10 mm','R/m²',5200,1,'Liner']]},
 {id:'sup',n:'Supply Items',bu:'sup',rows:[]},
 {id:'cp',n:'Corrosion Protection',bu:'cp',rows:[['qd_m2','QD paint system','R/m²',78.13,0,'System'],['ep_m2','Epoxy paint system','R/m²',140.63,0,'System'],['qd_kg','QD paint on steel','R/kg',2.5,0,'Coating'],['ep_kg','Epoxy paint on steel','R/kg',4.5,0,'Coating'],['hdg_kg','Hot-dip galvanising','R/kg',14,0,'Coating'],['apply_hm2','Blast & paint application','h/m²',0.68],['paint_hr','Painter labour','R/hr',114]]},
 {id:'pipe',n:'Piping',bu:'pipe',gh:'Pipe prices (R/m per size and schedule) and flange prices (R each per rating, size and type) are added here automatically when you enter them in Estimate › Piping. Welding is charged per metre of weld.',rows:[['weld_m','Welding per metre of weld (2 welds per flange, 2 per lobster segment)','R/m',350,0,'Labour'],['ptest','Hydrostatic pressure test','R/test',6500,1]]},
 {id:'pul',n:'Conveyor Pulleys',bu:'pul',rows:[['lag_plain','Rubber lagging plain 12 mm','R/m²',2100,1,'Lagging'],['lag_diam','Rubber lagging diamond groove','R/m²',2400,1,'Lagging'],['lag_cer','Ceramic lagging 12 mm','R/m²',6800,1,'Lagging'],['strip','Strip old lagging & blast','R/ea',3200,1],['balance','Static balancing','R/ea',1800,1],['brg','Bearing + plummer block set','R/ea',7800,1]]},
 {id:'pump',n:'Pumps',bu:'pump',rows:[['pump_hr','Pump fitter labour','R/hr',185,1],['strip_h','Strip & inspect hours per frame step','h',3,1],['ass_h','Assemble & test hours per frame step','h',4,1],['size_f','Frame step cost factor','×',0.6,1],['repair_pct','Repair as % of new part','%',35,1],['sub_kit','Submersible float switch & cable kit','R/ea',2650,1]]},
 {id:'pumpparts',n:'Pump Parts',bu:'pump',grp:1,gh:'Group: AH-metal, AH-rubber, AH-common, SP, BA, SUB',rows:[['AHM-IMP','Impeller (metal)','ea',9800,1,'AH-metal'],['AHM-TB','Throatbush (metal)','ea',4200,1,'AH-metal'],['AHM-VOL','Volute liner (metal)','ea',11800,1,'AH-metal'],['AHM-FPI','Frame plate liner insert (metal)','ea',3900,1,'AH-metal'],['AHR-IMP','Impeller (elastomer)','ea',5400,1,'AH-rubber'],['AHR-TB','Throatbush (elastomer)','ea',2300,1,'AH-rubber'],['AHR-CPL','Cover plate liner (elastomer)','ea',5200,1,'AH-rubber'],['AHR-FPL','Frame plate liner (elastomer)','ea',4600,1,'AH-rubber'],['AH-EXP','Expeller','ea',3600,1,'AH-common'],['AH-EXR','Expeller ring','ea',2100,1,'AH-common'],['AH-SLV','Shaft sleeve','ea',1450,1,'AH-common'],['AH-GLD','Gland packing & lantern ring','set',780,1,'AH-common'],['AH-GSK','Gaskets & O-ring set','set',420,1,'AH-common'],['AH-BRD','Bearing DE','ea',2400,1,'AH-common'],['AH-BRN','Bearing NDE','ea',2100,1,'AH-common'],['SP-CAS','Casing','ea',7400,1,'SP'],['SP-IMP','Impeller','ea',5200,1,'SP'],['SP-BKL','Back liner','ea',2600,1,'SP'],['SP-SHF','Shaft','ea',5100,1,'SP'],['SP-COL','Column & discharge pipe','ea',4300,1,'SP'],['SP-STR','Strainer','ea',1300,1,'SP'],['SP-BRG','Bearing set','set',2600,1,'SP'],['BA-SHF','Shaft','ea',6800,1,'BA'],['BA-BRD','Bearing DE','ea',2400,1,'BA'],['BA-BRN','Bearing NDE','ea',2100,1,'BA'],['BA-HSG','Bearing housing','ea',5600,1,'BA'],['BA-LAB','Labyrinths & end covers','set',1900,1,'BA'],['BA-LCK','Lock nut & washer','set',350,1,'BA'],['BA-GRS','Grease & seals','set',300,1,'BA']]},
 {id:'mot',n:'Motors',bu:'mot',rows:[['mot_hr','Motor winder / fitter','R/hr',195,1]]},
 {id:'motitems',n:'Motor Work Items',bu:'mot',grp:1,vl:'Base cost @15 kW',ex:[['kw','Per kW (R)']],gh:'Group: std = ticked by default, rewind = ticked on rewinds, opt = off by default',rows:[['M-STRIP','Strip, clean & inspect','ea',585,1,'std',{kw:0}],['M-REWIND','Stator rewind (copper & insulation)','ea',1950,1,'rewind',{kw:420}],['M-BRG','Replace bearings DE & NDE','set',2240,1,'std',{kw:0}],['M-SHAFT','Shaft repair (metal spray / sleeve)','ea',2970,1,'opt',{kw:0}],['M-VARN','Varnish & bake','ea',1400,1,'rewind',{kw:0}],['M-BAL','Dynamic balance rotor','ea',2200,1,'std',{kw:0}],['M-FAN','Fan & cowl repair','ea',1485,1,'opt',{kw:0}],['M-TB','Terminal box & leads','ea',1040,1,'opt',{kw:0}],['M-TEST','Surge, IR & no-load test report','ea',1250,1,'std',{kw:0}]]},
 {id:'tmm',n:'TMM',bu:'tmm',rows:[['tmm_hr','TMM diesel mechanic','R/hr',210,1],['asst_hr','Mechanic assistant','R/hr',120,1]]},
 {id:'tmmparts',n:'TMM Components',bu:'tmm',grp:1,vl:'Default price',gh:'Group = strip-sheet section',rows:[['T-ENG-MNT','Engine mounts','ea',0,1,'1 Engine'],['T-ENG-TRB','Turbocharger','ea',0,1,'1 Engine'],['T-TRN-TC','Torque converter','ea',0,1,'2 Transmission'],['T-TRN-OC','Transmission oil cooler','ea',0,1,'2 Transmission'],['T-AXL-PH','Front axle planetary hubs','ea',0,1,'3 Axles'],['T-AXL-OB','Rear axle oscillation bushes','set',0,1,'3 Axles'],['T-HYD-LC','Lift cylinder seals','set',0,1,'4 Hydraulics'],['T-HYD-TC','Tilt cylinder seals','set',0,1,'4 Hydraulics'],['T-HYD-HS','Hydraulic hoses (set)','set',0,1,'4 Hydraulics'],['T-BRK-SB','Service brake packs','set',0,1,'5 Brakes'],['T-BRK-PB','Park brake calliper','ea',0,1,'5 Brakes'],['T-STR-CY','Steering cylinder','ea',0,1,'6 Steering'],['T-ELE-ST','Starter motor','ea',0,1,'7 Electrical'],['T-ELE-LW','Lights & wiring loom','set',0,1,'7 Electrical'],['T-CAB-ST','Seat & seat belt','set',0,1,'8 Cab / ROPS'],['T-FRM-PV','Centre pivot pins & bushes','set',0,1,'9 Frame'],['T-BKT-LT','Bucket lip & teeth','set',0,1,'10 Bucket / tray']]},
 {id:'ppe',n:'PPE',bu:'ppe',rows:[]},
 {id:'stock',n:'Stock',bu:'stock',rows:[]},
 {id:'consum',n:'Consumables',bu:'consum',rows:[]},
 {id:'plates',n:'Steel Plates',bu:'plates',gh:'Group Plate = a plate grade (R/kg). cut_m is the cutting rate per metre.',rows:[['s355','S355JR plate','R/kg',22,1,'Plate'],['vrn400','VRN400 / Hardox 400 wear plate','R/kg',48,1,'Plate'],['hdx450','Hardox 450 wear plate','R/kg',55,1,'Plate'],['ss304','Stainless 304 plate','R/kg',85,1,'Plate'],['cut_m','Laser / profile cutting','R/m',35,1,'']]},
 {id:'pumpbook',n:'Pump Price Book',bu:'pump',gh:'Part and unit prices per pump size, saved automatically from the Pumps strip & quote.',rows:[]},
 {id:'motbook',n:'Motor Price Book',bu:'mot',gh:'Motor part prices per IEC frame size, saved automatically from the Motors strip & quote.',rows:[]}];
const SEC=Object.fromEntries(SECS.map(s=>[s.id,s]));
const rowObj=r=>Object.assign({k:r[0],l:r[1],u:r[2],v:r[3],ph:!!r[4],g:r[5]||''},r[6]||{});
const DEF_RATES=()=>Object.fromEntries(SECS.map(s=>[s.id,s.rows.map(rowObj)]));

/* ================= HELPERS ================= */
const KEY='mmss_group_estimator_live';
const ld=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v??d}catch(e){return d}};
const sv=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const uid=()=>Math.random().toString(36).slice(2,9);
const num=v=>{if(typeof v==='number')return isFinite(v)?v:0;let s=String(v??'').replace(/[R\s ]/g,'');if(s.includes(',')&&!s.includes('.'))s=s.replace(',','.');else s=s.replace(/,/g,'');const n=parseFloat(s);return isFinite(n)?n:0};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const R=v=>{const n=Math.round((v||0)*100)/100,[i,d]=Math.abs(n).toFixed(2).split('.');return (n<0?'-':'')+'R '+i.replace(/\B(?=(\d{3})+(?!\d))/g,' ')+'.'+d};
const P=v=>(isFinite(v)?v:0).toFixed(1)+'%';
const slug=s=>String(s||'').trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,120)||uid();
const localDate=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const qno=e=>{const d=new Date();const p=ENT[e].pre+'-Q'+String(d.getFullYear()).slice(2)+String(d.getMonth()+1).padStart(2,'0')+'-';for(let i=0;i<300;i++){const n=p+(100+Math.floor(Math.random()*900));if(!QUOTES.some(q=>String(q.quoteNo||'').indexOf(n)===0))return n}return p+(1000+Math.floor(Math.random()*9000))};
const $=s=>document.querySelector(s);
function toast(m){const t=$('#estToast')||$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove('on'),2200)}

/* ================= STORE (shared cloud db, falls back to this device) ================= */
const store={db:null,ready:false,
 async init(){/* v80: the platform's Supabase, not the Claude host */this.db=(window.EST_DB&&window.EST_DB.ok())?window.EST_DB:null;this.ready=true;return this.db},
 lk:c=>KEY+'_c_'+c,
 async list(c){if(this.db){const s=await this.db.collection(c).get();return s.docs.map(d=>({id:d.id,...d.data()}))}const o=ld(this.lk(c),{});return Object.entries(o).map(([id,v])=>({id,...v}))},
 async set(c,id,data){if(this.db)return this.db.doc(c+'/'+id).set(data);const o=ld(this.lk(c),{});o[id]=data;sv(this.lk(c),o)},
 async del(c,id){if(this.db)return this.db.doc(c+'/'+id).delete();const o=ld(this.lk(c),{});delete o[id];sv(this.lk(c),o)}};
let RATESET=DEF_RATES(),CLIENTS=[],QUOTES=[],TMMH=[];
const rows=sec=>RATESET[sec]||[];
const rate=(sec,k)=>{const r=rows(sec).find(x=>x.k===k);return r?num(r.v):0};
const rrow=(sec,k)=>rows(sec).find(x=>x.k===k);
function migrateKg(){['fab','fabcat'].forEach(sec=>(RATESET[sec]||[]).forEach(r=>{if(/R\s*\/\s*t(on)?$/i.test(String(r.u||'').trim())){r.v=+(num(r.v)/1000).toFixed(4);if(sec==='fabcat'&&r.proc!=null)r.proc=+(num(r.proc)/1000).toFixed(4);r.u='R/kg';r.l=String(r.l).replace(/per ton/i,'per kg')}}));
 const c=S&&S.calc&&S.calc.fab;if(c&&c.kg==null){c.kg=c.t!=null?+(num(c.t)*1000).toFixed(1):2500}}
async function saveSection(sec){try{await store.set('rates',sec,{rows:RATESET[sec],updatedAt:new Date().toISOString()})}catch(e){toast('Could not save rates: '+(e.message||e))}}

/* ================= QUOTE STATE (working draft kept on this device) ================= */
function blank(e='MMSS'){const bu={};BUS.forEach(b=>bu[b.id]={opex:15,margin:20});
 return {qid:uid(),entity:e,tab:'setup',bu:'fab',setup:{quoteNo:qno(e),date:localDate(),validity:30,preparedBy:'Martin Spies',client:'',project:'',site:'',contact:'',role:'',email:'',phone:'',vatNo:'',regNo:'',address:'',clientRef:'',risk:0,esc:0,floor:12,vat:15,payTerms:'30 days from statement',delivery:'To be confirmed on order',exclusions:'Civil works, electrical work, permits and anything not listed in this quotation.',bu},
  lines:[],calc:{},detail:true,ms:[{id:uid(),d:'Deposit on order',p:30},{id:uid(),d:'On delivery / completion',p:60},{id:uid(),d:'Retention release',p:10}]}}
const DK=e=>KEY+'_draft_'+e;
const ENTOF=no=>{no=String(no||'').toUpperCase();return /(^|[^A-Z])(BOK|BES)([^A-Z]|$)/.test(no)?'BOK':/(^|[^A-Z])TSC([^A-Z]|$)/.test(no)?'TSC':/MMSS/.test(no)?'MMSS':null};
const effEnt=x=>ENTOF(x&&x.quoteNo)||(x&&x.entity)||'MMSS';
(function fixDrafts(){const resc=ld(KEY+'_rescue',[]);['MMSS','BOK','TSC'].forEach(e=>{const s=ld(DK(e),null);if(!s||!s.setup)return;const t=ENTOF(s.setup.quoteNo);if(!t||t===e)return;s.entity=t;const tg=ld(DK(t),null);
 if(!tg||!tg.setup||!(tg.lines||[]).length)sv(DK(t),s);else if((s.lines||[]).length)resc.push(s);sv(DK(e),null)});
 const o=ld(KEY+'_draft',null);if(o&&o.setup){const t=ENTOF(o.setup.quoteNo);if(t&&t!==(o.entity||'MMSS')){o.entity=t;sv(KEY+'_draft',o)}}sv(KEY+'_rescue',resc)})();
let S=(()=>{const e=ld(KEY+'_ent','MMSS');let s=ld(DK(e),null);if(!s||!s.setup){const o=ld(KEY+'_draft',null);if(o&&o.setup&&(o.entity||'MMSS')===e&&(!ENTOF(o.setup.quoteNo)||ENTOF(o.setup.quoteNo)===e))s=o}if(!s||!s.setup)s=blank(e);s.entity=e;return s})();
const PU=()=>S.pushes||(S.pushes=[]);
BUS.forEach(b=>{if(!S.setup.bu[b.id])S.setup.bu[b.id]={opex:15,margin:20}});
const save=()=>{sv(DK(S.entity),S);sv(KEY+'_ent',S.entity)};

/* ================= PRICING ================= */
const mk=bu=>{const b=S.setup.bu[bu]||{opex:15,margin:20};return (1+num(b.opex)/100)*(1+num(b.margin)/100)};
function lc(l){const cost=num(l.qty)*num(l.cost);/* a line taken from somebody's quotation is already sold at that
   figure; opex and margin on top would quote a number nobody has
   agreed */
if(l.asq)return {cost,opex:0,marg:0,sell:cost};const b=S.setup.bu[l.bu]||{opex:0,margin:0},opex=cost*num(b.opex)/100;if(l.sell!==''&&l.sell!==null&&l.sell!==undefined&&isFinite(+l.sell)){const sell=+l.sell;return {cost,opex,marg:sell-cost-opex,sell,flat:true}}const marg=(cost+opex)*num(b.margin)/100;return {cost,opex,marg,sell:cost+opex+marg}}
function totals(){const t={cost:0,opex:0,marg:0,sell:0,by:{}};BUS.forEach(b=>t.by[b.id]={cost:0,opex:0,marg:0,sell:0,n:0});
 S.lines.forEach(l=>{const c=lc(l),y=t.by[l.bu];if(!y)return;['cost','opex','marg','sell'].forEach(k=>{y[k]+=c[k];t[k]+=c[k]});y.n++});
 t.risk=t.sell*num(S.setup.risk)/100;t.esc=t.sell*num(S.setup.esc)/100;t.excl=t.sell+t.risk+t.esc;t.vat=t.excl*num(S.setup.vat)/100;t.incl=t.excl+t.vat;
 t.gp=t.excl>0?(t.excl-t.cost)/t.excl*100:0;return t}

/* ================= SHELL ================= */
const TABS=[['setup','Project Setup'],['clients','Clients'],['est','Estimate'],['rfq','Tender / RFQ'],['rates','Rate Library'],['boq','BOQ Builder'],['sum','Quote Summary'],['quote','Client Quote'],['appr','Approvals'],['inv','Invoicing'],['saved','Saved Quotes']];
function renderTabs(){$('#tabs').innerHTML=TABS.map(([k,n])=>`<button class="tab" role="tab" data-tab="${k}" aria-selected="${S.tab===k}"><div class="tb"></div><div class="tn">${n}${k==='boq'?`<small>${S.lines.length}</small>`:''}${k==='clients'?`<small>${CLIENTS.length}</small>`:''}</div></button>`).join('');
 document.querySelectorAll('.pane').forEach(p=>p.classList.toggle('on',p.id==='pane-'+S.tab));$('#bustrip').classList.toggle('on',S.tab==='est');renderStrip()}
function renderStrip(){if(S.tab!=='est')return;const t=totals(),b=x=>`<button class="bus${x.g==='B'?' mech':''}" data-bu-pick="${x.id}" aria-pressed="${S.bu===x.id}"><b>${x.name}</b><span>${t.by[x.id].n} · ${R(t.by[x.id].sell)}</span></button>`;
 $('#bustrip').innerHTML=BUS.filter(x=>x.g==='A').map(b).join('')+'<span class="bus-sep"></span>'+BUS.filter(x=>x.g==='B').map(b).join('')}
function renderHeader(){const e=ENT[S.entity];document.documentElement.dataset.entity=S.entity,(document.getElementById('estRoot')||{dataset:{}}).dataset.entity=S.entity;$('#lgImg').src=e.logo;$('#lgImg').alt=e.alt;$('#lgName').textContent=e.name;
 document.querySelectorAll('[data-ent]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.ent===S.entity));$('#hQ').textContent=S.setup.quoteNo||'—'}
function renderSync(){const h=$('#hSync');if(!store.ready){h.textContent='Connecting…';h.className='chip';return}
 if(store.db){h.textContent='● Shared — all devices';h.className='chip ok'}else{h.textContent='● This device only';h.className='chip loc'}}
function renderSide(){syncRfq();const t=totals(),mx=Math.max(t.incl,1);$('#hSell').textContent=R(t.excl)+' excl';
 $('#sTot').textContent=R(t.incl);$('#sSub').textContent=S.lines.length+' lines · '+ENT[S.entity].short;
 const wf=[['Direct cost',t.cost],['Opex',t.opex],['Margin',t.marg],['Risk '+num(S.setup.risk)+'%',t.risk],['Escalation '+num(S.setup.esc)+'%',t.esc],['Sell excl VAT',t.excl,1],['VAT '+num(S.setup.vat)+'%',t.vat],['Total incl VAT',t.incl,1]];
 $('#sWf').innerHTML=wf.map(([l,v,b])=>`<div class="wf${b?' t':''}"><span>${l}</span><div class="bg"><div class="fl" style="width:${Math.min(100,v/mx*100)}%"></div></div><span class="v">${R(v)}</span></div>`).join('');
 const low=t.excl>0&&t.gp<num(S.setup.floor),g=$('#sGp');g.className='gp'+(low?' bad':'');
 g.innerHTML=`<b>${P(t.gp)} GP</b>${t.excl?(low?'Below the '+num(S.setup.floor)+'% floor. Check margins before issuing.':'Above the '+num(S.setup.floor)+'% floor price.'):'Add lines to see gross profit.'}`;
 const ms=Math.max(...BUS.map(b=>t.by[b.id].sell),1);
 $('#sMix').innerHTML=BUS.map(b=>`<div class="mix"><span>${b.name}</span><div style="height:6px;background:var(--border)"><div style="height:6px;width:${t.by[b.id].sell/ms*100}%;background:var(--accent)"></div></div><span class="v">${t.sell?Math.round(t.by[b.id].sell/t.sell*100):0}%</span></div>`).join('');renderStrip()}
const topRO=new ResizeObserver(()=>document.documentElement.style.setProperty('--topH',$('#top').offsetHeight+'px'));topRO.observe($('#top'));

/* ================= SETUP ================= */
const fi=(l,k,t='text',cls='')=>`<div class="f ${cls}"><label for="s_${k}">${l}</label>${t==='area'?`<textarea id="s_${k}" data-s="${k}">${esc(S.setup[k])}</textarea>`:`<input id="s_${k}" type="${t}" data-s="${k}" value="${esc(S.setup[k])}"${k==='client'?' list="clDL" autocomplete="off"':''}>`}</div>`;
function renderSetup(){
 $('#setupClient').innerHTML=`<div class="f span2"><label for="cPick">Select client (${CLIENTS.length} on file)</label><select id="cPick"><option value="">— choose from client list —</option>${[...CLIENTS].sort((a,b)=>(a.client||'').localeCompare(b.client||'')).map(c=>`<option value="${esc(c.id)}">${esc(c.client)}${c.site?' — '+esc(c.site):''}</option>`).join('')}</select></div>`+
  fi('Quote number','quoteNo')+fi('Quote date','date','date')+fi('Client name','client')+fi('Project name','project')+fi('Site / location','site')+fi('Client reference / RFQ','clientRef')+fi('Contact person','contact')+fi('Contact role','role')+fi('Client email','email','email')+fi('Client phone','phone')+fi('Client VAT number','vatNo')+fi('Client reg. number','regNo')+fi('Prepared by','preparedBy')+fi('Client address','address','area','span2')+
  `<datalist id="clDL">${CLIENTS.map(c=>`<option value="${esc(c.client)}">`).join('')}</datalist>`;
 $('#setupComm').innerHTML=fi('Validity (days)','validity','number')+fi('Risk allowance %','risk','number')+fi('Escalation %','esc','number')+fi('Floor GP %','floor','number')+fi('VAT %','vat','number')+fi('Payment terms','payTerms','text','span2')+fi('Delivery','delivery')+fi('Exclusions','exclusions','area','all');
 $('#setupBU').innerHTML=BUS.map(b=>{const v=S.setup.bu[b.id];return `<tr><td>${b.name}</td><td class="note">${b.g==='B'?'Mechanical':'Fabrication & site'}</td><td class="n"><input type="number" step="0.5" data-bu="${b.id}" data-k="opex" value="${v.opex}" style="width:80px;text-align:right" aria-label="${b.name} opex"></td><td class="n"><input type="number" step="0.5" data-bu="${b.id}" data-k="margin" value="${v.margin}" style="width:80px;text-align:right" aria-label="${b.name} margin"></td><td class="n" id="mk_${b.id}">×${mk(b.id).toFixed(3)}</td></tr>`}).join('')}
const CF=['client','contact','role','email','phone','site','address','vatNo','regNo'];
function applyClient(c){CF.forEach(k=>{if(c[k]!=null&&c[k]!=='')S.setup[k]=c[k]});save();renderSetup();toast('Client loaded: '+c.client)}
document.addEventListener('input',e=>{const el=e.target;
 if(el.dataset.s){S.setup[el.dataset.s]=el.type==='number'?num(el.value):el.value;if(el.dataset.s==='quoteNo')renderHeader();save();renderSide()}
 else if(el.dataset.bu&&el.dataset.k){S.setup.bu[el.dataset.bu][el.dataset.k]=num(el.value);$('#mk_'+el.dataset.bu).textContent='×'+mk(el.dataset.bu).toFixed(3);save();renderSide()}});
document.addEventListener('change',e=>{const el=e.target;
 if(el.id==='cPick'&&el.value){const c=CLIENTS.find(x=>x.id===el.value);if(c)applyClient(c)}
 if(el.dataset.s==='client'){const c=CLIENTS.find(x=>(x.client||'').toLowerCase()===el.value.trim().toLowerCase());if(c&&c.client!==undefined&&!S.setup.contact)applyClient(c)}});

/* ================= CLIENTS ================= */
const CL_FIELDS=[['client','Client / company name'],['contact','Contact person'],['role','Contact role'],['email','Email'],['phone','Phone'],['site','Site / location'],['vatNo','VAT number'],['regNo','Registration no.'],['address','Address']];
let clEdit={};
function renderClForm(){$('#clForm').innerHTML=CL_FIELDS.map(([k,l])=>`<div class="f${k==='address'?' span2':''}"><label for="cf_${k}">${l}</label><input id="cf_${k}" data-cf="${k}" value="${esc(clEdit[k]||'')}"></div>`).join('')}
function renderClients(){renderClForm();const q=($('#clSearch').value||'').toLowerCase(),L=[...CLIENTS].sort((a,b)=>(a.client||'').localeCompare(b.client||'')).filter(c=>!q||JSON.stringify(c).toLowerCase().includes(q));
 $('#clCount').textContent='· '+CLIENTS.length+' on file';
 $('#clList').innerHTML=L.length?L.map(c=>`<tr><td><b>${esc(c.client)}</b></td><td>${esc(c.contact)}${c.role?' <span class="note">· '+esc(c.role)+'</span>':''}</td><td>${esc(c.phone)}</td><td>${esc(c.email)}</td><td>${esc(c.site)}</td><td class="n"><button class="btn btn-p btn-sm" data-cuse="${esc(c.id)}">Use on quote</button> <button class="btn btn-g btn-sm" data-cedit="${esc(c.id)}">Edit</button> <button class="x" data-cdel="${esc(c.id)}" aria-label="Delete client">✕</button></td></tr>`).join(''):`<tr><td colspan="6" class="empty">${CLIENTS.length?'No client matches the search.':'No clients on file yet. Import your client list from Excel, or add them one by one above.'}</td></tr>`}
$('#pane-clients').addEventListener('input',e=>{if(e.target.dataset.cf)clEdit[e.target.dataset.cf]=e.target.value;if(e.target.id==='clSearch')renderClients()});
async function saveClientRec(c){c.id=c.id||slug(c.client);c.savedAt=new Date().toISOString();const ex=CLIENTS.findIndex(x=>x.id===c.id);if(ex>=0)CLIENTS[ex]=c;else CLIENTS.push(c);const {id,...data}=c;await store.set('clients',id,data)}
$('#pane-clients').addEventListener('click',async e=>{const t=e.target.closest('button');if(!t)return;
 try{if(t.id==='bClNew'){clEdit={};renderClForm()}
 if(t.id==='bClSave'){if(!(clEdit.client||'').trim()){toast('Enter the client name');return}await saveClientRec({...clEdit,client:clEdit.client.trim()});clEdit={};renderClients();renderTabs();toast('Client saved')}
 if(t.dataset.cuse){applyClient(CLIENTS.find(x=>x.id===t.dataset.cuse));S.tab='setup';save();renderTabs();renderPane()}
 if(t.dataset.cedit){clEdit={...CLIENTS.find(x=>x.id===t.dataset.cedit)};renderClForm();window.scrollTo({top:0})}
 if(t.dataset.cdel){const c=CLIENTS.find(x=>x.id===t.dataset.cdel);confirmBox('Delete client '+c.client+' from the shared list?',async()=>{await store.del('clients',c.id);CLIENTS=CLIENTS.filter(x=>x.id!==c.id);renderClients();renderTabs();toast('Client deleted')})}
 if(t.id==='clExport')downloadXlsx('MMSS Clients.xlsx',[['Clients',[CL_FIELDS.map(f=>f[1]),...CLIENTS.map(c=>CL_FIELDS.map(f=>c[f[0]]||''))]]])}catch(err){toast('Error: '+(err.message||err))}});
const CL_ALIAS={client:['client','clientname','company','companyname','customer','customername','name','clientcompanyname','account','accountname','accountcode','customercode','accountref','accountreference','reference','debtorname','debtor','tradingname','registeredname','customeraccountname'],contact:['contact','contactperson','contactname','person','contact1','maincontact','attention','attn','salutation','firstname'],role:['role','contactrole','position','title'],email:['email','emailaddress','mail','e-mail','emailaddress1','contactemail','statementemail','invoiceemail'],phone:['phone','telephone','tel','cell','mobile','phoneno','contactnumber','telephone1','telephone2','tel1','telno','phonenumber','mobilenumber','cellphone','workphone','businessphone'],site:['site','sitelocation','location','mine','branch'],address:['address','physicaladdress','postaladdress','billingaddress','address1','postaladdress1','deliveryaddress','deliveryaddress1','streetaddress','addressline1','city','town'],vatNo:['vatno','vatnumber','vat','taxnumber','taxno','taxreference','vatregistrationnumber','vatreg'],regNo:['regno','registrationno','registrationnumber','companyreg','regnumber','companyregistrationnumber','cipcnumber','companynumber']};
$('#clFile').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
 try{const wb=await readWb(f),out=[];wb.SheetNames.forEach(n=>{const {head,data}=sheetRows(wb.Sheets[n],Object.values(CL_ALIAS).flat());const map={};head.forEach((h,i)=>{for(const[k,a]of Object.entries(CL_ALIAS))if(map[k]==null&&a.includes(h))map[k]=i});if(map.client==null)return;
  data.forEach(r=>{const c={};for(const k in map)c[k]=String(r[map[k]]??'').trim();if(c.client)out.push(c)})});
  if(!out.length){toast('No customer name column found. Export the customer list from Sage with a Customer Name or Account Name column, or rename that column to "Client" and import again.','e');return}
  const nw=out.filter(c=>!CLIENTS.find(x=>x.id===slug(c.client))).length;
  confirmBox(`Import ${out.length} clients from ${f.name}? ${nw} new, ${out.length-nw} existing will be updated.`,async()=>{let i=0;for(const c of out){const old=CLIENTS.find(x=>x.id===slug(c.client))||{};const m={...old};for(const k in c)if(c[k])m[k]=c[k];await saveClientRec(m);if(++i%20===0)toast('Importing… '+i)}renderClients();renderTabs();toast(out.length+' clients imported')})}catch(err){toast('Could not read file: '+(err.message||err))}});

/* ================= EXCEL HELPERS ================= */
const normH=h=>String(h??'').toLowerCase().replace(/[^a-z0-9%/]+/g,'');
async function readWb(f){if(!window.XLSX)throw new Error('Excel reader still loading — try again in a moment');return XLSX.read(await f.arrayBuffer(),{type:'array'})}
function sheetRows(ws,known){const a=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:true});let hi=0,best=-1;
 for(let i=0;i<Math.min(15,a.length);i++){const sc=a[i].filter(c=>known.includes(normH(c))).length;if(sc>best){best=sc;hi=i}}
 return {head:(a[hi]||[]).map(normH),data:a.slice(hi+1).filter(r=>r.some(c=>String(c).trim()!==''))}}
async function downloadXlsx(name,sheets){try{const wb=XLSX.utils.book_new();sheets.forEach(([n,aoa])=>{const ws=XLSX.utils.aoa_to_sheet(aoa);ws['!cols']=(aoa[0]||[]).map((h,i)=>({wch:i===1?44:Math.max(10,String(h).length+2)}));XLSX.utils.book_append_sheet(wb,ws,n.slice(0,31))});
 const buf=XLSX.write(wb,{type:'array',bookType:'xlsx'});await saveFile(name,new Blob([buf]))}catch(e){toast('Export failed: '+(e.message||e))}}
async function saveFile(name,data){let dl=null;try{dl=window.claude&&window.claude.use?await window.claude.use('downloads'):null}catch(e){}
 if(dl){try{await dl.save({filename:name,data});toast('Saved '+name)}catch(e){toast(e&&e.code==='declined'?'Download cancelled':'Download not available here ('+(e.code||e.message)+')')}return}
 const a=document.createElement('a');a.href=URL.createObjectURL(data instanceof Blob?data:new Blob([data]));a.download=name;document.body.appendChild(a);a.click();a.remove()}

/* ================= CALCULATOR HELPERS ================= */
const C=()=>S.calc[S.bu]||(S.calc[S.bu]=CALC[S.bu].init());
const getP=(o,p)=>p.split('.').reduce((a,k)=>a?.[k],o);
function setP(o,p,v){const ks=p.split('.'),last=ks.pop();const t=ks.reduce((a,k)=>a[k],o);t[last]=v}
const inp=(l,k,t='number',ext='')=>`<div class="f"><label>${l}</label><input type="${t}" data-c="${k}" value="${esc(getP(C(),k))}" ${ext}></div>`;
const sel=(l,k,opts,re=1)=>`<div class="f"><label>${l}</label><select data-c="${k}" ${re?'data-re="1"':''}>${opts.map(o=>{const[v,t]=Array.isArray(o)?o:[o,o];return `<option value="${esc(v)}" ${String(getP(C(),k))===String(v)?'selected':''}>${esc(t)}</option>`}).join('')}</select></div>`;
const pills=(k,opts)=>`<div class="pill-row">${opts.map(([v,t])=>`<button class="pill" data-pill="${k}" data-v="${v}" aria-pressed="${getP(C(),k)===v}">${t}</button>`).join('')}</div>`;
const card=(t,body,note='')=>`<div class="card"><div class="ch"><div class="ct">${t}</div><div class="cn">${note}</div></div><div class="cb">${body}</div></div>`;
const outBox=()=>`<div class="out" id="calcOut"></div><div class="row" style="margin-top:12px"><button class="btn btn-p" id="bPush">Push to BOQ</button><button class="btn btn-g" id="bClear" title="Reset this form without touching the BOQ">Clear form</button><span class="note" id="pushNote"></span></div>`;
const condSel=(k,opts)=>`<select data-c="${k}" data-re="1" aria-label="Condition">${opts.map(o=>`<option ${getP(C(),k)===o?'selected':''}>${o}</option>`).join('')}</select>`;
const opts=(sec,g)=>rows(sec).filter(r=>!g||r.g===g).map(r=>[r.k,r.l]);
const sum=a=>a.reduce((s,r)=>s+r[1],0);

/* ================= PIPING ESTIMATOR (spools) ================= */
const PIPE=(()=>{
const RHO=7.85e-6,PI=Math.PI;
const DNS=[15,20,25,32,40,50,65,80,100,125,150,200,250,300,350,400,450,500,600,700,750,800,900,1000];
const OD={15:21.3,20:26.7,25:33.4,32:42.2,40:48.3,50:60.3,65:73,80:88.9,100:114.3,125:141.3,150:168.3,200:219.1,250:273,300:323.8,350:355.6,400:406.4,450:457,500:508,600:610,700:711,750:762,800:813,900:914,1000:1016};
const INCH={15:.5,20:.75,25:1,32:1.25,40:1.5,50:2,65:2.5,80:3,100:4,125:5,150:6,200:8,250:10,300:12,350:14,400:16,450:18,500:20,600:24,700:28,750:30,800:32,900:36,1000:40};
const FR={.5:'½',.75:'¾',1.25:'1¼',1.5:'1½',2.5:'2½'};
const zz=(a,b)=>Object.fromEntries(DNS.slice(a,a+b.length).map((d,i)=>[d,b[i]]));
const S40=[2.77,2.87,3.38,3.56,3.68,3.91,5.16,5.49,6.02,6.55,7.11,8.18,9.27,10.31,11.13,12.7,14.27,15.09,17.48];
const S80=[3.73,3.91,4.55,4.85,5.08,5.54,7.01,7.62,8.56,9.53,10.97,12.7,15.09,17.48,19.05,21.44,23.83,26.19,30.96];
const WT={'10':zz(0,[2.11,2.11,2.77,2.77,2.77,2.77,3.05,3.05,3.05,3.4,3.4,3.76,4.19,4.57,6.35,6.35,6.35,6.35,6.35,7.92,7.92,7.92,7.92,9.53]),
 '20':zz(11,[6.35,6.35,6.35,7.92,7.92,7.92,9.53,9.53,12.7,12.7,12.7,12.7]),
 '40':zz(0,S40),'STD':zz(0,S40.slice(0,13).concat(Array(11).fill(9.53))),'80':zz(0,S80),'XS':zz(0,S80.slice(0,12).concat(Array(12).fill(12.7)))};
const SCHL={'10':'Sch 10','20':'Sch 20','40':'Sch 40','STD':'STD','80':'Sch 80','XS':'XS',W4_5:'SANS 719 · 4.5 mm',W6:'SANS 719 · 6.0 mm',W8:'SANS 719 · 8.0 mm',W10:'SANS 719 · 10 mm',W12:'SANS 719 · 12 mm',C:'Custom wall'};
// Flange data [OD, PCD, bolts, bolt dia, thickness] — approximate (EN 1092-1 based for SANS 1123), verify against supplier tables
const FL={
T1000:{15:[95,65,4,12,14],20:[105,75,4,12,14],25:[115,85,4,12,14],32:[140,100,4,16,16],40:[150,110,4,16,16],50:[165,125,4,16,16],65:[185,145,4,16,16],80:[200,160,8,16,18],100:[220,180,8,16,18],125:[250,210,8,16,18],150:[285,240,8,20,20],200:[340,295,8,20,22],250:[395,350,12,20,24],300:[445,400,12,20,24],350:[505,460,16,20,26],400:[565,515,16,24,28],450:[615,565,20,24,28],500:[670,620,20,24,30],600:[780,725,20,27,32],700:[895,840,24,27,36],800:[1015,950,24,30,38],900:[1115,1050,28,30,40],1000:[1230,1160,28,33,42]},
T1600:{15:[95,65,4,12,14],20:[105,75,4,12,16],25:[115,85,4,12,16],32:[140,100,4,16,18],40:[150,110,4,16,18],50:[165,125,4,16,18],65:[185,145,4,16,18],80:[200,160,8,16,20],100:[220,180,8,16,20],125:[250,210,8,16,22],150:[285,240,8,20,22],200:[340,295,12,20,24],250:[405,355,12,24,26],300:[460,410,12,24,28],350:[520,470,16,24,30],400:[580,525,16,27,32],450:[640,585,20,27,34],500:[715,650,20,30,36],600:[840,770,20,33,40],700:[910,840,24,33,42],800:[1025,950,24,36,46],900:[1125,1050,28,36,50],1000:[1255,1170,28,39,54]},
T2500:{15:[95,65,4,12,16],20:[105,75,4,12,18],25:[115,85,4,12,18],32:[140,100,4,16,20],40:[150,110,4,16,20],50:[165,125,4,16,20],65:[185,145,8,16,22],80:[200,160,8,16,24],100:[235,190,8,20,24],125:[270,220,8,24,26],150:[300,250,8,24,28],200:[360,310,12,24,30],250:[425,370,12,27,32],300:[485,430,16,27,34],350:[555,490,16,30,38],400:[620,550,16,33,40],450:[670,600,20,33,44],500:[730,660,20,33,46],600:[845,770,20,36,50]},
A150:{15:[89,60.3,4,12.7,11.2],20:[99,69.9,4,12.7,12.7],25:[108,79.4,4,12.7,14.2],32:[117,88.9,4,12.7,15.7],40:[127,98.4,4,12.7,17.5],50:[152,120.7,4,15.9,19.1],65:[178,139.7,4,15.9,22.4],80:[191,152.4,4,15.9,23.9],100:[229,190.5,8,15.9,23.9],125:[254,215.9,8,19.1,23.9],150:[279,241.3,8,19.1,25.4],200:[343,298.5,8,19.1,28.4],250:[406,362,12,22.2,30.2],300:[483,431.8,12,22.2,31.8],350:[533,476.3,12,25.4,35.1],400:[597,539.8,16,25.4,36.6],450:[635,577.9,16,28.6,39.6],500:[699,635,20,28.6,42.9],600:[813,749.3,20,31.8,47.8]}};
const RATL={T1000:'SANS 1123 T1000',T1600:'SANS 1123 T1600',T2500:'SANS 1123 T2500',A150:'ANSI B16.5 Cl150'};
const BIN={12.7:'½"',15.9:'⅝"',19.1:'¾"',22.2:'⅞"',25.4:'1"',28.6:'1⅛"',31.8:'1¼"'};
const boltL=m=>BIN[m]||('M'+m);
const ENDL={P:'Plain',S:'Fixed',W:'Weld-neck',L:'Loose',B:'Blind'};
const FTL={S:'Slip-on (fixed)',W:'Weld-neck',L:'Loose backing flange',C:'Collar ring (loose)',X:'Blind flange'};
const LINL={none:'None (paint only)',rub:'Rubber lined',cer:'Ceramic lined',epo:'Epoxy lined',hdg:'Hot-dip galvanised'};
const LINC={none:'var(--dark)',rub:'#2b2d30',cer:'#e8e1cf',epo:'#c9952e',hdg:'#b8c4cf'};
const TYPL={pipe:'Straight spool',bend:'Bend / elbow',mitre:'Mitre (lobster) bend',lateral:'Lateral (Y-piece)',sweep:'Sweep tee',tee:'T-piece (equal / reducing)',cross:'Cross',reducer:'Reducer',cap:'End cap'};
const TYPW={pipe:'pipe',bend:'bend',mitre:'bend',lateral:'lateral',sweep:'sweep',tee:'tee',cross:'cross',reducer:'reducer',cap:'cap'};
const PRE={'FBE-SL':['S','L','L'],'FBE-S':['S','S','S'],'FBE-L':['L','L','L'],'FBE-W':['W','W','W'],'FOE':['S','P','S'],'PE':['P','P','P']};
const PREL=[['FBE-SL','FBE: fixed one end, loose other'],['FBE-S','FBE: fixed both ends'],['FBE-L','FBE: loose both ends'],['FBE-W','FBE: weld-neck both ends'],['FOE','FOE: flanged one end, plain other'],['PE','Plain ends (no flanges)']];
const DEFSET={widths:'700,800,900,1000,1100,1200,1300,1340',lengths:'8,10,12',ov:25,trim:10,gap:5,sgR:1.15,sgC:3.6,sgE:1.6,zinc:0.61,collar:10,auto:6000,bath:7000,rub:'sc_m2',adh:'adh_chem',paint:'qd_m2'};
const LINED=['rub','cer','epo'];
const dnL=d=>`DN${d} (${FR[INCH[d]]||INCH[d]}")`;
const schOpts=d=>Object.keys(SCHL).filter(k=>k==='C'||(k[0]==='W'?d>=150:WT[k][d]));
const f0=n=>Math.round(num(n)).toLocaleString('en-ZA'),f1=n=>num(n).toLocaleString('en-ZA',{minimumFractionDigits:1,maximumFractionDigits:1}),f2=n=>num(n).toLocaleString('en-ZA',{minimumFractionDigits:2,maximumFractionDigits:2});
const fq=n=>{const x=num(n);return Math.abs(x-Math.round(x))<1e-9?String(Math.round(x)):x.toFixed(x<10?3:2).replace(/0+$/,'').replace(/\.$/,'')};
const POPEN=new Set();let prcSig='';
document.head.insertAdjacentHTML('beforeend',`<style>#estRoot .ppgrid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;margin-top:14px}@media(max-width:820px){#estRoot .ppgrid{grid-template-columns:minmax(0,1fr)}}#estRoot .pppic{background:var(--dark);border:1px solid var(--border)}#estRoot .pppic svg{display:block;width:100%;height:auto}#estRoot .pplg{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:10.5px;color:var(--muted2);padding:4px 10px 8px}#estRoot .pplg i{display:inline-block;width:12px;height:5px;margin-right:4px;vertical-align:middle}#estRoot .ppk{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}#estRoot .ppk div{background:var(--dark);border:1px solid var(--border);padding:6px 8px}#estRoot .ppk span{display:block;font-family:'IBM Plex Mono';font-size:9px;text-transform:uppercase;color:var(--muted)}#estRoot .ppk b{font-family:'IBM Plex Mono';font-size:13px;color:var(--text);font-weight:600}#estRoot .ppbig{background:var(--accentbg);border:1px solid var(--accent);padding:10px 12px;margin-bottom:8px;display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 14px}#estRoot .ppbig b{font-family:'Bebas Neue';font-size:34px;color:var(--accent);font-weight:400;line-height:1;font-variant-numeric:tabular-nums}#estRoot .ppbig span{font-size:11px;color:var(--muted2)}#estRoot .pph5{font-size:10px;letter-spacing:1px;color:var(--muted2);text-transform:uppercase;margin:14px 0 6px;font-family:'IBM Plex Mono'}#estRoot .ppwarn{color:var(--amber);font-size:11.5px;margin:8px 0 0 16px}#estRoot .ppwarn li{margin:2px 0}#estRoot .mk{all:unset;cursor:pointer;color:var(--accent);font-weight:700;display:inline-flex;gap:6px;align-items:center;min-height:32px;white-space:nowrap}#estRoot .mk:focus-visible{outline:2px solid var(--accent)}#estRoot .mk .chev{display:inline-block;transition:transform .15s;font-size:10px}#estRoot .mk[aria-expanded=true] .chev{transform:rotate(90deg)}#estRoot tr.ppd>td{background:var(--dark);padding:10px 12px}#estRoot .ppbd td,#estRoot .ppbd th{position:static}#estRoot .ppbd tr.tot td{border-top:1px solid var(--border2);font-weight:700;color:var(--accent)}#estRoot .ppchk{display:flex;align-items:center;gap:8px;min-height:38px;font-size:12px;color:var(--text);cursor:pointer}#estRoot .ppchk input{width:18px;height:18px;accent-color:var(--accent)}#estRoot .pptiles{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin-bottom:12px}@media(max-width:820px){#estRoot .pptiles{grid-template-columns:repeat(2,minmax(0,1fr))}}#estRoot .pptiles div{background:var(--dark);border:1px solid var(--border);padding:9px 10px}#estRoot .pptiles span{display:block;font-family:'IBM Plex Mono';font-size:9.5px;text-transform:uppercase;color:var(--muted)}#estRoot .pptiles b{display:block;font-family:'Bebas Neue';font-weight:400;font-size:24px;color:var(--text);line-height:1.1}#estRoot .pptiles small{font-size:10.5px;color:var(--muted2)}#estRoot .pptiles .hl{border-color:var(--accent);background:var(--accentbg)}#estRoot .pptiles .hl b{color:var(--accent)}#estRoot .pproll{background:var(--dark);border:1px solid var(--border);padding:8px;margin-top:10px}#estRoot .pproll svg{display:block;width:100%;height:auto}#estRoot .ppel{font:700 12px 'IBM Plex Sans',sans-serif;fill:var(--muted2)}#estRoot .ppdm{font:600 13px 'IBM Plex Sans',sans-serif;fill:var(--text)}
</style>`);

/* ---- geometry ---- */
function pp(dn,sch,cwt){dn=+dn;const od=OD[dn];let t=sch==='C'?+cwt:(String(sch)[0]==='W'?+String(sch).slice(1).replace('_','.'):(WT[sch]||{})[dn]);if(!t||t<=0)t=WT.STD[dn]||9.53;return{dn,od,t,id:od-2*t}}
function flange(dn,rat,ft,q,set){const r=(FL[rat]||{})[dn];if(!r)return{err:`No ${RATL[rat]} flange data for DN${dn}`};
 const [D,PCD,n,M,T]=r,h=M+(M<=24?2:3),G=PCD-h,holes=n*PI/4*h*h,parts=[];let kg=0,paint=0,face=0,wd=0,gF=G;
 const slip=()=>{const k=(PI/4*(D*D-(q.od+2)**2)-holes)*T*RHO;parts.push(['S',k]);kg+=k;paint+=PI*D*T+PI/4*(D*D-q.od**2)+PI/4*(D*D-G*G);face+=PI/4*(G*G-q.id**2);wd+=2};
 if(ft==='S')slip();
 else if(ft==='W'){const k=(PI/4*(D*D-q.od**2)-holes)*T*RHO+PI*(q.od+1.5*q.t)*1.5*q.t*T*RHO;parts.push(['W',k]);kg+=k;paint+=PI*D*T+PI/4*(D*D-q.od**2)+PI/4*(D*D-G*G)+PI*(q.od+3*q.t)*T;face+=PI/4*(G*G-q.id**2);wd+=2}
 else if(ft==='L'){const Dc=G-4,Tc=Math.max(num(set.collar),q.t),kb=(PI/4*(D*D-(q.od+4)**2)-holes)*T*RHO,kc=PI/4*(Dc*Dc-q.od**2)*Tc*RHO;parts.push(['L',kb],['C',kc]);kg+=kb+kc;paint+=PI*D*T+2*PI/4*(D*D-(q.od+4)**2)+PI*Dc*Tc+PI/4*(Dc*Dc-q.od**2);face+=PI/4*(Dc*Dc-q.id**2);wd+=2;gF=Dc}
 else if(ft==='B'){slip();const k=(PI/4*D*D-holes)*T*RHO;parts.push(['X',k]);kg+=k;paint+=PI*D*T+PI/4*D*D;face+=PI/4*G*G}
 return{kg,paint,face,wd,parts,n,M,G:gF}}
const pk=it=>it.sch==='C'?'C'+(+it.cwt):it.sch;
const pKey=(dn,it)=>`P|${dn}|${pk(it)}`,fKey=(rat,dn,pt)=>`F|${rat}|${dn}|${pt}`;
const prc=k=>{const r=rrow('pipe',k);return r?num(r.v):0};
function labelOf(k){const a=String(k).split('|');if(a[0]==='P'){const sc=a[2];return `Pipe DN${a[1]} ${sc[0]==='C'?'custom wall '+sc.slice(1)+' mm':(SCHL[sc]||sc)}`}if(a[0]==='F')return `${RATL[a[1]]||a[1]} DN${a[2]} ${(FTL[a[3]]||a[3]).toLowerCase()}`;return k}
function setPr(k,v){if(!RATESET.pipe)RATESET.pipe=[];let r=rrow('pipe',k);if(!r){r={k,l:labelOf(k),u:k[0]==='P'?'R/m':'R/ea',v:0,ph:false,g:k[0]==='P'?'Pipe':'Flange'};RATESET.pipe.push(r)}r.v=v;r.ph=false;clearTimeout(setPr.t);setPr.t=setTimeout(()=>saveSection('pipe'),800)}
const endOf=(it,k)=>k==='A'?it.eA:k==='B'?it.eB:it.eC;
function calc(it,set){
 const p=pp(it.dn,it.sch,it.cwt),w=[],C=d=>PI*d,ov=num(set.ov),t=it.type,pcs=[],ends=[],mats={};
 let kg=0,out=0,inn=0,wdi=0,wn=0,maxL=0;
 const tube=(q,L)=>{L=Math.max(0,L);mats[q.dn]=(mats[q.dn]||0)+L;kg+=PI/4*(q.od**2-q.id**2)*L*RHO;out+=C(q.od)*L;inn+=C(q.id)*L};
 const hole=(r,b,k)=>{kg-=PI/4*b.id**2*k*r.t*RHO;out-=PI/4*b.od**2*k;inn-=PI/4*b.id**2*k};
 const b=pp(it.bdn||it.dn,it.sch,it.cwt);
 if(t==='pipe'){const L=num(it.len);tube(p,L);pcs.push([C(p.id)+ov,L]);maxL=L;ends.push(['A',p],['B',p])}
 else if(t==='bend'||t==='mitre'){const R0=it.rf==='c'?num(it.rc):num(it.rf)*INCH[p.dn]*25.4,th=num(it.ang)*PI/180,tg=t==='bend'?num(it.tan):0;tube(p,R0*th+2*tg);pcs.push([C(p.id)+ov,(R0+p.id/2)*th+2*tg]);maxL=2*R0*Math.sin(th/2)+2*tg+R0*(1-Math.cos(th/2));
  if(t==='mitre'){wn+=2*num(it.seg);wdi+=2*num(it.seg)*PI*p.od}ends.push(['A',p],['B',p]);if(it.lin==='cer'&&R0<3*INCH[p.dn]*25.4)w.push('Ceramic in a bend under 3D: check the tile fit with the liner.')}
 else if(t==='tee'||t==='cross'){const run=num(it.run),eff=Math.max(0,num(it.bh)-p.od/2),nb=t==='cross'?2:1;tube(p,run);pcs.push([C(p.id)+ov,run]);for(let i=0;i<nb;i++){tube(b,eff);hole(p,b,1);wn++;wdi+=PI*b.od;pcs.push([C(b.id)+ov,eff+50])}maxL=Math.max(run,2*num(it.bh));ends.push(['A',p],['B',p],['C',b]);if(nb>1)ends.push(['D',b])}
 else if(t==='lateral'){const run=num(it.run),a=num(it.lat)*PI/180,eff=Math.max(0,num(it.bh)-(p.od/2)/Math.sin(a));tube(p,run);tube(b,eff);hole(p,b,1/Math.sin(a));wn++;wdi+=PI*b.od/Math.sin(a);pcs.push([C(p.id)+ov,run],[C(b.id)+ov,eff+80]);maxL=run;ends.push(['A',p],['B',p],['C',b])}
 else if(t==='sweep'){const run=num(it.run),Rs=1.5*INCH[b.dn]*25.4,st=Math.max(0,num(it.bh)-Rs);tube(p,run);tube(b,PI/2*Rs+st);hole(p,b,1.6);wn++;wdi+=PI*b.od*1.3;pcs.push([C(p.id)+ov,run],[C(b.id)+ov,(Rs+b.id/2)*PI/2+st]);maxL=run;ends.push(['A',p],['B',p],['C',b])}
 else if(t==='reducer'){const q=pp(it.sdn,it.sch,it.cwt),L=num(it.rl),so=Math.hypot(L,(p.od-q.od)/2),si=Math.hypot(L,(p.id-q.id)/2),ao=PI*(p.od+q.od)/2*so,ai=PI*(p.id+q.id)/2*si;out+=ao;inn+=ai;kg+=(ao+ai)/2*p.t*RHO;mats[p.dn]=(mats[p.dn]||0)+((ao+ai)/2*p.t)/(PI/4*(p.od**2-p.id**2));pcs.push([C(p.id)+ov,si+20]);maxL=L;ends.push(['A',p],['B',q])}
 else if(t==='cap'){const SF=38,ao=1.084*p.od**2+C(p.od)*SF,ai=1.084*p.id**2+C(p.id)*SF;out+=ao;inn+=ai;kg+=(ao+ai)/2*p.t*RHO;mats[p.dn]=(mats[p.dn]||0)+((ao+ai)/2*p.t)/(PI/4*(p.od**2-p.id**2));pcs.push([1.15*p.id+ov,1.15*p.id+ov]);maxL=p.od/4+SF;ends.push(['A',p])}
 const pipeKg=kg;let fp=0,ff=0,fkg=0,nEnds=0;const fl=[],bolts=[];const turn=it.turn&&LINED.includes(it.lin);
 for(const [k,q] of ends){const ft=endOf(it,k);if(ft==='P'||!ft)continue;const f=flange(q.dn,it.rat,ft,q,set);if(f.err){w.push(f.err);continue}
  nEnds++;fkg+=f.kg;fp+=f.paint;ff+=f.face;wn+=f.wd;wdi+=f.wd*PI*q.od;for(const [pt,pk2] of f.parts)fl.push({rat:it.rat,dn:q.dn,pt,kg:pk2});bolts.push({rat:it.rat,dn:q.dn,n:f.n,M:f.M});
  if(turn&&it.lin==='rub'){const sd=f.G+20;pcs.push([sd,sd])}}
 kg+=fkg;const m2=x=>x/1e6,lin=it.lin,lt=num(it.lt);
 const paintA=it.paint?m2(out+fp):0,linA=LINED.includes(lin)?m2(inn+(turn?ff:0)):0,galvA=lin==='hdg'?m2(out+inn+fp+ff):0;
 const linKg=lin==='rub'?linA*lt*num(set.sgR):lin==='cer'?linA*lt*num(set.sgC):lin==='epo'?linA*lt*num(set.sgE):lin==='hdg'?galvA*num(set.zinc):0;
 if(lin==='rub'&&p.dn<50)w.push('DN'+p.dn+' is very small to rubber-line: check with the liner.');
 if(lin==='cer'&&p.dn<100)w.push('Ceramic lining under DN100 is not practical.');
 if(['rub','epo'].includes(lin)&&maxL>num(set.auto))w.push(`Length ≈${f0(maxL)} mm is over the autoclave limit (${f0(set.auto)} mm).`);
 if(lin==='hdg'&&maxL>num(set.bath))w.push(`Length ≈${f0(maxL)} mm is over the galvanising bath (${f0(set.bath)} mm): double dip or split it.`);
 if(lin!=='none'&&ends.some(([k])=>endOf(it,k)==='P'))w.push(lin==='hdg'?'Plain end on an HDG item: welding afterwards burns the zinc.':'Lined item with a plain end: it can\'t be welded after lining.');
 /* ---- price build-up ---- */
 const B=[],miss=[],pkeys=[],fit=t!=='pipe'&&num(it.fitR)>0;
 if(fit)B.push({l:'Bought-in fitting',q:1,u:'ea',r:num(it.fitR)});
 else for(const [dn,L] of Object.entries(mats)){const k=pKey(dn,it),v=prc(k);pkeys.push([k,labelOf(k)+' (R/m)']);if(!v)miss.push('pipe DN'+dn);B.push({l:labelOf(k),q:L/1000,u:'m',r:v,k})}
 const fc={};fl.forEach(f=>{const k=fKey(f.rat,f.dn,f.pt);fc[k]=(fc[k]||0)+1});
 for(const [k,n] of Object.entries(fc)){const v=prc(k),a=k.split('|');pkeys.push([k,`DN${a[2]} ${(FTL[a[3]]||'').toLowerCase()} (R each)`]);if(!v)miss.push(FTL[a[3]]+' DN'+a[2]);B.push({l:labelOf(k),q:n,u:'ea',r:v,k})}
 if(wn)B.push({l:`Welding — ${wn} welds`,q:wdi/1000,u:'m',r:rate('pipe','weld_m')});
 const apply=rate('cp','apply_hm2')*rate('cp','paint_hr');
 if(lin==='rub')B.push({l:`Rubber lining ${fq(lt)} mm — ${(rrow('wear',set.rub)||{l:'rubber'}).l}`,q:linA,u:'m²',r:rate('wear',set.rub)*lt/6+rate('wear','blast_m2')+rate('wear',set.adh)+rate('wear','rub_lab_m2')});
 if(lin==='cer')B.push({l:'Ceramic lining incl. blasting',q:linA,u:'m²',r:rate('wear','cer_m2')+rate('wear','blast_m2')});
 if(lin==='epo')B.push({l:'Epoxy lining incl. blast & apply',q:linA,u:'m²',r:rate('cp','ep_m2')+apply});
 if(lin==='hdg')B.push({l:'Hot-dip galvanising (black steel mass)',q:kg,u:'kg',r:rate('cp','hdg_kg')});
 if(paintA>0)B.push({l:`Paint outside — ${(rrow('cp',set.paint)||{l:'paint'}).l} incl. blast & apply`,q:paintA,u:'m²',r:rate('cp',set.paint)+apply});
 if(num(it.lab)>0)B.push({l:'Labour',q:1,u:'ea',r:num(it.lab)});
 B.forEach(x=>x.amt=num(x.q)*num(x.r));const price=B.reduce((s,x)=>s+x.amt,0);
 return{p,b,kg,pipeKg,fkg,paintA,linA,galvA,linKg,outA:m2(out),inA:m2(inn),faceA:m2(ff),fl,bolts,nEnds,wdi:wdi/1000,wn,pcs:lin==='rub'?pcs:[],w,maxL,B,price,miss,pkeys}}
function pdesc(it){const s=`DN${it.dn} ${SCHL[it.sch]||it.sch}${it.sch==='C'?' '+it.cwt+' mm':''}`;let d=TYPL[it.type];
 if(it.type==='bend')d=`${it.ang}° bend, ${it.rf==='c'?'R'+it.rc:it.rf+'D'}`;else if(it.type==='mitre')d=`${it.ang}° lobster bend, ${it.seg} seg`;
 else if(it.type==='pipe')d=`straight spool ${f0(it.len)} mm`;else if(['tee','cross','lateral','sweep'].includes(it.type))d=`${it.type==='lateral'?it.lat+'° lateral':it.type==='tee'?'tee':it.type==='cross'?'cross':'sweep tee'} × DN${it.bdn}`;
 else if(it.type==='reducer')d=`${String(it.rt).toLowerCase()} reducer × DN${it.sdn}`;else if(it.type==='cap')d='end cap';
 const l=it.lin==='none'?'':` · ${LINL[it.lin].replace(' lined','')}${LINED.includes(it.lin)?' '+it.lt+' mm':''}`;return `${s} ${d}${l}`}
function pends(it){const k=['A'];if(it.type!=='cap')k.push('B');if(['tee','lateral','sweep','cross'].includes(it.type))k.push('C');return k.map(x=>x+' '+ENDL[endOf(it,x)]).join(' · ')+' · '+(RATL[it.rat]||'')}

/* ---- state ---- */
function defCur(){return {mark:'SP-01',qty:1,type:'pipe',dn:300,sch:'STD',cwt:8,len:6000,rf:'1.5',rc:600,ang:90,tan:0,seg:3,run:0,bdn:300,bh:0,lat:45,sdn:250,rt:'Concentric',rl:0,preset:'FBE-SL',rat:'T1000',eA:'S',eB:'L',eC:'L',lin:'rub',lt:10,turn:true,paint:true,lab:0,fitR:0}}
function init(){return {cur:defCur(),items:[],set:{...DEFSET},edit:null}}
function norm(c){if(!c.cur||!Array.isArray(c.items)){const n=init();Object.keys(c).forEach(k=>delete c[k]);Object.assign(c,n)}c.set={...DEFSET,...(c.set||{})};return c}
const items=()=>{const c=S.calc&&S.calc.pipe;return c&&Array.isArray(c.items)?norm(c):null};
function defaults(it){const od=OD[+it.dn],t=it.type,r=v=>Math.round(v/10)*10;
 if(t==='tee'||t==='cross'){it.run=r(od*1.6+100);it.bh=r(od*.8+100)}
 if(t==='lateral'){it.run=r(od*3+200);it.bh=r(od*2+150)}
 if(t==='sweep'){it.run=r(od*2.2+200);it.bh=r(od*1.2+150)}
 if(t==='reducer'){const so=OD[+it.sdn]||od*.7;it.rl=r(Math.max(100,1.5*(od-so)+60))}}
function onChange(k,c){norm(c);const it=c.cur;
 if(k==='cur.dn'){const d=+it.dn,o=schOpts(d);if(!o.includes(it.sch))it.sch=o.includes('STD')?'STD':o[0];if(+it.bdn>d||!it.bdn)it.bdn=d;const sm=DNS.filter(x=>x<d);if(!(+it.sdn<d))it.sdn=sm[sm.length-1]||d;defaults(it)}
 if(k==='cur.type'||k==='cur.sdn')defaults(it);
 if(k==='cur.preset'){const [a,b2,cc]=PRE[it.preset]||PRE['FBE-SL'];it.eA=a;it.eB=b2;it.eC=cc}
 if(k==='cur.lin'){it.lt={rub:10,cer:12,epo:0.5}[it.lin]||it.lt;it.turn=it.lin==='rub'||it.lin==='epo';it.paint=it.lin!=='hdg'}}

/* ---- sketch ---- */
function sketch(it,r){
 const lc=LINC[it.lin],wd=d=>Math.max(11,Math.min(38,7+Math.sqrt(d)*1.35)),W=wd(+it.dn),Wb=wd(+(it.bdn||it.dn));
 const paths=[],fls=[],lbl=[];const P2=(d,w)=>paths.push([d,w]);
 const end=(x,y,dx,dy,w,ft,k)=>{fls.push([x,y,dx,dy,w,ft]);lbl.push(`<text x="${(x+dx*24).toFixed(1)}" y="${(y+dy*24+4).toFixed(1)}" text-anchor="middle" class="ppel">${k}</text>`)};
 const t=it.type;let dim='',body='';
 if(t==='pipe'){P2('M40 115H300',W);end(40,115,-1,0,W,it.eA,'A');end(300,115,1,0,W,it.eB,'B');dim=`L = ${f0(it.len)} mm`}
 else if(t==='bend'||t==='mitre'){const th=Math.min(180,num(it.ang)||90)*PI/180,R0=120*(th>2?.6:1),x0=80,y0=195,cx=x0+R0,cy=y0-12,ex=cx-R0*Math.cos(th),ey=cy-R0*Math.sin(th),dx=Math.sin(th),dy=-Math.cos(th);
  let d=`M${x0} ${y0}L${x0} ${cy}`;if(t==='bend')d+=`A${R0} ${R0} 0 0 1 ${ex.toFixed(1)} ${ey.toFixed(1)}`;else{const n=num(it.seg)||3;for(let i=1;i<n;i++){const a2=th*i/n,rr=R0/Math.cos(th/n/2);d+=`L${(cx-rr*Math.cos(a2)).toFixed(1)} ${(cy-rr*Math.sin(a2)).toFixed(1)}`}d+=`L${ex.toFixed(1)} ${ey.toFixed(1)}`}
  d+=`L${(ex+dx*16).toFixed(1)} ${(ey+dy*16).toFixed(1)}`;P2(d,W);end(x0,y0,0,1,W,it.eA,'A');end(ex+dx*16,ey+dy*16,dx,dy,W,it.eB,'B');
  dim=`R ${it.rf==='c'?f0(it.rc):f0(num(it.rf)*INCH[+it.dn]*25.4)} mm · ${it.ang}°${t==='mitre'?' · '+it.seg+' segments':''}`}
 else if(t==='tee'||t==='cross'){const y=t==='cross'?115:150,bl=t==='cross'?75:95;P2(`M40 ${y}H300`,W);P2(`M170 ${y}V${y-bl}`,Wb);end(40,y,-1,0,W,it.eA,'A');end(300,y,1,0,W,it.eB,'B');end(170,y-bl,0,-1,Wb,it.eC,'C');if(t==='cross'){P2(`M170 ${y}V${y+bl}`,Wb);end(170,y+bl,0,1,Wb,it.eC,'D')}dim=`DN${it.dn} × DN${it.bdn}`}
 else if(t==='lateral'){const a=num(it.lat)*PI/180,x=130,y=165,L=130,ex=x+L*Math.cos(a),ey=y-L*Math.sin(a);P2('M30 165H310',W);P2(`M${x} ${y}L${ex.toFixed(1)} ${ey.toFixed(1)}`,Wb);end(30,y,-1,0,W,it.eA,'A');end(310,y,1,0,W,it.eB,'B');end(ex,ey,Math.cos(a),-Math.sin(a),Wb,it.eC,'C');dim=`${it.lat}° · DN${it.dn} × DN${it.bdn}`}
 else if(t==='sweep'){P2('M30 160H310',W);P2('M110 160Q190 160 190 85V45',Wb);end(30,160,-1,0,W,it.eA,'A');end(310,160,1,0,W,it.eB,'B');end(190,45,0,-1,Wb,it.eC,'C');dim=`Sweep DN${it.dn} × DN${it.bdn}`}
 const layer=k=>paths.map(([d,w])=>`<path d="${d}" fill="none" stroke="${k===0?'#8e9ba8':k===1?lc:'var(--dark)'}" stroke-width="${k===0?w:k===1?w-5:(it.lin==='none'?w-6:w-10)}" stroke-linejoin="round"/>`).join('');
 body=layer(0)+layer(1)+layer(2);
 if(t==='reducer'){const h1=W*1.7,h2=Math.max(10,h1*(OD[+it.sdn]||1)/OD[+it.dn]),x1=90,x2=250,y=115,sh=it.rt==='Eccentric'?(h1-h2)/2:0;
  const poly=i=>`${x1},${y-h1/2+i} ${x2},${y-h2/2+sh+i} ${x2},${y+h2/2+sh-i} ${x1},${y+h1/2-i}`;
  body=`<path d="M40 ${y}H${x1}" stroke="#8e9ba8" stroke-width="${h1}"/><path d="M${x2} ${y+sh}H300" stroke="#8e9ba8" stroke-width="${h2}"/><polygon points="${poly(0)}" fill="#8e9ba8"/><path d="M40 ${y}H${x1}" stroke="${lc}" stroke-width="${h1-5}"/><path d="M${x2} ${y+sh}H300" stroke="${lc}" stroke-width="${Math.max(2,h2-5)}"/><polygon points="${poly(2.5)}" fill="${lc}"/><path d="M40 ${y}H${x1}" stroke="var(--dark)" stroke-width="${h1-10}"/><path d="M${x2} ${y+sh}H300" stroke="var(--dark)" stroke-width="${Math.max(1,h2-10)}"/><polygon points="${poly(5)}" fill="var(--dark)"/>`;
  end(40,y,-1,0,h1,it.eA,'A');end(300,y+sh,1,0,h2,it.eB,'B');dim=`${it.rt} DN${it.dn} × DN${it.sdn} · L ${f0(it.rl)}`}
 if(t==='cap'){const h=W*2.2,y=115;body=`<path d="M90 ${y}H190" stroke="#8e9ba8" stroke-width="${h}"/><path d="M190 ${y-h/2}A${h*.5} ${h/2} 0 0 1 190 ${y+h/2}Z" fill="#8e9ba8"/><path d="M90 ${y}H190" stroke="${lc}" stroke-width="${h-5}"/><path d="M190 ${y-h/2+2.5}A${h*.5-2.5} ${h/2-2.5} 0 0 1 190 ${y+h/2-2.5}Z" fill="${lc}"/><path d="M90 ${y}H190" stroke="var(--dark)" stroke-width="${h-10}"/><path d="M190 ${y-h/2+5}A${h*.5-5} ${h/2-5} 0 0 1 190 ${y+h/2-5}Z" fill="var(--dark)"/>`;end(90,y,-1,0,h,it.eA,'A');dim=`2:1 ellipsoidal cap DN${it.dn}`}
 const fsvg=fls.map(([x,y,dx,dy,w,ft])=>{if(ft==='P'||!ft)return'';const nx=-dy,ny=dx,hh=w/2+11,ln=(o,c2,sw,hl)=>`<line x1="${(x+dx*o+nx*hl).toFixed(1)}" y1="${(y+dy*o+ny*hl).toFixed(1)}" x2="${(x+dx*o-nx*hl).toFixed(1)}" y2="${(y+dy*o-ny*hl).toFixed(1)}" stroke="${c2}" stroke-width="${sw}"/>`;
  if(ft==='L')return ln(-2,'var(--accent)',4,w/2+4)+ln(3,'#d9a530',8,hh);let s=ln(-1,'var(--accent)',8,hh);if(ft==='W')s+=ln(-8,'var(--accent)',5,w/2+5);if(ft==='B')s+=ln(8,'var(--text)',6,hh);return s}).join('');
 return `<g transform="translate(0,30)">${body}${fsvg}${lbl.join('')}</g><text x="12" y="22" class="ppdm">${esc(dim)}</text><text x="12" y="40" class="ppel" style="font-weight:600">${esc(`OD ${f1(r.p.od)} · wall ${f2(r.p.t)} · ID ${f1(r.p.id)} mm`)}</text>`}

/* ---- builder pieces ---- */
function prcHtml(r){prcSig=r.pkeys.map(x=>x[0]).join(',');return r.pkeys.map(([k,l])=>`<div class="f"><label>${esc(l)}</label><input type="number" min="0" step="any" inputmode="decimal" data-pk="${esc(k)}" value="${prc(k)||''}" placeholder="Enter price"></div>`).join('')}
function resHtml(it,r){const q=Math.max(1,num(it.qty));const fc={};r.fl.forEach(f=>fc[f.pt]=(fc[f.pt]||0)+1);const fs=Object.entries(fc).map(([k,v])=>`${v}× ${FTL[k]}`).join(', ')||'None';
 return `<div class="ppbig"><b>${R(r.price)}</b><span>price each${q>1?` · ${R(r.price*q)} for ${q}`:''} · direct cost before opex &amp; margin</span></div>
 <div class="ppk"><div><span>Black steel (galv basis)</span><b>${f1(r.kg)} kg</b></div><div><span>Pipe / fitting</span><b>${f1(r.pipeKg)} kg</b></div><div><span>Flanges</span><b>${f1(r.fkg)} kg</b></div><div><span>Paint, outside</span><b>${f2(r.paintA)} m²</b></div><div><span>${it.lin==='hdg'?'Galv area':'Lining area'}</span><b>${f2(it.lin==='hdg'?r.galvA:r.linA)} m²</b></div><div><span>Welding</span><b>${r.wn} · ${f1(r.wdi)} m</b></div></div>
 <div class="note" style="margin-top:6px">Flanges: ${esc(fs)}</div>
 <table class="ppbd" style="margin-top:8px">${r.B.map(x=>`<tr><td>${esc(x.l)}</td><td class="n">${fq(x.q)} ${esc(x.u)} × ${R(x.r)}</td><td class="n">${R(x.amt)}</td></tr>`).join('')}<tr class="tot"><td>Price each</td><td></td><td class="n">${R(r.price)}</td></tr></table>
 ${r.w.length||r.miss.length?`<ul class="ppwarn">${r.w.map(x=>`<li>${esc(x)}</li>`).join('')}${r.miss.length?`<li>No price yet for ${esc(r.miss.join(', '))} — enter it in the price boxes above.</li>`:''}</ul>`:''}`}
const chk=(l,k)=>`<div class="f"><label>&nbsp;</label><label class="ppchk"><input type="checkbox" data-c="${k}" ${getP(C(),k)?'checked':''}> ${l}</label></div>`;
function builder(c){const it=c.cur,r=calc(it,c.set),ty=it.type,isB=['tee','cross','lateral','sweep'].includes(ty),endO=Object.entries(ENDL);
 let dims='';
 if(ty==='pipe')dims+=inp('Length (mm)','cur.len');
 if(ty==='bend'||ty==='mitre')dims+=sel('Bend radius','cur.rf',[['1','Short radius 1D'],['1.5','Long radius 1.5D'],['3','3D'],['5','5D'],['c','Custom radius']])+(it.rf==='c'?inp('Radius (mm)','cur.rc'):'')+inp('Angle (°)','cur.ang')+(ty==='bend'?inp('Tangent each end (mm)','cur.tan'):sel('Segments (2 welds each)','cur.seg',[2,3,4,5,6]));
 if(isB)dims+=inp('Run length (mm)','cur.run')+sel('Branch size','cur.bdn',DNS.filter(x=>x<=+it.dn).map(x=>[x,dnL(x)]))+inp('Branch, centre to face (mm)','cur.bh')+(ty==='lateral'?sel('Lateral angle (°)','cur.lat',[30,45,60]):'');
 if(ty==='reducer')dims+=sel('Small end','cur.sdn',DNS.filter(x=>x<+it.dn).map(x=>[x,dnL(x)]))+sel('Reducer type','cur.rt',['Concentric','Eccentric'])+inp('Length (mm)','cur.rl');
 if(ty==='cap')dims+='<p class="note">2:1 ellipsoidal head with 38 mm straight flange.</p>';
 const ends=sel('End A','cur.eA',endO)+(ty!=='cap'?sel('End B','cur.eB',endO):'')+(isB?sel('Branch end(s)','cur.eC',endO):'');
 const lin=sel('Lining / coating','cur.lin',Object.entries(LINL))+(LINED.includes(it.lin)?inp('Lining thickness (mm)','cur.lt','number','step="0.1"')+chk('Lining over flange faces','cur.turn'):'')+chk('Paint outside','cur.paint');
 return card(c.edit?'Edit spool '+esc(it.mark):'Spool builder',`<div class="grid g4">${inp('Mark / spool no.','cur.mark','text')}${inp('Quantity','cur.qty','number','min="1" step="1"')}${sel('Item','cur.type',Object.entries(TYPL))}${sel('Pipe size','cur.dn',DNS.map(x=>[x,dnL(x)]))}${sel('Schedule / wall','cur.sch',schOpts(+it.dn).map(k=>[k,SCHL[k]]))}${it.sch==='C'?inp('Custom wall (mm)','cur.cwt','number','step="0.1"'):''}</div>
 <div class="pph5">Dimensions</div><div class="grid g4">${dims}</div>
 <div class="pph5">Flanges (2 welds each, inside and outside)</div><div class="grid g4">${sel('End arrangement','cur.preset',PREL)}${sel('Flange rating','cur.rat',Object.entries(RATL))}${ends}</div>
 <div class="pph5">Lining and coating</div><div class="grid g4">${lin}</div>
 <div class="pph5">Pricing — prices you enter are saved to Rate Library › Piping and reused on every spool</div><div class="grid g4">${inp('Labour per item (R)','cur.lab')}${ty!=='pipe'?inp('Bought-in fitting, R each (optional)','cur.fitR'):''}</div><div class="grid g4" id="ppPrc" style="margin-top:10px">${prcHtml(r)}</div>
 <div class="ppgrid"><div class="pppic"><svg id="ppPic" viewBox="0 0 340 262" role="img" aria-label="Sketch of the selected item">${sketch(it,r)}</svg><div class="pplg"><span><i style="background:var(--accent)"></i>Fixed flange</span><span><i style="background:#d9a530"></i>Loose flange</span><span><i style="background:#8e9ba8"></i>Steel</span>${it.lin!=='none'?`<span><i style="background:${LINC[it.lin]};outline:1px solid var(--border2)"></i>${esc(LINL[it.lin])}</span>`:''}</div></div><div id="ppRes">${resHtml(it,r)}</div></div>
 <div class="row" style="margin-top:12px"><button class="btn btn-p" data-pa="add">${c.edit?'Update spool':'Add spool to estimate'}</button>${c.edit?'<button class="btn btn-g" data-pa="cancel">Cancel edit</button>':''}<button class="btn btn-g" data-pa="reset">Reset form</button></div>`,'Size → item → flanges → lining → price')}
function rfqMap(){const m={};((S.rfq&&S.rfq.lines)||[]).forEach(l=>{if(l.kind==='spool'&&l.sp)m[l.sp]=l.no});return m}
function bdHtml(it,r,q){return `<table class="ppbd"><thead><tr><th>Cost item</th><th class="n">Qty</th><th>Unit</th><th class="n">Rate</th><th class="n">Amount each</th>${q>1?`<th class="n">× ${q}</th>`:''}</tr></thead><tbody>${r.B.map(x=>`<tr><td>${esc(x.l)}${x.k&&!x.r?' <span class="badge b-ph">price it</span>':''}</td><td class="n">${fq(x.q)}</td><td>${esc(x.u)}</td><td class="n">${R(x.r)}</td><td class="n">${R(x.amt)}</td>${q>1?`<td class="n">${R(x.amt*q)}</td>`:''}</tr>`).join('')}
 <tr class="tot"><td colspan="4">Spool total</td><td class="n">${R(r.price)}</td>${q>1?`<td class="n">${R(r.price*q)}</td>`:''}</tr></tbody></table>
 <p class="note" style="margin-top:6px">Black steel ${f1(r.kg)} kg each (galv basis) · paint ${f2(r.paintA)} m² · ${it.lin==='hdg'?'galv '+f2(r.galvA):'lining '+f2(r.linA)} m²${r.linKg?' · lining/zinc '+f1(r.linKg)+' kg':''} · ${r.wn} welds ${f1(r.wdi)} m · ${r.nEnds} flanged ends · sell each after opex &amp; margin ${R(r.price*mk('pipe'))}</p>${r.w.length?`<ul class="ppwarn">${r.w.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}`}
function estHtml(c){const L=c.items;if(!L.length)return card('Piping estimate',`<p class="empty">No spools yet. Build one above and tap “Add spool to estimate”. Each spool becomes one line in the BOQ and pricing ladder, or is priced into a Tender / RFQ line.</p>`);
 const lk=rfqMap();let tc=0,n=0;const body=L.map(it=>{const r=calc(it,c.set),q=Math.max(1,num(it.qty)),o=POPEN.has(it.id);tc+=r.price*q;n+=q;
  return `<tr><td><button class="mk" data-pa="tog" data-id="${it.id}" aria-expanded="${o}"><span class="chev" aria-hidden="true">▶</span>${esc(it.mark)}</button></td><td style="min-width:220px">${esc(pdesc(it))}${r.w.length||r.miss.length?' <span class="badge b-ph">check</span>':''}<div class="note">${esc(pends(it))}</div></td><td class="n">${q}</td><td class="n">${f1(r.kg)}</td><td class="n">${f2(r.paintA*q)}</td><td class="n">${f2((it.lin==='hdg'?r.galvA:r.linA)*q)}</td><td class="n">${R(r.price)}</td><td class="n"><b>${R(r.price*q)}</b></td><td>${lk[it.id]?`<span class="badge b-new">RFQ ${esc(lk[it.id])}</span>`:'<span class="badge b-ok">BOQ</span>'}</td><td class="n" style="white-space:nowrap"><button class="btn btn-g btn-sm" data-pa="ed" data-id="${it.id}">Edit</button> <button class="btn btn-g btn-sm" data-pa="dup" data-id="${it.id}">Copy</button> <button class="x" data-pa="del" data-id="${it.id}" aria-label="Delete spool">✕</button></td></tr>${o?`<tr class="ppd"><td></td><td colspan="9">${bdHtml(it,r,q)}</td></tr>`:''}`}).join('');
 return card('Piping estimate — '+L.length+' line'+(L.length>1?'s':'')+', '+n+' items',`<div class="tw" style="max-height:none"><table><thead><tr><th>Mark</th><th>Description</th><th class="n">Qty</th><th class="n">kg each</th><th class="n">Paint m²</th><th class="n">Lining m²</th><th class="n">Rate each</th><th class="n">Total</th><th>Priced in</th><th></th></tr></thead><tbody>${body}
 <tr class="tot"><td colspan="7"><b>Direct cost</b></td><td class="n"><b>${R(tc)}</b></td><td colspan="2"></td></tr><tr><td colspan="7">Sell after Piping opex &amp; margin (×${mk('pipe').toFixed(3)})</td><td class="n">${R(tc*mk('pipe'))}</td><td colspan="2"></td></tr></tbody></table></div>
 <p class="note" style="margin-top:8px">Tap a mark to open its cost build-up. Spools marked BOQ flow straight into the BOQ and pricing ladder; spools linked to a Tender / RFQ line are priced there instead, in the client's order.</p>
 <div class="row" style="margin-top:10px"><button class="btn btn-p btn-sm" data-pa="rfq">Send rates to Tender / RFQ</button><button class="btn btn-g btn-sm" data-pa="clr">Clear all spools</button></div>`,'Rates are direct cost; opex &amp; margin are added per business unit')}
function totHtml(c){if(!c.items.length)return'';const T={kg:0,paint:0,lin:{},galvA:0,galvKg:0,zinc:0,wn:0,wm:0,wr:0,fl:{},bolts:{},price:0};
 c.items.forEach(it=>{const r=calc(it,c.set),q=Math.max(1,num(it.qty));T.kg+=r.kg*q;T.paint+=r.paintA*q;T.wn+=r.wn*q;T.wm+=r.wdi*q;T.price+=r.price*q;
  if(LINED.includes(it.lin)){const k=`${LINL[it.lin].replace(' lined','')} ${it.lt} mm`;T.lin[k]=(T.lin[k]||0)+r.linA*q}
  if(it.lin==='hdg'){T.galvA+=r.galvA*q;T.galvKg+=r.kg*q;T.zinc+=r.linKg*q}
  r.fl.forEach(f=>{const k=fKey(f.rat,f.dn,f.pt);T.fl[k]=T.fl[k]||{...f,q:0,k};T.fl[k].q+=q});r.bolts.forEach(b2=>{const k=b2.rat+'|'+b2.dn;T.bolts[k]=T.bolts[k]||{...b2,ends:0};T.bolts[k].ends+=q})});
 const lt=Object.values(T.lin).reduce((a,b2)=>a+b2,0),wr=T.wm*rate('pipe','weld_m');
 const fl=Object.values(T.fl).sort((a,b2)=>a.dn-b2.dn||a.pt.localeCompare(b2.pt)),bl=Object.values(T.bolts).sort((a,b2)=>a.dn-b2.dn);
 return card('Piping totals &amp; flange schedule',`<div class="pptiles"><div class="hl"><span>Direct cost</span><b>${R(T.price)}</b><small>before opex &amp; margin</small></div><div><span>Black steel (galv basis)</span><b>${f0(T.kg)} kg</b><small>${f2(T.kg/1000)} t before lining</small></div><div><span>Paint, outside</span><b>${f1(T.paint)} m²</b><small>items marked paint</small></div><div><span>Lining area</span><b>${f1(lt)} m²</b><small>${esc(Object.entries(T.lin).map(([k,v])=>k+': '+f1(v)).join(' · ')||'no lined items')}</small></div><div><span>Welding</span><b>${R(wr)}</b><small>${f0(T.wn)} welds · ${f1(T.wm)} m @ ${R(rate('pipe','weld_m'))}/m</small></div></div>
 <div class="grid g2"><div class="tw" style="max-height:none"><table><thead><tr><th>Flange</th><th class="n">Qty</th><th class="n">kg each</th><th class="n">R each</th><th class="n">R total</th></tr></thead><tbody>${fl.map(f=>`<tr><td>${esc(labelOf(f.k))}</td><td class="n">${f.q}</td><td class="n">${f1(f.kg)}</td><td class="n${prc(f.k)?'':' ph'}">${R(prc(f.k))}</td><td class="n">${R(prc(f.k)*f.q)}</td></tr>`).join('')||'<tr><td colspan="5" class="empty">No flanges</td></tr>'}</tbody></table></div>
 <div class="tw" style="max-height:none"><table><thead><tr><th>Quantities</th><th class="n">Amount</th></tr></thead><tbody>${T.galvA?`<tr><td>HDG black steel mass</td><td class="n">${f0(T.galvKg)} kg</td></tr><tr><td>HDG area (in + out)</td><td class="n">${f2(T.galvA)} m²</td></tr><tr><td>Zinc pick-up</td><td class="n">${f0(T.zinc)} kg</td></tr>`:''}${bl.map(b2=>{const j=Math.ceil(b2.ends/2);return `<tr><td>DN${b2.dn} ${esc(RATL[b2.rat])}: ${j} joints</td><td class="n">${j*b2.n} × ${esc(boltL(b2.M))} bolts · ${j} gaskets</td></tr>`}).join('')}</tbody></table></div></div>
 <p class="note" style="margin-top:8px">Flange masses are approximate: SANS 1123 dimensions are based on EN 1092-1 PN10 / 16 / 25. Bolt sets and gaskets are one per two flanged ends.</p>`)}

/* ---- rubber roll optimiser ---- */
function insert(b2,r){let best=null,bs=1e18,bl=1e18;
 for(const f of b2.free)for(const [w,h,rot] of [[r.w,r.h,0],[r.h,r.w,1]])if(w<=f.w&&h<=f.h){const ss=Math.min(f.w-w,f.h-h),ls=Math.max(f.w-w,f.h-h);if(ss<bs||(ss===bs&&ls<bl)){bs=ss;bl=ls;best={x:f.x,y:f.y,w,h,rot}}}
 if(!best)return false;const nf=[];
 for(const f of b2.free){if(best.x>=f.x+f.w||best.x+best.w<=f.x||best.y>=f.y+f.h||best.y+best.h<=f.y){nf.push(f);continue}
  if(best.x>f.x)nf.push({x:f.x,y:f.y,w:best.x-f.x,h:f.h});if(best.x+best.w<f.x+f.w)nf.push({x:best.x+best.w,y:f.y,w:f.x+f.w-best.x-best.w,h:f.h});
  if(best.y>f.y)nf.push({x:f.x,y:f.y,w:f.w,h:best.y-f.y});if(best.y+best.h<f.y+f.h)nf.push({x:f.x,y:best.y+best.h,w:f.w,h:f.y+f.h-best.y-best.h})}
 const ins=(a,c2)=>a.x>=c2.x&&a.y>=c2.y&&a.x+a.w<=c2.x+c2.w&&a.y+a.h<=c2.y+c2.h;
 b2.free=nf.filter((a,i)=>!nf.some((c2,j)=>j!==i&&ins(a,c2)&&(j<i||!ins(c2,a))));b2.used.push({...best,tag:r.tag});return true}
function pack(pcs,W,Lm,set){const g=num(set.gap),ov=num(set.ov),Wu=W-2*num(set.trim),H=Lm*1000,rects=[];let joints=0,area=0;
 const fits=(x,y)=>(x+g<=Wu&&y+g<=H)||(y+g<=Wu&&x+g<=H);
 for(const p of pcs){let done=false;
  for(let m=1;m<=4&&!done;m++)for(let k=1;k<=24&&!done;k++){const a=k===1?p.a:(p.a-ov)/k+ov,b2=p.b/m;if(fits(a,b2)){for(let i=0;i<k*m;i++){rects.push({w:a+g,h:b2+g,tag:p.tag});area+=a*b2}joints+=(k-1)+(m-1);done=true}}
  if(!done)return null}
 if(rects.length>600)return null;
 rects.sort((x,y)=>Math.max(y.w,y.h)-Math.max(x.w,x.h)||y.w*y.h-x.w*x.h);
 const bins=[];for(const r of rects){if(!bins.some(b2=>insert(b2,r))){const b2={free:[{x:0,y:0,w:Wu,h:H}],used:[]};bins.push(b2);if(!insert(b2,r))return null}}
 const last=bins.length?Math.max(...bins[bins.length-1].used.map(u=>u.y+u.h)):0,bought=bins.length*W*H;
 return{W,Lm,H,bins,rolls:bins.length,bought:bought/1e6,used:area/1e6,waste:(bought-area)/1e6,pct:bought?100*(bought-area)/bought:0,joints,last:last/1000,cutTo:((bins.length-1)*W*H+W*last)/1e6}}
function rollSvg(r,set){const sc=1000/r.H,rh=r.W*sc,gap=14,n=Math.min(r.rolls,6),Hh=n*(rh+gap)+6,pal=['#29ABE2','#2E74B5','#5fc0e8','#d9a530','#8fd0ef','#25a85a'];const tags=[...new Set(r.bins.flatMap(b2=>b2.used.map(u=>u.tag)))];
 return `<svg viewBox="0 0 1060 ${Hh}" role="img" aria-label="Cutting layout on the recommended rolls">${r.bins.slice(0,n).map((b2,i)=>{const y0=i*(rh+gap)+3,tr=num(set.trim)*sc;
  return `<rect x="40" y="${y0}" width="1000" height="${rh}" fill="var(--panel)" stroke="var(--border2)"/><text x="4" y="${y0+rh/2+5}" style="font:700 14px 'IBM Plex Mono';fill:var(--muted2)">R${i+1}</text>`+b2.used.map(u=>`<rect x="${(40+u.y*sc).toFixed(1)}" y="${(y0+tr+u.x*sc).toFixed(1)}" width="${Math.max(1,(u.h-num(set.gap))*sc).toFixed(1)}" height="${Math.max(1,(u.w-num(set.gap))*sc).toFixed(1)}" fill="${pal[tags.indexOf(u.tag)%pal.length]}" opacity=".85"/>`).join('')}).join('')}</svg>
 <div class="note">Roll length runs left to right, width top to bottom. Colours group pieces by mark: ${tags.slice(0,10).map((t2,i)=>`<span style="color:${pal[i%pal.length]};font-weight:700">■</span> ${esc(t2)}`).join(' ')}${r.rolls>n?` · showing ${n} of ${r.rolls} rolls`:''}</div>`}
function rubHtml(c){const G={};c.items.forEach(it=>{if(it.lin!=='rub')return;const r=calc(it,c.set),q=Math.max(1,num(it.qty)),th=num(it.lt);(G[th]=G[th]||[]);for(let i=0;i<q;i++)r.pcs.forEach(p=>G[th].push({a:p[0],b:p[1],tag:it.mark}))});
 const ths=Object.keys(G);if(!ths.length)return'';
 const Ws=String(c.set.widths).split(/[ ,;]+/).map(Number).filter(x=>x>100),Ls=String(c.set.lengths).split(/[ ,;]+/).map(Number).filter(x=>x>0);
 return card('Rubber roll optimiser',`<p class="note">Each rubber-lined spool is opened out into cut pieces (bore circumference + overlap × length, plus flange-face pieces) and nested on every roll size you stock. The size with the least off-cut is recommended; wide bores are split into strips.</p>${ths.map(th=>{const pcs=G[th],res=[];for(const W of Ws)for(const L of Ls){const r=pack(pcs,W,L,c.set);if(r)res.push(r)}
  res.sort((a,b2)=>a.waste-b2.waste||a.rolls-b2.rolls||a.joints-b2.joints);const best=res[0];
  if(!best)return `<div class="pph5">${th} mm rubber</div><p class="ppwarn">No roll size fits these pieces. Add wider or longer rolls in Piping settings.</p>`;
  return `<div class="pph5">${th} mm rubber · ${pcs.length} pieces · ${f1(best.used)} m² net incl. overlaps</div><p style="font-size:13px"><b style="color:var(--accent)">Order ${best.rolls} × ${best.W} mm × ${best.Lm} m</b> (${f1(best.bought)} m²) — ${f1(best.waste)} m² off-cut, ${f1(best.pct)}%.${best.rolls>1||best.last<best.Lm?` Last roll used to ${f1(best.last)} m; cut to length you buy ${f1(best.cutTo)} m².`:''}</p>
  <div class="tw" style="max-height:none;margin-top:8px"><table><thead><tr><th>Roll size</th><th class="n">Rolls</th><th class="n">Bought m²</th><th class="n">Off-cut m²</th><th class="n">Waste</th><th class="n">Joints</th><th class="n">Last roll used</th></tr></thead><tbody>${res.slice(0,6).map((r,i)=>`<tr${i?'':' style="background:var(--accentbg)"'}><td>${r.W} mm × ${r.Lm} m${i?'':' <span class="badge b-new">order this</span>'}</td><td class="n">${r.rolls}</td><td class="n">${f1(r.bought)}</td><td class="n">${f1(r.waste)}</td><td class="n">${f1(r.pct)}%</td><td class="n">${r.joints}</td><td class="n">${f1(r.last)} m</td></tr>`).join('')}</tbody></table></div><div class="pproll">${rollSvg(best,c.set)}</div>`}).join('')}`)}
function setHtml(c){const n=(l,k,ext='')=>inp(l,'set.'+k,'number','step="any" '+ext),tx=(l,k)=>inp(l,'set.'+k,'text');
 return `<details class="card" style="padding:0"><summary class="ch" style="cursor:pointer;list-style:none"><div class="ct">Piping settings</div><div class="cn">Rubber rolls, densities, galvanising, lining &amp; paint rates used</div></summary><div class="cb"><div class="grid g4">${tx('Rubber roll widths (mm)','widths')}${tx('Rubber roll lengths (m)','lengths')}${n('Rubber overlap per seam (mm)','ov')}${n('Roll edge trim each side (mm)','trim')}${n('Cutting gap between pieces (mm)','gap')}${n('Rubber density (SG)','sgR')}${n('Ceramic density incl. adhesive (SG)','sgC')}${n('Epoxy density (SG)','sgE')}${n('Zinc coating (kg/m²)','zinc')}${n('Loose-flange collar thickness (mm)','collar')}${n('Max length for autoclave (mm)','auto')}${n('Galvanising bath length (mm)','bath')}${sel('Rubber for lining (Wear rates)','set.rub',opts('wear','Rubber'))}${sel('Adhesive','set.adh',opts('wear','Adhesive'))}${sel('Paint system (outside)','set.paint',opts('cp','System'))}</div>
 <p class="note" style="margin-top:8px">Rates come from the shared Rate Library: welding R/m and pipe / flange prices under Piping; rubber (per 6 mm base, scaled by thickness) + blasting + adhesive + lining labour, and ceramic, under Wear Protection; paint, epoxy, application hours and galvanising R/kg under Corrosion Protection.</p></div></details>`}

/* ---- public ---- */
function form(c){norm(c);return builder(c)+'<div id="ppRest">'+rest(c)+'</div>'+setHtml(c)}
const rest=c=>estHtml(c)+totHtml(c)+rubHtml(c);
function refreshRest(){const el=document.getElementById('ppRest');if(el)el.innerHTML=rest(norm(C()))}
function live(){const c=norm(C()),r=calc(c.cur,c.set);const pic=document.getElementById('ppPic');if(pic)pic.innerHTML=sketch(c.cur,r);const rs=document.getElementById('ppRes');if(rs)rs.innerHTML=resHtml(c.cur,r);
 const pe=document.getElementById('ppPrc');if(pe&&r.pkeys.map(x=>x[0]).join(',')!==prcSig)pe.innerHTML=prcHtml(r)}
function sync(){const c=items();if(!c||!c.items.length)return;const lk=rfqMap();c.items.forEach(it=>{if(lk[it.id])return;const r=calc(it,c.set);S.lines.push({id:'pp_'+it.id,pp:1,bu:'pipe',desc:it.mark+' — '+pdesc(it)+' ('+pends(it)+')',qty:Math.max(1,num(it.qty)),unit:'ea',cost:+r.price.toFixed(2)})})}
function costOf(id){const c=items();if(!c||!id)return 0;const it=c.items.find(x=>x.id===id);return it?calc(it,c.set).price:0}
const escRe=s=>String(s).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function match(l,used){const c=items();if(!c||!c.items.length)return '';used=used||new Set();const t=[l.no,l.desc,l.ref,l.spec,l.qtyText,l.descRaw].join(' ').toLowerCase();const free=c.items.filter(x=>!used.has(x.id));
 let it=free.find(x=>x.mark&&new RegExp('(^|[^a-z0-9])'+escRe(String(x.mark).toLowerCase())+'([^a-z0-9]|$)').test(t));
 if(!it){const dn=t.match(/dn\s*(\d{2,4})/)||t.match(/(\d{2,4})\s*nb/);if(dn)it=free.find(x=>String(x.dn)===dn[1]&&t.includes(TYPW[x.type]))||free.find(x=>String(x.dn)===dn[1])}
 return it?it.id:''}
function rfqCells(l){const c=items(),L=c?c.items:[];return `<td colspan="3"><select data-rl="${l.id}" data-f="sp" aria-label="Spool" style="min-width:240px"><option value="">— choose spool —</option>${L.map(it=>`<option value="${it.id}" ${it.id===l.sp?'selected':''}>${esc(it.mark)} — ${esc(pdesc(it))} — ${R(calc(it,c.set).price)}</option>`).join('')}</select><div class="note">${L.length?'Rate = spool price each from Estimate › Piping':'No spools yet — build them under Estimate › Piping'}</div></td><td class="n">${R(costOf(l.sp))}</td>`}
function sendRfq(c){if(!S.rfq){toast('Import the client RFQ on the Tender / RFQ tab first, then send again');return}if(!c.items.length){toast('Add spools first');return}
 let n=0;const used=new Set();S.rfq.lines.forEach(l=>{if(l.kind==='spool'&&l.sp&&c.items.find(x=>x.id===l.sp))used.add(l.sp)});
 S.rfq.lines.forEach(l=>{if(l.kind==='fab'||(l.kind==='spool'&&used.has(l.sp)))return;const id=match(l,used);if(id){l.kind='spool';l.bu='pipe';l.sp=id;used.add(id);n++}});
 save();S.tab='rfq';renderAll();window.scrollTo({top:0});toast(n?n+' RFQ line'+(n>1?'s':'')+' now priced from piping spools':'No RFQ line matched a spool mark or size — set "Priced as: Piping spool" on the line and pick the spool')}
function estGroup(){const c=items();if(!c||!c.items.length)return null;const rows=[];c.items.forEach(it=>{const r=calc(it,c.set),q=Math.max(1,num(it.qty));rows.push([`${it.mark} × ${q} — ${pdesc(it)}`,r.price*q]);r.B.forEach(x=>rows.push([`      ${x.l}: ${fq(x.q)} ${x.u} @ ${R(x.r)}${q>1?' × '+q:''}`,x.amt*q]))});
 const ls=S.lines.filter(l=>l.pp);return {id:'pp',cat:'Piping spools',desc:'Piping spools',qty:c.items.length+' lines',coat:'',scope:'',rows,ls,n:ls.length,cost:ls.reduce((s,l)=>s+num(l.qty)*num(l.cost),0),sell:ls.reduce((s,l)=>s+lc(l).sell,0)}}
function ensureRates(){if(!RATESET.pipe)RATESET.pipe=[];if(!rrow('pipe','weld_m'))RATESET.pipe.unshift({k:'weld_m',l:'Welding per metre of weld (2 welds per flange, 2 per lobster segment)',u:'R/m',v:350,ph:false,g:'Labour'})}
const pane=document.getElementById('pane-est');
pane.addEventListener('click',e=>{const t=e.target.closest('[data-pa]');if(!t||S.bu!=='pipe')return;const c=norm(C()),a=t.dataset.pa,id=t.dataset.id,i=c.items.findIndex(x=>x.id===id);
 if(a==='add'){const it=JSON.parse(JSON.stringify(c.cur));it.qty=Math.max(1,num(it.qty)||1);if(!String(it.mark||'').trim()){toast('Enter a mark / spool number');return}
  if(c.edit){const j=c.items.findIndex(x=>x.id===c.edit);if(j>=0)c.items[j]={...it,id:c.edit};c.edit=null;toast('Spool '+it.mark+' updated')}
  else{it.id=uid();c.items.push(it);toast(it.mark+' added to the piping estimate');const m=String(c.cur.mark).match(/^(.*?)(\d+)$/);if(m)c.cur.mark=m[1]+String(+m[2]+1).padStart(m[2].length,'0')}}
 else if(a==='cancel')c.edit=null;
 else if(a==='reset'){c.cur=defCur();c.edit=null}
 else if(a==='tog'){POPEN.has(id)?POPEN.delete(id):POPEN.add(id)}
 else if(a==='ed'&&i>=0){c.cur=JSON.parse(JSON.stringify(c.items[i]));delete c.cur.id;c.edit=id;save();renderCalc();window.scrollTo({top:0,behavior:'smooth'});return}
 else if(a==='dup'&&i>=0)c.items.splice(i+1,0,{...JSON.parse(JSON.stringify(c.items[i])),id:uid()});
 else if(a==='del'&&i>=0){const it=c.items[i];confirmBox('Delete spool '+it.mark+'?',async()=>{c.items=c.items.filter(x=>x.id!==it.id);if(S.rfq)S.rfq.lines.forEach(l=>{if(l.sp===it.id)l.sp=''});save();renderCalc();renderSide();renderTabs()});return}
 else if(a==='clr'){confirmBox('Remove all '+c.items.length+' spools from the piping estimate?',async()=>{c.items=[];c.edit=null;save();renderCalc();renderSide();renderTabs()});return}
 else if(a==='rfq'){sendRfq(c);return}
 else return;
 save();renderCalc();renderSide();renderTabs()});
pane.addEventListener('input',e=>{const k=e.target.dataset.pk;if(!k||S.bu!=='pipe')return;setPr(k,num(e.target.value));live();renderSide()});
pane.addEventListener('change',e=>{if(S.bu!=='pipe')return;const el=e.target;if(el.dataset.pk||(el.dataset.c&&!el.dataset.re&&/^set\./.test(el.dataset.c))){save();live();refreshRest();renderSide()}});
return {calc:{init,form,run:()=>({rows:[],lines:[]})},live,onChange,sync,costOf,match,rfqCells,estGroup,ensureRates,norm};
})();

/* ---- extra supply units ---- */
function supCalc(sec,lab){return {init:()=>({desc:'',rk:'',qty:1,unit:'ea',cost:0}),
 form:c=>card(lab,`<div class="grid g4">${sel('Rate item','rk',[['','— manual price —'],...rows(sec).map(r=>[r.k,r.l])])}${inp('Description','desc','text')}${inp('Quantity','qty')}${c.rk?'':inp('Unit','unit','text')+inp('Unit cost (R)','cost')}</div>${outBox()}`,'Supplier price; item rates under Rate Library › '+SEC[sec].n),
 run:c=>{const r=c.rk?rrow(sec,c.rk):null,u=r?num(r.v):num(c.cost),q=num(c.qty),d=c.desc||(r?r.l:lab);return {rows:[[d,u*q]],lines:q>0?[{desc:d,qty:q,unit:r?r.u:c.unit,cost:u}]:[]}}}}
const PLATE={init:()=>({desc:'',grade:'s355',t:10,l:2500,w:1200,qty:1,cutm:0}),
 form:c=>card('Steel plate',`<div class="grid g4">${inp('Description','desc','text')}${sel('Grade','grade',opts('plates','Plate'))}${inp('Thickness (mm)','t')}${inp('Length (mm)','l')}${inp('Width (mm)','w')}${inp('Quantity','qty')}${inp('Laser / profile cutting (m, all plates)','cutm')}</div>${outBox()}`,'Mass = L × W × t × 7.85 kg/dm³ · rates under Rate Library › Steel Plates'),
 run:c=>{const r=rrow('plates',c.grade)||rows('plates').find(x=>x.g==='Plate')||{v:0,l:'Plate'},kg=num(c.l)*num(c.w)*num(c.t)*7.85e-6,q=num(c.qty),cr=rate('plates','cut_m')*num(c.cutm);
  const rs=[[r.l+' — '+kg.toFixed(1)+' kg × '+q,num(r.v)*kg*q]];if(cr)rs.push(['Cutting '+num(c.cutm)+' m',cr]);
  return {rows:rs,lines:q>0?[{desc:(c.desc?c.desc+' — ':'')+r.l+' '+num(c.t)+' mm, '+num(c.l)+' × '+num(c.w)+' mm ('+kg.toFixed(1)+' kg each)',qty:q,unit:'ea',cost:+(num(r.v)*kg+cr/q).toFixed(2)}]:[]}}};

/* ================= PUMP & MOTOR STRIP & QUOTE v6 (exploded views) ================= */
/* ================= EXPLODED VIEW RENDERER (original drawings, 3D-shaded) ================= */
const EV=(()=>{
const K=0.34; // ellipse ratio for faces
const COND={OK:'#25a85a',W:'#d9a530',R:'#e0533f',RC:'#9b6bdf',M:'#ff2d55',NA:'#6a7c8d'};
const PAL={blue:['#4f8fe6','#1f5fbf','#0f3577'],orange:['#f5b56a','#d9853a','#8f4f16'],steel:['#f1f4f7','#aab4bf','#5c6670'],dark:['#6b7280','#3a3f47','#1c1f24'],rubber:['#5b5f66','#2c2f34','#141619'],copper:['#f2b27a','#c26b2f','#7a3c12'],black:['#4a4d52','#222428','#0d0e10']};
const defs=uid=>`<defs>${Object.entries(PAL).map(([k,[a,b,c]])=>`<linearGradient id="${uid}${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".45" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient><radialGradient id="${uid}${k}F" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`).join('')}<filter id="${uid}sh" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="6" stdDeviation="5" flood-opacity=".28"/></filter></defs>`;
function make(uid){
 const st=(c)=>c?{s:COND[c]||'#0b1a33',w:c?2.6:.7}:{s:'#0b1a33',w:.7};
 const f=(n,p)=>`url(#${uid}${p}${n})`;
 // cylinder along +x from x0 to x1, radius r, centre y=cy
 const body=(x0,x1,r,cy,col,s)=>{const rx=K*r;return `<path d="M${x0} ${cy-r}L${x1} ${cy-r}A${rx} ${r} 0 0 1 ${x1} ${cy+r}L${x0} ${cy+r}A${rx} ${r} 0 0 1 ${x0} ${cy-r}Z" fill="${f('',col)}" stroke="${s.s}" stroke-width="${s.w}"/>`};
 const face=(x,r,cy,col,s,ri)=>{const rx=K*r;if(!ri)return `<ellipse cx="${x}" cy="${cy}" rx="${rx}" ry="${r}" fill="${f('F',col)}" stroke="${s.s}" stroke-width="${s.w}"/>`;
  return `<path fill-rule="evenodd" d="M${x} ${cy-r}A${rx} ${r} 0 1 1 ${x} ${cy+r}A${rx} ${r} 0 1 1 ${x} ${cy-r}ZM${x} ${cy-ri}A${K*ri} ${ri} 0 1 0 ${x} ${cy+ri}A${K*ri} ${ri} 0 1 0 ${x} ${cy-ri}Z" fill="${f('F',col)}" stroke="${s.s}" stroke-width="${s.w}"/><path d="M${x} ${cy-ri}A${K*ri} ${ri} 0 0 0 ${x} ${cy+ri}" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="${ri*.18}"/>`};
 const P={
  cyl:(o,s)=>body(o.x,o.x+o.l,o.r,o.y||0,o.c,s)+face(o.x+o.l,o.r,o.y||0,o.c,s,o.ri),
  ring:(o,s)=>body(o.x,o.x+o.l,o.r,o.y||0,o.c,s)+face(o.x+o.l,o.r,o.y||0,o.c,s,o.ri||o.r*.62),
  pack:(o,s)=>[0,1,2,3].map(i=>body(o.x+i*o.l/4,o.x+i*o.l/4+o.l/5,o.r,0,'black',s)+face(o.x+i*o.l/4+o.l/5,o.r,0,'black',s,o.r*.7)).join(''),
  spring:(o,s)=>{let d='';const n=7;for(let i=0;i<=n*2;i++){const x=o.x+i*o.l/(n*2),y=(i%2?1:-1)*o.r;d+=(i?'L':'M')+x.toFixed(1)+' '+y}return `<path d="${d}" fill="none" stroke="${s.w>1?s.s:'#1c1f24'}" stroke-width="5" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#9aa4ae" stroke-width="2.2"/>`},
  disc:(o,s)=>{let h=body(o.x,o.x+o.l,o.r,0,o.c,s)+face(o.x+o.l,o.r,0,o.c,s,o.ri);if(o.holes){for(let i=0;i<o.holes;i++){const a=i/o.holes*Math.PI*2+.4,R=o.r*.82;h+=`<ellipse cx="${(o.x+o.l+K*R*Math.cos(a)).toFixed(1)}" cy="${(R*Math.sin(a)).toFixed(1)}" rx="${K*o.r*.07}" ry="${o.r*.07}" fill="#0b1a33" opacity=".7"/>`}}if(o.lugs){for(let i=0;i<o.lugs;i++){const a=i/o.lugs*Math.PI*2+Math.PI/o.lugs,R=o.r*1.08;h=`<ellipse cx="${(o.x+o.l*.5+K*R*Math.cos(a)).toFixed(1)}" cy="${(R*Math.sin(a)).toFixed(1)}" rx="${K*o.r*.16}" ry="${o.r*.16}" fill="${f('',o.c)}" stroke="${s.s}" stroke-width="${s.w}"/>`+h}}return h},
  imp:(o,s)=>{const x=o.x+o.l,rx=K*o.r;let h=body(o.x,x,o.r,0,o.c,s)+face(x,o.r,0,o.c,s);const n=o.vanes||5;for(let i=0;i<n;i++){let d='';for(let t=0;t<=8;t++){const rr=o.r*(.28+.66*t/8),a=i/n*Math.PI*2+t*.09;d+=(t?'L':'M')+(x+K*rr*Math.cos(a)).toFixed(1)+' '+(rr*Math.sin(a)).toFixed(1)}h+=`<path d="${d}" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="${o.r*.13}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${PAL[o.c][0]}" stroke-width="${o.r*.06}" stroke-linecap="round"/>`}
   return h+`<ellipse cx="${x}" cy="0" rx="${rx*.26}" ry="${o.r*.26}" fill="${f('F','steel')}" stroke="${s.s}" stroke-width="${s.w}"/>`},
  fan:(o,s)=>{const x=o.x+o.l;let h=face(x,o.r*.3,0,o.c,s);const n=o.vanes||8;for(let i=0;i<n;i++){const a=i/n*Math.PI*2;h+=`<path d="M${(x+K*o.r*.3*Math.cos(a)).toFixed(1)} ${(o.r*.3*Math.sin(a)).toFixed(1)}L${(x+K*o.r*Math.cos(a)).toFixed(1)} ${(o.r*Math.sin(a)).toFixed(1)}L${(x+K*o.r*Math.cos(a+.38)).toFixed(1)} ${(o.r*Math.sin(a+.38)).toFixed(1)}L${(x+K*o.r*.3*Math.cos(a+.3)).toFixed(1)} ${(o.r*.3*Math.sin(a+.3)).toFixed(1)}Z" fill="${f('F',o.c)}" stroke="${s.s}" stroke-width="${s.w}"/>`}return h},
  volute:(o,s)=>{const pw=o.r*.42,px=o.x+o.l*.38;return `<path d="M${px-pw/2} ${-o.r*.6}L${px-pw/2} ${-o.r-o.r*.55}L${px+pw/2} ${-o.r-o.r*.55}L${px+pw/2} ${-o.r*.6}Z" fill="${f('',o.c)}" stroke="${s.s}" stroke-width="${s.w}"/><ellipse cx="${px}" cy="${-o.r-o.r*.55}" rx="${pw/2}" ry="${pw*.22}" fill="${f('F',o.c)}" stroke="${s.s}" stroke-width="${s.w}"/><ellipse cx="${px}" cy="${-o.r-o.r*.55}" rx="${pw/2*.62}" ry="${pw*.14}" fill="#141619"/>`+body(o.x,o.x+o.l,o.r,0,o.c,s)+face(o.x+o.l,o.r,0,o.c,s,o.ri||o.r*.45)},
  fins:(o,s)=>{let h=body(o.x,o.x+o.l,o.r,0,o.c,s);for(let i=-4;i<=4;i++){const y=i/5*o.r;h+=`<line x1="${o.x+6}" y1="${y.toFixed(1)}" x2="${o.x+o.l-2}" y2="${y.toFixed(1)}" stroke="rgba(0,0,0,.35)" stroke-width="2.2"/><line x1="${o.x+6}" y1="${(y-1.6).toFixed(1)}" x2="${o.x+o.l-2}" y2="${(y-1.6).toFixed(1)}" stroke="rgba(255,255,255,.18)" stroke-width="1"/>`}return h+face(o.x+o.l,o.r,0,o.c,s,o.ri)},
  rotor:(o,s)=>{let h=body(o.x,o.x+o.l,o.r,0,o.c,s);for(let i=1;i<14;i++){const x=o.x+i*o.l/14;h+=`<path d="M${x} ${-o.r}A${K*o.r} ${o.r} 0 0 1 ${x} ${o.r}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="1.2"/>`}return h+face(o.x+o.l,o.r,0,o.c,s,o.ri)},
  grille:(o,s)=>{let h=body(o.x,o.x+o.l,o.r,0,o.c,s)+face(o.x+o.l,o.r,0,o.c,s);const x=o.x+o.l;for(let R=o.r*.25;R<o.r*.92;R+=o.r*.16)for(let a=0;a<Math.PI*2;a+=.42/(R/o.r)){h+=`<ellipse cx="${(x+K*R*Math.cos(a)).toFixed(1)}" cy="${(R*Math.sin(a)).toFixed(1)}" rx="${(K*o.r*.035).toFixed(1)}" ry="${(o.r*.035).toFixed(1)}" fill="#0b1a33"/>`}return h},
  base:(o,s)=>{const t=o.y,x0=o.x,x1=o.x+o.l,h=o.h,d=o.d||40;return `<path d="M${x0} ${t}L${x1} ${t}L${x1+d*.35} ${t+h}L${x0-d*.35} ${t+h}Z" fill="${f('',o.c)}" stroke="${s.s}" stroke-width="${s.w}"/><path d="M${x1} ${t}L${x1+d} ${t-d*.4}L${x1+d+d*.35} ${t+h-d*.4}L${x1+d*.35} ${t+h}Z" fill="${PAL[o.c][2]}" stroke="${s.s}" stroke-width="${s.w}"/><path d="M${x0+18} ${t+h*.35}L${x1-18} ${t+h*.35}L${x1-10} ${t+h-8}L${x0+10} ${t+h-8}Z" fill="#0b1a33" opacity=".55"/>`},
  box:(o,s)=>{const x=o.x,y=o.y,w=o.w,h=o.h,d=o.d||w*.45;return `<path d="M${x} ${y}L${x+d*.9} ${y-d*.5}L${x+w+d*.9} ${y-d*.5}L${x+w} ${y}Z" fill="${PAL[o.c][0]}" stroke="${s.s}" stroke-width="${s.w}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f('',o.c)}" stroke="${s.s}" stroke-width="${s.w}"/><path d="M${x+w} ${y}L${x+w+d*.9} ${y-d*.5}L${x+w+d*.9} ${y+h-d*.5}L${x+w} ${y+h}Z" fill="${PAL[o.c][2]}" stroke="${s.s}" stroke-width="${s.w}"/>`},
  vcyl:(o,s)=>{const rx=o.r,ry=o.r*K*1.1;return `<path d="M${o.x-rx} ${o.y}L${o.x-rx} ${o.y+o.h}A${rx} ${ry} 0 0 0 ${o.x+rx} ${o.y+o.h}L${o.x+rx} ${o.y}Z" fill="${f('',o.c)}" stroke="${s.s}" stroke-width="${s.w}"/><ellipse cx="${o.x}" cy="${o.y}" rx="${rx}" ry="${ry}" fill="${f('F',o.c)}" stroke="${s.s}" stroke-width="${s.w}"/>`}
 };
 return {P,st};
}
/* render: parts = [{ids:[..], label:'147', name:'Impeller', t:'imp', ...geom}], cond(ids)->code, opts {rot, tx, ty, W, H, uid, paper} */
function render(parts,cond,o){const uid=o.uid||'ev',{P,st}=make(uid),th=(o.rot||14)*Math.PI/180,cs=Math.cos(th),sn=Math.sin(th);
 const sc=o.sc||1,tr=(x,y)=>[o.tx+sc*(x*cs+y*sn),o.ty+sc*(-x*sn+y*cs)];
 let g='',calls=[],i=0;
 parts.forEach(p=>{if(p.hide)return;const c=cond(p.ids);const s=st(c);g+=`<g class="evp" data-ev="${p.ids.join(',')}" style="cursor:pointer"${p.free?'':''}>${(P[p.t]||P.cyl)(p,s)}<title>${p.label?p.label+' · ':''}${p.name}${c?' — '+c:''}</title></g>`;
  if(p.label){const ax=p.ax!=null?p.ax:(p.t==='box'||p.t==='vcyl'?p.x+(p.w||0)/2:p.x+(p.l||0)/2),ay=p.ay!=null?p.ay:(p.t==='box'?p.y:p.t==='vcyl'?p.y:p.t==='base'?p.y+p.h*.6:-(p.r||0));calls.push({p,c,a:tr(ax,ay),side:p.side||(i++%2?1:-1)})}});
 // callout placement
 const up=calls.filter(c=>c.side<0).sort((a,b)=>a.a[0]-b.a[0]),dn=calls.filter(c=>c.side>0).sort((a,b)=>a.a[0]-b.a[0]);
 const lay=(L,y0)=>{let last=-1e9;L.forEach(c=>{let x=Math.max(c.a[0],last+(o.paper?54:50));c.l=[x,y0];last=x})};
 if(o.lr){const col=(L,x0)=>{L.sort((a,b)=>a.a[1]-b.a[1]);let last=-1e9;const gap=24,n=L.length,maxY=(o.H||420)-16;L.forEach(c=>{let y=Math.max(c.a[1],last+gap,16);c.l=[x0,y];last=y});let over=last-maxY;if(over>0)for(let k=n-1;k>=0;k--){const c=L[k],lim=k===n-1?maxY:L[k+1].l[1]-gap;if(c.l[1]>lim)c.l[1]=lim}};col(up,o.lx||70);col(dn,(o.W||900)-(o.lx||70))}
 else{lay(up,o.top||34);lay(dn,(o.H||420)-(o.bot||26))}
 const ink=o.paper?'#3a3c3f':'var(--text)',bg=o.paper?'#fff':'var(--panel)';
 let cl='';calls.forEach(c=>{const [ax,ay]=c.a,[lx,ly]=c.l,t=c.p.label,w=Math.max(30,String(t).length*7.2+14);
  cl+=`<g class="evp" data-ev="${c.p.ids.join(',')}" style="cursor:pointer"><line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${(o.lr?lx+(c.side<0?16:-16):lx).toFixed(1)}" y2="${(o.lr?ly:ly+(c.side<0?9:-9)).toFixed(1)}" stroke="${o.paper?'#8a939c':'var(--muted2)'}" stroke-width=".8"/><circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="2.4" fill="${ink}"/><rect x="${(lx-w/2).toFixed(1)}" y="${ly-10}" width="${w.toFixed(1)}" height="20" rx="10" fill="${c.c?COND[c.c]:bg}" stroke="${c.c?COND[c.c]:ink}" stroke-width="1"/><text x="${lx.toFixed(1)}" y="${ly+4}" text-anchor="middle" style="font:700 10.5px 'IBM Plex Mono',monospace;fill:${c.c?'#fff':ink}">${esc(t)}</text></g>`});
 return `<svg viewBox="0 0 ${o.W||900} ${o.H||420}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(o.title||'Exploded view')}" style="display:block;width:100%;height:auto">${defs(uid)}<g transform="translate(${o.tx} ${o.ty}) scale(${o.sc||1}) rotate(${-(o.rot||14)})" filter="url(#${uid}sh)">${g}</g>${cl}</svg>`}
const legend=()=>`<div class="evlg">${[['OK','Serviceable'],['W','Worn – re-use'],['R','Replace'],['RC','Recondition'],['M','Missing'],['NA','Not fitted']].map(([k,l])=>`<span><i style="background:${COND[k]}"></i>${k} ${l}</span>`).join('')}<span style="opacity:.8">Tap a part or its number to change its condition</span></div>`;
return {render,legend,COND};
})();
const LAY={
ah(st){const W=st.cfg==='metal'?'orange':'rubber',I=st.cfg==='rubber'?'rubber':'orange',d=st.det,sl=st.seal,ba=d?['B004']:['AH005'],sh=d?['B073']:['AH005'];
 const P=[{t:'cyl',x:-390,l:300,r:12,c:'steel',ids:sh,label:d?'073':'',name:'Shaft'},
 {t:'base',x:-250,l:160,y:34,h:100,d:46,c:'blue',ids:['AH003'],label:'003',name:'Base',side:1},
 ...(d?[{t:'disc',x:-345,l:10,r:40,ri:14,c:'blue',ids:['B024'],label:'024',name:'End cover'},{t:'ring',x:-325,l:16,r:32,ri:15,c:'steel',ids:['B009'],label:'009',name:'Bearing'}]:[]),
 {t:'cyl',x:-300,l:190,r:44,c:'blue',ids:ba,label:d?'004':'005',name:d?'Bearing housing':'Bearing assembly'},
 ...(d?[{t:'ring',x:-104,l:16,r:32,ri:15,c:'steel',ids:[st.brg==='HC'?'B009D':'B009'],label:'009',name:'Bearing (drive end)',side:1}]:[]),
 {t:'ring',x:-78,l:14,r:36,ri:20,c:'blue',ids:['S044','S045'],label:'044',name:'Gland assembly'},
 {t:'ring',x:-56,l:4,r:22,ri:16,c:'black',ids:['S109'],label:'109',name:'Shaft O-ring',side:1},
 ...(sl!=='DY'?[{t:'pack',x:-42,l:28,r:25,ids:['S111'],label:'111',name:'Gland packing'}]:[]),
 ...(sl==='FF'?[{t:'ring',x:-8,l:9,r:25,ri:17,c:'steel',ids:['S118'],label:'118',name:'Lantern restrictor',side:1}]:sl!=='DY'?[{t:'ring',x:-8,l:7,r:25,ri:17,c:'steel',ids:['S063'],label:'063',name:'Lantern ring',side:1},{t:'ring',x:6,l:6,r:25,ri:17,c:'steel',ids:['S067'],label:'067',name:'Neck ring'}]:[{t:'spring',x:-30,l:40,r:22,ids:['S425'],label:'425',name:'Dyna seal'}]),
 {t:'cyl',x:20,l:36,r:18,ri:11,c:'steel',ids:['S075'],label:'075',name:'Shaft sleeve',side:1},
 ...((sl==='FF'||sl==='LF')?[{t:'ring',x:66,l:6,r:20,ri:13,c:'steel',ids:['S117'],label:'117',name:'Shaft spacer'},{t:'ring',x:82,l:24,r:64,ri:28,c:'dark',ids:['S078'],label:'078',name:'Stuffing box',side:1}]:
   [{t:'ring',x:68,l:16,r:60,ri:30,c:'dark',ids:[sl==='DY'?'S029D':'S029'],label:sl==='DY'?'029-20':'029',name:'Expeller ring'},{t:'imp',x:96,l:12,r:52,vanes:8,c:'dark',ids:[sl==='DY'?'S028D':'S028'],label:sl==='DY'?'028-20':'028',name:'Expeller',side:1}]),
 {t:'disc',x:132,l:30,r:112,ri:34,lugs:6,holes:10,c:'blue',ids:['W032','W039'],label:'032',name:'Frame plate'},
 {t:'disc',x:190,l:16,r:92,ri:28,c:W,ids:st.cfg==='metal'?['W041','W026M','W081','W122']:['W036','W026'],label:st.cfg==='metal'?'041':'036',name:st.cfg==='metal'?'Frame plate liner insert':'Frame plate liner',side:1},
 {t:'ring',x:222,l:3,r:17,ri:12,c:'black',ids:['W064'],label:'',name:'Impeller O-ring'},
 {t:'imp',x:234,l:30,r:84,c:I,ids:['W147','W359'],label:'147',name:'Impeller'},
 {t:'volute',x:290,l:76,r:104,c:W,ids:st.cfg==='metal'?['W110','W124','W132']:['W018'],label:st.cfg==='metal'?'110':'018',name:st.cfg==='metal'?'Volute liner':'Cover plate liner',side:1},
 {t:'disc',x:392,l:18,r:78,ri:32,c:W,ids:['W083'],label:'083',name:'Throatbush'},
 {t:'disc',x:432,l:38,r:122,ri:42,lugs:6,holes:10,c:'blue',ids:['W013','W015','W085'],label:'013',name:'Cover plate',side:1},
 ...(st.cfg==='metal'?[{t:'ring',x:490,l:6,r:52,ri:38,c:'black',ids:['W060'],label:'060',name:'Intake joint'}]:[])];
 return {parts:P,o:{W:1000,H:470,tx:445,ty:268,rot:14,title:'AH slurry pump exploded view'}}},
sp(st){const W=st.cfg==='metal'?'orange':'rubber',I=st.cfg==='rubber'?'rubber':'orange',d=st.det;
 const P=[{t:'cyl',x:-520,l:700,r:22,y:170,c:'blue',ids:['V154','V204'],label:'154',name:'Discharge pipe',ax:60,ay:170-22},
 {t:'ring',x:-680,l:20,r:72,ri:52,c:'steel',ids:['V116L'],label:'116L',name:'Strainer (lower)'},
 {t:'volute',x:-610,l:84,r:102,c:W,ids:['V092'],label:'092',name:'Casing',side:1},
 {t:'imp',x:-470,l:26,r:80,c:I,ids:['V206','V064'],label:'206',name:'Impeller'},
 {t:'disc',x:-385,l:14,r:92,ri:24,c:W,ids:['V041','V125'],label:'041',name:'Backliner',side:1},
 {t:'ring',x:-300,l:18,r:96,ri:78,c:'steel',ids:['V116U'],label:'116-1',name:'Strainer (upper)'},
 {t:'cyl',x:-230,l:355,r:50,c:'blue',ids:['V102','V153','V291'],label:'102',name:'Column',side:1},
 {t:'disc',x:150,l:18,r:150,ri:30,holes:8,c:'blue',ids:['V019'],label:'019',name:'Mounting plate'},
 {t:'cyl',x:178,l:120,r:46,c:'blue',ids:d?['B004']:['V005','V290'],label:d?'004':'005',name:d?'Bearing housing':'Bearing assembly',side:1},
 {t:'cyl',x:296,l:56,r:12,c:'steel',ids:d?['B073']:['V005'],label:d?'073':'',name:'Shaft'}];
 return {parts:P,o:{W:1000,H:520,tx:480,ty:205,rot:74,sc:.42,title:'SP sump pump exploded view'}}},
ba(st){const k=st.baKind||'STD',hc=k==='HC';
 const P=[{t:'cyl',x:-330,l:640,r:16,c:'steel',ids:['B073'],label:'073',name:'Shaft'},
 {t:'ring',x:-290,l:10,r:26,ri:16,c:'steel',ids:['B061'],label:'061',name:'Labyrinth locknut',side:1},
 {t:'disc',x:-268,l:18,r:44,ri:18,c:'dark',ids:[hc?'B062':'B062'],label:'062',name:'Labyrinth'},
 {t:'ring',x:-240,l:4,r:30,ri:18,c:'black',ids:['B089','B108'],label:'089',name:'Bearing seal',side:1},
 {t:'disc',x:-222,l:16,r:66,ri:22,holes:6,c:'blue',ids:['B024','B027','B025'],label:'024',name:'End cover'},
 {t:'ring',x:-190,l:30,r:48,ri:22,c:'steel',ids:[hc?'B009':'B009'],label:'009',name:'Bearing',side:1},
 {t:'cyl',x:-130,l:250,r:76,c:'blue',ids:['B004','B046'],label:'004',name:'Bearing housing'},
 {t:'ring',x:140,l:30,r:48,ri:22,c:'steel',ids:[hc?'B009D':'B009'],label:'009',name:'Bearing (drive end)',side:1},
 {t:'disc',x:186,l:16,r:66,ri:22,holes:6,c:'blue',ids:[hc?'B024D':'B024'],label:'024',name:'End cover (drive end)'},
 {t:'ring',x:220,l:4,r:30,ri:18,c:'black',ids:['B089'],label:'',name:'Bearing seal'},
 {t:'disc',x:236,l:18,r:44,ri:18,c:'dark',ids:[hc?'B062D':'B062'],label:'062',name:'Labyrinth (drive end)',side:1},
 {t:'box',x:290,y:-24,w:22,h:8,d:8,c:'steel',ids:['B070'],label:'070',name:'Shaft key'}];
 return {parts:P,o:{W:1000,H:420,tx:500,ty:225,rot:12,title:'Bearing assembly exploded view'}}},
sub(st){const bs=st.range==='MMBS';
 const P=[{t:'cyl',x:-215,l:450,r:12,c:'steel',ids:['U04'],label:'4',name:'Shaft',side:-1},
 {t:'grille',x:-500,l:56,r:96,c:'dark',ids:['U11'],label:'11',name:'Filter / strainer',side:1},
 ...(bs?[{t:'imp',x:-425,l:16,r:48,vanes:4,c:'orange',ids:['U18'],label:'18',name:'Agitator head',side:-1}]:[]),
 {t:'disc',x:-392,l:14,r:92,ri:22,c:'orange',ids:['U10'],label:'10',name:'End plate',side:1},
 {t:'imp',x:-360,l:26,r:76,vanes:6,c:'orange',ids:['U08'],label:'8',name:'Impeller',side:-1},
 {t:'volute',x:-312,l:72,r:104,c:'blue',ids:['U09'],label:'9',name:'Pump body',side:1},
 {t:'cyl',x:-170,l:140,r:24,y:170,c:'blue',ids:['U17'],label:'17',name:'Hose coupling',ax:-100,ay:194,side:1},
 {t:'spring',x:-225,l:32,r:28,ids:['U13'],label:'13',name:'Mechanical seal',side:-1},
 {t:'disc',x:-180,l:20,r:82,ri:18,holes:6,c:'blue',ids:['U12'],label:'12',name:'Oil seal bracket',side:-1},
 {t:'ring',x:-148,l:22,r:58,ri:30,c:'orange',ids:['U07'],label:'7',name:'Lube oil (oil chamber)',side:1},
 {t:'ring',x:-112,l:16,r:30,ri:13,c:'steel',ids:['U03'],label:'3',name:'Lower bearing',side:-1},
 {t:'rotor',x:-80,l:130,r:40,c:'dark',ids:['U05'],label:'5',name:'Rotor',side:1},
 {t:'ring',x:70,l:120,r:64,ri:44,c:'copper',ids:['U06'],label:'6',name:'Stator (winding)',side:-1},
 {t:'fins',x:210,l:170,r:98,ri:70,c:'blue',ids:['U14'],label:'14',name:'Motor body / cooling jacket',side:1},
 {t:'ring',x:400,l:16,r:30,ri:13,c:'steel',ids:['U03'],label:'',name:'Upper bearing'},
 {t:'box',x:428,y:-18,w:24,h:16,d:12,c:'steel',ids:['U16'],label:'16',name:'Motor protector',side:-1},
 {t:'disc',x:466,l:24,r:94,ri:20,holes:6,c:'blue',ids:['U15'],label:'15',name:'Upper cover',side:1},
 {t:'cyl',x:500,l:120,r:8,y:-60,c:'black',ids:['U02'],label:'2',name:'Power cable',ax:590,ay:-68,side:-1},
 {t:'ring',x:516,l:10,r:44,ri:34,c:'steel',ids:['U01'],label:'1',name:'Handle',side:1}];
 return {parts:P,o:{W:1000,H:560,tx:500,ty:300,rot:76,sc:.42,lr:1,lx:250,title:(st.range||'MMBZ')+' submersible pump exploded view'}}},
motor(st){const fl=st.mount&&st.mount!=='B3',ft=!st.mount||st.mount==='B3'||st.mount==='B35';
 const P=[{t:'cyl',x:-340,l:560,r:13,c:'steel',ids:['M12'],label:'12',name:'Shaft'},
 {t:'box',x:-330,y:-21,w:30,h:7,d:8,c:'steel',ids:['M13'],label:'13',name:'Shaft key',side:1},
 {t:'ring',x:-282,l:5,r:21,ri:14,c:'black',ids:['M24'],label:'24',name:'DE oil seal / V-ring'},
 {t:'ring',x:-262,l:20,r:32,ri:14,c:'steel',ids:['M22'],label:'22',name:'DE bearing',side:1},
 ...(fl?[{t:'disc',x:-236,l:14,r:124,ri:30,holes:8,c:'blue',ids:['M41'],label:'41',name:'Flange'}]:[]),
 {t:'disc',x:-206,l:38,r:100,ri:22,holes:6,c:'blue',ids:['M20'],label:'20',name:'DE endshield',side:1},
 {t:'rotor',x:-150,l:160,r:62,ri:13,c:'dark',ids:['M11'],label:'11',name:'Rotor'},
 ...(ft?[{t:'base',x:56,l:190,y:104,h:26,d:30,c:'blue',ids:['M40'],label:'40',name:'Feet',side:1}]:[]),
 {t:'fins',x:36,l:230,r:112,ri:70,c:'blue',ids:['M10'],label:'10',name:'Stator frame & winding'},
 {t:'ring',x:262,l:8,r:70,ri:52,c:'copper',ids:['M10'],label:'',name:'Winding'},
 {t:'box',x:132,y:-148,w:76,h:36,d:34,c:'blue',ids:['M05'],label:'05',name:'Terminal box'},
 {t:'cyl',x:208,l:26,r:9,y:-128,c:'black',ids:['M04'],label:'04',name:'Cable gland',ax:225,ay:-137,side:-1},
 {t:'box',x:148,y:-172,w:44,h:10,d:22,c:'steel',ids:['M03'],label:'03',name:'Terminal board'},
 {t:'box',x:132,y:-188,w:76,h:4,d:34,c:'black',ids:['M02'],label:'02',name:'Terminal box gasket'},
 {t:'box',x:132,y:-214,w:76,h:14,d:34,c:'blue',ids:['M01'],label:'01',name:'Terminal box lid'},
 {t:'box',x:64,y:-44,w:52,h:28,d:4,c:'steel',ids:['M42'],label:'42',name:'Nameplate',side:1},
 {t:'disc',x:300,l:36,r:100,ri:22,holes:6,c:'blue',ids:['M21'],label:'21',name:'NDE endshield'},
 {t:'ring',x:352,l:20,r:32,ri:14,c:'steel',ids:['M23'],label:'23',name:'NDE bearing',side:1},
 {t:'ring',x:380,l:3,r:27,ri:19,c:'steel',ids:['M26'],label:'26',name:'Spring washer'},
 {t:'ring',x:392,l:5,r:21,ri:14,c:'black',ids:['M25'],label:'25',name:'NDE oil seal'},
 {t:'fan',x:410,l:6,r:82,vanes:9,c:'dark',ids:['M30','M32'],label:'30',name:'Fan',side:1},
 {t:'grille',x:452,l:72,r:106,c:'blue',ids:['M31'],label:'31',name:'Fan cowl'}];
 return {parts:P,o:{W:1000,H:520,tx:430,ty:305,rot:14,top:28,bot:22,title:'TEFC motor exploded view'}}}};
/* ================= PUMP & MOTOR STRIP & QUOTE ================= */
const PSQ=(()=>{
const P=(id,base,name,o={})=>Object.assign({id,base,name,grp:'W',mat:'',ord:0,unit:'ea',qty:1,cfgs:null},o);
const AH_FRAME=[P('AH003','003','Base',{grp:'F',ord:0}),P('AH001','001','Adjusting Screw',{grp:'F',ord:.5}),P('AH005','005','Bearing Assembly (complete)',{grp:'F',ord:1,ba:true}),P('AH012','012','Clamp Bolt',{grp:'F',ord:1.6,unit:'set'}),P('AH011','011','Clamp Washer',{grp:'F',ord:1.7,unit:'set'})];
const AH_SEALS={FF:{name:'Full Flow Stuffing Box',parts:[P('S078','078','Stuffing Box',{ord:2.9}),P('S044','044','Gland Assembly',{grp:'F',ord:2.1}),P('S045','045','Gland Bolt',{grp:'F',ord:2.15,unit:'set'}),P('S111','111','Gland Packing',{grp:'F',ord:2.3,unit:'set'}),P('S118','118','Lantern Restrictor',{ord:2.4}),P('S117','117','Shaft Spacer',{ord:2.8}),P('S075','075','Shaft Sleeve',{grp:'F',ord:2.5}),P('S109','109','Shaft O-Ring',{grp:'F',ord:2.2})]},
 LF:{name:'Ultra Low Flow Stuffing Box',parts:[P('S078','078','Stuffing Box',{ord:2.9}),P('S044','044','Gland Assembly',{grp:'F',ord:2.1}),P('S045','045','Gland Bolt',{grp:'F',ord:2.15,unit:'set'}),P('S111','111','Gland Packing',{grp:'F',ord:2.3,unit:'set'}),P('S063','063','Lantern Ring',{ord:2.35}),P('S067','067','Neck Ring',{ord:2.45}),P('S117','117','Shaft Spacer',{ord:2.8}),P('S075','075','Shaft Sleeve',{grp:'F',ord:2.5}),P('S109','109','Shaft O-Ring',{grp:'F',ord:2.2})]},
 EX:{name:'Expeller (Centrifugal) Seal',parts:[P('S044','044','Gland Assembly',{grp:'F',ord:2.1}),P('S045','045','Gland Bolt',{grp:'F',ord:2.15,unit:'set'}),P('S111','111','Gland Packing',{grp:'F',ord:2.3,unit:'set'}),P('S063','063','Lantern Ring',{ord:2.35}),P('S067','067','Neck Ring',{ord:2.45}),P('S029','029','Expeller Ring',{ord:2.7}),P('S028','028','Expeller',{ord:2.9}),P('S075','075','Shaft Sleeve',{grp:'F',ord:2.5}),P('S109','109','Shaft O-Ring',{grp:'F',ord:2.2})]},
 DY:{name:'Dyna Seal',parts:[P('S075','075','Shaft Sleeve',{grp:'F',ord:2.5}),P('S109','109','Shaft O-Ring',{grp:'F',ord:2.2}),P('S029D','029-20','Expeller Ring (Dyna Seal)',{ord:2.7}),P('S425','425','Dyna Seal',{ord:2.8}),P('S028D','028-20','Expeller (Dyna Seal)',{ord:2.9})]}};
const AH_WET=[P('W032','032','Frame Plate',{ord:3}),P('W039','039','Frame Plate Stud',{grp:'F',ord:3.05,unit:'set'}),P('W026','026','Frame Plate Liner Stud',{ord:3.1,unit:'set',cfgs:['rubber','mixed']}),P('W026M','026','Frame Plate Liner Insert Stud',{ord:3.1,unit:'set',cfgs:['metal']}),P('W122','122','Stuffing Box Seal',{ord:3.2,cfgs:['metal']}),P('W036','036','Frame Plate Liner',{mat:'L',ord:3.5,cfgs:['rubber','mixed']}),P('W041','041','Frame Plate Liner Insert',{mat:'L',ord:3.5,cfgs:['metal']}),P('W081','081','Keeper Plate',{ord:3.6,cfgs:['metal']}),P('W064','064','Impeller O-Ring',{ord:3.8}),P('W359','359','Impeller Boss Cap',{ord:3.9,cfgs:['rubber']}),P('W147','147','Impeller (5 vane closed)',{mat:'I',ord:4}),P('W110','110','Volute Liner',{mat:'L',ord:5,cfgs:['metal']}),P('W124','124','Volute Cover Seal',{ord:5.5,cfgs:['metal']}),P('W018','018','Cover Plate Liner',{mat:'L',ord:5,cfgs:['rubber','mixed']}),P('W083','083','Throatbush',{mat:'L',ord:6}),P('W013','013','Cover Plate',{ord:7}),P('W015','015','Cover Plate Bolt',{ord:7.2,unit:'set'}),P('W085','085','Cotter',{ord:7.3,unit:'set'}),P('W132','132','Discharge Joint',{ord:8,cfgs:['metal']}),P('W060','060','Intake Joint',{ord:8.1,cfgs:['metal']})];
const BA_SETS={STD:{name:'AH Standard Bearing Assembly',parts:[P('B004','004','Bearing Housing',{grp:'F',ord:10.5}),P('B073','073','Shaft',{grp:'F',ord:10.4}),P('B009','009','Bearing',{grp:'F',ord:10.3,qty:2}),P('B024','024-10','End Cover',{grp:'F',ord:10.2,qty:2}),P('B046','046','Grease Retainer',{grp:'F',ord:10.25,qty:2}),P('B025','025','Shim',{grp:'F',ord:10.45,unit:'set'}),P('B027','027','End Cover Set Screw',{grp:'F',ord:10.15,unit:'set'}),P('B089','089-10','Bearing Seal',{grp:'F',ord:10.1,qty:2}),P('B062','062-10','Labyrinth',{grp:'F',ord:10.05,qty:2}),P('B061','061','Labyrinth Locknut',{grp:'F',ord:10}),P('B108','108','Piston Ring',{grp:'F',ord:10.12,unit:'set'}),P('B070','070','Shaft Key',{grp:'F',ord:10.6}),P('BSUN','—','Grease nipple, cap, plug, eye bolt & warranty seal',{grp:'',ord:10.9,unit:'set'})]},
 HC:{name:'AH High Capacity Bearing Assembly',parts:[P('B004','004','Bearing Housing',{grp:'F',ord:10.5}),P('B073','073','Shaft',{grp:'F',ord:10.4}),P('B009','009','Bearing (non-drive end)',{grp:'F',ord:10.7}),P('B009D','009D','Bearing (drive end)',{grp:'F',ord:10.3}),P('B024','024-10','End Cover (non-drive end)',{grp:'F',ord:10.75}),P('B024D','024D-10','End Cover (drive end)',{grp:'F',ord:10.2}),P('B025','025','End Cover Gasket',{grp:'F',ord:10.25,qty:2}),P('B027','027','End Cover Set Screw',{grp:'F',ord:10.15,unit:'set'}),P('B089','089-10','Bearing Seal',{grp:'F',ord:10.8,qty:2}),P('B062','062-10','Labyrinth (non-drive end)',{grp:'F',ord:10.85}),P('B062D','062D-10','Labyrinth (drive end)',{grp:'F',ord:10.05}),P('B108','108','Piston Ring',{grp:'F',ord:10.82,unit:'set'}),P('B070','070','Shaft Key',{grp:'F',ord:10}),P('BSUN','—','Grease nipple, cap, plug, eye bolt & warranty seal',{grp:'',ord:10.95,unit:'set'})]},
 SP:{name:'SP Vertical Spindle Bearing Assembly',parts:[P('B061','061','Labyrinth Locknut',{grp:'F',ord:10}),P('B070','070','Shaft Key',{grp:'F',ord:10.04}),P('B062','062','Labyrinth',{grp:'F',ord:10.06}),P('B108','108','Piston Ring',{grp:'F',ord:10.08,unit:'set'}),P('B024D','024','End Cover (drive end)',{grp:'F',ord:10.1}),P('B073','073','Shaft',{grp:'F',ord:10.12}),P('B009D','009D-1','Bearing (drive end)',{grp:'F',ord:10.14}),P('B025','025','End Cover Gasket',{grp:'F',ord:10.16}),P('B004','004','Bearing Housing',{grp:'F',ord:10.2}),P('B008','008','Bearing Sleeve',{grp:'F',ord:10.25}),P('B009','009','Bearing (lower)',{grp:'F',ord:10.3}),P('B077','077','Shaft Sleeve Ejector',{grp:'F',ord:10.35}),P('B217','217','End Cover O-Ring',{grp:'F',ord:10.4}),P('B024L','024L','End Cover (lower)',{grp:'F',ord:10.45}),P('B027','027','End Cover Set Screw',{grp:'F',ord:10.5,unit:'set'}),P('B089','089','Bearing Seal',{grp:'F',ord:10.55}),P('B184','184','Flinger',{grp:'F',ord:10.6}),P('BSUN','—','Grease nipple & warranty seal',{grp:'',ord:10.9,unit:'set'})]}};
const SP_PARTS=[P('V005','005','Bearing Assembly (complete)',{grp:'F',ord:0,ba:true}),P('V290','290','Spacer',{grp:'F',ord:.5,unit:'set'}),P('V019','019','Mounting Plate',{ord:1}),P('V154','154','Discharge Pipe',{ord:1.5}),P('V102','102','Column',{ord:2}),P('V153','153','Column Clamp',{ord:2.5,cfgs:['rubber','mixed']}),P('V291','291','Socket Head Protector',{ord:2.6,unit:'set',cfgs:['rubber','mixed']}),P('V116U','116-1','Strainer (upper)',{ord:3}),P('V204','204','Discharge Pipe Gasket',{ord:3.4}),P('V125','125','Backliner Seal',{ord:3.5,cfgs:['metal']}),P('V041','041','Backliner',{mat:'L',ord:4}),P('V064','064','Impeller O-Ring',{ord:4.5}),P('V206','206','Impeller',{mat:'I',ord:5}),P('V092','092','Casing',{mat:'L',ord:6}),P('V116L','116L','Strainer (lower)',{ord:7})];
const AH_SIZES=[['1.5/1B-AH','B1','B',.6],['2/1.5B-AH','B15','B',.65],['3/2C-AH','C2','C',.75],['3/2D-AH','C2','D',.8],['4/3C-AH','D3','C',.85],['4/3D-AH','D3','D',.9],['6/4D-AH','E4','D',1],['6/4E-AH','E4','E',1.05],['8/6E-AH','F6','E',1.25],['8/6F-AH','F6','F',1.3],['8/6R-AH','F6','R',1.3],['10/8F-AH','G8','F',1.5],['10/8ST-AH','G8','ST',1.6],['12/10ST-AH','G10','ST',1.85],['14/12ST-AH','G12','ST',2.1],['16/14TU-AH','H14','TU',2.5]];
const SP_SIZES=[['40PV-SP','SP40','P',.7],['65QV-SP','SP65','Q',.85],['100RV-SP','SP100','R',1],['150SV-SP','SP150','S',1.3],['200SV-SP','SP200','S',1.5]];
const BA_SIZES=[['B frame','','B',.6],['C frame','','C',.7],['D frame','','D',.85],['E frame','','E',1],['F frame','','F',1.2],['R frame','','R',1.2],['ST frame','','ST',1.45],['TU frame','','TU',1.7],['P frame (SP)','','P',.7],['Q frame (SP)','','Q',.85],['R frame (SP)','','R',1],['S frame (SP)','','S',1.3]];
const CONDS=[['','—'],['OK','OK – serviceable'],['W','W – worn, re-use'],['R','R – replace'],['RC','RC – recondition'],['M','M – missing'],['NA','N/A – not fitted']];
const CYC=['','OK','W','R','RC','M','NA'];
const CFGN={metal:'All metal',rubber:'All rubber',mixed:'Mixed (rubber liners, metal impeller)'};
const MAT={metal:['A05','High-chrome white iron'],rubber:['R55','Natural rubber']};
const FAIL=[['','—'],['wear','Normal abrasive wear (end of life)'],['cav','Cavitation – insufficient NPSH'],['bep','Operating away from BEP – recirculation'],['clr','Impeller clearance not adjusted'],['tramp','Oversize / tramp material'],['corr','Corrosion / chemical attack'],['gland','Gland water loss / low flush pressure'],['lube','Lubrication failure'],['align','Misalignment / belt over-tension'],['vib','Vibration / imbalance'],['dry','Running dry / no flow'],['heat','Overheating / thermal damage'],['assy','Incorrect assembly or installation'],['impact','Impact / mechanical damage'],['matl','Material not suited to duty'],['oth','Other – see note']];
const det=c=>c.type==='repair'&&String(c.det)!=='false'&&c.kind!=='BA'&&c.kind!=='SUB';
/* ---- submersibles (catalogue) ---- */
const SUBM={MMBZ:{name:'MMBZ construction-site drainage pump',rpm:3000,models:[['MMBZ21.5',15,15,1.5,'50 / 2',44],['MMBZ31.5',30,8,1.5,'80 / 3',44],['MMBZ22.2',18,20,2.2,'50 / 2',46],['MMBZ32.2',36,11,2.2,'80 / 3',46],['MMBZ23.7',12,30,3.7,'50 / 2',71],['MMBZ33.7',30,20,3.7,'80 / 3',72],['MMBZ43.7',60,12,3.7,'100 / 4',72],['MMBZ35.5',36,25,5.5,'80 / 3',90],['MMBZ45.5',60,16,5.5,'100 / 4',91],['MMBZ47.5',48,30,7.5,'100 / 4',120],['MMBZ67.5',90,15,7.5,'150 / 6',122],['MMBZ411',60,35,11,'100 / 4',154],['MMBZ611',102,22,11,'150 / 6',152],['MMBZ415',60,42,15,'100 / 4',167],['MMBZ615',102,30,15,'150 / 6',167]]},
 MMBS:{name:'MMBS agitator-type heavy-duty mud pump',rpm:1500,models:[['MMBS80-44',60,10,4,'80 / 3',122],['MMBS100-46',90,10,6,'100 / 4',158],['MMBS150-49',100,15,9,'150 / 6',185],['MMBS150-411',120,15,11,'150 / 6',210],['MMBS200-415',200,16,15,'200 / 8',282],['MMBS200-422',200,24,22,'200 / 8',434],['MMBS200-430',200,28,30,'200 / 8',550],['MMBS200-437',200,32,37,'200 / 8',580]]},
 MMSH:{name:'MMSH high-lift heavy-duty drainage pump',rpm:3000,models:[['MMSH422',66,60,22,'100',415],['MMSH622',72,70,22,'100',430],['MMSH430',120,37,30,'150',420],['MMSH630',140,45,30,'150',435],['MMSH637',120,65,37,'150',620],['MMSH837',120,75,37,'150',630],['MMSH645',216,35,45,'200',625],['MMSH845',270,35,45,'200',635],['MMSH655',90,95,55,'150',896],['MMSH855',90,120,55,'150',904],['MMSH675',240,50,75,'200',941],['MMSH875',270,60,75,'200',952],['MMSH690',120,128,90,'150',0],['MMSH890',270,70,90,'200',0],['MMSH8110',270,90,110,'200',0]]}};
const SUB_PARTS=[P('U11','11','Filter / strainer',{mat:'',ord:1,mt:'Steel'}),P('U18','18','Agitator head',{ord:1.5,mt:'High-chrome alloy',rng:['MMBS']}),P('U10','10','End plate',{ord:2,mt:'High-chrome alloy'}),P('U08','8','Impeller',{ord:3,mt:'High-chrome alloy'}),P('U09','9','Pump body',{ord:4,mt:'Cast iron'}),P('U17','17','Hose coupling',{ord:4.5,mt:'Cast iron'}),P('U13','13','Mechanical seal',{ord:5,mt:'SiC–SiC'}),P('U12','12','Oil seal bracket',{ord:5.5,mt:'Hardened oil seal'}),P('U07','7','Lube oil',{ord:6,unit:'l',mt:'—'}),P('U03','3','Bearings (upper & lower)',{ord:6.5,qty:2,mt:'Ball bearing'}),P('U04','4','Shaft',{ord:7,mt:'AISI 420 SS'}),P('U05','5','Rotor',{ord:7.5,mt:'Shaft AISI 420 SS'}),P('U06','6','Stator (winding)',{ord:8,mt:'—'}),P('U14','14','Motor body / cooling jacket',{ord:9,mt:'Cast iron'}),P('U16','16','Motor protector',{ord:9.5,mt:'Thermal protector'}),P('U15','15','Upper cover',{ord:10,mt:'Cast iron'}),P('U02','2','Cable',{ord:10.5,unit:'m',mt:'2PNCT-F'}),P('U01','1','Handle',{ord:11,mt:'Rubber & steel'}),P('U19','—','O-rings, gaskets & fasteners set',{ord:12,unit:'set',mt:''})];
const subModel=c=>{const r=(SUBM[c.sub.range]||SUBM.MMBZ).models;return r.find(m=>m[0]===c.sub.model)||r[0]};
const PHOTO_ANGLES=['Nameplate','Overall – suction side','Overall – drive side','Discharge flange','Suction / intake','Gland / seal area','Bearing assembly & drive end','Base & mounting','Damage detail','Other'];
const MFAIL=[['','—'],['ovl','Winding burnout – overload'],['sph','Single-phasing / phase loss'],['vimb','Voltage imbalance / supply fault'],['moist','Moisture or water ingress'],['ins','Insulation breakdown / ageing'],['brg','Bearing failure – lubrication'],['cont','Bearing failure – contamination'],['align','Misalignment / belt over-tension'],['vib','Vibration / imbalance'],['shaft','Shaft fatigue / fretting'],['heat','Overheating / blocked cooling'],['seal','Seal failure / oil loss'],['impact','Mechanical / impact damage'],['oth','Other – see note']];
const isLocal=d=>d.unit==='set'||/bolt|stud|washer|o-ring|packing|gasket|seal|grease|screw|key|cotter|joint|shim|nipple|oil|cable/i.test(d.name);
const MOT_PARTS=[['M01','01','Terminal box lid','Terminal box'],['M02','02','Terminal box gasket','Terminal box'],['M03','03','Terminal board','Terminal box'],['M04','04','Cable gland','Terminal box'],['M05','05','Terminal box base & leads','Terminal box'],
 ['M10','10','Stator frame & winding','Stator & rotor'],['M11','11','Rotor','Stator & rotor'],['M12','12','Shaft','Stator & rotor'],['M13','13','Shaft key','Stator & rotor'],
 ['M20','20','DE endshield','End shields & bearings'],['M21','21','NDE endshield','End shields & bearings'],['M22','22','DE bearing','End shields & bearings'],['M23','23','NDE bearing','End shields & bearings'],['M24','24','DE oil seal / V-ring','End shields & bearings'],['M25','25','NDE oil seal / V-ring','End shields & bearings'],['M26','26','Spring (wave) washer','End shields & bearings'],
 ['M30','30','Cooling fan','Fan & cowl'],['M31','31','Fan cowl','Fan & cowl'],['M32','32','Fan clamp / circlip','Fan & cowl'],
 ['M40','40','Feet (B3)','Frame & mounting'],['M41','41','Flange (B5 / B14)','Frame & mounting'],['M42','42','Nameplate','Frame & mounting'],['M43','43','Lifting eyebolt','Frame & mounting'],['M44','44','Grease nipples','Frame & mounting']];
const MLOCAL=new Set(['M02','M04','M13','M22','M23','M24','M25','M26','M32','M42','M43','M44']);
const FRAMES=[80,90,100,112,132,160,180,200,225,250,280,315,355];
const frameFor=kw=>{kw=num(kw);for(const [k,f] of [[.75,80],[1.5,90],[2.2,100],[4,112],[7.5,132],[15,160],[22,180],[30,200],[45,225],[55,250],[90,280],[200,315]])if(kw<=k)return f;return 355};
const CL={OK:'Serviceable',W:'Worn – re-use',R:'Replace',RC:'Recondition',M:'Missing',NA:'Not fitted'};
const ACT={OK:'Re-use',W:'Re-use, monitor',R:'Replace',RC:'Recondition',M:'Supply new',NA:'Not fitted','':'Not assessed'};
const book=(sec,k)=>{const r=rrow(sec,k);return r?num(r.v):0};
const bkT={};function setBook(sec,k,l,v){if(!RATESET[sec])RATESET[sec]=[];let r=rrow(sec,k);if(!r){r={k,l,u:'ea',v:0,ph:false,g:''};RATESET[sec].push(r)}r.v=v;r.ph=false;clearTimeout(bkT[sec]);bkT[sec]=setTimeout(()=>saveSection(sec),800)}
const has=v=>v!==undefined&&v!==null&&String(v).trim()!=='';
let AS;async function assetsNS(){if(AS===undefined){try{AS=window.claude&&window.claude.use?await window.claude.use('assets'):null}catch(e){AS=null}}return AS}
const psrc=p=>p.src||(p.id?'/_blob/'+p.id:'');
async function shrink(f){if(!/^image\//.test(f.type))return f;try{const bm=await createImageBitmap(f),m=1600,sc=Math.min(1,m/Math.max(bm.width,bm.height)),cv=document.createElement('canvas');cv.width=Math.round(bm.width*sc);cv.height=Math.round(bm.height*sc);cv.getContext('2d').drawImage(bm,0,0,cv.width,cv.height);return await new Promise(r=>cv.toBlob(b=>r(b||f),'image/jpeg',.85))}catch(e){return f}}
async function upPhoto(f){const a=await assetsNS(),b=await shrink(f);if(a){const r=await a.upload(b);return {id:r.id,name:f.name}}return {src:URL.createObjectURL(b),name:f.name}}
/* ================= PUMP MODEL ================= */
const sizeList=k=>k==='SP'?SP_SIZES:k==='BA'?BA_SIZES:AH_SIZES;
const szc=c=>{if(c.kind==='SUB'){const m=subModel(c);return {name:m[0],w:'',f:'',k:Math.max(.6,Math.min(2.2,.5+m[3]/25))}}const s=sizeList(c.kind).find(x=>x[0]===c.size)||sizeList(c.kind)[0];return {name:s[0],w:s[1],f:s[2],k:s[3]}};
const cfgOk=(d,cfg)=>!d.cfgs||d.cfgs.includes(cfg);
function groups(c){const G=[],d=det(c);
 if(c.kind==='AH'){G.push(['Frame & drive end',AH_FRAME.filter(x=>!(x.ba&&d))]);const sl=AH_SEALS[c.seal]||AH_SEALS.FF;G.push(['Shaft seal — '+sl.name,sl.parts]);G.push(['Wet end — '+CFGN[c.cfg],AH_WET.filter(x=>cfgOk(x,c.cfg))]);if(d)G.push([BA_SETS[c.brg].name+' — components',BA_SETS[c.brg].parts])}
 else if(c.kind==='SP'){G.push(['Column, frame & wet end — '+CFGN[c.cfg],SP_PARTS.filter(x=>cfgOk(x,c.cfg)&&!(x.ba&&d))]);if(d)G.push([BA_SETS.SP.name+' — components',BA_SETS.SP.parts])}
 else if(c.kind==='BA'){const b=BA_SETS[c.baKind]||BA_SETS.STD;G.push([b.name,b.parts])}
 else if(c.kind==='SUB'){const rg=c.sub.range;G.push(['Hydraulic end',SUB_PARTS.filter(x=>x.ord<5&&(!x.rng||x.rng.includes(rg)))]);G.push(['Seal & oil chamber',SUB_PARTS.filter(x=>x.ord>=5&&x.ord<7)]);G.push(['Motor',SUB_PARTS.filter(x=>x.ord>=7&&x.ord<10)]);G.push(['Top cover, cable & handle',SUB_PARTS.filter(x=>x.ord>=10)])}
 return G}
const matCode=(c,d)=>d.mat==='L'?(c.cfg==='metal'?MAT.metal[0]:MAT.rubber[0]):d.mat==='I'?(c.cfg==='rubber'?MAT.rubber[0]:MAT.metal[0]):'';
const matDesc=(c,d)=>d.mt||{A05:MAT.metal[1],R55:MAT.rubber[1]}[matCode(c,d)]||'';
function lnOf(c,id){c.ln=c.ln||{};return c.ln[id]||(c.ln[id]={cond:'',qty:'',rc:'',fail:'',note:'',pn:'',wear:'',src:'',rem:'',photos:[]})}
function prows(c){const sz=szc(c),out=[];groups(c).forEach(([g,defs])=>defs.slice().sort((a,b)=>a.ord-b.ord).forEach(d=>{const l=lnOf(c,d.id),mc=matCode(c,d),code=d.grp==='W'?sz.w:d.grp==='F'?sz.f:'';
 const auto=c.kind==='SUB'?'':d.base==='—'?'':(code||'')+d.base+mc,bk=sz.name+'|'+d.id+(mc?'_'+mc:'');
 out.push({d,g,id:d.id,no:d.base,name:d.name,pn:has(l.pn)?l.pn:auto,mt:matDesc(c,d),qty:has(l.qty)?num(l.qty):d.qty,unit:d.unit,cond:l.cond||'',rc:l.rc,fail:l.fail||'',note:l.note||'',wear:l.wear||'',rem:l.rem||'',src:l.src||(isLocal(d)?'Local':'Import'),photos:l.photos||[],price:book('pumpbook',bk),bk,bkl:sz.name+' '+d.name+(auto?' ('+auto+')':'')})}));return out}
function acts(c){const k=szc(c).k,A=[];if(c.type==='new')A.push(['pdi','Pre-delivery inspection, rotation check & tagging',2,'Fitter']);
 else if(c.kind==='SUB'){A.push(['recv','Receive, log & photograph as received',.5,'Assistant'],['meg','Megger & winding resistance test (before strip)',1,'Fitter'],['strip','Strip down, drain oil & clean',3,'Fitter'],['insp','Inspect, measure & record wear (strip report)',2,'Fitter'],['seal','Replace mechanical seal, oil seals & O-rings',2,'Fitter'],['wet','Hydraulic end rebuild: impeller, end plate, filter',2,'Fitter'],['oil','Refill oil chamber & pressure / leak test',1,'Fitter'],['run','Assemble, megger & run test (current, rotation)',2,'Fitter'],['help','Assistant to fitter',3,'Assistant'],['paint','Paint, tag & prepare for dispatch',1,'Assistant'])}
 else{const ba=c.kind==='BA'||det(c);A.push(['recv','Receive, log & photograph as received',.5,'Assistant'],['strip','Strip down & clean components',c.kind==='BA'?2:4,'Fitter'],['insp','Inspect, measure & record wear (strip report)',c.kind==='BA'?1.5:3,'Fitter']);
  if(ba)A.push(['ba','Bearing assembly: strip, clean, rebuild & grease',c.kind==='BA'?4:5,'Fitter']);
  if(c.kind==='AH')A.push(['wet','Wet end rebuild: liners, impeller, throatbush',5,'Fitter'],['seal','Shaft seal / gland assembly',2,'Fitter'],['clr','Set impeller clearance & free-rotation check',1,'Fitter']);
  if(c.kind==='SP')A.push(['wet','Column & wet end rebuild: casing, backliner, impeller',5,'Fitter'],['clr','Set impeller clearance & free-rotation check',1,'Fitter']);
  if(c.kind==='BA')A.push(['clr','Rotation, end-float & temperature check',1,'Fitter']);
  A.push(['help','Assistant to fitter (lifting, cleaning, handling)',c.kind==='BA'?2:6,'Assistant'],['paint','Paint, tag & prepare for dispatch',c.kind==='BA'?1:2,'Assistant'])}
 return A.map(a=>[a[0],a[1],Math.max(.5,Math.round(a[2]*(c.type==='new'?1:k)*2)/2),a[3]])}
const TR={Fitter:'pump_hr',Machinist:'mach_hr',Assistant:'asst_hr'};
function labs(c){c.lab=c.lab||{};const L=acts(c).map(([id,d,h,t])=>{const s=c.lab[id]||(c.lab[id]={on:true,h:''});return {id,d,h:has(s.h)?num(s.h):h,def:h,t,on:s.on!==false,rate:rate('pump',TR[t])}});(c.labX||[]).forEach((x,i)=>L.push({id:'x'+i,x:i,d:x.d||'Additional labour',h:num(x.h),t:x.t||'Fitter',on:true,rate:rate('pump',TR[x.t||'Fitter'])}));return L}
function pdesc(c){if(c.kind==='SUB'){const m=subModel(c);return m[0]+' submersible pump — '+m[3]+' kW, '+m[1]+' m³/h @ '+m[2]+' m'}const sz=szc(c);if(c.kind==='BA')return (BA_SETS[c.baKind]||BA_SETS.STD).name+' ('+sz.name+')';return sz.name+(c.kind==='AH'?' horizontal slurry pump':' vertical sump pump')+', '+(c.cfg==='mixed'?'mixed':c.cfg==='metal'?'all-metal':'all-rubber')+' wet end'+(c.kind==='AH'?', '+(AH_SEALS[c.seal]||AH_SEALS.FF).name.toLowerCase():'')}
const unitKey=c=>c.kind==='SUB'?'SUB|'+subModel(c)[0]:szc(c).name+'|UNIT_'+(c.kind==='BA'?'BA_'+c.baKind:c.cfg+'_'+(c.kind==='AH'?c.seal+'_'+c.brg:'SP'));
function costOf(c,isMot){const R0=c.type==='new'||c.job==='New supply'?[]:(isMot?mrows(c):prows(c)),rp=isMot?0:rate('pump','repair_pct')/100,parts=[],rec=[];
 R0.forEach(r=>{if(r.cond==='R'||r.cond==='M')parts.push({...r,amt:r.qty*r.price});if(r.cond==='RC'){const a=has(r.rc)?num(r.rc):r.price*rp;if(a)rec.push({...r,amt:a})}});
 const out=(c.out||[]).filter(o=>o.d||num(o.v)),cons=(c.cons||[]).filter(o=>o.d&&num(o.v));
 let lab=0,L=[],W=[],unit=0;if(isMot){W=c.job==='New supply'?[]:rows('motitems').filter(r=>won(c,r.k)).map(r=>({k:r.k,l:r.l,amt:mwcost(c,r.k)}));lab=W.reduce((s,x)=>s+x.amt,0);if(c.job==='New supply')unit=num(c.newcost)}
 else{L=labs(c).filter(l=>l.on);lab=L.reduce((s,l)=>s+l.h*l.rate,0);if(c.type==='new'){unit=(c.kind==='SUB'?num(c.sub.unit)||book('pumpbook',unitKey(c)):book('pumpbook',unitKey(c)))*(c.kind==='SUB'?Math.max(1,num(c.sub.qty)):1);if(c.kind==='SUB'&&+c.sub.acc)unit+=rate('pump','sub_kit')*Math.max(1,num(c.sub.qty))}}
 const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
 const t={imp:sum(parts.filter(x=>x.src==='Import'),x=>x.amt),loc:sum(parts.filter(x=>x.src!=='Import'),x=>x.amt),rec:sum(rec,x=>x.amt),out:sum(out,o=>num(o.v)),cons:sum(cons,o=>num(o.q||1)*num(o.v)),lab,unit};
 t.parts=t.imp+t.loc;t.total=t.parts+t.rec+t.out+t.cons+t.lab+t.unit;return {R0,parts,rec,out,cons,L,W,t}}
const evid=R0=>R0.filter(r=>(r.cond==='R'||r.cond==='RC')&&(!r.photos.length||!r.fail));
function pinit(){return {v:3,step:'setup',doc:'strip',type:'repair',kind:'AH',size:'6/4E-AH',cfg:'mixed',seal:'FF',brg:'STD',baKind:'STD',det:true,tag:'',serial:'',make:'',kw:'',duty:'',jobNo:'',recv:localDate(),orderNo:'',asRecv:'',findings:'',recommend:'',replyBy:'',angle:PHOTO_ANGLES[0],photos:[],ln:{},lab:{},labX:[],out:[],cons:[{d:'Bearing grease',q:1,u:'kg',v:0},{d:'Cleaning solvent, rags & degreaser',q:1,u:'lot',v:0},{d:'Primer & enamel paint',q:1,u:'lot',v:0}],sub:{range:'MMBZ',model:'MMBZ47.5',qty:1,unit:0,acc:1},fin:{}}}
const pnorm=c=>{if(c.v!==3){const n=pinit();if(c.v===2)['type','kind','size','cfg','seal','brg','baKind','det','tag','serial','make','kw','duty','findings','recommend','ln','lab','out','cons','fin'].forEach(k=>{if(c[k]!=null)n[k]=c[k]});Object.keys(c).forEach(k=>delete c[k]);Object.assign(c,n)}c.sub=c.sub||pinit().sub;c.photos=c.photos||[];c.fin=c.fin||{};c.out=c.out||[];c.cons=c.cons||[];c.labX=c.labX||[];return c};
function playout(c){if(c.kind==='AH')return LAY.ah({cfg:c.cfg,seal:c.seal,det:det(c),brg:c.brg});if(c.kind==='SP')return LAY.sp({cfg:c.cfg,det:det(c)});if(c.kind==='SUB')return LAY.sub({range:c.sub.range});return LAY.ba({baKind:c.baKind})}
function pview(c,paper){const L=playout(c),R0=prows(c),m={};R0.forEach(r=>m[r.id]=r.cond);const ok=new Set(R0.map(r=>r.id)),rep=c.type==='repair';
 return EV.render(L.parts.filter(p=>p.ids.some(i=>ok.has(i))).map(p=>({...p,ids:p.ids.filter(i=>ok.has(i))})),ids=>{if(!rep)return '';for(const i of ids)if(m[i])return m[i];return ''},{...L.o,uid:paper?'evp':'evs',paper})}
/* ================= MOTOR MODEL ================= */
function minit(){return {v:3,step:'setup',doc:'strip',job:'Rewind',kw:55,poles:4,volt:'525 V',frame:'',mount:'B3',make:'',serial:'',jobNo:'',recv:localDate(),orderNo:'',asRecv:'',findings:'',recommend:'',replyBy:'',angle:'Nameplate',photos:[],ln:{},wi:{},test:{},newcost:0,out:[],cons:[{d:'Varnish, insulation & sleeving sundries',q:1,u:'lot',v:0},{d:'Bearing grease',q:1,u:'kg',v:0}],fin:{}}}
const mnorm=c=>{if(c.v!==3){const n=minit();['kw','poles','volt','make','serial','job','newcost','frame','mount','ln','wi','test','out','findings'].forEach(k=>{if(c[k]!=null)n[k]=c[k]});Object.keys(c).forEach(k=>delete c[k]);Object.assign(c,n)}['ln','wi','test','fin'].forEach(k=>c[k]=c[k]||{});['out','cons','photos'].forEach(k=>c[k]=c[k]||[]);return c};
const mframe=c=>c.frame?num(c.frame):frameFor(c.kw);
function mrows(c){const f=mframe(c);return MOT_PARTS.filter(([id])=>!(id==='M40'&&!['B3','B35'].includes(c.mount))&&!(id==='M41'&&c.mount==='B3')&&!(id==='M44'&&f<160)).map(([id,no,name,g])=>{const l=lnOf(c,id),bk=f+'|'+id;return {id,no,name,g,pn:l.pn||'',mt:'',cond:l.cond||'',qty:has(l.qty)?num(l.qty):1,unit:'ea',rc:l.rc,fail:l.fail||'',note:l.note||'',wear:'',rem:l.rem||'',src:l.src||(MLOCAL.has(id)?'Local':'Import'),photos:l.photos||[],price:book('motbook',bk),bk,bkl:'Frame '+f+' '+name}})}
const mhas=(c,ids,cs)=>ids.some(i=>cs.includes((c.ln[i]||{}).cond));
function wauto(c,k){if(c.job==='New supply')return false;const rw=c.job==='Rewind'||mhas(c,['M10'],['R','RC']);
 return ({'M-STRIP':true,'M-TEST':true,'M-REWIND':rw,'M-VARN':rw,'M-BRG':true,'M-SHAFT':mhas(c,['M12'],['RC','R']),'M-BAL':rw||mhas(c,['M11'],['RC','R']),'M-FAN':mhas(c,['M30','M31','M32'],['RC']),'M-TB':mhas(c,['M01','M02','M03','M04','M05'],['RC'])})[k]??false}
const won=(c,k)=>c.wi[k]!=null?!!c.wi[k]:wauto(c,k);
function mwcost(c,k){const r=rrow('motitems',k);return r?num(r.v)*Math.sqrt(Math.max(num(c.kw),.1)/15)+num(r.kw)*num(c.kw):0}
const mname=c=>num(c.kw)+' kW '+c.poles+'-pole '+c.volt+' motor, frame '+mframe(c)+' '+c.mount+(c.make?' — '+c.make:'');
function mview(c,paper){const L=LAY.motor({mount:c.mount}),R0=mrows(c),m={};R0.forEach(r=>m[r.id]=r.cond);const ok=new Set(R0.map(r=>r.id));
 return EV.render(L.parts.filter(p=>p.ids.some(i=>ok.has(i))),ids=>{for(const i of ids)if(m[i])return m[i];return ''},{...L.o,uid:paper?'evmp':'evm',paper})}
/* ================= FINAL INSPECTION ITEMS ================= */
function pfin(c){const S0=[],add=(t,it)=>S0.push({t,it:it.filter(Boolean)}),sl=c.seal;
 add('A. Documentation & traceability',[['a1','Job card, strip report and approved quotation on file','Signed client order / approval referenced','R'],['a2','Parts fitted match procurement list (part no. & material)','Verified against delivery notes','R'],['a3','Material certificates / supplier CoCs filed','Certificates traceable to job no.','R'],['a4','All NCRs raised on this job closed out','No open NCRs','H']]);
 if(c.kind==='SUB'){add('B. Electrical',[['s1','Stator insulation resistance (megger)','≥ 100 MΩ at 500 / 1000 V DC — record','H'],['s2','Winding resistance balanced U-V / V-W / W-U','Within 2 % — record Ω','W'],['s3','Thermal motor protector continuity','Closed circuit at ambient','W'],['s4','Cable sheath & cores undamaged; cable gland sealed','No cuts, no water ingress','W']]);
  add('C. Hydraulic end',[['s5','Impeller fitted; clearance to end plate set','Free rotation, clearance recorded','H'],['s6','End plate and filter fitted and secured','Fasteners torqued','W'],c.sub.range==='MMBS'?['s7','Agitator head fitted and secured','Locked, runs true','W']:null]);
  add('D. Seals & oil chamber',[['s8','Mechanical seal faces seated; oil seals fitted','Faces clean, no chips','W'],['s9','Oil chamber filled with specified oil to level','Clean oil, level correct','W'],['s10','Oil chamber pressure / leak test','No leak at test pressure','H']]);
  add('E. Test & completion',[['s11','Run test: current per phase and rotation','Within nameplate current; correct rotation','H'],['s12','Paint, tag & nameplate','Finish complete; tag legible','R'],['s13','Final release — product conforms to order','Authorised by QC before dispatch','H']]);return S0}
 if(c.kind!=='BA')add('B. Wet end',[['b1','Wet-end configuration as quoted ('+CFGN[c.cfg]+')','Liner / impeller materials as per quotation','W'],c.kind==='AH'?['b2','Frame plate liner / insert seated and studs torqued','Seated flush, nuts torqued','W']:['b2','Casing & backliner seated, bolts torqued','Seated flush, bolts torqued','W'],['b3','Impeller fitted, O-ring in place, nose clearance set','Clearance recorded (mm)','H'],c.kind==='AH'?['b4','Throatbush & cover plate liner fitted; bolts torqued','Even torque, no liner pinch','W']:['b4','Strainers fitted and secured','Strainers intact, fasteners secure','W'],c.cfg==='metal'&&c.kind==='AH'?['b5','Intake & discharge joints fitted','Joints correctly seated','R']:null,c.kind==='SP'?['b6','Column, discharge pipe & mounting plate aligned','No distortion; flanges square','W']:null]);
 if(c.kind==='AH')add('C. Shaft seal — '+(AH_SEALS[sl]||AH_SEALS.FF).name,[['c1','Shaft sleeve fitted with new O-ring; no scoring','Sleeve OD within wear limit','W'],sl!=='DY'?['c2','Gland packing: correct rings, joints staggered 90°','Gland square, nuts finger-tight','W']:['c2','Dyna seal fitted per manufacturer instruction','Seal seated','W'],(sl==='FF'||sl==='LF')?['c3','Gland water connection & lantern ring position','Flush port aligned with lantern ring','R']:null,(sl==='EX'||sl==='DY')?['c4','Expeller & expeller ring clearance','Clearance recorded (mm)','W']:null]);
 add('D. Bearing assembly',[['d1','Correct bearings fitted (type & make recorded)','Designation matches parts list','R'],['d2','Bearings greased with specified grease & quantity','Grease type & mass recorded','W'],['d3','Shaft end float / axial play','Recorded (mm) within limits','H'],['d4','Shaft run-out at drive end','≤ 0.05 mm TIR','W'],['d5','Labyrinths, piston rings & set screws fitted','No rubbing','W'],['d6','Rotate by hand — smooth, no noise','Free, smooth rotation','H']]);
 add('E. Test & completion',[c.kind!=='BA'?['e1','Direction-of-rotation arrow fitted / verified','Arrow visible and correct','R']:null,['e2','Run / rotation test: bearing temperature and vibration','Recorded; no abnormal noise','W'],['e3','Paint finish to spec; tagged with job & serial no.','Finish complete; tag legible','R'],['e4','Openings blanked, shaft protected, packed for transport','Flanges covered','R'],['e5','Final release — product conforms to order','Authorised by QC before dispatch','H']]);
 if(c.type==='repair'){const R0=prows(c).filter(r=>['R','M','RC'].includes(r.cond));if(R0.length)add('F. Replaced & reconditioned parts',R0.map(r=>['p_'+r.id,(r.cond==='RC'?'Reconditioned: ':'New part fitted: ')+r.name+(r.pn?' ('+r.pn+')':''),r.cond==='RC'?'Repair verified to dimension / finish':'Part no. & material confirmed','W']))}
 return S0}
function mfin(c){const S0=[],add=(t,it)=>S0.push({t,it:it.filter(Boolean)});
 add('A. Documentation',[['a1','Job card, strip report and approved quotation on file','Client order referenced','R'],['a2','Winding data recorded (turns, wire size, connection)','Data sheet filed','R'],['a3','Bearing designations recorded','Matches parts list','R']]);
 add('B. Electrical tests',[['t1','Insulation resistance after repair (MΩ)','≥ 100 MΩ — record value','H'],['t2','Winding resistance U-V / V-W / W-U balanced','Within 2 % — record Ω','H'],['t3','Surge comparison test','No turn-to-turn fault','H'],['t4','No-load current & voltage per phase','Balanced, within nameplate','W']]);
 add('C. Mechanical',[['m1','Rotor balanced to grade (if rotor RC / rewind)','Balance report filed','W'],['m2','Bearings fitted & greased; end float correct','Free rotation','W'],['m3','Vibration DE / NDE (mm/s)','≤ 2.8 mm/s — record','W'],['m4','Bearing temperature after run (°C)','Stable — record','W'],['m5','Fan & cowl secure; no rubbing','No contact','R']]);
 add('D. Completion',[['f1','Terminal markings, links & gland correct','Correct connection for supply','W'],['f2','Direction of rotation checked','As required','R'],['f3','Paint, nameplate & job tag','Complete and legible','R'],['f4','Final release — conforms to order','Authorised by QC before dispatch','H']]);return S0}
const finStats=(F,fin)=>{let n=0,d=0,f=0;F.forEach(s=>s.it.forEach(i=>{n++;const r=(fin[i[0]]||{}).r;if(r)d++;if(r==='F')f++}));return {n,d,f}};
/* ================= UI ================= */
const chips=(id,cond)=>`<div class="chips2">${['OK','W','R','RC','M','NA'].map(k=>`<button class="chip2${cond===k?' on':''}" data-pc="${id}" data-v="${k}" style="--cc:${EV.COND[k]}" title="${CL[k]}">${k}</button>`).join('')}</div>`;
const thumbs=(arr,key)=>arr.map((p,i)=>`<span class="thumb"><img src="${esc(psrc(p))}" alt="${esc(p.angle||p.name||'photo')}">${p.angle?`<em>${esc(p.angle)}</em>`:''}<button class="x" data-pphdel="${key}|${i}" aria-label="Remove photo">✕</button></span>`).join('');
function steps(c,isMot){const rep=isMot?c.job!=='New supply':c.type==='repair';const L=isMot?(rep?[['setup','Setup'],['strip','Strip & assess'],['lab','Work items & outsourced'],['cost','Costing'],['fin','Test & inspection'],['docs','Documents']]:[['setup','Setup'],['cost','Costing'],['docs','Documents']])
 :(rep?[['setup','Setup'],['strip','Strip & assess'],['lab','Labour & outsourced'],['cost','Costing'],['fin','Final inspection'],['docs','Documents']]:[['setup','Setup'],['lab','Labour & extras'],['cost','Costing'],['fin','Final inspection'],['docs','Documents']]);
 if(!L.find(x=>x[0]===c.step))c.step='setup';return L}
function bar(c,isMot){const L=steps(c,isMot),R0=isMot?mrows(c):prows(c),rep=isMot?c.job!=='New supply':c.type==='repair',ev=rep?evid(R0).length:0,F=isMot?mfin(c):pfin(c),fs=finStats(F,c.fin);
 const badge=k=>k==='strip'?`<small>${R0.filter(r=>r.cond).length}/${R0.length}${ev?' · '+ev+' need evidence':''}</small>`:k==='fin'?`<small>${fs.d}/${fs.n}</small>`:'';
 return `<div class="jbar"><div><b>${esc(c.jobNo||'New job')}</b> · ${esc(S.setup.client||'client not set')} <span class="note">${esc(isMot?mname(c):pdesc(c))} · ${rep?(isMot?c.job:'Repair'):'New supply'}</span></div><div class="row"><button class="btn btn-g btn-sm" data-undo="1" title="Undo (Ctrl+Z)">↶ Undo</button><button class="btn btn-g btn-sm" data-redo="1" title="Redo (Ctrl+Shift+Z)">↷ Redo</button></div></div>
 <div class="stepbar" role="tablist">${L.map(([k,n])=>`<button role="tab" class="stp" aria-selected="${c.step===k}" data-pstep="${k}">${n}${badge(k)}</button>`).join('')}</div>`}
function recvBlock(c){return `<div class="pph5">Photos before strip (as received)</div><div class="row" style="align-items:flex-end"><div class="f" style="min-width:220px"><label>Angle</label><select data-c="angle" data-re="1">${PHOTO_ANGLES.map(a=>`<option ${c.angle===a?'selected':''}>${a}</option>`).join('')}</select></div><label class="btn btn-g btn-sm file">+ Add photos<input type="file" accept="image/*" multiple data-pph="__recv"></label></div><div class="thumbs">${thumbs(c.photos,'__recv')||'<span class="note">No photographs before strip recorded yet.</span>'}</div>
 <div class="grid g2" style="margin-top:10px"><div class="f"><label>Condition as received</label><textarea data-c="asRecv" placeholder="e.g. Received bare shaft, without motor. Gland leaking, discharge flange paint damaged.">${esc(c.asRecv||'')}</textarea></div><div class="grid g2"><div class="f"><label>Job no.</label><input data-c="jobNo" value="${esc(c.jobNo||'')}"></div><div class="f"><label>Received</label><input type="date" data-c="recv" value="${esc(c.recv||'')}"></div><div class="f"><label>Client order no.</label><input data-c="orderNo" value="${esc(c.orderNo||'')}"></div></div></div>`}
function stripTable(c,isMot){const R0=isMot?mrows(c):prows(c);let g=null,h='';const cols=isMot?9:11;
 R0.forEach(r=>{if(r.g!==g){g=r.g;h+=`<tr class="grp"><td colspan="${cols}">${esc(g)}</td></tr>`}const col=r.cond?EV.COND[r.cond]:'transparent',ev=r.cond==='R'||r.cond==='RC';
  h+=`<tr class="srow" style="box-shadow:inset 3px 0 0 ${col}${ev?';background:rgba(224,83,63,.05)':''}"><td style="font-family:'IBM Plex Mono'">${esc(r.no)}</td><td><input data-c="ln.${r.id}.pn" value="${esc(r.pn)}" style="width:110px;font-family:'IBM Plex Mono'" aria-label="Part no."></td><td>${esc(r.name)}</td>${isMot?'':`<td class="note">${esc(r.mt)}</td>`}<td>${chips(r.id,r.cond)}</td>${isMot?'':`<td><input type="number" data-c="ln.${r.id}.wear" value="${esc(r.wear)}" placeholder="%" style="width:58px;text-align:right" aria-label="Wear %"></td>`}<td class="n"><input type="number" data-c="ln.${r.id}.qty" value="${r.qty}" style="width:56px;text-align:right" aria-label="Qty"><div class="note">${r.unit}</div></td><td><select data-c="ln.${r.id}.src" data-re="1" aria-label="Source">${['Import','Local','Outsourced'].map(s=>`<option ${r.src===s?'selected':''}>${s}</option>`).join('')}</select></td><td><input type="number" step="0.01" data-pb="${isMot?'motbook':'pumpbook'}|${esc(r.bk)}" data-pl="${esc(r.bkl)}" value="${r.price||''}" placeholder="0.00" style="width:96px;text-align:right" aria-label="Unit cost"></td><td><input data-c="ln.${r.id}.rem" value="${esc(r.rem)}" placeholder="${r.cond==='RC'?'what to recondition':''}" aria-label="Remarks">${r.cond==='RC'?`<input type="number" step="0.01" data-c="ln.${r.id}.rc" value="${esc(r.rc??'')}" placeholder="repair cost R${isMot?'':' (default '+num(rate('pump','repair_pct'))+'% of new)'}" style="margin-top:4px" aria-label="Repair cost">`:''}</td></tr>`;
  if(ev)h+=`<tr class="evrow"><td></td><td colspan="${cols-1}"><div class="evg"><div><div class="evl${r.photos.length?'':' req'}">${r.photos.length?'Photos':'Photo required'}</div><div class="thumbs">${thumbs(r.photos,r.id)}<label class="btn btn-sm file evadd">Add photo<input type="file" accept="image/*" multiple data-pph="${r.id}"></label></div></div><div><div class="evl${r.fail?'':' req'}">${r.fail?'Failure cause':'Possible failure cause required'}</div><select data-c="ln.${r.id}.fail" data-re="1" aria-label="Failure cause">${(isMot?MFAIL:FAIL).map(([k,l])=>`<option value="${k}" ${r.fail===k?'selected':''}>${k?l:'Select cause…'}</option>`).join('')}</select></div><div><div class="evl">Cause note</div><input data-c="ln.${r.id}.note" value="${esc(r.note)}" placeholder="${isMot?'e.g. Burnt phase U, varnish discoloured':'e.g. Pitting on vane leading edge – check suction conditions'}"></div></div></td></tr>`});
 return `<div class="tw" style="max-height:none"><table class="stbl"><thead><tr><th>No.</th><th>Part no.</th><th>Description</th>${isMot?'':'<th>Material</th>'}<th>Condition</th>${isMot?'':'<th>Wear %</th>'}<th class="n">Qty</th><th>Source</th><th>Unit cost (R)</th><th>Remarks / repair cost</th></tr></thead><tbody>${h}</tbody></table></div>`}
function listsHtml(c){return `<div class="tw" style="max-height:none"><table><thead><tr><th>Outsourced work</th><th>Supplier</th><th class="n">Cost (R)</th><th></th></tr></thead><tbody>${c.out.map((o,i)=>`<tr><td><input data-c="out.${i}.d" value="${esc(o.d)}" placeholder="e.g. Machine shaft, metal spray sleeve" aria-label="Work"></td><td><input data-c="out.${i}.sup" value="${esc(o.sup||'')}" aria-label="Supplier"></td><td class="n"><input type="number" data-c="out.${i}.v" value="${o.v}" style="width:110px;text-align:right" aria-label="Cost"></td><td><button class="x" data-psa="odel" data-i="${i}" aria-label="Remove">✕</button></td></tr>`).join('')||'<tr><td colspan="4" class="note">None</td></tr>'}</tbody></table></div><button class="btn btn-g btn-sm" data-psa="oadd" style="margin-top:6px">+ Outsourced item</button>
 <div class="tw" style="max-height:none;margin-top:12px"><table><thead><tr><th>Consumable</th><th class="n">Qty</th><th>Unit</th><th class="n">Unit cost (R)</th><th></th></tr></thead><tbody>${c.cons.map((o,i)=>`<tr><td><input data-c="cons.${i}.d" value="${esc(o.d)}" aria-label="Consumable"></td><td class="n"><input type="number" data-c="cons.${i}.q" value="${o.q}" style="width:60px;text-align:right" aria-label="Qty"></td><td><input data-c="cons.${i}.u" value="${esc(o.u)}" style="width:56px" aria-label="Unit"></td><td class="n"><input type="number" data-c="cons.${i}.v" value="${o.v}" style="width:100px;text-align:right" aria-label="Cost"></td><td><button class="x" data-psa="cdel" data-i="${i}" aria-label="Remove">✕</button></td></tr>`).join('')}</tbody></table></div><button class="btn btn-g btn-sm" data-psa="cadd" style="margin-top:6px">+ Consumable</button>`}
function costHtml(c,isMot){const {t,parts,rec}=costOf(c,isMot),bu=isMot?'mot':'pump',k=mk(bu),newP=!isMot&&c.type==='repair'?book('pumpbook',unitKey(c)):0;
 const L=[['Supply (new unit)',t.unit],['Imported parts',t.imp],['Local parts',t.loc],['Reconditioning',t.rec],['Outsourced work',t.out],['Consumables',t.cons],[isMot?'Work items (workshop labour)':'Labour',t.lab]].filter(x=>x[1]||x[0]==='Labour');
 return card('Costing',`<div class="grid g2"><div class="tw" style="max-height:none"><table><thead><tr><th>Cost group</th><th class="n">Direct cost</th><th class="n">Sell</th></tr></thead><tbody>${L.map(([l,v])=>`<tr><td>${l}</td><td class="n">${R(v)}</td><td class="n">${R(v*k)}</td></tr>`).join('')}<tr class="tot"><td><b>Total</b></td><td class="n"><b>${R(t.total)}</b></td><td class="n"><b>${R(t.total*k)}</b></td></tr></tbody></table></div>
 <div><div class="big"><div class="l">Sell excl VAT (×${k.toFixed(3)} ${BU[bu].name} opex &amp; margin)</div><div class="v">${R(t.total*k)}</div><div class="s">${parts.length} parts to order · ${rec.length} to recondition</div></div>${newP?`<div class="gp${t.total*k>newP*k*.7?' bad':''}"><b>${(t.total/newP*100).toFixed(0)}% of new</b>Repair against a new ${esc(szc(c).name)} at ${R(newP)} cost.${t.total>newP*.7?' Over 70 % — consider quoting a new pump.':''}</div>`:''}</div></div>
 <div class="grid g2" style="margin-top:12px"><div class="f"><label>Findings</label><textarea data-c="findings">${esc(c.findings||'')}</textarea></div><div class="f"><label>Recommendations</label><textarea data-c="recommend">${esc(c.recommend||'')}</textarea></div></div>${outBox()}`,'Push adds the lines to the BOQ and pricing ladder')}
function finHtml(c,isMot){const F=isMot?mfin(c):pfin(c),fs=finStats(F,c.fin);
 const tests=isMot?(()=>{const T=c.test,ti=(l,k)=>`<div class="f"><label>${l}</label><input data-c="test.${k}" value="${esc(T[k]||'')}"></div>`;return card('Electrical test readings',`<div class="grid g4">${ti('Insulation resistance before (MΩ)','ir0')}${ti('Insulation resistance after (MΩ)','ir')}${ti('Winding resistance U-V (Ω)','ru')}${ti('Winding resistance V-W (Ω)','rv')}${ti('Winding resistance W-U (Ω)','rw')}${ti('Surge comparison result','surge')}${ti('No-load current (A)','nl')}${ti('Vibration DE / NDE (mm/s)','vib')}${ti('Bearing temperature (°C)','temp')}</div>`)})():'';
 return `<p class="note" style="margin:0 0 10px">Release checks per ISO 9001:2015 clause 8.6. <b>H</b> = hold point (work stops until signed), <b>W</b> = witness point, <b>R</b> = record review. Results print on the ${isMot?'Test & Inspection Record':'Final Inspection & Test Record'} for client signature. <span class="badge b-new">${fs.d}/${fs.n} complete</span>${fs.f?` <span class="badge b-bad">${fs.f} failed</span>`:''}</p>`+tests+F.map(s=>card(esc(s.t),s.it.map(([k,txt,cr,ty])=>{const v=c.fin[k]||(c.fin[k]={r:'',v:'',i:''});return `<div class="finrow"><span class="ty ty${ty}">${ty}</span><div class="ft"><b>${esc(txt)}</b><span>${esc(cr)}</span></div><div class="pfn">${[['P','Pass'],['F','Fail'],['N','N/A']].map(([x,l])=>`<button class="${v.r===x?'on '+x:''}" data-pf="${k}" data-v="${x}">${l}</button>`).join('')}</div><input data-c="fin.${k}.v" value="${esc(v.v)}" placeholder="Value / remark" aria-label="Value"><input data-c="fin.${k}.i" value="${esc(v.i)}" placeholder="Initials" style="width:80px" aria-label="Initials"></div>`}).join(''))).join('')}
function pform(c){pnorm(c);const rep=c.type==='repair',L=steps(c,false);let body='';
 if(c.step==='setup'){const kinds=pills('kind',[['AH','AH slurry pump'],['SP','SP sump pump'],['BA','Bearing assembly'],['SUB','Submersible (MMBZ / MMBS / MMSH)']]);
  let f;if(c.kind==='SUB'){const m=subModel(c),R0=SUBM[c.sub.range]||SUBM.MMBZ;f=`<div class="grid g4">${sel('Job','type',[['repair','Repair (strip & quote)'],['new','New supply']])}${sel('Range','sub.range',Object.keys(SUBM).map(k=>[k,SUBM[k].name]))}${sel('Model','sub.model',R0.models.map(x=>[x[0],x[0]+' — '+x[3]+' kW · '+x[1]+' m³/h @ '+x[2]+' m']))}${inp('Serial no.','serial','text')}${inp('Tag / position','tag','text')}${inp('Duty / application','duty','text')}${c.type==='new'?inp('Quantity','sub.qty')+sel('Float switch & cable kit','sub.acc',[[1,'Include'],[0,'Exclude']]):''}</div>
   <div class="specs">${[['Flow',m[1]+' m³/h'],['Head',m[2]+' m'],['Power',m[3]+' kW'],['Speed',R0.rpm+' rpm'],['Outlet',m[4]+' mm'+(c.sub.range==='MMSH'?'':' / in')],['Voltage','380 / 525 V'],['Gross mass',m[5]?m[5]+' kg':'on request']].map(([a,b])=>`<div><span>${a}</span><b>${esc(b)}</b></div>`).join('')}</div>`}
  else{const sizes=sizeList(c.kind).map(s=>[s[0],s[0]]);f=`<div class="grid g4">${sel('Job','type',[['repair','Repair (strip & quote)'],['new','New supply']])}${sel(c.kind==='BA'?'Frame':'Pump size','size',sizes)}${c.kind!=='BA'?sel('Wet end','cfg',Object.entries(CFGN)):sel('Bearing assembly','baKind',[['STD','AH standard'],['HC','AH high capacity'],['SP','SP vertical spindle']])}${c.kind==='AH'?sel('Shaft seal','seal',Object.entries(AH_SEALS).map(([k,v])=>[k,v.name]))+sel('Bearing assembly','brg',[['STD','Standard'],['HC','High capacity']]):''}${rep&&c.kind!=='BA'?sel('Bearing assembly on strip','det',[['true','Strip into components'],['false','Quote as one assembly']]):''}${inp('Tag / position','tag','text')}${inp('Serial no.','serial','text')}${inp('Make','make','text')}${inp('Motor kW','kw','text')}${inp('Duty / application','duty','text')}</div>`}
  const np=c.type==='new'?`<div class="grid g4" style="margin-top:10px"><div class="f"><label>Supply price — ${esc(c.kind==='SUB'?subModel(c)[0]:pdesc(c))} (R each)</label><input type="number" step="0.01" data-pb="pumpbook|${esc(unitKey(c))}" data-pl="${esc('Supply: '+pdesc(c))}" value="${book('pumpbook',unitKey(c))||''}" placeholder="landed / supplier cost"></div></div>`:'';
  body=kinds+card('Pump & job',f+np+recvBlock(c),'New supply or repair → pump type → size / model → wet end → seal')+card('Exploded view — '+esc(pdesc(c)),`<div class="evwrap">${pview(c)}</div>${rep?'<p class="note" style="margin-top:6px">Set conditions on the drawing or the table under Strip &amp; assess.</p>':''}`,'Original MMSS drawing')}
 else if(c.step==='strip')body=card('Exploded view',`<div class="evwrap">${pview(c)}</div>${EV.legend()}`,esc(pdesc(c)))+card('Strip & assess — '+esc(szc(c).name),stripTable(c,false)+`<p class="note" style="margin-top:8px">Parts marked Replace or Recondition need a photo and a possible failure cause before the strip report is issued. Unit costs are saved to Rate Library › Pump Price Book per size.</p>`);
 else if(c.step==='lab'){const Ls=labs(c);body=card('Labour',`<div class="tw" style="max-height:none"><table><thead><tr><th>Include</th><th>Activity</th><th>Trade</th><th class="n">Hours</th><th class="n">Rate</th><th class="n">Cost</th><th></th></tr></thead><tbody>${Ls.map(l=>l.x!=null?`<tr><td></td><td><input data-c="labX.${l.x}.d" value="${esc(c.labX[l.x].d||'')}" placeholder="Additional labour" aria-label="Activity"></td><td><select data-c="labX.${l.x}.t" data-re="1">${Object.keys(TR).map(t=>`<option ${l.t===t?'selected':''}>${t}</option>`).join('')}</select></td><td class="n"><input type="number" step="0.5" data-c="labX.${l.x}.h" value="${l.h}" style="width:70px;text-align:right"></td><td class="n">${R(l.rate)}</td><td class="n">${R(l.h*l.rate)}</td><td><button class="x" data-psa="xdel" data-i="${l.x}" aria-label="Remove">✕</button></td></tr>`
  :`<tr${l.on?'':' style="opacity:.45"'}><td><input type="checkbox" data-c="lab.${l.id}.on" data-re="1" ${l.on?'checked':''} style="width:18px;height:18px;accent-color:var(--accent)" aria-label="Include"></td><td>${esc(l.d)}</td><td class="note">${l.t}</td><td class="n"><input type="number" step="0.5" data-c="lab.${l.id}.h" value="${l.h}" style="width:70px;text-align:right" aria-label="Hours"></td><td class="n">${R(l.rate)}</td><td class="n">${R(l.h*l.rate)}</td><td></td></tr>`).join('')}</tbody></table></div><button class="btn btn-g btn-sm" data-psa="xadd" style="margin-top:6px">+ Additional labour</button><p class="note" style="margin-top:6px">Hours scale with pump size (factor ${szc(c).k.toFixed(2)}). Trade rates under Rate Library › Pumps.</p>`)+card(rep?'Outsourced work & consumables':'Extras & consumables',listsHtml(c))}
 else if(c.step==='cost')body=costHtml(c,false);
 else if(c.step==='fin')body=finHtml(c,false);
 else body=docsHtml(c,false);
 return bar(c,false)+body}
function mform(c){mnorm(c);const nw=c.job==='New supply';steps(c,true);let body='';
 if(c.step==='setup')body=card('Motor & job',`<div class="grid g4">${sel('Job','job',['Rewind','Repair & service','New supply'])}${inp('Rating (kW)','kw')}${sel('Poles','poles',[2,4,6,8])}${sel('Voltage','volt',['400 V','525 V','1000 V','3300 V'])}${sel('IEC frame','frame',[['','Auto ('+frameFor(c.kw)+')'],...FRAMES.map(f=>[f,f])])}${sel('Mounting','mount',[['B3','B3 foot'],['B5','B5 flange'],['B14','B14 face'],['B35','B35 foot + flange']])}${inp('Make / model','make','text')}${inp('Serial no.','serial','text')}${inp('Tag / position','tag','text')}${nw?inp('Supplier cost (R)','newcost'):''}</div>${nw?'':recvBlock(c)}`,'Rewind, repair & service, or new supply')+card('Exploded view — '+esc(mname(c)),`<div class="evwrap">${mview(c)}</div>`,'Original MMSS drawing — TEFC induction motor');
 else if(c.step==='strip')body=card('Exploded view',`<div class="evwrap">${mview(c)}</div>${EV.legend()}`,esc(mname(c)))+card('Strip & assess',stripTable(c,true)+`<p class="note" style="margin-top:8px">Replace / Recondition need a photo and failure cause. Findings tick the work items (stator → rewind & varnish, shaft, rotor, fan, terminal box). Part prices are saved to Rate Library › Motor Price Book per frame.</p>`);
 else if(c.step==='lab')body=card('Work items',`<div class="tw" style="max-height:none"><table><thead><tr><th>Include</th><th>Work item</th><th></th><th class="n">Est. cost</th></tr></thead><tbody>${rows('motitems').map(r=>{const on=won(c,r.k),au=c.wi[r.k]==null;return `<tr${on?'':' style="opacity:.5"'}><td><input type="checkbox" data-c="wi.${r.k}" data-re="1" ${on?'checked':''} style="width:18px;height:18px;accent-color:var(--accent)" aria-label="Include ${esc(r.l)}"></td><td>${esc(r.l)}</td><td class="note">${au?'auto':'set by you'}</td><td class="n${r.ph?' ph':''}">${R(mwcost(c,r.k))}</td></tr>`}).join('')}</tbody></table></div><div class="row" style="margin-top:6px"><button class="btn btn-g btn-sm" data-psa="wauto">Reset to auto from findings</button><span class="note">Cost = base @ 15 kW × √(kW/15) + per-kW part, from Rate Library › Motor Work Items.</span></div>`)+card('Outsourced work & consumables',listsHtml(c));
 else if(c.step==='cost')body=costHtml(c,true);
 else if(c.step==='fin')body=finHtml(c,true);
 else body=docsHtml(c,true);
 return bar(c,true)+body}
function prun(c){pnorm(c);const {parts,rec,L,t}=costOf(c,false),nm=pdesc(c)+(c.tag?' · tag '+c.tag:'')+(c.serial?' · S/N '+c.serial:'');
 const rows0=[];if(t.unit)rows0.push(['Supply',t.unit]);if(t.imp)rows0.push(['Imported parts',t.imp]);if(t.loc)rows0.push(['Local parts',t.loc]);if(t.rec)rows0.push(['Reconditioning ('+rec.length+')',t.rec]);if(t.out)rows0.push(['Outsourced work',t.out]);if(t.cons)rows0.push(['Consumables',t.cons]);rows0.push(['Labour '+L.reduce((s,l)=>s+l.h,0)+' h',t.lab]);
 const lines=[];if(t.unit)lines.push({desc:'Supply — '+nm+(c.kind==='SUB'&&+c.sub.acc?' incl float switch & cable kit':''),qty:c.kind==='SUB'?Math.max(1,num(c.sub.qty)):1,unit:'ea',cost:t.unit/(c.kind==='SUB'?Math.max(1,num(c.sub.qty)):1)});
 if(t.parts)lines.push({desc:'Replacement parts per strip report — '+nm,qty:1,unit:'lot',cost:t.parts});if(t.rec+t.out)lines.push({desc:'Reconditioning & outsourced work — '+nm,qty:1,unit:'lot',cost:t.rec+t.out});if(t.cons)lines.push({desc:'Consumables — '+nm,qty:1,unit:'lot',cost:t.cons});
 if(t.lab)lines.push({desc:(c.type==='new'?'Pre-delivery inspection — ':'Strip, inspect, rebuild & test — ')+nm,qty:1,unit:'lot',cost:t.lab});return {rows:rows0,lines}}
function mrun(c){mnorm(c);const nm=mname(c)+(c.serial?' · S/N '+c.serial:'');if(c.job==='New supply')return {rows:[['Supplier cost',num(c.newcost)]],lines:[{desc:'Supply '+nm,qty:1,unit:'ea',cost:num(c.newcost)}]};
 const {W,parts,rec,t}=costOf(c,true),rows0=W.map(w=>[w.l,w.amt]);if(t.parts)rows0.push(['Replacement parts ('+parts.length+')',t.parts]);if(t.rec+t.out)rows0.push(['Recondition & outsourced',t.rec+t.out]);if(t.cons)rows0.push(['Consumables',t.cons]);
 return {rows:rows0,lines:[{desc:c.job+' — '+nm+' ('+W.length+' work items)',qty:1,unit:'lot',cost:t.lab},{desc:'Replacement parts per strip report — '+nm,qty:1,unit:'lot',cost:t.parts},{desc:'Reconditioning & outsourced work — '+nm,qty:1,unit:'lot',cost:t.rec+t.out},{desc:'Consumables — '+nm,qty:1,unit:'lot',cost:t.cons}].filter(l=>l.cost>0)}}
/* ================= DOCUMENTS ================= */
const DOCS={p:[['strip','Strip & Quote Report','PMP-F-001'],['proc','Procurement List (internal)','PMP-F-002'],['quote','Quotation','PMP-F-003'],['rfq','Request for Quotation','PMP-F-004'],['fin','Final Inspection & Test Record','PMP-QCP-001']],
 m:[['strip','Motor Strip Report','MOT-F-001'],['proc','Procurement List (internal)','MOT-F-002'],['quote','Quotation','MOT-F-003'],['rfq','Request for Quotation','MOT-F-004'],['fin','Test & Inspection Record','MOT-QCP-001']]};
const cpill=c=>c?`<span class="cpill" style="background:${EV.COND[c]}">${c}</span>`:'';
function phd(c,isMot,title,no){const e=ENT[S.entity],rep=isMot?c.job!=='New supply':c.type==='repair';return `<div class="dph"><img src="${e.logo}" alt="${esc(e.alt)}"><div class="dpt"><div class="dpk">${esc((isMot?'Motors':'Pumps')+' · '+(rep?(isMot?c.job:'Repair'):'New supply'))}</div><h3>${esc(title)}</h3><div class="dpn">Doc no. ${esc(e.pre+'-'+no)} · Rev 0 · ISO 9001:2015</div></div></div>`}
function pinfo(c,isMot){const s=S.setup,P=[['Client',s.client],['Job no.',c.jobNo],['Site / plant',s.site],['Quote no.',s.quoteNo],['Contact',s.contact],['Date',fdte(s.date)],[isMot?'Motor':'Pump',isMot?mname(c):pdesc(c)],['Client order',c.orderNo],['Tag / position',c.tag],['Serial no.',c.serial]];let h='<table class="dpi">';for(let i=0;i<P.length;i+=2)h+=`<tr><td class="l">${P[i][0]}</td><td>${esc(P[i][1]||'')}</td><td class="l">${P[i+1][0]}</td><td>${esc(P[i+1][1]||'')}</td></tr>`;return h+'</table>'}
const fdte=s=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(s||'');return m?(+m[3])+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m[2]-1]+' '+m[1]:(s||'')};
const sec=(n,t)=>`<div class="dps">${n}. ${esc(t)}</div>`;
const sgn=(a,b)=>`<div class="sign"><div>${a} — name, signature, date</div><div>${b} — name, signature, date</div></div>`;
const foot=()=>`<div class="foot">${esc(ENT[S.entity].legal)} · ISO 9001:2015 controlled document</div>`;
function docData(c,isMot,k){const D=(isMot?DOCS.m:DOCS.p).find(x=>x[0]===k)||(isMot?DOCS.m:DOCS.p)[0],R0=isMot?mrows(c):prows(c),co=costOf(c,isMot),bu=isMot?'mot':'pump',mkk=mk(bu),e=ENT[S.entity];let h=phd(c,isMot,D[1],D[2])+pinfo(c,isMot),xl=[];
 if(k==='strip'){const cnt={};R0.forEach(r=>cnt[r.cond||'']=(cnt[r.cond||'']||0)+1);
  h+=sec(1,'Condition as received')+`<div class="dpbox">${esc(c.asRecv||'—')}</div><div class="dpchips">${[['Received',fdte(c.recv)],['Make',c.make],[isMot?'Rating':'Motor',isMot?num(c.kw)+' kW':(c.kw?c.kw+' kW':'')],['Duty',c.duty]].filter(x=>x[1]).map(([a,b])=>`<span>${a} <b>${esc(b)}</b></span>`).join('')}</div>${c.photos.length?`<div class="dpph">${c.photos.map(p=>`<figure><img src="${esc(psrc(p))}"><figcaption>${esc(p.angle||'')}</figcaption></figure>`).join('')}</div>`:'<p class="dpwarn">No photographs before strip recorded.</p>'}`;
  h+=sec(2,'Exploded schematic')+`<div class="dpev">${isMot?mview(c,true):pview(c,true)}</div>`;
  h+=sec(3,'Strip inspection findings')+`<div class="dpchips">${[['OK','Serviceable'],['W','Worn – re-use'],['R','Replace'],['RC','Recondition'],['M','Missing'],['NA','Not fitted']].map(([x,l])=>`<span>${cpill(x)} ${l}: <b>${cnt[x]||0}</b></span>`).join('')}<span>Not assessed: <b>${cnt['']||0}</b></span></div>`;
  let g=null,rs='';R0.forEach(r=>{if(r.g!==g){g=r.g;rs+=`<tr class="grp"><td colspan="${isMot?6:8}">${esc(g)}</td></tr>`}rs+=`<tr><td>${esc(r.no)}</td><td>${esc(r.pn)}</td><td>${esc(r.name)}</td>${isMot?'':`<td>${esc(r.mt)}</td>`}<td>${cpill(r.cond)}</td>${isMot?'':`<td>${r.wear?esc(r.wear)+'%':''}</td>`}<td>${r.qty}</td><td>${esc(ACT[r.cond]+(r.rem?' – '+r.rem:''))}</td></tr>`});
  h+=`<table><thead><tr><th>No.</th><th>Part no.</th><th>Description</th>${isMot?'':'<th>Material</th>'}<th>Cond.</th>${isMot?'':'<th>Wear</th>'}<th>Qty</th><th>Action / remarks</th></tr></thead><tbody>${rs}</tbody></table>`;
  const E=R0.filter(r=>r.cond==='R'||r.cond==='RC');if(E.length)h+=sec(4,'Evidence — replaced & reconditioned parts')+E.map(r=>`<div class="dpevd"><div><b>${esc(r.no)} · ${esc(r.name)}</b> ${cpill(r.cond)} <span>${esc(((isMot?MFAIL:FAIL).find(x=>x[0]===r.fail)||['',''])[1]||'Cause not recorded')}</span>${r.note?`<div>${esc(r.note)}</div>`:''}</div>${r.photos.length?`<div class="dpph">${r.photos.map(p=>`<figure><img src="${esc(psrc(p))}"></figure>`).join('')}</div>`:'<p class="dpwarn">No photo</p>'}</div>`).join('');
  if(isMot){h+=sec(E.length?5:4,'Work required')+`<table><tbody>${co.W.map(w=>`<tr><td>${esc(w.l)}</td></tr>`).join('')}</tbody></table>`}
  if(c.findings||c.recommend)h+=sec(isMot?(E.length?6:5):(E.length?5:4),'Findings & recommendations')+`<div class="dpbox">${esc(c.findings||'')}${c.recommend?`<br><b>Recommendation:</b> ${esc(c.recommend)}`:''}</div>`;
  h+=sgn('Inspected by','Approved by');xl=[['No.','Part no.','Description','Material','Condition','Wear %','Qty','Action / remarks','Failure cause'],...R0.map(r=>[r.no,r.pn,r.name,r.mt,r.cond,r.wear,r.qty,ACT[r.cond]+(r.rem?' – '+r.rem:''),((isMot?MFAIL:FAIL).find(x=>x[0]===r.fail)||['',''])[1]])]}
 else if(k==='proc'||k==='rfq'){const rfq=k==='rfq',grp={Import:[],Local:[],Outsourced:[]};co.parts.forEach(r=>(grp[r.src]||grp.Local).push(r));
  let rs='';Object.entries(grp).forEach(([s,a])=>{if(!a.length)return;rs+=`<tr class="grp"><td colspan="7">${s}</td></tr>`+a.map(r=>`<tr><td>${esc(r.pn||r.no)}</td><td>${esc(r.name)}</td><td>${esc(r.mt||'')}</td><td>${r.qty} ${r.unit}</td><td>${r.cond==='M'?'Missing':'Replace'}</td><td>${rfq?'':R(r.price)}</td><td>${rfq?'':R(r.amt)}</td></tr>`).join('')});
  if(co.rec.length||co.out.length)rs+=`<tr class="grp"><td colspan="7">Reconditioning &amp; outsourced work</td></tr>`+co.rec.map(r=>`<tr><td>${esc(r.pn||r.no)}</td><td>Recondition ${esc(r.name.toLowerCase())}${r.rem?' – '+esc(r.rem):''}</td><td></td><td>1 lot</td><td>Recondition</td><td></td><td>${rfq?'':R(r.amt)}</td></tr>`).join('')+co.out.map(o=>`<tr><td></td><td>${esc(o.d)}</td><td>${esc(o.sup||'')}</td><td>1 lot</td><td>Outsourced</td><td></td><td>${rfq?'':R(num(o.v))}</td></tr>`).join('');
  if(!rfq&&co.cons.length)rs+=`<tr class="grp"><td colspan="7">Consumables</td></tr>`+co.cons.map(o=>`<tr><td></td><td>${esc(o.d)}</td><td></td><td>${o.q} ${esc(o.u)}</td><td>Consumable</td><td>${R(num(o.v))}</td><td>${R(num(o.q)*num(o.v))}</td></tr>`).join('');
  h+=(rfq?`<p style="margin:10px 0">Please quote your best price and lead time for the items below${c.replyBy?' by <b>'+esc(fdte(c.replyBy))+'</b>':''}. Quote our reference ${esc(S.setup.quoteNo)}${c.jobNo?' / job '+esc(c.jobNo):''}.</p>`:'')+`<table><thead><tr><th>Part no.</th><th>Description</th><th>Material / supplier</th><th>Qty</th><th>Action</th><th>${rfq?'Your unit price':'Unit cost'}</th><th>${rfq?'Lead time':'Line cost'}</th></tr></thead><tbody>${rs||'<tr><td colspan="7" style="text-align:center;color:#888">Nothing to order</td></tr>'}</tbody></table>`+(rfq?'':`<p style="margin-top:10px"><b>Imported ${R(co.t.imp)} · local ${R(co.t.loc)} · recondition ${R(co.t.rec)} · outsourced ${R(co.t.out)} · consumables ${R(co.t.cons)}</b></p>`)+sgn(rfq?'Requested by':'Prepared by',rfq?'Supplier':'Approved by');
  xl=[['Part no.','Description','Material / supplier','Qty','Unit','Action','Unit cost','Line cost'],...co.parts.map(r=>[r.pn||r.no,r.name,r.mt||'',r.qty,r.unit,r.cond==='M'?'Missing':'Replace',rfq?'':r.price,rfq?'':r.amt]),...co.rec.map(r=>[r.pn||r.no,'Recondition '+r.name,'',1,'lot','Recondition','',rfq?'':r.amt]),...co.out.map(o=>['',o.d,o.sup||'',1,'lot','Outsourced','',rfq?'':num(o.v)])]}
 else if(k==='quote'){const t=co.t,L=[];if(t.unit)L.push([isMot?'Supply: '+mname(c):'Supply: '+pdesc(c),c.kind==='SUB'?Math.max(1,num(c.sub.qty)):1,'ea',t.unit/(c.kind==='SUB'?Math.max(1,num(c.sub.qty)):1)]);
  if(t.parts)L.push(['Replacement parts as per strip report ('+co.parts.length+' items)',1,'lot',t.parts]);if(t.rec)L.push(['Reconditioning of '+co.rec.map(r=>r.name.toLowerCase()).join(', '),1,'lot',t.rec]);if(t.out)L.push(['Outsourced work: '+co.out.map(o=>o.d).join(', '),1,'lot',t.out]);if(t.cons)L.push(['Consumables',1,'lot',t.cons]);if(t.lab)L.push([isMot?c.job+': '+co.W.map(w=>w.l.toLowerCase()).join(', '):(c.type==='new'?'Pre-delivery inspection & tagging':'Strip, inspect, rebuild & test'),1,'lot',t.lab]);
  const vat=num(S.setup.vat)/100,ex=L.reduce((s,x)=>s+x[3]*x[1]*mkk,0);
  h+=`<table style="margin-top:10px"><thead><tr><th>#</th><th>Description</th><th>Qty</th><th>Unit</th><th style="text-align:right">Unit price</th><th style="text-align:right">Amount</th></tr></thead><tbody>${L.map((x,i)=>`<tr><td>${i+1}</td><td>${esc(x[0])}</td><td>${x[1]}</td><td>${x[2]}</td><td style="text-align:right">${R(x[3]*mkk)}</td><td style="text-align:right">${R(x[3]*x[1]*mkk)}</td></tr>`).join('')}</tbody></table><div class="qtot"><div><span>Subtotal excl VAT</span><span>${R(ex)}</span></div><div><span>VAT ${num(S.setup.vat)}%</span><span>${R(ex*vat)}</span></div><div class="g"><span>Total incl VAT</span><span>${R(ex*(1+vat))}</span></div></div>
  <div class="terms"><h4>Notes</h4><ol><li>Valid for ${num(S.setup.validity)} days. Prices in South African Rand.</li><li>Additional damage found during rebuild will be quoted separately before work continues.</li><li>Payment: ${esc(S.setup.payTerms)}.</li></ol></div>`+sgn('For '+e.alt,'Client acceptance');xl=[['#','Description','Qty','Unit','Unit price','Amount'],...L.map((x,i)=>[i+1,x[0],x[1],x[2],+(x[3]*mkk).toFixed(2),+(x[3]*x[1]*mkk).toFixed(2)])]}
 else{const F=isMot?mfin(c):pfin(c),fs=finStats(F,c.fin),T=c.test||{};
  if(isMot)h+=sec(1,'Electrical test readings')+`<table><tbody>${[['Insulation resistance before (MΩ)',T.ir0],['Insulation resistance after (MΩ)',T.ir],['Winding resistance U-V / V-W / W-U (Ω)',[T.ru,T.rv,T.rw].filter(Boolean).join(' / ')],['Surge comparison',T.surge],['No-load current (A)',T.nl],['Vibration DE / NDE (mm/s)',T.vib],['Bearing temperature (°C)',T.temp]].map(([a,b])=>`<tr><td style="width:55%">${a}</td><td><b>${esc(b||'')}</b></td></tr>`).join('')}</tbody></table>`;
  h+=`<p style="margin:8px 0">${fs.d} of ${fs.n} checks complete${fs.f?' · '+fs.f+' failed':''}. H = hold point, W = witness point, R = record review.</p>`+F.map((s,i)=>sec(isMot?i+2:i+1,s.t)+`<table><thead><tr><th>Type</th><th>Check</th><th>Acceptance criteria</th><th>Result</th><th>Value / remark</th><th>Initials</th></tr></thead><tbody>${s.it.map(([k,txt,cr,ty])=>{const v=c.fin[k]||{};return `<tr><td>${ty}</td><td>${esc(txt)}</td><td>${esc(cr)}</td><td><b style="color:${v.r==='F'?'#C0392B':v.r==='P'?'#2E8B57':'#58595B'}">${{P:'Pass',F:'Fail',N:'N/A'}[v.r]||''}</b></td><td>${esc(v.v||'')}</td><td>${esc(v.i||'')}</td></tr>`}).join('')}</tbody></table>`).join('')+sgn('QC inspector','Client representative');
  xl=[['Section','Type','Check','Criteria','Result','Value','Initials'],...F.flatMap(s=>s.it.map(([k,txt,cr,ty])=>{const v=c.fin[k]||{};return [s.t,ty,txt,cr,{P:'Pass',F:'Fail',N:'N/A'}[v.r]||'',v.v||'',v.i||'']}))]}
 return {html:`<div class="paper ${e.paper} dpaper" id="psPaper">${h}${foot()}</div>`,title:D[1],xl}}
function docsHtml(c,isMot){const D=isMot?DOCS.m:DOCS.p,R0=isMot?mrows(c):prows(c),rep=isMot?c.job!=='New supply':c.type==='repair',ev=rep?evid(R0):[],avail=rep?D:D.filter(d=>['quote','fin'].includes(d[0]));if(!avail.find(d=>d[0]===c.doc))c.doc=avail[0][0];
 const warn=[];if(rep&&!c.photos.length)warn.push('No photos before strip yet.');if(ev.length)warn.push(ev.length+' part'+(ev.length>1?'s':'')+' marked Replace or Recondition still need a photo and failure cause. Complete these on Strip & assess before issuing the report.');
 const d=docData(c,isMot,c.doc);
 return `${warn.length?`<div class="dwarn">${esc(warn.join(' '))}</div>`:''}<div class="row" style="justify-content:space-between;margin-bottom:10px"><div class="seg">${avail.map(([k,n])=>`<button class="${c.doc===k?'on':''}" data-pdoc="${k}">${n}</button>`).join('')}</div><div class="row">${c.doc==='rfq'?`<div class="f" style="flex-direction:row;align-items:center;gap:6px"><label style="white-space:nowrap">Reply by</label><input type="date" data-c="replyBy" value="${esc(c.replyBy||'')}"></div>`:''}<button class="btn btn-p btn-sm" data-psa="pdf">Download PDF</button><button class="btn btn-g btn-sm" data-psa="xls">Excel</button></div></div><div class="docprev">${d.html}</div>`}
async function docPdf(c,isMot){const d=docData(c,isMot,c.doc),el=document.getElementById('psPaper');if(!el){toast('Open the document first');return}
 try{toast('Building PDF…');await loadJs('https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js');
  const swaps=[];for(const sv of [...el.querySelectorAll('svg')]){try{const vb=(sv.getAttribute('viewBox')||'0 0 900 420').split(/\s+/).map(Number),cl=sv.cloneNode(true);cl.setAttribute('width',vb[2]*2);cl.setAttribute('height',vb[3]*2);cl.removeAttribute('style');cl.setAttribute('xmlns','http://www.w3.org/2000/svg');
   const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(cl)],{type:'image/svg+xml'})),im=new Image();await new Promise((ok,no)=>{im.onload=ok;im.onerror=no;im.src=url});
   const cv=document.createElement('canvas');cv.width=vb[2]*2;cv.height=vb[3]*2;const cx=cv.getContext('2d');cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height);cx.drawImage(im,0,0);URL.revokeObjectURL(url);
   const img=document.createElement('img');img.src=cv.toDataURL('image/png');img.style.cssText='display:block;width:100%;height:auto';sv.replaceWith(img);swaps.push([img,sv])}catch(e){console.warn('svg raster',e)}}
  let blob;try{blob=await window.html2pdf().set({margin:[8,8,10,8],image:{type:'jpeg',quality:.95},html2canvas:{scale:2,useCORS:true,backgroundColor:'#ffffff'},jsPDF:{unit:'mm',format:'a4',orientation:'portrait'},pagebreak:{mode:['css','legacy'],avoid:['tr','.dpevd','figure','.dps','.sign']}}).from(el).outputPdf('blob')}finally{swaps.forEach(([a,b])=>a.replaceWith(b))}
  await saveFile(d.title.replace(/[^\w &-]/g,'').trim()+' '+(c.jobNo||S.setup.quoteNo).replace(/[^\w-]/g,'')+'.pdf',blob)}catch(err){toast('PDF failed: '+(err.message||err))}}
/* ================= EVENTS ================= */
document.head.insertAdjacentHTML('beforeend',`<style>#estRoot .evwrap{background:radial-gradient(ellipse at 50% 40%,rgba(41,171,226,.08),transparent 70%),var(--dark);border:1px solid var(--border)}#estRoot .evwrap .evp:hover{filter:brightness(1.15)}#estRoot .evlg{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:11px;color:var(--muted2);margin-top:8px}#estRoot .evlg i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:5px;vertical-align:-1px}#estRoot .jbar{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px;font-size:14px;color:var(--text)}#estRoot .jbar b{font-family:'Bebas Neue';font-weight:400;font-size:22px;letter-spacing:1px;color:var(--text)}#estRoot .stepbar{display:flex;gap:2px;border-bottom:1px solid var(--border);margin-bottom:12px;overflow-x:auto;scrollbar-width:none}#estRoot .stp{background:transparent;border:0;border-bottom:2px solid transparent;color:var(--muted2);padding:10px 14px;font-weight:600;font-size:13px;cursor:pointer;white-space:nowrap}#estRoot .stp small{margin-left:6px;font-family:'IBM Plex Mono';font-size:10px;background:var(--panel);border:1px solid var(--border2);padding:1px 6px;border-radius:10px}#estRoot .stp[aria-selected=true]{color:var(--accent);border-bottom-color:var(--accent)}#estRoot .chips2{display:flex;gap:3px}#estRoot .chip2{min-width:30px;height:28px;padding:0 6px;border:1px solid var(--border2);background:var(--dark);color:var(--muted2);font:700 11px 'IBM Plex Sans';cursor:pointer;border-radius:4px}#estRoot .chip2.on{background:var(--cc);border-color:var(--cc);color:#fff}#estRoot .chip2:hover{border-color:var(--cc)}#estRoot .stbl{min-width:1180px}#estRoot .stbl td{vertical-align:middle}#estRoot .stbl input,#estRoot .stbl select{padding:5px 6px}#estRoot .stbl select{min-width:100px}#estRoot .stbl td:nth-child(3){min-width:130px}#estRoot .evrow td{background:rgba(224,83,63,.05);border-bottom:1px solid var(--border)}#estRoot .evg{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr) minmax(0,1.4fr);gap:10px;padding:4px 0 8px}#estRoot .evl{font-size:11px;font-weight:700;color:var(--muted2);margin-bottom:4px}#estRoot .evl.req{color:var(--red)}#estRoot .evadd{background:#A2CD3A;color:#0E1405;border:0}#estRoot .thumbs{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px}#estRoot .thumb{position:relative;display:inline-block}#estRoot .thumb img{width:64px;height:48px;object-fit:cover;border:1px solid var(--border2);display:block}#estRoot .thumb em{display:block;font-size:9px;color:var(--muted2);max-width:64px;font-style:normal;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}#estRoot .thumb .x{position:absolute;top:-6px;right:-6px;padding:0 4px;background:var(--dark)}#estRoot .specs{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;margin-top:10px}#estRoot .specs div{background:var(--dark);border:1px solid var(--border);padding:7px 9px}#estRoot .specs span{display:block;font-size:9.5px;font-family:'IBM Plex Mono';text-transform:uppercase;color:var(--muted)}#estRoot .specs b{font-family:'IBM Plex Mono';font-size:13px;color:var(--accent)}@media(max-width:820px){#estRoot .specs{grid-template-columns:repeat(2,minmax(0,1fr))}#estRoot .evg{grid-template-columns:minmax(0,1fr)}}#estRoot .finrow{display:grid;grid-template-columns:28px minmax(0,1fr) auto 180px 80px;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid rgba(35,43,53,.7)}@media(max-width:820px){#estRoot .finrow{grid-template-columns:28px minmax(0,1fr);}#estRoot .finrow .pfn,#estRoot .finrow input{grid-column:2}}#estRoot .ty{display:inline-grid;place-items:center;width:22px;height:22px;font:700 10px 'IBM Plex Mono';border-radius:4px}#estRoot .tyH{background:var(--redbg);color:var(--red)}#estRoot .tyW{background:var(--amberbg);color:var(--amber)}#estRoot .tyR{background:var(--card);color:var(--muted2)}#estRoot .ft b{display:block;font-size:13px;color:var(--text);font-weight:600}#estRoot .ft span{font-size:11px;color:var(--muted)}#estRoot .pfn{display:inline-flex;border:1px solid var(--border2)}#estRoot .pfn button{background:var(--dark);border:0;color:var(--muted2);padding:7px 11px;font-weight:700;font-size:11px;cursor:pointer}#estRoot .pfn button+button{border-left:1px solid var(--border2)}#estRoot .pfn .on.P{background:var(--green);color:#fff}#estRoot .pfn .on.F{background:var(--red);color:#fff}#estRoot .pfn .on.N{background:#6a7c8d;color:#fff}#estRoot .seg{display:inline-flex;flex-wrap:wrap;border:1px solid var(--border2)}#estRoot .seg button{background:var(--dark);border:0;color:var(--muted2);padding:8px 12px;font-weight:600;font-size:12px;cursor:pointer}#estRoot .seg button+button{border-left:1px solid var(--border2)}#estRoot .seg .on{background:var(--accent);color:var(--ink-on)}#estRoot .dwarn{background:var(--amberbg);border:1px solid rgba(217,165,48,.4);color:var(--amber);padding:10px 12px;margin-bottom:10px;font-size:12.5px}#estRoot .docprev{background:#2a313b;padding:16px;overflow:auto}#estRoot .dpaper{max-width:820px}#estRoot .dph{display:flex;justify-content:space-between;align-items:center;gap:12px;padding-bottom:10px;border-bottom:3px solid var(--q1);margin-bottom:12px}#estRoot .dph img{height:64px}#estRoot .dpt{text-align:right}#estRoot .dpk{font-size:9.5px;letter-spacing:1.5px;text-transform:uppercase;font-weight:700;color:#333}#estRoot .dpt h3{font-size:22px;color:#111;margin:2px 0}#estRoot .dpn{font-size:10.5px;color:#58595B}#estRoot .dpi{width:100%;border-collapse:collapse;margin-bottom:6px}#estRoot .dpi td{border:1px solid #d5dbe1;padding:5px 7px;font-size:11px;color:#333}#estRoot .dpi td.l{background:#151515;color:#fff;font-weight:700;width:16%}#estRoot .dps{background:#151515;color:#fff;border-left:6px solid var(--q1);font:700 11px Calibri,Arial,sans-serif;text-transform:uppercase;letter-spacing:.5px;padding:6px 10px;margin:16px 0 8px}#estRoot .dpbox{border:1px solid #d5dbe1;padding:8px 10px;font-size:11.5px;color:#333}#estRoot .dpchips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}#estRoot .dpchips span{border:1px solid #d5dbe1;border-radius:4px;padding:2px 7px;font-size:10.5px;color:#333}#estRoot .dpwarn{color:#C0392B;font-size:11px;margin:4px 0}#estRoot .dpph{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:6px 0}#estRoot .dpph figure{margin:0}#estRoot .dpph img{width:100%;height:110px;object-fit:cover;border:1px solid #d5dbe1}#estRoot .dpph figcaption{font-size:9.5px;color:#58595B}#estRoot .dpev{border:1px solid #e3e6ea}#estRoot .dpevd{border:1px solid #e3e6ea;padding:6px 8px;margin:6px 0;font-size:11px;color:#333}#estRoot .dpevd span{color:#58595B;margin-left:6px}#estRoot .dpaper thead th{background:#151515!important;color:#fff!important}#estRoot .cpill{display:inline-block;color:#fff;font:700 9.5px Arial,sans-serif;padding:1px 6px;border-radius:4px}#estRoot .paper tr{page-break-inside:avoid}
</style>`);
const pe=document.getElementById('pane-est');
pe.addEventListener('click',e=>{if(!['pump','mot'].includes(S.bu))return;const isMot=S.bu==='mot',c=C(),t=e.target;
 const g=t.closest('[data-ev]');if(g&&pe.querySelector('#calc').contains(g)&&!t.closest('.paper')){if(isMot?c.job==='New supply':c.type!=='repair')return;const R0=isMot?mrows(c):prows(c),ok=new Set(R0.map(r=>r.id)),live=g.dataset.ev.split(',').filter(i=>ok.has(i));if(!live.length)return;
  const cur=lnOf(c,live[0]).cond||'',nx=CYC[(CYC.indexOf(cur)+1)%CYC.length];live.forEach(i=>lnOf(c,i).cond=nx);save();renderCalc();toast(((R0.find(r=>r.id===live[0])||{}).name||'Part')+' → '+(CL[nx]||'not assessed'));return}
 const b=t.closest('button,[data-pstep]');if(!b)return;
 if(b.dataset.pstep){c.step=b.dataset.pstep;save();renderCalc();window.scrollTo({top:0});return}
 if(b.dataset.pc){const r=lnOf(c,b.dataset.pc);r.cond=r.cond===b.dataset.v?'':b.dataset.v;save();renderCalc();return}
 if(b.dataset.pf){const f=c.fin[b.dataset.pf]||(c.fin[b.dataset.pf]={r:'',v:'',i:''});f.r=f.r===b.dataset.v?'':b.dataset.v;save();renderCalc();return}
 if(b.dataset.pdoc){c.doc=b.dataset.pdoc;save();renderCalc();return}
 if(b.dataset.pphdel){const [k,i]=b.dataset.pphdel.split('|');(k==='__recv'?c.photos:lnOf(c,k).photos).splice(+i,1);save();renderCalc();return}
 const a=b.dataset.psa,i=+b.dataset.i;if(!a)return;
 if(a==='pdf'){docPdf(c,isMot);return}if(a==='xls'){const d=docData(c,isMot,c.doc);downloadXlsx(d.title.replace(/[^\w &-]/g,'').trim()+' '+(c.jobNo||S.setup.quoteNo)+'.xlsx',[[d.title.slice(0,31),[[ENT[S.entity].alt],[d.title,S.setup.quoteNo,c.jobNo||''],[],...d.xl]]]);return}
 if(a==='oadd')c.out.push({d:'',sup:'',v:0});else if(a==='odel')c.out.splice(i,1);else if(a==='cadd')c.cons.push({d:'',q:1,u:'ea',v:0});else if(a==='cdel')c.cons.splice(i,1);else if(a==='xadd')c.labX.push({d:'',h:1,t:'Fitter'});else if(a==='xdel')c.labX.splice(i,1);else if(a==='wauto')c.wi={};else return;save();renderCalc()});
pe.addEventListener('change',async e=>{const k=e.target.dataset&&e.target.dataset.pph;if(!k||!['pump','mot'].includes(S.bu))return;const fs=[...e.target.files];e.target.value='';const c=C();
 for(const f of fs){try{toast('Adding '+f.name+'…');const p=await upPhoto(f);if(k==='__recv'){p.angle=c.angle;c.photos.push(p)}else lnOf(c,k).photos.push(p)}catch(err){toast('Photo failed: '+(err.message||err))}}save();renderCalc()});
pe.addEventListener('input',e=>{const k=e.target.dataset.pb;if(!k)return;const [sec0,...rest]=k.split('|');setBook(sec0,rest.join('|'),e.target.dataset.pl||rest.join('|'),num(e.target.value));refreshOut()});
/* ---- printed documents for Pumps and Motors ------------------------- */
var DOCNO={pstrip:'PMP-F-001',pproc:'PMP-F-002',pfin:'PMP-QCP-001',
           mstrip:'MOT-F-001',mfin:'MOT-QCP-001'};
var DOCTITLE={pstrip:'STRIP & QUOTE REPORT',pproc:'PROCUREMENT LIST',
              pfin:'FINAL INSPECTION & TEST RECORD',
              mstrip:'MOTOR STRIP REPORT',mfin:'TEST & INSPECTION SHEET'};
var CONDACT={OK:'Re-use',W:'Re-use, monitor',R:'Replace',RC:'Recondition',
             M:'Supply new',NA:'—'};
function failName(list,k){
  for(var i=0;i<list.length;i++)if(list[i][0]===k)return list[i][1];
  return k||'';
}
function dRib(bits){
  return '<div class="qrib">'+bits.filter(Boolean).map(function(b){
    return '<span>'+b[0]+' <b>'+esc(b[1]||'—')+'</b></span>';}).join('')+'</div>';
}
function dSign(cols){
  return '<table class="qsig"><tr>'+cols.map(function(c){
    return '<th>'+esc(c)+'</th>'}).join('')+'</tr>'
    +['Name','Signature','Date'].map(function(r){
      return '<tr>'+cols.map(function(){
        return '<td><span class="qmut">'+r+':</span></td>'}).join('')+'</tr>';
    }).join('')+'</table>';
}
function dBox(t){
  return '<div class="qbox">'+(t?esc(t):'<span class="qmut">Not recorded</span>')+'</div>';
}
/* A photo only renders where the asset store is reachable. On a static host
   it is not, so the report says so plainly rather than showing a broken
   frame or pretending no photo was taken. */
function dPhoto(id){
  if(!id)return '<div class="qnoph">No photograph recorded</div>';
  return '<img src="'+esc(String(id))+'" alt="">';
}
function doc(k,c){
  if(!DOCTITLE[k])return false;
  var isM=k.charAt(0)==='m';
  var R=isM?mrows(c):prows(c);
  var rep=(c.type!=='new');
  var sub=isM?mname(c):pdesc(c);
  var h=paperHead(DOCTITLE[k],sub);

  /* the control block every document carries */
  h+='<table class="qctl">'
    +'<tr><td class="k">Job no.</td><td>'+esc(c.jobNo||'—')+'</td>'
    +'<td class="k">Client order</td><td>'+esc(c.orderNo||'—')+'</td></tr>'
    +'<tr><td class="k">Serial no.</td><td>'+esc(c.serial||'—')+'</td>'
    +'<td class="k">Make</td><td>'+esc(c.make||'—')+'</td></tr>'
    +'<tr><td class="k">Received</td><td>'+esc(c.recv||'—')+'</td>'
    +'<td class="k">Document</td><td>'+esc(DOCNO[k])+' Rev 0 · ISO 9001:2015</td></tr>'
    +'</table>';

  var n=1;
  if(k==='pstrip'||k==='mstrip'){
    /* 1 — as received */
    h+='<h4 class="qs">'+(n++)+'. Condition as received</h4>'+dBox(c.asRecv);
    h+=dRib([['Tag',c.tag],['Duty',c.duty||c.job],
             isM?['Rating',(num(c.kw)||'')+' kW']:['Motor',(c.kw?c.kw+' kW':'')]]);

    /* 2 — the exploded view, with the conditions marked on it */
    h+='<h4 class="qs">'+(n++)+'. Exploded view</h4>'
      +'<div class="qdiag">'+(isM?mview(c,true):pview(c,true))+'</div>';

    /* 3 — the findings table, grouped as the strip sheet is */
    var cnt={};
    R.forEach(function(r){var q=r.cond||'—';cnt[q]=(cnt[q]||0)+1});
    h+='<h4 class="qs">'+(n++)+'. Strip inspection findings</h4>'
      +'<div class="qrib">'+CONDS.filter(function(x){return x[0]}).map(function(x){
         return '<span><i class="qcd c'+x[0]+'">'+x[0]+'</i> '+(cnt[x[0]]||0)+'</span>';
       }).join('')+(cnt['—']?'<span>Not assessed <b>'+cnt['—']+'</b></span>':'')
      +'</div>'
      +'<table class="qt"><thead><tr><th>No.</th><th>Part no.</th><th>Description</th>'
      +'<th>Material</th><th>Cond.</th><th class="n">Wear</th><th class="n">Qty</th>'
      +'<th>Action / remarks</th></tr></thead><tbody>';
    var g='';
    R.forEach(function(r){
      if(r.g!==g){g=r.g;h+='<tr class="qgrp"><td colspan="8">'+esc(g)+'</td></tr>'}
      h+='<tr><td class="mono">'+esc(r.no||'')+'</td>'
        +'<td class="mono">'+esc(r.pn||'')+'</td>'
        +'<td>'+esc(r.name)+'</td><td>'+esc(r.mt||'')+'</td>'
        +'<td>'+(r.cond?'<i class="qcd c'+r.cond+'">'+r.cond+'</i>':'')+'</td>'
        +'<td class="n">'+(r.wear?esc(r.wear)+'%':'')+'</td>'
        +'<td class="n">'+esc(r.qty)+'</td>'
        +'<td>'+esc(CONDACT[r.cond]||'Not assessed')
          +(r.rem?' — '+esc(r.rem):'')
          +(r.fail?'<div class="qmut">Cause: '+esc(failName(FAIL,r.fail))+'</div>':'')
        +'</td></tr>';
    });
    h+='</tbody></table>';

    /* 4 — the evidence block: every part being replaced or reconditioned
           has to carry a reason, and this is where it is set out */
    var EV=R.filter(function(r){return r.cond==='R'||r.cond==='RC'});
    if(EV.length){
      h+='<h4 class="qs">'+(n++)+'. Evidence — parts to replace or recondition</h4>';
      EV.forEach(function(r){
        h+='<div class="qev"><div class="qevi">'+dPhoto((r.photos||[])[0])+'</div>'
          +'<div><h5>'+esc(r.name)+' <span class="mono">'+esc(r.pn||'')+'</span></h5>'
          +'<table class="qt"><tbody>'
          +'<tr><td class="k">Condition</td><td><i class="qcd c'+r.cond+'">'+r.cond+'</i> '
            +(r.cond==='R'?'Replace':'Recondition')
            +(r.wear?' · wear '+esc(r.wear)+'%':'')+'</td></tr>'
          +'<tr><td class="k">Possible cause</td><td>'
            +(r.fail?esc(failName(FAIL,r.fail))
                    :'<span class="qbad">Not recorded</span>')+'</td></tr>'
          +(r.note?'<tr><td class="k">Observation</td><td>'+esc(r.note)+'</td></tr>':'')
          +(r.rem?'<tr><td class="k">Remarks</td><td>'+esc(r.rem)+'</td></tr>':'')
          +'<tr><td class="k">Material</td><td>'+esc(r.mt||'—')+'</td></tr>'
          +'</tbody></table></div></div>';
      });
    }

    /* 5 — what the fitter concluded, and what it costs */
    h+='<h4 class="qs">'+(n++)+'. Findings &amp; recommendation</h4>'
      +'<div class="qtwo"><div><h5>Key findings</h5>'+dBox(c.findings)+'</div>'
      +'<div><h5>Recommendation</h5>'+dBox(c.recommend)+'</div></div>';
    var repl=R.filter(function(r){return r.cond==='R'||r.cond==='M'}).length;
    var recn=R.filter(function(r){return r.cond==='RC'}).length;
    h+='<h4 class="qs">'+(n++)+'. Summary</h4>'
      +dRib([['Parts to replace',String(repl)],
             ['To recondition',String(recn)],
             ['Serviceable',String(R.filter(function(r){return r.cond==='OK'}).length)],
             ['Quote',S.setup.quoteNo||'—']]);
    h+='<h4 class="qs">'+(n++)+'. Sign-off</h4>'
      +dSign(['Inspected by (fitter)','Reviewed by (HOD)']);
  }

  if(k==='pproc'){
    var buy=R.filter(function(r){return r.cond==='R'||r.cond==='M'});
    var rc=R.filter(function(r){return r.cond==='RC'});
    h+='<h4 class="qs">1. Parts to order</h4>';
    if(!buy.length)h+='<p class="qmut">Nothing to order — no part is marked Replace or Missing.</p>';
    else{
      h+='<table class="qt"><thead><tr><th>#</th><th>Part no.</th><th>Description</th>'
        +'<th>Material</th><th class="n">Qty</th><th>Source</th><th>Supplier</th>'
        +'<th>PO no.</th></tr></thead><tbody>'
        +buy.map(function(r,i){
          return '<tr><td>'+(i+1)+'</td><td class="mono">'+esc(r.pn||'')+'</td>'
            +'<td>'+esc(r.name)+'</td><td>'+esc(r.mt||'')+'</td>'
            +'<td class="n">'+esc(r.qty)+' '+esc(r.unit||'')+'</td>'
            +'<td>'+esc(r.src||'')+'</td><td></td><td></td></tr>';
        }).join('')+'</tbody></table>';
    }
    h+='<h4 class="qs">2. Reconditioning &amp; outsourced work</h4>';
    h+=rc.length
      ? '<table class="qt"><thead><tr><th>#</th><th>Part</th><th>Scope</th>'
        +'<th>Supplier</th><th>PO no.</th></tr></thead><tbody>'
        +rc.map(function(r,i){
          return '<tr><td>'+(i+1)+'</td><td>'+esc(r.name)+'</td>'
            +'<td>'+esc(r.rem||'')+'</td><td></td><td></td></tr>';
        }).join('')+'</tbody></table>'
      : '<p class="qmut">None.</p>';
    h+='<p class="qnote">Internal document. Record PO numbers against each line '
      +'and file supplier certificates against the job number.</p>'
      +dSign(['Requested by','Approved by (HOD)','Procurement']);
  }

  if(k==='pfin'||k==='mfin'){
    var F=isM?mfin(c):pfin(c),fin=c.fin||{},st=finStats(F,fin),no=0;
    h+='<div class="qrib"><span>Checks <b>'+st.n+'</b></span>'
      +'<span>Completed <b>'+st.d+'</b></span>'
      +'<span>Failed <b>'+st.f+'</b></span>'
      +'<span>H = hold · W = witness · R = record review</span></div>';
    F.forEach(function(sec){
      h+='<h4 class="qs">'+esc(sec.t)+'</h4>'
        +'<table class="qt"><thead><tr><th>#</th><th>Check</th>'
        +'<th>Acceptance criteria</th><th>Type</th><th>Result</th>'
        +'<th>Value / remark</th><th>Init.</th></tr></thead><tbody>'
        +sec.it.map(function(it){
          no++;
          var v=fin[it[0]]||{};
          var r=v.r==='P'?'<b class="qok">PASS</b>'
               :v.r==='F'?'<b class="qbad">FAIL</b>'
               :v.r==='N'?'N/A':'';
          return '<tr><td>'+no+'</td><td>'+esc(it[1])+'</td>'
            +'<td>'+esc(it[2]||'')+'</td><td>'+esc(it[3]||'')+'</td>'
            +'<td>'+r+'</td><td>'+esc(v.v||'')+'</td>'
            +'<td>'+esc(v.i||'')+'</td></tr>';
        }).join('')+'</tbody></table>';
    });
    h+='<h4 class="qs">Release</h4>'
      +'<p class="qnote">The unit has been checked against the requirements above '
      +'and conforms to the order. Released per ISO 9001:2015 clause 8.6.</p>'
      +dSign(['QC inspector','Workshop supervisor','Client representative']);
  }

  var e=ENT[S.entity];
  var html='<div class="paper '+e.paper+'">'+h
    +'<div class="qfoot"><span>'+esc(e.alt||e.name)+'</span>'
    +'<span>'+esc(c.jobNo||'')+' · '+esc(DOCNO[k])+' Rev 0</span></div></div>';
  modal(html,
    '<button class="btn btn-g btn-sm" id="docPrint">Print / save as PDF</button>');
  var pb=$('#docPrint');
  if(pb)pb.onclick=function(){printDoc(DOCTITLE[k]+' '+(c.jobNo||''),html)};
  return true;
}
/* Opens the document on its own so the browser prints the report alone,
   not the whole estimator behind it. */
function printDoc(title,html){
  var w=window.open('','_blank');
  if(!w){toast('Allow pop-ups to print this report','e');return}
  var css='';
  try{
    css=[].slice.call(document.querySelectorAll('style'))
      .map(function(s){return s.textContent}).join('\n');
  }catch(e){}
  w.document.write('<!doctype html><html><head><meta charset="utf-8">'
    +'<title>'+esc(title)+'</title><style>'+css
    +'\n@page{size:A4;margin:12mm}body{margin:0;background:#fff}'
    +'.paper{box-shadow:none;margin:0 auto}</style></head><body>'
    +html+'</body></html>');
  w.document.close();
  setTimeout(function(){try{w.focus();w.print()}catch(e){}},400);
}
function ensureRates(){const add=(sec0,row)=>{if(!RATESET[sec0])RATESET[sec0]=[];if(!rrow(sec0,row.k))RATESET[sec0].push(row)};add('pump',{k:'mach_hr',l:'Machinist labour',u:'R/hr',v:480,ph:true,g:''});add('pump',{k:'asst_hr',l:'Assistant labour',u:'R/hr',v:180,ph:true,g:''});if(!RATESET.pumpbook)RATESET.pumpbook=[];if(!RATESET.motbook)RATESET.motbook=[]}
return {pump:{init:pinit,form:pform,run:prun},mot:{init:minit,form:mform,run:mrun},doc,ensureRates,prows,mrows,lnOf};
})();

PSQ.ensureRates();

/* ================= CALCULATORS ================= */
const CALC={
fab:{init:()=>({desc:'Structural steelwork',cat:'ss_m',kg:2500,mode:'full',paint:'none'}),
 form:c=>card('Fabrication build-up',`<div class="grid g4">${inp('Item description','desc','text')}${sel('Category','cat',opts('fabcat'))}${inp('Mass (kg)','kg','number','step="0.1"')}${sel('Scope','mode',[['full','Supply + deliver + install'],['inst','Supply + install'],['del','Supply + deliver'],['sup','Supply only']])}${sel('Coating','paint',[['none','No paint'],...opts('cp','Coating')])}</div>${outBox()}`,'Rates per kg (R/kg) · mass in kg'),
 run:c=>{const f=rrow('fabcat',c.cat)||rows('fabcat')[0];if(!f)return {rows:[],lines:[]};const t=num(c.kg!=null?c.kg:num(c.t)*1000),mat=num(f.v)*(1+num(f.loss)/100),base=mat+rate('fab','consum_t')+num(f.proc)+rate('fab','draft_t'),lab=base*num(f.lab)/100,pt=base+lab;
  const rs=[['Material incl '+num(f.loss)+'% cutting loss',mat*t],['Consumables',rate('fab','consum_t')*t],['Process ('+(f.g||'')+')',num(f.proc)*t],['Draughting',rate('fab','draft_t')*t],['Labour '+num(f.lab)+'%',lab*t]];
  const dn=c.desc||f.l;const L=[{desc:(c.desc?c.desc+' — ':'')+f.l,qty:t,unit:'kg',cost:pt}];
  if(c.paint!=='none'){const pr=rate('cp',c.paint),pn=(rrow('cp',c.paint)||{}).l||'Coating';rs.push([pn,pr*t]);L.push({bu:'cp',desc:pn+' — '+dn,qty:t,unit:'kg',cost:pr})}
  if(c.mode==='full'||c.mode==='del'){rs.push(['Delivery',rate('fab','del_t')*t]);L.push({desc:'Delivery — '+dn,qty:t,unit:'kg',cost:rate('fab','del_t')})}
  if(c.mode==='full'||c.mode==='inst'){rs.push(['Install (Construction)',rate('fab','inst_t')*t]);L.push({bu:'con',desc:'Install — '+dn,qty:t,unit:'kg',cost:rate('fab','inst_t')})}
  return {rows:rs,lines:L}}},
sup:{init:()=>({desc:'',rk:'',qty:1,unit:'ea',cost:0}),
 form:c=>card('Supply item',`<div class="grid g4">${sel('Rate item','rk',[['','— manual price —'],...rows('sup').map(r=>[r.k,r.l])])}${inp('Description','desc','text')}${inp('Quantity','qty')}${c.rk?'':inp('Unit','unit','text')+inp('Unit cost (R)','cost')}</div>${outBox()}`,'Supplier price; rates under Rate Library › Supply Items'),
 run:c=>{const r=c.rk?rrow('sup',c.rk):null,u=r?num(r.v):num(c.cost),q=num(c.qty),d=c.desc||(r?r.l:'Supply item');return {rows:[['Supply — '+d,u*q]],lines:q>0?[{desc:d,qty:q,unit:r?r.u:c.unit,cost:u}]:[]}}},
con:{init:()=>({desc:'Site erection crew',fit:2,rig:1,ast:2,days:5,hpd:9,sup:1,saf:1,crane:2,cherry:3,km:120,trips:5,med:5}),
 form:c=>card('Site crew & plant',`<div class="grid g4">${inp('Description','desc','text')}${inp('Fitters','fit')}${inp('Riggers','rig')}${inp('Assistants','ast')}${inp('Days on site','days')}${inp('Hours per day','hpd')}${inp('Supervisor (days)','sup')}${inp('Safety officer (days)','saf')}${inp('Crane 25 t (days)','crane')}${inp('Cherry picker (days)','cherry')}${inp('Return km per trip','km')}${inp('Trips','trips')}${inp('Medicals (persons)','med')}</div>${outBox()}`),
 run:c=>{const h=num(c.days)*num(c.hpd),lab=h*(num(c.fit)*rate('con','fitter_hr')+num(c.rig)*rate('con','rigger_hr')+num(c.ast)*rate('con','assist_hr'));
  const rs=[['Labour',lab],['Supervision',num(c.sup)*rate('con','super_day')],['Safety officer',num(c.saf)*rate('con','safety_day')],['Crane',num(c.crane)*rate('con','crane_day')],['Cherry picker',num(c.cherry)*rate('con','cherry_day')],['Travel',num(c.km)*num(c.trips)*rate('con','km')],['Medicals & inductions',num(c.med)*rate('con','medical')]];
  return {rows:rs,lines:[{desc:c.desc+' — '+(num(c.fit)+num(c.rig)+num(c.ast))+' persons × '+num(c.days)+' days, plant & travel',qty:1,unit:'lot',cost:sum(rs)}]}}},
wear:{init:()=>({type:'rub',rub:'sc_m2',thk:12,adh:'adh_chem',m2:8,liner:'cer_m2',tile:'til12_on',comp:'wc_bb107',cuse:0,drop:[],desc:'Chute lining'}),
 form:c=>card('Lining',`${pills('type',[['rub','Rubber lining'],['tile','Tile lining'],['lin','Liner package']])}<div class="grid g4">${inp('Description','desc','text')}${inp('Area (m²)','m2','number','step="0.1"')}${c.type==='rub'?sel('Rubber','rub',opts('wear','Rubber'))+sel('Thickness (mm)','thk',[3,4,5,6,8,10,12])+sel('Adhesive','adh',opts('wear','Adhesive')):c.type==='tile'?sel('Tile','tile',[...opts('wear','Tile — on site'),...opts('wear','Tile — off site')])+sel('Wearing compound','comp',[['','— none —'],...opts('wear','Compound')])+inp('Compound per m²','cuse','number','step="0.01"'):sel('Liner','liner',opts('wear','Liner'))}</div>${outBox()}`),
 run:c=>{const a=num(c.m2);let rs;if(c.type==='rub'){const m=rate('wear',c.rub)*num(c.thk)/6;rs=[['Rubber '+c.thk+' mm',m*a],['Blasting',rate('wear','blast_m2')*a],['Adhesive',rate('wear',c.adh)*a],['Lining labour',rate('wear','rub_lab_m2')*a]]}
  else if(c.type==='tile'){const tl=rrow('wear',c.tile)||{},cp=c.comp?(rrow('wear',c.comp)||{}):null;rs=[['Tiles — '+(tl.l||'tile'),rate('wear',c.tile)*a],['Blasting',rate('wear','blast_m2')*a]];if(cp&&num(c.cuse)>0)rs.push(['Wearing compound — '+(cp.l||''),rate('wear',c.comp)*num(c.cuse)*a]);rs.push(['Tiling labour',rate('wear','til_lab_m2')*a]);}
  else rs=[['Liner supply',rate('wear',c.liner)*a],['Blasting & install',(rate('wear','blast_m2')+rate('wear','rub_lab_m2'))*a]];
  return {rows:rs,lines:[{desc:c.desc+' — '+(c.type==='rub'?c.thk+' mm '+((rrow('wear',c.rub)||{}).l||'rubber'):c.type==='tile'?((rrow('wear',c.tile)||{}).l||'tile')+(c.comp&&num(c.cuse)>0?' with '+((rrow('wear',c.comp)||{}).l||'compound'):''):(rrow('wear',c.liner)||{}).l||'liner')+', '+a+' m²',qty:a,unit:'m²',cost:sum(rs)/(a||1)}]}}},
cp:{init:()=>({desc:'Steelwork coating',sys:'ep_m2',m2:120}),
 form:c=>card('Coating system',`<div class="grid g4">${inp('Description','desc','text')}${sel('System','sys',opts('cp','System'))}${inp('Area (m²)','m2')}</div>${outBox()}`),
 run:c=>{const a=num(c.m2),rs=[['Paint material',rate('cp',c.sys)*a],['Blast & apply '+(rate('cp','apply_hm2')*a).toFixed(1)+' h',rate('cp','apply_hm2')*a*rate('cp','paint_hr')]];
  return {rows:rs,lines:[{desc:c.desc+' — '+((rrow('cp',c.sys)||{}).l||''),qty:a,unit:'m²',cost:sum(rs)/(a||1)}]}}},
pipe:PIPE.calc,
ppe:supCalc('ppe','PPE item'),stock:supCalc('stock','Stock item'),consum:supCalc('consum','Consumable item'),plates:PLATE,
pipeOld:{init:()=>({desc:'Slurry line',mat:'rlp_m',dn:150,len:60,fit:8,flg:10,test:1}),
 form:c=>card('Pipe run',`<div class="grid g4">${inp('Description','desc','text')}${sel('Material','mat',opts('pipe','Pipe'))}${sel('DN','dn',[50,80,100,150,200,250,300])}${inp('Length (m)','len')}${inp('Fittings','fit')}${inp('Flange pairs','flg')}${inp('Pressure tests','test')}</div>${outBox()}`),
 run:c=>{const k=Math.pow(num(c.dn)/100,rate('pipe','dnexp')||1.3),rs=[['Pipe',rate('pipe',c.mat)*k*num(c.len)],['Fittings',rate('pipe','fit')*k*num(c.fit)],['Flanges',rate('pipe','flg')*k*num(c.flg)],['Install',rate('pipe','inst_m')*k*num(c.len)],['Pressure test',rate('pipe','ptest')*num(c.test)]];
  return {rows:rs,lines:[{desc:c.desc+' — '+((rrow('pipe',c.mat)||{}).l||'').replace(/\s*\(DN100 base\)/,'')+' DN'+c.dn+', '+num(c.len)+' m',qty:1,unit:'lot',cost:sum(rs)}]}}},
pul:{init:()=>({desc:'Drive pulley re-lag',dia:630,fw:1400,lag:'lag_diam',bal:1}),
 form:c=>card('Pulley re-lag',`<div class="grid g4">${inp('Description','desc','text')}${inp('Diameter (mm)','dia')}${inp('Face width (mm)','fw')}${sel('Lagging','lag',opts('pul','Lagging'))}${sel('Static balance','bal',[[1,'Yes'],[0,'No']])}</div>${outBox()}`),
 run:c=>{const a=Math.PI*num(c.dia)/1000*num(c.fw)/1000,rs=[['Lagging '+a.toFixed(2)+' m²',rate('pul',c.lag)*a],['Strip & blast',rate('pul','strip')],['Balancing',+c.bal?rate('pul','balance'):0]];
  return {rows:rs,lines:[{desc:c.desc+' Ø'+c.dia+' × FW'+c.fw+' — '+((rrow('pul',c.lag)||{}).l||''),qty:1,unit:'ea',cost:sum(rs)}]}}},
pump:PSQ.pump,
pumpOld:{init:()=>({mode:'slurry',job:'Repair',ptype:'AH',wet:'Mixed',frame:3,serial:'',parts:null,sub:{range:'MMBZ',kw:'7.5',qty:1,unit:0,acc:1}}),
 frames:{AH:[[1,'1.5/1 B-AH'],[2,'2/1.5 B-AH'],[3,'3/2 C-AH'],[4,'4/3 C-AH'],[5,'6/4 D-AH'],[6,'8/6 E-AH']],SP:[[1,'40 PV-SP'],[2,'65 QV-SP'],[3,'100 RV-SP'],[4,'150 SV-SP']],BA:[[1,'B'],[2,'C'],[3,'D'],[4,'E'],[5,'F']]},
 parts(c){const P=g=>rows('pumpparts').filter(r=>r.g===g);let L;
  if(c.ptype==='BA')L=P('BA');else if(c.ptype==='SP')L=P('SP');
  else{const m=P('AH-metal'),r=P('AH-rubber'),imp=x=>/impeller/i.test(x.l);L=[...(c.wet==='Metal'?m:c.wet==='Rubber'?r:[...m.filter(imp),...r.filter(x=>!imp(x))]),...P('AH-common')]}
  return L.map(r=>({k:r.k,cond:c.job==='New supply'?'Supply':'Replace',qty:1}))},
 F:c=>1+(num(c.frame)-1)*rate('pump','size_f'),
 pr(p,c){const r=rrow('pumpparts',p.k);return r?num(r.v)*this.F(c):0},
 form(c){if(!c.parts)c.parts=this.parts(c);const fr=this.frames[c.ptype],f=fr.find(x=>x[0]==c.frame)||fr[0],rp=rate('pump','repair_pct')/100;
  const head=pills('mode',[['slurry','Slurry pump strip & quote'],['sub','Submersible new supply']]);
  if(c.mode==='sub')return head+card('Submersible pumps — new supply',`<div class="grid g4">${sel('Range','sub.range',['MMBZ','MMBS','MMSH'])}${sel('Motor (kW)','sub.kw',['2.2','3.7','5.5','7.5','11','15','22','37'])}${inp('Quantity','sub.qty')}${inp('Landed unit cost (R)','sub.unit')}${sel('Float switch & cable kit','sub.acc',[[1,'Include'],[0,'Exclude']])}</div><p class="note" style="margin-top:8px">Enter the landed cost from the China import costing for the model chosen. The kit price is under Rate Library › Pumps.</p>${outBox()}`,'MMBZ / MMBS / MMSH range');
  const conds=c.job==='New supply'?['Supply','—']:['Replace','Repair','OK'];
  return head+card('Pump selection',`<div class="grid g4">${sel('Job','job',['Repair','New supply'])}${sel('Pump type','ptype',[['AH','AH slurry pump'],['SP','SP sump pump'],['BA','Bearing assembly']])}${c.ptype==='AH'?sel('Wet end','wet',[['Metal','All metal'],['Rubber','All rubber'],['Mixed','Mixed — rubber liners + metal impeller']]):''}${sel('Frame / size','frame',fr)}${inp('Pump serial / tag no.','serial','text')}</div>`,'Entity → new supply or repair → AH, SP or bearing assembly → wet end')+
  card('Strip & quote — parts ('+f[1]+')',`<div class="tw"><table><thead><tr><th>Part</th><th>Part no.</th><th>Condition</th><th class="n">Qty</th><th class="n">Unit cost</th><th class="n">Line</th></tr></thead><tbody>${c.parts.map((p,i)=>{const r=rrow('pumpparts',p.k)||{l:p.k+' (removed from list)',ph:1},u=this.pr(p,c),on=p.cond==='Replace'||p.cond==='Supply';return `<tr><td>${esc(r.l)}</td><td class="note">${esc(p.k)}</td><td>${condSel('parts.'+i+'.cond',conds)}</td><td class="n"><input type="number" data-c="parts.${i}.qty" value="${p.qty}" style="width:60px;text-align:right" aria-label="Qty"></td><td class="n${r.ph?' ph':''}">${R(u)}</td><td class="n">${R(on?u*num(p.qty):p.cond==='Repair'?u*rp*num(p.qty):0)}</td></tr>`}).join('')}</tbody></table></div><p class="note" style="margin-top:8px">Prices = Pump Parts list × frame factor. <span class="ph">Amber</span> = not yet confirmed. Repair = ${Math.round(rp*100)}% of new.</p><div class="row" style="margin-top:10px"><button class="btn btn-g btn-sm" data-doc="pstrip">Strip &amp; quote report</button><button class="btn btn-g btn-sm" data-doc="pproc">Procurement list</button><button class="btn btn-g btn-sm" data-doc="pfin">Final inspection list</button></div>${outBox()}`,'Captured from the strip sheet')},
 run(c){if(c.mode==='sub'){const s=c.sub,acc=+s.acc?rate('pump','sub_kit'):0;return {rows:[['Pumps × '+num(s.qty),num(s.unit)*num(s.qty)],['Accessory kits',acc*num(s.qty)]],lines:[{desc:s.range+' submersible pump '+s.kw+' kW'+(+s.acc?' incl float switch & cable kit':''),qty:num(s.qty),unit:'ea',cost:num(s.unit)+acc}]}}
  if(!c.parts)c.parts=this.parts(c);let parts=0,n=0;const rp=rate('pump','repair_pct')/100;c.parts.forEach(p=>{const u=this.pr(p,c);if(p.cond==='Replace'||p.cond==='Supply'){parts+=u*num(p.qty);n++}else if(p.cond==='Repair'){parts+=u*rp*num(p.qty);n++}});
  const h=num(c.frame)*(c.job==='New supply'?rate('pump','ass_h'):rate('pump','strip_h')+rate('pump','ass_h'));
  const fr=(this.frames[c.ptype].find(x=>x[0]==c.frame)||[])[1]||'',nm=(c.ptype==='BA'?'Bearing assembly ':c.ptype==='SP'?'SP pump ':'AH pump ')+fr+(c.ptype==='AH'?' ('+c.wet.toLowerCase()+' wet end)':'');
  return {rows:[['Parts ('+n+' items)',parts],['Labour '+h+' h',h*rate('pump','pump_hr')]],lines:[{desc:c.job+' — '+nm+' parts per strip report'+(c.serial?' · S/N '+c.serial:''),qty:1,unit:'lot',cost:parts},{desc:(c.job==='New supply'?'Assemble & test — ':'Strip, inspect, assemble & test — ')+nm,qty:h,unit:'h',cost:rate('pump','pump_hr')}].filter(l=>l.cost*l.qty>0)}}},
mot:PSQ.mot,
motOld:{init:()=>({job:'Rewind',kw:55,poles:4,volt:'525 V',serial:'',make:'',items:null,newcost:0}),
 items:c=>rows('motitems').map(r=>({k:r.k,on:r.g==='std'||(r.g==='rewind'&&c.job==='Rewind')})),
 cost(c,k){const r=rrow('motitems',k);return r?num(r.v)*Math.sqrt(Math.max(num(c.kw),0.1)/15)+num(r.kw)*num(c.kw):0},
 form(c){if(!c.items)c.items=this.items(c);
  return card('Motor details',`<div class="grid g4">${sel('Job','job',['Rewind','Repair & service','New supply'])}${inp('Rating (kW)','kw')}${sel('Poles','poles',[2,4,6,8])}${sel('Voltage','volt',['400 V','525 V','1000 V','3300 V'])}${inp('Make / frame','make','text')}${inp('Serial no.','serial','text')}${c.job==='New supply'?inp('Supplier cost (R)','newcost'):''}</div>`)+
  (c.job==='New supply'?card('New supply',outBox()):card('Strip checklist',`<div class="tw"><table><thead><tr><th>Include</th><th>Work item</th><th class="n">Est. cost</th></tr></thead><tbody>${c.items.map((it,i)=>{const r=rrow('motitems',it.k)||{l:it.k,ph:1};return `<tr><td><input type="checkbox" data-c="items.${i}.on" data-re="1" ${it.on?'checked':''} style="width:18px;height:18px;accent-color:var(--accent)" aria-label="Include ${esc(r.l)}"></td><td>${esc(r.l)}</td><td class="n${r.ph?' ph':''}">${R(this.cost(c,it.k))}</td></tr>`}).join('')}</tbody></table></div><div class="row" style="margin-top:10px"><button class="btn btn-g btn-sm" data-doc="mstrip">Strip report</button><button class="btn btn-g btn-sm" data-doc="mfin">Test &amp; inspection sheet</button></div>${outBox()}`,'Tick what the strip found'))},
 run(c){const nm=num(c.kw)+' kW '+c.poles+'-pole '+c.volt+' motor';if(c.job==='New supply')return {rows:[['Supplier cost',num(c.newcost)]],lines:[{desc:'Supply '+nm+(c.make?' — '+c.make:''),qty:1,unit:'ea',cost:num(c.newcost)}]};
  if(!c.items)c.items=this.items(c);const rs=c.items.filter(i=>i.on).map(i=>[(rrow('motitems',i.k)||{l:i.k}).l,this.cost(c,i.k)]);
  return {rows:rs,lines:[{desc:c.job+' — '+nm+(c.make?' '+c.make:'')+(c.serial?' · S/N '+c.serial:'')+' ('+rs.length+' work items)',qty:1,unit:'lot',cost:sum(rs)}]}}},
tmm:{init:()=>({fleet:'',vin:'',type:'LHD',make:'',hours:'',items:null,s25:0,s28:[{sup:'',d:'',v:0}],labH:0,asstH:0}),
 items:()=>rows('tmmparts').map(r=>({k:r.k,cond:'OK',v:0})),
 form(c){if(!c.items)c.items=this.items();const hist=TMMH.filter(h=>c.fleet&&(h.fleet||'').toLowerCase()===String(c.fleet).toLowerCase());let last='';
  return card('Vehicle',`<div class="grid g4">${inp('Fleet / asset no.','fleet','text','data-re="1"')}${inp('Serial / VIN','vin','text')}${sel('Machine type','type',['LHD','Dump truck','Utility vehicle','Drill rig','Dozer','Other'])}${inp('Make / model','make','text')}${inp('Hour meter','hours','text')}</div>${hist.length?`<p class="note" style="margin-top:8px"><b>History for ${esc(c.fleet)}:</b> ${hist.map(h=>esc(h.date)+' · '+esc(h.q)+' · '+R(h.v)+(h.hours?' · '+esc(h.hours)+' h':'')).join(' | ')}</p>`:`<p class="note" style="margin-top:8px">History is kept per fleet no. on the shared list and builds up each time a TMM quote is pushed.</p>`}`,'Keyed by fleet / asset no. + serial / VIN')+
  card('Condition report — strip inspection',`<div class="tw"><table><thead><tr><th>Section</th><th>Component</th><th>Condition</th><th class="n">Part / repair cost (R)</th></tr></thead><tbody>${c.items.map((it,i)=>{const r=rrow('tmmparts',it.k)||{l:it.k,g:''};const s=r.g!==last?r.g:'';last=r.g;return `<tr><td class="note">${esc(s)}</td><td>${esc(r.l)}</td><td>${condSel('items.'+i+'.cond',['OK','D','M','Replace'])}</td><td class="n">${it.cond==='OK'?'<span class="note">—</span>':`<input type="number" data-c="items.${i}.v" value="${it.v}" style="width:110px;text-align:right" aria-label="Cost">`}</td></tr>`}).join('')}</tbody></table></div><p class="note" style="margin-top:8px">D = damaged, M = missing, Replace → each goes to the parts list for supplier RFQ. The default price from TMM Components fills in when a condition is set.</p>`,'Captured by the Mech HOD from the paper strip sheet')+
  card('Section 25 consumables · Section 28 outsourced · Labour',`<div class="grid g4">${inp('Section 25 — consumables (R)','s25')}${inp('Mechanic hours','labH')}${inp('Assistant hours','asstH')}</div><div class="tw" style="margin-top:12px"><table><thead><tr><th>Section 28 — outsourced work</th><th>Supplier</th><th class="n">Cost (R)</th><th></th></tr></thead><tbody>${c.s28.map((o,i)=>`<tr><td><input data-c="s28.${i}.d" value="${esc(o.d)}" placeholder="e.g. Injector test & service" aria-label="Work"></td><td><input data-c="s28.${i}.sup" value="${esc(o.sup)}" placeholder="Supplier" aria-label="Supplier"></td><td class="n"><input type="number" data-c="s28.${i}.v" value="${o.v}" style="width:110px;text-align:right" aria-label="Cost"></td><td><button class="x" data-s28del="${i}" aria-label="Remove">✕</button></td></tr>`).join('')}</tbody></table></div><div class="row" style="margin-top:8px"><button class="btn btn-g btn-sm" id="bS28">+ Outsourced item</button><button class="btn btn-g btn-sm" data-doc="trfq">Procurement / RFQ</button><button class="btn btn-g btn-sm" data-doc="tjob">Workshop job card</button><button class="btn btn-g btn-sm" data-doc="tfin">Final inspection list</button></div>${outBox()}`)},
 run(c){if(!c.items)c.items=this.items();const parts=c.items.filter(i=>i.cond!=='OK').reduce((s,i)=>s+num(i.v),0),s28=c.s28.reduce((s,o)=>s+num(o.v),0),lab=num(c.labH)*rate('tmm','tmm_hr')+num(c.asstH)*rate('tmm','asst_hr');
  const nm=c.type+(c.make?' '+c.make:'')+(c.fleet?' · fleet '+c.fleet:'');
  return {rows:[['Parts (D / M / Replace)',parts],['Section 25 consumables',num(c.s25)],['Section 28 outsourced',s28],['Labour',lab]],
   lines:[{desc:'TMM parts — '+nm,qty:1,unit:'lot',cost:parts},{desc:'Consumables (Section 25) — '+nm,qty:1,unit:'lot',cost:num(c.s25)},{desc:'Outsourced work (Section 28) — '+nm,qty:1,unit:'lot',cost:s28},{desc:'Strip, repair & assemble labour — '+nm,qty:1,unit:'lot',cost:lab}].filter(l=>l.cost>0)}}}
};
/* ================= CIVILS ================= */
const CIV_CATS=["Preliminaries","Professional and statutory","Demolition and clearance","Earthworks","Civil drainage","Sewer","Water reticulation","Roads and paving","Concrete","Reinforcement","Formwork","Brickwork","Plastering","External works","Labour","Plant","Transport testing and logistics"];
const CIV_KW=[['Earthworks',['excavat','earthwork','backfill','compact','spoil','cut and fill','bulk fill','dewater','selected fill','g5','g7','g1 ','crusher run','bedding','geotextile','density test','shoring','topsoil']],['Civil drainage',['stormwater','storm water','manhole','catchpit','catch pit','culvert','spoon drain','channel drain','subsoil drain','kerb inlet','headwall']],['Sewer',['sewer','inspection eye','rodding eye']],['Water reticulation',['water reticulation','water main','stop valve','water meter','fire hydrant','water tank']],['Roads and paving',['road ','roads','roadway','paving','paver','kerb','asphalt','subbase','sub-base','base course','layerworks','layer works','line marking','prime coat','surfacing']],['Concrete',['concrete','blinding','screed','mpa','cube test','plinth','footing','foundation','ground slab','surface bed','grout']],['Reinforcement',['reinforc','rebar','y10','y12','y16','y20','y25','mesh ref','ref193','ref245','tie wire','high tensile bar']],['Formwork',['formwork','shutter','form work']],['Demolition and clearance',['demolis','clear vegetation','clear and grub','strip topsoil','rubble','break out','breaking out','saw cut','hack off']],['Brickwork',['brickwork','brick wall','blockwork','masonry']],['Plastering',['plaster']],['External works',['fenc','landscap','wheel stop','bollard','grass']]];
const CIV_UNIT=u=>String(u||'').toLowerCase().replace('³','3').replace('²','2').replace(/[\s.]/g,'').replace(/^(no|nr|ea|each|number)$/,'each').replace(/^(sum|ls|lumpsum|prov|ps)$/,'item');
function civCat(t){t=' '+String(t||'').toLowerCase()+' ';for(const [c,k] of CIV_KW)if(k.some(w=>t.includes(w)))return c;return null}
const civBig=s=>{s=String(s||'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();const o=new Map();for(let i=0;i<s.length-1;i++){const b=s.slice(i,i+2);if(b.includes(' '))continue;o.set(b,(o.get(b)||0)+1)}return o};
function civScore(a,b){const A=civBig(a),B=civBig(b);let n=0,ta=0,tb=0;A.forEach(v=>ta+=v);B.forEach(v=>tb+=v);A.forEach((v,k)=>{if(B.has(k))n+=Math.min(v,B.get(k))});return ta+tb?2*n/(ta+tb):0}
function civMatch(l){const t=(l.desc||'')+' '+(l.spec||''),c=civCat(t+' '+(l.grp||'')),u=CIV_UNIT(l.unit);let best=null,bs=-1;
 rows('civ').forEach(r=>{let s=civScore(t,r.l+' '+(r.sub||''));if(c&&r.g===c)s+=.25;if(u&&CIV_UNIT(r.u)===u)s+=.15;const m=t.match(/(\d{2})\s*mpa/i);if(m&&r.l.includes(m[1]+'MPa'))s+=.4;if(s>bs){bs=s;best=r}});
 return best?best.k:''}
const civRate=l=>num(l.cov)>0?num(l.cov):rate('civ',l.ck);
const civOpts=sel=>CIV_CATS.map(c=>{const rs=rows('civ').filter(r=>r.g===c);return rs.length?`<optgroup label="${esc(c)}">${rs.map(r=>`<option value="${esc(r.k)}" ${r.k===sel?'selected':''}>${esc(r.k)} · ${esc(r.l)} (${esc(r.u)})</option>`).join('')}</optgroup>`:''}).join('')+(()=>{const o=rows('civ').filter(r=>!CIV_CATS.includes(r.g));return o.length?`<optgroup label="Other">${o.map(r=>`<option value="${esc(r.k)}" ${r.k===sel?'selected':''}>${esc(r.k)} · ${esc(r.l)} (${esc(r.u)})</option>`).join('')}</optgroup>`:''})();
CALC.civ={init:()=>({mode:'item',cat:'Earthworks',item:'EAR-001',qty:10,waste:0,basis:'v',desc:'',
  e:{desc:'Trench excavation',len:50,wid:0.8,dep:1.2,hard:0,bulk:25,cart:100,bed:0.1,bedm:'EAR-012',backfill:1,comp:1},
  k:{desc:'Concrete plinth',vol:0,len:4,wid:2,thk:0.4,grade:'CON-004',reb:110,rebk:'REB-002',form:'FOR-001',fm2:0,finish:'CON-011',fin:0,blind:1,pump:0,cubes:1}}),
 rateOf(k,basis){const r=rrow('civ',k);if(!r)return 0;return basis==='lo'?num(r.lo):basis==='hi'?num(r.hi):num(r.v)},
 form(c){const head=pills('mode',[['item','Single item'],['earth','Trench / excavation'],['conc','Concrete element']]);
  if(c.mode==='item'){const it=rows('civ').filter(r=>r.g===c.cat);if(!it.find(r=>r.k===c.item))c.item=(it[0]||{}).k||'';const r=rrow('civ',c.item)||{};
   return head+card('Civils item',`<div class="grid g4">${sel('Category','cat',CIV_CATS.filter(x=>rows('civ').some(r=>r.g===x)))}<div class="f span2"><label>Item</label><select data-c="item" data-re="1">${it.map(x=>`<option value="${esc(x.k)}" ${x.k===c.item?'selected':''}>${esc(x.k)} · ${esc(x.l)} (${esc(x.u)})</option>`).join('')}</select></div>${sel('Rate basis','basis',[['v','Benchmark'],['lo','Low'],['hi','High']])}${inp('Quantity ('+esc(r.u||'')+')','qty','number','step="0.01"')}${inp('Waste %','waste')}${inp('Description (optional)','desc','text')}</div>${r.k?`<p class="note" style="margin-top:8px">${esc(r.sub||'')} · Low ${R(r.lo)} · Benchmark ${R(r.v)} · High ${R(r.hi)} per ${esc(r.u)}${r.ph?' · <span class="ph">not yet confirmed</span>':''}${r.note?'<br>'+esc(r.note):''}</p>`:''}${outBox()}`,'From the TSC civils rate library')}
  if(c.mode==='earth'){const e=c.e,bo=rows('civ').filter(r=>r.g==='Earthworks'&&/supplied/i.test(r.l)).map(r=>[r.k,r.l]);
   return head+card('Trench / excavation',`<div class="grid g4">${inp('Description','e.desc','text')}${inp('Length (m)','e.len')}${inp('Width (m)','e.wid','number','step="0.05"')}${inp('Depth (m)','e.dep','number','step="0.05"')}${inp('Hard material / rock %','e.hard')}${inp('Bulking %','e.bulk')}${inp('Cart away % of spoil','e.cart')}${inp('Bedding depth (m)','e.bed','number','step="0.05"')}${sel('Bedding material','e.bedm',bo)}${sel('Backfill & compact','e.backfill',[[1,'Yes'],[0,'No']])}${sel('Density tests','e.comp',[[1,'1 per 50 m'],[0,'None']])}</div><p class="note" style="margin-top:8px">Machine excavation in soft material with a hard / rock share; spoil carted within 10 km and tipped; bedding imported; remaining volume backfilled and compacted. All rates from Rate Library › Civils (Earthworks).</p>${outBox()}`,'Volumes worked out for you')}
  const k=c.k;return head+card('Concrete element',`<div class="grid g4">${inp('Description','k.desc','text')}${inp('Length (m)','k.len','number','step="0.01"')}${inp('Width (m)','k.wid','number','step="0.01"')}${inp('Thickness / depth (m)','k.thk','number','step="0.01"')}${inp('Or volume (m³) — overrides','k.vol','number','step="0.01"')}${sel('Concrete grade','k.grade',rows('civ').filter(r=>/MPa/.test(r.l)).map(r=>[r.k,r.l]))}${inp('Reinforcement (kg/m³)','k.reb')}${sel('Rebar','k.rebk',rows('civ').filter(r=>r.g==='Reinforcement'&&/kg/.test(r.u)&&/bar/i.test(r.l)).map(r=>[r.k,r.l]))}${sel('Formwork','k.form',rows('civ').filter(r=>r.g==='Formwork'&&/m2/.test(r.u)).map(r=>[r.k,r.l]))}${inp('Formwork m² (0 = sides auto)','k.fm2')}${sel('Finish','k.finish',[['','None'],...rows('civ').filter(r=>r.g==='Concrete'&&/finish/i.test(r.l)).map(r=>[r.k,r.l])])}${sel('Blinding 50 mm','k.blind',[[1,'Yes'],[0,'No']])}${sel('Concrete pump','k.pump',[[0,'None'],['CON-008','Line pump'],['CON-009','Boom pump']])}${inp('Cube test sets','k.cubes')}</div>${outBox()}`,'Concrete, rebar, formwork and finish in one go')},
 run(c){const rb=k=>this.rateOf(k,c.basis||'v'),ln=(k,q,d)=>{const r=rrow('civ',k);return r&&q>0?{desc:d||r.l,qty:+q.toFixed(3),unit:r.u,cost:rb(k)}:null};
  if(c.mode==='item'){const r=rrow('civ',c.item);if(!r)return {rows:[],lines:[]};const q=num(c.qty)*(1+num(c.waste)/100);return {rows:[[r.l+' × '+q.toFixed(2)+' '+r.u,q*rb(r.k)]],lines:[{desc:(clean(c.desc)||r.l)+(num(c.waste)?' (incl '+num(c.waste)+'% waste)':''),qty:+q.toFixed(3),unit:r.u,cost:rb(r.k)}]}}
  if(c.mode==='earth'){const e=c.e,v=num(e.len)*num(e.wid)*num(e.dep),hard=v*num(e.hard)/100,soft=v-hard,spoil=v*(1+num(e.bulk)/100)*num(e.cart)/100,bed=num(e.len)*num(e.wid)*num(e.bed),bf=+e.backfill?Math.max(0,v-bed-spoil/(1+num(e.bulk)/100)*0):0,d=clean(e.desc)||'Excavation',tests=+e.comp?Math.max(1,Math.ceil(num(e.len)/50)):0;
   const bfv=+e.backfill?Math.max(0,v*(1-num(e.cart)/100)-bed):0;
   const L=[ln('EAR-002',soft,d+' — soft material, '+num(e.len)+' m × '+num(e.wid)+' × '+num(e.dep)),ln('EAR-004',hard,d+' — hard material'),ln('EAR-006',spoil,d+' — load and cart spoil ≤10 km'),ln('EAR-008',spoil,d+' — tipping fee'),ln(e.bedm,bed,d+' — bedding'),ln('EAR-009',bfv,d+' — backfill and compact'),ln('EAR-016',tests,d+' — density tests')].filter(Boolean);
   return {rows:L.map(l=>[l.desc.replace(d+' — ','')+' ('+l.qty+' '+l.unit+')',l.qty*l.cost]),lines:L}}
  const k=c.k,vol=num(k.vol)>0?num(k.vol):num(k.len)*num(k.wid)*num(k.thk),d=clean(k.desc)||'Concrete',area=num(k.len)*num(k.wid),fm=num(k.fm2)>0?num(k.fm2):2*(num(k.len)+num(k.wid))*num(k.thk);
  const L=[ln(k.grade,vol,d+' — concrete '+((rrow('civ',k.grade)||{}).l||'')),ln('CON-010',vol,d+' — place and vibrate'),ln(k.rebk,vol*num(k.reb),d+' — reinforcement'),ln('REB-003',vol*num(k.reb),d+' — fix reinforcement'),ln(k.form,fm,d+' — formwork'),k.finish?ln(k.finish,area,d+' — finish'):null,+k.blind?ln('CON-001',area*0.05,d+' — 50 mm blinding'):null,k.pump?ln(k.pump,1,d+' — concrete pump'):null,ln('CON-017',num(k.cubes),d+' — cube tests')].filter(Boolean);
  return {rows:L.map(l=>[l.desc.replace(d+' — ','')+' ('+l.qty+' '+l.unit+')',l.qty*l.cost]),lines:L}}};
/* ================= TENDER / RFQ ================= */
const r2=v=>Math.round(num(v)*100)/100;
const clean=v=>String(v??'').replace(/\s+/g,' ').trim();
const hsh=t=>{let h=0;for(const ch of String(t))h=(h*31+ch.charCodeAt(0))|0;return (h>>>0).toString(36)};
function rfqBands(){const o=[];rows('fabcat').forEach(r=>{const l=String(r.l);let m=l.match(/\((\d+)\s*[–-]\s*(\d+)\s*kg\/m\)/);if(m)o.push({k:r.k,hi:+m[2]});else if(m=l.match(/\(\s*>\s*(\d+)\s*kg\/m\)/))o.push({k:r.k,hi:1e9})});return o.sort((a,b)=>a.hi-b.hi)}
function catByKgm(x){const B=rfqBands();const b=B.find(z=>x<=z.hi)||B[B.length-1];return b?b.k:(rows('fabcat')[0]||{}).k}
const catFind=re=>{const r=rows('fabcat').find(x=>re.test(x.l));return r?r.k:null};
function guessCat(t,sp){sp=sp==null?t:sp;if(/handrail|knee rail/i.test(t))return catFind(/handrail/i)||catByKgm(10);
 const m=sp.match(/(\d{2,3})\s*[×x]\s*(\d{2,3})\s*[×x]\s*(\d{1,3}(?:\.\d+)?)(?!\s*(?:mm|\d))/i);
 const ang=m&&/angle/i.test(sp.slice(Math.max(0,m.index-25),m.index+1));
 if(m&&!ang)return catByKgm(+m[3]);if(ang||/angle-iron|angle iron/i.test(sp))return catByKgm(10);
 if(/hanger|lug plate|lifting-lug|plate assembl/i.test(sp))return catFind(/post-laser/i)||catByKgm(30);
 return catByKgm(10)}
const coatFind=re=>{const r=rows('cp').find(x=>re.test(x.l)&&/kg/i.test(x.u||''));return r?r.k:'none'};
function supKey(l){const qt=clean(l.qtyText).replace(/^[\d\s.,]+(?:×\s*)?/,'').trim(),base=qt.length>=8?qt:clean(l.desc+' '+qt);return {rk:'rfq_'+slug(base).slice(0,40)+'_'+hsh(base+'|'+l.unit),label:(l.desc?l.desc+' — ':'')+qt}}
function ensureSup(l){const k=supKey(l);l.rk=k.rk;const R0=RATESET.sup||(RATESET.sup=[]);if(!R0.find(r=>r.k===k.rk)){R0.push({k:k.rk,l:k.label.slice(0,140),u:l.unit||'ea',v:0,ph:true,g:l.grp||''});return true}return false}
function parseRfq(wb){const A=n=>XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:null,raw:true});
 const names=wb.SheetNames;let ps=names.find(n=>/price\s*schedule/i.test(n));
 const findHead=(a,need)=>a.findIndex(r=>need.every(re=>r.some(c=>re.test(clean(c)))));
 if(!ps)ps=names.find(n=>findHead(A(n),[/^no\.?$/i,/^unit$/i])>=0);if(!ps)throw new Error('No price schedule sheet found (needs columns No., Unit and Qty)');
 const a=A(ps),h=findHead(a,[/^no\.?$/i,/^unit$/i]);if(h<0)throw new Error('Could not find the header row');const H=a[h].map(clean);
 const ci=re=>H.findIndex(x=>re.test(x));const cRate=ci(/^(rate|unit price|price)\b/i),cAmt=ci(/^(amount|total)\b/i);const cNo=ci(/^no\.?$/i),cDesc=ci(/description|^item$/i),cSpec=ci(/standard|specification/i),cQt=ci(/^quantity/i),cU=ci(/^unit$/i),cQ=ci(/^qty/i);
 // optional build-up sheet: check weights by line number
 const W={};const bu=names.find(n=>/build.?up/i.test(n));if(bu){const b=A(bu),bh=findHead(b,[/^no\.?$/i,/check weight/i]);if(bh>=0){const BH=b[bh].map(clean),bn=BH.findIndex(x=>/^no\.?$/i.test(x)),bw=BH.findIndex(x=>/check weight/i.test(x));b.slice(bh+1).forEach(r=>{const n=r[bn],w=r[bw];if(n!=null&&typeof w==='number')W[String(n).trim()]=w})}}
 // header facts
 const info={};const ins=names.find(n=>/instruction|detail/i.test(n));if(ins)A(ins).forEach((r,i)=>{const k=clean(r[0]),v=clean(r[1]);if(i<3&&!info.client){const c=r.map(clean).find(x=>/\(pty\)|ltd|mining/i.test(x));if(c)info.client=c}if(/^rfq reference/i.test(k))info.ref=v;else if(/^project$/i.test(k))info.project=v;else if(/^quotation return date/i.test(k))info.due=v;else if(/^issued by/i.test(k))info.issued=v});
 const L=[];let grp='',last=null;
 for(const r of a.slice(h+1)){const no=clean(r[cNo]);if(!no)continue;if(/^total|^vat/i.test(no))break;const q=r[cQ];
  if((q==null||q==='')&&!clean(r[cDesc])&&!clean(r[cU])){if(no.length>3)grp=no;continue}
  if(typeof q!=='number'&&isNaN(parseFloat(q)))continue;
  let d=clean(r[cDesc]),ref='';const m=d.match(/\[([^\]]+)\]\s*$/);if(m){ref=m[1];d=clean(d.slice(0,m.index))}
  const sub=!d&&last;if(sub){d=last.desc;ref=last.ref}
  const l={id:no.replace(/[^\w]/g,''),no,grp,desc:d,ref,descRaw:clean(r[cDesc])||'',spec:clean(r[cSpec]),qtyText:clean(r[cQt]),unit:clean(r[cU])||'ea',qty:num(q)};
  /* a rate on the document is the rate that was quoted; where only an
     amount is given, the rate is worked back from it */
  var _rt=cRate>=0?num(r[cRate]):0;
  var _am=cAmt>=0?num(r[cAmt]):0;
  if(!_rt&&_am&&l.qty)_rt=_am/l.qty;
  if(_rt>0){l.qrate=r2(_rt);l.quoted=true;if(_am>0)l.qamt=r2(_am)}L.push(l);if(!sub)last=l}
 if(!L.length)throw new Error('No priced lines found under the header row');
 // classify + weights
 L.forEach(l=>{if(l.quoted){l.kind='asq';l.bu=l.bu||'sup';return}const t=l.desc+' '+l.spec;l.kind=(/fabricated|S355|handrail|knee rail|barricade|angle-iron/i.test(t+' '+l.grp)&&!/grating|FRP/i.test(l.desc+' '+l.spec.slice(0,40))&&!/fasten|bolt|eyebolt/i.test(l.desc)&&!/pipe/i.test(l.grp))?'fab':'sup'})
 const base=no=>String(no).match(/^\d+/)?.[0]||no,each=l=>{const m=(l.spec+' '+l.qtyText).match(/≈\s*([\d\s.,]+?)\s*kg(\s*each)?\b/i);return m?num(m[1]):null};
 L.filter(l=>l.kind==='fab').forEach(l=>{const t=l.desc+' '+l.spec;l.bu='fab';l.cat=guessCat(t,l.spec);l.coat=/galvanis|HDG/i.test(t)?coatFind(/galvanis/i):'none';
  const sib=L.filter(x=>base(x.no)===base(l.no)),tot=W[base(l.no)],e=each(l),al=(l.spec.match(/mass allowance\s*([\d\s.,]+)\s*kg/i)||[])[1];
  if(e!=null&&sib.length>1)l.kgu=e;else if(al)l.kgu=r2(num(al)/(l.qty||1));else if(tot!=null){const others=sib.filter(x=>x!==l).reduce((s2,x)=>{const ex=each(x);return s2+(ex!=null?ex*x.qty:0)},0);l.kgu=r2((tot-others)/(l.qty||1))}else if(e!=null)l.kgu=e;else l.kgu=0;
  l.chk=!l.kgu?'Enter kg per unit':''});
 L.filter(l=>l.kind==='sup').forEach(l=>{if(!/pipe/i.test(l.grp)&&civCat(l.desc+' '+l.spec+' '+l.grp)){l.kind='civ';l.bu='civ';l.ck=civMatch(l)}else l.bu=/pipe/i.test(l.grp)?'pipe':'sup'});
 return {info,lines:L,file:ps}}
/* Which lining a tender line is asking for, read out of its own words.
   Everything here is a guess the estimator shows and the estimator can
   change — it is a starting point, not an answer. */
function wearRows(g){return rows('wear').filter(x=>x.g===g)}
function wearGuess(t){
  t=String(t||'').toLowerCase();
  if(/ceramic/.test(t))return {type:'lin',liner:'cer_m2'};
  if(/polyurethane|\bpu\b/.test(t))return {type:'lin',liner:'pu_m2'};
  if(/hardox|wear plate|abrasion resistant plate/.test(t))return {type:'lin',liner:'hdx_m2'};
  if(/\bcr\b|chlorobutyl|heroline red/.test(t)&&/\bcr\b/.test(t))return {type:'rub',rub:'cr_m2'};
  if(/\bsc\b|heroline 38/.test(t))return {type:'rub',rub:'sc_m2'};
  if(/\bcc\b|60a|natural rubber|black rubber/.test(t))return {type:'rub',rub:'cc_m2'};
  return {type:'rub',rub:'cc_m2'};
}
function wearThk(t){
  var m=/(\d{1,2})\s*mm/i.exec(String(t||''));
  var v=m?parseInt(m[1],10):0;
  return [3,4,5,6,8,10,12].indexOf(v)>=0?v:12;
}
function wearDefaults(o,l){
  var t=(o.desc||'')+' '+(o.spec||'')+' '+(l&&l.desc||'');
  var g=wearGuess(t);
  o.wtype=['rub','lin'].indexOf(l&&l.wtype)>=0?l.wtype:(o.wtype||g.type);
  o.rub  =rrow('wear',l&&l.rub)?l.rub:(rrow('wear',o.rub)?o.rub:(g.rub||'cc_m2'));
  o.liner=rrow('wear',l&&l.liner)?l.liner:(rrow('wear',o.liner)?o.liner:(g.liner||'cer_m2'));
  o.wthk =num(l&&l.wthk)||num(o.wthk)||wearThk(t);
  o.adh  =rrow('wear',l&&l.adh)?l.adh:(rrow('wear',o.adh)?o.adh:'adh_chem');
  /* the rates are per square metre, so a line measured any other way needs
     looking at before it is trusted */
  o.chk=/m2|m²|sqm|square/i.test(o.unit||'')?'':'Rates are per m² — check the unit and the quantity';
}
/* per m², exactly as the Wear Protection section builds it */
function wearCost(l){
  if(l.wtype==='lin')
    return rate('wear',l.liner)+rate('wear','blast_m2')+rate('wear','rub_lab_m2');
  return rate('wear',l.rub)*num(l.wthk)/6
       + rate('wear','blast_m2')
       + rate('wear',l.adh)
       + rate('wear','rub_lab_m2');
}
function rfqCost(l){if(l.ovr!==''&&l.ovr!=null&&isFinite(+l.ovr))return +l.ovr;if(l.kind==='asq')return rfqUnit(l);if(l.kind==='wear')return wearCost(l);if(l.kind==='spool')return PIPE.costOf(l.sp);if(l.kind==='civ')return civRate(l);if(l.kind==='fab'){const f=rrow('fabcat',l.cat);if(!f)return 0;const mat=num(f.v)*(1+num(f.loss)/100),b=mat+rate('fab','consum_t')+num(f.proc)+rate('fab','draft_t'),pk=b+b*num(f.lab)/100+(l.coat&&l.coat!=='none'?rate('cp',l.coat):0)+(S.rfq.del?rate('fab','del_t'):0);return pk*num(l.kgu)}
 return rate('sup',l.rk)}
const rfqSell=l=>l.kind==='asq'
  ? r2(rfqUnit(l))           /* already a selling price */
  : r2(rfqCost(l)*mk(l.bu));
/* The unit that makes the line come to the amount on the document.
   Where no amount was given, the printed rate stands. */
function rfqUnit(l){
  var a=num(l.qamt),q=num(l.qty);
  return (a>0&&q>0)?a/q:num(l.qrate);
}
const rfqLabel=l=>{const qt=clean(l.qtyText).replace(/^[\d\s.,]+(?:×\s*)?/,'').trim();return l.no+'. '+l.desc+(qt?' — '+qt:'')};
/* A BOQ line that came from the RFQ is rebuilt by syncRfq() every time
   anything changes, so a rate typed here used to be thrown away and the
   library rate put back - the jump Martin saw. The edit is written to the
   RFQ line it came from: a rate becomes an override the costing honours,
   a quantity goes straight across. Both tabs then read the same figure
   and the next sync keeps it. */
function boqToRfq(l,f){
  if(!l||!l.rfq)return;
  const r=S.rfq;if(!r||!r.lines)return;
  const src=r.lines.find(x=>('rq_'+x.id)===l.id);
  if(!src)return;                       /* transport line, or not ours */
  if(f==='cost'){
    const v=num(l.cost);
    src.ovr=v>0?v:'';
    /* a line taken from a priced document holds the document's own
       amount; once the rate is changed by hand that amount is no longer
       the answer, so it steps aside and the rate governs */
    if(src.kind==='asq')src.qamt=0;
  } else if(f==='qty'){
    src.qty=num(l.qty);
    if(src.kind==='asq')src.qamt=0;
  } else if(f==='unit'){
    src.unit=l.unit;
  }
}
function syncRfq(){if(!S.lines)return;const r=S.rfq;S.lines=S.lines.filter(l=>!l.rfq&&!l.pp);PIPE.sync();if(!r)return;
 r.lines.forEach(l=>S.lines.push({id:'rq_'+l.id,rfq:1,bu:l.bu,desc:rfqLabel(l),qty:num(l.qty),unit:l.unit,cost:+rfqCost(l).toFixed(4),sect:l.grp||'',no:l.no||'',ovr:(l.ovr===''||l.ovr==null)?'':+l.ovr,asq:l.kind==='asq'?1:0}));
 if(num(r.transport)>0)S.lines.push({id:'rq_transport',rfq:1,bu:'sup',desc:'Transport / delivery to site (separate line)',qty:1,unit:'lot',cost:num(r.transport)})}
function rfqTotals(){const r=S.rfq;let ex=0,un=0;r.lines.forEach(l=>{const u=rfqSell(l);if(!u)un++;ex+=(l.kind==='asq'&&num(l.qamt)>0)?num(l.qamt):r2(u*num(l.qty))});const tr=num(r.transport)>0?r2(num(r.transport)*mk('sup')):0;ex+=tr;const vat=r2(ex*num(S.setup.vat)/100);return {ex,un,tr,vat,inc:ex+vat}}
function renderRfq(){const w=$('#rfqWrap');const r=S.rfq;
 const bar=`<div class="card"><div class="ch"><div class="ct">Tender / RFQ${r?' · '+esc(r.info.ref||r.name||''):''}</div><div class="row"><label class="btn btn-p btn-sm file">${r?'Quick re-import (Excel only)':'Quick import (Excel schedule only)'}<input type="file" id="rfqFile" accept=".xlsx,.xls"></label>${r?`<button class="btn btn-g btn-sm" id="rfqXls">Export priced schedule (Excel)</button><button class="btn btn-g btn-sm" id="rfqPdf">Export priced schedule (PDF)</button><button class="btn btn-g btn-sm" id="rfqClear">Remove RFQ</button>`:''}</div></div>
 <div class="cb"><p class="note"><b>Quick import</b> reads an Excel price schedule straight away, without Claude. For a full tender pack (PDFs, drawings, specs), use <b>Tender documents</b> below. The import keeps every line in the client&#39;s order. Fabricated steel is priced per kg from Rate Library › Fabrication Categories (kg per unit from the RFQ check weights). Every other line becomes a Supply Item rate you fill in once; the same item is reused on later tenders. All lines feed the BOQ and pricing ladder automatically.</p></div></div>`;
 if(!r){w.innerHTML=bar+TND.card();return}
 const t=rfqTotals(),cats=rows('fabcat'),coats=[['none','No coating'],...rows('cp').filter(x=>/kg/i.test(x.u||'')).map(x=>[x.k,x.l])];let g=null,h='';
 r.lines.forEach(l=>{if(l.grp!==g){g=l.grp;h+=`<tr class="band"><td colspan="12"><b>${esc(g)}</b></td></tr>`}
  const c=rfqCost(l),u=rfqSell(l),sr=l.kind==='sup'?rrow('sup',l.rk):null,warn=(l.kind==='fab'&&!num(l.kgu))||(l.kind==='sup'&&!num(sr&&sr.v))||(l.kind==='spool'&&!c)||(l.kind==='civ'&&!c);
  h+=`<tr><td><b>${esc(l.no)}</b></td><td style="min-width:230px">${esc(l.desc)}<div class="note">${esc(l.qtyText)}</div>${TND.aiNote(l)}</td><td class="n"><input type="number" step="0.01" data-rl="${l.id}" data-f="qty" value="${num(l.qty)}" style="width:92px;text-align:right" aria-label="Quantity"></td><td>${esc(l.unit)}</td>
  <td><select data-rl="${l.id}" data-f="kind" aria-label="Priced as"><option value="fab" ${l.kind==='fab'?'selected':''}>Fabrication</option><option value="sup" ${l.kind==='sup'?'selected':''}>Supply item</option><option value="spool" ${l.kind==='spool'?'selected':''}>Piping spool</option><option value="civ" ${l.kind==='civ'?'selected':''}>Civils item</option><option value="asq" ${l.kind==='asq'?'selected':''}>As quoted</option><option value="wear" ${l.kind==='wear'?'selected':''}>Rubber lining / wear</option></select><div class="note">${esc(BU[l.bu].name)}</div></td>
  ${l.kind==='fab'?`<td><select data-rl="${l.id}" data-f="cat" aria-label="Category" style="min-width:220px">${cats.map(x=>`<option value="${x.k}" ${x.k===l.cat?'selected':''}>${esc(x.l)}</option>`).join('')}</select></td><td><input type="number" step="0.1" data-rl="${l.id}" data-f="kgu" value="${num(l.kgu)}" style="width:90px" aria-label="kg per unit"></td><td><select data-rl="${l.id}" data-f="coat" aria-label="Coating">${coats.map(([k,n])=>`<option value="${k}" ${k===l.coat?'selected':''}>${esc(n)}</option>`).join('')}</select></td><td class="n">${R(c)}</td>`
  :l.kind==='asq'?`<td colspan="2"><div class="note">Taken from the document as it stands, with no opex or margin added. Change the kind to price it off the rate library instead.</div></td><td class="n"><input type="number" step="0.01" data-rl="${l.id}" data-f="qrate" value="${r2(num(l.qrate))}" style="width:118px" aria-label="Rate as quoted"><div class="note">per ${esc(l.unit||'ea')}</div></td><td class="n">${R(rfqUnit(l)*num(l.qty))}${num(l.qamt)>0?'<div class="note">as quoted</div>':''}</td>`:l.kind==='wear'?`<td><select data-rl="${l.id}" data-f="wsel" aria-label="Lining" style="min-width:230px"><optgroup label="Rubber lining">${wearRows('Rubber').map(x=>`<option value="rub:${x.k}" ${l.wtype==='rub'&&l.rub===x.k?'selected':''}>${esc(x.l)}</option>`).join('')}</optgroup><optgroup label="Liner package">${wearRows('Liner').map(x=>`<option value="lin:${x.k}" ${l.wtype==='lin'&&l.liner===x.k?'selected':''}>${esc(x.l)}</option>`).join('')}</optgroup></select></td><td><select data-rl="${l.id}" data-f="wthk" aria-label="Thickness" ${l.wtype==='lin'?'disabled title="A liner package is supplied at its own thickness"':''} style="width:84px">${[3,4,5,6,8,10,12].map(t=>`<option value="${t}" ${num(l.wthk)===t?'selected':''}>${t} mm</option>`).join('')}</select></td><td><select data-rl="${l.id}" data-f="adh" aria-label="Adhesive" ${l.wtype==='lin'?'disabled title="A liner package carries its own bonding"':''} style="min-width:170px">${wearRows('Adhesive').map(x=>`<option value="${x.k}" ${l.adh===x.k?'selected':''}>${esc(x.l)}</option>`).join('')}</select></td><td class="n">${R(c)}<div class="note">per m²</div></td>`:l.kind==='spool'?PIPE.rfqCells(l):l.kind==='civ'?(()=>{const cr=rrow('civ',l.ck)||{},um=cr.u&&CIV_UNIT(cr.u)!==CIV_UNIT(l.unit);return `<td colspan="2"><select data-rl="${l.id}" data-f="ck" aria-label="Civils rate" style="min-width:260px;max-width:360px"><option value="">— choose civils rate —</option>${civOpts(l.ck)}</select>${um?`<div><span class="badge b-ph">unit check: library ${esc(cr.u)} vs RFQ ${esc(l.unit)}</span></div>`:''}</td><td class="note" style="white-space:nowrap">${cr.k?'Low '+R(cr.lo)+'<br>High '+R(cr.hi):''}</td><td><input type="number" step="0.01" data-rl="${l.id}" data-f="cov" value="${r2(civRate(l))}" style="width:110px" aria-label="Unit cost" title="Change for this line only; library rate stays">${num(l.cov)>0?'<div class="note">line rate</div>':''}</td>`})():`<td colspan="3"><span class="note">Rate Library › Supply Items</span><div>${esc(sr?sr.l:'')}</div></td><td><input type="number" step="0.01" data-rl="${l.id}" data-f="cost" value="${num(sr&&sr.v)}" style="width:110px" aria-label="Unit cost"></td>`}
  <td class="n">${R(u)}${warn?'<div><span class="badge b-ph">price it</span></div>':''}${(l.ovr!==''&&l.ovr!=null)?`<div class="note">rate changed on the BOQ <button class="x" data-rclr="${l.id}" title="Back to the library rate" aria-label="Back to the library rate">\u21ba</button></div>`:''}</td><td class="n">${R(r2(u*num(l.qty)))}</td><td><button class="x" data-rlx="${l.id}" title="Remove this line" aria-label="Remove line ${esc(l.no)}">✕</button></td></tr>`});
 w.innerHTML=bar+TND.card()+`<div class="card"><div class="ch"><div class="ct">Price schedule — client order</div><div class="row"><label class="row note"><input type="checkbox" id="rfqDel" ${r.del?'checked':''} style="width:16px;height:16px;accent-color:var(--accent)"> Include delivery in fabrication rates</label><label class="row note">Transport, separate line (cost R) <input type="number" id="rfqTr" value="${num(r.transport)}" style="width:110px" class="sel"></label></div></div>
 <div class="cb"><div class="row" style="margin-bottom:10px;gap:18px"><span class="note">${r.lines.length} lines</span>${t.un?`<span class="badge b-ph">${t.un} still to price</span>`:'<span class="badge b-ok">all lines priced</span>'}<span class="note">Total excl VAT <b style="color:var(--text)">${R(t.ex)}</b></span><span class="note">Incl VAT <b style="color:var(--text)">${R(t.inc)}</b></span></div>
 <div class="tw" style="max-height:none"><table><thead><tr><th>No.</th><th>Item</th><th class="n">Qty</th><th>Unit</th><th>Priced as</th><th>Category</th><th>kg / unit</th><th>Coating</th><th class="n">Unit cost</th><th class="n">Unit price excl VAT</th><th class="n">Line total</th><th></th></tr></thead><tbody>${h}
 ${t.tr?`<tr><td></td><td>Transport / delivery to site (separate line)</td><td class="n">1</td><td>lot</td><td colspan="5"></td><td class="n">${R(t.tr)}</td><td class="n">${R(t.tr)}</td><td></td></tr>`:''}
 <tr class="tot"><td></td><td colspan="9">Total excl VAT</td><td class="n">${R(t.ex)}</td><td></td></tr><tr><td></td><td colspan="9">VAT ${num(S.setup.vat)}%</td><td class="n">${R(t.vat)}</td><td></td></tr><tr class="tot"><td></td><td colspan="9">Total incl VAT</td><td class="n">${R(t.inc)}</td><td></td></tr></tbody></table></div>
 <p class="note" style="margin-top:8px">Unit prices include opex and margin for each line&#39;s business unit (Project Setup). RFQ lines in the BOQ are rebuilt from this tab — change them here, not in BOQ Builder.</p></div></div>`}
function rfqRows(){const r=S.rfq,vat=num(S.setup.vat)/100,o=[];let g=null;r.lines.forEach(l=>{if(l.grp!==g){g=l.grp;o.push({grp:g})}const u=rfqSell(l);o.push({l,u,ui:r2(u*(1+vat)),t:r2(u*num(l.qty)),ti:r2(r2(u*(1+vat))*num(l.qty))})});return o}
function exportRfqXls(){const r=S.rfq,s=S.setup,e=ENT[S.entity],t=rfqTotals(),A=[[e.alt||e.name],['PRICED SCHEDULE',r.info.ref||'','Our quote',s.quoteNo,'Date',s.date],['Client',s.client||r.info.client||'','Project',s.project||r.info.project||''],[],['No.','Description','Specification','Quantity','Unit','Qty','Unit price excl. VAT (R)','Unit price incl. VAT (R)','Line total excl. VAT (R)','Line total incl. VAT (R)','Complies Y/N','Deviation']];
 rfqRows().forEach(x=>x.grp?A.push([x.grp]):A.push([x.l.no,x.l.descRaw||x.l.desc,x.l.spec,x.l.qtyText,x.l.unit,num(x.l.qty),x.u,x.ui,x.t,x.ti,'Y','']));
 if(t.tr)A.push(['','Transport / delivery to site','','1 lot','lot',1,t.tr,r2(t.tr*(1+num(s.vat)/100)),t.tr,r2(t.tr*(1+num(s.vat)/100)),'','']);
 A.push([],['','TOTAL excl. VAT','','','','','','',r2(t.ex)],['','VAT '+num(s.vat)+'%','','','','','','',t.vat],['','TOTAL incl. VAT','','','','','','',r2(t.inc)]);
 downloadXlsx('Priced schedule '+(r.info.ref||s.quoteNo).replace(/[^\w\- ]/g,'')+'.xlsx',[['Price schedule',A]])}
async function exportRfqPdf(){const r=S.rfq,s=S.setup,e=ENT[S.entity],t=rfqTotals();
 try{await loadJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');await loadJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js')}catch(err){toast('PDF tool did not load: '+err.message);return}
 const {jsPDF}=window.jspdf,doc=new jsPDF({unit:'mm',format:'a4',orientation:'landscape'});const pal={MMSS:[[31,77,120],[41,171,226]],BOK:[[0,0,0],[162,205,58]],TSC:[[12,14,17],[226,138,41]]}[S.entity]||[[31,77,120],[41,171,226]];
 const money=v=>{const x=num(v);return 'R '+Math.abs(x).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g,' ')};
 try{const img=await imgData(e.logo);const pr=doc.getImageProperties(img);doc.addImage(img,'PNG',14,8,pr.width/pr.height*18,18)}catch(err){}
 doc.setFont('helvetica','bold');doc.setFontSize(15);doc.setTextColor(...pal[0]);doc.text('PRICED SCHEDULE',283,14,{align:'right'});doc.setFont('helvetica','normal');doc.setFontSize(8.5);doc.setTextColor(80);
 doc.text(['RFQ '+(r.info.ref||'—')+'  ·  Our quote '+s.quoteNo+'  ·  '+s.date,'Client: '+(s.client||r.info.client||'—'),'Project: '+(s.project||r.info.project||'—')],283,19,{align:'right'});doc.setDrawColor(...pal[1]);doc.setLineWidth(.8);doc.line(14,31,283,31);
 const pt=v=>String(v||'').replace(/≈/g,'approx. ').replace(/[^\x00-\xFF\u2013\u2014\u2022]/g,'');const body=[];rfqRows().forEach(x=>{if(x.grp)body.push([{content:x.grp,colSpan:8,styles:{fillColor:[241,244,247],fontStyle:'bold',textColor:pal[0]}}]);else body.push([x.l.no,pt(x.l.desc),pt(x.l.qtyText),x.l.unit,String(num(x.l.qty)),money(x.u),money(x.ui),money(x.t)])});
 if(t.tr)body.push(['','Transport / delivery to site','1 lot','lot','1',money(t.tr),money(t.tr*(1+num(s.vat)/100)),money(t.tr)]);
 [['Total excl. VAT',t.ex],['VAT '+num(s.vat)+'%',t.vat],['Total incl. VAT',t.inc]].forEach(([k,v])=>body.push([{content:k,colSpan:7,styles:{fontStyle:'bold',halign:'right'}},{content:money(v),styles:{fontStyle:'bold'}}]));
 doc.autoTable({startY:35,theme:'grid',head:[['No.','Description','Quantity','Unit','Qty','Unit excl. VAT','Unit incl. VAT','Line total excl. VAT']],body,styles:{fontSize:7.5,cellPadding:1.4,textColor:[51,51,51],lineColor:[220,224,228],lineWidth:.1},headStyles:{fillColor:pal[0],textColor:255},columnStyles:{0:{cellWidth:11},1:{cellWidth:85},2:{cellWidth:70},4:{halign:'right'},5:{halign:'right'},6:{halign:'right'},7:{halign:'right'}},margin:{left:14,right:14}});
 const n=doc.getNumberOfPages();for(let k=1;k<=n;k++){doc.setPage(k);doc.setFontSize(7);doc.setTextColor(140);doc.text((e.legal||'')+'   ·   Page '+k+' of '+n,148,203,{align:'center'})}
 await saveFile('Priced schedule '+(r.info.ref||s.quoteNo).replace(/[^\w\- ]/g,'')+'.pdf',doc.output('blob'))}
/* ================= TENDER DOCUMENT IMPORT + CLAUDE ANALYSIS ================= */
const TND=(()=>{
const Q=[];let busy=false,ctl=null,prog='',AS2;
const asNS=async()=>{if(AS2===undefined){try{AS2=window.claude&&window.claude.use?await window.claude.use('assets'):null}catch(e){AS2=null}}return AS2};
let SMP;const smp=async()=>{if(SMP===undefined){try{SMP=window.claude&&window.claude.use?await window.claude.use('sample'):null}catch(e){SMP=null}}return SMP};
const PDFJS='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',PDFW='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',JSZ='https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
const kindOf=n=>{n=n.toLowerCase();return /\.(xlsx|xlsm|xls|csv)$/.test(n)?'Excel':/\.pdf$/.test(n)?'PDF':/\.(png|jpe?g|webp|gif)$/.test(n)?'Image':/\.docx$/.test(n)?'Word':/\.dxf$/.test(n)?'DXF':/\.(txt|md)$/.test(n)?'Text':/\.(dwg|doc)$/.test(n)?'Unsupported':'Other'};
const T=()=>S.tender||(S.tender={docs:[],ai:null});
const fmtB=b=>b>1048576?(b/1048576).toFixed(1)+' MB':Math.max(1,Math.round(b/1024))+' kB';
/* ---------- add files ---------- */
async function add(files){const a=await asNS();for(const f of files){const k=kindOf(f.name);if(T().docs.find(d=>d.name===f.name&&d.size===f.size)){toast(f.name+' is already in the list');continue}
  const d={name:f.name,size:f.size,kind:k,id:null,at:new Date().toISOString()};if(k!=='Unsupported'&&a){try{const r=await a.upload(f);d.id=r.id}catch(e){}}
  T().docs.push(d);Q.push({d,f})}save();renderRfq()}
async function blobOf(d){const q=Q.find(x=>x.d===d||(x.d.name===d.name&&x.d.size===d.size));if(q)return q.f;if(d.id){const r=await fetch('/_blob/'+d.id);if(r.ok)return new File([await r.blob()],d.name)}return null}
/* ---------- extract ---------- */
async function pdfLib(){if(!window.pdfjsLib){await loadJs(PDFJS);try{await loadJs(PDFW)}catch(e){}}const L=window.pdfjsLib;try{L.GlobalWorkerOptions.workerSrc=PDFW}catch(e){}return L}
async function rasterPage(pg,maxPx=1800){const v0=pg.getViewport({scale:1}),sc=Math.min(3,maxPx/Math.max(v0.width,v0.height)),v=pg.getViewport({scale:sc}),cv=document.createElement('canvas');cv.width=Math.round(v.width);cv.height=Math.round(v.height);const cx=cv.getContext('2d');cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height);await pg.render({canvasContext:cx,viewport:v}).promise;return await new Promise(r=>cv.toBlob(b=>r(b),'image/jpeg',.88))}
async function extract(d,f,imgs,log){const k=d.kind,out={name:d.name,kind:k,text:'',pages:0,sched:null};
 if(k==='Excel'){const wb=await readWb(f);try{out.sched=parseRfq(wb)}catch(e){}out.text=wb.SheetNames.map(n=>'### Sheet: '+n+'\n'+XLSX.utils.sheet_to_csv(wb.Sheets[n],{blankrows:false}).split('\n').filter(l=>l.replace(/,/g,'').trim()).join('\n')).join('\n\n')}
 else if(k==='PDF'){const L=await pdfLib(),doc=await L.getDocument({data:new Uint8Array(await f.arrayBuffer()),disableFontFace:true,isEvalSupported:false}).promise;out.pages=doc.numPages;const parts=[];
  for(let i=1;i<=doc.numPages;i++){log(d.name+' — page '+i+' of '+doc.numPages);const pg=await doc.getPage(i),tc=await pg.getTextContent();let txt='',lastY=null;tc.items.forEach(it=>{const y=Math.round(it.transform[5]);txt+=(lastY!==null&&Math.abs(y-lastY)>3?'\n':' ')+it.str;lastY=y});txt=txt.replace(/[ \t]+/g,' ').trim();
   const v=pg.getViewport({scale:1}),land=v.width>v.height*1.15,big=Math.max(v.width,v.height)>1000,drawing=land||big||txt.length<250;parts.push('--- page '+i+(drawing?' (drawing / scanned page — image attached)':'')+' ---\n'+txt);
   if(drawing)imgs.push({blob:null,pg,label:d.name+' p'+i,pri:txt.length<250?2:1})}out.text=parts.join('\n')}
 else if(k==='Image'){imgs.push({blob:f,label:d.name,pri:3});out.text='(image attached: '+d.name+')'}
 else if(k==='Word'){await loadJs(JSZ);const z=await JSZip.loadAsync(await f.arrayBuffer()),x=await z.file('word/document.xml').async('string');out.text=x.replace(/<\/w:p>/g,'\n').replace(/<w:tab\/>/g,'\t').replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/\n{3,}/g,'\n\n')}
 else if(k==='DXF'){const t=await f.text(),L0=t.split(/\r?\n/),o=[];for(let i=0;i<L0.length-1;i+=2){const c=L0[i].trim();if(c==='1'||c==='3'){const v=L0[i+1].replace(/\\P/g,' ').replace(/\{\\[^;]*;|\}/g,'').trim();if(v&&!/^[\d.\-]+$/.test(v))o.push(v)}}out.text='DXF text entities (dimensions, labels, title block):\n'+[...new Set(o)].join('\n')}
 else if(k==='Text'||k==='Other'){try{out.text=(await f.text()).slice(0,60000)}catch(e){}}
 return out}
/* ---------- prompt ---------- */
function prompt(ex,sched,nImg,lab){const cats=rows('fabcat').map(x=>x.k+' = '+x.l).join('\n'),coats=rows('cp').filter(x=>/kg/i.test(x.u||'')).map(x=>x.k+' = '+x.l).join('\n'),bus=BUS.map(b=>b.id+' = '+b.name).join(', ');
 const budget=170000,tot=ex.reduce((s,e)=>s+e.text.length,0),r=tot>budget?budget/tot:1;
 const docs=ex.map(e=>'=== DOCUMENT: '+e.name+' ('+e.kind+(e.pages?', '+e.pages+' pages':'')+') ===\n'+(r<1?e.text.slice(0,Math.floor(e.text.length*r))+'\n[…truncated]':e.text)).join('\n\n');
 const sl=sched?'\nTHE CLIENT PRICE SCHEDULE HAS ALREADY BEEN READ (authoritative — do not renumber, re-order, drop or add lines to it). Its lines:\n'+sched.lines.map(l=>l.id+' | '+l.no+' | '+l.desc+' | '+l.qtyText+' | '+l.qty+' '+l.unit+' | priced as '+l.kind+(l.kind==='fab'?' cat '+l.cat+' kg/unit '+l.kgu:l.kind==='civ'?' ck '+l.ck:'')).join('\n')+'\nFor these lines return "enrich" entries only where the documents/drawings let you improve them (kind, cat, kg per unit from member sizes and lengths, coating). Put any work the drawings/spec require that the schedule does not cover under "missing".':'';
 return `You are a senior estimator for ${ENT[S.entity].alt}, a South African mining engineering company (business units: ${bus}). Analyse the tender / RFQ documents below${nImg?` and the ${nImg} attached drawing/page images (in order: ${lab.join('; ')})`:''} and build the price schedule.

Rules:
- Read every document: price schedules, scope of work, specifications, drawings (member sizes, lengths, quantities, plate thicknesses, coatings, title blocks, notes).
- If there is no client price schedule, build one from the scope and drawings: group lines logically (e.g. by area/drawing), number them 1, 2, 3 (sub-items 1.1, 1.2), one line per priceable item, with quantity and unit.
- kind: "civ" for civil works (earthworks, excavation, backfill, concrete, reinforcement, formwork, drainage, sewer, water reticulation, roads, paving, kerbs, brickwork, plaster, fencing) — give "ck" = the best civils rate code from the CIVILS RATES list;
- kind: "wear" for rubber lining and wear protection measured by area (rubber lining, chute lining, ceramic / polyurethane / Hardox liners, blasting and bonding for lining). Give the area in m² as the quantity. Say which rubber and what thickness in "spec" if the documents give them.
- kind: "fab" for steel the company fabricates (structural steel, platework, chutes, handrails, stairs, ladders, frames, brackets) priced per kg; "spool" for fabricated piping spools/bends/tees; "sup" for buy-out items, labour, services, site work, consumables.
- For fab lines give kgu = steel mass per unit in kg, worked out from the drawings (section kg/m × length, plate area × thickness × 7.85). If you must estimate, say how in "assume". cat must be one of these keys:
${cats}
- coat: "none" or one of these keys:
${coats}
- CIVILS RATES (code = description, unit):
${rows('civ').map(r=>r.k+' = '+r.l+' ('+r.u+')').join('\n')}
- bu: one of the business unit ids above (civil works = civ).
- confidence: "high" (stated in documents), "med" (derived from drawings), "low" (assumed).
${sl}

Reply with ONLY one JSON object, no other text:
{"info":{"ref":"","client":"","project":"","site":"","closing":"","contact":""},
 "summary":"3-5 sentence plain summary of the scope",
 "lines":[{"no":"1.1","grp":"group heading","desc":"short description","spec":"specification / drawing ref","qtyText":"as written","qty":1,"unit":"ea","kind":"fab","bu":"fab","cat":"","kgu":0,"coat":"none","ck":"","confidence":"med","assume":"","src":"document / drawing it came from"}],
 "enrich":[{"id":"line id from the schedule","kind":"fab","cat":"","kgu":0,"coat":"none","ck":"","assume":"","src":""}],
 "missing":["work required by drawings/spec that is not in the schedule"],
 "clarifications":["questions to ask the client before pricing"],
 "risks":["commercial / technical risks"],
 "exclusions":["items we should exclude or qualify"],
 "documents":[{"name":"","type":"price schedule | scope | specification | drawing | other","notes":"what it contains"}]}
${sched?'Leave "lines" empty because the schedule is given.':'Leave "enrich" empty.'}

DOCUMENTS:
${docs}`}
/* ---------- run ---------- */
async function run(){if(busy)return;const sample=await smp();if(!sample){toast('Claude cannot read documents from the platform — the documents are loaded, but the reading itself needs a server. Use Quick import for an Excel schedule, or run the analysis in the standalone estimator.');return}
 const docs=T().docs.filter(d=>d.kind!=='Unsupported');if(!docs.length){toast('Add tender documents first');return}
 busy=true;ctl=new AbortController();const log=m=>{prog=m;const el=$('#tndProg');if(el)el.textContent=m};renderRfq();
 try{const imgs=[],ex=[];for(const d of docs){log('Reading '+d.name+'…');const f=await blobOf(d);if(!f){ex.push({name:d.name,kind:d.kind,text:'(file not available — add it again)'});continue}try{ex.push(await extract(d,f,imgs,log))}catch(e){ex.push({name:d.name,kind:d.kind,text:'(could not read: '+(e.message||e)+')'})}}
  const sched=(ex.find(e=>e.sched)||{}).sched||null;
  const lim=await sample.limits().catch(()=>null),max=lim&&lim.images?lim.images.maxCount:0;imgs.sort((a,b)=>b.pri-a.pri);const pick=imgs.slice(0,max),blobs=[],lab=[];
  for(const im of pick){log('Preparing drawing '+im.label+'…');try{blobs.push(im.blob||await rasterPage(im.pg));lab.push(im.label)}catch(e){}}
  const skipped=imgs.length-pick.length;log('Claude is analysing '+ex.length+' document'+(ex.length>1?'s':'')+(blobs.length?' and '+blobs.length+' drawing image'+(blobs.length>1?'s':''):'')+'… this can take 1–3 minutes');
  const res=await sample.json(prompt(ex,sched,blobs.length,lab),{modelTier:'complex',signal:ctl.signal,images:blobs.length?blobs:undefined,onText:({text})=>log('Claude is writing the schedule… '+Math.round(text.length/100)/10+' k characters')});
  apply(res||{},sched,{skipped,imgs:blobs.length});}
 catch(e){const m={not_granted:'Claude was not allowed for this page.',rate_limited:'Claude usage limit reached — try again later.',invalid_json:'Claude’s answer could not be read — press Analyse again.',prompt_too_large:'The documents are too large — remove some and try again.',cancelled:'Analysis stopped.',images_unavailable:'Drawings could not be sent as images in this view.'}[e&&e.code]||('Analysis failed: '+((e&&(e.message||e.code))||e));toast(m)}
 finally{busy=false;ctl=null;prog='';renderRfq()}}
function normLine(l,i){const no=String(l.no||i+1).trim(),o={id:(no.replace(/[^\w]/g,'')||'L')+'_'+i,no,grp:clean(l.grp||'General'),desc:clean(l.desc||''),ref:'',descRaw:clean(l.desc||''),spec:clean(l.spec||''),qtyText:clean(l.qtyText||((l.qty||1)+' '+(l.unit||'ea'))),unit:clean(l.unit||'ea'),qty:num(l.qty)||1,ai:{conf:l.confidence||'',assume:clean(l.assume||''),src:clean(l.src||'')}};
 setKind(o,l);return o}
function setKind(o,l){const k=['fab','sup','spool','civ','wear','asq'].includes(l.kind)?l.kind:o.kind||'sup';o.kind=k;
 if(k==='wear'){o.bu='wear';wearDefaults(o,l);return}
 if(k==='fab'){o.bu='fab';o.cat=rrow('fabcat',l.cat)?l.cat:(o.cat||guessCat(o.desc+' '+o.spec,o.spec));o.coat=l.coat&&(l.coat==='none'||rrow('cp',l.coat))?l.coat:(o.coat||(/galvanis|HDG/i.test(o.spec)?coatFind(/galvanis/i):'none'));if(num(l.kgu))o.kgu=r2(num(l.kgu));o.kgu=num(o.kgu);o.chk=o.kgu?'':'Enter kg per unit'}
 else if(k==='spool'){o.bu='pipe';o.sp=o.sp||PIPE.match(o)}
 else if(k==='civ'){o.bu='civ';o.ck=l.ck&&rrow('civ',l.ck)?l.ck:(o.ck&&rrow('civ',o.ck)?o.ck:civMatch(o))}
 else o.bu=/pipe/i.test(o.grp)?'pipe':['ppe','stock','consum','plates','sup','con','civ','cp','wear'].includes(l.bu)?l.bu:'sup'}
async function apply(res,sched,meta){let lines;const info=Object.assign({},sched?sched.info:{},Object.fromEntries(Object.entries(res.info||{}).filter(([k,v])=>v&&!(sched&&sched.info[k]))));let enr=0;
 if(sched){lines=sched.lines;(res.enrich||[]).forEach(e=>{const l=lines.find(x=>x.id===e.id);if(!l)return;const before=l.kind+l.cat+l.kgu+l.coat;if(!(l.kind==='fab'&&num(l.kgu)&&!num(e.kgu)))setKind(l,Object.assign({kind:l.kind},e,{kgu:l.kind==='fab'&&num(l.kgu)?l.kgu:e.kgu}));l.ai={conf:e.confidence||'med',assume:clean(e.assume||''),src:clean(e.src||'')};if(before!==l.kind+l.cat+l.kgu+l.coat)enr++})}
 else lines=(res.lines||[]).filter(l=>l&&(l.desc||l.spec)).map(normLine);
 if(!lines.length){toast('Claude found no priceable lines — check the documents or add the price schedule');return}
 const seen={};lines.forEach(l=>{if(seen[l.id])l.id+='_'+(seen[l.id]++);else seen[l.id]=1});
 let added=0;lines.filter(l=>l.kind==='sup').forEach(l=>{if(ensureSup(l))added++});if(added)await saveSection('sup');
 const ai={at:new Date().toISOString(),summary:clean(res.summary||''),missing:(res.missing||[]).map(String),clarifications:(res.clarifications||[]).map(String),risks:(res.risks||[]).map(String),exclusions:(res.exclusions||[]).map(String),documents:Array.isArray(res.documents)?res.documents:[],fromSched:!!sched,enriched:enr,skipped:meta.skipped,imgs:meta.imgs};
 const go=()=>{const keep=S.rfq||{};S.rfq={name:T().docs.map(d=>d.name).join(', ').slice(0,120),info,lines,del:keep.del||false,transport:keep.transport||0};T().ai=ai;
  if(!S.setup.client&&info.client)S.setup.client=info.client;if(!S.setup.project&&info.project)S.setup.project=info.project;if(!S.setup.clientRef&&info.ref)S.setup.clientRef=info.ref;
  syncRfq();save();renderAll();toast(lines.length+' lines built into the Tender / RFQ sheet'+(enr?' · '+enr+' improved from drawings':'')+(added?' · '+added+' supply items added':''))};
 if(S.rfq&&S.rfq.lines.length)confirmBox('Replace the current RFQ sheet ('+S.rfq.lines.length+' lines) with the '+lines.length+' lines from the analysis? Rates already in the Rate Library are kept.',go);else go()}
/* ---------- UI ---------- */
const li=a=>a&&a.length?`<ul class="tlist">${a.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'<p class="note">None noted.</p>';
function card(){const t=T(),D=t.docs,ai=t.ai;
 const rowsH=D.map((d,i)=>`<tr><td>${esc(d.name)}</td><td><span class="badge ${d.kind==='Unsupported'?'b-bad':'b-new'}">${esc(d.kind)}</span></td><td class="n">${fmtB(d.size)}</td><td>${d.kind==='Unsupported'?'<span class="note">Save DWG as PDF or DXF, DOC as DOCX</span>':d.id?`<a href="/_blob/${esc(d.id)}" target="_blank" rel="noopener">Open</a>`:Q.find(q=>q.d===d)?'<span class="note">this session</span>':'<span class="note">add again to analyse</span>'}</td><td><button class="x" data-tdel="${i}" aria-label="Remove ${esc(d.name)}">✕</button></td></tr>`).join('');
 return `<div class="card" id="tndCard"><div class="ch"><div class="ct">Tender documents &amp; Claude analysis</div><div class="row"><label class="btn btn-g btn-sm file">+ Add documents<input type="file" id="tndFiles" multiple accept=".pdf,.xlsx,.xlsm,.xls,.csv,.docx,.dxf,.dwg,.doc,.txt,image/*"></label>${busy?`<button class="btn btn-g btn-sm" id="tndStop">Stop</button>`:`<button class="btn btn-p btn-sm" id="tndRun" ${D.length?'':'disabled'}>${ai?'Analyse again':'Analyse & build RFQ sheet'}</button>`}</div></div>
 <div class="cb"><div class="tdrop" id="tndDrop">Drop the tender pack here: price schedule (Excel), scope of work and specifications (PDF / Word), drawings (PDF, DXF or photos). Claude reads every document, looks at the drawings and builds the lines below.</div>
 ${busy?`<div class="tprog"><span class="spin"></span><span id="tndProg">${esc(prog||'Starting…')}</span></div>`:''}
 ${D.length?`<div class="tw" style="max-height:none;margin-top:10px"><table><thead><tr><th>Document</th><th>Type</th><th class="n">Size</th><th></th><th></th></tr></thead><tbody>${rowsH}</tbody></table></div>`:''}
 ${ai?`<div class="tai"><div class="note" style="margin-bottom:6px">Analysed ${esc(new Date(ai.at).toLocaleString('en-ZA'))}${ai.fromSched?' · client schedule kept as issued'+(ai.enriched?', '+ai.enriched+' lines improved from drawings':''):' · schedule built from scope and drawings'}${ai.imgs?' · '+ai.imgs+' drawing pages viewed':''}${ai.skipped?' · '+ai.skipped+' further drawing pages read as text only':''}</div>
  ${ai.summary?`<p style="margin:0 0 10px">${esc(ai.summary)}</p>`:''}
  <div class="grid g2"><div><div class="pph5">Not covered by the schedule</div>${li(ai.missing)}</div><div><div class="pph5">Clarifications for the client</div>${li(ai.clarifications)}</div><div><div class="pph5">Risks</div>${li(ai.risks)}</div><div><div class="pph5">Suggested exclusions / qualifications</div>${li(ai.exclusions)}</div></div>
  <div class="row" style="margin-top:8px"><button class="btn btn-g btn-sm" id="tndNotes">Add to quote exclusions &amp; qualifications</button></div></div>`:''}
 <p class="note" style="margin-top:8px">Lines Claude derived or assumed are marked <span class="badge b-ph">check</span> with its working under the description — verify kg and quantities before pricing. The analysis uses your own Claude usage.</p></div></div>`}
document.head.insertAdjacentHTML('beforeend',`<style>#estRoot .tdrop{border:1.5px dashed var(--border2);padding:16px;text-align:center;color:var(--muted2);font-size:13px}#estRoot .tdrop.on{border-color:var(--accent);background:rgba(41,171,226,.06);color:var(--text)}#estRoot .tprog{display:flex;gap:10px;align-items:center;margin-top:10px;color:var(--accent);font-size:13px}#estRoot .spin{width:14px;height:14px;border:2px solid var(--border2);border-top-color:var(--accent);border-radius:50%;animation:sp 1s linear infinite}@keyframes sp{to{transform:rotate(360deg)}}#estRoot .tai{margin-top:12px;border-top:1px solid var(--border);padding-top:12px}#estRoot .tlist{margin:4px 0 10px 18px;padding:0;font-size:13px}#estRoot .tlist li{margin:2px 0}#estRoot .aiw{font-size:11px;color:var(--amber);margin-top:3px}</style>`);
const rq0=document.getElementById('pane-rfq');
rq0.addEventListener('change',e=>{if(e.target.id==='tndFiles'){const fs=[...e.target.files];e.target.value='';add(fs)}});
rq0.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;
 if(t.id==='tndRun')run();else if(t.id==='tndStop'){ctl&&ctl.abort()}
 else if(t.dataset.tdel!=null){const d=T().docs.splice(+t.dataset.tdel,1)[0];const qi=Q.findIndex(q=>q.d===d);if(qi>=0)Q.splice(qi,1);save();renderRfq()}
 else if(t.id==='tndNotes'){const ai=T().ai;if(!ai)return;const add=[...(ai.clarifications||[]).map(x=>'Qualification: '+x),...(ai.exclusions||[]).map(x=>'Exclusion: '+x)];const add2=add.filter(x=>!(S.setup.exclusions||'').includes(x));S.setup.exclusions=((S.setup.exclusions||'')+(S.setup.exclusions?'\n':'')+add2.join('\n')).trim();save();toast(add2.length+' lines added to the quote exclusions (Project Setup)')}});
['dragover','dragenter'].forEach(ev=>rq0.addEventListener(ev,e=>{const z=e.target.closest&&e.target.closest('#tndDrop');if(!z)return;e.preventDefault();z.classList.add('on')}));
rq0.addEventListener('dragleave',e=>{const z=e.target.closest&&e.target.closest('#tndDrop');if(z)z.classList.remove('on')});
rq0.addEventListener('drop',e=>{const z=e.target.closest&&e.target.closest('#tndDrop');if(!z)return;e.preventDefault();z.classList.remove('on');add([...e.dataTransfer.files])});
const aiNote=l=>l.ai&&(l.ai.assume||l.ai.conf==='low'||l.ai.conf==='med')?`<div class="aiw"><span class="badge b-ph">check</span> ${esc([l.ai.assume,l.ai.src&&('from '+l.ai.src)].filter(Boolean).join(' · ')||'derived by Claude')}</div>`:'';
return {card,aiNote,run,add,setKind,rfqCost,wearCost}})();

const rq=$('#pane-rfq');
rq.addEventListener('change',async e=>{const el=e.target;
 if(el.id==='rfqFile'){const f=el.files[0];el.value='';if(!f)return;try{const P=parseRfq(await readWb(f));const go=async()=>{let added=0;P.lines.filter(l=>l.kind==='sup').forEach(l=>{if(ensureSup(l))added++});if(added)await saveSection('sup');
   S.rfq={name:f.name,info:P.info,lines:P.lines,del:false,transport:0};if(!S.setup.client&&P.info.client)S.setup.client=P.info.client;if(!S.setup.project&&P.info.project)S.setup.project=P.info.project;if(!S.setup.clientRef&&P.info.ref)S.setup.clientRef=P.info.ref;
   syncRfq();save();renderAll();toast(P.lines.length+' RFQ lines imported in client order'+(added?' · '+added+' new supply items added to the Rate Library':''))};
   if(S.rfq)confirmBox('Replace the current RFQ ('+S.rfq.lines.length+' lines) with '+f.name+'? Supply-item rates you already entered are kept.',go);else await go()}catch(err){toast('RFQ import failed: '+(err.message||err))}return}
 if(el.id==='rfqDel'){S.rfq.del=el.checked;save();renderRfq();renderSide();return}
 if(el.id==='rfqTr'){S.rfq.transport=num(el.value);save();renderRfq();renderSide();return}
 const id=el.dataset.rl,f=el.dataset.f;if(!id||!S.rfq)return;const l=S.rfq.lines.find(x=>x.id===id);if(!l)return;
 if(f==='kind'){l.kind=el.value;if(l.kind==='asq'){l.bu=l.bu||'sup';}else if(l.kind==='wear'){l.bu='wear';wearDefaults(l,{});}else if(l.kind==='fab'){l.bu='fab';l.cat=l.cat||guessCat(l.desc+' '+l.spec,l.spec);l.coat=l.coat||(/galvanis|HDG/i.test(l.spec)?coatFind(/galvanis/i):'none');l.kgu=num(l.kgu)}else if(l.kind==='spool'){l.bu='pipe';l.sp=l.sp||PIPE.match(l)}else if(l.kind==='civ'){l.bu='civ';l.ck=l.ck||civMatch(l)}else{l.bu=/pipe/i.test(l.grp)?'pipe':'sup';if(ensureSup(l))await saveSection('sup')}}
 else if(f==='ck'){l.ck=el.value;l.cov=null}else if(f==='cov'){const v=num(el.value);l.cov=v>0&&Math.abs(v-rate('civ',l.ck))>0.004?v:null}
 else if(f==='cost'){const r0=rrow('sup',l.rk);if(r0){r0.v=num(el.value);r0.ph=false;await saveSection('sup')}}
 else if(f==='kgu')l.kgu=num(el.value);else if(f==='wsel'){var _p=String(el.value).split(':');l.wtype=_p[0]==='lin'?'lin':'rub';if(l.wtype==='lin')l.liner=_p[1];else l.rub=_p[1];}else if(f==='qrate'){l.qrate=num(el.value);l.qamt=0;}
  else if(f==='qty'){l.qty=num(el.value);if(l.kind==='asq')l.qamt=0;}else if(f==='wthk')l.wthk=num(el.value);else l[f]=el.value;
 save();renderRfq();renderSide();renderTabs()});
rq.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;
 if(t.dataset.rclr){const _l=S.rfq.lines.find(x=>x.id===t.dataset.rclr);if(_l){_l.ovr='';syncRfq();save();renderAll();toast('Back to the library rate')}return}if(t.dataset.rlx){const _i=S.rfq.lines.findIndex(x=>x.id===t.dataset.rlx);if(_i>=0){const _l=S.rfq.lines[_i];confirmBox('Remove line '+_l.no+' — '+_l.desc+'? It comes off the BOQ and the totals with it.',async()=>{S.rfq.lines.splice(_i,1);syncRfq();save();renderAll();toast('Line '+_l.no+' removed')})}return}
 if(t.id==='rfqXls')exportRfqXls();else if(t.id==='rfqPdf')exportRfqPdf();
 else if(t.id==='rfqClear')confirmBox('Remove this RFQ and its lines from the BOQ? Supply-item rates stay in the Rate Library.',async()=>{S.rfq=null;syncRfq();save();renderAll();toast('RFQ removed')})});
function estGroups(){const G=BUS.map(b=>({b,ps:secData(b.id)})).filter(g=>g.ps.length);const pg=PIPE.estGroup();if(pg){const x=G.find(g=>g.b.id==='pipe');if(x)x.ps.push(pg);else G.push({b:BU.pipe,ps:[pg]})}return G}
function exportEstXls(){const G=estGroups();if(!G.length){toast('Push at least one section first');return}const s=S.setup,t=totals(),e=ENT[S.entity];
 const A=[[e.alt||e.name],['ESTIMATE BREAKDOWN',s.quoteNo,'Date',s.date],['Client',s.client,'Project',s.project],[]];
 G.forEach(g=>{A.push([g.b.name.toUpperCase()]);g.ps.forEach((p,i)=>{A.push([`${i+1}. ${p.cat||p.desc}`,[p.desc!==p.cat?p.desc:'',p.qty,p.coat,p.scope].filter(Boolean).join(' · ')]);
  (p.rows||[]).forEach(([l,v])=>A.push(['',l,'','','',+v]));A.push(['','BOQ line','Qty','Unit','Unit cost','Cost','Sell']);
  p.ls.forEach(l=>{const c=lc(l);A.push(['',l.desc,num(l.qty),l.unit,+num(l.cost).toFixed(2),+c.cost.toFixed(2),+c.sell.toFixed(2)])});A.push(['','Section total','','','',+p.cost.toFixed(2),+p.sell.toFixed(2)],[])})});
 A.push(['PRICING LADDER'],['','Direct cost','','','',+t.cost.toFixed(2)],['','Opex','','','',+t.opex.toFixed(2)],['','Margin','','','',+t.marg.toFixed(2)],['','Risk '+num(s.risk)+'%','','','',+t.risk.toFixed(2)],['','Escalation '+num(s.esc)+'%','','','',+t.esc.toFixed(2)],['','Sell excl VAT','','','',+t.excl.toFixed(2)],['','VAT '+num(s.vat)+'%','','','',+t.vat.toFixed(2)],['','Total incl VAT','','','',+t.incl.toFixed(2)],['','GP %','','','',+t.gp.toFixed(1)]);
 downloadXlsx('Estimate '+s.quoteNo+'.xlsx',[['Estimate',A]])}
function loadJs(src){return new Promise((ok,no)=>{if(document.querySelector('script[src="'+src+'"]'))return ok();const x=document.createElement('script');x.src=src;x.onload=ok;x.onerror=()=>no(new Error('could not load '+src));document.head.appendChild(x)})}
async function exportEstPdf(){const G=estGroups();if(!G.length){toast('Push at least one section first');return}
 try{await loadJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');await loadJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js')}catch(e){toast('PDF tool did not load: '+e.message);return}
 const {jsPDF}=window.jspdf,doc=new jsPDF({unit:'mm',format:'a4'}),s=S.setup,t=totals(),e=ENT[S.entity];
 const pal={MMSS:[[31,77,120],[41,171,226]],BOK:[[0,0,0],[162,205,58]],TSC:[[12,14,17],[226,138,41]]}[S.entity]||[[31,77,120],[41,171,226]];const C0=pal[0],C1=pal[1];
 const money=v=>{const x=num(v),t=Math.abs(x).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g,' ');return (x<0?'-R ':'R ')+t};
 try{const img=await imgData(e.logo);const pr=doc.getImageProperties(img);doc.addImage(img,'PNG',14,10,pr.width/pr.height*20,20)}catch(err){}
 doc.setTextColor(...C0);doc.setFont('helvetica','bold');doc.setFontSize(16);doc.text('ESTIMATE BREAKDOWN',196,16,{align:'right'});
 doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(80);doc.text([(s.quoteNo||'')+' · '+(s.date||''),'Client: '+(s.client||'—'),'Project: '+(s.project||'—')],196,22,{align:'right'});
 doc.setDrawColor(...C1);doc.setLineWidth(.8);doc.line(14,36,196,36);let y=42;
 const base={theme:'grid',styles:{fontSize:8,cellPadding:1.6,textColor:[51,51,51],lineColor:[220,224,228],lineWidth:.1},headStyles:{fillColor:C0,textColor:255,fontStyle:'bold'},margin:{left:14,right:14}};
 G.forEach(g=>{doc.setFont('helvetica','bold');doc.setFontSize(12);doc.setTextColor(...C0);if(y>260){doc.addPage();y=18}doc.text(g.b.name.toUpperCase(),14,y);y+=3;
  g.ps.forEach((p,i)=>{const body=[];(p.rows||[]).forEach(([l,v])=>body.push([{content:l,colSpan:4},'',money(v)]));
   body.push([{content:'BOQ lines',colSpan:6,styles:{fillColor:[241,244,247],fontStyle:'bold',textColor:C0}}]);
   p.ls.forEach(l=>{const c=lc(l);body.push([l.desc,String(num(l.qty)),l.unit,money(l.cost),money(c.cost),money(c.sell)])});
   body.push([{content:'Section total',colSpan:4,styles:{fontStyle:'bold'}},{content:money(p.cost),styles:{fontStyle:'bold'}},{content:money(p.sell),styles:{fontStyle:'bold'}}]);
   doc.autoTable({...base,startY:y+2,head:[[{content:`${i+1}. ${p.cat||p.desc}   ${[p.desc!==p.cat?p.desc:'',p.qty,p.coat,p.scope].filter(Boolean).join(' · ')}`,colSpan:6}],['Item','Qty','Unit','Unit cost','Cost','Sell']],body,columnStyles:{1:{halign:'right'},3:{halign:'right'},4:{halign:'right'},5:{halign:'right'}}});y=doc.lastAutoTable.finalY+5})});
 const L=[['Direct cost',t.cost],['Opex',t.opex],['Margin',t.marg],['Risk '+num(s.risk)+'%',t.risk],['Escalation '+num(s.esc)+'%',t.esc],['Sell excl VAT',t.excl],['VAT '+num(s.vat)+'%',t.vat],['Total incl VAT',t.incl]].map(([l,v])=>[l,money(v)]);L.push(['GP',t.gp.toFixed(1)+'%']);
 if(y>220){doc.addPage();y=18}doc.autoTable({...base,startY:y,margin:{left:116,right:14},head:[['Pricing ladder','']],body:L,columnStyles:{1:{halign:'right'}},didParseCell:d=>{if(d.section==='body'&&['Sell excl VAT','Total incl VAT'].includes(d.row.raw[0]))d.cell.styles.fontStyle='bold'}});
 const n=doc.getNumberOfPages();for(let k=1;k<=n;k++){doc.setPage(k);doc.setFontSize(7);doc.setTextColor(140);doc.text((e.legal||'')+'   ·   Page '+k+' of '+n,105,290,{align:'center'})}
 await saveFile('Estimate '+s.quoteNo+'.pdf',doc.output('blob'))}
function renderCalc(){const b=BU[S.bu];$('#buTitle').textContent=b.name;$('#buBlurb').textContent=b.blurb;$('#calc').innerHTML=CALC[S.bu].form(C())+manualCard();refreshOut();renderCaptured()}
/* v88: the manual item block, on every section */
function manualCard(){
 const u=['each','kg','m','m²','hrs','days','lot','sum'];
 return card('Manual item — '+BU[S.bu].name,
  `<div class="grid g4">
    <div class="f span2"><label for="mnD">Description</label>
      <input id="mnD" type="text" placeholder="what it is"></div>
    <div class="f"><label for="mnQ">Quantity</label>
      <input id="mnQ" type="number" step="0.001" value="1"></div>
    <div class="f"><label for="mnU">Unit</label><select id="mnU">`
   +u.map(x=>`<option>${x}</option>`).join('')+`</select></div>
    <div class="f"><label for="mnC">Cost each</label>
      <input id="mnC" type="number" step="0.01" placeholder="0,00"></div>
    <div class="f span3" style="align-self:end">
      <button class="btn p" id="mnAdd" type="button">Add to BOQ</button>
      <span id="mnOut" class="mut" style="margin-left:10px;font-size:12px"></span>
    </div>
  </div>
  <p class="mut" style="margin-top:8px;font-size:11.5px;line-height:1.6">Cost each is what it costs us. ${BU[S.bu].name}’s opex and margin are added on top, the same as every calculated line, so a manual item is priced the same way as the rest of the quote.</p>`);
}
const SCOPE_N={full:'Supply + deliver + install',inst:'Supply + install',del:'Supply + deliver',sup:'Supply only'};
function pushSum(bu,c,r){if(bu==='fab'){const f=rrow('fabcat',c.cat)||{};return {desc:c.desc||f.l||'Item',cat:f.l||'',qty:num(c.kg).toFixed(1).replace(/\.0$/,'').replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' kg',coat:c.paint==='none'?'No paint':((rrow('cp',c.paint)||{}).l||c.paint),scope:SCOPE_N[c.mode]||''}}
 return {desc:c.desc||BU[bu].name,cat:'',qty:r.lines.length+' line'+(r.lines.length>1?'s':''),coat:'',scope:''}}
const OPEN=new Set();
function secData(bu){return PU().filter(p=>p.bu===bu).map(p=>{const ls=S.lines.filter(l=>l.g===p.id);return {...p,ls,n:ls.length,cost:ls.reduce((s,l)=>s+num(l.qty)*num(l.cost),0),sell:ls.reduce((s,l)=>s+lc(l).sell,0)}}).filter(p=>p.n)}
function secAll(p){return (p.all&&p.all.length)?p.all:(p.rows||[])}
function secOk(p){
  if(p.dok!==undefined&&p.dok!==null)return !!p.dok;
  const ls=S.lines.filter(l=>l.g===p.id);
  if(ls.length!==1)return false;
  const q=num(ls[0].qty)||1;
  const was=(p.rows||[]).reduce((a,x)=>a+num(x[1]),0);
  return was>0&&Math.abs(q*num(ls[0].cost)-was)<0.02;
}
function secDrop(p,lbl){
  p.all=secAll(p).slice();p.off=(p.off||[]).slice();
  const at=p.off.indexOf(lbl);
  if(at>=0)p.off.splice(at,1);else p.off.push(lbl);
  const kept=p.all.filter(x=>p.off.indexOf(x[0])<0);
  p.rows=kept;
  const ls=S.lines.filter(l=>l.g===p.id);
  if(ls.length===1){
    const q=num(ls[0].qty)||1;
    ls[0].cost=+(kept.reduce((a,x)=>a+num(x[1]),0)/q).toFixed(2);
  }
  p.dok=true;
}
function renderCaptured(){const box=$('#captured');if(!box)return;const ps=secData(S.bu);
 if(!ps.length){box.innerHTML='';return}
 const tc=ps.reduce((s,p)=>s+p.cost,0),ts=ps.reduce((s,p)=>s+p.sell,0);
 box.innerHTML=`<div class="card"><div class="ch"><div class="ct">${esc(BU[S.bu].name)} sections</div><div class="cn">${ps.length} section${ps.length>1?'s':''} · Direct ${R(tc)} · Sell ${R(ts)}</div></div><div class="cb">${ps.map((p,i)=>{const o=OPEN.has(p.id);
  return `<div class="sec"><button class="sech" data-ptog="${p.id}" aria-expanded="${o}"><span class="chev" aria-hidden="true">▶</span><span class="sn">${i+1}</span><span class="st">${esc(p.cat||p.desc)}${p.cat&&p.desc!==p.cat?` <span class="sm">· ${esc(p.desc)}</span>`:''}</span><span class="sm">${esc([p.qty,p.coat,p.scope].filter(Boolean).join(' · '))}</span><span class="sv">${R(p.sell)}</span></button>
  ${o?`<div class="secb">${(p.rows||[]).length?`<h5>Cost breakdown (at push)</h5><table>${(()=>{const ok=secOk(p),of=p.off||[];return secAll(p).map(([l,v])=>{const x=of.indexOf(l)>=0;return `<tr${x?' style="opacity:.45"':''}><td>${ok?`<label style="display:flex;gap:7px;align-items:center;cursor:pointer"><input type="checkbox" data-sdrop="${esc(l)}" data-sid="${p.id}"${x?'':' checked'} style="width:15px;height:15px;accent-color:var(--accent)"><span${x?' style="text-decoration:line-through"':''}>${esc(l)}</span></label>`:esc(l)}</td><td class="n"${x?' style="text-decoration:line-through"':''}>${R(v)}</td></tr>`}).join('')+(ok?'':`<tr><td colspan="2" class="note" style="color:#C05621">This section pushed more than one BOQ line, so a row cannot be taken off it on its own.</td></tr>`)})()}</table>`:''}
  <h5>BOQ lines</h5><div class="tw"><table><thead><tr><th>Description</th><th class="n">Qty</th><th>Unit</th><th class="n">Unit cost</th><th class="n">Cost</th><th class="n">Sell</th></tr></thead><tbody>${p.ls.map(l=>{const c=lc(l);return `<tr><td>${esc(l.desc)}</td><td class="n">${num(l.qty)}</td><td>${esc(l.unit)}</td><td class="n">${R(l.cost)}</td><td class="n">${R(c.cost)}</td><td class="n">${R(c.sell)}</td></tr>`}).join('')}<tr class="tot"><td colspan="4"><b>Section total</b></td><td class="n"><b>${R(p.cost)}</b></td><td class="n"><b>${R(p.sell)}</b></td></tr></tbody></table></div>
  <div class="row" style="margin-top:10px"><button class="btn btn-g btn-sm" data-pclr="${p.id}">Clear section &amp; redo</button><span class="note">Removes this section from the BOQ and pricing ladder, and loads its category back into the form.</span></div></div>`:''}</div>`}).join('')}</div></div><div class="addhead">Add next section</div>`}
/* A section's result with any ticked-off rows removed. The pushed line is
   rebuilt from what is left, but only where that line is demonstrably the
   sum of the rows: where a section pushes several lines of its own there
   is no safe way to take a row off one of them, so nothing is dropped and
   the breakdown says so. */
function calcRun(bu,c){
  const r=CALC[bu].run(c);
  const drop=(c&&c.drop)||[];
  if(!drop.length)return r;
  const kept=r.rows.filter(x=>drop.indexOf(x[0])<0);
  if(kept.length===r.rows.length)return r;
  const was=r.rows.reduce((a,x)=>a+num(x[1]),0);
  if(r.lines.length===1){
    const q=num(r.lines[0].qty)||1;
    if(Math.abs(q*num(r.lines[0].cost)-was)<0.02){
      const now=kept.reduce((a,x)=>a+num(x[1]),0);
      return {rows:kept,lines:[{...r.lines[0],cost:now/q}],removed:drop.slice()};
    }
  }
  return {rows:r.rows,lines:r.lines,cannotDrop:true};
}
function refreshOut(){const o=$('#calcOut');if(!o)return;const r=calcRun(S.bu,C()),cost=r.lines.reduce((s,l)=>s+num(l.qty)*num(l.cost),0),sell=r.lines.reduce((s,l)=>s+lc({...l,bu:l.bu||S.bu}).sell,0);
 const _d=(C().drop)||[];const _all=CALC[S.bu].run(C()).rows;o.innerHTML=`<table>${_all.map(([l,v])=>{const off=_d.indexOf(l)>=0;return `<tr${off?' style="opacity:.45"':''}><td><label style="display:flex;gap:7px;align-items:center;cursor:pointer"><input type="checkbox" data-drop="${esc(l)}"${off?'':' checked'} style="width:15px;height:15px;accent-color:var(--accent)"><span${off?' style="text-decoration:line-through"':''}>${esc(l)}</span></label></td><td class="n"${off?' style="text-decoration:line-through"':''}>${R(v)}</td></tr>`}).join('')}${r.cannotDrop?`<tr><td colspan="2" class="note" style="color:#C05621">This section pushes more than one BOQ line, so a row cannot be taken off it on its own. Nothing has been removed.</td></tr>`:''}<tr class="tot"><td>Direct cost</td><td class="n">${R(cost)}</td></tr><tr><td>Sell after opex &amp; margin</td><td class="n">${R(sell)}</td></tr></table>`;
 $('#pushNote').textContent=r.lines.length+' BOQ line'+(r.lines.length===1?'':'s')+' will be added'}
/* the tick itself */
document.addEventListener('change',e=>{
  const el=e.target;if(!el.dataset||!el.dataset.drop)return;
  const c=C();c.drop=c.drop||[];
  const lbl=el.dataset.drop,at=c.drop.indexOf(lbl);
  if(el.checked){if(at>=0)c.drop.splice(at,1)}
  else if(at<0)c.drop.push(lbl);
  save();refreshOut();
});
/* the tick on a captured section */
document.addEventListener('change',e=>{
  const el=e.target;if(!el.dataset||!el.dataset.sdrop)return;
  const p=PU().find(x=>x.id===el.dataset.sid);if(!p)return;
  secDrop(p,el.dataset.sdrop);
  save();renderCaptured();renderTabs();renderSide();renderStrip();
});
const est=$('#pane-est');
est.addEventListener('input',e=>{const k=e.target.dataset.c;if(!k)return;const el=e.target;setP(C(),k,el.type==='checkbox'?el.checked:el.type==='number'?num(el.value):el.value);save();if(!el.dataset.re){refreshOut();if(S.bu==='pipe')PIPE.live()}});
est.addEventListener('change',e=>{const el=e.target,k=el.dataset.c;if(!k||!el.dataset.re)return;const c=C();
 if(S.bu==='pump'&&['job','ptype','wet','frame'].includes(k)){if(k==='ptype')c.frame=1;c.parts=null}
 if(S.bu==='mot'&&k==='job')c.items=null;
 if(S.bu==='pipe')PIPE.onChange(k,c);
 if(S.bu==='tmm'&&/^items\.\d+\.cond$/.test(k)){const it=c.items[+k.split('.')[1]];if(it.cond!=='OK'&&!num(it.v))it.v=num((rrow('tmmparts',it.k)||{}).v)}
 save();renderCalc()});
document.addEventListener('click',async e=>{const t=e.target.closest('button');if(!t)return;
 if(t.dataset.buPick){S.bu=t.dataset.buPick;save();renderStrip();renderCalc();window.scrollTo({top:0});return}
 if(!est.contains(t))return;
 if(t.dataset.pill){setP(C(),t.dataset.pill,t.dataset.v);save();renderCalc()}
 else if(t.id==='bClear'){S.calc[S.bu]=CALC[S.bu].init();save();renderCalc();toast('Form cleared')}
 else if(t.dataset.ptog){const id=t.dataset.ptog;OPEN.has(id)?OPEN.delete(id):OPEN.add(id);renderCaptured()}
 else if(t.dataset.pclr){const id=t.dataset.pclr,p=PU().find(x=>x.id===id);confirmBox('Clear this section? Its BOQ lines come out of the pricing ladder and its category is loaded back into the form so you can redo it.',async()=>{S.lines=S.lines.filter(l=>l.g!==id);S.pushes=PU().filter(x=>x.id!==id);OPEN.delete(id);if(p&&p.inputs){S.calc[p.bu]=Object.assign(CALC[p.bu].init(),p.inputs);if(p.bu==='fab'){S.calc.fab.kg=0;delete S.calc.fab.t}}save();renderTabs();renderSide();renderStrip();renderCalc();toast('Section cleared — recapture it below');const f=$('#calc');if(f)f.scrollIntoView({behavior:'smooth'})})}
 else if(t.id==='bEstXls')exportEstXls();
 else if(t.id==='bEstPdf')exportEstPdf();
 else if(t.id==='bPush'){const r=calcRun(S.bu,C());if(!r.lines.length){toast('Nothing to push yet');return}
  if(S.bu==='fab'&&!(num(C().kg)>0)){toast('Enter the mass (kg) first');return}
  const gid=uid();r.lines.forEach(l=>S.lines.push({id:uid(),g:gid,bu:l.bu||S.bu,desc:l.desc,qty:+num(l.qty).toFixed(3),unit:l.unit,cost:+num(l.cost).toFixed(2)}));
  PU().push({id:gid,bu:S.bu,at:new Date().toISOString(),rows:r.rows.map(([l,v])=>[l,+num(v).toFixed(2)]),all:CALC[S.bu].run(C()).rows.map(([l,v])=>[l,+num(v).toFixed(2)]),off:((C().drop)||[]).slice(),dok:(r.lines.length===1&&Math.abs(num(r.lines[0].qty)*num(r.lines[0].cost)-r.rows.reduce((a,x)=>a+num(x[1]),0))<0.02),inputs:JSON.parse(JSON.stringify(C())),...pushSum(S.bu,C(),r)});
  if(S.bu==='fab'){Object.assign(C(),{desc:'',kg:0});renderCalc()}else renderCaptured();renderStrip();
  if(S.bu==='tmm'&&C().fleet){const h={fleet:C().fleet,vin:C().vin,date:localDate(),q:S.setup.quoteNo,hours:C().hours,v:r.lines.reduce((s,l)=>s+l.qty*l.cost,0)},id=slug(h.fleet+'-'+h.q);TMMH=TMMH.filter(x=>x.id!==id);TMMH.push({id,...h});try{await store.set('tmmhist',id,h)}catch(err){}}
  save();renderTabs();renderSide();if(S.bu==='tmm')renderCalc();toast(r.lines.length+' line'+(r.lines.length>1?'s':'')+' added to the BOQ')}
 else if(t.id==='bS28'){C().s28.push({sup:'',d:'',v:0});save();renderCalc()}
 else if(t.dataset.s28del){C().s28.splice(+t.dataset.s28del,1);save();renderCalc()}
 else if(t.dataset.doc)openDoc(t.dataset.doc)});

/* ================= MODAL / DOCUMENTS ================= */
function modal(body,bar){$('#mBody').innerHTML=body;$('#mBar').innerHTML=(bar||'')+'<button class="btn btn-p btn-sm" data-mclose="1">Close</button>';$('#modal').classList.add('on')}
const closeModal=()=>$('#modal').classList.remove('on');
$('#modal').addEventListener('click',e=>{if(e.target.id==='modal'||e.target.closest('[data-mclose]'))closeModal()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal()});
function confirmBox(msg,fn){modal(`<div class="mpanel"><p style="font-size:14px;margin-bottom:14px">${esc(msg)}</p><div class="row"><button class="btn btn-p" id="cfOk">Yes, go ahead</button><button class="btn btn-g" data-mclose="1">Cancel</button></div></div>`);$('#cfOk').onclick=async()=>{closeModal();try{await fn()}catch(e){toast('Error: '+(e.message||e))}}}
function paperHead(title,sub){const e=ENT[S.entity];return `<div class="qh"><img src="${e.logo}" alt="${esc(e.alt)}"><div class="qt"><h3>${esc(title)}</h3><div>${esc(S.setup.quoteNo)} · ${esc(S.setup.date)}</div><div>${esc(sub)}</div></div></div><div class="qm"><div><h4>Client</h4><p>${esc(S.setup.client||'—')}<br>${esc(S.setup.site||'')}</p></div><div><h4>Project</h4><p>${esc(S.setup.project||'—')}</p></div></div>`}
function openDoc(k){if(PSQ.doc(k,C()))return;const c=C(),e=ENT[S.entity];let title,sub,head,rs,sign='';
 if(k[0]==='p'){const fr=(CALC.pump.frames[c.ptype].find(x=>x[0]==c.frame)||[])[1];sub=c.ptype+' '+fr+(c.serial?' · S/N '+c.serial:'');const ps=(c.parts||[]).map(p=>({...p,l:(rrow('pumpparts',p.k)||{l:p.k}).l}));
  if(k==='pstrip'){title='STRIP & QUOTE REPORT';head=['Part','Part no.','Condition','Qty'];rs=ps.map(p=>[p.l,p.k,p.cond,p.qty])}
  if(k==='pproc'){title='PROCUREMENT LIST';head=['Part','Part no.','Qty','Supplier','Price'];rs=ps.filter(p=>p.cond==='Replace'||p.cond==='Supply').map(p=>[p.l,p.k,p.qty,'',''])}
  if(k==='pfin'){title='FINAL INSPECTION LIST';head=['Check','Result','Initials'];rs=['Wet end parts fitted per strip report','Impeller clearance set','Shaft turns freely by hand','Gland / seal leak-free','Bearing temperature on test run','Paint & nameplate','Flanges blanked for transport'].map(x=>[x,'',''])}}
 else if(k[0]==='m'){sub=num(c.kw)+' kW '+c.poles+'-pole '+c.volt+(c.serial?' · S/N '+c.serial:'');
  if(k==='mstrip'){title='MOTOR STRIP REPORT';head=['Work item','Required'];rs=(c.items||[]).map(i=>[(rrow('motitems',i.k)||{l:i.k}).l,i.on?'Yes':'No'])}
  else{title='TEST & INSPECTION SHEET';head=['Test','Reading','Pass'];rs=['Insulation resistance (MΩ)','Winding resistance U-V / V-W / W-U','Surge comparison','No-load current (A)','Vibration DE / NDE (mm/s)','Bearing temperature (°C)'].map(x=>[x,'',''])}}
 else{sub=c.type+(c.make?' '+c.make:'')+' · fleet '+(c.fleet||'—')+(c.vin?' · VIN '+c.vin:'');const bad=(c.items||[]).filter(i=>i.cond!=='OK').map(i=>({...i,...(rrow('tmmparts',i.k)||{l:i.k,g:''}),cond:i.cond}));
  if(k==='trfq'){title='PROCUREMENT / RFQ';head=['Section','Item','Condition','Supplier price'];rs=[...bad.map(i=>[i.g,i.l,i.cond,'']),...c.s28.filter(o=>o.d).map(o=>['28 Outsourced',o.d,o.sup||'Supplier to quote',''])]}
  if(k==='tjob'){title='WORKSHOP JOB CARD';head=['Section','Task','Hours','Done'];rs=bad.map(i=>[i.g,(i.cond==='Replace'?'Replace ':'Repair ')+i.l,'',''])}
  if(k==='tfin'){title='FINAL INSPECTION LIST';head=['Section','Item checked','OK','Comment'];rs=[...new Set(rows('tmmparts').map(r=>r.g))].map(s=>[s,'All items in section','',''])}
  sign='<div class="sign"><div>Client name &amp; signature</div><div>Date</div></div>'}
 if(!rs.length)rs=[['Nothing to list yet','','','']];
 const html=`<div class="paper ${e.paper}">${paperHead(title,sub)}<table><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rs.map(r=>`<tr>${r.slice(0,head.length).map(x=>`<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>${sign||'<div class="sign"><div>Inspected by</div><div>Approved by</div></div>'}<div class="foot">${esc(e.legal)} · ISO 9001:2015 controlled document</div></div>`;
 modal(html,`<button class="btn btn-g btn-sm" id="docXls">Download Excel</button>`);$('#docXls').onclick=()=>downloadXlsx(title.replace(/[^A-Za-z ]/g,'').trim()+' '+S.setup.quoteNo+'.xlsx',[[title.slice(0,31),[[ENT[S.entity].alt],[title,S.setup.quoteNo,sub],[],head,...rs]]])}

/* ================= RATE LIBRARY ================= */
let rateSec='fab';
function renderRates(){const s=SEC[rateSec];$('#rateSec').innerHTML=SECS.map(x=>`<button class="pill" data-rsec="${x.id}" aria-pressed="${rateSec===x.id}">${x.n} <span class="note">${rows(x.id).length}</span></button>`).join('');
 $('#rateTitle').textContent=s.n+' — '+BU[s.bu].name;$('#rateNote').textContent=s.gh||'Edits save to the shared rate list straight away.';
 $('#rateHead').innerHTML=`<tr><th>Code</th><th style="min-width:220px">Description</th><th>Unit</th><th>Group</th><th class="n">${s.vl||'Rate'}</th>${(s.ex||[]).map(x=>`<th class="n">${x[1]}</th>`).join('')}<th>Status</th><th></th></tr>`;
 $('#rateRows').innerHTML=rows(rateSec).map((r,i)=>`<tr><td><input data-ri="${i}" data-rf="k" value="${esc(r.k)}" style="width:110px" aria-label="Code"></td><td><input data-ri="${i}" data-rf="l" value="${esc(r.l)}" aria-label="Description"></td><td><input data-ri="${i}" data-rf="u" value="${esc(r.u)}" style="width:70px" aria-label="Unit"></td><td><input data-ri="${i}" data-rf="g" value="${esc(r.g)}" style="width:110px" aria-label="Group"></td><td class="n"><input type="number" step="0.01" data-ri="${i}" data-rf="v" value="${r.v}" style="width:110px;text-align:right" aria-label="Rate"></td>${(s.ex||[]).map(x=>`<td class="n"><input type="number" step="0.01" data-ri="${i}" data-rf="${x[0]}" value="${r[x[0]]??0}" style="width:90px;text-align:right" aria-label="${x[1]}"></td>`).join('')}<td><button class="badge ${r.ph?'b-ph':'b-ok'}" data-rph="${i}" style="border:0;cursor:pointer" title="Click to toggle">${r.ph?'confirm':'ok'}</button></td><td><button class="x" data-rdel="${i}" aria-label="Delete rate">✕</button></td></tr>`).join('')||'<tr><td colspan="9" class="empty">No rates in this section.</td></tr>'}
let rtTimer;const rtSave=()=>{clearTimeout(rtTimer);rtTimer=setTimeout(()=>saveSection(rateSec),700)};
$('#pane-rates').addEventListener('input',e=>{const i=e.target.dataset.ri;if(i==null)return;const f=e.target.dataset.rf,r=rows(rateSec)[+i];r[f]=e.target.type==='number'?num(e.target.value):e.target.value;rtSave();renderSide()});
$('#pane-rates').addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;
 if(t.dataset.rsec){rateSec=t.dataset.rsec;renderRates()}
 if(t.dataset.rph){const r=rows(rateSec)[+t.dataset.rph];r.ph=!r.ph;saveSection(rateSec);renderRates()}
 if(t.dataset.rdel){const r=rows(rateSec)[+t.dataset.rdel];confirmBox('Delete rate "'+r.l+'"?',async()=>{RATESET[rateSec].splice(+t.dataset.rdel,1);await saveSection(rateSec);renderRates()})}
 if(t.id==='rtAdd'){RATESET[rateSec].push({k:'NEW-'+uid().toUpperCase(),l:'New rate',u:'ea',v:0,ph:true,g:''});saveSection(rateSec);renderRates();const w=$('#rateRows').closest('.tw');w.scrollTop=w.scrollHeight}
 if(t.id==='rtExport')downloadXlsx('MMSS Group Estimator rates '+localDate()+'.xlsx',SECS.map(s=>[s.n,[['Code','Description','Unit','Group',s.vl||'Rate',...(s.ex||[]).map(x=>x[1]),'Confirmed'],...rows(s.id).map(r=>[r.k,r.l,r.u,r.g,num(r.v),...(s.ex||[]).map(x=>num(r[x[0]])),r.ph?'N':'Y'])]]))});
/* ---- import ---- */
const H={k:['code','itemcode','ratecode','partno','partnumber','part#','sku','stockcode'],l:['description','item','desc','name','part','component','workitem','itemdescription'],u:['unit','uom','units'],g:['group','category','type','subgroup'],
 v:['rate','price','cost','unitcost','unitrate','unitprice','amount','r','basecost@15kw','basecost','materialr/t','material','defaultprice','rate(r)','price(r)'],conf:['confirmed','status','ok'],sec:['section','sheet','businessunit','bu'],
 loss:['cuttingloss%','loss%','loss','cuttingloss'],proc:['processr/t','process','processrate'],lab:['labour%','labor%','labour'],kw:['perkw(r)','perkw','r/kw']};
const ALLH=Object.values(H).flat();
function secFor(name){const n=normH(name);if(!n)return null;return (SECS.find(s=>normH(s.n)===n||s.id===n)||SECS.find(s=>n.includes(normH(s.n))||normH(s.n).includes(n))||SECS.find(s=>normH(BU[s.bu].name)===n&&!s.grp)||{}).id||null}
$('#rtFile').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
 try{const wb=await readWb(f),groups=[];
  wb.SheetNames.forEach(n=>{const {head,data}=sheetRows(wb.Sheets[n],ALLH),idx={};for(const k in H){const i=head.findIndex(h=>H[k].includes(h));if(i>=0)idx[k]=i}
   if(idx.v==null&&idx.l==null)return;
   const items=data.map(r=>{const o={};for(const k in idx)o[k]=r[idx[k]];return o}).filter(o=>String(o.l??'').trim()||String(o.k??'').trim());
   if(idx.sec!=null){const by={};items.forEach(o=>{const s=secFor(o.sec)||'';(by[s]=by[s]||[]).push(o)});Object.entries(by).forEach(([s,it])=>groups.push({sheet:n+' › '+(it[0].sec||'?'),sec:s||null,items:it}))}
   else groups.push({sheet:n,sec:secFor(n),items})});
  if(!groups.length){toast('No rate columns found. Use the exported template (Code, Description, Unit, Rate).');return}
  IMP={file:f.name,groups:groups.map(g=>({...g,replace:false,use:!!g.sec}))};renderImport()}catch(err){toast('Could not read file: '+(err.message||err))}});
let IMP=null;
function diffGroup(g){const cur=rows(g.sec||'')||[],res={nw:[],ch:[],same:0,removed:0};const seen=new Set();
 g.items.forEach(o=>{const k=String(o.k??'').trim(),l=String(o.l??'').trim();let ex=cur.find(r=>k&&r.k.toLowerCase()===k.toLowerCase())||cur.find(r=>l&&r.l.toLowerCase()===l.toLowerCase());
  const nr={k:k||(ex?ex.k:slug(l).toUpperCase().slice(0,24)),l:l||(ex?ex.l:k),u:String(o.u??'').trim()||(ex?ex.u:'ea'),g:o.g!=null&&String(o.g).trim()!==''?String(o.g).trim():(ex?ex.g:''),v:o.v!=null&&String(o.v).trim()!==''?num(o.v):(ex?ex.v:0),ph:o.conf!=null&&String(o.conf).trim()!==''?!/^(y|yes|ok|true|1|confirmed)$/i.test(String(o.conf).trim()):(ex?ex.ph:false)};
  ['loss','proc','lab','kw'].forEach(x=>{if(o[x]!=null&&String(o[x]).trim()!=='')nr[x]=num(o[x]);else if(ex&&ex[x]!=null)nr[x]=ex[x]});
  if(ex){seen.add(ex.k);const diffs=['l','u','g','v','ph','loss','proc','lab','kw'].filter(f=>nr[f]!==undefined&&String(nr[f])!==String(ex[f]??''));if(diffs.length)res.ch.push({ex,nr,diffs});else res.same++}else res.nw.push(nr)});
 res.removed=cur.filter(r=>!seen.has(r.k)).length;return res}
function renderImport(){const secOpts=s=>`<option value="">— skip this sheet —</option>`+SECS.map(x=>`<option value="${x.id}" ${s===x.id?'selected':''}>${x.n}</option>`).join('');let tot={nw:0,ch:0};
 const body=IMP.groups.map((g,gi)=>{const d=g.sec?diffGroup(g):null;if(d&&g.use){tot.nw+=d.nw.length;tot.ch+=d.ch.length}
  return `<div class="card"><div class="ch"><div class="ct">${esc(g.sheet)}</div><div class="row"><select class="sel" data-isec="${gi}" style="width:220px" aria-label="Section for this sheet">${secOpts(g.sec)}</select></div></div><div class="cb">${!d?'<p class="note">Choose which section this sheet updates, or leave it skipped.</p>':`<div class="row" style="margin-bottom:8px"><span class="badge b-new">${d.nw.length} new</span><span class="badge b-ph">${d.ch.length} changed</span><span class="badge b-ok">${d.same} unchanged</span>${g.replace&&d.removed?`<span class="badge b-bad">${d.removed} removed</span>`:''}<label class="note row"><input type="checkbox" data-irep="${gi}" ${g.replace?'checked':''} style="width:16px;height:16px;accent-color:var(--accent)"> Replace whole section (remove rates not in this sheet)</label></div>
  ${d.nw.length+d.ch.length?`<div class="tw" style="max-height:260px"><table><thead><tr><th></th><th>Code</th><th>Description</th><th>Unit</th><th class="n">Old</th><th class="n">New</th></tr></thead><tbody>${d.ch.map(c=>`<tr><td><span class="badge b-ph">chg</span></td><td>${esc(c.nr.k)}</td><td>${esc(c.nr.l)}</td><td>${esc(c.nr.u)}</td><td class="n">${c.diffs.includes('v')?R(c.ex.v):'—'}</td><td class="n">${c.diffs.includes('v')?R(c.nr.v):esc(c.diffs.join(', '))}</td></tr>`).join('')}${d.nw.map(n=>`<tr><td><span class="badge b-new">new</span></td><td>${esc(n.k)}</td><td>${esc(n.l)}</td><td>${esc(n.u)}</td><td class="n">—</td><td class="n">${R(n.v)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="note">No changes in this sheet.</p>'}`}</div></div>`}).join('');
 modal(`<div class="mpanel"><div class="buhead"><h2>Import rates</h2><p>${esc(IMP.file)} — check the changes, then apply. Nothing changes until you click Apply.</p></div>${body}<div class="row"><button class="btn btn-p" id="impGo">Apply ${tot.nw} new and ${tot.ch} changed rates</button><button class="btn btn-g" data-mclose="1">Cancel</button></div></div>`);
 $('#mBody').querySelectorAll('[data-isec]').forEach(s=>s.onchange=()=>{const g=IMP.groups[+s.dataset.isec];g.sec=s.value||null;g.use=!!s.value;renderImport()});
 $('#mBody').querySelectorAll('[data-irep]').forEach(c=>c.onchange=()=>{IMP.groups[+c.dataset.irep].replace=c.checked;renderImport()});
 $('#impGo').onclick=async()=>{const touched=new Set();IMP.groups.filter(g=>g.use&&g.sec).forEach(g=>{const d=diffGroup(g);let cur=RATESET[g.sec];
   d.ch.forEach(c=>Object.assign(cur.find(r=>r.k===c.ex.k),c.nr));cur.push(...d.nw);
   if(g.replace){const keep=new Set([...d.ch.map(c=>c.nr.k),...d.nw.map(n=>n.k)]);g.items.forEach(o=>{const m=cur.find(r=>r.k.toLowerCase()===String(o.k??'').trim().toLowerCase()||r.l.toLowerCase()===String(o.l??'').trim().toLowerCase());if(m)keep.add(m.k)});RATESET[g.sec]=cur.filter(r=>keep.has(r.k))}
   touched.add(g.sec)});migrateKg();
  for(const s of touched)await saveSection(s);closeModal();IMP=null;renderRates();renderSide();toast('Rates updated in '+touched.size+' section'+(touched.size===1?'':'s'))}}

/* ================= BOQ ================= */
function renderLb(){const s=$('#lbSec').value||'fab';$('#lbItem').innerHTML=rows(s).map(r=>`<option value="${esc(r.k)}">${esc(r.l)} — ${R(r.v)} / ${esc(r.u)}</option>`).join('')}
function renderBoq(){if(!$('#lbSec').options.length){$('#lbSec').innerHTML=SECS.map(s=>`<option value="${s.id}">${s.n}</option>`).join('');}renderLb();let h='';
 const buOpt=v=>BUS.map(b=>`<option value="${b.id}" ${v===b.id?'selected':''}>${b.name}</option>`).join('');
 BUS.forEach(b=>{const ls=S.lines.filter(l=>l.bu===b.id);if(!ls.length)return;h+=`<tr class="grp"><td colspan="9">${b.name}</td></tr>`;
  h+=ls.map(l=>{const c=lc(l);return `<tr><td><select data-l="${l.id}" data-f="bu" aria-label="Business unit" style="width:120px">${buOpt(l.bu)}</select></td><td><input data-l="${l.id}" data-f="desc" value="${esc(l.desc)}" aria-label="Description"></td><td class="n"><input type="number" step="0.01" data-l="${l.id}" data-f="qty" value="${l.qty}" style="width:80px;text-align:right" aria-label="Qty"></td><td><input data-l="${l.id}" data-f="unit" value="${esc(l.unit)}" style="width:56px" aria-label="Unit"></td><td class="n"><input type="number" step="0.01" data-l="${l.id}" data-f="cost" value="${l.cost}" style="width:110px;text-align:right" aria-label="Unit cost"></td><td class="n" id="lc_${l.id}">${R(c.cost)}</td><td class="n"><input type="number" step="0.01" data-l="${l.id}" data-f="sell" id="ls_${l.id}" value="${c.sell.toFixed(2)}" style="width:110px;text-align:right${c.flat?';color:#F6AD55;font-weight:600':''}" aria-label="Selling price" title="Type a flat selling price for this line. Clear the field to put it back on ${esc(BU[l.bu].name)}&apos;s opex and margin."></td><td class="n"><input type="number" step="0.1" data-l="${l.id}" data-f="gp" id="lg_${l.id}" value="${(c.sell?(c.sell-c.cost)/c.sell*100:0).toFixed(1)}" style="width:66px;text-align:right${c.flat?';color:#F6AD55;font-weight:600':''}" aria-label="GP percent" title="Type the GP you want and the selling price follows."></td><td style="white-space:nowrap"><button class="x" data-lclr="${l.id}" id="lr_${l.id}"${c.flat?'':' hidden'} title="Back to ${esc(BU[l.bu].name)}&apos;s margin" aria-label="Clear the flat selling price">↺</button><button class="x" data-ldel="${l.id}" aria-label="Delete line">✕</button></td></tr>`}).join('')});
 $('#boqRows').innerHTML=h||'<tr><td colspan="9" class="empty">No lines yet. Open Estimate, pick a business unit and push a calculation, or add from the rate library above.</td></tr>';
 const t=totals();$('#boqFoot').innerHTML=`<tr><td colspan="5">Total</td><td class="n">${R(t.cost)}</td><td class="n">${R(t.sell)}</td><td class="n">${P(t.sell?(t.sell-t.cost)/t.sell*100:0)}</td><td></td></tr>`}
/* the sell and the GP are two views of one figure, so each writes the
   line's flat sell and refreshes the other. Whichever field has the
   cursor is left alone: rewriting it mid-keystroke moves the caret and
   fights the typing. */
function boqFoot(){const t=totals();const f=$('#boqFoot');if(!f)return;
 f.innerHTML=`<tr><td colspan="5">Total</td><td class="n">${R(t.cost)}</td><td class="n">${R(t.sell)}</td><td class="n">${P(t.sell?(t.sell-t.cost)/t.sell*100:0)}</td><td></td></tr>`}
function boqCells(id,skip){const l=S.lines.find(x=>x.id===id);if(!l)return;
 const c=lc(l),el=$('#lc_'+id),s=$('#ls_'+id),g=$('#lg_'+id);
 if(el)el.textContent=R(c.cost);
 if(s&&skip!=='sell')s.value=c.sell.toFixed(2);
 if(g&&skip!=='gp')g.value=(c.sell?(c.sell-c.cost)/c.sell*100:0).toFixed(1);
 const paint=c.flat?'#F6AD55':'';
 [s,g].forEach(x=>{if(x){x.style.color=paint;x.style.fontWeight=c.flat?'600':''}});
 const r=$('#lr_'+id);if(r)r.hidden=!c.flat;
 boqFoot();renderSide()}
$('#pane-boq').addEventListener('input',e=>{const id=e.target.dataset.l;
 if(!id||e.target.dataset.f==='bu')return;
 const l=S.lines.find(x=>x.id===id);if(!l)return;const f=e.target.dataset.f;
 if(f==='sell'){
   const v=e.target.value;
   if(String(v).trim()===''){delete l.sell}else{l.sell=num(v)}
   save();boqCells(id,'sell');return}
 if(f==='gp'){
   const v=e.target.value;
   if(String(v).trim()===''){delete l.sell;save();boqCells(id,'gp');return}
   const gp=num(v),cost=num(l.qty)*num(l.cost);
   /* 100% GP needs an infinite price and anything past it an impossible
      one, so the figure is held just short rather than written as NaN */
   l.sell=gp>=99.9?cost*1000:cost/(1-gp/100);
   if(!isFinite(l.sell))delete l.sell;
   save();boqCells(id,'gp');return}
 l[f]=f==='qty'||f==='cost'?num(e.target.value):e.target.value;
 save();boqToRfq(l,f);boqCells(id)});
$('#pane-boq').addEventListener('change',e=>{if(e.target.id==='lbSec'){renderLb();return}const id=e.target.dataset.l;if(!id)return;if(e.target.dataset.f==='bu'){S.lines.find(x=>x.id===id).bu=e.target.value;save()}renderBoq();renderSide()});
$('#pane-boq').addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;
 if(t.dataset.lclr){const l=S.lines.find(x=>x.id===t.dataset.lclr);if(l){delete l.sell;save();renderBoq();renderSide();toast('Back on '+BU[l.bu].name+'\u2019s margin')}return}
 if(t.dataset.ldel){S.lines=S.lines.filter(l=>l.id!==t.dataset.ldel);save();renderBoq();renderTabs();renderSide()}
 if(t.id==='bAddLine'){S.lines.push({id:uid(),bu:'fab',desc:'',qty:1,unit:'ea',cost:0});save();renderBoq();renderTabs()}
 if(t.id==='bLbAdd'){const s=$('#lbSec').value,r=rrow(s,$('#lbItem').value);if(!r)return;S.lines.push({id:uid(),bu:SEC[s].bu,desc:r.l,qty:num($('#lbQty').value)||1,unit:r.u,cost:num(r.v)});save();renderBoq();renderTabs();renderSide();toast('Added: '+r.l)}
 if(t.id==='bBoqXls')downloadXlsx('BOQ '+S.setup.quoteNo+'.xlsx',[['BOQ',[['Business unit','Description','Qty','Unit','Unit cost','Cost','Sell','GP %','Priced'],...S.lines.map(l=>{const c=lc(l);return [BU[l.bu].name,l.desc,num(l.qty),l.unit,num(l.cost),+c.cost.toFixed(2),+c.sell.toFixed(2),c.sell?+((c.sell-c.cost)/c.sell*100).toFixed(1):0,c.flat?'Flat rate':'Opex + margin']})]]])});

/* ================= SUMMARY / QUOTE / INVOICING / SAVED ================= */
function renderSum(){const t=totals();$('#sumNote').textContent='Risk '+num(S.setup.risk)+'% and escalation '+num(S.setup.esc)+'% added at total';
 $('#sumRows').innerHTML=BUS.map(b=>{const y=t.by[b.id];return `<tr${y.n?'':' style="opacity:.45"'}><td>${b.name}</td><td class="n">${y.n}</td><td class="n">${R(y.cost)}</td><td class="n">${R(y.opex)}</td><td class="n">${R(y.marg)}</td><td class="n">${R(y.sell)}</td><td class="n">${P(y.sell?(y.sell-y.cost)/y.sell*100:0)}</td></tr>`}).join('');
 $('#sumFoot').innerHTML=`<tr><td>Subtotal</td><td class="n">${S.lines.length}</td><td class="n">${R(t.cost)}</td><td class="n">${R(t.opex)}</td><td class="n">${R(t.marg)}</td><td class="n">${R(t.sell)}</td><td class="n">${P(t.sell?(t.sell-t.cost)/t.sell*100:0)}</td></tr><tr><td colspan="5">Sell excl VAT incl risk &amp; escalation</td><td class="n">${R(t.excl)}</td><td class="n">${P(t.gp)}</td></tr>`}
function quoteRows(){const s=S.setup,f=1+(num(s.risk)+num(s.esc))/100,out=[];let i=0;
 BUS.forEach(b=>{const ls=S.lines.filter(l=>l.bu===b.id);if(!ls.length)return;
  if(S.detail){out.push({grp:b.name});ls.forEach(l=>out.push({i:++i,d:l.desc,q:l.qty,u:l.unit,a:lc(l).sell*f}))}
  else out.push({i:++i,d:b.name+' — as per scope ('+ls.length+' item'+(ls.length>1?'s':'')+')',q:1,u:'lot',a:ls.reduce((s2,l)=>s2+lc(l).sell,0)*f})});return out}
/* Sage prints dates as dd/mm/yyyy and money as R1,604.94 — a comma for the
   thousands and a full stop for the cents. The estimator's own R() uses a
   space, so the quote gets its own formatter rather than looking almost
   right. */
function sageR(n){
  n=Math.round((num(n)||0)*100)/100;
  var a=Math.abs(n).toFixed(2).split('.');
  return (n<0?'-':'')+'R'+a[0].replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+a[1];
}
function sageDate(d){
  if(!d)return '';
  var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(d));
  return m?m[3]+'/'+m[2]+'/'+m[1]:String(d);
}
function sageDue(){
  var s=S.setup;
  if(s.dueDate)return sageDate(s.dueDate);
  var d=new Date(s.date||Date.now());
  if(isNaN(d.getTime()))return '';
  d.setDate(d.getDate()+(num(s.validity)||30));
  var p=function(n){return String(n).padStart(2,'0')};
  return p(d.getDate())+'/'+p(d.getMonth()+1)+'/'+d.getFullYear();
}
/* The client's address as Sage lays it out: one line per line, nothing
   invented where a line is blank. */
function sageLines(v){
  return String(v||'').split(/\r?\n|,\s*/).map(function(x){return x.trim()})
    .filter(Boolean);
}
function sageAddr(arr){
  return (arr||[]).map(function(l){
    return l?'<div>'+esc(l)+'</div>':'<div>&nbsp;</div>';}).join('');
}
/* One row per work section, in the order the document had them. Lines
   from a priced schedule carry their own heading; anything added here is
   grouped under its business unit, so a mixed quote still adds up. */
function sageSections(){
  var f=1+(num(S.setup.risk)+num(S.setup.esc))/100,order=[],by={};
  S.lines.forEach(function(l){
    var k=l.sect||((BUS.filter(function(b){return b.id===l.bu})[0]||{}).name)||'Other';
    if(!by[k]){by[k]={name:k,no:'',amt:0,n:0};order.push(k)}
    var g=by[k],m=l.no?String(l.no).match(/^\d+/):null;
    if(!g.no&&m)g.no=m[0];
    g.amt+=lc(l).sell*f;g.n++;
  });
  return order.map(function(k,i){
    var g=by[k];return {i:g.no||String(i+1),name:g.name,amt:r2(g.amt),n:g.n};
  });
}
function sectTable(){
  var R0=sageSections();
  if(!R0.length)return '';
  return '<table class="sq-tbl sq-sect"><thead><tr>'
    +'<th class="sq-sno">Item</th><th>Work section</th>'
    +'<th class="sq-squ">Qty</th><th class="n">Amount ex VAT</th>'
    +'</tr></thead><tbody>'
    +R0.map(function(r){
       return '<tr><td class="sq-sno">'+esc(r.i)+'</td><td>'+esc(r.name)+'</td>'
         +'<td class="sq-squ">LS</td><td class="n">'+sageR(r.amt)+'</td></tr>';
     }).join('')
    +'</tbody></table>';
}
/* A schedule that brought its own section headings turns the summary on
   by itself; everything else leaves it to the tick box. */
function sumOn(){
  if(S.qsum===false)return false;
  if(S.qsum===true)return true;
  return S.lines.some(function(l){return !!l.sect});
}
/* Whether the line-by-line breakdown prints. Without a summary the quote
   has to show the lines or it says nothing, so it stays on. With a summary
   the client is meant to see the sections and the total, and the breakdown
   is ours: off unless it is deliberately switched on. */
function detOn(){
  if(!sumOn())return S.detail!==false;
  return S.qdet===true;
}
function sectHead(){
  if(!sumOn())return '';
  return '<div class="sq-sumh">Summary of work sections</div>'+sectTable()
    +(detOn()?'<div class="sq-deth">Detail</div>':'');
}
/* The notes sit in the line table. With the table gone they still belong
   on the client's page, so they print on their own. */
function sectNotes(s){
  return s.quoteNotes?'<div class="sq-onote">'
    +sageLines(s.quoteNotes).map(function(l){return esc(l)}).join('<br>')
    +'</div>':'';
}
function sageRows(){
  var qr=quoteRows(),vat=num(S.setup.vat||15),out=[];
  qr.forEach(function(r){
    if(r.grp){out.push({grp:r.grp});return}
    var ex=num(r.a);
    var qn=num(r.q),rate=qn>0?ex/qn:ex;out.push({d:r.d,q:r.q,u:r.u,price:rate,disc:0,vat:vat,ex:ex,inc:ex*(1+vat/100)});
  });
  return out;
}
function quoteHtml(){
  var g=SAGE[S.entity]||SAGE.MMSS;
  return g.style==='bok'?quoteHtmlBok(g):quoteHtmlMmss(g);
}
/* ---- Mine Minerals: "Quotation", logo right, Unit column, Total ------- */
function quoteHtmlMmss(g){
  var e=ENT[S.entity],s=S.setup,t=totals(),R0=sageRows();
  var meta=[['Number:',s.quoteNo],['Date:',sageDate(s.date)],['Page:','1/1'],
            ['Reference:',[s.clientRef,s.project].filter(Boolean).join(' / ')],
            ['Sales Rep:',s.preparedBy||'']];
  var meta2=[['Due Date',sageDue()],['Overall Discount %:','0.00%']];
  return '<div class="paper sageq sage-mmss">'
   +'<div class="sq-top">'
     +'<div class="sq-title">'+esc(g.title)+'</div>'
     +'<img class="sq-logo" src="'+e.logo+'" alt="'+esc(e.alt)+'">'
   +'</div>'
   +'<div class="sq-head">'
     +'<div class="sq-us">'
       +'<div class="sq-co">'+esc(g.legalName)+'</div>'
       +(g.vat?'<div class="sq-vat"><b>VAT No:</b> &nbsp;'+esc(g.vat)+'</div>':'')
       +'<div class="sq-addr2">'
         +'<div>'+sageAddr(g.postal)+'</div>'
         +'<div>'+sageAddr(g.physical)+'</div>'
       +'</div>'
     +'</div>'
     +'<div class="sq-meta">'
       +meta.map(function(m){
          return '<div class="sq-mrow"><span>'+esc(m[0])+'</span><b>'+esc(m[1])+'</b></div>';
        }).join('')
       +'<div class="sq-gap"></div>'
       +meta2.map(function(m){
          return '<div class="sq-mrow"><span>'+esc(m[0])+'</span><b>'+esc(m[1])+'</b></div>';
        }).join('')
     +'</div>'
   +'</div>'
   +'<hr class="sq-rule">'
   +'<div class="sq-cust">'
     +'<div class="sq-co">'+esc(s.client||'')+'</div>'
     +(s.vatNo?'<div class="sq-vat"><b>Customer VAT No:</b> &nbsp;'+esc(s.vatNo)+'</div>':'')
     +'<div class="sq-caddr">'+sageAddr(sageLines(s.address||s.site))+'</div>'
   +'</div>'
   +sectHead()
   +(detOn()?(''
   +'<table class="sq-tbl"><thead><tr>'
     +'<th>Description</th><th class="n">Quantity</th><th>Unit</th>'
     +'<th class="n">Unit Price</th>'
     +'<th class="n">Exclusive Total</th><th class="n">Inclusive Total</th>'
   +'</tr></thead><tbody>'
   +(R0.length?R0.map(function(r){
      if(r.grp)return '';   /* Sage prints a flat list, with no section headings */
      return '<tr><td>'+esc(r.d)+'</td><td class="n">'+esc(r.q||'')+'</td>'
        +'<td>'+esc(r.u||'')+'</td><td class="n">'+sageR(r.price)+'</td>'
        +'<td class="n">'+sageR(r.ex)+'</td><td class="n">'+sageR(r.inc)+'</td></tr>';
     }).join('')
     :'<tr><td colspan="6" class="sq-none">Nothing on the quote yet</td></tr>')
   +(s.quoteNotes?'<tr><td colspan="6" class="sq-note">'
      +sageLines(s.quoteNotes).map(function(l){return esc(l)}).join('<br>')
      +'</td></tr>':'')
   +'</tbody></table>'):sectNotes(s))
   +'<div class="sq-foot">'
     +'<div class="sq-fl">'
       +g.notes.map(function(n){return n?'<div>'+esc(n)+'</div>':'<div class="sq-sp"></div>'}).join('')
       +(g.bankHead?'<div class="sq-bh">'+esc(g.bankHead)+'</div>':'')
       +'<div class="sq-bank">'+g.bank.map(function(b){return '<div>'+esc(b)+'</div>'}).join('')+'</div>'
     +'</div>'
     +'<div class="sq-fr">'
       +'<div class="sq-trow"><span>Total Discount:</span><b>'+sageR(0)+'</b></div>'
       +'<div class="sq-trow"><span>Total Exclusive:</span><b>'+sageR(t.excl)+'</b></div>'
       +'<div class="sq-trow"><span>Total VAT:</span><b>'+sageR(t.vat)+'</b></div>'
       +'<div class="sq-trow"><span>Sub Total:</span><b>'+sageR(t.incl)+'</b></div>'
       +'<div class="sq-gap"></div>'
       +'<div class="sq-trow"><span>'+esc(g.grand)+'</span><b>'+sageR(t.incl)+'</b></div>'
     +'</div>'
   +'</div></div>';
}
/* ---- Bokamoso: "QUOTE", logo left, FROM/TO, Grand Total, Balance due -- */
function quoteHtmlBok(g){
  var e=ENT[S.entity],s=S.setup,t=totals(),R0=sageRows();
  var meta=[['NUMBER:',s.quoteNo],['REFERENCE:',s.clientRef||s.project||''],
            ['DATE:',sageDate(s.date)],['DUE DATE:',sageDue()],
            ['SALES REP:',(s.preparedBy||'').toUpperCase()],
            ['OVERALL DISCOUNT %:','0.00%'],['PAGE:','1/1']];
  return '<div class="paper sageq sage-bok">'
   +'<div class="sq-top bok">'
     +'<img class="sq-logo" src="'+e.logo+'" alt="'+esc(e.alt)+'">'
     +'<div class="sq-tr">'
       +'<div class="sq-title">'+esc(g.title)+'</div>'
       +'<div class="sq-meta">'
         +meta.map(function(m,i){
            return '<div class="sq-mrow"><span>'+esc(m[0])+'</span>'
              +(i<1?'<b>':'<em>')+esc(m[1])+(i<1?'</b>':'</em>')+'</div>';
          }).join('')
       +'</div>'
     +'</div>'
   +'</div>'
   +'<div class="sq-ft">'
     +'<div class="sq-fromto">'
       +'<div class="sq-lbl">FROM</div>'
       +'<div class="sq-party">'+esc(g.legalName)+'</div>'
       +(g.vat?'<div class="sq-vat"><b>VAT NO:</b> &nbsp;'+esc(g.vat)+'</div>':'')
       +'<div class="sq-addr2">'
         +'<div><div class="sq-lbl">POSTAL ADDRESS:</div>'
           +(g.reg?'<div>REG No: '+esc(g.reg)+'</div>':'')
           +sageAddr(g.postal)+'</div>'
         +'<div><div class="sq-lbl">PHYSICAL ADDRESS:</div>'+sageAddr(g.physical)+'</div>'
       +'</div>'
     +'</div>'
     +'<div class="sq-fromto">'
       +'<div class="sq-lbl">TO</div>'
       +'<div class="sq-party">'+esc((s.client||'').toUpperCase())+'</div>'
       +(s.vatNo?'<div class="sq-vat"><b>CUSTOMER VAT NO:</b> &nbsp;'+esc(s.vatNo)+'</div>':'')
       +'<div class="sq-addr2">'
         +'<div><div class="sq-lbl">POSTAL ADDRESS:</div>'
           +sageAddr(sageLines(s.address))+'</div>'
         +'<div><div class="sq-lbl">PHYSICAL ADDRESS:</div>'
           +sageAddr(sageLines(s.site))+'</div>'
       +'</div>'
     +'</div>'
   +'</div>'
   +sectHead()
   +(detOn()?(''
   +'<table class="sq-tbl bok"><thead><tr>'
     +'<th>Description</th><th class="n">Quantity</th><th class="n">Unit Price</th>'
     +'<th class="n">Excl. Total</th><th class="n">Incl. Total</th>'
   +'</tr></thead><tbody>'
   +(R0.length?R0.map(function(r){
      if(r.grp)return '';   /* same on the Bokamoso template */
      return '<tr><td class="sq-desc">'+esc(r.d)+'</td>'
        +'<td class="n"><b>'+esc(r.q||'')+'</b></td>'
        +'<td class="n">'+sageR(r.price)+'</td>'
        +'<td class="n">'+sageR(r.ex)+'</td>'
        +'<td class="n"><b>'+sageR(r.inc)+'</b></td></tr>';
     }).join('')
     :'<tr><td colspan="5" class="sq-none">Nothing on the quote yet</td></tr>')
   +(s.quoteNotes?'<tr><td colspan="5" class="sq-note">'
      +sageLines(s.quoteNotes).map(function(l){return esc(l)}).join('<br>')
      +'</td></tr>':'')
   +'</tbody></table>'):sectNotes(s))
   +'<div class="sq-foot">'
     +'<div class="sq-fl">'
       +g.notes.map(function(n){return n?'<div>'+esc(n)+'</div>':'<div class="sq-sp"></div>'}).join('')
       +'<div class="sq-bank">'+g.bank.map(function(b){return '<div>'+esc(b)+'</div>'}).join('')+'</div>'
     +'</div>'
     +'<div class="sq-fr">'
       +'<div class="sq-trow"><span>Total Discount:</span><b>'+sageR(0)+'</b></div>'
       +'<div class="sq-trow"><span>Total Exclusive:</span><b>'+sageR(t.excl)+'</b></div>'
       +'<div class="sq-trow"><span>Total VAT:</span><b>'+sageR(t.vat)+'</b></div>'
       +'<div class="sq-trow"><span>Sub Total:</span><b>'+sageR(t.incl)+'</b></div>'
       +'<div class="sq-gap"></div>'
       +'<div class="sq-trow"><span>'+esc(g.grand)+'</span><b>'+sageR(t.incl)+'</b></div>'
     +'</div>'
   +'</div>'
   +(g.balanceDue
     ?'<div class="sq-bal"><div class="sq-ballbl">BALANCE DUE</div>'
      +'<div class="sq-balamt">'+sageR(t.incl)+'</div></div>'
     :'')
   +'</div>';
}
function quoteHtmlOld(){const e=ENT[S.entity],s=S.setup,t=totals(),qr=quoteRows();
 return `<div class="paper ${e.paper}"><div class="qh"><img src="${e.logo}" alt="${esc(e.alt)}"><div class="qt"><h3>QUOTATION</h3><div>${esc(s.quoteNo)}</div><div>Date ${esc(s.date)} · Valid ${num(s.validity)} days</div></div></div>
 <div class="qm"><div><h4>Client</h4><p>${esc(s.client||'—')}<br>${esc(s.contact)}${s.role?', '+esc(s.role):''}<br>${esc(s.email)} ${esc(s.phone)}${s.address?'<br>'+esc(s.address):''}${s.vatNo?'<br>VAT '+esc(s.vatNo):''}</p></div><div><h4>Project</h4><p>${esc(s.project||'—')}<br>${esc(s.site)}${s.clientRef?'<br>Ref '+esc(s.clientRef):''}</p></div><div><h4>Prepared by</h4><p>${esc(s.preparedBy)}<br>${esc(e.alt)}</p></div></div>
 <table><thead><tr><th>#</th><th>Description</th><th class="n">Qty</th><th>Unit</th><th class="n">Amount</th></tr></thead><tbody>${qr.map(r=>r.grp?`<tr class="grp"><td colspan="5">${esc(r.grp)}</td></tr>`:`<tr><td>${r.i}</td><td>${esc(r.d)}</td><td class="n">${r.q}</td><td>${esc(r.u)}</td><td class="n">${R(r.a)}</td></tr>`).join('')||'<tr><td colspan="5" style="text-align:center;color:#888;padding:20px">No lines yet</td></tr>'}</tbody></table>
 <div class="qtot"><div><span>Subtotal excl VAT</span><span>${R(t.excl)}</span></div><div><span>VAT ${num(s.vat)}%</span><span>${R(t.vat)}</span></div><div class="g"><span>Total incl VAT</span><span>${R(t.incl)}</span></div></div>
 <div class="terms"><h4>Terms</h4><ol><li>Payment: ${esc(s.payTerms)}.</li><li>Delivery: ${esc(s.delivery)}.</li><li>Exclusions: ${esc(s.exclusions)}</li><li>Prices in South African Rand, valid for ${num(s.validity)} days.</li></ol></div>
 <div class="sign"><div>For ${esc(e.alt)}</div><div>Client acceptance — name, signature, date</div></div><div class="foot">${esc(e.legal)}</div></div>`}
/* The Sage replica is a fixed 718px page on purpose: that is what makes
   it match the printed document. In a narrow pane it used to run off the
   right, taking the last two money columns with it, so it is scaled down
   to whatever room there is instead. */
function paperFit(){
  var w=document.getElementById('paperWrap');if(!w)return;
  var p=w.querySelector('.paper');if(!p)return;
  p.style.transform='';p.style.transformOrigin='top left';w.style.height='';
  var avail=w.clientWidth,nat=p.offsetWidth;
  if(!avail||!nat)return;
  var k=Math.min(1,avail/nat);
  if(k<1){p.style.transform='scale('+k+')';
    w.style.height=Math.ceil(p.offsetHeight*k)+'px'}
}
window.addEventListener('resize',function(){try{paperFit()}catch(e){}});
function renderQuote(){setTimeout(()=>WF.quotePanel(),0);
  $('#qDetail').checked=detOn();$('#qSum').checked=sumOn();
  $('#paperWrap').innerHTML=quoteHtml();
  setTimeout(paperFit,0)}
$('#qDetail').addEventListener('change',e=>{if(sumOn())S.qdet=e.target.checked;else S.detail=e.target.checked;save();renderQuote()});
$('#qSum').addEventListener('change',e=>{S.qsum=e.target.checked;save();renderQuote()});
async function imgData(src){try{const b=await (await fetch(src)).blob();return await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);fr.readAsDataURL(b)})}catch(e){return src}}
$('#bQHtml').onclick=()=>WF.download();
$('#bQXls').onclick=()=>{const s=S.setup,t=totals(),qr=quoteRows();downloadXlsx('Quotation '+s.quoteNo+'.xlsx',[['Quotation',[[ENT[S.entity].alt],['QUOTATION',s.quoteNo,'Date',s.date],['Client',s.client,'Project',s.project],['Site',s.site,'Contact',s.contact],[],['#','Description','Qty','Unit','Amount (R)'],...qr.map(r=>r.grp?['',r.grp]:[r.i,r.d,num(r.q),r.u,+r.a.toFixed(2)]),[],['','Subtotal excl VAT','','',+t.excl.toFixed(2)],['','VAT '+num(s.vat)+'%','','',+t.vat.toFixed(2)],['','Total incl VAT','','',+t.incl.toFixed(2)]]]])};
function renderInv(){const t=totals();$('#msRows').innerHTML=S.ms.map(m=>{const x=t.excl*num(m.p)/100;return `<tr><td><input data-ms="${m.id}" data-f="d" value="${esc(m.d)}" aria-label="Milestone"></td><td class="n"><input type="number" data-ms="${m.id}" data-f="p" value="${m.p}" style="width:80px;text-align:right" aria-label="Percent"></td><td class="n">${R(x)}</td><td class="n">${R(x*num(S.setup.vat)/100)}</td><td class="n">${R(x*(1+num(S.setup.vat)/100))}</td><td><button class="x" data-msdel="${m.id}" aria-label="Remove">✕</button></td></tr>`}).join('');
 const p=S.ms.reduce((s,m)=>s+num(m.p),0);$('#msFoot').innerHTML=`<tr><td>Total ${p!==100?'<span class="badge b-bad">'+p+'% — should be 100%</span>':''}</td><td class="n">${p}%</td><td class="n">${R(t.excl*p/100)}</td><td class="n">${R(t.vat*p/100)}</td><td class="n">${R(t.incl*p/100)}</td><td></td></tr>`}
$('#pane-inv').addEventListener('change',e=>{const id=e.target.dataset.ms;if(!id)return;const m=S.ms.find(x=>x.id===id);m[e.target.dataset.f]=e.target.dataset.f==='p'?num(e.target.value):e.target.value;save();renderInv()});
$('#pane-inv').addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;if(t.id==='bAddMs')S.ms.push({id:uid(),d:'',p:0});else if(t.dataset.msdel)S.ms=S.ms.filter(m=>m.id!==t.dataset.msdel);else return;save();renderInv()});
function renderSaved(){const q=($('#qSearch').value||'').toLowerCase(),L=[...QUOTES].sort((a,b)=>String(b.at).localeCompare(String(a.at))).filter(x=>effEnt(x)===S.entity).filter(x=>!q||[x.quoteNo,x.client,x.project].join(' ').toLowerCase().includes(q));
 $('#savedNote').textContent=ENT[S.entity].alt+' quotes only — switch company at the top to see the others. '+(store.db?'Saved quotes are shared — open them on your laptop, iPad or phone.':'Saved on this device only (shared storage not available in this view).');
 $('#savedRows').innerHTML=L.length?L.map(x=>`<tr><td><b>${esc(x.quoteNo)}</b></td><td>${WF.badge(x)}</td><td>${esc(x.client)}</td><td>${esc(x.project)}</td><td class="n">${R(x.v)}</td><td class="note">${esc(atLocal(x.at))}</td><td class="n"><button class="btn btn-g btn-sm" data-qopen="${esc(x.id)}">Open</button> <button class="btn btn-g btn-sm" data-qcopy="${esc(x.id)}">Copy as new</button> <button class="x" data-qdel="${esc(x.id)}" aria-label="Delete quote">✕</button></td></tr>`).join(''):'<tr><td colspan="7" class="empty">No saved quotes yet. Use Save quote in the header.</td></tr>'}
$('#qSearch').addEventListener('input',renderSaved);
/* What the estimator is actually saving to, said where it can be seen.
   A save that only reaches this browser is not a save in any sense that
   matters to a company, so it is not reported as one. */
/* An ISO instant shown on the reader's own clock. Falls back to the raw
   string if it will not parse, so a malformed stamp still shows something
   rather than "Invalid Date".

   This sits at the top level, not inside the approvals module: the saved
   quotes list calls it too, and when it lived inside WF that list threw
   "atLocal is not defined" the moment anyone opened it. */
function atLocal(v){
  if(!v)return '';
  var d=new Date(v);
  if(isNaN(d.getTime()))return String(v).slice(0,16).replace('T',' ');
  var p=function(n){return String(n).padStart(2,'0')};
  return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())
       +' '+p(d.getHours())+':'+p(d.getMinutes());
}
var EST_WARN='';
var EST_BUG='';
function estStoreWarn(msg,bug){
  EST_WARN=msg||'';
  EST_BUG=bug||'';
  try{estPaintWarn()}catch(e){}
}
function estPaintWarn(){
  var el=document.getElementById('estStoreBar');
  if(!el){
    var root=document.getElementById('estRoot');
    if(!root)return;
    el=document.createElement('div');
    el.id='estStoreBar';
    root.insertBefore(el,root.firstChild);
  }
  if(EST_WARN){
    el.className='estbar bad';
    el.innerHTML='<b>Your saved quotes and clients could not be read.</b>'
      +'<span>Nothing has been deleted — the estimator could not reach '
      +'them. Do not save over anything until this is cleared.</span>'
      +'<span class="estbar-why">'+esc(EST_WARN)+'</span>'
      +'<button class="btn btn-sm" id="estRetry">Try again</button>';
  }else if(EST_BUG){
    /* The data is fine; the estimator itself fell over drawing it. Say that,
       because "your quotes could not be read" would send them to the
       database when the fault is in this file. */
    el.className='estbar bad';
    el.innerHTML='<b>Something in the estimator failed.</b>'
      +'<span>Your quotes and clients are safe \u2014 this is a fault in the '
      +'estimator itself, not in the database. Send this line to Martin.</span>'
      +'<span class="estbar-why">'+esc(EST_BUG)+'</span>'
      +'<button class="btn btn-sm" id="estRetry">Try again</button>';
  }else if(!store.db){
    el.className='estbar bad';
    el.innerHTML='<b>This browser only.</b>'
      +'<span>The estimator is not connected to the shared database, so '
      +'anything you save here stays on this machine and nobody else will '
      +'see it. Reload the page; if it says this again, tell Martin.</span>'
      +'<button class="btn btn-sm" id="estRetry">Try again</button>';
  }else{
    el.className='estbar ok';
    el.innerHTML='<b>Shared.</b><span>'+QUOTES.length+' saved quote'
      +(QUOTES.length===1?'':'s')+' and '+CLIENTS.length+' client'
      +(CLIENTS.length===1?'':'s')+' loaded from the company database.</span>'
      +'<button class="btn btn-sm" id="estRetry">Reload</button>';
  }
  var r=document.getElementById('estRetry');
  if(r)r.onclick=function(){estReload()};
}
/* Loads the shared data again without reloading the page, so a read that
   failed once because the connection was not ready can recover. */
async function estReload(){
  try{
    await store.init();
    var out=await Promise.all([store.list('rates'),store.list('clients'),
                               store.list('quotes'),store.list('tmmhist')]);
    out[0].forEach(function(d){
      if(SEC[d.id]&&Array.isArray(d.rows))RATESET[d.id]=d.rows;});
    CLIENTS=out[1];QUOTES=out[2];TMMH=out[3];
    estStoreWarn('');
    renderAll();
    toast('Loaded '+QUOTES.length+' saved quotes and '+CLIENTS.length+' clients','s');
  }catch(e){
    estStoreWarn(e.message||String(e));
    toast('Still could not read them: '+(e.message||e),'e');
  }
}
/* v32: a quote's own identity. The number is three random digits, so two
   people can be handed the same one, and the second save used to replace
   the first quote and pick up its approval. */
function sameQuote(r){
  if(!S.qid)return true;                  /* saved before identities existed */
  try{return JSON.parse(r.state).qid===S.qid}catch(e){return false}
}
async function quoteClash(){
  if(!S.qid)return;
  for(let i=0;i<20;i++){
    let r=null;
    if(store.db){const d=await store.db.doc('quotes/'+slug(S.setup.quoteNo)).get();
      if(d.exists)r=d.data()}
    else r=QUOTES.find(x=>x.id===slug(S.setup.quoteNo))||null;
    if(!r||sameQuote(r))return;
    const was=S.setup.quoteNo;S.setup.quoteNo=qno(S.entity);
    save();renderAll();
    toast(was+' already belongs to another quote, so this one is now '+S.setup.quoteNo);
  }
  throw new Error('Could not find a free quote number. Type one in and save again.');
}
/* v32: a quote linked to an MM number is locked. Changing it and saving
   makes a revision with its own number, and the linked quote stays saved
   exactly as it was. The revision needs its own approval, then relinks. */
function quoteRevise(){
  if(!S.mmRef||S.mmPending)return;
  if(S.mmLock?S.mmLock===WF.lock():!WF.changed())return;
  const base=String(S.setup.quoteNo||'').replace(/ r\d+$/,'');
  let n=S.mmRev||1;
  QUOTES.forEach(q=>{const x=String(q.quoteNo||'');
    if(x.indexOf(base+' r')===0)n=Math.max(n,parseInt(x.slice(base.length+2),10)||0)});
  S.mmRev=n+1;S.mmPending=true;S.setup.quoteNo=base+' r'+S.mmRev;
  if(WF.changed())S.wf=null;
  save();renderAll();
}
async function saveQuote(){quoteRevise();
 try{await quoteClash()}catch(e){toast('Not saved: '+(e.message||e));return}
 await WF.beforeSave();const id=slug(S.setup.quoteNo),rec={quoteNo:S.setup.quoteNo,entity:S.entity,client:S.setup.client,project:S.setup.project,v:totals().excl,at:new Date().toISOString(),status:(S.wf&&S.wf.status)||'draft',wf:S.wf||null,state:JSON.stringify(S)};
 try{await store.set('quotes',id,rec);QUOTES=QUOTES.filter(x=>x.id!==id);QUOTES.push({id,...rec});toast(store.db
      ?'Quote '+S.setup.quoteNo+' saved to the company database'
      :'Quote '+S.setup.quoteNo+' saved on THIS BROWSER ONLY \u2014 '
       +'nobody else can see it',store.db?'s':'e')}catch(e){toast('Save failed: '+(e.message||e))}}
$('#pane-saved').addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;const x=QUOTES.find(q=>q.id===(t.dataset.qopen||t.dataset.qcopy||t.dataset.qdel));if(!x)return;
 if(t.dataset.qopen||t.dataset.qcopy){try{S=JSON.parse(x.state);S.entity=effEnt(x);if(t.dataset.qcopy){S.qid=uid();S.wf=null;['mmRef','mmLinkedBy','mmLinkedAt','mmQuoteBase','mmLock','mmRev','mmPending','mmHist'].forEach(k=>{delete S[k]});S.setup.quoteNo=qno(S.entity);S.setup.date=localDate()}S.tab='setup';save();renderAll();toast(t.dataset.qcopy?'Copied as '+S.setup.quoteNo:'Opened '+x.quoteNo)}catch(err){toast('Could not open this quote')}}
 if(t.dataset.qdel)confirmBox('Delete quote '+x.quoteNo+' for everyone?',async()=>{await store.del('quotes',x.id);QUOTES=QUOTES.filter(q=>q.id!==x.id);renderSaved()})});

/* ================= APPROVALS · COMPANY LETTERHEAD · QUOTE PACK ================= */
const WF=(()=>{
const APPR={tian:'Tian',eben:'Eben'};
const DEFMAP={sup:'tian',pump:'tian',mot:'tian',tmm:'tian',ppe:'tian',stock:'tian',consum:'tian',fab:'eben',con:'eben',wear:'eben',cp:'eben',pipe:'eben',pul:'eben',plates:'eben'};
const DEFCO={MMSS:{legal:'Mine Minerals Supplies & Services',address:'14 Vanadium Street, Rustenburg',phone:'',email:'',web:'',reg:'',vat:'',signName:'Martin Spies',signRole:'Chief Executive Officer'},
 BOK:{legal:'Bokamoso Engineering Solutions (Pty) Ltd',address:'',phone:'',email:'',web:'',reg:'',vat:'',signName:'Martin Spies',signRole:'Director'},
 TSC:{legal:'TSC Civils & Construction',address:'',phone:'',email:'',web:'',reg:'',vat:'',signName:'Martin Spies',signRole:'Director'}};
const COF=[['legal','Registered name'],['address','Address'],['phone','Phone'],['email','Email'],['web','Website'],['reg','Company reg. no.'],['vat','VAT no.'],['signName','Letters signed by'],['signRole','Signatory title']];
const APP_HOME='https://mmadmin327.github.io/MM-Platform/';
function appUrl(tab){
  var base=APP_HOME;
  try{
    var o=location.origin||'',d=location.pathname||'';
    /* anywhere the platform is really served from; never a Claude preview
       or a file opened off someone's disk */
    if(o.indexOf('http')===0&&o.indexOf('claude.')<0&&o.indexOf('anthropic.')<0)
      base=o+d.replace(/[^/]*$/,'');
  }catch(e){}
  return base+(tab?'#'+tab:'');
}
const APP_URL=appUrl('approvals');
const JSPDF='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',JSAT='https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js',PDFLIB='https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js';
let U=null,me='',owner=false,assets=null,ready=false;
let CFG={appr:{tian:{id:'tian',email:''},eben:{id:'draughting',email:''}},ceo:{email:''},map:{...DEFMAP},limit:250000};  /* Eben signs in on the draughting login; both are editable in Setup */
let CO=JSON.parse(JSON.stringify(DEFCO));const NAMES={};const hits={};
document.head.insertAdjacentHTML('beforeend',`<style>#estRoot .wfsteps{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}#estRoot .wfstep{border:1px solid var(--border2);background:var(--dark);padding:8px 10px;min-width:170px}#estRoot .wfstep b{display:block;font-size:12px;color:var(--text)}#estRoot .wfstep span{font-size:11px;color:var(--muted2)}#estRoot .wfstep.ok{border-color:var(--green)}#estRoot .wfstep.ok b{color:var(--green)}#estRoot .wfstep.no{border-color:var(--red)}#estRoot .wfstep.no b{color:var(--red)}#estRoot .wfstep.wait{border-color:var(--amber)}#estRoot [hidden]{display:none!important}#estRoot .wfbar{max-width:860px;margin:0 auto 12px}#estRoot .wfnote{font-size:12px;color:var(--amber);margin-top:6px}#estRoot .wfhits{display:flex;flex-direction:column;gap:2px;margin-top:4px}#estRoot .wfhits button{all:unset;cursor:pointer;padding:6px 8px;background:var(--dark);border:1px solid var(--border)}#estRoot .wfhits button:hover{border-color:var(--accent)}#estRoot .chip.wf{cursor:pointer;color:var(--ink-on);background:var(--accent);border-color:var(--accent);font-weight:700}
</style>`);
const fdt=s=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(s||'');return m?(+m[3])+' '+['January','February','March','April','May','June','July','August','September','October','November','December'][+m[2]-1]+' '+m[1]:(s||'')};
const configured=()=>!!(CFG.appr.tian.id||CFG.appr.eben.id);
var APPR_LOGIN={tian:['tian'],eben:['draughting','eben']};
function cfgFix(){
  CFG.appr=CFG.appr||{};
  ['tian','eben'].forEach(function(k){
    CFG.appr[k]=CFG.appr[k]||{id:'',email:''};
    if(!CFG.appr[k].id)CFG.appr[k].id=APPR_LOGIN[k][0];
  });
  if(!CFG.limit)CFG.limit=250000;
}
function role(){
  if(owner)return 'ceo';
  if(me){
    if(CFG.appr.tian&&CFG.appr.tian.id===me)return 'tian';
    if(CFG.appr.eben&&CFG.appr.eben.id===me)return 'eben';
    /* a config saved before the logins were set must not lock them out */
    var low=String(me).toLowerCase();
    if(APPR_LOGIN.tian.indexOf(low)>=0)return 'tian';
    if(APPR_LOGIN.eben.indexOf(low)>=0)return 'eben';
  }
  return 'est';
}
const isAppr=()=>role()!=='est';
const nm=id=>(NAMES[id]&&NAMES[id].name)||'';
const mailOf=k=>k==='ceo'?(CFG.ceo.email||''):((CFG.appr[k]||{}).email||((NAMES[(CFG.appr[k]||{}).id]||{}).email)||'');
const who=k=>{if(k==='ceo')return 'Martin (final)';const n=nm((CFG.appr[k]||{}).id);return APPR[k]+(n&&n!==APPR[k]?' · '+n:'')};
async function names(){if(!U)return;const ids=new Set([CFG.appr.tian.id,CFG.appr.eben.id,me,...QUOTES.flatMap(q=>q.wf?[q.wf.by,...Object.values(q.wf.steps||{}).map(s=>s.by),(q.wf.final||{}).by]:[])].filter(Boolean));
 if(!ids.size)return;try{const ps=await U.profiles([...ids]);for(const id in ps)NAMES[id]=ps[id]||{}}catch(e){}}
async function init(){try{U=window.claude&&window.claude.use?await window.claude.use('user'):null}catch(e){U=null}
 const MU=window.MM_USER||null;
 if(MU){me=MU.id||'';owner=!!MU.owner;}else if(U){try{me=await U.id()}catch(e){}try{owner=!!(await U.isOwner())}catch(e){}}else owner=true;  /* only with no platform at all */
 try{assets=window.claude&&window.claude.use?await window.claude.use('assets'):null}catch(e){assets=null}
 try{if(store.db){const a=await store.db.doc('config/workflow').get();if(a.exists)CFG={...CFG,...a.data()};cfgFix();const b=await store.db.doc('config/companies').get();if(b.exists){const d=b.data();for(const k in d)CO[k]={...(CO[k]||{}),...d[k]}}}
  else{const a=ld(KEY+'_wfcfg',null);if(a)CFG={...CFG,...a};cfgFix();const b=ld(KEY+'_co',null);if(b)for(const k in b)CO[k]={...(CO[k]||{}),...b[k]}}}catch(e){}
 CFG.map={...DEFMAP,...(CFG.map||{})};CFG.appr={tian:{id:'',email:''},eben:{id:'',email:''},...(CFG.appr||{})};CFG.ceo=CFG.ceo||{email:''};
 await names();if(owner&&!CFG.ceo.email&&NAMES[me]&&NAMES[me].email)CFG.ceo.email=NAMES[me].email;ready=true;pull();chip()}
const sig=()=>hsh(JSON.stringify([S.entity,num(S.setup.risk),num(S.setup.esc),S.lines.map(l=>[l.bu,l.desc,num(l.qty),+num(l.cost).toFixed(2)]),BUS.map(b=>S.setup.bu[b.id])]));
const stat=wf=>wf&&wf.status||'draft';
const SL={draft:['Draft','b-ph'],submitted:['Awaiting approval','b-new'],approved:['Approved — ready to release','b-ok'],rejected:['Rejected','b-bad'],sent:['Sent to client','b-ok']};
function badge(x){const [t,c]=SL[stat(x.wf)]||SL.draft;return `<span class="badge ${c}">${t}</span>`}
/* v32: what the client is charged, line by line. The signature covers
   quantity and cost but not a flat selling price typed on the BOQ, so an
   approved quote could be repriced and still go out as approved. This is
   kept beside the signature, not inside it, so approvals already given
   stay valid as long as their total has not moved. */
const psig=()=>hsh(JSON.stringify([+totals().excl.toFixed(2),
  S.lines.map(l=>+lc(l).sell.toFixed(2))]));
const priceMoved=()=>{const w=S.wf;if(!w)return false;
  if(w.psig)return w.psig!==psig();
  const t=wfTotals();return !!(t&&t.moved)};
/* everything a linked quote is locked on */
const lock=()=>sig()+'|'+psig();
/* The same values the signature is taken over, kept in a form a person can
   read. Costs are rounded exactly as the signature rounds them, so the two
   can never disagree about whether something moved. */
function wfSnap(){
  var o={ent:S.entity,risk:num(S.setup.risk),esc:num(S.setup.esc),bu:{},lines:[]};
  BUS.forEach(function(b){
    var v=S.setup.bu[b.id];
    if(v)o.bu[b.id]=JSON.parse(JSON.stringify(v));});
  S.lines.forEach(function(l){
    o.lines.push({bu:l.bu,desc:String(l.desc||''),qty:num(l.qty),
                  cost:+num(l.cost).toFixed(2),sell:+lc(l).sell.toFixed(2),
                  flat:(lc(l).flat||l.asq)?1:0});});
  return o;
}
var ENTNAME={MMSS:'Mine Minerals',BOK:'Bokamoso',TSC:'TSC'};
function entN(k){return ENTNAME[k]||k||'—'}
/* Plain-language differences, worst first. Returns [] when it cannot tell
   (a quote submitted before snapshots were kept), never a guess. */
function wfDiff(){
  var w=S.wf;
  if(!w||!w.snap)return [];
  var a=w.snap,b=wfSnap(),out=[];
  if(a.ent!==b.ent)
    out.push('Entity changed from '+entN(a.ent)+' to '+entN(b.ent)
            +' — that changes the opex and margin, so it changes the price');
  if(a.risk!==b.risk)out.push('Risk changed from '+a.risk+'% to '+b.risk+'%');
  if(a.esc!==b.esc)out.push('Escalation changed from '+a.esc+'% to '+b.esc+'%');

  /* lines, matched on unit + description so a reorder is not a change */
  var key=function(l){return l.bu+'\u0001'+l.desc};
  var am={},bm={};
  a.lines.forEach(function(l){am[key(l)]=l});
  b.lines.forEach(function(l){bm[key(l)]=l});
  var gone=a.lines.filter(function(l){return !bm[key(l)]});
  var came=b.lines.filter(function(l){return !am[key(l)]});
  gone.forEach(function(l){out.push('Removed: '+l.desc+' ('+R(l.cost*l.qty)+')')});
  came.forEach(function(l){out.push('Added: '+l.desc+' ('+R(l.cost*l.qty)+')')});
  a.lines.forEach(function(l){
    var n=bm[key(l)];
    if(!n)return;
    if(l.qty!==n.qty)
      out.push(l.desc+' — quantity '+l.qty+' → '+n.qty);
    if(l.cost!==n.cost)
      out.push(l.desc+' — unit cost '+R(l.cost)+' → '+R(n.cost));
    if(l.sell!==undefined&&(l.flat||n.flat)&&l.sell!==n.sell)
      out.push(l.desc+' — selling price '+R(l.sell)+' → '+R(n.sell));
  });

  /* opex and margin per unit */
  BUS.forEach(function(x){
    var p=a.bu[x.id],q=b.bu[x.id];
    if(!p||!q)return;
    for(var k in q){
      if(String(p[k])!==String(q[k]))
        out.push(x.name+' — '+k+' '+p[k]+' → '+q[k]);
    }
  });
  return out;
}
/* The approved total against the total now. Works even for a quote
   submitted before snapshots existed, because the total was always kept. */
function wfTotals(){
  var w=S.wf;
  if(!w||!num(w.total))return null;
  var then=num(w.total),now=totals().excl;
  return {then:then,now:now,moved:Math.abs(then-now)>=0.005};
}
const changed=()=>!!(S.wf&&S.wf.sig&&S.wf.status!=='draft'&&priceMoved())||!!(S.wf&&S.wf.sig&&S.wf.sig!==sig()&&S.wf.status!=='draft');
function canRelease(){if(!configured())return true;return !!(S.wf&&['approved','sent'].includes(S.wf.status)&&!changed())}
/* Martin, Tian and Eben read the draft and pull the PDF before it is
   approved. Everyone else waits for the approvals. */
function canView(){return canRelease()||isAppr()}
const recFor=no=>QUOTES.find(x=>x.id===slug(no));
function pull(){const r=recFor(S.setup.quoteNo);if(r&&sameQuote(r)&&r.wf&&(!S.wf||(r.wf.upd||0)>(S.wf.upd||0))){S.wf=r.wf;save()}}
async function beforeSave(){if(!store.db)return;try{const d=await store.db.doc('quotes/'+slug(S.setup.quoteNo)).get();if(d.exists){const r=d.data();if(r.wf&&(!S.wf||(r.wf.upd||0)>(S.wf.upd||0)))S.wf=r.wf}}catch(e){}}
async function refresh(){
  try{QUOTES=await store.list('quotes');estStoreWarn('');}
  catch(e){estStoreWarn(e.message||String(e));}
  await names();pull()}
/* Tian and Eben stand in for each other. Martin can clear a stage when
   both are away, but that is a stand-in approval like any other: it is
   recorded against the business unit, and his final approval is still
   his own separate act afterwards. */
function canCover(r,k){
  if(r===k)return true;
  if(r==='tian'&&k==='eben')return true;
  if(r==='eben'&&k==='tian')return true;
  if(r==='ceo')return true;
  return false;
}
function pendSteps(wf){
  return Object.keys(wf.steps||{}).filter(function(k){return wf.steps[k].ok==null});
}
/* The business units come first. Only once every one of them is in does a
   quote over the limit reach Martin. */
function finalOpen(wf){
  return !!(wf&&wf.final&&wf.final.need&&wf.final.ok==null
            &&pendSteps(wf).length===0);
}
function coverable(wf,r){
  return pendSteps(wf).filter(function(k){return canCover(r,k)});
}
/* What the button should say, which is also what the click will do. */
function wfAct(q){
  var wf=q.wf,r=role();
  if(r==='est')return null;
  if(r==='ceo'&&finalOpen(wf))return {kind:'final',label:'Approve (final)'};
  var c=coverable(wf,r);
  if(!c.length)return null;
  var own=c.indexOf(r)>=0;
  if(own&&c.length===1)return {kind:'own',steps:c,label:'Approve my business units'};
  var names=c.map(function(k){return APPR[k]||k}).join(' and ');
  return {kind:'cover',steps:c,
    label:own?'Approve my business units':'Approve on behalf of '+names};
}
function needsMe(q){const wf=q.wf;if(!wf||wf.status!=='submitted')return false;const r=role();if(r==='est')return false;const pend=Object.keys(wf.steps||{}).filter(k=>wf.steps[k].ok==null);
 if(r==='ceo')return finalOpen(wf)||coverable(wf,r).length>0;return coverable(wf,r).length>0}
function chip(){const h=$('#hWf');if(!h||!ready)return;const r=role();let n=0,t='';
 if(r==='est'){n=QUOTES.filter(q=>q.wf&&q.wf.by===me&&q.wf.status==='approved').length;t=n+' approved — release'}else{n=QUOTES.filter(needsMe).length;t=n+' to approve'}
 h.hidden=!n;h.textContent='● '+t}
/* ---- mail helper ---- */
function mailBox(title,msg,to,subj,body){const T=to.filter(Boolean).join(';'),q='subject='+encodeURIComponent(subj)+'&body='+encodeURIComponent(body);
 const mt='mailto:'+to.filter(Boolean).join(',')+'?'+q,ow='https://outlook.office.com/mail/deeplink/compose?to='+encodeURIComponent(T)+'&'+q;
 modal(`<div class="mpanel"><div class="buhead"><h2>${esc(title)}</h2></div><p style="font-size:13px;margin-bottom:10px">${esc(msg)}</p>
 <p class="note">To: <b style="color:var(--text)">${esc(T||'no email address on file — add it under Approvals › Setup')}</b><br>Subject: ${esc(subj)}</p>
 <pre style="white-space:pre-wrap;background:var(--dark);border:1px solid var(--border);padding:10px;margin:10px 0;font-size:12px;max-height:220px;overflow:auto">${esc(body)}</pre>
 <div class="row"><a class="btn btn-p" href="${esc(mt)}">Open in Outlook</a><a class="btn btn-g" href="${esc(ow)}" target="_blank" rel="noopener">Outlook on the web</a><button class="btn btn-g" id="mbCopy">Copy email text</button><button class="btn btn-g" data-mclose="1">Done</button></div></div>`);
 $('#mbCopy').onclick=async()=>{try{await navigator.clipboard.writeText('To: '+T+'\nSubject: '+subj+'\n\n'+body);toast('Email copied')}catch(e){toast('Copy not allowed here')}}}
/* ---- submit ---- */
async function submit(){if(!S.lines.length){toast('Build the estimate first');return}if(!S.setup.client){toast('Add the client on Project Setup first');return}
 const t=totals(),by={};S.lines.forEach(l=>{const v=lc(l).sell;if(v<=0)return;const k=CFG.map[l.bu]||'eben';(by[k]=by[k]||{bus:new Set(),v:0});by[k].bus.add(l.bu);by[k].v+=v});
 const steps={};for(const k in by)steps[k]={bus:[...by[k].bus],v:by[k].v,ok:null,by:'',at:'',note:''};const now=new Date().toISOString();
 S.wf={status:'submitted',by:me||'',at:now,upd:Date.now(),steps,final:{need:t.excl>=num(CFG.limit),ok:null,by:'',at:'',note:''},sig:sig(),psig:psig(),snap:wfSnap(),total:t.excl,hist:[[now,me||'','Submitted for approval']].concat((S.wf&&S.wf.hist)||[])};
 save();await saveQuote();renderAll();
 const ks=Object.keys(steps),fin=S.wf.final.need;
 const body=`Hi ${ks.map(k=>APPR[k]).join(' and ')},\n\nPlease review and approve quote ${S.setup.quoteNo} (${ENT[S.entity].alt}).\n\nClient: ${S.setup.client}\nProject: ${S.setup.project||'—'}\nTotal: ${R(t.excl)} excl VAT\n\n`+ks.map(k=>`${APPR[k]}: ${steps[k].bus.map(b=>BU[b].name).join(', ')} — ${R(steps[k].v)}`).join('\n')+(fin?`\n\nOver ${R(CFG.limit)}: Martin gives final approval after you.`:'')+`\n\nOpen the Group Estimator › Approvals tab:\n${appUrl('approvals')}\n\nThank you`;
 mailBox('Submitted for approval',`Quote ${S.setup.quoteNo} now waits for ${ks.map(k=>APPR[k]).join(' and ')}${fin?', then Martin (over '+R(CFG.limit)+')':''}. Send them the approval email below.`,ks.map(mailOf),`Approval needed: ${S.setup.quoteNo} — ${S.setup.client} — ${R(t.excl)} excl VAT`,body)}
/* ---- review & decide ---- */
function wfWhyHtml(){
  var d=wfDiff(),t=wfTotals(),h='';
  if(t){
    h+='<p class="wfnote" style="opacity:.92">Approved at '+R(t.then)+' excl'
      +(t.moved?' · now '+R(t.now)+' excl':' · the total is unchanged')
      +'</p>';
  }
  if(d.length){
    h+='<div class="wfwhy"><b>What changed</b><ul>'
      +d.slice(0,8).map(function(x){return '<li>'+esc(x)+'</li>'}).join('')
      +'</ul>'
      +(d.length>8?'<p class="note">and '+(d.length-8)+' more</p>':'')
      +'</div>';
  }else if(S.wf&&!S.wf.snap){
    h+='<p class="note">This quote was submitted before the estimator started '
      +'recording what changed, so it can only report that something did. '
      +'Resubmitting it now will record it from here on.</p>';
  }
  return h;
}
function stepsHtml(wf){if(!wf)return '<p class="note">Not submitted for approval yet.</p>';const cell=(k,s)=>`<div class="wfstep ${s.ok===true?'ok':s.ok===false?'no':'wait'}"><b>${esc(who(k))}</b><span>${k==='ceo'?'Final approval (over '+R(CFG.limit)+')':esc((s.bus||[]).map(b=>(BU[b]||{name:b}).name).join(', '))+' · '+R(s.v)}</span><br><span>${s.ok===true?'Approved':s.ok===false?'Rejected':'Waiting'}${s.at?' · '+esc(atLocal(s.at)):''}${s.by&&nm(s.by)?' · '+esc(nm(s.by)):''}${s.on?' · on behalf of '+esc(APPR[k]||k)+', by '+esc(APPR[s.on]||(s.on==='ceo'?'Martin':s.on)):''}</span>${s.note?`<br><span>“${esc(s.note)}”</span>`:''}</div>`;
 return `<div class="wfsteps">${Object.entries(wf.steps||{}).map(([k,s])=>cell(k,s)).join('')}${wf.final&&wf.final.need?cell('ceo',wf.final):''}</div>`}
async function review(id){let q=QUOTES.find(x=>x.id===id);if(!q)return;let st;try{st=JSON.parse(q.state)}catch(e){toast('Could not open this quote');return}
 const keep=S;let paper='',rowsH='',t;try{S=st;paper=quoteHtml();t=totals();rowsH=BUS.map(b=>{const ls=S.lines.filter(l=>l.bu===b.id);if(!ls.length)return '';const c=ls.reduce((s,l)=>s+lc(l).cost,0),v=ls.reduce((s,l)=>s+lc(l).sell,0),k=CFG.map[b.id]||'eben',mine=role()===k||role()==='ceo';
  return `<tr${mine?' style="background:var(--accentbg)"':''}><td>${esc(b.name)}</td><td class="n">${ls.length}</td><td class="n">${R(c)}</td><td class="n">${R(v)}</td><td class="n">${P(v?(v-c)/v*100:0)}</td><td>${esc(APPR[k])}</td></tr>`}).join('')}finally{S=keep}
 const r=role(),can=needsMe(q);
 modal(`<div class="mpanel"><div class="buhead"><h2>${esc(q.quoteNo)}</h2><p>${esc((ENT[q.entity]||{}).alt||q.entity)} · ${esc(q.client||'')} · ${esc(q.project||'')} · ${R(t.excl)} excl VAT · submitted by ${esc(nm(q.wf.by)||'estimator')}</p></div>${stepsHtml(q.wf)}
 <div class="tw" style="margin:10px 0"><table><thead><tr><th>Business unit</th><th class="n">Lines</th><th class="n">Cost</th><th class="n">Sell</th><th class="n">GP</th><th>Approver</th></tr></thead><tbody>${rowsH}<tr class="tot"><td>Total</td><td></td><td class="n">${R(t.cost)}</td><td class="n">${R(t.excl)}</td><td class="n">${P(t.gp)}</td><td></td></tr></tbody></table></div>
 ${can?`<div class="f"><label for="wfNote">Comment (optional; required when rejecting)</label><textarea id="wfNote"></textarea></div><div class="row" style="margin-top:10px"><button class="btn btn-p" id="wfOk">${esc((wfAct(q)||{}).label||'Approve')}</button><button class="btn btn-g" id="wfNo">Reject</button></div>`:'<p class="note">Nothing waiting for you on this quote.</p>'}
 </div><div style="margin-top:14px">${paper}</div>`);
 if(can){$('#wfOk').onclick=()=>decide(id,true);$('#wfNo').onclick=()=>{if(!$('#wfNote').value.trim()){toast('Add a comment saying what must change');return}decide(id,false)}}}
async function decide(id,ok){const note=($('#wfNote')||{}).value||'';let q=QUOTES.find(x=>x.id===id);
 if(store.db){try{const d=await store.db.doc('quotes/'+id).get();if(d.exists)q={id,...d.data()}}catch(e){}}
 const wf=q.wf,now=new Date().toISOString(),r=role(),set=s=>{s.ok=ok;s.by=me||'';s.at=now;s.note=note};
 const act=wfAct(q);if(!ok){coverable(wf,r).forEach(k=>set(wf.steps[k]));if(r==='ceo')set(wf.final);}else if(act&&act.kind==='final'){set(wf.final);}else if(act&&act.steps){act.steps.forEach(k=>{set(wf.steps[k]);if(k!==r)wf.steps[k].on=r;});}
 wf.hist=[[now,me||'',(ok?'Approved':'Rejected')+' by '+(r==='ceo'?'Martin':APPR[r])+((act&&act.kind==='cover')?' on behalf of '+act.steps.filter(k=>k!==r).map(k=>APPR[k]||k).join(' and '):'')+((act&&act.kind==='final')?' (final)':'')+(note?': '+note:'')]].concat(wf.hist||[]);
 const steps=Object.values(wf.steps);wf.status=(!ok||steps.some(s=>s.ok===false)||wf.final.ok===false)?'rejected':(steps.every(s=>s.ok)&&(!wf.final.need||wf.final.ok))?'approved':'submitted';wf.upd=Date.now();
 try{const st=JSON.parse(q.state);st.wf=wf;q.state=JSON.stringify(st)}catch(e){}q.wf=wf;q.status=wf.status;
 try{const {id:_i,...data}=q;await store.set('quotes',id,data)}catch(e){toast('Could not save: '+(e.message||e));return}
 QUOTES=QUOTES.filter(x=>x.id!==id);QUOTES.push(q);if(slug(S.setup.quoteNo)===id){S.wf=wf;save()}closeModal();render();chip();
 const est=(NAMES[wf.by]||{}).email||'',estN=nm(wf.by)||'';
 if(wf.status==='approved')mailBox('Quote approved',`${q.quoteNo} is fully approved. ${estN||'The estimator'} can now release it to the client.`,[est],`Approved — release ${q.quoteNo} to the client`,`Hi ${estN||''},\n\nQuote ${q.quoteNo} for ${q.client} (${R(q.v)} excl VAT) is approved${note?'\nComment: '+note:''}.\n\nOpen the Group Estimator, load the quote under Saved Quotes, then go to Client Quote › Send to client.\n${appUrl('quote')}`);
 else if(wf.status==='rejected')mailBox('Quote rejected',`${q.quoteNo} goes back to ${estN||'the estimator'} with your comment.`,[est],`Changes needed: ${q.quoteNo}`,`Hi ${estN||''},\n\nQuote ${q.quoteNo} for ${q.client} needs changes before it can go out:\n\n${note}\n\nUpdate the estimate and submit it for approval again.\n${appUrl('est')}`);
 else if(steps.every(s=>s.ok)&&wf.final.need&&wf.final.ok==null)mailBox('Waiting for final approval',`All business-unit approvals are in. The quote is over ${R(CFG.limit)}, so it now needs Martin's final approval.`,[CFG.ceo.email],`Final approval needed: ${q.quoteNo} — ${R(q.v)} excl VAT`,`Martin,\n\nQuote ${q.quoteNo} for ${q.client} (${R(q.v)} excl VAT) has all business-unit approvals and needs your final approval.\n\n${appUrl('approvals')}`);
 else toast('Approval recorded — waiting for the other approver')}
/* ---- approvals tab ---- */
function render(){const w=$('#apprWrap');if(!w)return;const r=role(),L=QUOTES.filter(q=>q.wf&&q.wf.status).sort((a,b)=>(b.wf.upd||0)-(a.wf.upd||0));
 const wait=L.filter(needsMe),rel=L.filter(q=>q.wf.status==='approved'&&(r!=='est'||q.wf.by===me));
 const row=q=>`<tr><td><b>${esc(q.quoteNo)}</b></td><td>${esc((ENT[effEnt(q)]||{}).short||effEnt(q))}</td><td>${esc(q.client)}</td><td class="n">${R(q.v)}</td><td>${badge(q)}</td><td class="note">${Object.entries(q.wf.steps||{}).map(([k,s])=>APPR[k]+(s.ok===true?' ✓':s.ok===false?' ✕':' …')).join(' · ')}${q.wf.final&&q.wf.final.need?' · Martin'+(q.wf.final.ok===true?' ✓':q.wf.final.ok===false?' ✕':' …'):''}</td><td class="n" style="white-space:nowrap"><button class="btn btn-${needsMe(q)?'p':'g'} btn-sm" data-wfrev="${esc(q.id)}">${needsMe(q)?'Review & approve':'View'}</button> <button class="btn btn-g btn-sm" data-wfopen="${esc(q.id)}">Open quote</button></td></tr>`;
 const tbl=(t,a,e)=>`<div class="card"><div class="ch"><div class="ct">${t}</div><div class="cn">${a.length}</div></div><div class="cb"><div class="tw" style="max-height:none"><table><thead><tr><th>Quote</th><th>Company</th><th>Client</th><th class="n">Excl VAT</th><th>Status</th><th>Approvals</th><th></th></tr></thead><tbody>${a.map(row).join('')||`<tr><td colspan="7" class="empty">${e}</td></tr>`}</tbody></table></div></div></div>`;
 const you=r==='ceo'?'Martin (owner, final approver)':r==='est'?'Estimator'+(nm(me)?' · '+nm(me):''):APPR[r]+' (approver)';
 w.innerHTML=`<div class="card"><div class="ch"><div class="ct">Approvals</div><div class="row"><span class="note">You: <b style="color:var(--text)">${esc(you)}</b></span><button class="btn btn-g btn-sm" data-wfref="1">Refresh</button></div></div><div class="cb"><p class="note">Flow: the estimator builds the estimate and quote, then Client Quote › Submit for approval. Each business unit goes to its approver (Tian or Eben). Below ${R(CFG.limit)} their approval releases the quote; from ${R(CFG.limit)} Martin gives final approval. Once approved, the estimator sees Send to client and Download PDF.${configured()?'':' <b style="color:var(--amber)">Approvers are not set up yet, so nothing is locked. Martin: set them up below.</b>'}</p></div></div>`
  +(r==='est'?'':tbl('Waiting for your approval',wait,'Nothing waiting for you.'))+tbl(r==='est'?'Approved — ready for you to release':'Approved — ready to release',rel,'No approved quotes waiting to be sent.')+tbl('All quotes in the approval flow',L,'No quotes submitted yet.')+(owner?setupHtml():'')}
function picker(k){const a=CFG.appr[k];return `<div class="f"><label>${APPR[k]} — person</label><input data-wfsrch="${k}" placeholder="${a.id?(nm(a.id)||'Assigned (name hidden)'):'Search name…'}" autocomplete="off"><div class="wfhits" id="wfh_${k}"></div></div><div class="f"><label>${APPR[k]} — email for approval mails</label><input data-wfmail="${k}" type="email" value="${esc(a.email||((NAMES[a.id]||{}).email)||'')}"></div>`}
function setupHtml(){return `<div class="card"><div class="ch"><div class="ct">Setup — approvers &amp; routing (only you see this)</div><button class="btn btn-p btn-sm" data-wfsave="1">Save approval setup</button></div><div class="cb">
 <div class="grid g4">${picker('tian')}${picker('eben')}<div class="f"><label>Martin — email for final approvals</label><input data-wfceo="1" type="email" value="${esc(CFG.ceo.email||'')}"></div><div class="f"><label>Final approval from (R excl VAT)</label><input type="number" data-wflim="1" value="${num(CFG.limit)}"></div></div>
 <div class="tw" style="margin-top:12px;max-height:none"><table><thead><tr><th>Business unit</th><th>Approver</th></tr></thead><tbody>${BUS.map(b=>`<tr><td>${esc(b.name)}</td><td><select data-wfmap="${b.id}" style="width:160px">${Object.entries(APPR).map(([k,n])=>`<option value="${k}" ${CFG.map[b.id]===k?'selected':''}>${n}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>
 <p class="note" style="margin-top:8px">Everyone else who opens the estimator works as an estimator (e.g. Kim). Share the estimator with Kim as a Contributor so she can save and submit quotes; Tian and Eben as Editors.</p></div></div>
 <div class="card"><div class="ch"><div class="ct">Company letterheads</div><button class="btn btn-p btn-sm" data-wfco="1">Save company details</button></div><div class="cb">${Object.keys(ENT).map(e=>`<div class="pph5" style="font-size:10px;letter-spacing:1px;color:var(--muted2);text-transform:uppercase;margin:12px 0 6px">${esc(ENT[e].alt)}</div><div class="grid g4">${COF.map(([k,l])=>`<div class="f${k==='address'?' span2':''}"><label>${l}</label><input data-co="${e}" data-cok="${k}" value="${esc((CO[e]||{})[k]||'')}"></div>`).join('')}</div>`).join('')}<p class="note" style="margin-top:8px">Used on the letterhead, cover letter and footer of every quote PDF for that company.</p></div></div>`}
const pane=()=>$('#pane-appr');
document.addEventListener('click',async e=>{const t=e.target.closest('button');if(!t||!pane()||!pane().contains(t))return;
 if(t.dataset.wfref){await refresh();render();chip();toast('Refreshed')}
 else if(t.dataset.wfrev)review(t.dataset.wfrev);
 else if(t.dataset.wfopen){const x=QUOTES.find(q=>q.id===t.dataset.wfopen);if(!x)return;try{S=JSON.parse(x.state);S.entity=effEnt(x);if(x.wf)S.wf=x.wf;S.tab='quote';save();renderAll();window.scrollTo({top:0})}catch(err){toast('Could not open this quote')}}
 else if(t.dataset.wfpick){const k=t.dataset.wfpick,h=hits[t.dataset.id]||{};CFG.appr[k].id=t.dataset.id;if(h.email&&!CFG.appr[k].email)CFG.appr[k].email=h.email;NAMES[t.dataset.id]={name:h.name||'',email:h.email||''};render()}
 else if(t.dataset.wfsave){try{if(store.db)await store.db.doc('config/workflow').set(CFG);else sv(KEY+'_wfcfg',CFG);toast('Approval setup saved');chip()}catch(err){toast('Could not save: '+(err.message||err))}}
 else if(t.dataset.wfco){try{if(store.db)await store.db.doc('config/companies').set(CO);else sv(KEY+'_co',CO);toast('Company details saved')}catch(err){toast('Could not save: '+(err.message||err))}}});
let srchT;document.addEventListener('input',e=>{const el=e.target;if(!pane()||!pane().contains(el))return;
 if(el.dataset.wfsrch){const k=el.dataset.wfsrch;clearTimeout(srchT);srchT=setTimeout(async()=>{const box=$('#wfh_'+k);if(!U||!U.search){box.textContent='Name search needs the shared estimator in Claude.';return}try{const r=await U.search(el.value.trim());const L=(r&&r.hits)||r||[];box.innerHTML='';L.slice(0,8).forEach(h=>{hits[h.id]=h;const b=document.createElement('button');b.dataset.wfpick=k;b.dataset.id=h.id;b.textContent=(h.name||'Unnamed')+(h.email?' · '+h.email:'');box.appendChild(b)})}catch(err){box.textContent='Search failed'}},300)}
 else if(el.dataset.wfmail)CFG.appr[el.dataset.wfmail].email=el.value.trim();
 else if(el.dataset.wfceo)CFG.ceo.email=el.value.trim();
 else if(el.dataset.wflim)CFG.limit=num(el.value);
 else if(el.dataset.co){CO[el.dataset.co]=CO[el.dataset.co]||{};CO[el.dataset.co][el.dataset.cok]=el.value}});
document.addEventListener('change',e=>{const el=e.target;if(el.dataset&&el.dataset.wfmap)CFG.map[el.dataset.wfmap]=el.value});
/* ---- client quote panel ---- */
/* The fields a letter can carry. Everything here is worked out from the
   quote as it stands, so a letter written weeks ago still prints today's
   figure. */
function coverFields(){
  const s=S.setup,t=totals();
  return {
    '{total excl}':R(t.excl),
    '{total incl}':R(t.incl),
    '{vat}':R(t.vat),
    '{client}':s.client||'',
    '{project}':s.project||'',
    '{enquiry}':s.clientRef||'',
    '{validity}':String(num(s.validity)),
    '{terms}':s.payTerms||'',
    '{delivery}':s.delivery||'',
    '{exclusions}':s.exclusions||'',
    '{quote no}':S.quoteNo||'',
    '{date}':new Date().toLocaleDateString('en-ZA')
  };
}
function coverFill(txt){
  const f=coverFields();let out=String(txt==null?'':txt);
  Object.keys(f).forEach(k=>{out=out.split(k).join(f[k])});
  return out;
}
/* A letter saved before the fields existed holds the figures as plain
   text. The standard price sentence is turned back into fields once, so
   it starts following the quote again instead of being quietly wrong. */
function coverMigrate(txt){
  if(!txt)return txt;
  let t=String(txt);
  if(t.indexOf('{total excl}')>=0)return t;      /* already live */
  t=t.replace(/Our total price is\s+R[\s\u00a0\u202f][\d\s\u00a0\u202f.,]+?\s+excluding VAT\s*\(\s*R[\s\u00a0\u202f][\d\s\u00a0\u202f.,]+?\s+including VAT\s*\)/i,
    'Our total price is {total excl} excluding VAT ({total incl} including VAT)');
  t=t.replace(/is valid for\s+\d+\s+days/i,'is valid for {validity} days');
  return t;
}
/* Any amount still typed into the letter by hand that no longer matches
   the quote. Worth saying out loud rather than letting it go out. */
function coverStale(){
  const t=coverFill(S.cover||coverDefault());
  const cur=totals(),want=[R(cur.excl),R(cur.incl),R(cur.vat)].map(x=>moneyKey(x));
  const found=[];
  (t.match(/R[\s\u00a0\u202f][\d\s\u00a0\u202f.,]{3,}/g)||[]).forEach(m=>{
    const k=moneyKey(m);
    if(k&&want.indexOf(k)<0&&found.indexOf(m.trim())<0)found.push(m.trim());
  });
  return found;
}
function moneyKey(x){return String(x).replace(/[^\d]/g,'')}
function coverDefault(){const s=S.setup,t=totals();return `Thank you for the opportunity to quote${s.clientRef?' on your enquiry '+s.clientRef:''}${s.project?' for '+s.project:''}. Please find our quotation enclosed, together with the supporting documents listed below.\n\nOur total price is {total excl} excluding VAT ({total incl} including VAT). The quotation is valid for {validity} days. Payment terms: ${s.payTerms}. Delivery: ${s.delivery}.\n\nThe quotation excludes: ${s.exclusions}\n\nShould you have any questions or need anything clarified, please contact us. We look forward to working with you.`}
function quotePanel(){const box=$('#wfBox');if(!box)return;const wf=S.wf,ok=canRelease(),st=stat(wf),ch=changed(),est=role()==='est'&&configured();
 const vw=canView();['bQHtml','bQXls'].forEach(i=>{const b=$('#'+i);if(b)b.hidden=!vw});{const b=$('#bSend');if(b)b.hidden=!ok;}const sb=$('#bSubmit');if(sb){sb.hidden=(st==='approved'||st==='sent')&&!ch;sb.textContent=(st==='submitted'&&!ch)?'Resubmit for approval':'Submit for approval';}
 const D=S.docs||[];
 box.innerHTML=`<div class="card"><div class="ch"><div class="ct">Approval status</div><div>${badge({wf:S.wf})}</div></div><div class="cb">${stepsHtml(wf)}${ch?'<p class="wfnote">The estimate changed after it was submitted or approved. Submit it for approval again before it goes to the client.</p>'+wfWhyHtml():''}${!ok&&configured()?(isAppr()?`<p class="note">You can read and download this draft. Send to client unlocks once the approvals are done.</p>`:`<p class="note">Send to client and Download PDF unlock once the approvals are done.</p>`):''}${wf&&wf.hist&&wf.hist.length?`<p class="note" style="margin-top:6px">${wf.hist.slice(0,4).map(h=>esc(atLocal(h[0]))+' — '+esc(h[2])).join('<br>')}</p>`:''}</div></div>
 <div class="card"><div class="ch"><div class="ct">Cover letter</div><button class="btn btn-g btn-sm" id="cvReset">Reset to standard text</button></div><div class="cb"><div class="f"><label for="cvTx">Letter body (goes on the company letterhead as page 1 of the quote PDF)</label><textarea id="cvTx" style="min-height:170px">${esc(coverMigrate(S.cover)||coverDefault())}</textarea></div><p class="note" style="margin-top:6px"><b>{total excl}</b>, <b>{total incl}</b>, <b>{vat}</b>, <b>{validity}</b>, <b>{terms}</b>, <b>{delivery}</b>, <b>{client}</b>, <b>{project}</b>, <b>{enquiry}</b> and <b>{quote no}</b> fill themselves in from the quote every time the letter is shown or printed, so the figures cannot go stale.</p>${(()=>{const st=coverStale();return st.length?`<p class="note" style="color:#C05621;margin-top:4px"><b>Check this:</b> the letter still has ${esc(st.join(', '))} typed into it, which is not a figure on this quote. Replace it with a field above, or it goes to the client as it stands.</p>`:''})()}<div class="f" style="margin-top:8px"><label>How it will read</label><div class="note" id="cvPrev" style="white-space:pre-wrap;border:1px solid var(--line);border-radius:6px;padding:9px 11px">${esc(coverFill(S.cover||coverDefault()))}</div></div><p class="note" style="margin-top:6px">Addressed to ${esc(S.setup.contact||'the client')} · signed by ${esc((CO[S.entity]||{}).signName||S.setup.preparedBy)} · enclosures listed automatically.</p></div></div>
 <div class="card"><div class="ch"><div class="ct">Supporting documents (${D.length})</div><label class="btn btn-g btn-sm file">Upload documents<input type="file" id="docUp" multiple accept=".pdf,.png,.jpg,.jpeg"></label></div><div class="cb">${D.length?`<table><thead><tr><th>Document</th><th>Type</th><th class="n">Size</th><th></th></tr></thead><tbody>${D.map((d,i)=>`<tr><td>${esc(d.name)}</td><td class="note">${esc(d.type||'')}</td><td class="n">${(num(d.size)/1024/1024).toFixed(2)} MB</td><td class="n"><button class="x" data-docdel="${i}" aria-label="Remove">✕</button></td></tr>`).join('')}</tbody></table>`:''}<p class="note" style="margin-top:6px">PDFs and photos (JPG / PNG) go behind the quotation in the client PDF, in this order: cover letter, quotation, supporting documents.${assets?'':' Uploading works in the shared estimator in Claude.'}</p></div></div>`}
document.addEventListener('input',e=>{if(e.target.id==='cvTx'){S.cover=e.target.value;save();const p=$('#cvPrev');if(p)p.textContent=coverFill(S.cover||coverDefault());}});
document.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;
 if(t.id==='cvReset'){S.cover='';save();quotePanel()}
 else if(t.dataset.docdel){S.docs.splice(+t.dataset.docdel,1);save();quotePanel()}
 else if(t.id==='bSubmit')submit();else if(t.id==='bSend')send();else if(t.id==='hWf'){S.tab='appr';save();renderTabs();renderPane()}});
document.addEventListener('change',async e=>{if(e.target.id!=='docUp')return;const fs=[...e.target.files];e.target.value='';if(!fs.length)return;S.docs=S.docs||[];
 for(const f of fs){if(!/pdf|png|jpe?g/i.test(f.type+f.name)){toast(f.name+': only PDF, JPG or PNG');continue}
  try{if(assets){toast('Uploading '+f.name+'…');const a=await assets.upload(f);S.docs.push({id:a.id,name:f.name,type:a.contentType||f.type,size:a.sizeBytes||f.size})}else S.docs.push({local:URL.createObjectURL(f),name:f.name,type:f.type,size:f.size})}catch(err){toast('Upload failed: '+(err.message||err))}}
 save();quotePanel();toast(S.docs.length+' supporting document'+(S.docs.length===1?'':'s')+' attached')});
/* ---- PDF pack ---- */
async function buildPdf(){await loadJs(JSPDF);await loadJs(JSAT);
 const s=S.setup,t=totals(),qr=quoteRows(),e=ENT[S.entity],co={...DEFCO[S.entity],...(CO[S.entity]||{})},docs=S.docs||[];
 const {jsPDF}=window.jspdf,doc=new jsPDF({unit:'mm',format:'a4'});
 const pal={MMSS:[[31,77,120],[41,171,226]],BOK:[[0,0,0],[162,205,58]],TSC:[[12,14,17],[226,138,41]]}[S.entity]||[[31,77,120],[41,171,226]];const C0=pal[0],C1=pal[1];
 const money=v=>{const x=num(v),a=Math.abs(x).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g,' ');return (x<0?'-R ':'R ')+a};
 const pt=v=>String(v??'').replace(/≈/g,'approx. ').replace(/[^\x00-\xFF–—•\n]/g,'');
 let img=null,ip=null;try{img=await imgData(e.logo);ip=doc.getImageProperties(img)}catch(err){}
 const drawn=new Set();let sageMode=false;
 const head=()=>{if(sageMode)return;const p=doc.internal.getCurrentPageInfo().pageNumber;if(drawn.has(p))return;drawn.add(p);
  if(img){const h=S.entity==='TSC'?15:19;doc.addImage(img,'PNG',14,8,Math.min(62,ip.width/ip.height*h),h)}
  doc.setFont('helvetica','bold');doc.setFontSize(10.5);doc.setTextColor(...C0);doc.text(pt(co.legal||e.alt),196,12,{align:'right'});
  doc.setFont('helvetica','normal');doc.setFontSize(7.6);doc.setTextColor(88,89,91);
  doc.text([co.address,[co.phone?'Tel '+co.phone:'',co.email].filter(Boolean).join('   ·   '),co.web].filter(Boolean).map(pt),196,16.5,{align:'right'});
  doc.setFillColor(...C1);doc.rect(14,30,182,1.1,'F');doc.setFillColor(...C0);doc.rect(14,31.1,182,.4,'F')};
 // page 1 — cover letter
 head();let y=42;doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(51,51,51);doc.text(pt(fdt(s.date)),14,y);doc.text('Our ref: '+pt(s.quoteNo),196,y,{align:'right'});y+=9;
 const rec=[s.client,s.contact?'Attention: '+s.contact+(s.role?', '+s.role:''):'',...String(s.address||'').split(/\n|,\s*(?=\S)/).map(x=>x.trim()).filter(Boolean).slice(0,5),s.email].filter(Boolean);
 doc.text(rec.map(pt),14,y);y+=rec.length*4.8+7;
 doc.text('Dear '+pt(s.contact?s.contact.split(/\s+/)[0]:'Sir / Madam')+',',14,y);y+=8;
 doc.setFont('helvetica','bold');doc.setTextColor(...C0);const subj=doc.splitTextToSize(pt('RE: QUOTATION '+s.quoteNo+(s.project?' — '+s.project:'')+(s.clientRef?' (your ref '+s.clientRef+')':'')),182);doc.text(subj,14,y);y+=subj.length*5+4;
 doc.setFont('helvetica','normal');doc.setTextColor(51,51,51);
 const body=doc.splitTextToSize(pt(coverFill(S.cover||coverDefault())),182);for(const ln of body){if(y>262){doc.addPage();head();y=42}doc.text(ln,14,y);y+=4.9}
 y+=5;if(y>240){doc.addPage();head();y=42}
 doc.setFont('helvetica','bold');doc.setFontSize(9);doc.text('Enclosures',14,y);doc.setFont('helvetica','normal');y+=5;
 const enc=['Quotation '+s.quoteNo,...docs.map(d=>d.name)];enc.forEach(x=>{if(y>268){doc.addPage();head();y=42}doc.text('•  '+pt(x),16,y);y+=4.6});
 y+=8;if(y>250){doc.addPage();head();y=42}doc.setFontSize(10);doc.text('Yours faithfully',14,y);y+=18;
 doc.setFont('helvetica','bold');doc.text(pt(co.signName||s.preparedBy),14,y);doc.setFont('helvetica','normal');doc.text([co.signRole,co.legal].filter(Boolean).map(pt),14,y+5);
 // quotation
 /* ── the quote page, drawn as the Estimator shows it ─────────────────── */
 sageMode=true;doc.addPage();
 const sagePg=doc.internal.getCurrentPageInfo().pageNumber;
 const G=(typeof SAGE!=='undefined'&&SAGE[S.entity])||{title:'Quotation',
   legalName:co.legal||e.alt,vat:'',postal:[],physical:[],bank:[],bankHead:'',
   notes:[],grand:'Total:'};
 const SR=sageRows();
 const bok=G.style==='bok';
 const M=14,RG=196,CW=182;
 const ink=()=>{doc.setTextColor(0,0,0)};
 const sz=(n,b)=>{doc.setFont('helvetica',b?'bold':'normal');doc.setFontSize(n)};
 /* the screen page is 718px across a 642px text column; 182mm over 642px
    puts 9.5px body type at about 7.6pt, which is what Sage prints */
 const BODY=7.6;
 let qy=20;
 /* ---- title and logo ------------------------------------------------ */
 const LGH=bok?20:24;
 let lgw=0;if(ip)lgw=Math.min(66,ip.width/ip.height*LGH);
 if(bok){
   if(img)doc.addImage(img,'PNG',M,qy-6,lgw,LGH);
   sz(17,true);ink();doc.text(pt(G.title),RG,qy+4,{align:'right'});
 }else{
   sz(17,true);ink();doc.text(pt(G.title),M,qy+4);
   if(img)doc.addImage(img,'PNG',RG-lgw,qy-8,lgw,LGH);
 }
 qy+=LGH+6;
 /* ---- us, and the document's particulars ---------------------------- */
 const metaL=M+104,metaR=RG;
 let ly=qy,ry=qy;
 sz(BODY,true);ink();doc.text(pt(G.legalName),M,ly);ly+=5.5;
 if(G.vat){sz(BODY,true);doc.text('VAT No:',M,ly);sz(BODY);
   doc.text(pt(G.vat),M+15,ly);ly+=5}
 const addrCol=(arr,x,y0)=>{let yy=y0;sz(BODY);ink();
   (arr||[]).forEach(l=>{if(l)doc.text(pt(l),x,yy);yy+=3.7});return yy};
 const aL=addrCol(G.postal,M,ly),aR=addrCol(G.physical,M+52,ly);
 ly=Math.max(aL,aR);
 let pgXY=null;
 const meta=[['Number:',s.quoteNo],['Date:',sageDate(s.date)],['Page:',''],
   ['Reference:',[s.clientRef,s.project].filter(Boolean).join(' / ')],
   ['Sales Rep:',s.preparedBy||'']];
 const meta2=[['Due Date',sageDue()],['Overall Discount %:','0.00%']];
 const metaRow=m=>{sz(BODY);ink();doc.text(pt(m[0]),metaL,ry);
   if(m[0]==='Page:')pgXY=ry;
   else{sz(BODY,true);doc.text(pt(m[1]||''),metaR,ry,{align:'right'})}ry+=4.2};
 meta.forEach(metaRow);ry+=3.4;meta2.forEach(metaRow);
 qy=Math.max(ly,ry)+3;
 doc.setDrawColor(0,0,0);doc.setLineWidth(.2);doc.line(M,qy,RG,qy);qy+=5.5;
 /* ---- the customer -------------------------------------------------- */
 sz(BODY,true);ink();doc.text(pt(s.client||''),M,qy);qy+=4.4;
 if(s.vatNo){sz(BODY,true);doc.text('Customer VAT No:',M,qy);sz(BODY);
   doc.text(pt(s.vatNo),M+32,qy);qy+=4.2}
 /* Sage indents the delivery address under the middle of the page */
 qy=addrCol(sageLines(s.address||s.site),M+69,qy+1)+5;
 /* ---- summary of work sections -------------------------------------- */
 const TH={fillColor:[255,255,255],textColor:[0,0,0],fontStyle:'bold',
   lineColor:[150,150,150],lineWidth:.15};
 const TS={fontSize:BODY,cellPadding:1.5,textColor:[0,0,0],
   lineColor:[200,200,200],lineWidth:.1};
 if(sumOn()){
   const SS=sageSections();
   if(SS.length){
     sz(8.5,true);ink();doc.text('SUMMARY OF WORK SECTIONS',M,qy);qy+=2.5;
     doc.autoTable({startY:qy,theme:'grid',
       head:[['Item','Work section','Qty','Amount ex VAT']],
       body:SS.map(r=>[pt(r.i),pt(r.name),'LS',sageR(r.amt)]),
       styles:TS,headStyles:TH,
       columnStyles:{0:{cellWidth:14},2:{halign:'right',cellWidth:18},
         3:{halign:'right',cellWidth:34}},
       margin:{left:M,right:M,top:16,bottom:18},
       didParseCell:d=>{if(d.column.index>=2)d.cell.styles.halign='right'}});
     qy=doc.lastAutoTable.finalY+7;
   }
 }
 /* ---- the detail, or the note that stands in its place -------------- */
 if(detOn()){
   sz(8.5,true);ink();doc.text('DETAIL',M,qy);qy+=2.5;
   const dr=SR.filter(r=>!r.grp).map(r=>[pt(r.d),pt(String(r.q||'')),pt(r.u||''),
     sageR(r.price),sageR(r.ex),sageR(r.inc)]);
   if(!dr.length)dr.push([{content:'Nothing on the quote yet',colSpan:6,
     styles:{halign:'center',textColor:[136,136,136]}}]);
   if(s.quoteNotes)dr.push([{content:pt(sageLines(s.quoteNotes).join('\n')),
     colSpan:6,styles:{textColor:[0,0,0]}}]);
   doc.autoTable({startY:qy,theme:'grid',
     head:[['Description','Quantity','Unit','Unit Price',
            'Exclusive Total','Inclusive Total']],
     body:dr,styles:TS,headStyles:TH,
     columnStyles:{0:{cellWidth:84},1:{halign:'right',cellWidth:16},
       2:{cellWidth:12},3:{halign:'right',cellWidth:22},
       4:{halign:'right',cellWidth:24},5:{halign:'right',cellWidth:24}},
     margin:{left:M,right:M,top:16,bottom:18},
     didParseCell:d=>{if(d.section==='head'&&d.column.index>=1)
       d.cell.styles.halign=d.column.index===2?'left':'right'}});
   qy=doc.lastAutoTable.finalY+8;
 }else{
   const nt=typeof sectNotes==='function'?String(sectNotes(s)||'')
     .replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim():'';
   if(nt){sz(BODY);ink();const w=doc.splitTextToSize(pt(nt),CW);
     doc.text(w,M,qy);qy+=w.length*3.8+6}
 }
 /* ---- the foot: our notes and bank on the left, the totals right ----- */
 if(qy>232){doc.addPage();qy=20}
 const fy=Math.max(qy,232);
 doc.setDrawColor(0,0,0);doc.setLineWidth(.2);doc.line(M,fy,RG,fy);
 let ny=fy+5;
 sz(BODY);ink();
 (G.notes||[]).forEach(n=>{if(n)doc.text(pt(n),M,ny);ny+=4});
 if(G.bankHead){ny+=1.5;sz(BODY,true);doc.text(pt(G.bankHead),M,ny);ny+=4}
 sz(BODY);(G.bank||[]).forEach(b=>{doc.text(pt(b),M,ny);ny+=3.8});
 let ty2=fy+5;
 const tRow=(l,v,b)=>{sz(BODY,!!b);ink();doc.text(pt(l),metaL,ty2);
   sz(BODY,true);doc.text(pt(v),RG,ty2,{align:'right'});ty2+=4.4};
 tRow('Total Discount:',sageR(0));
 tRow('Total Exclusive:',sageR(t.excl));
 tRow('Total VAT:',sageR(t.vat));
 tRow('Sub Total:',sageR(t.incl));
 ty2+=2.5;
 doc.setDrawColor(0,0,0);doc.setLineWidth(.2);doc.line(metaL,ty2-3,RG,ty2-3);
 tRow(G.grand||'Total:',sageR(t.incl),true);
 const sageEnd=doc.internal.getCurrentPageInfo().pageNumber;
 sageMode=false;
 y=999;/* forces the page break below */const terms=['Payment: '+s.payTerms+'.','Delivery: '+s.delivery+'.','Exclusions: '+s.exclusions,'Prices in South African Rand, valid for '+num(s.validity)+' days.'].map((x,i)=>(i+1)+'. '+pt(x)),tl=terms.flatMap(x=>doc.splitTextToSize(x,182));
 if(y+tl.length*4+30>275){doc.addPage();head();y=42}
 doc.setFont('helvetica','bold');doc.setFontSize(8.5);doc.setTextColor(...C0);doc.text('TERMS',14,y);doc.setFont('helvetica','normal');doc.setTextColor(88,89,91);doc.text(tl,14,y+5);y+=5+tl.length*4+16;
 doc.setDrawColor(150);doc.setLineWidth(.2);doc.line(14,y,96,y);doc.line(114,y,196,y);doc.setFontSize(8);doc.text('For '+pt(co.legal||e.alt),14,y+4);doc.text('Client acceptance — name, signature, date',114,y+4);
 const n=doc.getNumberOfPages(),fl=[co.legal||e.alt,co.reg?'Reg. '+co.reg:'',co.vat?'VAT '+co.vat:''].filter(Boolean).map(pt).join('   ·   ');
 for(let k=1;k<=n;k++){if(k>=sagePg&&k<=sageEnd)continue;doc.setPage(k);doc.setFillColor(...C1);doc.rect(14,284,182,.5,'F');doc.setFontSize(7);doc.setTextColor(120);doc.text(fl,14,288.5);doc.text('Page '+k+' of '+n,196,288.5,{align:'right'})}
 if(pgXY!=null){doc.setPage(sagePg);doc.setFont('helvetica','bold');doc.setFontSize(7.6);doc.setTextColor(0,0,0);doc.text('1/'+(sageEnd-sagePg+1),196,pgXY,{align:'right'})}
 let bytes=doc.output('arraybuffer');const skipped=[];
 if(docs.length){await loadJs(PDFLIB);const {PDFDocument}=window.PDFLib,out=await PDFDocument.load(bytes);
  for(const d of docs){try{const buf=await (await fetch(d.local||('/_blob/'+d.id))).arrayBuffer(),k=(d.type||'')+' '+d.name;
   if(/pdf/i.test(k)){const p=await PDFDocument.load(buf,{ignoreEncryption:true});(await out.copyPages(p,p.getPageIndices())).forEach(pg=>out.addPage(pg))}
   else if(/png|jpe?g/i.test(k)){const im=/png/i.test(k)?await out.embedPng(buf):await out.embedJpg(buf),pg=out.addPage([595.28,841.89]),sc=Math.min(535/im.width,770/im.height,1);pg.drawImage(im,{x:(595.28-im.width*sc)/2,y:(841.89-im.height*sc)/2,width:im.width*sc,height:im.height*sc})}
   else skipped.push(d.name)}catch(err){skipped.push(d.name)}}
  bytes=await out.save()}
 return {bytes,skipped}}
const fname=()=>'Quotation '+String(S.setup.quoteNo||'').replace(/[^\w\- ]/g,'')+(S.setup.client?' '+String(S.setup.client).replace(/[^\w\- ]/g,'').slice(0,40):'')+'.pdf';
async function download(){if(!canView()){toast('This quote needs approval before it can be downloaded');return}
 try{toast('Building PDF…');const {bytes,skipped}=await buildPdf();await saveFile(fname(),new Blob([bytes],{type:'application/pdf'}));if(skipped.length)toast('Could not add: '+skipped.join(', '))}catch(err){toast('PDF failed: '+(err.message||err))}}
async function send(){if(!canRelease()){toast('This quote needs approval first');return}if(!S.setup.email){toast('Add the client email on Project Setup first');return}
 try{toast('Building the quote pack…');const {bytes,skipped}=await buildPdf();await saveFile(fname(),new Blob([bytes],{type:'application/pdf'}));
  if(S.wf){S.wf.status='sent';S.wf.upd=Date.now();S.wf.hist=[[new Date().toISOString(),me||'','Released to client']].concat(S.wf.hist||[])}save();await saveQuote();renderAll();
  const s=S.setup,t=totals(),co={...DEFCO[S.entity],...(CO[S.entity]||{})};
  mailBox('Send to client',`The quote pack (${fname()}) has downloaded — cover letter, quotation${(S.docs||[]).length?' and '+S.docs.length+' supporting document'+(S.docs.length>1?'s':''):''} in one PDF. Open the email, drag the PDF onto it and press Send.${skipped.length?' Not added: '+skipped.join(', ')+'.':''}`,[s.email],`Quotation ${s.quoteNo}${s.project?' — '+s.project:''}`,`Dear ${s.contact?s.contact.split(/\s+/)[0]:'Sir / Madam'},\n\nPlease find attached our quotation ${s.quoteNo}${s.project?' for '+s.project:''}, with our cover letter${(S.docs||[]).length?' and supporting documents':''}.\n\nTotal: ${R(t.excl)} excl VAT (${R(t.incl)} incl VAT), valid for ${num(s.validity)} days.\n\nPlease let us know if you have any questions.\n\nKind regards\n${s.preparedBy}\n${co.legal}${co.phone?'\nTel '+co.phone:''}`)}catch(err){toast('Could not build the pack: '+(err.message||err))}}
return {init,render,chip,badge,quotePanel,download,beforeSave,refresh,pull,sig,CFG:()=>CFG,APPR,wfSnap,wfDiff,wfTotals,wfAct,finalOpen,canCover,coverable,needsMe,decide,role,canRelease,canView,isAppr,cfgFix,buildPdf,appUrl,coverFill,coverMigrate,coverDefault,coverStale,detOn,sumOn,changed,lock};  /* the last seven for Link to MM, stamp checks and the what-changed list */
})();

/* ================= WIRING ================= */
function renderPane(){syncRfq();({setup:renderSetup,clients:renderClients,est:renderCalc,rfq:renderRfq,rates:renderRates,boq:renderBoq,sum:renderSum,quote:renderQuote,appr:WF.render,inv:renderInv,saved:renderSaved})[S.tab]()}
function renderAll(){renderHeader();renderTabs();renderPane();renderSide();renderSync();WF.chip()}
/* ================= UNDO / REDO ================= */
const UNDO=(()=>{const VIEW=new Set(['tab','bu','step','doc','wf']),MAX=80;let U=[],Rd=[],baseFull='',baseNorm='',ent='';
 const norm=()=>JSON.stringify(S,(k,v)=>VIEW.has(k)?undefined:v);
 const reset=()=>{baseFull=JSON.stringify(S);baseNorm=norm();ent=S.entity;U=[];Rd=[];ui()};
 function check(){if(!S)return;if(S.entity!==ent){reset();return}const n=norm();if(n===baseNorm)return;U.push(baseFull);if(U.length>MAX)U.shift();Rd=[];baseFull=JSON.stringify(S);baseNorm=n;ui()}
 function apply(snap){const cur=S,keep={tab:cur.tab,bu:cur.bu,wf:cur.wf};let s;try{s=JSON.parse(snap)}catch(e){return}
  Object.assign(s,keep);['pump','mot'].forEach(k=>{if(s.calc&&s.calc[k]&&cur.calc&&cur.calc[k]){s.calc[k].step=cur.calc[k].step;s.calc[k].doc=cur.calc[k].doc}});
  S=s;save();baseFull=JSON.stringify(S);baseNorm=norm();try{renderAll();if(S.tab==='est')renderStrip()}catch(e){console.warn(e)}ui()}
 function undo(){check();if(!U.length){toast('Nothing to undo');return}Rd.push(baseFull);apply(U.pop());toast('Undone')}
 function redo(){if(!Rd.length){toast('Nothing to redo');return}U.push(baseFull);apply(Rd.pop());toast('Redone')}
 function ui(){document.querySelectorAll('#bUndo,[data-undo]').forEach(b=>b.disabled=!U.length&&norm()===baseNorm);document.querySelectorAll('#bRedo,[data-redo]').forEach(b=>b.disabled=!Rd.length)}
 const isU=t=>t&&t.closest&&t.closest('#bUndo,#bRedo,[data-undo],[data-redo]');
 ['pointerdown','keydown'].forEach(ev=>document.addEventListener(ev,e=>{if(!isU(e.target))check()},true));
 ['click','change'].forEach(ev=>document.addEventListener(ev,e=>{if(isU(e.target))return;setTimeout(check,0)},true));
 let it=null;document.addEventListener('input',()=>{clearTimeout(it);it=setTimeout(check,700)},true);
 setInterval(check,1500);
 document.addEventListener('click',e=>{const b=isU(e.target);if(!b)return;e.preventDefault();e.stopPropagation();(b.id==='bRedo'||b.hasAttribute('data-redo'))?redo():undo()},true);
 document.addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='z'&&e.key.toLowerCase()!=='y')return;const tg=e.target;if(tg&&(tg.tagName==='INPUT'||tg.tagName==='TEXTAREA'||tg.isContentEditable))return;e.preventDefault();(e.key.toLowerCase()==='y'||e.shiftKey)?redo():undo()});
 new MutationObserver(()=>{clearTimeout(ui.t);ui.t=setTimeout(ui,50)}).observe(document.body,{childList:true,subtree:true});
 return {reset,check,undo,redo,ui}})();
UNDO.reset();
$('#tabs').addEventListener('click',e=>{const t=e.target.closest('[data-tab]');if(!t)return;S.tab=t.dataset.tab;save();renderTabs();renderPane();window.scrollTo({top:0})});
document.querySelectorAll('[data-ent]').forEach(b=>b.onclick=()=>{const ne=b.dataset.ent;if(ne===S.entity)return;const tab=S.tab;save();let s=ld(DK(ne),null);if(!s||!s.setup)s=blank(ne);s.entity=ne;s.tab=tab;S=s;BUS.forEach(x=>{if(!S.setup.bu[x.id])S.setup.bu[x.id]={opex:15,margin:20}});save();WF.pull();renderAll();toast('Now quoting as '+ENT[ne].alt+' — its own estimates and quotes')});
$('#bNew').onclick=()=>confirmBox('Start a new quote? Save this one first if you need it.',async()=>{S=blank(S.entity);save();renderAll();toast('New quote started')});
$('#bSave').onclick=async()=>{await saveQuote();if(S.tab==='saved')renderSaved()};
$('#bQuote').onclick=()=>{S.tab='quote';save();renderTabs();renderPane();window.scrollTo({top:0})};
migrateKg();renderAll();
(async()=>{await store.init();renderSync();
 try{const [rt,cl,qs,th]=await Promise.all([store.list('rates'),store.list('clients'),store.list('quotes'),store.list('tmmhist')]);
  rt.forEach(d=>{if(SEC[d.id]&&Array.isArray(d.rows))RATESET[d.id]=d.rows});migrateKg();PIPE.ensureRates();PSQ.ensureRates();CLIENTS=cl;QUOTES=qs;TMMH=th;{const rs=ld(KEY+'_rescue',[]);for(const r0 of rs){try{const id=slug(r0.setup.quoteNo||uid()),rec={quoteNo:r0.setup.quoteNo,entity:r0.entity,client:r0.setup.client,project:r0.setup.project,v:0,at:new Date().toISOString(),status:'draft',wf:null,state:JSON.stringify(r0)};if(!QUOTES.find(q=>q.id===id)){await store.set('quotes',id,rec);QUOTES.push({id,...rec})}}catch(e){}}if(rs.length){sv(KEY+'_rescue',[]);toast(rs.length+' estimate'+(rs.length>1?'s':'')+' moved to Saved Quotes under the right company')}}await WF.init();
  BUS.forEach(b=>{const c=S.calc[b.id];if(c){if(b.id==='pump')c.parts=c.parts&&c.parts.every(p=>p.k)?c.parts:null;if(b.id==='mot'&&c.items&&!c.items.every(i=>i.k))c.items=null;if(b.id==='tmm'&&c.items&&!c.items.every(i=>i.k))c.items=null}});
  renderAll();estStoreWarn('')}
  catch(e){
    /* A read that failed and a screen that failed to draw are different
       faults and need different words: telling someone their quotes could
       not be read when they are sitting in memory sends them looking in
       the wrong place. */
    if(e&&e.est_read)estStoreWarn(e.message||String(e));
    else estStoreWarn('',e.message||String(e));
    try{renderAll()}catch(e2){}
  }})();


/* ══════════════════════════════════════════════════════════════════════
   v80 — the only code added to the estimator itself.
   Everything above this line is the standalone file, unchanged apart from
   its CSS being scoped and its store being pointed at Supabase.
   ══════════════════════════════════════════════════════════════════════ */
/* the manual item's own handler. It sits inside the estimator's block so it
   uses the same S, the same uid and the same save as everything else. */
document.addEventListener('click',e=>{
  const t=e.target.closest&&e.target.closest('#mnAdd');
  if(!t)return;
  const g=i=>{const el=document.getElementById(i);return el?el.value:'';};
  const d=String(g('mnD')||'').trim(), q=num(g('mnQ')), c=num(g('mnC'));
  const out=document.getElementById('mnOut');
  const say=m=>{if(out){out.textContent=m;setTimeout(()=>{if(out)out.textContent='';},4000);}};
  if(!d){say('Give it a description first');return;}
  if(!(q>0)){say('Quantity has to be more than nothing');return;}
  const line={id:uid(),g:uid(),bu:S.bu,desc:d,
              qty:+num(q).toFixed(3),unit:g('mnU')||'each',cost:+num(c).toFixed(2)};
  S.lines.push(line);
  save();renderTabs();renderSide();renderStrip();renderCaptured();
  ['mnD','mnC'].forEach(i=>{const el=document.getElementById(i);if(el)el.value='';});
  const qv=document.getElementById('mnQ');if(qv)qv.value=1;
  const sell=lc(line).sell;
  toast(d+' added to the BOQ \u2014 '+R(sell));
});

window.EST_API={
  S:()=>S,
  sageSections:()=>sageSections(), sumOn:()=>sumOn(), detOn:()=>detOn(),
  sageRows:()=>sageRows(),
  setS:s=>{S=s;save();renderAll()},
  totals:totals,
  save:save,
  saveQuote:saveQuote,
  renderAll:renderAll,
  rate:rate, rrow:rrow, rows:rows,
  /* the RFQ sheet's own classification and pricing, so the wear lines
     can be checked against the Wear Protection section rather than
     against a re-implementation of it */
  /* so the platform can check an approval stamp reads back on the
     reader's own clock rather than in UTC */
  atLocal:(v)=>atLocal(v),
  storeWarn:(m,b)=>estStoreWarn(m,b),
  /* so an import file can be checked against the real parser */
  parseRfq:(wb)=>parseRfq(wb),
  rfqCost:(l)=>rfqCost(l),
  syncRfq:()=>syncRfq(), lc:(l)=>lc(l), rfqTotals:()=>rfqTotals(),
   wfSnap:()=>WF.wfSnap(), wfDiff:()=>WF.wfDiff(), wfTotals:()=>WF.wfTotals(),
   appUrl:(t)=>WF.appUrl(t),
   coverFill:(t)=>WF.coverFill(t), coverMigrate:(t)=>WF.coverMigrate(t),
   coverDefault:()=>WF.coverDefault(), coverStale:()=>WF.coverStale(),
   WF:()=>WF,
  /* the pump and motor strip sheets, so the inspection report can be
     checked against the conditions actually recorded on them */
  calc:()=>C(), setCalc:(k,v)=>{S.calc[k]=v;save();},
  prows:(c)=>PSQ.prows(c), mrows:(c)=>PSQ.mrows(c),
  lnOf:(c,id)=>PSQ.lnOf(c,id), openDoc:(k)=>openDoc(k),
  /* what the estimator actually has loaded, so a saved quote that is in
     the database but missing from the list can be told apart from one
     that was never saved */
  quotes:()=>QUOTES, clients:()=>CLIENTS, storeDb:()=>!!store.db,
  reload:()=>WF.refresh(),
  setKind:(l,x)=>TND.setKind(l,x), rfqCost:(l)=>TND.rfqCost(l),
  wearCost:(l)=>TND.wearCost(l),
  CALCrun:(k)=>CALC[k].run(S.calc[k]||CALC[k].init()),
  calcRun:(k,c)=>calcRun(k,c||S.calc[k]||CALC[k].init()),
  CALCinit:(k)=>CALC[k].init(),
  rows:(g)=>rows(g),
  BUS:BUS, ENT:ENT, R:R, lc:lc,
  /* the estimator's own approval machinery, so Link to MM gates on the
     workflow that is already here rather than a second one beside it */
  wf:()=>S.wf, sig:WF.sig, CFG:WF.CFG, APPR:()=>WF.APPR,
  ratesetRef:()=>RATESET,
  reloadShared:async()=>{
    try{
      const [rt,cl,qs,th]=await Promise.all([store.list('rates'),store.list('clients'),
                                             store.list('quotes'),store.list('tmmhist')]);
      rt.forEach(d=>{if(SEC[d.id]&&Array.isArray(d.rows))RATESET[d.id]=d.rows});
      migrateKg();CLIENTS=cl;QUOTES=qs;TMMH=th;renderAll();
    }catch(e){toast('Could not reload: '+(e.message||e))}
  }
};

}
}

/* ── mounting ──────────────────────────────────────────────────────────
   The estimator binds listeners straight onto document, keeps an undo stack
   and runs a MutationObserver. Tearing its DOM down and rebuilding it on
   every visit would strand all of that, so it is mounted once and then shown
   and hidden. */
var booted=false;

function ensureFonts(){
  if(document.getElementById('estFonts'))return;
  var l=document.createElement('link');
  l.id='estFonts';l.rel='stylesheet';
  l.href='https://fonts.googleapis.com/css2?family=Bebas+Neue&family=IBM+Plex+Mono:wght@400;600&family=IBM+Plex+Sans:wght@300;400;500;600;700&display=swap';
  document.head.appendChild(l);
}

function mount(){
  if(booted)return;
  booted=true;
  ensureFonts();
  var st=document.createElement('style');
  st.id='estStyles';st.textContent=EST_CSS;
  document.head.appendChild(st);

  var root=document.createElement('div');
  root.id='estRoot';
  root.style.display='none';
  root.innerHTML=EST_HTML;
  /* inside the platform's page frame, not floating over it */
  var host=document.querySelector('.bodywrap')||document.body;
  host.appendChild(root);

  try{ EST_MAIN(); }
  catch(e){
    console.error('The Estimator did not start:',e);
    root.innerHTML='<div style="padding:30px;font-family:system-ui;color:#BC392B">'
      +'The Estimator did not start: '+String(e.message||e)+'</div>';
    root.style.display='';
    return;
  }
  addLinkButton();
}

/* show / hide, driven by the platform's go() */
function show(){
  mount();
  var r=document.getElementById('estRoot'),b=document.getElementById('body');
  if(r)r.style.display='';
  if(b)b.style.display='none';
  refreshLink();
}
function hide(){
  var r=document.getElementById('estRoot'),b=document.getElementById('body');
  if(r)r.style.display='none';
  if(b)b.style.display='';
}

/* ── Link to MM ────────────────────────────────────────────────────────
   The only feature added to the estimator. It gates on the estimator's OWN
   approval workflow (S.wf), not a second one: submitted, then every step
   approved, then Martin on top when the total is over CFG.limit, and the
   signature still matching what was approved. */
function A(){return window.EST_API;}

function linkState(){
  if(!A())return {ok:false,why:'The Estimator is still starting'};
  var S=A().S(),wf=S.wf,t=A().totals(),CFG=A().CFG(),APPR=A().APPR();
  if(!S.lines||!S.lines.length)   return {ok:false,why:'Build the estimate first'};
  if(!S.setup.client)             return {ok:false,why:'Add the client on Project Setup'};
  if(!wf||wf.status==='draft')    return {ok:false,why:'Not submitted for approval yet'};
  if(wf.status==='rejected')      return {ok:false,why:'Rejected — see Approvals'};
  if(wf.status!=='approved'&&wf.status!=='sent'){
    var waiting=Object.keys(wf.steps||{})
      .filter(function(k){return (wf.steps[k]||{}).ok!==true;})
      .map(function(k){return APPR[k]||k;});
    return {ok:false,why:'Waiting on '+(waiting.join(' and ')||'approval')
      +((wf.final&&wf.final.need)?', then Martin (over '+A().R(CFG.limit)+')':'')};
  }
  if(wf.final&&wf.final.need&&wf.final.ok!==true)
    return {ok:false,why:'Over '+A().R(CFG.limit)+' — waiting on Martin'};
  /* their own signature: if the quote moved after it was approved, the
     approval is no longer about this quote */
  if(A().WF().changed()){
    var _d=[];
    try{_d=A().wfDiff()||[]}catch(e){}
    return {ok:false,why:'Changed since it was approved — resubmit it'
            +(_d.length?': '+_d[0]+(_d.length>1?' (and '+(_d.length-1)+' more)':''):'')};
  }
  if(S.mmRef&&!S.mmPending)       return {ok:false,why:'Linked to '+S.mmRef,linked:true};
  if(S.mmRef)return {ok:true,why:'',total:t.excl,relink:true};
  return {ok:true,why:'',total:t.excl};
}

/* the five figures that land on the job */
function carry(){
  var S=A().S(),t=A().totals(),kg=0,material=0,labour=0;
  (S.lines||[]).forEach(function(l){
    var cost=A().lc(l).cost;
    if(String(l.unit||'').toLowerCase()==='kg')kg+=(+l.qty||0);
    /* install and coating are labour on the job; everything else is spend
       the buyer will make against this MM */
    if(l.bu==='con'||l.bu==='cp')labour+=cost; else material+=cost;
  });
  var hr=A().rate('fab','fab_hr')||0;
  return {value:t.excl,material:material,labour:labour,
          hours:hr>0?labour/hr:0,kg:kg};
}

function addLinkButton(){
  var bar=document.querySelector('#estRoot .hdr-r');
  if(!bar||document.getElementById('estLinkBtn'))return;
  var b=document.createElement('button');
  b.id='estLinkBtn';b.className='btn btn-p btn-sm';
  b.textContent='☍ Link to MM';
  b.addEventListener('click',openPicker);
  var q=document.getElementById('bQuote');
  if(q&&q.parentNode===bar)bar.insertBefore(b,q); else bar.appendChild(b);
  refreshLink();
  /* the estimator redraws its own header on nearly every change, so the
     button's state is refreshed on a timer rather than hooked into each
     of its render paths */
  setInterval(refreshLink,900);
}

/* where an MM number lives now: the Order Book first, then New Business */
function mmHome(mm){
  var hit=function(L,off){return (L||[]).filter(function(x){
    return x.ref===mm&&off.indexOf(x.status)<0;})[0]||null;};
  var o=hit(window.orders,['Cancelled']);
  if(o)return {src:'order',row:o};
  var l=hit(window.leads,['Moved','Lost']);
  return l?{src:'lead',row:l}:null;
}
/* A quote linked before v32 carries no lock. It is given one the first time
   it is opened. If the job holds a different figure, the quote was changed
   and approved again after it was linked, so it is offered for relinking. */
function linkBaseline(){
  var S=A().S();
  if(!S.mmRef||S.mmLock||S.mmPending||!S.wf)return;
  if(S.wf.status!=='approved'&&S.wf.status!=='sent')return;
  if(A().WF().changed())return;
  var h=mmHome(S.mmRef);if(!h)return;
  if(Math.abs((+h.row.est_value||0)-A().totals().excl)<0.02)S.mmLock=A().WF().lock();
  else {S.mmPending=true;S.mmRev=(S.mmRev||1)+1;}
  A().save();
}

function refreshLink(){
  var b=document.getElementById('estLinkBtn');
  if(!b||!A())return;
  var s;
  try{linkBaseline();s=linkState();}catch(e){return;}
  if(s.linked){
    b.textContent='✓ '+s.why;
    b.className='btn btn-sm';b.disabled=false;b.title='Linked';
    b.style.cssText='background:#1E7A4D;border-color:#1E7A4D;color:#fff;font-weight:700';
  }else if(s.ok){
    b.textContent=s.relink?'☍ Relink r'+A().S().mmRev+' to '+A().S().mmRef:'☍ Link to MM';
    b.className='btn btn-p btn-sm';b.disabled=false;b.style.cssText='';
    b.title='Put this quote’s figures onto an MM number';
  }else{
    b.textContent='☍ Link to MM';
    b.className='btn btn-g btn-sm';b.disabled=true;
    b.style.cssText='opacity:.5;cursor:not-allowed';
    b.title=s.why;
  }
}

function openPicker(){
  var s=linkState();
  if(!s.ok){if(window.toast)window.toast(s.why);return;}
  var S=A().S(),c=carry(),R=A().R;
  if(s.relink){
    var h=mmHome(S.mmRef);
    if(!h){if(window.toast)window.toast(S.mmRef+' is not open in the Order Book or New Business','e');return;}
    window.cfm('Relink '+S.mmRef,
      '<b>'+R(c.value)+'</b> replaces '+R(+h.row.est_value||0)+' as the quoted value on '
      +S.mmRef+'. The earlier figure stays in the audit log and on the earlier saved quote.',
      function(){doLink(S.mmRef,h.src);},'Relink');
    return;
  }
  var cl=String(S.setup.client||'').toLowerCase();
  /* An MM number can be quoted before it is ever an order, so the picker
     offers both registers. A lead that has already been moved to the Order
     Book is left out, because the order it became is in the list already and
     linking the dead lead would put the value somewhere nobody looks. */
  var list=[];
  (window.orders||[]).forEach(function(o){
    if(o.status==='Cancelled'||o.status==='Closed')return;
    list.push({src:'order',ref:o.ref,client:o.client,
      what:o.descr||o.type||'',taken:o.est_quote_no||'',
      where:'Order Book',row:o});});
  (window.leads||[]).forEach(function(l){
    if(l.status==='Moved'||l.status==='Lost')return;
    list.push({src:'lead',ref:l.ref,client:l.client,
      what:l.type||'',taken:l.est_quote_no||'',
      where:'New Business \u00b7 '+(l.status||'Lead'),row:l});});
  list.sort(function(a,b){
    var am=(cl&&String(a.client||'').toLowerCase().indexOf(cl)>=0)?0:1,
        bm=(cl&&String(b.client||'').toLowerCase().indexOf(cl)>=0)?0:1;
    return am!==bm?am-bm:String(b.ref||'').localeCompare(String(a.ref||''));});

  var esc=window.esc||function(x){return String(x==null?'':x);};
  var rows=list.slice(0,400).map(function(o){
    var taken=o.taken;
    var tag=o.src==='lead'
      ? '<span style="margin-left:8px;font-size:10px;font-weight:700;padding:1px 7px;'
        +'border-radius:4px;background:#1E3A2B;color:#5FD39B">'+esc(o.where)+'</span>'
      : '<span style="margin-left:8px;font-size:10px;font-weight:700;padding:1px 7px;'
        +'border-radius:4px;background:#17304A;color:#6CC8EE">Order Book</span>';
    return '<button class="btn btn-g estMM" data-mm="'+esc(o.ref)+'"'
      +' data-src="'+o.src+'"'
      +(taken?' disabled':'')+' style="width:100%;justify-content:flex-start;'
      +'text-align:left;margin-bottom:4px'+(taken?';opacity:.4':'')+'">'
      +'<b>'+esc(o.ref)+'</b>'+tag
      +'<span style="margin-left:10px;opacity:.75">'+esc(o.client||'')+'</span>'
      +'<span style="margin-left:10px;opacity:.6">'
      +esc(String(o.what||'').slice(0,40))+'</span>'
      +(taken?'<span style="margin-left:auto;opacity:.8">'+esc(taken)+'</span>':'')
      +'</button>';}).join('');

  var ov=document.createElement('div');
  ov.id='estMMov';
  ov.style.cssText='position:fixed;inset:0;background:rgba(6,14,22,.72);z-index:4000;'
    +'display:flex;align-items:center;justify-content:center;padding:16px';
  ov.innerHTML='<div id="estRootModal" style="background:#141A21;border:1px solid #232B35;'
    +'border-radius:12px;max-width:660px;width:100%;max-height:86vh;overflow:auto;padding:20px;'
    +'font-family:\'IBM Plex Sans\',system-ui,sans-serif;color:#E6EBF0">'
    +'<h3 style="margin:0 0 4px;font-family:\'Bebas Neue\',sans-serif;letter-spacing:1px;'
    +'font-size:21px;color:#29ABE2">Link '+esc(S.setup.quoteNo)+' to an MM number</h3>'
    +'<p style="font-size:12.5px;line-height:1.7;opacity:.8;margin:0 0 12px">'
    +'<b style="color:#29ABE2">'+R(c.value)+'</b> becomes that job’s quoted value, with '
    +R(c.material)+' material, '+R(c.labour)+' labour, '
    +(Math.round(c.hours)).toLocaleString('en-ZA')+' hours and '
    +(c.kg/1000).toFixed(1)+' t alongside it.</p>'
    +'<input id="estMMq" placeholder="Search MM number, client or description" '
    +'style="width:100%;box-sizing:border-box;padding:9px 11px;margin-bottom:10px;'
    +'background:#0E1319;border:1px solid #232B35;border-radius:6px;color:#E6EBF0;'
    +'font-family:inherit;font-size:13px">'
    +'<div id="estMMlist">'+(rows||'<p style=\'opacity:.6\'>Nothing open on the Order Book or in New Business.</p>')+'</div>'
    +'<div style="display:flex;justify-content:flex-end;margin-top:14px">'
    +'<button class="btn btn-g" id="estMMx">Cancel</button></div></div>';
  document.body.appendChild(ov);

  ov.addEventListener('click',function(ev){
    if(ev.target===ov||ev.target.id==='estMMx'){ov.remove();return;}
    var b=ev.target.closest&&ev.target.closest('.estMM');
    if(b&&!b.disabled){var mm=b.getAttribute('data-mm');
      var src=b.getAttribute('data-src')||'order';ov.remove();doLink(mm,src);}
  });
  var q=document.getElementById('estMMq');
  q.addEventListener('input',function(){
    var v=this.value.toLowerCase();
    Array.prototype.forEach.call(document.querySelectorAll('#estMMlist .estMM'),function(b){
      b.style.display=(!v||b.textContent.toLowerCase().indexOf(v)>=0)?'':'none';});});
  setTimeout(function(){q.focus();},40);
}

function doLink(mm,src){
  var S=A().S(),c=carry();
  src=(src==='lead')?'lead':'order';
  var patch={
    est_value:   Math.round(c.value*100)/100,
    est_material:Math.round(c.material*100)/100,
    est_labour:  Math.round(c.labour*100)/100,
    est_hrs:     Math.round(c.hours*10)/10,
    est_kg:      Math.round(c.kg*10)/10,
    est_quote_no:S.setup.quoteNo
  };
  var table=(src==='lead')?'leads':'orders';
  var row=null;
  if(src==='lead'){
    row=(window.leads||[]).filter(function(x){return x.ref===mm;})[0];
    /* the quoted value on a lead lives in its own column, which is what the
       pipeline figure and the overdue-quote count are read from */
    patch.quote_val=patch.est_value;
    /* Lead becomes Quoted, because a quote now exists for it. A lead already
       Quoted or Won is left where it is: linking a revised quote to a job
       already won should not drag it backwards. */
    if(!row||row.status==='Lead')patch.status='Quoted';
  }else{
    row=(window.orders||[]).filter(function(x){return x.ref===mm;})[0];
  }
  if(!window.dbPatch){if(window.toast)window.toast('Not connected');return;}
  var was=row?{no:row.est_quote_no||'',value:+row.est_value||0}:null,re=!!S.mmPending;
  window.dbPatch(table,'ref=eq.'+encodeURIComponent(mm),patch).then(function(r){
    if(!r||!r.length)throw new Error(mm+' was not found in the database');
    S.mmRef=mm;S.mmPending=false;S.mmLock=A().WF().lock();
    if(re&&was)S.mmHist=(S.mmHist||[]).concat([{no:was.no,value:was.value,at:new Date().toISOString()}]);
    if(window.logAudit)window.logAudit(re?'relinked quote':'linked quote',src,mm,
      (re&&was?was.no+' R'+was.value.toFixed(2)+' → ':'')+S.setup.quoteNo+' R'+patch.est_value.toFixed(2));
    S.mmLinkedBy=(window.cUser&&window.cUser.name)||'';
    S.mmLinkedAt=new Date().toISOString();
    A().save();
    return A().saveQuote();
  }).then(function(){
    if(row)Object.keys(patch).forEach(function(k){row[k]=patch[k];});
    /* the register on screen behind the estimator has just changed */
    try{
      if(src==='lead'&&window.fLeads&&document.getElementById('ltb'))window.fLeads();
      if(src==='order'&&window.fOrders&&document.getElementById('otb'))window.fOrders();
    }catch(e){}
    /* the MM number goes into the quote number itself, so a saved quote says
       which job it belongs to without anybody having to open it. The original
       is kept so the link can be undone cleanly. */
    if(String(S.setup.quoteNo||'').indexOf(mm)<0){
      S.mmQuoteBase=S.setup.quoteNo;
      S.setup.quoteNo=S.setup.quoteNo+' \u00b7 '+mm;
    }
    A().save();A().saveQuote();A().renderAll();
    if(window.toast)window.toast(S.setup.quoteNo+' linked to '+mm
      +(patch.status==='Quoted'?' \u00b7 '+mm+' moved to Quoted':''));
    refreshLink();
  }).catch(function(e){
    if(window.toast)window.toast('Could not link: '+(e.message||e));
  });
}

window.EST_LINK={state:linkState,carry:carry,refresh:refreshLink,open:openPicker};

window.EST={mount:mount,show:show,hide:hide,booted:function(){return booted;}};

})();
