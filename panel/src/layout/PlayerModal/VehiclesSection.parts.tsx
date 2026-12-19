import { useId, type ComponentType, type ReactNode } from "react";
import useSWR from "swr";
import { z } from "zod";
import {
    CircleAlertIcon,
    CircleCheckIcon,
    LoaderCircleIcon,
    LockIcon,
    TruckIcon,
    WarehouseIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthedFetcher } from "@/hooks/fetch";
import { useEverfallPermissions, useEverfallQuery } from "@/hooks/everfall";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { PlayerCharacter, PlayerCharacterDetailResp } from "@shared/playerApiTypes";
import type { EverfallCharacterSection } from "@shared/everfallApiTypes";
import {
    moneyMax,
    plateSchema,
    reasonSchema,
    submitParsed,
    wholeNumber,
    type ActionApi,
    type MenuKind,
} from "./CharacterActions";
import { Pill, type Tone } from "./parts";


/*
 * The Vehicles section's shared pieces: the vehicle records, the ef_garages states, the plate, and the
 * payloads of the five vehicle actions. The payloads are the same as CharacterActions.tsx sends.
 */

export const vehicleKinds = ['giveVehicle', 'editVehicle', 'setVehiclePlate', 'transferVehicle', 'bulkVehicles'] as const satisfies readonly MenuKind[];

// ef_garages VehicleState (types.lua): 0 is a depot impound, and also a vehicle out in the world.
export type VehicleState = 0 | 1 | 2;
export const vehicleStateInfo: Record<VehicleState, { label: string; tone: Tone; icon: ComponentType<{ className?: string }> }> = {
    1: { label: 'Garaged', tone: 'success', icon: WarehouseIcon },
    0: { label: 'Out or Impounded', tone: 'warning', icon: TruckIcon },
    2: { label: 'Seized', tone: 'danger', icon: LockIcon },
};
export const stateOrder: VehicleState[] = [1, 0, 2];

function vehicleState(value: unknown): VehicleState | null {
    return value === 0 || value === 1 || value === 2 ? value : null;
}

export type VehicleRecord = {
    /** The player_vehicles id; null when only the saved list could be read, so no action can target it. */
    id: number | null;
    plate: string;
    /** The spawn name. */
    model: string;
    /** Brand and model name ("Karin Sultan"), when the game knows the spawn name. */
    label: string | null;
    image: string | null;
    imageFallbacks: string[];
    nickname: string | null;
    garage: string | null;
    state: VehicleState | null;
    depotPrice: number;
    mileage: number | null;
    /** A job fleet vehicle; the bulk moves leave it alone. */
    job: string | null;
    /** On an active rental; the bulk moves leave it alone. */
    rented: boolean;
    vinScratched: boolean;
};

function text(value: unknown) {
    return typeof value === 'string' && value !== '' ? value : null;
}

/**
 * The character's vehicles. With connected data the section rows carry the ids the actions need;
 * without it the saved list still reads, as it does today.
 */
