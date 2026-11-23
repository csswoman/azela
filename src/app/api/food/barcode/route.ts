import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/requireUser';
import { parseOpenFoodFactsProduct } from '@/lib/nutrition/barcodeFood';

export async function GET(request: Request) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code')?.trim();

  if (!code || !/^\d{4,18}$/.test(code)) {
    return NextResponse.json({ error: 'Invalid barcode' }, { status: 400 });
  }

  const fields = 'code,product_name,product_name_es,product_name_en,brands,image_url,image_front_url,serving_size,ingredients_text,ingredients_text_es,ingredients_text_en,nutriments';
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${fields}`;

  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'CycleSync - WebApp - https://cyclesync.app - dev@cyclesync.app',
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 86400 }, // Cache 24h on Next server cache
    });

    if (!res.ok) {
      return NextResponse.json({ error: 'Product lookup failed' }, { status: res.status });
    }

    const data = await res.json();
    if (data.status !== 1 || !data.product) {
      return NextResponse.json({ error: 'Product not found', found: false }, { status: 404 });
    }

    const product = parseOpenFoodFactsProduct(data);
    return NextResponse.json({ found: true, product });
  } catch (err: any) {
    console.error('Error querying Open Food Facts:', err);
    return NextResponse.json({ error: 'Failed to contact food database' }, { status: 502 });
  }
}
