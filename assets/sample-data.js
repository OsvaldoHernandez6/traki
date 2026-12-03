// Datos de ejemplo: misma forma que /api/instagram y /api/social-brief.
// Se muestran mientras Instagram no está conectado.

const dayList = (since, until) => {
  const out = [];
  const d = new Date(since + 'T12:00:00Z');
  const end = new Date(until + 'T12:00:00Z');
  while (d <= end && out.length < 62) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
};

// [id, formato, copy, día, hora, alcance, views, likes, comentarios, compartidos, guardados, seg. vista]
const CUR = [
  ['s01', 'reels', 'Cómo preparar un V60 en 3 pasos (sin balanza)', 1, 19, 8420, 15600, 212, 18, 64, 41, 9.1],
  ['s02', 'car', 'Guía de tuestes: claro, medio u oscuro. ¿Cuál es el tuyo?', 3, 13, 2310, 4100, 96, 27, 14, 58],
  ['s03', 'img', 'Nuevo origen: Perú Cajamarca, notas a chocolate y frutos rojos', 5, 11, 980, 1500, 38, 3, 1, 4],
  ['s04', 'reels', 'Detrás del tueste: un lunes en la tostaduría', 7, 18, 3900, 7200, 104, 6, 12, 9, 6.4],
  ['s05', 'img', 'Despacho gratis sobre $30.000 todo el mes', 9, 10, 760, 1100, 17, 1, 0, 1],
  ['s06', 'car', '5 errores que arruinan tu café en casa', 11, 20, 3120, 5600, 141, 22, 37, 96],
  ['s07', 'reels', 'Prensa francesa: el truco de los 4 minutos', 13, 19, 6150, 11900, 168, 11, 48, 33, 8.2],
  ['s08', 'img', 'Packs para regalar esta temporada', 15, 12, 1040, 1700, 29, 4, 3, 6],
  ['s09', 'car', 'Molienda: la guía visual para cada método', 17, 13, 2650, 4700, 118, 16, 22, 84],
  ['s10', 'reels', 'Probamos 3 cafés a ciegas con nuestro equipo', 19, 18, 2480, 5100, 77, 24, 6, 4, 4.9],
  ['s11', 'img', '20% en café en grano solo este fin de semana', 21, 10, 690, 1000, 14, 2, 1, 0],
  ['s12', 'reels', 'Moka italiana: cómo no quemar el café', 23, 19, 5280, 9800, 151, 14, 39, 30, 7.7],
  ['s13', 'car', 'Lo que dice tu pedido de café sobre ti', 25, 21, 1980, 3600, 122, 46, 31, 12],
  ['s14', 'img', 'Gracias por un año más de café juntos', 28, 12, 1350, 2000, 88, 19, 2, 1]
];
const PREV = [
  ['p01', 'reels', 'Espresso en casa: lo básico', 2, 19, 4100, 7800, 120, 9, 28, 19, 7.2],
  ['p02', 'img', 'Llegó el nuevo blend de temporada', 4, 11, 1120, 1700, 41, 4, 2, 3],
  ['p03', 'car', 'Cómo guardar tu café para que dure', 8, 13, 1900, 3300, 84, 12, 10, 51],
  ['p04', 'img', 'Despacho gratis el fin de semana', 10, 10, 820, 1200, 19, 1, 0, 1],
  ['p05', 'reels', 'Así llega el grano verde a la tostaduría', 14, 18, 2700, 5000, 70, 5, 9, 6, 5.8],
  ['p06', 'img', 'Nuevo pack de regalo', 17, 12, 900, 1400, 26, 3, 1, 2],
  ['p07', 'car', 'Diccionario del café: 10 palabras', 21, 13, 1650, 2900, 77, 9, 12, 44],
  ['p08', 'img', 'Promo 2x1 en filtros', 24, 10, 640, 950, 12, 1, 0, 0],
  ['p09', 'reels', 'Un día con nuestro barista', 27, 18, 2950, 5600, 88, 7, 11, 8, 6.1]
];

