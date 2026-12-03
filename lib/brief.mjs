// Brief mensual de Social media: métricas calculadas con código + lectura de Claude.
// Claude no calcula números: recibe los datos ya procesados y escribe aprendizajes e ideas.
import { pool } from './graph.mjs';
import { redis, redisConfigured } from './redis.mjs';
import { TZ, localDate, resolveIg, postsInRange, accountTotals, demographics, followerSnapshots, commentsOf, storedStories } from './ig.mjs';

export const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
const KIND = { reels: 'Reel', car: 'Carrusel', img: 'Imagen', sto: 'Story' };
const DOW = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// ---------- Fechas ----------
export const isMonth = (s) => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export function monthRange(month) {
  const [y, m] = month.split('-').map(Number);
  return { since: `${month}-01`, until: `${month}-${String(lastDay(y, m)).padStart(2, '0')}` };
}
export function shiftMonth(month, n) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
const monthLabel = (month) => { const [y, m] = month.split('-').map(Number); return `${MESES[m - 1]} ${y}`; };

// ---------- Estadística simple ----------
const num = (x) => (typeof x === 'number' && isFinite(x) ? x : null);
const avg = (a) => { const v = a.map(num).filter((x) => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const median = (a) => { const v = a.map(num).filter((x) => x != null).sort((x, y) => x - y); if (!v.length) return null; const h = Math.floor(v.length / 2); return v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2; };
const r1 = (x, d = 1) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);
const pct = (a, b) => (num(a) != null && num(b) ? r1(((a - b) / b) * 100) : null);
const rate = (a, b) => (num(a) != null && num(b) ? r1((a / b) * 100, 2) : null);

function hourBucket(ts, tz) {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hour12: false }).format(new Date(ts)));
  return h < 12 ? 'mañana (antes de 12:00)' : h < 18 ? 'tarde (12:00–18:00)' : 'noche (después de 18:00)';
}

function enrich(p, medReach) {
  return {
    ...p,
    er: rate(p.interactions, p.reach),
    saveRate: rate(p.saved, p.reach),
    shareRate: rate(p.shares, p.reach),
    reachVsMedian: p.reach && medReach ? r1(p.reach / medReach, 2) : null
  };
}

function groupStats(posts, keyFn) {
  const g = {};
  for (const p of posts) (g[keyFn(p)] = g[keyFn(p)] || []).push(p);
  return Object.entries(g).map(([k, list]) => ({
    grupo: k, n: list.length,
    alcanceProm: r1(avg(list.map((x) => x.reach)), 0),
    tasaInteraccionProm: r1(avg(list.map((x) => x.er)), 2),
    guardadosProm: r1(avg(list.map((x) => x.saved))),
    compartidosProm: r1(avg(list.map((x) => x.shares))),
    comentariosProm: r1(avg(list.map((x) => x.comments)))
  })).sort((a, b) => (b.alcanceProm || 0) - (a.alcanceProm || 0));
}

