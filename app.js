'use strict';
{
const KEY = 'calorie-tracker-v1';
const BASE = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const SUPS = [['Creatine', '5 g'], ['Vitamin D', '1,000 IU'], ['Omega-3', '1 capsule'], ['Magnesium', '200 mg'], ['Multivitamin', '1 tablet']];
const TABS = {
  Today: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
  Week: 'M5 20v-7M12 20V4M19 20v-11',
  Foods: 'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-3 2-4 6-3 10h3',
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
   {v, goal:{k,p,c,f}, base:[4 names], foods:[own foods], days:{'YYYY-MM-DD':{meals:[{n,c,extra,ph:[photo ids]}], log:[{f,m,q}], sup:[{n,d}]}}}
   A food is [name, serving, calories, protein, carbs, fat]; each log entry keeps its own copy. */
const text = (v, max) => String(v ?? '').slice(0, max);
const cleanFood = f => Array.isArray(f) && f[0] ? [text(f[0], 80), text(f[1], 40) || '1 serving', num(f[2]), num(f[3]), num(f[4]), num(f[5])] : null;
const ids = v => (Array.isArray(v) ? v : []).filter(x => /^[\w-]{1,40}$/.test(x));
function clean(r) {
  if (!r || typeof r !== 'object' || !r.days || typeof r.days !== 'object') throw new Error('Not a calorie tracker backup');
  const out = { v: 3, goal: { k: 3000, p: 195, c: 335, f: 98 }, base: BASE.map((b, i) => text(r.base?.[i], 30) || b), foods: [], days: {} };
  for (const k in out.goal) out.goal[k] = num(r.goal?.[k]) || out.goal[k];
  if (!r.v && out.goal.k === 2200) out.goal.k = 3000; // data from before v2 still on the old example goal
  const g = out.goal;
  if (!(r.v >= 3) && g.k === 3000 && g.p === 140 && g.c === 240 && g.f === 70) Object.assign(g, { p: 195, c: 335, f: 98 }); // same balance, scaled to 3,000
  if (Array.isArray(r.foods)) out.foods = r.foods.map(cleanFood).filter(Boolean);
  for (const [k, d] of Object.entries(r.days)) {
    if (!/^\d{4}-\d\d-\d\d$/.test(k) || !Array.isArray(d?.meals) || !d.meals.length) continue;
    const meals = d.meals.map(m => ({ n: text(m?.n, 30) || 'Meal', c: Math.min(5, Math.floor(num(m?.c))), ...(m?.extra ? { extra: 1 } : {}), ...(ids(m?.ph).length ? { ph: ids(m.ph) } : {}) }));
    out.days[k] = {
      meals,
      log: (Array.isArray(d.log) ? d.log : []).map(e => ({ f: cleanFood(e?.f), m: Math.min(meals.length - 1, Math.floor(num(e?.m))), q: num(e?.q) || 1 })).filter(e => e.f),
      sup: (Array.isArray(d.sup) ? d.sup : []).filter(x => x?.n).map(x => ({ n: text(x.n, 40), d: text(x.d, 20) })),
    };
  }
  return out;
}
let S, problem = '', db = null, legacy = false;

/* Everything lives in IndexedDB: 'kv' holds the data object, 'photos' holds JPEG bytes by id.
   'legacy' means IndexedDB is unavailable, so the app falls back to localStorage without photos. */
const openDB = () => new Promise((ok, no) => {
  const timer = setTimeout(() => no(new Error('timeout')), 8000);
  const q = indexedDB.open('calorie-tracker', 1);
  q.onupgradeneeded = () => { q.result.createObjectStore('kv'); q.result.createObjectStore('photos'); };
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
const readPhoto = id => tx('photos', 'readonly', x => x.objectStore('photos').get(id));
const channel = 'BroadcastChannel' in self ? new BroadcastChannel(KEY) : null;

/* A new photo is written in the same transaction as the data that points to it. */
async function save(photo) {
  try {
    if (legacy) localStorage.setItem(KEY, JSON.stringify(S));
    else await tx(['kv', 'photos'], 'readwrite', x => {
      if (photo) x.objectStore('photos').put(photo.bytes, photo.id);
      x.objectStore('kv').put(S, 'data');
    });
    channel?.postMessage('saved');
    return true;
  } catch { return false; }
}
const usedPhotos = data => new Set(Object.values(data.days).flatMap(d => d.meals.flatMap(m => m.ph || [])));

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
    // Delete photos nothing points to any more (removed ones are kept until now so Undo works).
    const used = usedPhotos(S);
    tx('photos', 'readwrite', x => {
      const s = x.objectStore('photos'), q = s.getAllKeys();
      q.onsuccess = () => q.result.forEach(k => { if (!used.has(k)) s.delete(k); });
    }).catch(() => {});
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
async function change(msg, fn, photo) {
  const old = JSON.stringify(S), d = dayAt(view);
  fn(d);
  S.days[view] = d;
  close(); draw(true);
  const ok = await save(photo);
  if (!ok && photo) { S = JSON.parse(old); draw(true); }
  toast(ok ? msg : 'Could not save. Phone storage may be full or blocked.', ok && (() => { S = JSON.parse(old); draw(true); save().then(o => o || toast('Could not save.')); }));
}

/* ---------- photos ---------- */
const urls = new Map();
async function photoUrl(id) {
  if (!urls.has(id)) {
    const b = await readPhoto(id).catch(() => null);
    if (!b) return null;
    if (!urls.has(id)) urls.set(id, URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })));
  }
  return urls.get(id);
}
function showPhotos(root) {
  root.querySelectorAll('img[data-ph]').forEach(async im => {
    const id = im.dataset.ph, u = urls.get(id) ?? await photoUrl(id);
    if (u) im.src = u; else im.closest('button')?.remove();
  });
}
// Shrinks to 1200 px and re-encodes, which also strips the location a camera stores in the picture.
async function shrink(file) {
  const u = URL.createObjectURL(file), im = new Image();
  try {
    im.src = u; await im.decode();
    const k = Math.min(1, 1200 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .8));
    return await b.arrayBuffer();
  } finally { URL.revokeObjectURL(u); }
}
// Made here, not in index.html, so an updated script still works with an older cached page.
const picker = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true, id: 'photo' });
document.body.append(picker);
picker.addEventListener('change', async e => {
  const f = e.target.files[0], day = view, m = meal; e.target.value = '';
  if (!f) return;
  let bytes;
  try { bytes = await shrink(f); } catch { return toast('That picture could not be opened.'); }
  if (view !== day) view = day;
  const id = crypto.randomUUID();
  urls.set(id, URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }))); // shown before the save finishes
  change('Photo added', d => { d.meals[m] = { ...d.meals[m], ph: [...(d.meals[m].ph || []), id] }; }, { id, bytes });
});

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
  // Recently logged first, then your own foods, then the built-in list.
  const out = new Map(), add = f => { const k = f[0] + '|' + f[1]; if (!out.has(k)) out.set(k, f); };
  for (const k of Object.keys(S.days).sort().reverse().slice(0, 30)) for (const e of [...S.days[k].log].reverse()) if (out.size < 12) add(e.f);
  S.foods.forEach(add); FOODS.forEach(add);
  return [...out.values()];
}
let shown = [];
function foodList(q) {
  q = q.toLowerCase().trim();
  shown = allFoods().filter(f => f[0].toLowerCase().includes(q));
  return shown.map((f, i) => `<button class="row" data-pick="${i}"><span>${esc(f[0])}<small>${esc(f[1])}</small></span><b>${n(f[2])}</b></button>`).join('') || '<p class="none" style="padding-top:16px">No match. Add it as your own food.</p>';
}
const size = b => b < 1e5 ? 'under 0.1 MB' : (b / 1e6).toFixed(1) + ' MB';
const macros = l => `${n(sum(3, l))} g protein, ${n(sum(4, l))} g carbs, ${n(sum(5, l))} g fat`;
const SCREENS = {
  Today() {
    const d = dayAt(view), g = S.goal, dt = dateOf(view), t = today();
    const title = view === t ? 'Today' : view === shift(t, -1) ? 'Yesterday' : dt.toLocaleDateString('en-US', { weekday: 'long' });
    return `<div class="top"><div class="days"><button data-day="-1" aria-label="Previous day">${ic('M15 5l-7 7 7 7')}</button><div><h1>${title}</h1><p>${dt.toLocaleDateString('en-US', { weekday: view < shift(t, -1) ? undefined : 'long', month: 'long', day: 'numeric' })}</p></div><button data-day="1" aria-label="Next day" ${view >= t ? 'disabled' : ''}>${ic('M9 5l7 7-7 7')}</button></div>${plate(d)}<div class="mac">${[['Protein', 3, g.p], ['Carbs', 4, g.c], ['Fat', 5, g.f]].map(([name, j, x]) => `<div><span>${name}</span><b>${n(sum(j, d.log))} / ${n(x)} g</b><div class="bar"><i style="width:${Math.min(100, sum(j, d.log) / x * 100)}%"></i></div></div>`).join('')}</div></div>` +
      (problem ? `<p class="note"><b>${esc(problem)}</b></p>` : '') +
      d.meals.map((x, m) => {
        const l = d.log.map((e, i) => [e, i]).filter(([e]) => e.m === m), a = l.map(z => z[0]);
        return `<section><div class="mh"><span class="dot" style="background:var(--c${x.c})"></span><button class="nm" data-meal="${m}" aria-label="Edit ${esc(x.n)}">${esc(x.n)}${a.length ? `<small>${macros(a)}</small>` : ''}</button><b>${n(sum(2, a))}</b><button class="plus" data-add="${m}" aria-label="Add food to ${esc(x.n)}">${ic(PLUS, 20)}</button></div>${l.map(([e, i]) => `<button class="row" data-edit="${i}"><span>${esc(e.f[0])}<small>${e.q} × ${esc(e.f[1])}</small></span><b>${n(e.f[2] * e.q)}</b></button>`).join('') || (x.ph?.length ? '' : '<p class="none">Nothing logged yet</p>')}${x.ph?.length ? `<div class="pics">${x.ph.map((id, i) => `<button data-photo="${i}" data-of="${m}" aria-label="Photo ${i + 1} of ${esc(x.n)}"><img data-ph="${id}" alt=""></button>`).join('')}</div>` : ''}</section>`;
      }).join('') +
      `<section><button class="wide" data-newmeal>${ic(PLUS, 20)}Add meal</button></section><section><div class="mh"><h2>Supplements</h2></div>${d.sup.map((x, i) => `<button class="row" data-sup="${i}"><span>${esc(x.n)}</span><b>${esc(x.d)}</b></button>`).join('') || '<p class="none">None logged</p>'}<button class="wide" data-newsup style="margin-top:14px">${ic(PLUS, 20)}Log supplement</button></section>`;
  },
  Week() {
    const t = today(), ks = Array.from({ length: 7 }, (_, i) => shift(t, i - 6)), v = ks.map(kcal), full = v.slice(0, 6).filter(x => x > 0), mx = Math.max(...v, S.goal.k);
    const avg = full.length ? full.reduce((a, b) => a + b, 0) / full.length : 0;
    return `<div class="top"><h1>${avg ? n(avg) + ' a day' : 'This week'}</h1><p>${avg ? `Average over ${full.length} logged ${full.length > 1 ? 'days' : 'day'} before today` : 'Your average appears after your first full day'}</p><div class="wk">${ks.map((k, i) => `<button data-goto="${k}" class="${k === t ? 'now' : ''}" aria-label="${dateOf(k).toLocaleDateString('en-US', { weekday: 'long' })}, ${n(v[i])} calories">${v[i] ? n(v[i]) : '–'}<i style="height:${v[i] / mx * 180}px"></i>${dateOf(k).toLocaleDateString('en-US', { weekday: 'short' })}</button>`).join('')}</div></div><section><div class="fact"><span>Days within goal</span><b>${full.filter(x => x <= S.goal.k).length} of ${full.length}</b></div><div class="fact"><span>Highest day</span><b>${full.length ? n(Math.max(...full)) : '–'}</b></div><div class="fact"><span>Daily goal</span><b>${n(S.goal.k)}</b></div></section><p class="note">Tap a day to open it.</p>`;
  },
  Foods() {
    return `<div class="top"><h1>Foods</h1><p>Tap one to log it</p></div><section><input id="fq" type="search" placeholder="Search foods" aria-label="Search foods"><div id="fres">${foodList('')}</div><button class="wide" data-own style="margin-top:18px">${ic(PLUS, 20)}Add your own food</button></section><p class="note">Built-in nutrition values are approximate. For packaged food, add the numbers on the label.</p>`;
  },
  Goals() {
    return `<div class="top"><h1>Daily goals</h1><p>These start as examples. Set your own.</p></div><section>${[['k', 'Calories'], ['p', 'Protein (g)'], ['c', 'Carbs (g)'], ['f', 'Fat (g)']].map(([k, t]) => `<label for="g${k}">${t}</label><input id="g${k}" data-goal="${k}" inputmode="numeric" value="${S.goal[k]}">`).join('')}</section><section><h2>Backup</h2><p class="none">Your data lives only on this phone. Deleting the app deletes it, so save a backup now and then. Backups include your photos.</p><p class="none" id="used"></p><button class="wide" data-export>Save a backup</button><button class="link" data-import>Restore from a backup</button></section>`;
  },
};
function draw(keep) {
  const y = $('main').scrollTop;
  $('main').innerHTML = SCREENS[tab]();
  $('main').scrollTop = keep ? y : 0;
  showPhotos($('main'));
  if (tab === 'Goals' && !legacy) navigator.storage?.estimate?.().then(e => { if ($('used')) $('used').textContent = `Using ${size(e.usage)} on this phone with ${usedPhotos(S).size} meal ${usedPhotos(S).size === 1 ? 'photo' : 'photos'}.`; }).catch(() => {});
  const b = t => `<button data-tab="${t}" ${tab === t ? 'aria-current="page"' : ''}>${ic(TABS[t])}${t}</button>`;
  $('nav').innerHTML = b('Today') + b('Week') + `<button id="add" data-add="" aria-label="Add food">${ic(PLUS, 28)}</button>` + b('Foods') + b('Goals');
}

