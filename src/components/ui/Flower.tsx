import React from 'react';

interface FlowerProps {
    /** Petal fill, any CSS color (e.g. 'var(--blossom-soft)'). */
    petal: string;
    /** Center fill. */
    center: string;
    /** Outline color; defaults to a darker mix of the petal color. */
    outline?: string;
    petals?: number;
    /** Rotation in degrees, so repeated flowers don't look stamped. */
    rotate?: number;
    className?: string;
    style?: React.CSSProperties;
}

/**
 * Decorative flowers disabled per CycleSync flat design rules.
 */
export const Flower: React.FC<FlowerProps> = () => null;
