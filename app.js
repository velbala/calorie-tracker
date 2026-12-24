'use strict';
{
const KEY = 'calorie-tracker-v1';
const BASE = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const SUPS = [['Creatine', '5 g'], ['Vitamin D', '1,000 IU'], ['Omega-3', '1 capsule'], ['Magnesium', '200 mg'], ['Multivitamin', '1 tablet']];
const TABS = {
  Today: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
  Week: 'M5 20v-7M12 20V4M19 20v-11',
  Workout: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12',
  Body: 'M12 3.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M4.5 11.5h15M12 11.5V16M12 16l-3.5 5M12 16l3.5 5',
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
   {v, goal:{k,p,c,f}, base:[4 names], foods:[own foods], codes:{barcode: food}, days:{'YYYY-MM-DD':{meals:[{n,c,extra}], log:[{f,m,q,s,at,k}], sup:[{n,d,at}]}},
    tpl:[{n, ex:[{n,sets,j}]}], work:[{id:'YYYY-MM-DDTHH:MM:SS', n, min, note, s, ex:[{n,t,j,note, sets:[[lb,reps]]}]}] newest first, live: the workout in progress or null,
    info:{name in lower case: {n, p: body part, t, rest}}, opt:{rest, bar, sound, awake}, body:{name: [[date, value]]}, aim:{w, rate, from}}
   In an exercise, t is 1 for timed (seconds instead of reps) or 2 for cardio (miles and minutes), and j means superset with the next one.
   A finished set is [lb, reps] or [lb, reps, type, rpe], where type is W warm-up, D drop set, F to failure or empty.
   A food is [name, serving, calories, protein, carbs, fat]; each log entry keeps its own copy. s marks an imported entry, at is the time 'HH:MM', k marks a quick add. */
const text = (v, max) => String(v ?? '').slice(0, max);
const timeOf = x => /^([01]\d|2[0-3]):[0-5]\d$/.test(x?.at) ? { at: x.at } : {};
const cleanFood = f => Array.isArray(f) && f[0] ? [text(f[0], 80), text(f[1], 40) || '1 serving', num(f[2]), num(f[3]), num(f[4]), num(f[5])] : null;
const cleanEx = (e, sets) => ({ n: text(e.n, 60).trim(), ...([1, 2].includes(e.t) ? { t: e.t } : {}), ...(e.j ? { j: 1 } : {}), ...(e.note ? { note: text(e.note, 300) } : {}), sets });
const BODY = [['Weight', 'lb'], ['Body fat', '%'], ['Neck', 'in'], ['Shoulders', 'in'], ['Chest', 'in'], ['Waist', 'in'], ['Abdomen', 'in'], ['Hips', 'in'], ['Left arm', 'in'], ['Right arm', 'in'], ['Left thigh', 'in'], ['Right thigh', 'in'], ['Left calf', 'in'], ['Right calf', 'in']];
const kindOf = x => /^[WDF]$/.test(x) ? x : '', rpeOf = x => Math.min(10, num(x));
const cleanSet = s => { const a = [num(s[0]), num(s[1])], k = kindOf(s[2]), r = rpeOf(s[3]); return k || r ? [...a, k, r] : a; };
const list = x => Array.isArray(x) ? x : [];
function cleanWork(r, out) {
  const named = x => x && text(x.n, 60).trim(), blank = v => v == null ? null : num(v);
  out.tpl = list(r.tpl).filter(named).map(x => ({ n: text(x.n, 60).trim(), ...(text(x.f, 30).trim() ? { f: text(x.f, 30).trim() } : {}), ex: list(x.ex).filter(named).map(e => cleanEx(e, Math.min(20, Math.max(1, Math.floor(num(e.sets)))))) }));
  out.work = list(r.work).filter(x => named(x) && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(x.id)).map(x => ({
    id: x.id, n: text(x.n, 60).trim(), min: Math.round(num(x.min)), ...(x.note ? { note: text(x.note, 300) } : {}), ...(x.s ? { s: 1 } : {}),
    ex: list(x.ex).filter(named).map(e => cleanEx(e, list(e.sets).filter(Array.isArray).map(cleanSet).filter(s => s[1] > 0))).filter(e => e.sets.length),
  })).sort(newest);
  for (const [k, x] of Object.entries(r.info || {})) if (named(x)) out.info[text(k, 60)] = { n: text(x.n, 60), ...(x.p ? { p: text(x.p, 20), t: [1, 2].includes(x.t) ? x.t : 0 } : {}), ...(x.rest != null ? { rest: num(x.rest) } : {}) };
  for (const k in out.aim) if (r.aim?.[k] != null) out.aim[k] = num(r.aim[k]);
  if (!out.aim.rate) out.aim.rate = .5;
  for (const k in out.opt) if (r.opt?.[k] != null) out.opt[k] = num(r.opt[k]);
  for (const [k] of BODY) { const l = list(r.body?.[k]).filter(x => Array.isArray(x) && /^\d{4}-\d\d-\d\d$/.test(x[0]) && num(x[1])).map(x => [x[0], num(x[1])]); if (l.length) out.body[k] = l.sort((a, b) => a[0] < b[0] ? -1 : 1); }
  const l = r.live;
  if (named(l) && num(l.at)) out.live = {
    n: text(l.n, 60), at: num(l.at), last: num(l.last), rest: num(l.rest), len: num(l.len), ...(l.tp ? { tp: text(l.tp, 60) } : {}), ...(l.of ? { of: text(l.of, 19) } : {}),
    ex: list(l.ex).filter(named).map(e => cleanEx(e, list(e.sets).filter(Array.isArray).map(s => [blank(s[0]), blank(s[1]), s[2] ? 1 : 0, kindOf(s[3]), rpeOf(s[4])]))),
  };
}
const newest = (a, b) => a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
function clean(r) {
  if (!r || typeof r !== 'object' || !r.days || typeof r.days !== 'object') throw new Error('Not a calorie tracker backup');
  const out = { v: 3, goal: { k: 3000, p: 195, c: 335, f: 98 }, base: BASE.map((b, i) => text(r.base?.[i], 30) || b), foods: [], codes: {}, days: {}, tpl: [], work: [], live: null, info: {}, opt: { rest: 120, bar: 45, sound: 1, awake: 1 }, body: {}, aim: { w: 0, rate: .5, from: 0 } };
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
      log: (Array.isArray(d.log) ? d.log : []).map(e => ({ f: cleanFood(e?.f), m: Math.min(meals.length - 1, Math.floor(num(e?.m))), q: num(e?.q) || 1, ...(e?.s ? { s: 1 } : {}), ...(e?.k ? { k: 1 } : {}), ...timeOf(e) })).filter(e => e.f),
      sup: (Array.isArray(d.sup) ? d.sup : []).filter(x => x?.n).map(x => ({ n: text(x.n, 40), d: text(x.d, 20), ...timeOf(x) })),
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
      problem = 'Saved data could not be read. Restore a backup from Settings.';
      S = clean({ days: {} });
      return true;
    }
    return true;
  }
  // First run on this storage: copy the localStorage data across, check it, and leave the original in place.
  try { S = clean(old ? JSON.parse(old) : { days: {} }); }
  catch {
    try { localStorage.setItem(KEY + '-unreadable', old); } catch {}
    problem = 'Saved data could not be read. Restore a backup from Settings.';
    S = clean({ days: {} });
  }
  if (moved && old) problem = 'Your latest data was missing, so an older copy was loaded. Restore a backup from Settings if you have one.';
  if (!legacy) {
    const ok = await save() && JSON.stringify(await readData().catch(() => null)) === JSON.stringify(S);
    if (ok) try { localStorage.setItem(KEY + '-moved', '1'); } catch {}
    else legacy = true;
  }
  return true;
}

