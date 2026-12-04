import type { Metadata } from 'next';
import Link from 'next/link';
import { OPEN_GRAPH_BASE, TWITTER_BASE } from '@/lib/site';
import { Logo } from '@/components/ui/Logo';
import { Icon } from '@/components/ui/Icon';

const description = 'Condiciones de uso, responsabilidades y derechos en Azela.';

export const metadata: Metadata = {
  title: 'Términos del servicio',
  description,
  alternates: { canonical: '/terms' },
  openGraph: { ...OPEN_GRAPH_BASE, title: 'Términos del servicio · Azela', description, url: '/terms' },
  twitter: { ...TWITTER_BASE, title: 'Términos del servicio · Azela', description },
};

interface TermSection {
  id: string;
  number: string;
  title: string;
  icon: string;
}

const SECTIONS: TermSection[] = [
  { id: 'aceptacion', number: '01', title: 'Aceptación de términos', icon: 'check_circle' },
  { id: 'descripcion', number: '02', title: 'Naturaleza del servicio', icon: 'spa' },
  { id: 'descargo', number: '03', title: 'Aviso médico y límites', icon: 'medical_services' },
  { id: 'terceros', number: '04', title: 'Integraciones externas', icon: 'hub' },
  { id: 'propiedad', number: '05', title: 'Tus datos y propiedad', icon: 'lock' },
  { id: 'modificaciones', number: '06', title: 'Actualizaciones de términos', icon: 'update' },
];

