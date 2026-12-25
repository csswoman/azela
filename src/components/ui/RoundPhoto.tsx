'use client';

import React, { useState } from 'react';
import { Icon } from './Icon';

/** Round picture that falls back to an icon when there is none or it fails to load. */
export const RoundPhoto: React.FC<{ src?: string | null; icon?: string; className?: string; iconSize?: number }> = ({ src, icon = 'restaurant', className = 'size-14', iconSize = 22 }) => {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) {
    return (
      <span aria-hidden className={`shrink-0 rounded-full grid place-items-center bg-verde-soft text-verde-ink ${className}`}>
        <Icon name={icon} size={iconSize} />
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" loading="lazy" onError={() => setFailed(src)} className={`shrink-0 rounded-full object-cover bg-white ${className}`} />;
};
