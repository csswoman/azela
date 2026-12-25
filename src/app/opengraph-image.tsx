import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { SITE_URL } from '@/lib/site';

// Social share card (WhatsApp, iMessage, X, LinkedIn, Facebook, Slack…).
// Rendered once at build time. Assets live in ./_og as PNG/WOFF because the
// image renderer cannot read WebP or WOFF2. ImageResponse only outputs PNG (~480 KB
// here); WhatsApp skips images over its size limit, so the card is served as a light JPEG.

export const alt = 'Azela — Tu SOMP, un día a la vez. Síntomas, ciclo y rutinas en un mismo lugar.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/jpeg';

const asset = (file: string) => readFile(join(process.cwd(), 'src/app/_og', file));
const toDataUrl = (png: Buffer) => `data:image/png;base64,${png.toString('base64')}`;

const colors = {
  cream: '#faf5ed',
  lavender: '#ded3ec',
  blush: '#f9dce7',
  blossom: '#f9c1d6',
  peach: '#ffdcc7',
  burgundy: '#690c30',
  primary: '#a21b50',
  muted: '#66505d',
};

export default async function Image() {
  const [regular, semibold, italic, logo, model] = await Promise.all([
    asset('instrument-sans-400-normal.woff'),
    asset('instrument-sans-600-normal.woff'),
    asset('instrument-sans-600-italic.woff'),
    asset('logo-mark.png'),
    asset('model.png'),
  ]);

  const host = new URL(SITE_URL).hostname;
  const showHost = host !== 'localhost' && !host.endsWith('.vercel.app');

  const png = new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          position: 'relative',
          backgroundColor: colors.cream,
          backgroundImage: [
            `radial-gradient(circle at 82% 30%, ${colors.lavender} 0%, rgba(222,211,236,0) 48%)`,
            `radial-gradient(circle at 96% 92%, ${colors.peach} 0%, rgba(255,220,199,0) 40%)`,
            `radial-gradient(circle at 8% 100%, ${colors.blush} 0%, rgba(249,220,231,0) 45%)`,
          ].join(', '),
          fontFamily: 'Instrument Sans',
          color: colors.burgundy,
        }}
      >
        {/* Soft bloom behind the portrait */}
        <div
          style={{
            position: 'absolute',
            right: 70,
            top: 70,
            width: 460,
            height: 460,
            borderRadius: 9999,
            backgroundImage: `radial-gradient(circle, ${colors.blossom} 0%, rgba(249,193,214,0.45) 55%, rgba(249,193,214,0) 72%)`,
          }}
        />

        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse needs a plain img */}
        <img
          src={toDataUrl(model)}
          alt=""
          width={404}
          height={618}
          style={{ position: 'absolute', right: 56, bottom: 0 }}
        />

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            width: 720,
            height: '100%',
            padding: '64px 0 60px 76px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse needs a plain img */}
            <img src={toDataUrl(logo)} alt="" width={56} height={56} />
            <span style={{ fontSize: 40, fontWeight: 600, letterSpacing: '-0.03em' }}>Azela</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span
              style={{
                fontSize: 22,
                fontWeight: 600,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: colors.primary,
                marginBottom: 22,
              }}
            >
              Acompañamiento diario de SOMP
            </span>
            <span style={{ fontSize: 92, fontWeight: 600, lineHeight: 1.02, letterSpacing: '-0.045em' }}>
              Tu SOMP,
            </span>
            <span
              style={{
                fontSize: 92,
                fontWeight: 600,
                fontStyle: 'italic',
                lineHeight: 1.08,
                letterSpacing: '-0.045em',
                color: colors.primary,
              }}
            >
              un día a la vez.
            </span>
            <span style={{ fontSize: 28, lineHeight: 1.45, color: colors.muted, marginTop: 26, maxWidth: 600 }}>
              Síntomas, piel, ánimo y medicación junto a tu ciclo, y un informe para tu consulta.
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 22, color: colors.muted }}>
            {showHost && (
              <span
                style={{
                  display: 'flex',
                  padding: '10px 22px',
                  borderRadius: 999,
                  backgroundColor: colors.primary,
                  color: '#fff',
                  fontWeight: 600,
                }}
              >
                {host}
              </span>
            )}
            <span>Desde tu navegador · Sin descargar nada</span>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: 'Instrument Sans', data: regular, weight: 400, style: 'normal' },
        { name: 'Instrument Sans', data: semibold, weight: 600, style: 'normal' },
        { name: 'Instrument Sans', data: italic, weight: 600, style: 'italic' },
      ],
    },
  );

  // Loaded here because a top-level import makes this an async module, which breaks
  // metadata resolution in Next 16.2.0 ("Cannot read properties of undefined").
  const { default: sharp } = await import('sharp');
  const jpeg = await sharp(Buffer.from(await png.arrayBuffer()))
    .flatten({ background: colors.cream })
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();

  return new Response(new Uint8Array(jpeg), { headers: { 'Content-Type': contentType } });
}