export function computeStats({ postsCur, postsPrev, totCur, totPrev, stories, tz }) {
  const medCur = median(postsCur.map((p) => p.reach));
  const cur = postsCur.map((p) => enrich(p, medCur));
  const prev = postsPrev.map((p) => enrich(p, median(postsPrev.map((x) => x.reach))));
  const withReach = cur.filter((p) => p.reach);
  const by = (k, dir = -1) => withReach.slice().sort((a, b) => dir * ((a[k] ?? -Infinity) - (b[k] ?? -Infinity)));
  const ids = (list) => list.slice(0, 3).map((p) => p.id);
  const accountKeys = ['reach', 'views', 'accounts_engaged', 'total_interactions', 'profile_links_taps', 'saves', 'shares', 'comments'];
  return {
    posts: cur,
    cuenta: Object.fromEntries(accountKeys.map((k) => [k, { actual: num(totCur[k]), anterior: num(totPrev[k]), variacionPct: pct(totCur[k], totPrev[k]) }])),
    publicaciones: {
      actual: cur.length, anterior: prev.length,
      alcanceMediano: r1(medCur, 0), alcanceMedianoAnterior: r1(median(prev.map((p) => p.reach)), 0),
      tasaInteraccionProm: r1(avg(cur.map((p) => p.er)), 2), tasaInteraccionPromAnterior: r1(avg(prev.map((p) => p.er)), 2)
    },
    porFormato: groupStats(cur, (p) => KIND[p.kind] || p.kind),
    porFormatoAnterior: groupStats(prev, (p) => KIND[p.kind] || p.kind),
    porDia: groupStats(cur, (p) => DOW[new Date(p.date + 'T12:00:00Z').getUTCDay()]),
    porHorario: groupStats(cur, (p) => hourBucket(p.timestamp, tz)),
    destacados: { porAlcance: ids(by('reach')), porInteraccion: ids(by('er')), porGuardados: ids(by('saveRate')), porCompartidos: ids(by('shareRate')), masBajos: ids(by('reach', 1)) },
    stories: stories?.length ? { n: stories.length, alcanceProm: r1(avg(stories.map((s) => s.reach)), 0), respuestas: stories.reduce((s, x) => s + (x.replies || 0), 0) } : null
  };
}

// ---------- Datos de entrada ----------
function followerDelta(snaps, since, until) {
  const dates = Object.keys(snaps || {}).sort();
  const at = (d) => { let v = null; for (const k of dates) { if (k <= d) v = Number(snaps[k]); else break; } return v; };
  const a = at(since), b = at(until);
  return a != null && b != null ? b - a : null;
}

async function storedBriefs(month, n = 2) {
  if (!redisConfigured()) return [];
  const keys = Array.from({ length: n }, (_, i) => shiftMonth(month, -(i + 1)));
  const out = [];
  for (const k of keys) {
    try {
      const raw = await redis('GET', `ig:brief:${k}`);
      if (!raw) continue;
      const b = JSON.parse(raw);
      out.push({ mes: k, resumen: b.social?.summary, conclusiones: b.social?.conclusions, veredictos: b.verdicts, ideasPropuestas: (b.ideas || []).map((i) => `${i.formato} · ${i.gancho}`) });
    } catch { /* ignorar */ }
  }
  return out;
}

async function fetchImage(url) {
  if (!url) return null;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    const r = await fetch(url, { signal: ctrl.signal });
    clearTimeout(t);
    const type = (r.headers.get('content-type') || '').split(';')[0];
    if (!r.ok || !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(type)) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 3.5e6) return null;
    return { media_type: type, data: buf.toString('base64') };
  } catch { return null; }
}

export async function collect(config, month) {
  const tz = TZ(config);
  const today = localDate(Date.now(), tz);
  const { since, until: end } = monthRange(month);
  const until = end > today ? today : end;
  const prevMonth = shiftMonth(month, -1);
  const { since: csince, until: cuntil } = monthRange(prevMonth);
  const ig = await resolveIg();
  const [postsCur, postsPrev, totCur, totPrev, demo, snaps, stories] = await Promise.all([
    postsInRange(ig.id, since, until, tz, 60, true),
    postsInRange(ig.id, csince, cuntil, tz, 60),
    accountTotals(ig.id, since, until),
    accountTotals(ig.id, csince, cuntil),
    demographics(ig.id).catch(() => ({})),
    followerSnapshots().catch(() => ({})),
    storedStories(since, until).catch(() => null)
  ]);
  // Comentarios: solo de los posts con más conversación, para no gastar llamadas.
  let commentsOk = true;
  const withComments = postsCur.filter((p) => p.comments > 0).sort((a, b) => b.comments - a.comments).slice(0, 12);
  const comments = await pool(withComments, 4, async (p) => {
    try { return { id: p.id, items: await commentsOf(p.id, 25) }; } catch { commentsOk = false; return { id: p.id, items: [] }; }
  });
  return {
    tz, month, partial: until < end, since, until, prevMonth,
    account: { username: ig.username, followers: ig.followers_count ?? null, followerDelta: followerDelta(snaps, since, until) },
    postsCur, postsPrev, totCur, totPrev, demo, stories: stories || [],
    comments: comments.filter((c) => c.items.length), commentsOk,
    previous: await storedBriefs(month)
  };
}

