import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import Image, { contentType, size } from './opengraph-image';

describe('social share card', () => {
  it('is a JPEG light enough for WhatsApp previews', async () => {
    const response = await Image();
    const body = Buffer.from(await response.arrayBuffer());
    const meta = await sharp(body).metadata();

    expect(response.headers.get('content-type')).toBe(contentType);
    expect(meta).toMatchObject({ format: 'jpeg', ...size });
    expect(body.byteLength).toBeLessThan(300 * 1024);
  }, 20_000);
});
