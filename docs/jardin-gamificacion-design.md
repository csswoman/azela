# Documento de Diseño: Gamificación Amable ("Mi Jardín Botánico") y Benchmark de App Store

**Fecha:** 23 de noviembre de 2026  
**Proyecto:** Azela  
**Estado** · Implementado en `/garden`. Las secciones de diseño originales se conservan como referencia.

## Funcionamiento actual

Las ocho plantas representan hidratación, movimiento, descanso, ánimo, diario, productos de cuidado personal, inicio o cierre de seguimientos y reflexión semanal. El sueño importado solo cuenta para descanso. Cada planta suma como máximo un cuidado por día, independientemente de la cantidad registrada. Las pausas no restan progreso.

El crecimiento pasa por brote, capullo, floración, plena floración, ramo y madurez al acumular 0, 1, 3, 7, 21 y 60 cuidados. La colección sigue hasta 180 cuidados entre todas las plantas. Se pueden elegir macetas, especies, colores, orden, plantas visibles, visitantes y ambiente. El tema estacional cambia con el mes seleccionado.

La migración `20261229000000_botanical_garden.sql` incorpora la función `garden_months`, que reconstruye los meses anteriores con recuentos por planta. El mes actual combina las lecturas sincronizadas con los registros locales pendientes. El historial muestra el crecimiento acumulado con la distribución actual. Las correcciones de registros no revocan hitos ya obtenidos.

La tabla privada `garden_state` guarda el diseño, los máximos mensuales y las fechas de reflexión. Los cambios concurrentes de diseño se combinan por propiedad y planta. Si se edita la misma propiedad prevalece el último cambio local sincronizado. Las reflexiones de la misma semana se cuentan una vez. El navegador conserva una copia por cuenta, los tipos de hábito y los días de actividad del mes en curso. Cerrar sesión borra la copia local. Si hay cambios pendientes, hay que sincronizarlos antes de confirmar la salida para conservarlos.

Sin conexión se usan los datos disponibles en el dispositivo y se avisa de la lectura parcial. Una primera carga en un dispositivo nuevo requiere conexión para recuperar el historial. El jardín es independiente de Gemini.

