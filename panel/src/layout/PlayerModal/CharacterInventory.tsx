import { useState } from "react";
import { z } from "zod";
import { BracesIcon, PackageMinusIcon, PackagePlusIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import GenericSpinner from "@/components/GenericSpinner";
import { IconTile } from "@/components/IconTile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { PlayerCharacter } from "@shared/playerApiTypes";
import { itemNameSchema, reasonSchema, useCharacterAction, wholeNumber } from "./CharacterActions";
import {
    countFormatter, countValue, CountStepper, giveDestinations, ItemTile, keyLabel, metadataPayload, MetadataValue,
    ReasonField, useInventoryActions, useInventoryItems, useMetadataDraft, type GiveDestination, type InventoryItem,
} from "./CharacterInventory.parts";
import { EmptyRow, Pill } from "./parts";


/*
 * Inventory: the inventory as ox_inventory's slot grid, with an inspector beside it.
 * The inspector shows the chosen slot and becomes the form for whatever is done to it.
 */

type Mode = 'view' | 'remove' | 'metadata' | 'give';

export default function CharacterInventory({ character }: { character: PlayerCharacter }) {
    const { items, error } = useInventoryItems(character.citizenId);
    const allowed = useInventoryActions(character);
    const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
    const [mode, setMode] = useState<Mode>('view');

    if (error) return <EmptyRow>{error}</EmptyRow>;
    if (!items) return <div className="py-6"><GenericSpinner msg="Loading Inventory..." /></div>;

    const selected = items.find((item) => item.slot === selectedSlot) ?? items[0];
    const lastSlot = Math.max(0, ...items.map((item) => item.slot));
    const slots = Array.from({ length: lastSlot }, (_, index) => index + 1);
    const totalCount = items.reduce((sum, item) => sum + item.count, 0);

    function choose(slot: number) {
        setSelectedSlot(slot);
        setMode('view');
    }

    return (
        <div className="grid min-h-[28rem] grid-cols-[minmax(0,1fr)_22rem]">
            <div className="flex min-w-0 flex-col">
                <div className="flex items-center gap-3 border-b px-4 py-2.5">
                    <span className="text-sm font-semibold">{items.length} Slots Used</span>
                    <span className="text-sm tabular-nums text-muted-foreground">{countFormatter.format(totalCount)} Items</span>
                    {allowed.give && (
                        <Button size="xs" variant={mode === 'give' ? 'secondary' : 'outline-muted'} className="ml-auto gap-1.5" onClick={() => setMode('give')}>
                            <PackagePlusIcon className="size-4" /> Give Item
                        </Button>
                    )}
                </div>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(6.25rem,1fr))] gap-2 bg-muted/20 p-3">
                    {slots.map((slot) => {
                        const item = items.find((entry) => entry.slot === slot);
                        if (!item) {
                            return (
                                <div key={slot} className="relative h-[5.75rem] rounded-md border border-dashed border-border/60">
                                    <span className="absolute left-1.5 top-1 text-[0.6875rem] tabular-nums text-muted-foreground/60">{slot}</span>
                                </div>
                            );
                        }
                        const active = mode !== 'give' && selected?.slot === slot;
                        return (
                            <button
                                key={slot}
                                type="button"
                                aria-pressed={active}
                                aria-label={`Slot ${slot}: ${item.label}`}
                                onClick={() => choose(slot)}
                                className={cn(
                                    'relative flex h-[5.75rem] flex-col items-center justify-center gap-1 rounded-md border bg-card px-1.5 pt-2 text-center outline-hidden transition-colors',
                                    'hover:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring',
                                    active && 'border-info bg-info/5 ring-1 ring-info',
                                )}
                            >
                                <span className="absolute left-1.5 top-1 text-[0.6875rem] tabular-nums text-muted-foreground">{slot}</span>
                                {item.count > 1 && (
                                    <span className="absolute right-1.5 top-1 text-[0.6875rem] font-semibold tabular-nums">×{countFormatter.format(item.count)}</span>
                                )}
                                <ItemTile name={item.name} metadata={item.metadata} />
                                <span className="w-full truncate text-xs font-medium">{item.label}</span>
                            </button>
                        );
                    })}
                </div>
            </div>
            <aside className="flex min-w-0 flex-col border-l">
                {mode === 'give' ? (
                    <GivePane character={character} onClose={() => setMode('view')} />
                ) : selected ? (
                    <Inspector
                        key={selected.slot}
                        character={character}
                        item={selected}
                        mode={mode}
                        onModeChange={setMode}
                        canRemove={allowed.remove}
                        canEditMetadata={allowed.editMetadata && selected.metadata !== null}
                    />
                ) : (
                    <EmptyRow>No saved items.</EmptyRow>
                )}
            </aside>
        </div>
    );
}

