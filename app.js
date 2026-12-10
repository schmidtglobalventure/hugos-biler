'use strict';
// Hugos Biler – lejekontrakter og bilag. Alt gemmes lokalt på telefonen (IndexedDB).

// ---------- Hjælpere ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const kr = (n) => (Math.round(num(n) * 100) / 100).toLocaleString('da-DK', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' kr';
const pad = (n) => String(n).padStart(2, '0');
const toLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const fmt = (v) => { if (!v) return ''; const d = new Date(v); if (isNaN(d)) return String(v); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} kl. ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtShort = (v) => { const d = new Date(v); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} kl. ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtDate = (v) => { if (!v) return ''; const [y, m, d] = String(v).split('-'); return d ? `${d}.${m}.${y}` : String(v); };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const addMonths = (v, n) => { const d = new Date(v); const day = d.getDate(); d.setMonth(d.getMonth() + n); if (d.getDate() < day) d.setDate(0); return toLocal(d); };
const mdTxt = (n) => `${n} ${n === 1 ? 'måned' : 'måneder'}`;
const daysBetween = (a, b) => Math.max(1, Math.ceil((new Date(b) - new Date(a)) / 864e5 - 1e-6));
const initials = (s) => String(s || '?').replace(/[^A-Za-zÆØÅæøå0-9 ]/g, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
const ICON_BACK = '<svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>';

// ---------- Lokal database ----------
const DB = {
  conn: null,
  open() {
    return this.conn || (this.conn = new Promise((res, rej) => {
      const r = indexedDB.open('hugos-biler', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('contracts', { keyPath: 'id' }); r.result.createObjectStore('kv'); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
  },
  async run(store, mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction(store, mode);
      const req = fn(t.objectStore(store));
      t.oncomplete = () => res(req ? req.result : undefined);
      t.onerror = () => rej(t.error);
    });
  },
  get(store, key) { return this.run(store, 'readonly', (s) => s.get(key)); },
  all(store) { return this.run(store, 'readonly', (s) => s.getAll()); },
  put(store, val, key) { return this.run(store, 'readwrite', (s) => (key === undefined ? s.put(val) : s.put(val, key))); },
  del(store, key) { return this.run(store, 'readwrite', (s) => s.delete(key)); },
  clear(store) { return this.run(store, 'readwrite', (s) => s.clear()); }
};

const DEFAULT_SETTINGS = {
  company: { name: 'Hugos Biler', cvr: '45843505', address: 'Tjærebyvej 230', zipCity: '4030 Tune', phone: '60 37 82 29', email: 'info@hugosbiler.dk' },
  bilagEmail: '', pinHash: '', users: ['Noah', 'MASRI', 'LAID'], minAge: 23, fuelFee: 250, adminFee: 150, depositDays: 7, nextNo: 1, terms: ''
};
const DEMO_CARS = [
  { id: 'demo1', name: 'Renault Mégane (eksempel)', reg: 'AB 12 345', km: 84500, notes: 'Diesel, manuel', monthPrice: 6995, kmPerMonth: 2000, extraKm: 2.5, deposit: 3000, selfRisk: 5000 },
  { id: 'demo2', name: 'VW Golf (eksempel)', reg: 'CD 67 890', km: 61200, notes: 'Benzin, automatgear', monthPrice: 7495, kmPerMonth: 2000, extraKm: 2.5, deposit: 3000, selfRisk: 5000 },
  { id: 'demo3', name: 'Toyota Proace varevogn (eksempel)', reg: 'EF 24 680', km: 102300, notes: 'Diesel, 3 sæder', monthPrice: 8995, kmPerMonth: 1500, extraKm: 3, deposit: 5000, selfRisk: 7500 }
];

const S = { settings: null, cars: [], contracts: [], logo: null, log: [] };
const imgSize = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok({ src, w: i.naturalWidth, h: i.naturalHeight }); i.onerror = no; i.src = src; });
const readDataUrl = (blob) => new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(blob); });
async function loadLogo() {
  S.logo = (S.settings.logo && S.settings.logo.src) ? S.settings.logo : null;
  if (S.logo) return;
  try { // Standardlogo: filen icons/logo.png, hvis den findes
    const r = await fetch('icons/logo.png', { cache: 'no-cache' });
    if (r.ok && (r.headers.get('content-type') || '').startsWith('image/')) S.logo = await imgSize(await readDataUrl(await r.blob()));
  } catch {}
}
const RED = [217, 48, 36];
const wordmarkHtml = (name) => { const [a, ...b] = String(name || 'Hugos Biler').toUpperCase().split(' '); return `${esc(a)}${b.length ? ` <span class="red">${esc(b.join(' '))}</span>` : ''}`; };
function pdfWordmark(doc, x, y, size) {
  const [a, ...b] = String((S.settings.company.name) || 'Hugos Biler').toUpperCase().split(' ');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(size); doc.setTextColor(255, 255, 255); doc.text(a, x, y);
  if (b.length) { doc.setTextColor(...RED); doc.text(' ' + b.join(' '), x + doc.getTextWidth(a), y); }
}
// Hugos Biler-skiltet (sving over bilen, navn og undertekst) tegnet som vektor. Bruges når der ikke er uploadet en logofil.
const brandSvg = (cls = '') => `<svg class="brand ${cls}" viewBox="0 0 260 80" role="img" aria-label="Hugos Biler Autohandel og Værksted" xmlns="http://www.w3.org/2000/svg">
  <path d="M6 37 C48 6 128 -5 198 13 C226 21 246 28 257 23 C232 35 120 33 6 37 Z" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/>
  <text x="32" y="58" font-family="Poppins,Arial,sans-serif" font-weight="700" font-size="30" textLength="200" lengthAdjust="spacingAndGlyphs" fill="#fff">HUGOS <tspan fill="#d93024">BILER</tspan></text>
  <text x="32" y="75" font-family="Poppins,Arial,sans-serif" font-weight="500" font-size="8.5" textLength="200" lengthAdjust="spacing" fill="#cfcaca">AUTOHANDEL &amp; VÆRKSTED</text></svg>`;
function pdfBrand(doc, x, y, w) { // w = bredde i mm, højde ≈ w*80/260
  const k = w / 260, P = (px, py) => [x + px * k, y + py * k];
  doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.5);
  const pts = [[6, 37], [48, 6, 128, -5, 198, 13], [226, 21, 246, 28, 257, 23], [232, 35, 120, 33, 6, 37]];
  let [sx, sy] = P(...pts[0]); let cx = sx, cy = sy;
  const segs = pts.slice(1).map((c) => { const a = P(c[0], c[1]), b = P(c[2], c[3]), e = P(c[4], c[5]); const r = [a[0] - cx, a[1] - cy, b[0] - cx, b[1] - cy, e[0] - cx, e[1] - cy]; cx = e[0]; cy = e[1]; return r; });
  doc.lines(segs, sx, sy, [1, 1], 'S', true);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(w * 0.37);
  const [tx, ty] = P(32, 58); doc.setTextColor(255, 255, 255); doc.text('HUGOS', tx, ty);
  doc.setTextColor(...RED); doc.text(' BILER', tx + doc.getTextWidth('HUGOS'), ty);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(w * 0.085); doc.setTextColor(207, 202, 202);
  const [cx2, cy2] = P(32, 75); doc.text('AUTOHANDEL & VÆRKSTED', cx2, cy2, { charSpace: 0.35 });
}
// Tegner logoet i en PDF (inden for maxW x maxH mm). Returnerer true hvis det blev tegnet.
function pdfLogo(doc, x, y, maxW, maxH) {
  if (!S.logo) return false;
  try {
    const k = Math.min(maxW / S.logo.w, maxH / S.logo.h), fmtName = /^data:image\/jpe?g/i.test(S.logo.src) ? 'JPEG' : 'PNG';
    doc.addImage(S.logo.src, fmtName, x, y + (maxH - S.logo.h * k) / 2, S.logo.w * k, S.logo.h * k); return true;
  } catch { return false; }
}
const terms = () => S.settings.terms || window.defaultTerms(S.settings);

async function load() {
  const st = await DB.get('kv', 'settings');
  S.settings = { ...DEFAULT_SETTINGS, ...(st || {}), company: { ...DEFAULT_SETTINGS.company } };
  for (const [k, v] of Object.entries((st && st.company) || {})) if (v) S.settings.company[k] = v;
  await loadLogo();
  for (const k of ['phone']) if (['31 70 00 32', '31700032', '+4531700032'].includes(String(S.settings.company[k] || '').trim())) S.settings.company[k] = '60 37 82 29';
  S.settings.users = (S.settings.users || []).map((u) => (u === 'Diktatoren' ? 'Noah' : u));
  try { if (localStorage.getItem('hb-user') === 'Diktatoren') localStorage.setItem('hb-user', 'Noah'); } catch {}
  S.cars = ((await DB.get('kv', 'cars')) || DEMO_CARS.map((c) => ({ ...c }))).map((c) => ({ ...c,
    monthPrice: c.monthPrice ?? Math.round(num(c.dayPrice) * 30), kmPerMonth: c.kmPerMonth ?? Math.round(num(c.kmPerDay) * 30) }));
  S.contracts = (await DB.all('contracts')).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const c of S.contracts) if (c.createdBy === 'Diktatoren') c.createdBy = 'Noah';
  S.log = (await DB.get('kv', 'log')) || [];
  S.settings.userPins = S.settings.userPins || {};
}
const saveSettings = () => DB.put('kv', S.settings, 'settings');
const saveCars = () => DB.put('kv', S.cars, 'cars');
async function logAct(text) {
  S.log.unshift({ at: new Date().toISOString(), user: currentUser() || '', text });
  S.log = S.log.slice(0, 300);
  try { await DB.put('kv', S.log, 'log'); } catch {}
}
async function saveContract(c) {
  await DB.put('contracts', c);
  const i = S.contracts.findIndex((x) => x.id === c.id), old = i >= 0 ? S.contracts[i] : null;
  if (i >= 0) S.contracts[i] = c; else S.contracts.unshift(c);
  const who = `${c.no} (${c.renter.name})`;
  if (!old) await logAct(`Oprettede kontrakt ${who}`);
  else if (c.sign && !old.sign) await logAct(`Kunden underskrev ${who}`);
  else if (c.status === 'closed' && old.status !== 'closed') await logAct(`Registrerede aflevering af ${who}`);
  else if (c.editedAt && c.editedAt !== old.editedAt) await logAct(`Rettede kontrakt ${who}`);
}

// ---------- Beregninger ----------
function calc(c) {
  const p = c.price;
  const rent = p.months !== undefined ? p.months * p.monthPrice : p.days * p.dayPrice;
  const total = Math.max(0, rent + num(p.extraAmount) - num(p.discount));
  return { rent, total, vat: total * 0.2 };
}
function suggestReturn(c, r) {
  const driven = Math.max(0, r.km - c.out.km);
  const over = Math.max(0, driven - c.price.kmIncluded);
  const lateH = (new Date(r.at) - new Date(c.end)) / 36e5;
  const lateDays = lateH > 1 ? Math.ceil(lateH / 24) : 0;
  return {
    driven, over, lateDays,
    extraKmCost: Math.round(over * c.price.extraKm * 100) / 100,
    fuelCost: r.fuel < c.out.fuel ? num(S.settings.fuelFee) : 0,
    lateCost: Math.round(lateDays * (c.price.monthPrice !== undefined ? c.price.monthPrice / 30 : c.price.dayPrice))
  };
}

// ---------- Skærm-rammer ----------
function setTop(title, back, sub) {
  $('#top').innerHTML = `${back ? `<a class="back" href="${back}" aria-label="Tilbage">${ICON_BACK}</a>` : (S.logo ? `<img class="logo-img" src="${S.logo.src}" alt="${esc(S.settings.company.name)}">` : brandSvg('hdr'))}
    <div style="flex:1;min-width:0"><h1>${esc(title)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}</div>
    ${currentUser() && !document.body.classList.contains('locked') ? `<button class="who-chip" data-action="switch-user" aria-label="Skift bruger"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>${esc(currentUser())}</button>` : ''}`;
}
const view = (html) => { $('#view').innerHTML = html; };
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 2600);
}
function showErr(msg) { const e = $('#err'); e.textContent = msg; e.hidden = false; e.scrollIntoView({ behavior: 'smooth', block: 'center' }); }

// ---------- Installér-banner ----------
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; if (location.hash === '' || location.hash === '#/') route(); });
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function installBanner() {
  if (standalone()) return '';
  if (installPrompt) return `<div class="install"><div><b>Installér appen</b><small>Læg Hugos Biler på hjemmeskærmen</small></div><button class="btn sm" data-action="install">Installér</button></div>`;
  if (isIOS()) return `<div class="install"><div><b>Installér på iPhone</b><small>Tryk på Del <svg viewBox="0 0 24 24"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg> nederst i Safari og vælg "Føj til hjemmeskærm".</small></div></div>`;
  return '';
}