**Documentos relacionados:** [PRODUCT.md](file:///d:/proyectos/cycle-sync/PRODUCT.md), [comparativa-josie.md](file:///d:/proyectos/cycle-sync/docs/comparativa-josie.md), [Botanical.tsx](file:///d:/proyectos/cycle-sync/src/components/ui/Botanical.tsx)

---

## 1. Contexto e Investigación de Competidores (App Store)

Se realizó un análisis exhaustivo de 6 aplicaciones destacadas en la App Store (analizando propuestas de valor, modelos de suscripción y, en especial, sus **historiales de versiones / changelogs** reales).

### Resumen del Benchmark de Versiones

| App | Versión actual | Desarrollador | Hallazgos del Changelog y Funcionalidades Clave |
| :--- | :--- | :--- | :--- |
| **PMOS Pal: Ease PCOS/PMOS Daily** (`6792723712`) | v1.1.4 | WILD WONDER LIMITED | Adopta explícitamente el término **PMOS** (*Polyendocrine Metabolic Ovarian Syndrome*). Enfocada en nutrición y ciclos irregulares sin presión de perfección. En sus logs destacan correcciones en la cámara por parpadeos (*flickering*), inclusión de capas de bloqueo para evitar toques involuntarios durante la carga y retroalimentación háptica. |
| **Floora: PCOS Pal** (`6791957021`) | v1.1.1 | WILD WONDER LIMITED | En su actualización mayor v1.1.1 incorporó **tres modos de ciclo de vida**: 1) *Track cycle* (ciclo y síntomas), 2) *Get pregnant* (fertilidad con SOP), y 3) *Track pregnancy* (embarazo semana a semana con foco en riesgos metabólicos). Optimización constante de escaneo de alimentos. |
| **PCOS AI: Period & Diet Tracker** (`6777263640`) | v4.0 | Acarin LLC | Historial de versiones más dinámico (de v1.0 a v4.0):<br>• **v3.2/v3.3:** Reconstrucción del escáner de alimentos para leer **etiquetas nutricionales y envases**; explica el *por qué* ayuda o perjudica en el SOP; detección automática por reloj (desayuno/almuerzo/cena sin clics).<br>• **v3.0:** Cambio de rueda de peso por **slider deslizante**; meta de peso dibujada como curva real (no recta).<br>• **v2.9:** Tarjeta educativa para anticonceptivos (explica qué ocurre con la ovulación en lugar de ocultar la pantalla).<br>• **v2.0/v3.7:** Gamificación con XP y widget con **Modo Privacidad** (muestra solo una mascota sin datos médicos visibles). |
| **Cystra: PCOS Diet y SOP** (`6789583639`) | v1.0.3 | Summit Digital Group | Enfoque médico integral en español (hormonas, insulina, ciclo y piel). Bóveda de análisis de laboratorio (testosterona, insulina, AMH, HbA1c), suplementos y medicamentos específicos (inositol, metformina, espironolactona) y asistente IA con cita de fuentes. En **v1.0.1** añadieron de inmediato botón de *"Solicitar funcionalidad / Feedback"* en Ajustes. |
| **PCOS Food Scanner & Diet** (`6758026119`) | v1.0.3 | kozi publishing | Enfoque monoproducto de compra: escaneo de código de barras o foto de tabla nutricional. No cuenta calorías; evalúa carbohidratos netos vs. fibra, detecta +50 nombres ocultos de azúcares y sugiere *Smarter Swaps* (reemplazos saludables de antojos). Sin registro obligatorio (*privacy-first*). |
| **Flo: Ciclo menstrual y periodo** (`1038369065`) | v10.11.1 | FLO HEALTH UK LIMITED | Líder masivo (500M+). Modo anónimo con certificación ISO 27001/27701, modos por etapas de vida (periodo, fertilidad, embarazo, perimenopausia) y función de compartir con pareja (*Flo Parejas*). |

---

## 2. Visión del Producto: "Mi Jardín Botánico"

### Intención y Propósito
El síndrome de ovario poliquístico / síndrome ovárico metabólico poliendocrino (PMOS) es una condición crónica, variable y a menudo frustrante. Las aplicaciones tradicionales de gamificación basadas en "rachas estrictas" (*streaks* punitivos) o avatares que mueren si la usuaria no registra provocan culpa, estrés y abandono durante los días de fatiga o brotes de síntomas.

**"Mi Jardín Botánico"** introduce una **gamificación amable (*gentle gamification*)**:
1. **Espacio visual dedicado:** Una vista personal donde los hábitos cotidianos (agua, sueño, movimiento, mindfulness/calma) se representan como especies botánicas vivas.
2. **Cero marchitamiento (*No Wilting*):** Las plantas **nunca mueren, no se secan a color marrón ni se reinician a cero**. Si la usuaria pasa días sin registrar, la planta simplemente entra en un estado sutil de *reposo* (*"esperando agua/cuidado"*).
3. **Mantenimiento automático:** El acto de registrar el día en el Daily Log o completar un hábito riega y activa automáticamente las flores correspondientes, celebrando el regreso sin reclamos.
4. **Hitos acumulativos de vida (*Lifetime Achievements*):** En lugar de medir solo si hoy cumpliste el 100%, la pantalla celebra el volumen histórico total de autocuidado acumulado: litros de agua bebidos, horas de ejercicio realizadas, noches de descanso registradas y días de hábitos cultivados.
5. **Personalización:** La usuaria puede elegir qué especie botánica representa cada hábito y qué plantas mostrar en su bancal principal.

---

## 3. Goals, Non-Goals y Anti-Goals

