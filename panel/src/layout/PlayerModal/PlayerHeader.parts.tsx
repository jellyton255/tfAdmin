import type { ReactNode } from "react";
import type { IconType } from "react-icons";
import { PiCpu, PiDiscordLogo, PiEye, PiGavel, PiKey, PiX } from "react-icons/pi";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { tsToLocaleDateTimeString } from "@/lib/dateTime";
import type { PlayerModalRefType } from "@/hooks/playerModal";
import type { PlayerModalPlayerData } from "@shared/playerApiTypes";
import { compactDuration, dateFormatter, JobBadge, Pill, usePlayerCharacters, type Tone } from "./parts";
import type { ActionForm, useFormDraft } from "./PlayerHeader.actions";
import type { PlayerSection } from "./PlayerHeader";

/** Everfall: identity and form pieces shared by the header design directions. */

export const toneTile: Record<Tone, string> = {
    danger: 'bg-destructive/15 text-destructive-inline',
    success: 'bg-success/15 text-success-inline',
    info: 'bg-info/15 text-info-inline',
    warning: 'bg-warning/15 text-warning-inline',
    neutral: 'bg-secondary text-muted-foreground',
};
export const toneIcon: Record<Tone, string> = {
    danger: 'text-destructive-inline',
    success: 'text-success-inline',
    info: 'text-info-inline',
    warning: 'text-warning-inline',
    neutral: 'text-muted-foreground',
};

export function ToneTile({ icon: Icon, tone, className }: { icon: IconType; tone: Tone; className?: string }) {
    return (
        <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-md', toneTile[tone], className)}>
            <Icon className="size-4" />
        </span>
    );
}

function bannedText(player: PlayerModalPlayerData, serverTime: number) {
    let banExpiration: number | undefined;
    for (const action of player.actionHistory) {
        if (action.type !== 'ban' || action.revokedAt || action.historical) continue;
        if (!action.exp) return 'Permanently Banned';
        if (action.exp >= serverTime) banExpiration = Math.max(banExpiration ?? 0, action.exp);
    }
    return banExpiration === undefined ? undefined : `Banned Until ${dateFormatter.format(banExpiration * 1000)}`;
}

function IdChip({ icon: Icon, title, children }: { icon: IconType; title: string; children: ReactNode }) {
    return (
        <span className="inline-flex min-w-0 items-center gap-1" title={title}>
            <Icon className="size-3.5 shrink-0" />
            <span className="truncate tabular-nums">{children}</span>
        </span>
    );
}

/**
 * The player's name, state and identifiers. The name keeps its width; pills wrap under it.
 */