// ---------- Kontraktrækker ----------
function row(c) {
  const late = c.status === 'active' && new Date(c.end) < new Date();
  const pill = c.status === 'active' ? (late ? '<span class="pill warn">Over tid</span>' : '<span class="pill dark">Udlejet</span>') : '<span class="pill ok">Afsluttet</span>';
  const when = c.status === 'active' ? `Retur ${fmtShort(c.end)}` : `${c.no}`;
  return `<a class="row" href="#/k/${esc(c.id)}"><span class="ini">${esc(initials(c.renter.name))}</span>
    <span class="row-main"><b>${esc(c.renter.name)}</b><small>${esc(c.car.name)} · ${esc(c.car.reg)}</small><small>${esc(when)}</small></span>${pill}</a>`;
}

// ---------- Biler (forside) ----------
const carStatus = (car) => S.contracts.find((c) => c.status === 'active' && c.carId === car.id);
const kmTxt = (n) => `${Math.round(num(n)).toLocaleString('da-DK')} km`;
function carPill(c, car) {
  if (!c && car && car.workshop) return '<span class="pill">Værksted</span>';
  if (!c) return '<span class="pill ok">Ledig</span>';
  return new Date(c.end) < new Date() ? '<span class="pill warn">Over tid</span>' : '<span class="pill dark">Udlejet</span>';
}
function alerts() {
  const now = new Date(), out = [], days = (d) => Math.ceil((new Date(d) - now) / 864e5);
  for (const c of S.contracts.filter((x) => x.status === 'active')) {
    const d = days(c.end), href = `#/k/${c.id}`;
    if (d < 0) out.push({ w: 1, text: `${c.renter.name}: ${c.car.name} er ${-d} dag${-d === 1 ? '' : 'e'} over tid`, href });
    else if (d <= 7) out.push({ w: 0, text: `${c.renter.name}: ${c.car.name} skal afleveres ${d === 0 ? 'i dag' : `om ${d} dag${d === 1 ? '' : 'e'}`}`, href });
  }
  for (const car of S.cars) for (const [k, label] of [['syn', 'Syn'], ['insurance', 'Forsikring']]) {
    if (!car[k]) continue; const d = days(car[k]), href = `#/bil-ret/${car.id}`;
    if (d < 0) out.push({ w: 1, text: `${car.name} (${car.reg}): ${label} udløb ${fmtDate(car[k])}`, href });
    else if (d <= 30) out.push({ w: 0, text: `${car.name} (${car.reg}): ${label} udløber om ${d} dag${d === 1 ? '' : 'e'}`, href });
  }
  return out.sort((a, b) => b.w - a.w);
}
function viewHome() {
  setTop(S.settings.company.name, null, `Firmabiler · logget ind som ${currentUser()}`);
  const now = new Date();
  const active = S.contracts.filter((c) => c.status === 'active');
  const dueToday = active.filter((c) => new Date(c.end).toDateString() === now.toDateString() || new Date(c.end) < now).length;
  const al = alerts();
  view(`${installBanner()}
    ${al.length ? `<div class="card alerts"><b>Opmærksomhed (${al.length})</b>${al.slice(0, 8).map((x) => `<a class="alert ${x.w ? 'warn' : ''}" href="${x.href}">${esc(x.text)}</a>`).join('')}</div>` : ''}
    <div class="stats">
      <div class="stat"><small>Ledige</small><b>${S.cars.filter((car) => !car.workshop && !carStatus(car)).length}</b></div>
      <div class="stat"><small>Udlejet</small><b>${active.length}</b></div>
      <div class="stat"><small>Retur i dag</small><b>${dueToday}</b></div>
    </div>
    <div class="actions" style="margin-top:14px"><a class="btn" href="#/bil-ret/ny">+ Tilføj bil</a><button class="btn ghost" data-action="share-prices">Del prisliste</button></div>
    <h2>Vælg en bil</h2>
    <div class="cars">${S.cars.length ? S.cars.map((car) => {
      const c = carStatus(car);
      return `<a class="car" href="#/bil/${esc(car.id)}">${car.photo ? `<img class="car-img" src="${car.photo.src}" alt="">` : `<span class="ini">${esc(initials(car.name))}</span>`}
        <span class="row-main"><b>${esc(car.name)}</b><small>${esc(car.reg)} · ${kmTxt(car.km)}</small>
        ${c ? `<small>${esc(c.renter.name)} · retur ${fmtShort(c.end)}</small>` : `<small>${kr(car.monthPrice)} pr. måned</small>`}</span>${carPill(c, car)}</a>`;
    }).join('') : '<div class="card center"><p class="hint" style="margin:0 0 12px">Ingen biler endnu.</p><a class="btn" href="#/indstillinger">Tilføj jeres biler</a></div>'}</div>`);
}

function viewCar(id) {
  const car = S.cars.find((x) => x.id === id);
  if (!car) return notFound();
  const c = carStatus(car);
  setTop(car.name, '#/', car.reg);
  const hist = S.contracts.filter((x) => x.carId === car.id).slice(0, 10);
  view(`${car.photo ? `<img class="car-hero" src="${car.photo.src}" alt="${esc(car.name)}">` : ''}<div class="card-dark head-card"><div class="status">${carPill(c, car)}<span>${esc(car.reg)}</span></div>
      <h2>${esc(car.name)}</h2><p>${kmTxt(car.km)} · ${kr(car.monthPrice)} pr. måned</p></div>
    ${c ? `<div class="card"><b>Udlejet til ${esc(c.renter.name)}</b><p class="hint">Retur ${fmt(c.end)} · ${esc(c.renter.phone)}</p></div>
      <div class="actions"><a class="btn ghost" href="#/k/${esc(c.id)}">Se kontrakt</a><a class="btn lime" href="#/retur/${esc(c.id)}">Aflevering</a></div>`
      : car.workshop ? '<div class="card"><b>Bilen er på værksted</b><p class="hint">Slå det fra under Ret bil, når den er klar.</p></div>' : `<a class="btn lime block big-cta" href="#/udlej/${esc(car.id)}">Udlej bilen</a>`}
    <div class="actions" style="margin-top:12px"><button class="btn ghost" data-action="share-car" data-id="${esc(car.id)}">Del med kunde</button><a class="btn ghost" href="#/bil-ret/${esc(car.id)}">Ret bil og pris</a></div>
    <p class="section-title">Bilen</p><div class="sum">${kv('Nummerplade', car.reg)}${kv('Km-stand', kmTxt(car.km))}${kv('Månedspris', kr(car.monthPrice))}
      ${kv('Km inkluderet pr. måned', kmTxt(car.kmPerMonth))}${kv('Ekstra km', `${kr(car.extraKm)} pr. km`)}${kv('Depositum', kr(car.deposit))}${kv('Selvrisiko', kr(car.selfRisk))}${kv('Bemærkninger', car.notes)}</div>
    <p class="section-title">Historik</p><div class="list">${hist.length ? hist.map(row).join('') : '<p class="empty">Bilen har ikke været udlejet endnu.</p>'}</div>`);
}

// ---------- Alle kontrakter ----------
function viewList() {
  setTop('Kontrakter', null, `${S.contracts.length} i alt`);
  view(`<a class="btn lime block big-cta" href="#/vaelg-bil" style="margin-bottom:12px">+ Ny lejekontrakt</a>
    <input class="search" id="q" type="search" placeholder="Søg på navn, reg.nr. eller kontraktnr." aria-label="Søg">
    <div class="list" id="results"></div>`);
  const draw = () => {
    const q = $('#q').value.trim().toLowerCase();
    const hits = S.contracts.filter((c) => !q || [c.renter.name, c.car.reg, c.car.name, c.no, c.renter.phone].join(' ').toLowerCase().includes(q));
    $('#results').innerHTML = hits.length ? hits.map(row).join('') : `<p class="empty">${q ? 'Ingen kontrakter matcher.' : 'Ingen kontrakter endnu.'}</p>`;
  };
  $('#q').addEventListener('input', draw);
  draw();
}

// ---------- Vælg bil til ny kontrakt ----------
function viewPickCar() {
  setTop('Ny lejekontrakt', '#/kontrakter', 'Vælg bilen der skal lejes ud');
  const free = S.cars.filter((car) => !car.workshop && !carStatus(car));
  view(`<div class="cars">${free.length ? free.map((car) => `<a class="car" href="#/udlej/${esc(car.id)}">${car.photo ? `<img class="car-img" src="${car.photo.src}" alt="">` : `<span class="ini">${esc(initials(car.name))}</span>`}
      <span class="row-main"><b>${esc(car.name)}</b><small>${esc(car.reg)} · ${kr(car.monthPrice)} pr. måned</small></span><span class="pill ok">Ledig</span></a>`).join('')
    : '<div class="card center"><p class="hint" style="margin:0 0 12px">Ingen ledige biler lige nu.</p><a class="btn" href="#/bil-ret/ny">+ Tilføj bil</a></div>'}</div>`);
}

// ---------- Fotos ----------
const photoSets = {};
function shrink(file, max = 1280, q = 0.72) {
  return new Promise((res, rej) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.round(img.width * s), h = Math.round(img.height * s);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      res({ src: cv.toDataURL('image/jpeg', q), w, h });
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Billedet kunne ikke læses')); };
    img.src = url;
  });
}
const thumbs = (key) => photoSets[key].arr.map((p, i) =>
  `<span class="thumb"><img src="${p.src}" alt="Foto ${i + 1}"><button type="button" data-action="photo-del" data-key="${key}" data-i="${i}" aria-label="Fjern foto ${i + 1}">×</button></span>`).join('');
function photoField(key, arr, label, max = 12) {
  photoSets[key] = { arr, max };
  return `<div class="fld"><span>${label}</span><div class="thumbs" id="th-${key}">${thumbs(key)}</div>
    <label class="btn ghost add-photo"><input type="file" accept="image/*" multiple hidden data-photo="${key}">+ Tag eller vælg foto</label></div>`;
}
document.addEventListener('change', async (e) => {
  if (e.target.dataset && e.target.dataset.logo) {
    const f = e.target.files[0]; if (!f) return;
    try { S.settings.logo = await imgSize(await readDataUrl(f)); S.logo = S.settings.logo; await saveSettings(); toast('Logoet er gemt'); viewSettings(); } catch { toast('Kunne ikke læse billedet'); }
    return;
  }
  const key = e.target.dataset && e.target.dataset.photo;
  if (!key) return;
  const set = photoSets[key];
  for (const f of [...e.target.files]) {
    if (set.arr.length >= set.max) { toast(`Højst ${set.max} fotos`); break; }
    try { set.arr.push(await shrink(f)); } catch (err) { toast(err.message); }
  }
  e.target.value = '';
  $(`#th-${key}`).innerHTML = thumbs(key);
});

// ---------- Underskrift ----------
function sigPad(canvas) {
  const ratio = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = w * ratio; canvas.height = h * ratio;
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = ctx.fillStyle = '#0E1B2C';
  let drawing = false, dirty = false, last = null;
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault(); drawing = true; dirty = true; last = pos(e);
    canvas.setPointerCapture(e.pointerId);
    ctx.beginPath(); ctx.arc(last[0], last[1], 1.2, 0, Math.PI * 2); ctx.fill();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const p = pos(e);
    ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); last = p;
  });
  const end = () => { drawing = false; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  return {
    clear() { ctx.clearRect(0, 0, w, h); dirty = false; },
    empty: () => !dirty,
    data: () => ({ src: canvas.toDataURL('image/png'), w, h })
  };
}
const pads = {};
const sigBox = (key, title, who) => `<div class="sig"><div class="sig-head"><b>${title}</b><button type="button" class="link" data-action="sig-clear" data-pad="${key}">Ryd</button></div>
  <canvas id="pad-${key}" aria-label="${title}. Skriv med fingeren"></canvas><small>${esc(who || 'Skriv med fingeren')}</small></div>`;

