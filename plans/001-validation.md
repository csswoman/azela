# Validación plan 001

Estado: IN PROGRESS. Hay pruebas de navegador reales en build de producción, pero el gate de build/tsc está bloqueado por trabajo ajeno (ver "Gates") y no se probó contra Supabase real ni en navegadores distintos de Chromium.

## Entorno (2026-11-22)
Windows, Node v24.18.0, Next 16.4.6 (node_modules), serwist / @serwist/turbopack 9.5.13, Chrome estable 157 (headless, playwright-core instalado en %TEMP%, no en el proyecto).

## Gates
| Gate | Resultado |
|---|---|
| `npx tsc --noEmit --incremental false` | Falla solo por `src/data/nutritionTranslations.test.ts` (archivo nuevo ajeno a este plan, apareció durante la ejecución). 0 errores fuera de él. |
| `npm test` | 429/431. Los 2 fallos son de `nutritionTranslations.test.ts`. Sin ese archivo: 54 archivos, 429 pruebas aprobadas. |
| Pruebas del plan (`src/lib/privacy`, `proxy.test.ts`, `auth/callback/route.test.ts`) | 7 archivos, 68 pruebas aprobadas |
| `npm run build` | Falla en type-check por el mismo archivo ajeno. Antes de que apareciera, los builds de este plan terminaron con salida 0 (incluido el usado en el navegador). |

## Prueba en navegador de producción
Script: `scripts/private-cache/run.mjs` (+ `servers.mjs`, `fetch-patch.cjs`). Build con `NEXT_PUBLIC_SUPABASE_URL=https://fake.supabase.co`; `next start -p 3005` con `NODE_OPTIONS=--require scripts/private-cache/fetch-patch.cjs`. Un Supabase falso local (HTTPS 8443 para el navegador, HTTP 8444 para el servidor) y un proxy en :3100 que permite cortar la red, retener una respuesta y servir un worker antiguo. Cuentas A y B solo existen en `servers.mjs`; no se contactó ningún proyecto real ni hay datos reales.

El "worker antiguo" reproduce la regla de `defaultCache` para GET `/api/*` (NetworkFirst en la caché `apis`); no es el bundle exacto de la versión previa.

Resultado de la última ejecución: **20/20 PASS**.

| Prueba | Resultado |
|---|---|
| Control: worker antiguo sin purga, B offline recibe el summary de A (bug reproducido) | PASS |
| Actualización: worker antiguo deja summary de A en `apis`; se lanza una solicitud que queda retenida en vuelo; se actualiza el worker | PASS |
| Chromium no activa el nuevo worker mientras la solicitud antigua sigue en vuelo; al terminar, `apis` se purga y no reaparece | PASS |
| Escritura tardía (copia recreada a mano en `apis` tras la purga): el nuevo worker nunca la sirve offline | PASS |
| Escritura tardía: el siguiente barrido del worker (en cualquier fetch, cada ≥5 s) la elimina; no persiste | PASS |
| A/B: A ve su summary; tras usar la app ninguna caché contiene API, Supabase ni fotos | PASS |
| A/B: salida sin aviso; B offline con la misma URL de summary no recibe datos; no puede leer la foto firmada de A | PASS |
| Shell: navegación offline muestra `/~offline`; precache (80 entradas, públicas) y fuentes en `public-fonts-v1` | PASS |
| Borrar cuenta: servidor borra B, redirige a `/login`, sin entradas privadas ni flag pendiente | PASS |
| Fallo inyectado en `CacheStorage.delete` al salir: aviso a la usuaria y flag `cs_cache_cleanup_pending` | PASS |
| Recuperación: al restaurar delete, el reintento automático elimina la copia y limpia el flag sin recargar | PASS |

Cachés observadas tras la prueba: `serwist-precache-v2-<origin>`, `public-static-v1`, `public-fonts-v1`. Ninguna heredada.

## Hallazgo durante la prueba
Un listener `fetch` registrado después de `serwist.addEventListeners()` no se ejecutaba en Chromium. Los listeners de activación y de barrido se registran ahora antes (comentado en `src/app/sw.ts`).

## Limitaciones conocidas
- Audio y vídeo (`.mp3/.wav/.ogg/.mp4/.webm`) ya no se cachean: van siempre a red. No hay modo offline para esos medios.
- Imágenes de terceros y `/_next/image` no se cachean (pueden ser fotos privadas); se descargan cada vez.
- Entre una escritura tardía de un worker antiguo y el siguiente barrido (≤5 s con actividad, o al abrir la app) la copia existe en CacheStorage, aunque el worker nuevo no la sirve. Solo sería legible por código JS del mismo origen.
- Reintentos ante fallo: 2, 5, 15, 30 y luego cada 60 s, más `online`, `controllerchange` y cada carga de la app.
- No probado: Safari/Firefox, Supabase real, dispositivos móviles, PWA instalada.