// ---------- Prompt ----------
const SYSTEM = `Eres estratega senior de contenido orgánico en Instagram para marcas en Chile. Analizas el mes de una marca y escribes dos cosas: la lectura del mes para el dashboard y el brief de trabajo para el community manager.

Quien lee conoce la marca y el negocio de memoria y está encima de la cuenta todos los días. No le expliques qué es una métrica ni lo obvio: dale la conclusión primero, el hallazgo que no se ve a simple vista y la cifra que lo prueba.

Reglas:
- Todo aprendizaje se apoya en un número de los datos entregados. Cítalo (por ejemplo: "los carruseles promediaron 2,4% de guardados frente a 0,6% de las imágenes").
- No calcules métricas nuevas que no estén en los datos. Usa las que vienen calculadas.
- Muestras chicas: si un grupo tiene menos de 3 publicaciones, habla de hipótesis o prueba, no de conclusión.
- Nada genérico. Prohibido "publica más reels", "sé constante", "usa hashtags", "aporta valor" sin un dato y una acción concreta detrás.
- Las ideas deben ser publicables: gancho de los primeros 3 segundos o primera línea, copy en la voz de la marca, CTA y la razón basada en datos.
- Si hay briefs de meses anteriores, revisa si las recomendaciones se aplicaron y qué pasó; no repitas ideas.
- Usa los temas de comentarios solo si hay comentarios en los datos. Si no hay, deja commentTopics vacío.
- Fechas de ideas: dentro del mes siguiente. Menciona efemérides solo si estás seguro de la fecha.
- Español de Chile, claro y directo. Tuteo hacia el community. Sin emojis en los textos de análisis (en los copys sí, si calzan con la marca).
- Respetar lo que la marca pide evitar.`;

function compactPost(p, commentsById) {
  const c = commentsById[p.id];
  return {
    id: p.id, fecha: p.date, formato: KIND[p.kind] || p.kind, copy: (p.captionFull || p.caption || '').slice(0, 700),
    alcance: p.reach, views: p.views, likes: p.likes, comentarios: p.comments, compartidos: p.shares, guardados: p.saved,
    reposts: p.reposts, visitasPerfil: p.profileVisits, seguidoresGanados: p.follows,
    tasaInteraccion: p.er, tasaGuardados: p.saveRate, tasaCompartidos: p.shareRate, alcanceVsMediana: p.reachVsMedian,
    tiempoVistaSeg: p.avgWatchMs != null ? r1(p.avgWatchMs / 1000) : null, skipRate: p.skipRate,
    textoComentarios: c ? c.map((x) => x.text) : undefined
  };
}

export function buildPrompt(config, data, stats) {
  const commentsById = Object.fromEntries(data.comments.map((c) => [c.id, c.items]));
  const brand = config.brand || {};
  const payload = {
    marca: {
      nombre: config.client?.name, cuenta: data.account.username ? '@' + data.account.username : null,
      descripcion: brand.description, publico: brand.audience, tono: brand.tone, pilares: brand.pillars, evitar: brand.avoid,
      objetivoNegocio: config.strategy?.[data.month]?.businessObjective || config.strategy?.default?.businessObjective,
      objetivoSocial: brand.socialGoal
    },
    periodo: { mes: monthLabel(data.month), desde: data.since, hasta: data.until, mesIncompleto: data.partial, comparaCon: monthLabel(data.prevMonth), mesSiguiente: monthLabel(shiftMonth(data.month, 1)) },
    comunidad: { seguidores: data.account.followers, variacionSeguidores: data.account.followerDelta, demografia: data.demo },
    cuenta: stats.cuenta,
    publicaciones: stats.publicaciones,
    porFormato: stats.porFormato, porFormatoMesAnterior: stats.porFormatoAnterior,
    porDia: stats.porDia, porHorario: stats.porHorario,
    destacados: stats.destacados, stories: stats.stories,
    posts: stats.posts.map((p) => compactPost(p, commentsById)),
    comentariosDisponibles: data.commentsOk ? data.comments.length > 0 : 'sin permiso instagram_manage_comments',
    briefsAnteriores: data.previous
  };
  return `Datos del mes en JSON. Las imágenes adjuntas son las portadas de los posts destacados y de los más bajos, en el orden indicado.\n\n${JSON.stringify(payload)}`;
}

