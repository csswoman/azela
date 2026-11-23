/** Writes 400px WebP thumbnails to public/recipes/thumbs/<name>.webp. Skips thumbnails newer than their source. */
import { readdir, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
const root = fileURLToPath(new URL('../public/recipes/', import.meta.url));
const out = path.join(root, 'thumbs');
await mkdir(out, { recursive: true });
let made = 0;
let bytes = 0;
for (const name of (await readdir(root)).filter((n) => /\.(webp|jpe?g|png)$/i.test(n))) {
  const target = path.join(out, `${path.parse(name).name}.webp`);
  const exists = await stat(target).catch(() => null);
  if (!exists || exists.mtimeMs < (await stat(path.join(root, name))).mtimeMs) {
    await sharp(path.join(root, name)).rotate().resize({ width: 400, withoutEnlargement: true }).webp({ quality: 72, effort: 6 }).toFile(target);
    made++;
  }
  bytes += (await stat(target)).size;
}
console.log(JSON.stringify({ made, totalThumbBytes: bytes }));
