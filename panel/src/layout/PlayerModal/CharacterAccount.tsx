import { useState, type ReactNode } from "react";
import { BracesIcon, ChevronDownIcon, LayoutGridIcon, Trash2Icon, UserRoundCogIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { IconTile, type TileTone } from "@/components/IconTile";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    actionGate, deleteCharacterPayload, deleteCharacterSchema, editMetadataSchema, repairSlotSchema, submitParsed,
    submitRepairAccount, useCharacterAction,
} from "./CharacterActions";
import { ConfirmFooter, OfflineOnly, ReasonField, type DirectionProps } from "./CharacterDirections.shared";
import { describeJson, keyPattern, SlotGrid, slotCount, useDeleteImpact } from "./CharacterAccount.shared";


/*
 * Account: a record sheet. Each fact the repairs change is a row (raw metadata, slot,
 * account), and its repair opens in place under that row, one at a time. Delete Character sits
 * apart in its own danger panel that lists what goes with the character before the name check.
 */

type Tool = 'metadata' | 'slot' | 'account' | 'delete';

export default function CharacterAccount(props: DirectionProps) {
    const { character, siblings, can, has } = props;
    const [open, setOpen] = useState<Tool | null>(null);
    const gate = {
        metadata: actionGate('editMetadata', character, can, has),
        slot: actionGate('repairSlot', character, can, has),
        account: actionGate('repairAccount', character, can, has),
        delete: actionGate('deleteCharacter', character, can, has),
    };
    const toggle = (tool: Tool) => setOpen((current) => current === tool ? null : tool);
    const close = () => setOpen(null);

    return (
        <div className="grid gap-4 p-4">
            <section className="overflow-hidden rounded-lg border bg-background/40">
                {gate.metadata !== 'denied' && (
                    <Row icon={<BracesIcon />} tone="info" label="Raw Metadata" open={open === 'metadata'} onToggle={() => toggle('metadata')} action="Edit Raw Metadata">
                        <MetadataEditor {...props} onDone={close} />
                    </Row>
                )}
                {gate.slot !== 'denied' && (
                    <Row
                        icon={<LayoutGridIcon />}
                        tone="accent"
                        label="Character Slot"
                        value={character.slot === null ? 'No slot' : `Slot ${character.slot} of ${slotCount}`}
                        locked={gate.slot === 'unavailable'}
                        open={open === 'slot'}
                        onToggle={() => toggle('slot')}
                        action="Change Slot"
                    >
                        <SlotEditor {...props} onDone={close} />
                    </Row>
                )}
                {gate.account !== 'denied' && (
                    <Row
                        icon={<UserRoundCogIcon />}
                        tone="warning"
                        label="Account"
                        value={`One of ${siblings.length} characters on this player`}
                        locked={gate.account === 'unavailable'}
                        open={open === 'account'}
                        onToggle={() => toggle('account')}
                        action="Move to Another Account"
                    >
                        <AccountEditor {...props} onDone={close} />
                    </Row>
                )}
            </section>

            {gate.delete === 'allowed' && (
                <section className={cn('overflow-hidden rounded-lg border', open === 'delete' ? 'border-destructive/60' : 'border-destructive/30')}>
                    <Row icon={<Trash2Icon />} tone="danger" label="Delete Character" value={character.citizenId} open={open === 'delete'} onToggle={() => toggle('delete')} action="Delete Character" danger>
                        <DeleteFlow {...props} onDone={close} />
                    </Row>
                </section>
            )}
        </div>
    );
}

