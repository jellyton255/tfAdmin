import type { ReactNode } from "react";
import useSWR from "swr";
import { BadgeDollarSignIcon, BriefcaseIcon, CarIcon, HomeIcon, LandmarkIcon, PackageIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthedFetcher } from "@/hooks/fetch";
import { useEverfallQuery } from "@/hooks/everfall";
import type { TileTone } from "@/components/IconTile";
import type { PlayerCharacter, PlayerCharacterDetailResp } from "@shared/playerApiTypes";
import type { EverfallCharacterSection } from "@shared/everfallApiTypes";
import { formatMoney, initials } from "./parts";
import { useGroupCatalog, useMemberships } from "./CharacterDirections.shared";


/*
 * Reads the account repairs share. The slot picker knows the player's
 * other characters; Delete Character lists what the panel can already see go with the character.
 */

export const slotCount = 20;

/** Who holds each slot among the player's characters. */
export function slotHolders(siblings: PlayerCharacter[]) {
    return new Map(siblings.flatMap((entry) => entry.slot === null ? [] : [[entry.slot, entry] as const]));
}

export function SlotGrid({ character, siblings, value, onChange, disabled, columns = 10 }: {
    character: PlayerCharacter;
    siblings: PlayerCharacter[];
    value: number | null;
    onChange: (slot: number) => void;
    disabled?: boolean;
    columns?: 10 | 20;
}) {
    const holders = slotHolders(siblings);
    return (
        <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {Array.from({ length: slotCount }, (_, index) => index + 1).map((slot) => {
                const holder = holders.get(slot);
                const current = holder?.citizenId === character.citizenId;
                const chosen = value === slot;
                return (
                    <button
                        key={slot}
                        type="button"
                        title={holder ? `${holder.fullName} is in slot ${slot}` : `Slot ${slot}`}
                        aria-label={holder ? `Slot ${slot} ${holder.fullName}` : `Slot ${slot}`}
                        aria-pressed={chosen}
                        disabled={disabled || !!holder}
                        onClick={() => onChange(slot)}
                        className={cn(
                            'flex aspect-square flex-col items-center justify-center rounded-md border text-xs tabular-nums transition-colors disabled:cursor-default',
                            current && 'border-accent/60 bg-accent/10 text-accent',
                            holder && !current && 'bg-muted/50 text-muted-foreground',
                            !holder && !chosen && 'border-dashed bg-background/40 text-muted-foreground enabled:hover:border-foreground/40 enabled:hover:text-foreground',
                            chosen && 'border-warning bg-warning/15 font-semibold text-warning-inline',
                        )}
                    >
                        <span className="text-[0.625rem] opacity-70">{slot}</span>
                        <span className="font-semibold">{holder ? initials(holder.fullName) : chosen ? 'New' : ''}</span>
                    </button>
                );
            })}
        </div>
    );
}

export type Impact = { key: string; label: string; value: string; detail?: string; icon: ReactNode; tone: TileTone };

/** What the panel can see go with a deleted character. Housing, motels and rentals block deletion in game; the panel cannot read them. */
export function useDeleteImpact(character: PlayerCharacter, can: (permission: string) => boolean) {
    const authedFetcher = useAuthedFetcher();
    const detail = useSWR(
        `/player/characterDetail?${new URLSearchParams({ citizenId: character.citizenId })}`,
        (url: string) => authedFetcher<PlayerCharacterDetailResp>(url),
        { revalidateOnFocus: false },
    );
    const catalog = useGroupCatalog(can);
    const { memberships } = useMemberships(character, catalog);
    const properties = useEverfallQuery<EverfallCharacterSection>(
        can('ViewCharacterConnectedData') ? 'character.section' : null,
        { citizenId: character.citizenId, section: 'properties', page: 1 },
    );
    const ok = detail.data && 'status' in detail.data && detail.data.status === 'ok' ? detail.data : null;
    const propertyCount = properties.data?.adapters.reduce((total, source) => total + source.count, 0) ?? null;
    const items = ok ? ok.inventory.reduce((total, item) => total + item.count, 0) : null;
    const impact: Impact[] = [
        { key: 'cash', label: 'Cash', value: formatMoney(character.cash), icon: <BadgeDollarSignIcon />, tone: 'success' },
        { key: 'bank', label: 'Bank', value: formatMoney(character.bank), icon: <LandmarkIcon />, tone: 'success' },
        {
            key: 'vehicles',
            label: 'Vehicles',
            value: ok ? String(ok.vehicles.length) : '—',
            detail: ok?.vehicles.map((vehicle) => vehicle.plate).join(', '),
            icon: <CarIcon />,
            tone: 'info',
        },
        { key: 'items', label: 'Saved Items', value: items === null ? '—' : `${ok?.inventory.length} slots`, detail: items === null ? undefined : `${items.toLocaleString('en-US')} items`, icon: <PackageIcon />, tone: 'accent' },
        {
            key: 'groups',
            label: 'Jobs and Gangs',
            value: String(memberships.length),
            detail: memberships.map((entry) => entry.label).join(', '),
            icon: <BriefcaseIcon />,
            tone: 'warning',
        },
        { key: 'properties', label: 'Properties', value: propertyCount === null ? '—' : String(propertyCount), icon: <HomeIcon />, tone: 'neutral' },
    ];
    return { impact, loading: !detail.data };
}

/** Common QBox metadata keys and the JSON shape each holds. */
export const metadataPresets: { key: string; example: string }[] = [
    { key: 'hunger', example: '100' },
    { key: 'thirst', example: '100' },
    { key: 'stress', example: '0' },
    { key: 'armor', example: '0' },
    { key: 'isdead', example: 'false' },
    { key: 'inlaststand', example: 'false' },
    { key: 'ishandcuffed', example: 'false' },
    { key: 'injail', example: '0' },
    { key: 'callsign', example: '"NO CALLSIGN"' },
    { key: 'bloodtype', example: '"O+"' },
    { key: 'licences', example: '{ "driver": true, "weapon": false }' },
    { key: 'jailitems', example: '[]' },
];

/** What a typed metadata value parses to, for the live check beside the editor. */
export function describeJson(text: string): { ok: boolean; label: string } {
    if (!text.trim()) return { ok: false, label: 'Empty' };
    try {
        const value: unknown = JSON.parse(text);
        if (value === null) return { ok: true, label: 'Null' };
        if (Array.isArray(value)) return { ok: true, label: `List of ${value.length}` };
        if (typeof value === 'object') return { ok: true, label: `Object with ${Object.keys(value).length} keys` };
        if (typeof value === 'string') return { ok: true, label: 'Text' };
        if (typeof value === 'boolean') return { ok: true, label: value ? 'True' : 'False' };
        return { ok: true, label: 'Number' };
    } catch (error) {
        return { ok: false, label: error instanceof Error ? error.message.replace(/^JSON\.parse: /, '') : 'Invalid JSON' };
    }
}

export const keyPattern = /^[A-Za-z0-9_.-]+$/;
