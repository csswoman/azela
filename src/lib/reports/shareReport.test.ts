import { describe, expect, it, vi } from 'vitest';
import { canShareReport, reportFingerprint, shareReport } from './shareReport';

const file = new File(['x'], 'informe.pdf', { type: 'application/pdf' });
const nav = (share: () => Promise<void>, canShare: (d?: ShareData) => boolean = () => true) => ({ share, canShare });

describe('sharing the report', () => {
  it('needs file sharing support', () => {
    expect(canShareReport({ share: async () => {} } as unknown as Navigator)).toBe(false);
    expect(canShareReport(nav(async () => {}, () => false))).toBe(false);
    expect(canShareReport(nav(async () => {}, (d) => d?.files?.[0].type === 'application/pdf'))).toBe(true);
  });

  it('treats closing the menu as cancelled', async () => {
    expect(await shareReport(file, nav(async () => { throw new DOMException('', 'AbortError'); }))).toBe('cancelled');
    expect(await shareReport(file, nav(async () => { throw new Error('no'); }))).toBe('error');
  });

  it('shares only the file', async () => {
    const share = vi.fn(async () => {});
    expect(await shareReport(file, nav(share))).toBe('shared');
    expect(share).toHaveBeenCalledWith({ files: [file] });
  });

  it('changes with every choice', () => {
    const base = { parts: ['labs'], range: '30', lines: ['a'], hideNumbers: false, today: '2026-12-26', lang: 'es' };
    const prints = [base, { ...base, parts: ['meds'] }, { ...base, range: 'last' }, { ...base, lines: ['b'] }, { ...base, hideNumbers: true }, { ...base, today: '2026-12-27' }, { ...base, lang: 'en' }].map(reportFingerprint);
    expect(new Set(prints).size).toBe(7);
    expect(reportFingerprint({ ...base })).toBe(prints[0]);
  });
});
