import type { Metadata } from 'next';
import Link from 'next/link';
import { OPEN_GRAPH_BASE, TWITTER_BASE } from '@/lib/site';
import { Logo } from '@/components/ui/Logo';
import { Icon } from '@/components/ui/Icon';

const description = 'Cómo Azela protege y gestiona tus datos de salud, ciclo y SOMP.';

export const metadata: Metadata = {
  title: 'Política de privacidad',
  description,
  alternates: { canonical: '/privacy' },
  openGraph: { ...OPEN_GRAPH_BASE, title: 'Política de privacidad · Azela', description, url: '/privacy' },
  twitter: { ...TWITTER_BASE, title: 'Política de privacidad · Azela', description },
};

interface PrivacySection {
  id: string;
  number: string;
  title: string;
  icon: string;
  summary: string;
}

const SECTIONS: PrivacySection[] = [
  {
    id: 'recopilacion',
    number: '01',
    title: 'Información recopilada',
    icon: 'inventory_2',
    summary: 'Cuenta, ciclo, síntomas y métricas wearables.',
  },
  {
    id: 'uso',
    number: '02',
    title: 'Cómo usamos tus datos',
    icon: 'favorite',
    summary: 'Sugerencias de fase, reportes y métricas personales.',
  },
  {
    id: 'seguridad',
    number: '03',
    title: 'Almacenamiento y seguridad',
    icon: 'lock',
    summary: 'Row Level Security, cifrado HTTPS y almacenamiento local.',
  },
  {
    id: 'terceros',
    number: '04',
    title: 'Servicios de terceros',
    icon: 'cloud_sync',
    summary: 'Infraestructura Supabase, Vercel e IA opcional bajo tu permiso.',
  },
  {
    id: 'derechos',
    number: '05',
    title: 'Tus derechos y control',
    icon: 'download',
    summary: 'Descarga completa JSON, borrado instantáneo y PIN.',
  },
  {
    id: 'retencion',
    number: '06',
    title: 'Retención y eliminación',
    icon: 'delete_sweep',
    summary: 'Borrado definitivo e inmediato sin copias residuales.',
  },
  {
    id: 'contacto',
    number: '07',
    title: 'Contacto y consultas',
    icon: 'mail',
    summary: 'Canales de soporte directo desde la app.',
  },
];

