import { cn } from "@/lib/utils";
import everfallLogoLight from "@/assets/everfall-logo-light.webp";
import everfallLogoDark from "@/assets/everfall-logo-dark.webp";

type LogoProps = {
    className?: string;
};

/**
 * The Everfall banner (EF mark and wordmark), light ink in the dark theme and dark ink in the light one.
 * Size it by height or width; the image keeps its 2048×312 ratio.
 */
export function EverfallLogo({ className }: LogoProps) {
    return <>
        <img src={everfallLogoDark} alt="Everfall" draggable={false} className={cn('dark:hidden', className)} />
        <img src={everfallLogoLight} alt="Everfall" draggable={false} className={cn('hidden dark:block', className)} />
    </>;
}

/**
 * The EF mark alone, drawn in the current text colour.
 */
export function EverfallMark({ className }: LogoProps) {
    return <svg
        className={className}
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 456.76 173.41"
        fill="currentColor"
        role="img"
        aria-label="Everfall"
    >
        <path d="M10 112.11l8.17-51.37h203L213 112.11H10Zm193 61 8.17-51.37h-203L0 173.11h203ZM448.6 51.37 456.76 0h-429l-8.17 51.37h429Zm-177.03 122.3 8.03-51.04-31.54-10.26H439l8.17-51.37h-215L214.6 173.37l56.97.04Z" />
    </svg>;
}
