/** Local catalog media budget. Run without flags to audit, --write to optimize. */
import { readdir, readFile, writeFile, rename, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('../public/recipes/', import.meta.url));
const write = process.argv.includes('--write');
const MAX_EDGE = 1200;
const MAX_BYTES = 120 * 1024;
let before = 0;
let after = 0;
let violations = 0;
let changed = 0;
const files = (await readdir(root)).filter((name) => /\.(webp|jpe?g|png)$/i.test(name)).sort();

for (const name of files) {
  const target = path.join(root, name);
  const input = await readFile(target);
  const metadata = await sharp(input).metadata();
  before += input.length;
  let output = input;
  const oversized = input.length > MAX_BYTES || Math.max(metadata.width, metadata.height) > MAX_EDGE;
  if (oversized && write) {
    // Keep URLs and file formats stable, including photos referenced by saved plans.
    // Compliant files are never re-encoded on subsequent runs.
    for (const quality of [80, 72, 64, 56]) {
      let image = sharp(input).rotate().resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true });
      if (metadata.format === 'webp') image = image.webp({ quality, effort: 6 });
      else if (metadata.format === 'jpeg') image = image.jpeg({ quality, mozjpeg: true });
      else image = image.png({ palette: true, quality, effort: 10 });
      const candidate = await image.toBuffer();
      if (candidate.length < output.length) output = candidate;
      if (output.length <= MAX_BYTES) break;
    }
    if (output !== input) {
      const temporary = `${target}.optimizing`;
      await writeFile(temporary, output);
      await rename(temporary, target);
      changed++;
    }
  }
  const result = await sharp(output).metadata();
  if (output.length > MAX_BYTES || Math.max(result.width, result.height) > MAX_EDGE) {
    violations++;
    console.log(`Over budget: ${name} (${output.length} bytes, ${result.width}x${result.height})`);
  }
  after += (await stat(target)).size;
}

console.log(JSON.stringify({ files: files.length, beforeBytes: before, afterBytes: after, savedBytes: before - after, changed, violations, maxEdge: MAX_EDGE, maxBytes: MAX_BYTES }, null, 2));
if (violations) process.exitCode = 1;