let before = 'Today', tab = 'Today', view = today(), seen = today(), cur = null, meal = 0, timer, back;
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
  const out = new Map(), add = f => { if (f[0] === 'Quick add') return; const k = key(f); if (!out.has(k)) out.set(k, fixed.get(k) || f); }; // your corrected numbers win over old log entries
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
    return `<div class="top"><div class="days"><button data-day="-1" aria-label="Previous day">${ic('M15 5l-7 7 7 7')}</button><div class="when"><h1>${title}</h1><p>${dt.toLocaleDateString('en-US', { weekday: view < shift(t, -1) ? undefined : 'long', month: 'long', day: 'numeric', year: dt.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })}</p><input type="date" id="jump" aria-label="Go to a date" max="${t}" value="${view}"></div><button data-day="1" aria-label="Next day" ${view >= t ? 'disabled' : ''}>${ic('M9 5l7 7-7 7')}</button></div>${gear('low')}${plate(d)}<div class="mac">${[['Protein', 3, g.p], ['Carbs', 4, g.c], ['Fat', 5, g.f]].map(([name, j, x]) => `<div><span>${name}</span><b>${n(sum(j, d.log))} / ${n(x)} g</b><div class="bar"><i style="width:${Math.min(100, sum(j, d.log) / x * 100)}%"></i></div></div>`).join('')}</div></div>` +
      (problem ? `<p class="note"><b>${esc(problem)}</b></p>` : '') +
      d.meals.map((x, m) => {
        const l = d.log.map((e, i) => [e, i]).filter(([e]) => e.m === m), a = l.map(z => z[0]);
        return `<section><div class="mh"><span class="dot" style="background:var(--c${x.c})"></span><button class="nm" data-meal="${m}" aria-label="Edit ${esc(x.n)}">${esc(x.n)}${a.length ? `<small>${macros(a)}</small>` : ''}</button><b>${n(sum(2, a))}</b><button class="plus" data-add="${m}" aria-label="Add food to ${esc(x.n)}">${ic(PLUS, 20)}</button></div>${l.map(([e, i]) => `<button class="row" data-edit="${i}"><span>${esc(e.f[0])}<small>${esc([amount(e), clockTime(e.at)].filter(Boolean).join(', '))}</small></span><b>${n(e.f[2] * e.q)}</b></button>`).join('') || '<p class="none">Nothing logged yet</p>'}</section>`;
      }).join('') +
      `<section><button class="wide" data-newmeal>${ic(PLUS, 20)}Add meal</button></section><section><div class="mh"><h2>Supplements</h2></div>${d.sup.map((x, i) => `<button class="row" data-sup="${i}"><span>${esc(x.n)}${x.at ? `<small>${clockTime(x.at)}</small>` : ''}</span><b>${esc(x.d)}</b></button>`).join('') || '<p class="none">None logged</p>'}<button class="wide" data-newsup style="margin-top:14px">${ic(PLUS, 20)}Log supplement</button></section>` +
      (S.work.some(w => w.id.startsWith(view)) ? `<section><div class="mh"><h2>Workouts</h2></div>${S.work.map((w, i) => w.id.startsWith(view) ? workRow(w, i) : '').join('')}</section>` : '');
  },
  Week() {
    const t = today(), ks = Array.from({ length: 7 }, (_, i) => shift(t, i - 6)), v = ks.map(kcal), full = v.slice(0, 6).filter(x => x > 0), mx = Math.max(...v, S.goal.k);
    const avg = full.length ? full.reduce((a, b) => a + b, 0) / full.length : 0;
    return `<div class="top">${gear()}<h1>${avg ? n(avg) + ' a day' : 'This week'}</h1><p>${avg ? `Average over ${full.length} logged ${full.length > 1 ? 'days' : 'day'} before today` : 'Your average appears after your first full day'}</p><div class="wk">${ks.map((k, i) => `<button data-goto="${k}" class="${k === t ? 'now' : ''}" aria-label="${dateOf(k).toLocaleDateString('en-US', { weekday: 'long' })}, ${n(v[i])} calories">${v[i] ? n(v[i]) : '–'}<i style="height:${v[i] / mx * 180}px"></i>${dateOf(k).toLocaleDateString('en-US', { weekday: 'short' })}</button>`).join('')}</div></div><section><div class="fact"><span>Days within goal</span><b>${full.filter(x => x <= S.goal.k).length} of ${full.length}</b></div><div class="fact"><span>Highest day</span><b>${full.length ? n(Math.max(...full)) : '–'}</b></div><div class="fact"><span>Workouts, last 7 days</span><b>${S.work.filter(w => w.id.slice(0, 10) >= ks[0]).length}</b></div><div class="fact"><span>Daily goal</span><b>${n(S.goal.k)}</b></div></section><p class="note">Tap a day to open it.</p>`;
  },
  Workout() { return workScreen(); },
  Body() { return bodyScreen(); },
  Settings() {
    return `<div class="top"><button class="backb" data-tab="${before}">${ic('M15 5l-7 7 7 7', 20)}Back</button><h1>Goals and settings</h1></div><section><h2>Daily goals</h2>${[['k', 'Calories'], ['p', 'Protein (g)'], ['c', 'Carbs (g)'], ['f', 'Fat (g)']].map(([k, t]) => `<label for="g${k}">${t}</label><input id="g${k}" data-goal="${k}" inputmode="numeric" value="${S.goal[k]}">`).join('')}</section><section><button class="row" data-w="aim"><span>Goal weight<small>${S.aim.w ? `${lb(S.aim.w)} lb at ${S.aim.rate} lb a week` : 'Not set'}</small></span>${next}</button><button class="row" data-w="settings"><span>Workout settings<small>Rest timer, bar weight, sound, spreadsheet export</small></span>${next}</button></section><section><h2>Backup</h2><p class="none">Your data lives only on this phone. Deleting the app deletes it, so save a backup now and then.</p><button class="wide" data-export>Save a backup</button><button class="link" data-import>Restore from a backup</button><h2 style="margin-top:18px">Past history</h2><p class="none">Adds an import file made from Cronometer or Strong, or a CSV file exported from Renpho.</p><button class="wide" data-import>Import history</button></section>`;
  },
};
function draw(keep) {
  const y = $('main').scrollTop;
  $('main').innerHTML = SCREENS[tab]();
  $('main').scrollTop = keep ? y : 0;
  const b = t => `<button data-tab="${t}" ${tab === t ? 'aria-current="page"' : ''}>${ic(TABS[t])}${t}</button>`;
  $('nav').innerHTML = b('Today') + b('Workout') + `<button id="add" data-add="" aria-label="Add food">${ic(PLUS, 28)}</button>` + b('Week') + b('Body');
  tick();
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
  open(head('Add to ' + dayAt(view).meals[m].n) + `<button class="wide" data-scan>${ic('M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M12 9v6M16 9v6', 20)}Scan barcode</button><button class="wide" data-quick>${ic('M13 3L5 14h6l-1 7 8-11h-6z', 20)}Quick add calories</button><input id="q" type="search" placeholder="Search foods" aria-label="Search foods"><div id="res">${foodList('')}</div><button class="go" data-own>Add your own food</button><p class="note" style="padding:14px 0 0">Built-in nutrition values are approximate. Scanned foods come from Open Food Facts, which anyone can edit, so check them against the label.</p>`);
}
const isOwn = f => [...S.foods, ...Object.values(S.codes)].some(x => x[0] === f[0] && x[1] === f[1]);
// Grams or ml in one serving, when the serving text says so: '39g', '1 can (355 ml)', '100 g cooked'.
const weigh = f => { const m = /(\d+(?:\.\d+)?)\s?(g|ml)\b/i.exec(f[1]); return m && +m[1] > 0 ? { w: +m[1], u: m[2].toLowerCase() } : null; };
const clockTime = at => { if (!at) return ''; const [h, m] = at.split(':'); return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`; };
// New logs get the current time. On an earlier day the time is left blank, since now would be wrong.
const nowTime = () => view === today() ? { at: stamp(new Date()).slice(11, 16) } : {};
const mealAndTime = e => `<div class="two"><div><label for="ms">Meal</label><select id="ms">${dayAt(view).meals.map((x, i) => `<option value="${i}" ${i === e.m ? 'selected' : ''}>${esc(x.n)}</option>`).join('')}</select></div><div><label for="tm">Time</label><input id="tm" type="time" value="${e.at || ''}"></div></div>`;
const readMealAndTime = e => { e.m = +$('ms').value; delete e.at; Object.assign(e, timeOf({ at: $('tm').value.slice(0, 5) })); };
const amount = e => { if (e.k) return e.f[0] === 'Quick add' ? '' : e.q === 1 ? 'Quick add' : `${e.q} × quick add`; const w = weigh(e.f); return w && e.q * 2 % 1 ? `${Math.round(e.q * w.w * 10) / 10} ${w.u}` : `${e.q} × ${e.f[1]}`; };
function portionSheet() {
  const e = cur.e, isNew = cur.i == null, w = weigh(e.f); if (isNew) Object.assign(e, nowTime());
  open(head(e.f[0]) + `<p class="none">One serving is ${esc(e.f[1])}</p><div class="step"><button class="plus" data-q="-.5" aria-label="Less">${ic('M5 12h14')}</button><input id="qty" inputmode="decimal" aria-label="Servings" value="${e.q}"><button class="plus" data-q=".5" aria-label="More">${ic(PLUS)}</button></div>${w ? `<label for="wt">Or enter the amount in ${w.u}</label><input id="wt" inputmode="decimal" value="${Math.round(e.q * w.w * 10) / 10}">` : ''}<p id="calc" style="text-align:center;margin-top:14px"></p>${mealAndTime(e)}<button class="go" data-save>${isNew ? 'Add food' : 'Save'}</button>${cur.code ? '<button class="link" data-fix>Numbers look wrong? Edit them</button>' : ''}${isNew ? (isOwn(e.f) ? '<button class="link" data-delown>Delete from my foods</button>' : '') : '<button class="link" data-del>Remove</button>'}`);
  calc();
}
function quickSheet() {
  const { e, i } = cur, isNew = i == null, v = k => isNew ? '' : Math.round(e.f[k] * e.q * 10) / 10 || '', box = (id, t, k, need = '') => `<div><label for="${id}">${t}</label><input id="${id}" inputmode="decimal" autocomplete="off" value="${need && !isNew ? v(k) || 0 : v(k)}" ${need}></div>`;
  open(head(isNew ? 'Quick add' : 'Edit quick add') + `<form id="quickf"><div class="two">${box('qk', 'Calories', 2, 'required')}${box('qp', 'Protein (g)', 3)}${box('qc', 'Carbs (g)', 4)}${box('qf', 'Fat (g)', 5)}</div><label for="qn">Name (optional)</label><input id="qn" maxlength="60" autocomplete="off" value="${isNew || e.f[0] === 'Quick add' ? '' : esc(e.f[0])}" placeholder="Quick add">${mealAndTime(e)}<button class="go" type="submit">${isNew ? 'Add' : 'Save'}</button></form>${isNew ? '' : '<button class="link" data-del>Remove</button>'}`);
  if (isNew) $('qk').focus();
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
const exportData = () => shareFile(new File([JSON.stringify(S)], `calories-backup-${today()}.json`, { type: 'application/json' }));
async function shareFile(file) {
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
    if (!s.trimStart().startsWith('{')) { const b = readScale(s); return b ? askBody(b) : toast('Could not find dates and weights in that file.'); }
    try { data = JSON.parse(s); } catch { data = JSON.parse(s.split('\n', 1)[0]); } // backups with photos kept the data on line 1
    if (data.kind === 'body-import') { const x = clean({ days: {}, body: data.body, aim: data.aim }); return askBody(x.body, x.aim); }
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
  } catch { toast('That file is not one this app can read.'); }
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
let page = '', every = false, typing = 0, audio = null, awake = null, month = '';
const PARTS = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core', 'Full Body', 'Cardio', 'Other'];
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const lb = w => String(Math.round(w * 100) / 100);
const half = w => Math.round(w * 2) / 2; // tags like 110.1 and 185.2 count as the same weight as 110 and 185
const oneRep = ([w, r]) => r === 1 ? half(w) : r <= 12 ? half(w) * (1 + r / 30) : 0; // the estimate is not meaningful above 12 reps
const MARK = { W: 'warm-up', D: 'drop set', F: 'to failure' };
const baseText = (s, t) => t === 2 ? `${s[0] ? lb(s[0]) + ' mi, ' : ''}${lb(s[1])} min` : t ? `${s[0] ? lb(s[0]) + ' lb, ' : ''}${s[1]} sec` : s[0] ? `${lb(s[0])} lb × ${s[1]}` : `${s[1]} reps`;
const setText = (s, t) => baseText(s, t) + (s[3] ? ` @${s[3]}` : '') + (s[2] ? ` (${MARK[s[2]]})` : '');
const setsText = e => e.sets.map(s => setText(s, e.t)).join(', ');
const plural = (x, w) => `${n(x)} ${w}${x === 1 ? '' : 's'}`;
const clock = ms => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
const stamp = d => `${keyOf(d)}T${[d.getHours(), d.getMinutes(), d.getSeconds()].map(x => String(x).padStart(2, '0')).join(':')}`;
const shortDate = id => { const d = dateOf(id.slice(0, 10)); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };
const ago = id => { const x = Math.round((dateOf(today()) - dateOf(id.slice(0, 10))) / 864e5); return x <= 0 ? 'today' : x === 1 ? 'yesterday' : x < 30 ? x + ' days ago' : shortDate(id); };
const options = (l, v) => l.map(x => { const [a, b] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(a)}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`; }).join('');
const RESTS = [[0, 'Off'], ...[30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240, 300].map(s => [s, clock(s * 1000)])];
const next = ic('M9 5l7 7-7 7', 20);
// Supersets get a bar on the left, in alternating colors so neighbours stay apart.
const joined = (ex, i) => {
  if (!(ex[i].j && i < ex.length - 1 || ex[i - 1]?.j)) return '';
  const nth = ex.slice(0, i + 1).filter((e, k) => e.j && !ex[k - 1]?.j).length;
  return nth % 2 ? 'ss' : 'ss alt';
};
const moveUp = (x, i) => { [x[i - 1], x[i]] = [x[i], x[i - 1]]; [x[i - 1].j, x[i].j] = [x[i].j, x[i - 1].j]; }; // the superset links stay in place
const dropAt = (x, i) => { if (!x[i].j && x[i - 1]) delete x[i - 1].j; x.splice(i, 1); };

/* What is known about an exercise. S.info holds your own exercises and your rest times. */
const infoOf = name => S.info[name.trim().toLowerCase()] || {};
function partOf(name) {
  const p = infoOf(name).p; if (p) return p;
  for (const [part, re] of [['Shoulders', /reverse fly|rear delt/i], ['Back', /back extension/i], ['Legs', /\bleg|squat|calf|\bhip\b|glute|hamstring|quad|lunge/i], ['Arms', /tricep|bicep|curl|forearm|wrist/i], ['Shoulders', /shoulder|delt|raise|face pull|shrug|overhead/i], ['Core', /crunch|plank|pallof|\bcore\b|\babs?\b|sit.?up/i], ['Chest', /chest|bench|\bfly|\bpec|push.?up|\bdip/i], ['Back', /\brow\b|\blats?\b|pull|back|deadlift/i]]) if (re.test(name)) return part;
  return 'Other';
}
const restFor = name => infoOf(name).rest ?? S.opt.rest;
// The most recent time this exercise was done, before the workout being edited if there is one.
function lastTime(name, before = '9') {
  for (const w of S.work) if (w.id < before) { const e = w.ex.find(e => same(e.n, name)); if (e) return { w, e }; }
  return null;
}
const typeOf = name => { const l = lastTime(name); return l ? l.e.t || 0 : infoOf(name).t ?? (/\b(plank|hold|hang)\b/i.test(name) ? 1 : 0); };
/* Bests: h heaviest (or farthest), e estimated one-rep max, x most weight times reps in a set,
   m most reps without weight (or longest time). Each is {v, s: the set, id}. Warm-ups never count. */
function addBest(b, e, id) {
  const helped = /assisted/i.test(e.n);
  for (const s of e.sets) {
    if (s[2] === 'W') continue;
    const put = (k, v, tie = 0) => { if (v > 0 && (!b[k] || v > b[k].v || v === b[k].v && tie > b[k].tie)) b[k] = { v, tie, s, id }; };
    if (e.t === 2) put('h', s[0], -s[1]);
    else if (!e.t && !helped) { put('h', half(s[0]), s[1]); put('e', s[0] ? oneRep(s) : 0); if (s[1] <= 50) put('x', half(s[0]) * s[1]); }
    if (e.t || !s[0] || helped) put('m', s[1]);
  }
  b.seen = 1; return b;
}
const bests = (name, before = '9') => S.work.reduce((b, w) => w.id < before ? w.ex.reduce((b, e) => same(e.n, name) ? addBest(b, e, w.id) : b, b) : b, {});
// Which records these sets broke. The first time you do an exercise sets the mark, so it does not count.
function broke(b, e) {
  if (!b?.seen) return [];
  const x = addBest({}, e, ''), up = k => x[k] && x[k].v > (b[k]?.v ?? 0) + .01;
  return [up('h') && (e.t === 2 ? b.h && 'Farthest' : 'Heaviest'), up('e') && b.e && 'Best est. 1-rep max', up('x') && b.x && 'Most volume in a set', up('m') && b.m && (e.t ? 'Longest' : 'Most reps')].filter(Boolean);
}
function allRecords() { // workout id -> {exercise index: records broken}
  const b = {}, out = {};
  for (const w of [...S.work].reverse()) {
    out[w.id] = {};
    w.ex.forEach((e, i) => { const r = broke(b[e.n.toLowerCase()], e); if (r.length) out[w.id][i] = r; });
    w.ex.forEach(e => addBest(b[e.n.toLowerCase()] ??= {}, e, w.id));
  }
  return out;
}
function exNames() { // only yours: most used first, then ones in templates or that you created
  const c = new Map(), add = (x, v) => { const k = x.toLowerCase(), y = c.get(k); if (y) y[1] += v; else c.set(k, [x, v]); };
  for (const w of S.work) for (const e of w.ex) add(e.n, 1);
  for (const t of S.tpl) for (const e of t.ex) add(e.n, 0);
  for (const x of Object.values(S.info)) if (x.p) add(x.n, 0);
  return [...c.values()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
}
const findEx = (q, part) => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); return exNames().filter(x => (!part || partOf(x) === part) && w.every(y => x.toLowerCase().includes(y))); };
const partPick = id => `<select id="${id}" aria-label="Body part">${options([['', 'All body parts'], ...PARTS], '')}</select>`;
const volume = e => e.t ? 0 : e.sets.reduce((a, s) => s[2] === 'W' ? a : a + s[0] * s[1], 0);

