import { Fragment, useState, type FormEvent, type ReactNode } from "react";
import {
    ArrowRightIcon,
    ArrowRightLeftIcon,
    BriefcaseIcon,
    CheckIcon,
    ChevronDownIcon,
    IdCardIcon,
    KeyRoundIcon,
    ListChecksIcon,
    PencilIcon,
    PlusIcon,
    SearchIcon,
    XIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import VehicleImage from "@/components/VehicleImage";
import { useEverfallPermissions } from "@/hooks/everfall";
import GenericSpinner from "@/components/GenericSpinner";
import { IconTile } from "@/components/IconTile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { PlayerCharacter } from "@shared/playerApiTypes";
import { actionAllowed, useCharacterAction } from "./CharacterActions";
import { EmptyRow } from "./parts";
import {
    ActionError, bulkActions, bulkAffected, bulkKept, CheckLine, editChanges, editStartValues, formatMileage, GaragePicks,
    knownGarages, LabeledInput, moneyFormatter, Plate, plateBlocked, PlateCheckLine, recipientBlocked, RecipientLine,
    sendBulk, sendEditVehicle, sendGiveVehicle, sendPlate, sendTransfer, StateBadge, StatePicker, SubmitButton,
    usePlateCheck, useRecipientCheck, useVehicleRecords, vehicleStateInfo,
    type BulkAction, type VehicleRecord,
} from "./VehiclesSection.parts";


/*
 * Vehicles: one dense table of every vehicle. A row's actions open in a strip under
 * that row; Give Vehicle adds a draft row on top; Move All marks the rows it would move before it runs.
 */

type Tool = 'plate' | 'edit' | 'transfer';
type Props = { character: PlayerCharacter; siblings: PlayerCharacter[] };

const th = 'whitespace-nowrap px-3 py-2 text-left text-xs font-medium text-muted-foreground';
const td = 'border-t px-3 py-2';

function rowKey(vehicle: VehicleRecord) {
    return vehicle.id === null ? vehicle.plate : String(vehicle.id);
}

export default function VehiclesSection({ character, siblings }: Props) {
    const records = useVehicleRecords(character.citizenId);
    const { can, has } = useEverfallPermissions();
    const allow = (kind: Parameters<typeof actionAllowed>[0]) => actionAllowed(kind, character, can, has);
    const [search, setSearch] = useState('');
    const [open, setOpen] = useState<{ key: string; tool: Tool } | null>(null);
    const [giving, setGiving] = useState(false);
    const [bulk, setBulk] = useState<BulkAction | null>(null);

    if (records.error) return <EmptyRow>Error: {records.error}</EmptyRow>;
    if (records.loading) return <div className="py-6"><GenericSpinner msg="Loading Vehicles..." /></div>;

    const { vehicles } = records;
    const needle = search.trim().toLowerCase();
    const shown = needle
        ? vehicles.filter((vehicle) => [vehicle.plate, vehicle.model, vehicle.label, vehicle.nickname, vehicle.garage]
            .some((value) => value?.toLowerCase().includes(needle)))
        : vehicles;
    const affected = new Set(bulk ? bulkAffected(bulk, vehicles).map(rowKey) : []);
    const garages = knownGarages(vehicles);
    const rowTools: Tool[] = records.actionable ? ([
        allow('setVehiclePlate') && 'plate',
        allow('editVehicle') && 'edit',
        allow('transferVehicle') && 'transfer',
    ] satisfies (Tool | false)[]).filter((entry): entry is Tool => !!entry) : [];

    function startBulk(entry: BulkAction) {
        setBulk(entry);
        setOpen(null);
        setGiving(false);
    }

    return (
        <div className="flex flex-col">
            <div className="flex items-center gap-2 border-b px-3 py-2">
                <div className="relative w-64">
                    <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        aria-label="Search Vehicles"
                        placeholder="Plate, model or garage"
                        className="h-8 pl-8 text-sm"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                    />
                </div>
                <span className="text-sm tabular-nums text-muted-foreground">{shown.length} of {vehicles.length}</span>
                <div className="ml-auto flex gap-2">
                    {allow('giveVehicle') && (
                        <Button size="xs" variant="outline-muted" className="gap-1.5" disabled={giving} onClick={() => { setGiving(true); setBulk(null); }}>
                            <PlusIcon className="size-3.5" /> Give Vehicle
                        </Button>
                    )}
                    {allow('bulkVehicles') && (
                        <DropdownMenu modal={false}>
                            <DropdownMenuTrigger asChild>
                                <Button size="xs" variant="outline-muted" className="gap-1.5">
                                    <ListChecksIcon className="size-3.5" /> Move All <ChevronDownIcon className="size-3.5" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-64">
                                {bulkActions.map((entry, index) => {
                                    const target = vehicleStateInfo[entry.to];
                                    const Icon = target.icon;
                                    return (
                                        <Fragment key={entry.value}>
                                            {index === 2 && <DropdownMenuSeparator />}
                                            <DropdownMenuItem onSelect={() => startBulk(entry)} className="gap-2">
                                                <Icon className={cn(
                                                    'size-4',
                                                    entry.to === 1 && 'text-success-inline',
                                                    entry.to === 0 && 'text-warning-inline',
                                                    entry.to === 2 && 'text-destructive-inline',
                                                )} />
                                                <span className="grow">{entry.label}</span>
                                                <span className="tabular-nums text-muted-foreground">{bulkAffected(entry, vehicles).length}</span>
                                            </DropdownMenuItem>
                                        </Fragment>
                                    );
                                })}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </div>

            {bulk && <BulkBar key={bulk.value} character={character} bulk={bulk} vehicles={vehicles} onClose={() => setBulk(null)} />}

            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr>
                            {bulk && <th className={`${th} w-8`} />}
                            <th className={th}>Plate</th>
                            <th className={th}>Model</th>
                            <th className={th}>Garage</th>
                            <th className={`${th} text-right`}>Mileage</th>
                            <th className={`${th} text-right`}>Depot Fee</th>
                            <th className={th}>State</th>
                            {rowTools.length > 0 && <th className={th} />}
                        </tr>
                    </thead>
                    <tbody>
                        {giving && <GiveRow character={character} columns={rowTools.length ? 7 : 6} onClose={() => setGiving(false)} />}
                        {shown.map((vehicle) => {
                            const key = rowKey(vehicle);
                            const expanded = open?.key === key ? open.tool : null;
                            const moving = affected.has(key);
                            return (
                                <Fragment key={key}>
                                    <tr className={cn(
                                        'transition-colors',
                                        expanded && 'bg-muted/40',
                                        bulk && (moving ? 'bg-info/5' : 'opacity-45'),
                                        !expanded && !bulk && 'hover:bg-muted/30',
                                    )}>
                                        {bulk && (
                                            <td className={`${td} pr-0`}>
                                                {moving && <CheckIcon aria-label="Moves" className="size-4 text-info-inline" />}
                                            </td>
                                        )}
                                        <td className={`${td} w-28`}><Plate plate={vehicle.plate} size="sm" /></td>
                                        <td className={td}>
                                            <div className="flex items-center gap-2.5">
                                                <VehicleImage image={vehicle.image} fallbacks={vehicle.imageFallbacks} label={vehicle.label ?? vehicle.model} className="h-9 w-16" />
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="truncate font-medium">{vehicle.label ?? vehicle.model}</span>
                                                        {vehicle.job && <BriefcaseIcon aria-label="Job fleet" className="size-3.5 shrink-0 text-info-inline" />}
                                                        {vehicle.rented && <KeyRoundIcon aria-label="Rental" className="size-3.5 shrink-0 text-info-inline" />}
                                                    </div>
                                                    <div className="truncate text-xs text-muted-foreground">
                                                        {[vehicle.nickname, vehicle.label ? vehicle.model : null].filter(Boolean).join(' · ')}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className={`${td} text-muted-foreground`}>{vehicle.garage ?? '—'}</td>
                                        <td className={`${td} whitespace-nowrap text-right tabular-nums text-muted-foreground`}>{formatMileage(vehicle.mileage)}</td>
                                        <td className={cn(td, 'text-right tabular-nums', vehicle.depotPrice > 0 ? 'text-warning-inline' : 'text-muted-foreground')}>
                                            {vehicle.depotPrice > 0 ? moneyFormatter.format(vehicle.depotPrice) : '—'}
                                        </td>
                                        <td className={td}><StateBadge state={vehicle.state} /></td>
                                        {rowTools.length > 0 && (
                                            <td className={`${td} w-px whitespace-nowrap text-right`}>
                                                <div className="flex justify-end gap-0.5">
                                                    {rowTools.map((tool) => {
                                                        const Icon = toolInfo[tool].icon;
                                                        const active = expanded === tool;
                                                        return (
                                                            <Button
                                                                key={tool}
                                                                size="xs"
                                                                variant={active ? 'secondary' : 'ghost-muted'}
                                                                className="size-7 p-0"
                                                                aria-label={`${toolInfo[tool].label} ${vehicle.plate}`}
                                                                aria-expanded={active}
                                                                title={toolInfo[tool].label}
                                                                disabled={!!bulk}
                                                                onClick={() => setOpen(active ? null : { key, tool })}
                                                            >
                                                                <Icon className="size-3.5" />
                                                            </Button>
                                                        );
                                                    })}
                                                </div>
                                            </td>
                                        )}
                                    </tr>
                                    {expanded && (
                                        <tr>
                                            <td colSpan={rowTools.length ? 7 : 6} className="border-t border-l-2 border-l-info bg-muted/20 p-0">
                                                {expanded === 'plate' && <PlateStrip character={character} vehicle={vehicle} onClose={() => setOpen(null)} />}
                                                {expanded === 'edit' && <EditStrip character={character} vehicle={vehicle} garages={garages} onClose={() => setOpen(null)} />}
                                                {expanded === 'transfer' && <TransferStrip character={character} siblings={siblings} vehicle={vehicle} onClose={() => setOpen(null)} />}
                                            </td>
                                        </tr>
                                    )}
                                </Fragment>
                            );
                        })}
                        {!shown.length && (
                            <tr><td colSpan={8} className={`${td} py-6 text-center text-muted-foreground`}>{vehicles.length ? 'No vehicles match.' : 'No vehicles.'}</td></tr>
                        )}
                    </tbody>
                </table>
            </div>
            {records.more > 0 && <p className="border-t px-3 py-2 text-xs text-muted-foreground">{records.more} more not listed</p>}
        </div>
    );
}

const toolInfo: Record<Tool, { label: string; icon: typeof IdCardIcon }> = {
    plate: { label: 'Change Plate', icon: IdCardIcon },
    edit: { label: 'Edit Vehicle', icon: PencilIcon },
    transfer: { label: 'Transfer Vehicle', icon: ArrowRightLeftIcon },
};

/** The bottom line of a strip: the reason, any error, and the buttons. */
function StripFooter({ reason, onReason, onClose, children }: {
    reason: string;
    onReason: (reason: string) => void;
    onClose: () => void;
    children: ReactNode;
}) {
    return (
        <div className="flex items-end gap-3">
            <LabeledInput label="Reason" maxLength={240} className="grow" value={reason} onChange={onReason} />
            <Button type="button" size="sm" variant="ghost-muted" onClick={onClose}>Cancel</Button>
            {children}
        </div>
    );
}

function PlateStrip({ character, vehicle, onClose }: { character: PlayerCharacter; vehicle: VehicleRecord; onClose: () => void }) {
    const action = useCharacterAction(character.citizenId, onClose);
    const [plate, setPlate] = useState('');
    const [reason, setReason] = useState('');
    const check = usePlateCheck(plate, vehicle.plate);
    const preview = plate.trim().toUpperCase();
    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        sendPlate(action, { vehicleId: String(vehicle.id), plate, reason });
    }
    return (
        <form onSubmit={handleSubmit} className="grid gap-3 px-4 py-3">
            <div className="flex items-end gap-4">
                <div className="flex items-center gap-2 pb-1">
                    <Plate plate={vehicle.plate} size="md" />
                    <ArrowRightIcon className="size-4 text-muted-foreground" />
                    <Plate plate={preview} size="md" tone={!preview ? 'empty' : check.status === 'taken' || check.status === 'invalid' ? 'taken' : 'new'} />
                </div>
                <LabeledInput label="New Plate" maxLength={8} className="w-40" inputClassName="h-9 font-mono uppercase tracking-widest" value={plate} onChange={setPlate} />
                <div className="pb-2"><PlateCheckLine check={check} /></div>
            </div>
            <StripFooter reason={reason} onReason={setReason} onClose={onClose}>
                <SubmitButton action={action} disabled={plateBlocked(check)}>Change Plate</SubmitButton>
            </StripFooter>
            <ActionError action={action} />
        </form>
    );
}

function EditStrip({ character, vehicle, garages, onClose }: { character: PlayerCharacter; vehicle: VehicleRecord; garages: string[]; onClose: () => void }) {
    const action = useCharacterAction(character.citizenId, onClose);
    const [values, setValues] = useState(() => editStartValues(vehicle));
    const set = (key: keyof typeof values) => (value: string) => setValues((current) => ({ ...current, [key]: value }));
    const changes = editChanges(vehicle, values);
    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        sendEditVehicle(action, { vehicleId: String(vehicle.id), ...values });
    }
    return (
        <form onSubmit={handleSubmit} className="grid gap-3 px-4 py-3">
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem] items-start gap-4">
                <div className="grid gap-1.5">
                    <span className="text-sm font-medium">State</span>
                    <StatePicker value={values.state} onChange={set('state')} current={vehicle.state} className="grid-cols-1" />
                </div>
                <div className="grid gap-2">
                    <LabeledInput label="Garage" inputClassName="h-9" value={values.garage} onChange={set('garage')} />
                    <GaragePicks garages={garages.slice(0, 4)} value={values.garage} onPick={set('garage')} />
                </div>
                <LabeledInput label="Depot Fee" inputMode="numeric" prefix="$" inputClassName="h-9" value={values.depotPrice} onChange={set('depotPrice')} />
            </div>
            {changes.length > 0 && (
                <div className="flex flex-wrap gap-2">
                    {changes.map((change) => (
                        <span key={change.label} className="inline-flex items-center gap-1.5 rounded border bg-background/60 px-2 py-0.5 text-xs">
                            <span className="text-muted-foreground">{change.label}</span>
                            <span className="text-muted-foreground line-through">{change.from}</span>
                            <ArrowRightIcon className="size-3 text-muted-foreground" />
                            <span className="font-medium">{change.to}</span>
                        </span>
                    ))}
                </div>
            )}
            <StripFooter reason={values.reason} onReason={set('reason')} onClose={onClose}>
                <SubmitButton action={action} disabled={!changes.length}>Save Vehicle</SubmitButton>
            </StripFooter>
            <ActionError action={action} />
        </form>
    );
}