export default function TermsPage() {
  return (
    <div className="garden-canvas min-h-screen w-full text-foreground">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-8">
          <Link href="/" className="group flex items-center gap-2.5 text-foreground no-underline">
            <Logo size={32} className="transition-transform group-hover:rotate-45" />
            <span className="text-base font-semibold tracking-tight">Azela</span>
          </Link>

          <Link
            href="/"
            className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border/80 bg-card px-4 text-xs font-semibold text-foreground no-underline transition-all hover:bg-surface-hover hover:shadow-xs active:translate-y-0.5 sm:text-sm"
          >
            <Icon name="arrow_back" size={16} />
            <span>Volver a la landing</span>
          </Link>
        </div>
      </header>

      {/* Main Container */}
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12 md:py-16">
        {/* Hero Section */}
        <div className="max-w-3xl">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-primary">
            Términos y condiciones legales
          </p>
          <h1 className="m-0 text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
            Términos del Servicio
          </h1>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
            Reglas claras y transparentes para el uso de Azela. Nuestro compromiso es acompañar tu bienestar con honestidad técnica y sin promesas médicas irreales.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span><strong>Última revisión:</strong> Noviembre de 2026</span>
            <span aria-hidden="true" className="text-border">•</span>
            <span><strong>Aplicación:</strong> Azela Web &amp; PWA</span>
            <span aria-hidden="true" className="text-border">•</span>
            <span><strong>Uso:</strong> Personal y bienestar</span>
          </div>
        </div>

        {/* Pillars Summary Cards */}
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-border/70 bg-card/90 p-5 sm:p-6 shadow-xs">
            <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon name="verified" size={19} />
            </div>
            <h2 className="mb-1.5 mt-3.5 text-base font-semibold text-foreground">Acompañamiento, no diagnóstico</h2>
            <p className="m-0 text-xs sm:text-sm leading-relaxed text-muted-foreground">
              Azela organiza tus datos y ofrece sugerencias. No reemplaza a tu profesional de salud.
            </p>
          </div>

          <div className="rounded-2xl border border-border/70 bg-card/90 p-5 sm:p-6 shadow-xs">
            <div className="flex size-9 items-center justify-center rounded-xl bg-leaf/10 text-leaf">
              <Icon name="lock" size={19} />
            </div>
            <h2 className="mb-1.5 mt-3.5 text-base font-semibold text-foreground">Tus datos te pertenecen</h2>
            <p className="m-0 text-xs sm:text-sm leading-relaxed text-muted-foreground">
              Conservas plena propiedad. Puedes exportar en JSON o eliminar tu cuenta en cualquier momento.
            </p>
          </div>

          <div className="rounded-2xl border border-border/70 bg-card/90 p-5 sm:p-6 shadow-xs">
            <div className="flex size-9 items-center justify-center rounded-xl bg-sun/15 text-sun-ink">
              <Icon name="sync_lock" size={19} />
            </div>
            <h2 className="mb-1.5 mt-3.5 text-base font-semibold text-foreground">Permisos explícitos</h2>
            <p className="m-0 text-xs sm:text-sm leading-relaxed text-muted-foreground">
              Las funciones de IA y sincronizaciones de wearables solo se activan si tú lo autorizas expresamente.
            </p>
          </div>
        </div>

        {/* Two Columns Layout: Outline + Content */}
        <div className="mt-12 grid gap-10 lg:grid-cols-[240px_1fr] lg:gap-14">
          {/* Quick Index */}
          <aside className="hidden lg:block">
            <div className="sticky top-20 rounded-2xl border border-border/70 bg-card/60 p-4 backdrop-blur-xs">
              <p className="m-0 mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Secciones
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

          {/* Main Terms Content */}
          <div className="space-y-12">
            {/* Section 01 */}
            <section id="aceptacion" className="scroll-mt-24 border-b border-border/60 pb-10">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <span>01</span>
                <span aria-hidden="true">/</span>
                <span>VINCULACIÓN</span>
              </div>
              <h2 className="mb-4 mt-2 text-xl font-bold tracking-tight sm:text-2xl">
                1. Aceptación de los Términos
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Al crear una cuenta, iniciar sesión o utilizar las herramientas web de Azela, aceptas cumplir íntegramente
                estos Términos del Servicio y nuestra Política de Privacidad. Si no estás de acuerdo con alguna disposición,
                debes suspender el uso de la plataforma.
              </p>
            </section>

            {/* Section 02 */}
            <section id="descripcion" className="scroll-mt-24 border-b border-border/60 pb-10">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <span>02</span>
                <span aria-hidden="true">/</span>
                <span>ALCANCE</span>
              </div>
              <h2 className="mb-4 mt-2 text-xl font-bold tracking-tight sm:text-2xl">
                2. Descripción del Servicio
              </h2>
              <div className="space-y-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
                <p className="m-0">
                  Azela es una aplicación de bienestar diseñada para facilitar el registro de ciclo menstrual, síntomas asociados a SOMP,
                  hábitos de nutrición glucémica, rutinas de entrenamiento físico y preparación de resúmenes para consultas médicas.
                </p>
                <div className="rounded-2xl border border-border/70 bg-card/70 p-4 sm:p-5">
                  <h3 className="m-0 text-sm sm:text-base font-semibold text-foreground">Modo sin conexión y sincronización</h3>
                  <p className="mb-0 mt-1.5 text-xs sm:text-sm text-muted-foreground">
                    La aplicación funciona bajo arquitectura offline-first: tus check-ins diarios se registran en tu dispositivo
                    y se envían a la nube de manera segura cuando dispones de conexión a internet.
                  </p>
                </div>
              </div>
            </section>

            {/* Section 03 */}
            <section id="descargo" className="scroll-mt-24 border-b border-border/60 pb-10">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <span>03</span>
                <span aria-hidden="true">/</span>
                <span>RESPONSABILIDAD CLÍNICA</span>
              </div>
              <h2 className="mb-4 mt-2 text-xl font-bold tracking-tight sm:text-2xl">
                3. Descargo de Responsabilidad Médica
              </h2>
              <div className="space-y-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
                <div className="rounded-2xl border border-border/80 bg-surface/60 p-5 sm:p-6">
                  <p className="m-0 font-medium text-foreground">
                    Importante: Azela no es un dispositivo médico ni un centro de diagnóstico. La plataforma tiene fines
                    estrictamente informativos, de registro de estilo de vida y de apoyo organizativo personal.
                  </p>
                </div>
                <p className="m-0">
                  Las fases hormonales calculadas, las sugerencias de entrenamiento, las recomendaciones de alimentos y las respuestas
                  del asistente inteligente no constituyen dictámenes médicos ni sustituyen el diagnóstico, seguimiento o tratamiento
                  prescrito por un especialista de la salud. Nunca desatiendas el criterio de tu profesional médico basándote en la app.
                </p>
              </div>
            </section>

            {/* Section 04 */}
            <section id="terceros" className="scroll-mt-24 border-b border-border/60 pb-10">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <span>04</span>
                <span aria-hidden="true">/</span>
                <span>SERVICIOS EXTERNOS</span>
              </div>
              <h2 className="mb-4 mt-2 text-xl font-bold tracking-tight sm:text-2xl">
                4. Integraciones y Servicios de Terceros
              </h2>
              <div className="space-y-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
                <p className="m-0">
                  Azela ofrece conexiones opcionales con servicios externos (como Health Connect en Android o la API de Google Gemini para análisis con IA).
                  Estas funciones operan bajo solicitud voluntaria de la usuaria y están sujetas a la disponibilidad y términos de dichos proveedores.
                </p>
                <div className="rounded-2xl border border-border/70 bg-card/70 p-4 sm:p-5">
                  <h3 className="m-0 text-sm sm:text-base font-semibold text-foreground">Control y revocación</h3>
                  <p className="mb-0 mt-1.5 text-xs sm:text-sm text-muted-foreground">
                    Puedes desactivar o revocar permisos de cualquier integración en cualquier momento desde <strong>Configuración → Privacidad</strong>.
                  </p>
                </div>
              </div>
            </section>

            {/* Section 05 */}
            <section id="propiedad" className="scroll-mt-24 border-b border-border/60 pb-10">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <span>05</span>
                <span aria-hidden="true">/</span>
                <span>DERECHOS DE AUTORÍA</span>
              </div>
              <h2 className="mb-4 mt-2 text-xl font-bold tracking-tight sm:text-2xl">
                5. Datos de la Usuaria y Propiedad Intelectual
              </h2>
              <div className="space-y-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
                <p className="m-0">
                  Tú eres la propietaria exclusiva de todos los registros, notas, fotografías y mediciones que ingreses en Azela.
                  No reclamamos titularidad alguna sobre tu información personal.
                </p>
                <p className="m-0">
                  El diseño visual, ilustraciones botánicas, código fuente y marca Azela son propiedad protegida del proyecto.
                  Se concede una licencia limitada, personal y no transferible para el uso de la aplicación conforme a estos términos.
                </p>
              </div>
            </section>

            {/* Section 06 */}
            <section id="modificaciones" className="scroll-mt-24">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <span>06</span>
                <span aria-hidden="true">/</span>
                <span>REVISIONES</span>
              </div>
              <h2 className="mb-4 mt-2 text-xl font-bold tracking-tight sm:text-2xl">
                6. Modificaciones de los Términos
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Nos reservamos el derecho de actualizar estos términos para reflejar mejoras del producto o cambios normativos.
                Las modificaciones sustanciales se reflejarán en la fecha de actualización superior. El uso continuado del servicio
                tras la publicación de cambios implica la aceptación de los nuevos términos.
              </p>
            </section>
          </div>
        </div>

        {/* Bottom Navigation */}
        <div className="mt-16 flex flex-col items-center justify-between gap-4 border-t border-border/70 pt-8 sm:flex-row">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-6 text-sm font-semibold text-foreground no-underline transition-colors hover:bg-surface-hover"
          >
            <Icon name="arrow_back" size={18} />
            Volver a la landing page
          </Link>

          <Link
            href="/privacy"
            className="text-xs font-semibold text-muted-foreground no-underline hover:text-foreground sm:text-sm"
          >
            Ver Política de Privacidad →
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