function toPosts(rows, days, prefix = '') {
  return rows.map(([id, kind, caption, di, h, reach, views, likes, comments, shares, saved, watch]) => {
    const date = days[Math.min(di, days.length - 1)] || days[0];
    const interactions = likes + comments + shares + saved;
    return {
      id: prefix + id, kind, caption, date, timestamp: `${date}T${String(h + 3).padStart(2, '0')}:00:00+0000`, hour: h,
      permalink: null, thumb: null, reach, views, likes, comments, shares, saved, replies: null, interactions,
      avgWatchMs: watch != null ? watch * 1000 : null, skipRate: kind === 'reels' ? Math.round(30 + (8000 - reach) / 300) / 100 : null
    };
  });
}

export function sampleSocial(r) {
  const days = dayList(r.since, r.until);
  const pdays = dayList(r.csince, r.cuntil);
  const cur = toPosts(CUR, days).filter((p) => p.date <= r.until);
  const prev = toPosts(PREV, pdays);
  const tot = (posts, f) => ({
    reach: 31400 * f, views: 214000 * f, accounts_engaged: 2140 * f, total_interactions: posts.reduce((s, p) => s + p.interactions, 0) * 1.35,
    profile_links_taps: 612 * f, likes: posts.reduce((s, p) => s + p.likes, 0), comments: posts.reduce((s, p) => s + p.comments, 0),
    shares: posts.reduce((s, p) => s + p.shares, 0), saves: posts.reduce((s, p) => s + p.saved, 0), replies: 0, approxReach: false
  });
  const stories = days.filter((_, i) => i % 2 === 0).flatMap((date, i) => [0, 1, 2, 3].slice(0, 2 + (i % 3)).map((k) => ({
    id: `st${date}${k}`, kind: 'sto', date, timestamp: `${date}T${15 + k}:00:00+0000`, reach: Math.round((980 - k * 170) * (1 + 0.15 * Math.sin(i))), replies: k === 1 ? 3 : 0
  })));
  const reachBase = Object.fromEntries(cur.map((p) => [p.date, p.reach]));
  return {
    source: 'sample',
    account: { id: null, username: 'tu_cuenta', followers: 12480, mediaCount: 410, picture: null },
    period: { since: r.since, until: r.until, csince: r.csince, cuntil: r.cuntil },
    totals: { cur: tot(cur, 1), prev: tot(prev, 0.78) },
    posts: { cur, prev },
    stories: { cur: stories, prev: [], tracking: true },
    followers: { current: 12480, delta: 214, series: days.map((date, i) => ({ date, value: Math.round(12266 + i * 7.1 + 6 * Math.sin(i / 2)) })), trackedSince: r.since },
    demographics: {
      age: [['18-24', 610], ['25-34', 3880], ['35-44', 5110], ['45-54', 1920], ['55-64', 620], ['65+', 230]],
      gender: [['F', 7120], ['M', 5240]],
      country: [['CL', 11020], ['AR', 310], ['PE', 240], ['ES', 190], ['US', 160], ['MX', 120], ['CO', 90]]
    },
    reachDaily: days.map((date, i) => ({ date, value: Math.round(620 + 180 * Math.sin(i / 2.3) + 90 * Math.sin(i * 1.3) + (reachBase[date] || 0) * 0.42 + (reachBase[days[i - 1]] || 0) * 0.18) }))
  };
}

