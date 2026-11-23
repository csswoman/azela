# Catálogo de recetas: almacenamiento y crecimiento

## Optimización aplicada

Medición local del 23 de noviembre de 2026: 142 recetas, JSON fuente de 175 986 bytes y 146 imágenes de 17 614 067 bytes. Ocho JPG se optimizaron conservando sus rutas: el conjunto queda en 11 394 522 bytes, un 35,3 % menos. Es una medición de archivos; no demuestra una mejora equivalente de navegación o LCP.

- `src/data/catalogRecipes.json`: fuente editorial actual en español.
- `src/data/catalogRecipeTranslations.ts`: títulos y descripciones traducidos.
- `src/data/seedRecipes.ts`: adaptación al modelo de la aplicación. Ahora se importa dinámicamente desde `listLibrary`, cuando un consumidor pide recetas.
- `src/data/catalogPreview.generated.json`: cuatro sugerencias y referencias de fotos para el inicio. No contiene ingredientes ni preparación. Se regenera con `npm run recipes:preview` y antes de cada compilación de producción.
- El inicio pide a Supabase únicamente `title, image_url` para completar las fotos de recetas remotas. Nutrición y el planificador conservan la biblioteca completa para los filtros, preferencias alimentarias y lista de compras.
- `public/recipes`: imágenes actuales; no forman parte de la precarga de Serwist. Se guardan bajo demanda en la caché pública existente, limitada a 64 recursos y siete días (compartida con otros archivos públicos).
- Las tarjetas de la biblioteca mantienen carga normal en las primeras tres imágenes y carga diferida nativa en las demás. El contenedor reserva el espacio antes de descargar la imagen.

Miniaturas: `npm run recipes:thumbs` crea `public/recipes/thumbs/<nombre>.webp` (400 px, unos 20 KB cada una; 2,9 MB en total para 146). Ejecutarlo tras añadir o cambiar fotos y versionar el resultado. `RecipeCard` las usa con `srcset` solo para rutas `/recipes/...`. No se midió todavía el efecto en navegación real.

Auditar imágenes:

```sh
npm run recipes:images:audit
```

Optimizar las que exceden el presupuesto y volver a auditar:

```sh
npm run recipes:images:optimize
```

El presupuesto es de 120 KiB y 1200 píxeles en el lado mayor. El comando mantiene formato y URL, solo sustituye por archivos menores y no recodifica imágenes que ya cumplen. Es compresión con pérdida: conservar los originales de futuras fotos fuera de `public` y revisar visualmente el resultado. El presupuesto no exige volver a comprimir los WebP actuales que ya cumplen.

## Próxima arquitectura para una biblioteca amplia

La carga diferida del módulo separa su ejecución del JavaScript inicial del inicio. **Serwist todavía precarga ese fragmento JavaScript durante la instalación de la PWA**, confirmado en la compilación de producción: esta optimización no elimina el catálogo de la descarga de instalación. **Todavía se solicita la biblioteca completa al entrar en sus consumidores**; no hay paginación de datos ni carga individual de pasos. La paginación actual de 12 tarjetas es visual. La consulta remota conserva `select('*').limit(1000)` y no debe considerarse una solución para miles de recetas.

Antes de importar un gran lote, separar estas responsabilidades:

1. **Fuente editorial:** archivos de importación versionados o un panel editorial; nunca datos de salud personales. Usar un identificador explícito, estable e independiente del título, idioma y posición.
2. **Índice consultable:** Supabase para títulos por idioma, descripción corta, miniatura, tiempos, nutrición, categorías, región/país y claves de ingredientes. Consultar solo los campos de tarjeta, con filtros y paginación en el servidor. Los filtros por alimentos deben seguir funcionando sobre ingredientes normalizados; no eliminarlos al retirar la preparación del índice.
3. **Detalle por receta e idioma:** cargar ingredientes y pasos al abrir una receta. Mantener peticiones compartidas, reintento y protección frente a respuestas antiguas al cambiar de receta o cuenta.
4. **Imágenes:** publicar miniaturas de unos 400 px y detalles de hasta 1200 px en el bucket público `recipe-images` o CDN; utilizar rutas versionadas y `srcset`/`sizes`. Conservar una selección pequeña local. Separar imágenes públicas del catálogo de cualquier imagen privada.
5. **Offline:** catálogo esencial pequeño, detalles consultados o guardados explícitamente y caché limitada. Una visita online no garantiza que todo el catálogo quede disponible sin conexión. No almacenar respuestas autenticadas completas en la caché pública del service worker.

Supabase no es obligatorio por superar 30 o 50 recetas: importa el peso transferido, la frecuencia de edición y la necesidad de buscar/paginar. También se pueden servir un índice y detalles estáticos versionados. Para este proyecto, Supabase ya ofrece almacenamiento y permisos, pero mover el JSON entero allí sin separar índice y detalle mantendría el problema.

Validación para cerrar esa migración: navegación real antes/después con producción, misma máquina/red/caché y varias muestras; bytes transferidos, tiempo hasta primera tarjeta y detalle; búsqueda y filtros sobre todas las páginas; favoritos con identificadores anteriores; recetas propias; offline tras visitar una receta; cambios de cuenta y RLS desplegada. La compilación y los tests unitarios no sustituyen esas comprobaciones.

