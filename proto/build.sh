#!/bin/sh
# Builds the prototype and copies only the pictures it uses.
cd "$(dirname "$0")" && npx vite build --logLevel warn || exit 1
mkdir -p dist/landing/explorer dist/recipes/thumbs
for f in $(grep -ohE "pic\('[a-z-]+" sample.ts | cut -d"'" -f2 | sort -u); do cp ../public/recipes/thumbs/$f.webp dist/recipes/thumbs/ || exit 1; done
for f in $(grep -ohE "landing/[a-z/-]+\.webp" *.tsx | sort -u) landing/explorer/pmos.webp landing/explorer/habitos.webp landing/explorer/ciclo.webp landing/explorer/consulta.webp landing/model-sport.webp landing/model-lilac.webp landing/model-mint.webp landing/model-rose.webp landing/model-coral.webp hero-women.webm hero-women-poster.webp; do cp ../public/$f dist/$f || exit 1; done
cp ../public/logo*.webp dist/
