# Fase 1: cerrar brechas existentes

Estado: aprobado el 2026-12-26.

## Intención

Que la app cuide a la usuaria en su momento más vulnerable (modo sin números) y que la consulta
médica salga mejor (evolución de análisis en el PDF, controles accionables), antes de construir nada nuevo.

## Alcance

1. **Conclusión SOMP en el dashboard.** Encima de los tres datos actuales de la barra SOMP;
   reemplaza el aviso de glucosa.
   - Orden: controles vencidos (el más atrasado primero), tomas cuya hora ya pasó, controles sin registro.
   - Máximo tres filas, cada una con su acción, y "Ver todos" hacia el kit.
   - Sin registro: texto neutro, sin tono de alarma.
   - Nada que atender: "Nada pendiente por hoy". Nunca "todo está bien": la app solo conoce lo registrado.
   - Si algún dato no carga, se dice y no se concluye nada.
   - Modo sin números: sin conteos ni días ("Perfil lipídico, pendiente").
2. **Controles en el kit SOMP.** Lista ordenada por urgencia, con botones visibles para registrar
   el resultado o acordar una fecha.
3. **PDF.** Sección "Evolución de análisis": una gráfica pequeña por marcador con dos o más
   resultados, con fechas, valores y rango. Sigue la selección de la sección de análisis y no se
   incluye en modo sin números.
4. **Modo sin números.** Los puntajes de bienestar y de vello pasan a palabras. Pruebas que eviten
   que reaparezcan cifras en el dashboard.

## No objetivos

- Ocultar las cifras del ciclo (día del ciclo, días hasta la regla): siguen visibles.
- Sincronizar entre dispositivos las fechas acordadas con la médica (hoy solo locales).
- Rehacer la gráfica por marcador que ya existe en la app.

## Restricciones

- Todo texto en español e inglés. Observaciones, nunca diagnósticos; manda el rango del laboratorio.
- Una sola regla para los controles: la del plan de controles existente, con las fechas acordadas.
- Sin dependencias ni migraciones nuevas.

## Enfoques

- **Elegido: ampliar lo existente** (barra SOMP, tarjeta de controles, documento del informe).
  Reutiliza reglas y estilos; toca varios archivos.
- Tarjeta nueva de resumen en el dashboard: más aislada, pero repite los datos de la barra actual.
- Solo enlazar al kit desde el dashboard: más barato, pero no da el vistazo de 10 segundos.

## A criterio de quien construye

Nombres, reparto en archivos, tamaño de las gráficas del PDF y redacción exacta de las palabras.
