'use client';

import { useLanguage } from '@/i18n/LanguageContext';
import type { Language } from '@/i18n/translations';
import {
  LegalDocumentLayout,
  type LegalHighlight,
  type LegalMetaItem,
  type LegalNavSection,
} from '@/components/legal/LegalDocumentLayout';

interface PrivacyCopy {
  title: string;
  subtitle: string;
  meta: LegalMetaItem[];
  highlights: LegalHighlight[];
  tocLabel: string;
  sections: LegalNavSection[];
  crossLinkLabel: string;
  s1: {
    heading: string;
    intro: string;
    items: {
      title: string;
      body: string;
      callout?: string;
    }[];
  };
  s2: {
    heading: string;
    intro: string;
    bullets: string[];
  };
  s3: {
    heading: string;
    paragraphs: string[];
  };
  s4: {
    heading: string;
    intro: string;
    providers: {
      name: string;
      role: string;
      body: string;
    }[];
  };
  s5: {
    heading: string;
    intro: string;
    rights: {
      title: string;
      body: string;
    }[];
    pinNote: string;
  };
  s6: {
    heading: string;
    body: string;
  };
}

const PRIVACY_COPY: Record<Language, PrivacyCopy> = {
  es: {
    title: 'Política de Privacidad',
    subtitle:
      'En Azela, tu salud es información sensible que te pertenece a ti y a nadie más. Esta política detalla qué datos tratamos, cómo los protegemos y cómo conservas el control absoluto sobre ellos.',
    meta: [
      { label: 'Vigencia', value: 'Noviembre de 2026' },
      { label: 'Alcance', value: 'Web y PWA (Español / Inglés)' },
      { label: 'Modelo', value: 'Offline-first con RLS' },
    ],
    highlights: [
      {
        title: 'Sin venta de datos',
        description:
          'Tus registros nunca se comercializan, no hay publicidad de terceros ni perfilado para anunciantes.',
      },
      {
        title: 'Privacidad por diseño',
        description:
          'Cada cuenta solo puede leer sus registros mediante políticas estrictas en Supabase (RLS).',
      },
      {
        title: 'Funciona sin conexión',
        description:
          'Los registros se guardan en tu dispositivo y se sincronizan a la nube únicamente cuando tú tienes conexión.',
      },
    ],
    tocLabel: 'Índice de secciones',
    sections: [
      { id: 'recopilacion', title: '1. Información recopilada' },
      { id: 'uso', title: '2. Cómo usamos tus datos' },
      { id: 'seguridad', title: '3. Almacenamiento y seguridad' },
      { id: 'terceros', title: '4. Servicios de terceros' },
      { id: 'derechos', title: '5. Derechos y retención' },
      { id: 'contacto', title: '6. Contacto y consultas' },
    ],
    crossLinkLabel: 'Ver Términos del Servicio →',
    s1: {
      heading: '1. Información que Recopilamos',
      intro: 'Azela recopila únicamente los datos necesarios para brindar el acompañamiento de tu ciclo y salud:',
      items: [
        {
          title: 'Datos de cuenta',
          body: 'Dirección de correo electrónico, nombre para mostrar y avatar de perfil opcional.',
        },
        {
          title: 'Datos de salud y ciclo',
          body: 'Fechas y duración del periodo, intensidad del sangrado, escala de ánimo, nivel de energía de 1 a 10, horas de sueño y seguimiento de síntomas asociados a SOMP.',
        },
        {
          title: 'Registros sensibles y fotos',
          body: 'Temperatura basal, medicación y dosis, marcadores de análisis de laboratorio (como glucosa o insulina) y fotos de seguimiento de piel y cuerpo. Las fotos se almacenan en un bucket privado protegido por sesión; las vistas previas se generan en memoria y nunca se generan enlaces públicos.',
          callout:
            'Protección estricta: Las fotos de progreso y los registros de actividad íntima nunca se envían al asistente de IA ni se incluyen en los informes exportados en PDF.',
        },
        {
          title: 'Métricas de actividad (wearables)',
          body: 'Pasos, frecuencia cardíaca y descanso sincronizados voluntariamente mediante el puente HC Webhook / Health Connect o ingresados a mano.',
        },
      ],
    },
    s2: {
      heading: '2. Cómo Usamos tus Datos',
      intro: 'Tus datos se procesan con propósitos funcionales directos:',
      bullets: [
        'Ofrecer sugerencias personalizadas de nutrición, movimiento y descanso adaptadas a tu energía y fase.',
        'Visualizar tendencias temporales para reconocer patrones entre ciclos y síntomas.',
        'Permitirte generar reportes clínicos en PDF para facilitar la conversación en tus consultas médicas.',
        'Procesar consultas con el asistente de IA, únicamente cuando tú decidas activarlo y otorgar consentimiento explícito.',
      ],
    },
    s3: {
      heading: '3. Almacenamiento y Seguridad de Datos',
      paragraphs: [
        'Tus datos se almacenan en una base de datos PostgreSQL gestionada mediante Supabase con políticas de Row Level Security (RLS). Esto garantiza a nivel de base de datos que ninguna cuenta puede acceder ni consultar registros de otra persona.',
        'Todas las transmisiones entre tu navegador y nuestros servidores viajan cifradas con HTTPS/TLS. Para las integraciones de webhook, nunca guardamos el token completo en texto plano; almacenamos únicamente un hash seguro.',
        'Para soportar funcionamiento sin conexión (PWA), una copia de tus registros se mantiene en el almacenamiento local de tu navegador (IndexedDB). Esta copia local se elimina de inmediato cuando cierras sesión.',
      ],
    },
    s4: {
      heading: '4. Servicios de Terceros',
      intro: 'Azela utiliza un número mínimo de proveedores de infraestructura para operar:',
      providers: [
        {
          name: 'Supabase Inc.',
          role: 'Base de datos y Auth',
          body: 'Autenticación segura de usuarias, gestión de sesiones y almacenamiento de registros con RLS.',
        },
        {
          name: 'Vercel Inc.',
          role: 'Alojamiento web',
          body: 'Infraestructura de distribución de la aplicación web y resolución de peticiones protegidas.',
        },
        {
          name: 'Google Gemini API (Opcional)',
          role: 'Funciones de IA',
          body: 'El asistente inteligente, la lectura de analíticas por foto y el análisis de comidas solo se comunican con Google si otorgas tu consentimiento explícito. Por defecto no se envía ninguna categoría de salud sensible, y las fotos de progreso o registros sexuales están bloqueados permanentemente de esta integración. Puedes revocar el permiso en cualquier momento desde Configuración.',
        },
      ],
    },
    s5: {
      heading: '5. Tus Derechos y Retención de Datos',
      intro: 'Eres la única dueña de tu información. Azela pone a tu disposición herramientas directas en la app sin intermediarios:',
      rights: [
        {
          title: 'Exportación en JSON',
          body: 'Descarga una copia completa de todos tus registros, notas, laboratorios y hábitos con un solo clic.',
        },
        {
          title: 'Eliminación definitiva',
          body: 'Al pulsar «Eliminar mi cuenta», tus datos en el servidor y las copias locales del dispositivo se purgan al instante.',
        },
      ],
      pinNote:
        'Bloqueo por PIN: Puedes habilitar un código numérico opcional para proteger el acceso a la app cuando prestes tu teléfono. El PIN opera localmente como un protector de pantalla.',
    },
    s6: {
      heading: '6. Contacto y Consultas',
      body: 'Si tienes preguntas sobre el tratamiento de tus datos, el funcionamiento offline o necesitas asistencia con tu cuenta, puedes comunicarte directamente a través de los canales de asistencia dentro de la aplicación.',
    },
  },
  en: {
    title: 'Privacy Policy',
    subtitle:
      'At Azela, your health is sensitive information that belongs to you and no one else. This policy explains what data we handle, how we protect it, and how you stay in complete control.',
    meta: [
      { label: 'Effective', value: 'November 2026' },
      { label: 'Scope', value: 'Web & PWA (English / Spanish)' },
      { label: 'Model', value: 'Offline-first with RLS' },
    ],
    highlights: [
      {
        title: 'No data selling',
        description:
          'Your logs are never sold or monetized. There is no third-party advertising and no ad profiling.',
      },
      {
        title: 'Privacy by design',
        description:
          'Each account can only read its own records through strict Row Level Security (RLS) policies in Supabase.',
      },
      {
        title: 'Works offline',
        description:
          'Entries are saved on your device first and synced to the cloud only when you have an internet connection.',
      },
    ],
    tocLabel: 'Sections',
    sections: [
      { id: 'recopilacion', title: '1. Information we collect' },
      { id: 'uso', title: '2. How we use your data' },
      { id: 'seguridad', title: '3. Storage and security' },
      { id: 'terceros', title: '4. Third-party services' },
      { id: 'derechos', title: '5. Your rights and retention' },
      { id: 'contacto', title: '6. Contact and inquiries' },
    ],
    crossLinkLabel: 'View Terms of Service →',
    s1: {
      heading: '1. Information We Collect',
      intro: 'Azela collects only the data needed to support your cycle and health tracking:',
      items: [
        {
          title: 'Account data',
          body: 'Email address, display name, and optional profile avatar.',
        },
        {
          title: 'Health and cycle data',
          body: 'Period dates and duration, bleeding intensity, mood scale, energy level from 1 to 10, sleep hours, and tracking of symptoms associated with PMOS.',
        },
        {
          title: 'Sensitive records and photos',
          body: 'Basal temperature, medication and dosage, lab test markers (such as glucose or insulin), and skin or body progress photos. Photos are stored in a private session-protected bucket; previews are generated in memory and public links are never created.',
          callout:
            'Strict protection: Progress photos and intimate activity logs are never sent to the AI assistant and are never included in exported PDF reports.',
        },
        {
          title: 'Activity metrics (wearables)',
          body: 'Steps, heart rate, and rest synced voluntarily through the HC Webhook / Health Connect bridge or entered manually.',
        },
      ],
    },
    s2: {
      heading: '2. How We Use Your Data',
      intro: 'Your data is processed for direct functional purposes:',
      bullets: [
        'Offer personalized nutrition, movement, and rest suggestions adapted to your energy and phase.',
        'Visualize time trends to help you recognize patterns across cycles and symptoms.',
        'Let you generate clinical PDF reports to support conversations during medical appointments.',
        'Process queries with the AI assistant only when you choose to enable it and give explicit consent.',
      ],
    },
    s3: {
      heading: '3. Data Storage and Security',
      paragraphs: [
        'Your data is stored in a PostgreSQL database managed through Supabase with Row Level Security (RLS) policies. This guarantees at the database level that no account can access or query another person’s records.',
        'All traffic between your browser and our servers is encrypted with HTTPS/TLS. For webhook integrations, we never store the full token in plaintext; only a secure hash is saved.',
        'To support offline usage (PWA), a local copy of your records is kept in your browser storage (IndexedDB). This local copy is cleared immediately when you sign out.',
      ],
    },
    s4: {
      heading: '4. Third-Party Services',
      intro: 'Azela relies on a minimal set of infrastructure providers to operate:',
      providers: [
        {
          name: 'Supabase Inc.',
          role: 'Database & Auth',
          body: 'Secure user authentication, session management, and record storage protected by RLS.',
        },
        {
          name: 'Vercel Inc.',
          role: 'Web Hosting',
          body: 'Web application delivery infrastructure and handling of protected requests.',
        },
        {
          name: 'Google Gemini API (Optional)',
          role: 'AI Features',
          body: 'The smart assistant, lab photo reading, and meal analysis only communicate with Google if you grant explicit consent. Sensitive health categories are not sent by default, and progress photos or sexual activity records are permanently blocked from this integration. You can revoke permission anytime in Settings.',
        },
      ],
    },
    s5: {
      heading: '5. Your Rights and Data Retention',
      intro: 'You are the sole owner of your information. Azela gives you direct tools inside the app with no middlemen:',
      rights: [
        {
          title: 'JSON Export',
          body: 'Download a complete copy of all your records, notes, labs, and habits in a single click.',
        },
        {
          title: 'Permanent deletion',
          body: 'When you select “Delete my account”, your server data and local device copies are purged immediately.',
        },
      ],
      pinNote:
        'PIN Lock: You can enable an optional numeric code to protect access to the app when sharing your phone. The PIN operates locally as a screen lock.',
    },
    s6: {
      heading: '6. Contact and Inquiries',
      body: 'If you have questions about how your data is handled, offline behavior, or need help with your account, you can reach out directly through the support channels inside the app.',
    },
  },
};

