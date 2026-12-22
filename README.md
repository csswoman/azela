# Azela

**Azela te ayuda a conocer tu cuerpo, entender tus cambios y cuidar de ti, sea cual sea tu ciclo.**

Azela es un diario de salud femenina especializado en el acompañamiento del síndrome ovárico metabólico poliendocrino (SOMP). Puedes usarlo con ciclos regulares o irregulares, tanto si tienes un diagnóstico como si estás buscando respuestas o simplemente quieres conocer mejor tu cuerpo.

[Conoce Azela](https://csswoman-azela.vercel.app/)

## ¿Qué quieres entender de tu cuerpo?

**¿Qué suele pasar antes de mi regla?** Consulta tu calendario, compara la duración de tus ciclos y revisa qué síntomas se repiten antes de menstruar. Cuando hay información suficiente, puedes consultar un intervalo estimado para tu próxima regla.

**¿Y si todavía no me ha llegado?** Puedes seguir registrando energía, descanso, dolor o cambios en la piel aunque desconozcas tu fase. También puedes anotar un sangrado dudoso sin cambiar tus predicciones hasta que lo confirmes.

**¿Qué ha cambiado desde mi última consulta?** Revisa tus registros junto con las tomas, los efectos secundarios y los resultados de laboratorio. Guarda tus preguntas y elige qué incluir en el informe que llevarás a consulta.

## Tu salud, en contexto

- **Ciclo y bienestar.** Registra periodos, intensidad del sangrado, ánimo, energía y sueño. Anota cuánto interfiere el dolor en tu día.
- **Seguimientos personales.** Elige qué observar durante varios días, semanas o ciclos, desde el acné y el cansancio hasta la hinchazón, el dolor menstrual o un nuevo tratamiento.
- **Seguimiento del SOMP.** Registra síntomas, resultados de laboratorio, medicación y efectos secundarios. Revisa correlaciones entre síntomas, fase del ciclo y medicación, y compara observaciones antes y después de cambios, sin interpretarlas como prueba de causalidad.
- **Gráficas de laboratorio.** Visualiza la evolución de marcadores como glucosa, andrógenos e índice HOMA-IR en el tiempo para llegar mejor preparada a tus consultas con especialistas.
- **Consultas médicas.** Guarda preguntas y observaciones estructuradas por tipo (diagnóstico, ajuste de tratamiento, resultado de examen, entre otros), y genera un informe PDF con las secciones que elijas para compartirlo cuando quieras.
- **Nutrición y movimiento.** Explora recetas, consulta tendencias de glucosa después de las comidas, organiza comidas y entrenamientos, y lleva un registro de tus hábitos.
- **Cuidado personal.** Registra, de forma opcional, rutinas y productos, cambios en la piel y fotos privadas de progreso.
- **Compartir con tu pareja.** Elige si quieres compartir una tarjeta de bienestar, periodos desde una fecha determinada o fechas íntimas seleccionadas. Puedes retirar el acceso.
- **Asistente con IA.** Elige qué categorías de datos autorizas para consultar sobre tus registros.
- **Modo sin números.** Puedes ocultar calorías, macronutrientes, peso y cintura en la aplicación y el informe.
- **Mi jardín.** Revisa tu semana y cuida un jardín opcional que conserva tu progreso aunque te tomes un descanso.

Azela está disponible en español e inglés, se puede instalar como aplicación web y permite guardar algunos registros sin conexión para sincronizarlos después. Algunas funciones requieren conexión.

Azela no ofrece diagnósticos ni sustituye la atención de un profesional de salud. Las sugerencias y estimaciones sirven para acompañar el registro personal.

## Privacidad y control

Puedes activar un bloqueo con PIN en tu dispositivo, descargar tus registros en JSON o exportar categorías en CSV y eliminar tu cuenta. Tú eliges qué compartir con tu pareja y puedes retirar el acceso. Las funciones de IA solicitan consentimiento antes de enviar datos.

Las fotos de progreso son privadas y no se incluyen en los informes médicos ni en la información compartida con la pareja. Más detalles en [fotos privadas](docs/fotos-privadas.md) y [compartir con tu pareja](docs/parejas.md).

## Tecnología

Azela está construida con [Next.js](https://nextjs.org/), [React](https://react.dev/) y [TypeScript](https://www.typescriptlang.org/). Utiliza [Supabase](https://supabase.com/) para autenticación, base de datos y almacenamiento; [Dexie](https://dexie.org/) para almacenamiento local; [Serwist](https://serwist.pages.dev/) para la aplicación web instalable; y [Google Gemini](https://ai.google.dev/) para las funciones opcionales de IA.

## Desarrollo local

Necesitas Node.js 20.9 o posterior, un proyecto de Supabase y la [CLI de Supabase](https://supabase.com/docs/guides/cli). Para usar las funciones de IA también necesitas una clave de Gemini.

```bash
git clone https://github.com/csswoman/azela.git
cd azela
npm install
cp .env.example .env.local
```

Completa las variables de `.env.local` con las credenciales de tu proyecto. Después, vincula la CLI con tu proyecto de Supabase y aplica las migraciones antes de iniciar la aplicación:

```bash
npx supabase link --project-ref TU_PROJECT_REF
npx supabase db push
npm run dev
```

La aplicación estará disponible en `http://localhost:3000`. Las variables de entorno y las integraciones opcionales están documentadas en [.env.example](.env.example). Las claves de servicio deben permanecer en el servidor.

| Comando | Función |
| --- | --- |
| `npm run dev` | Inicia el servidor de desarrollo |
| `npm run build` | Genera la compilación de producción |
| `npm start` | Inicia el servidor de producción |
| `npm run lint` | Comprueba los tipos de TypeScript |
| `npm test` | Ejecuta las pruebas con Vitest |

El código fuente describe las capacidades del proyecto; su disponibilidad depende de la configuración y las migraciones del entorno donde se despliegue.