function Inspector({ character, item, mode, onModeChange, canRemove, canEditMetadata }: {
    character: PlayerCharacter;
    item: InventoryItem;
    mode: Mode;
    onModeChange: (mode: Mode) => void;
    canRemove: boolean;
    canEditMetadata: boolean;
}) {
    const entries = item.metadata ? Object.entries(item.metadata) : [];
    return (
        <div className="flex grow flex-col">
            <div className="flex items-center gap-3 border-b px-4 py-3">
                <ItemTile name={item.name} metadata={item.metadata} size="lg" />
                <div className="min-w-0 grow">
                    <div className="truncate font-semibold">{item.label}</div>
                    <div className="truncate font-mono text-xs text-muted-foreground">{item.name}</div>
                </div>
                <div className="text-right">
                    <div className="text-lg font-semibold tabular-nums">×{countFormatter.format(item.count)}</div>
                    <div className="text-xs text-muted-foreground">Slot {item.slot}</div>
                </div>
            </div>
            {mode === 'remove' ? (
                <RemovePane character={character} item={item} onClose={() => onModeChange('view')} />
            ) : mode === 'metadata' ? (
                <MetadataPane character={character} item={item} onClose={() => onModeChange('view')} />
            ) : (
                <>
                    <div className="grow px-4 py-3">
                        <h4 className="mb-2 text-xs font-semibold text-muted-foreground">Metadata</h4>
                        {item.metadata === null ? (
                            <p className="text-sm text-muted-foreground">Not readable with your rank.</p>
                        ) : !entries.length ? (
                            <p className="text-sm text-muted-foreground">None</p>
                        ) : (
                            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
                                {entries.map(([key, value]) => (
                                    <div key={key} className="contents">
                                        <dt className="text-muted-foreground">{keyLabel(key)}</dt>
                                        <dd className="min-w-0 text-right"><MetadataValue value={value} className="justify-end" /></dd>
                                    </div>
                                ))}
                            </dl>
                        )}
                    </div>
                    {(canRemove || canEditMetadata) && (
                        <div className="grid grid-cols-2 gap-2 border-t p-3">
                            {canEditMetadata && (
                                <Button size="sm" variant="outline-muted" className="gap-1.5" onClick={() => onModeChange('metadata')}>
                                    <BracesIcon className="size-4" /> Edit Metadata
                                </Button>
                            )}
                            {canRemove && (
                                <Button size="sm" variant="outline-destructive" className="col-start-2 gap-1.5" onClick={() => onModeChange('remove')}>
                                    <PackageMinusIcon className="size-4" /> Remove
                                </Button>
                            )}
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

function PaneFooter({ error, pending, submitLabel, destructive, onCancel }: {
    error: string | null;
    pending: boolean;
    submitLabel: string;
    destructive?: boolean;
    onCancel: () => void;
}) {
    return (
        <div className="mt-auto flex flex-col gap-2 border-t p-3">
            {error && <p className="text-sm text-destructive-inline">{error}</p>}
            <div className="flex gap-2">
                <Button type="button" size="sm" variant="ghost-muted" onClick={onCancel}>Cancel</Button>
                <Button type="submit" size="sm" variant={destructive ? 'destructive' : 'default'} className="grow" disabled={pending}>
                    {pending ? 'Working...' : submitLabel}
                </Button>
            </div>
        </div>
    );
}

function RemovePane({ character, item, onClose }: { character: PlayerCharacter; item: InventoryItem; onClose: () => void }) {
    const action = useCharacterAction(character.citizenId, onClose);
    const [count, setCount] = useState('1');
    const [reason, setReason] = useState('');
    const amount = countValue(count);
    const left = amount === null ? null : item.count - amount;
    const schema = z.object({
        count: wholeNumber('count', 1, Math.min(1000, item.count)),
        reason: reasonSchema,
    });

    function submit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const parsed = schema.safeParse({ count, reason });
        if (!parsed.success) return action.setError(parsed.error.issues[0]?.message ?? 'Check the form.');
        action.submit({ kind: 'removeItem', slot: item.slot, item: { name: item.name, count: parsed.data.count } }, parsed.data.reason);
    }

    return (
        <form onSubmit={submit} className="flex grow flex-col">
            <div className="flex flex-col gap-4 px-4 py-3">
                <h4 className="text-sm font-semibold">Remove Item</h4>
                <div className="flex items-end gap-2">
                    <div className="flex grow flex-col gap-1.5">
                        <Label>Count</Label>
                        <CountStepper label="Count" value={count} onChange={setCount} max={Math.min(1000, item.count)} />
                    </div>
                    <Button type="button" size="sm" variant="outline-muted" onClick={() => setCount(String(Math.min(1000, item.count)))}>All</Button>
                </div>
                <div className="rounded-md border bg-muted/30 px-3 py-2.5">
                    <div className="flex items-baseline justify-between text-sm">
                        <span className="text-muted-foreground">Slot {item.slot} Afterwards</span>
                        <span className={cn('font-semibold tabular-nums', left !== null && left < 0 && 'text-destructive-inline')}>
                            {left === null ? '—' : left <= 0 ? (left === 0 ? 'Empty' : 'More Than Held') : `×${countFormatter.format(left)}`}
                        </span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full bg-foreground/60" style={{ width: `${left === null ? 100 : Math.max(0, left / item.count) * 100}%` }} />
                    </div>
                </div>
                <ReasonField value={reason} onChange={setReason} />
            </div>
            <PaneFooter
                error={action.error}
                pending={action.pending}
                destructive
                submitLabel={amount ? `Remove ${countFormatter.format(amount)} ${item.label}` : 'Remove'}
                onCancel={onClose}
            />
        </form>
    );
}

/** One metadata value, edited with the control its current type calls for. */
function TypedValue({ id, original, text, onChange }: { id: string; original: unknown; text: string; onChange: (text: string) => void }) {
    if (typeof original === 'boolean') {
        return <Switch id={id} checked={text === 'true'} onCheckedChange={(checked) => onChange(String(checked))} />;
    }
    return (
        <Input
            id={id}
            autoComplete="off"
            inputMode={typeof original === 'number' ? 'decimal' : undefined}
            className={cn('h-8', (typeof original === 'object' || original === undefined) && 'font-mono text-xs', typeof original === 'number' && 'tabular-nums')}
            value={text}
            onChange={(event) => onChange(event.target.value)}
        />
    );
}

function MetadataPane({ character, item, onClose }: { character: PlayerCharacter; item: InventoryItem; onClose: () => void }) {
    const action = useCharacterAction(character.citizenId, onClose);
    const draft = useMetadataDraft(item);
    const [reason, setReason] = useState('');

    function submit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (draft.duplicate) return action.setError('Each key can appear once.');
        if (!draft.changes.length) return action.setError('Change a value first.');
        const parsed = reasonSchema.safeParse(reason);
        if (!parsed.success) return action.setError(parsed.error.issues[0]?.message ?? 'Give a reason.');
        action.submit(metadataPayload(item, draft.value), parsed.data);
    }

    return (
        <form onSubmit={submit} className="flex grow flex-col">
            <div className="flex flex-col gap-3 px-4 py-3">
                <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold">Edit Metadata</h4>
                    {draft.changes.length > 0 && <Pill tone="info">{draft.changes.length} {draft.changes.length === 1 ? 'Change' : 'Changes'}</Pill>}
                </div>
                <div className="flex flex-col gap-2">
                    {draft.rows.map((row, index) => {
                        const id = `meta-${item.slot}-${index}`;
                        const known = row.key in draft.original;
                        const changed = draft.changes.some((change) => change.key === row.key.trim());
                        return (
                            <div key={index} className="grid grid-cols-[7rem_minmax(0,1fr)_auto] items-center gap-2">
                                {known ? (
                                    <Label htmlFor={id} className={cn('truncate text-sm font-normal', changed ? 'text-info-inline' : 'text-muted-foreground')}>
                                        {keyLabel(row.key)}
                                    </Label>
                                ) : (
                                    <Input aria-label="Key" placeholder="key" className="h-8 font-mono text-xs" value={row.key} onChange={(event) => draft.setKey(index, event.target.value)} />
                                )}
                                <TypedValue id={id} original={draft.original[row.key]} text={row.text} onChange={(text) => draft.setText(index, text)} />
                                <button type="button" aria-label={`Remove ${row.key || 'key'}`} onClick={() => draft.remove(index)}
                                    className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive-inline">
                                    <XIcon className="size-4" />
                                </button>
                            </div>
                        );
                    })}
                    <Button type="button" size="xs" variant="ghost-muted" className="w-fit gap-1.5" onClick={draft.add}>
                        <PlusIcon className="size-3.5" /> Add Key
                    </Button>
                </div>
                {draft.changes.some((change) => change.kind === 'removed') && (
                    <p className="flex items-center gap-1.5 text-sm text-warning-inline">
                        <Trash2Icon className="size-3.5" />
                        Removes {draft.changes.filter((change) => change.kind === 'removed').map((change) => keyLabel(change.key)).join(', ')}
                    </p>
                )}
                <ReasonField value={reason} onChange={setReason} />
            </div>
            <PaneFooter error={action.error} pending={action.pending} submitLabel="Save Metadata" onCancel={onClose} />
        </form>
    );
}

function GivePane({ character, onClose }: { character: PlayerCharacter; onClose: () => void }) {
    const action = useCharacterAction(character.citizenId, onClose);
    const [name, setName] = useState('');
    const [count, setCount] = useState('1');
    const [destination, setDestination] = useState<GiveDestination>(character.online ? 'inventory' : 'postOffice');
    const [reason, setReason] = useState('');
    const schema = z.object({
        name: itemNameSchema,
        count: wholeNumber('count', 1, 1000),
        destination: z.enum(['inventory', 'postOffice']),
        reason: reasonSchema,
    });

    function submit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const parsed = schema.safeParse({ name, count, destination, reason });
        if (!parsed.success) return action.setError(parsed.error.issues[0]?.message ?? 'Check the form.');
        action.submit({ kind: 'giveItem', item: { name: parsed.data.name, count: parsed.data.count }, destination: parsed.data.destination }, parsed.data.reason);
    }

    return (
        <form onSubmit={submit} className="flex grow flex-col">
            <div className="flex items-center gap-3 border-b px-4 py-3">
                <IconTile tone="success" size="lg"><PackagePlusIcon /></IconTile>
                <div className="font-semibold">Give Item</div>
            </div>
            <div className="flex flex-col gap-4 px-4 py-3">
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="give-a-name">Item Name</Label>
                    <div className="flex items-center gap-2">
                        <ItemTile name={name.trim() || 'item'} size="sm" />
                        <Input id="give-a-name" autoComplete="off" placeholder="water" className="font-mono" value={name} onChange={(event) => setName(event.target.value)} />
                    </div>
                </div>
                <div className="flex flex-col gap-1.5">
                    <Label>Count</Label>
                    <CountStepper label="Count" value={count} onChange={setCount} max={1000} />
                </div>
                <div className="flex flex-col gap-1.5">
                    <Label>Send To</Label>
                    <div className="grid grid-cols-2 gap-2">
                        {giveDestinations.map((option) => {
                            const offline = option.value === 'inventory' && !character.online;
                            return (
                                <button
                                    key={option.value}
                                    type="button"
                                    disabled={offline}
                                    aria-pressed={destination === option.value}
                                    onClick={() => setDestination(option.value)}
                                    className={cn(
                                        'flex flex-col items-start gap-1.5 rounded-md border px-3 py-2.5 text-left text-sm outline-hidden transition-colors',
                                        'focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed',
                                        destination === option.value ? 'border-info bg-info/10' : 'hover:border-foreground/30',
                                        offline && 'border-dashed opacity-60 hover:border-border',
                                    )}
                                >
                                    <span className={cn('[&>svg]:size-4', destination === option.value ? 'text-info-inline' : 'text-muted-foreground')}>{option.icon}</span>
                                    <span className="font-medium">{option.label}</span>
                                    {offline && <span className="text-xs text-muted-foreground">Offline</span>}
                                </button>
                            );
                        })}
                    </div>
                </div>
                <ReasonField value={reason} onChange={setReason} />
            </div>
            <PaneFooter
                error={action.error}
                pending={action.pending}
                submitLabel={destination === 'postOffice' ? 'Send to PO Box' : 'Give Item'}
                onCancel={onClose}
            />
        </form>
    );
}
