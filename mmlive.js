/* MM live: chat, to-dos and photos, shared by the app (mmapp.html) and the Platform.
   On the Platform it adds a Photos button to the menu. It uses the Platform's own
   database functions, people and rights, and adds no rules of its own to them. */
window.MML = (() => {
'use strict';
const B = 'app-photos', low = (v) => String(v || '').trim().toLowerCase(), uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16));
const M = { msgs: [], tasks: [], photos: [], roles: {}, out: [], missing: false, error: '', at: 0, subs: [] };
let user = '', gen = 0, busy = null, sending = null, cur = { msgs: '', photos: '', tasks: '' };
const me = () => low(cUser && (cUser.u || cUser.euid)), myName = () => (cUser && cUser.name) || 'Unknown';
const ids = () => cUser ? [cUser.u, cUser.euid, cUser.email, cUser.name].map(low).filter(Boolean) : [];
const isMe = (v) => ids().includes(low(v));
const FIXED = { buyer: 'Buyer', qc: 'QC supervisor', safety: 'Safety officer' };
const label = (k) => k === 'all' ? 'Everyone' : FIXED[k] || (k.startsWith('bu:') ? k.slice(3) + ' team' : k.startsWith('hod:') ? k.slice(4) + ' HOD' : k.slice(k.indexOf(':') + 1));
const isRole = (k) => !!FIXED[k] || k.startsWith('hod:'), holders = (k) => (M.roles[k] || []);
const scoped = () => { try { return buScoped(); } catch { return false; } };
/* something for a role that nobody holds yet goes to Tian, so it is never lost */
const mine = (k) => k === 'all' ? true : k.startsWith('p:') ? isMe(k.slice(2)) : k.startsWith('bu:') ? (scoped() && inMyBUs(k.slice(3))) || holders('hod:' + k.slice(3)).some((p) => isMe(p.id)) : isRole(k) ? (holders(k).length ? holders(k).some((p) => isMe(p.id)) : me() === 'tian') : false;
const forMe = (L) => (L || []).some(mine);
const sees = (x) => !scoped() || !x.bu || inMyBUs(x.bu) || isMe(x.by_id) || forMe(x.to_list);
const people = () => { const L = new Map(); try { USERS.forEach((u) => L.set(low(u.u), u.name)); } catch {} try { eusers.forEach((e) => { if (e.active !== false && e.name && !(e.login && L.has(low(e.login)))) L.set(low(e.id), e.name); }); } catch {} return [...L].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)); };
/* the waiting list is kept on this device, separately for each person */
const box = (mode, f) => new Promise((ok, no) => { const q = indexedDB.open('mm-app', 1); q.onupgradeneeded = () => q.result.createObjectStore('s'); q.onerror = () => no(q.error); q.onsuccess = () => { const d = q.result, x = d.transaction('s', mode), y = f(x.objectStore('s')); x.oncomplete = () => { ok(y.result); d.close(); }; x.onerror = x.onabort = () => { no(x.error); d.close(); }; }; });
const keep = () => { const k = 'out:' + user, v = M.out; return box('readwrite', (o) => o.put(v, k)); };
const tell = () => M.subs.forEach((f) => { try { f(); } catch (e) { console.warn('MM live:', e); } });
const put = (L, rows) => { const m = new Map(L.map((x) => [x.id, x])); rows.forEach((r) => m.set(r.id, r)); return [...m.values()]; };
const since = (v) => encodeURIComponent(new Date(new Date(v) - 10000).toISOString());
const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
const isMissing = (e) => /could not find the table|does not exist|schema cache/i.test((e && e.message) || '');
const noNet = (e) => navigator.onLine === false || (e instanceof TypeError) || /failed to fetch|network|load failed/i.test((e && e.message) || '');
async function sync() {
  if (!cUser) return; if (busy) return busy;
  const g = gen;
  busy = (async () => {
    try {
      const [m, p, t, r] = await Promise.all([dbGetAll('app_messages', 'created_at=gte.' + since(cur.msgs || ago(60))), dbGetAll('app_photos', 'created_at=gte.' + since(cur.photos || ago(180))), dbGetAll('app_tasks', cur.tasks ? 'updated_at=gte.' + since(cur.tasks) : 'or=(done_at.is.null,updated_at.gte.' + since(ago(30)) + ')'), dbGetAll("app_roles")]);
      if (g !== gen) return;
      const top = (L, k, was) => L.reduce((a, x) => (x[k] > a ? x[k] : a), was);
      M.msgs = put(M.msgs, m); M.photos = put(M.photos, p); M.tasks = put(M.tasks, t); M.roles = Object.fromEntries(r.map((x) => [x.key, Array.isArray(x.people) ? x.people : []]));
      cur = { msgs: top(m, 'created_at', cur.msgs), photos: top(p, 'created_at', cur.photos), tasks: top(t, 'updated_at', cur.tasks) };
      M.missing = false; M.error = ''; M.at = Date.now();
    } catch (e) { if (g !== gen) return; M.missing = isMissing(e); M.error = M.missing ? '' : noNet(e) ? 'No connection' : (e && e.message) || 'Could not update'; }
    finally { if (g === gen) { busy = null; tell(); } }
  })();
  return busy;
}
const toBlob = (u) => { const [h, d] = u.split(','), s = atob(d), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new Blob([a], { type: (h.match(/data:([^;]+)/) || [])[1] || 'image/jpeg' }); };
async function upload(path, src) {
  const r = await fetch(SB + '/storage/v1/object/' + B + '/' + path, { method: 'POST', headers: { ...RHDRS, 'Content-Type': 'image/jpeg' }, body: toBlob(src) });
  if (r.ok) return; const t = await r.text(); if (r.status === 409 || /duplicate|already exists/i.test(t)) return;
  throw new Error(/bucket not found/i.test(t) ? 'The photo store is not switched on yet' : 'The photo could not be sent (' + r.status + ')');
}
/* Every item has its own fixed number, so sending twice can never make two. */
async function flush() {
  if (!cUser || !M.out.length) return; if (sending) return sending;
  const g = gen;
  sending = (async () => {
    for (const k of [...M.out]) {
      if (g !== gen) return;
      try {
        for (const [i, p] of (k.paths || []).entries()) { await upload(p, k.pics[i]); if (g !== gen) return; }
        for (const [t, b] of k.rows) { try { await dbPost(t, b); } catch (e) { if (!/duplicate key/i.test(e.message)) throw e; } if (g !== gen) return; }
        M.out = M.out.filter((x) => x.id !== k.id); await keep().catch(() => {});
      } catch (e) { if (g !== gen) return; k.error = noNet(e) ? '' : isMissing(e) ? 'Chat and photos are not switched on yet' : e.message; if (noNet(e)) break; }
    }
  })();
  try { await sending; } finally { sending = null; } if (g === gen) { tell(); await sync(); }
}
async function add(k) { M.out = [...M.out, k]; let safe = true; try { await keep(); } catch { safe = false; } tell(); flush(); return safe; }
const who = () => ({ by_id: me(), by_name: myName() });
const say = (thread, body, o = {}) => { const id = uuid(), rows = [], task = o.to && o.to.length ? uuid() : null; if (task) rows.push(['app_tasks', { id: task, body, ref: o.ref || '', thread, bu: o.bu || '', to_list: o.to, ...who() }]); rows.push(['app_messages', { id, thread, body, bu: o.bu || '', refs: o.ref ? [o.ref] : [], task_id: task, ...who() }]); return add({ id, at: new Date().toISOString(), rows }); };
const sendPhotos = (k) => { const id = uuid(), at = new Date().toISOString(), paths = k.pics.map((_, n) => at.slice(0, 7) + '/' + id + '-' + n + '.jpg'), base = { ref: k.ref || '', bu: k.bu || '', to_list: k.to, ...who() }, text = k.cat + ': ' + k.note;
  const rows = [['app_photos', { id, taken_at: at, cat: k.cat, note: k.note, paths, must: !!k.must, ...base }]]; if (k.must) rows.push(['app_tasks', { id, body: text, photo_id: id, thread: '', ...base }]);
  const th = [...new Set([...k.to.filter((x) => x === 'all' || x.startsWith('bu:')), ...(k.ref ? ['job:' + k.ref] : [])])]; th.forEach((t) => rows.push(['app_messages', { id: uuid(), thread: t, body: text, bu: t === 'all' ? '' : t.startsWith('bu:') ? t.slice(3) : k.bu || '', refs: k.ref ? [k.ref] : [], photo_id: id, task_id: k.must ? id : null, ...who() }]));
  return add({ id, at, pics: k.pics, paths, cat: k.cat, ref: k.ref, rows }); };
