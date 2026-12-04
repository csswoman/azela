import Image from 'next/image';

interface LogoProps {
    /** Rendered width and height in px. */
    size?: number;
    className?: string;
    /** Leave empty when the "Azela" wordmark sits next to the mark. */
    alt?: string;
    priority?: boolean;
}

/** Azela brand mark (four-petal bloom). Source: public/logo.webp, trimmed to public/logo-mark.webp. */
export function Logo({ size = 32, className = '', alt = '', priority = false }: LogoProps) {
    return (
        <Image
            src="/logo-mark.webp"
            alt={alt}
            width={size}
            height={size}
            priority={priority}
            className={`shrink-0 select-none ${className}`}
            draggable={false}
        />
    );
}