export default function PrivacyPage() {
  return (
    <div className="garden-canvas min-h-screen w-full text-foreground">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-8">
          <Link href="/" className="group flex items-center gap-2.5 text-foreground no-underline">
            <Logo size={32} className="transition-transform group-hover:rotate-45" />
            <span className="text-base font-semibold tracking-tight">Azela</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border/80 bg-card px-4 text-xs font-semibold text-foreground no-underline transition-all hover:bg-surface-hover hover:shadow-xs active:translate-y-0.5 sm:text-sm"
            >
              <Icon name="arrow_back" size={16} />
              <span>Volver a la landing</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12 md:py-16">
        {/* Hero Section */}
        <div className="max-w-3xl">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-leaf">
            Documento legal y de seguridad
          </p>
          <h1 className="m-0 text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
            Política de Privacidad
          </h1>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
            En Azela, tu salud es información sensible que te pertenece a ti y a nadie más.
            Esta política detalla qué datos tratamos, cómo los protegemos y cómo conservas el control absoluto sobre ellos.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span><strong>Vigencia:</strong> Noviembre de 2026</span>
            <span aria-hidden="true" className="text-border">•</span>
            <span><strong>Alcance:</strong> Web &amp; PWA (Español)</span>
            <span aria-hidden="true" className="text-border">•</span>
            <span><strong>Modelo:</strong> Offline-first con RLS</span>
          </div>
        </div>

        {/* Core Guarantees Banner */}
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-border/70 bg-card/90 p-5 sm:p-6 shadow-xs">
            <div className="flex size-9 items-center justify-center rounded-xl bg-leaf/10 text-leaf">
              <Icon name="verified_user" size={19} />
            </div>
            <h2 className="mb-1.5 mt-3.5 text-base font-semibold text-foreground">Sin venta de datos</h2>
            <p className="m-0 text-xs sm:text-sm leading-relaxed text-muted-foreground">
              Tus registros nunca se comercializan, no hay publicidad de terceros ni perfilado para anunciantes.
            </p>
          </div>

          <div className="rounded-2xl border border-border/70 bg-card/90 p-5 sm:p-6 shadow-xs">
            <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon name="shield_lock" size={19} />
            </div>
            <h2 className="mb-1.5 mt-3.5 text-base font-semibold text-foreground">Privacidad por diseño</h2>
            <p className="m-0 text-xs sm:text-sm leading-relaxed text-muted-foreground">
              Cada cuenta solo puede leer sus registros mediante políticas estrictas en Supabase (RLS).
            </p>
          </div>

          <div className="rounded-2xl border border-border/70 bg-card/90 p-5 sm:p-6 shadow-xs">
            <div className="flex size-9 items-center justify-center rounded-xl bg-sun/15 text-sun-ink">
              <Icon name="wifi_off" size={19} />
            </div>
            <h2 className="mb-1.5 mt-3.5 text-base font-semibold text-foreground">Funciona sin conexión</h2>
            <p className="m-0 text-xs sm:text-sm leading-relaxed text-muted-foreground">
              Los registros se guardan en tu dispositivo y se sincronizan a la nube únicamente cuando tú tienes conexión.
            </p>
          </div>
        </div>

        {/* Two Columns Layout: Navigation Outline + Detailed Content */}
        <div className="mt-12 grid gap-10 lg:grid-cols-[240px_1fr] lg:gap-14">
          {/* Quick Index / Sticky Outline on Desktop */}
          <aside className="hidden lg:block">
            <div className="sticky top-20 rounded-2xl border border-border/70 bg-card/60 p-4 backdrop-blur-xs">
              <p className="m-0 mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Índice de secciones
              </p>
              <nav className="flex flex-col gap-1" aria-label="Secciones del documento">
                {SECTIONS.map((sec) => (
                  <a
                    key={sec.id}
                    href={`#${sec.id}`}
                    className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium text-muted-foreground no-underline transition-colors hover:bg-surface-hover hover:text-foreground"
                  >
                    <span className="font-mono text-[11px] text-muted-foreground/70">{sec.number}</span>
                    <span className="truncate">{sec.title}</span>
                  </a>
                ))}
              </nav>
            </div>
          </aside>

          {/* Main Document Content */}
          <div className="space-y-12">
            {/* Section 01 */}
            <section id="recopilacion" className="scroll-mt-24 border-b border-border/60 pb-10">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <span>01</span>
                <span aria-hidden="true">/</span>
                <span>DATOS TRATADOS</span>
              </div>
              <h2 className="mb-4 mt-2 text-xl font-bold tracking-tight sm:text-2xl">
                1. Información que Recopilamos
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Azela recopila únicamente los datos necesarios para brindar el acompañamiento de tu ciclo y salud:
              </p>
              <div className="mt-5 space-y-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
                <div className="rounded-2xl border border-border/70 bg-card/70 p-4 sm:p-5">
                  <h3 className="m-0 text-sm sm:text-base font-semibold text-foreground">Datos de cuenta</h3>
                  <p className="mb-0 mt-1.5 text-xs sm:text-sm text-muted-foreground">
                    Dirección de correo electrónico, nombre para mostrar y avatar de perfil opcional.
                  </p>
                </div>
                <div className="rounded-2xl border border-border/70 bg-card/70 p-4 sm:p-5">
                  <h3 className="m-0 text-sm sm:text-base font-semibold text-foreground">Datos de salud y ciclo</h3>
                  <p className="mb-0 mt-1.5 text-xs sm:text-sm text-muted-foreground">
                    Fechas y duración del periodo, intensidad del sangrado, escala de ánimo, nivel de energía de 1 a 10,
                    horas de sueño y seguimiento de síntomas asociados a SOMP.
                  </p>
                </div>
                <div className="rounded-2xl border border-border/70 bg-card/70 p-4 sm:p-5">
                  <h3 className="m-0 text-sm sm:text-base font-semibold text-foreground">Registros sensibles y fotos</h3>
                  <p className="mb-0 mt-1.5 text-xs sm:text-sm text-muted-foreground">
                    Temperatura basal, medicación y dosis, marcadores de análisis de laboratorio (como glucosa o insulina)
                    y fotos de seguimiento de piel y cuerpo. Las fotos se almacenan en un bucket privado protegido por sesión;
                    las vistas previas se generan en memoria y nunca se generan enlaces públicos.
                  </p>
                  <p className="mb-0 mt-2.5 text-xs sm:text-sm font-medium text-foreground">
                    Protección estricta: Las fotos de progreso y los registros de actividad íntima nunca se envían al asistente de IA
                    ni se incluyen en los informes exportados en PDF.
                  </p>
                </div>
                <div className="rounded-2xl border border-border/70 bg-card/70 p-4 sm:p-5">
                  <h3 className="m-0 text-sm sm:text-base font-semibold text-foreground">Métricas de actividad (wearables)</h3>
                  <p className="mb-0 mt-1.5 text-xs sm:text-sm text-muted-foreground">
                    Pasos, frecuencia cardíaca y descanso sincronizados voluntariamente mediante el puente HC Webhook / Health Connect o ingresados a mano.
                  </p>
                </div>
              </div>
            </section>

            {/* Section 02 */}
            <section id="uso" className="scroll-mt-24 border-b border-border/60 pb-10">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <span>02</span>
                <span aria-hidden="true">/</span>
                <span>FINALIDAD</span>
              </div>
              <h2 className="mb-4 mt-2 text-xl font-bold tracking-tight sm:text-2xl">
                2. Cómo Usamos tus Datos
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Tus datos se procesan con propósitos funcionales directos:
              </p>
              <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground sm:text-base">
                <li>Ofrecer sugerencias personalizadas de nutrición, movimiento y descanso adaptadas a tu energía y fase.</li>
                <li>Visualizar tendencias temporales para reconocer patrones entre ciclos y síntomas.</li>
                <li>Permitirte generar reportes clínicos en PDF para facilitar la conversación en tus consultas médicas.</li>
                <li>Procesar consultas con el asistente de IA, únicamente cuando tú decidas activarlo y otorgar consentimiento explícito.</li>
              </ul>
            </section>

            {/* Section 03 */}
            <section id="seguridad" className="scroll-mt-24 border-b border-border/60 pb-10">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <span>03</span>
                <span aria-hidden="true">/</span>
                <span>PROTECCIÓN TÉCNICA</span>
              </div>
              <h2 className="mb-4 mt-2 text-xl font-bold tracking-tight sm:text-2xl">
                3. Almacenamiento y Seguridad de Datos
              </h2>
              <div className="space-y-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
                <p className="m-0">
                  Tus datos se almacenan en una base de datos PostgreSQL gestionada mediante Supabase con políticas de Row Level Security (RLS).
                  Esto garantiza a nivel de base de datos que ninguna cuenta puede acceder ni consultar registros de otra persona.
                </p>
                <p className="m-0">
                  Todas las transmisiones entre tu navegador y nuestros servidores viajan cifradas con HTTPS/TLS.
                  Para las integraciones de webhook, nunca guardamos el token completo en texto plano; almacenamos únicamente un hash seguro.
                </p>
                <p className="m-0">
                  Para soportar funcionamiento sin conexión (PWA), una copia de tus registros se mantiene en el almacenamiento local de tu navegador (IndexedDB).
                  Esta copia local se elimina de inmediato cuando cierras sesión.
                </p>
              </div>
            </section>

            {/* Section 04 */}
            <section id="terceros" className="scroll-mt-24 border-b border-border/60 pb-10">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <span>04</span>
                <span aria-hidden="true">/</span>
                <span>PROVEEDORES Y SERVICIOS</span>
              </div>
              <h2 className="mb-4 mt-2 text-xl font-bold tracking-tight sm:text-2xl">
                4. Servicios de Terceros
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Azela utiliza un número mínimo de proveedores de infraestructura para operar:
              </p>
              <div className="mt-5 space-y-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
                <div className="rounded-2xl border border-border/70 bg-card/70 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="m-0 text-sm font-semibold text-foreground sm:text-base">Supabase Inc.</h3>
                    <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Base de datos &amp; Auth</span>
                  </div>
                  <p className="mb-0 mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                    Autenticación segura de usuarias, gestión de sesiones y almacenamiento de registros con RLS.
                  </p>
                </div>

                <div className="rounded-2xl border border-border/70 bg-card/70 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="m-0 text-sm font-semibold text-foreground sm:text-base">Vercel Inc.</h3>
                    <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Alojamiento web</span>
                  </div>
                  <p className="mb-0 mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                    Infraestructura de distribución de la aplicación web y resolución de peticiones protegidas.
                  </p>
                </div>

                <div className="rounded-2xl border border-border/70 bg-card/70 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="m-0 text-sm font-semibold text-foreground sm:text-base">Google Gemini API (Opcional)</h3>
                    <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Funciones de IA</span>
                  </div>
                  <p className="mb-0 mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                    El asistente inteligente, la lectura de analíticas por foto y el análisis de comidas solo se comunican con Google
                    si otorgas tu consentimiento explícito. Por defecto no se envía ninguna categoría de salud sensible, y las fotos de progreso
                    o registros sexuales están bloqueados permanentemente de esta integración. Puedes revocar el permiso en cualquier momento desde Configuración.
                  </p>
                </div>
              </div>
            </section>

            {/* Section 05 & 06 */}
            <section id="derechos" className="scroll-mt-24 border-b border-border/60 pb-10">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <span>05 / 06</span>
                <span aria-hidden="true">/</span>
                <span>AUTONOMÍA Y RETENCIÓN</span>
              </div>
              <h2 className="mb-4 mt-2 text-xl font-bold tracking-tight sm:text-2xl">
                5. Tus Derechos y Retención de Datos
              </h2>
              <div className="space-y-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
                <p className="m-0">
                  Eres la única dueña de tu información. Azela pone a tu disposición herramientas directas en la app sin intermediarios:
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-border/70 bg-card/70 p-4 sm:p-5">
                    <h3 className="m-0 text-sm font-semibold text-foreground sm:text-base">Exportación en JSON</h3>
                    <p className="mb-0 mt-1.5 text-xs sm:text-sm leading-relaxed text-muted-foreground">
                      Descarga una copia completa de todos tus registros, notas, laboratorios y hábitos con un solo clic.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-border/70 bg-card/70 p-4 sm:p-5">
                    <h3 className="m-0 text-sm font-semibold text-foreground sm:text-base">Eliminación definitiva</h3>
                    <p className="mb-0 mt-1.5 text-xs sm:text-sm leading-relaxed text-muted-foreground">
                      Al pulsar &ldquo;Eliminar mi cuenta&rdquo;, tus datos en el servidor y las copias locales del dispositivo se purgan al instante.
                    </p>
                  </div>
                </div>
                <p className="m-0 text-xs text-muted-foreground">
                  Bloqueo por PIN: Puedes habilitar un código numérico opcional para proteger el acceso a la app cuando prestes tu teléfono.
                  El PIN opera localmente como un protector de pantalla.
                </p>
              </div>
            </section>

            {/* Section 07 */}
            <section id="contacto" className="scroll-mt-24">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <span>07</span>
                <span aria-hidden="true">/</span>
                <span>SOPORTE</span>
              </div>
              <h2 className="mb-4 mt-2 text-xl font-bold tracking-tight sm:text-2xl">
                6. Contacto y Consultas
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Si tienes preguntas sobre el tratamiento de tus datos, el funcionamiento offline o necesitas asistencia con tu cuenta,
                puedes comunicarte directamente a través de los canales de asistencia dentro de la aplicación.
              </p>
            </section>
          </div>
        </div>

        {/* Bottom Navigation Link */}
        <div className="mt-16 flex flex-col items-center justify-between gap-4 border-t border-border/70 pt-8 sm:flex-row">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-6 text-sm font-semibold text-foreground no-underline transition-colors hover:bg-surface-hover"
          >
            <Icon name="arrow_back" size={18} />
            Volver a la landing page
          </Link>

          <Link
            href="/terms"
            className="text-xs font-semibold text-muted-foreground no-underline hover:text-foreground sm:text-sm"
          >
            Ver Términos del Servicio →
          </Link>
        </div>
      </div>

      {/* Footer */}
      <footer className="mt-12 border-t border-border/60 bg-surface/30 py-6 text-center text-xs text-muted-foreground sm:text-sm">
        <p className="m-0">Azela · Salud integral y sincronía para SOMP y tu ciclo</p>
      </footer>
    </div>
  );
}