// ---------- Flåde: tilføj, ret, fjern bil ----------
function viewCarEdit(id) {
  const isNew = id === 'ny';
  const car = isNew ? { id: uid(), name: '', reg: '', km: 0, notes: '', photo: null, monthPrice: '', kmPerMonth: 2000, extraKm: 2.5, deposit: 3000, selfRisk: 5000, workshop: false } : S.cars.find((x) => x.id === id);
  if (!car) return notFound();
  const rented = !isNew && carStatus(car);
  setTop(isNew ? 'Tilføj bil' : `Ret ${car.name}`, isNew ? '#/' : `#/bil/${car.id}`, isNew ? 'Ny bil i flåden' : car.reg);
  const photos = car.photo ? [car.photo] : [];
  view(`<form id="caredit" novalidate>
    <div class="card">${photoField('car', photos, 'Billede af bilen', 1)}
      ${fld('Bil', 'name', car.name, 'text', 'placeholder="Fx Renault Mégane"')}
      <div class="grid2">${fld('Nummerplade', 'reg', car.reg, 'text', 'autocapitalize="characters"')}${numFld('Km-stand', 'km', car.km)}</div>
      ${fld('Bemærkninger', 'notes', car.notes, 'text', 'placeholder="Fx diesel, automatgear, 5 sæder"')}</div>
    <p class="section-title">Priser</p><div class="card">
      <div class="grid2">${numFld('Månedspris inkl. moms', 'monthPrice', car.monthPrice)}${numFld('Km inkl. pr. måned', 'kmPerMonth', car.kmPerMonth)}</div>
      <div class="grid2">${numFld('Pris pr. ekstra km', 'extraKm', car.extraKm)}${numFld('Depositum', 'deposit', car.deposit)}</div>
      ${numFld('Selvrisiko pr. skade', 'selfRisk', car.selfRisk)}</div>
    <p class="section-title">Påmindelser</p><div class="card"><div class="grid2">${fld('Syn senest', 'syn', car.syn || '', 'date')}${fld('Forsikring udløber', 'insurance', car.insurance || '', 'date')}</div><p class="hint" style="margin-top:0">Appen minder jer om det på forsiden 30 dage før.</p></div>
    <label class="check"><input type="checkbox" name="workshop" ${car.workshop ? 'checked' : ''}> <span>Bilen er på værksted og kan ikke lejes ud lige nu</span></label>
    <p class="err" id="err" hidden></p>
    <button type="submit" class="btn block">${isNew ? 'Tilføj bil' : 'Gem ændringer'}</button>
    ${isNew ? '' : `<button type="button" class="btn ghost block" style="margin-top:10px" data-action="car-remove" data-id="${esc(car.id)}" ${rented ? 'disabled' : ''}>${rented ? 'Bilen er udlejet og kan ikke fjernes' : 'Fjern bil fra flåden'}</button>`}
  </form>`);
  $('#caredit').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, g = (n) => f.elements[n].value.trim();
    if (!g('name') || !g('reg')) return showErr('Udfyld bil og nummerplade');
    if (num(g('monthPrice')) <= 0) return showErr('Udfyld månedspris');
    Object.assign(car, { name: g('name'), reg: g('reg').toUpperCase(), km: num(g('km')), notes: g('notes'), photo: photos[0] || null,
      monthPrice: num(g('monthPrice')), kmPerMonth: num(g('kmPerMonth')), extraKm: num(g('extraKm')), deposit: num(g('deposit')), selfRisk: num(g('selfRisk')), workshop: f.workshop.checked, syn: g('syn'), insurance: g('insurance') });
    if (isNew) S.cars.push(car);
    await saveCars(); await logAct(`${isNew ? 'Tilføjede' : 'Rettede'} bil ${car.name} (${car.reg})`);
    location.hash = `#/bil/${car.id}`;
    toast(isNew ? 'Bilen er tilføjet' : 'Gemt');
  });
}

// ---------- Del med kunder ----------
function pdfHeader(doc, title, sub) {
  const co = S.settings.company;
  doc.setFillColor(0, 0, 0); doc.rect(0, 0, 210, 30, 'F'); doc.setFillColor(...RED); doc.rect(0, 30, 210, 1.4, 'F');
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(18); if (!pdfLogo(doc, 16, 6, 62, 16)) pdfBrand(doc, 14, 2, 56);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(200, 208, 218);
  doc.text([[co.address, co.zipCity].filter(Boolean).join(', '), co.phone, co.email].filter(Boolean).join('  ·  '), 16, 27);
  doc.setTextColor(...RED); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text(title, 194, 14, { align: 'right' });
  doc.setTextColor(255, 255, 255); doc.setFontSize(10); doc.text(sub, 194, 22, { align: 'right' });
}
function carOfferPdf(car) {
  const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  pdfHeader(doc, 'BIL TIL LEJE', car.reg);
  let y = 42;
  if (car.photo) { const s = Math.min(178 / car.photo.w, 100 / car.photo.h); doc.addImage(car.photo.src, 'JPEG', 16, y, car.photo.w * s, car.photo.h * s); y += car.photo.h * s + 10; }
  doc.setTextColor(14, 27, 44); doc.setFont('helvetica', 'bold'); doc.setFontSize(22); doc.text(car.name, 16, y); y += 8;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(91, 101, 117); doc.text([car.reg, car.notes].filter(Boolean).join('  ·  '), 16, y); y += 14;
  const rowsP = [['Pris pr. måned inkl. moms', kr(car.monthPrice)], ['Kilometer inkluderet', `${kmTxt(car.kmPerMonth)} pr. måned`], ['Pris pr. ekstra km', kr(car.extraKm)], ['Depositum', kr(car.deposit)], ['Selvrisiko pr. skade', kr(car.selfRisk)]];
  for (const [k, v] of rowsP) { doc.setFillColor(243, 244, 238); doc.roundedRect(16, y - 6, 178, 10, 2, 2, 'F'); doc.setFontSize(11); doc.setTextColor(91, 101, 117); doc.text(k, 20, y); doc.setFont('helvetica', 'bold'); doc.setTextColor(14, 27, 44); doc.text(v, 190, y, { align: 'right' }); doc.setFont('helvetica', 'normal'); y += 12; }
  y += 6; doc.setFontSize(11); doc.setTextColor(14, 27, 44);
  doc.text(`Book eller spørg: ${[S.settings.company.phone, S.settings.company.email].filter(Boolean).join(' / ') || S.settings.company.name}`, 16, y);
  return new File([doc.output('blob')], `${car.name} - ${S.settings.company.name}.pdf`, { type: 'application/pdf' });
}
function priceListPdf() {
  const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  pdfHeader(doc, 'PRISLISTE', new Date().toLocaleDateString('da-DK'));
  let y = 44;
  const cars = S.cars.filter((c) => !c.workshop);
  doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(91, 101, 117);
  [['Bil', 16], ['Pr. måned', 110], ['Km inkl./md.', 135], ['Ekstra km', 160], ['Depositum', 194]].forEach(([t, x], i) => doc.text(t, x, y, i === 4 ? { align: 'right' } : undefined));
  y += 4;
  for (const c of cars) {
    if (y > 270) { doc.addPage(); y = 20; }
    if (c.photo) { const s = Math.min(22 / c.photo.w, 16 / c.photo.h); doc.addImage(c.photo.src, 'JPEG', 16, y, c.photo.w * s, c.photo.h * s); }
    const x0 = c.photo ? 42 : 16;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(14, 27, 44); doc.text(doc.splitTextToSize(c.name, 105 - x0)[0], x0, y + 7);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(91, 101, 117); doc.text(doc.splitTextToSize(c.notes || '', 105 - x0)[0] || '', x0, y + 12);
    doc.setFontSize(10); doc.setTextColor(14, 27, 44);
    doc.text(kr(c.monthPrice), 110, y + 7); doc.text(kmTxt(c.kmPerMonth), 135, y + 7); doc.text(kr(c.extraKm), 160, y + 7); doc.text(kr(c.deposit), 194, y + 7, { align: 'right' });
    y += 20; doc.setDrawColor(228, 230, 221); doc.line(16, y - 2, 194, y - 2);
  }
  y += 6; doc.setFontSize(10); doc.setTextColor(14, 27, 44);
  doc.text(`Alle priser er inkl. moms. Book eller spørg: ${[S.settings.company.phone, S.settings.company.email].filter(Boolean).join(' / ') || S.settings.company.name}`, 16, y);
  return new File([doc.output('blob')], `Prisliste ${S.settings.company.name}.pdf`, { type: 'application/pdf' });
}
const offerText = (car) => `${car.name} kan lejes hos ${S.settings.company.name}\n${kr(car.monthPrice)} pr. måned inkl. moms, ${kmTxt(car.kmPerMonth)} inkluderet pr. måned.${car.notes ? `\n${car.notes}` : ''}\nRing eller skriv: ${S.settings.company.phone || ''}`;

// ---------- Kunder (genbruges ved næste leje) ----------
function customers() {
  const map = new Map();
  for (const c of S.contracts) { const key = (c.renter.phone || c.renter.name).replace(/\s/g, ''); if (!map.has(key)) map.set(key, c.renter); }
  return [...map.values()];
}

// ---------- Udlej en bil (én side) ----------
const fld = (label, name, val, type = 'text', extra = '') =>
  `<label class="fld">${label}<input name="${name}" type="${type}" value="${esc(val ?? '')}" ${extra}></label>`;
const numFld = (label, name, val, extra = '') => fld(label, name, val, 'number', `inputmode="decimal" step="any" min="0" ${extra}`);

