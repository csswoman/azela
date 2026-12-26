# Fase 2: una consulta real, de principio a fin

Estado: enfoque aprobado el 2026-12-26. Los detalles marcados como «propuesta» están por revisar.

## Intención

Que una usuaria con SOMP llegue a su consulta con un informe que su especialista use de verdad, y
que por eso recomiende Azela. Casi todo lo propuesto en los tres caminos (clínico, glucémico y
registro diario) ya existe en código: esta fase conecta el recorrido y comprueba si funciona.

## Alcance

1. **Portada del informe.** La primera página se lee en un minuto; el detalle empieza en la segunda.
   - Qué cambió desde la última consulta (o en el periodo elegido, si no hay consulta anterior).
   - Evolución de análisis, tratamiento actual y hasta tres preguntas, en el orden que ella les dio.
   - Solo usa las secciones incluidas en el informe. En modo sin números no lleva análisis ni adherencia.
   - Propuesta: máximo cuatro cambios, dos gráficas (primero lo que está fuera de rango) y cuatro
     tratamientos, para que quepa en una página. Lo que no cabe se cuenta («y 2 más»).
   - Propuesta: sin portada si el informe tiene una sola sección, porque la repetiría.
2. **Compartir desde el móvil.** Junto a la descarga, en la hoja del informe de Consulta.
   - Dos pasos: preparar el PDF y ver qué partes contiene; después, compartir. Nada se envía solo.
   - Si el dispositivo no permite compartir archivos, solo aparece la descarga.
3. **Cierre después de la cita.** Pasada la fecha: «¿Llevaste el informe?» y, si lo llevó, «¿Le sirvió
   a tu médica?» (Sí / Lo miró un poco / No lo miró). Al terminar, lleva a anotar las indicaciones.
   - Propuesta: aviso en el inicio durante los 7 días siguientes, hasta que responda o lo descarte.
   - Propuesta: las respuestas se guardan en su dispositivo. «Copiar mis respuestas» genera un texto sin
     nombre, fecha ni datos de salud, que ella envía si quiere. Ese es el consentimiento.
4. **Glucosa desde el registro diario.** Valor, comida, y 1 h o 2 h después, sin salir del registro.
   - Solo con las herramientas de SOMP activas. Se guarda con un botón y requiere conexión, como hoy.
   - Propuesta: acepta de 20 a 600 mg/dL, para detectar valores escritos en mmol/L.

## La beta

De 5 a 8 mujeres con SOMP, a ser posible con cita en las próximas semanas. **Por confirmar:** si ya
hay participantes. El desarrollo no depende de ello; la decisión siguiente, sí.

| Resultado | Siguiente paso |
|---|---|
| Al menos la mitad lleva el informe y su médica lo mira («Sí» o «Lo miró un poco») | Seguir en el eje clínico |
| No llegan a la cita con datos suficientes | Mejorar el registro diario |
| Registran glucosa por iniciativa propia | Considerar el eje glucémico |

Con tan pocas usuarias, esto orienta; no demuestra.

## No objetivos

- Exportar gráficas sueltas, enlaces públicos al informe o envío a profesionales.
- Funciones nuevas del eje glucémico.
- Analítica automática o sincronizar las respuestas entre dispositivos.
- Cambiar la página de exportación, más allá de que su PDF también gana la portada.

## Restricciones

- Español e inglés. Observaciones, nunca diagnósticos ni eficacia; manda el rango del laboratorio.
- Sin dependencias ni migraciones nuevas.
- Las cifras del ciclo y las dosis siguen visibles en modo sin números.
- Parte de la fase 1, ya en commits en `fix/privacy-and-reliability`: usa su evolución de análisis.

## Enfoques

- **Elegido: recorrido completo de la consulta.** Une piezas existentes y permite saber si sirven.
- Completar la lista del camino A: solo faltaba exportar gráficas sueltas; aporta poco.
- Priorizar B o C: su valor depende de datos de uso que hoy no existen.

## A criterio de quien construye

Redacción exacta, estilos dentro del sistema actual y reparto interno de los componentes.
