import type { CSSProperties } from 'react';
export default function Image({ src, alt, fill, sizes: _s, priority: _p, width, height, className, style, ...rest }: { src: string; alt: string; fill?: boolean; sizes?: string; priority?: boolean; width?: number; height?: number; className?: string; style?: CSSProperties }) {
  return <img src={src.replace(/^\//, '')} alt={alt} width={width} height={height} className={className} loading={_p ? 'eager' : 'lazy'} style={fill ? { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', ...style } : style} {...rest} />;
}
