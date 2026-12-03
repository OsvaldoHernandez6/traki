import { sampleSocial, sampleBrief } from './sample-data.js';

/* ============================================================
   Utilidades
   ============================================================ */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = localStorage.getItem('sb:' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('sb:' + k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } }
};

let CONFIG = { product: { name: 'Social Brief' }, client: { name: 'Cliente', logo: '' }, locale: 'es-CL', timezone: 'America/Santiago' };

const nf = (d) => new Intl.NumberFormat(CONFIG.locale || 'es-CL', { minimumFractionDigits: d, maximumFractionDigits: d });
const F = {
  int: (n) => (n == null || isNaN(n) ? '—' : nf(0).format(Math.round(n))),
  dec: (n, d = 1) => (n == null || isNaN(n) ? '—' : nf(d).format(n)),
  short: (n) => (n == null || isNaN(n) ? '—' : n >= 1e6 ? nf(1).format(n / 1e6) + 'M' : n >= 1e5 ? nf(0).format(n / 1e3) + 'K' : n >= 1e4 ? nf(1).format(n / 1e3) + 'K' : nf(0).format(n)),
  pct: (n, d = 1) => (n == null || isNaN(n) ? '—' : nf(d).format(n) + '%')
};
const sum = (xs) => xs.reduce((a, b) => a + (Number(b) || 0), 0);
const avg = (xs) => { const v = xs.filter((x) => x != null && !isNaN(x)); return v.length ? sum(v) / v.length : null; };
const quant = (xs, q) => { const v = xs.filter((x) => x != null && !isNaN(x)).sort((a, b) => a - b); if (!v.length) return null; const i = (v.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return v[lo] + (v[hi] - v[lo]) * (i - lo); };
const median = (xs) => quant(xs, 0.5);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const cap = (s) => String(s || '').replace(/^./, (c) => c.toUpperCase());
const er = (p) => (p.reach ? (p.interactions / p.reach) * 100 : null);

function delta(cur, prev, good = 1) {
  if (cur == null || prev == null || !prev || isNaN(cur)) return { txt: '—', cls: 'neu', arrow: '' };
  const d = (cur - prev) / Math.abs(prev);
  const flat = Math.abs(d) < 0.0005;
  const cls = flat || good === 0 ? 'neu' : (d >= 0) === (good > 0) ? 'pos' : 'neg';
  return { txt: (d >= 0 ? '+' : '−') + F.dec(Math.abs(d * 100), 1) + '%', cls, arrow: flat ? '' : d >= 0 ? '↑' : '↓' };
}
const deltaPts = (cur, prev) => {
  if (cur == null || prev == null) return { txt: '—', cls: 'neu', arrow: '' };
  const d = cur - prev;
  return { txt: (d >= 0 ? '+' : '−') + F.dec(Math.abs(d), 2) + ' pts', cls: Math.abs(d) < 0.005 ? 'neu' : d > 0 ? 'pos' : 'neg', arrow: d >= 0 ? '↑' : '↓' };
};

/* ============================================================
   Fechas
   ============================================================ */
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESL = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DOW = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const DOWL = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dayLabel = (s) => { const d = parse(s); return d.getDate() + ' ' + MES[d.getMonth()]; };
const dayLong = (s) => { const d = parse(s); return DOWL[(d.getDay() + 6) % 7] + ' ' + d.getDate() + ' de ' + MESL[d.getMonth()]; };
const dowIdx = (s) => (parse(s).getDay() + 6) % 7;
const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const shiftMonth = (k, n) => { const [y, m] = k.split('-').map(Number); return monthKey(new Date(y, m - 1 + n, 1)); };
const monthLong = (k) => { const [y, m] = k.split('-').map(Number); return MESL[m - 1] + ' ' + y; };
const monthOnly = (k) => MESL[Number(k.slice(5, 7)) - 1];
const localHour = (ts) => { try { return Number(new Intl.DateTimeFormat('en-GB', { timeZone: CONFIG.timezone || 'America/Santiago', hour: '2-digit', hour12: false }).format(new Date(ts))) % 24; } catch { return new Date(ts).getHours(); } };
const slotOf = (h) => (h < 12 ? 0 : h < 18 ? 1 : 2);
const SLOTS = ['Mañana', 'Tarde', 'Noche'];

function rangeOf(month, now = new Date()) {
  const [y, m] = month.split('-').map(Number);
  const since = new Date(y, m - 1, 1), end = new Date(y, m, 0);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const partial = end > today;
  const until = partial ? today : end;
  const pEnd = new Date(y, m - 1, 0);
  const pUntil = partial ? new Date(y, m - 2, Math.min(until.getDate(), pEnd.getDate())) : pEnd;
  return { month, since: iso(since), until: iso(until), csince: iso(new Date(y, m - 2, 1)), cuntil: iso(pUntil), partial, prevMonth: shiftMonth(month, -1), nextMonth: shiftMonth(month, 1), days: until.getDate() };
}
const monthOptions = (now = new Date()) => Array.from({ length: 7 }, (_, i) => shiftMonth(monthKey(now), -i)).map((k, i) => ({ k, label: cap(monthLong(k)) + (i === 0 ? ' · en curso' : '') }));

/* ============================================================
   Estado
   ============================================================ */
const VIEWS = [['resumen', 'Resumen'], ['contenido', 'Contenido'], ['audiencia', 'Audiencia'], ['plan', 'Plan']];
const hashView = () => { const h = typeof location !== 'undefined' ? location.hash.slice(1) : ''; return VIEWS.some(([v]) => v === h) ? h : 'resumen'; };
const state = {
  theme: LS.get('theme', (typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light'),
  month: shiftMonth(monthKey(new Date()), -1),
  view: hashView(),
  social: null, note: null, loading: false, brief: {},
  lens: 'reach', post: null, ideaMode: 'cards', ideaSel: 0, act: 0, copied: '',
  animate: true
};

/* ============================================================
   Íconos y piezas
   ============================================================ */
const svg = (d, size = 16, sw = 1.75, fill = 'none') => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="${fill === 'none' ? 'currentColor' : 'none'}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  resumen: svg('<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>', 18),
  contenido: svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>', 18),
  audiencia: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6"/>', 18),
  plan: svg('<rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4M8 14h3M8 17h6"/>', 18),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  moon: svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
  play: svg('<path d="M8 5.5v13l11-6.5z"/>', 14, 0, 'currentColor'),
  car: svg('<rect x="7" y="4" width="11" height="15" rx="2"/><path d="M4 7v10"/>', 14, 2),
  img: svg('<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>', 14, 2),
  sto: svg('<circle cx="12" cy="12" r="9" stroke-dasharray="3 2.5"/>', 14, 2),
  copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/>', 15),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 15, 2.2),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 18, 2),
  ext: svg('<path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>', 13, 2),
  left: svg('<path d="M15 6l-6 6 6 6"/>', 16, 2), right: svg('<path d="M9 6l6 6-6 6"/>', 16, 2),
  spark: svg('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>', 15, 1.75),
  heart: svg('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>', 14),
  bubble: svg('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>', 14),
  send: svg('<path d="M22 3L11 13M22 3l-7 18-4-8-8-4z"/>', 14),
  save: svg('<path d="M6 3h12v18l-6-4-6 4z"/>', 14)
};
const KIND = {
  reels: { one: 'Reel', many: 'Reels', color: 'var(--c-reels)', icon: IC.play },
  car: { one: 'Carrusel', many: 'Carruseles', color: 'var(--c-car)', icon: IC.car },
  img: { one: 'Imagen', many: 'Imágenes', color: 'var(--c-img)', icon: IC.img },
  sto: { one: 'Story', many: 'Stories', color: 'var(--c-sto)', icon: IC.sto }
};
const kindOf = (k) => KIND[k] || KIND.img;
const kindFromLabel = (f) => { const s = String(f || '').toLowerCase(); return s.startsWith('reel') ? 'reels' : s.startsWith('carr') ? 'car' : s.startsWith('stor') ? 'sto' : 'img'; };
const em = (t) => `<em>${t}</em>`;
const deltaChip = (dl) => `<span class="delta ${dl.cls}">${dl.arrow} ${esc(dl.txt)}</span>`;
const shortCaption = (p, n = 70) => { const c = (p.caption || '').replace(/\s+/g, ' ').trim(); return c ? (c.length > n ? c.slice(0, n - 1) + '…' : c) : kindOf(p.kind).one + ' del ' + dayLabel(p.date); };
const COUNTRY = (() => { try { const dn = new Intl.DisplayNames(['es'], { type: 'region' }); return (c) => { try { return dn.of(c) || c; } catch { return c; } }; } catch { return (c) => c; } })();
const sectionHead = (title, sub = '', right = '') => `<div class="shead"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${right}</div>`;
const note = (text, tone = '') => (text ? `<div class="note ${tone}">${IC.spark}<div>${text}</div></div>` : '');

function curvePath(P) {
  if (P.length < 2) return '';
  const f = (n) => n.toFixed(1);
  if (P.length === 2) return `M${f(P[0][0])},${f(P[0][1])}L${f(P[1][0])},${f(P[1][1])}`;
  const n = P.length, dx = [], m = [], t = new Array(n);
  for (let i = 0; i < n - 1; i++) { dx[i] = P[i + 1][0] - P[i][0]; m[i] = dx[i] ? (P[i + 1][1] - P[i][1]) / dx[i] : 0; }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
  let d = `M${f(P[0][0])},${f(P[0][1])}`;
  for (let i = 0; i < n - 1; i++) { const h3 = dx[i] / 3; d += `C${f(P[i][0] + h3)},${f(P[i][1] + t[i] * h3)} ${f(P[i + 1][0] - h3)},${f(P[i + 1][1] - t[i + 1] * h3)} ${f(P[i + 1][0])},${f(P[i + 1][1])}`; }
  return d;
}
function sparkSvg(vals, { w = 120, h = 34, stroke = 'var(--faint)', fill = 'transparent', sw = 2, style = '' } = {}) {
  let v = vals.map((x) => (x == null || isNaN(x) ? null : Number(x)));
  if (v.length >= 9) v = v.map((x, i) => { if (x == null) return null; const w2 = v.slice(Math.max(0, i - 1), i + 2).filter((y) => y != null); return avg(w2); });
  const ok = v.filter((x) => x != null);
  if (ok.length < 2) return '';
  let lo = Math.min(...ok), hi = Math.max(...ok);
  if (hi - lo < (Math.abs(avg(ok)) || 1) * 0.02) { lo -= 1; hi += 1; }
  const P = []; v.forEach((x, i) => { if (x != null) P.push([(i * w) / (v.length - 1), h - 3 - ((x - lo) / (hi - lo)) * (h - 6)]); });
  const line = curvePath(P);
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true" style="${style}"><path d="${line}L${w},${h}L0,${h}Z" fill="${fill}"/><path d="${line}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}

// Portada de un post: la imagen real si existe; si no, una portada diseñada con el texto del post.
function cover(item, { text = '', kind = 'img', thumb = null, cls = '', handle = '' } = {}) {
  const k = kindOf(kind);
  const body = thumb
    ? `<img src="${esc(thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
    : `<div class="gen" style="--k:${k.color}"><span class="gen-t">${esc(text)}</span>${handle ? `<span class="gen-h">@${esc(handle)}</span>` : ''}</div>`;
  return `<div class="cover ${cls}">${body}<span class="kchip" title="${esc(k.one)}">${k.icon}</span></div>`;
}

/* ============================================================
   Modelo del mes
   ============================================================ */
const LENSES = [['reach', 'Alcance', (v) => F.short(v)], ['er', 'Interacción', (v) => F.pct(v, 1)], ['saved', 'Guardados', (v) => F.int(v)], ['shares', 'Compartidos', (v) => F.int(v)], ['comments', 'Comentarios', (v) => F.int(v)]];
const lensOf = (k) => LENSES.find((l) => l[0] === k) || LENSES[0];
const QUAD = {
  star: { label: 'Llega y engancha', act: 'Repetir', color: 'var(--pos)', tip: 'Alcance e interacción sobre la mediana.' },
  wide: { label: 'Llega pero no engancha', act: 'Mejorar el cierre', color: 'var(--c-car)', tip: 'Buen alcance, poca interacción: revisar el CTA o el final.' },
  niche: { label: 'Engancha a pocos', act: 'Impulsar', color: 'var(--c-reels)', tip: 'Mucha interacción con poco alcance: candidato a pauta.' },
  low: { label: 'No funcionó', act: 'Revisar', color: 'var(--faint)', tip: 'Bajo en alcance e interacción.' }
};

function model() {
  const d = state.social;
  const r = rangeOf(state.month);
  const B = !r.partial ? (d?.source === 'sample' ? sampleBrief(r) : state.brief[r.month]?.brief) : null;
  const sc = { ...(CONFIG.social?.default || {}), ...(B?.social || {}), ...(CONFIG.social?.[r.month] || {}) };
  const tags = Object.fromEntries((B?.postTags || []).map((t) => [t.id, t]));
  const posts = (d?.posts?.cur || []).map((p) => ({ ...p, er: er(p), pillar: tags[p.id]?.pilar || null, hook: tags[p.id]?.gancho || null, aiNote: tags[p.id]?.nota || '', hour: p.hour ?? localHour(p.timestamp) })).sort((a, b) => b.date.localeCompare(a.date) || String(b.timestamp).localeCompare(String(a.timestamp)));
  const prevPosts = (d?.posts?.prev || []).map((p) => ({ ...p, er: er(p) }));
  const withReach = posts.filter((p) => p.reach);
  const medReach = median(withReach.map((p) => p.reach));
  const medEr = median(withReach.map((p) => p.er));
  const med = Object.fromEntries(LENSES.map(([k]) => [k, median(posts.map((p) => p[k]))]));
  for (const p of posts) p.quad = p.reach == null || p.er == null || medReach == null ? null : (p.reach >= medReach ? (p.er >= medEr ? 'star' : 'wide') : (p.er >= medEr ? 'niche' : 'low'));
  return { d, r, B, sc, posts, prevPosts, withReach, medReach, medEr, med, T: d?.totals?.cur || {}, P: d?.totals?.prev || {}, handle: d?.account?.username || '' };
}
function tierOf(m, p, key) {
  const vals = m.posts.map((x) => x[key]).filter((x) => x != null);
  if (vals.length < 4 || p[key] == null) return null;
  if (p[key] >= quant(vals, 0.75)) return 'top';
  if (p[key] <= quant(vals, 0.25)) return 'low';
  return null;
}

/* ============================================================
   Marco de la app
   ============================================================ */
function viewSidebar(m) {
  const name = CONFIG.client?.name || 'Cliente';
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('') || '·';
  const live = m.d?.source === 'instagram';
  const ideas = m.B?.ideas?.length || 0;
  const prod = CONFIG.product || {};
  return `<aside class="side">
    <div class="prod">${prod.logo ? `<img src="${esc(prod.logo)}" alt="">` : '<span class="prod-mark" aria-hidden="true"></span>'}<span>${esc(prod.name || 'Social Brief')}</span></div>
    <div class="client">
      <div class="avatar">${CONFIG.client?.logo ? `<img src="${esc(CONFIG.client.logo)}" alt="">` : esc(initials)}</div>
      <div style="min-width:0"><div class="client-n">${esc(name)}</div><div class="client-h"><span class="dot ${live ? 'live' : ''}"></span>${live ? '@' + esc(m.handle) : m.d ? 'Datos de ejemplo' : 'Conectando…'}</div></div>
    </div>
    <label class="msel"><span>Mes</span><select data-change="month" aria-label="Mes del reporte">${monthOptions().map((o) => `<option value="${o.k}" ${o.k === state.month ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>
    <nav class="nav" aria-label="Secciones">${VIEWS.map(([v, l]) => `<a href="#${v}" class="navi" aria-current="${state.view === v ? 'page' : 'false'}">${IC[v]}<span>${v === 'plan' ? 'Plan de ' + esc(monthOnly(m.r.nextMonth)) : l}</span>${v === 'plan' && ideas ? `<b>${ideas}</b>` : ''}</a>`).join('')}</nav>
    <div class="side-foot">
      ${m.B ? `<button type="button" class="btn ghost full" data-act="copyBrief">${state.copied === 'brief' ? IC.check + 'Brief copiado' : IC.copy + 'Copiar brief'}</button>` : ''}
      <button type="button" class="btn ghost full" data-act="theme">${state.theme === 'dark' ? IC.sun + 'Tema claro' : IC.moon + 'Tema oscuro'}</button>
    </div>
  </aside>`;
}
function viewMobileTop(m) {
  return `<div class="mtop"><div class="prod"><span class="prod-mark" aria-hidden="true"></span><span>${esc(CONFIG.product?.name || 'Social Brief')}</span></div><select data-change="month" aria-label="Mes del reporte" class="mtop-sel">${monthOptions().map((o) => `<option value="${o.k}" ${o.k === state.month ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>
    <nav class="mtabs" aria-label="Secciones">${VIEWS.map(([v, l]) => `<a href="#${v}" aria-current="${state.view === v ? 'page' : 'false'}">${l}</a>`).join('')}</nav></div>`;
}

/* ============================================================
   Resumen
   ============================================================ */
function dailyChart(m) {
  const { d, r, posts } = m;
  const series = d?.reachDaily || [];
  if (series.length < 2) return '<div class="empty">Instagram aún no entrega el alcance diario de este mes.</div>';
  const W = 900, H = 240, L = 40, R = 10, Tp = 14, Bt = 26;
  const days = []; for (let x = parse(r.since); iso(x) <= r.until; x.setDate(x.getDate() + 1)) days.push(iso(x));
  const idx = Object.fromEntries(days.map((k, i) => [k, i]));
  const vals = series.filter((s) => idx[s.date] != null);
  if (vals.length < 2) return '<div class="empty">Sin datos diarios en este mes.</div>';
  const max = Math.max(1, ...vals.map((s) => s.value)) * 1.2;
  const X = (i) => L + (i * (W - L - R)) / Math.max(1, days.length - 1);
  const Y = (v) => Tp + (H - Tp - Bt) * (1 - v / max);
  const pts = vals.map((s) => [X(idx[s.date]), Y(s.value)]);
  const line = curvePath(pts);
  const valAt = Object.fromEntries(vals.map((s) => [s.date, s.value]));
  const pmax = Math.max(1, ...posts.map((p) => p.reach || 0));
  const marks = posts.filter((p) => idx[p.date] != null).map((p) => {
    const k = kindOf(p.kind), rr = 5 + 8 * Math.sqrt((p.reach || 0) / pmax), x = X(idx[p.date]), y = Y(valAt[p.date] ?? 0);
    return `<g class="mk" data-act="post" data-v="${esc(p.id)}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(rr + 4).toFixed(1)}" fill="transparent"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rr.toFixed(1)}" fill="${k.color}" stroke="var(--surface)" stroke-width="2.5"><title>${esc(dayLabel(p.date))} · ${esc(k.one)} · ${esc(shortCaption(p, 60))} · ${F.int(p.reach)} de alcance</title></circle></g>`;
  }).join('');
  const step = days.length > 20 ? 7 : 2;
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Alcance diario con las publicaciones del mes">
    <defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".22"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
    ${[0.5, 1].map((f) => { const t = (max / 1.2) * f; return `<line x1="${L}" x2="${W - R}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" stroke="var(--grid)"/><text x="${L - 8}" y="${(Y(t) + 4).toFixed(1)}" text-anchor="end" class="ax">${F.short(t)}</text>`; }).join('')}
    <line x1="${L}" x2="${W - R}" y1="${H - Bt}" y2="${H - Bt}" stroke="var(--border)"/>
    <path d="${line}L${pts[pts.length - 1][0].toFixed(1)},${H - Bt}L${pts[0][0].toFixed(1)},${H - Bt}Z" fill="url(#ga)"/>
    <path d="${line}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round"/>
    ${marks}
    ${days.map((k, i) => (i % step === 0 ? `<text x="${X(i).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="ax">${parse(k).getDate()} ${MES[parse(k).getMonth()]}</text>` : '')).join('')}
  </svg>`;
}

const FIND = { funciono: ['Funcionó', 'var(--pos)'], no_funciono: ['No funcionó', 'var(--neg)'], oportunidad: ['Oportunidad', 'var(--c-reels)'] };

// Hallazgos calculados cuando todavía no hay lectura de IA.
function autoFindings(m) {
  const out = [];
  const { withReach, medReach, posts } = m;
  if (!withReach.length) return out;
  const top = withReach.slice().sort((a, b) => b.reach - a.reach)[0];
  if (top && medReach) out.push({ tipo: 'funciono', titulo: `El ${kindOf(top.kind).one.toLowerCase()} del ${dayLabel(top.date)} lideró`, cifra: F.dec(top.reach / medReach, 1) + '×', dato: `${F.int(top.reach)} de alcance: ${F.dec(top.reach / medReach, 1)} veces la mediana del mes.`, implicancia: 'Es la referencia de tema y formato para el próximo mes.', posts: [top.id] });
  const g = {};
  for (const p of withReach) (g[p.kind] = g[p.kind] || []).push(p);
  const fr = Object.entries(g).map(([k, l]) => [k, avg(l.map((p) => p.reach)), l]).sort((a, b) => b[1] - a[1]);
  if (fr.length > 1) {
    const [bk, bv, bl] = fr[0], [wk, wv] = fr[fr.length - 1];
    out.push({ tipo: 'oportunidad', titulo: `${kindOf(bk).many} rinden más que ${kindOf(wk).many.toLowerCase()}`, cifra: F.dec(bv / wv, 1) + '×', dato: `${kindOf(bk).many} promediaron ${F.int(bv)} de alcance; ${kindOf(wk).many.toLowerCase()}, ${F.int(wv)}.`, implicancia: bl.length < 3 ? 'Son pocos posts: confirmarlo el próximo mes.' : 'Darle más espacio en el mix.', posts: bl.sort((a, b) => b.reach - a.reach).slice(0, 3).map((p) => p.id) });
  }
  const low = posts.filter((p) => p.quad === 'low').sort((a, b) => a.reach - b.reach);
  if (low.length) out.push({ tipo: 'no_funciono', titulo: `${low.length} ${low.length === 1 ? 'post quedó' : 'posts quedaron'} bajo la mediana en todo`, cifra: String(low.length), dato: `Bajo la mediana en alcance e interacción; el más bajo llegó a ${F.int(low[0].reach)} cuentas.`, implicancia: 'Revisar tema y gancho antes de repetirlos.', posts: low.slice(0, 3).map((p) => p.id) });
  return out;
}

const thumbBtn = (m, p) => `<button type="button" class="tb" data-act="post" data-v="${esc(p.id)}" title="${esc(shortCaption(p, 80))}">${cover(p, { text: '', kind: p.kind, thumb: p.thumb, cls: 'mini' })}</button>`;

function postRow(m, p, tone) {
  const vs = m.medReach && p.reach ? p.reach / m.medReach : null;
  return `<button type="button" class="prow" data-act="post" data-v="${esc(p.id)}">
    ${cover(p, { text: shortCaption(p, 70), kind: p.kind, thumb: p.thumb, handle: m.handle, cls: 'prow-c' })}
    <div class="prow-b">
      <div class="muted sm">${esc(cap(dayLong(p.date)))} · ${esc(kindOf(p.kind).one)}${p.pillar ? ' · ' + esc(p.pillar) : ''}</div>
      <div class="prow-cap">${esc(shortCaption(p, 90))}</div>
      <div class="prow-n"><b class="${tone}">${F.short(p.reach)}</b><span>alcance${vs ? ` · ${F.dec(vs, 1)}× la mediana` : ''}</span></div>
      <div class="pcard-s"><span class="er">${F.pct(p.er, 1)} int.</span><span>${IC.save}${F.int(p.saved)}</span><span>${IC.send}${F.int(p.shares)}</span><span>${IC.bubble}${F.int(p.comments)}</span></div>
      ${p.aiNote ? `<div class="prow-note">${esc(p.aiNote)}</div>` : ''}
    </div>
  </button>`;
}

function viewResumen(m) {
  const { r, T, P, d, sc, B, posts, prevPosts } = m;
  const byId = Object.fromEntries(posts.map((p) => [p.id, p]));
  const rate = (t) => (t.reach ? ((t.total_interactions || 0) / t.reach) * 100 : null);
  const dReach = delta(T.reach, P.reach);
  const fol = d?.followers || {};
  let headline = B?.headline || sc.summary || '';
  if (!headline && dReach.txt !== '—') headline = `${dReach.cls === 'pos' ? 'Crecimos' : 'Bajamos'} ${dReach.txt.replace(/[+−]/, '')} en alcance frente a ${monthOnly(r.prevMonth)}.`;
  const sub = B?.headline && sc.summary && sc.summary !== B.headline ? sc.summary : '';
  const chip = (l, v, dl) => `<div class="vchip"><span>${l}</span><b>${v}</b>${dl ? deltaChip(dl) : ''}</div>`;
  const verdict = `<section class="verdict">
    <div class="v-top"><span class="pill-m">${esc(cap(monthLong(r.month)))}${r.partial ? ' · en curso' : ''}</span><span class="muted sm">vs ${esc(monthOnly(r.prevMonth))}${r.partial ? ', mismos días' : ''}</span></div>
    <span class="v-lbl">Conclusión del mes</span>
    <h1>${esc(headline || 'Sin datos suficientes para concluir este mes.')}</h1>
    ${sub ? `<p class="v-sub">${esc(sub)}</p>` : ''}
    <div class="vchips">
      ${chip('Alcance', F.short(T.reach), dReach)}
      ${chip('Interacción', F.pct(rate(T), 2), deltaPts(rate(T), rate(P)))}
      ${chip('Seguidores', fol.delta == null ? F.short(fol.current ?? d?.account?.followers) : (fol.delta >= 0 ? '+' : '−') + F.int(Math.abs(fol.delta)), null)}
      ${chip('Publicaciones', F.int(posts.length), delta(posts.length, prevPosts.length, 0))}
    </div>
  </section>`;

  const fs = (B?.findings?.length ? B.findings : autoFindings(m)).slice(0, 4);
  const finds = fs.length ? `<section class="block">${sectionHead(`Los ${em('hallazgos')}`, B?.findings?.length ? 'Lo que explica el mes, con la cifra que lo prueba y los posts detrás.' : 'Calculados con los datos del mes. La lectura de IA llega con el plan.')}
    <div class="finds" style="grid-template-columns:repeat(${Math.min(3, fs.length)},minmax(0,1fr))">${fs.map((f) => { const [lbl, col] = FIND[f.tipo] || FIND.oportunidad; const ps = (f.posts || []).map((id) => byId[id]).filter(Boolean); return `<article class="find" style="--fc:${col}">
      <div class="f-top"><span class="f-tag">${lbl}</span>${f.cifra ? `<b class="f-num">${esc(f.cifra)}</b>` : ''}</div>
      <h3>${esc(f.titulo)}</h3>
      <p class="f-dato">${esc(f.dato)}</p>
      ${f.implicancia ? `<p class="f-imp"><span>Qué significa</span>${esc(f.implicancia)}</p>` : ''}
      ${ps.length ? `<div class="f-posts">${ps.map((p) => thumbBtn(m, p)).join('')}</div>` : ''}
    </article>`; }).join('')}</div></section>` : '';

  const used = new Set();
  const pick = (list) => list.filter((p) => !used.has(p.id) && used.add(p.id));
  let good = pick(posts.filter((p) => p.quad === 'star').sort((a, b) => b.reach - a.reach)).slice(0, 3);
  if (good.length < 2) good = good.concat(pick(m.withReach.slice().sort((a, b) => b.reach - a.reach)).slice(0, 3 - good.length));
  const bad = pick(posts.filter((p) => p.quad === 'low').sort((a, b) => (a.reach || 0) - (b.reach || 0))).slice(0, 3);
  const duo = posts.length ? `<section class="block"><div class="duo">
    <div class="duo-col">${sectionHead(`Lo que ${em('funcionó')}`, 'Sobre la mediana en alcance e interacción.')}${good.map((p) => postRow(m, p, 'up')).join('') || '<div class="empty">Ningún post superó la mediana en ambas.</div>'}</div>
    <div class="duo-col">${sectionHead(`Lo que ${em('no')} funcionó`, 'Bajo la mediana en alcance e interacción.')}${bad.map((p) => postRow(m, p, 'down')).join('') || '<div class="empty">Ningún post quedó bajo la mediana en ambas.</div>'}</div>
  </div></section>` : '<div class="empty">No hubo publicaciones en el feed este mes.</div>';

  const chrono = posts.slice().sort((a, b) => a.date.localeCompare(b.date));
  const strip = posts.length ? `<section class="block">${sectionHead(`Todas las ${em('publicaciones')}`, `${F.int(posts.length)} en el feed. Toca una para ver la foto o el video y su ficha.`, `<a href="#contenido" class="btn ghost sm">Ver grilla y análisis ${IC.right}</a>`)}
    <div class="strip">${chrono.map((p) => { const t = tierOf(m, p, 'reach'); return `<button type="button" class="tile st ${t || ''}" data-act="post" data-v="${esc(p.id)}" aria-label="${esc(shortCaption(p, 60))}">${cover(p, { text: shortCaption(p, 60), kind: p.kind, thumb: p.thumb, handle: m.handle, cls: 'tile-c' })}${t ? `<span class="tier ${t}">${t === 'top' ? 'Top' : 'Bajo'}</span>` : ''}<span class="tile-v"><b>${F.short(p.reach)}</b><small>${esc(dayLabel(p.date))}</small></span></button>`; }).join('')}</div></section>` : '';

  const kp = [
    ['Alcance', F.int(T.reach), delta(T.reach, P.reach), F.int(P.reach)],
    ['Visualizaciones', F.int(T.views), delta(T.views, P.views), F.int(P.views)],
    ['Cuentas que interactuaron', F.int(T.accounts_engaged), delta(T.accounts_engaged, P.accounts_engaged), F.int(P.accounts_engaged)],
    ['Interacciones', F.int(T.total_interactions), delta(T.total_interactions, P.total_interactions), F.int(P.total_interactions)],
    ['Guardados', F.int(T.saves), delta(T.saves, P.saves), F.int(P.saves)],
    ['Compartidos', F.int(T.shares), delta(T.shares, P.shares), F.int(P.shares)],
    ['Comentarios', F.int(T.comments), delta(T.comments, P.comments), F.int(P.comments)],
    ['Clics en el perfil', F.int(T.profile_links_taps), delta(T.profile_links_taps, P.profile_links_taps), F.int(P.profile_links_taps)]
  ];
  const kpis = `<section class="block">${sectionHead(`La ${em('cuenta')} en números`, `Feed, reels y stories. Entre paréntesis, ${esc(monthOnly(r.prevMonth))}.`)}<div class="kgrid">${kp.map(([l, v, dl, pv]) => `<div class="kcell"><span class="kl">${l}</span><span class="kv">${v}</span><span class="kd">${deltaChip(dl)}<span class="muted sm">(${pv})</span></span></div>`).join('')}</div></section>`;
  const chart = `<section class="block card">${sectionHead(`El mes ${em('día a día')}`, 'Cada punto es una publicación: color por formato, tamaño por alcance.', `<div class="legend">${['reels', 'car', 'img'].map((k) => `<span><i style="background:${kindOf(k).color}"></i>${kindOf(k).many}</span>`).join('')}</div>`)}${dailyChart(m)}</section>`;
  return verdict + finds + duo + strip + kpis + chart;
}

// Foto, video o carrusel del post, como se publicó.
function mediaViewer(m, p) {
  const slides = Array.isArray(p.slides) ? p.slides.filter((s) => s.url) : [];
  if (slides.length > 1) {
    return `<div class="media"><div class="slides" tabindex="0" aria-label="Carrusel de ${slides.length} piezas">${slides.map((s, i) => `<div class="slide">${s.type === 'video' ? `<video src="${esc(s.url)}" ${s.thumb ? `poster="${esc(s.thumb)}"` : ''} controls playsinline preload="metadata"></video>` : `<img src="${esc(s.url)}" alt="Pieza ${i + 1} del carrusel" loading="lazy" referrerpolicy="no-referrer">`}<span class="slide-n">${i + 1}/${slides.length}</span></div>`).join('')}</div><div class="muted sm" style="text-align:center">Desliza para ver las ${slides.length} piezas</div></div>`;
  }
  if (p.video) return `<div class="media"><video class="mv" src="${esc(p.video)}" ${p.thumb ? `poster="${esc(p.thumb)}"` : ''} controls playsinline preload="metadata"></video></div>`;
  if (p.thumb) return `<div class="media"><img class="mv" src="${esc(p.thumb)}" alt="" referrerpolicy="no-referrer"></div>`;
  return cover(p, { text: shortCaption(p, 120), kind: p.kind, handle: m.handle, cls: 'dr-cover' });
}

/* ============================================================
   Contenido
   ============================================================ */
function quadrantChart(m) {
  const { withReach, medEr } = m;
  const pts = withReach.filter((p) => p.er != null);
  if (pts.length < 3) return '<div class="empty">Se necesitan al menos 3 publicaciones para armar el mapa.</div>';
  const W = 620, H = 380, L = 36, R = 14, Tp = 14, Bt = 34;
  const lx = (v) => Math.log2(clamp(v, 0.2, 5));
  const xs = pts.map((p) => lx(p.reach / m.medReach));
  const x0 = Math.min(-1, ...xs) - 0.25, x1 = Math.max(1, ...xs) + 0.25;
  const ymax = Math.max(...pts.map((p) => p.er)) * 1.15 || 1;
  const X = (v) => L + ((lx(v) - x0) / (x1 - x0)) * (W - L - R);
  const Y = (v) => Tp + (H - Tp - Bt) * (1 - v / ymax);
  const cx = X(1), cy = Y(medEr);
  const zone = (x, y, w, h, q) => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(0, w).toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" fill="${QUAD[q].color}" opacity=".08" rx="10"/>`;
  const zl = (x, y, q, a) => `<text x="${x}" y="${y}" text-anchor="${a}" class="ql" fill="${QUAD[q].color}">${esc(QUAD[q].label)}</text>`;
  const pmax = Math.max(...pts.map((p) => p.reach));
  const dots = pts.slice().sort((a, b) => b.reach - a.reach).map((p) => {
    const k = kindOf(p.kind), rr = 7 + 10 * Math.sqrt(p.reach / pmax);
    return `<g class="mk" data-act="post" data-v="${esc(p.id)}"><circle cx="${X(p.reach / m.medReach).toFixed(1)}" cy="${Y(p.er).toFixed(1)}" r="${rr.toFixed(1)}" fill="${k.color}" fill-opacity=".9" stroke="var(--surface)" stroke-width="2.5"><title>${esc(dayLabel(p.date))} · ${esc(k.one)} — ${esc(shortCaption(p, 60))} · ${F.int(p.reach)} alcance · ${F.pct(p.er, 2)} interacción</title></circle></g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Mapa de publicaciones: alcance frente a interacción">
    ${zone(cx + 2, Tp, W - R - cx - 2, cy - Tp - 2, 'star')}${zone(cx + 2, cy + 2, W - R - cx - 2, H - Bt - cy - 2, 'wide')}${zone(L, Tp, cx - L - 2, cy - Tp - 2, 'niche')}${zone(L, cy + 2, cx - L - 2, H - Bt - cy - 2, 'low')}
    ${zl(W - R - 10, Tp + 18, 'star', 'end')}${zl(W - R - 10, H - Bt - 10, 'wide', 'end')}${zl(L + 10, Tp + 18, 'niche', 'start')}${zl(L + 10, H - Bt - 10, 'low', 'start')}
    <text x="${(W + L) / 2}" y="${H - 8}" text-anchor="middle" class="ax">Alcance frente a la mediana →</text>
    <text x="12" y="${(H - Bt) / 2}" text-anchor="middle" class="ax" transform="rotate(-90 12 ${(H - Bt) / 2})">Interacción →</text>
    ${dots}
  </svg>`;
}

const ACTIONS_IG = [['Alcance', 'reach'], ['Interacción', 'er'], ['Guardados', 'saved'], ['Compartidos', 'shares'], ['Comentarios', 'comments']];
function formatTable(m) {
  const byKind = { reels: [], car: [], img: [] };
  for (const p of m.posts) (byKind[p.kind] || byKind.img).push(p);
  const kinds = Object.keys(byKind).filter((k) => byKind[k].length);
  if (!kinds.length) return '';
  const vals = kinds.map((k) => ACTIONS_IG.map(([, key]) => avg(byKind[k].map((x) => x[key]))));
  const sel = clamp(Number(state.act) || 0, 0, ACTIONS_IG.length - 1);
  const fmt = (j, x) => (ACTIONS_IG[j][1] === 'er' ? F.pct(x, 1) : F.short(x));
  const colMax = ACTIONS_IG.map((_, j) => Math.max(0.0001, ...vals.map((v) => v[j] || 0)));
  const rows = kinds.map((k, i) => [k, vals[i][sel], byKind[k].length]).sort((a, b) => (b[1] || 0) - (a[1] || 0));
  const win = rows[0], second = rows[1];
  const ratio = second && second[1] ? win[1] / second[1] : null;
  const txt = second ? `Para ${ACTIONS_IG[sel][0].toLowerCase()}, ${kindOf(win[0]).many.toLowerCase()} rinden ${ratio && ratio >= 1.05 ? `<strong>${F.dec(ratio, 1)} veces</strong> lo que rinden ${kindOf(second[0]).many.toLowerCase()}` : `parecido a ${kindOf(second[0]).many.toLowerCase()}`}${win[2] < 3 ? ' (pocos posts: tómalo como hipótesis)' : ''}.` : '';
  return `<div class="card">${sectionHead(`¿Qué formato ${em('rinde más')}?`, 'Promedio por publicación.', `<div class="seg">${ACTIONS_IG.map(([l], j) => `<button type="button" data-act="act" data-v="${j}" aria-pressed="${j === sel}">${l}</button>`).join('')}</div>`)}
    <div class="fbars">${rows.map(([k, v, n]) => `<div class="fbar"><span class="fname"><i style="background:${kindOf(k).color}"></i>${kindOf(k).many}<small>${n} ${n === 1 ? 'post' : 'posts'}</small></span><div class="ftrack"><div style="width:${(((v || 0) / colMax[sel]) * 100).toFixed(1)}%;background:${kindOf(k).color}"></div></div><b>${fmt(sel, v)}</b></div>`).join('')}</div>${note(txt)}</div>`;
}

function pillarsCard(m) {
  const tagged = m.posts.filter((p) => p.pillar && p.reach);
  if (tagged.length < 3) return '';
  const g = {};
  for (const p of tagged) (g[p.pillar] = g[p.pillar] || []).push(p);
  const rows = Object.entries(g).map(([k, l]) => ({ k, n: l.length, reach: avg(l.map((p) => p.reach)), er: avg(l.map((p) => p.er)) })).sort((a, b) => b.reach - a.reach);
  const maxR = Math.max(...rows.map((x) => x.reach));
  const topEr = rows.slice().sort((a, b) => b.er - a.er)[0];
  return `<div class="card">${sectionHead(`Temas que ${em('funcionan')}`, 'Pilares detectados por IA en cada post.')}
    <div class="fbars">${rows.map((x) => `<div class="fbar"><span class="fname">${esc(x.k)}<small>${x.n} ${x.n === 1 ? 'post' : 'posts'} · ${F.pct(x.er, 1)} int.</small></span><div class="ftrack"><div style="width:${((x.reach / maxR) * 100).toFixed(1)}%;background:var(--accent)"></div></div><b>${F.short(x.reach)}</b></div>`).join('')}</div>
    ${note(`<strong>${esc(rows[0].k)}</strong> trae más alcance por post${topEr.k !== rows[0].k ? `; <strong>${esc(topEr.k)}</strong> logra la mejor interacción (${F.pct(topEr.er, 1)})` : ' y también la mejor interacción'}.`)}</div>`;
}

function whenCard(m) {
  const withR = m.posts.filter((p) => p.reach);
  if (withR.length < 4) return '';
  const cells = Array.from({ length: 7 }, () => [[], [], []]);
  for (const p of withR) cells[dowIdx(p.date)][slotOf(p.hour)].push(p.reach);
  const all = cells.flat().map((c) => (c.length ? avg(c) : null)).filter((x) => x != null);
  const max = Math.max(...all);
  let best = null;
  cells.forEach((row, i) => row.forEach((c, j) => { const a = c.length ? avg(c) : null; if (a != null && (!best || a > best.a)) best = { i, j, a, n: c.length }; }));
  return `<div class="card">${sectionHead(`Cuándo ${em('publicar')}`, 'Alcance promedio por post según día y horario.')}
    <div class="when"><span></span>${SLOTS.map((s) => `<span class="wh">${s}</span>`).join('')}${cells.map((row, i) => `<span class="wd">${DOW[i]}</span>${row.map((c) => { const a = c.length ? avg(c) : null; const pct = a == null ? 0 : Math.round(12 + 80 * (a / max)); return `<div class="wc" title="${c.length ? c.length + (c.length === 1 ? ' post' : ' posts') + ' · ' + F.int(a) + ' de alcance promedio' : 'Sin publicaciones'}" style="${a == null ? '' : `background:color-mix(in srgb, var(--accent) ${pct}%, var(--surface2));color:${pct > 55 ? 'var(--onAccent)' : 'var(--text)'}`}">${a == null ? '' : F.short(a)}</div>`; }).join('')}`).join('')}</div>
    ${best ? note(`Mejor espacio: <strong>${DOWL[best.i]} en la ${SLOTS[best.j].toLowerCase()}</strong>, con ${F.short(best.a)} de alcance promedio.${best.n < 2 ? ' Es un solo post: pruébalo antes de convertirlo en regla.' : ''}`) : ''}</div>`;
}

function viewContenido(m) {
  const { posts } = m;
  if (!posts.length) return sectionHead(`El ${em('contenido')} del mes`) + '<div class="empty">No hubo publicaciones en el feed este mes.</div>';
  const [lk, ll, lf] = lensOf(state.lens);
  const tops = posts.filter((p) => tierOf(m, p, lk) === 'top').length;
  const tiles = posts.map((p) => {
    const t = tierOf(m, p, lk);
    return `<button type="button" class="tile ${t || ''}" data-act="post" data-v="${esc(p.id)}" aria-label="${esc(shortCaption(p, 60))}">
      ${cover(p, { text: shortCaption(p, 80), kind: p.kind, thumb: p.thumb, handle: m.handle, cls: 'tile-c' })}
      ${t ? `<span class="tier ${t}">${t === 'top' ? 'Top' : 'Bajo'}</span>` : ''}
      <span class="tile-v"><b>${lf(p[lk])}</b><small>${ll.toLowerCase()} · ${esc(dayLabel(p.date))}</small></span>
    </button>`;
  }).join('');
  const groups = Object.keys(QUAD).map((q) => [q, posts.filter((p) => p.quad === q)]);
  const quadSide = `<div class="qlist">${groups.map(([q, list]) => `<div class="qitem" style="--qc:${QUAD[q].color}"><div class="qhead"><span><i></i>${esc(QUAD[q].label)}</span><b>${list.length}</b></div><div class="muted sm">${esc(QUAD[q].tip)} <strong style="color:var(--text)">${esc(QUAD[q].act)}.</strong></div>${list.length ? `<div class="qthumbs">${list.slice(0, 6).map((p) => `<button type="button" data-act="post" data-v="${esc(p.id)}" title="${esc(shortCaption(p, 80))}">${cover(p, { text: '', kind: p.kind, thumb: p.thumb, cls: 'mini' })}</button>`).join('')}</div>` : ''}</div>`).join('')}</div>`;
  return `<section class="block">${sectionHead(`El ${em('feed')} del mes`, `${F.int(posts.length)} publicaciones. Las marcadas como Top y Bajo están en el 25% más alto y más bajo según ${ll.toLowerCase()}.`, `<div class="seg" role="group" aria-label="Ver por">${LENSES.map(([k, l]) => `<button type="button" data-act="lens" data-v="${k}" aria-pressed="${k === lk}">${l}</button>`).join('')}</div>`)}
      <div class="feed">${tiles}</div>${tops ? '' : '<div class="muted sm">Con menos de 4 publicaciones no se marcan Top ni Bajo.</div>'}</section>
    <section class="block">${sectionHead(`Qué ${em('llegó')} y qué ${em('enganchó')}`, 'Cada post según su alcance y su tasa de interacción, contra la mediana del mes.')}<div class="split"><div class="card">${quadrantChart(m)}</div>${quadSide}</div></section>
    <section class="block"><div class="grid2">${formatTable(m)}${pillarsCard(m) || whenCard(m)}</div>${pillarsCard(m) ? `<div class="grid2">${whenCard(m)}<div></div></div>` : ''}</section>`;
}

/* ============================================================
   Ficha de un post
   ============================================================ */
function viewDrawer(m) {
  const i = m.posts.findIndex((p) => p.id === state.post);
  if (i < 0) return '';
  const p = m.posts[i];
  const k = kindOf(p.kind);
  const rows = [['Alcance', p.reach, 'reach', F.int], ['Interacción', p.er, 'er', (v) => F.pct(v, 2)], ['Guardados', p.saved, 'saved', F.int], ['Compartidos', p.shares, 'shares', F.int], ['Comentarios', p.comments, 'comments', F.int], ['Me gusta', p.likes, 'likes', F.int]];
  const medLikes = median(m.posts.map((x) => x.likes));
  const meds = { ...m.med, likes: medLikes };
  const extra = [['Visualizaciones', p.views], ['Tiempo de vista', p.avgWatchMs != null ? F.dec(p.avgWatchMs / 1000, 1) + ' s' : null], ['Saltado al inicio', p.skipRate != null ? F.pct(p.skipRate * (p.skipRate <= 1 ? 100 : 1), 0) : null], ['Seguidores ganados', p.follows], ['Visitas al perfil', p.profileVisits]].filter((x) => x[1] != null);
  return `<div class="scrim" data-act="closePost"></div>
  <aside class="drawer" role="dialog" aria-label="Ficha de la publicación">
    <div class="dr-top"><span class="muted sm">${i + 1} de ${m.posts.length}</span><div style="display:flex;gap:6px"><button type="button" class="ibtn" data-act="postNav" data-v="-1" aria-label="Anterior">${IC.left}</button><button type="button" class="ibtn" data-act="postNav" data-v="1" aria-label="Siguiente">${IC.right}</button><button type="button" class="ibtn" data-act="closePost" aria-label="Cerrar">${IC.close}</button></div></div>
    <div class="dr-body">
      ${mediaViewer(m, p)}
      <div class="dr-meta"><span class="kpill" style="--k:${k.color}">${k.icon}${k.one}</span><span class="muted sm">${esc(cap(dayLong(p.date)))}${p.hour != null ? ' · ' + pad(p.hour) + ':00' : ''}</span></div>
      ${p.quad ? `<div class="dr-quad" style="--qc:${QUAD[p.quad].color}"><b>${esc(QUAD[p.quad].label)}</b><span>${esc(QUAD[p.quad].act)}</span></div>` : ''}
      ${p.aiNote ? note(esc(p.aiNote)) : ''}
      <p class="dr-cap">${esc(p.caption || '')}</p>
      ${p.pillar || p.hook ? `<div class="tags">${p.pillar ? `<span>${esc(p.pillar)}</span>` : ''}${p.hook ? `<span>Gancho: ${esc(p.hook)}</span>` : ''}</div>` : ''}
      <div class="dr-rows">${rows.map(([l, v, key, f]) => { const md = meds[key]; const ratio = v != null && md ? v / md : null; return `<div class="dr-row"><span>${l}</span><div class="ftrack sm"><div style="width:${clamp((ratio || 0) / 3, 0, 1) * 100}%;background:${ratio == null ? 'var(--faint)' : ratio >= 1 ? 'var(--pos)' : 'var(--neg)'}"></div><i style="left:33.3%"></i></div><b>${f(v)}</b><small class="${ratio == null ? '' : ratio >= 1 ? 'up' : 'down'}">${ratio == null ? '' : F.dec(ratio, 1) + '×'}</small></div>`; }).join('')}<div class="muted sm">La línea marca la mediana del mes; 1× es igual a la mediana.</div></div>
      ${extra.length ? `<div class="dr-extra">${extra.map(([l, v]) => `<div><span>${l}</span><b>${typeof v === 'number' ? F.int(v) : esc(v)}</b></div>`).join('')}</div>` : ''}
      ${p.permalink ? `<a class="btn full" href="${esc(p.permalink)}" target="_blank" rel="noopener">Ver en Instagram ${IC.ext}</a>` : ''}
    </div>
  </aside>`;
}

/* ============================================================
   Audiencia
   ============================================================ */
function viewAudiencia(m) {
  const { d, sc } = m;
  const fol = d?.followers || {};
  const series = fol.series || [];
  const folCard = `<div class="card">${sectionHead(`La ${em('comunidad')} crece`, fol.trackedSince ? 'Seguidores registrados día a día.' : 'El historial de seguidores se registra desde que se conecta la cuenta.')}
    <div style="display:flex;align-items:baseline;gap:12px;flex-wrap:wrap"><span class="hv">${F.int(fol.current ?? d?.account?.followers)}</span>${fol.delta != null ? `<span class="delta ${fol.delta >= 0 ? 'pos' : 'neg'}">${fol.delta >= 0 ? '+' : '−'}${F.int(Math.abs(fol.delta))} este mes</span>` : ''}</div>
    ${series.length >= 2 ? sparkSvg(series.map((x) => x.value), { w: 600, h: 120, stroke: 'var(--accent)', fill: 'var(--accentSoft)', sw: 2.5, style: 'width:100%;height:140px;display:block' }) : ''}</div>`;
  const demo = d?.demographics || {};
  const order = ['13-17', '18-24', '25-34', '35-44', '45-54', '55-64', '65+'];
  const ag = (demo.age || []).filter((x) => x[0] !== 'U').sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  const at = sum(ag.map((x) => x[1])) || 1;
  const ages = ag.map(([l, v]) => [l.replace('-', '–'), (v / at) * 100]);
  const aMax = Math.max(1, ...ages.map((x) => x[1]));
  const gen = (demo.gender || []).filter((x) => x[0] !== 'U');
  const gt = sum(gen.map((x) => x[1])) || 1;
  const cs = (demo.country || []).slice().sort((a, b) => b[1] - a[1]);
  const ct = sum(cs.map((x) => x[1])) || 1;
  const countries = cs.slice(0, 5).map(([c, v]) => [COUNTRY(c), (v / ct) * 100]);
  let demoTxt = sc.demoInsight ? esc(sc.demoInsight) : '';
  if (!demoTxt && ages.length) { const top = ages.slice().sort((a, b) => b[1] - a[1])[0]; demoTxt = `${F.dec(top[1], 0)}% de la comunidad tiene entre ${esc(top[0].replace('–', ' y '))} años.`; }
  const demoCard = ages.length || countries.length ? `<div class="card">${sectionHead(`¿Quiénes nos ${em('siguen')}?`)}
    ${demoTxt ? `<p class="lead">${demoTxt}</p>` : ''}
    <div class="demo">
      <div><span class="kl">Edad</span><div class="ages" style="grid-template-columns:repeat(${ages.length || 1},minmax(0,1fr))">${ages.map(([l, v]) => `<div class="age${v === aMax ? ' top' : ''}"><b>${F.dec(v, 0)}%</b><div style="height:${((v / aMax) * 100).toFixed(1)}%"></div><span>${esc(l)}</span></div>`).join('')}</div></div>
      <div><span class="kl">Países</span><div class="fbars">${countries.map(([n, v], i) => `<div class="fbar slim"><span class="fname">${esc(n)}</span><div class="ftrack"><div style="width:${Math.max(2, (v / (countries[0][1] || 1)) * 100).toFixed(1)}%;background:${i === 0 ? 'var(--accent)' : 'var(--faint)'}"></div></div><b>${F.dec(v, v < 1 ? 1 : 0)}%</b></div>`).join('')}</div>
        ${gen.length ? `<span class="kl" style="margin-top:18px;display:block">Género</span><div class="gbar">${gen.map(([g, v]) => { const f = (v / gt) * 100; return `<div style="flex:${f.toFixed(1)} 1 0;background:${g === 'F' ? 'var(--c-sto)' : 'var(--c-car)'}">${g === 'F' ? 'Mujeres' : g === 'M' ? 'Hombres' : 'Otro'} ${F.dec(f, 0)}%</div>`; }).join('')}</div>` : ''}</div>
    </div></div>` : `<div class="card"><div class="empty">Instagram entrega la demografía solo a cuentas con 100 seguidores o más.</div></div>`;
  const topics = (sc.commentTopics || []).filter((x) => Array.isArray(x) && x[0]);
  const tMax = Math.max(1, ...topics.map((x) => x[1] || 0));
  const topicsCard = topics.length ? `<div class="card">${sectionHead(`¿De qué nos ${em('hablan')}?`, 'Temas de los comentarios del mes, clasificados con IA.')}
    <div class="fbars">${topics.map(([l, v, tag]) => `<div class="fbar"><span class="fname">${esc(l)}${tag === 'hl' ? '<small class="up">Oportunidad</small>' : tag === 'neg' ? '<small class="down">Atender</small>' : ''}</span><div class="ftrack"><div style="width:${((v / tMax) * 100).toFixed(0)}%;background:${tag === 'neg' ? 'var(--neg)' : tag === 'hl' ? 'var(--accent)' : 'var(--c-car)'}"></div></div><b>${F.int(v)}%</b></div>`).join('')}</div>${note(sc.topicsNote ? esc(sc.topicsNote) : '')}</div>` : '';
  const stories = d?.stories?.cur || [];
  let storiesCard;
  if (stories.length) {
    const dayMap = {};
    for (const s of stories) (dayMap[s.date] = dayMap[s.date] || []).push(s);
    const pos = [];
    for (const list of Object.values(dayMap)) { list.sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp))); list.slice(0, 6).forEach((s, i) => { (pos[i] = pos[i] || []).push(s.reach || 0); }); }
    const curve = pos.filter((x) => x.length >= 2).map((x) => avg(x));
    const last = curve.length >= 2 && curve[0] ? Math.round((curve[curve.length - 1] / curve[0]) * 100) : null;
    storiesCard = `<div class="card">${sectionHead(`Las ${em('stories')}`, 'Se registran a diario mientras están publicadas.')}
      <div class="minis">${[['Publicadas', F.int(stories.length)], ['Días con stories', F.int(Object.keys(dayMap).length)], ['Alcance promedio', F.int(avg(stories.map((x) => x.reach)))], ['Respuestas', F.int(sum(stories.map((x) => x.replies)))]].map(([l, v]) => `<div><span>${l}</span><b>${v}</b></div>`).join('')}</div>
      ${curve.length >= 2 ? `<div class="seq">${curve.map((v, i) => `<div><small>${Math.round((v / curve[0]) * 100)}%</small><div style="height:${((v / curve[0]) * 100).toFixed(0)}%;opacity:${(1 - i * 0.12).toFixed(2)}"></div><span>${i + 1}ª</span></div>`).join('')}</div>` : ''}
      ${note(last != null ? `De quienes ven la primera story del día, ${last}% llega a la ${curve.length}ª.` : '')}</div>`;
  } else {
    storiesCard = `<div class="card">${sectionHead(`Las ${em('stories')}`)}<div class="empty">${d?.stories?.tracking ? 'No hay stories registradas este mes.' : 'Para medir stories hay que conectar Upstash en Vercel: Instagram solo entrega sus métricas mientras están publicadas.'}</div></div>`;
  }
  return `<section class="block"><div class="grid2">${folCard}${topicsCard || storiesCard}</div></section><section class="block">${demoCard}</section>${topicsCard ? `<section class="block">${storiesCard}</section>` : ''}`;
}

/* ============================================================
   Plan del mes siguiente
   ============================================================ */
const STATUS = [['todo', 'Por hacer'], ['doing', 'En producción'], ['ready', 'Lista'], ['done', 'Publicada']];
const statusKey = (m) => 'ideas:' + m.r.month;
const ideaStatus = (m, i) => LS.get(statusKey(m), {})[i] || 'todo';

function ideaCard(m, x, i) {
  const st = ideaStatus(m, i);
  const sLabel = STATUS.find((s) => s[0] === st)[1];
  const kind = kindFromLabel(x.formato);
  return `<article class="icard ${st}">
    ${cover(x, { text: x.gancho, kind, handle: m.handle, cls: 'ic-cover' })}
    <div class="ic-b">
      <div class="ic-top"><span class="ic-date">${x.fecha ? esc(cap(dayLong(x.fecha))) : 'Sin fecha'}</span><button type="button" class="status ${st}" data-act="status" data-v="${i}" title="Cambiar estado">${st === 'done' ? IC.check : '<i></i>'}${sLabel}</button></div>
      <div class="ic-tags"><span class="kpill" style="--k:${kindOf(kind).color}">${kindOf(kind).icon}${esc(x.formato)}</span><span class="tagp">${esc(x.pilar)}</span><span class="tagp">${esc(x.objetivo)}</span></div>
      <p class="ic-copy">${esc(x.copy)}</p>
      <div class="ic-cta"><span>CTA</span>${esc(x.cta)}</div>
      <div class="ic-why">${IC.spark}<span>${esc(x.porque)}</span></div>
      <button type="button" class="btn ghost sm" data-act="copyIdea" data-v="${i}">${state.copied === 'idea' + i ? IC.check + 'Copiado' : IC.copy + 'Copiar copy'}</button>
    </div>
  </article>`;
}

function ideaCalendar(m, ideas) {
  const k = m.r.nextMonth;
  const [y, mo] = k.split('-').map(Number);
  const lead = (new Date(y, mo - 1, 1).getDay() + 6) % 7, last = new Date(y, mo, 0).getDate();
  const byDay = {};
  ideas.forEach((x, i) => { if (x.fecha?.startsWith(k)) (byDay[Number(x.fecha.slice(8, 10))] = byDay[Number(x.fecha.slice(8, 10))] || []).push([x, i]); });
  let cells = DOW.map((d) => `<span class="cal-h">${d}</span>`).join('');
  for (let i = 0; i < lead; i++) cells += '<span class="cal-d off"></span>';
  for (let dd = 1; dd <= last; dd++) {
    const list = byDay[dd] || [];
    cells += `<div class="cal-d${list.length ? ' has' : ''}"><span class="cal-n">${dd}</span>${list.map(([x, i]) => `<button type="button" class="cal-i ${ideaStatus(m, i)}" data-act="ideaFocus" data-v="${i}" style="--k:${kindOf(kindFromLabel(x.formato)).color}"><i></i><span>${esc(x.gancho)}</span></button>`).join('')}</div>`;
  }
  return `<div class="cal">${cells}</div>`;
}

function viewPlan(m) {
  const { B, sc, r } = m;
  const nm = monthOnly(r.nextMonth);
  if (r.partial) return sectionHead(`Plan de ${em(esc(nm))}`) + '<div class="empty">El plan se arma con el mes completo. Elige un mes cerrado en el selector.</div>';
  if (!B || !((B.verdicts || []).length || (B.ideas || []).length)) {
    const st = state.brief[r.month]?.status;
    return sectionHead(`Plan de ${em(esc(nm))}`) + `<div class="empty">${st === 'no_storage' ? 'Para guardar el plan mensual hay que conectar Upstash en Vercel.' : `El plan se genera automáticamente entre el 1 y el 3 de ${esc(nm)}. También se puede generar a mano (ver README).`}</div>`;
  }
  const ideas = B.ideas || [];
  const sts = ideas.map((_, i) => ideaStatus(m, i));
  const nDone = sts.filter((s) => s === 'ready' || s === 'done').length;
  const head = `<section class="plan-hero">
    <div><span class="pill-m">${IC.spark} Generado con IA${B.generatedAt && m.d?.source !== 'sample' ? ' · ' + esc(dayLabel(B.generatedAt.slice(0, 10))) : m.d?.source === 'sample' ? ' · ejemplo' : ''}</span><h1>Plan de ${em(esc(nm))}</h1><p class="muted">Basado en ${F.int(B.basis?.posts || m.posts.length)} publicaciones${B.basis?.comments ? ` y ${F.int(B.basis.comments)} comentarios` : ''} de ${esc(monthOnly(r.month))}.</p></div>
    <div class="prog"><div class="prog-n"><b>${nDone}</b><span>de ${ideas.length} ideas listas</span></div><div class="prog-bar">${STATUS.map(([s]) => { const n = sts.filter((x) => x === s).length; return n ? `<div class="${s}" style="flex:${n}" title="${n} ${STATUS.find((x) => x[0] === s)[1].toLowerCase()}"></div>` : ''; }).join('')}</div><div class="prog-l">${STATUS.map(([s, l]) => `<span><i class="${s}"></i>${l} ${sts.filter((x) => x === s).length}</span>`).join('')}</div></div>
  </section>`;

  const VERD = [['repetir', 'Repetir', 'var(--pos)'], ['ajustar', 'Ajustar', 'var(--c-img)'], ['dejar', 'Dejar', 'var(--neg)']];
  const cols = VERD.map(([k, l, c]) => [l, c, (B.verdicts || []).filter((v) => v.accion === k)]).filter((x) => x[2].length);
  const verd = cols.length ? `<section class="block">${sectionHead(`Qué ${em('cambiar')}`, `Las reglas del mes, cada una con el dato de ${esc(monthOnly(r.month))} que la respalda.`)}<div class="verd" style="grid-template-columns:repeat(${cols.length},minmax(0,1fr))">${cols.map(([l, c, list]) => `<div class="vcol" style="--vc:${c}"><div class="vhead"><span>${l}</span><b>${list.length}</b></div>${list.map((v) => `<div class="vitem"><p>${esc(v.texto)}</p><small>${esc(v.evidencia)}</small></div>`).join('')}</div>`).join('')}</div></section>` : '';

  const recos = (sc.recos || []).filter((x) => Array.isArray(x) && x[2]);
  const mix = (sc.mix || []).filter((x) => Array.isArray(x) && x[1] > 0);
  const lines = recos.length ? `<section class="block">${sectionHead(`Líneas de ${em('contenido')}`, 'Qué publicar y cada cuánto.', mix.length ? `<div class="mix"><span class="kl">Mix del feed</span><div class="mixbar">${mix.map(([l, v]) => `<div style="flex:${v};background:${kindOf(kindFromLabel(l)).color}">${esc(l)} ${F.int(v)}%</div>`).join('')}</div></div>` : '')}
    <div class="lines">${recos.map(([f, fr, t, dsc, g]) => { const k = kindFromLabel(f); return `<article class="line" style="--k:${kindOf(k).color}"><div class="line-t"><span class="kpill" style="--k:${kindOf(k).color}">${kindOf(k).icon}${esc(f)}</span><span class="freq">${esc(fr || '')}</span></div><h3>${esc(t)}</h3><p>${esc(dsc || '')}</p>${g ? `<div class="goal">Objetivo · <b>${esc(g)}</b></div>` : ''}</article>`; }).join('')}</div></section>` : '';

  const board = ideas.length ? `<section class="block" id="ideas">${sectionHead(`${ideas.length} ideas ${em('listas')} para producir`, 'Cambia el estado de cada idea a medida que avanzas. El estado se guarda en este navegador.', `<div class="seg"><button type="button" data-act="ideaMode" data-v="cards" aria-pressed="${state.ideaMode === 'cards'}">Tarjetas</button><button type="button" data-act="ideaMode" data-v="cal" aria-pressed="${state.ideaMode === 'cal'}">Calendario</button></div>`)}
    ${state.ideaMode === 'cal' ? `<div class="calwrap"><div class="card">${ideaCalendar(m, ideas)}</div>${ideaCard(m, ideas[clamp(state.ideaSel, 0, ideas.length - 1)], clamp(state.ideaSel, 0, ideas.length - 1))}</div>` : `<div class="ideas">${ideas.map((x, i) => ideaCard(m, x, i)).join('')}</div>`}</section>` : '';
  return head + verd + lines + board;
}

/* ============================================================
   Vista principal
   ============================================================ */
function view() {
  const m = model();
  const accent = CONFIG.product?.accent;
  const body = !m.d ? '<div class="empty">Cargando Instagram…</div>'
    : state.view === 'contenido' ? viewContenido(m)
      : state.view === 'audiencia' ? viewAudiencia(m)
        : state.view === 'plan' ? viewPlan(m)
          : viewResumen(m);
  return `<div class="app ${state.theme === 'dark' ? 'dark' : 'light'} ${state.animate ? 'animate' : ''}"${accent && /^#[0-9a-f]{3,8}$/i.test(accent) ? ` style="--accent:${accent}"` : ''}>
    ${viewSidebar(m)}
    <main class="main">
      ${viewMobileTop(m)}
      ${state.note && m.d?.source === 'sample' ? `<div class="banner">Mostrando datos de ejemplo: ${esc(state.note.message || 'Instagram no está conectado')}.</div>` : ''}
      <div class="page ${state.loading ? 'loading' : ''}" aria-busy="${!!state.loading}">${body}</div>
      <footer class="foot"><span>Fuente: Instagram (API de Meta)${m.B ? ' · Lectura y plan con IA sobre métricas calculadas' : ''}</span><span>${esc(CONFIG.client?.name || '')} · ${esc(monthLong(m.r.month))}</span></footer>
    </main>
    ${state.post ? viewDrawer(m) : ''}
  </div>`;
}

function render() {
  const app = typeof document !== 'undefined' && document.getElementById('app');
  if (!app) return;
  const y = window.scrollY;
  app.innerHTML = view();
  window.scrollTo(0, y);
  const bg = getComputedStyle(app.firstElementChild).getPropertyValue('--bg').trim();
  if (bg) { document.documentElement.style.background = bg; document.body.style.background = bg; }
  if (state.animate) { state.animate = false; setTimeout(() => document.querySelector('.app')?.classList.remove('animate'), 900); }
  document.body.style.overflow = state.post ? 'hidden' : '';
}

/* ============================================================
   Datos
   ============================================================ */
const cache = new Map();
let req = 0;
async function loadSocial() {
  const r = rangeOf(state.month);
  const k = r.since + '|' + r.until;
  if (cache.has(k)) { Object.assign(state, cache.get(k)); render(); return; }
  const my = ++req;
  state.loading = true; render();
  let social, note2 = null;
  try {
    const res = await fetch(`/api/instagram?since=${r.since}&until=${r.until}&csince=${r.csince}&cuntil=${r.cuntil}`);
    const j = await res.json().catch(() => ({ error: 'bad_json', message: 'Respuesta no válida del servidor' }));
    if (!res.ok || j.error) throw Object.assign(new Error(j.message || 'Error ' + res.status), { kind: j.error });
    social = j;
  } catch (e) { social = sampleSocial(r); note2 = { kind: e.kind || 'network', message: e.message }; }
  if (my !== req) return;
  if (social.source === 'instagram' || note2?.kind === 'not_configured') cache.set(k, { social, note: note2 });
  Object.assign(state, { social, note: note2, loading: false, ideaSel: 0, post: null });
  render();
}
async function loadBrief() {
  const r = rangeOf(state.month);
  if (r.partial || state.brief[r.month]) return;
  try {
    const res = await fetch(`/api/social-brief?month=${r.month}`);
    const j = await res.json();
    if (res.ok && j.status) { state.brief[r.month] = j; render(); }
  } catch { /* sin brief: se usan los textos de config.json */ }
}
const reloadData = () => { loadSocial(); loadBrief(); };

const ideaText = (x, n) => [`${n ? n + '. ' : ''}${x.fecha ? dayLabel(x.fecha) + ' · ' : ''}${x.formato} · ${x.pilar}`, `Gancho: ${x.gancho}`, `Copy: ${x.copy}`, `CTA: ${x.cta}`, `Por qué: ${x.porque}`, `Objetivo: ${x.objetivo}`].join('\n');
function briefText() {
  const { B, r } = model();
  if (!B) return '';
  const L = [`PLAN DE ${monthLong(r.nextMonth).toUpperCase()} · ${CONFIG.client?.name || ''}`];
  if (B.social?.summary) L.push('', B.social.summary);
  for (const [k, t] of [['repetir', 'REPETIR'], ['ajustar', 'AJUSTAR'], ['dejar', 'DEJAR']]) {
    const v = (B.verdicts || []).filter((x) => x.accion === k);
    if (v.length) { L.push('', t); v.forEach((x) => L.push(`- ${x.texto} (${x.evidencia})`)); }
  }
  const recos = B.social?.recos || [];
  if (recos.length) { L.push('', 'LÍNEAS DE CONTENIDO'); recos.forEach(([f, fr, t, dsc]) => L.push(`- ${t} · ${f}, ${fr}: ${dsc}`)); }
  if ((B.ideas || []).length) { L.push('', 'IDEAS'); B.ideas.forEach((x, i) => L.push('', ideaText(x, i + 1))); }
  return L.join('\n');
}
async function copy(text, tag) {
  if (!text) return;
  try { await navigator.clipboard.writeText(text); state.copied = tag; render(); setTimeout(() => { state.copied = ''; render(); }, 1600); } catch { /* sin portapapeles */ }
}

const ACTIONS = {
  theme: () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; LS.set('theme', state.theme); render(); },
  month: (v) => { state.month = v; state.animate = true; reloadData(); },
  lens: (v) => { state.lens = v; render(); },
  act: (v) => { state.act = Number(v); render(); },
  post: (v) => { state.post = v; render(); },
  closePost: () => { state.post = null; render(); },
  postNav: (v) => { const ps = model().posts; const i = ps.findIndex((p) => p.id === state.post); if (i >= 0 && ps.length) { state.post = ps[(i + Number(v) + ps.length) % ps.length].id; render(); } },
  ideaMode: (v) => { state.ideaMode = v; render(); },
  ideaFocus: (v) => { state.ideaSel = Number(v); render(); },
  status: (v) => { const m = model(); const all = LS.get(statusKey(m), {}); const cur = all[v] || 'todo'; all[v] = STATUS[(STATUS.findIndex((s) => s[0] === cur) + 1) % STATUS.length][0]; LS.set(statusKey(m), all); render(); },
  copyIdea: (v) => { const x = model().B?.ideas?.[Number(v)]; if (x) copy(x.copy, 'idea' + v); },
  copyBrief: () => copy(briefText(), 'brief')
};

if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); if (el && ACTIONS[el.dataset.act]) { e.preventDefault(); ACTIONS[el.dataset.act](el.dataset.v); } });
  document.addEventListener('change', (e) => { const el = e.target.closest('[data-change]'); if (el && ACTIONS[el.dataset.change]) ACTIONS[el.dataset.change](el.value); });
  document.addEventListener('keydown', (e) => {
    if (!state.post) return;
    if (e.key === 'Escape') ACTIONS.closePost();
    else if (e.key === 'ArrowRight') ACTIONS.postNav(1);
    else if (e.key === 'ArrowLeft') ACTIONS.postNav(-1);
  });
  window.addEventListener('hashchange', () => { state.view = hashView(); state.post = null; state.animate = true; render(); window.scrollTo(0, 0); });
  (async () => {
    try { const r = await fetch('/config.json', { cache: 'no-cache' }); if (r.ok) { const c = await r.json(); CONFIG = { ...CONFIG, ...c, product: { ...CONFIG.product, ...(c.product || {}) } }; } } catch { /* valores por defecto */ }
    document.title = (CONFIG.product?.name || 'Social Brief') + ' · ' + (CONFIG.client?.name || '');
    render();
    reloadData();
  })();
}

export { view, state, rangeOf, model, briefText };
