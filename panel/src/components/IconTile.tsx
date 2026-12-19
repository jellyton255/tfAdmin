import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type TileTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'accent';

const toneClasses: Record<TileTone, string> = {
    success: 'border-success/30 bg-success/10 text-success-inline',
    warning: 'border-warning/30 bg-warning/10 text-warning-inline',
    danger: 'border-destructive/30 bg-destructive/10 text-destructive-inline',
    info: 'border-info/30 bg-info/10 text-info-inline',
    neutral: 'border-border bg-muted/50 text-muted-foreground',
    accent: 'border-accent/30 bg-accent/10 text-accent',
};

/** A small square icon in a tinted tile; the tone carries the meaning, or a style carries a job colour. */
export function IconTile({ tone = 'neutral', size = 'md', style, className, children }: {
    tone?: TileTone;
    size?: 'sm' | 'md' | 'lg';
    style?: CSSProperties;
    className?: string;
    children: ReactNode;
}) {
    return (
        <span
            style={style}
            className={cn(
                'inline-flex shrink-0 items-center justify-center rounded-md border',
                size === 'sm' && 'size-7 [&>svg]:size-3.5',
                size === 'md' && 'size-9 [&>svg]:size-4',
                size === 'lg' && 'size-11 [&>svg]:size-5',
                !style && toneClasses[tone],
                className,
            )}
        >
            {children}
        </span>
    );
}
