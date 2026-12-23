import { describe, expect, it } from 'vitest';
import { trapTarget } from './useDialogBehavior';

describe('trapTarget', () => {
    it('wraps from the last item to the first', () => {
        expect(trapTarget(3, 2, false)).toBe(0);
    });

    it('wraps backwards from the first item, or from the panel itself, to the last', () => {
        expect(trapTarget(3, 0, true)).toBe(2);
        expect(trapTarget(3, -1, true)).toBe(2);
    });

    it('lets the browser move focus between items', () => {
        expect(trapTarget(3, 1, false)).toBeNull();
        expect(trapTarget(3, 1, true)).toBeNull();
        expect(trapTarget(3, -1, false)).toBeNull();
    });

    it('keeps focus on a single item in both directions', () => {
        expect(trapTarget(1, 0, false)).toBe(0);
        expect(trapTarget(1, 0, true)).toBe(0);
    });

    it('has nowhere to go without items', () => {
        expect(trapTarget(0, -1, false)).toBeNull();
    });
});