const S = (description, extra = {}) => ({ type: 'string', description, ...extra });
const TOOL = {
  name: 'entregar_brief',
  description: 'Entrega la lectura del mes y el brief del community.',
  input_schema: {
    type: 'object',
    required: ['headline', 'findings', 'summary', 'conclusions', 'verdicts', 'recos', 'mix', 'ideas', 'postTags'],
    properties: {
      headline: S('La conclusión del mes en una frase de máximo 22 palabras: qué pasó y por qué. Es lo primero que se lee.'),
      findings: { type: 'array', minItems: 3, maxItems: 4, description: 'Los hallazgos principales del mes, del más importante al menos importante.', items: { type: 'object', required: ['tipo', 'titulo', 'cifra', 'dato', 'implicancia', 'posts'], properties: { tipo: { type: 'string', enum: ['funciono', 'no_funciono', 'oportunidad'] }, titulo: S('El hallazgo en máximo 8 palabras'), cifra: S('La cifra que lo prueba, corta: "4,1×", "3,1%", "−38%", "46"'), dato: S('La evidencia con números, 1 frase'), implicancia: S('Qué significa para la marca o qué hacer, 1 frase'), posts: { type: 'array', maxItems: 3, items: { type: 'string' }, description: 'IDs de los posts que lo respaldan' } } } },
      summary: S('Lectura del mes en 1 o 2 frases, con el dato principal. Va en el héroe del dashboard.'),
      demoInsight: S('Un hallazgo de la comunidad (edad, país, género) útil para el contenido. Máximo 25 palabras.'),
      commentTopics: { type: 'array', maxItems: 6, description: 'Temas de los comentarios, % del total de comentarios entregados (suman 100).', items: { type: 'object', required: ['tema', 'pct'], properties: { tema: S('2 a 4 palabras'), pct: { type: 'number' }, tag: { type: 'string', enum: ['', 'hl', 'neg'], description: 'hl = oportunidad a destacar; neg = reclamo o problema' } } } },
      topicsNote: S('Qué hacer con lo que dice la comunidad. 1 frase.'),
      conclusions: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'object', required: ['titulo', 'detalle'], properties: { titulo: S('Aprendizaje en máximo 8 palabras'), detalle: S('El dato que lo respalda, 1 o 2 frases') } } },
      verdicts: { type: 'array', minItems: 3, maxItems: 9, description: 'Qué repetir, qué ajustar y qué dejar.', items: { type: 'object', required: ['accion', 'texto', 'evidencia'], properties: { accion: { type: 'string', enum: ['repetir', 'ajustar', 'dejar'] }, texto: S('Instrucción concreta para el community'), evidencia: S('Dato que la respalda') } } },
      recos: { type: 'array', minItems: 3, maxItems: 4, description: 'Líneas de contenido para el mes siguiente.', items: { type: 'object', required: ['formato', 'frecuencia', 'titulo', 'descripcion', 'objetivo'], properties: { formato: S('Reels, Carrusel, Imagen o Stories'), frecuencia: S('Ej: 2 por semana'), titulo: S('Nombre de la línea, máximo 6 palabras'), descripcion: S('Qué es y por qué, 1 o 2 frases'), objetivo: S('Alcance, Guardados, Compartidos, Conversación, Seguidores o Tráfico') } } },
      mix: { type: 'array', minItems: 2, maxItems: 4, description: 'Mix sugerido del feed, % que suman 100.', items: { type: 'object', required: ['formato', 'pct'], properties: { formato: S('Reels, Carruseles o Imagen'), pct: { type: 'number' } } } },
      ideas: { type: 'array', minItems: 6, maxItems: 10, description: 'Ideas de publicaciones listas para producir el mes siguiente.', items: { type: 'object', required: ['fecha', 'formato', 'pilar', 'gancho', 'copy', 'cta', 'porque', 'objetivo'], properties: { fecha: S('AAAA-MM-DD dentro del mes siguiente'), formato: S('Reel, Carrusel, Imagen o Story'), pilar: S('Pilar de contenido'), gancho: S('Primera frase o primeros 3 segundos'), copy: S('Copy listo para publicar, máximo 400 caracteres'), cta: S('Llamado a la acción'), porque: S('Dato del mes que justifica la idea'), objetivo: S('Métrica que busca mover') } } },
      postTags: { type: 'array', description: 'Clasificación de cada post del mes, para el historial y la ficha del post.', items: { type: 'object', required: ['id', 'pilar', 'gancho'], properties: { id: { type: 'string' }, pilar: S('Pilar de contenido'), gancho: { type: 'string', enum: ['pregunta', 'dato', 'promesa', 'humor', 'tutorial', 'producto', 'testimonio', 'detras de camaras', 'tendencia', 'oferta', 'otro'] }, nota: S('Solo para los destacados y los más bajos: por qué funcionó o no, con su dato. Máximo 22 palabras.') } } }
    }
  }
};