/* ---------- workout pages ---------- */
const backTo = `<button class="backb" data-w="home">${ic('M15 5l-7 7 7 7', 20)}Workouts</button>`;
function workRow(w, i, rec) {
  const k = rec ? Object.values(rec[w.id]).flat().length : 0;
  return `<button class="row" data-w="open" data-i="${i}"><span>${esc(w.n)}<small>${shortDate(w.id)}, ${plural(w.ex.reduce((a, e) => a + e.sets.length, 0), 'set')}${w.min ? `, ${w.min} min` : ''}</small></span>${k ? `<b class="pr">${plural(k, 'PR')}</b>` : ''}</button>`;
}
function workScreen() {
  if (page === 'live' && S.live) return liveScreen();
  if (page === 'records') return `<div class="top">${backTo}<h1>Exercises</h1><p>Records, charts and history</p></div><section><input id="rq" type="search" placeholder="Search exercises" aria-label="Search exercises">${partPick('rp')}<div id="rres">${recordList('', '')}</div><button class="wide" data-w="newex" style="margin-top:18px">${ic(PLUS, 20)}Create an exercise</button></section>`;
  if (page === 'calendar') return calendarPage();
  const rec = allRecords(), week = S.work.filter(w => w.id.slice(0, 10) >= shift(today(), -6)).length, some = every ? S.work : S.work.slice(0, 8);
  const row = (x, i) => { const l = S.work.find(w => same(w.n, x.n)); return `<button class="row" data-w="tpl" data-i="${i}"><span>${esc(x.n)}<small>${plural(x.ex.length, 'exercise')}${l ? ', last done ' + ago(l.id) : ''}</small></span>${next}</button>`; };
  const folders = [...new Set(S.tpl.map(x => x.f || ''))].sort(), go = (p, t, s) => `<button class="row" data-w="page" data-n="${p}"><span>${t}<small>${s}</small></span>${next}</button>`;
  return `<div class="top">${gear()}<h1>Workouts</h1><p>${week ? plural(week, 'workout') + ' in the last 7 days' : S.work.length ? 'Last one: ' + ago(S.work[0].id) : 'Nothing logged yet'}</p></div>` +
    `<section><button class="go" style="margin:0" data-w="empty">Start an empty workout</button></section>` +
    `<section><div class="mh"><h2>Templates</h2><button class="plus" data-w="newtpl" aria-label="New template">${ic(PLUS, 20)}</button></div>${folders.map(f => (f ? `<h3>${esc(f)}</h3>` : '') + S.tpl.map((x, i) => (x.f || '') === f ? row(x, i) : '').join('')).join('') || '<p class="none">No templates yet. Make one, or import your history from Settings.</p>'}</section>` +
    prSection() + `<section>${go('records', 'Exercises and records', 'Your exercises, with PRs and charts')}${go('calendar', 'Calendar', 'Which days you trained')}<button class="row" data-w="settings"><span>Workout settings<small>Rest timer ${S.opt.rest ? clock(S.opt.rest * 1000) : 'off'}</small></span>${next}</button></section>` +
    `<section><div class="mh"><h2>History</h2></div>${some.map((w, i) => workRow(w, i, rec)).join('') || '<p class="none">Finished workouts show up here</p>'}${S.work.length > some.length ? `<button class="link" data-w="all">Show all ${n(S.work.length)}</button>` : ''}</section>`;
}
function recordList(q, part) {
  return findEx(q, part).map(x => {
    const b = bests(x), top = b.h || b.m, t = typeOf(x);
    return `<button class="row" data-w="exercise" data-n="${esc(x)}"><span>${esc(x)}<small>${partOf(x)}${top ? ', ' + shortDate(top.id) : ''}</small></span><b>${top ? baseText(top.s, t) : ''}</b></button>`;
  }).join('') || '<p class="none" style="padding-top:16px">No exercises found</p>';
}
function calendarPage() {
  const [y, m] = month.split('-').map(Number), first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate(), on = {};
  for (const w of S.work) on[w.id.slice(0, 10)] = (on[w.id.slice(0, 10)] || 0) + 1;
  const sun = shift(today(), -new Date().getDay()), weeks = Array.from({ length: 8 }, (_, i) => shift(sun, (i - 7) * 7)), v = weeks.map(k => S.work.filter(w => w.id.slice(0, 10) >= k && w.id.slice(0, 10) < shift(k, 7)).length), mx = Math.max(...v, 1);
  const cells = Array.from({ length: days }, (_, i) => { const k = `${month}-${String(i + 1).padStart(2, '0')}`; return on[k] ? `<button data-w="day" data-n="${k}" aria-label="${shortDate(k)}, ${plural(on[k], 'workout')}">${i + 1}</button>` : `<span class="${k === today() ? 'now' : ''}">${i + 1}</span>`; });
  const count = Object.keys(on).filter(k => k.startsWith(month)).length;
  return `<div class="top">${backTo}<div class="days"><button data-w="month" data-i="-1" aria-label="Previous month">${ic('M15 5l-7 7 7 7')}</button><div><h1>${first.toLocaleDateString('en-US', { month: 'long' })}</h1><p>${y}, ${plural(count, 'day')} trained</p></div><button data-w="month" data-i="1" aria-label="Next month" ${month >= today().slice(0, 7) ? 'disabled' : ''}>${ic('M9 5l7 7-7 7')}</button></div></div>` +
    `<section><div class="cal">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(x => `<small>${x}</small>`).join('')}${'<i></i>'.repeat(first.getDay())}${cells.join('')}</div></section>` +
    `<section><h2>Workouts per week</h2><div class="weeks" role="img" aria-label="Workouts per week, last 8 weeks: ${v.join(', ')}">${weeks.map((k, i) => `<div><b>${v[i]}</b><i style="height:${v[i] / mx * 90}px"></i><small>${i % 2 ? shortDate(k).split(',')[0] : ''}</small></div>`).join('')}</div></section>`;
}

/* ---------- charts: straight lines over time, drag or tap to read a value ---------- */
const plots = {};
const dayNo = k => Math.round(+dateOf(k.slice(0, 10)) / 864e5);
function trend(key, points, { unit, from, to, goal, week } = {}) {
  delete plots[key];
  if (!points.length) return '<p class="none">Nothing to chart yet</p>';
  const v = points.map(p => p.v), t0 = dayNo(from || points[0].id), t1 = dayNo(to || points.at(-1).id), lo = Math.min(...v), hi = Math.max(...v);
  const pad = Math.max((hi - lo) * .15, hi * .01, unit === 'cal' ? 250 : .5), step = [.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].find(s => (hi - lo + 2 * pad) / s <= 5) || 20000;
  const a = Math.max(0, Math.floor((lo - pad) / step) * step), b = Math.ceil((hi + pad) / step) * step, Y = y => 170 - (y - a) / (b - a) * 152;
  const xs = points.map(p => t1 > t0 ? 10 + (dayNo(p.id) - t0) / (t1 - t0) * 272 : 146), ys = v.map(Y), last = points.length - 1;
  plots[key] = { points, xs, ys, unit };
  let s = '';
  for (let y = a; y <= b + step / 100; y += step) s += `<line x1="0" x2="292" y1="${Y(y)}" y2="${Y(y)}" stroke="var(--line)"/><text x="335" y="${Y(y) + 4}" text-anchor="end">${lb(y)}</text>`;
  if (week) s += ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => `<text x="${10 + i / 6 * 272}" y="190" text-anchor="middle">${d}</text>`).join('');
  else s += `<text x="4" y="190">${shortDate(from || points[0].id)}</text><text x="290" y="190" text-anchor="end">${shortDate(to || points.at(-1).id)}</text>`;
  if (goal) { // a goal outside the chart sits on its edge with an arrow
    const y = goal > b ? 10 : goal < a ? 170 : Y(goal);
    s += `<line x1="0" x2="292" y1="${y}" y2="${y}" stroke="var(--c1)" stroke-width="2" stroke-dasharray="7 5"/><text x="4" y="${y + (y < 90 ? 15 : -6)}" class="gl">Goal ${n(goal)}${goal > b ? ' ↑' : goal < a ? ' ↓' : ''}</text>`;
  }
  return `<p id="pv-${key}" class="pv" aria-live="polite">${plotText(key, last)}</p><svg class="plot" data-plot="${key}" viewBox="0 0 335 196" role="img" aria-label="${plural(points.length, 'point')} from ${shortDate(points[0].id)} to ${shortDate(points.at(-1).id)}, lowest ${lb(lo)}, highest ${lb(hi)} ${unit}">${s}<polyline points="${xs.map((x, i) => x.toFixed(1) + ',' + ys[i].toFixed(1)).join(' ')}" fill="none" stroke="var(--red)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>` +
    (points.length <= 31 ? xs.map((x, i) => `<circle cx="${x}" cy="${ys[i]}" r="4" fill="var(--bg)" stroke="var(--red)" stroke-width="2.5"/>`).join('') : '') +
    (week ? xs.map((x, i) => `<text class="pl" x="${Math.min(270, Math.max(20, x))}" y="${ys[i] + (ys[i] < 34 || v[i] < (v[i - 1] ?? v[i + 1] ?? 0) ? 20 : -11)}" text-anchor="middle">${unit === 'cal' ? n(v[i]) : lb(v[i])}</text>`).join('') : '') +
    `<line class="px" y1="12" y2="172" x1="${xs[last]}" x2="${xs[last]}" stroke="var(--soft)"/><circle class="pc" r="5" cx="${xs[last]}" cy="${ys[last]}" fill="var(--red)" stroke="var(--bg)" stroke-width="2"/></svg>`;
}
const chart = (points, unit, key = 'ex') => trend(key, points, { unit });
const plotText = (key, i) => { const { points, unit } = plots[key], { v, id } = points[i]; return `<b>${unit === 'cal' ? n(v) : lb(Math.round(v * 100) / 100)} ${unit}</b> ${shortDate(id)}`; };
function readPlot(ev) {
  const el = ev.target.closest?.('[data-plot]'), key = el?.dataset.plot, p = plots[key]; if (!p) return;
  const r = el.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * 335, line = el.querySelector('.px'), dot = el.querySelector('.pc');
  const i = p.xs.reduce((a, y, k) => Math.abs(y - x) < Math.abs(p.xs[a] - x) ? k : a, 0);
  line.setAttribute('x1', p.xs[i]); line.setAttribute('x2', p.xs[i]); dot.setAttribute('cx', p.xs[i]); dot.setAttribute('cy', p.ys[i]); $('pv-' + key).innerHTML = plotText(key, i);
}
$('phone').addEventListener('pointerdown', readPlot);
$('phone').addEventListener('pointermove', readPlot);
const CHARTS = [
  [['e', 'Estimated 1-rep max', 'lb'], ['h', 'Heaviest set', 'lb'], ['vol', 'Total volume', 'lb'], ['m', 'Most reps without weight', 'reps']],
  [['m', 'Longest', 'sec'], ['tot', 'Total time', 'sec']],
  [['h', 'Distance', 'mi'], ['m', 'Time', 'min']],
];
function exPoints(name, k) {
  return [...S.work].reverse().flatMap(w => {
    const l = w.ex.filter(e => same(e.n, name)); if (!l.length) return [];
    const b = l.reduce((b, e) => addBest(b, e, w.id), {}), v = k === 'vol' ? l.reduce((a, e) => a + volume(e), 0) : k === 'tot' ? l.reduce((a, e) => a + e.sets.reduce((a, s) => a + s[1], 0), 0) : b[k]?.v;
    return v ? [{ id: w.id, v }] : [];
  });
}
function exerciseSheet(name) {
  const b = bests(name), t = typeOf(name), fact = (k, l, v) => b[k] ? `<div class="fact"><span>${l}<small class="none" style="display:block;padding:0">${shortDate(b[k].id)}</small></span><b>${v(b[k])}</b></div>` : '';
  const past = S.work.flatMap(w => w.ex.filter(e => same(e.n, name)).map(e => [w, e])), kinds = CHARTS[t].filter(([k]) => exPoints(name, k).length), say = x => baseText(x.s, t);
  const reps = {}; if (!t) for (const [, e] of past) for (const s of e.sets) if (s[2] !== 'W' && s[0] && s[1] <= 12 && s[0] > (reps[s[1]] || 0)) reps[s[1]] = s[0];
  cur = { ...cur, name };
  open(head(name) + `<p class="none">${partOf(name)}${past.length ? `. Done ${plural(past.length, 'time')}, ${plural(past.reduce((a, [, e]) => a + e.sets.length, 0), 'set')}` : ''}</p>` +
    (past.length ? fact('h', t === 2 ? 'Farthest' : 'Heaviest', say) + fact('e', 'Best estimated 1-rep max', x => n(x.v) + ' lb') + fact('x', 'Most volume in a set', say) + fact('m', t ? 'Longest' : 'Most reps without weight', say) : '') +
    (kinds.length ? `<h2 style="margin-top:20px">Progress</h2>${kinds.length > 1 ? `<select id="ck" aria-label="What to chart">${options(kinds, kinds[0][0])}</select>` : ''}<div id="chart">${chart(exPoints(name, kinds[0][0]), kinds[0][2])}</div>` : '') +
    (Object.keys(reps).length ? `<details><summary>Best weight for each rep count</summary><div class="reps"><small>Reps</small><small>Best done</small><small>Estimated</small>${Array.from({ length: 12 }, (_, i) => `<b>${i + 1}</b><span>${reps[i + 1] ? lb(reps[i + 1]) + ' lb' : '–'}</span><span>${b.e ? n(i ? b.e.v / (1 + (i + 1) / 30) : b.e.v) + ' lb' : '–'}</span>`).join('')}</div></details>` : '') +
    `<h2 style="margin-top:20px">History</h2>${past.slice(0, 20).map(([w, e]) => `<div class="row"><span>${shortDate(w.id)}<small>${setsText(e)}</small>${e.note ? `<small>${esc(e.note)}</small>` : ''}</span></div>`).join('') || '<p class="none">Not done yet</p>'}${past.length > 20 ? `<p class="none" style="padding-top:12px">Showing the latest 20 of ${n(past.length)}</p>` : ''}${infoOf(name).p && !past.length ? '<button class="link" data-w="delex">Delete this exercise</button>' : ''}`);
}