## Trabajo editorial para Gemini

Gemini se encarga de redactar y traducir; la integración, almacenamiento, tamaños y carga se mantienen separados de esa tarea. No se ha enviado ningún contenido a Gemini desde este trabajo.

Instrucción para un lote sobre el catálogo actual:

> Trabaja únicamente en el contenido de las recetas indicadas. Conserva el orden del catálogo y todos los títulos originales e `idSeed` existentes: hoy los identificadores publicados dependen del título original y de la posición. Añade recetas nuevas al final. No modifiques tipos, componentes, servicios, permisos, archivos generados ni migraciones. Conserva cantidades, unidades, porciones y significado entre idiomas. No inventes datos nutricionales ni atribuyas efectos terapéuticos; marca lo que requiera revisión. Entrega el lote editorial y una lista de dudas, sin publicar ni subir nada a Supabase.

Para nuevas recetas, usar las claves actuales del JSON (`title`, `description`, `category`, `ingredients`, `instructions`, `prepTime`, `servings`, `calories`, `protein`, `carbs`, `fat`, `tags`, `imageUrl`) y mantener las traducciones de título/descripción en el archivo de traducciones existente. Verificar el esquema de las recetas vecinas antes de crear el lote. Las fotos locales deben cumplir el presupuesto anterior.

Ingredientes y pasos completos en inglés, región y país pueden prepararse como entregable editorial aparte, asociado al identificador actual. **Esos campos aún no tienen integración en la aplicación**: no basta con añadir `ingredientsEn` o `instructionsEn` al JSON. La migración deberá incluir modelo, persistencia, importadores, selección de idioma, búsqueda, detalle y lista de compras. No mostrar una traducción parcial como si la receta completa estuviera disponible en inglés.

### Flujo con lotes

Gemini entrega un único archivo JSON (ver `docs/batches/ejemplo.json`) con dos listas:

- `recipes`: recetas nuevas. `id` obligatorio (`catalog-<slug>`, único), `category`, `ingredients` e `instructions` no vacíos. Pueden incluir `titleEn`, `descriptionEn`, `country`, `region`, `ingredientsEn`, `instructionsEn`. Se añaden al final del catálogo.
- `patches`: se identifican por el `title` original de una receta existente y solo pueden añadir `country`, `region`, `ingredientsEn`, `instructionsEn`, `titleEn` y `descriptionEn`. No pueden cambiar el contenido en español ni los ids.

```sh
npm run recipes:batch -- docs/batches/lote-01.json           # solo valida
npm run recipes:batch -- docs/batches/lote-01.json --write   # aplica a catalogRecipes.json
```

La validación rechaza títulos o ids repetidos, slugs inválidos, países que no estén en `src/lib/nutrition/countryNames.ts`, fotos inexistentes y listas en inglés incompletas o de distinta longitud que las españolas. Si se usa un país nuevo, añadirlo antes a ese archivo. Las fotos van en `public/recipes/<slug-del-titulo>.webp` y `imageUrl` empieza por `/recipes/`. Los originales se guardan fuera de `public`.

Prompt para Gemini (sustituye al anterior para lotes con estos campos):

> Prepara un archivo JSON con las claves `recipes` y `patches`, siguiendo exactamente el formato de `ejemplo.json`. No modifiques ningún otro archivo. Las recetas nuevas llevan un `id` único `catalog-<slug-del-titulo>`. `country` y `region` son slugs en minúscula sin tildes (`peru`, `arequipa`), y `country` debe ser uno de: argentina, bolivia, brasil, chile, colombia, costa-rica, cuba, ecuador, espana, italia, japon, mexico, panama, paraguay, peru, republica-dominicana, uruguay, venezuela. `ingredientsEn` e `instructionsEn` van juntos y tienen exactamente los mismos elementos, en el mismo orden, que `ingredients` e `instructions`. Conserva cantidades, unidades y porciones. No inventes datos nutricionales ni atribuyas efectos terapéuticos; si algo requiere revisión, anótalo en una lista de dudas aparte, fuera del JSON. Los parches usan el título original exacto de la receta.

Campos opcionales ya admitidos en `catalogRecipes.json` (llegan al modelo `Recipe`, pero la interfaz aún no los muestra):

- `id`: identificador explícito para recetas nuevas (`catalog-...`, único). Si falta, se usa la fórmula anterior con título y posición.
- `country`, `region`: slugs en minúscula (`peru`, `arequipa`).
- `ingredientsEn`, `instructionsEn`: deben venir juntos y con la misma longitud que `ingredients` e `instructions`. `catalogRecipes.test.ts` lo valida.

Después de integrar un lote compatible:

```sh
npm run recipes:preview
npm run recipes:images:audit
npx vitest run src/data/catalogRecipes.test.ts src/data/catalogPreview.test.ts src/data/nutritionTranslations.test.ts src/services/recipesService.test.ts src/hooks/useRecipes.test.ts
npm run build
```
