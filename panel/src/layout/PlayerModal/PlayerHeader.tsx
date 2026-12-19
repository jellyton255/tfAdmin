import { useState } from "react";
import { PiCaretDown, PiPlugs } from "react-icons/pi";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { PlayerModalRefType } from "@/hooks/playerModal";
import type { PlayerModalPlayerData } from "@shared/playerApiTypes";
import { Avatar, Pill, type Tone } from "./parts";
import { usePlayerActions, useFormDraft, type ActionForm, type ActionGroup, type PlayerAction } from "./PlayerHeader.actions";
import { ActionFormFields, PlayerIdentity, ToneTile, toneIcon } from "./PlayerHeader.parts";


export type PlayerSection = 'overview' | 'history' | 'notes' | 'linked' | 'ids' | 'ban';

export type PlayerHeaderProps = {
    playerRef: PlayerModalRefType;
    player: PlayerModalPlayerData;
    serverTime: number;
    tagSuggestions: string[];
    onOpenSection: (section: PlayerSection) => void;
    refreshModalData: () => void;
};

/** Ghosted controls: a tinted fill and colored label, no border. */
const ghost: Record<Tone, string> = {
    danger: 'bg-destructive/15 text-destructive-inline hover:bg-destructive/25 hover:text-destructive-inline data-[state=open]:bg-destructive/25',
    warning: 'bg-warning/15 text-warning-inline hover:bg-warning/25 hover:text-warning-inline data-[state=open]:bg-warning/25',
    success: 'bg-success/15 text-success-inline hover:bg-success/25 hover:text-success-inline data-[state=open]:bg-success/25',
    info: 'bg-info/15 text-info-inline hover:bg-info/25 hover:text-info-inline data-[state=open]:bg-info/25',
    neutral: 'bg-secondary/60 text-muted-foreground hover:bg-secondary hover:text-foreground data-[state=open]:bg-secondary',
};

const moderationTone: Record<string, Tone> = { dm: 'info', warn: 'warning', kick: 'danger', ban: 'danger' };

const itemFocus: Record<Tone, string> = {
    danger: 'focus:bg-destructive/15',
    warning: 'focus:bg-warning/15',
    success: 'focus:bg-success/15',
    info: 'focus:bg-info/15',
    neutral: 'focus:bg-secondary',
};

function ActionDialog({ form, recipient, onClose }: { form: ActionForm; recipient?: React.ReactNode; onClose: () => void }) {
    const draft = useFormDraft(form);
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-lg">
                <form
                    className="grid gap-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (draft.submit()) onClose();
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>{form.title}</DialogTitle>
                    </DialogHeader>
                    {recipient}
                    <ActionFormFields form={form} draft={draft} layout="column" autoFocus />
                    <DialogFooter className="gap-2">
                        <Button type="button" variant="ghost" className={ghost.neutral} onClick={onClose}>Cancel</Button>
                        <Button type="submit" variant="ghost" className={ghost[form.destructive ? 'danger' : 'info']}>{form.submitLabel}</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function CategoryMenu({ group, onOpenForm }: { group: ActionGroup; onOpenForm: (action: PlayerAction) => void }) {
    return (
        <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
                <Button size="sm" variant="ghost" className={cn('h-9 gap-2 px-2.5', ghost[group.tone])}>
                    <group.icon className="size-4" />
                    {group.label}
                    <PiCaretDown className="size-3.5 opacity-70" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-60 p-1">
                {group.actions.map((action) => {
                    const tone = action.active ? 'info' : group.tone;
                    return (
                        <DropdownMenuItem
                            key={action.id}
                            disabled={!!action.blocked}
                            onSelect={() => (action.form ? onOpenForm(action) : action.run?.())}
                            className={cn('cursor-pointer gap-2.5 py-1.5', itemFocus[tone])}
                        >
                            <ToneTile icon={action.icon} tone={tone} />
                            <span className="grow">{action.label}{action.form && '…'}</span>
                        </DropdownMenuItem>
                    );
                })}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/**
 * Moderation keeps four labeled buttons beside the name; every other action sits in one labeled
 * menu per category on a second row. Actions with input open a dialog.
 */
export default function PlayerHeader(props: PlayerHeaderProps) {
    const { player } = props;
    const actions = usePlayerActions(props);
    const [open, setOpen] = useState<PlayerAction | null>(null);

    const moderation = actions.groups.find((group) => group.id === 'moderation');
    const others = actions.groups.filter((group) => group.id !== 'moderation');
    const liveGroups = others.filter((group) => group.actions.every((action) => action.live));
    const shownGroups = actions.isLive ? others : others.filter((group) => !liveGroups.includes(group));

    function trigger(action: PlayerAction) {
        if (action.form) setOpen(action);
        else action.run?.();
    }

    const recipient = open?.id === 'dm' && (
        <div className="flex items-center gap-3 rounded-md bg-secondary/60 px-3 py-2">
            <Avatar name={player.displayName} online={player.isConnected} className="size-8" />
            <span className="grow truncate text-sm font-medium">{player.displayName}</span>
            {player.isConnected ? <Pill tone="success">In Game</Pill> : <Pill>Offline</Pill>}
        </div>
    );

    return (<>
        <header className="grid gap-3 border-b px-4 py-3 lg:px-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pr-10">
                <PlayerIdentity {...props} onRemoveTag={actions.removeTag} />
                {moderation && (
                    <div className="flex flex-wrap gap-2">
                        {moderation.actions.map((action) => (
                            <Button
                                key={action.id}
                                size="sm"
                                variant="ghost"
                                disabled={!!action.blocked}
                                title={action.blocked}
                                onClick={() => trigger(action)}
                                className={cn('h-9 gap-1.5 px-3', ghost[moderationTone[action.id] ?? 'neutral'])}
                            >
                                <action.icon className="size-4" />
                                {action.id === 'dm' ? 'Message' : action.label}
                            </Button>
                        ))}
                    </div>
                )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
                {shownGroups.map((group) => <CategoryMenu key={group.id} group={group} onOpenForm={setOpen} />)}
                {!actions.isLive && liveGroups.length > 0 && (
                    <Button size="sm" variant="ghost" disabled className={cn('h-9 gap-2 px-2.5', ghost.neutral)} title="Player is offline">
                        <PiPlugs className={cn('size-4', toneIcon.neutral)} />
                        In-Game Actions Unavailable
                    </Button>
                )}
            </div>
        </header>
        {open?.form && <ActionDialog key={open.id} form={open.form} recipient={recipient} onClose={() => setOpen(null)} />}
        {actions.screenshotDialog}
    </>);
}
