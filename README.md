# Azela

Azela es un diario de salud para registrar cómo te sientes, observar cambios y preparar tus consultas. Está pensado para acompañar a mujeres con síndrome ovárico metabólico poliendocrino (SOMP) y también a quienes quieren conocer mejor su ciclo y sus hábitos.

[Conoce Azela](https://csswoman-azela.vercel.app/)

![Vista de Azela](https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6)

## Tu salud, en contexto

Azela reúne el ciclo, los síntomas y las rutinas en un mismo lugar. Las predicciones del ciclo son estimaciones: el registro sigue siendo útil si tus ciclos son irregulares o no conoces tu fase.

- **Ciclo y bienestar:** registra periodos, síntomas, estado de ánimo, energía, sueño y otros cambios diarios. Consulta tu calendario y la evolución de tus registros.
- **Seguimiento del SOMP:** registra síntomas, resultados de laboratorio, medicación y efectos secundarios. Revisa correlaciones entre síntomas, fase del ciclo y medicación, y compara observaciones antes y después de cambios, sin interpretarlas como prueba de causalidad.
- **Gráficas de laboratorio:** visualiza la evolución de marcadores como glucosa, andrógenos e índice HOMA-IR en el tiempo para llegar mejor preparada a tus consultas con especialistas.
- **Consultas médicas:** guarda preguntas y observaciones estructuradas por tipo (diagnóstico, ajuste de tratamiento, resultado de examen, entre otros), y genera un informe PDF con las secciones que elijas para compartirlo cuando quieras.
- **Nutrición y movimiento:** explora recetas, consulta tendencias de glucosa después de las comidas, organiza comidas y entrenamientos, y lleva un registro de tus hábitos.
- **Cuidado personal:** registra, de forma opcional, rutinas y productos, cambios en la piel y fotos privadas de progreso.
- **Compartir con tu pareja:** elige si quieres compartir una tarjeta de bienestar, periodos desde una fecha determinada o fechas íntimas seleccionadas. Puedes retirar el acceso.
- **Asistente con IA:** consulta sobre tus registros y utiliza herramientas de análisis con consentimiento previo.
- **Modo sin números:** actívalo si prefieres no ver cifras de registro en ninguna pantalla ni en el PDF, pensado para quienes manejan ansiedad alimentaria.

Azela está disponible en español e inglés, se puede instalar como aplicación web y permite guardar algunos registros sin conexión para sincronizarlos después. Algunas funciones requieren conexión.

Azela no ofrece diagnósticos ni sustituye la atención de un profesional de salud. Las sugerencias y estimaciones sirven para acompañar el registro personal.

## Privacidad y control

Tus datos de salud son personales. Azela utiliza cuentas individuales y políticas de acceso a los datos; compartir con una pareja es opcional y requiere elegir qué información mostrar. Las funciones de IA solicitan consentimiento antes de enviar datos. También puedes exportar tus registros o eliminar tu cuenta.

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
