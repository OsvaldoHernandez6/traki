import { sampleSocial, sampleBrief } from './sample-data.js';

/* ============================================================
   Utilidades
   ============================================================ */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = localStorage.getItem('soc:' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('soc:' + k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } }
};

let CONFIG = { client: { name: 'Cliente', logo: '' }, locale: 'es-CL', timezone: 'America/Santiago' };

const nf = (d) => new Intl.NumberFormat(CONFIG.locale || 'es-CL', { minimumFractionDigits: d, maximumFractionDigits: d });
const F = {
  int: (n) => (n == null || isNaN(n) ? '—' : nf(0).format(Math.round(n))),
  dec: (n, d = 1) => (n == null || isNaN(n) ? '—' : nf(d).format(n)),
  short: (n) => (n == null || isNaN(n) ? '—' : n >= 1e6 ? nf(1).format(n / 1e6) + 'M' : n >= 1e5 ? nf(0).format(n / 1e3) + 'K' : n >= 1e4 ? nf(1).format(n / 1e3) + 'K' : nf(0).format(n)),
  pct: (n, d = 1) => (n == null || isNaN(n) ? '—' : nf(d).format(n) + '%')
};
const sum = (xs) => xs.reduce((a, b) => a + (Number(b) || 0), 0);
const avg = (xs) => { const v = xs.filter((x) => x != null && !isNaN(x)); return v.length ? sum(v) / v.length : null; };
const median = (xs) => { const v = xs.filter((x) => x != null && !isNaN(x)).sort((a, b) => a - b); if (!v.length) return null; const h = v.length >> 1; return v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const cap = (s) => String(s || '').replace(/^./, (c) => c.toUpperCase());
const er = (p) => (p.reach ? (p.interactions / p.reach) * 100 : null);

function delta(cur, prev, good = 1) {
  if (cur == null || prev == null || !prev || isNaN(cur)) return { txt: '—', cls: 'neu', arrow: '' };
  const d = (cur - prev) / Math.abs(prev);
  const flat = Math.abs(d) < 0.0005;
  const cls = flat || good === 0 ? 'neu' : (d >= 0) === (good > 0) ? 'pos' : 'neg';
  return { txt: (d >= 0 ? '+' : '−') + F.dec(Math.abs(d * 100), 1) + '%', cls, arrow: flat ? '' : d >= 0 ? '▲' : '▼' };
}
const deltaPts = (cur, prev) => {
  if (cur == null || prev == null) return { txt: '—', cls: 'neu', arrow: '' };
  const d = cur - prev;
  return { txt: (d >= 0 ? '+' : '−') + F.dec(Math.abs(d), 2) + ' pts', cls: Math.abs(d) < 0.005 ? 'neu' : d > 0 ? 'pos' : 'neg', arrow: d >= 0 ? '▲' : '▼' };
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
const dowIdx = (s) => (parse(s).getDay() + 6) % 7; // lunes = 0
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
  const pSince = new Date(y, m - 2, 1), pEnd = new Date(y, m - 1, 0);
  const pUntil = partial ? new Date(y, m - 2, Math.min(until.getDate(), pEnd.getDate())) : pEnd;
  return { month, since: iso(since), until: iso(until), csince: iso(pSince), cuntil: iso(pUntil), partial, prevMonth: shiftMonth(month, -1), nextMonth: shiftMonth(month, 1), days: until.getDate() };
}
function monthOptions(now = new Date()) {
  const cur = monthKey(now);
  return Array.from({ length: 7 }, (_, i) => shiftMonth(cur, -i)).map((k, i) => ({ k, label: cap(monthLong(k)) + (i === 0 ? ' · en curso' : '') }));
}

/* ============================================================
   Estado
   ============================================================ */
const ZOOMS = [0.9, 1, 1.12];
const state = {
  theme: LS.get('theme', (typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light'),
  zoom: LS.get('zoom', 1),
  month: shiftMonth(monthKey(new Date()), -1),
  social: null, note: null, loading: false,
  brief: {},
  sort: 'reach', showAll: false, act: 4, ideaSel: 0, copied: '',
  animate: true
};

/* ============================================================
   Piezas visuales
   ============================================================ */
const svg = (d, size = 16, sw = 1.75, fill = 'none') => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="${fill === 'none' ? 'currentColor' : 'none'}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  moon: svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
  play: svg('<path d="M8 5.5v13l11-6.5z"/>', 14, 0, 'currentColor'),
  car: svg('<rect x="6" y="4" width="12" height="16" rx="2"/><path d="M3 7v10M21 7v10"/>', 14),
  img: svg('<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>', 14),
  copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/>', 14),
  ext: svg('<path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>', 12, 2)
};
const KIND = { reels: { one: 'Reel', many: 'Reels', color: 'var(--accent)', icon: IC.play }, car: { one: 'Carrusel', many: 'Carruseles', color: 'var(--blue)', icon: IC.car }, img: { one: 'Imagen', many: 'Imágenes', color: 'var(--coral)', icon: IC.img }, sto: { one: 'Story', many: 'Stories', color: 'var(--violet)', icon: IC.img } };
const kindOf = (k) => KIND[k] || KIND.img;
const fmtColor = (f) => { const s = String(f || '').toLowerCase(); return s.startsWith('reel') ? KIND.reels.color : s.startsWith('carr') ? KIND.car.color : s.startsWith('stor') ? KIND.sto.color : KIND.img.color; };
const em = (t) => `<em class="acc">${t}</em>`;
const head = (eyebrow, title, right = '') => `<div class="head"><div><div class="lbl">${eyebrow}</div><h3 class="serif">${title}</h3></div>${right}</div>`;
const insight = (text, tone = '', label = 'Lectura') => (text ? `<div class="insight ${tone}"><span class="lbl">${label}</span>${text}</div>` : '');
const card = (span, inner, extra = '') => `<section class="card rise" style="grid-column:span ${span};${extra}">${inner}</section>`;
const deltaChip = (dl) => `<span class="delta num ${dl.cls}">${dl.arrow} ${esc(dl.txt)}</span>`;
const shortCaption = (p, n = 70) => { const c = (p.caption || '').replace(/\s+/g, ' ').trim(); return c ? (c.length > n ? c.slice(0, n - 2) + '…' : c) : kindOf(p.kind).one + ' del ' + dayLabel(p.date); };
const COUNTRY = (() => { try { const dn = new Intl.DisplayNames(['es'], { type: 'region' }); return (c) => { try { return dn.of(c) || c; } catch { return c; } }; } catch { return (c) => c; } })();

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
function smoothVals(v, win) {
  if (!win || v.length < win * 3) return v;
  const k = Math.floor(win / 2);
  return v.map((x, i) => { if (x == null) return null; const w = v.slice(Math.max(0, i - k), i + k + 1).filter((y) => y != null); return w.reduce((a, b) => a + b, 0) / w.length; });
}
function sparkSvg(vals, { w = 120, h = 34, stroke = 'var(--faint)', fill = 'rgba(127,127,127,0.08)', sw = 1.75, style = '', win = 3 } = {}) {
  const v = smoothVals(vals.map((x) => (x == null || isNaN(x) ? null : Number(x))), win);
  const ok = v.filter((x) => x != null);
  if (ok.length < 2) return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true" style="${style}"></svg>`;
  let lo = Math.min(...ok), hi = Math.max(...ok);
  const mean = Math.abs(avg(ok)) || 1;
  if ((hi - lo) / mean < 0.02) { lo -= mean; hi += mean; }
  const r = hi - lo || 1, P = [];
  v.forEach((x, i) => { if (x != null) P.push([(i * w) / (v.length - 1), h - 3 - ((x - lo) / r) * (h - 6)]); });
  const line = curvePath(P);
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true" style="${style}"><path d="${line}L${P[P.length - 1][0].toFixed(1)},${h}L${P[0][0].toFixed(1)},${h}Z" fill="${fill}"/><path d="${line}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}
function kpi(label, value, dl, prevTxt, vals, hint = '') {
  const tone = dl.cls === 'pos' ? 'var(--pos)' : dl.cls === 'neg' ? 'var(--neg)' : 'var(--faint)';
  const soft = dl.cls === 'pos' ? 'var(--posSoft)' : dl.cls === 'neg' ? 'var(--negSoft)' : 'rgba(127,127,127,0.08)';
  return `<div class="kpi rise"${hint ? ` title="${esc(hint)}"` : ''}><div class="in"><span class="lbl">${esc(label)}</span><span class="v num">${value}</span><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">${deltaChip(dl)}<span class="mono muted" style="font-size:11px">antes ${prevTxt}</span></div></div>${sparkSvg(vals || [], { w: 100, h: 40, stroke: tone, fill: soft })}</div>`;
}
const thumbTile = (p, size = 56, radius = 14) => {
  const k = kindOf(p.kind);
  const inner = p.thumb ? `<img src="${esc(p.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="ph" style="background:color-mix(in srgb, ${k.color} 22%, var(--surface2));color:${k.color}">${k.icon}</span>`;
  const badge = p.kind === 'reels' || p.kind === 'car' ? `<span class="kb">${k.icon}</span>` : '';
  return `<span class="thumb" style="width:${size}px;height:${size}px;border-radius:${radius}px">${inner}${badge}</span>`;
};

/* ============================================================
   Cálculos del mes
   ============================================================ */
function model() {
  const d = state.social;
  const r = rangeOf(state.month);
  const B = !r.partial ? (d?.source === 'sample' ? sampleBrief(r) : state.brief[r.month]?.brief) : null;
  const sc = { ...(CONFIG.social?.default || {}), ...(B?.social || {}), ...(CONFIG.social?.[r.month] || {}) };
  const tags = Object.fromEntries((B?.postTags || []).map((t) => [t.id, t]));
  const posts = (d?.posts?.cur || []).map((p) => ({ ...p, er: er(p), pillar: tags[p.id]?.pilar || null, hook: tags[p.id]?.gancho || null, hour: p.hour ?? localHour(p.timestamp) }));
  const prevPosts = (d?.posts?.prev || []).map((p) => ({ ...p, er: er(p) }));
  const withReach = posts.filter((p) => p.reach);
  const medReach = median(withReach.map((p) => p.reach));
  const medEr = median(withReach.map((p) => p.er));
  for (const p of posts) {
    p.vsMed = p.reach && medReach ? p.reach / medReach : null;
    p.quad = p.reach == null || p.er == null || medReach == null ? null : (p.reach >= medReach ? (p.er >= medEr ? 'star' : 'wide') : (p.er >= medEr ? 'niche' : 'low'));
  }
  return { d, r, B, sc, posts, prevPosts, withReach, medReach, medEr, T: d?.totals?.cur || {}, P: d?.totals?.prev || {} };
}
const QUAD = {
  star: { label: 'Llega y engancha', short: 'Estrella', color: 'var(--pos)', tip: 'Alcance e interacción sobre la mediana. Es el contenido a repetir.' },
  wide: { label: 'Llega pero no engancha', short: 'Llega', color: 'var(--accent)', tip: 'Buen alcance, poca interacción. Ajustar el llamado a la acción o el cierre.' },
  niche: { label: 'Engancha a pocos', short: 'Potencial', color: 'var(--violet)', tip: 'Interacción alta con poco alcance. Candidato a impulsar con pauta o repetir en reel.' },
  low: { label: 'No funcionó', short: 'Bajo', color: 'var(--faint)', tip: 'Bajo en alcance e interacción. Revisar o dejar.' }
};

/* ============================================================
   Cabecera y portada
   ============================================================ */
function viewHeader(m) {
  const name = CONFIG.client?.name || 'Cliente';
  const logo = CONFIG.client?.logo;
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('') || '·';
  const live = m.d?.source === 'instagram';
  return `<header class="topbar">
    <div class="brand"><div class="mark serif">${logo ? `<img src="${esc(logo)}" alt="">` : esc(initials)}</div>
      <div style="display:flex;flex-direction:column;line-height:1.2"><span style="font-size:15px;font-weight:600">${esc(name)}</span><span class="lbl" style="font-size:10px">Reporte social mensual</span></div></div>
    <nav class="tabs" aria-label="Secciones">${[['act1', '01', 'Lo que pasó'], ['act2', '02', 'Por qué'], ['act3', '03', 'Qué hacer']].map(([id, n, l]) => `<button type="button" class="tab" data-act="go" data-v="${id}" aria-pressed="false"><span class="n">${n}</span>${l}</button>`).join('')}</nav>
    <div class="tools">
      <span class="status ${live ? 'live' : m.d ? 'warn' : ''}" title="${esc(state.note?.message || '')}"><span class="d"></span>${live ? '@' + esc(m.d.account?.username || '') : m.d ? 'Datos de ejemplo' : 'Cargando…'}</span>
      <select class="select" data-change="month" aria-label="Mes">${monthOptions().map((o) => `<option value="${o.k}" ${o.k === state.month ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>
      <button type="button" class="iconbtn" data-act="theme" aria-label="${state.theme === 'dark' ? 'Usar tema claro' : 'Usar tema oscuro'}">${state.theme === 'dark' ? IC.sun : IC.moon}</button>
      <button type="button" class="iconbtn serif" data-act="zoom" aria-label="Cambiar tamaño de texto" style="font-size:18px">Aa</button>
    </div>
  </header>`;
}

function viewCover(m) {
  const { r, T, P, d, sc, posts, prevPosts } = m;
  const dReach = delta(T.reach, P.reach);
  const rate = (t) => (t.reach ? ((t.total_interactions || 0) / t.reach) * 100 : null);
  let sentence = sc.summary ? esc(sc.summary) : '';
  if (!sentence && dReach.txt !== '—') sentence = `Llegamos a ${esc(dReach.txt.replace(/[+−]/, ''))} ${dReach.cls === 'pos' ? 'más' : 'menos'} personas que en ${esc(monthOnly(r.prevMonth))}, con ${F.int(posts.length)} publicaciones en el feed (antes ${F.int(prevPosts.length)}).`;
  const fol = d?.followers || {};
  const stat = (label, value, dl, spark, color) => `<div class="cstat rise"><span class="lbl">${label}</span><span class="num v">${value}</span>${deltaChip(dl)}${sparkSvg(spark, { w: 200, h: 40, stroke: color, fill: 'transparent', sw: 2, style: 'width:100%;height:40px;display:block;margin-top:auto' })}</div>`;
  return `<section class="cover">
    <div>
      <div class="lbl">Instagram · ${esc(monthLong(r.month))}${r.partial ? ' · mes en curso' : ''} · vs ${esc(monthOnly(r.prevMonth))}</div>
      <h1 class="serif">${esc(cap(monthOnly(r.month)))} en ${em('Instagram')}</h1>
      ${sentence ? `<p class="serif lead">${sentence}</p>` : ''}
    </div>
    <div class="cstats">
      ${stat('Alcance', F.short(T.reach), dReach, (d?.reachDaily || []).map((x) => x.value), 'var(--accent)')}
      ${stat('Tasa de interacción', F.pct(rate(T), 2), deltaPts(rate(T), rate(P)), posts.map((p) => p.er), 'var(--blue)')}
      ${stat('Seguidores netos', fol.delta == null ? '—' : (fol.delta >= 0 ? '+' : '−') + F.int(Math.abs(fol.delta)), { txt: F.int(fol.current ?? d?.account?.followers) + ' en total', cls: 'neu', arrow: '' }, (fol.series || []).map((x) => x.value), 'var(--coral)')}
    </div>
  </section>`;
}
const actIntro = (id, n, a, b, sub) => `<div class="intro" id="${id}"><div style="display:flex;align-items:flex-end;gap:18px"><span class="big">${n}</span><div><h2 class="serif">${a} ${em(b)}</h2><div class="muted" style="font-size:15px;margin-top:6px">${sub}</div></div></div></div>`;

/* ============================================================
   01 · Lo que pasó
   ============================================================ */
function dailyChart(m) {
  const { d, r, posts } = m;
  const series = d?.reachDaily || [];
  if (series.length < 2) return '<div class="empty">Instagram aún no entrega el alcance diario de este período.</div>';
  const W = 760, H = 250, L = 44, R = 12, Tp = 16, Bt = 30;
  const days = []; for (let x = parse(r.since); iso(x) <= r.until; x.setDate(x.getDate() + 1)) days.push(iso(x));
  const idx = Object.fromEntries(days.map((k, i) => [k, i]));
  const vals = series.filter((s) => idx[s.date] != null);
  const max = Math.max(1, ...vals.map((s) => s.value)) * 1.15;
  const X = (i) => L + (i * (W - L - R)) / Math.max(1, days.length - 1);
  const Y = (v) => Tp + (H - Tp - Bt) * (1 - v / max);
  const pts = vals.map((s) => [X(idx[s.date]), Y(s.value)]);
  const line = curvePath(pts);
  const valAt = Object.fromEntries(vals.map((s) => [s.date, s.value]));
  const ticks = [0, 0.5, 1].map((f) => max * f / 1.15);
  const pmax = Math.max(1, ...posts.map((p) => p.reach || 0));
  const marks = posts.filter((p) => idx[p.date] != null).map((p) => {
    const k = kindOf(p.kind), rr = 5 + 9 * Math.sqrt((p.reach || 0) / pmax);
    const y = Y(valAt[p.date] ?? 0);
    return `<g><line x1="${X(idx[p.date]).toFixed(1)}" x2="${X(idx[p.date]).toFixed(1)}" y1="${(y + rr).toFixed(1)}" y2="${H - Bt}" stroke="${k.color}" stroke-opacity=".35" stroke-dasharray="2 3"/><circle cx="${X(idx[p.date]).toFixed(1)}" cy="${y.toFixed(1)}" r="${rr.toFixed(1)}" fill="${k.color}" stroke="var(--surface)" stroke-width="2"><title>${esc(dayLabel(p.date))} · ${esc(k.one)} · ${esc(shortCaption(p, 60))} · ${F.int(p.reach)} de alcance</title></circle></g>`;
  }).join('');
  const step = days.length > 20 ? 5 : 2;
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block" role="img" aria-label="Alcance diario con las publicaciones del mes">
    ${ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" stroke="var(--grid)"/><text x="${L - 8}" y="${(Y(t) + 4).toFixed(1)}" text-anchor="end" class="ax">${F.short(t)}</text>`).join('')}
    <path d="${line}L${pts[pts.length - 1][0].toFixed(1)},${H - Bt}L${pts[0][0].toFixed(1)},${H - Bt}Z" fill="var(--accentSoft)"/>
    <path d="${line}" fill="none" stroke="var(--accent)" stroke-width="2.25" stroke-linecap="round"/>
    ${marks}
    ${days.map((k, i) => (i % step === 0 || i === days.length - 1 ? `<text x="${X(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" class="ax">${parse(k).getDate()}</text>` : '')).join('')}
  </svg>`;
}

function viewAct1(m) {
  const { T, P, posts, prevPosts, d, r } = m;
  const rate = (t) => (t.reach ? ((t.total_interactions || 0) / t.reach) * 100 : null);
  const rd = (d?.reachDaily || []).map((x) => x.value);
  const kp = `<section class="kpis kpis4">${[
    kpi('Alcance', F.int(T.reach), delta(T.reach, P.reach), F.int(P.reach), rd, 'Cuentas únicas que vieron algo de la marca en el mes.'),
    kpi('Visualizaciones', F.int(T.views), delta(T.views, P.views), F.int(P.views), posts.map((p) => p.views)),
    kpi('Cuentas que interactuaron', F.int(T.accounts_engaged), delta(T.accounts_engaged, P.accounts_engaged), F.int(P.accounts_engaged), posts.map((p) => p.interactions)),
    kpi('Interacciones', F.int(T.total_interactions), delta(T.total_interactions, P.total_interactions), F.int(P.total_interactions), posts.map((p) => p.interactions)),
    kpi('Tasa de interacción', F.pct(rate(T), 2), deltaPts(rate(T), rate(P)), F.pct(rate(P), 2), posts.map((p) => p.er), 'Interacciones ÷ alcance.'),
    kpi('Guardados', F.int(T.saves ?? sum(posts.map((p) => p.saved))), delta(T.saves, P.saves), F.int(P.saves), posts.map((p) => p.saved)),
    kpi('Compartidos', F.int(T.shares ?? sum(posts.map((p) => p.shares))), delta(T.shares, P.shares), F.int(P.shares), posts.map((p) => p.shares)),
    kpi('Clics en el perfil', F.int(T.profile_links_taps), delta(T.profile_links_taps, P.profile_links_taps), F.int(P.profile_links_taps), [])
  ].join('')}</section>`;

  // Ritmo de publicación por formato
  const kinds = ['reels', 'car', 'img'];
  const cnt = (list, k) => list.filter((p) => p.kind === k).length;
  const stories = d?.stories?.cur || [];
  const maxN = Math.max(1, ...kinds.map((k) => Math.max(cnt(posts, k), cnt(prevPosts, k))));
  const weeks = Math.max(1, r.days / 7);
  const cadence = card(4, head('Ritmo', `Cuánto ${em('publicamos')}`) + `
    <div style="display:flex;align-items:baseline;gap:10px"><span class="num" style="font-size:56px;font-weight:200;letter-spacing:-.05em;line-height:1">${F.int(posts.length)}</span><span class="muted" style="font-size:14px">publicaciones · ${F.dec(posts.length / weeks, 1)} por semana</span></div>
    <div style="display:flex;flex-direction:column;gap:12px">${kinds.map((k) => `<div style="display:grid;grid-template-columns:92px minmax(0,1fr) 54px;gap:10px;align-items:center;font-size:13px"><span style="display:flex;align-items:center;gap:6px"><span style="width:8px;height:8px;border-radius:9px;background:${kindOf(k).color}"></span>${kindOf(k).many}</span>
      <div style="display:flex;flex-direction:column;gap:3px"><div class="track"><div style="width:${((cnt(posts, k) / maxN) * 100).toFixed(0)}%;background:${kindOf(k).color}"></div></div><div class="track" style="height:4px"><div style="width:${((cnt(prevPosts, k) / maxN) * 100).toFixed(0)}%;background:var(--faint)"></div></div></div>
      <span class="num" style="text-align:right">${cnt(posts, k)} <span class="muted" style="font-size:11px">/ ${cnt(prevPosts, k)}</span></span></div>`).join('')}</div>
    <div class="muted" style="font-size:12px">Barra gruesa: ${esc(monthOnly(r.month))} · barra fina: ${esc(monthOnly(r.prevMonth))}${stories.length ? ` · además, ${F.int(stories.length)} stories registradas` : ''}.</div>`);
  const chart = card(8, head('Día a día', `El alcance y ${em('qué lo movió')}`, `<div class="legend">${['reels', 'car', 'img'].map((k) => `<span><i style="background:${kindOf(k).color}"></i>${kindOf(k).one}</span>`).join('')}<span class="muted">tamaño = alcance del post</span></div>`) + dailyChart(m));
  return kp + `<div class="grid12">${chart}${cadence}</div>`;
}

/* ============================================================
   02 · Por qué pasó
   ============================================================ */
function quadrantChart(m) {
  const { withReach, medReach, medEr } = m;
  const pts = withReach.filter((p) => p.er != null);
  if (pts.length < 3) return '<div class="empty">Se necesitan al menos 3 publicaciones con alcance para armar el mapa.</div>';
  const W = 640, H = 380, L = 48, R = 16, Tp = 16, Bt = 40;
  const lx = (v) => Math.log2(clamp(v, 0.2, 5));
  const xs = pts.map((p) => lx(p.vsMed));
  const x0 = Math.min(-1, ...xs) - 0.2, x1 = Math.max(1, ...xs) + 0.2;
  const ymax = Math.max(...pts.map((p) => p.er)) * 1.15 || 1;
  const X = (v) => L + ((lx(v) - x0) / (x1 - x0)) * (W - L - R);
  const Y = (v) => Tp + (H - Tp - Bt) * (1 - v / ymax);
  const cx = X(1), cy = Y(medEr);
  const zone = (x, y, w, h, q) => `<rect x="${x}" y="${y}" width="${Math.max(0, w)}" height="${Math.max(0, h)}" fill="${QUAD[q].color}" opacity=".07"/>`;
  const zlabel = (x, y, q, anchor) => `<text x="${x}" y="${y}" text-anchor="${anchor}" class="ql" fill="${QUAD[q].color}">${esc(QUAD[q].label)}</text>`;
  const pmax = Math.max(...pts.map((p) => p.reach));
  const dots = pts.slice().sort((a, b) => b.reach - a.reach).map((p) => {
    const k = kindOf(p.kind), rr = 6 + 10 * Math.sqrt(p.reach / pmax);
    const t = `${dayLabel(p.date)} · ${k.one}${p.pillar ? ' · ' + p.pillar : ''} — ${shortCaption(p, 60)} · ${F.int(p.reach)} de alcance · ${F.pct(p.er, 2)} interacción`;
    const c = `<circle cx="${X(p.vsMed).toFixed(1)}" cy="${Y(p.er).toFixed(1)}" r="${rr.toFixed(1)}" fill="${k.color}" fill-opacity=".85" stroke="var(--surface)" stroke-width="2"><title>${esc(t)}</title></circle>`;
    return p.permalink ? `<a href="${esc(p.permalink)}" target="_blank" rel="noopener">${c}</a>` : c;
  }).join('');
  const xt = [0.25, 0.5, 1, 2, 4].filter((v) => lx(v) >= x0 && lx(v) <= x1);
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block" role="img" aria-label="Mapa de publicaciones: alcance frente a tasa de interacción">
    ${zone(cx, Tp, W - R - cx, cy - Tp, 'star')}${zone(cx, cy, W - R - cx, H - Bt - cy, 'wide')}${zone(L, Tp, cx - L, cy - Tp, 'niche')}${zone(L, cy, cx - L, H - Bt - cy, 'low')}
    <line x1="${cx.toFixed(1)}" x2="${cx.toFixed(1)}" y1="${Tp}" y2="${H - Bt}" stroke="var(--faint)" stroke-dasharray="4 4"/>
    <line x1="${L}" x2="${W - R}" y1="${cy.toFixed(1)}" y2="${cy.toFixed(1)}" stroke="var(--faint)" stroke-dasharray="4 4"/>
    ${zlabel(W - R - 8, Tp + 16, 'star', 'end')}${zlabel(W - R - 8, H - Bt - 10, 'wide', 'end')}${zlabel(L + 8, Tp + 16, 'niche', 'start')}${zlabel(L + 8, H - Bt - 10, 'low', 'start')}
    ${xt.map((v) => `<text x="${X(v).toFixed(1)}" y="${H - Bt + 18}" text-anchor="middle" class="ax">${v === 1 ? 'mediana' : v < 1 ? '÷' + 1 / v : '×' + v}</text>`).join('')}
    <text x="${(W + L) / 2}" y="${H - 4}" text-anchor="middle" class="ax">alcance frente a la mediana del mes →</text>
    <text x="14" y="${(H - Bt) / 2}" text-anchor="middle" class="ax" transform="rotate(-90 14 ${(H - Bt) / 2})">tasa de interacción →</text>
    ${dots}
  </svg>`;
}

function viewQuadrant(m) {
  const { posts, medReach, medEr } = m;
  const groups = Object.keys(QUAD).map((q) => [q, posts.filter((p) => p.quad === q).sort((a, b) => b.reach - a.reach)]);
  const side = `<div style="display:flex;flex-direction:column;gap:10px">${groups.map(([q, list]) => `<div class="qrow" style="--qc:${QUAD[q].color}"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><span style="font-weight:600;font-size:14px">${esc(QUAD[q].label)}</span><span class="num" style="font-size:22px;font-weight:300">${list.length}</span></div><div class="muted" style="font-size:12px;line-height:1.4">${esc(QUAD[q].tip)}</div>${list.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">${list.slice(0, 5).map((p) => `<span title="${esc(shortCaption(p, 80))}">${thumbTile(p, 34, 9)}</span>`).join('')}</div>` : ''}</div>`).join('')}</div>`;
  const stars = groups[0][1], niche = groups[2][1];
  let txt = '';
  if (stars.length) txt += `${stars.length === 1 ? '1 publicación logró' : stars.length + ' publicaciones lograron'} llegar lejos y enganchar: ${esc(stars.map((p) => kindOf(p.kind).one.toLowerCase()).filter((v, i, a) => a.indexOf(v) === i).join(' y '))}.`;
  if (niche.length) txt += ` ${niche.length === 1 ? 'Hay 1 post' : 'Hay ' + niche.length + ' posts'} que engancharon a pocos: buenos candidatos para impulsar con pauta.`;
  return `<div class="grid12">${card(8, head('Mapa de contenido', `Qué ${em('llegó')} y qué ${em('enganchó')}`, `<span class="lbl">Mediana: ${F.int(medReach)} de alcance · ${F.pct(medEr, 2)} interacción</span>`) + quadrantChart(m) + insight(txt))}${card(4, head('Cuadrantes', `Cada post, ${em('en su lugar')}`) + side)}</div>`;
}

const SORTS = [['reach', 'Alcance'], ['er', 'Interacción'], ['saved', 'Guardados'], ['shares', 'Compartidos'], ['comments', 'Comentarios']];
function viewRanking(m) {
  const { posts, medReach } = m;
  if (!posts.length) return card(12, head('Publicaciones', `El ranking ${em('del mes')}`) + '<div class="empty">No hubo publicaciones en el feed este mes.</div>');
  const key = state.sort;
  const list = posts.slice().sort((a, b) => (b[key] ?? -1) - (a[key] ?? -1));
  const shown = state.showAll ? list : list.slice(0, 8);
  const maxR = Math.max(1, ...posts.map((p) => p.reach || 0));
  const medPos = medReach ? (medReach / maxR) * 100 : null;
  const th = (k, l) => `<th class="${key === k ? 'on' : ''}">${l}</th>`;
  const rows = shown.map((p, i) => `<tr>
    <td class="mono muted" style="width:28px">${i + 1}</td>
    <td style="width:64px">${p.permalink ? `<a href="${esc(p.permalink)}" target="_blank" rel="noopener" aria-label="Ver en Instagram">${thumbTile(p, 48, 12)}</a>` : thumbTile(p, 48, 12)}</td>
    <td style="min-width:220px"><div style="font-weight:500;line-height:1.3">${esc(shortCaption(p, 72))}</div><div class="mono muted" style="font-size:11px;margin-top:3px">${esc(dayLabel(p.date))} · ${esc(kindOf(p.kind).one)}${p.pillar ? ' · ' + esc(p.pillar) : ''}${p.quad ? ` · <span style="color:${QUAD[p.quad].color}">${esc(QUAD[p.quad].short)}</span>` : ''}</div></td>
    <td style="min-width:170px"><div style="display:flex;align-items:center;gap:10px"><div class="track" style="flex:1;position:relative;overflow:visible"><div style="width:${(((p.reach || 0) / maxR) * 100).toFixed(1)}%;background:${kindOf(p.kind).color}"></div>${medPos != null ? `<span class="medtick" style="left:${medPos.toFixed(1)}%" title="Mediana"></span>` : ''}</div><span class="num" style="width:52px;text-align:right">${F.short(p.reach)}</span></div></td>
    <td class="num ${key === 'er' ? 'b' : ''}">${F.pct(p.er, 2)}</td><td class="num ${key === 'saved' ? 'b' : ''}">${F.int(p.saved)}</td><td class="num ${key === 'shares' ? 'b' : ''}">${F.int(p.shares)}</td><td class="num ${key === 'comments' ? 'b' : ''}">${F.int(p.comments)}</td>
  </tr>`).join('');
  return card(12, head('Publicaciones', `El ranking ${em('del mes')}`, `<div class="seg" role="group" aria-label="Ordenar por">${SORTS.map(([k, l]) => `<button type="button" data-act="sort" data-v="${k}" aria-pressed="${key === k}">${l}</button>`).join('')}</div>`) + `
    <div style="overflow-x:auto"><table class="rank"><thead><tr><th></th><th></th><th>Publicación</th>${th('reach', 'Alcance <span class="muted">· línea = mediana</span>')}${th('er', 'Interacción')}${th('saved', 'Guardados')}${th('shares', 'Compartidos')}${th('comments', 'Coment.')}</tr></thead><tbody>${rows}</tbody></table></div>
    ${list.length > 8 ? `<button type="button" class="chip" data-act="showAll" style="align-self:center">${state.showAll ? 'Ver menos' : `Ver las ${list.length} publicaciones`}</button>` : ''}`);
}

const ACTIONS_IG = [['Alcance', 'reach', 'alcance'], ['Interacción %', 'er', 'tasa de interacción'], ['Guardados', 'saved', 'guardados'], ['Compartidos', 'shares', 'compartidos'], ['Comentarios', 'comments', 'comentarios'], ['Visualizaciones', 'views', 'visualizaciones']];
function viewMatrix(m) {
  const { posts } = m;
  const byKind = { reels: [], car: [], img: [] };
  for (const p of posts) (byKind[p.kind] || byKind.img).push(p);
  const kinds = Object.keys(byKind).filter((k) => byKind[k].length);
  if (!kinds.length) return '';
  const vals = kinds.map((k) => ACTIONS_IG.map(([, key]) => avg(byKind[k].map((x) => x[key]))));
  const colMax = ACTIONS_IG.map((_, j) => Math.max(0.0001, ...vals.map((v) => v[j] || 0)));
  const sel = clamp(Number(state.act) || 0, 0, ACTIONS_IG.length - 1);
  const fmt = (j, x) => (ACTIONS_IG[j][1] === 'er' ? F.pct(x, 2) : F.short(x));
  let grid = '<span></span>' + ACTIONS_IG.map(([l], j) => `<button type="button" data-act="act" data-v="${j}" aria-pressed="${j === sel}" class="mx-h mono">${l}</button>`).join('');
  kinds.forEach((k, i) => {
    const n = byKind[k].length;
    grid += `<span style="display:flex;flex-direction:column;justify-content:center"><span style="font-size:14px;font-weight:600;display:flex;align-items:center;gap:6px"><span style="width:8px;height:8px;border-radius:9px;background:${kindOf(k).color}"></span>${kindOf(k).many}</span><span class="mono muted" style="font-size:10px">${n} ${n === 1 ? 'post' : 'posts'}${n < 3 ? ' · muestra chica' : ''}</span></span>`;
    vals[i].forEach((x, j) => {
      if (x == null) { grid += '<div class="mx-c" style="background:var(--surface2);color:var(--faint)">—</div>'; return; }
      const pct = Math.round(8 + 82 * (x / colMax[j]));
      grid += `<div class="mx-c num" style="background:color-mix(in srgb, var(--accent) ${pct}%, var(--surface2));color:${pct > 55 ? 'var(--onAccent)' : 'var(--text)'};${j === sel ? 'box-shadow:0 0 0 2px var(--text) inset' : 'opacity:.5'}">${fmt(j, x)}</div>`;
    });
  });
  const rows = kinds.map((k, i) => [kindOf(k).many, vals[i][sel], byKind[k].length]).filter((x) => x[1] != null).sort((a, b) => b[1] - a[1]);
  let txt = '';
  if (rows.length > 1) { const ratio = rows[1][1] ? rows[0][1] / rows[1][1] : null; txt = `Para <strong>${ACTIONS_IG[sel][2]}</strong>, los ${rows[0][0].toLowerCase()} rinden ${ratio && ratio >= 1.05 ? F.dec(ratio, 1) + ' veces lo que rinden los ' + rows[1][0].toLowerCase() : 'parecido a los ' + rows[1][0].toLowerCase()} (${fmt(sel, rows[0][1])} por post)${rows[0][2] < 3 ? '. Ojo: son pocos posts, tómalo como hipótesis' : ''}.`; }
  return card(12, head('Formato × acción', `¿Qué formato genera ${em('qué acción')}?`, '<span class="lbl">Promedio por publicación · toca una acción</span>') + `<div style="overflow-x:auto"><div class="mx" style="grid-template-columns:150px repeat(${ACTIONS_IG.length},minmax(88px,1fr))">${grid}</div></div>` + insight(txt));
}

function viewPillars(m) {
  const { posts } = m;
  const tagged = posts.filter((p) => p.pillar && p.reach);
  if (tagged.length < 3) return '';
  const g = {};
  for (const p of tagged) (g[p.pillar] = g[p.pillar] || []).push(p);
  const rows = Object.entries(g).map(([k, l]) => ({ k, n: l.length, reach: avg(l.map((p) => p.reach)), er: avg(l.map((p) => p.er)), save: avg(l.map((p) => (p.reach ? (p.saved / p.reach) * 100 : null))) })).sort((a, b) => b.reach - a.reach);
  const maxR = Math.max(...rows.map((x) => x.reach));
  const top = rows[0], topEr = rows.slice().sort((a, b) => b.er - a.er)[0];
  return card(6, head('Pilares', `Qué ${em('temas')} funcionan`, '<span class="lbl">Clasificados con IA</span>') + `<div style="display:flex;flex-direction:column;gap:14px">${rows.map((x) => `<div style="display:flex;flex-direction:column;gap:5px"><div style="display:flex;justify-content:space-between;gap:8px;font-size:13px"><span style="font-weight:600">${esc(x.k)} <span class="mono muted" style="font-size:10px;font-weight:400">${x.n} ${x.n === 1 ? 'post' : 'posts'}</span></span><span class="num muted">${F.short(x.reach)} alc. · <strong style="color:var(--text);font-weight:600">${F.pct(x.er, 2)}</strong> int.</span></div><div class="track"><div style="width:${((x.reach / maxR) * 100).toFixed(0)}%;background:var(--accent)"></div></div></div>`).join('')}</div>` + insight(`<strong>${esc(top.k)}</strong> trae más alcance por post${topEr.k !== top.k ? `; <strong>${esc(topEr.k)}</strong> genera la interacción más alta (${F.pct(topEr.er, 2)})` : ' y también la mejor interacción'}.`));
}

function viewWhen(m) {
  const { posts, medReach } = m;
  const withR = posts.filter((p) => p.reach);
  if (withR.length < 4) return '';
  const cells = Array.from({ length: 7 }, () => [[], [], []]);
  for (const p of withR) cells[dowIdx(p.date)][slotOf(p.hour)].push(p.reach);
  const allAvg = cells.flat().map((c) => (c.length ? avg(c) : null));
  const max = Math.max(...allAvg.filter((x) => x != null));
  let best = null;
  cells.forEach((row, i) => row.forEach((c, j) => { const a = c.length ? avg(c) : null; if (a != null && (!best || a > best.a)) best = { i, j, a, n: c.length }; }));
  const grid = `<div class="when"><span></span>${SLOTS.map((s) => `<span class="lbl" style="text-align:center">${s}</span>`).join('')}${cells.map((row, i) => `<span class="mono muted" style="font-size:12px;display:flex;align-items:center">${DOW[i]}</span>${row.map((c) => { const a = c.length ? avg(c) : null; const pct = a == null ? 0 : Math.round(10 + 80 * (a / max)); return `<div class="wc num" title="${c.length ? c.length + (c.length === 1 ? ' post' : ' posts') + ' · alcance promedio ' + F.int(a) : 'Sin publicaciones'}" style="${a == null ? 'background:var(--surface2);color:var(--faint)' : `background:color-mix(in srgb, var(--accent) ${pct}%, var(--surface2));color:${pct > 55 ? 'var(--onAccent)' : 'var(--text)'}`}">${a == null ? '·' : F.short(a)}${c.length > 1 ? `<sup>${c.length}</sup>` : ''}</div>`; }).join('')}`).join('')}</div>`;
  const txt = best ? `El mejor espacio fue el <strong>${DOWL[best.i]} en la ${SLOTS[best.j].toLowerCase()}</strong> (${F.short(best.a)} de alcance promedio${medReach ? ', ' + F.dec(best.a / medReach, 1) + ' veces la mediana' : ''}).${best.n < 2 ? ' Con un solo post ahí, es una pista para probar, no una regla.' : ''}` : '';
  return card(6, head('Cuándo', `Días y ${em('horarios')}`, '<span class="lbl">Alcance promedio por post</span>') + grid + insight(txt));
}

function viewConversation(m) {
  const { sc, d } = m;
  const topics = (sc.commentTopics || []).filter((x) => Array.isArray(x) && x[0]);
  const tMax = Math.max(1, ...topics.map((x) => x[1] || 0));
  const topicsCard = topics.length ? card(6, head('Conversación', `¿De qué ${em('nos hablan')}?`, '<span class="lbl">Temas en comentarios</span>') + `<div style="display:flex;flex-direction:column;gap:12px">${topics.map(([l, v, tag]) => `<div style="display:grid;grid-template-columns:160px minmax(0,1fr) 44px;gap:10px;align-items:center;font-size:13px"><span class="ellipsis" style="${tag ? 'font-weight:600' : ''}">${esc(l)}</span><div class="track"><div style="width:${((v / tMax) * 100).toFixed(0)}%;background:${tag === 'neg' ? 'var(--neg)' : tag === 'hl' ? 'var(--accent)' : 'var(--blue)'}"></div></div><span class="num" style="text-align:right">${F.int(v)}%</span></div>`).join('')}</div>` + insight(sc.topicsNote ? esc(sc.topicsNote) : '')) : '';
  const stories = d?.stories?.cur || [];
  let storiesCard;
  if (stories.length) {
    const dayMap = {};
    for (const s of stories) (dayMap[s.date] = dayMap[s.date] || []).push(s);
    const pos = [];
    for (const list of Object.values(dayMap)) { list.sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp))); list.slice(0, 6).forEach((s, i) => { (pos[i] = pos[i] || []).push(s.reach || 0); }); }
    const curve = pos.filter((x) => x.length >= 2).map((x) => avg(x));
    const last = curve.length >= 2 && curve[0] ? Math.round((curve[curve.length - 1] / curve[0]) * 100) : null;
    storiesCard = card(topics.length ? 6 : 12, head('Stories', `La conversación ${em('diaria')}`) + `<div class="minis">${[['Publicadas', F.int(stories.length)], ['Días con stories', F.int(Object.keys(dayMap).length)], ['Alcance promedio', F.int(avg(stories.map((x) => x.reach)))], ['Respuestas', F.int(sum(stories.map((x) => x.replies)))]].map(([l, v]) => `<div><div class="lbl" style="font-size:10px">${l}</div><div class="num" style="font-size:24px;font-weight:300">${v}</div></div>`).join('')}</div>
      ${curve.length >= 2 ? `<div style="display:flex;align-items:flex-end;gap:8px;height:110px">${curve.map((v, i) => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;height:100%;justify-content:flex-end"><span class="num" style="font-size:11px">${Math.round((v / curve[0]) * 100)}%</span><div style="width:100%;border-radius:8px 8px 3px 3px;background:var(--violet);opacity:${(1 - i * 0.12).toFixed(2)};height:${((v / curve[0]) * 100).toFixed(0)}%"></div><span class="mono muted" style="font-size:10px">${i + 1}ª</span></div>`).join('')}</div>` : ''}` + insight(last != null ? `De quienes ven la primera story del día, ${last}% llega a la ${curve.length}ª.` : ''));
  } else {
    storiesCard = card(topics.length ? 6 : 12, head('Stories', `La conversación ${em('diaria')}`) + `<div class="empty">${d?.stories?.tracking ? 'No hay stories registradas en este mes.' : 'Para medir stories hay que conectar Upstash (Vercel → Storage): Instagram solo entrega sus métricas mientras están publicadas.'}</div>`);
  }
  return `<div class="grid12">${topicsCard}${storiesCard}</div>`;
}

function viewAudience(m) {
  const { d, sc } = m;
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
  if (cs.length > 5) countries.push(['Otros', (sum(cs.slice(5).map((x) => x[1])) / ct) * 100]);
  if (!ages.length && !countries.length) return card(12, head('Comunidad', `¿Quiénes ${em('nos siguen')}?`) + '<div class="empty">Instagram entrega la demografía solo a cuentas con 100 seguidores o más.</div>');
  let demoTxt = sc.demoInsight ? esc(sc.demoInsight) : '';
  if (!demoTxt && ages.length) { const top = ages.slice().sort((a, b) => b[1] - a[1])[0]; demoTxt = `${F.dec(top[1], 0)}% de la comunidad tiene entre ${esc(top[0].replace('–', ' y '))} años${countries[0] ? `, y ${F.dec(countries[0][1], 0)}% está en ${esc(countries[0][0])}` : ''}.`; }
  return card(12, head('Comunidad', `¿Quiénes ${em('nos siguen')}?`) + `<div class="demo">
    <div style="display:flex;flex-direction:column;gap:12px"><span class="lbl">Edad</span><div style="display:grid;grid-template-columns:repeat(${ages.length || 1},minmax(0,1fr));gap:10px;height:180px;align-items:end">${ages.map(([l, v]) => { const top = v === aMax; return `<div style="display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:6px;height:100%"><span class="num" style="font-size:13px;font-weight:600;${top ? 'color:var(--accent)' : ''}">${F.dec(v, 0)}%</span><div style="width:100%;border-radius:10px 10px 4px 4px;height:${((v / aMax) * 100).toFixed(1)}%;min-height:3px;background:${top ? 'var(--accent)' : 'var(--blue)'};opacity:${top ? 1 : 0.55}"></div><span class="mono muted" style="font-size:11px">${esc(l)}</span></div>`; }).join('')}</div></div>
    <div style="display:flex;flex-direction:column;gap:12px"><span class="lbl">Países</span>${countries.map(([n, v], i) => `<div style="display:grid;grid-template-columns:110px minmax(0,1fr) 44px;gap:10px;align-items:center;font-size:13px"><span class="ellipsis" style="${i === 0 ? 'font-weight:600' : 'color:var(--muted)'}">${esc(n)}</span><div class="track"><div style="width:${Math.max(1.5, (v / (countries[0][1] || 1)) * 100).toFixed(1)}%;background:${i === 0 ? 'var(--accent)' : 'var(--faint)'}"></div></div><span class="num" style="text-align:right">${F.dec(v, v < 1 ? 1 : 0)}%</span></div>`).join('')}</div>
    <div style="display:flex;flex-direction:column;gap:14px"><span class="lbl">Género</span>
      ${gen.length ? `<div style="display:flex;height:40px;gap:3px;border-radius:12px;overflow:hidden">${gen.map(([g, v]) => { const f = (v / gt) * 100; return `<div style="flex:${f.toFixed(1)} 1 0;min-width:0;background:${g === 'M' ? 'var(--blue)' : 'var(--coral)'};color:var(--ink);display:flex;align-items:center;padding:0 12px;font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden">${g === 'F' ? 'Mujeres' : g === 'M' ? 'Hombres' : 'Otro'} ${F.dec(f, 0)}%</div>`; }).join('')}</div>` : '<span class="muted" style="font-size:13px">Sin datos</span>'}
      ${demoTxt ? `<div style="margin-top:auto;padding:18px;border-radius:18px;background:var(--accentSoft)"><div class="lbl acc">Hallazgo</div><div class="serif" style="font-size:22px;line-height:1.15;margin-top:6px">${demoTxt}</div></div>` : ''}
    </div></div>`);
}

function viewConclusions(m) {
  const concl = (m.sc.conclusions || []).filter((x) => Array.isArray(x) && x[0]);
  if (!concl.length) return '';
  return `<section style="display:flex;flex-direction:column;gap:18px">${head('Aprendizajes', `Lo que nos dejó ${em(esc(monthOnly(m.r.month)))}`)}<div class="concl" style="grid-template-columns:repeat(${Math.min(3, concl.length)},minmax(0,1fr))">${concl.map(([t, dsc], i) => `<article class="card rise" style="padding:24px;gap:12px;border-radius:24px"><span class="mono" style="font-size:28px;color:var(--faint)">0${i + 1}</span><div class="serif" style="font-size:25px;line-height:1.12">${esc(t)}</div><div class="muted" style="font-size:14px">${esc(dsc || '')}</div></article>`).join('')}</div></section>`;
}

function viewAct2(m) {
  return viewQuadrant(m) + viewRanking(m) + `<div class="grid12">${viewMatrix(m)}</div>` + `<div class="grid12">${viewPillars(m)}${viewWhen(m)}</div>` + viewConversation(m) + `<div class="grid12">${viewAudience(m)}</div>` + viewConclusions(m);
}

/* ============================================================
   03 · Qué hacer
   ============================================================ */
function ideaCalendar(m, ideas) {
  const k = m.r.nextMonth;
  const [y, mo] = k.split('-').map(Number);
  const first = new Date(y, mo - 1, 1), last = new Date(y, mo, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const byDay = {};
  ideas.forEach((x, i) => { if (x.fecha?.startsWith(k)) (byDay[Number(x.fecha.slice(8, 10))] = byDay[Number(x.fecha.slice(8, 10))] || []).push([x, i]); });
  let cells = DOW.map((d) => `<span class="lbl cal-h">${d}</span>`).join('');
  for (let i = 0; i < lead; i++) cells += '<span class="cal-d off"></span>';
  for (let dd = 1; dd <= last; dd++) {
    const list = byDay[dd] || [];
    cells += `<div class="cal-d${list.length ? ' has' : ''}"><span class="mono cal-n">${dd}</span>${list.map(([x, i]) => `<button type="button" class="cal-i" data-act="idea" data-v="${i}" aria-pressed="${state.ideaSel === i}" style="--ic:${fmtColor(x.formato)}"><i></i><span>${esc(x.gancho)}</span></button>`).join('')}</div>`;
  }
  return `<div class="cal">${cells}</div>`;
}

function viewAct3(m) {
  const { B, sc, r, d } = m;
  if (r.partial) return `<div class="empty">El consejo se arma con el mes completo. Elige un mes cerrado en el selector de arriba.</div>`;
  if (!B || !((B.verdicts || []).length || (B.ideas || []).length)) {
    const st = state.brief[r.month]?.status;
    return `<div class="empty">${st === 'no_storage' ? 'Para guardar el brief mensual hay que conectar Upstash (Vercel → Storage).' : `El brief de ${esc(monthOnly(r.month))} se genera automáticamente entre el 1 y el 3 de ${esc(monthOnly(r.nextMonth))}. También puedes generarlo a mano (ver README).`}</div>`;
  }
  const VERD = [['repetir', 'Repetir', 'var(--pos)', 'Lo que funcionó'], ['ajustar', 'Ajustar', 'var(--accent)', 'Lo que puede rendir más'], ['dejar', 'Dejar', 'var(--neg)', 'Lo que no movió la aguja']];
  const cols = VERD.map(([k, l, c, s]) => [l, c, s, (B.verdicts || []).filter((v) => v.accion === k)]).filter((x) => x[3].length);
  const verd = `<div class="verdicts" style="grid-template-columns:repeat(${cols.length},minmax(0,1fr))">${cols.map(([l, c, s, list]) => `<div class="vcol" style="--vc:${c}"><div style="display:flex;align-items:center;gap:10px"><span class="vdot"></span><div><div class="serif" style="font-size:28px;line-height:1">${l}</div><div class="mono muted" style="font-size:11px">${s}</div></div><span class="num" style="margin-left:auto;font-size:28px;font-weight:200;color:var(--vc)">${list.length}</span></div>${list.map((v) => `<div class="vitem"><div style="font-size:14px;font-weight:500;line-height:1.35">${esc(v.texto)}</div><div class="muted" style="font-size:12px;line-height:1.4">${esc(v.evidencia)}</div></div>`).join('')}</div>`).join('')}</div>`;

  const recos = (sc.recos || []).filter((x) => Array.isArray(x) && x[2]);
  const mix = (sc.mix || []).filter((x) => Array.isArray(x) && x[1] > 0);
  const lines = recos.length ? `<div class="card rise" style="gap:22px"><div class="head"><div><div class="lbl">Líneas de contenido · ${esc(monthOnly(r.nextMonth))}</div><h3 class="serif">Qué ${em('publicar')} y cada cuánto</h3></div>
      ${mix.length ? `<div style="width:min(380px,100%);display:flex;flex-direction:column;gap:6px"><span class="lbl" style="font-size:10px">Mix sugerido del feed</span><div style="display:flex;height:30px;gap:3px;border-radius:9px;overflow:hidden;font-size:12px;font-weight:600">${mix.map(([l, v], i) => `<div style="flex:${v} 1 0;min-width:0;background:${fmtColor(l)};color:${i === 0 ? 'var(--onAccent)' : 'var(--ink)'};display:flex;align-items:center;padding:0 10px;white-space:nowrap;overflow:hidden">${esc(l)} ${F.int(v)}%</div>`).join('')}</div></div>` : ''}</div>
    <div class="lines" style="grid-template-columns:repeat(${Math.min(4, recos.length)},minmax(0,1fr))">${recos.map(([f, fr, t, dsc, g]) => `<article class="line"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span class="fpill" style="background:${fmtColor(f)}">${esc(f)}</span><span class="mono muted" style="font-size:11px">${esc(fr || '')}</span></div><div class="serif" style="font-size:24px;line-height:1.1">${esc(t)}</div><div class="muted" style="font-size:13px">${esc(dsc || '')}</div>${g ? `<div style="margin-top:auto;padding-top:10px;border-top:1px solid var(--border);font-size:12px"><span class="mono muted">OBJETIVO · </span><strong style="font-weight:600">${esc(g)}</strong></div>` : ''}</article>`).join('')}</div></div>` : '';

  const ideas = B.ideas || [];
  const sel = ideas[clamp(state.ideaSel, 0, ideas.length - 1)];
  const detail = sel ? `<div class="idea-d"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="mono" style="font-size:11px;padding:4px 9px;border-radius:999px;background:var(--surface2)">${sel.fecha ? esc(dayLabel(sel.fecha)) : 'Sin fecha'}</span><span class="fpill" style="background:${fmtColor(sel.formato)}">${esc(sel.formato)}</span><span class="mono muted" style="font-size:11px">${esc(sel.pilar)}</span><span class="mono muted" style="font-size:11px;margin-left:auto">${clamp(state.ideaSel, 0, ideas.length - 1) + 1} / ${ideas.length}</span></div>
      <div class="serif" style="font-size:32px;line-height:1.08">“${esc(sel.gancho)}”</div>
      <div class="copybox"><div class="lbl" style="font-size:10px;margin-bottom:6px">Copy</div>${esc(sel.copy)}</div>
      <div class="minis" style="grid-template-columns:1fr 1fr"><div><div class="lbl" style="font-size:10px">CTA</div><div style="font-size:14px;font-weight:500">${esc(sel.cta)}</div></div><div><div class="lbl" style="font-size:10px">Objetivo</div><div style="font-size:14px;font-weight:500">${esc(sel.objetivo)}</div></div></div>
      <div class="insight"><span class="lbl">Por qué</span>${esc(sel.porque)}</div>
      <div style="display:flex;gap:8px;margin-top:auto"><button type="button" class="chip" data-act="ideaNav" data-v="-1" aria-label="Idea anterior">←</button><button type="button" class="chip" data-act="ideaNav" data-v="1" aria-label="Idea siguiente">→</button><button type="button" class="chip" data-act="copyIdea" style="margin-left:auto;display:flex;align-items:center;gap:6px">${IC.copy}${state.copied === 'idea' ? 'Copiado' : 'Copiar idea'}</button></div></div>` : '';
  const plan = ideas.length ? `<div class="grid12">${card(7, head('Calendario', `${esc(cap(monthOnly(r.nextMonth)))} ${em('en ideas')}`, `<span class="lbl">${ideas.length} ideas listas · toca una</span>`) + ideaCalendar(m, ideas))}${card(5, detail, 'background:var(--panel)')}</div>` : '';
  return verd + lines + plan;
}

/* ============================================================
   Vista principal
   ============================================================ */
const PALETTES = { niebla: 't-niebla', lino: 't-lino', marfil: 't-marfil' };
const themeClass = () => (state.theme === 'dark' ? 't-grafito' : PALETTES[String(CONFIG.palette || 'niebla').toLowerCase()] || 't-niebla');

function view() {
  const m = model();
  const { r, B, d } = m;
  const body = !d ? '<div class="empty">Cargando Instagram…</div>' : `
    ${actIntro('act1', '01', 'Lo que', 'pasó', `El dato duro de ${esc(monthOnly(r.month))}, comparado con ${esc(monthOnly(r.prevMonth))}${r.partial ? ' (mismos días)' : ''}.`)}
    ${viewAct1(m)}
    ${actIntro('act2', '02', 'Por qué', 'pasó', 'Qué publicaciones, formatos, temas y horarios explican los números.')}
    ${viewAct2(m)}
    ${actIntro('act3', '03', 'Qué hacer en', esc(monthOnly(r.nextMonth)), 'El consejo para el community: qué repetir, qué cambiar y qué publicar.')}
    ${B && !r.partial ? `<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-top:-12px"><span class="mono muted" style="font-size:11px">${d.source === 'sample' ? 'Ejemplo' : 'Generado con IA'}${B.generatedAt && d.source !== 'sample' ? ' · ' + esc(dayLabel(B.generatedAt.slice(0, 10))) : ''}${B.basis?.posts ? ' · ' + F.int(B.basis.posts) + ' posts' : ''}${B.basis?.comments ? ' · ' + F.int(B.basis.comments) + ' comentarios analizados' : ''}</span><button type="button" class="chip" data-act="copyBrief" style="display:flex;align-items:center;gap:6px">${IC.copy}${state.copied === 'brief' ? 'Copiado' : 'Copiar brief completo'}</button></div>` : ''}
    ${viewAct3(m)}`;
  return `<div class="root ${themeClass()} ${state.animate ? 'animate' : ''}">
    <div class="wrap" style="zoom:${state.zoom}">
      ${viewHeader(m)}
      ${d ? viewCover(m) : ''}
      <div class="${state.loading ? 'loading' : ''}" style="display:flex;flex-direction:column;gap:28px" aria-busy="${!!state.loading}">${body}</div>
      <footer><span>Fuente: Instagram (API de Meta)${B ? ' · Lectura y consejo con IA sobre métricas calculadas' : ''}</span><span>${esc(CONFIG.client?.name || '')} · ${esc(monthLong(r.month))}</span></footer>
    </div>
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
  if (state.animate) { state.animate = false; setTimeout(() => document.querySelector('.root')?.classList.remove('animate'), 1200); }
  markActive();
}
function markActive() {
  if (typeof document === 'undefined') return;
  const ids = ['act1', 'act2', 'act3'];
  let cur = null;
  for (const id of ids) { const el = document.getElementById(id); if (el && el.getBoundingClientRect().top < 160) cur = id; }
  document.querySelectorAll('[data-act="go"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === cur)));
}

/* ============================================================
   Datos
   ============================================================ */
const cache = new Map();
let req = 0;
async function loadSocial() {
  const r = rangeOf(state.month);
  const k = [r.since, r.until].join('|');
  if (cache.has(k)) { Object.assign(state, cache.get(k)); render(); return; }
  const my = ++req;
  state.loading = true; render();
  let social, note = null;
  try {
    const res = await fetch(`/api/instagram?since=${r.since}&until=${r.until}&csince=${r.csince}&cuntil=${r.cuntil}`);
    const j = await res.json().catch(() => ({ error: 'bad_json', message: 'Respuesta no válida del servidor' }));
    if (!res.ok || j.error) throw Object.assign(new Error(j.message || 'Error ' + res.status), { kind: j.error });
    social = j;
  } catch (e) { social = sampleSocial(r); note = { kind: e.kind || 'network', message: e.message }; }
  if (my !== req) return;
  if (social.source === 'instagram' || note?.kind === 'not_configured') cache.set(k, { social, note });
  Object.assign(state, { social, note, loading: false, ideaSel: 0 });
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

function briefText() {
  const m = model();
  const { B, r } = m;
  if (!B) return '';
  const L = [`BRIEF DEL COMMUNITY · ${CONFIG.client?.name || ''} · ${cap(monthLong(r.nextMonth))}`];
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
const ideaText = (x, n) => [`${n ? n + '. ' : ''}${x.fecha ? dayLabel(x.fecha) + ' · ' : ''}${x.formato} · ${x.pilar}`, `Gancho: ${x.gancho}`, `Copy: ${x.copy}`, `CTA: ${x.cta}`, `Por qué: ${x.porque}`, `Objetivo: ${x.objetivo}`].join('\n');
async function copy(text, tag) {
  if (!text) return;
  try { await navigator.clipboard.writeText(text); state.copied = tag; render(); setTimeout(() => { state.copied = ''; render(); }, 1800); } catch { /* sin portapapeles */ }
}

const ACTIONS = {
  theme: () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; LS.set('theme', state.theme); render(); },
  zoom: () => { state.zoom = ZOOMS[(ZOOMS.indexOf(state.zoom) + 1) % ZOOMS.length]; LS.set('zoom', state.zoom); render(); },
  month: (v) => { state.month = v; state.showAll = false; state.animate = true; reloadData(); },
  go: (v) => document.getElementById(v)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
  sort: (v) => { state.sort = v; render(); },
  showAll: () => { state.showAll = !state.showAll; render(); },
  act: (v) => { state.act = Number(v); render(); },
  idea: (v) => { state.ideaSel = Number(v); render(); },
  ideaNav: (v) => { const n = (model().B?.ideas || []).length; if (n) { state.ideaSel = (state.ideaSel + Number(v) + n) % n; render(); } },
  copyIdea: () => { const B = model().B; const x = B?.ideas?.[state.ideaSel]; if (x) copy(ideaText(x), 'idea'); },
  copyBrief: () => copy(briefText(), 'brief')
};

if (typeof document !== 'undefined') {
  if (!ZOOMS.includes(state.zoom)) state.zoom = 1;
  document.addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); if (el && ACTIONS[el.dataset.act]) { e.preventDefault(); ACTIONS[el.dataset.act](el.dataset.v); } });
  document.addEventListener('change', (e) => { const el = e.target.closest('[data-change]'); if (el && ACTIONS[el.dataset.change]) ACTIONS[el.dataset.change](el.value); });
  window.addEventListener('scroll', () => requestAnimationFrame(markActive), { passive: true });
  (async () => {
    try { const r = await fetch('/config.json', { cache: 'no-cache' }); if (r.ok) CONFIG = { ...CONFIG, ...(await r.json()) }; } catch { /* valores por defecto */ }
    document.title = 'Reporte social · ' + (CONFIG.client?.name || '');
    render();
    reloadData();
  })();
}

export { view, state, rangeOf, model, briefText };