### Objetivos (Goals)
* Diseñar una vista dedicada (`/garden` o pestaña en Hábitos) que conecte el registro diario con una recompensa visual inmediata.
* Reutilizar y potenciar los componentes botánicos vectoriales ya existentes en [Botanical.tsx](file:///d:/proyectos/cycle-sync/src/components/ui/Botanical.tsx) (`Stem`, `Flower`, tulipanes, margaritas, capullos).
* Calcular hitos históricos acumulados en tiempo real a partir de los datos que ya existen en el almacenamiento local del usuario (IndexedDB/Dexie).
* Ofrecer un menú de personalización para asignar qué flor/especie corresponde a cada hábito.
* Mantener el principio *offline-first* estricto de Azela: el jardín debe cargar y actualizarse al 100% sin conexión.

### No-Objetivos (Non-Goals)
* No es un videojuego complejo de gestión de recursos, granjas virtuales o recolección de monedas.
* No incluye micropagos, compras dentro de la app ni venta de semillas virtuales.
* No sustituye la vista funcional de registro diario (`DailyLog` y `Habits`); actúa como una capa motivacional y de resumen.

### Anti-Objetivos (Anti-Goals)
* **Prohibido el castigo visual:** Las flores nunca deben marchitarse, ponerse grises o morir. La ausencia de registro no es un fracaso; es simplemente una pausa en el cuidado.
* **Cero sobrecarga de red:** No crear llamadas pesadas a APIs ni bloqueos de red para renderizar animaciones o calcular totales.
* **No animaciones intrusivas:** Respetar la configuración de accesibilidad `prefers-reduced-motion` existente en el proyecto.

---

## 4. Enfoques Técnicos Evaluados y Decisión

### Enfoque 1: Reactivo y Offline-First (Elegido)
* **Cálculo de hitos acumulativos:** Se agregan en el cliente mediante hooks existentes (`useHabits`, `useWorkoutLogs`, `useDailyLogs`). Por ejemplo:
  $$\text{Litros totales} = \sum (\text{valor de habit\_logs donde tipo}=\text{'water'})$$
  $$\text{Horas totales de movimiento} = \sum (\text{duración en minutos de workout\_logs}) / 60$$
  $$\text{Horas de sueño} = \sum (\text{sleep\_hours de daily\_logs})$$
* **Estado de mantenimiento:** La planta del hábito $H$ hoy se encuentra *Florecida y Regada* si existe un log con fecha de hoy; de lo contrario, muestra el estado *En reposo (tierra seca / esperando agua)*.
* **Personalización:** Las preferencias de qué flor corresponde a cada hábito se guardan en `localStorage` o perfil local de la usuaria.
* **Justificación de la elección:** Respeta al 100% las directrices del proyecto: diff mínimo, cero migraciones SQL remotas en Supabase, funcionamiento instantáneo sin internet y aprovechamiento de código existente.

### Enfoque 2: Tablas dedicadas en Servidor (Descartado)
* **Descripción:** Crear tablas `user_garden_plants` y `user_garden_milestones` en Supabase con triggers que actualicen contadores en cada `INSERT`/`UPDATE`.
* **Razón del descarte:** Añade deuda técnica innecesaria, riesgo de desincronización offline en Dexie, latencia de red y duplicación de datos históricos ya presentes en las tablas de logs.

---

## 5. Especificación de la Experiencia de Usuario (UI/UX)

### 5.1. Estructura de la Pantalla

```text
┌────────────────────────────────────────────────────────┐
│  🌿 Mi Jardín Botánico                 [Personalizar ⚙️]│
│  "Un espacio vivo que crece a tu ritmo y sin prisa"    │
│                                                        │
│  ┌──────────────────────────────────────────────────┐  │
│  │                     EL BANCAL                    │  │
│  │                                                  │  │
│  │        🌸 (Sueño)        🌼 (Agua)   🌷 (Fuerza) │  │
│  │      Flor en calma     Flor viva    Brote tierno │  │
│  │        [Regada ✓]      [Regada ✓]   [En reposo 💧│  │
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│  ℹ️ Hoy: 2 de 3 plantas cuidadas con tus registros.    │
├────────────────────────────────────────────────────────┤
│  🏆 Hitos Acumulados de Autocuidado                   │
│                                                        │
│  ┌──────────────────────┐    ┌──────────────────────┐  │
│  │ 💧 42.5 Litros       │    │ 🏃‍♀️ 8.2 Horas         │  │
│  │ Agua total registrada│    │ Movimiento y fuerza  │  │
│  └──────────────────────┘    └──────────────────────┘  │
│  ┌──────────────────────┐    ┌──────────────────────┐  │
│  │ 🌙 134 Horas         │    │ 🌱 32 Días           │  │
│  │ Sueño reparador      │    │ Días con registro    │  │
│  └──────────────────────┘    └──────────────────────┘  │
├────────────────────────────────────────────────────────┤
│  🌼 Especies en cultivo                                │
│  • Margarita del Agua (Nivel 3 · Plena floración)      │
│  • Loto del Descanso (Nivel 2 · Crecimiento activo)    │
│  • Tulipán del Movimiento (Nivel 1 · Brote nuevo)      │
└────────────────────────────────────────────────────────┘
```

### 5.2. Estados Visuales de las Plantas
1. **Brote (Etapa inicial / Hábito recién adoptado):**
   * Tallo bajo con 2 hojas pequeñas y capullo cerrado (`head="bud"` en `Botanical.tsx`).
2. **Crecimiento (Consistencia semanal):**
   * Tallo intermedio con curvatura suave y 3 hojas (`bend`, `leaves=3`).
3. **Plena Floración (Día registrado / meta cumplida):**
   * Flor abierta con pétalos de color según la paleta del tema (`blossom`, `daisy`, `tulip`), con animación suave de respiración (`anim-breathe`).
4. **Estado de Reposo (Día sin registro):**
   * La flor conserva su estructura y colores, pero la base muestra una sutil insignia de gota translúcida: *"Lista para recibir agua con tu próximo registro"*. **Nunca cambia a colores marrones ni pierde hojas**.

### 5.3. Catálogo de Especies Botánicas Personalizables
Aprovechando `FLOWER_HEADS` y las variables de color del sistema de diseño (`--leaf-fresh`, `--petal`, `--coral`, `--sun`):
* **Margarita Silvestre (`daisy`):** Asignable por defecto a **Hidratación / Agua** (asociada a frescura y claridad).
* **Tulipán Suave (`tulip`):** Asignable por defecto a **Movimiento / Entrenamiento** (asociado a fuerza y tallo erguido).
* **Flor de Cerezo / Loto (`blossom`):** Asignable por defecto a **Sueño / Descanso** (asociada a calma nocturna).
* **Capullo de Lavanda / Flor Dorada (`sun`):** Asignable a **Mindfulness / Cuidado Personal**.

---

## 6. Funcionalidades Complementarias Aprendidas de los Competidores para Fases Posteriores

A partir de la revisión de las apps investigadas, se identifican las siguientes extensiones sinérgicas para Azela:
1. **Escaneo de etiquetas nutricionales enfocado en PMOS:** Extender el uso de Gemini en la PWA (que ya lee analíticas médicas) para leer fotos de ingredientes y avisar de azúcares ocultos y relación fibra/carbohidratos netos, al estilo de *PCOS Food Scanner* y *PCOS AI v3.2*.
2. **Tarjeta explicativa de Anticonceptivos:** Mostrar contexto clínico en el seguimiento del ciclo cuando se toman anticonceptivos hormonales (lección de *PCOS AI v2.9*).
3. **Canal de feedback en Ajustes:** Añadir *"Sugerir una función / Enviar comentario"* para escuchar a las usuarias beta (lección de *Cystra v1.0.1*).

---

## 7. Próximos Pasos (Cuando se decida planificar la implementación)

1. **Aprobación de este documento de diseño.**
2. **Creación del Plan de Implementación paso a paso:**
   * Módulo de cálculo de agregaciones históricas en `src/lib/garden/milestones.ts`.
   * Componente visual del bancal de plantas `GardenBed.tsx` extendiendo `Botanical.tsx`.
   * Vista de pantalla `src/features/garden/GardenView.tsx` y ruta correspondiente.
   * Modal de personalización de flores.
   * Pruebas unitarias de cálculo de métricas históricas offline.