function TransferStrip({ character, siblings, vehicle, onClose }: {
    character: PlayerCharacter;
    siblings: PlayerCharacter[];
    vehicle: VehicleRecord;
    onClose: () => void;
}) {
    const action = useCharacterAction(character.citizenId, onClose);
    const [destination, setDestination] = useState('');
    const [reason, setReason] = useState('');
    const [reviewing, setReviewing] = useState(false);
    const check = useRecipientCheck(destination, character.citizenId, siblings);
    const others = siblings.filter((entry) => entry.citizenId !== character.citizenId);
    const id = destination.trim().toUpperCase();
    const recipientName = check.status === 'found' && check.character ? check.character.fullName : id;

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (!reviewing) {
            setReviewing(true);
            return;
        }
        sendTransfer(action, character.citizenId, { vehicleId: String(vehicle.id), destinationCitizenId: destination, reason });
    }

    if (reviewing) {
        return (
            <form onSubmit={handleSubmit} className="flex items-center gap-3 border-l-2 border-l-warning px-4 py-3">
                <IconTile tone="warning" size="sm"><ArrowRightLeftIcon /></IconTile>
                <p className="min-w-0 grow text-sm">
                    Give <span className="font-mono font-semibold">{vehicle.plate}</span> ({vehicle.label ?? vehicle.model}) from{' '}
                    <span className="font-medium">{character.fullName}</span> to <span className="font-medium">{recipientName}</span>
                    {recipientName !== id && <span className="font-mono text-muted-foreground"> {id}</span>}
                    <span className="block truncate text-muted-foreground">{reason.trim()}</span>
                </p>
                <ActionError action={action} />
                <Button type="button" size="sm" variant="ghost-muted" onClick={() => setReviewing(false)}>Back</Button>
                <SubmitButton action={action} variant="warning">Confirm Transfer</SubmitButton>
            </form>
        );
    }

    return (
        <form onSubmit={handleSubmit} className="grid gap-3 px-4 py-3">
            <div className="flex items-end gap-4">
                <LabeledInput label="New Owner's Citizen ID" maxLength={50} className="w-56" inputClassName="h-9 font-mono uppercase" value={destination} onChange={setDestination} />
                {others.map((entry) => (
                    <Button
                        key={entry.citizenId}
                        type="button"
                        size="sm"
                        variant={id === entry.citizenId ? 'secondary' : 'outline-muted'}
                        className="gap-1.5"
                        onClick={() => setDestination(entry.citizenId)}
                    >
                        {entry.fullName} <span className="font-mono text-xs opacity-70">{entry.citizenId}</span>
                    </Button>
                ))}
            </div>
            <RecipientLine check={check} />
            <StripFooter reason={reason} onReason={setReason} onClose={onClose}>
                <SubmitButton action={action} disabled={recipientBlocked(check)}>Review Transfer</SubmitButton>
            </StripFooter>
        </form>
    );
}