function viewRent(carId) {
  const car = S.cars.find((x) => x.id === carId);
  if (!car) return notFound();
  if (carStatus(car) || car.workshop) { location.hash = `#/bil/${carId}`; return; }
  const known = customers();
  setTop(`Udlej ${car.name}`, `#/bil/${carId}`, `${car.reg} · ${kmTxt(car.km)}`);
  const start = new Date(); start.setMinutes(Math.ceil(start.getMinutes() / 15) * 15, 0, 0);
  const end = new Date(start.getTime() + 864e5);
  const outPhotos = [];
  view(`<form id="rent" novalidate>
    <p class="section-title">Hvem lejer bilen?</p><div class="card">
      ${known.length ? `<label class="fld">Tidligere kunde<select name="known"><option value="">Ny kunde</option>${known.map((r, i) => `<option value="${i}">${esc(r.name)} · ${esc(r.phone)}</option>`).join('')}</select></label>` : ''}
      ${fld('Navn', 'name', '', 'text', 'autocomplete="name"')}
      ${fld('Adresse', 'address', '', 'text', 'autocomplete="street-address"')}
      <div class="grid2">${fld('Postnr. og by', 'zipCity', '', 'text', 'placeholder="4030 Tune"')}${fld('Telefon', 'phone', '', 'tel', 'autocomplete="tel"')}</div>
      <div class="grid2">${fld('Kørekortnr.', 'license', '', 'text', 'inputmode="numeric"')}${fld('E-mail', 'email', '', 'email', 'autocomplete="email" inputmode="email"')}</div></div>
    <p class="section-title">Hvor længe?</p><div class="card">
      <div class="grid2">${fld('Fra', 'start', toLocal(start), 'datetime-local')}${numFld('Antal måneder', 'months', 1, 'step="1" min="1" inputmode="numeric"')}</div>
      <div id="rentSum"></div></div>
    <details class="more"><summary>Flere detaljer <span class="opt">(valgfrit)</span></summary>
      <div class="grid2">${fld('Fødselsdato', 'birth', '', 'date')}${fld('Kørekort udstedt', 'licenseDate', '', 'date')}</div>
      <div class="grid2">${numFld('Km-stand nu', 'km', car.km || 0)}<div class="fld">Brændstof<div class="fuel"><input type="range" name="fuel" min="0" max="8" step="1" value="8" aria-label="Brændstof i ottendedele"><output id="fuelOut">8/8</output></div></div></div>
      <label class="fld">Skader og bemærkninger<textarea name="notes" placeholder="Fx lille ridse på højre fordør"></textarea></label>
      ${photoField('out', outPhotos, 'Fotos af bilen')}
      <div class="grid2">${numFld('Månedspris', 'monthPrice', car.monthPrice)}${numFld('Km inkluderet i alt', 'kmIncluded', '', 'placeholder="Automatisk"')}</div>
      <div class="grid2">${numFld('Depositum', 'deposit', car.deposit)}${numFld('Selvrisiko', 'selfRisk', car.selfRisk)}</div>
      ${fld('Tillæg', 'extraText', '', 'text', 'placeholder="Fx barnestol"')}
      <div class="grid2">${numFld('Tillæg i kr.', 'extraAmount', '')}${numFld('Rabat i kr.', 'discount', '')}</div>
      <div class="grid2">${fld('Ekstra fører', 'd2name', '')}${fld('Hans kørekortnr.', 'd2license', '')}</div></details>
    <p class="section-title">Erklæring og kontrol</p><div class="card">
      <details class="more inner"><summary>Læs tro og love-erklæringen</summary><div class="terms">${esc(window.trueDeclaration())}</div></details>
      <label class="check"><input type="checkbox" name="decl"> <span>Lejer (og evt. ekstra fører) afgiver <b>tro og love-erklæringen</b>, bl.a. ingen domme for vanvidskørsel, spiritus- eller narkokørsel de seneste 10 år.</span></label>
      <label class="check"><input type="checkbox" name="idcheck"> <span><b>ID og kørekort er kontrolleret</b> af ${esc(currentUser() || 'medarbejderen')}, og navn og billede passer.</span></label>
      <details class="more inner"><summary>Sådan behandler vi lejers persondata (GDPR)</summary><div class="terms">${esc(window.privacyText(S.settings))}</div></details>
      <label class="check"><input type="checkbox" name="gdpr"> <span>Lejer er <b>informeret om behandling af persondata</b>.</span></label></div>
    <p class="err" id="err" hidden></p>
    <div class="wiz-foot"><button type="submit" class="btn" value="sign">Opret og underskriv</button><button type="submit" class="btn ghost" value="print">Opret og print</button></div></form>`);
  const f = $('#rent');
  const priceOf = () => {
    const months = Math.max(1, Math.round(num(f.months.value)) || 1);
    return { monthPrice: num(f.monthPrice.value), months, kmIncluded: f.kmIncluded.value === '' ? car.kmPerMonth * months : num(f.kmIncluded.value), extraKm: car.extraKm,
      deposit: num(f.deposit.value), selfRisk: num(f.selfRisk.value), extraText: f.extraText.value.trim(), extraAmount: num(f.extraAmount.value), discount: num(f.discount.value) };
  };
  const upd = (e) => {
    if (e && e.target === f.fuel) $('#fuelOut').textContent = `${f.fuel.value}/8`;
    const p = priceOf(), t = calc({ price: p });
    $('#rentSum').innerHTML = `<div class="kv"><span>Til</span><b>${f.start.value ? fmt(addMonths(f.start.value, p.months)) : ''}</b></div>
      <div class="kv"><span>${mdTxt(p.months)} · ${kmTxt(p.kmIncluded)} inkl.</span><b>${kr(t.total)}</b></div>
      <div class="kv"><span>Depositum</span><b>${kr(p.deposit)}</b></div>`;
  };
  f.addEventListener('input', upd); upd();
  if (f.known) f.known.addEventListener('change', () => {
    const r = known[Number(f.known.value)]; if (!r) return;
    for (const k of ['name', 'address', 'zipCity', 'phone', 'license', 'email', 'birth', 'licenseDate']) f.elements[k].value = r[k] || '';
    toast(`${r.name} er udfyldt`);
  });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const g = (n) => f.elements[n].value.trim();
    const renter = { name: g('name'), address: g('address'), zipCity: g('zipCity'), phone: g('phone'), license: g('license'), email: g('email'), birth: g('birth'), licenseDate: g('licenseDate') };
    if (!renter.name || !renter.address || !renter.phone || !renter.license || !renter.email) return showErr('Udfyld navn, adresse, telefon, kørekortnr. og e-mail');
    if (!g('start')) return showErr('Udfyld startdato');
    if (!/^\S+@\S+\.\S+$/.test(renter.email)) return showErr('E-mailadressen ser forkert ud');
    if (!f.decl.checked) return showErr('Lejer skal afgive tro og love-erklæringen');
    if (!f.idcheck.checked) return showErr('Kontrollér lejers ID og kørekort og sæt flueben');
    if (!f.gdpr.checked) return showErr('Lejer skal informeres om behandling af persondata');
    if (renter.birth) {
      const b = new Date(renter.birth), s = new Date(g('start'));
      let age = s.getFullYear() - b.getFullYear();
      if (s.getMonth() < b.getMonth() || (s.getMonth() === b.getMonth() && s.getDate() < b.getDate())) age--;
      if (age < num(S.settings.minAge)) return showErr(`Lejer er ${age} år. Minimumsalderen er ${S.settings.minAge} år (kan ændres under Mere)`);
    }
    const price = priceOf();
    if (price.monthPrice <= 0) return showErr('Udfyld månedspris under Flere detaljer');
    const c = { id: uid(), status: 'active', carId: car.id, car: { ...car }, start: g('start'), end: addMonths(g('start'), price.months), renter,
      driver2: { name: g('d2name'), license: g('d2license') }, licensePhotos: [],
      out: { km: num(g('km')), fuel: num(f.fuel.value), notes: g('notes'), photos: outPhotos }, price,
      no: `HB-${new Date().getFullYear()}-${String(S.settings.nextNo).padStart(4, '0')}`, createdAt: new Date().toISOString(),
      terms: terms(), company: { ...S.settings.company }, sign: null, createdBy: currentUser(),
      decl: { text: window.trueDeclaration(), idCheckedBy: currentUser(), privacy: window.privacyText(S.settings), at: new Date().toISOString() } };
    // PDF åbnes med det samme (mens trykket stadig "tæller" i browseren), derefter gemmes
    if (e.submitter && e.submitter.value === 'print') openFile(pdfFile(c));
    S.settings.nextNo += 1;
    car.km = Math.max(num(car.km), c.out.km);
    await saveSettings(); await saveCars(); await saveContract(c);
    if (e.submitter && e.submitter.value === 'sign') { location.hash = `#/sign/${c.id}`; return; }
    location.hash = `#/k/${c.id}`;
    toast('Kontrakten er oprettet');
  });
}

// ---------- Faktura (månedlig) ----------
function invoiceNo(c, k) { return `F-${c.no}-${k}`; }
function invoicePdf(c, k, invDate) {
  const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'mm', format: 'a4' }), co = c.company || S.settings.company, no = invoiceNo(c, k);
  pdfHeader(doc, 'FAKTURA', no);
  const amt = num(c.price.monthPrice), vat = Math.round(amt * 0.2 * 100) / 100, ex = Math.round((amt - vat) * 100) / 100, r = c.renter;
  const from = addMonths(c.start, k - 1), to = addMonths(c.start, k), due = new Date(invDate); due.setDate(due.getDate() + 8);
  const ink = [17, 14, 15], line = (t, x, y, o) => doc.text(String(t), x, y, o);
  doc.setTextColor(...ink); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); line('Faktura til', 16, 46);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
  [r.name, r.address, r.zipCity, r.email].filter(Boolean).forEach((t, i) => line(t, 16, 53 + i * 5.5));
  const meta = [['Fakturanr.', no], ['Fakturadato', fmtDate(invDate)], ['Forfaldsdato', fmtDate(toLocal(due).slice(0, 10))], ['Kontrakt', c.no]];
  meta.forEach(([a, b], i) => { doc.setFont('helvetica', 'normal'); doc.setTextColor(100, 96, 97); line(a, 120, 46 + i * 6); doc.setFont('helvetica', 'bold'); doc.setTextColor(...ink); line(b, 194, 46 + i * 6, { align: 'right' }); });
  let y = 90; doc.setFillColor(244, 241, 241); doc.rect(16, y, 178, 8, 'F'); doc.setFillColor(...RED); doc.rect(16, y, 1.6, 8, 'F');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); line('Beskrivelse', 20, y + 5.5); line('Beløb', 190, y + 5.5, { align: 'right' });
  y += 16; doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5);
  const desc = doc.splitTextToSize(`Leje af ${c.car.name} (${c.car.reg}), måned ${k} af ${c.price.months || k}. Periode ${fmtShort(from)} - ${fmtShort(to)}`, 130);
  doc.text(desc, 20, y); line(kr(ex), 190, y, { align: 'right' }); y += desc.length * 5.5 + 6;
  line('Moms 25 %', 20, y); line(kr(vat), 190, y, { align: 'right' }); y += 4;
  doc.setDrawColor(200, 195, 196); doc.line(16, y, 194, y); y += 8;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12); line('I alt at betale (inkl. moms)', 20, y); line(kr(amt), 190, y, { align: 'right' });
  y += 18; doc.setFontSize(10); line('Betaling', 16, y); doc.setFont('helvetica', 'normal'); y += 6;
  const pay = doc.splitTextToSize(`${co.bank ? co.bank + '. ' : ''}Angiv fakturanr. ${no} ved betaling. Betalingsfrist 8 dage.`, 178); doc.text(pay, 16, y);
  doc.setFontSize(8.5); doc.setTextColor(100, 96, 97);
  line([co.name, [co.address, co.zipCity].filter(Boolean).join(', '), co.cvr ? `CVR ${co.cvr}` : '', co.phone, co.email].filter(Boolean).join('  ·  '), 105, 285, { align: 'center' });
  return new File([doc.output('blob')], `Faktura ${no}.pdf`, { type: 'application/pdf' });
}
function viewInvoice(id) {
  const c = S.contracts.find((x) => x.id === id);
  if (!c || c.price.monthPrice === undefined) return notFound();
  const n = Math.max(1, c.price.months || 1);
  setTop('Månedlig faktura', `#/k/${id}`, `${c.no} · ${c.renter.name}`);
  const cur = Math.min(n, Math.max(1, Math.floor((Date.now() - new Date(c.start)) / (30.44 * 864e5)) + 1));
  view(`<div class="card"><label class="fld">Hvilken måned?<select name="k" id="invk">${Array.from({ length: n }, (_, i) => `<option value="${i + 1}" ${i + 1 === cur ? 'selected' : ''}>Måned ${i + 1} (${fmtDate(addMonths(c.start, i).slice(0, 10))} til ${fmtDate(addMonths(c.start, i + 1).slice(0, 10))})</option>`).join('')}</select></label>
    ${fld('Fakturadato', 'invdate', toLocal(new Date()).slice(0, 10), 'date')}
    <p class="hint" style="margin:0">Beløb: ${kr(c.price.monthPrice)} inkl. moms. Betalingsfrist 8 dage.${S.settings.company.bank ? '' : ' Tilføj betalingsoplysninger under Mere, så de står på fakturaen.'}</p></div>
    <button class="btn block" data-action="inv-mail" data-id="${esc(c.id)}">Send faktura på mail</button>
    <button class="btn ghost block" style="margin-top:10px" data-action="inv-pdf" data-id="${esc(c.id)}">Hent / del PDF</button>`);
}

// ---------- Printvisning (virker uden PDF) ----------
function printHtml(c) {
  const co = c.company || S.settings.company, t = calc(c), r = c.renter;
  const row = (k, v) => (v === '' || v === undefined || v === null ? '' : `<tr><td>${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`);
  const paras = (txt) => String(txt || '').split(/\n\s*\n|\n/).filter((x) => x.trim()).map((x) => `<p>${esc(x.trim())}</p>`).join('');
  const sig = (img, role, name, at) => `<div class="sig">${img ? `<img src="${img.src}" alt="">` : '<div class="sigspace"></div>'}<div class="sigline"></div><b>${esc(name || '')}</b><br><small>${esc(role)} · ${at ? esc(fmt(at)) : 'Dato:'}</small></div>`;
  const sg = c.sign || {};
  return `<div class="doc"><div class="doc-head"><div>${S.logo ? `<img class="doc-logo" src="${S.logo.src}" alt="${esc(co.name)}">` : brandSvg('docbrand')}<small>${esc([[co.address, co.zipCity].filter(Boolean).join(', '), co.cvr ? 'CVR ' + co.cvr : '', co.phone].filter(Boolean).join(' · '))}</small></div><div class="r"><h3>LEJEKONTRAKT</h3><b>${esc(c.no)}</b></div></div>
    <h4>Lejer</h4><table>${row('Navn', r.name)}${row('Adresse', [r.address, r.zipCity].filter(Boolean).join(', '))}${row('Telefon', r.phone)}${row('E-mail', r.email)}${row('Fødselsdato', fmtDate(r.birth))}${row('Kørekortnr.', r.license)}${row('Ekstra fører', c.driver2 && c.driver2.name ? `${c.driver2.name}, kørekortnr. ${c.driver2.license}` : '')}</table>
    <h4>Køretøj og lejeperiode</h4><table>${row('Bil', c.car.name)}${row('Registreringsnr.', c.car.reg)}${row('Udlevering', fmt(c.start))}${row('Aflevering', fmt(c.end))}${row('Lejeperiode', c.price.months !== undefined ? mdTxt(c.price.months) : c.price.days + ' dage')}</table>
    <h4>Pris</h4><table>${row('Månedspris inkl. moms', c.price.monthPrice !== undefined ? kr(c.price.monthPrice) : kr(c.price.dayPrice))}${row('Leje i alt', kr(t.rent))}${c.price.extraAmount ? row('Tillæg' + (c.price.extraText ? ': ' + c.price.extraText : ''), kr(c.price.extraAmount)) : ''}${c.price.discount ? row('Rabat', '-' + kr(c.price.discount)) : ''}${row('I alt inkl. moms', kr(t.total))}${row('Depositum', kr(c.price.deposit))}${row('Km inkluderet', c.price.kmIncluded + ' km')}${row('Pris pr. ekstra km', kr(c.price.extraKm))}${row('Selvrisiko pr. skade', kr(c.price.selfRisk))}</table>
    <h4>Bilens stand ved udlevering</h4><table>${row('Km-stand', kmTxt(c.out.km))}${row('Brændstof', c.out.fuel + '/8')}${row('Skader og bemærkninger', c.out.notes || 'Ingen noteret')}</table>
    ${c.decl ? `<h4>Tro og love-erklæring</h4>${paras(c.decl.text)}<table>${row('ID og kørekort kontrolleret af', c.decl.idCheckedBy || 'Medarbejder')}</table>` : ''}
    <h4>Lejevilkår</h4>${paras(c.terms)}
    ${c.decl ? `<h4>Behandling af persondata (GDPR)</h4>${paras(c.decl.privacy)}` : ''}
    <h4>Underskrifter</h4>${c.decl ? '<p>Med sin underskrift bekræfter lejer at have læst og accepteret lejevilkårene, at tro og love-erklæringen er sand, og at være informeret om behandling af persondata.</p>' : ''}
    <div class="sigs">${sig(sg.renter, 'Lejer', r.name, sg.at)}${sig(sg.lessor, 'For ' + co.name, sg.lessorName, sg.at)}</div></div>`;
}
function viewPrint(id) {
  const c = S.contracts.find((x) => x.id === id);
  if (!c) return notFound();
  setTop('Print', `#/k/${id}`, `${c.no} · ${c.renter.name}`);
  view(`<div class="toolbar"><button class="btn block" data-action="do-print">Print nu</button>
      <div class="actions"><button class="btn ghost" data-action="pdf-open" data-id="${esc(c.id)}">Hent PDF</button><button class="btn ghost" data-action="pdf-mail" data-id="${esc(c.id)}">Send på mail</button></div>
      <p class="hint">Print åbner printervalget. På iPhone: vælg en AirPrint-printer, eller tryk Del og Gem i Filer for at få en PDF.</p></div>
    <div id="printdoc">${printHtml(c)}</div>`);
}

