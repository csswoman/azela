---
name: CycleSync Public Landing
description: Airbrush Bloom editorial campaign for the public landing only
colors:
  background: "light-dark(#faf5ed, #20191f)"
  foreground: "light-dark(#690c30, #fae8f0)"
  muted-foreground: "light-dark(#66505d, #cdbac5)"
  primary: "light-dark(#a21b50, #ffa6c6)"
  card: "light-dark(#fffaf5, #30242d)"
  surface: "light-dark(#f0e5e8, #3a2b35)"
  border: "light-dark(#dfcdd4, #624657)"
  blush: "light-dark(#f9dce7, #4b293b)"
  blossom-soft: "light-dark(#f9c1d6, #68374f)"
  peach: "light-dark(#ffdcc7, #593b33)"
  leaf: "light-dark(#466234, #c4d6a5)"
  leaf-soft: "light-dark(#e5ebd7, #33402d)"
  sage: "light-dark(#b7c98f, #889873)"
  bud: "light-dark(#8f1645, #ffa6c6)"
  luteal: "light-dark(#974026, #ffc4a1)"
  hero-lavender: "light-dark(#ded3ec, #302439)"
  offline-card: "light-dark(#690c30, #4b293b)"
  cta-hover: "#8f1645"
  cta-text: "#fff"
typography:
  display:
    fontFamily: "'Instrument Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "clamp(3.5rem, 6.1vw, 6rem)"
    fontWeight: 650
    lineHeight: 1.02
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "'Instrument Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "clamp(1.85rem, 1.25rem + 1.7vw, 2.8rem)"
    fontWeight: 600
    lineHeight: 1.14
    letterSpacing: "-0.035em"
  hero-body:
    fontSize: "clamp(1.05rem, 1.45vw, 1.35rem)"
    lineHeight: 1.65
  body:
    lineHeight: 1.75
  button:
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.4
  caption:
    fontSize: "12px"
rounded:
  image: "16px"
  card: "20px"
  chip: "12px"
  corner: "64px"
  pill: "999px"
spacing:
  action-gap: "12px"
  desktop-gutter: "48px"
  mobile-gutter: "20px"
  narrow-gutter: "16px"
components:
  button-primary:
    textColor: "{colors.cta-text}"
    rounded: "{rounded.pill}"
    padding: "12px 26px"
    typography: "{typography.button}"
  button-primary-hover:
    backgroundColor: "{colors.cta-hover}"
  preview-card:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.image}"
    padding: "30px"
---

# Design System: CycleSync Public Landing

## Overview

**Creative North Star: "Airbrush Bloom"**

A warm photo editorial world with Y2K airbrush softness: lavender clouds, burgundy typography, rose and coral light, peach warmth, cream space, and sage accents. The hero places copy left and an editorial model right on desktop; an oversized translucent flower connects the portrait to the atmosphere. Instrument Sans is retained from the existing product by explicit reuse preference.

This document governs only `src/features/landing/` and its public campaign assets. It supplements the preserved root `DESIGN.md` and `.impeccable/design.json`; it does not replace the authenticated app's design system or authorize changes to health logic, authentication, database, or data access. `PRODUCT.md` remains the source of product truth: PMOS is central, self-care is optional, and the product suggests rather than diagnoses.

Key characteristics:

- Expressive photography and atmospheric gradients with readable HTML content.
- Generous editorial spacing alternating with interactive product examples.
- Spanish first, existing English alternate, Material Symbols instead of emoji.
- Continuous ambient motion with a persistent on-screen pause control and static fallbacks.

## Colors

The normative frontmatter preserves actual CSS `light-dark()` values. The first argument is light appearance, the second dark. Landing-local custom properties override inherited product colors only inside the public landing. Its `data-appearance` selects `color-scheme`; use semantic variables for content and controls.

### Primary

Burgundy foreground anchors the light campaign; primary rose marks emphasis, active links, focus, and selected examples. The main CTA keeps its coral-to-burgundy gradient and white text in both appearances, changing to solid burgundy on hover. Its gradient is recorded in the sidecar component CSS because a gradient is not a color primitive. `blossom` aliases primary in source.