/* ---------- sheets ---------- */
function open(h) {
  if ($('shade').hidden) back = document.activeElement;
  $('sheet').innerHTML = h; $('shade').hidden = false; $('app').inert = true;
  $('sheet').scrollTop = 0; $('sheet').querySelector('button').focus();
}
function close() { $('shade').hidden = true; $('app').inert = false; if (back?.isConnected) back.focus(); }
const head = t => `<div class="sh"><h2 id="st">${esc(t)}</h2><button data-close>Close</button></div>`;
function guess() {
  const h = new Date().getHours(), c = h < 11 ? 0 : h < 15 ? 1 : h < 17 ? 3 : h < 22 ? 2 : 3;
  return Math.max(0, dayAt(view).meals.findIndex(m => m.c === c));
}
function searchSheet(m) {
  meal = m;
  open(head('Add to ' + dayAt(view).meals[m].n) + (legacy ? '' : `<button class="wide" data-snap>${ic('M4 8h3l2-3h6l2 3h3v11H4zM12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6', 20)}Add a photo</button>`) + `<input id="q" type="search" placeholder="Search foods" aria-label="Search foods"><div id="res">${foodList('')}</div><button class="go" data-own>Add your own food</button>`);
}
const isOwn = f => S.foods.some(x => x[0] === f[0] && x[1] === f[1]);
function portionSheet() {
  const e = cur.e, isNew = cur.i == null;
  open(head(e.f[0]) + `<p class="none">One serving is ${esc(e.f[1])}</p><div class="step"><button class="plus" data-q="-.5" aria-label="Less">${ic('M5 12h14')}</button><input id="qty" inputmode="decimal" aria-label="Servings" value="${e.q}"><button class="plus" data-q=".5" aria-label="More">${ic(PLUS)}</button></div><p id="calc" style="text-align:center"></p><label for="ms">Meal</label><select id="ms">${dayAt(view).meals.map((x, i) => `<option value="${i}" ${i === e.m ? 'selected' : ''}>${esc(x.n)}</option>`).join('')}</select><button class="go" data-save>${isNew ? 'Add food' : 'Save'}</button>${isNew ? (isOwn(e.f) ? '<button class="link" data-delown>Delete from my foods</button>' : '') : '<button class="link" data-del>Remove</button>'}`);
  calc();
}
function calc() { const e = cur.e; $('calc').textContent = `${n(e.f[2] * e.q)} calories, ${macros([e])}`; }
function ownSheet() {
  open(head('Your own food') + `<form id="own"><label for="on">Name</label><input id="on" required maxlength="60"><label for="os">Serving</label><input id="os" maxlength="30" placeholder="1 serving"><div class="two">${[['ok', 'Calories', 1], ['op', 'Protein (g)'], ['oc', 'Carbs (g)'], ['of', 'Fat (g)']].map(([i, t, r]) => `<div><label for="${i}">${t}</label><input id="${i}" inputmode="decimal" ${r ? 'required' : ''}></div>`).join('')}</div><button class="go" type="submit">Continue</button></form>`);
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

/* ---------- backup ----------
   Line 1 is the data object; each further line is one photo, {id, jpeg}. Reading line by line keeps memory low.
   Older backups are a single JSON object spread over many lines. */
const b64 = buf => { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
async function* lines(file) {
  const rd = file.stream().getReader(), dec = new TextDecoder(); let rest = [];
  for (;;) {
    const { done, value } = await rd.read();
    const part = done ? dec.decode() : dec.decode(value, { stream: true }), bits = part.split('\n');
    for (let i = 0; i < bits.length - 1; i++) { rest.push(bits[i]); yield rest.join(''); rest = []; }
    rest.push(bits.at(-1));
    if (done) { if (rest.join('')) yield rest.join(''); return; }
  }
}
async function exportData() {
  toast('Preparing backup');
  const parts = [JSON.stringify(S) + '\n']; let photos = 0, missed = 0;
  for (const id of usedPhotos(S)) {
    const b = await readPhoto(id).catch(() => null);
    if (b) { parts.push(new Blob([JSON.stringify({ id, jpeg: b64(b) }) + '\n'])); photos++; } else missed++;
  }
  const file = new File(parts, `calories-backup-${today()}.json`, { type: 'application/json' }), days = Object.keys(S.days).length;
  $('toast').hidden = true; cur = { file };
  open(head('Backup ready') + `<p class="none">${days} ${days === 1 ? 'day' : 'days'} and ${photos} ${photos === 1 ? 'photo' : 'photos'}, ${size(file.size)}.${missed ? ` ${missed} could not be read and are not included.` : ''}</p><button class="go" data-savefile>Save file</button>`);
}
async function saveFile(file) {
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); close(); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  close();
}
$('file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    let next, multi = false;
    try { const it = lines(f); const first = (await it.next()).value; await it.return(); next = clean(JSON.parse(first)); multi = true; }
    catch { next = clean(JSON.parse(await f.text())); }
    const days = Object.keys(next.days).length, photos = usedPhotos(next).size;
    cur = { next, file: multi ? f : null };
    open(head('Restore backup?') + `<p class="none">It has ${days} ${days === 1 ? 'day' : 'days'} and ${photos} ${photos === 1 ? 'photo' : 'photos'}. It replaces everything now in the app.</p><button class="go" data-restore>Replace my data</button>`);
  } catch { toast('That file is not a calorie tracker backup.'); }
});
async function restore({ next, file }) {
  const old = S;
  $('sheet').querySelector('[data-restore]').disabled = true;
  try {
    if (file && !legacy) {
      const want = usedPhotos(next); let first = true;
      for await (const l of lines(file)) {
        if (first) { first = false; continue; }
        const p = JSON.parse(l);
        if (want.has(p.id)) { const bytes = unb64(p.jpeg); await tx('photos', 'readwrite', x => x.objectStore('photos').put(bytes, p.id)); }
      }
    }
    S = next;
    if (!await save()) throw new Error('save');
  } catch { S = old; close(); draw(true); return toast('Could not restore that backup. Nothing was changed.'); }
  problem = ''; close(); tab = 'Today'; view = today(); draw();
  toast('Backup restored', () => { S = old; draw(); save(); });
}