// ---------- Ret kontrakt ----------
function viewEditContract(id) {
  const c = S.contracts.find((x) => x.id === id);
  if (!c) return notFound();
  setTop(`Ret ${c.no}`, `#/k/${id}`, c.renter.name);
  const r = c.renter, p = c.price, months = p.months ?? Math.max(1, Math.round((p.days || 30) / 30));
  view(`<form id="editk" novalidate>
    ${c.sign ? '<p class="hint" style="margin:0 0 12px">Kontrakten er underskrevet. Gemmer du ændringer, fjernes underskrifterne, og kunden skal underskrive igen.</p>' : ''}
    <p class="section-title">Lejer</p><div class="card">
      ${fld('Navn', 'name', r.name)}${fld('Adresse', 'address', r.address)}
      <div class="grid2">${fld('Postnr. og by', 'zipCity', r.zipCity)}${fld('Telefon', 'phone', r.phone, 'tel')}</div>
      <div class="grid2">${fld('Kørekortnr.', 'license', r.license)}${fld('E-mail', 'email', r.email, 'email')}</div>
      <div class="grid2">${fld('Fødselsdato', 'birth', r.birth, 'date')}${fld('Kørekort udstedt', 'licenseDate', r.licenseDate, 'date')}</div>
      <div class="grid2">${fld('Ekstra fører', 'd2name', (c.driver2 && c.driver2.name) || '')}${fld('Hans kørekortnr.', 'd2license', (c.driver2 && c.driver2.license) || '')}</div></div>
    <p class="section-title">Periode og pris</p><div class="card">
      <div class="grid2">${fld('Fra', 'start', c.start, 'datetime-local')}${numFld('Antal måneder', 'months', months, 'step="1" min="1" inputmode="numeric"')}</div>
      <div class="grid2">${numFld('Månedspris', 'monthPrice', p.monthPrice ?? Math.round(num(p.dayPrice) * 30))}${numFld('Km inkluderet i alt', 'kmIncluded', p.kmIncluded)}</div>
      <div class="grid2">${numFld('Depositum', 'deposit', p.deposit)}${numFld('Selvrisiko', 'selfRisk', p.selfRisk)}</div>
      ${fld('Tillæg', 'extraText', p.extraText || '')}
      <div class="grid2">${numFld('Tillæg i kr.', 'extraAmount', p.extraAmount || '')}${numFld('Rabat i kr.', 'discount', p.discount || '')}</div></div>
    <p class="section-title">Udlevering</p><div class="card">
      <div class="grid2">${numFld('Km-stand', 'km', c.out.km)}${numFld('Brændstof (0-8)', 'fuel', c.out.fuel, 'min="0" max="8" step="1"')}</div>
      <label class="fld">Skader og bemærkninger<textarea name="notes">${esc(c.out.notes || '')}</textarea></label></div>
    <p class="err" id="err" hidden></p>
    <button type="submit" class="btn block">Gem ændringer</button></form>`);
  $('#editk').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, g = (n) => f.elements[n].value.trim();
    const renter = { ...r, name: g('name'), address: g('address'), zipCity: g('zipCity'), phone: g('phone'), license: g('license'), email: g('email'), birth: g('birth'), licenseDate: g('licenseDate') };
    if (!renter.name || !renter.address || !renter.phone || !renter.license) return showErr('Udfyld navn, adresse, telefon og kørekortnr.');
    if (renter.email && !/^\S+@\S+\.\S+$/.test(renter.email)) return showErr('E-mailadressen ser forkert ud');
    if (!g('start')) return showErr('Udfyld startdato');
    const m = Math.max(1, Math.round(num(g('months'))) || 1);
    const price = { ...p, months: m, monthPrice: num(g('monthPrice')), kmIncluded: num(g('kmIncluded')), deposit: num(g('deposit')), selfRisk: num(g('selfRisk')),
      extraText: g('extraText'), extraAmount: num(g('extraAmount')), discount: num(g('discount')) };
    delete price.days; delete price.dayPrice;
    if (price.monthPrice <= 0) return showErr('Udfyld månedspris');
    const upd = { ...c, renter, driver2: { name: g('d2name'), license: g('d2license') }, start: g('start'), end: addMonths(g('start'), m), price,
      out: { ...c.out, km: num(g('km')), fuel: Math.min(8, Math.max(0, Math.round(num(g('fuel'))))), notes: g('notes') },
      sign: null, editedAt: new Date().toISOString(), editedBy: currentUser() };
    await saveContract(upd);
    location.hash = `#/k/${c.id}`;
    toast(c.sign ? 'Gemt. Kunden skal underskrive igen' : 'Ændringerne er gemt');
  });
}

// ---------- Underskriv på skærmen ----------
function viewSign(id) {
  const c = S.contracts.find((x) => x.id === id);
  if (!c) return notFound();
  setTop('Underskrift', `#/k/${id}`, `${c.no} · ${c.renter.name}`);
  const t = calc(c);
  view(`<form id="sign" novalidate>
    <div class="sum">${kv('Lejer', c.renter.name)}${kv('Bil', `${c.car.name} · ${c.car.reg}`)}${kv('Periode', `${fmtShort(c.start)} til ${fmtShort(c.end)}`)}
      <div class="kv total"><span>I alt inkl. moms</span><b>${kr(t.total)}</b></div>${kv('Depositum', kr(c.price.deposit))}${kv('Selvrisiko', kr(c.price.selfRisk))}</div>
    <details class="more"><summary>Læs lejevilkår</summary><div class="terms">${esc(c.terms)}</div></details>
    ${c.decl ? `<details class="more"><summary>Læs tro og love-erklæring</summary><div class="terms">${esc(c.decl.text)}</div></details>
    <details class="more"><summary>Læs om persondata (GDPR)</summary><div class="terms">${esc(c.decl.privacy)}</div></details>` : ''}
    <label class="check"><input type="checkbox" name="accept"> <span>Lejer har læst og accepterer lejevilkårene${c.decl ? ', bekræfter tro og love-erklæringen' : ''} og bilens stand ved udlevering.</span></label>
    ${sigBox('renter', 'Lejers underskrift', c.renter.name)}
    ${fld(`Underskrevet for ${esc(c.company.name)} af`, 'staff', currentUser(), 'text', 'placeholder="Medarbejderens navn"')}
    ${sigBox('lessor', 'Udlejers underskrift', c.company.name)}
    <p class="err" id="err" hidden></p>
    <button type="submit" class="btn block">Gem underskrifter</button></form>`);
  pads.renter = sigPad($('#pad-renter')); pads.lessor = sigPad($('#pad-lessor'));
  $('#sign').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    if (!f.accept.checked) return showErr('Lejer skal acceptere vilkårene');
    if (pads.renter.empty()) return showErr('Lejer mangler at underskrive');
    if (!f.staff.value.trim()) return showErr('Skriv navnet på den der underskriver for udlejer');
    if (pads.lessor.empty()) return showErr('Udlejer mangler at underskrive');
    await saveContract({ ...c, sign: { renter: pads.renter.data(), lessor: pads.lessor.data(), lessorName: f.staff.value.trim(), at: new Date().toISOString() } });
    location.hash = `#/k/${c.id}`;
    toast('Underskrevet. Tryk "Send på mail" for at sende den til kunden');
  });
}

