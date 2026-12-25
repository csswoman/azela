const INPUT_LIMIT = 12 * 1024 * 1024;
const OUTPUT_LIMIT = 5 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Longest side of a profile picture; it is never shown larger than a small circle. */
export const AVATAR_MAX_SIDE = 512;

export const prepareProgressPhoto = (file: File): Promise<Blob> => rasterize(file, 1600);

/** Profile pictures live in a public bucket, so the original (with its EXIF location) must never be uploaded. */
export const prepareAvatar = (file: File): Promise<Blob> => rasterize(file, AVATAR_MAX_SIDE);

/** Always rasterize: never fall back to uploading a source file that may contain GPS/EXIF. */
async function rasterize(file: File, maxSide: number): Promise<Blob> {
  if (!TYPES.includes(file.type) || file.size > INPUT_LIMIT || !file.size) throw new Error('invalid-image');
  let source: ImageBitmap | HTMLImageElement;
  let objectUrl: string | undefined;
  try {
    try {
      if (typeof createImageBitmap !== 'function') throw new Error('bitmap-unavailable');
      source = await createImageBitmap(file);
    } catch {
      objectUrl = URL.createObjectURL(file);
      const image = new Image();
      image.src = objectUrl;
      await image.decode();
      source = image;
    }
    try {
      const width = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
      const height = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
      if (!width || !height || width * height > 40_000_000) throw new Error('image-dimensions');
      const scale = Math.min(1, maxSide / Math.max(width, height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('canvas-unavailable');
      context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
      if (!blob || blob.type !== 'image/jpeg' || blob.size > OUTPUT_LIMIT) throw new Error('image-encoding');
      return blob;
    } finally { if ('close' in source) source.close(); }
  } finally { if (objectUrl) URL.revokeObjectURL(objectUrl); }
}
