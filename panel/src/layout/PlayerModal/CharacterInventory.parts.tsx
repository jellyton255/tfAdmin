import { useId, useState, type ReactNode } from "react";
import useSWR from "swr";
import {
    BackpackIcon, BadgeIcon, BanknoteIcon, BriefcaseIcon, CreditCardIcon, CrosshairIcon, GiftIcon, IdCardIcon, LandmarkIcon,
    MailboxIcon, MinusIcon, PackageIcon, PlusIcon, WifiOffIcon, ReceiptIcon, TicketIcon, WalletIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthedFetcher } from "@/hooks/fetch";
import { useEverfallPermissions, useEverfallQuery } from "@/hooks/everfall";
import { IconTile, type TileTone } from "@/components/IconTile";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { PlayerCharacter, PlayerCharacterDetailResp } from "@shared/playerApiTypes";
import type { EverfallCharacterInventory, EverfallCharacterWallet } from "@shared/everfallApiTypes";
import { actionAllowed, metadataObject, reasonSchema } from "./CharacterActions";
import type { Tone } from "./parts";


/*
 * Pieces the Inventory and Wallet sections share: the item list, the item tile, the
 * reason field, the metadata draft and the wallet card vocabulary. Payloads stay in CharacterActions.tsx.
 */

export const countFormatter = new Intl.NumberFormat('en-US');

//MARK: Items
export type InventoryItem = {
    slot: number;
    name: string;
    label: string;
    count: number;
    /** Null when only the saved inventory could be read, which carries no metadata. */
    metadata: Record<string, unknown> | null;
};

/**
 * The character's items: the full inventory with metadata when the staff member can read it,
 * otherwise the saved slots the current tab shows.
 */
export function useInventoryItems(citizenId: string) {
    const { can, has, data: permissions } = useEverfallPermissions();
    const live = !!permissions && can('ViewCharacterConnectedData') && has('character.inventory');
    const inventory = useEverfallQuery<EverfallCharacterInventory>(live ? 'character.inventory' : null, { citizenId });
    const authedFetcher = useAuthedFetcher();
    const saved = useSWR(
        permissions && !live ? `/player/characterDetail?${new URLSearchParams({ citizenId })}` : null,
        (url: string) => authedFetcher<PlayerCharacterDetailResp>(url),
        { revalidateOnFocus: false },
    );

    if (live) {
        const items: InventoryItem[] | undefined = inventory.data?.items.map((item) => ({
            ...item,
            metadata: metadataObject(item.metadata),
        }));
        return { items, error: inventory.error ? errorMessage(inventory.error) : null };
    }
    if (saved.error) return { items: undefined, error: errorMessage(saved.error) };
    if (!saved.data) return { items: undefined, error: null };
    if ('error' in saved.data) return { items: undefined, error: saved.data.error };
    if (saved.data.status === 'unavailable') return { items: undefined, error: saved.data.reason };
    const items: InventoryItem[] = saved.data.inventory.flatMap((item) => item.slot === null ? [] : [{
        slot: item.slot,
        name: item.name,
        label: item.label ?? item.name,
        count: item.count,
        metadata: null,
    }]);
    return { items, error: null };
}

function errorMessage(error: unknown) {
    return error instanceof Error ? error.message : String(error);
}

/** The inventory actions this staff member may run on the character now. */
export function useInventoryActions(character: PlayerCharacter) {
    const { can, has } = useEverfallPermissions();
    return {
        give: actionAllowed('giveItem', character, can, has),
        remove: actionAllowed('removeItem', character, can, has),
        editMetadata: actionAllowed('editItemMetadata', character, can, has),
        voidCard: actionAllowed('voidWalletCard', character, can, has),
        /** Void Wallet Card's gates without the online one, to explain why it is missing. */
        voidCardWhenOnline: actionAllowed('voidWalletCard', { ...character, online: true }, can, has),
    };
}

export type ItemKind = { id: 'weapon' | 'ammo' | 'currency' | 'container' | 'item'; label: string; icon: ReactNode; tone: TileTone };