// ---------- Pinkode ----------
async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('hugos-biler:' + s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
const session = { get: () => { try { return sessionStorage.getItem('hb-open') === '1'; } catch { return false; } }, set: (v) => { try { v ? sessionStorage.setItem('hb-open', '1') : sessionStorage.removeItem('hb-open'); } catch {} } };
const locked = () => Boolean(S.settings.pinHash) && !session.get();
const currentUser = () => { try { const u = localStorage.getItem('hb-user'); return S.settings.users.includes(u) ? u : ''; } catch { return ''; } };
const setUser = (u) => { try { u ? localStorage.setItem('hb-user', u) : localStorage.removeItem('hb-user'); } catch {} };
function viewWho() {
  document.body.classList.add('locked');
  setTop(S.settings.company.name, null, 'Log ind');
  view(`<div class="brand-wrap">${S.logo ? `<img class="brand big" src="${S.logo.src}" alt="">` : brandSvg('big')}</div><div class="card center" style="margin-top:14px"><h2 style="margin-top:6px">Hvem bruger appen?</h2><p class="hint">Vælg dit navn</p><br>
    <div style="display:grid;gap:10px">${S.settings.users.map((u) => `<button class="btn block" data-action="pick-user" data-user="${esc(u)}">${esc(u)}</button>`).join('')}</div></div>`);
}
function enterAs(user) { setUser(user); document.body.classList.remove('locked'); location.hash = '#/'; route(); toast(`Hej ${user}`); }
function viewUserCode(user) {
  document.body.classList.add('locked');
  setTop(S.settings.company.name, null, 'Log ind');
  view(`<div class="brand-wrap">${S.logo ? `<img class="brand big" src="${S.logo.src}" alt="">` : brandSvg('big')}</div><form id="ucode" class="card center" novalidate style="margin-top:14px"><h2 style="margin-top:6px">Hej ${esc(user)}</h2><p class="hint">Indtast din kode</p>
    <input class="search pin" name="pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="6" aria-label="Kode" autofocus>
    <p class="err" id="err" hidden></p><button class="btn block" type="submit">Log ind</button><br><button type="button" class="link" data-action="switch-user">Vælg et andet navn</button></form>`);
  $('#ucode').addEventListener('submit', async (e) => {
    e.preventDefault();
    if ((await sha(e.target.pin.value)) !== S.settings.userPins[user]) { e.target.pin.value = ''; return showErr('Forkert kode'); }
    enterAs(user);
  });
}
function viewLock() {
  document.body.classList.add('locked');
  setTop(S.settings.company.name, null, 'Log ind');
  view(`<div class="brand-wrap">${S.logo ? `<img class="brand big" src="${S.logo.src}" alt="">` : brandSvg('big')}</div><form id="lock" class="card center" novalidate style="margin-top:14px"><h2 style="margin-top:6px">Indtast pinkode</h2>
    <input class="search pin" name="pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="6" aria-label="Pinkode" autofocus>
    <p class="err" id="err" hidden></p><button class="btn block" type="submit">Log ind</button></form>`);
  $('#lock').addEventListener('submit', async (e) => {
    e.preventDefault();
    if ((await sha(e.target.pin.value)) !== S.settings.pinHash) { e.target.pin.value = ''; return showErr('Forkert pinkode'); }
    session.set(true); document.body.classList.remove('locked'); route();
  });
}

// ---------- Vis kontrakt ----------
const kv = (k, v) => (v === '' || v === undefined || v === null ? '' : `<div class="kv"><span>${k}</span><b>${esc(v)}</b></div>`);
function viewContract(id) {
  const c = S.contracts.find((x) => x.id === id);
  if (!c) return notFound();
  const t = calc(c);
  const late = c.status === 'active' && new Date(c.end) < new Date();
  setTop(c.no, '#/kontrakter', c.status === 'active' ? 'Udlejet' : 'Afsluttet');
  const r = c.ret;
  view(`<div class="card-dark head-card"><div class="status">${c.status === 'active' ? (late ? '<span class="pill warn">Over tid</span>' : '<span class="pill ok">Udlejet</span>') : '<span class="pill ok">Afsluttet</span>'}<span>${esc(c.no)}</span></div>
      <h2>${esc(c.renter.name)}</h2><p>${esc(c.car.name)} · ${esc(c.car.reg)}</p><p>${fmt(c.start)} til ${fmt(c.end)}</p></div>
    <button class="btn block" data-action="pdf-mail" data-id="${esc(c.id)}" style="margin-bottom:10px">Send på mail${c.renter.email ? ` til ${esc(c.renter.email)}` : ''}</button>
    <div class="actions"><a class="btn ghost" href="#/print/${esc(c.id)}">Print</a><button class="btn ghost" data-action="pdf-share" data-id="${esc(c.id)}">Del PDF</button></div>
    ${c.sign ? '' : `<a class="btn ghost block" href="#/sign/${esc(c.id)}" style="margin-bottom:12px">Underskriv på skærmen i stedet</a>`}
    ${c.status === 'active' ? `<a class="btn lime block" href="#/retur/${esc(c.id)}">Registrér aflevering</a>` : ''}
    <div class="actions" style="margin-top:10px">${c.price.monthPrice !== undefined ? `<a class="btn ghost" href="#/faktura/${esc(c.id)}">Lav faktura</a>` : ''}<a class="btn ghost" href="#/ret-k/${esc(c.id)}">Ret kontrakt</a><button class="btn ghost danger" data-action="k-del" data-id="${esc(c.id)}">Slet kontrakt</button></div>
    <p class="section-title">Lejer</p><div class="sum">${kv('Telefon', c.renter.phone)}${kv('E-mail', c.renter.email)}${kv('Adresse', [c.renter.address, c.renter.zipCity].filter(Boolean).join(', '))}${kv('Fødselsdato', fmtDate(c.renter.birth))}${kv('Kørekort', c.renter.license)}${kv('Ekstra fører', c.driver2 && c.driver2.name ? `${c.driver2.name} (${c.driver2.license})` : '')}</div>
    <p class="section-title">Pris</p><div class="sum">${kv(`Leje ${c.price.months !== undefined ? mdTxt(c.price.months) : c.price.days + ' dage'}`, kr(t.rent))}${c.price.extraAmount ? kv(`Tillæg${c.price.extraText ? ': ' + c.price.extraText : ''}`, kr(c.price.extraAmount)) : ''}${c.price.discount ? kv('Rabat', '-' + kr(c.price.discount)) : ''}
      <div class="kv total"><span>I alt inkl. moms</span><b>${kr(t.total)}</b></div>${kv('Depositum', kr(c.price.deposit))}${kv('Km inkluderet', `${c.price.kmIncluded} km`)}${kv('Ekstra km', `${kr(c.price.extraKm)} pr. km`)}${kv('Selvrisiko', kr(c.price.selfRisk))}</div>
    <p class="section-title">Udlevering</p><div class="sum">${kv('Km-stand', `${c.out.km} km`)}${kv('Brændstof', `${c.out.fuel}/8`)}${kv('Skader', c.out.notes || 'Ingen noteret')}${kv('Fotos', `${c.out.photos.length} stk.`)}${kv('Oprettet af', c.createdBy)}${c.editedAt ? kv('Sidst rettet', `${fmt(c.editedAt)} af ${c.editedBy || ''}`) : ''}${c.decl ? kv('Tro og love', 'Afgivet') + kv('ID og kørekort', `Kontrolleret af ${c.decl.idCheckedBy || 'medarbejder'}`) : ''}${kv('Underskrift', c.sign ? `Digital, ${fmt(c.sign.at)} af ${c.sign.lessorName}` : 'På papir')}</div>
    ${r ? `<p class="section-title">Aflevering</p><div class="sum">${kv('Afleveret', fmt(r.at))}${kv('Km-stand', `${r.km} km (kørt ${r.driven} km)`)}${kv('Brændstof', `${r.fuel}/8`)}${kv('Nye skader', r.notes || 'Ingen noteret')}
      ${r.extraKmCost ? kv(`Ekstra km (${r.over} km)`, kr(r.extraKmCost)) : ''}${r.fuelCost ? kv('Brændstof', kr(r.fuelCost)) : ''}${r.lateCost ? kv('For sen aflevering', kr(r.lateCost)) : ''}${r.otherAmount ? kv(r.otherText || 'Andet', kr(r.otherAmount)) : ''}
      <div class="kv total"><span>Efterregning</span><b>${kr(r.due)}</b></div></div>` : ''}`);
}
function notFound() { setTop('Ikke fundet', '#/'); view('<p class="empty">Kontrakten findes ikke på denne telefon.</p>'); }

// ---------- Aflevering ----------
function viewReturn(id) {
  const c = S.contracts.find((x) => x.id === id);
  if (!c) return notFound();
  if (c.status !== 'active') { location.hash = `#/k/${id}`; return; }
  setTop('Aflevering', `#/k/${id}`, `${c.car.name} · ${c.renter.name}`);
  const ret = { photos: [] };
  view(`<form id="ret" novalidate>
    ${fld('Afleveret', 'at', toLocal(new Date()), 'datetime-local')}
    ${numFld('Km-stand ved aflevering', 'km', '', `inputmode="numeric" placeholder="Udleveret med ${c.out.km} km"`)}
    <div class="fld">Brændstof<div class="fuel"><input type="range" name="fuel" min="0" max="8" step="1" value="${c.out.fuel}" aria-label="Brændstof i ottendedele"><output id="fuelOut">${c.out.fuel}/8</output></div><span class="hint">Udleveret med ${c.out.fuel}/8</span></div>
    <label class="fld">Nye skader og bemærkninger<textarea name="notes" placeholder="Skriv ingen, hvis bilen er i orden"></textarea></label>
    ${photoField('ret', ret.photos, 'Fotos ved aflevering')}
    <p class="section-title">Efterregning</p>
    <p class="hint" id="retInfo"></p><br>
    <div class="grid2">${numFld('Ekstra km i kr.', 'extraKmCost', 0)}${numFld('Brændstof i kr.', 'fuelCost', 0)}</div>
    <div class="grid2">${numFld('For sen aflevering i kr.', 'lateCost', 0)}${numFld('Andet i kr.', 'otherAmount', '')}</div>
    ${fld('Andet, beskrivelse', 'otherText', '', 'text', 'placeholder="Fx rengøring"')}
    <div class="sum"><div class="kv total"><span>Efterregning i alt</span><b id="due">${kr(0)}</b></div></div>
    ${fld('Modtaget af', 'staff', currentUser(), 'text', 'placeholder="Medarbejderens navn"')}
    ${sigBox('ret', 'Lejers underskrift <span class="opt">(valgfrit)</span>', c.renter.name)}
    <p class="err" id="err" hidden></p>
    <button type="submit" class="btn block">Afslut lejeaftale</button></form>`);
  const f = $('#ret');
  pads.ret = sigPad($('#pad-ret'));
  const touched = new Set();
  ['extraKmCost', 'fuelCost', 'lateCost'].forEach((n) => f[n].addEventListener('input', () => touched.add(n)));
  const upd = (e) => {
    if (e && e.target === f.fuel) $('#fuelOut').textContent = `${f.fuel.value}/8`;
    const km = f.km.value === '' ? c.out.km : num(f.km.value);
    const s = suggestReturn(c, { km, fuel: num(f.fuel.value), at: f.at.value });
    for (const n of ['extraKmCost', 'fuelCost', 'lateCost']) if (!touched.has(n)) f[n].value = s[n];
    $('#retInfo').textContent = `Kørt ${s.driven} km af ${c.price.kmIncluded} inkluderede.${s.lateDays ? ` Afleveret ${s.lateDays} ${s.lateDays === 1 ? 'dag' : 'dage'} for sent.` : ''}`;
    $('#due').textContent = kr(num(f.extraKmCost.value) + num(f.fuelCost.value) + num(f.lateCost.value) + num(f.otherAmount.value));
  };
  f.addEventListener('input', upd); upd();
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (f.km.value === '') return showErr('Udfyld km-stand ved aflevering');
    const km = num(f.km.value);
    if (km < c.out.km) return showErr(`Km-standen kan ikke være lavere end ved udlevering (${c.out.km} km)`);
    if (!f.staff.value.trim()) return showErr('Skriv navnet på den der modtager bilen');
    const s = suggestReturn(c, { km, fuel: num(f.fuel.value), at: f.at.value });
    const r = { at: f.at.value, km, fuel: num(f.fuel.value), notes: f.notes.value.trim(), photos: ret.photos, driven: s.driven, over: s.over, lateDays: s.lateDays,
      extraKmCost: num(f.extraKmCost.value), fuelCost: num(f.fuelCost.value), lateCost: num(f.lateCost.value), otherText: f.otherText.value.trim(), otherAmount: num(f.otherAmount.value),
      staff: f.staff.value.trim(), sign: pads.ret.empty() ? null : pads.ret.data() };
    r.due = r.extraKmCost + r.fuelCost + r.lateCost + r.otherAmount;
    await saveContract({ ...c, status: 'closed', ret: r, closedAt: new Date().toISOString() });
    const car = S.cars.find((x) => x.id === c.carId);
    if (car) { car.km = Math.max(num(car.km), km); await saveCars(); }
    location.hash = `#/k/${c.id}`;
    toast('Lejeaftalen er afsluttet');
  });
}