export function PrivacyContent() {
  const { language } = useLanguage();
  const c = PRIVACY_COPY[language];

  return (
    <LegalDocumentLayout
      title={c.title}
      subtitle={c.subtitle}
      meta={c.meta}
      highlights={c.highlights}
      sections={c.sections}
      tocLabel={c.tocLabel}
      crossLink={{ href: '/terms', label: c.crossLinkLabel }}
    >
      {/* Section 1 */}
      <section id="recopilacion" className="scroll-mt-24 pb-10">
        <h2 className="m-0 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {c.s1.heading}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          {c.s1.intro}
        </p>

        <dl className="mt-6 divide-y divide-border/60 border-t border-border/60">
          {c.s1.items.map((item) => (
            <div key={item.title} className="py-4 sm:py-5">
              <dt className="text-sm font-semibold text-foreground sm:text-base">{item.title}</dt>
              <dd className="m-0 mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {item.body}
              </dd>
              {item.callout && (
                <p className="mb-0 mt-3 rounded-[16px] bg-surface/70 px-4 py-3 text-xs font-medium leading-relaxed text-foreground sm:text-sm">
                  {item.callout}
                </p>
              )}
            </div>
          ))}
        </dl>
      </section>

      {/* Section 2 */}
      <section id="uso" className="scroll-mt-24 py-10">
        <h2 className="m-0 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {c.s2.heading}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          {c.s2.intro}
        </p>
        <ul className="mt-4 list-disc space-y-2.5 pl-5 text-sm leading-relaxed text-muted-foreground sm:text-base">
          {c.s2.bullets.map((bullet) => (
            <li key={bullet}>{bullet}</li>
          ))}
        </ul>
      </section>

      {/* Section 3 */}
      <section id="seguridad" className="scroll-mt-24 py-10">
        <h2 className="m-0 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {c.s3.heading}
        </h2>
        <div className="mt-4 space-y-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
          {c.s3.paragraphs.map((p) => (
            <p key={p} className="m-0">
              {p}
            </p>
          ))}
        </div>
      </section>

      {/* Section 4 */}
      <section id="terceros" className="scroll-mt-24 py-10">
        <h2 className="m-0 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {c.s4.heading}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          {c.s4.intro}
        </p>
        <dl className="mt-6 divide-y divide-border/60 border-t border-border/60">
          {c.s4.providers.map((provider) => (
            <div key={provider.name} className="py-4 sm:py-5">
              <dt className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-foreground sm:text-base">
                  {provider.name}
                </span>
                <span className="rounded-full bg-surface px-3 py-0.5 text-xs font-medium text-muted-foreground">
                  {provider.role}
                </span>
              </dt>
              <dd className="m-0 mt-2 text-sm leading-relaxed text-muted-foreground">
                {provider.body}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Section 5 */}
      <section id="derechos" className="scroll-mt-24 py-10">
        <h2 className="m-0 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {c.s5.heading}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          {c.s5.intro}
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {c.s5.rights.map((right) => (
            <div
              key={right.title}
              className="rounded-[20px] border border-border/70 bg-card/70 p-4 sm:p-5"
            >
              <h3 className="m-0 text-sm font-semibold text-foreground sm:text-base">
                {right.title}
              </h3>
              <p className="mb-0 mt-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {right.body}
              </p>
            </div>
          ))}
        </div>
        <p className="mb-0 mt-4 text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {c.s5.pinNote}
        </p>
      </section>

      {/* Section 6 */}
      <section id="contacto" className="scroll-mt-24 pt-10">
        <h2 className="m-0 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {c.s6.heading}
        </h2>
        <p className="mb-0 mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          {c.s6.body}
        </p>
      </section>
    </LegalDocumentLayout>
  );
}