const itemKinds: Record<ItemKind['id'], ItemKind> = {
    weapon: { id: 'weapon', label: 'Weapons', icon: <CrosshairIcon />, tone: 'danger' },
    ammo: { id: 'ammo', label: 'Ammunition', icon: <CrosshairIcon />, tone: 'warning' },
    currency: { id: 'currency', label: 'Currency', icon: <BanknoteIcon />, tone: 'success' },
    container: { id: 'container', label: 'Containers', icon: <WalletIcon />, tone: 'info' },
    item: { id: 'item', label: 'Items', icon: <PackageIcon />, tone: 'neutral' },
};
export const itemKindOrder: ItemKind['id'][] = ['weapon', 'ammo', 'currency', 'container', 'item'];

/** ox_inventory's own naming: WEAPON_ weapons, ammo- rounds, money items, and items that hold a container. */
export function itemKind(item: { name: string; metadata?: Record<string, unknown> | null }): ItemKind {
    const name = item.name.toLowerCase();
    if (name.startsWith('weapon_')) return itemKinds.weapon;
    if (name.startsWith('ammo-')) return itemKinds.ammo;
    if (name === 'money' || name === 'black_money') return itemKinds.currency;
    if (item.metadata && 'container' in item.metadata) return itemKinds.container;
    if (name.startsWith('wallet_')) return itemKinds.container;
    return itemKinds.item;
}

/**
 * Item art lives at ox_inventory's nui:// image path, which only the game client can load, so the
 * web panel shows the item's kind in a neutral tile.
 */
export function ItemTile({ name, metadata, size = 'md', className }: {
    name: string;
    metadata?: Record<string, unknown> | null;
    size?: 'sm' | 'md' | 'lg';
    className?: string;
}) {
    const kind = itemKind({ name, metadata });
    return <IconTile tone={kind.tone} size={size} className={className}>{kind.icon}</IconTile>;
}

//MARK: Reason
export function ReasonField({ value, onChange, rows = 2, label = 'Reason', className }: {
    value: string;
    onChange: (value: string) => void;
    rows?: number;
    label?: string;
    className?: string;
}) {
    const id = useId();
    return (
        <div className={cn('flex flex-col gap-1.5', className)}>
            <Label htmlFor={id}>{label}</Label>
            <Textarea id={id} rows={rows} maxLength={240} value={value} onChange={(event) => onChange(event.target.value)} />
        </div>
    );
}

/** The reason's first problem, or null once it is valid. */
export function reasonProblem(reason: string) {
    const parsed = reasonSchema.safeParse(reason);
    return parsed.success ? null : parsed.error.issues[0]?.message ?? 'Give a reason.';
}

//MARK: Metadata
/** A metadata value as one line: strings as they are, everything else as JSON. */
export function valueText(value: unknown) {
    return typeof value === 'string' ? value : JSON.stringify(value);
}