// ---------- PDF ----------
function buildPdf(c) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setLineHeightFactor(1.4);
  const co = c.company || S.settings.company;
  const W = 210, M = 16, R = W - M, NAVY = [17, 14, 15], MUTED = [100, 96, 97], LIME = RED;
  let y = 0;
  const ensure = (h) => { if (y + h > 280) { doc.addPage(); y = M; } };
  const section = (t) => {
    ensure(18); y += 3;
    doc.setFillColor(244, 241, 241); doc.roundedRect(M, y, W - 2 * M, 8, 1.5, 1.5, 'F'); doc.setFillColor(...RED); doc.rect(M, y, 1.6, 8, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(...NAVY); doc.text(t, M + 3, y + 5.5); y += 13;
  };
  const rows = (list) => {
    for (const [k, v] of list) {
      if (v === '' || v === undefined || v === null) continue;
      doc.setFontSize(9.5);
      const lines = doc.splitTextToSize(String(v), W - 2 * M - 60);
      const h = lines.length * 4.7 + 1.2;
      ensure(h);
      doc.setFont('helvetica', 'normal'); doc.setTextColor(...MUTED); doc.text(String(k), M + 3, y);
      doc.setFont('helvetica', 'bold'); doc.setTextColor(...NAVY); doc.text(lines, M + 60, y);
      y += h;
    }
  };
  const para = (t) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.8); doc.setTextColor(...NAVY);
    for (const l of doc.splitTextToSize(String(t), W - 2 * M - 6)) { ensure(4.4); doc.text(l, M + 3, y); y += 4.35; }
    y += 1.8;
  };
  const fit = (img, bw, bh) => { const s = Math.min(bw / img.w, bh / img.h); return [img.w * s, img.h * s]; };

  // Topbjælke
  doc.setFillColor(0, 0, 0); doc.rect(0, 0, W, 30, 'F'); doc.setFillColor(...RED); doc.rect(0, 30, W, 1.4, 'F');
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(18); if (!pdfLogo(doc, M, 6, 62, 16)) pdfBrand(doc, M - 2, 2, 56);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(200, 208, 218);
  doc.text([[co.address, co.zipCity].filter(Boolean).join(', '), co.cvr ? `CVR ${co.cvr}` : '', co.phone].filter(Boolean).join('  ·  '), M, 27);
  doc.setTextColor(...LIME); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text('LEJEKONTRAKT', R, 14, { align: 'right' });
  doc.setTextColor(255, 255, 255); doc.setFontSize(10); doc.text(c.no, R, 22, { align: 'right' });
  y = 38;

  const t = calc(c);
  section('Udlejer');
  rows([['Navn', co.name], ['CVR', co.cvr], ['Adresse', [co.address, co.zipCity].filter(Boolean).join(', ')], ['Telefon', co.phone], ['E-mail', co.email]]);
  section('Lejer');
  rows([['Navn', c.renter.name], ['Adresse', [c.renter.address, c.renter.zipCity].filter(Boolean).join(', ')], ['Telefon', c.renter.phone], ['E-mail', c.renter.email],
    ['Fødselsdato', fmtDate(c.renter.birth)], ['Kørekortnr.', c.renter.license + (c.renter.licenseDate ? ` (udstedt ${fmtDate(c.renter.licenseDate)})` : '')],
    ['Ekstra fører', c.driver2 && c.driver2.name ? `${c.driver2.name}, kørekortnr. ${c.driver2.license}` : '']]);
  section('Køretøj og lejeperiode');
  rows([['Bil', c.car.name], ['Registreringsnr.', c.car.reg], ['Udlevering', fmt(c.start)], ['Aflevering', fmt(c.end)], c.price.months !== undefined ? ['Lejeperiode', mdTxt(c.price.months)] : ['Antal dage', String(c.price.days)]]);
  section('Pris');
  rows([c.price.months !== undefined ? ['Månedspris inkl. moms', kr(c.price.monthPrice)] : ['Dagspris inkl. moms', kr(c.price.dayPrice)], [`Leje ${c.price.months !== undefined ? mdTxt(c.price.months) : c.price.days + ' dage'}`, kr(t.rent)],
    ['Tillæg', c.price.extraAmount ? `${kr(c.price.extraAmount)}${c.price.extraText ? ` (${c.price.extraText})` : ''}` : ''], ['Rabat', c.price.discount ? `-${kr(c.price.discount)}` : ''],
    ['I alt inkl. moms', kr(t.total)], ['Heraf moms (25 %)', kr(t.vat)], ['Depositum', kr(c.price.deposit)], ['Km inkluderet', `${c.price.kmIncluded} km`],
    ['Pris pr. ekstra km', kr(c.price.extraKm)], ['Selvrisiko pr. skade', kr(c.price.selfRisk)]]);
  section('Bilens stand ved udlevering');
  rows([['Km-stand', kmTxt(c.out.km)], ['Brændstof', `${c.out.fuel}/8`], ['Skader og bemærkninger', c.out.notes || 'Ingen noteret'],
    ['Fotos', c.out.photos.length ? `${c.out.photos.length} fotos, se bilag bagerst` : 'Ingen']]);

  if (c.decl) {
    section('Tro og love-erklæring');
    for (const p of String(c.decl.text).split('\n')) if (p.trim()) para(p.trim());
    rows([['Erklæring afgivet', `Ja, ${fmt(c.decl.at)}`], ['ID og kørekort kontrolleret af', c.decl.idCheckedBy || 'Medarbejder']]);
  }
  section('Lejevilkår');
  for (const p of String(c.terms || '').split(/\n\s*\n/)) if (p.trim()) para(p.trim());
  if (c.decl) {
    section('Behandling af persondata (GDPR)');
    for (const p of String(c.decl.privacy).split('\n')) if (p.trim()) para(p.trim());
  }

  section('Underskrifter');
  if (c.decl) para('Med sin underskrift bekræfter lejer at have læst og accepteret lejevilkårene, at tro og love-erklæringen er sand, og at være informeret om behandling af persondata.');
  ensure(48);
  const sg = c.sign || {};
  const sigs = [[sg.renter, 'Lejer', c.renter.name], [sg.lessor, `For ${co.name}`, sg.lessorName || '']];
  sigs.forEach(([img, role, name], i) => {
    const x = M + 3 + i * 92;
    if (img) { const [w, h] = fit(img, 80, 26); doc.addImage(img.src, 'PNG', x, y, w, h); }
    doc.setDrawColor(...MUTED); doc.line(x, y + 29, x + 80, y + 29);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...NAVY); doc.text(name || '', x, y + 34);
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...MUTED); doc.text(sg.at ? `${role} · ${fmt(sg.at)}` : `${role} · Dato:`, x, y + 39);
  });
  y += 46;

  if (c.ret) {
    const r = c.ret;
    section('Aflevering');
    rows([['Afleveret', fmt(r.at)], ['Km-stand', `${kmTxt(r.km)} (kørt ${kmTxt(r.driven)}, ${c.price.kmIncluded} km inkluderet)`], ['Brændstof', `${r.fuel}/8 (udleveret med ${c.out.fuel}/8)`],
      ['Nye skader og bemærkninger', r.notes || 'Ingen noteret'], ['Ekstra km', r.extraKmCost ? `${kr(r.extraKmCost)} (${r.over} km)` : ''], ['Brændstof', r.fuelCost ? kr(r.fuelCost) : ''],
      ['For sen aflevering', r.lateCost ? kr(r.lateCost) : ''], [r.otherText || 'Andet', r.otherAmount ? kr(r.otherAmount) : ''], ['Efterregning i alt', kr(r.due)], ['Modtaget af', r.staff]]);
    if (r.sign) {
      ensure(42);
      const [w, h] = fit(r.sign, 80, 26); doc.addImage(r.sign.src, 'PNG', M + 3, y, w, h);
      doc.setDrawColor(...MUTED); doc.line(M + 3, y + 29, M + 83, y + 29);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...MUTED); doc.text(`Lejer · ${fmt(r.at)}`, M + 3, y + 34);
      y += 40;
    }
  }

  // Fotobilag
  const groups = [['Fotos ved udlevering', c.out.photos], ['Kørekort', c.licensePhotos || []], ['Fotos ved aflevering', (c.ret && c.ret.photos) || []]].filter((g) => g[1].length);
  for (const [title, arr] of groups) {
    doc.addPage(); y = M; section(`Bilag: ${title}`);
    arr.forEach((img, i) => {
      const col = i % 2;
      if (col === 0 && i > 0) y += 70;
      if (y + 66 > 280) { doc.addPage(); y = M; }
      const [w, h] = fit(img, 86, 64);
      doc.addImage(img.src, 'JPEG', M + 3 + col * 92, y, w, h);
    });
  }

  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...MUTED);
    doc.text(`${co.name} · Lejekontrakt ${c.no}`, M, 291); doc.text(`Side ${i} af ${n}`, R, 291, { align: 'right' });
  }
  return doc;
}
function pdfFile(c) { return new File([buildPdf(c).output('blob')], `Lejekontrakt ${c.no}.pdf`, { type: 'application/pdf' }); }
function openFile(file) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a'); a.href = url; a.download = file.name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 120000);
}
const canShareFile = (file) => { try { return Boolean(navigator.share && navigator.canShare && navigator.canShare({ files: [file] })); } catch { return false; } };
async function shareFile(file, title, text) {
  if (canShareFile(file)) {
    try { await navigator.share({ files: [file], title, text }); } catch (e) { if (e.name !== 'AbortError') { openFile(file); toast('Kunne ikke dele. Filen er hentet i stedet.'); } }
  } else { openFile(file); toast('Filen er hentet. Vedhæft den i en mail.'); }
}
function mailText(c) {
  const co = c.company || S.settings.company;
  return { subject: `Lejekontrakt ${c.no} – ${co.name}`,
    body: `Hej ${c.renter.name}\n\nTak fordi du lejer bil hos ${co.name}. Vedhæftet er din lejekontrakt ${c.no} for ${c.car.name} (${c.car.reg}), ${fmtShort(c.start)} til ${fmtShort(c.end)}.\n\nGem kontrakten. Kontakt os, hvis du har spørgsmål.\n\nVenlig hilsen\n${co.name}${co.phone ? `\nTlf. ${co.phone}` : ''}` };
}
async function mailContract(c) {
  const file = pdfFile(c), m = mailText(c), to = c.renter.email || '';
  if (canShareFile(file)) {
    try { await navigator.share({ files: [file], title: m.subject, text: m.body }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  // Fallback: hent PDF og åbn mail-appen med udfyldt tekst
  openFile(file);
  toast('PDF er hentet. Vedhæft den i mailen, som nu åbner.');
  setTimeout(() => { location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body + '\n\n(Vedhæft den hentede PDF før du sender.)')}`; }, 900);
}

// ---------- Bilag ----------
let bilagFile = null;
function viewBilag() {
  setTop('Bilag', null, 'Kvitteringer og fakturaer');
  const to = S.settings.bilagEmail;
  view(`<div class="card center"><div class="big-icon"><svg viewBox="0 0 24 24"><path d="M4 8a2 2 0 0 1 2-2h2l2-2h4l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.5"/></svg></div>
      <h2>Send bilag til bogholderiet</h2><p class="hint">Tag et billede af kvitteringen eller fakturaen. ${to ? `Den sendes til <b>${esc(to)}</b>.` : 'Indtast bogholderiets mail under Mere.'}</p><br>
      <label class="btn block">Tag billede af bilag<input type="file" accept="image/*,application/pdf" hidden id="bilagIn"></label></div>
    <div id="bilagPrev" class="preview"></div>`);
  $('#bilagIn').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (f.type === 'application/pdf') bilagFile = f;
    else { const img = await shrink(f, 2000, 0.8); const blob = await (await fetch(img.src)).blob(); bilagFile = new File([blob], `Bilag ${toLocal(new Date()).replace('T', ' ').replace(':', '.')}.jpg`, { type: 'image/jpeg' }); }
    $('#bilagPrev').innerHTML = `${bilagFile.type.startsWith('image') ? `<img src="${URL.createObjectURL(bilagFile)}" alt="Bilag">` : `<div class="card">${esc(bilagFile.name)}</div>`}
      <button class="btn block" data-action="bilag-send">Send bilag</button>${to ? `<p class="hint center">Vælg Mail og send til ${esc(to)}</p>` : ''}`;
  });
}

// ---------- Mere / indstillinger ----------
function viewSettings() {
  setTop('Mere', null, 'Firma, biler og vilkår');
  const co = S.settings.company, st = S.settings;
  view(`<form id="set" novalidate>
    <p class="section-title">Firma</p><div class="card">
      ${fld('Firmanavn', 'co_name', co.name)}${fld('CVR', 'co_cvr', co.cvr, 'text', 'inputmode="numeric"')}${fld('Adresse', 'co_address', co.address)}
      ${fld('Postnr. og by', 'co_zipCity', co.zipCity)}<div class="grid2">${fld('Telefon', 'co_phone', co.phone, 'tel')}${fld('E-mail', 'co_email', co.email, 'email')}</div>
      ${fld('Betalingsoplysninger til faktura', 'co_bank', co.bank || '', 'text', 'placeholder="Reg. 0000 Konto 0000000000 / MobilePay"')}</div>
    <p class="section-title">Logo</p><div class="card">${S.logo ? `<div class="logo-prev"><img src="${S.logo.src}" alt="Logo"></div>` : '<p class="hint" style="margin-top:0">Intet logo valgt.</p>'}
      <label class="btn ghost block">Vælg logo (hvid på gennemsigtig baggrund)<input type="file" accept="image/png,image/jpeg,image/svg+xml" hidden data-logo="1"></label>
      ${S.settings.logo ? '<button type="button" class="link" data-action="logo-del">Fjern logo</button>' : ''}</div>
    <p class="section-title">Udlejningsbiler</p><div class="card"><p class="hint" style="margin-top:0">Biler og priser tilføjes, rettes og fjernes direkte på forsiden under Biler.</p><br><a class="btn ghost block" href="#/">Gå til biler</a></div>
    <p class="section-title">Kontraktvilkår</p><div class="card">
      <div class="grid2">${numFld('Minimumsalder', 'minAge', st.minAge)}${numFld('Depositum retur efter dage', 'depositDays', st.depositDays)}</div>
      <div class="grid2">${numFld('Brændstofgebyr i kr.', 'fuelFee', st.fuelFee)}${numFld('Adm.gebyr bøder i kr.', 'adminFee', st.adminFee)}</div>
      <label class="fld">Vilkår i kontrakten<textarea name="terms" rows="12">${esc(terms())}</textarea></label>
      <button type="button" class="link" data-action="terms-reset">Nulstil til standardvilkår</button></div>
    <p class="section-title">Bilag</p><div class="card">${fld('Bogholderiets mail til bilag', 'bilagEmail', st.bilagEmail, 'email')}</div>
    <p class="section-title">Brugere</p><div class="card"><p class="hint" style="margin-top:0">Logget ind som <b>${esc(currentUser())}</b></p><br>
      <label class="fld">Brugere (én pr. linje)<textarea name="users" rows="4">${esc(st.users.join('\n'))}</textarea></label>
      <button type="button" class="btn ghost block" data-action="switch-user">Skift bruger</button></div>
    <p class="section-title">Min egen kode (${esc(currentUser())})</p><div class="card">${fld(st.userPins[currentUser()] ? 'Skift min kode' : 'Egen kode <span class="opt">(4-6 cifre)</span>', 'ucode', '', 'password', 'inputmode="numeric" maxlength="6" autocomplete="new-password"')}
      ${st.userPins[currentUser()] ? '<button type="button" class="btn ghost block" data-action="ucode-off">Fjern min kode</button>' : '<p class="hint" style="margin-top:0">Med en egen kode kan ingen andre logge ind som dig. Koden skal bruges, hver gang du vælger dit navn.</p>'}</div>
    <p class="section-title">Pinkode</p><div class="card">${fld(st.pinHash ? 'Skift pinkode' : 'Pinkode til appen <span class="opt">(4-6 cifre)</span>', 'pin', '', 'password', 'inputmode="numeric" maxlength="6" autocomplete="new-password"')}
      ${st.pinHash ? '<div class="actions"><button type="button" class="btn ghost" data-action="lock">Lås nu</button><button type="button" class="btn ghost" data-action="pin-off">Fjern pinkode</button></div>' : '<p class="hint" style="margin-top:0">Med pinkode skal man logge ind, når appen åbnes.</p>'}</div>
    <button type="submit" class="btn block">Gem</button>
    <p class="section-title">Aktivitet (seneste)</p><div class="card">${S.log.length ? S.log.slice(0, 25).map((l) => `<div class="kv"><span>${esc(fmt(l.at))}${l.user ? ' · ' + esc(l.user) : ''}</span><b>${esc(l.text)}</b></div>`).join('') : '<p class="hint" style="margin:0">Ingen aktivitet endnu.</p>'}</div>
    <p class="section-title">Sikkerhedskopi</p><div class="card"><p class="hint" style="margin-top:0">Alle ${S.contracts.length} kontrakter ligger kun på denne telefon. Tag en sikkerhedskopi jævnligt.</p><br>
      <div class="actions"><button type="button" class="btn ghost" data-action="backup">Gem kopi</button><label class="btn ghost">Indlæs kopi<input type="file" accept="application/json,.json" hidden id="restoreIn"></label></div></div>
    <p class="hint" style="text-align:center;margin-top:16px">Appversion 18</p>
  </form>`);
  $('#set').addEventListener('submit', async (e) => {
    e.preventDefault();
    readSettingsForm();
    const pin = e.target.pin.value.trim();
    if (pin) {
      if (!/^\d{4,6}$/.test(pin)) return toast('Pinkoden skal være 4-6 cifre');
      S.settings.pinHash = await sha(pin); session.set(true);
    }
    const uc = e.target.ucode.value.trim();
    if (uc) {
      if (!/^\d{4,6}$/.test(uc)) return toast('Din kode skal være 4-6 cifre');
      S.settings.userPins[currentUser()] = await sha(uc);
    }
    await saveSettings(); toast('Gemt'); viewSettings();
  });
  $('#restoreIn').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data || !Array.isArray(data.contracts) || !data.settings) throw new Error();
      await DB.clear('contracts');
      for (const c of data.contracts) await DB.put('contracts', c);
      await DB.put('kv', data.settings, 'settings'); await DB.put('kv', data.cars || [], 'cars');
      await load(); toast(`${S.contracts.length} kontrakter indlæst`); viewSettings();
    } catch { toast('Filen er ikke en gyldig sikkerhedskopi'); }
  });
}
function carEditors() {
  return S.cars.map((c, i) => `<div class="car-edit" data-car="${i}">
    ${fld('Bil', `car_name_${i}`, c.name, 'text', 'placeholder="Fx Renault Mégane"')}
    <div class="grid2">${fld('Nummerplade', `car_reg_${i}`, c.reg)}${numFld('Km-stand', `car_km_${i}`, c.km)}</div>
    ${fld('Bemærkninger', `car_notes_${i}`, c.notes, 'text', 'placeholder="Fx diesel, automatgear, 5 sæder"')}
    ${numFld('Dagspris', `car_dayPrice_${i}`, c.dayPrice)}
    <div class="grid2">${numFld('Km pr. dag', `car_kmPerDay_${i}`, c.kmPerDay)}${numFld('Pris ekstra km', `car_extraKm_${i}`, c.extraKm)}</div>
    <div class="grid2">${numFld('Depositum', `car_deposit_${i}`, c.deposit)}${numFld('Selvrisiko', `car_selfRisk_${i}`, c.selfRisk)}</div>
    <button type="button" class="link" data-action="car-del" data-i="${i}">Fjern bil</button></div>`).join('');
}
function readSettingsForm() {
  const f = $('#set'); if (!f) return;
  const g = (n) => (f.elements[n] ? f.elements[n].value.trim() : '');
  Object.assign(S.settings.company, { name: g('co_name') || 'Hugos Biler', cvr: g('co_cvr'), address: g('co_address'), zipCity: g('co_zipCity'), phone: g('co_phone'), email: g('co_email'), bank: g('co_bank') });
  const users = f.elements.users.value.split('\n').map((x) => x.trim()).filter(Boolean);
  if (users.length) S.settings.users = users;
  Object.assign(S.settings, { minAge: num(g('minAge')), depositDays: num(g('depositDays')), fuelFee: num(g('fuelFee')), adminFee: num(g('adminFee')), bilagEmail: g('bilagEmail') });
  const t = f.elements.terms.value.trim();
  S.settings.terms = t === window.defaultTerms(S.settings).trim() ? '' : t;
}

// ---------- Klik-handlinger ----------
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]'); if (!el) return;
  const a = el.dataset.action;
  if (a === 'install' && installPrompt) { installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; route(); }
  if (a === 'pick-user') { if (S.settings.userPins[el.dataset.user]) viewUserCode(el.dataset.user); else enterAs(el.dataset.user); }
  if (a === 'ucode-off') { delete S.settings.userPins[currentUser()]; await saveSettings(); toast('Din kode er fjernet'); viewSettings(); }
  if (a === 'switch-user') { setUser(''); route(); }
  if (a === 'lock') { session.set(false); route(); }
  if (a === 'pin-off') { S.settings.pinHash = ''; await saveSettings(); toast('Pinkoden er fjernet'); viewSettings(); }
  if (a === 'sig-clear') pads[el.dataset.pad].clear();
  if (a === 'photo-del') { const set = photoSets[el.dataset.key]; set.arr.splice(Number(el.dataset.i), 1); $(`#th-${el.dataset.key}`).innerHTML = thumbs(el.dataset.key); }
  if (a === 'k-del') {
    const c = S.contracts.find((x) => x.id === el.dataset.id);
    if (!c || !confirm(`Slet kontrakt ${c.no} med ${c.renter.name}?\n\nDen kan ikke gendannes. Husk at regnskabsbilag skal gemmes i 5 år.`)) return;
    await DB.del('contracts', c.id);
    await logAct(`Slettede kontrakt ${c.no} (${c.renter.name})`);
    S.contracts = S.contracts.filter((x) => x.id !== c.id);
    location.hash = '#/kontrakter';
    toast('Kontrakten er slettet');
  }
  if (a === 'do-print') { window.print(); }
  if (a === 'inv-mail' || a === 'inv-pdf') {
    const c = S.contracts.find((x) => x.id === el.dataset.id), k = Number($('#invk').value), d = document.querySelector('[name=invdate]').value || toLocal(new Date()).slice(0, 10);
    try {
      if (!window.jspdf) throw new Error('PDF-modulet blev ikke indlæst. Genstart appen.');
      const f = invoicePdf(c, k, d), co = c.company || S.settings.company;
      await logAct(`Lavede faktura ${invoiceNo(c, k)} til ${c.renter.name}`);
      if (a === 'inv-pdf') { if (canShareFile(f)) await shareFile(f, f.name, ''); else openFile(f); }
      else {
        const subject = `Faktura ${invoiceNo(c, k)} – ${co.name}`, body = `Hej ${c.renter.name}\n\nVedhæftet er faktura ${invoiceNo(c, k)} for måned ${k} af din leje af ${c.car.name}.\n\nVenlig hilsen\n${co.name}${co.phone ? `\nTlf. ${co.phone}` : ''}`;
        if (canShareFile(f)) { try { await navigator.share({ files: [f], title: subject, text: body }); } catch (e) { if (e.name !== 'AbortError') toast('Kunne ikke dele'); } }
        else { openFile(f); setTimeout(() => { location.href = `mailto:${encodeURIComponent(c.renter.email || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body + '\n\n(Vedhæft den hentede PDF.)')}`; }, 900); }
      }
    } catch (err) { toast(`Fejl: ${err.message || err}`); }
  }
  if (a === 'logo-del') { delete S.settings.logo; await saveSettings(); await loadLogo(); viewSettings(); }
  if (a === 'pdf-mail' || a === 'pdf-share' || a === 'pdf-open') {
    const c = S.contracts.find((x) => x.id === el.dataset.id);
    try {
      if (!window.jspdf) throw new Error('PDF-modulet blev ikke indlæst. Genstart appen.');
      if (a === 'pdf-mail') await mailContract(c);
      else if (a === 'pdf-open') { const f = pdfFile(c); if (canShareFile(f)) await shareFile(f, `Lejekontrakt ${c.no}`, ''); else openFile(f); }
      else await shareFile(pdfFile(c), `Lejekontrakt ${c.no}`, `Hej ${c.renter.name}\n\nHer er din lejekontrakt fra ${c.company.name}.`);
    } catch (err) { toast(`Fejl: ${err.message || err}`); }
  }
  if (a === 'bilag-send' && bilagFile) await shareFile(bilagFile, 'Bilag', S.settings.bilagEmail ? `Bilag til ${S.settings.bilagEmail}` : 'Bilag');
  if (a === 'share-car') { const car = S.cars.find((x) => x.id === el.dataset.id); await shareFile(carOfferPdf(car), car.name, offerText(car)); }
  if (a === 'share-prices') await shareFile(priceListPdf(), 'Prisliste', `Prisliste fra ${S.settings.company.name}`);
  if (a === 'car-remove') { const i = S.cars.findIndex((x) => x.id === el.dataset.id); if (i >= 0 && !carStatus(S.cars[i])) { const gone = S.cars.splice(i, 1)[0]; await saveCars(); await logAct(`Fjernede bil ${gone.name} (${gone.reg})`); location.hash = '#/'; toast('Bilen er fjernet'); } }
  if (a === 'car-add') { readSettingsForm(); S.cars.push({ id: uid(), name: '', reg: '', km: 0, notes: '', dayPrice: 0, kmPerDay: 200, extraKm: 2.5, deposit: 3000, selfRisk: 5000 }); $('#carsBox').innerHTML = carEditors() + '<button type="button" class="btn ghost block" data-action="car-add">+ Tilføj bil</button>'; }
  if (a === 'car-del') { readSettingsForm(); S.cars.splice(Number(el.dataset.i), 1); $('#carsBox').innerHTML = carEditors() + '<button type="button" class="btn ghost block" data-action="car-add">+ Tilføj bil</button>'; }
  if (a === 'terms-reset') { $('#set').elements.terms.value = window.defaultTerms(S.settings); }
  if (a === 'backup') {
    const data = JSON.stringify({ app: 'hugos-biler', savedAt: new Date().toISOString(), settings: S.settings, cars: S.cars, contracts: S.contracts });
    await shareFile(new File([data], `Hugos Biler sikkerhedskopi ${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' }), 'Sikkerhedskopi', '');
  }
});

// ---------- Navigation ----------
const ROUTES = [
  [/^#\/?$/, viewHome, 'home'], [/^#\/kontrakter$/, viewList, 'list'], [/^#\/vaelg-bil$/, viewPickCar, 'list'], [/^#\/bil\/(.+)$/, viewCar, 'home'], [/^#\/bil-ret\/(.+)$/, viewCarEdit, 'home'], [/^#\/udlej\/(.+)$/, viewRent, 'home'],
  [/^#\/sign\/(.+)$/, viewSign, 'list'], [/^#\/k\/(.+)$/, viewContract, 'list'], [/^#\/retur\/(.+)$/, viewReturn, 'list'], [/^#\/ret-k\/(.+)$/, viewEditContract, 'list'], [/^#\/print\/(.+)$/, viewPrint, 'list'], [/^#\/faktura\/(.+)$/, viewInvoice, 'list'],
  [/^#\/bilag$/, viewBilag, 'bilag'], [/^#\/indstillinger$/, viewSettings, 'settings']
];
function route() {
  if (locked()) return viewLock();
  if (!currentUser()) return viewWho();
  document.body.classList.remove('locked');
  const h = location.hash || '#/';
  for (const [re, fn, tab] of ROUTES) {
    const m = h.match(re);
    if (m) {
      $$('.tabs a').forEach((t) => t.classList.toggle('on', t.dataset.tab === tab));
      fn(m[1] && decodeURIComponent(m[1]));
      window.scrollTo(0, 0);
      return;
    }
  }
  location.hash = '#/';
}

(async () => {
  await load();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  window.addEventListener('hashchange', route);
  route();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch(() => {});
})();
