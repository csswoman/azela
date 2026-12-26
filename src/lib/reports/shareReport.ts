type ShareNavigator = Pick<Navigator, 'share' | 'canShare'>;

const browser = (): ShareNavigator | undefined => (typeof navigator === 'undefined' ? undefined : navigator);

/** Whether this device can hand a PDF to another app. */
export function canShareReport(nav: ShareNavigator | undefined = browser()): boolean {
  if (typeof nav?.share !== 'function' || typeof nav.canShare !== 'function') return false;
  try {
    return nav.canShare({ files: [new File([''], 'report.pdf', { type: 'application/pdf' })] });
  } catch {
    return false;
  }
}

/** Opens the share menu. Must run directly in the tap: iOS refuses it after waiting for anything else. */
export async function shareReport(file: File, nav: ShareNavigator | undefined = browser()): Promise<'shared' | 'cancelled' | 'error'> {
  if (!nav) return 'error';
  try {
    await nav.share({ files: [file] });
    return 'shared';
  } catch (error) {
    return (error as { name?: string } | null)?.name === 'AbortError' ? 'cancelled' : 'error';
  }
}

/** Changes when anything she chose for the report changes, so an older PDF is never shared. */
export function reportFingerprint(input: { parts: string[]; range: string; lines: string[]; hideNumbers: boolean; today: string; lang: string }): string {
  return JSON.stringify([input.parts, input.range, input.lines, input.hideNumbers, input.today, input.lang]);
}
