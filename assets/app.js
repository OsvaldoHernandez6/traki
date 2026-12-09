import { sampleSocial, sampleBrief } from './sample-data.js';

/* ------------------------------------------------------------
   Utilidades
   ------------------------------------------------------------ */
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
const hash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };

function delta(cur, prev) {
  if (cur == null || prev == null || !prev || isNaN(cur)) return { txt: '—', cls: '' };
  const d = (cur - prev) / Math.abs(prev);
  return { txt: (d >= 0 ? '+' : '−') + F.dec(Math.abs(d * 100), 0) + '%', cls: Math.abs(d) < 0.005 ? '' : d > 0 ? 'pos' : 'neg' };
}
const deltaPts = (cur, prev) => {
  if (cur == null || prev == null) return { txt: '—', cls: '' };
  const d = cur - prev;
  return { txt: (d >= 0 ? '+' : '−') + F.dec(Math.abs(d), 1) + ' pts', cls: Math.abs(d) < 0.05 ? '' : d > 0 ? 'pos' : 'neg' };
};
const dspan = (dl) => `<span class="dl ${dl.cls}">${esc(dl.txt)}</span>`;

/* ------------------------------------------------------------
   Fechas
   ------------------------------------------------------------ */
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
const SLOTS = ['Mañana', 'Tarde', 'Noche'];
const slotOf = (h) => (h < 12 ? 0 : h < 18 ? 1 : 2);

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
const MONTHS_BACK = 6;
const thisMonth = () => monthKey(new Date());
const minMonth = () => shiftMonth(thisMonth(), -MONTHS_BACK);

/* ------------------------------------------------------------
   Estado
   ------------------------------------------------------------ */
const VIEWS = [['resumen', 'Resumen del mes'], ['publicaciones', 'Publicaciones del mes'], ['comunidad', 'Tu comunidad'], ['plan', 'Plan']];
const hashView = () => { const h = typeof location !== 'undefined' ? location.hash.slice(1) : ''; return VIEWS.some(([v]) => v === h) ? h : 'resumen'; };
const state = {
  theme: LS.get('theme', (typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light'),
  month: shiftMonth(thisMonth(), -1),
  view: hashView(),
  social: null, note: null, loading: false, brief: {},
  metric: 'reach', filter: 'all', find: null, sort: 'date',
  post: null, slide: 0, idea: null, ideaMode: 'cal', copied: ''
};

/* ------------------------------------------------------------
   Íconos (funcionales)
   ------------------------------------------------------------ */
const svg = (d, size = 16, sw = 1.8, fill = 'none') => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="${fill === 'none' ? 'currentColor' : 'none'}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  reel: svg('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M3 8h18M8.5 3l3 5M14.5 3l3 5"/><path d="M10 11.5v6l5-3z" fill="currentColor" stroke="none"/>', 18),
  car: svg('<rect x="7" y="3" width="14" height="14" rx="2.5"/><path d="M3 7v12a2 2 0 0 0 2 2h12"/>', 18),
  img: svg('<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="1.6"/><path d="M21 15l-5-5L5 21"/>', 18),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', 18),
  moon: svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>', 18),
  left: svg('<path d="M15 6l-6 6 6 6"/>', 20, 2), right: svg('<path d="M9 6l6 6-6 6"/>', 20, 2),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 22, 2),
  ext: svg('<path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>', 14, 2),
  copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/>', 15),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 15, 2.2),
  down: svg('<path d="M6 9l6 6 6-6"/>', 14, 2),
  arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>', 15, 2)
};
const NAV_IC = {
  resumen: svg('<path d="M4 20V4M4 20h16"/><path d="M8 15l4-4 3 3 5-6"/>', 18),
  publicaciones: svg('<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>', 18),
  comunidad: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/><circle cx="12" cy="8" r="0"/><path d="M4 21a8 8 0 0 1 16 0"/>', 18),
  plan: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', 18)
};
const KIND = {
  reels: { one: 'Reel', many: 'Reels', icon: IC.reel },
  car: { one: 'Carrusel', many: 'Carruseles', icon: IC.car },
  img: { one: 'Imagen', many: 'Imágenes', icon: IC.img },
  sto: { one: 'Story', many: 'Stories', icon: IC.img }
};
const kindOf = (k) => KIND[k] || KIND.img;
const kindFromLabel = (f) => { const s = String(f || '').toLowerCase(); return s.startsWith('reel') ? 'reels' : s.startsWith('carr') ? 'car' : s.startsWith('stor') ? 'sto' : 'img'; };
const shortCaption = (p, n = 70) => { const c = (p.caption || '').replace(/\s+/g, ' ').trim(); return c ? (c.length > n ? c.slice(0, n - 1) + '…' : c) : kindOf(p.kind).one + ' del ' + dayLabel(p.date); };
const COUNTRY = (() => { try { const dn = new Intl.DisplayNames(['es'], { type: 'region' }); return (c) => { try { return dn.of(c) || c; } catch { return c; } }; } catch { return (c) => c; } })();

// Portada: la imagen real; sin imagen, un bloque de color sobrio con el texto del post.
const TONES = ['#C9B8A8', '#8C7A6B', '#E9DDCF', '#5E4B3C', '#B4A28F', '#D8CBBE', '#7D8B83', '#A9B5AE', '#3F3A36', '#CDBFAE'];
const DARK_TONES = ['#8C7A6B', '#5E4B3C', '#7D8B83', '#3F3A36'];
function media(p, { text = true } = {}) {
  if (p.thumb) return `<img src="${esc(p.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">`;
  const tone = TONES[hash(p.id || p.gancho || '') % TONES.length];
  return `<div class="ph" style="background:${tone};color:${DARK_TONES.includes(tone) ? '#fff' : '#1b1b1b'}">${text ? `<span>${esc(p.caption ? shortCaption(p, 90) : p.gancho || '')}</span>` : ''}</div>`;
}

/* ------------------------------------------------------------
   Modelo
   ------------------------------------------------------------ */
const METRICS = [['reach', 'Alcance', (v) => F.short(v)], ['er', 'Interacción', (v) => F.pct(v, 1)], ['saved', 'Guardados', (v) => F.int(v)], ['shares', 'Compartidos', (v) => F.int(v)], ['comments', 'Comentarios', (v) => F.int(v)]];
const metricOf = (k) => METRICS.find((x) => x[0] === k) || METRICS[0];
const QUAD = {
  star: { label: 'Alcance e interacción sobre la mediana', act: 'Repetir' },
  wide: { label: 'Buen alcance, poca interacción', act: 'Mejorar el cierre o el CTA' },
  niche: { label: 'Mucha interacción, poco alcance', act: 'Candidato a impulsar con pauta' },
  low: { label: 'Bajo la mediana en alcance e interacción', act: 'Revisar antes de repetir' }
};
const FIND = { funciono: ['Funcionó', 'pos'], no_funciono: ['No funcionó', 'neg'], oportunidad: ['Oportunidad', 'opp'] };

function model() {
  const d = state.social;
  const r = rangeOf(state.month);
  const B = !r.partial ? (d?.source === 'sample' ? sampleBrief(r) : state.brief[r.month]?.brief) : null;
  const sc = { ...(CONFIG.social?.default || {}), ...(B?.social || {}), ...(CONFIG.social?.[r.month] || {}) };
  const tags = Object.fromEntries((B?.postTags || []).map((t) => [t.id, t]));
  const posts = (d?.posts?.cur || []).map((p) => ({ ...p, er: er(p), pillar: tags[p.id]?.pilar || null, hook: tags[p.id]?.gancho || null, aiNote: tags[p.id]?.nota || '', hour: p.hour ?? localHour(p.timestamp) }))
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.timestamp).localeCompare(String(a.timestamp)));
  const prevPosts = (d?.posts?.prev || []).map((p) => ({ ...p, er: er(p) }));
  const withReach = posts.filter((p) => p.reach);
  const medReach = median(withReach.map((p) => p.reach));
  const medEr = median(withReach.map((p) => p.er));
  const med = Object.fromEntries([...METRICS.map(([k]) => k), 'likes', 'views'].map((k) => [k, median(posts.map((p) => p[k]))]));
  for (const p of posts) p.quad = p.reach == null || p.er == null || medReach == null ? null : (p.reach >= medReach ? (p.er >= medEr ? 'star' : 'wide') : (p.er >= medEr ? 'niche' : 'low'));
  const m = { d, r, B, sc, posts, prevPosts, withReach, medReach, medEr, med, T: d?.totals?.cur || {}, P: d?.totals?.prev || {}, handle: d?.account?.username || '' };
  m.findings = (B?.findings?.length ? B.findings : autoFindings(m)).slice(0, 4);
  return m;
}

