'use strict';
{
const KEY = 'calorie-tracker-v1';
const BASE = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const SUPS = [['Creatine', '5 g'], ['Vitamin D', '1,000 IU'], ['Omega-3', '1 capsule'], ['Magnesium', '200 mg'], ['Multivitamin', '1 tablet']];
const TABS = {
  Today: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
  Week: 'M5 20v-7M12 20V4M19 20v-11',
  Workout: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12',
  Goals: 'M5 21V4h13l-3 4 3 4H5',
};
const PLUS = 'M12 5v14M5 12h14';

const $ = i => document.getElementById(i);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const n = x => Math.round(x).toLocaleString('en-US');
const num = v => { const x = parseFloat(String(v).replace(',', '.')); return Number.isFinite(x) && x >= 0 ? x : 0; };
const ic = (d, z = 24) => `<svg width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

/* ---------- dates: always the phone's local day ---------- */
const keyOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateOf = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const shift = (k, by) => { const d = dateOf(k); d.setDate(d.getDate() + by); return keyOf(d); };
const today = () => keyOf(new Date());

/* ---------- saved data ----------
   {v, goal:{k,p,c,f}, base:[4 names], foods:[own foods], codes:{barcode: food}, days:{'YYYY-MM-DD':{meals:[{n,c,extra}], log:[{f,m,q,s}], sup:[{n,d}]}},
    tpl:[{n, ex:[{n,sets,j}]}], work:[{id:'YYYY-MM-DDTHH:MM:SS', n, min, note, s, ex:[{n,t,j,note, sets:[[lb,reps]]}]}] newest first, live: the workout in progress or null}
   In an exercise, t means timed (seconds instead of reps) and j means superset with the next one.
   A food is [name, serving, calories, protein, carbs, fat]; each log entry keeps its own copy. s marks an imported entry. */
const text = (v, max) => String(v ?? '').slice(0, max);
const cleanFood = f => Array.isArray(f) && f[0] ? [text(f[0], 80), text(f[1], 40) || '1 serving', num(f[2]), num(f[3]), num(f[4]), num(f[5])] : null;
const cleanEx = (e, sets) => ({ n: text(e.n, 60).trim(), ...(e.t ? { t: 1 } : {}), ...(e.j ? { j: 1 } : {}), ...(e.note ? { note: text(e.note, 300) } : {}), sets });
const list = x => Array.isArray(x) ? x : [];
function cleanWork(r, out) {
  const named = x => x && text(x.n, 60).trim(), blank = v => v == null ? null : num(v);
  out.tpl = list(r.tpl).filter(named).map(x => ({ n: text(x.n, 60).trim(), ex: list(x.ex).filter(named).map(e => cleanEx(e, Math.min(20, Math.max(1, Math.floor(num(e.sets)))))) }));
  out.work = list(r.work).filter(x => named(x) && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(x.id)).map(x => ({
    id: x.id, n: text(x.n, 60).trim(), min: Math.round(num(x.min)), ...(x.note ? { note: text(x.note, 300) } : {}), ...(x.s ? { s: 1 } : {}),
    ex: list(x.ex).filter(named).map(e => cleanEx(e, list(e.sets).filter(Array.isArray).map(s => [num(s[0]), num(s[1])]).filter(s => s[1] > 0))).filter(e => e.sets.length),
  })).sort(newest);
  const l = r.live;
  if (named(l) && num(l.at)) out.live = {
    n: text(l.n, 60), at: num(l.at), last: num(l.last), rest: num(l.rest), ...(l.of ? { of: text(l.of, 19) } : {}),
    ex: list(l.ex).filter(named).map(e => cleanEx(e, list(e.sets).filter(Array.isArray).map(s => [blank(s[0]), blank(s[1]), s[2] ? 1 : 0]))),
  };
}
const newest = (a, b) => a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
function clean(r) {
  if (!r || typeof r !== 'object' || !r.days || typeof r.days !== 'object') throw new Error('Not a calorie tracker backup');
  const out = { v: 3, goal: { k: 3000, p: 195, c: 335, f: 98 }, base: BASE.map((b, i) => text(r.base?.[i], 30) || b), foods: [], codes: {}, days: {}, tpl: [], work: [], live: null };
  for (const k in out.goal) out.goal[k] = num(r.goal?.[k]) || out.goal[k];
  if (!r.v && out.goal.k === 2200) out.goal.k = 3000; // data from before v2 still on the old example goal
  const g = out.goal;
  if (!(r.v >= 3) && g.k === 3000 && g.p === 140 && g.c === 240 && g.f === 70) Object.assign(g, { p: 195, c: 335, f: 98 }); // same balance, scaled to 3,000
  if (Array.isArray(r.foods)) out.foods = r.foods.map(cleanFood).filter(Boolean);
  for (const [k, f] of Object.entries(r.codes || {})) if (/^\d{8,13}$/.test(k) && cleanFood(f)) out.codes[k] = cleanFood(f);
  for (const [k, d] of Object.entries(r.days)) {
    if (!/^\d{4}-\d\d-\d\d$/.test(k) || !Array.isArray(d?.meals) || !d.meals.length) continue;
    const meals = d.meals.map(m => ({ n: text(m?.n, 30) || 'Meal', c: Math.min(5, Math.floor(num(m?.c))), ...(m?.extra ? { extra: 1 } : {}) }));
    out.days[k] = {
      meals,
      log: (Array.isArray(d.log) ? d.log : []).map(e => ({ f: cleanFood(e?.f), m: Math.min(meals.length - 1, Math.floor(num(e?.m))), q: num(e?.q) || 1, ...(e?.s ? { s: 1 } : {}) })).filter(e => e.f),
      sup: (Array.isArray(d.sup) ? d.sup : []).filter(x => x?.n).map(x => ({ n: text(x.n, 40), d: text(x.d, 20) })),
    };
  }
  cleanWork(r, out);
  return out;
}
let S, problem = '', db = null, legacy = false;

/* Everything lives in IndexedDB, as one object in 'kv'. (A short-lived version also had a 'photos' store; it is left alone.)
   'legacy' means IndexedDB is unavailable, so the app falls back to localStorage. */
const openDB = () => new Promise((ok, no) => {
  const timer = setTimeout(() => no(new Error('timeout')), 8000);
  const q = indexedDB.open('calorie-tracker', 1);
  q.onupgradeneeded = () => { q.result.createObjectStore('kv'); };
  q.onsuccess = () => { clearTimeout(timer); q.result.onclose = () => { db = null; }; ok(q.result); };
  q.onerror = () => { clearTimeout(timer); no(q.error); };
});
// iOS can drop the connection while the app is in the background, so reconnect and retry once.
async function tx(stores, mode, fn) {
  for (let again = false; ; again = true) {
    try {
      db ??= await openDB();
      return await new Promise((ok, no) => {
        const x = db.transaction(stores, mode), q = fn(x);
        x.oncomplete = () => ok(q?.result);
        x.onabort = x.onerror = () => no(x.error || q?.error || new Error('aborted'));
      });
    } catch (e) {
      try { db?.close(); } catch {}
      db = null;
      if (again || e?.name === 'QuotaExceededError') throw e;
    }
  }
}
const readData = () => tx('kv', 'readonly', x => x.objectStore('kv').get('data'));
const channel = 'BroadcastChannel' in self ? new BroadcastChannel(KEY) : null;

async function save() {
  try {
    if (legacy) localStorage.setItem(KEY, JSON.stringify(S));
    else await tx('kv', 'readwrite', x => { x.objectStore('kv').put(S, 'data'); });
    channel?.postMessage('saved');
    return true;
  } catch { return false; }
}
/* Returns false when saved data exists but cannot be opened: the app then refuses to run on an older copy. */
async function load() {
  let old = null, moved = null, raw;
  try { old = localStorage.getItem(KEY); moved = localStorage.getItem(KEY + '-moved'); } catch {}
  try { raw = await readData(); }
  catch { if (moved) return false; legacy = true; }
  if (raw !== undefined) {
    try { S = clean(raw); }
    catch {
      await tx('kv', 'readwrite', x => x.objectStore('kv').put(raw, 'data-unreadable')).catch(() => {});
      problem = 'Saved data could not be read. Restore a backup from Goals.';
      S = clean({ days: {} });
      return true;
    }
    return true;
  }
  // First run on this storage: copy the localStorage data across, check it, and leave the original in place.
  try { S = clean(old ? JSON.parse(old) : { days: {} }); }
  catch {
    try { localStorage.setItem(KEY + '-unreadable', old); } catch {}
    problem = 'Saved data could not be read. Restore a backup from Goals.';
    S = clean({ days: {} });
  }
  if (moved && old) problem = 'Your latest data was missing, so an older copy was loaded. Restore a backup from Goals if you have one.';
  if (!legacy) {
    const ok = await save() && JSON.stringify(await readData().catch(() => null)) === JSON.stringify(S);
    if (ok) try { localStorage.setItem(KEY + '-moved', '1'); } catch {}
    else legacy = true;
  }
  return true;
}

let tab = 'Today', view = today(), seen = today(), cur = null, meal = 0, timer, back;
const dayAt = k => S.days[k] ?? { meals: S.base.map((b, c) => ({ n: b, c })), log: [], sup: [] };
const sum = (j, l) => l.reduce((a, e) => a + e.f[j] * e.q, 0);
const kcal = k => sum(2, dayAt(k).log);

/* Every change goes through here: apply, redraw, save, offer undo. */
async function commit(msg, fn) {
  const old = JSON.stringify(S);
  fn();
  close(); draw(true);
  const ok = await save();
  toast(ok ? msg : 'Could not save. Phone storage may be full or blocked.', ok && (() => { S = JSON.parse(old); if (page === 'live' && !S.live) page = ''; close(); draw(true); save().then(o => o || toast('Could not save.')); }));
}
const change = (msg, fn) => commit(msg, () => { const d = dayAt(view); fn(d); S.days[view] = d; });

/* ---------- screens ---------- */
function plate(d) {
  const k = sum(2, d.log), g = S.goal.k, C = 2 * Math.PI * 112, full = Math.max(g, k), word = k > g ? 'over' : 'left';
  let o = 0;
  const arcs = d.meals.map((x, m) => {
    const v = sum(2, d.log.filter(e => e.m === m)) / full * C;
    const r = v ? `<circle cx="140" cy="140" r="112" fill="none" stroke="var(--c${x.c})" stroke-width="20" stroke-dasharray="${Math.max(v - 3, 1)} ${C}" stroke-dashoffset="${-o}" transform="rotate(-90 140 140)"/>` : '';
    o += v; return r;
  }).join('');
  return `<svg id="plate" viewBox="0 0 280 280" role="img" aria-label="${n(Math.abs(g - k))} calories ${word}, ${n(k)} of ${n(g)} eaten"><circle cx="140" cy="146" r="132" fill="var(--rim)"/><circle cx="140" cy="140" r="132" fill="var(--plate)"/><circle cx="140" cy="140" r="112" fill="none" stroke="var(--line)" stroke-width="20"/>${arcs}<circle cx="140" cy="140" r="90" fill="none" stroke="var(--line)" stroke-width="2"/><g fill="var(--ink)" text-anchor="middle"><text x="140" y="142" font-size="54" font-weight="800">${n(Math.abs(g - k))}</text><text x="140" y="168" font-size="17" font-weight="600">calories ${word}</text><text x="140" y="190" font-size="15">${n(k)} of ${n(g)}</text></g></svg>`;
}
function allFoods() {
  // Recently logged first, then your own foods, the built-in list, and anything else ever logged.
  const key = f => f[0] + '|' + f[1], mine = [...S.foods, ...Object.values(S.codes)], fixed = new Map(mine.map(f => [key(f), f]).reverse());
  const out = new Map(), add = f => { const k = key(f); if (!out.has(k)) out.set(k, fixed.get(k) || f); }; // your corrected numbers win over old log entries
  for (const k of Object.keys(S.days).sort().reverse().slice(0, 30)) for (const e of [...S.days[k].log].reverse()) if (out.size < 12) add(e.f);
  mine.forEach(add); FOODS.forEach(add);
  for (const d of Object.values(S.days)) for (const e of d.log) add(e.f);
  return [...out.values()];
}
let shown = [];
function foodList(q) {
  q = q.toLowerCase().trim();
  shown = allFoods().filter(f => f[0].toLowerCase().includes(q));
  return shown.map((f, i) => `<button class="row" data-pick="${i}"><span>${esc(f[0])}<small>${esc(f[1])}</small></span><b>${n(f[2])}</b></button>`).join('') || '<p class="none" style="padding-top:16px">No match. Add it as your own food.</p>';
}
const macros = l => `${n(sum(3, l))} g protein, ${n(sum(4, l))} g carbs, ${n(sum(5, l))} g fat`;
const SCREENS = {
  Today() {
    const d = dayAt(view), g = S.goal, dt = dateOf(view), t = today();
    const title = view === t ? 'Today' : view === shift(t, -1) ? 'Yesterday' : dt.toLocaleDateString('en-US', { weekday: 'long' });
    return `<div class="top"><div class="days"><button data-day="-1" aria-label="Previous day">${ic('M15 5l-7 7 7 7')}</button><div class="when"><h1>${title}</h1><p>${dt.toLocaleDateString('en-US', { weekday: view < shift(t, -1) ? undefined : 'long', month: 'long', day: 'numeric', year: dt.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })}</p><input type="date" id="jump" aria-label="Go to a date" max="${t}" value="${view}"></div><button data-day="1" aria-label="Next day" ${view >= t ? 'disabled' : ''}>${ic('M9 5l7 7-7 7')}</button></div>${plate(d)}<div class="mac">${[['Protein', 3, g.p], ['Carbs', 4, g.c], ['Fat', 5, g.f]].map(([name, j, x]) => `<div><span>${name}</span><b>${n(sum(j, d.log))} / ${n(x)} g</b><div class="bar"><i style="width:${Math.min(100, sum(j, d.log) / x * 100)}%"></i></div></div>`).join('')}</div></div>` +
      (problem ? `<p class="note"><b>${esc(problem)}</b></p>` : '') +
      d.meals.map((x, m) => {
        const l = d.log.map((e, i) => [e, i]).filter(([e]) => e.m === m), a = l.map(z => z[0]);
        return `<section><div class="mh"><span class="dot" style="background:var(--c${x.c})"></span><button class="nm" data-meal="${m}" aria-label="Edit ${esc(x.n)}">${esc(x.n)}${a.length ? `<small>${macros(a)}</small>` : ''}</button><b>${n(sum(2, a))}</b><button class="plus" data-add="${m}" aria-label="Add food to ${esc(x.n)}">${ic(PLUS, 20)}</button></div>${l.map(([e, i]) => `<button class="row" data-edit="${i}"><span>${esc(e.f[0])}<small>${esc(amount(e))}</small></span><b>${n(e.f[2] * e.q)}</b></button>`).join('') || '<p class="none">Nothing logged yet</p>'}</section>`;
      }).join('') +
      `<section><button class="wide" data-newmeal>${ic(PLUS, 20)}Add meal</button></section><section><div class="mh"><h2>Supplements</h2></div>${d.sup.map((x, i) => `<button class="row" data-sup="${i}"><span>${esc(x.n)}</span><b>${esc(x.d)}</b></button>`).join('') || '<p class="none">None logged</p>'}<button class="wide" data-newsup style="margin-top:14px">${ic(PLUS, 20)}Log supplement</button></section>` +
      (S.work.some(w => w.id.startsWith(view)) ? `<section><div class="mh"><h2>Workouts</h2></div>${S.work.map((w, i) => w.id.startsWith(view) ? workRow(w, i) : '').join('')}</section>` : '');
  },
  Week() {
    const t = today(), ks = Array.from({ length: 7 }, (_, i) => shift(t, i - 6)), v = ks.map(kcal), full = v.slice(0, 6).filter(x => x > 0), mx = Math.max(...v, S.goal.k);
    const avg = full.length ? full.reduce((a, b) => a + b, 0) / full.length : 0;
    return `<div class="top"><h1>${avg ? n(avg) + ' a day' : 'This week'}</h1><p>${avg ? `Average over ${full.length} logged ${full.length > 1 ? 'days' : 'day'} before today` : 'Your average appears after your first full day'}</p><div class="wk">${ks.map((k, i) => `<button data-goto="${k}" class="${k === t ? 'now' : ''}" aria-label="${dateOf(k).toLocaleDateString('en-US', { weekday: 'long' })}, ${n(v[i])} calories">${v[i] ? n(v[i]) : '–'}<i style="height:${v[i] / mx * 180}px"></i>${dateOf(k).toLocaleDateString('en-US', { weekday: 'short' })}</button>`).join('')}</div></div><section><div class="fact"><span>Days within goal</span><b>${full.filter(x => x <= S.goal.k).length} of ${full.length}</b></div><div class="fact"><span>Highest day</span><b>${full.length ? n(Math.max(...full)) : '–'}</b></div><div class="fact"><span>Workouts, last 7 days</span><b>${S.work.filter(w => w.id.slice(0, 10) >= ks[0]).length}</b></div><div class="fact"><span>Daily goal</span><b>${n(S.goal.k)}</b></div></section><p class="note">Tap a day to open it.</p>`;
  },
  Workout() { return workScreen(); },
  Goals() {
    return `<div class="top"><h1>Daily goals</h1><p>These start as examples. Set your own.</p></div><section>${[['k', 'Calories'], ['p', 'Protein (g)'], ['c', 'Carbs (g)'], ['f', 'Fat (g)']].map(([k, t]) => `<label for="g${k}">${t}</label><input id="g${k}" data-goal="${k}" inputmode="numeric" value="${S.goal[k]}">`).join('')}</section><section><h2>Backup</h2><p class="none">Your data lives only on this phone. Deleting the app deletes it, so save a backup now and then.</p><button class="wide" data-export>Save a backup</button><button class="link" data-import>Restore from a backup</button><h2 style="margin-top:18px">Past history</h2><p class="none">Adds an import file made from your Cronometer or Strong history.</p><button class="wide" data-import>Import history</button></section>`;
  },
};
function draw(keep) {
  const y = $('main').scrollTop;
  $('main').innerHTML = SCREENS[tab]();
  $('main').scrollTop = keep ? y : 0;
  const b = t => `<button data-tab="${t}" ${tab === t ? 'aria-current="page"' : ''}>${ic(TABS[t])}${t}</button>`;
  $('nav').innerHTML = b('Today') + b('Workout') + `<button id="add" data-add="" aria-label="Add food">${ic(PLUS, 28)}</button>` + b('Week') + b('Goals');
}

/* ---------- sheets ---------- */
function open(h) {
  stopCam();
  if ($('shade').hidden) back = document.activeElement;
  $('sheet').innerHTML = h; $('shade').hidden = false; $('app').inert = true;
  $('sheet').scrollTop = 0; $('sheet').querySelector('button').focus();
}
function close() { stopCam(); $('shade').hidden = true; $('app').inert = false; if (back?.isConnected) back.focus(); }
const head = t => `<div class="sh"><h2 id="st">${esc(t)}</h2><button data-close>Close</button></div>`;
function guess() {
  const h = new Date().getHours(), c = h < 11 ? 0 : h < 15 ? 1 : h < 17 ? 3 : h < 22 ? 2 : 3;
  return Math.max(0, dayAt(view).meals.findIndex(m => m.c === c));
}
function searchSheet(m) {
  meal = m;
  open(head('Add to ' + dayAt(view).meals[m].n) + `<button class="wide" data-scan>${ic('M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M12 9v6M16 9v6', 20)}Scan barcode</button>` + `<input id="q" type="search" placeholder="Search foods" aria-label="Search foods"><div id="res">${foodList('')}</div><button class="go" data-own>Add your own food</button><p class="note" style="padding:14px 0 0">Built-in nutrition values are approximate. Scanned foods come from Open Food Facts, which anyone can edit, so check them against the label.</p>`);
}
const isOwn = f => [...S.foods, ...Object.values(S.codes)].some(x => x[0] === f[0] && x[1] === f[1]);
// Grams or ml in one serving, when the serving text says so: '39g', '1 can (355 ml)', '100 g cooked'.
const weigh = f => { const m = /(\d+(?:\.\d+)?)\s?(g|ml)\b/i.exec(f[1]); return m && +m[1] > 0 ? { w: +m[1], u: m[2].toLowerCase() } : null; };
const amount = e => { const w = weigh(e.f); return w && e.q * 2 % 1 ? `${Math.round(e.q * w.w * 10) / 10} ${w.u}` : `${e.q} × ${e.f[1]}`; };
function portionSheet() {
  const e = cur.e, isNew = cur.i == null, w = weigh(e.f);
  open(head(e.f[0]) + `<p class="none">One serving is ${esc(e.f[1])}</p><div class="step"><button class="plus" data-q="-.5" aria-label="Less">${ic('M5 12h14')}</button><input id="qty" inputmode="decimal" aria-label="Servings" value="${e.q}"><button class="plus" data-q=".5" aria-label="More">${ic(PLUS)}</button></div>${w ? `<label for="wt">Or enter the amount in ${w.u}</label><input id="wt" inputmode="decimal" value="${Math.round(e.q * w.w * 10) / 10}">` : ''}<p id="calc" style="text-align:center;margin-top:14px"></p><label for="ms">Meal</label><select id="ms">${dayAt(view).meals.map((x, i) => `<option value="${i}" ${i === e.m ? 'selected' : ''}>${esc(x.n)}</option>`).join('')}</select><button class="go" data-save>${isNew ? 'Add food' : 'Save'}</button>${cur.code ? '<button class="link" data-fix>Numbers look wrong? Edit them</button>' : ''}${isNew ? (isOwn(e.f) ? '<button class="link" data-delown>Delete from my foods</button>' : '') : '<button class="link" data-del>Remove</button>'}`);
  calc();
}
function calc() { const e = cur.e; $('calc').textContent = `${n(e.f[2] * e.q)} calories, ${macros([e])}`; }
const syncWeight = () => { const w = weigh(cur.e.f); if (w && $('wt')) $('wt').value = Math.round(cur.e.q * w.w * 10) / 10; };
let ownCode = null;
function ownSheet(f = ['', '', '', '', '', ''], code = null, why = '') {
  ownCode = code;
  open(head(code ? 'Enter from the label' : 'Your own food') + (why ? `<p class="none">${esc(why)}</p>` : '') + `<form id="own"><label for="on">Name</label><input id="on" required maxlength="60" value="${esc(f[0])}"><label for="os">Serving</label><input id="os" maxlength="40" placeholder="1 serving, or 30 g" value="${esc(f[1])}"><div class="two">${[['ok', 'Calories', 1], ['op', 'Protein (g)'], ['oc', 'Carbs (g)'], ['of', 'Fat (g)']].map(([i, t, need], j) => `<div><label for="${i}">${t}</label><input id="${i}" inputmode="decimal" value="${esc(f[j + 2] ?? '')}" ${need ? 'required' : ''}></div>`).join('')}</div><button class="go" type="submit">Continue</button></form>`);
}
function mealSheet(m) {
  const meals = dayAt(view).meals, x = meals[m]; cur = { m };
  const ideas = S.base.map(b => { let i = 2; while (meals.some(y => y.n === b + ' ' + i)) i++; return b + ' ' + i; });
  open(head(x ? 'Edit meal' : 'Add meal') + `<form id="mealf"><label for="mn">Meal name</label><input id="mn" required maxlength="30" value="${x ? esc(x.n) : ''}" placeholder="Lunch 2">${x ? '' : `<div class="chips">${ideas.map(f => `<button type="button" data-fill="${esc(f)}">${esc(f)}</button>`).join('')}</div>`}<button class="go" type="submit">${x ? 'Save' : 'Add meal'}</button></form>${x?.extra ? '<button class="link" data-delmeal>Remove meal and its foods</button>' : ''}`);
}
let picks = [];
function supSheet(i) {
  const x = dayAt(view).sup[i]; cur = { i };
  // Your own latest supplements and amounts come first.
  const m = new Map();
  for (const k of Object.keys(S.days).sort().reverse()) for (const y of S.days[k].sup) if (!m.has(y.n.toLowerCase())) m.set(y.n.toLowerCase(), [y.n, y.d]);
  for (const y of SUPS) if (!m.has(y[0].toLowerCase())) m.set(y[0].toLowerCase(), y);
  picks = [...m.values()].slice(0, 8);
  open(head(x ? 'Edit supplement' : 'Log supplement') + `${x ? '' : `<div class="chips">${picks.map((y, j) => `<button data-qs="${j}">${esc(y[0])}</button>`).join('')}</div>`}<form id="supf"><label for="sn">Supplement</label><input id="sn" required maxlength="40" value="${x ? esc(x.n) : ''}"><label for="sd">Amount</label><input id="sd" maxlength="20" value="${x ? esc(x.d) : ''}" placeholder="5 g"><button class="go" type="submit">${x ? 'Save' : 'Log it'}</button></form>${x ? '<button class="link" data-delsup>Remove</button>' : ''}`);
}
function toast(t, undo) {
  clearTimeout(timer);
  $('toast').innerHTML = `<span>${esc(t)}</span>${undo ? '<button>Undo</button>' : ''}`;
  $('toast').hidden = false;
  if (undo) $('toast').querySelector('button').onclick = () => { $('toast').hidden = true; undo(); };
  timer = setTimeout(() => { $('toast').hidden = true; }, 5000);
}

/* ---------- backup ---------- */
async function exportData() {
  const file = new File([JSON.stringify(S)], `calories-backup-${today()}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
$('file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const s = await f.text(); let data;
    try { data = JSON.parse(s); } catch { data = JSON.parse(s.split('\n', 1)[0]); } // backups with photos kept the data on line 1
    if (data.kind === 'workout-import') {
      const next = clean({ ...data, days: {} });
      cur = { next };
      return open(head('Import your workouts?') + `<p class="none">${n(next.work.length)} workouts and ${n(next.tpl.length)} templates. This is added to the app. Your food log and anything you logged here stay. Importing again replaces the earlier workout import.</p><button class="go" data-w="import">Import</button>`);
    }
    const next = clean(data), days = Object.keys(next.days).length;
    if (data.kind === 'calorie-tracker-import') {
      const entries = Object.values(next.days).reduce((a, d) => a + d.log.length, 0);
      cur = { next };
      return open(head('Import your history?') + `<p class="none">${n(entries)} entries over ${n(days)} days, and ${n(next.foods.length)} of your own foods. This is added to the app. What you logged here stays. Importing again replaces the earlier import.</p><button class="go" data-merge>Import</button>`);
    }
    cur = { next };
    open(head('Restore backup?') + `<p class="none">It has ${days} ${days === 1 ? 'day' : 'days'} of food and ${n(next.work.length)} ${next.work.length === 1 ? 'workout' : 'workouts'}. It replaces everything now in the app.</p><button class="go" data-restore>Replace my data</button>`);
  } catch { toast('That file is not a calorie tracker backup.'); }
});
async function restore(next) {
  const old = S;
  S = next;
  if (!await save()) { S = old; close(); draw(true); return toast('Could not restore that backup. Nothing was changed.'); }
  problem = ''; close(); tab = 'Today'; view = today(); draw();
  toast('Backup restored', () => { S = old; draw(); save(); });
}

