# Social Brief · reporte social mensual

Producto para community managers y responsables de marca: el mes de Instagram de un cliente y el plan del mes siguiente. Tres vistas:

- **Posts** (inicio): la conclusión del mes en una frase, 4 cifras (alcance, interacción, seguidores, posts) y los hallazgos (funcionó, no funcionó, oportunidad). Al tocar un hallazgo se marcan en la grilla los posts que lo respaldan. Debajo, la **grilla del feed** como un perfil de Instagram, con filtros (funcionaron, no funcionaron, por formato), la métrica a mostrar y el orden. Cada post abre un **visor a pantalla completa**: foto, video o carrusel a la izquierda; copy, veredicto, lectura y métricas contra la mediana a la derecha.
- **Cuenta**: métricas de la cuenta contra el mes anterior, seguidores, alcance diario, rendimiento por formato y por tema, día y horario, audiencia, comentarios y stories.
- **Plan del mes siguiente**: repetir, ajustar y dejar; líneas de contenido con mix; ideas en lista o calendario, con estado (por hacer, en producción, lista, publicada) y botones para copiar el copy o el plan completo.

Marca del producto en `config.json → product`: `name`, `logo` (URL de imagen) y `accent` (color hex). Sirve para venderlo en marca blanca.

Los números se calculan con código. La lectura y el consejo los escribe Claude (`lib/brief.mjs`) a partir de esas métricas, el copy completo, los comentarios y las portadas de los posts destacados.

Un repo y un proyecto de Vercel por cliente. Lo que cambia entre clientes vive en `config.json` y en las variables de entorno.

## 1. Publicar un cliente nuevo

1. Sube estos archivos a un repo **privado** en GitHub.
2. Edita `config.json`: `product` (nombre, logo y color del producto), `client.name`, `client.instagram` (usuario de Instagram sin @), `client.logo` (opcional), `timezone` y el bloque `brand` (descripción, público, tono, pilares, qué evitar, objetivo). Mientras mejor sea `brand`, mejores ideas.
3. Vercel → *Add New → Project* → importa el repo → Framework preset **Other** → Deploy.
4. Vercel → Storage → conecta **Upstash (Redis)**. Guarda stories, seguidores y los briefs.
5. Variables de entorno (Settings → Environment Variables) y luego **Redeploy**:

| Variable | Valor |
|---|---|
| `META_ACCESS_TOKEN` | Token del usuario del sistema con `instagram_basic`, `instagram_manage_insights`, `instagram_manage_comments`, `pages_show_list`, `pages_read_engagement` |
| `META_PAGE_ID` | Opcional si `client.instagram` está definido. ID de la página de Facebook vinculada (o `META_IG_USER_ID` directo) |
| `ANTHROPIC_API_KEY` | API key de Claude (console.anthropic.com) |
| `BRIEF_SECRET` | Clave que inventas para generar el brief a mano |
| `CRON_SECRET` | Opcional: protege la tarea diaria |
| `ANTHROPIC_MODEL` | Opcional. Por defecto `claude-sonnet-5-5` |
| `META_API_VERSION` / `META_CACHE_SECONDS` | Opcionales. `v26.0` y `3600` por defecto |

> El token y las keys **nunca** van en el código ni en `config.json` (que se publica junto al sitio).
> Vercel Hobby no permite uso comercial: pasa a **Pro** antes de compartir con el cliente.

## 2. Verificar

- `/api/instagram?since=2026-11-01&until=2026-11-30&csince=2026-10-01&cuntil=2026-10-31` → JSON con `"source": "instagram"`.
- `/api/cron-instagram` → `ok: true`. Responde `no_storage` si falta Upstash.
- `/api/social-brief?month=2026-11&dry=1&key=TU_BRIEF_SECRET` → los datos que se enviarían a Claude, sin gastar.
- `/api/social-brief?month=2026-11&generate=1&key=TU_BRIEF_SECRET` → genera (o regenera) el brief.

Cada cuenta guarda su historial en Redis con su propio prefijo (`ig:<cuenta>:`), así que cambiar `client.instagram` no mezcla datos de clientes.

Errores de Meta: `190` token inválido · `100` o `200` el usuario del sistema no tiene asignada la página o la cuenta de Instagram.

## 3. Cómo funciona

- `index.html` + `assets/app.js` (JS sin dependencias, vistas por `#posts`, `#cuenta`, `#plan`) + `assets/styles.css` (tipografía del sistema, tema claro y oscuro). Sin conexión muestra `assets/sample-data.js`.
- El estado de las ideas se guarda en el navegador de quien lo marca (localStorage).
- `api/instagram.mjs` → métricas de cuenta, posts, stories, seguidores, demografía y alcance diario.
- `api/cron-instagram.mjs` → todos los días a las 10:00 UTC guarda stories (duran 24 h), seguidores y demografía. Del día 1 al 3 de cada mes genera el brief del mes anterior.
- `api/social-brief.mjs` → entrega el brief guardado o lo genera con `lib/brief.mjs`.
- El plan solo aparece con meses cerrados. Si escribes textos a mano en `config.json → social → "AAAA-MM"` (summary, conclusions, recos, mix, commentTopics, demoInsight), **los tuyos mandan** sobre los de la IA.

### Definiciones

- **Tasa de interacción** = interacciones ÷ alcance.
- **Mediana**: el alcance del post "del medio" del mes. Se usa en vez del promedio para que un post viral no distorsione la referencia.
- **Cuadrantes** (contra la mediana de alcance y de interacción): *Llega y engancha* (repetir), *Llega pero no engancha* (ajustar el cierre o el CTA), *Engancha a pocos* (candidato a impulsar con pauta), *No funcionó*.
- Grupos con menos de 3 posts se marcan como **muestra chica**: son hipótesis, no conclusiones.
