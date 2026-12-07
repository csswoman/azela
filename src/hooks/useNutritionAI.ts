'use client';

import { useRef, useState } from 'react';
import { aiFetch } from '@/lib/ai/consent';
import { db } from '@/lib/offlineDb';
import { analyzeImage } from '@/services/geminiService';
import type { Language } from '@/i18n/translations';
import { buildMealAnalysisPrompt, parseMealAnalysis, type MealAnalysis } from '@/lib/nutrition/mealAnalysis';
import { productToMealAnalysis, type ScannedProduct } from '@/lib/nutrition/barcodeFood';

interface NutritionAnalysis {
  /** Structured result, shown as separate cards. */
  result: MealAnalysis | null;
  /** Model reply when it could not be parsed; shown as plain text. */
  raw: string;
  loading: boolean;
  error: string | null;
}

const EMPTY: NutritionAnalysis = { result: null, raw: '', loading: false, error: null };

export function useNutritionAI(hideNumbers = false, pmos = true) {
  const [analysis, setAnalysis] = useState<NutritionAnalysis>(EMPTY);

  const busy = useRef(false);

  /** Runs the analysis and also returns it (null on error) so the caller can save it. */
  const analyzePlate = async (base64Image: string, lang: Language = 'en'): Promise<{ result: MealAnalysis | null; raw: string } | null> => {
    if (busy.current) return null;
    busy.current = true;
    setAnalysis({ ...EMPTY, loading: true });
    try {
      const reply = await analyzeImage(base64Image, buildMealAnalysisPrompt(lang, { pmos, hideNumbers }), 'json');
      const result = parseMealAnalysis(reply, hideNumbers);
      if (!result && hideNumbers) throw new Error(lang === 'es' ? 'No se pudo interpretar la foto.' : 'Could not interpret the photo.');
      const raw = result ? '' : reply;
      setAnalysis({ ...EMPTY, result, raw });
      return { result, raw };
    } catch (err: any) {
      setAnalysis({ ...EMPTY, error: err.message || 'Failed to analyze image' });
      return null;
    } finally {
      busy.current = false;
    }
  };

  /** Queries a scanned barcode from Open Food Facts and returns its PMOS analysis. */
  const analyzeBarcode = async (barcode: string, lang: Language = 'es'): Promise<{ result: MealAnalysis | null; raw: string; product: ScannedProduct | null } | null> => {
    if (busy.current) return null;
    busy.current = true;
    setAnalysis({ ...EMPTY, loading: true });
    try {
      const cached = await db.barcodeProducts.get(barcode).catch(() => undefined);
      let product = cached && cached.expiresAt > Date.now() ? cached.product : null;
      if (!product) {
        const res = await fetch('/api/food/barcode?code=' + encodeURIComponent(barcode));
        if (res.status === 404) throw new Error(lang === 'es' ? 'Producto no encontrado.' : 'Product not found.');
        if (!res.ok) throw new Error(lang === 'es' ? 'No se pudo consultar Open Food Facts.' : 'Could not reach Open Food Facts.');
        const data: { product: ScannedProduct } = await res.json();
        product = data.product;
        void db.barcodeProducts.put({ code: barcode, product, expiresAt: Date.now() + 86_400_000 })
          .then(() => db.barcodeProducts.where('expiresAt').below(Date.now()).delete())
          .catch(() => undefined);
      }
      const result = productToMealAnalysis(product, lang, { pmos, hideNumbers });
      setAnalysis({ ...EMPTY, result, raw: '' });
      return { result, raw: '', product };
    } catch (err: any) {
      setAnalysis({ ...EMPTY, error: err.message || 'Failed to query barcode' });
      return null;
    } finally {
      busy.current = false;
    }
  };

  const analyzeText = async (description: string, language: Language) => {
    if (busy.current || !description.trim()) return null;
    busy.current = true;
    setAnalysis({ ...EMPTY, loading: true });
    const fallback = language === 'es' ? 'No se pudo analizar la comida.' : 'Could not analyze the meal.';
    try {
      const response = await aiFetch('/api/food/text-analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description, language, pmos, hideNumbers }),
      }, 'food');
      const data = await response.json();
      if (!response.ok || !data.result) throw new Error(data.error || fallback);
      const result: MealAnalysis = data.result;
      setAnalysis({ ...EMPTY, result });
      return { result, raw: '' };
    } catch (error) {
      setAnalysis({ ...EMPTY, error: error instanceof Error ? error.message : fallback });
      return null;
    } finally {
      busy.current = false;
    }
  };

  return { analysis, analyzePlate, analyzeBarcode, analyzeText };
}