/* Adds imported days and foods, matching meals by name. Entries from an earlier import are replaced, so nothing doubles. */
function merged(into, from) {
  const out = clean(JSON.parse(JSON.stringify(into))), low = s => s.toLowerCase();
  for (const d of Object.values(out.days)) d.log = d.log.filter(e => !e.s);
  for (const [k, d] of Object.entries(from.days)) {
    const day = out.days[k] ??= { meals: out.base.map((b, c) => ({ n: b, c })), log: [], sup: [] };
    const at = d.meals.map(m => {
      let i = day.meals.findIndex(x => low(x.n) === low(m.n));
      if (i < 0 && !m.extra) i = day.meals.findIndex(x => !x.extra && x.c === m.c);
      return i < 0 && d.log.some(e => d.meals[e.m] === m) ? day.meals.push({ n: m.n, c: m.c, extra: 1 }) - 1 : i;
    });
    day.log.push(...d.log.map(e => ({ ...e, m: at[e.m], s: 1 })));
    d.sup.forEach(x => { if (!day.sup.some(y => low(y.n) === low(x.n))) day.sup.push(x); });
  }
  const has = new Set(out.foods.map(f => f[0] + '|' + f[1]));
  out.foods.push(...from.foods.filter(f => !has.has(f[0] + '|' + f[1])));
  return out;
}
async function importHistory(from) {
  const old = S;
  S = merged(S, from);
  if (!await save()) { S = old; close(); return toast('Could not save the import. Nothing was changed.'); }
  close(); tab = 'Today'; view = today(); draw();
  toast('History imported', () => { S = old; draw(); save(); });
}