export function sampleBrief(r) {
  const [y, m] = r.until.slice(0, 7).split('-').map(Number);
  const next = (day) => new Date(Date.UTC(y, m, day)).toISOString().slice(0, 10);
  const tags = { s01: ['Prepara mejor', 'tutorial'], s02: ['Aprende de café', 'pregunta'], s03: ['Producto', 'producto'], s04: ['Detrás del tueste', 'detras de camaras'], s05: ['Promociones', 'oferta'], s06: ['Aprende de café', 'dato'], s07: ['Prepara mejor', 'tutorial'], s08: ['Producto', 'producto'], s09: ['Aprende de café', 'tutorial'], s10: ['Detrás del tueste', 'humor'], s11: ['Promociones', 'oferta'], s12: ['Prepara mejor', 'tutorial'], s13: ['Comunidad', 'humor'], s14: ['Comunidad', 'testimonio'] };
  const notes = {
    s01: 'Resultado visible en el primer segundo y un solo método: 4,1 veces la mediana de alcance y 64 compartidos.',
    s07: 'Mismo formato tutorial que el V60: confirma el patrón con 6.150 de alcance y 48 compartidos.',
    s06: 'Formato lista para guardar: 96 guardados, el máximo del mes, con 3,1% de tasa de guardado.',
    s13: 'Humor de identificación: 46 comentarios, la conversación más alta del mes con poco alcance.',
    s05: 'Afiche de promoción sin gancho: 760 de alcance y ningún compartido.',
    s11: 'Segunda promo en imagen fija: el alcance más bajo del mes (690).'
  };
  return {
    month: r.until.slice(0, 7), generatedAt: new Date().toISOString(), model: 'ejemplo',
    basis: { posts: 14, comments: 186, commentsPermission: true, images: 7 },
    headline: 'Los tutoriales de preparación sostienen la cuenta; las promociones en imagen fija ya no llegan a nadie.',
    findings: [
      { tipo: 'funciono', titulo: 'Enseñar a preparar es el motor', cifra: '3,0×', dato: 'Los 4 reels tutoriales promediaron 6.190 de alcance contra una mediana de 2.065, y sumaron el 70% de los compartidos.', implicancia: 'Es el formato ancla: dos por semana, un método por video.', posts: ['s01', 's07', 's12'] },
      { tipo: 'no_funciono', titulo: 'La promo como afiche no se ve', cifra: '690', dato: 'Las 2 promociones en imagen fija quedaron bajo 800 de alcance y sumaron 1 compartido entre las dos.', implicancia: 'La oferta tiene que ir dentro de un uso del producto, no sola.', posts: ['s11', 's05'] },
      { tipo: 'oportunidad', titulo: 'Las guías se guardan, pero llegan poco', cifra: '3,1%', dato: 'Los carruseles de guía tienen la tasa de guardado más alta del mes, con la mitad del alcance de los reels.', implicancia: 'Convertir la mejor guía en reel o impulsarla con pauta.', posts: ['s06', 's09'] }
    ],
    social: {
      summary: 'Los tutoriales en reel explican casi la mitad del alcance del feed, y los carruseles educativos son lo que la gente guarda.',
      demoInsight: 'El 41% tiene entre 35 y 44 años y el 57% son mujeres: público que compra para su casa y quiere aprender a preparar mejor.',
      commentTopics: [['Dudas de preparación', 41, 'hl'], ['Qué café elegir', 24], ['Despacho y precios', 19], ['Stock agotado', 9, 'neg'], ['Elogios', 7]],
      topicsNote: 'Cada duda de preparación que se repite en comentarios es un reel tutorial esperando a ser grabado.',
      conclusions: [
        ['Enseñar a preparar trae alcance', 'Los 4 reels tutoriales promediaron 6.190 de alcance, 3 veces la mediana del mes (2.065).'],
        ['El carrusel educativo se guarda', 'Los carruseles de guía tuvieron 3,1% de guardados; las imágenes, 0,3%.'],
        ['La promo en imagen fija no llega', 'Las 2 promociones quedaron bajo 800 de alcance y sumaron 1 compartido.']
      ],
      recos: [
        ['Reels', '2 por semana', 'Prepara como barista', 'Un método por video, con el resultado en el primer segundo.', 'Alcance'],
        ['Carrusel', '1 por semana', 'Guías para guardar', 'Comparativas y paso a paso que la gente vuelve a mirar.', 'Guardados'],
        ['Reels', '1 cada 15 días', 'Promo dentro de un uso', 'Las ofertas se muestran preparando el café, no como afiche.', 'Tráfico'],
        ['Stories', 'Diario', 'Responde la duda', 'Encuestas y respuestas a las preguntas de los comentarios.', 'Conversación']
      ],
      mix: [['Reels', 50], ['Carruseles', 35], ['Imagen', 15]]
    },
    verdicts: [
      { accion: 'repetir', texto: 'Reels tutoriales de un solo método, de 20 a 30 segundos.', evidencia: '4 de los 5 posts con más alcance fueron tutoriales.' },
      { accion: 'repetir', texto: 'Carruseles de guía con comparación visual.', evidencia: '96 y 84 guardados: los dos máximos del mes.' },
      { accion: 'ajustar', texto: 'Mostrar los productos nuevos dentro de una preparación.', evidencia: 'El nuevo origen en imagen llegó a 980 personas, la mitad de la mediana.' },
      { accion: 'ajustar', texto: 'Publicar los reels entre 18:00 y 20:00.', evidencia: 'Hipótesis: los 4 reels con más alcance salieron en ese horario (muestra chica).' },
      { accion: 'dejar', texto: 'Promociones en imagen fija con solo el descuento.', evidencia: '760 y 690 de alcance, 1 compartido entre las dos.' }
    ],
    ideas: [
      { fecha: next(2), formato: 'Reel', pilar: 'Prepara mejor', gancho: 'Tu café sabe amargo por esto', copy: 'Casi siempre es la molienda. Te mostramos cómo se ve la correcta para V60, prensa y moka ☕️\n\nGuárdalo para tu próximo café.', cta: 'Guarda el video', porque: 'Los tutoriales promediaron 3 veces la mediana de alcance.', objetivo: 'Alcance' },
      { fecha: next(5), formato: 'Carrusel', pilar: 'Aprende de café', gancho: 'Agua, café y tiempo: la tabla que necesitas', copy: 'Proporciones exactas para 1, 2 y 4 tazas en cada método. Desliza y guárdala en tu carpeta de recetas.', cta: 'Guarda la tabla', porque: 'Las guías visuales tuvieron los guardados más altos del mes.', objetivo: 'Guardados' },
      { fecha: next(9), formato: 'Reel', pilar: 'Producto', gancho: 'Probamos el Perú Cajamarca en 3 métodos', copy: 'Mismo café, tres resultados. Te contamos en cuál brilla más (spoiler: el último).', cta: 'Encuéntralo en la web', porque: 'El nuevo origen en imagen fija llegó a la mitad de la mediana.', objetivo: 'Tráfico' },
      { fecha: next(12), formato: 'Story', pilar: 'Comunidad', gancho: '¿Qué método usas en tu casa?', copy: 'Encuesta: V60 / Prensa / Moka / Máquina. Mañana subimos un tip para el más votado.', cta: 'Vota en la encuesta', porque: '41% de los comentarios son dudas de preparación.', objetivo: 'Conversación' },
      { fecha: next(16), formato: 'Carrusel', pilar: 'Aprende de café', gancho: '5 mitos del café que seguimos creyendo', copy: 'El café oscuro tiene más cafeína… ¿o no? Desliza y descubre cuántos creías.', cta: 'Comparte con quien lo cree', porque: '"5 errores" fue el carrusel más compartido (37).', objetivo: 'Compartidos' },
      { fecha: next(19), formato: 'Reel', pilar: 'Prepara mejor', gancho: 'Café helado en 2 minutos, sin máquina', copy: 'Para los días de calor: método japonés con hielo, paso a paso.', cta: 'Guarda la receta', porque: 'Tutorial de un solo método, el formato ganador del mes.', objetivo: 'Alcance' },
      { fecha: next(23), formato: 'Reel', pilar: 'Promociones', gancho: 'Armamos tu pack de regalo en 15 segundos', copy: 'Elige el café, el método y la taza. Despacho gratis sobre $30.000 hasta el 24.', cta: 'Arma tu pack', porque: 'Las promos en imagen fija no superaron 800 de alcance; probamos la promo en movimiento.', objetivo: 'Tráfico' },
      { fecha: next(28), formato: 'Carrusel', pilar: 'Comunidad', gancho: 'Tu año en café', copy: 'Los cafés más pedidos, el método favorito de la comunidad y lo que viene. Gracias por otro año juntos.', cta: 'Cuéntanos tu favorito', porque: '"Lo que dice tu pedido" fue el post con más comentarios (46).', objetivo: 'Conversación' }
    ],
    postTags: Object.entries(tags).map(([id, [pilar, gancho]]) => ({ id, pilar, gancho, nota: notes[id] || '' }))
  };
}