export function useVehicleRecords(citizenId: string) {
    const { can } = useEverfallPermissions();
    const connected = can('ViewCharacterConnectedData');
    const section = useEverfallQuery<EverfallCharacterSection>(connected ? 'character.section' : null, { citizenId, section: 'vehicles', page: 1 });
    const authedFetcher = useAuthedFetcher();
    const detail = useSWR(
        connected ? null : `/player/characterDetail?${new URLSearchParams({ citizenId })}`,
        (url: string) => authedFetcher<PlayerCharacterDetailResp>(url),
        { revalidateOnFocus: false },
    );

    if (connected) {
        const adapters = section.data?.adapters ?? [];
        const owned = adapters.find((adapter) => adapter.id === 'vehicles');
        const rentals = adapters.find((adapter) => adapter.id === 'vehicle-rentals');
        const rentedPlates = new Set((rentals && Array.isArray(rentals.rows) ? rentals.rows : []).flatMap((row) => text(row.plate) ?? []));
        const rows = owned && Array.isArray(owned.rows) ? owned.rows : [];
        const vehicles: VehicleRecord[] = rows.flatMap((row) => {
            const plate = text(row.plate);
            if (!plate || typeof row.id !== 'number') return [];
            return [{
                id: row.id,
                plate,
                model: text(row.vehicle) ?? 'Unknown Model',
                label: text(row.label),
                image: text(row.image),
                imageFallbacks: Array.isArray(row.imageFallbacks) ? row.imageFallbacks.flatMap((url) => text(url) ?? []) : [],
                nickname: text(row.nickname),
                garage: text(row.garage),
                state: vehicleState(row.state),
                depotPrice: typeof row.depotPrice === 'number' ? row.depotPrice : 0,
                mileage: typeof row.mileage === 'number' ? row.mileage : null,
                job: text(row.job),
                rented: rentedPlates.has(plate),
                vinScratched: row.vinScratched === 1 || row.vinScratched === true,
            }];
        });
        return {
            vehicles,
            /** Vehicles past the first page, which the section does not list. */
            more: owned ? Math.max(0, owned.count - rows.length) : 0,
            loading: !section.data && !section.error,
            error: section.error ? errorText(section.error) : owned && !owned.available ? (owned.error ?? 'Unavailable on this server.') : null,
            actionable: true,
        };
    }

    const data = detail.data;
    const error = detail.error ? errorText(detail.error)
        : data && 'error' in data ? data.error
        : data?.status === 'unavailable' ? data.reason
        : null;
    const vehicles: VehicleRecord[] = data && 'status' in data && data.status === 'ok'
        ? data.vehicles.map((vehicle) => ({
            id: null,
            plate: vehicle.plate,
            model: vehicle.model ?? 'Unknown Model',
            label: null,
            image: null,
            imageFallbacks: [],
            nickname: null,
            garage: vehicle.garage,
            state: vehicleState(vehicle.state),
            depotPrice: 0,
            mileage: vehicle.mileage,
            job: null,
            rented: false,
            vinScratched: false,
        }))
        : [];
    return { vehicles, more: 0, loading: !data && !detail.error, error, actionable: false };
}

export function errorText(error: unknown) {
    return error instanceof Error ? error.message : String(error);
}

const numberFormatter = new Intl.NumberFormat('en-US');
export const moneyFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export function formatMileage(mileage: number | null) {
    return mileage === null ? '—' : `${numberFormatter.format(Math.round(mileage))} mi`;
}

/** Counts of vehicles in each state. */
export function stateCounts(vehicles: VehicleRecord[]) {
    const counts: Record<VehicleState, number> = { 0: 0, 1: 0, 2: 0 };
    for (const vehicle of vehicles) if (vehicle.state !== null) counts[vehicle.state] += 1;
    return counts;
}