/* ---------- barcode scanning ----------
   The reader loads from a pinned, checksummed CDN file the first time it is used. Lookups go to Open Food Facts. */
const ZX = 'https://cdn.jsdelivr.net/npm/zxing-wasm@3.1.8/dist/';
const ZX_JS = 'sha384-5RIOo+KHGCciHLyK41mpTcVp0C18hMI2pg8subfa+P/npp/ZgenAbs7XO2F3ssSW', ZX_WASM = 'sha384-nVR4iHYN+CmOR22eXRL69Fh909X4GkUkpjYFX+dlINZpjUaWP+KFBsrBIVf0IslM';
let reader = null, cam = null;
function loadReader() {
  return reader ??= (async () => {
    const [bin] = await Promise.all([
      fetch(ZX + 'reader/zxing_reader.wasm', { integrity: ZX_WASM }).then(x => { if (!x.ok) throw new Error('wasm'); return x.arrayBuffer(); }),
      self.ZXingWASM || new Promise((ok, no) => {
        const s = Object.assign(document.createElement('script'), { src: ZX + 'iife/reader/index.js', integrity: ZX_JS, crossOrigin: 'anonymous', onload: ok, onerror: no });
        document.head.append(s);
      }),
    ]);
    await self.ZXingWASM.prepareZXingModule({ overrides: { wasmBinary: bin }, fireImmediately: true });
    return self.ZXingWASM;
  })().catch(e => { reader = null; throw e; });
}
function stopCam() {
  if (!cam) return;
  clearTimeout(cam.timer); cam.stream?.getTracks().forEach(x => x.stop()); cam = null;
}
const checkDigit = s => { let a = 0; for (let i = s.length - 2, w = 3; i >= 0; i--, w = 4 - w) a += s[i] * w; return (10 - a % 10) % 10 === +s.at(-1); };
function expandE(s) { // 8-digit UPC-E to the 12-digit number it stands for
  const d = s.slice(1, 7), z = +d[5];
  return s[0] + (z < 3 ? d.slice(0, 2) + z + '0000' + d.slice(2, 5) : z === 3 ? d.slice(0, 3) + '00000' + d.slice(3, 5) : z === 4 ? d.slice(0, 4) + '00000' + d[4] : d.slice(0, 5) + '0000' + z) + s[7];
}
function barcode(v, short) { // one spelling per product: 13 digits, or 8 for EAN-8; null if it is not a valid number
  let s = String(v).replace(/\D/g, '');
  if (s.length === 8 && /^[01]/.test(s) && (short || !checkDigit(s)) && checkDigit(expandE(s))) s = expandE(s);
  if (![8, 12, 13].includes(s.length) || !checkDigit(s)) return null;
  return s.length === 12 ? '0' + s : s;
}
const say = m => { if ($('scanmsg')) $('scanmsg').textContent = m; };
async function scanSheet() {
  open(head('Scan barcode') + `<div class="cam"><video id="video" playsinline muted></video><i></i></div><p id="scanmsg" class="none" role="status">Starting the camera</p><form id="codef"><label for="code">Or type the number under the barcode</label><div class="codes"><input id="code" inputmode="numeric" autocomplete="off" maxlength="20"><button type="submit">Look up</button></div></form>`);
  const me = cam = {}, video = $('video');
  const lib = loadReader(); lib.catch(() => {});
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('none');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
    if (cam !== me) return stream.getTracks().forEach(x => x.stop());
    me.stream = stream; video.srcObject = stream; await video.play();
  } catch (e) {
    if (cam === me) { video.parentNode.hidden = true; say(e.name === 'NotAllowedError' ? 'Camera access is off. Allow it for this app, or type the number below.' : 'The camera could not start. Type the number below.'); }
    return;
  }
  let zx;
  try { zx = await lib; } catch { if (cam === me) say('The scanner needs internet to load. Close this and try again when you are online.'); return; }
  if (cam !== me) return;
  say('Point at the barcode, about 6 inches away');
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); let last = '', turn = 0;
  const look = async () => {
    if (cam !== me) return;
    let next = 120;
    if (!me.busy && video.videoWidth) {
      const k = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
      c.width = video.videoWidth * k; c.height = video.videoHeight * k;
      const a = [0, .3, 0, -.3][turn++ % 4]; // every other look is turned, to catch a tilted package
      if (a) { g.translate(c.width / 2, c.height / 2); g.rotate(a); g.translate(-c.width / 2, -c.height / 2); }
      g.drawImage(video, 0, 0, c.width, c.height);
      const hit = (await zx.readBarcodes(g.getImageData(0, 0, c.width, c.height), { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true, maxNumberOfSymbols: 1 }).catch(() => []))[0];
      if (cam !== me) return;
      const code = hit?.text ? barcode(hit.text, hit.format === 'UPCE') : null;
      if (code && code === last) { last = ''; me.busy = true; await lookup(code); me.busy = false; next = 4000; } // two matching reads in a row
      else if (code) last = code;
    }
    if (cam === me) me.timer = setTimeout(look, next);
  };
  look();
}
async function lookup(code) {
  const sheet = $('scanmsg'), known = S.codes[code];
  if (known) return scanned(known, code);
  say('Looking up ' + code);
  let p;
  try {
    const x = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,serving_size,serving_quantity,nutriments`, { signal: AbortSignal.timeout(12000) });
    if (!x.ok && x.status !== 404) throw new Error(x.status);
    p = (await x.json()).product;
  } catch { if ($('scanmsg') === sheet) say('Could not reach the food database. Check your internet and try again.'); return; }
  if ($('scanmsg') !== sheet || $('shade').hidden) return; // closed while waiting
  const f = p && productFood(p);
  if (f && f[2] != null) scanned(f, code);
  else ownSheet(f || ['', '', '', '', '', ''], code, f ? 'This product has no calories listed. Copy them from the label.' : 'This product is not in the database yet. Copy it from the label once, and the app will remember the barcode.');
}
function productFood(p) {
  const u = p.nutriments || {}, q = parseFloat(p.serving_quantity), one = x => Math.round(x * 10) / 10;
  const brand = text(p.brands, 80).split(',')[0].trim(), title = text(p.product_name, 80).trim();
  const name = !title ? brand || 'Scanned food' : brand && !title.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${title}` : title;
  const per = (k, s) => { const v = s && u[k + '_serving'] != null ? u[k + '_serving'] : u[k + '_100g'] != null ? u[k + '_100g'] * (s ? q / 100 : 1) : null; return v == null || !Number.isFinite(+v) || v < 0 ? null : +v; };
  const s = q > 0 && !!p.serving_size, kj = per('energy', s), k = per('energy-kcal', s) ?? (kj == null ? null : kj / 4.184);
  return [name.slice(0, 80), s ? text(p.serving_size, 40) : '100 g', k == null ? null : Math.round(k), ...['proteins', 'carbohydrates', 'fat'].map(x => one(per(x, s) ?? 0))];
}
function scanned(f, code) {
  if ('vibrate' in navigator) navigator.vibrate(40);
  cur = { e: { f, m: meal, q: 1 }, code }; portionSheet();
}

/* ---------- workouts ---------- */
let page = '', every = false, typing = 0, audio = null;
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const lb = w => String(Math.round(w * 100) / 100);
const half = w => Math.round(w * 2) / 2; // tags like 110.1 and 185.2 count as the same weight as 110 and 185
const oneRep = ([w, r]) => r === 1 ? half(w) : r <= 12 ? half(w) * (1 + r / 30) : 0; // the estimate is not meaningful above 12 reps
const setText = (s, t) => t ? `${s[0] ? lb(s[0]) + ' lb, ' : ''}${s[1]} sec` : s[0] ? `${lb(s[0])} lb × ${s[1]}` : `${s[1]} reps`;
const plural = (x, w) => `${n(x)} ${w}${x === 1 ? '' : 's'}`;
const clock = ms => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
const stamp = d => `${keyOf(d)}T${[d.getHours(), d.getMinutes(), d.getSeconds()].map(x => String(x).padStart(2, '0')).join(':')}`;
const shortDate = id => { const d = dateOf(id.slice(0, 10)); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };
const ago = id => { const x = Math.round((dateOf(today()) - dateOf(id.slice(0, 10))) / 864e5); return x <= 0 ? 'today' : x === 1 ? 'yesterday' : x < 30 ? x + ' days ago' : shortDate(id); };
// Supersets get a bar on the left, in alternating colors so neighbours stay apart.
const joined = (ex, i) => {
  if (!(ex[i].j && i < ex.length - 1 || ex[i - 1]?.j)) return '';
  const nth = ex.slice(0, i + 1).filter((e, k) => e.j && !ex[k - 1]?.j).length;
  return nth % 2 ? 'ss' : 'ss alt';
};

// The most recent time this exercise was done, before the workout being edited if there is one.
function lastTime(name, before = '9') {
  for (const w of S.work) if (w.id < before) { const e = w.ex.find(e => same(e.n, name)); if (e) return { w, e }; }
  return null;
}
const isTimed = name => { const l = lastTime(name); return l ? !!l.e.t : /\b(plank|hold|hang)\b/i.test(name); };
// Bests: h heaviest, e estimated one-rep max, m most reps without weight (or longest time). Each is {v, s: the set, id}.
function addBest(b, e, id) {
  for (const s of e.sets) {
    const put = (k, v, tie = 0) => { if (v > 0 && (!b[k] || v > b[k].v || v === b[k].v && tie > b[k].tie)) b[k] = { v, tie, s, id }; };
    if (!e.t) { put('h', half(s[0]), s[1]); put('e', s[0] ? oneRep(s) : 0); }
    if (e.t || !s[0]) put('m', s[1]);
  }
  b.seen = 1; return b;
}
const bests = (name, before = '9') => S.work.reduce((b, w) => w.id < before ? w.ex.reduce((b, e) => same(e.n, name) ? addBest(b, e, w.id) : b, b) : b, {});
// Which records these sets broke. The first time you do an exercise sets the mark, so it does not count.
function broke(b, e) {
  if (!b?.seen) return [];
  const x = addBest({}, e, ''), up = k => x[k] && x[k].v > (b[k]?.v ?? 0) + .01;
  return [up('h') && 'Heaviest', up('e') && b.e && 'Best est. 1-rep max', up('m') && b.m && (e.t ? 'Longest' : 'Most reps')].filter(Boolean);
}
function allRecords() { // workout id -> {exercise index: records broken}
  const b = {}, out = {};
  for (const w of [...S.work].reverse()) {
    out[w.id] = {};
    w.ex.forEach((e, i) => { const k = e.n.toLowerCase(), r = broke(b[k], e); if (r.length) out[w.id][i] = r; });
    w.ex.forEach(e => addBest(b[e.n.toLowerCase()] ??= {}, e, w.id));
  }
  return out;
}
function exNames() {
  const c = new Map(), add = (x, v) => { const k = x.toLowerCase(), y = c.get(k); if (y) y[1] += v; else c.set(k, [x, v]); };
  for (const w of S.work) for (const e of w.ex) add(e.n, 1);
  for (const t of S.tpl) for (const e of t.ex) add(e.n, 0);
  return [...c.values()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
}

function workRow(w, i, rec) {
  const k = rec ? Object.keys(rec[w.id]).length : 0;
  return `<button class="row" data-w="open" data-i="${i}"><span>${esc(w.n)}<small>${shortDate(w.id)}, ${plural(w.ex.reduce((a, e) => a + e.sets.length, 0), 'set')}${w.min ? `, ${w.min} min` : ''}</small></span>${k ? `<b class="pr">${plural(k, 'PR')}</b>` : ''}</button>`;
}
function workScreen() {
  if (page === 'live' && S.live) return liveScreen();
  const backTo = `<button class="backb" data-w="home">${ic('M15 5l-7 7 7 7', 20)}Workouts</button>`;
  if (page === 'records') return `<div class="top">${backTo}<h1>Personal records</h1><p>Your heaviest set for each exercise</p></div><section><input id="rq" type="search" placeholder="Search exercises" aria-label="Search exercises"><div id="rres">${recordList('')}</div></section>`;
  const rec = allRecords(), week = S.work.filter(w => w.id.slice(0, 10) >= shift(today(), -6)).length, some = every ? S.work : S.work.slice(0, 8);
  return `<div class="top"><h1>Workouts</h1><p>${week ? plural(week, 'workout') + ' in the last 7 days' : S.work.length ? 'Last one: ' + ago(S.work[0].id) : 'Nothing logged yet'}</p></div>` +
    (S.live ? `<section><button class="go" style="margin:0" data-w="resume">${S.live.of ? 'Keep editing' : 'Resume'} ${esc(S.live.n)}</button></section>` : '') +
    `<section><div class="mh"><h2>Templates</h2><button class="plus" data-w="newtpl" aria-label="New template">${ic(PLUS, 20)}</button></div>${S.tpl.map((x, i) => { const l = S.work.find(w => same(w.n, x.n)); return `<button class="row" data-w="tpl" data-i="${i}"><span>${esc(x.n)}<small>${plural(x.ex.length, 'exercise')}${l ? ', last done ' + ago(l.id) : ''}</small></span>${ic('M9 5l7 7-7 7', 20)}</button>`; }).join('') || '<p class="none">No templates yet. Make one, or import your history from Goals.</p>'}<button class="wide" data-w="empty" style="margin-top:14px">Start an empty workout</button></section>` +
    `<section><button class="row" data-w="records"><span>Personal records<small>${plural(exNames().length, 'exercise')}</small></span>${ic('M9 5l7 7-7 7', 20)}</button></section>` +
    `<section><div class="mh"><h2>History</h2></div>${some.map((w, i) => workRow(w, i, rec)).join('') || '<p class="none">Finished workouts show up here</p>'}${S.work.length > some.length ? `<button class="link" data-w="all">Show all ${n(S.work.length)}</button>` : ''}</section>`;
}
function recordList(q) {
  q = q.toLowerCase().trim();
  return exNames().filter(x => x.toLowerCase().includes(q)).map(x => {
    const b = bests(x), top = b.h || b.m, t = isTimed(x);
    return `<button class="row" data-w="exercise" data-n="${esc(x)}"><span>${esc(x)}<small>${top ? shortDate(top.id) : 'Not done yet'}</small></span><b>${top ? setText(top.s, t) : ''}</b></button>`;
  }).join('') || '<p class="none" style="padding-top:16px">No exercises found</p>';
}
function exerciseSheet(name) {
  const b = bests(name), t = isTimed(name), fact = (k, l, v) => b[k] ? `<div class="fact"><span>${l}<small class="none" style="display:block;padding:0">${shortDate(b[k].id)}</small></span><b>${v(b[k])}</b></div>` : '';
  const past = S.work.flatMap(w => w.ex.filter(e => same(e.n, name)).map(e => [w, e]));
  open(head(name) + fact('h', 'Heaviest', x => setText(x.s, t)) + fact('e', 'Best estimated 1-rep max', x => n(x.v) + ' lb') + fact('m', t ? 'Longest' : 'Most reps without weight', x => setText(x.s, t)) +
    `<h2 style="margin-top:20px">History</h2>${past.slice(0, 20).map(([w, e]) => `<div class="row"><span>${shortDate(w.id)}<small>${e.sets.map(s => setText(s, e.t)).join(', ')}</small>${e.note ? `<small>${esc(e.note)}</small>` : ''}</span></div>`).join('') || '<p class="none">Not done yet</p>'}${past.length > 20 ? `<p class="none" style="padding-top:12px">Showing the latest 20 of ${n(past.length)}</p>` : ''}`);
}
function workSheet(i) {
  const w = S.work[i], rec = allRecords()[w.id], vol = w.ex.reduce((a, e) => a + (e.t ? 0 : e.sets.reduce((a, s) => a + s[0] * s[1], 0)), 0); cur = { i };
  open(head(w.n) + `<p class="none">${dateOf(w.id.slice(0, 10)).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}${w.min ? `, ${w.min} min` : ''}${vol ? `. ${n(vol)} lb lifted in total` : ''}</p>${w.note ? `<p class="none">${esc(w.note)}</p>` : ''}` +
    w.ex.map((e, j) => `<div class="row ${joined(w.ex, j)}"><span>${esc(e.n)}<small>${e.sets.map(s => setText(s, e.t)).join(', ')}</small>${e.note ? `<small>${esc(e.note)}</small>` : ''}${rec[j] ? `<small class="pr">PR: ${rec[j].join(', ')}</small>` : ''}</span></div>`).join('') +
    `<button class="go" data-w="editwork">Edit</button><button class="link" data-w="delwork">Delete workout</button>`);
}
function tplSheet(i) {
  const x = S.tpl[i], l = S.work.find(w => same(w.n, x.n)); cur = { ti: i };
  open(head(x.n) + `<p class="none">${l ? 'Last done ' + ago(l.id) : 'Not done yet'}</p>` + x.ex.map((e, j) => { const p = lastTime(e.n); return `<div class="row ${joined(x.ex, j)}"><span>${e.sets} × ${esc(e.n)}<small>${p ? 'Last: ' + p.e.sets.map(s => setText(s, p.e.t)).join(', ') : 'No history yet'}</small></span></div>`; }).join('') +
    `<button class="go" data-w="start">Start workout</button><button class="link" data-w="edittpl">Edit template</button>`);
}
function tplEdit() {
  const { t, ti } = cur, y = $('shade').hidden ? 0 : $('sheet').scrollTop;
  open(head(ti == null ? 'New template' : 'Edit template') + `<label for="tn">Name</label><input id="tn" maxlength="60" value="${esc(t.n)}" placeholder="Push Day">` +
    t.ex.map((e, i) => `<div class="tx ${joined(t.ex, i)}"><b>${esc(e.n)}</b><div class="tools"><button class="plus" data-w="sets" data-i="${i}" data-j="-1" aria-label="Fewer sets of ${esc(e.n)}">${ic('M5 12h14', 18)}</button><span>${plural(e.sets, 'set')}</span><button class="plus" data-w="sets" data-i="${i}" data-j="1" aria-label="More sets of ${esc(e.n)}">${ic(PLUS, 18)}</button><button class="plus" data-w="up" data-i="${i}" aria-label="Move ${esc(e.n)} up" ${i ? '' : 'disabled'}>${ic('M12 19V5M6 11l6-6 6 6', 18)}</button><button class="plus" data-w="drop" data-i="${i}" aria-label="Remove ${esc(e.n)}">${ic('M6 6l12 12M18 6L6 18', 18)}</button></div>${i < t.ex.length - 1 ? `<button class="mini" data-w="join" data-i="${i}" aria-pressed="${!!e.j}">${e.j ? 'Superset with next: on' : 'Superset with next: off'}</button>` : ''}</div>`).join('') +
    `<button class="wide" data-w="addex">${ic(PLUS, 20)}Add exercise</button><button class="go" data-w="savetpl">Save template</button>${ti == null ? '' : '<button class="link" data-w="deltpl">Delete template</button>'}`);
  $('sheet').scrollTop = y;
}
let found = [];
function exList(q) {
  q = q.trim(); found = exNames().filter(x => x.toLowerCase().includes(q.toLowerCase()));
  const fresh = q && !found.some(x => same(x, q)); if (fresh) found.unshift(q.slice(0, 60));
  return found.map((x, i) => `<button class="row" data-w="pickex" data-i="${i}"><span>${fresh && !i ? 'Add “' + esc(x) + '”' : esc(x)}</span></button>`).join('') || '<p class="none" style="padding-top:16px">Type an exercise name to add it</p>';
}
const exSheet = () => open(head('Add exercise') + `<input id="eq" type="search" maxlength="60" placeholder="Search or type a new one" aria-label="Exercise name"><div id="eres">${exList('')}</div>`);

/* The workout in progress. A set is [lb, reps, done]; null means not typed yet, so last time's number is shown in grey and used. */
const prior = (e, j) => { const p = lastTime(e.n, S.live.of)?.e.sets; return p ? p[Math.min(j, p.length - 1)] : null; };
function begin(name, ex) {
  if (S.live) { close(); return toast('Finish or discard your current workout first.'); }
  S.live = { n: name, at: Date.now(), last: 0, rest: 0, ex: ex.map(e => ({ n: e.n, ...(isTimed(e.n) ? { t: 1 } : {}), ...(e.j ? { j: 1 } : {}), ...(lastTime(e.n)?.e.note ? { note: lastTime(e.n).e.note } : {}), sets: Array.from({ length: e.sets }, () => [null, null, 0]) })) };
  $('toast').hidden = true; page = 'live'; tab = 'Workout'; close(); draw(); flush();
}
function liveScreen() {
  const L = S.live, b = L.ex.map(e => bests(e.n, L.of));
  return `<div class="top live"><div class="mh"><button class="backb" data-w="home" aria-label="Back to workouts">${ic('M15 5l-7 7 7 7', 20)}</button><div style="flex:1"><h1>${esc(L.n)}</h1><p id="el">${L.of ? 'Editing ' + shortDate(L.of) : ''}</p></div><button class="fin" data-w="finish">${L.of ? 'Save' : 'Finish'}</button></div><div id="rest" hidden><span></span><button data-w="more">+30 sec</button><button data-w="skip">Skip</button></div></div>` +
    L.ex.map((e, i) => {
      const r = broke(b[i], { ...e, sets: e.sets.filter(s => s[2]) });
      return `<section class="${joined(L.ex, i)}"><div class="mh"><button class="nm" data-w="exopt" data-i="${i}" aria-label="Options for ${esc(e.n)}">${esc(e.n)}${e.note ? `<small>${esc(e.note)}</small>` : ''}${r.length ? `<small class="pr">PR: ${r.join(', ')}</small>` : ''}</button><button class="plus" data-w="exopt" data-i="${i}" aria-label="Options for ${esc(e.n)}">${ic('M5 12h.01M12 12h.01M19 12h.01', 20)}</button></div><div class="set hd"><span>Set</span><span>Last time</span><span>lb</span><span>${e.t ? 'Sec' : 'Reps'}</span><span></span></div>` +
        e.sets.map((s, j) => { const p = prior(e, j), box = (k, l) => `<input data-set="${i}" data-j="${j}" data-k="${k}" inputmode="decimal" autocomplete="off" aria-label="${l}, set ${j + 1} of ${esc(e.n)}" value="${s[k] == null ? '' : lb(s[k])}" placeholder="${p ? lb(p[k]) : ''}">`; return `<div class="set ${s[2] ? 'done' : ''}"><b>${j + 1}</b><span>${p ? setText(p, e.t).replace(' lb', '') : '–'}</span>${box(0, 'Weight')}${box(1, e.t ? 'Seconds' : 'Reps')}<button data-w="check" data-i="${i}" data-j="${j}" aria-pressed="${!!s[2]}" aria-label="Set ${j + 1} of ${esc(e.n)} done">${ic('M5 12l5 5 9-10', 20)}</button></div>`; }).join('') + `<button class="mini" data-w="addset" data-i="${i}">Add set</button></section>`;
    }).join('') + `<section><button class="wide" data-w="addex">${ic(PLUS, 20)}Add exercise</button></section>`;
}
function flush() { clearTimeout(typing); typing = 0; save().then(ok => ok || toast('Could not save. Phone storage may be full or blocked.')); }
function typeSet({ set, j, k }, v) {
  S.live.ex[set].sets[j][k] = v.trim() === '' ? null : num(v);
  $('toast').hidden = true; clearTimeout(typing); typing = setTimeout(flush, 400);
}
function tick() {
  const L = S?.live; if (!L) return;
  if (L.rest && Date.now() >= L.rest) { if (Date.now() - L.rest < 5000) beep(); L.rest = 0; flush(); }
  if (tab !== 'Workout' || page !== 'live' || !$('rest')) return;
  if (!L.of) $('el').textContent = clock(Date.now() - L.at);
  $('rest').hidden = !L.rest;
  if (L.rest) $('rest').firstChild.textContent = 'Rest ' + clock(L.rest - Date.now());
}
function beep() {
  if (!audio) return;
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
  o.frequency.value = 880; g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + .7);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .7);
}
function wakeAudio() { // iOS only allows sound that was set up by a tap; 'ambient' keeps your music playing
  try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; audio ??= new AudioContext(); audio.resume(); } catch {}
}
function check(i, j) {
  const L = S.live, e = L.ex[i], s = e.sets[j], p = prior(e, j);
  $('toast').hidden = true;
  if (s[2]) s[2] = 0;
  else {
    const v = s[1] ?? p?.[1];
    if (!v) return $('main').querySelector(`[data-set="${i}"][data-j="${j}"][data-k="1"]`).focus();
    const b = bests(e.n, L.of), done = () => broke(b, { ...e, sets: e.sets.filter(x => x[2]) }), had = done();
    s[0] ??= p?.[0] ?? 0; s[1] = v; s[2] = 1;
    const now = done().filter(x => !had.includes(x));
    if (now.length) toast(`New record for ${e.n}: ${now.join(', ').toLowerCase()}`);
    if (!L.of) { L.last = Date.now(); if (!e.j || i === L.ex.length - 1) { L.rest = L.last + 120000; wakeAudio(); } }
  }
  draw(true); flush();
}
function finishSheet() {
  const L = S.live, sets = L.ex.flatMap(e => e.sets), k = sets.filter(s => s[2]).length;
  open(head(L.of ? 'Save changes?' : 'Finish workout?') + `<p class="none">${k} of ${plural(sets.length, 'set')} checked off.${k < sets.length ? ' Unchecked sets are left out.' : ''}</p>${k ? `<form id="finf"><label for="wn">Name</label><input id="wn" required maxlength="60" value="${esc(L.n)}"><button class="go" type="submit">${L.of ? 'Save changes' : 'Finish workout'}</button></form>` : ''}<button class="link" data-w="discard">${L.of ? 'Discard changes' : 'Discard workout'}</button>`);
}
function finish(name) {
  if (!name) return;
  const L = S.live, old = S.work.find(w => w.id === L.of), now = Date.now();
  const end = L.last && now - L.last > 18e5 ? L.last : now; // forgot to press Finish: stop the clock at the last set
  const ex = L.ex.map(e => ({ ...e, sets: e.sets.filter(s => s[2] && s[1] > 0).map(s => [s[0] || 0, s[1]]) })).filter(e => e.sets.length);
  const w = { id: L.of || stamp(new Date(L.at)), n: name, min: L.of ? old?.min || 0 : Math.max(1, Math.round((end - L.at) / 60000)), ...(old?.note ? { note: old.note } : {}), ex };
  page = '';
  commit(L.of ? 'Workout updated' : 'Workout saved', () => { S.work = [w, ...S.work.filter(x => x.id !== w.id)].sort(newest); S.live = null; });
}
function workClick(d, b) {
  const a = d.w, i = +d.i, j = +d.j, L = S.live;
  if (a === 'home') { page = ''; every = false; draw(); }
  else if (a === 'resume') { page = 'live'; draw(); tick(); }
  else if (a === 'records') { page = 'records'; draw(); }
  else if (a === 'all') { every = true; draw(true); }
  else if (a === 'open') workSheet(i);
  else if (a === 'exercise') exerciseSheet(d.n);
  else if (a === 'tpl') tplSheet(i);
  else if (a === 'start') { const x = S.tpl[cur.ti]; begin(x.n, x.ex); tick(); }
  else if (a === 'empty') { begin('Workout', []); tick(); }
  else if (a === 'newtpl') { cur = { t: { n: '', ex: [] } }; tplEdit(); }
  else if (a === 'edittpl') { cur = { ti: cur.ti, t: JSON.parse(JSON.stringify(S.tpl[cur.ti])) }; tplEdit(); }
  else if (a === 'sets') { const e = cur.t.ex[i]; e.sets = Math.min(20, Math.max(1, e.sets + j)); tplEdit(); }
  else if (a === 'up') { const x = cur.t.ex; [x[i - 1], x[i]] = [x[i], x[i - 1]]; [x[i - 1].j, x[i].j] = [x[i].j, x[i - 1].j]; tplEdit(); }
  else if (a === 'drop') { const x = cur.t.ex; if (!x[i].j && x[i - 1]) delete x[i - 1].j; x.splice(i, 1); tplEdit(); }
  else if (a === 'join') { const e = cur.t.ex[i]; if (e.j) delete e.j; else e.j = 1; tplEdit(); }
  else if (a === 'savetpl') {
    const { t, ti } = cur; t.n = t.n.trim();
    if (!t.n) return $('tn').focus();
    if (!t.ex.length) return exSheet();
    delete t.ex.at(-1).j;
    commit('Template saved', () => { if (ti == null) S.tpl.push(t); else S.tpl[ti] = t; });
  }
  else if (a === 'deltpl') { const { ti } = cur; commit('Deleted ' + S.tpl[ti].n, () => S.tpl.splice(ti, 1)); }
  else if (a === 'addex') { if ($('shade').hidden) cur = null; exSheet(); }
  else if (a === 'pickex') {
    const x = found[i];
    if (cur?.t) { cur.t.ex.push({ n: x, sets: 2 }); return tplEdit(); }
    const l = lastTime(x); L.ex.push({ n: x, ...(isTimed(x) ? { t: 1 } : {}), ...(l?.e.note ? { note: l.e.note } : {}), sets: [[null, null, 0], [null, null, 0]] });
    close(); draw(true); flush();
  }
  else if (a === 'check') check(i, j);
  else if (a === 'addset') { L.ex[i].sets.push([null, null, 0]); draw(true); flush(); }
  else if (a === 'exopt') { const e = L.ex[i]; cur = { i }; open(head(e.n) + `<label for="nt">Note</label><input id="nt" maxlength="300" value="${esc(e.note || '')}"><button class="go" data-w="savenote">Save note</button><button class="link" data-w="exercise" data-n="${esc(e.n)}">Records and history</button>${e.sets.length > 1 ? '<button class="link" data-w="lastset">Remove the last set</button>' : ''}<button class="link" data-w="dropex">Remove exercise</button>`); }
  else if (a === 'savenote') { const e = L.ex[cur.i], v = $('nt').value.trim(); if (v) e.note = v; else delete e.note; close(); draw(true); flush(); }
  else if (a === 'lastset') { const k = cur.i; commit('Set removed', () => L.ex[k].sets.pop()); }
  else if (a === 'dropex') { const k = cur.i; commit('Removed ' + L.ex[k].n, () => { if (!L.ex[k].j && L.ex[k - 1]) delete L.ex[k - 1].j; L.ex.splice(k, 1); }); }
  else if (a === 'more') { if (L.rest) L.rest += 30000; tick(); flush(); }
  else if (a === 'skip') { L.rest = 0; tick(); flush(); }
  else if (a === 'finish') finishSheet();
  else if (a === 'discard') { page = ''; commit(L.of ? 'Changes discarded' : 'Workout discarded', () => { S.live = null; }); }
  else if (a === 'editwork') {
    if (L) { close(); return toast('Finish or discard your current workout first.'); }
    const w = S.work[cur.i];
    S.live = { n: w.n, at: Date.now(), last: 0, rest: 0, of: w.id, ex: w.ex.map(e => ({ ...e, sets: e.sets.map(s => [...s, 1]) })) };
    $('toast').hidden = true; tab = 'Workout'; page = 'live'; close(); draw(); flush();
  }
  else if (a === 'delwork') {
    const w = S.work[cur.i];
    if (L?.of === w.id) { close(); return toast('You are editing this workout. Save or discard that first.'); }
    commit('Deleted ' + w.n, () => { S.work = S.work.filter(x => x !== w); });
  }
  else if (a === 'import') {
    const { work, tpl } = cur.next; page = ''; tab = 'Workout';
    commit('Workouts imported', () => {
      const mine = S.work.filter(w => !w.s), ids = new Set(mine.map(w => w.id)); // ones you edited or logged here win
      S.work = [...mine, ...work.filter(w => !ids.has(w.id)).map(w => ({ ...w, s: 1 }))].sort(newest);
      S.tpl.push(...tpl.filter(x => !S.tpl.some(y => same(y.n, x.n))));
    });
  }
}