async function done(id, yes) { const r = await dbPatch('app_tasks', 'id=eq.' + encodeURIComponent(id), yes ? { done_at: new Date().toISOString(), done_by: myName() } : { done_at: null, done_by: null }); if (!r || !r.length) throw new Error('That to-do could not be found'); M.tasks = put(M.tasks, r); tell(); }
async function setRole(key, L) { await dbUpsert('app_roles', { key, people: L }, 'key'); M.roles = { ...M.roles, [key]: L }; tell(); }
/* what is on the server, with what is still waiting on this device */
const all = (k) => { const t = { msgs: 'app_messages', tasks: 'app_tasks', photos: 'app_photos' }[k], S = new Set(M[k].map((x) => x.id)), W = M.out.flatMap((o) => o.rows.filter((r) => r[0] === t && !S.has(r[1].id)).map((r) => ({ done_at: null, created_at: o.at, ...r[1], waiting: 1, pics: o.pics }))); return [...M[k], ...W].filter(sees).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))); };
const urls = new Map();
const src = (path) => { if (!urls.has(path)) { const e = { url: '', fail: false }; urls.set(path, e); e.p = fetch(SB + '/storage/v1/object/authenticated/' + B + '/' + path, { headers: RHDRS }).then((r) => { if (!r.ok) throw 0; return r.blob(); }).then((b) => { e.url = URL.createObjectURL(b); tell(); }).catch(() => { urls.delete(path); }); } return urls.get(path).url; };
const pic = (x, n = 0) => (x.waiting && x.pics ? x.pics[n] : src(x.paths[n])) || '';
async function start() { const k = me(); if (!k) return; if (user !== k) { stop(); user = k; const g = gen; let o = []; try { o = (await box('readonly', (s) => s.get('out:' + k))) || []; } catch {} if (g !== gen) return; M.out = [...o, ...M.out]; } await sync(); flush(); }
function stop() { gen++; user = ''; busy = sending = null; cur = { msgs: '', photos: '', tasks: '' }; Object.assign(M, { msgs: [], tasks: [], photos: [], roles: {}, out: [], missing: false, error: '', at: 0 }); urls.forEach((e) => e.url && URL.revokeObjectURL(e.url)); urls.clear(); }
setInterval(() => { if (user && cUser && !document.hidden) { sync(); flush(); } }, 12000);
addEventListener('online', () => { if (user) flush(); });
const _lo = window.logout; window.logout = function () { stop(); return _lo.apply(this, arguments); };
return Object.assign(M, { me, myName, isMe, label, isRole, holders, mine, forMe, sees, people, sync, flush, say, sendPhotos, done, setRole, all, pic, start, stop, box, FIXED, low });
})();