async function callClaude(prompt, images) {
  const key = process.env.ANTHROPIC_API_KEY;
  const content = [];
  images.forEach((img, i) => {
    content.push({ type: 'text', text: `Imagen ${i + 1}: post ${img.id} (${img.label})` });
    content.push({ type: 'image', source: { type: 'base64', media_type: img.media_type, data: img.data } });
  });
  content.push({ type: 'text', text: prompt });
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 110000);
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: ctrl.signal,
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, max_tokens: 8000, system: SYSTEM, tools: [TOOL], tool_choice: { type: 'tool', name: TOOL.name }, messages: [{ role: 'user', content }] })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error?.message || 'Error de la API de Claude (HTTP ' + r.status + ')'), { status: r.status });
    const block = (j.content || []).find((b) => b.type === 'tool_use');
    if (!block?.input) throw new Error('Claude no devolvió el brief en el formato esperado.');
    return { out: block.input, usage: j.usage || null };
  } finally { clearTimeout(t); }
}

// ---------- Normalización a la forma de config.social ----------
const str = (x, max = 600) => (typeof x === 'string' ? x.trim().slice(0, max) : '');
const nonEmpty = (a) => (Array.isArray(a) ? a : []);
export function normalize(out) {
  return {
    headline: str(out.headline, 220),
    findings: nonEmpty(out.findings).map((x) => ({ tipo: ['funciono', 'no_funciono', 'oportunidad'].includes(x.tipo) ? x.tipo : 'oportunidad', titulo: str(x.titulo, 80), cifra: str(x.cifra, 14), dato: str(x.dato, 260), implicancia: str(x.implicancia, 240), posts: nonEmpty(x.posts).map(String).slice(0, 3) })).filter((x) => x.titulo).slice(0, 4),
    social: {
      summary: str(out.summary, 400),
      demoInsight: str(out.demoInsight, 300),
      commentTopics: nonEmpty(out.commentTopics).map((x) => [str(x.tema, 40), Math.round(Number(x.pct) || 0), ['hl', 'neg'].includes(x.tag) ? x.tag : undefined].filter((v) => v !== undefined)).filter((x) => x[0] && x[1] > 0),
      topicsNote: str(out.topicsNote, 300),
      conclusions: nonEmpty(out.conclusions).map((x) => [str(x.titulo, 80), str(x.detalle, 300)]).filter((x) => x[0]),
      recos: nonEmpty(out.recos).map((x) => [str(x.formato, 20), str(x.frecuencia, 30), str(x.titulo, 60), str(x.descripcion, 300), str(x.objetivo, 30)]).filter((x) => x[2]),
      mix: nonEmpty(out.mix).map((x) => [str(x.formato, 20), Math.round(Number(x.pct) || 0)]).filter((x) => x[0] && x[1] > 0)
    },
    verdicts: nonEmpty(out.verdicts).map((x) => ({ accion: ['repetir', 'ajustar', 'dejar'].includes(x.accion) ? x.accion : 'ajustar', texto: str(x.texto, 240), evidencia: str(x.evidencia, 240) })).filter((x) => x.texto),
    ideas: nonEmpty(out.ideas).map((x) => ({ fecha: /^\d{4}-\d{2}-\d{2}$/.test(x.fecha) ? x.fecha : '', formato: str(x.formato, 20), pilar: str(x.pilar, 40), gancho: str(x.gancho, 160), copy: str(x.copy, 600), cta: str(x.cta, 120), porque: str(x.porque, 280), objetivo: str(x.objetivo, 30) })).filter((x) => x.gancho).sort((a, b) => a.fecha.localeCompare(b.fecha)),
    postTags: nonEmpty(out.postTags).map((x) => ({ id: String(x.id || ''), pilar: str(x.pilar, 40), gancho: str(x.gancho, 30), nota: str(x.nota, 200) })).filter((x) => x.id)
  };
}