/* ---------- body tab: S.body = {name: [[date, value]] oldest first}, S.aim = {w: goal weight, rate: lb a week, from: weight when it was set} ---------- */
const GEAR = 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M19.4 15l1.1 2-2.1 2.1-2-1.1-2.2.9L13.5 21h-3l-.7-2.1-2.2-.9-2 1.1L3.5 17l1.1-2-.9-2.2L2 12l1.7-.8.9-2.2-1.1-2 2.1-2.1 2 1.1 2.2-.9.7-2.1h3l.7 2.1 2.2.9 2-1.1 2.1 2.1-1.1 2 .9 2.2 1.7.8-1.7.8z';
const gear = (low = '') => `<button class="gear ${low}" data-tab="Settings" aria-label="Goals and settings">${ic(GEAR)}</button>`;
const SHORT = { Shoulders: 'Shoulder', Hips: 'Hip', 'Left arm': 'L bicep', 'Right arm': 'R bicep', 'Left thigh': 'L thigh', 'Right thigh': 'R thigh', 'Left calf': 'L calf', 'Right calf': 'R calf' };
let range = 'M', off = 0, span = 28;
const signed = (x, d = 1) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(d)}`;
const weights = () => S.body.Weight || [];
// Straight-line fit through the weigh-ins, in lb a day. One odd day moves this far less than comparing first and last.
function slope(l) {
  const x = l.map(p => dayNo(p[0])), mx = x.reduce((a, b) => a + b, 0) / x.length, my = l.reduce((a, p) => a + p[1], 0) / l.length;
  const d = x.reduce((a, b) => a + (b - mx) ** 2, 0); return d ? x.reduce((a, b, i) => a + (b - mx) * (l[i][1] - my), 0) / d : 0;
}
// Past days with a full food log. A day under half your usual was probably not finished, so it is skipped.
function eaten() {
  const all = Object.keys(S.days).filter(k => k < today()).map(k => [k, kcal(k)]).filter(x => x[1] > 0), v = all.map(x => x[1]).sort((a, b) => a - b), least = (v[v.length >> 1] || 0) / 2;
  return { days: new Map(all.filter(x => x[1] >= least)), short: all.filter(x => x[1] < least).map(x => x[0]) };
}
/* The calculator. A pound is about 3,500 calories, so:
   calories that hold your weight = average eaten - (lb a day gained x 3,500), and your target adds the pace you want. */
function advise(days) {
  const from = shift(today(), -days), e = eaten(), food = [...e.days].filter(x => x[0] >= from), w = weights().filter(x => x[0] >= from), len = w.length ? dayNo(w.at(-1)[0]) - dayNo(w[0][0]) : 0;
  const out = { food: food.length, weigh: w.length, len, skipped: e.short.filter(k => k >= from).length, ready: food.length >= 7 && w.length >= 4 && len >= 10 };
  if (food.length) out.avg = food.reduce((a, x) => a + x[1], 0) / food.length;
  if (!out.ready) return out;
  const day = slope(w), now = weights().at(-1)[1];
  out.week = day * 7; out.hold = out.avg - day * 3500;
  if (!S.aim.w) return out;
  out.pace = Math.abs(S.aim.w - now) < 1 ? 0 : Math.sign(S.aim.w - now) * S.aim.rate;
  const want = out.hold + out.pace * 500, near = Math.min(out.avg + 500, Math.max(out.avg - 500, want)); // no more than 500 at a time
  out.capped = Math.abs(want - near) > 1;
  out.target = Math.max(1500, Math.round(near / 50) * 50); out.floor = near < 1475;
  out.diff = Math.round((out.target - out.avg) / 10) * 10;
  return out;
}
function adviceHtml() {
  const a = advise(span), pick = `<select id="aspan" aria-label="Period to use">${options([[14, 'Last 2 weeks'], [28, 'Last 4 weeks'], [56, 'Last 8 weeks']], span)}</select>`, fact = (t, v) => `<div class="fact"><span>${t}</span><b>${v}</b></div>`;
  const need = [a.food < 7 && plural(7 - a.food, 'more full day') + ' of food', a.weigh < 4 && plural(4 - a.weigh, 'more weigh-in'), a.weigh >= 4 && a.len < 10 && 'weigh-ins at least 10 days apart'].filter(Boolean);
  if (!a.ready) return pick + `<p class="big">Not enough data yet</p><p class="none">For this period you still need ${need.join(' and ')}.</p>${a.avg ? fact('Average eaten', n(a.avg) + ' cal') : ''}`;
  const facts = fact('Average eaten', n(a.avg) + ' cal') + fact('Weight trend', signed(a.week, 2) + ' lb a week') + fact('Calories to hold your weight', 'about ' + n(Math.round(a.hold / 10) * 10));
  const how = `<details><summary>How this is worked out</summary><p class="none">A pound of body weight is about 3,500 calories. Your average of ${n(a.avg)} came with a trend of ${signed(a.week, 2)} lb a week, so holding steady takes about ${n(Math.round(a.hold / 10) * 10)}.${a.target ? ` ${a.pace ? `Aiming for ${signed(a.pace, 2)} lb a week changes that by ${signed(a.pace * 500, 0)} a day.` : 'You are at your goal weight, so the target holds you there.'}` : ''}${a.capped ? ' It never suggests changing more than 500 at a time.' : ''}${a.floor ? ' It never suggests less than 1,500.' : ''} It uses ${plural(a.food, 'day')} of food and ${plural(a.weigh, 'weigh-in')}${a.skipped ? `, and skipped ${plural(a.skipped, 'day')} that looked only partly logged` : ''}. It is an estimate, and water weight can shift it.</p></details>`;
  if (!S.aim.w) return pick + facts + `<p class="none" style="padding-top:12px">Set a goal weight to get a calorie suggestion.</p><button class="go" data-w="aim">Set a goal weight</button>` + how;
  const say = Math.abs(a.diff) < 75 ? 'Keep eating what you are eating' : `Eat about ${n(Math.abs(a.diff))} ${a.diff > 0 ? 'more' : 'less'} a day`;
  return pick + `<p class="big" style="padding-bottom:2px">${say}</p><p class="none">${a.capped || a.floor ? `${n(a.target)} a day is a first step toward ${lb(S.aim.w)} lb. Check back here in 2 weeks before changing it again.` : a.pace ? `About ${n(a.target)} a day should move you toward ${lb(S.aim.w)} lb at ${lb(S.aim.rate)} lb a week.` : `About ${n(a.target)} a day should hold you at ${lb(S.aim.w)} lb.`}</p>${facts}` +
    (a.target === S.goal.k ? '<p class="none" style="padding-top:12px">Your daily goal is already set to this.</p>' : `<button class="go" data-w="usetarget" data-i="${a.target}">Change my daily goal from ${n(S.goal.k)} to ${n(a.target)}</button>`) + how;
}
function period() { // the dates the two charts cover
  const now = new Date(), y = now.getFullYear(), m = now.getMonth(), t = today();
  if (range === 'W') { const a = shift(t, -now.getDay() + off * 7); return [a, shift(a, 6)]; }
  if (range === 'M') return [keyOf(new Date(y, m + off, 1)), keyOf(new Date(y, m + off + 1, 0))];
  if (range === '3M') return [keyOf(new Date(y, m - 2 + off * 3, 1)), keyOf(new Date(y, m + 1 + off * 3, 0))];
  if (range === 'Y') return [`${y + off}-01-01`, `${y + off}-12-31`];
  const first = [weights()[0]?.[0], ...eaten().days.keys()].filter(Boolean).sort()[0] || t; return [first, t];
}
function bodyCharts() {
  const [a, b] = period(), e = eaten().days, inside = weights().filter(x => x[0] >= a && x[0] <= b), late = weights().at(-1);
  const food = []; for (let k = a, c = 0; k <= b && k < today() && c < 4000; k = shift(k, 1), c++) { const l = Array.from({ length: 7 }, (_, i) => e.get(shift(k, -i))).filter(Boolean); if (l.length >= 3) food.push({ id: k, v: Math.round(l.reduce((x, y) => x + y, 0) / l.length) }); }
  const days = [...e].filter(x => x[0] >= a && x[0] <= b), mean = l => l.reduce((x, y) => x + y[1], 0) / l.length, o = { from: a, to: b, week: range === 'W' };
  return `<div class="seg" role="group" aria-label="Period">${['W', 'M', '3M', 'Y', 'All'].map(r => `<button data-w="range" data-n="${r}" aria-pressed="${range === r}">${r}</button>`).join('')}</div>` +
    `<div class="days"><button data-w="shiftrange" data-i="-1" aria-label="Earlier" ${range === 'All' ? 'disabled' : ''}>${ic('M15 5l-7 7 7 7')}</button><b>${shortDate(a)} – ${shortDate(b)}</b><button data-w="shiftrange" data-i="1" aria-label="Later" ${off >= 0 || range === 'All' ? 'disabled' : ''}>${ic('M9 5l7 7-7 7')}</button></div>` +
    `<h3>Weight${inside.length ? `<small>Average ${mean(inside).toFixed(1)} lb</small>` : ''}</h3>${inside.length ? trend('w', inside.map(([id, v]) => ({ id, v })), { ...o, unit: 'lb', goal: S.aim.w }) : `<p class="none">No weigh-ins in this period.${late ? ` Your latest was ${shortDate(late[0])}.` : ''}</p>`}` +
    `<h3>Food<small>${days.length ? `Average ${n(mean(days))} cal a day` : ''}</small></h3>${food.length ? trend('f', food, { ...o, unit: 'cal', goal: S.goal.k }) + '<p class="none">Each point is a 7-day average, up to and including that day.</p>' : '<p class="none">Not enough food logged in this period.</p>'}`;
}
function gauge() {
  const l = weights(), now = l.at(-1), g = S.aim.w, from = S.aim.from || l[0]?.[1], part = now && g && from !== g ? Math.min(1, Math.max(0, (now[1] - from) / (g - from))) : 0;
  const week = now && l.findLast(x => x[0] <= shift(now[0], -7) && x[0] >= shift(now[0], -14)), recent = l.filter(x => now && x[0] >= shift(now[0], -28)), day = recent.length >= 4 ? slope(recent) : 0;
  const left = now && g ? g - now[1] : 0, days = day && left / day > 0 ? left / day : 0, arc = Math.PI * 112;
  const eta = !g ? '–' : now && Math.abs(left) < .5 ? 'Reached' : days && days < 1500 && now[0] >= shift(today(), -14) ? shortDate(shift(today(), Math.round(days))) : '–';
  return `<div class="top">${gear()}<h1>Body</h1><button class="gauge" data-w="body" data-n="Weight" aria-label="Weight, ${now ? lb(now[1]) + ' lb' : 'nothing logged'}. Log or see history"><svg viewBox="0 0 280 150"><path d="M28 136a112 112 0 0 1 224 0" fill="none" stroke="var(--rim)" stroke-width="16" stroke-linecap="round"/>${part ? `<path d="M28 136a112 112 0 0 1 224 0" fill="none" stroke="var(--red)" stroke-width="16" stroke-linecap="round" stroke-dasharray="${part * arc} ${arc * 2}"/>` : ''}<g fill="currentColor" text-anchor="middle"><text x="140" y="108" font-size="50" font-weight="800">${now ? lb(now[1]) : '–'}</text><text x="140" y="134" font-size="16">${now ? 'lb, ' + ago(now[0]) : 'Tap to log your weight'}</text></g></svg></button>` +
    `<div class="mac">${[['Recent change', l.length > 1 ? signed(now[1] - l.at(-2)[1]) + ' lb' : '–'], ['7-day change', week ? signed(now[1] - week[1]) + ' lb' : '–'], [g ? `Reach ${lb(g)} lb` : 'Goal date', eta]].map(([t, v]) => `<div><span>${t}</span><b>${v}</b></div>`).join('')}</div></div>`;
}
const MAN = '<svg class="man" viewBox="0 0 120 330" aria-hidden="true"><g fill="var(--rim)"><ellipse cx="60" cy="25" rx="15" ry="19"/><path d="M52 38h16v12c4 5 15 6 23 10 5 3 7 8 7 14l-10 38c-1 14 3 24 4 44H28c1-20 5-30 4-44L22 74c0-6 2-11 7-14 8-4 19-5 23-10z"/><path d="M29 60c-8 3-11 10-12 19l-5 40-6 36c-1 6 0 14 3 16 4 1 6-5 7-13l9-36 11-44zM91 60c8 3 11 10 12 19l5 40 6 36c1 6 0 14-3 16-4 1-6-5-7-13l-9-36-11-44z"/><path d="M28 152h31l-2 66c0 20-2 40-5 62l-1 14 3 12c0 5-14 5-15 0l1-26c-7-22-6-38-5-54-4-22-8-48-7-74zM92 152H61l2 66c0 20 2 40 5 62l1 14-3 12c0 5 14 5 15 0l-1-26c7-22 6-38 5-54 4-22 8-48 7-74z"/></g></svg>';
function bodyScreen() {
  const card = k => { const u = BODY.find(x => x[0] === k)[1], l = S.body[k]?.at(-1); return `<button class="part" data-w="body" data-n="${k}"><small>${SHORT[k] || k}</small><b>${l ? lb(l[1]) : '–'}</b> ${l ? u : ''}</button>`; };
  const L = ['Neck', 'Left arm', 'Chest', 'Abdomen', 'Left thigh', 'Left calf'], R = ['Shoulders', 'Right arm', 'Waist', 'Hips', 'Right thigh', 'Right calf'], waist = S.body.Waist?.at(-1)?.[1], hip = S.body.Hips?.at(-1)?.[1];
  return gauge() + `<section class="two"><button class="go" style="margin:0" data-w="body" data-n="Weight">Log weight</button><button class="wide" style="height:52px" data-w="aim">${S.aim.w ? `Goal ${lb(S.aim.w)} lb` : 'Set a goal'}</button></section>` +
    `<section id="bcharts">${bodyCharts()}</section><section><h2>Calorie calculator</h2><div id="advice">${adviceHtml()}</div></section>` +
    `<section><h2>Measurements</h2><p class="none">Tap one to log it. In inches.</p><div class="parts"><div>${L.map(card).join('')}</div>${MAN}<div>${R.map(card).join('')}</div></div><div class="fact"><span>Waist-hip ratio</span><b>${waist && hip ? (waist / hip).toFixed(2) : '–'}</b></div><button class="row" data-w="body" data-n="Body fat"><span>Body fat</span><b>${S.body['Body fat'] ? lb(S.body['Body fat'].at(-1)[1]) + ' %' : '–'}</b></button></section>`;
}
function bodySheet(k) {
  const u = BODY.find(x => x[0] === k)[1], l = S.body[k] || []; cur = { body: k };
  open(head(k) + `<form id="bodyf"><div class="two"><div><label for="bv">${k} (${u})</label><input id="bv" inputmode="decimal" autocomplete="off" required placeholder="${l.length ? lb(l.at(-1)[1]) : ''}"></div><div><label for="bd">Date</label><input id="bd" type="date" max="${today()}" value="${today()}"></div></div><button class="go" type="submit">Log it</button></form>${l.length ? `<div style="margin-top:20px">${chart(l.map(([id, v]) => ({ id, v })), u, 'bs')}</div>` : ''}` +
    [...l].reverse().slice(0, 30).map(([d, v]) => `<div class="row"><span>${shortDate(d)}</span><b>${lb(v)} ${u}</b><button class="mini" data-w="delbody" data-n="${d}" aria-label="Remove ${shortDate(d)}">Remove</button></div>`).join(''));
}
function aimSheet() {
  open(head('Goal weight') + `<form id="aimf"><div class="two"><div><label for="aw">Goal (lb)</label><input id="aw" inputmode="decimal" autocomplete="off" value="${S.aim.w ? lb(S.aim.w) : ''}"></div><div><label for="ar">Pace</label><select id="ar">${options([.25, .5, .75, 1, 1.5].map(x => [x, x + ' lb a week']), S.aim.rate)}</select></div></div><p class="none" style="padding-top:12px">The app works out whether that means gaining or losing. Leave the goal empty to turn it off.</p><button class="go" type="submit">Save</button></form>`);
}
/* Renpho's CSV export: finds the date, weight and body fat columns by name, and keeps the first weigh-in of each day. */
function readScale(s) {
  const rows = s.replace(/^\ufeff/, '').split(/\r?\n/).filter(x => x.trim()).map(x => [...x.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(m => (m[1] ?? m[2]).trim()));
  const h = rows.findIndex(r => r.some(c => /^weight/i.test(c)) && r.some(c => /date|time/i.test(c))); if (h < 0) return null;
  const H = rows[h], at = re => H.findIndex(c => re.test(c)), wi = at(/^weight/i), fi = at(/^body\s*fat/i), di = at(/date/i) >= 0 ? at(/date/i) : at(/time/i), ti = H.findIndex((c, i) => i !== di && /time/i.test(c));
  const kg = /kg/i.test(H[wi]) || rows.slice(h + 1).some(r => /kg/i.test(r[wi])), body = rows.slice(h + 1), dmy = body.some(r => +/^(\d{1,2})[./-]\d{1,2}[./-]\d{4}/.exec(r[di] || '')?.[1] > 12), W = {}, F = {};
  for (const r of body) {
    const c = r[di] || '', y = /(\d{4})[./-](\d{1,2})[./-](\d{1,2})/.exec(c), z = /(\d{1,2})[./-](\d{1,2})[./-](\d{4})/.exec(c), d = y ? [+y[1], +y[2], +y[3]] : z ? [+z[3], +z[dmy ? 2 : 1], +z[dmy ? 1 : 2]] : null, p = d ? new Date(d[0], d[1] - 1, d[2]) : new Date(c);
    if (isNaN(p)) continue;
    const k = keyOf(p), q = /(\d{1,2}):(\d\d)(?::\d\d)?\s*([ap]m)?/i.exec(c + ' ' + (ti >= 0 ? r[ti] : '')), min = q ? (q[3] ? +q[1] % 12 + (/p/i.test(q[3]) ? 12 : 0) : +q[1]) * 60 + +q[2] : 0, w = num(r[wi]) * (kg ? 2.20462 : 1), f = fi >= 0 ? num(r[fi]) : 0;
    if (k > today()) continue;
    if (w > 20 && w < 1000 && (!W[k] || min < W[k][0])) W[k] = [min, Math.round(w * 10) / 10];
    if (f && f < 80 && (!F[k] || min < F[k][0])) F[k] = [min, f];
  }
  const l = x => Object.entries(x).map(([k, v]) => [k, v[1]]).sort((a, b) => a[0] < b[0] ? -1 : 1); return Object.keys(W).length ? { Weight: l(W), 'Body fat': l(F) } : null;
}
function askBody(body, aim) {
  const w = body.Weight || [], other = Object.entries(body).filter(([k, l]) => k !== 'Weight' && l.length).length; cur = { body, aim };
  open(head('Import measurements?') + `<p class="none">${w.length ? `${plural(w.length, 'weigh-in')} from ${shortDate(w[0][0])} to ${shortDate(w.at(-1)[0])}, first ${lb(w[0][1])} lb and last ${lb(w.at(-1)[1])} lb. ` : ''}${other ? `${plural(other, 'other measurement')}. ` : ''}Days you already logged stay as they are.</p><button class="go" data-w="importbody">Import</button>`);
}

/* ---------- PR graph: your best so far, a point each time you beat it ---------- */
let prName = '', prKind = 'h';
function prPoints(name, k) { let best = 0; return exPoints(name, k).filter(p => p.v > best + .01 && (best = p.v)); }
function prSection() {
  const l = exNames().filter(x => !typeOf(x) && exPoints(x, 'h').length); if (!l.length) return '';
  if (!l.includes(prName)) prName = l[0];
  return `<section><h2>PR graph</h2><select id="pe" aria-label="Exercise">${options(l, prName)}</select><select id="pk" aria-label="Type of record">${options([['h', 'Heaviest weight'], ['e', 'Estimated 1-rep max']], prKind)}</select><div id="prchart">${prChart()}</div></section>`;
}
function prChart() { const p = prPoints(prName, prKind); return trend('pr', p, { unit: 'lb' }) + (p.length ? `<p class="none">${p.length > 1 ? `Up ${lb(Math.round((p.at(-1).v - p[0].v) * 10) / 10)} lb over ${plural(p.length - 1, 'new record')} since ${shortDate(p[0].id)}` : 'Your first mark. Beat it to add a point.'}</p>` : ''); }

/* ---------- finished workouts ---------- */
function workSheet(i) {
  const w = S.work[i], rec = allRecords()[w.id], vol = w.ex.reduce((a, e) => a + volume(e), 0); cur = { i };
  open(head(w.n) + `<p class="none">${dateOf(w.id.slice(0, 10)).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}${w.min ? `, ${w.min} min` : ''}${vol ? `. ${n(vol)} lb lifted in total` : ''}</p>${w.note ? `<p class="none">${esc(w.note)}</p>` : ''}` +
    w.ex.map((e, j) => `<button class="row ${joined(w.ex, j)}" data-w="exercise" data-n="${esc(e.n)}"><span>${esc(e.n)}<small>${setsText(e)}</small>${e.note ? `<small>${esc(e.note)}</small>` : ''}${rec[j] ? `<small class="pr">PR: ${rec[j].join(', ')}</small>` : ''}</span></button>`).join('') +
    `<button class="go" data-w="again">Do this workout again</button><div class="two"><button class="link" data-w="editwork">Edit</button><button class="link" data-w="sharework">Share</button><button class="link" data-w="astpl">Save as template</button><button class="link" data-w="delwork">Delete</button></div>`);
}
const counted = l => Math.max(1, l.filter(s => s !== 'W').length);
const shape = (ex, type) => ex.map(e => ({ n: e.n, ...(e.j ? { j: 1 } : {}), sets: counted(e.sets.map(s => s[type])) }));

/* ---------- templates ---------- */
function tplSheet(i, keep) {
  const x = S.tpl[i], l = S.work.find(w => same(w.n, x.n)); if (!keep) cur = { ti: i, off: new Set() };
  const y = keep ? $('sheet').scrollTop : 0, k = x.ex.length - cur.off.size;
  open(head(x.n) + `<p class="none">${l ? 'Last done ' + ago(l.id) : 'Not done yet'}. Tap an exercise to leave it out today.</p>` + x.ex.map((e, j) => { const p = lastTime(e.n), on = !cur.off.has(j); return `<button class="row pickrow ${joined(x.ex, j)}" data-w="leave" data-i="${j}" aria-pressed="${on}"><span>${e.sets} × ${esc(e.n)}<small>${p ? 'Last: ' + setsText(p.e) : 'No history yet'}</small></span><i>${on ? ic('M5 12l5 5 9-10', 18) : ''}</i></button>`; }).join('') +
    `<button class="go stick" data-w="start">${!k ? 'Start and choose exercises' : k < x.ex.length ? `Start with ${k} of ${x.ex.length}` : 'Start workout'}</button><button class="link" data-w="edittpl">Edit template</button>`);
  $('sheet').scrollTop = y;
}
function tplEdit() {
  const { t, ti } = cur, y = $('shade').hidden ? 0 : $('sheet').scrollTop, tool = (a, i, d, l, off = '', j = '') => `<button class="plus" data-w="${a}" data-i="${i}" data-j="${j}" aria-label="${l} ${esc(t.ex[i].n)}" ${off}>${ic(d, 18)}</button>`;
  open(head(ti == null ? 'New template' : 'Edit template') + `<label for="tn">Name</label><input id="tn" maxlength="60" value="${esc(t.n)}" placeholder="Push Day"><label for="tf">Folder (optional)</label><input id="tf" maxlength="30" value="${esc(t.f || '')}">` +
    t.ex.map((e, i) => `<div class="tx ${joined(t.ex, i)}"><b>${esc(e.n)}</b><div class="tools">${tool('sets', i, 'M5 12h14', 'Fewer sets of', '', -1)}<span>${plural(e.sets, 'set')}</span>${tool('sets', i, PLUS, 'More sets of', '', 1)}${tool('up', i, 'M12 19V5M6 11l6-6 6 6', 'Move up', i ? '' : 'disabled')}${tool('drop', i, 'M6 6l12 12M18 6L6 18', 'Remove')}</div>${i < t.ex.length - 1 ? `<button class="mini" data-w="join" data-i="${i}" aria-pressed="${!!e.j}">Superset with next: ${e.j ? 'on' : 'off'}</button>` : ''}</div>`).join('') +
    `<button class="wide" data-w="addex">${ic(PLUS, 20)}Add exercises</button><button class="go" data-w="savetpl">Save template</button>${ti == null ? '' : '<div class="two"><button class="link" data-w="copytpl">Duplicate</button><button class="link" data-w="deltpl">Delete</button></div>'}`);
  $('sheet').scrollTop = y;
}

/* ---------- choosing exercises: pick several at once, or one when replacing ---------- */
let found = [], chosen = [];
function exList(q, part) {
  q = q.trim(); found = findEx(q, part);
  return found.map((x, i) => { const on = chosen.includes(x); return `<button class="row pickrow" data-w="pickex" data-i="${i}" ${cur.swap == null ? `aria-pressed="${on}"` : ''}><span>${esc(x)}<small>${partOf(x)}</small></span>${cur.swap == null ? `<i>${on ? ic('M5 12l5 5 9-10', 18) : ''}</i>` : next}</button>`; }).join('') +
    (found.some(x => same(x, q)) ? '' : `<button class="wide" data-w="newex">${ic(PLUS, 20)}${q ? 'Create “' + esc(q) + '”' : 'Create an exercise'}</button>`);
}
const addLabel = () => chosen.length ? 'Add ' + plural(chosen.length, 'exercise') : 'Choose exercises above';
function exSheet(keep) {
  if (!keep) chosen = [];
  open(head(cur.swap == null ? 'Add exercises' : 'Replace with') + `<input id="eq" type="search" maxlength="60" placeholder="Search exercises" aria-label="Search exercises">${partPick('ep')}<div id="eres">${exList('', '')}</div>${cur.swap == null ? `<button class="go stick" data-w="addpicked" ${chosen.length ? '' : 'disabled'}>${addLabel()}</button>` : ''}`);
}
const liveEx = name => { const l = lastTime(name)?.e, t = typeOf(name); return { n: name, ...(t ? { t } : {}), ...(l?.note ? { note: l.note } : {}) }; };
const blanks = k => Array.from({ length: k }, () => [null, null, 0, '', 0]);

/* ---------- the workout in progress ----------
   A set is [lb, reps, done, type, rpe]; null means not typed yet, so last time's number is shown in grey and used. */
const packed = s => s[3] || s[4] ? [s[0] || 0, s[1], s[3] || '', s[4] || 0] : [s[0] || 0, s[1]];
const doneSets = e => ({ ...e, sets: e.sets.filter(s => s[2] && s[1] > 0).map(packed) });
function prior(e, j) { // the matching set last time: warm-ups line up with warm-ups, working sets with working sets
  const w = e.sets[j][3] === 'W', p = lastTime(e.n, S.live.of)?.e.sets.filter(s => (s[2] === 'W') === w); if (!p?.length) return null;
  return p[Math.min(e.sets.slice(0, j).filter(s => (s[3] === 'W') === w).length, p.length - 1)];
}
function begin(name, ex, tp) {
  if (S.live) { close(); return toast('Finish or discard your current workout first.'); }
  S.live = { n: name, at: Date.now(), last: 0, rest: 0, len: 0, ...(tp ? { tp } : {}), ex: ex.map(e => ({ ...liveEx(e.n), ...(e.j ? { j: 1 } : {}), sets: blanks(e.sets) })) };
  $('toast').hidden = true; page = 'live'; tab = 'Workout'; close(); draw(); flush(); tick();
}
function liveScreen() {
  const L = S.live;
  return `<div class="top live"><div class="mh"><button class="backb" data-w="home" aria-label="Back to workouts">${ic('M15 5l-7 7 7 7', 20)}</button><div style="flex:1"><h1>${esc(L.n)}</h1><p id="el">${L.of ? 'Editing ' + shortDate(L.of) : clock(Date.now() - L.at)}</p></div>${L.of ? '' : `<button class="backb" data-w="timer" aria-label="Rest timer">${ic('M12 8v5l3 2M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16M10 2h4', 24)}</button>`}<button class="fin" data-w="finish">${L.of ? 'Save' : 'Finish'}</button></div><div id="rest" hidden><span></span><button data-w="more" data-j="-15" aria-label="15 seconds less">−15</button><button data-w="more" data-j="15" aria-label="15 seconds more">+15</button><button data-w="skip">Skip</button><i><u></u></i></div></div>` +
    L.ex.map((e, i) => {
      const r = broke(bests(e.n, L.of), doneSets(e)), [ua, ub] = e.t === 2 ? ['mi', 'Min'] : ['lb', e.t ? 'Sec' : 'Reps']; let k = 0;
      return `<section class="${joined(L.ex, i)}"><div class="mh"><button class="nm" data-w="exopt" data-i="${i}" aria-label="Options for ${esc(e.n)}">${esc(e.n)}${e.note ? `<small>${esc(e.note)}</small>` : ''}${r.length ? `<small class="pr">PR: ${r.join(', ')}</small>` : ''}</button><button class="plus" data-w="exopt" data-i="${i}" aria-label="Options for ${esc(e.n)}">${ic('M5 12h.01M12 12h.01M19 12h.01', 20)}</button></div><div class="set hd"><span>Set</span><span>Last time</span><span>${ua}</span><span>${ub}</span><span></span></div>` +
        e.sets.map((s, j) => {
          const p = prior(e, j), tag = s[3] || ++k, box = (x, l) => `<input data-set="${i}" data-j="${j}" data-k="${x}" inputmode="decimal" autocomplete="off" aria-label="${l}, set ${j + 1} of ${esc(e.n)}" value="${s[x] == null ? '' : lb(s[x])}" placeholder="${p ? lb(p[x]) : ''}">`;
          return `<div class="set ${s[2] ? 'done' : ''}"><button class="tag" data-w="setopt" data-i="${i}" data-j="${j}" aria-label="Set ${j + 1} of ${esc(e.n)}: type, RPE or remove">${tag}${s[4] ? `<small>@${s[4]}</small>` : ''}</button><span>${p ? baseText(p, e.t).replace(' lb', '') + (p[3] ? ' @' + p[3] : '') : '–'}</span>${box(0, ua === 'mi' ? 'Miles' : 'Weight')}${box(1, ub)}<button class="ok" data-w="check" data-i="${i}" data-j="${j}" aria-pressed="${!!s[2]}" aria-label="Set ${j + 1} of ${esc(e.n)} done">${ic('M5 12l5 5 9-10', 20)}</button></div>`;
        }).join('') + `<button class="mini" data-w="addset" data-i="${i}">Add set</button></section>`;
    }).join('') + `<section><button class="wide" data-w="addex">${ic(PLUS, 20)}Add exercises</button><button class="link" data-w="finish">${L.of ? 'Save changes' : 'Finish workout'}</button></section>`;
}
function exOptions(i) {
  const L = S.live, e = L.ex[i], end = i === L.ex.length - 1, row = (a, t, s = '') => `<button class="row" data-w="${a}" data-n="${esc(e.n)}"><span>${t}${s ? `<small>${s}</small>` : ''}</span></button>`; cur = { i };
  open(head(e.n) + `<label for="nt">Note</label><input id="nt" maxlength="300" value="${esc(e.note || '')}"><label for="er">Rest timer for this exercise</label><select id="er">${options([['', `Usual (${S.opt.rest ? clock(S.opt.rest * 1000) : 'off'})`], ...RESTS], infoOf(e.n).rest ?? '')}</select><div style="margin-top:14px">` +
    row('swap', 'Replace exercise') + (e.t ? '' : row('warm', 'Add warm-up sets', 'Three lighter sets worked out from your weight') + row('plates', 'Plate calculator')) + (end ? '' : row('livejoin', `Superset with next: ${e.j ? 'on' : 'off'}`)) + (i ? row('liveup', 'Move up') : '') + (end ? '' : row('livedown', 'Move down')) + row('exercise', 'Records, charts and history') + row('dropex', 'Remove exercise') + '</div>');
}
function setOptions(i, j) {
  const s = S.live.ex[i].sets[j], chip = (a, v, t, on) => `<button data-w="${a}" data-n="${v}" aria-pressed="${on}">${t}</button>`; cur = { i, j };
  open(head('Set ' + (j + 1)) + `<p class="none">${esc(S.live.ex[i].n)}</p><h3>Type</h3><div class="chips">${[['', 'Normal'], ['W', 'Warm-up'], ['D', 'Drop set'], ['F', 'To failure']].map(([v, t]) => chip('settype', v, t, (s[3] || '') === v)).join('')}</div><h3>RPE, how hard it felt</h3><div class="chips">${[0, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map(v => chip('setrpe', v, v || 'None', (s[4] || 0) === v)).join('')}</div><p class="none" style="padding-top:10px">10 means nothing left. 8 means about 2 more reps were possible.</p><button class="link" data-w="dropset">Remove this set</button>`);
}
function warmUp(i) {
  const e = S.live.ex[i], j = e.sets.findIndex(s => s[3] !== 'W'), w = j < 0 ? 0 : e.sets[j][0] ?? prior(e, j)?.[0] ?? 0;
  if (!w) { close(); return toast('Enter your working weight first.'); }
  const least = /barbell/i.test(e.n) ? S.opt.bar : 5, l = [];
  for (const [p, r] of [[.4, 8], [.6, 5], [.8, 3]]) { const x = Math.max(least, Math.round(w * p / 5) * 5); if (x < w && !l.some(y => y[0] === x)) l.push([x, r, 0, 'W', 0]); }
  if (!l.length) { close(); return toast('That weight is too light to need warm-ups.'); }
  commit(plural(l.length, 'warm-up set') + ' added', () => { e.sets = [...l, ...e.sets.filter(s => s[3] !== 'W' || s[2])]; });
}
const PLATES = [45, 35, 25, 10, 5, 2.5];
function plateText() {
  const w = num($('pw').value), bar = +$('pb').value; if (!w) return 'Enter a weight';
  if (w < bar) return `That is less than the ${bar} lb bar`;
  let r = (w - bar) / 2 + 1e-6; const l = [];
  for (const p of PLATES) { const k = Math.floor(r / p); if (k) l.push(k > 1 ? `${k} × ${p}` : `${p}`); r -= k * p; }
  const off = Math.round(r * 200) / 100;
  return `${l.length ? 'Each side: ' + l.join(' + ') : 'Just the bar'}${off >= .5 ? `. Closest you can load is ${lb(w - off)} lb` : ''}`;
}
function plateSheet(i) {
  const e = S.live.ex[i], j = Math.max(0, e.sets.findIndex(s => !s[2])), w = e.sets[j]?.[0] ?? (e.sets[j] && prior(e, j)?.[0]) ?? '';
  open(head('Plate calculator') + `<div class="two"><div><label for="pw">Total weight (lb)</label><input id="pw" inputmode="decimal" value="${w === '' ? '' : lb(half(w))}"></div><div><label for="pb">Bar (lb)</label><select id="pb">${options([[45, '45'], [35, '35'], [25, '25'], [15, '15'], [0, 'No bar']], S.opt.bar)}</select></div></div><p id="po" class="big" role="status"></p>`);
  $('po').textContent = plateText();
}
function flush() { clearTimeout(typing); typing = 0; save().then(ok => ok || toast('Could not save. Phone storage may be full or blocked.')); }
function typeSet({ set, j, k }, v) {
  S.live.ex[set].sets[j][k] = v.trim() === '' ? null : num(v);
  $('toast').hidden = true; clearTimeout(typing); typing = setTimeout(flush, 400);
}
function startRest(sec) { S.live.len = sec * 1000; S.live.rest = Date.now() + S.live.len; wakeAudio(); tick(); }
function tick() {
  const L = S?.live, now = Date.now();
  if (L?.rest && now >= L.rest) { if (now - L.rest < 5000) beep(); L.rest = 0; flush(); }
  stayOn(!!L?.rest && S.opt.awake && !document.hidden);
  const live = tab === 'Workout' && page === 'live', m = $('mini');
  m.hidden = !L || live;
  if (!L) return;
  const rest = L.rest ? 'Rest ' + clock(L.rest - now) : '';
  if (!live) { m.innerHTML = `<span>${esc(L.n)}</span><b>${L.of ? 'Editing' : rest || clock(now - L.at)}</b>`; return; }
  if (!$('rest')) return;
  if (!L.of) $('el').textContent = clock(now - L.at);
  $('rest').hidden = !L.rest;
  if (L.rest) { $('rest').firstChild.textContent = rest; $('rest').querySelector('u').style.width = Math.min(100, (L.rest - now) / (L.len || 1) * 100) + '%'; }
}
function stayOn(want) { // keeps the screen on while you rest, so the timer can beep
  if (want && !awake && navigator.wakeLock) { awake = 'asking'; navigator.wakeLock.request('screen').then(l => { awake = l; l.addEventListener('release', () => { if (awake === l) awake = null; }); }, () => { awake = 'refused'; }); }
  else if (!want && awake && awake !== 'asking') { const l = awake; awake = null; l.release?.(); }
}
function beep() {
  if (!audio || !S.opt.sound) return;
  for (const at of [0, .35]) {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
    o.frequency.value = 880; g.gain.setValueAtTime(.3, t); g.gain.exponentialRampToValueAtTime(.001, t + .3);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .3);
  }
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
    const b = bests(e.n, L.of), had = broke(b, doneSets(e));
    s[0] ??= p?.[0] ?? 0; s[1] = v; s[2] = 1;
    const now = broke(b, doneSets(e)).filter(x => !had.includes(x));
    if (now.length) toast(`New record for ${e.n}: ${now.join(', ').toLowerCase()}`);
    if (!L.of) { L.last = Date.now(); if ((!e.j || i === L.ex.length - 1) && restFor(e.n)) startRest(restFor(e.n)); }
  }
  draw(true); flush();
}
function timerSheet() {
  open(head('Rest timer') + `<div class="chips">${[30, 60, 90, 120, 180, 300].map(s => `<button data-w="rest" data-i="${s}">${clock(s * 1000)}</button>`).join('')}</div><p class="none" style="padding-top:14px">After each set the timer starts by itself at ${S.opt.rest ? clock(S.opt.rest * 1000) : '0:00 (off)'}. Change that in Workout settings, or for one exercise from its menu.</p>`);
}
function settingsSheet() {
  open(head('Workout settings') + `<label for="sr">Rest timer after each set</label><select id="sr" data-opt="rest">${options(RESTS, S.opt.rest)}</select><label for="sb">Usual bar weight (lb)</label><select id="sb" data-opt="bar">${options([45, 35, 25, 15], S.opt.bar)}</select><label class="tick"><input type="checkbox" data-opt="sound" ${S.opt.sound ? 'checked' : ''}>Beep when rest is over</label><label class="tick"><input type="checkbox" data-opt="awake" ${S.opt.awake ? 'checked' : ''}>Keep the screen on while resting</label><button class="wide" data-w="csv" style="margin-top:20px">Export workouts as a spreadsheet (CSV)</button>`);
}

/* ---------- finishing ---------- */
const sameShape = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function finishSheet() {
  const L = S.live, sets = L.ex.flatMap(e => e.sets), k = sets.filter(s => s[2] && s[1] > 0).length, old = S.work.find(w => w.id === L.of), t = S.tpl.find(x => same(x.n, L.tp || ''));
  const now = Date.now(), end = L.last && now - L.last > 18e5 ? L.last : now; // forgot to press Finish: stop the clock at the last set
  const ask = L.of ? '' : t ? (sameShape(shape(L.ex, 3), t.ex.map(e => ({ n: e.n, ...(e.j ? { j: 1 } : {}), sets: e.sets }))) ? '' : `Update the “${t.n}” template with today's changes`) : 'Also save this as a template';
  open(head(L.of ? 'Save changes?' : 'Finish workout?') + `<p class="none">${k} of ${plural(sets.length, 'set')} checked off.${k < sets.length ? ' Unchecked sets are left out.' : ''}</p>${k ? `<form id="finf"><label for="wn">Name</label><input id="wn" required maxlength="60" value="${esc(L.n)}"><label for="wo">Note (optional)</label><input id="wo" maxlength="300" value="${esc(old?.note || '')}"><div class="two when2"><div><label for="wd">Started</label><input id="wd" type="datetime-local" required value="${(L.of || stamp(new Date(L.at))).slice(0, 16)}"></div><div><label for="wm">Minutes</label><input id="wm" inputmode="numeric" value="${L.of ? old?.min || '' : Math.max(1, Math.round((end - L.at) / 60000))}"></div></div>${ask ? `<label class="tick"><input type="checkbox" id="wt2">${esc(ask)}</label>` : ''}<button class="go" type="submit">${L.of ? 'Save changes' : 'Finish workout'}</button></form>` : ''}<button class="link" data-w="discard">${L.of ? 'Discard changes' : 'Discard workout'}</button>`);
}
function finish() {
  const L = S.live, val = i => $(i).value.trim(), name = val('wn'), when = val('wd').slice(0, 16), note = val('wo'), tpl = $('wt2')?.checked; if (!name || !when) return;
  const was = L.of || stamp(new Date(L.at)), taken = new Set(S.work.map(w => w.id)); let id = was.startsWith(when) ? was : when + ':00';
  for (let s = 1; id !== L.of && taken.has(id) && s < 60; s++) id = when + ':' + String(s).padStart(2, '0');
  const w = { id, n: name, min: Math.round(num(val('wm'))), ...(note ? { note } : {}), ex: L.ex.map(doneSets).filter(e => e.sets.length) };
  page = '';
  commit(L.of ? 'Workout updated' : 'Workout saved', () => {
    S.work = [w, ...S.work.filter(x => x.id !== L.of)].sort(newest);
    if (tpl) { const ex = shape(L.ex, 3), t = S.tpl.find(x => same(x.n, L.tp || '')); delete ex.at(-1).j; if (t) t.ex = ex; else S.tpl.push({ n: name, ex }); }
    S.live = null;
  });
}
function csv() {
  const q = s => `"${String(s).replace(/"/g, '""')}"`, rows = ['Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE'];
  for (const w of [...S.work].reverse()) for (const e of w.ex) e.sets.forEach((s, i) => rows.push([w.id.replace('T', ' '), q(w.n), q(w.min ? w.min + 'm' : ''), q(e.n), s[2] || i + 1, e.t === 2 ? 0 : s[0], e.t ? 0 : s[1], e.t === 2 ? s[0] : 0, e.t === 2 ? s[1] * 60 : e.t ? s[1] : 0, q(i ? '' : e.note || ''), q(i ? '' : w.note || ''), s[3] || ''].join(',')));
  shareFile(new File([rows.join('\n')], `workouts-${today()}.csv`, { type: 'text/csv' }));
}
async function shareWork(w) {
  const t = `${w.n}\n${shortDate(w.id)}${w.min ? `, ${w.min} min` : ''}\n\n${w.ex.map(e => e.n + '\n' + e.sets.map(s => '  ' + setText(s, e.t)).join('\n')).join('\n\n')}`;
  try { if (navigator.share) return await navigator.share({ text: t }); await navigator.clipboard.writeText(t); close(); toast('Workout copied'); }
  catch (e) { if (e.name !== 'AbortError') { close(); toast('Could not share this workout.'); } }
}