/* ── the Photos page on the Platform ───────────────────────────────────── */
(() => {
'use strict';
if (window.MMAPP) return;                                     /* the app has its own screens */
const nav = document.getElementById('nav'); if (!nav) return;
const L = window.MML, css = document.createElement('style');
css.textContent = '#mmPh{position:fixed;inset:0;z-index:950;background:#f5f7f9;color:#2f3032;font:15px/1.45 "DM Sans",system-ui,sans-serif;display:flex;flex-direction:column}#mmPh header{display:flex;flex-wrap:wrap;gap:10px;align-items:center;background:#2b99d4;color:#fff;padding:12px 20px}#mmPh h2{margin:0;flex:1;font-size:22px}#mmPh button,#mmPh select,#mmPh input{font:600 15px "DM Sans",system-ui,sans-serif;min-height:40px;border-radius:8px;border:1px solid #c9ced4;background:#fff;color:#2f3032;padding:0 13px}#mmPh button{cursor:pointer}#mmPh .bar{display:flex;flex-wrap:wrap;gap:10px;padding:14px 20px}#mmPh .g{flex:1;min-height:0;overflow-y:auto;padding:0 20px 24px;display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px;align-content:start}#mmPh .c{padding:0;text-align:left;overflow:hidden;min-height:0;display:flex;flex-direction:column;font-weight:400}#mmPh .c img,#mmPh .c .w{width:100%;height:150px;object-fit:cover;background:#dfe4e8;display:block}#mmPh .c span{display:block;padding:10px 12px 12px}#mmPh .c b,#mmPh .c small{display:block}#mmPh .c small{font-size:14px;color:#50555a}#mmPh small.t{color:#a8231b;font-weight:700}#mmPh small.d{color:#1d6b3a;font-weight:700}#mmPh .one{flex:1;min-height:0;overflow-y:auto;padding:20px;display:grid;grid-template-columns:minmax(0,2fr) minmax(260px,1fr);gap:20px;align-content:start}#mmPh .one img{width:100%;max-height:76vh;object-fit:contain;background:#2f3032;border-radius:10px;margin-bottom:12px}#mmPh dl{display:grid;grid-template-columns:auto 1fr;gap:8px 14px;margin:14px 0}#mmPh dt{color:#50555a}#mmPh dd{margin:0;font-weight:600}#mmPh .p{background:#1b6f9f;color:#fff;border:0}#mmPh :focus-visible{outline:3px solid #174a68;outline-offset:2px}@media(max-width:760px){#mmPh .one{grid-template-columns:1fr}}';
document.head.append(css);
const b = document.createElement('button'); b.className = 'nbtn'; b.id = 'mmPhBtn'; b.innerHTML = '<span class="npip"></span><svg class="nic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h4l2-3h4l2 3h4v12H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"/></svg>Photos'; nav.append(b);
let el = null, one = '', f = { cat: '', st: '', q: '' }, drawn = '';
const E = (s) => esc(s), at = (v) => new Date(v).toLocaleString('en-ZA', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const task = (x) => x.must ? L.all('tasks').find((t) => t.id === x.id) : null;
const state = (x) => { const t = task(x); return !x.must ? ['', 'For information'] : t && t.done_at ? ['d', 'Completed' + (t.done_by ? ' by ' + t.done_by : '')] : ['t', 'To do']; };
function draw(force) {
  if (!el) return; let h;
  const P = L.all('photos').filter((x) => !x.waiting).reverse(), x = one && P.find((y) => y.id === one);
  if (x) { const o = x.ref && findOrder(x.ref), s = state(x); h = '<div class="one"><div>' + x.paths.map((_, n) => '<img alt="' + E(x.cat) + '" src="' + L.pic(x, n) + '">').join('') + '</div><div><button data-a="list">Back to all photos</button><h3 style="font-size:22px;margin:18px 0 4px">' + E(x.cat) + '</h3><p style="font-size:17px;margin:0">' + E(x.note) + '</p><dl><dt>Job</dt><dd>' + E(x.ref ? x.ref + (o ? ', ' + (o.type || o.descr || '') : '') : 'Not for a job') + '</dd>' + (o ? '<dt>Client</dt><dd>' + E(o.client || '') + '</dd>' : '') + (x.bu ? '<dt>Business unit</dt><dd>' + E(x.bu) + '</dd>' : '') + '<dt>Sent by</dt><dd>' + E(x.by_name) + '</dd><dt>Taken</dt><dd>' + at(x.taken_at || x.created_at) + '</dd><dt>Sent to</dt><dd>' + E(x.to_list.map(L.label).join(', ')) + '</dd><dt>Status</dt><dd>' + E(s[1]) + '</dd></dl>' + (x.must ? '<button class="p" data-a="done">' + (s[0] === 'd' ? 'Open again' : 'Mark complete') + '</button> ' : '') + (o && accMay('job') ? '<button data-a="job">Open the job</button>' : '') + '</div></div>'; }
  else { const q = f.q.trim().toLowerCase(), G = P.filter((y) => (!f.cat || y.cat === f.cat) && (!f.st || (f.st === 'todo' ? state(y)[0] === 't' : state(y)[0] === 'd')) && (!q || [y.ref, y.note, y.by_name, y.bu, (findOrder(y.ref) || {}).client].join(' ').toLowerCase().includes(q)));
    h = L.missing ? '<div class="g"><p>Photos are not switched on yet. Run 1_app_tables.sql in Supabase.</p></div>' : '<div class="g">' + (G.length ? G.slice(0, 200).map((y) => { const s = state(y), u = L.pic(y); return '<button class="c" data-o="' + E(y.id) + '">' + (u ? '<img alt="" src="' + u + '">' : '<i class="w"></i>') + '<span><b>' + E(y.cat) + (y.paths.length > 1 ? ' (' + y.paths.length + ')' : '') + '</b><small>' + E(y.ref || 'No job') + '</small><small>' + E(y.by_name) + ', ' + at(y.taken_at || y.created_at) + '</small><small class="' + s[0] + '">' + E(s[1]) + '</small></span></button>'; }).join('') : '<p>' + (L.at ? 'No photos here yet.' : L.error || 'Loading…') + '</p>') + '</div>'; }
  if (!force && h === drawn) return; drawn = h; const old = el.querySelector('.g,.one'), y = old && !force ? old.scrollTop : 0; if (old) old.remove(); el.insertAdjacentHTML('beforeend', h); el.querySelector('.g,.one').scrollTop = y; el.querySelector('.bar').style.display = x ? 'none' : ''; 
}
const close = () => { if (el) el.remove(); el = null; one = ''; };
function open() {
  close(); f = { cat: '', st: '', q: '' }; el = document.createElement('section'); el.id = 'mmPh'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Photos');
  const cats = ['Pump repair', 'Motor repair', 'Quality check', 'Re-work', 'Delivery loaded', 'Goods received', 'Safety issue', 'General finding'];
  el.innerHTML = '<header><h2>Photos</h2><button data-a="close">Close</button></header><div class="bar"><input id="mmPhQ" aria-label="Search photos" placeholder="MM number, client or note" style="flex:1 1 220px"><select id="mmPhC" aria-label="Type"><option value="">All types</option>' + cats.map((c) => '<option>' + c + '</option>').join('') + '</select><select id="mmPhS" aria-label="Status"><option value="">Any status</option><option value="todo">To do</option><option value="done">Completed</option></select></div>';
  document.body.append(el); draw(true); L.start();
  el.addEventListener('input', (e) => { const k = { mmPhQ: 'q', mmPhC: 'cat', mmPhS: 'st' }[e.target.id]; if (k) { f[k] = e.target.value; draw(true); } });
  el.addEventListener('click', (e) => { const t = e.target.closest('[data-a],[data-o]'); if (!t) return; if (t.dataset.o) { one = t.dataset.o; return draw(true); } const a = t.dataset.a, x = L.all('photos').find((y) => y.id === one);
    if (a === 'close') close(); else if (a === 'list') { one = ''; draw(true); } else if (a === 'job') { const r = x.ref; close(); openJob(r, accMay('orders') ? 'orders' : 'wip'); }
    else if (a === 'done') { t.disabled = true; L.done(x.id, state(x)[0] !== 'd').catch((er) => { toast(er.message, 'e'); t.disabled = false; }); } });
  el.querySelector('[data-a=close]').focus();
}
b.addEventListener('click', (e) => { e.stopImmediatePropagation(); open(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && el) one ? (one = '', draw(true)) : close(); });
L.subs.push(() => draw());
const _l = window.logout; window.logout = function () { close(); return _l.apply(this, arguments); };
if (location.hash === '#photos') { const w = setInterval(() => { if (cUser && accReady) { clearInterval(w); open(); } }, 300); }
})();
