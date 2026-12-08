'use client';

import { useLanguage } from '@/i18n/LanguageContext';
import type { Language } from '@/i18n/translations';
import {
  LegalDocumentLayout,
  type LegalHighlight,
  type LegalMetaItem,
  type LegalNavSection,
} from '@/components/legal/LegalDocumentLayout';

interface TermsCopy {
  title: string;
  subtitle: string;
  meta: LegalMetaItem[];
  highlights: LegalHighlight[];
  tocLabel: string;
  sections: LegalNavSection[];
  crossLinkLabel: string;
  s1: {
    heading: string;
    body: string;
  };
  s2: {
    heading: string;
    body: string;
    offlineTitle: string;
    offlineBody: string;
  };
  s3: {
    heading: string;
    callout: string;
    body: string;
  };
  s4: {
    heading: string;
    body: string;
    controlTitle: string;
    controlBody: string;
  };
  s5: {
    heading: string;
    paragraphs: string[];
  };
  s6: {
    heading: string;
    body: string;
  };
}

const TERMS_COPY: Record<Language, TermsCopy> = {
  es: {
    title: 'Términos del Servicio',
    subtitle:
      'Reglas claras y transparentes para el uso de Azela. Nuestro compromiso es acompañar tu bienestar con honestidad técnica y sin promesas médicas irreales.',
    meta: [
      { label: 'Última revisión', value: 'Noviembre de 2026' },
      { label: 'Aplicación', value: 'Azela Web y PWA' },
      { label: 'Uso', value: 'Personal y bienestar' },
    ],
    highlights: [
      {
        title: 'Acompañamiento, no diagnóstico',
        description:
          'Azela organiza tus datos y ofrece sugerencias. No reemplaza a tu profesional de salud.',
      },
      {
        title: 'Tus datos te pertenecen',
        description:
          'Conservas plena propiedad. Puedes exportar en JSON o eliminar tu cuenta en cualquier momento.',
      },
      {
        title: 'Permisos explícitos',
        description:
          'Las funciones de IA y sincronizaciones de wearables solo se activan si tú lo autorizas expresamente.',
      },
    ],
    tocLabel: 'Secciones',
    sections: [
      { id: 'aceptacion', title: '1. Aceptación de términos' },
      { id: 'descripcion', title: '2. Naturaleza del servicio' },
      { id: 'descargo', title: '3. Aviso médico y límites' },
      { id: 'terceros', title: '4. Integraciones externas' },
      { id: 'propiedad', title: '5. Tus datos y propiedad' },
      { id: 'modificaciones', title: '6. Actualizaciones' },
    ],
    crossLinkLabel: 'Ver Política de Privacidad →',
    s1: {
      heading: '1. Aceptación de los Términos',
      body: 'Al crear una cuenta, iniciar sesión o utilizar las herramientas web de Azela, aceptas cumplir íntegramente estos Términos del Servicio y nuestra Política de Privacidad. Si no estás de acuerdo con alguna disposición, debes suspender el uso de la plataforma.',
    },
    s2: {
      heading: '2. Descripción del Servicio',
      body: 'Azela es una aplicación de bienestar diseñada para facilitar el registro de ciclo menstrual, síntomas asociados a SOMP, hábitos de nutrición glucémica, rutinas de entrenamiento físico y preparación de resúmenes para consultas médicas.',
      offlineTitle: 'Modo sin conexión y sincronización',
      offlineBody:
        'La aplicación funciona bajo arquitectura offline-first: tus check-ins diarios se registran en tu dispositivo y se envían a la nube de manera segura cuando dispones de conexión a internet.',
    },
    s3: {
      heading: '3. Descargo de Responsabilidad Médica',
      callout:
        'Importante: Azela no es un dispositivo médico ni un centro de diagnóstico. La plataforma tiene fines estrictamente informativos, de registro de estilo de vida y de apoyo organizativo personal.',
      body: 'Las fases hormonales calculadas, las sugerencias de entrenamiento, las recomendaciones de alimentos y las respuestas del asistente inteligente no constituyen dictámenes médicos ni sustituyen el diagnóstico, seguimiento o tratamiento prescrito por un especialista de la salud. Nunca desatiendas el criterio de tu profesional médico basándote en la app.',
    },
    s4: {
      heading: '4. Integraciones y Servicios de Terceros',
      body: 'Azela ofrece conexiones opcionales con servicios externos (como Health Connect en Android o la API de Google Gemini para análisis con IA). Estas funciones operan bajo solicitud voluntaria de la usuaria y están sujetas a la disponibilidad y términos de dichos proveedores.',
      controlTitle: 'Control y revocación',
      controlBody:
        'Puedes desactivar o revocar permisos de cualquier integración en cualquier momento desde Configuración → Privacidad.',
    },
    s5: {
      heading: '5. Datos de la Usuaria y Propiedad Intelectual',
      paragraphs: [
        'Tú eres la propietaria exclusiva de todos los registros, notas, fotografías y mediciones que ingreses en Azela. No reclamamos titularidad alguna sobre tu información personal.',
        'El diseño visual, ilustraciones botánicas, código fuente y marca Azela son propiedad protegida del proyecto. Se concede una licencia limitada, personal y no transferible para el uso de la aplicación conforme a estos términos.',
      ],
    },
    s6: {
      heading: '6. Modificaciones de los Términos',
      body: 'Nos reservamos el derecho de actualizar estos términos para reflejar mejoras del producto o cambios normativos. Las modificaciones sustanciales se reflejarán en la fecha de actualización superior. El uso continuado del servicio tras la publicación de cambios implica la aceptación de los nuevos términos.',
    },
  },
  en: {
    title: 'Terms of Service',
    subtitle:
      'Clear, transparent rules for using Azela. Our commitment is to support your wellbeing with technical honesty and without unrealistic medical claims.',
    meta: [
      { label: 'Last updated', value: 'November 2026' },
      { label: 'Application', value: 'Azela Web & PWA' },
      { label: 'Use', value: 'Personal & wellness' },
    ],
    highlights: [
      {
        title: 'Support, not diagnosis',
        description:
          'Azela organizes your logs and offers suggestions. It does not replace your healthcare provider.',
      },
      {
        title: 'You own your data',
        description:
          'You retain full ownership. You can export your data as JSON or delete your account at any time.',
      },
      {
        title: 'Explicit permissions',
        description:
          'AI features and wearable syncs only run if you explicitly turn them on.',
      },
    ],
    tocLabel: 'Sections',
    sections: [
      { id: 'aceptacion', title: '1. Acceptance of terms' },
      { id: 'descripcion', title: '2. Nature of the service' },
      { id: 'descargo', title: '3. Medical disclaimer' },
      { id: 'terceros', title: '4. External integrations' },
      { id: 'propiedad', title: '5. Your data and ownership' },
      { id: 'modificaciones', title: '6. Updates to terms' },
    ],
    crossLinkLabel: 'View Privacy Policy →',
    s1: {
      heading: '1. Acceptance of Terms',
      body: 'By creating an account, signing in, or using Azela’s web tools, you agree to comply with these Terms of Service and our Privacy Policy. If you do not agree with any part of them, you should stop using the platform.',
    },
    s2: {
      heading: '2. Description of Service',
      body: 'Azela is a wellness application designed to make it easier to track your menstrual cycle, symptoms associated with PMOS, glycemic nutrition habits, exercise routines, and summaries for medical appointments.',
      offlineTitle: 'Offline mode and sync',
      offlineBody:
        'The app uses an offline-first architecture: your daily check-ins are saved on your device and synced securely to the cloud when you have an internet connection.',
    },
    s3: {
      heading: '3. Medical Disclaimer',
      callout:
        'Important: Azela is not a medical device or a diagnostic center. The platform is strictly for informational purposes, lifestyle tracking, and personal organization.',
      body: 'Calculated hormonal phases, workout suggestions, food recommendations, and smart assistant replies do not constitute medical advice and do not replace diagnosis, monitoring, or treatment prescribed by a healthcare specialist. Never disregard your clinician’s judgment based on the app.',
    },
    s4: {
      heading: '4. Integrations and Third-Party Services',
      body: 'Azela offers optional connections to external services (such as Health Connect on Android or the Google Gemini API for AI analysis). These features operate only at your voluntary request and are subject to those providers’ availability and terms.',
      controlTitle: 'Control and revocation',
      controlBody:
        'You can disable or revoke permissions for any integration at any time from Settings → Privacy.',
    },
    s5: {
      heading: '5. User Data and Intellectual Property',
      paragraphs: [
        'You are the exclusive owner of all records, notes, photos, and measurements you enter into Azela. We claim no ownership over your personal information.',
        'The visual design, botanical illustrations, source code, and Azela brand are protected property of the project. You are granted a limited, personal, non-transferable license to use the application under these terms.',
      ],
    },
    s6: {
      heading: '6. Changes to These Terms',
      body: 'We reserve the right to update these terms to reflect product improvements or regulatory changes. Substantial updates will be reflected in the revision date at the top. Continued use of the service after changes are published constitutes acceptance of the updated terms.',
    },
  },
};

