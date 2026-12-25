import type { AnchorHTMLAttributes } from 'react';
const SITE = 'https://csswoman-azela.vercel.app';
export default function Link({ href, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return href.startsWith('#') ? <a href={href} {...rest} /> : <a href={SITE + href} target="_blank" rel="noopener" {...rest} />;
}
