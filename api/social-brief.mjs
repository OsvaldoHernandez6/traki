// Función de Vercel: brief mensual de Social media generado con IA.
//   GET /api/social-brief?month=AAAA-MM               → devuelve el brief guardado (no gasta IA)
//   GET /api/social-brief?month=AAAA-MM&generate=1&key=…  → lo genera (o regenera) y lo guarda
//   GET /api/social-brief?month=AAAA-MM&dry=1&key=…       → muestra los datos que se enviarían a Claude, sin llamarlo
import { loadConfig, send, queryOf } from '../lib/config.mjs';
import { TOKEN } from '../lib/graph.mjs';
import { redisConfigured } from '../lib/redis.mjs';
import { isMonth, getStoredBrief, generateBrief } from '../lib/brief.mjs';

const config = loadConfig();

function authorized(req, q) {
  const secret = process.env.BRIEF_SECRET || process.env.CRON_SECRET;
  if (!secret) return false;
  return q.key === secret || req.headers?.authorization === `Bearer ${secret}`;
}

async function run(req, res) {
  const q = queryOf(req);
  if (!isMonth(q.month)) return send(res, 400, { error: 'bad_request', message: 'Parámetro month requerido (AAAA-MM).' });
  const wantsWork = q.generate === '1' || q.dry === '1';

  if (!wantsWork) {
    if (!redisConfigured()) return send(res, 200, { status: 'no_storage', message: 'Conecta Upstash (Redis) para guardar los briefs.' });
    const brief = await getStoredBrief(q.month);
    return send(res, 200, brief ? { status: 'ready', brief } : { status: 'none' }, brief ? 's-maxage=300, stale-while-revalidate=3600' : 'no-store');
  }

  if (!authorized(req, q)) return send(res, 401, { error: 'unauthorized', message: 'Para generar el brief agrega &key= con el valor de BRIEF_SECRET (o CRON_SECRET) definido en Vercel.' });
  if (!TOKEN) return send(res, 503, { error: 'not_configured', message: 'Falta configurar META_ACCESS_TOKEN en Vercel.' });
  try {
    const out = await generateBrief(config, q.month, { dry: q.dry === '1', images: q.images !== '0' });
    return send(res, 200, out.dry ? { status: 'dry', ...out } : { status: 'ready', brief: out });
  } catch (e) {
    const code = e.code === 'not_configured' ? 503 : e.code === 'no_posts' ? 404 : e.code === 190 ? 401 : e.status === 429 || [4, 17, 32, 613].includes(e.code) ? 429 : 502;
    return send(res, code, { error: e.code === 'no_posts' ? 'no_posts' : e.code === 'not_configured' ? 'not_configured' : 'brief_error', code: e.code ?? null, message: String(e?.message || e) });
  }
}

export default async function handler(req, res) {
  try { return await run(req, res); } catch (e) { return send(res, 500, { error: 'server_error', message: String(e?.message || e) }); }
}
