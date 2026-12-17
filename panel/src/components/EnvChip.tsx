import { cn } from "@/lib/utils";

const envLabels = { staging: 'Staging', dev2: 'Dev2' } as const;

/**
 * Names the non-production server this panel belongs to, in its environment colour.
 */
export function EnvChip({ className }: { className?: string }) {
    const env = window.txConsts.tfEnv;
    if (!env) return null;
    return <span className={cn('shrink-0 rounded-full bg-(--env) px-2 py-0.5 text-xs font-semibold text-white', className)}>
        {envLabels[env]}
    </span>;
}