function GiveRow({ character, columns, onClose }: { character: PlayerCharacter; columns: number; onClose: () => void }) {
    const action = useCharacterAction(character.citizenId, onClose);
    const [model, setModel] = useState('');
    const [reason, setReason] = useState('');
    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        sendGiveVehicle(action, { model, reason });
    }
    return (
        <tr>
            <td colSpan={columns} className="border-t border-l-2 border-l-success bg-success/5 p-0">
                <form onSubmit={handleSubmit} className="grid gap-2 px-3 py-3">
                    <div className="flex items-end gap-3">
                        <div className="flex w-28 flex-col items-start gap-1 pb-1.5">
                            <Plate plate="" size="sm" tone="empty" />
                        </div>
                        <LabeledInput label="Model" placeholder="sultan" maxLength={64} className="w-48" inputClassName="h-9 font-mono" value={model} onChange={setModel} />
                        <LabeledInput label="Reason" maxLength={240} className="grow" inputClassName="h-9" value={reason} onChange={setReason} />
                        <Button type="button" size="sm" variant="ghost-muted" onClick={onClose}><XIcon className="size-4" /><span className="sr-only">Cancel</span></Button>
                        <SubmitButton action={action} variant="default" disabled={!model.trim()}>Give Vehicle</SubmitButton>
                    </div>
                    <ActionError action={action} />
                </form>
            </td>
        </tr>
    );
}