export function TermsContent() {
  const { language } = useLanguage();
  const c = TERMS_COPY[language];

  return (
    <LegalDocumentLayout
      title={c.title}
      subtitle={c.subtitle}
      meta={c.meta}
      highlights={c.highlights}
      sections={c.sections}
      tocLabel={c.tocLabel}
      crossLink={{ href: '/privacy', label: c.crossLinkLabel }}
    >
      {/* Section 1 */}
      <section id="aceptacion" className="scroll-mt-24 pb-10">
        <h2 className="m-0 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {c.s1.heading}
        </h2>
        <p className="mb-0 mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          {c.s1.body}
        </p>
      </section>

      {/* Section 2 */}
      <section id="descripcion" className="scroll-mt-24 py-10">
        <h2 className="m-0 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {c.s2.heading}
        </h2>
        <div className="mt-3 space-y-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
          <p className="m-0">{c.s2.body}</p>
          <div className="rounded-[20px] border border-border/70 bg-card/70 p-4 sm:p-5">
            <h3 className="m-0 text-sm font-semibold text-foreground sm:text-base">
              {c.s2.offlineTitle}
            </h3>
            <p className="mb-0 mt-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {c.s2.offlineBody}
            </p>
          </div>
        </div>
      </section>

      {/* Section 3 */}
      <section id="descargo" className="scroll-mt-24 py-10">
        <h2 className="m-0 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {c.s3.heading}
        </h2>
        <div className="mt-4 space-y-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
          <div className="rounded-[20px] border border-border/80 bg-surface/70 p-4 sm:p-5">
            <p className="m-0 font-medium text-foreground">{c.s3.callout}</p>
          </div>
          <p className="m-0">{c.s3.body}</p>
        </div>
      </section>

      {/* Section 4 */}
      <section id="terceros" className="scroll-mt-24 py-10">
        <h2 className="m-0 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {c.s4.heading}
        </h2>
        <div className="mt-3 space-y-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
          <p className="m-0">{c.s4.body}</p>
          <div className="rounded-[20px] border border-border/70 bg-card/70 p-4 sm:p-5">
            <h3 className="m-0 text-sm font-semibold text-foreground sm:text-base">
              {c.s4.controlTitle}
            </h3>
            <p className="mb-0 mt-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {c.s4.controlBody}
            </p>
          </div>
        </div>
      </section>

      {/* Section 5 */}
      <section id="propiedad" className="scroll-mt-24 py-10">
        <h2 className="m-0 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {c.s5.heading}
        </h2>
        <div className="mt-3 space-y-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
          {c.s5.paragraphs.map((p) => (
            <p key={p} className="m-0">
              {p}
            </p>
          ))}
        </div>
      </section>

      {/* Section 6 */}
      <section id="modificaciones" className="scroll-mt-24 pt-10">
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