/* ---------- events ---------- */
$('phone').addEventListener('click', ev => {
  if (ev.target === $('shade')) return close();
  const b = ev.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.tab) { tab = d.tab; if (tab === 'Today') view = today(); page = S.live ? 'live' : ''; draw(); }
  else if (d.day) { view = shift(view, +d.day); if (view > today()) view = today(); draw(true); }
  else if (d.goto) { view = d.goto; tab = 'Today'; draw(); }
  else if ('add' in d) { if (d.add === '' && tab !== 'Today') view = today(); searchSheet(d.add === '' ? guess() : +d.add); }
  else if ('pick' in d) { cur = { e: { f: shown[d.pick], m: meal, q: 1 } }; portionSheet(); }
  else if ('edit' in d) { cur = { i: +d.edit, e: { ...dayAt(view).log[d.edit] } }; portionSheet(); }
  else if ('close' in d) close();
  else if (d.q) { cur.e.q = Math.max(.5, Math.round((cur.e.q + +d.q) * 100) / 100); $('qty').value = cur.e.q; syncWeight(); calc(); }
  else if ('save' in d) {
    if (!(cur.e.q > 0)) return $('qty').focus();
    const { e, i, code } = cur; e.m = +$('ms').value; tab = 'Today';
    change(i == null ? 'Added ' + e.f[0] : 'Saved', x => { if (code) S.codes[code] = e.f; if (i == null) x.log.push(e); else x.log[i] = e; });
  }
  else if ('del' in d) { const { e, i } = cur; change('Removed ' + e.f[0], x => x.log.splice(i, 1)); }
  else if ('delown' in d) { const f = cur.e.f; change('Deleted ' + f[0], () => { const keep = x => x[0] !== f[0] || x[1] !== f[1]; S.foods = S.foods.filter(keep); S.codes = Object.fromEntries(Object.entries(S.codes).filter(([, x]) => keep(x))); }); }
  else if ('own' in d) ownSheet();
  else if ('newmeal' in d) mealSheet(-1);
  else if ('meal' in d) mealSheet(+d.meal);
  else if (d.fill) $('mn').value = d.fill;
  else if ('delmeal' in d) { const m = cur.m; change('Removed ' + dayAt(view).meals[m].n, x => { x.log = x.log.filter(e => e.m !== m).map(e => e.m > m ? { ...e, m: e.m - 1 } : e); x.meals.splice(m, 1); }); }
  else if ('newsup' in d) supSheet(-1);
  else if ('sup' in d) supSheet(+d.sup);
  else if ('qs' in d) { $('sn').value = picks[d.qs][0]; $('sd').value = picks[d.qs][1]; }
  else if ('delsup' in d) { const i = cur.i; change('Removed ' + dayAt(view).sup[i].n, x => x.sup.splice(i, 1)); }
  else if ('export' in d) exportData();
  else if ('import' in d) $('file').click();
  else if ('merge' in d) importHistory(cur.next);
  else if ('restore' in d) restore(cur.next);
  else if ('scan' in d) scanSheet();
  else if ('fix' in d) ownSheet(cur.e.f, cur.code, 'Copy the numbers from the label. The app will remember them for this barcode.');
  else if (d.w) workClick(d, b);
});
$('phone').addEventListener('submit', ev => {
  ev.preventDefault();
  const id = ev.target.id, val = i => $(i).value.trim();
  if (id === 'finf') return finish(val('wn'));
  if (id === 'own') {
    if (!val('on')) return;
    const f = [val('on'), val('os') || '1 serving', num(val('ok')), num(val('op')), num(val('oc')), num(val('of'))];
    const code = ownCode; if (code) S.codes[code] = f; else S.foods = [f, ...S.foods.filter(x => x[0] !== f[0] || x[1] !== f[1])];
    save().then(ok => ok || toast('Could not save.'));
    cur = { e: { f, m: meal, q: 1 }, code }; portionSheet();
  } else if (id === 'codef') {
    const code = barcode(val('code'));
    if (code) lookup(code); else say('That is not a full barcode number. Check the digits and try again.');
  } else if (id === 'mealf') {
    const v = val('mn'), m = cur.m; if (!v) return;
    if (m >= 0) change('Saved', x => {
      const old = x.meals[m]; x.meals[m] = { ...old, n: v };
      if (!old.extra) S.base[old.c] = v; // a renamed main meal keeps its name on new days
    });
    else change('Added ' + v, x => {
      const stem = s => s.replace(/ \d+$/, '').toLowerCase();
      let at = x.meals.length;
      x.meals.forEach((y, i) => { if (stem(y.n) === stem(v)) at = i + 1; });
      x.log = x.log.map(e => e.m >= at ? { ...e, m: e.m + 1 } : e);
      x.meals.splice(at, 0, { n: v, c: 4 + x.meals.length % 2, extra: 1 });
    });
  } else if (id === 'supf') {
    const v = { n: val('sn'), d: val('sd') }, i = cur.i; if (!v.n) return;
    change(i >= 0 ? 'Saved' : 'Logged ' + v.n, x => { if (i >= 0) x.sup[i] = v; else x.sup.push(v); });
  }
});
$('phone').addEventListener('input', ev => {
  const { id, value, dataset } = ev.target;
  if (dataset.set) typeSet(dataset, value);
  else if (id === 'eq') $('eres').innerHTML = exList(value);
  else if (id === 'rq') $('rres').innerHTML = recordList(value);
  else if (id === 'tn') cur.t.n = value;
  else if (id === 'q') $('res').innerHTML = foodList(value);
  else if (id === 'qty') { cur.e.q = num(value); syncWeight(); calc(); }
  else if (id === 'wt') { cur.e.q = Math.round(num(value) / weigh(cur.e.f).w * 10000) / 10000; $('qty').value = Math.round(cur.e.q * 100) / 100; calc(); }
  else if (dataset.goal && num(value) > 0) { $('toast').hidden = true; S.goal[dataset.goal] = num(value); save().then(ok => ok || toast('Could not save.')); }
});
// Tapping the date opens the phone's calendar. Redraw only once it closes, or iOS would shut it after the first tap.
$('phone').addEventListener('focusout', ev => {
  if (ev.target.id !== 'jump') return;
  const k = ev.target.value;
  if (k && k !== view && k <= today()) { view = k; setTimeout(() => draw(true)); }
});
$('phone').addEventListener('change', ev => { if (ev.target.id === 'jump' && matchMedia('(pointer: fine)').matches) ev.target.blur(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('shade').hidden) close(); });

/* The app can stay open past midnight: move to the new day when it is next looked at. */
function rollover() {
  const t = today();
  if (!S || t === seen || !$('shade').hidden) return;
  if (view === seen) view = t;
  seen = t;
  if (tab === 'Today' || tab === 'Week') draw(true);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { rollover(); tick(); } else { if (cam) close(); if (typing) flush(); } });
setInterval(rollover, 30000);
setInterval(tick, 1000);
if (channel) channel.onmessage = async () => {
  try { S = clean(legacy ? JSON.parse(localStorage.getItem(KEY)) : await readData()); if (!S.live && page === 'live') page = ''; close(); draw(true); } catch {}
};

load().then(ok => {
  if (ok) return draw();
  $('main').innerHTML = '<div class="top"><h1>Could not open your data</h1><p>It should still be on your phone. Fully close the app, then open it again.</p></div>';
});
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
