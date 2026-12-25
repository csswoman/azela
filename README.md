<p align="center">
  <a href="https://csswoman-azela.vercel.app/"><img src="docs/readme/banner.webp" alt="Azela on desktop and phone, showing a history of irregular cycles and the current cycle day" width="100%"></a>
</p>

# Azela

**A women's health journal for cycles that don't follow the calendar.**

With PMOS (polyendocrine metabolic ovarian syndrome, formerly called PCOS), cycles can be long, uneven or missing, so a fixed 28-day calendar is little help. Azela lets you log how you feel, see what changes over time, and arrive prepared at your next medical appointment, whether or not your cycle is regular.

**[Open the live app](https://csswoman-azela.vercel.app/)** and choose *Try without an account* to look around. It runs in the browser, installs as an app, and is available in English and Spanish.

| | |
| --- | --- |
| **Product** | Bilingual, installable web app with 19 app screens |
| **Stack** | Next.js 16, React 19, TypeScript, Tailwind CSS, Supabase (Postgres), Dexie, Serwist, Google Gemini |
| **Data layer** | 53 Postgres tables, all with row-level security |
| **Tests** | 1,211 automated tests in 158 files |

**Contents:** [What it does](#what-it-does) · [How it works](#how-it-works) · [Privacy](#privacy-and-security) · [Testing](#testing) · [Run it locally](#run-it-locally)

## What it does

Every screenshot below is the real app with made-up sample data.

### Understand an irregular cycle

The app shows the current cycle day, the estimated phase and a date range for the next period. It states how confident it is and why. If the period is late, the day count keeps going instead of silently starting a new cycle.

![Cycle screen: day 20, a fertile window, and the next period expected between January 8 and 17](docs/readme/cycle.webp)

### Log a day, then see the pattern

<table>
  <tr>
    <td width="50%"><img src="docs/readme/log.webp" alt="Daily log with mood, energy, sleep and stress controls"></td>
    <td width="50%"><img src="docs/readme/patterns.webp" alt="Patterns screen comparing energy across the four cycle phases, with the most frequent symptoms"></td>
  </tr>
  <tr>
    <td><b>Daily log.</b> Mood, energy, sleep, stress, symptoms, medication and bleeding. An answer you skip is stored as missing, never as zero.</td>
    <td><b>Patterns.</b> Energy, sleep, mood and symptoms compared across cycle phases.</td>
  </tr>
</table>

### Prepare for the doctor

<table>
  <tr>
    <td width="50%"><img src="docs/readme/labs.webp" alt="Lab results screen with total testosterone, its reference range and its trend"></td>
    <td width="50%"><img src="docs/readme/visit.webp" alt="Visit screen with an upcoming appointment, prepared questions and a report outline"></td>
  </tr>
  <tr>
    <td><b>Lab results.</b> 27 markers with reference ranges and trends. HOMA-IR and the free androgen index are calculated from same-day results.</td>
    <td><b>Visits.</b> Questions, appointments and a PDF report where you choose each section.</td>
  </tr>
</table>

### Look after yourself between visits

<table>
  <tr>
    <td width="50%"><img src="docs/readme/planner.webp" alt="Weekly plan with workouts and meals for each day"></td>
    <td width="50%"><img src="docs/readme/garden.webp" alt="Botanical garden where each plant grows with a kind of record"></td>
  </tr>
  <tr>
    <td><b>Weekly plan.</b> Meals, workouts, pantry and shopping list in one place.</td>
    <td><b>Garden.</b> Logging makes it grow. Taking a break never kills a plant.</td>
  </tr>
</table>

There is also medication tracking, before-and-after comparisons for treatments, time-boxed symptom tracking, skincare routines, movement, articles, partner sharing, and a mode that hides calories and weight.

### Designed for the phone too

![Four phone screens: cycle, daily log, nutrition, and patterns in dark mode](docs/readme/phones.webp)

## How it works

```mermaid
flowchart TB
  subgraph Device["Browser or installed app"]
    direction LR
    Logic["Health logic<br/>pure TypeScript"] --- UI["React screens"] --- Local[("IndexedDB<br/>saves records offline")]
  end
  subgraph Server["Next.js server"]
    direction LR
    Proxy["Session check"] --- API["API routes"]
  end
  subgraph Supabase["Supabase"]
    direction LR
    Auth["Auth"] --- DB[("Postgres<br/>row-level security")] --- Files["Private photo storage"]
  end
  Gemini["Google Gemini"]

  Device -->|"records, synced when online"| Supabase
  Device -->|"pages, photos, AI"| Server
  Server -->|"queries and files"| Supabase
  Server -->|"only with consent"| Gemini
```

Most calculations live in `src/lib` as plain functions that don't depend on React or the database. That keeps the rules that matter most easy to test and shared by every screen.

### Predicting an irregular period

The engine uses the median of up to six recent cycles, so one very long cycle doesn't distort the rest. With three or more cycles it returns a range based on how much they vary. With fewer, it widens the margin and lowers its confidence.

![Dot plot of six sample cycles from 33 to 47 days. The next period is expected between day 33 and day 42, while a fixed 28-day guess falls outside all of them](docs/readme/forecast.svg)

See [`cycleEngine.ts`](src/lib/cycle/cycleEngine.ts).

### Logging without a connection

Daily records are saved on the device first and uploaded when there is a connection.

```mermaid
sequenceDiagram
  actor User
  participant App
  participant Device as IndexedDB
  participant DB as Postgres
  User->>App: Logs energy, offline
  App->>Device: Save entry, list changed fields
  Note over App,Device: The entry shows immediately
  App-->>App: Connection returns
  App->>DB: Send only the changed fields
  DB->>DB: Check the account matches the entry's owner
  DB-->>App: Saved
  App->>Device: Mark as synced, unless edited again meanwhile
```

Sending only the changed fields means a phone and a laptop can each edit a different part of the same day without overwriting each other. Preferences use a three-way merge and ask you when both sides changed the same value. Reports, photos and AI features need a connection.

See [`useOfflineSync.ts`](src/hooks/useOfflineSync.ts) and [`configSync.ts`](src/lib/sync/configSync.ts).

### Using AI without letting it invent numbers

For questions about your own records, the assistant has a verified mode. The server calculates every figure. Gemini only chooses the order of those facts and one approved note, and the app writes the answer from templates.

```mermaid
flowchart LR
  Q["Question"] --> C{"Consent and<br/>daily limit"}
  C -->|"not met"| Stop["Request stops"]
  C -->|"met"| F["Server calculates facts<br/>from chosen records"]
  F --> G["Gemini orders fact IDs"]
  G --> V{"Reply valid?"}
  V -->|"yes"| T["Answer built from templates"]
  V -->|"no, or timeout"| D["Same facts,<br/>default order"]
```

You preview the records first. If they change before you send, the request is rejected and you review them again. The open chat is separate: it writes free text, and it only sees the categories you attach.

See [`verifiableFacts.ts`](src/lib/ai/verifiableFacts.ts).

## Privacy and security

Health data is sensitive, so these rules are part of the design:

- **Isolation in the database.** Row-level security is enabled on every table, so access doesn't rely on interface code alone.
- **No health data in the web cache.** The service worker stores only public files and fonts. API responses, pages and private images are never cached.
- **Consent for each AI use.** Food, labs, media, chat and wellbeing are approved separately, and the server checks before calling Gemini.
- **Sharing starts switched off.** A partner sees only what you turn on, and you can disconnect at any time.
- **Your data stays yours.** Export to JSON or CSV, or delete the account together with its photos.

The optional PIN hides the screen on a shared device; it does not encrypt stored data. Azela does not diagnose or replace medical care.

## Testing

![Bar chart of 1,211 tests by area. Cycle, PMOS and body logic has the most, with 386](docs/readme/tests.svg)

Beyond unit tests, `scripts/` contains checks for private caching, separation between accounts on one device, AI data minimization and photo deletion.

## Project structure

```text
src/
  app/          Routes, API endpoints and service worker
  features/     Screens, grouped by area
  lib/          Health logic, sync, privacy and AI
  hooks/        Data loading and offline sync
  components/   Shared interface pieces
  data/         Recipes, exercises, foods and articles
supabase/
  migrations/   Database schema and access policies
docs/           Product and design notes, in Spanish
```

[PRODUCT.md](PRODUCT.md) covers product decisions and [DESIGN.md](DESIGN.md) the visual system. Both are in Spanish.

## Run it locally

You need Node.js 22.12 or later, a [Supabase](https://supabase.com/) project and, for AI features, a [Gemini API key](https://aistudio.google.com/apikey).

```bash
git clone https://github.com/csswoman/azela.git
cd azela
npm install
cp .env.example .env.local
```

Fill in `.env.local`, then create the database tables and start the app:

```bash
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
npm run dev
```

Open `http://localhost:3000`. [.env.example](.env.example) explains each variable. Keep the service role key on the server.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Build for production |
| `npm start` | Serve the production build |
| `npm run lint` | Check TypeScript types |
| `npm test` | Run the tests |