// ---------- Orquestación ----------
export async function getStoredBrief(month) {
  if (!redisConfigured()) return null;
  const raw = await redis('GET', `ig:brief:${month}`);
  try { return raw ? JSON.parse(raw) : null; } catch { return null; }
}

export async function generateBrief(config, month, { dry = false, images = true } = {}) {
  const data = await collect(config, month);
  const stats = computeStats({ postsCur: data.postsCur, postsPrev: data.postsPrev, totCur: data.totCur, totPrev: data.totPrev, stories: data.stories, tz: data.tz });
  if (!stats.posts.length) throw Object.assign(new Error('No hay publicaciones en el feed en ' + monthLabel(month) + '.'), { code: 'no_posts' });
  const prompt = buildPrompt(config, data, stats);
  // Portadas de los destacados y de los más bajos.
  const pick = [];
  const add = (id, label) => { if (id && !pick.find((x) => x.id === id) && pick.length < 7) pick.push({ id, label }); };
  stats.destacados.porAlcance.forEach((id) => add(id, 'top alcance'));
  stats.destacados.porInteraccion.slice(0, 2).forEach((id) => add(id, 'top interacción'));
  stats.destacados.masBajos.slice(0, 2).forEach((id) => add(id, 'alcance más bajo'));
  if (dry) return { dry: true, model: MODEL, prompt, images: pick, chars: prompt.length };
  if (!process.env.ANTHROPIC_API_KEY) throw Object.assign(new Error('Falta ANTHROPIC_API_KEY en Vercel.'), { code: 'not_configured' });
  let imgs = [];
  if (images && process.env.BRIEF_IMAGES !== 'off') {
    const byId = Object.fromEntries(stats.posts.map((p) => [p.id, p]));
    const got = await pool(pick, 4, (x) => fetchImage(byId[x.id]?.thumb || byId[x.id]?.mediaUrl));
    imgs = pick.map((x, i) => got[i] && { ...x, ...got[i] }).filter(Boolean);
  }
  let res;
  try { res = await callClaude(prompt, imgs); }
  catch (e) { if (imgs.length && e.status === 400) res = await callClaude(prompt, []); else throw e; }
  const norm = normalize(res.out);
  const known = new Set(stats.posts.map((p) => p.id));
  norm.findings = norm.findings.map((f) => ({ ...f, posts: f.posts.filter((id) => known.has(id)) }));
  norm.postTags = norm.postTags.filter((t) => known.has(t.id));
  const brief = {
    month, partial: data.partial, generatedAt: new Date().toISOString(), model: MODEL, usage: res.usage,
    basis: { posts: stats.posts.length, comments: data.comments.reduce((s, c) => s + c.items.length, 0), commentsPermission: data.commentsOk, images: imgs.length },
    ...norm
  };
  if (redisConfigured()) await redis('SET', `ig:brief:${month}`, JSON.stringify(brief));
  return brief;
}
