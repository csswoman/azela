import React from 'react';
import type { MenstrualProductType } from '@/lib/cycle/menstrualProducts';
import type { PrepProduct } from '@/lib/cycle/menstrualPrep';

const PATHS: Record<PrepProduct, string> = {
  pads: 'M20 5c-5 0-7 3-7 8 0 2-6 2-6 7s6 5 6 7c0 5 2 8 7 8s7-3 7-8c0-2 6-2 6-7s-6-5-6-7c0-5-2-8-7-8zM20 12v16',
  tampons: 'M15 9a5 5 0 0 1 10 0v13a5 5 0 0 1-10 0zM15 14h10M20 27c0 5-4 3-4 8',
  cup: 'M10 8h20c0 9-3 15-10 15S10 17 10 8zM20 23v10M17 33h6',
  disc: 'M6 17c0-4 6-7 14-7s14 3 14 7-6 7-14 7S6 21 6 17zM6 17c0 9 6 14 14 14s14-5 14-14',
  period_underwear: 'M6 11h28l-2 9c-5 0-8 4-9 10h-6c-1-6-4-10-9-10zM14 11c0 4 2 6 6 6s6-2 6-6',
  liners: 'M20 6c-5 0-7 4-7 8 0 3 2 4 2 6s-2 3-2 6c0 4 2 8 7 8s7-4 7-8c0-3-2-4-2-6s2-3 2-6c0-4-2-8-7-8z',
};
const SAME: Record<MenstrualProductType, PrepProduct> = { pad: 'pads', tampon: 'tampons', cup: 'cup', disc: 'disc', period_underwear: 'period_underwear' };

/** Line drawing of a menstrual product. */
export const ProductIcon: React.FC<{ product: PrepProduct | MenstrualProductType; className?: string }> = ({ product, className = 'size-10' }) => (
  <svg viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d={PATHS[SAME[product as MenstrualProductType] ?? product as PrepProduct]} />
  </svg>
);
