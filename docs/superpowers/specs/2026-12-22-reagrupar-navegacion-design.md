# Reagrupar funciones y aclarar pantallas

Estado: aprobado por la titular del producto el 22 de diciembre de 2026.

## Por qué

Con SOMP activo el menú tiene 15 destinos, 9 dentro de "Más", sin un criterio común. Móvil y escritorio difieren, una misma pantalla recibe varios nombres y algunas funciones aparecen en dos sitios. Se busca que cada función tenga un lugar y un nombre, y que cada pantalla muestre menos cosas a la vez.

## Estructura

Los mismos cinco grupos en móvil y escritorio:

| Grupo | Secciones |
| --- | --- |
| Inicio | Hoy, Tu ciclo, Para ti |
| Ciclo | Calendario, Mis ciclos, Alivio y preparación |
| Registrar | Diario, Medicación |
| Mi salud | SOMP, Patrones, Seguimientos, Mi progreso, Consulta |
| Cuidarme | Alimentación, Movimiento, Hábitos y piel, Plan semanal, Artículos |

- SOMP vive en Mi salud como primera sección, y solo aparece si el perfil muestra esas herramientas.
- Mi progreso conserva su nombre: además de medidas y fotos incluye el progreso en comidas, movimiento y hábitos.
- Consulta sale del kit de SOMP e incluye el acceso a exportar el informe.
- Cocina y compra viven en Alimentación. El plan semanal enlaza a ellas.
- Inicio pierde la fila de accesos directos.
- Mi jardín se abre desde Inicio. Ajustes, desde el perfil.

## Objetivos y límites

- No se eliminan funciones ni datos. No hay cambios de base de datos.
- Las rutas y los enlaces con parámetros o anclas existentes siguen funcionando.
- Se respetan los módulos elegidos por la usuaria, el modo invitada, el modo embarazo y el modo de días difíciles.
- Español e inglés, controles de al menos 40 px, texto de al menos 12 px y roles ARIA en pestañas.
- Fracaso: que alguna función quede sin acceso, o que haya que aprender un nombre distinto en cada dispositivo.

## Enfoques

1. **Grupos nuevos sobre las rutas actuales, más limpieza de pantallas (elegido).** Conserva enlaces y ataca las dos causas de la dispersión.
2. **Cambiar solo el menú.** Más rápido, pero deja las pantallas cargadas y los duplicados.
3. **SOMP como entrada propia.** Más visible, pero separado de patrones y consulta. Descartado por la decisión sobre Mi salud.

## Entregas

1. Menú, navegación entre secciones y nombres.
2. Inicio, Ciclo y duplicados.

## A criterio de quien construye

Componentes, iconos, forma de las pestañas y orden de las tarjetas dentro de cada bloque.
