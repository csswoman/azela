import { afterEach, describe, expect, it, vi } from 'vitest';
import { AVATAR_MAX_SIDE, prepareAvatar, prepareProgressPhoto } from './prepare';
afterEach(() => vi.unstubAllGlobals());
describe('private photo preparation', () => {
  it('rejects non-images and oversized originals before decoding', async () => {
    await expect(prepareProgressPhoto(new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' }))).rejects.toThrow();
    await expect(prepareProgressPhoto(new File([new Uint8Array(13 * 1024 * 1024)], 'x.jpg', { type: 'image/jpeg' }))).rejects.toThrow();
  });
  it('always reencodes into a smaller JPEG instead of uploading the original EXIF bytes', async () => {
    const close = vi.fn();
    vi.stubGlobal('HTMLImageElement', class {});
    vi.stubGlobal('createImageBitmap', async () => ({ width: 3200, height: 1600, close }));
    const canvas = { width: 0, height: 0, getContext: () => ({ drawImage: vi.fn(), fillRect: vi.fn(), fillStyle: '' }),
      toBlob: (callback: (blob: Blob) => void) => callback(new Blob(['raster'], { type: 'image/jpeg' })) };
    vi.stubGlobal('document', { createElement: () => canvas });
    const source = new File(['Exif GPS original'], 'private.jpg', { type: 'image/jpeg' });
    const result = await prepareProgressPhoto(source);
    expect(result).not.toBe(source);
    expect(await result.text()).not.toContain('Exif');
    expect(canvas.width).toBe(1600); expect(canvas.height).toBe(800); expect(close).toHaveBeenCalled();
  });
  it('shrinks profile pictures and drops the original bytes', async () => {
    vi.stubGlobal('HTMLImageElement', class {});
    vi.stubGlobal('createImageBitmap', async () => ({ width: 3000, height: 1500, close: vi.fn() }));
    const canvas = { width: 0, height: 0, getContext: () => ({ drawImage: vi.fn(), fillRect: vi.fn(), fillStyle: '' }),
      toBlob: (callback: (blob: Blob) => void) => callback(new Blob(['raster'], { type: 'image/jpeg' })) };
    vi.stubGlobal('document', { createElement: () => canvas });
    const result = await prepareAvatar(new File(['Exif GPS original'], 'me.jpg', { type: 'image/jpeg' }));
    expect(await result.text()).not.toContain('Exif');
    expect(canvas.width).toBe(AVATAR_MAX_SIDE); expect(canvas.height).toBe(AVATAR_MAX_SIDE / 2);
  });
  it('fails closed if JPEG conversion fails rather than returning the source file', async () => {
    vi.stubGlobal('HTMLImageElement', class {});
    const close = vi.fn();
    vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close }));
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0,
      getContext: () => ({ drawImage: vi.fn(), fillRect: vi.fn(), fillStyle: '' }), toBlob: (callback: (blob: null) => void) => callback(null) }) });
    await expect(prepareProgressPhoto(new File(['Exif GPS original'], 'p.jpg', { type: 'image/jpeg' }))).rejects.toThrow();
    expect(close).toHaveBeenCalled();
  });
});
