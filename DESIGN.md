---
name: Azela
description: Paleta y sistema visual plano de Azela en modo claro y modo oscuro, con rosado como acento principal.
colors:
  light:
    text-primary: "#2A1A22"
    text-secondary: "#6E5A64"
    text-tertiary: "#8A7480"
    background: "#F7F2F3"
    card: "#FFFFFF"
    muted: "#F7F2F3"
    segmented: "#F4EEF0"
    border: "#F1E8EB"
    border-separator: "#EADDE2"
    primary: "#D4386B"
    primary-hover: "#C02E5E"
    on-primary: "#FFFFFF"
    rosa: "#E8517E"
    rosa-soft: "#FCE4EC"
    text-emphasis: "#A3164F"
    verde: "#7E9A45"
    verde-ink: "#4F6B3A"
    verde-soft: "#F2F4E6"
    durazno: "#F08A5D"
    durazno-ink: "#9A3F17"
    durazno-soft: "#FDF0E8"
    agua: "#6E9BDB"
    agua-ink: "#3E5F92"
    agua-soft: "#EEF4FB"
    lila: "#8E6BBF"
    lila-ink: "#6B4C99"
    lila-soft: "#F0EAF7"
  dark:
    background: "#17131B"
    card: "#201A25"
    muted: "#2B2431"
    border: "#3A3142"
    text-primary: "#F5EEF4"
    text-secondary: "#C3B7CB"
    text-tertiary: "#9E92A8"
    primary: "#F28CAE"
    on-primary: "#2A1A22"
    rosa: "#F28CAE"
    rosa-soft: "rgba(242,140,174,0.16)"
    text-emphasis: "#F7A8C2"
    verde: "#B9CF8A"
    verde-soft: "rgba(185,207,138,0.14)"
    durazno: "#F9B391"
    durazno-soft: "rgba(249,179,145,0.14)"
    agua: "#A9C6F0"
    agua-soft: "rgba(169,198,240,0.14)"
    lila: "#C9AEEB"
    lila-soft: "rgba(201,174,235,0.14)"
typography:
  heading:
    fontFamily: "Instrument Sans, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontWeight: 600
    letterSpacing: "-0.025em"
  subheading:
    fontFamily: "Instrument Sans, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontWeight: 600
    fontSize: "17px–18px"
    letterSpacing: "-0.015em"
  metric:
    fontFamily: "Instrument Sans, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontWeight: 600
    fontSize: "28px–46px"
    letterSpacing: "-0.03em"
  body:
    fontFamily: "Instrument Sans, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontWeight: 400
rounded:
  inner: "16px–24px"
  card: "28px"
  pill: "999px"
components:
  button-primary:
    backgroundColor: "#D4386B / #F28CAE"
    textColor: "#FFFFFF / #2A1A22"
    rounded: "999px"
    minHeight: "40px"
  card:
    backgroundColor: "#FFFFFF / #201A25"
    textColor: "#2A1A22 / #F5EEF4"
    rounded: "28px"
    shadow: "none"
---

# Design System: Azela

## Overview

Interfaz plana y legible con **rosado** como color de acento principal; el vino (`#A3164F` / `#F7A8C2`) se reserva exclusivamente para texto de énfasis y cifras de proteína. Usa **solo** los colores documentados aquí.

## Colors — Modo Claro

### Base
- **Texto principal:** `#2A1A22`
- **Texto secundario:** `#6E5A64`
- **Texto terciario / etiquetas:** `#8A7480`
- **Fondo de página:** `#F7F2F3`
- **Tarjetas:** `#FFFFFF` (radio `28px`, sin sombra)
- **Fondos internos** (filas, campos, chips inactivos): `#F7F2F3`
- **Fondo de segmentados:** `#F4EEF0`
- **Bordes y separadores:** `#F1E8EB` / `#EADDE2`