/** The garages the character's vehicles use, most used first, as quick picks for Edit Vehicle. */
export function knownGarages(vehicles: VehicleRecord[]) {
    const counts = new Map<string, number>();
    for (const vehicle of vehicles) if (vehicle.garage) counts.set(vehicle.garage, (counts.get(vehicle.garage) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([garage]) => garage);
}


// =============================================
// Move All: the four bulk moves (bulkVehicleActions in ef_administration sv_characters.lua)
// =============================================

export type BulkActionValue = 'unDepotAll' | 'unSeizeAll' | 'depotAll' | 'seizeAll';
export type BulkAction = {
    value: BulkActionValue;
    label: string;
    to: VehicleState;
    /** Which states the server moves. */
    from: (state: VehicleState | null) => boolean;
    /** Punitive moves get a second confirmation. */
    punitive: boolean;
};
export const bulkActions: BulkAction[] = [
    { value: 'unDepotAll', label: 'Un-Depot All', to: 1, from: (state) => state === 0, punitive: false },
    { value: 'unSeizeAll', label: 'Un-Seize All', to: 1, from: (state) => state === 2, punitive: false },
    { value: 'depotAll', label: 'Depot All', to: 0, from: (state) => state !== 0, punitive: true },
    { value: 'seizeAll', label: 'Seize All', to: 2, from: (state) => state !== 2, punitive: true },
];

/** The vehicles a bulk move would take: personal vehicles in a matching state, never fleet or rentals. */
export function bulkAffected(action: BulkAction, vehicles: VehicleRecord[]) {
    return vehicles.filter((vehicle) => !vehicle.job && !vehicle.rented && action.from(vehicle.state));
}

/** Vehicles in a matching state that the move leaves where they are. */
export function bulkKept(action: BulkAction, vehicles: VehicleRecord[]) {
    return vehicles.filter((vehicle) => (vehicle.job || vehicle.rented) && action.from(vehicle.state));
}


// =============================================
// The payloads (the same as CharacterActions.tsx)
// =============================================

const vehicleIdSchema = wholeNumber('vehicle', 1, 2_147_483_647);
export const garageSchema = z.string().trim().min(1, 'Enter a garage.').max(50).regex(/^[A-Za-z0-9_-]+$/, 'Use the exact garage name.');
export const modelSchema = z.string().trim().min(1, 'Enter a vehicle model.').max(64).regex(/^[A-Za-z0-9_]+$/, 'Use the exact vehicle model name.');

export function sendGiveVehicle(action: ActionApi, values: { model: string; reason: string }) {
    const schema = z.object({ model: modelSchema, reason: reasonSchema });
    submitParsed(action, schema, values, (parsed) => ({ kind: 'giveVehicle', model: parsed.model }));
}

export function sendEditVehicle(action: ActionApi, values: { vehicleId: string; state: string; garage: string; depotPrice: string; reason: string }) {
    const schema = z.object({
        vehicleId: vehicleIdSchema,
        state: z.enum(['0', '1', '2']),
        garage: garageSchema,
        depotPrice: wholeNumber('depot fee', 0, moneyMax),
        reason: reasonSchema,
    });
    submitParsed(action, schema, values, (parsed) => ({
        kind: 'editVehicle',
        vehicleId: parsed.vehicleId,
        state: Number(parsed.state),
        garage: parsed.garage,
        depotPrice: parsed.depotPrice,
    }));
}

export function sendPlate(action: ActionApi, values: { vehicleId: string; plate: string; reason: string }) {
    const schema = z.object({ vehicleId: vehicleIdSchema, plate: plateSchema, reason: reasonSchema });
    submitParsed(action, schema, values, (parsed) => ({ kind: 'setVehiclePlate', vehicleId: parsed.vehicleId, plate: parsed.plate }));
}

function destinationSchema(citizenId: string) {
    return z.string().trim().min(1, 'Enter a citizen ID.').max(50)
        .refine((value) => value.toUpperCase() !== citizenId.toUpperCase(), 'The vehicle already belongs to this character.');
}

export function sendTransfer(action: ActionApi, citizenId: string, values: { vehicleId: string; destinationCitizenId: string; reason: string }) {
    const schema = z.object({ vehicleId: vehicleIdSchema, destinationCitizenId: destinationSchema(citizenId), reason: reasonSchema });
    submitParsed(action, schema, values, (parsed) => ({
        kind: 'transferVehicle', vehicleId: parsed.vehicleId, destinationCitizenId: parsed.destinationCitizenId.toUpperCase(),
    }));
}

export function sendBulk(action: ActionApi, values: { bulkAction: BulkActionValue; reason: string }) {
    const schema = z.object({ bulkAction: z.enum(['unDepotAll', 'unSeizeAll', 'depotAll', 'seizeAll']), reason: reasonSchema });
    submitParsed(action, schema, values, (parsed) => ({ kind: 'bulkVehicles', bulkAction: parsed.bulkAction }));
}


// =============================================
// Reads that the actions show before they run
// =============================================

export type PlateCheck =
    | { status: 'empty' | 'same' | 'checking' | 'free' }
    | { status: 'invalid' | 'unchecked'; message: string }
    | { status: 'taken'; owner: string; model: string };

type PlateOwner = { plate: string; vehicle: string; citizenid: string };

/** Whether a new plate is free, from the vehicle lookup (vehicles.byPlate) when the server has it. */
export function usePlateCheck(input: string, currentPlate: string): PlateCheck {
    const { has } = useEverfallPermissions();
    const parsed = plateSchema.safeParse(input);
    const plate = parsed.success && parsed.data !== currentPlate ? parsed.data : null;
    const lookup = useEverfallQuery<PlateOwner>(plate && has('vehicles.byPlate') ? 'vehicles.byPlate' : null, { plate });
    if (!input.trim()) return { status: 'empty' };
    if (!parsed.success) return { status: 'invalid', message: parsed.error.issues[0]?.message ?? 'Check the plate.' };
    if (parsed.data === currentPlate) return { status: 'same' };
    if (!has('vehicles.byPlate')) return { status: 'unchecked', message: 'This server cannot check plates.' };
    if (lookup.data) return { status: 'taken', owner: lookup.data.citizenid, model: lookup.data.vehicle };
    if (lookup.error) {
        const message = errorText(lookup.error);
        return message === 'No owned vehicle has that plate.' ? { status: 'free' } : { status: 'unchecked', message };
    }
    return { status: 'checking' };
}

export type RecipientCheck =
    | { status: 'empty' | 'same' | 'checking' }
    | { status: 'found'; vehicles: number; character: PlayerCharacter | undefined }
    | { status: 'missing' | 'unchecked'; message: string };

/** Whether the new owner exists, from their Vehicles section, and whether they are one of this player's characters. */
export function useRecipientCheck(input: string, citizenId: string, siblings: PlayerCharacter[]): RecipientCheck {
    const { can } = useEverfallPermissions();
    const id = input.trim().toUpperCase();
    const same = id === citizenId.toUpperCase();
    const valid = /^[A-Z0-9]{1,50}$/.test(id);
    const query = useEverfallQuery<EverfallCharacterSection>(
        valid && !same && can('ViewCharacterConnectedData') ? 'character.section' : null,
        { citizenId: id, section: 'vehicles', page: 1 },
    );
    if (!id) return { status: 'empty' };
    if (same) return { status: 'same' };
    if (!valid) return { status: 'missing', message: 'Citizen IDs are letters and digits.' };
    if (!can('ViewCharacterConnectedData')) return { status: 'unchecked', message: 'Your rank cannot look up the new owner.' };
    if (query.error) return { status: 'missing', message: errorText(query.error) };
    if (!query.data) return { status: 'checking' };
    const owned = query.data.adapters.find((adapter) => adapter.id === 'vehicles');
    return { status: 'found', vehicles: owned?.count ?? 0, character: siblings.find((entry) => entry.citizenId === id) };
}


// =============================================
// Shared pieces
// =============================================

const plateSizes = {
    sm: 'h-6 min-w-[5.5rem] px-1.5 text-xs border',
    md: 'h-8 min-w-28 px-2 text-sm border-2',
    lg: 'h-14 min-w-44 px-4 text-2xl border-2',
};
const plateTones = {
    current: 'border-foreground/60 bg-foreground/5 text-foreground',
    new: 'border-success/70 bg-success/10 text-success-inline',
    taken: 'border-destructive/70 bg-destructive/10 text-destructive-inline',
    empty: 'border-dashed border-muted-foreground/40 text-muted-foreground/60',
};

/** A plate, set as a plate: the record's key and what Change Plate edits. */
export function Plate({ plate, size = 'md', tone = 'current', className }: {
    plate: string;
    size?: keyof typeof plateSizes;
    tone?: keyof typeof plateTones;
    className?: string;
}) {
    return (
        <span className={cn(
            'inline-flex shrink-0 items-center justify-center rounded-md font-mono font-bold uppercase tracking-[0.18em]',
            plateSizes[size],
            plateTones[tone],
            className,
        )}>
            {plate || '—'}
        </span>
    );
}

export function StateBadge({ state }: { state: VehicleState | null }) {
    if (state === null) return <Pill>Unknown</Pill>;
    const info = vehicleStateInfo[state];
    const Icon = info.icon;
    return <Pill tone={info.tone}><Icon className="size-3" />{info.label}</Pill>;
}

export function ReasonField({ value, onChange, rows = 2, className }: {
    value: string;
    onChange: (value: string) => void;
    rows?: number;
    className?: string;
}) {
    const id = useId();
    return (
        <div className={cn('flex flex-col gap-1.5', className)}>
            <Label htmlFor={id}>Reason</Label>
            <Textarea id={id} rows={rows} maxLength={240} value={value} onChange={(event) => onChange(event.target.value)} />
        </div>
    );
}

export function LabeledInput({ label, value, onChange, className, inputClassName, prefix, ...props }: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    className?: string;
    inputClassName?: string;
    prefix?: ReactNode;
} & Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange' | 'id' | 'prefix'>) {
    const id = useId();
    return (
        <div className={cn('flex flex-col gap-1.5', className)}>
            <Label htmlFor={id}>{label}</Label>
            <div className="relative">
                {prefix && <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">{prefix}</span>}
                <Input
                    id={id}
                    autoComplete="off"
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    className={cn(prefix && 'pl-7', inputClassName)}
                    {...props}
                />
            </div>
        </div>
    );
}

/** One line of what a read found: a tone icon and its text. */
export function CheckLine({ tone, children, className }: { tone: 'success' | 'danger' | 'muted' | 'pending'; children: ReactNode; className?: string }) {
    const Icon = tone === 'success' ? CircleCheckIcon : tone === 'pending' ? LoaderCircleIcon : CircleAlertIcon;
    return (
        <p className={cn(
            'flex items-center gap-1.5 text-sm',
            tone === 'success' && 'text-success-inline',
            tone === 'danger' && 'text-destructive-inline',
            (tone === 'muted' || tone === 'pending') && 'text-muted-foreground',
            className,
        )}>
            <Icon className={cn('size-4 shrink-0', tone === 'pending' && 'animate-spin')} />
            <span className="min-w-0">{children}</span>
        </p>
    );
}

export function PlateCheckLine({ check }: { check: PlateCheck }) {
    switch (check.status) {
        case 'empty': return null;
        case 'same': return <CheckLine tone="muted">This is the current plate.</CheckLine>;
        case 'checking': return <CheckLine tone="pending">Checking the plate...</CheckLine>;
        case 'free': return <CheckLine tone="success">Available</CheckLine>;
        case 'invalid': return <CheckLine tone="danger">{check.message}</CheckLine>;
        case 'unchecked': return <CheckLine tone="muted">{check.message}</CheckLine>;
        case 'taken': return <CheckLine tone="danger">Taken by a {check.model} owned by {check.owner}</CheckLine>;
    }
}

export function plateBlocked(check: PlateCheck) {
    return check.status === 'taken' || check.status === 'invalid' || check.status === 'same' || check.status === 'empty';
}

export function RecipientLine({ check }: { check: RecipientCheck }) {
    switch (check.status) {
        case 'empty': return null;
        case 'same': return <CheckLine tone="danger">The vehicle already belongs to this character.</CheckLine>;
        case 'checking': return <CheckLine tone="pending">Looking up the character...</CheckLine>;
        case 'missing': return <CheckLine tone="danger">{check.message}</CheckLine>;
        case 'unchecked': return <CheckLine tone="muted">{check.message}</CheckLine>;
        case 'found': return (
            <CheckLine tone="success">
                {check.character ? `${check.character.fullName}, this player's character` : 'Character found'}, owns {check.vehicles} {check.vehicles === 1 ? 'vehicle' : 'vehicles'}
            </CheckLine>
        );
    }
}

export function recipientBlocked(check: RecipientCheck) {
    return check.status === 'empty' || check.status === 'same' || check.status === 'missing' || check.status === 'checking';
}

export function ActionError({ action }: { action: ActionApi }) {
    return action.error ? <CheckLine tone="danger">{action.error}</CheckLine> : null;
}

/** The submit button of a vehicle action, showing its pending state. */
export function SubmitButton({ action, children, variant = 'default', disabled, className, onClick }: {
    action: ActionApi;
    children: ReactNode;
    variant?: 'default' | 'destructive' | 'warning';
    disabled?: boolean;
    className?: string;
    onClick?: () => void;
}) {
    return (
        <Button
            type={onClick ? 'button' : 'submit'}
            size="sm"
            variant={variant}
            disabled={action.pending || disabled}
            className={className}
            onClick={onClick}
        >
            {action.pending ? 'Working...' : children}
        </Button>
    );
}

/** The new state as three choices, each in its state's colour. */
export function StatePicker({ value, onChange, current, className }: {
    value: string;
    onChange: (value: string) => void;
    current?: VehicleState | null;
    className?: string;
}) {
    return (
        <div role="radiogroup" aria-label="State" className={cn('grid grid-cols-3 gap-2', className)}>
            {stateOrder.map((state) => {
                const info = vehicleStateInfo[state];
                const Icon = info.icon;
                const selected = value === String(state);
                return (
                    <button
                        key={state}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => onChange(String(state))}
                        className={cn(
                            'flex min-w-0 items-center gap-2 rounded-md border px-2.5 py-2 text-left text-sm transition-colors',
                            selected
                                ? state === 1 ? 'border-success/60 bg-success/10 text-success-inline'
                                    : state === 0 ? 'border-warning/60 bg-warning/10 text-warning-inline'
                                    : 'border-destructive/60 bg-destructive/10 text-destructive-inline'
                                : 'border-border bg-background/40 text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                        )}
                    >
                        <Icon className="size-4 shrink-0" />
                        <span className="min-w-0 truncate font-medium">{info.label}</span>
                        {current === state && <span className="ml-auto shrink-0 text-xs opacity-70">Now</span>}
                    </button>
                );
            })}
        </div>
    );
}

/** Quick picks of the garages this character uses. */
export function GaragePicks({ garages, value, onPick }: { garages: string[]; value: string; onPick: (garage: string) => void }) {
    if (!garages.length) return null;
    return (
        <div className="flex flex-wrap gap-1.5">
            {garages.slice(0, 6).map((garage) => (
                <button
                    key={garage}
                    type="button"
                    onClick={() => onPick(garage)}
                    className={cn(
                        'h-6 rounded border px-2 text-xs transition-colors',
                        value === garage ? 'border-info/60 bg-info/10 text-info-inline' : 'border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                    )}
                >
                    {garage}
                </button>
            ))}
        </div>
    );
}

/** The changes an Edit Vehicle would make, field by field. */
export function editChanges(vehicle: VehicleRecord, values: { state: string; garage: string; depotPrice: string }) {
    const changes: { label: string; from: string; to: string }[] = [];
    const nextState = vehicleState(Number(values.state));
    if (nextState !== null && nextState !== vehicle.state) {
        changes.push({ label: 'State', from: vehicle.state === null ? 'Unknown' : vehicleStateInfo[vehicle.state].label, to: vehicleStateInfo[nextState].label });
    }
    if (values.garage.trim() !== (vehicle.garage ?? '')) changes.push({ label: 'Garage', from: vehicle.garage ?? '—', to: values.garage.trim() || '—' });
    const fee = Number(values.depotPrice);
    if (values.depotPrice.trim() !== '' && Number.isFinite(fee) && fee !== vehicle.depotPrice) {
        changes.push({ label: 'Depot Fee', from: moneyFormatter.format(vehicle.depotPrice), to: moneyFormatter.format(fee) });
    }
    return changes;
}

export function editStartValues(vehicle: VehicleRecord) {
    return {
        state: String(vehicle.state ?? 1),
        garage: vehicle.garage ?? '',
        depotPrice: String(vehicle.depotPrice),
        reason: '',
    };
}
