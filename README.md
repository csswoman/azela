# CycleSync

**A Spanish-first daily health journal built around PMOS.** Record symptoms, cycle context, medication and routines, review changes over time, and prepare for appointments. An installable PWA with offline-capable logging, cloud sync and optional AI features with consent.

![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=000)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=fff)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3FCF8E?logo=supabase&logoColor=fff)
![PWA](https://img.shields.io/badge/PWA-offline--first-5A0FC8?logo=pwa&logoColor=fff)
![Vitest](https://img.shields.io/badge/tested%20with-Vitest-6E9F18?logo=vitest&logoColor=fff)

![CycleSync](https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6)

> CycleSync is under active development. It keeps self-reported records and offers suggestions; it does not diagnose or replace professional care. Source availability is not evidence of production deployment or clinical validation.

---

## Contents

- [Why CycleSync](#why-cyclesync)
- [Features](#features)
- [Engineering highlights](#engineering-highlights)
- [Architecture](#architecture)
- [Security & privacy](#security--privacy)
- [Database](#database)
- [Getting started](#getting-started)
- [Health Connect webhook](#health-connect-webhook)
- [Roadmap](#roadmap)

---

## Why CycleSync

CycleSync puts PMOS at the centre of a Spanish-first experience: symptom scoring, lab records, medication and side-effect tracking, and appointment preparation in one place. Cycle estimates provide context; personal symptoms and readiness should guide everyday suggestions when cycle information is uncertain.

Specialist competitors already exist. Our product direction is to make everyday tracking and appointment preparation easier for Spanish-speaking users. Spanish is a current advantage relative to the languages listed for Josie, not a claim of market exclusivity. See the [dated comparison, source links and feature priorities](docs/comparativa-josie.md).

It is designed as a **daily log**: every screen helps record something quickly and shows progress over time.

**Try it without an account:** a public landing page explains the product, and the dashboard, routines, nutrition, PMOS and articles sections open in guest mode with a preview banner. Logging data requires signing up.

---

## Features

**Cycle & daily log**
- Period history, bleeding intensity, cycle signs and a calendar with phase predictions (Menstrual, Follicular, Ovulatory, Luteal).
- Quick daily check-in for mood, energy, sleep, stress, cravings and symptoms, and a "today at a glance" summary on the dashboard.
- Basal body temperature (BBT) chart and body signs for fertility-awareness tracking.
- Trends across cycles to spot hormonal patterns, plus habit tracking.

**Sharing with your partner**
- Link two accounts by email invitation (pending for 7 days, verified email required) or by a one-time code (valid 24 hours). Each person uses her or his own account.
- Sharing is directional and explicit: the account that invites decides what the other sees, from **Settings → Share with my partner**. New links start with every permission off.
- Wellbeing card: a short message (up to 500 characters, visible for 24 hours) about how you feel and what you need, with suggested phrases you can edit.
- Shared calendar: recorded periods from a start date you choose, and individually selected intimate dates. The partner never sees encounter counts or protection data.
- Either side can unlink at any time; access stops immediately. Details in [docs/parejas.md](docs/parejas.md).

**PMOS care**
- 24 configurable symptoms in four groups, rated 0–3. Unrecorded values remain distinct from an explicit zero. The six original symptom columns and legacy entries remain supported.
- Skin tracking for acne, observed acanthosis/darkening, oiliness, dryness, irritation, post-acne marks and itching, with body areas, daily notes and recent history in **PMOS → Skin & hair**. Private photos and Ferriman-Gallwey tracking remain available.
- Private skin and body photos with date, body area and angle, two-photo comparison and optional confirmed download. Available in **PMOS → Skin & hair** and **Nutrition → Body progress**. Preview/download requires the current owner’s session; the UI uses temporary in-memory blob URLs instead of signed/public Storage links. Images start hidden and are concealed on focus loss or account change.
- New uploads are rasterized into JPEG before leaving the browser, removing EXIF metadata; failed conversion never uploads the original. Interrupted uploads remain recoverable and deletable. Photos need a connection and are excluded from partner sharing, AI and medical PDFs. [Privacy boundaries and deployment checks](docs/fotos-privadas.md).
- Existing self-care routines/products are also accessible from Skin & hair, with optional start/end dates. Prescribed treatments remain in Medication.
- Before/after comparisons for medication starts, dose changes and dated routines/products: 14/28/56-day windows, actual recorded-day counts, missing-data handling and concurrent-change context. At least three days per side are required to show a difference; observations do not establish treatment effects.
- Lab results with reference ranges, which can be **read automatically from a photo or PDF** of the report.
- Glucose, insulin, weight, waist and blood pressure, plus body goals and measurements; medication schedules, dose changes and side effects.
- Appointments, questions for the doctor and private progress photos.
- Optional self-care entries (routines and products) and habit tracking.

**Nutrition & planning**
- Recipe library: a shared catalog (imported from PDFs, in JSON batches or generated with AI, deduplicated by title) with photos, thumbnails, country of origin and Spanish/English titles, plus your own recipes, favorites and pantry. See [docs/catalogo-recetas.md](docs/catalogo-recetas.md).
- Weekly planner for meals and workouts, filled from the library first and with AI only for the gaps.
- Grocery list built from the plan.
- Meal analysis from a photo or text (saved to your history), with an estimated glucose curve, glycemic score and PMOS impact tags.
- Barcode scanner for packaged foods (Open Food Facts lookup).
- Macro, calorie-goal and water calculator, a plate builder and food preferences that filter recipes.

**Training**
- Routines and programs with an exercise dataset (GIFs © [Gym visual](https://gymvisual.com/)), guided YouTube workouts and a workout journal with a training calendar, history and session logger.
- Readiness-based daily suggestions and a one-rep-max calculator.

**AI assistant (Google Gemini)**
- Chat with context from your own records, plus meal-photo and exercise-video analysis.
- Automatic model fallback (`2.5 Flash → 2.0 Flash → Flash Lite`, configurable with `GEMINI_MODELS`).
- Consent is requested before anything is sent.

**Integrations & reports**
- Samsung Health Connect webhook (steps, sleep, heart rate, calories, weight) and manual entry.
- PDF health report with selectable sections: cycle history, daily wellbeing, symptoms, habits, medication and side effects, labs and blood pressure, hirsutism, medical history, questions, and mental-health screening. Medical history and mental-health screening are opt-in. Name and report date always appear; the user sends the downloaded file herself.
- Energy and sleep averages exclude missing values and display sample counts. Daily records and medication adherence use 30-day windows; habits use 7 days, while other sections include historical context. A report-wide date selector and specialist presets are outside the current release scope.
- Structured sexual-activity fields and progress photos are excluded from the PDF. Free-text notes and questions should be reviewed before sharing.
- Full JSON data export is separate from the medical PDF.
- Health articles via NewsAPI with a static fallback.

**App**
- Installable PWA with offline-capable logging and sync. Network-dependent reports and integrations are not guaranteed offline.
- Spanish by default, English available.
- Light and dark themes, and an optional PIN lock.

---

## Engineering highlights

| Area | Approach |
| --- | --- |
| **Offline-first** | Daily logs, habits, PMOS entries, workouts and cycle signs are written to IndexedDB (Dexie) first and synced to Supabase when online (`useOfflineSync`). Sign-out uploads pending entries before wiping the device. |
| **Security by design** | RLS on all 41 tables, server-only secrets, hashed webhook tokens, CSP and HSTS headers, generic API errors. See [Security & privacy](#security--privacy). |
| **Responsible AI** | Explicit consent enforced on the server, data minimization with explicit column lists, and a per-user daily quota enforced in Postgres. |
| **Cost-aware AI** | The planner fills meals from the recipe library before calling the model, and AI-generated recipes are saved to a shared, deduplicated catalog so they are reused instead of regenerated. |
| **Testable domain logic** | Cycle prediction, PMOS metrics, nutrition targets, exercise math and data export are pure functions in `src/lib/`, covered by **500+ Vitest tests**. |
| **Thin API layer** | Third-party keys live only in Next.js route handlers (`src/app/api/`), each guarded by a server-side `getUser()` check. |

---

## Architecture

```mermaid
flowchart LR
  subgraph Device["Browser / PWA"]
    UI["React 19 UI"] --> Dexie[("IndexedDB<br/>Dexie")]
    SW["Service worker<br/>Serwist"]
  end

  UI -- "anon key + user JWT" --> SB[("Supabase<br/>Postgres + RLS<br/>Auth · Storage")]
  Dexie -- "sync when online" --> SB
  UI -- "fetch" --> API["Next.js API routes<br/>(Vercel)"]
  API -- "consent + quota check" --> SB
  API -- "server-only key" --> Gemini["Google Gemini"]
  API --> News["NewsAPI"]
  Phone["Android<br/>HC Webhook"] -- "secret token" --> API
```

Most reads and writes go **directly from the browser to Supabase**, protected by RLS. The Next.js API routes exist only for work that needs a secret: AI calls, NewsAPI, the Health Connect webhook and account deletion.

### Project structure

```text
src/
├── app/
│   ├── (app)/          # App screens: dashboard, log, trends, habits, nutrition, planner,
│   │                   #   routines, pmos, medications, period-history, export, settings…
│   ├── (auth)/         # Login, register, password reset
│   ├── api/            # ai, food, labs, planner, recipes, articles, health, progress-photos, account
│   └── privacy/ terms/ # Legal pages
├── features/           # Feature modules (UI + feature logic)
├── hooks/              # Data hooks (useOfflineSync, useWorkoutLogs…)
├── services/           # Client wrappers for APIs and Supabase queries
├── stores/             # Zustand stores
├── lib/                # Pure domain logic, Supabase clients, AI helpers
├── data/               # Bundled datasets (exercises, recipes, videos)
└── i18n/               # ES / EN translations
supabase/migrations/    # SQL migrations, RLS policies included
scripts/                # Data import tools (recipes, images, videos)
```

`src/proxy.ts` validates the user with Supabase Auth, refreshes session cookies, and redirects unauthenticated visitors from private pages to `/login`. It preserves the public guest routes. This navigation guard complements access control enforced by RLS and by `getUser()` in API routes.

### Tech stack

| Layer | Technology |
| --- | --- |
| Framework | [Next.js](https://nextjs.org/) 16 (App Router), [React](https://react.dev/) 19 |
| Language | [TypeScript](https://www.typescriptlang.org/) 5 |
| Styling | [Tailwind CSS](https://tailwindcss.com/) 3, [next-themes](https://github.com/pacocoursey/next-themes) |
| State | [Zustand](https://zustand-demo.pmnd.rs/) (UI), [Dexie](https://dexie.org/) (offline storage) |
| Backend | [Supabase](https://supabase.com/): Postgres, Auth, Storage, RLS |
| AI | [Google Gemini](https://ai.google.dev/) |
| PWA | [Serwist](https://serwist.pages.dev/) |
| PDF | [jsPDF](https://github.com/parallax/jsPDF) |
| Tests | [Vitest](https://vitest.dev/) |
| Hosting | [Vercel](https://vercel.com/) |

---

## Security & privacy

CycleSync stores sensitive health data (menstrual cycle, sexual activity, lab results, mental-health questionnaires), so security was part of the design from the start.

**Data isolation**
- RLS on every table: each user can only read and write her own rows.
- Progress photos live in a **private** storage bucket, in a per-user folder, and are served only through an authenticated API route to the owner. See [docs/fotos-privadas.md](docs/fotos-privadas.md).
- Partner sharing is opt-in and revocable. The partner reads only what the owner publishes, through `SECURITY DEFINER` functions (`read_partner_messages`, `read_partner_calendar`); table access stays restricted to the owner by RLS.
- Only the Supabase URL and anon key are public. The service-role, Gemini and NewsAPI keys are read only by server code. The service-role client is used only where there is no user session (the Health Connect webhook), for account deletion, and to write to the shared recipe catalog.

**AI**
- **Consent**: the first time an AI feature is used, the user sees what will be sent and must agree. Consent is stored on the account and can be withdrawn in *Settings → Privacy*. The API rejects AI requests without consent (`403`), so it cannot be bypassed from the client.
- **Minimization**: the assistant receives a compact summary built from explicit column lists. Sexual activity and progress photos are never sent.
- **Quota**: a per-user daily limit (default 150, `AI_DAILY_LIMIT`) enforced by a `SECURITY DEFINER` Postgres function.

**Web hardening**
- Content-Security-Policy, HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy` on every page.
- API errors return generic messages; internal details stay in the server logs.
- Size limits and MIME validation on upload endpoints.
- Webhook tokens are generated with `crypto.randomBytes` and stored **only as SHA-256 hashes**.

**User control**
- **Export**: every record as JSON.
- **Delete account**: removes the account, all rows (`ON DELETE CASCADE`), photos and avatar, and clears the local copy.
- **Sign-out**: wipes IndexedDB and personal browser keys from the device.
- **PIN lock**: optional, with an idle timeout.

**Known limitations**
- HC Webhook can only send the token in the query string, so it may appear in hosting access logs. The endpoint also accepts `Authorization: Bearer`, and responds with `Referrer-Policy: no-referrer`.
- The PIN lock is a privacy screen; it does not encrypt local data.
- Avatars are in a public bucket (random file names, listing disabled).
- The CSP allows `'unsafe-inline'` scripts because Next.js and next-themes inject inline scripts. A nonce-based CSP is the next step.

---

## Database

All **41 tables** use Row Level Security. Tables with user data are restricted to their owner (`auth.uid() = user_id`); the recipe and video catalogs are shared and read-only for users.

| Area | Tables |
| --- | --- |
| Cycle | `cycle_config`, `periods`, `cycle_signs`, `daily_logs`, `pregnancies` |
| Partner | `partner_connections`, `partner_email_invitations`, `partner_shared_dates` |
| PMOS & health | `pcos_symptoms`, `pmos_metrics`, `pmos_diagnosis`, `lab_results`, `hirsutism_scores`, `wellbeing_checks`, `progress_photos`, `appointments`, `doctor_questions`, `health_events` |
| Medication | `medications`, `medication_logs`, `medication_dose_changes`, `medication_side_effects` |
| Habits & training | `habits`, `habit_logs`, `self_care_entries`, `routines`, `workout_logs`, `workout_plan_entries`, `workout_videos` |
| Nutrition | `recipes`, `user_recipes`, `meal_plan_entries`, `grocery_checks`, `pantry_items`, `user_food_preferences`, `meal_analyses` |
| Wearables | `health_data`, `health_records`, `health_webhook_tokens`, `fitbit_tokens` |
| Internal | `ai_usage` |

Migrations, including every RLS policy, live in [`supabase/migrations/`](supabase/migrations/).

---

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/) 20.9 or later
- A [Supabase](https://supabase.com/) project and the [Supabase CLI](https://supabase.com/docs/guides/cli)
- A [Gemini API key](https://aistudio.google.com/apikey) (optional; AI features need it)

### Setup

```bash
git clone https://github.com/csswoman/cycle-sync.git
cd cycle-sync
npm install
cp .env.example .env.local   # then fill in your keys
npx supabase db push         # apply migrations and RLS policies
npm run dev                  # http://localhost:3000
```

### Environment variables

| Variable | Required | Used by |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Browser and server |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Browser and server |
| `SUPABASE_SERVICE_ROLE_KEY` | For the webhook, account deletion and AI recipes | Server only |
| `GEMINI_API_KEY` | For AI features | Server only |
| `GEMINI_MODELS` | No | Comma-separated model fallback order |
| `AI_DAILY_LIMIT` | No | AI requests per user per day (default 150) |
| `NEWSAPI_KEY` | No | Health articles (static fallback without it) |

> **Production note:** use a paid Gemini API tier. On the free tier Google may use prompts to improve its models, which is not acceptable for health data.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | Run the Vitest suite |
| `npm run recipes:import -- <folder> [--lang es\|en] [--dry-run]` | Import recipes from PDFs into the catalog |
| `npm run recipes:images -- <folder> [--dry-run]` | Attach photos to catalog recipes (`--list` shows recipes without one) |
| `npm run recipes:batch -- <file.json>` | Apply a JSON batch of new catalog recipes (see `docs/batches/ejemplo.json`) |
| `npm run recipes:thumbs` | Generate 400 px WebP thumbnails in `public/recipes/thumbs` |
| `npm run recipes:images:audit` / `recipes:images:optimize` | Check recipe images against the size budget / shrink those that exceed it |
| `npm run videos:import [-- --dry-run]` | Sync the guided-workout videos into the database |

The import scripts need `SUPABASE_SERVICE_ROLE_KEY`.

---

## Health Connect webhook

CycleSync receives steps, sleep, heart rate, distance, calories and weight from **[HC Webhook](https://github.com/mcnaveen/health-connect-webhook)** on Android (Samsung Health → Health Connect → CycleSync).

1. Set `SUPABASE_SERVICE_ROLE_KEY` locally and in Vercel. The webhook has no browser session, so it writes with the service role after resolving the token to a user.
2. In the app, go to **Settings → Samsung & Health Connect → Generate webhook URL** and paste the URL into HC Webhook. The URL is shown only once; if you lose it, generate a new one (the old one stops working).

Endpoint: `POST /api/health/webhook`, with the token as `?token=<secret>` or `Authorization: Bearer <secret>`.

---

## Roadmap

Current release scope, selected after the [Josie comparison](docs/comparativa-josie.md):

- Selectable medical-PDF sections and accurate energy/sleep sample counts.
- Extended severity-rated symptoms, integrated skin care and visible before/after observations for medication and care changes.
- Apply and verify `supabase/migrations/20261211000000_extended_symptoms_skin.sql` in the intended environment before claiming hosted availability. Also apply and verify `20261212000000_private_body_photos.sql` for body areas, private-photo policies and recoverable uploads. Pending extended symptom records remain queued if the server has not received the migration; no fallback silently discards their additional fields.
- Partner sharing needs `20261203000000` to `20261207000000` (partner tables, calendar, email invitations, period start date). Apply them in order; see [docs/parejas.md](docs/parejas.md).
- Recipe origin and translations need `20261213000000_recipes_origin.sql` and `20261214000000_recipes_translations.sql`.
- Symptom/skin observations use the existing offline queue. Routine/product editing and comparison source reads need a connection; this revision does not make every screen offline-capable.

Design in progress, not implemented: a gentle gamification layer ("Mi Jardín Botánico", plants that never wilt) described in [docs/jardin-gamificacion-design.md](docs/jardin-gamificacion-design.md).

Native Apple Health and Android integrations belong to the later mobile app. Additional report formats, audio libraries, secure medical links and an expanded editorial library are not launch requirements. Product direction is in [PRODUCT.md](PRODUCT.md).

---

Built with care for women's health and for well-crafted software.
