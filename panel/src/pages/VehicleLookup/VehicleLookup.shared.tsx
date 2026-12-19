import { useState, type FormEvent, type ReactNode } from "react";
import { CopyIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { txToast } from "@/components/TxToaster";
import { useEverfallQuery } from "@/hooks/everfall";

/** Everfall: an owned vehicle by plate (vehicles.byPlate), as ef_administration's vehicle lookup returns it. */
export type VehicleDetails = {
    plate: string;
    /** The spawn name. */
    vehicle: string;
    /** Brand and model name, when the game knows the spawn name. */
    label?: string;
    /** The JG Vehicle Studio photo, then the photos to try when it fails. */
    image?: string;
    imageFallbacks?: string[];
    citizenid: string;
    garage?: string;
    depotprice: number;
    /** Out, Impounded or Seized; absent while stored */
    deploymentStatus?: string;
    status: {
        fuel?: number;
        engine: number;
        body: number;
        upgrades: { engine: number; transmission: number; suspension: number; brakes: number; turbo: boolean; armor: boolean };
    };
};

// ef_administration's answer when no player_vehicles row has the plate: an expected result, not a failure.
const NOT_FOUND = 'No owned vehicle has that plate.';
export const UPGRADE_MAX = 4;
export const moneyFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export type LookupResult =
    | { kind: 'loading' }
    | { kind: 'found'; vehicle: VehicleDetails }
    | { kind: 'missing' }
    | { kind: 'failed'; message: string };

export function useVehicleLookup(plate: string): LookupResult {
    const query = useEverfallQuery<VehicleDetails>(plate ? 'vehicles.byPlate' : null, { plate });
    if (query.data) return { kind: 'found', vehicle: query.data };
    if (query.error instanceof Error) {
        return query.error.message === NOT_FOUND ? { kind: 'missing' } : { kind: 'failed', message: query.error.message };
    }
    return { kind: 'loading' };
}

export function normalizePlate(value: string) {
    return value.trim().toUpperCase();
}

/** Plate search used by every direction: a draft input that submits the normalized plate. */
export function usePlateSearch(onSearch: (plate: string) => void) {
    const [draft, setDraft] = useState('');
    return {
        draft,
        setDraft,
        handleSubmit(event: FormEvent) {
            event.preventDefault();
            const plate = normalizePlate(draft);
            if (!plate) return;
            onSearch(plate);
            setDraft('');
        },
    };
}

export type StatusInfo = { label: string; dot: string; pill: string; tile: string };

export function vehicleStatus(vehicle: VehicleDetails): StatusInfo {
    switch (vehicle.deploymentStatus) {
        case 'Out':
            return { label: 'Out', dot: 'bg-info', pill: 'border-info/40 bg-info/10 text-info-inline', tile: 'bg-info/15 text-info-inline' };
        case 'Impounded':
            return { label: 'Impounded', dot: 'bg-warning', pill: 'border-warning/40 bg-warning/10 text-warning-inline', tile: 'bg-warning/15 text-warning-inline' };
        case 'Seized':
            return { label: 'Seized', dot: 'bg-destructive', pill: 'border-destructive/40 bg-destructive/10 text-destructive-inline', tile: 'bg-destructive/15 text-destructive-inline' };
        default:
            return { label: 'Stored', dot: 'bg-success', pill: 'border-success/40 bg-success/10 text-success-inline', tile: 'bg-success/15 text-success-inline' };
    }
}

export function StatusPill({ vehicle, className }: { vehicle: VehicleDetails; className?: string }) {
    const status = vehicleStatus(vehicle);
    return (
        <span className={cn('inline-flex h-6 shrink-0 items-center gap-1.5 rounded border px-2 text-xs font-semibold', status.pill, className)}>
            <span className={cn('size-1.5 rounded-full', status.dot)} />
            {status.label}
        </span>
    );
}

/** Health bands shared by fuel, engine and body. */
function levelTone(percent: number) {
    if (percent >= 70) return { bar: 'bg-success', text: 'text-success-inline' };
    if (percent >= 35) return { bar: 'bg-warning', text: 'text-warning-inline' };
    return { bar: 'bg-destructive', text: 'text-destructive-inline' };
}

export function Meter({ label, percent, compact }: { label: string; percent: number | undefined; compact?: boolean }) {
    if (percent === undefined) {
        return (
            <div className={cn('flex items-center justify-between text-sm', compact && 'text-xs')}>
                <span className="text-muted-foreground">{label}</span>
                <span className="text-muted-foreground">Unknown</span>
            </div>
        );
    }
    const value = Math.round(percent);
    const tone = levelTone(value);
    return (
        <div className="grid gap-1.5">
            <div className={cn('flex items-center justify-between', compact ? 'text-xs' : 'text-sm')}>
                <span className="text-muted-foreground">{label}</span>
                <span className={cn('font-semibold tabular-nums', tone.text)}>{value}%</span>
            </div>
            <div className={cn('overflow-hidden rounded-full bg-background', compact ? 'h-1' : 'h-1.5')}>
                <div className={cn('h-full rounded-full', tone.bar)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
            </div>
        </div>
    );
}

/** A plain number for list cells, colored by the same health bands. */
export function LevelValue({ percent }: { percent: number | undefined }) {
    if (percent === undefined) return <span className="text-muted-foreground">Unknown</span>;
    const value = Math.round(percent);
    return <span className={cn('font-medium tabular-nums', levelTone(value).text)}>{value}%</span>;
}

export function Pips({ level }: { level: number }) {
    return (
        <span className="inline-flex gap-1" aria-label={`Level ${level} of ${UPGRADE_MAX}`}>
            {Array.from({ length: UPGRADE_MAX }, (_, index) => (
                <span key={index} className={cn('h-2 w-4 rounded-sm', index < level ? 'bg-accent' : 'bg-background border')} />
            ))}
        </span>
    );
}

export const UPGRADE_ROWS = [
    { key: 'engine', label: 'Engine' },
    { key: 'transmission', label: 'Transmission' },
    { key: 'suspension', label: 'Suspension' },
    { key: 'brakes', label: 'Brakes' },
] as const;

export function FlagChip({ on, children }: { on: boolean; children: ReactNode }) {
    return (
        <span className={cn(
            'inline-flex h-6 items-center rounded border px-2 text-xs font-semibold',
            on ? 'border-accent/40 bg-accent/10 text-accent' : 'border-border text-muted-foreground line-through decoration-muted-foreground/60',
        )}>
            {children}
        </span>
    );
}

export function CopyCitizenId({ citizenId }: { citizenId: string }) {
    function handleCopy() {
        navigator.clipboard.writeText(citizenId).then(
            () => txToast.success(`Copied ${citizenId}.`),
            () => txToast.error('The citizen ID could not be copied.'),
        );
    }
    return (
        <button
            type="button"
            onClick={handleCopy}
            aria-label={`Copy ${citizenId}`}
            className="inline-flex items-center gap-1.5 rounded px-1 font-mono font-medium hover:bg-secondary"
        >
            {citizenId}
            <CopyIcon className="size-3.5 text-muted-foreground" />
        </button>
    );
}