function autoFindings(m) {
  const out = [];
  const { withReach, medReach, posts } = m;
  if (!withReach.length) return out;
  const top = withReach.slice().sort((a, b) => b.reach - a.reach)[0];
  if (top && medReach) out.push({ tipo: 'funciono', titulo: `El ${kindOf(top.kind).one.toLowerCase()} del ${dayLabel(top.date)} fue el de mayor alcance`, cifra: F.dec(top.reach / medReach, 1) + '×', dato: `${F.int(top.reach)} de alcance, ${F.dec(top.reach / medReach, 1)} veces la mediana del mes.`, implicancia: '', posts: [top.id] });
  const g = {};
  for (const p of withReach) (g[p.kind] = g[p.kind] || []).push(p);
  const fr = Object.entries(g).map(([k, l]) => [k, avg(l.map((p) => p.reach)), l]).sort((a, b) => b[1] - a[1]);
  if (fr.length > 1) {
    const [bk, bv, bl] = fr[0], [wk, wv] = fr[fr.length - 1];
    out.push({ tipo: 'oportunidad', titulo: `${kindOf(bk).many} alcanzan más que ${kindOf(wk).many.toLowerCase()}`, cifra: F.dec(bv / wv, 1) + '×', dato: `${kindOf(bk).many}: ${F.int(bv)} de alcance promedio. ${kindOf(wk).many}: ${F.int(wv)}.${bl.length < 3 ? ' Son pocos posts.' : ''}`, implicancia: '', posts: bl.slice().sort((a, b) => b.reach - a.reach).slice(0, 3).map((p) => p.id) });
  }
  const low = posts.filter((p) => p.quad === 'low').sort((a, b) => a.reach - b.reach);
  if (low.length) out.push({ tipo: 'no_funciono', titulo: `${low.length} ${low.length === 1 ? 'post quedó' : 'posts quedaron'} bajo la mediana en alcance e interacción`, cifra: String(low.length), dato: `El más bajo llegó a ${F.int(low[0].reach)} cuentas.`, implicancia: '', posts: low.slice(0, 3).map((p) => p.id) });
  return out;
}
const vsMed = (m, p, k) => (p[k] != null && m.med[k] ? p[k] / m.med[k] : null);

/* ------------------------------------------------------------
   Menú lateral
   ------------------------------------------------------------ */
function viewSide(m) {
  const prod = CONFIG.product || {};
  const name = CONFIG.client?.name || 'Cliente';
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('') || '·';
  const live = m.d?.source === 'instagram';
  const canPrev = state.month > minMonth(), canNext = state.month < thisMonth();
  const ideas = m.B?.ideas?.length || 0;
  const label = (v, l) => (v === 'plan' ? 'Plan de ' + monthOnly(m.r.nextMonth) : l);
  const badge = (v) => (v === 'publicaciones' && m.posts.length ? m.posts.length : v === 'plan' && ideas ? ideas : '');
  return `<aside class="side"><div class="side-in">
    <div class="brand">${prod.logo ? `<img src="${esc(prod.logo)}" alt="${esc(prod.name || '')}">` : `<span>${esc(prod.name || 'Social Brief')}<i class="bdot"></i></span>`}<small>/ instagram</small></div>
    <div class="acct"><span class="av">${CONFIG.client?.logo ? `<img src="${esc(CONFIG.client.logo)}" alt="">` : esc(initials)}</span><span class="acct-t"><b>${esc(name)}</b><small><i class="${live ? 'on' : ''}"></i>${live ? 'En vivo · @' + esc(m.handle) : m.d ? 'Datos de ejemplo' : 'Conectando'}</small></span></div>
    <div class="mnav" aria-label="Mes"><button type="button" class="ib" data-act="month" data-v="-1" ${canPrev ? '' : 'disabled'} aria-label="Mes anterior">${IC.left}</button><span class="mlabel">${esc(cap(monthLong(state.month)))}${m.r.partial ? '<small>en curso</small>' : ''}</span><button type="button" class="ib" data-act="month" data-v="1" ${canNext ? '' : 'disabled'} aria-label="Mes siguiente">${IC.right}</button></div>
    <nav class="snav" aria-label="Secciones">${VIEWS.map(([v, l]) => `<a href="#${v}" aria-current="${state.view === v ? 'page' : 'false'}">${NAV_IC[v]}<span>${esc(label(v, l))}</span>${badge(v) ? `<small>${badge(v)}</small>` : ''}</a>`).join('')}</nav>
    <div class="side-f"><button type="button" class="sbtn" data-act="theme">${state.theme === 'dark' ? IC.sun : IC.moon}<span>${state.theme === 'dark' ? 'Tema claro' : 'Tema oscuro'}</span></button></div>
  </div></aside>`;
}

/* ------------------------------------------------------------
   Resumen (vista principal): titular, aprendizajes, gráficos
   ------------------------------------------------------------ */
const TONE_VAR = { pos: 'var(--g)', neg: 'var(--c)', opp: 'var(--s)' };
const markHead = (h) => { const x = String(h).match(/^(.{12,90}?)\s*([;:—])\s*(.+)$/); return x ? `<mark>${esc(x[1])}</mark>${x[2] === '—' ? ' —' : esc(x[2])} ${esc(x[3])}` : esc(h); };
const guessMetric = (f) => { const s = `${f.titulo} ${f.dato}`.toLowerCase(); const hits = [['reach', /alcan/], ['saved', /guard/], ['shares', /compart/], ['comments', /coment|conversa/], ['er', /interacc/]].map(([k, re]) => [k, s.search(re)]).filter(([, i]) => i >= 0).sort((a, b) => a[1] - b[1]); return hits[0]?.[0] || 'reach'; };