/* ---------- events ---------- */
$('phone').addEventListener('click', ev => {
  if (ev.target === $('shade')) return close();
  const b = ev.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.tab) { tab = d.tab; if (tab === 'Today') view = today(); draw(); }
  else if (d.day) { view = shift(view, +d.day); if (view > today()) view = today(); draw(true); }
  else if (d.goto) { view = d.goto; tab = 'Today'; draw(); }
  else if ('add' in d) { if (d.add === '' && tab !== 'Today') view = today(); searchSheet(d.add === '' ? guess() : +d.add); }
  else if ('pick' in d) { const direct = $('shade').hidden; if (direct) view = today(); cur = { e: { f: shown[d.pick], m: direct ? guess() : meal, q: 1 } }; portionSheet(); }
  else if ('edit' in d) { cur = { i: +d.edit, e: { ...dayAt(view).log[d.edit] } }; portionSheet(); }
  else if ('close' in d) close();
  else if (d.q) { cur.e.q = Math.max(.5, Math.round((cur.e.q + +d.q) * 100) / 100); $('qty').value = cur.e.q; calc(); }
  else if ('save' in d) {
    if (!(cur.e.q > 0)) return $('qty').focus();
    const { e, i } = cur; e.m = +$('ms').value; tab = 'Today';
    change(i == null ? 'Added ' + e.f[0] : 'Saved', x => { if (i == null) x.log.push(e); else x.log[i] = e; });
  }
  else if ('del' in d) { const { e, i } = cur; change('Removed ' + e.f[0], x => x.log.splice(i, 1)); }
  else if ('delown' in d) { const f = cur.e.f; change('Deleted ' + f[0], () => { S.foods = S.foods.filter(x => x[0] !== f[0] || x[1] !== f[1]); }); }
  else if ('own' in d) { if ($('shade').hidden) { view = today(); meal = guess(); } ownSheet(); }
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
  else if ('restore' in d) restore(cur);
  else if ('savefile' in d) saveFile(cur.file);
  else if ('snap' in d) $('photo').click();
  else if ('photo' in d) {
    const m = +d.of, id = dayAt(view).meals[m].ph[d.photo]; cur = { m, id };
    open(head(dayAt(view).meals[m].n) + `<img class="big" data-ph="${id}" alt="Meal photo"><button class="link" data-delphoto>Remove photo</button>`);
    showPhotos($('sheet'));
  }
  else if ('delphoto' in d) { const { m, id } = cur; change('Photo removed', x => { x.meals[m] = { ...x.meals[m], ph: x.meals[m].ph.filter(p => p !== id) }; }); }
});
$('phone').addEventListener('submit', ev => {
  ev.preventDefault();
  const id = ev.target.id, val = i => $(i).value.trim();
  if (id === 'own') {
    if (!val('on')) return;
    const f = [val('on'), val('os') || '1 serving', num(val('ok')), num(val('op')), num(val('oc')), num(val('of'))];
    S.foods = [f, ...S.foods.filter(x => x[0] !== f[0] || x[1] !== f[1])]; save().then(ok => ok || toast('Could not save.'));
    cur = { e: { f, m: meal, q: 1 } }; if (tab === 'Foods') draw(true); portionSheet();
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
  if (id === 'q') $('res').innerHTML = foodList(value);
  else if (id === 'fq') $('fres').innerHTML = foodList(value);
  else if (id === 'qty') { cur.e.q = num(value); calc(); }
  else if (dataset.goal && num(value) > 0) { $('toast').hidden = true; S.goal[dataset.goal] = num(value); save().then(ok => ok || toast('Could not save.')); }
});
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('shade').hidden) close(); });

/* The app can stay open past midnight: move to the new day when it is next looked at. */
function rollover() {
  const t = today();
  if (!S || t === seen || !$('shade').hidden) return;
  if (view === seen) view = t;
  seen = t;
  if (tab === 'Today' || tab === 'Week') draw(true);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) rollover(); });
setInterval(rollover, 30000);
if (channel) channel.onmessage = async () => {
  try { S = clean(legacy ? JSON.parse(localStorage.getItem(KEY)) : await readData()); close(); draw(true); } catch {}
};

load().then(ok => {
  if (ok) return draw();
  $('main').innerHTML = '<div class="top"><h1>Could not open your data</h1><p>It should still be on your phone. Fully close the app, then open it again.</p></div>';
});
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
