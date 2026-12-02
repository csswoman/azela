# Landing Airbrush Bloom: assets y entrega

Las imágenes editoriales se crearon con la herramienta integrada `image_gen`, se inspeccionaron y se optimizaron a WebP. Los prompts exactos están en [prompts.json](../../public/landing/prompts.json); cada imagen tiene también un sidecar de procedencia. Las personas son sintéticas: no son usuarias, profesionales de salud ni testimonios. Las escenas de ejercicio y recetas de las demos reutilizan los assets que ya existían.

| Asset | Uso | Tamaño aproximado |
| --- | --- | --- |
| `editorial-portrait-v2.webp` | Nuevo retrato con canal alfa, rostro hacia la izquierda y barbilla elevada | 247 KB |
| `hero-atmosphere-v2.webp` | Cielo y flor translúcida creados como una única atmósfera fotográfica | 39 KB |
| `cloud-sky.webp` | Cielo panorámico con grano fotográfico y nubes | 15 KB |
| `everyday-kitchen.webp` | Mujeres adultas de distintas edades y apariencias cocinando | 149 KB |
| `everyday-work.webp` | Estudio y trabajo desde casa | 92 KB |
| `everyday-rest.webp` | Descanso y lectura | 89 KB |

Los assets activos pesan unos 632 KB en disco, antes de las variantes responsive de Next Image. El retrato usa `preload`; las escenas bajo el primer viewport conservan carga diferida. El fondo de nubes utiliza `next/image`, tamaño reservado y carga eager. Los archivos locales no añaden solicitudes de fotografías a terceros. Las fuentes reutilizan la configuración existente.

La corrección artística del hero usa recursos nuevos, no el PNG o el GIF de referencia como interfaz. Los prompts nuevos están en [hero-v2-prompts.json](../../public/landing/hero-v2-prompts.json). El retrato anterior se conserva sin uso para no borrar un asset previo; no se ha invertido horizontalmente. El resto de la landing conserva su contenido y sus recursos.

## Cinemagraph implementado

La usuaria entregó `sky.webp` (1774 × 887) y `flower-hero.webp` (1536 × 1024, con transparencia). Se conservan sus originales en `artifacts/hero-cinemagraph/sources/`, y las versiones para web en `public/landing/cinemagraph/`. No se ha sustituido a la modelo ni modificado el contenido HTML.

Se generaron ocho ediciones individuales con la herramienta integrada ImageGen, tomando el PNG original de 1024 × 1536 como maestra. El montaje conserva todos los canales de la maestra fuera de dos zonas de mechones exteriores. Los PNG finales sin pérdida y los prompts exactos están en `artifacts/hero-cinemagraph/`; `verification.json` registra cero cambios fuera de la máscara. `decoded-verification.json` comprueba también que la máscara de presentación mantiene alfa efectivo 0 sobre rostro y cuerpo en los 144 fotogramas, incluso si la compresión introduce valores residuales de alfa de hasta 2/255 cerca del borde.

`EditorialVideo` carga un WebM VP9 con alfa, 1024 × 1536, 24 fps y 6 segundos. Solo contiene los mechones; el rostro sigue siendo el `<Image>` estático. El pelo estático bajo el vídeo se recorta mediante `static-mask-v2.png` una vez decodificados ambos recursos. El vídeo coincide con el `object-fit` y posición de la imagen en todos los breakpoints. Su URL `/icons/landing/hair-loop-v2.webm` usa una carpeta pública ya excluida por el proxy de autenticación; no se modifica el proxy ni la seguridad de las rutas.

Se utiliza interpolación compensada por movimiento de FFmpeg, no interpolación neuronal. El montaje conserva el alfa en rango completo, limita de nuevo el vídeo a las zonas de cabello y utiliza un intervalo periódico con pre-roll. Los exports de escena son **1774 × 888, 24 fps, 12 segundos**, WebM y MP4 sin sonido. Esa resolución aprovecha las fuentes entregadas; no se anuncia 4K nativo. Los vídeos exportados no incluyen textos ni botones; en la landing siguen siendo HTML.

El cielo y la flor se animan por separado en la web. Pausa, movimiento reducido, visibilidad de la pestaña, salida de pantalla y errores de reproducción restauran o conservan la fotografía según corresponda. Los decodificadores sin alfa mantienen la imagen estática. Un fallo de red o de reproducción no deja la fotografía recortada.

Reproducción: `node scripts/build-hero-cinemagraph.mjs` monta los assets ya generados; no vuelve a llamar a ImageGen. `node scripts/verify-hero-cinemagraph.mjs` revisa la integridad de los PNG y del vídeo decodificado. Los archivos para descargar están en `artifacts/hero-cinemagraph/README.md`, y los ocho PNG se agrupan también en `keyframes.zip`.

## Alcance y verificación

El rediseño está limitado a `src/features/landing/` y `public/landing/`. No cambia autenticación, base de datos, cálculos, lógica de salud ni pantallas de la aplicación. Conserva los destinos de navegación y las demos locales; sus datos siguen marcados como ilustrativos y no se guardan.

La guía visual de esta superficie se documenta en `src/features/landing/DESIGN.md`; el sistema global de la aplicación se conserva.

Comprobaciones locales: compilación de producción, suite existente de Vitest y recorrido con Edge/Playwright de las ocho demos, menú y Escape, preguntas frecuentes, pausa, movimiento reducido, dos idiomas y dos temas a 320, 390, 768, 900, 1280 y 1440 px. El script y su salida están en `scratch/bloom/verify.mjs` y `scratch/bloom/verification.json`; los scripts usan Playwright ya instalado en el proyecto vecino, sin añadir dependencias. Las capturas quedan en `.impeccable/review/`.

Los destinos públicos y las entradas a la app se comprueban sin crear cuentas. Este recorrido no acredita registro real por correo, acceso con una cuenta permanente, sincronización de datos, Safari real ni un vídeo que todavía no se ha entregado.