function learnChart(m, f, ids, tone) {
  const [mk, ml, mf] = metricOf(guessMetric(f));
  const ps = m.posts.filter((p) => p[mk] != null).sort((a, b) => b[mk] - a[mk]);
  if (ps.length < 3 || !ps.some((p) => ids.has(p.id))) return '';
  const W = 460, H = 170, T = 22, B = 8, gap = 4, PX = 16;
  const max = Math.max(...ps.map((p) => p[mk])) || 1;
  const bw = (W - 2 * PX - gap * (ps.length - 1)) / ps.length;
  const Y = (v) => T + (H - T - B) * (1 - v / max);
  const med = m.med[mk];
  const col = TONE_VAR[tone] || 'var(--accent)';
  const bars = ps.map((p, i) => {
    const x = PX + i * (bw + gap), y = Y(p[mk]), on = ids.has(p.id);
    return `<g class="bar-g" data-act="post" data-v="${esc(p.id)}"><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - B - y).toFixed(1)}" rx="3" fill="${on ? col : 'var(--bar)'}"/>${on ? `<text x="${(x + bw / 2).toFixed(1)}" y="${(y - 6).toFixed(1)}" text-anchor="middle" class="bv">${mf(p[mk])}</text>` : ''}<title>${esc(kindOf(p.kind).one + ' del ' + dayLabel(p.date) + ': ' + mf(p[mk]) + ' de ' + ml.toLowerCase())}</title></g>`;
  }).join('');
  const medLine = med ? `<line x1="0" x2="${W}" y1="${Y(med).toFixed(1)}" y2="${Y(med).toFixed(1)}" class="medl"/>` : '';
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(ml)} de cada post del mes">${bars}${medLine}<line x1="0" x2="${W}" y1="${H - B}" y2="${H - B}" stroke="var(--line)"/></svg>
    <p class="l-cap"><span><i style="background:${col}"></i>Posts de este aprendizaje</span><span><i class="dash"></i>Mediana ${esc(mf(med))}</span><span class="mut">${esc(ml)} por post, de mayor a menor</span></p>`;
}

function learnCard(m, f, i) {
  const [lbl, tone] = FIND[f.tipo] || FIND.oportunidad;
  const ids = new Set(f.posts || []);
  const chart = ids.size ? learnChart(m, f, ids, tone) : '';
  return `<article class="learn ${tone}">
    <div class="l-txt">
      <p class="l-tag"><i></i>${lbl}</p>
      ${f.cifra ? `<p class="l-num">${esc(f.cifra)}</p>` : ''}
      <h3>${esc(f.titulo)}</h3>
      <p class="l-dato">${esc(f.dato)}</p>
      ${f.implicancia ? `<p class="l-imp"><b>Qué hacer</b>${esc(f.implicancia)}</p>` : ''}
      ${ids.size ? `<button type="button" class="lnk" data-act="goFind" data-v="${i}">Ver ${ids.size === 1 ? 'el post' : `los ${ids.size} posts`} ${IC.arrow}</button>` : ''}
    </div>
    ${chart ? `<div class="l-chart">${chart}</div>` : ''}
  </article>`;
}

function scatterChart(m) {
  const ps = m.posts.filter((p) => p.reach && p.er != null);
  if (ps.length < 3) return '<p class="empty">Faltan posts con métricas para este gráfico.</p>';
  const W = 480, H = 300, L = 44, R = 12, T = 14, B = 30;
  const xmax = Math.max(...ps.map((p) => p.reach)) * 1.08, ymax = Math.max(...ps.map((p) => p.er)) * 1.15;
  const X = (v) => L + (W - L - R) * (v / xmax), Y = (v) => T + (H - T - B) * (1 - v / ymax);
  const mx = X(m.medReach), my = Y(m.medEr);
  const C = { star: 'var(--g)', low: 'var(--c)', niche: 'var(--s)', wide: 'var(--l)' };
  const q = (x, y, anchor, t) => `<text x="${x}" y="${y}" text-anchor="${anchor}" class="ql">${t}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Alcance contra interacción de cada post">
    ${[0.5, 1].map((f) => `<text x="${L - 6}" y="${(Y((ymax / 1.15) * f) + 4).toFixed(1)}" text-anchor="end" class="ax">${F.pct((ymax / 1.15) * f, 0)}</text>`).join('')}
    ${[0.5, 1].map((f) => `<text x="${X((xmax / 1.08) * f).toFixed(1)}" y="${H - 8}" text-anchor="middle" class="ax">${F.short((xmax / 1.08) * f)}</text>`).join('')}
    <line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="var(--line)"/><line x1="${L}" x2="${L}" y1="${T}" y2="${H - B}" stroke="var(--line)"/>
    <line x1="${mx.toFixed(1)}" x2="${mx.toFixed(1)}" y1="${T}" y2="${H - B}" class="medl"/><line x1="${L}" x2="${W - R}" y1="${my.toFixed(1)}" y2="${my.toFixed(1)}" class="medl"/>
    ${q(W - R - 4, T + 12, 'end', 'Repetir')}${q(L + 8, T + 12, 'start', 'Impulsar con pauta')}${q(W - R - 4, H - B - 8, 'end', 'Mejorar el cierre')}${q(L + 8, H - B - 8, 'start', 'Revisar')}
    ${ps.map((p) => `<g class="dot" data-act="post" data-v="${esc(p.id)}"><circle cx="${X(p.reach).toFixed(1)}" cy="${Y(p.er).toFixed(1)}" r="7" fill="${C[p.quad] || 'var(--mut)'}" stroke="var(--bg)" stroke-width="2"/><title>${esc(shortCaption(p, 50))} · ${F.int(p.reach)} de alcance · ${F.pct(p.er, 1)} de interacción</title></g>`).join('')}
  </svg>
  <p class="l-cap"><span class="mut">Horizontal: alcance. Vertical: interacción. Las líneas son la mediana del mes. Toca un punto para ver el post.</span></p>`;
}

function formatChart(m) {
  const g = {};
  for (const p of m.posts.filter((x) => x.reach)) (g[p.kind] = g[p.kind] || []).push(p);
  const rows = Object.entries(g).map(([k, l]) => [k, l.length, avg(l.map((p) => p.reach)), avg(l.map((p) => p.er)), avg(l.map((p) => p.saved))]).sort((a, b) => b[2] - a[2]);
  if (!rows.length) return '<p class="empty">Sin posts este mes.</p>';
  const max = rows[0][2] || 1;
  return `<div class="fbars">${rows.map(([k, n, rr, e, s], i) => `<div class="fb">
      <div class="fb-h"><span>${kindOf(k).icon}<b>${kindOf(k).many}</b><small>${n} ${n === 1 ? 'post' : 'posts'}</small></span><strong>${F.short(rr)}</strong></div>
      <div class="fb-bar"><i style="width:${((rr / max) * 100).toFixed(1)}%;${i === 0 ? 'background:var(--g)' : ''}"></i></div>
      <p class="fb-s">${F.pct(e, 1)} de interacción · ${F.dec(s, 0)} guardados promedio</p>
    </div>`).join('')}</div>`;
}

function viewResumen(m) {
  const { r, T, P, d, sc, B, posts, prevPosts, findings } = m;
  const rate = (t) => (t.reach ? ((t.total_interactions || 0) / t.reach) * 100 : null);
  const fol = d?.followers || {};
  const dReach = delta(T.reach, P.reach);
  let headline = B?.headline || sc.summary || '';
  if (!headline && dReach.txt !== '—') headline = `El alcance ${dReach.cls === 'pos' ? 'subió' : 'bajó'} ${dReach.txt.replace(/[+−]/, '')} frente a ${monthOnly(r.prevMonth)}.`;
  const lede = B?.headline && sc.summary && sc.summary !== B.headline ? sc.summary : '';

  const hero = `<section class="hero">
    <p class="kick"><span class="tag">/ resumen del mes</span><span class="mono">${esc(monthLong(r.month).toUpperCase())}${r.partial ? ' · HASTA HOY' : ''} · VS ${esc(monthOnly(r.prevMonth).toUpperCase())}</span></p>
    <h1>${headline ? markHead(headline) : 'Todavía no hay datos suficientes para este mes.'}</h1>
    ${lede ? `<p class="lede">${esc(lede)}</p>` : ''}
    <dl class="nums">
      <div><dt>Alcance</dt><dd>${F.short(T.reach)}</dd><span>${dspan(dReach)} vs ${esc(MES[Number(r.prevMonth.slice(5)) - 1])}</span></div>
      <div><dt>Interacción</dt><dd>${F.pct(rate(T), 1)}</dd><span>${dspan(deltaPts(rate(T), rate(P)))}</span></div>
      <div><dt>Seguidores</dt><dd>${fol.delta == null ? F.short(fol.current ?? d?.account?.followers) : (fol.delta >= 0 ? '+' : '−') + F.int(Math.abs(fol.delta))}</dd><span class="dl">${fol.delta == null ? '' : F.short(fol.current ?? d?.account?.followers) + ' en total'}</span></div>
      <div><dt>Posts</dt><dd>${F.int(posts.length)}</dd><span class="dl">${F.int(prevPosts.length)} en ${esc(MES[Number(r.prevMonth.slice(5)) - 1])}</span></div>
    </dl>
  </section>`;

  const learns = findings.length ? `<section class="sec">
    <div class="sec-h"><span class="tag">/ aprendizajes</span><h2>Lo que dejó el mes</h2><p class="sub">Cada uno con los posts que lo explican.</p></div>
    <div class="learns">${findings.map((f, i) => learnCard(m, f, i)).join('')}</div>
  </section>` : '';

  const charts = `<section class="sec">
    <div class="sec-h"><span class="tag">/ datos</span><h2>El mes en gráficos</h2></div>
    <div class="charts">
      <figure class="card wide"><figcaption><h3>Alcance diario</h3><p class="sub">Verde: días con publicación en el feed.</p></figcaption>${dailyChart(m)}</figure>
      <figure class="card"><figcaption><h3>Qué funcionó, post a post</h3><p class="sub">Alcance contra interacción.</p></figcaption>${scatterChart(m)}</figure>
      <figure class="card"><figcaption><h3>Por formato</h3><p class="sub">Alcance promedio por publicación.</p></figcaption>${formatChart(m)}</figure>
    </div>
  </section>`;
  return hero + learns + charts;
}

/* ------------------------------------------------------------
   Posts
   ------------------------------------------------------------ */
function viewPosts(m) {
  const { r, posts, findings } = m;
  const fsel = state.find != null && findings[state.find] ? state.find : null;
  const head = `<div class="page-h"><div><span class="tag">/ publicaciones</span><h1>Publicaciones del mes</h1><p class="sub">${F.int(posts.length)} publicaciones en el feed · ${esc(cap(monthLong(r.month)))}</p></div></div>`;
  const fbar = fsel != null ? (() => { const f = findings[fsel]; const [lbl, tone] = FIND[f.tipo] || FIND.oportunidad; return `<div class="fbar ${tone}"><p><b>${lbl}</b>${esc(f.titulo)}</p><button type="button" class="btn ghost" data-act="find" data-v="${fsel}">${IC.close.replace('width="22" height="22"', 'width="14" height="14"')}Ver todos</button></div>`; })() : '';

  const [mk, ml, mf] = metricOf(state.metric);
  const counts = { all: posts.length, star: posts.filter((p) => p.quad === 'star').length, low: posts.filter((p) => p.quad === 'low').length, reels: posts.filter((p) => p.kind === 'reels').length, car: posts.filter((p) => p.kind === 'car').length, img: posts.filter((p) => p.kind === 'img').length };
  const FILTERS = [['all', 'Todos'], ['star', 'Funcionaron'], ['low', 'No funcionaron'], ['reels', 'Reels'], ['car', 'Carruseles'], ['img', 'Imágenes']].filter(([k]) => k === 'all' || counts[k]);
  let list = posts.filter((p) => (state.filter === 'all' ? true : state.filter === 'star' || state.filter === 'low' ? p.quad === state.filter : p.kind === state.filter));
  if (state.sort === 'best') list = list.slice().sort((a, b) => (b[mk] ?? -1) - (a[mk] ?? -1));
  const hl = fsel != null && (findings[fsel].posts || []).length ? new Set(findings[fsel].posts) : null;
  const tools = `<div class="tools">
    <div class="chips" role="group" aria-label="Filtrar">${FILTERS.map(([k, l]) => `<button type="button" data-act="filter" data-v="${k}" aria-pressed="${state.filter === k}">${l} <small>${counts[k]}</small></button>`).join('')}</div>
    <div class="sel"><label>Ver<select data-change="metric">${METRICS.map(([k, l]) => `<option value="${k}" ${k === mk ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label>Orden<select data-change="sort"><option value="date" ${state.sort === 'date' ? 'selected' : ''}>Fecha</option><option value="best" ${state.sort === 'best' ? 'selected' : ''}>Mejor primero</option></select></label></div>
  </div>`;
  const grid = list.length ? `<div class="grid">${list.map((p) => {
    const v = vsMed(m, p, mk);
    const cls = v == null ? '' : v >= 1.25 ? 'pos' : v <= 0.75 ? 'neg' : '';
    return `<button type="button" class="t ${hl ? (hl.has(p.id) ? 'hl' : 'dim') : ''}" data-act="post" data-v="${esc(p.id)}" aria-label="${esc(kindOf(p.kind).one + ', ' + dayLabel(p.date) + ': ' + shortCaption(p, 60))}">
      ${media(p)}
      ${p.kind !== 'img' ? `<span class="t-k">${kindOf(p.kind).icon}</span>` : ''}
      <span class="t-m"><b>${mf(p[mk])}</b>${v != null ? `<i class="${cls}">${F.dec(v, 1)}×</i>` : ''}</span>
      <span class="t-d">${esc(dayLabel(p.date))}</span>
    </button>`; }).join('')}</div>` : `<p class="empty">${posts.length ? 'Ningún post en este filtro.' : 'No hubo publicaciones en el feed este mes.'}</p>`;
  const legend = posts.length ? `<p class="legend">Cada post muestra ${ml.toLowerCase()} y cuántas veces la mediana del mes (${mf(m.med[mk])}). Verde: 1,25× o más. Rojo: 0,75× o menos.</p>` : '';
  return head + fbar + `<section class="feed">${tools}${grid}${legend}</section>`;
}

/* ------------------------------------------------------------
   Visor de post
   ------------------------------------------------------------ */
function mediaFull(m, p) {
  const slides = Array.isArray(p.slides) ? p.slides.filter((s) => s.url) : [];
  if (slides.length > 1) {
    const i = clamp(state.slide, 0, slides.length - 1), s = slides[i];
    return `<div class="vm">${s.type === 'video' ? `<video src="${esc(s.url)}" ${s.thumb ? `poster="${esc(s.thumb)}"` : ''} controls playsinline preload="metadata"></video>` : `<img src="${esc(s.url)}" alt="Pieza ${i + 1} de ${slides.length}" referrerpolicy="no-referrer">`}
      ${i > 0 ? `<button type="button" class="sl prev" data-act="slide" data-v="-1" aria-label="Pieza anterior">${IC.left}</button>` : ''}${i < slides.length - 1 ? `<button type="button" class="sl next" data-act="slide" data-v="1" aria-label="Pieza siguiente">${IC.right}</button>` : ''}
      <div class="dots">${slides.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div></div>`;
  }
  if (p.video) return `<div class="vm"><video src="${esc(p.video)}" ${p.thumb ? `poster="${esc(p.thumb)}"` : ''} controls playsinline preload="metadata"></video></div>`;
  return `<div class="vm">${p.thumb ? `<img src="${esc(p.thumb)}" alt="" referrerpolicy="no-referrer">` : media(p)}</div>`;
}

function viewViewer(m) {
  const i = m.posts.findIndex((p) => p.id === state.post);
  if (i < 0) return '';
  const p = m.posts[i];
  const name = CONFIG.client?.name || '';
  const rows = [['Alcance', 'reach', F.int], ['Interacción', 'er', (v) => F.pct(v, 2)], ['Me gusta', 'likes', F.int], ['Comentarios', 'comments', F.int], ['Compartidos', 'shares', F.int], ['Guardados', 'saved', F.int], ['Visualizaciones', 'views', F.int]].filter(([, k]) => p[k] != null);
  const extra = [['Tiempo de vista', p.avgWatchMs != null ? F.dec(p.avgWatchMs / 1000, 1) + ' s' : null], ['Lo saltaron al inicio', p.skipRate != null ? F.pct(p.skipRate <= 1 ? p.skipRate * 100 : p.skipRate, 0) : null], ['Seguidores ganados', p.follows != null ? F.int(p.follows) : null], ['Visitas al perfil', p.profileVisits != null ? F.int(p.profileVisits) : null]].filter((x) => x[1] != null);
  return `<div class="ov" data-act="close"></div>
  <div class="viewer" role="dialog" aria-label="Publicación del ${esc(dayLabel(p.date))}">
    <button type="button" class="vclose" data-act="close" aria-label="Cerrar">${IC.close}</button>
    ${i > 0 ? `<button type="button" class="vnav prev" data-act="nav" data-v="-1" aria-label="Post anterior">${IC.left}</button>` : ''}
    ${i < m.posts.length - 1 ? `<button type="button" class="vnav next" data-act="nav" data-v="1" aria-label="Post siguiente">${IC.right}</button>` : ''}
    <div class="vbox">
      ${mediaFull(m, p)}
      <aside class="vside">
        <div class="vh"><span class="av sm">${esc(name.split(/\s+/).slice(0, 2).map((w) => w[0]).join(''))}</span><div><b>${esc(m.handle || name)}</b><small>${esc(kindOf(p.kind).one)} · ${esc(cap(dayLong(p.date)))}${p.hour != null ? ' · ' + pad(p.hour) + ':00' : ''}</small></div></div>
        <div class="vscroll">
          ${p.caption ? `<p class="vcap">${esc(p.caption)}</p>` : ''}
          ${p.quad ? `<div class="verdict-l ${p.quad}"><b>${esc(QUAD[p.quad].act)}</b><span>${esc(QUAD[p.quad].label)}</span></div>` : ''}
          ${p.aiNote ? `<p class="vnote">${esc(p.aiNote)}</p>` : ''}
          <table class="vt"><thead><tr><th>Métrica</th><th>Post</th><th>vs mediana</th></tr></thead><tbody>
            ${rows.map(([l, k, f]) => { const v = vsMed(m, p, k); return `<tr><td>${l}</td><td>${f(p[k])}</td><td class="${v == null ? '' : v >= 1 ? 'pos' : 'neg'}">${v == null ? '—' : F.dec(v, 1) + '×'}</td></tr>`; }).join('')}
          </tbody></table>
          ${extra.length ? `<dl class="vx">${extra.map(([l, v]) => `<div><dt>${l}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
          ${p.pillar || p.hook ? `<p class="vtags">${p.pillar ? `Pilar: <b>${esc(p.pillar)}</b>` : ''}${p.pillar && p.hook ? ' · ' : ''}${p.hook ? `Gancho: <b>${esc(p.hook)}</b>` : ''}</p>` : ''}
        </div>
        <div class="vfoot"><span>${i + 1} de ${m.posts.length}</span>${p.permalink ? `<a href="${esc(p.permalink)}" target="_blank" rel="noopener">Abrir en Instagram ${IC.ext}</a>` : ''}</div>
      </aside>
    </div>
  </div>`;
}

/* ------------------------------------------------------------
   Cuenta
   ------------------------------------------------------------ */
function dailyChart(m) {
  const { d, r, posts } = m;
  const series = d?.reachDaily || [];
  const days = []; for (let x = parse(r.since); iso(x) <= r.until; x.setDate(x.getDate() + 1)) days.push(iso(x));
  const idx = Object.fromEntries(days.map((k, i) => [k, i]));
  const vals = series.filter((s) => idx[s.date] != null);
  if (vals.length < 2) return '<p class="empty">Instagram aún no entrega el alcance diario de este mes.</p>';
  const W = 900, H = 200, L = 40, R = 8, Tp = 10, Bt = 24;
  const max = Math.max(1, ...vals.map((s) => s.value)) * 1.15;
  const bw = (W - L - R) / days.length;
  const X = (i) => L + i * bw;
  const Y = (v) => Tp + (H - Tp - Bt) * (1 - v / max);
  const postDays = {};
  for (const p of posts) (postDays[p.date] = postDays[p.date] || []).push(p);
  const valAt = Object.fromEntries(vals.map((s) => [s.date, s.value]));
  const bars = days.map((k, i) => { const v = valAt[k]; if (v == null) return ''; const ps = postDays[k]; return `<rect x="${(X(i) + 1).toFixed(1)}" y="${Y(v).toFixed(1)}" width="${Math.max(1, bw - 2).toFixed(1)}" height="${(H - Bt - Y(v)).toFixed(1)}" rx="2" fill="${ps ? 'var(--g)' : 'var(--bar)'}"><title>${esc(dayLabel(k))}: ${F.int(v)} de alcance${ps ? ' · publicó: ' + esc(ps.map((p) => kindOf(p.kind).one).join(', ')) : ''}</title></rect>`; }).join('');
  const step = days.length > 20 ? 7 : 2;
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Alcance diario">
    ${[0.5, 1].map((f) => { const t = (max / 1.15) * f; return `<line x1="${L}" x2="${W - R}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" stroke="var(--line)"/><text x="${L - 6}" y="${(Y(t) + 4).toFixed(1)}" text-anchor="end" class="ax">${F.short(t)}</text>`; }).join('')}
    ${bars}
    ${days.map((k, i) => (i % step === 0 ? `<text x="${(X(i) + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="ax">${parse(k).getDate()}</text>` : '')).join('')}
  </svg>`;
}

function viewCuenta(m) {
  const { r, T, P, d, sc, posts } = m;
  const rate = (t) => (t.reach ? ((t.total_interactions || 0) / t.reach) * 100 : null);
  const rows = [['Alcance', T.reach, P.reach], ['Visualizaciones', T.views, P.views], ['Cuentas que interactuaron', T.accounts_engaged, P.accounts_engaged], ['Interacciones', T.total_interactions, P.total_interactions], ['Tasa de interacción', rate(T), rate(P), true], ['Me gusta', T.likes, P.likes], ['Comentarios', T.comments, P.comments], ['Compartidos', T.shares, P.shares], ['Guardados', T.saves, P.saves], ['Clics en el enlace del perfil', T.profile_links_taps, P.profile_links_taps]];
  const metrics = `<section class="panel wide"><h2>Métricas de la cuenta</h2><p class="sub">Feed, reels y stories.</p>
    <table class="tb"><thead><tr><th>Métrica</th><th>${esc(cap(MES[Number(r.month.slice(5)) - 1]))}</th><th>${esc(cap(MES[Number(r.prevMonth.slice(5)) - 1]))}</th><th>Var.</th></tr></thead><tbody>
    ${rows.map(([l, a, b, isPct]) => { const dl = isPct ? deltaPts(a, b) : delta(a, b); return `<tr><td>${l}</td><td>${isPct ? F.pct(a, 2) : F.int(a)}</td><td class="mut">${isPct ? F.pct(b, 2) : F.int(b)}</td><td>${dspan(dl)}</td></tr>`; }).join('')}
    </tbody></table></section>`;

  const fol = d?.followers || {};
  const series = (fol.series || []).map((x) => x.value);
  let folChart = '';
  if (series.length >= 2) {
    const W = 400, H = 120, lo = Math.min(...series), hi = Math.max(...series), rg = hi - lo || 1;
    const pts = series.map((v, i) => `${((i / (series.length - 1)) * W).toFixed(1)},${(H - 8 - ((v - lo) / rg) * (H - 16)).toFixed(1)}`).join(' ');
    folChart = `<svg viewBox="0 0 ${W} ${H}" class="chart" preserveAspectRatio="none" style="height:120px" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="var(--text)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  }
  const followers = `<section class="panel"><h2>Seguidores</h2><p class="big">${F.int(fol.current ?? d?.account?.followers)}</p><p class="sub">${fol.delta != null ? `${fol.delta >= 0 ? '+' : '−'}${F.int(Math.abs(fol.delta))} en ${esc(monthOnly(r.month))}` : 'El historial se registra desde que se conecta la cuenta.'}</p>${folChart}</section>`;


  const byKind = {};
  for (const p of posts) (byKind[p.kind] = byKind[p.kind] || []).push(p);
  const fmt = Object.keys(byKind).length ? `<section class="panel wide"><h2>Rendimiento por formato</h2><p class="sub">Promedio por publicación.</p>
    <div class="scroll"><table class="tb"><thead><tr><th>Formato</th><th>Posts</th><th>Alcance</th><th>Interacción</th><th>Guardados</th><th>Compartidos</th><th>Comentarios</th></tr></thead><tbody>
    ${Object.entries(byKind).sort((a, b) => avg(b[1].map((p) => p.reach)) - avg(a[1].map((p) => p.reach))).map(([k, l]) => `<tr><td>${kindOf(k).many}</td><td>${l.length}</td><td>${F.int(avg(l.map((p) => p.reach)))}</td><td>${F.pct(avg(l.map((p) => p.er)), 1)}</td><td>${F.dec(avg(l.map((p) => p.saved)), 0)}</td><td>${F.dec(avg(l.map((p) => p.shares)), 0)}</td><td>${F.dec(avg(l.map((p) => p.comments)), 0)}</td></tr>`).join('')}
    </tbody></table></div></section>` : '';

  const tagged = posts.filter((p) => p.pillar && p.reach);
  let pillars = '';
  if (tagged.length >= 3) {
    const g = {};
    for (const p of tagged) (g[p.pillar] = g[p.pillar] || []).push(p);
    pillars = `<section class="panel"><h2>Por tema</h2><p class="sub">Pilar de cada post, detectado en el análisis.</p><table class="tb"><thead><tr><th>Tema</th><th>Posts</th><th>Alcance</th><th>Interacción</th></tr></thead><tbody>
      ${Object.entries(g).map(([k, l]) => [k, l.length, avg(l.map((p) => p.reach)), avg(l.map((p) => p.er))]).sort((a, b) => b[2] - a[2]).map(([k, n, rr, e]) => `<tr><td>${esc(k)}</td><td>${n}</td><td>${F.int(rr)}</td><td>${F.pct(e, 1)}</td></tr>`).join('')}</tbody></table></section>`;
  }
  const withR = posts.filter((p) => p.reach);
  let when = '';
  if (withR.length >= 4) {
    const cells = Array.from({ length: 7 }, () => [[], [], []]);
    for (const p of withR) cells[dowIdx(p.date)][slotOf(p.hour)].push(p.reach);
    const max = Math.max(...cells.flat().map((c) => (c.length ? avg(c) : 0)));
    when = `<section class="panel"><h2>Día y horario</h2><p class="sub">Alcance promedio por post. Con pocos posts por celda, tómalo como pista.</p>
      <div class="heat"><span></span>${SLOTS.map((s) => `<span class="hh">${s}</span>`).join('')}${cells.map((row, i) => `<span class="hd">${DOW[i]}</span>${row.map((c) => { const a = c.length ? avg(c) : null; const o = a == null ? 0 : 0.12 + 0.88 * (a / max); return `<span class="hc" title="${c.length ? c.length + (c.length === 1 ? ' post' : ' posts') : 'Sin posts'}" style="${a == null ? '' : `background:rgba(var(--heat),${o.toFixed(2)});color:${o > 0.55 ? 'var(--bg)' : 'var(--text)'}`}">${a == null ? '' : F.short(a)}</span>`; }).join('')}`).join('')}</div></section>`;
  }

  const demo = d?.demographics || {};
  const order = ['13-17', '18-24', '25-34', '35-44', '45-54', '55-64', '65+'];
  const ag = (demo.age || []).filter((x) => x[0] !== 'U').sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  const at = sum(ag.map((x) => x[1])) || 1;
  const gen = (demo.gender || []).filter((x) => x[0] !== 'U');
  const gt = sum(gen.map((x) => x[1])) || 1;
  const cs = (demo.country || []).slice().sort((a, b) => b[1] - a[1]);
  const ct = sum(cs.map((x) => x[1])) || 1;
  const bar = (l, v, max) => `<div class="hb"><span>${esc(l)}</span><div><i style="width:${((v / (max || 1)) * 100).toFixed(1)}%"></i></div><b>${F.dec(v, 0)}%</b></div>`;
  const ages = ag.map(([l, v]) => [l.replace('-', '–'), (v / at) * 100]);
  const countries = cs.slice(0, 5).map(([c, v]) => [COUNTRY(c), (v / ct) * 100]);
  const audience = ages.length || countries.length ? `<section class="panel wide"><h2>Audiencia</h2>${sc.demoInsight ? `<p class="sub">${esc(sc.demoInsight)}</p>` : ''}
    <div class="cols3">
      <div><h3>Edad</h3>${ages.map(([l, v]) => bar(l, v, Math.max(...ages.map((x) => x[1])))).join('')}</div>
      <div><h3>País</h3>${countries.map(([l, v]) => bar(l, v, countries[0][1])).join('')}</div>
      <div><h3>Género</h3>${gen.map(([g, v]) => bar(g === 'F' ? 'Mujeres' : g === 'M' ? 'Hombres' : 'Otro', (v / gt) * 100, 100)).join('') || '<p class="sub">Sin datos</p>'}</div>
    </div></section>` : `<section class="panel wide"><h2>Audiencia</h2><p class="empty">Instagram entrega la demografía solo a cuentas con 100 seguidores o más.</p></section>`;

  const topics = (sc.commentTopics || []).filter((x) => Array.isArray(x) && x[0]);
  const conv = topics.length ? `<section class="panel"><h2>Comentarios</h2><p class="sub">${sc.topicsNote ? esc(sc.topicsNote) : 'Temas de los comentarios del mes.'}</p>${topics.map(([l, v, tag]) => `<div class="hb ${tag === 'neg' ? 'neg' : ''}"><span>${esc(l)}${tag === 'neg' ? ' · atender' : ''}</span><div><i style="width:${clamp(Number(v) || 0, 0, 100)}%"></i></div><b>${F.int(v)}%</b></div>`).join('')}</section>` : '';
  const stories = d?.stories?.cur || [];
  const st = `<section class="panel"><h2>Stories</h2>${stories.length ? `<dl class="vx"><div><dt>Publicadas</dt><dd>${F.int(stories.length)}</dd></div><div><dt>Días con stories</dt><dd>${F.int(new Set(stories.map((s) => s.date)).size)}</dd></div><div><dt>Alcance promedio</dt><dd>${F.int(avg(stories.map((s) => s.reach)))}</dd></div><div><dt>Respuestas</dt><dd>${F.int(sum(stories.map((s) => s.replies)))}</dd></div></dl>` : `<p class="empty">${d?.stories?.tracking ? 'No hay stories registradas este mes.' : 'Para medir stories hay que conectar Upstash en Vercel.'}</p>`}</section>`;
  return `<div class="page-h"><div><span class="tag">/ comunidad</span><h1>Tu comunidad</h1><p class="sub">Quiénes te siguen, de qué hablan y cómo se movió la cuenta en ${esc(monthLong(r.month))}.</p></div></div><div class="panels">${followers}${st}${audience}${conv}${when}${pillars}${fmt}${metrics}</div>`;
}

/* ------------------------------------------------------------
   Plan
   ------------------------------------------------------------ */
const STATUS = [['todo', 'Por hacer'], ['doing', 'En producción'], ['ready', 'Lista'], ['done', 'Publicada']];
const statusKey = (m) => 'ideas:' + m.r.month;
const ideaStatus = (m, i) => LS.get(statusKey(m), {})[i] || 'todo';
const FMT_TONE = { reels: 'g', car: 'l', img: 's', sto: 'c' };
const fmtPill = (label) => { const k = kindFromLabel(label); return `<span class="fpill ${FMT_TONE[k]}">${kindOf(k).icon}${esc(label || kindOf(k).one)}</span>`; };
const VERD = {
  repetir: ['Repetir', 'g', svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 18, 2.4)],
  ajustar: ['Ajustar', 's', svg('<path d="M4 7h11M4 17h7M17 4v6M13 14v6M19 7h1M15 17h5"/>', 18, 2.2)],
  dejar: ['Dejar', 'c', svg('<path d="M6 6l12 12M18 6L6 18"/>', 18, 2.4)]
};

function ideaDetail(m, x, i, s) {
  return `<article class="idetail ${FMT_TONE[kindFromLabel(x.formato)]}">
    <div class="id-top">${fmtPill(x.formato)}<span class="mono">${x.fecha ? esc(cap(dayLong(x.fecha)).toUpperCase()) : 'SIN FECHA'}</span><button type="button" class="ib" data-act="ideaCal" data-v="${i}" aria-label="Cerrar">${IC.close.replace('width="22" height="22"', 'width="18" height="18"')}</button></div>
    <h3>${esc(x.gancho)}</h3>
    <div class="id-grid">
      <div class="id-copy"><p class="mlab">Copy</p><p class="icopy">${esc(x.copy)}</p><p class="id-cta"><span class="mlab">CTA</span>${esc(x.cta)}</p></div>
      <div class="id-why">
        <div><p class="mlab">Por qué</p><p>${esc(x.porque)}</p></div>
        <div class="id-meta"><span><small class="mlab">Pilar</small>${esc(x.pilar)}</span><span><small class="mlab">Objetivo</small>${esc(x.objetivo)}</span></div>
        <div class="id-act"><select class="istatus ${s}" data-change="status" data-i="${i}" aria-label="Estado de la idea">${STATUS.map(([v, l]) => `<option value="${v}" ${v === s ? 'selected' : ''}>${l}</option>`).join('')}</select><button type="button" class="btn ghost" data-act="copyIdea" data-v="${i}">${state.copied === 'idea' + i ? IC.check + 'Copiado' : IC.copy + 'Copiar copy'}</button></div>
      </div>
    </div>
  </article>`;
}

function viewPlan(m) {
  const { B, sc, r } = m;
  const nm = monthOnly(r.nextMonth);
  const title = `<span class="tag">/ plan de ${esc(nm)}</span><h1>Plan de ${esc(nm)}</h1>`;
  if (r.partial) return `<section class="page-h"><div>${title}</div></section><p class="empty">El plan se arma cuando termina el mes. Elige un mes cerrado.</p>`;
  if (!B || !((B.verdicts || []).length || (B.ideas || []).length)) {
    const s = state.brief[r.month]?.status;
    return `<section class="page-h"><div>${title}</div></section><p class="empty">${s === 'no_storage' ? 'Para guardar el plan hay que conectar Upstash en Vercel.' : `Se genera automáticamente entre el 1 y el 3 de ${esc(nm)}. También se puede generar a mano (ver README).`}</p>`;
  }
  const ideas = B.ideas || [];
  const sts = ideas.map((_, i) => ideaStatus(m, i));
  const ready = sts.filter((s) => s === 'ready' || s === 'done').length;
  const pct = ideas.length ? (ready / ideas.length) * 100 : 0;
  const head = `<section class="plan-h"><div>${title}<p class="sub">Lo que hay que publicar en ${esc(nm)}, a partir de lo que funcionó en ${esc(monthOnly(r.month))}.</p></div>
    <div class="plan-a"><div class="prog"><span class="mlab">Ideas listas</span><b>${ready}<small>/${ideas.length}</small></b><div class="pbar"><i style="width:${pct.toFixed(0)}%"></i></div></div><button type="button" class="btn" data-act="copyBrief">${state.copied === 'brief' ? IC.check + 'Copiado' : IC.copy + 'Copiar plan'}</button></div></section>`;

  // 1. Reglas
  const cols = Object.entries(VERD).map(([k, v]) => [k, v, (B.verdicts || []).filter((x) => x.accion === k)]).filter((x) => x[2].length);
  const rules = cols.length ? `<section class="sec"><div class="sec-h"><span class="tag">/ reglas</span><h2>Qué repetir, qué ajustar y qué dejar</h2></div>
    <div class="rules">${cols.map(([k, [l, tone, icon], list]) => `<div class="rule ${tone}">
      <div class="rule-h"><span class="ricon">${icon}</span><h3>${l}</h3><span class="rn">${list.length}</span></div>
      <ul>${list.map((v) => `<li><p>${esc(v.texto)}</p><small>${esc(v.evidencia)}</small></li>`).join('')}</ul></div>`).join('')}</div></section>` : '';

  // 2. Mix y líneas
  const recos = (sc.recos || []).filter((x) => Array.isArray(x) && x[2]);
  const mix = (sc.mix || []).filter((x) => Array.isArray(x) && x[1] > 0);
  const mixTot = sum(mix.map((x) => x[1])) || 1;
  const mixHtml = mix.length ? `<div class="mix"><p class="mlab">Mix del feed</p><div class="mixbar">${mix.map(([l, v]) => `<i class="${FMT_TONE[kindFromLabel(l)]}" style="flex:${v}" title="${esc(l)} ${F.int(v)}%"></i>`).join('')}</div>
    <div class="mixl">${mix.map(([l, v]) => `<div><span class="sw ${FMT_TONE[kindFromLabel(l)]}"></span><b>${F.int((v / mixTot) * 100)}%</b><small>${esc(l)}</small></div>`).join('')}</div></div>` : '';
  const lines = recos.length || mix.length ? `<section class="sec"><div class="sec-h"><span class="tag">/ qué publicar</span><h2>Las líneas de contenido</h2></div>
    ${mixHtml}
    <div class="lines">${recos.map(([f, fr, t, dsc, g]) => `<article class="line ${FMT_TONE[kindFromLabel(f)]}">
      <div class="line-t">${fmtPill(f)}<span class="freq">${esc(fr)}</span></div>
      <h3>${esc(t)}</h3><p>${esc(dsc)}</p>
      <p class="goal"><span class="mlab">Objetivo</span>${esc(g)}</p></article>`).join('')}</div></section>` : '';

  // 3. Ideas: calendario primero
  const open = state.idea != null && ideas[state.idea] ? state.idea : null;
  const k = r.nextMonth;
  const [y, mo] = k.split('-').map(Number);
  const lead = (new Date(y, mo - 1, 1).getDay() + 6) % 7, last = new Date(y, mo, 0).getDate();
  const byDay = {};
  ideas.forEach((x, i) => { if (x.fecha?.startsWith(k)) (byDay[Number(x.fecha.slice(8, 10))] = byDay[Number(x.fecha.slice(8, 10))] || []).push([x, i]); });
  let cal = DOW.map((d) => `<span class="ch">${d}</span>`).join('');
  for (let i = 0; i < lead; i++) cal += '<span class="cd off"></span>';
  for (let dd = 1; dd <= last; dd++) {
    const items = byDay[dd] || [];
    cal += `<div class="cd ${items.length ? 'has' : ''}"><span class="cn">${dd}</span>${items.map(([x, i]) => `<button type="button" class="ci ${FMT_TONE[kindFromLabel(x.formato)]} ${sts[i]} ${open === i ? 'on' : ''}" data-act="ideaCal" data-v="${i}" aria-pressed="${open === i}"><span class="ci-k">${kindOf(kindFromLabel(x.formato)).icon}<em>${esc(x.formato)}</em></span><span class="ci-t">${esc(x.gancho)}</span>${sts[i] !== 'todo' ? `<span class="ci-s">${esc(STATUS.find((z) => z[0] === sts[i])[1])}</span>` : ''}</button>`).join('')}</div>`;
  }
  const trail = (7 - ((lead + last) % 7)) % 7;
  for (let i = 0; i < trail; i++) cal += '<span class="cd off"></span>';
  const usedKinds = [...new Set(ideas.map((x) => kindFromLabel(x.formato)))];
  const legend = `<div class="clegend">${usedKinds.map((kk) => `<span><i class="sw ${FMT_TONE[kk]}"></i>${kindOf(kk).many}</span>`).join('')}<span class="mut">Toca una idea para ver el copy.</span></div>`;

  const listHtml = `<div class="ilist">${ideas.map((x, i) => { const s = sts[i]; return `<div class="irow ${s} ${open === i ? 'open' : ''}">
      <button type="button" class="ihead" data-act="idea" data-v="${i}" aria-expanded="${open === i}">
        <span class="idate">${x.fecha ? esc(String(parse(x.fecha).getDate())) : '—'}<small>${x.fecha ? esc(DOW[dowIdx(x.fecha)]) : ''}</small></span>
        ${fmtPill(x.formato)}
        <span class="ititle"><b>${esc(x.gancho)}</b><small>${esc(x.pilar)} · ${esc(x.objetivo)}</small></span>
        <span class="ichev">${IC.down}</span>
      </button>
      <select class="istatus ${s}" data-change="status" data-i="${i}" aria-label="Estado de la idea">${STATUS.map(([v, l]) => `<option value="${v}" ${v === s ? 'selected' : ''}>${l}</option>`).join('')}</select>
    </div>${open === i ? ideaDetail(m, x, i, s) : ''}`; }).join('')}</div>`;

  const board = ideas.length ? `<section class="sec"><div class="sec-h split"><div><span class="tag">/ ideas</span><h2>Ideas para ${esc(nm)}</h2></div>
      <div class="seg" role="group" aria-label="Vista"><button type="button" data-act="ideaMode" data-v="cal" aria-pressed="${state.ideaMode !== 'list'}">Calendario</button><button type="button" data-act="ideaMode" data-v="list" aria-pressed="${state.ideaMode === 'list'}">Lista</button></div></div>
    ${state.ideaMode === 'list' ? listHtml : `${legend}<div class="cal">${cal}</div>${open != null ? ideaDetail(m, ideas[open], open, sts[open]) : ''}`}</section>` : '';
  return head + board + rules + lines;
}

/* ------------------------------------------------------------
   Render
   ------------------------------------------------------------ */
function view() {
  const m = model();
  const accent = CONFIG.product?.accent;
  const body = !m.d ? '<p class="empty">Cargando Instagram…</p>' : state.view === 'comunidad' ? viewCuenta(m) : state.view === 'plan' ? viewPlan(m) : state.view === 'publicaciones' ? viewPosts(m) : viewResumen(m);
  return `<div class="app ${state.theme === 'dark' ? 'dark' : 'light'}"${accent && /^#[0-9a-f]{3,8}$/i.test(accent) ? ` style="--accent:${accent}"` : ''}>
    ${viewSide(m)}
    <div class="main">
      ${state.note && m.d?.source === 'sample' ? `<p class="notice">Datos de ejemplo. ${esc(String(state.note.message || 'Instagram no está conectado').replace(/\.+$/, ''))}.</p>` : ''}
      <main class="page ${state.loading ? 'loading' : ''}" aria-busy="${!!state.loading}">${body}</main>
      <footer class="foot">Datos: API de Instagram (Meta)${m.B ? ` · Análisis del ${esc(dayLabel((m.B.generatedAt || new Date().toISOString()).slice(0, 10)))}` : ''}</footer>
    </div>
    ${state.post ? viewViewer(m) : ''}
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
  document.body.style.overflow = state.post ? 'hidden' : '';
}

/* ------------------------------------------------------------
   Datos
   ------------------------------------------------------------ */
const cache = new Map();
let req = 0;
async function loadSocial() {
  const r = rangeOf(state.month);
  const k = r.since + '|' + r.until;
  if (cache.has(k)) { Object.assign(state, cache.get(k), { post: null, find: null, idea: null }); render(); return; }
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
  Object.assign(state, { social, note, loading: false, post: null, find: null, idea: null });
  render();
}
async function loadBrief() {
  const r = rangeOf(state.month);
  if (r.partial || state.brief[r.month]) return;
  try {
    const res = await fetch(`/api/social-brief?month=${r.month}`);
    const j = await res.json();
    if (res.ok && j.status) { state.brief[r.month] = j; render(); }
  } catch { /* sin análisis guardado */ }
}
const reloadData = () => { loadSocial(); loadBrief(); };

const ideaText = (x, n) => [`${n ? n + '. ' : ''}${x.fecha ? dayLabel(x.fecha) + ' · ' : ''}${x.formato} · ${x.pilar}`, `Gancho: ${x.gancho}`, `Copy: ${x.copy}`, `CTA: ${x.cta}`, `Por qué: ${x.porque}`, `Objetivo: ${x.objetivo}`].join('\n');
function briefText() {
  const m = model();
  const { B, r } = m;
  if (!B) return '';
  const L = [`PLAN DE ${monthLong(r.nextMonth).toUpperCase()} · ${CONFIG.client?.name || ''}`];
  if (B.headline || B.social?.summary) L.push('', B.headline || B.social.summary);
  if (m.findings.length) { L.push('', 'HALLAZGOS'); m.findings.forEach((f) => L.push(`- ${f.titulo}${f.cifra ? ' (' + f.cifra + ')' : ''}: ${f.dato}${f.implicancia ? ' ' + f.implicancia : ''}`)); }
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
  month: (v) => { const n = shiftMonth(state.month, Number(v)); if (n < minMonth() || n > thisMonth()) return; state.month = n; reloadData(); },
  filter: (v) => { state.filter = v; state.find = null; render(); },
  find: (v) => { state.find = state.find === Number(v) ? null : Number(v); state.filter = 'all'; render(); },
  goFind: (v) => { state.find = Number(v); state.filter = 'all'; state.sort = 'date'; if (location.hash === '#publicaciones') { render(); window.scrollTo(0, 0); } else location.hash = 'publicaciones'; },
  metric: (v) => { state.metric = v; render(); },
  sort: (v) => { state.sort = v; render(); },
  post: (v) => { state.post = v; state.slide = 0; render(); },
  close: () => { state.post = null; render(); },
  nav: (v) => { const ps = model().posts; const i = ps.findIndex((p) => p.id === state.post); const j = i + Number(v); if (i >= 0 && j >= 0 && j < ps.length) { state.post = ps[j].id; state.slide = 0; render(); } },
  slide: (v) => { state.slide = Math.max(0, state.slide + Number(v)); render(); },
  idea: (v) => { state.idea = state.idea === Number(v) ? null : Number(v); render(); },
  ideaCal: (v) => { state.idea = state.idea === Number(v) ? null : Number(v); render(); },
  ideaMode: (v) => { state.ideaMode = v; render(); },
  status: (v, el) => { const m = model(); const all = LS.get(statusKey(m), {}); all[el?.dataset?.i ?? 0] = v; LS.set(statusKey(m), all); render(); },
  copyIdea: (v) => { const x = model().B?.ideas?.[Number(v)]; if (x) copy(x.copy, 'idea' + v); },
  copyBrief: () => copy(briefText(), 'brief')
};

if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); if (el && ACTIONS[el.dataset.act]) { e.preventDefault(); ACTIONS[el.dataset.act](el.dataset.v, el); } });
  document.addEventListener('change', (e) => { const el = e.target.closest('[data-change]'); if (el && ACTIONS[el.dataset.change]) ACTIONS[el.dataset.change](el.value, el); });
  document.addEventListener('keydown', (e) => {
    if (!state.post) return;
    if (e.key === 'Escape') ACTIONS.close();
    else if (e.key === 'ArrowRight') ACTIONS.nav(1);
    else if (e.key === 'ArrowLeft') ACTIONS.nav(-1);
  });
  window.addEventListener('hashchange', () => { state.view = hashView(); state.post = null; render(); window.scrollTo(0, 0); });
  (async () => {
    try { const r = await fetch('/config.json', { cache: 'no-cache' }); if (r.ok) { const c = await r.json(); CONFIG = { ...CONFIG, ...c, product: { ...CONFIG.product, ...(c.product || {}) } }; } } catch { /* valores por defecto */ }
    document.title = (CONFIG.product?.name || 'Social Brief') + ' · ' + (CONFIG.client?.name || '');
    render();
    reloadData();
  })();
}

export { view, state, rangeOf, model, briefText, ACTIONS };