export function PlayerIdentity({ playerRef, player, serverTime, onOpenSection, onRemoveTag, compact }: {
    playerRef: PlayerModalRefType;
    player: PlayerModalPlayerData;
    serverTime: number;
    onOpenSection: (section: PlayerSection) => void;
    onRemoveTag: (tag: string) => void;
    compact?: boolean;
}) {
    const characters = usePlayerCharacters(playerRef);
    const onlineCharacter = characters.data && 'characters' in characters.data
        ? characters.data.characters.find((character) => character.online)
        : undefined;
    const tags = player.tags ?? [];
    const banned = bannedText(player, serverTime);
    const allIds = [...new Set([...player.idsOnline, ...player.idsOffline])];
    const hwidCount = new Set([...player.hwidsOnline, ...player.hwidsOffline]).size;
    const discordId = allIds.find((id) => id.startsWith('discord:'));
    const online = player.netid !== undefined;

    return (
        <div className="flex min-w-0 items-center gap-3">
            <div
                title={online ? `Server ID ${player.netid}` : 'Offline'}
                className={cn(
                    'flex shrink-0 flex-col items-center justify-center rounded-lg border',
                    compact ? 'size-11' : 'size-13',
                    online ? 'border-success/40 bg-success/10' : 'bg-background text-muted-foreground',
                )}
            >
                {online ? (<>
                    <span className="text-[0.6875rem] leading-none text-success-inline">ID</span>
                    <span className="text-lg font-bold leading-6 tabular-nums">{player.netid}</span>
                </>) : <span className="text-xs">Offline</span>}
            </div>
            <div className="min-w-48 grow">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h2 className="truncate text-xl font-bold tracking-tight">{player.displayName}</h2>
                    {player.isConnected ? (
                        <Pill tone="success">
                            <span className="size-1.5 rounded-full bg-current" />
                            Online
                            {player.sessionTime ? <span className="font-medium opacity-75">{compactDuration(player.sessionTime)}</span> : null}
                        </Pill>
                    ) : (
                        <Pill>Offline</Pill>
                    )}
                    {onlineCharacter && <JobBadge character={onlineCharacter} />}
                    {player.watch && (
                        <Pill tone="warning" title={`${player.watch.reason} (${player.watch.author}, ${tsToLocaleDateTimeString(player.watch.ts, 'medium', 'short')})`}>
                            <PiEye className="size-3.5" /> Watching
                        </Pill>
                    )}
                    {banned && <Pill tone="danger"><PiGavel className="size-3.5" /> {banned}</Pill>}
                    {tags.map((tag) => (
                        <Pill key={tag} tone="info" className="pr-0.5">
                            {tag}
                            <button type="button" className="rounded-sm opacity-60 hover:opacity-100" aria-label={`Remove ${tag}`} onClick={() => onRemoveTag(tag)}>
                                <PiX className="size-3" />
                            </button>
                        </Pill>
                    ))}
                </div>
                <button
                    type="button"
                    onClick={() => onOpenSection('ids')}
                    className="mt-1 flex max-w-full flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground hover:text-foreground"
                >
                    {discordId && <IdChip icon={PiDiscordLogo} title={discordId}>{discordId.slice(8)}</IdChip>}
                    {player.license && <IdChip icon={PiKey} title={player.license}>{player.license.slice(0, 8)}</IdChip>}
                    {hwidCount > 0 && <IdChip icon={PiCpu} title="Hardware IDs">{hwidCount} HWIDs</IdChip>}
                </button>
            </div>
        </div>
    );
}

/** The fields of one action form, laid out in a row (single-line fields) or a column. */
export function ActionFormFields({ form, draft, layout, autoFocus, compact }: {
    form: ActionForm;
    draft: ReturnType<typeof useFormDraft>;
    layout: 'row' | 'column';
    autoFocus?: boolean;
    /** Shorter text areas, for inline forms */
    compact?: boolean;
}) {
    return (
        <div className={cn('grid gap-3', layout === 'row' && 'flex flex-wrap items-end')}>
            {form.fields.map((field, index) => (
                <label key={field.name} className={cn('grid gap-1.5', layout === 'row' && !field.multiline && 'min-w-24 flex-1')}>
                    <span className="text-xs font-medium text-muted-foreground">
                        {field.label}{field.optional && <span className="font-normal"> (Optional)</span>}
                    </span>
                    {field.multiline ? (
                        <Textarea
                            autoFocus={autoFocus && index === 0}
                            rows={compact ? 3 : field.name === 'message' ? 5 : 2}
                            placeholder={field.placeholder}
                            value={draft.values[field.name]}
                            onChange={(event) => draft.setValue(field.name, event.target.value)}
                        />
                    ) : (
                        <Input
                            autoFocus={autoFocus && index === 0}
                            className="h-9"
                            inputMode={field.inputMode}
                            placeholder={field.placeholder}
                            value={draft.values[field.name]}
                            onChange={(event) => draft.setValue(field.name, event.target.value)}
                        />
                    )}
                </label>
            ))}
            {form.flag && (
                <label className="flex h-9 items-center gap-2 text-sm">
                    <Switch checked={draft.flag} onCheckedChange={draft.setFlag} />
                    {form.flag.label}
                </label>
            )}
            {form.suggestions && form.suggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                    {form.suggestions.map((suggestion) => (
                        <button
                            key={suggestion}
                            type="button"
                            onClick={() => draft.setValue(form.fields[0].name, suggestion)}
                            className="h-6 rounded border px-2 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground"
                        >
                            {suggestion}
                        </button>
                    ))}
                </div>
            )}
            {draft.error && <p className="text-sm text-destructive-inline">{draft.error}</p>}
        </div>
    );
}