function Row({ icon, tone, label, value, action, open, locked, danger, onToggle, children }: {
    icon: ReactNode;
    tone: TileTone;
    label: string;
    value?: string;
    action: string;
    open: boolean;
    locked?: boolean;
    danger?: boolean;
    onToggle: () => void;
    children: ReactNode;
}) {
    return (
        <div className="border-t first:border-t-0">
            <div className={cn('flex items-center gap-3 px-4 py-3', open && 'bg-card')}>
                <IconTile tone={tone}>{icon}</IconTile>
                <div className="min-w-0 grow">
                    <div className="text-sm font-semibold">{label}</div>
                    {value && <div className="truncate text-sm text-muted-foreground">{value}</div>}
                </div>
                {locked && <OfflineOnly />}
                <button
                    type="button"
                    disabled={locked}
                    aria-expanded={open}
                    onClick={onToggle}
                    className={cn(
                        'inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50',
                        danger ? 'border-destructive/50 text-destructive-inline hover:bg-destructive/10' : 'border-input text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                >
                    {action}
                    <ChevronDownIcon className={cn('size-4 transition-transform', open && 'rotate-180')} />
                </button>
            </div>
            {open && <div className={cn('border-t bg-card px-4 py-4', danger && 'bg-destructive/5')}>{children}</div>}
        </div>
    );
}

type EditorProps = DirectionProps & { onDone: () => void };

function MetadataEditor({ character, onDone }: EditorProps) {
    const [key, setKey] = useState('');
    const [value, setValue] = useState('');
    const [reason, setReason] = useState('');
    const action = useCharacterAction(character.citizenId, onDone);
    const parsed = describeJson(value);
    const keyOk = keyPattern.test(key.trim()) && key.trim().length <= 64;
    return (
        <div className="grid gap-3">
            <div className="grid grid-cols-[16rem_1fr] gap-3">
                <div className="grid content-start gap-1.5">
                    <Label htmlFor="a-metadata-key">Key</Label>
                    <Input id="a-metadata-key" autoComplete="off" placeholder="hunger" className="font-mono" value={key} onChange={(event) => setKey(event.target.value)} />
                    {key && !keyOk && <span className="text-xs text-destructive-inline">Letters, numbers, dots, dashes and underscores</span>}
                </div>
                <div className="grid gap-1.5">
                    <div className="flex items-baseline justify-between">
                        <Label htmlFor="a-metadata-value">Value</Label>
                        <span className={cn('text-xs', parsed.ok ? 'text-success-inline' : value ? 'text-destructive-inline' : 'text-muted-foreground')}>
                            {parsed.ok ? `Valid JSON, ${parsed.label}` : parsed.label}
                            <span className="ml-2 tabular-nums text-muted-foreground">{value.length}/8000</span>
                        </span>
                    </div>
                    <Textarea id="a-metadata-value" rows={4} className="font-mono text-xs" value={value} onChange={(event) => setValue(event.target.value)} />
                </div>
            </div>
            <ReasonField value={reason} onChange={setReason} />
            <ConfirmFooter
                action={action}
                label="Set Key"
                tone="warning"
                disabled={!keyOk || !parsed.ok}
                onCancel={onDone}
                onConfirm={() => submitParsed(action, editMetadataSchema, { key, value, reason }, (result) => ({ kind: 'editMetadata', key: result.key, value: result.value }))}
            />
        </div>
    );
}

function SlotEditor({ character, siblings, onDone }: EditorProps) {
    const [slot, setSlot] = useState<number | null>(null);
    const [reason, setReason] = useState('');
    const action = useCharacterAction(character.citizenId, onDone);
    return (
        <div className="grid gap-3">
            <SlotGrid character={character} siblings={siblings} value={slot} onChange={setSlot} />
            {slot !== null && <p className="text-sm"><>Slot <span className="font-semibold">{character.slot}</span> to <span className="font-semibold text-warning-inline">Slot {slot}</span></></p>}
            <ReasonField value={reason} onChange={setReason} />
            <ConfirmFooter
                action={action}
                label="Move Character"
                disabled={slot === null}
                onCancel={onDone}
                onConfirm={() => submitParsed(action, repairSlotSchema(character), { slot: String(slot ?? ''), reason }, (parsed) => ({ kind: 'repairSlot', slot: parsed.slot }))}
            />
        </div>
    );
}

function AccountEditor({ character, onDone }: EditorProps) {
    const [userId, setUserId] = useState('');
    const [slot, setSlot] = useState('');
    const [reason, setReason] = useState('');
    const action = useCharacterAction(character.citizenId, onDone);
    return (
        <div className="grid gap-3">
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
                <div className="rounded-md border bg-background/40 px-3 py-2 text-sm">
                    <div className="text-xs text-muted-foreground">From</div>
                    <div className="font-medium">This player, slot {character.slot ?? '—'}</div>
                </div>
                <span className="pb-2.5 text-sm text-muted-foreground">to</span>
                <div className="grid grid-cols-[1fr_6rem] gap-2">
                    <div className="grid gap-1.5">
                        <Label htmlFor="a-account-id">Account ID</Label>
                        <Input id="a-account-id" inputMode="numeric" autoComplete="off" value={userId} onChange={(event) => setUserId(event.target.value)} />
                    </div>
                    <div className="grid gap-1.5">
                        <Label htmlFor="a-account-slot">Slot</Label>
                        <Input id="a-account-slot" inputMode="numeric" autoComplete="off" placeholder="1 to 20" value={slot} onChange={(event) => setSlot(event.target.value)} />
                    </div>
                </div>
            </div>
            <ReasonField value={reason} onChange={setReason} />
            <ConfirmFooter action={action} label="Move Character" tone="destructive" onCancel={onDone} onConfirm={() => submitRepairAccount(action, { userId, slot, reason })} />
        </div>
    );
}

function DeleteFlow({ character, can, onDone }: EditorProps) {
    const [confirmName, setConfirmName] = useState('');
    const [reason, setReason] = useState('');
    const action = useCharacterAction(character.citizenId, onDone);
    const { impact } = useDeleteImpact(character, can);
    const matches = confirmName.trim() === character.fullName.trim();
    return (
        <div className="grid gap-4">
            <div>
                <h4 className="mb-2 text-sm font-semibold">Goes with the Character</h4>
                <dl className="grid grid-cols-3 overflow-hidden rounded-md border bg-card [&>div]:border-b [&>div]:border-r [&>div:nth-child(3n)]:border-r-0 [&>div:nth-last-child(-n+3)]:border-b-0">
                    {impact.map((entry) => (
                        <div key={entry.key} className="flex items-start gap-2.5 px-3 py-2.5">
                            <IconTile tone={entry.tone} size="sm">{entry.icon}</IconTile>
                            <div className="min-w-0">
                                <dt className="text-xs text-muted-foreground">{entry.label}</dt>
                                <dd className="font-semibold tabular-nums">{entry.value}</dd>
                                {entry.detail && <dd className="truncate text-xs text-muted-foreground" title={entry.detail}>{entry.detail}</dd>}
                            </div>
                        </div>
                    ))}
                </dl>
            </div>
            <div className="grid grid-cols-2 gap-3">
                <div className="grid content-start gap-1.5">
                    <Label htmlFor="a-delete-name">Type <span className="font-semibold">{character.fullName}</span> to Confirm</Label>
                    <Input
                        id="a-delete-name"
                        autoComplete="off"
                        placeholder={character.fullName}
                        className={cn(matches && 'border-destructive text-destructive-inline')}
                        value={confirmName}
                        onChange={(event) => setConfirmName(event.target.value)}
                    />
                </div>
                <ReasonField value={reason} onChange={setReason} />
            </div>
            <ConfirmFooter
                action={action}
                label="Delete Character"
                tone="destructive"
                disabled={!matches}
                onCancel={onDone}
                onConfirm={() => submitParsed(action, deleteCharacterSchema(character), { confirmName, reason }, (parsed) => deleteCharacterPayload(character, parsed))}
            />
        </div>
    );
}