### Secondary

Blush and blossom-soft support warm UI accents. Peach belongs to the atmosphere; sage, leaf and leaf-soft support movement, completion, and wellbeing. Bud and luteal retain the preview vocabulary. These colors do not encode health conclusions by themselves.

### Neutral

Cream background, warm card surfaces, tinted surface, muted text and subtle borders form the reading layer. Dark appearance uses plum surfaces and pale rose text rather than applying an inversion filter to photography. The photographic atmosphere darkens independently in dark mode. A faint secondary cloud layer sits over the unified sky and bloom asset.

**The Scoped Palette Rule.** Keep campaign overrides on the landing wrapper. Do not copy them into global application tokens.

## Typography

Instrument Sans serves display and body roles with the existing system fallback stack. Display emphasis is italic and slightly lighter (600) than the main hero title. The restrained family lets scale, weight and spacing provide editorial character.

The frontmatter owns the standard hierarchy. The dashboard heading uses `clamp(2rem, 3.6vw, 3.5rem)`; the closing headline uses `clamp(2.3rem, 4.5vw, 4.5rem)`. Hero text is limited to 500px and remains foreground colored. Body sections use muted text with generous leading; labels and image disclosures stay at least 12px.

## Layout

The content container caps at 1248px with 48px side gutters. The fixed header caps at 1360px with a 100px minimum height; it is transparent over the hero and, once the page scrolls (or the mobile menu opens), becomes a frosted `--background` bar 72px tall (64px at 760px). Desktop hero copy occupies at most 52%, with the video panel starting at 40%; the hero is at least `max(760px, 94svh)` tall and uses 150px top / 90px bottom inner padding.

At 1050px, the header gutters become 32px, the hero becomes `max(740px, 90svh)`, copy widens to 55%, the video panel starts at 36%, and the display size becomes `clamp(3.25rem, 6vw, 5rem)`. At 900px, desktop navigation yields to the real mobile menu button and conditional menu.

At 760px, use a single-column editorial sequence with 20px gutters and an 82px header. Hero copy comes before the video band; title size becomes `clamp(3rem, 10vw, 4.5rem)`, paragraph size 17px, and hero inner top padding 120px. Dashboard, features, stories, moments, privacy and FAQ stack. Main feature padding becomes 60px and the closing band 75px. At 390px, gutters become 16px, hero title 2.95rem, inner top padding 108px, and action links stack vertically.

Stories pair a `.65fr / 1.35fr` text/photo split. Everyday moments use a `1.2fr / 1fr` grid with the second image offset 70px; remove that offset on mobile. These are editorial images, not product UI screenshots.

## Elevation & Depth

Hero atmosphere comes from one photographic sky and translucent airbrush bloom raster, with fine analog grain and feathered organic edges. A secondary cloud layer and warm light vary gently; none capture pointer events. The separate final CTA decoration retains its existing CSS bloom. Preserve a clear copy layer above the art. The dashboard preview uses one ambient shadow (`0 24px 64px #690c3014`); the report preview uses a softer moss tint. Avoid turning every section into another floating card.

## Shapes

Pill CTA links and circular utility buttons contrast with softly rectangular product previews and images. Editorial images use 16px corners; the kitchen image has an enlarged top-left corner (160px desktop, 90px mobile). The five decorative petals rotate at 72-degree intervals. Keep the bloom abstract and atmospheric.

## Components

### Navigation and actions

Keep navigation as anchors, route actions as links, and state changes as native buttons. Main actions have a 52px minimum height. Utility controls are 44px, reducing to 40px at the narrow breakpoint. Visible keyboard focus uses a 3px primary outline, offset 5px; previews use a 3px offset. Preserve the skip link, section labels, current-location semantics and menu expansion state. Escape closes the mobile menu and returns focus to its trigger.

### Editorial hero and motion