const ACTS = {
  home() { page = ''; every = false; draw(); },
  resume() { tab = 'Workout'; page = 'live'; draw(); },
  page(d) { page = d.n; month = today().slice(0, 7); draw(); },
  month(d) { const [y, m] = month.split('-').map(Number); month = keyOf(new Date(y, m - 1 + +d.i, 1)).slice(0, 7); draw(true); },
  day(d) { const l = S.work.map((w, i) => [w, i]).filter(([w]) => w.id.startsWith(d.n)); if (l.length === 1) return workSheet(l[0][1]); open(head(shortDate(d.n)) + l.map(([w, i]) => workRow(w, i)).join('')); },
  all() { every = true; draw(true); },
  open(d) { workSheet(+d.i); },
  exercise(d) { exerciseSheet(d.n); },
  settings: settingsSheet, csv, timer: timerSheet, finish: finishSheet,
  body(d) { bodySheet(d.n); },
  aim: aimSheet,
  range(d) { range = d.n; off = 0; $('bcharts').innerHTML = bodyCharts(); },
  shiftrange(d) { off = Math.min(0, off + +d.i); $('bcharts').innerHTML = bodyCharts(); },
  usetarget(d) { const k = +d.i, by = k / S.goal.k; commit('Daily goal is now ' + n(k), () => { for (const x of ['p', 'c', 'f']) S.goal[x] = Math.round(S.goal[x] * by); S.goal.k = k; }); },
  importbody() {
    const { body, aim } = cur; tab = 'Body';
    commit('Measurements imported', () => {
      for (const [k, l] of Object.entries(body)) if (l.length) { const mine = S.body[k] || [], has = new Set(mine.map(x => x[0])); S.body[k] = [...mine, ...l.filter(x => !has.has(x[0]))].sort((a, b) => a[0] < b[0] ? -1 : 1); }
      if (aim?.w && !S.aim.w) S.aim = { ...aim, from: weights().at(-1)?.[1] || 0 };
    });
  },
  delbody(d) { const k = cur.body; commit('Removed', () => { S.body[k] = S.body[k].filter(x => x[0] !== d.n); }); },
  // templates
  tpl(d) { tplSheet(+d.i); },
  leave(d) { const i = +d.i; if (!cur.off.delete(i)) cur.off.add(i); tplSheet(cur.ti, true); },
  start() { const x = S.tpl[cur.ti], { off } = cur; begin(x.n, x.ex.map((e, i) => ({ ...e, j: e.j && !off.has(i + 1) })).filter((e, i) => !off.has(i)), x.n); },
  empty() { begin('Workout', []); },
  newtpl() { cur = { t: { n: '', ex: [] } }; tplEdit(); },
  edittpl() { cur = { ti: cur.ti, t: JSON.parse(JSON.stringify(S.tpl[cur.ti])) }; tplEdit(); },
  sets(d) { const e = cur.t.ex[d.i]; e.sets = Math.min(20, Math.max(1, e.sets + +d.j)); tplEdit(); },
  up(d) { moveUp(cur.t.ex, +d.i); tplEdit(); },
  drop(d) { dropAt(cur.t.ex, +d.i); tplEdit(); },
  join(d) { const e = cur.t.ex[d.i]; if (e.j) delete e.j; else e.j = 1; tplEdit(); },
  savetpl() {
    const { t, ti } = cur; t.n = t.n.trim(); t.f = (t.f || '').trim(); if (!t.f) delete t.f;
    if (!t.n) return $('tn').focus();
    if (!t.ex.length) return exSheet();
    delete t.ex.at(-1).j;
    commit('Template saved', () => { if (ti == null) S.tpl.push(t); else S.tpl[ti] = t; });
  },
  copytpl() { const t = JSON.parse(JSON.stringify(cur.t)); t.n = (t.n || 'Template').slice(0, 53) + ' (copy)'; commit('Template duplicated', () => S.tpl.splice(cur.ti + 1, 0, t)); },
  deltpl() { const { ti } = cur; commit('Deleted ' + S.tpl[ti].n, () => S.tpl.splice(ti, 1)); },
  // choosing exercises
  addex() { if ($('shade').hidden) cur = {}; exSheet(); },
  swap() { cur = { swap: cur.i }; exSheet(); },
  pickex(d) {
    const x = found[d.i], k = cur.swap;
    if (k != null) { const e = S.live.ex[k]; return commit(`Replaced ${e.n}`, () => { S.live.ex[k] = { ...liveEx(x), ...(e.j ? { j: 1 } : {}), sets: blanks(Math.max(1, e.sets.filter(s => s[3] !== 'W').length)) }; }); }
    const at = chosen.indexOf(x); if (at < 0) chosen.push(x); else chosen.splice(at, 1);
    const b = $('eres').querySelectorAll('.pickrow')[d.i], go = $('sheet').querySelector('[data-w=addpicked]');
    b.setAttribute('aria-pressed', at < 0); b.querySelector('i').innerHTML = at < 0 ? ic('M5 12l5 5 9-10', 18) : ''; go.disabled = !chosen.length; go.textContent = addLabel();
  },
  addpicked() {
    if (cur.t) { cur.t.ex.push(...chosen.map(x => ({ n: x, sets: 2 }))); return tplEdit(); }
    S.live.ex.push(...chosen.map(x => ({ ...liveEx(x), sets: blanks(Math.max(1, Math.min(20, lastTime(x)?.e.sets.filter(s => s[2] !== 'W').length || 2))) })));
    close(); draw(true); flush();
  },
  newex() {
    const q = $('shade').hidden ? '' : $('eq')?.value.trim() || ''; cur = { ...($('shade').hidden ? {} : cur), pick: !$('shade').hidden };
    open(head('Create an exercise') + `<form id="newexf"><label for="xn">Name</label><input id="xn" required maxlength="60" value="${esc(q)}" placeholder="Bench Press (Dumbbell)"><label for="xp">Body part</label><select id="xp">${options(PARTS, q ? partOf(q) : 'Other')}</select><label for="xt">What you track</label><select id="xt">${options([[0, 'Weight and reps'], [1, 'Time'], [2, 'Distance and time']], q ? typeOf(q) : 0)}</select><button class="go" type="submit">Create</button></form>`);
  },
  delex() { const k = cur.name; commit('Deleted ' + k, () => { delete S.info[k.trim().toLowerCase()]; }); },
  // during a workout
  check(d) { check(+d.i, +d.j); },
  addset(d) { const e = S.live.ex[d.i]; e.sets.push(blanks(1)[0]); draw(true); flush(); },
  exopt(d) { exOptions(+d.i); },
  setopt(d) { setOptions(+d.i, +d.j); },
  settype(d) { S.live.ex[cur.i].sets[cur.j][3] = d.n; draw(true); flush(); setOptions(cur.i, cur.j); },
  setrpe(d) { S.live.ex[cur.i].sets[cur.j][4] = +d.n; draw(true); flush(); setOptions(cur.i, cur.j); },
  dropset() { const { i, j } = cur; commit('Set removed', () => { const e = S.live.ex[i]; e.sets.splice(j, 1); if (!e.sets.length) dropAt(S.live.ex, i); }); },
  warm() { warmUp(cur.i); },
  plates() { plateSheet(cur.i); },
  livejoin() { const e = S.live.ex[cur.i]; if (e.j) delete e.j; else e.j = 1; close(); draw(true); flush(); },
  liveup() { moveUp(S.live.ex, cur.i); close(); draw(true); flush(); },
  livedown() { moveUp(S.live.ex, cur.i + 1); close(); draw(true); flush(); },
  dropex() { const k = cur.i; commit('Removed ' + S.live.ex[k].n, () => dropAt(S.live.ex, k)); },
  rest(d) { close(); startRest(+d.i); flush(); },
  more(d) { const L = S.live; if (L.rest) { L.rest += d.j * 1000; L.len = Math.max(L.len, L.rest - Date.now()); } tick(); flush(); },
  skip() { S.live.rest = 0; tick(); flush(); },
  discard() { page = ''; commit(S.live.of ? 'Changes discarded' : 'Workout discarded', () => { S.live = null; }); },
  // finished workouts
  again() { const w = S.work[cur.i]; begin(w.n, shape(w.ex, 2), S.tpl.some(t => same(t.n, w.n)) ? w.n : ''); },
  sharework() { shareWork(S.work[cur.i]); },
  astpl() { const w = S.work[cur.i]; cur = { t: { n: w.n, ex: shape(w.ex, 2) } }; tplEdit(); },
  editwork() {
    if (S.live) { close(); return toast('Finish or discard your current workout first.'); }
    const w = S.work[cur.i];
    S.live = { n: w.n, at: Date.now(), last: 0, rest: 0, len: 0, of: w.id, ex: w.ex.map(e => ({ ...e, sets: e.sets.map(s => [s[0], s[1], 1, s[2] || '', s[3] || 0]) })) };
    $('toast').hidden = true; tab = 'Workout'; page = 'live'; close(); draw(); flush();
  },
  delwork() {
    const w = S.work[cur.i];
    if (S.live?.of === w.id) { close(); return toast('You are editing this workout. Save or discard that first.'); }
    commit('Deleted ' + w.n, () => { S.work = S.work.filter(x => x !== w); });
  },
  import() {
    const { work, tpl } = cur.next; page = ''; tab = 'Workout';
    commit('Workouts imported', () => {
      const mine = S.work.filter(w => !w.s), ids = new Set(mine.map(w => w.id)); // ones you edited or logged here win
      S.work = [...mine, ...work.filter(w => !ids.has(w.id)).map(w => ({ ...w, s: 1 }))].sort(newest);
      S.tpl.push(...tpl.filter(x => !S.tpl.some(y => same(y.n, x.n))));
    });
  },
};
function workSubmit(id) {
  const val = i => $(i).value.trim();
  if (id === 'finf') finish();
  else if (id === 'bodyf') {
    const k = cur.body, v = num(val('bv')), d = val('bd') || today(); if (!v) return $('bv').focus();
    commit('Logged ' + k.toLowerCase(), () => { S.body[k] = [...(S.body[k] || []).filter(x => x[0] !== d), [d, v]].sort((a, b) => a[0] < b[0] ? -1 : 1); });
  } else if (id === 'aimf') {
    const w = num(val('aw')), rate = num(val('ar')) || .5;
    commit(w ? 'Goal weight saved' : 'Goal weight turned off', () => { S.aim = { w, rate, from: w === S.aim.w ? S.aim.from : weights().at(-1)?.[1] || 0 }; });
  } else if (id === 'newexf') {
    const name = val('xn'), k = name.toLowerCase(), old = exNames().find(x => same(x, name)); if (!name) return;
    if (!old) S.info[k] = { ...S.info[k], n: name, p: val('xp'), t: +val('xt') };
    flush();
    if (!cur.pick) { close(); draw(true); return toast(old ? 'You already have that exercise.' : 'Created ' + name); }
    if (cur.swap != null) { found = [old || name]; return ACTS.pickex({ i: 0 }); }
    if (!chosen.includes(old || name)) chosen.push(old || name);
    exSheet(true);
  }
}
function workInput(el) {
  const { id, value } = el;
  if (el.dataset.set) typeSet(el.dataset, value);
  else if (id === 'eq' || id === 'ep') $('eres').innerHTML = exList($('eq').value, $('ep').value);
  else if (id === 'rq' || id === 'rp') $('rres').innerHTML = recordList($('rq').value, $('rp').value);
  else if (id === 'tn') cur.t.n = value;
  else if (id === 'tf') cur.t.f = value;
  else if (id === 'aspan') { span = +value; $('advice').innerHTML = adviceHtml(); }
  else if (id === 'pe' || id === 'pk') { if (id === 'pe') prName = value; else prKind = value; $('prchart').innerHTML = prChart(); }
  else if (id === 'pw' || id === 'pb') $('po').textContent = plateText();
  else if (id === 'ck') { const k = CHARTS[typeOf(cur.name)].find(x => x[0] === value); $('chart').innerHTML = chart(exPoints(cur.name, k[0]), k[2]); }
  else if (id === 'nt') { const e = S.live.ex[cur.i], v = value.trim(); if (v) e.note = v; else delete e.note; draw(true); clearTimeout(typing); typing = setTimeout(flush, 400); }
  else if (id === 'er') { const e = S.live.ex[cur.i], k = e.n.trim().toLowerCase(), x = S.info[k] ??= { n: e.n }; if (value === '') delete x.rest; else x.rest = +value; flush(); }
  else if (el.dataset.opt) { S.opt[el.dataset.opt] = el.type === 'checkbox' ? +el.checked : +value; flush(); draw(true); }
  else return false;
  return true;
}