### Acento Rosado
- **Botón principal:** `#D4386B` con texto blanco (hover `#C02E5E`)
- **Rosa de acento** (barras, íconos activos, favoritos, anillos): `#E8517E`
- **Rosa suave** (chips activos, fondos destacados): `#FCE4EC`
- **Texto de énfasis y cifras de proteína:** `#A3164F`
- **Pestaña o segmento activo:** fondo `#2A1A22` con texto blanco

### Apoyo (sólido · texto · fondo suave)
- **Verde** (hecho, salud): `#7E9A45` · `#4F6B3A` · `#F2F4E6`
- **Durazno** (energía, avisos suaves): `#F08A5D` · `#9A3F17` · `#FDF0E8`
- **Azul** (agua): `#6E9BDB` · `#3E5F92` · `#EEF4FB`
- **Lila** (entreno): `#8E6BBF` · `#6B4C99` · `#F0EAF7`

### Fases del ciclo (fondo · texto)
- **Menstrual:** `#FCE4EC` · `#A3164F`
- **Folicular:** `#EEF2E0` · `#4F6B3A`
- **Ovulación:** `#FDE8EE` · `#B8285A`
- **Lútea:** `#FDF0E8` · `#9A3F17`

## Colors — Modo Oscuro

### Base
- **Fondo de página:** `#17131B` (ciruela oscuro, nunca negro puro)
- **Tarjetas:** `#201A25` (separación por tono respecto al fondo, sin sombras)
- **Fondos internos y chips inactivos:** `#2B2431`
- **Bordes y separadores:** `#3A3142`
- **Texto principal:** `#F5EEF4`
- **Texto secundario:** `#C3B7CB`
- **Texto terciario:** `#9E92A8`

### Acento Rosado
- **Botón principal:** `#F28CAE` con texto `#2A1A22`
- **Rosa de acento** (barras, anillos, íconos activos): `#F28CAE`
- **Rosa suave** (chips activos): `rgba(242,140,174,0.16)`, con borde `#F28CAE` y texto `#F7A8C2`
- **Texto de énfasis y cifras de proteína:** `#F7A8C2`
- **Pestaña o segmento activo:** fondo `#F5EEF4` con texto `#2A1A22`

### Apoyo (sólido y texto · fondo suave)
- **Verde:** `#B9CF8A` · `rgba(185,207,138,0.14)`
- **Durazno:** `#F9B391` · `rgba(249,179,145,0.14)`
- **Azul:** `#A9C6F0` · `rgba(169,198,240,0.14)`
- **Lila:** `#C9AEEB` · `rgba(201,174,235,0.14)`

### Fases del ciclo (fondo · texto)
- **Menstrual:** `rgba(242,140,174,0.18)` · `#F7A8C2`
- **Folicular:** `rgba(185,207,138,0.16)` · `#B9CF8A`
- **Ovulación:** `rgba(247,168,194,0.12)` · `#F7A8C2`
- **Lútea:** `rgba(249,179,145,0.16)` · `#F9B391`

## Reglas para ambos modos

- **Colores planos.** Degradados solo muy sutiles y puntuales, nunca en tarjetas completas.
- **Sin sombras.** En modo oscuro, las tarjetas se separan del fondo por cambio de tono (`#17131B` → `#201A25`).
- **Chip seleccionado:** fondo rosa suave, borde `1.5px` rosa y texto rosa de énfasis.
- **Estado "hecho":** círculo verde con check blanco en modo claro y `#2A1A22` en modo oscuro.
- **Cifras importantes en grande:** `28–46px`, peso `600`, `letter-spacing` negativo.
- **Sin adornos:** nada de puntos en badges, leyendas ni layouts; nada de flores ni decoraciones; nada de emojis.
- **Iconografía y tipografía:** `Material Symbols Outlined` e `Instrument Sans`.
- **Legibilidad y ergonomía:** texto mínimo `12px`, contraste mínimo `4.5:1` para texto y controles de `40px` de alto como mínimo.
- **Formas:** botones y chips en píldora (`999px`), tarjetas `28px`, elementos internos `16–24px`.