The hero renders the `hero-women` ambient video (`hero-women.webm` primary, `hero-women.mp4` fallback, `hero-women-poster.webp` poster and error fallback): a 9s seamless crossfade loop, no audio track, `muted`, `loop`, `playsInline`, `preload="auto"`. On desktop it is a right-side panel starting at 40% of the hero (36% at `<= 1050px`) whose left edge feathers into the sky with a mask, so the group's faces never sit under the headline; a light top/bottom scrim keeps the header legible. At `<= 760px` the hero becomes a column: copy first, then a `clamp(340px, 52vw + 180px, 520px)` video band with a feathered top edge. Playback is driven from script (no `autoPlay`): it runs only while the hero is on screen and the tab is visible, and stays on the poster when paused or under `prefers-reduced-motion: reduce`. The pause button stops both CSS animations and the video.

### Page sections below the hero

- **BodiesBand** (`#for-you`): headline + intro, a five-portrait lineup on a soft stage, four audience profile cards ("¿Dónde estás hoy?": PMOS diagnosis, looking for answers, irregular cycles, no PMOS) with tinted top accents, and a quiet trust line plus the photo disclosure. Keep the fuller-figured portraits (lilac, rose) at positions 2 and 4, mirrored around the centre, so they never sit side by side and both remain when mobile hides the outer pair.
- **ProductExplorer**: text-only tab bar with `--blush` active pill and subtle bottom border; stage pairing a `72%` flat-color visual block (`--wash`) with a `40%` overlapping interactive preview card (`min-width: 250px`), stacking below `900px`.
- **HowItWorks**: `--surface` band with three `--card` step cards (`01` energy/mood pills, `02` pattern bar mini-chart, `03` PDF summary chip).
- **PrivacyBento**: two-row bento grid combining flat-color editorial placeholders (`64px` corner accent), interactive partner permission switches (`role="switch"`), offline logging summary (`offline-card`), non-interactive account control rows, and selectable PDF report section chips.
- **FaqSection**: two-column layout with help card (`Explorar sin cuenta` and `Escríbenos` linking to `/privacy#contacto`) on the left and native `<details>` items with `+`/`-` indicators on the right.

### Scroll reveal

Sections below the hero enter once with `useReveal` (one IntersectionObserver plus a MutationObserver for re-keyed nodes). Elements opt in with `data-reveal` (`up` default, `scale`, `left`, `right`, `rise`, `fade`) and `stagger(i)` (90ms steps). Content is hidden only after the hook sets `data-motion="on"` on the landing root, so SSR, no-JS, print and `prefers-reduced-motion: reduce` always show everything. Reveals animate the `translate`/`scale` properties so hover lifts can keep using `transform`. Secondary motion follows the reveal: HowItWorks bars grow, pills pop, the offline sync dot pings four times, FAQ items expand via `::details-content` where supported. Continuous motion stays inside the hero, where the pause control stops it.

### Interactive examples

Product previews use actual buttons, labeled checkbox/range inputs and outputs. Pressed selection states belong to example selector buttons; checkbox controls keep native state. Feedback uses live status/output where implemented, and disabled controls stay disabled at their limits. Example state is local demonstration data, not a saved user record. FAQ uses native `details` / `summary`.

### Editorial photography

The portrait, kitchen, work and rest scenes are AI-created editorial illustrations. Preserve the visible disclosure attached to the everyday photography. They do not portray customers, testimonials, clinical results, or a user's private progress photos. Keep the portrait decorative and provide descriptive alt text for the everyday scenes.

## Do's and Don'ts

- **Do** keep copy left and model right on desktop, and copy before art on mobile.
- **Do** retain Instrument Sans, visible HTML actions, clear focus and motion fallbacks.
- **Do** distinguish illustrative example data and AI editorial imagery from personal records.
- **Do** use the exact scoped light/dark tokens and preserve root design documentation.
- **Don't** extend this campaign into authenticated screens without a separate decision.
- **Don't** imply diagnosis, treatment outcomes, clinical endorsement, or real testimonials through artwork or copy.
- **Don't** require video, parallax, or continuous movement to understand the product or reach an action.