/** Reads an edited line back in the type the key held before; new keys read as JSON, else text. */
export function readValue(text: string, previous: unknown): unknown {
    if (typeof previous === 'string') return text;
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

export type MetadataChange = { key: string; kind: 'added' | 'removed' | 'changed'; before?: unknown; after?: unknown };

export function metadataChanges(before: Record<string, unknown>, after: Record<string, unknown>): MetadataChange[] {
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
    return keys.flatMap((key): MetadataChange[] => {
        if (!(key in after)) return [{ key, kind: 'removed', before: before[key] }];
        if (!(key in before)) return [{ key, kind: 'added', after: after[key] }];
        return JSON.stringify(before[key]) === JSON.stringify(after[key]) ? [] : [{ key, kind: 'changed', before: before[key], after: after[key] }];
    });
}

type MetadataRow = { key: string; text: string };

/** Key and value rows over one item's metadata, read back as the object the game saves. */
export function useMetadataDraft(item: InventoryItem | undefined) {
    const original = item?.metadata ?? {};
    const [draft, setDraft] = useState<{ slot: number | null; rows: MetadataRow[] }>({ slot: null, rows: [] });
    // A draft belongs to one slot; another item starts from its own metadata.
    const rows = item && draft.slot === item.slot
        ? draft.rows
        : Object.entries(original).map(([key, value]) => ({ key, text: valueText(value) }));
    const slot = item?.slot ?? null;

    function update(next: MetadataRow[]) {
        setDraft({ slot, rows: next });
    }
    const value = Object.fromEntries(rows.filter((row) => row.key.trim()).map((row) => [row.key.trim(), readValue(row.text, original[row.key.trim()])]));
    const duplicate = new Set(rows.map((row) => row.key.trim())).size !== rows.length;
    return {
        original,
        rows,
        value,
        duplicate,
        changes: metadataChanges(original, value),
        setKey: (index: number, key: string) => update(rows.map((row, at) => at === index ? { ...row, key } : row)),
        setText: (index: number, text: string) => update(rows.map((row, at) => at === index ? { ...row, text } : row)),
        add: () => update([...rows, { key: '', text: '' }]),
        remove: (index: number) => update(rows.filter((_, at) => at !== index)),
        reset: () => setDraft({ slot: null, rows: [] }),
    };
}

/** The editItemMetadata payload for a slot, as the Edit Item Metadata form sends it. */
export function metadataPayload(item: InventoryItem, metadata: Record<string, unknown>) {
    return { kind: 'editItemMetadata', name: item.name, slot: item.slot, metadata, previousMetadata: item.metadata ?? {} };
}

export function MetadataValue({ value, className }: { value: unknown; className?: string }) {
    if (typeof value === 'boolean') {
        return <span className={cn(value ? 'text-success-inline' : 'text-muted-foreground', className)}>{value ? 'Yes' : 'No'}</span>;
    }
    if (typeof value === 'number') return <span className={cn('tabular-nums', className)}>{countFormatter.format(value)}</span>;
    if (Array.isArray(value)) {
        return (
            <span className={cn('flex flex-wrap gap-1', className)}>
                {value.map((entry, index) => (
                    <span key={index} className="rounded border bg-muted/40 px-1.5 text-xs">{valueText(entry)}</span>
                ))}
            </span>
        );
    }
    return <span className={cn('break-words', className)}>{valueText(value)}</span>;
}

/** camelCase or snake_case keys as Title Case labels. */
export function keyLabel(key: string) {
    return key
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .replace(/[_-]+/g, ' ')
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

//MARK: Wallet
export type WalletCard = EverfallCharacterWallet['cards'][number];

/** The wallet's cards; the game refuses while the character is offline, and its message says so. */
export function useWalletCards(citizenId: string) {
    const wallet = useEverfallQuery<EverfallCharacterWallet>('character.wallet', { citizenId });
    const cards = wallet.data ? (Array.isArray(wallet.data.cards) ? wallet.data.cards : []) : undefined;
    return { cards, error: wallet.error ? errorMessage(wallet.error) : null };
}

const cardKindIcons: Record<string, ReactNode> = {
    identity: <IdCardIcon />,
    license: <BadgeIcon />,
    agency: <BadgeIcon />,
    business: <BriefcaseIcon />,
    coupon: <GiftIcon />,
    ticket: <TicketIcon />,
    slip: <ReceiptIcon />,
    bank: <LandmarkIcon />,
};
const cardKindLabels: Record<string, string> = {
    identity: 'Identity', license: 'License', agency: 'Agency', business: 'Business', coupon: 'Coupon',
    ticket: 'Ticket', slip: 'Voucher', bank: 'Bank Card', photo: 'Photo',
};
export function cardKindIcon(kind: string) {
    return cardKindIcons[kind] ?? <CreditCardIcon />;
}
export function cardKindLabel(kind: string) {
    return cardKindLabels[kind] ?? keyLabel(kind);
}

const cardStatuses: Record<string, { label: string; tone: Tone }> = {
    valid: { label: 'Valid', tone: 'success' },
    expiring: { label: 'Expiring', tone: 'warning' },
    expired: { label: 'Expired', tone: 'danger' },
    redeemed: { label: 'Redeemed', tone: 'neutral' },
};
export function cardStatus(status: string) {
    return cardStatuses[status] ?? { label: keyLabel(status), tone: 'neutral' };
}
export function cardKey(card: WalletCard) {
    return `${card.walletSlot}:${card.slot}`;
}

const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export function cardDate(seconds: number | undefined) {
    return seconds ? shortDate.format(seconds * 1000) : '—';
}

/** Whole days until the card expires, negative once it has; null for a card without expiry. */
export function daysLeft(card: WalletCard, now: number) {
    return card.expiresAt ? Math.round((card.expiresAt - now) / 86400) : null;
}

export function expiryText(card: WalletCard, now: number) {
    const days = daysLeft(card, now);
    if (days === null) return 'No Expiry';
    if (days < 0) return `Expired ${countFormatter.format(-days)}d Ago`;
    if (days === 0) return 'Expires Today';
    return `${countFormatter.format(days)}d Left`;
}

/** The void payload, as the Void Wallet Card form sends it. */
export function voidPayload(card: WalletCard, reason: string) {
    return { walletSlot: card.walletSlot, slot: card.slot, reason };
}

//MARK: Count
/** A whole count with step buttons; the text stays as typed so the form can report it. */
export function CountStepper({ value, onChange, min = 1, max, label, id }: {
    value: string;
    onChange: (value: string) => void;
    min?: number;
    max: number;
    label: string;
    id?: string;
}) {
    const number = Number.parseInt(value, 10);
    const current = Number.isFinite(number) ? number : min;
    const step = (delta: number) => onChange(String(Math.min(max, Math.max(min, current + delta))));
    return (
        <div className="flex h-9 items-stretch overflow-hidden rounded-md border bg-background">
            <button type="button" aria-label={`Decrease ${label}`} onClick={() => step(-1)} disabled={current <= min}
                className="w-9 border-r text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40">
                <MinusIcon className="mx-auto size-4" />
            </button>
            <input
                id={id}
                aria-label={label}
                inputMode="numeric"
                autoComplete="off"
                value={value}
                onChange={(event) => onChange(event.target.value.replace(/[^\d]/g, ''))}
                className="w-16 min-w-0 grow bg-transparent text-center font-semibold tabular-nums outline-hidden"
            />
            <button type="button" aria-label={`Increase ${label}`} onClick={() => step(1)} disabled={current >= max}
                className="w-9 border-l text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40">
                <PlusIcon className="mx-auto size-4" />
            </button>
        </div>
    );
}

/** A count field's whole number, or null while it is not one. */
export function countValue(value: string) {
    return /^\d+$/.test(value.trim()) ? Number.parseInt(value, 10) : null;
}

export const giveDestinations = [
    { value: 'inventory', label: 'Inventory', icon: <BackpackIcon /> },
    { value: 'postOffice', label: 'PO Box', icon: <MailboxIcon /> },
] as const;
export type GiveDestination = typeof giveDestinations[number]['value'];

/** Wallet slot to the wallet item's name, from the inventory. */
export function useWalletNames(citizenId: string) {
    const { items } = useInventoryItems(citizenId);
    return (walletSlot: number) => items?.find((item) => item.slot === walletSlot)?.label ?? `Wallet in Slot ${walletSlot}`;
}

/** The wallet could not be read; offline characters are the usual reason, and the game says so. */
export function WalletUnavailable({ character, message }: { character: PlayerCharacter; message: string }) {
    return (
        <div className="flex items-center gap-3 px-4 py-6">
            <IconTile tone={character.online ? 'danger' : 'neutral'} size="lg">{character.online ? <WalletIcon /> : <WifiOffIcon />}</IconTile>
            <div className="min-w-0">
                <div className="font-semibold">{character.online ? 'Wallet Unreadable' : `${character.firstName ?? character.fullName} Is Offline`}</div>
                <p className="text-sm text-muted-foreground">{message}</p>
            </div>
        </div>
    );
}
