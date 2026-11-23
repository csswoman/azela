import { createClient } from '@/lib/supabase/server';
import { ownedPhotoPath, PROGRESS_PHOTO_BUCKET, photoFileName } from '@/lib/photos/progress';

const HEADERS = {
  'Cache-Control': 'private, no-store, max-age=0, must-revalidate',
  'CDN-Cache-Control': 'no-store', 'Vercel-CDN-Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
  Vary: 'Cookie',
};
const failure = (status: number) => Response.json({ error: 'Photo unavailable' }, { status, headers: HEADERS });

/** Cookie-authenticated reads only: no shareable signed/public URL and no service-role client. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const client = await createClient();
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) return failure(401);
    const { id } = await params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return failure(404);
    const { data: photo, error } = await client.from('progress_photos')
      .select('id,user_id,date,area,path').eq('id', id).eq('user_id', user.id).maybeSingle();
    if (error || !photo || photo.user_id !== user.id || !ownedPhotoPath(photo.path, user.id)) return failure(404);
    const { data: blob, error: storageError } = await client.storage.from(PROGRESS_PHOTO_BUCKET).download(photo.path);
    if (storageError || !blob) return failure(404);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(blob.type) || blob.size > 5 * 1024 * 1024) return failure(404);
    // Give PNG/WebP legacy files their actual extension when downloaded.
    const name = photoFileName(photo).replace(/\.jpg$/, blob.type === 'image/png' ? '.png' : blob.type === 'image/webp' ? '.webp' : '.jpg');
    return new Response(blob, { headers: {
      ...HEADERS, 'Content-Type': blob.type,
      'Content-Disposition': `${new URL(request.url).searchParams.get('download') === '1' ? 'attachment' : 'inline'}; filename="${name}"`,
    } });
  } catch { return failure(500); }
}