function BulkBar({ character, bulk, vehicles, onClose }: { character: PlayerCharacter; bulk: BulkAction; vehicles: VehicleRecord[]; onClose: () => void }) {
    const action = useCharacterAction(character.citizenId, onClose);
    const [reason, setReason] = useState('');
    const [confirming, setConfirming] = useState(false);
    const affected = bulkAffected(bulk, vehicles);
    const kept = bulkKept(bulk, vehicles);
    const target = vehicleStateInfo[bulk.to];
    const Icon = target.icon;

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (bulk.punitive && !confirming) {
            setConfirming(true);
            return;
        }
        sendBulk(action, { bulkAction: bulk.value, reason });
    }

    return (
        <form
            onSubmit={handleSubmit}
            className={cn(
                'grid gap-2 border-b border-l-2 px-4 py-3',
                bulk.punitive ? 'border-l-destructive bg-destructive/5' : 'border-l-success bg-success/5',
            )}
        >
            <div className="flex items-center gap-3">
                <IconTile tone={bulk.to === 1 ? 'success' : bulk.to === 0 ? 'warning' : 'danger'} size="sm"><Icon /></IconTile>
                <div className="min-w-0 grow">
                    <div className="text-sm font-semibold">{bulk.label}</div>
                    {affected.length ? (
                        <div className="text-sm text-muted-foreground">
                            {affected.length} marked {affected.length === 1 ? 'vehicle goes' : 'vehicles go'} to {target.label}
                            {kept.length > 0 && `, ${kept.length} fleet or rental ${kept.length === 1 ? 'stays' : 'stay'}`}
                        </div>
                    ) : (
                        <CheckLine tone="danger">No vehicles to move.</CheckLine>
                    )}
                </div>
            </div>
            <div className="flex items-end gap-3">
                <LabeledInput label="Reason" maxLength={240} className="grow" inputClassName="h-9" value={reason} onChange={setReason} />
                <Button type="button" size="sm" variant="ghost-muted" onClick={confirming ? () => setConfirming(false) : onClose}>
                    {confirming ? 'Back' : 'Cancel'}
                </Button>
                <SubmitButton
                    action={action}
                    variant={confirming ? 'destructive' : 'default'}
                    disabled={!affected.length}
                >
                    {confirming ? `Confirm ${bulk.label}` : `${bulk.label.replace(' All', '')} ${affected.length} ${affected.length === 1 ? 'Vehicle' : 'Vehicles'}`}
                </SubmitButton>
            </div>
            <ActionError action={action} />
        </form>
    );
}