/* ---------- events ---------- */
$('phone').addEventListener('click', ev => {
  if (ev.target === $('shade')) return close();
  const b = ev.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.tab) { if (d.tab === 'Settings') before = tab; tab = d.tab; if (tab === 'Today') view = today(); page = S.live ? 'live' : ''; draw(); }
  else if (d.day) { view = shift(view, +d.day); if (view > today()) view = today(); draw(true); }
  else if (d.goto) { view = d.goto; tab = 'Today'; draw(); }
  else if ('add' in d) { if (d.add === '' && tab !== 'Today') view = today(); searchSheet(d.add === '' ? guess() : +d.add); }
  else if ('pick' in d) { cur = { e: { f: shown[d.pick], m: meal, q: 1 } }; portionSheet(); }
  else if ('edit' in d) { cur = { i: +d.edit, e: { ...dayAt(view).log[d.edit] } }; if (cur.e.k) quickSheet(); else portionSheet(); }
  else if ('quick' in d) { cur = { e: { f: ['', '1 serving', 0, 0, 0, 0], m: meal, q: 1, k: 1, ...nowTime() } }; quickSheet(); }
  else if ('close' in d) close();
  else if (d.q) { cur.e.q = Math.max(.5, Math.round((cur.e.q + +d.q) * 100) / 100); $('qty').value = cur.e.q; syncWeight(); calc(); }
  else if ('save' in d) {
    if (!(cur.e.q > 0)) return $('qty').focus();
    const { e, i, code } = cur; readMealAndTime(e); tab = 'Today';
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
  else if (d.w) ACTS[d.w](d);
});
$('phone').addEventListener('submit', ev => {
  ev.preventDefault();
  const id = ev.target.id, val = i => $(i).value.trim();
  if (['finf', 'bodyf', 'newexf', 'aimf'].includes(id)) return workSubmit(id);
  if (id === 'quickf') {
    const { e, i } = cur, f = [val('qn') || 'Quick add', '1 serving', ...['qk', 'qp', 'qc', 'qf'].map(x => num(val(x)))];
    if (!f.slice(2).some(x => x > 0)) return $('qk').focus();
    readMealAndTime(e); e.f = f; e.q = 1; tab = 'Today';
    change(i == null ? 'Added ' + f[0] : 'Saved', x => { if (i == null) x.log.push(e); else x.log[i] = e; });
  } else if (id === 'own') {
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
    const i = cur.i, v = { n: val('sn'), d: val('sd'), ...(i >= 0 ? timeOf(dayAt(view).sup[i]) : nowTime()) }; if (!v.n) return;
    change(i >= 0 ? 'Saved' : 'Logged ' + v.n, x => { if (i >= 0) x.sup[i] = v; else x.sup.push(v); });
  }
});
$('phone').addEventListener('input', ev => {
  const { id, value, dataset } = ev.target;
  if (workInput(ev.target)) return;
  if (id === 'q') $('res').innerHTML = foodList(value);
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
  if (tab === 'Today' || tab === 'Week' || tab === 'Body') draw(true);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { rollover(); tick(); } else { if (cam) close(); if (typing) flush(); } });
setInterval(rollover, 30000);
setInterval(tick, 1000);
if (channel) channel.onmessage = async () => {
  try { S = clean(legacy ? JSON.parse(localStorage.getItem(KEY)) : await readData()); if (!S.live && page === 'live') page = ''; close(); draw(true); } catch {}
};

$('file').accept = '.json,.csv,application/json,text/csv';
$('nav').insertAdjacentHTML('beforebegin', '<button id="mini" data-w="resume" hidden></button>');
load().then(ok => {
  if (ok) return draw();
  $('main').innerHTML = '<div class="top"><h1>Could not open your data</h1><p>It should still be on your phone. Fully close the app, then open it again.</p></div>';
});
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
