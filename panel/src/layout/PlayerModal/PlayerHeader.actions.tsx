import { useState } from "react";
import type { IconType } from "react-icons";
import {
    PiArrowUUpLeft, PiArrowsInSimple, PiBeerBottle, PiBowlFood, PiCamera, PiCar, PiChatCircleText, PiCrown, PiDrop, PiEye, PiEyeSlash,
    PiFire, PiFirstAidKit, PiFlowerLotus, PiGavel, PiGift, PiHeartbeat, PiMapPin, PiNotePencil, PiPawPrint, PiShieldCheck, PiSignOut,
    PiSnowflake, PiSparkle, PiSun, PiTag, PiUserSwitch, PiWarning, PiWrench, PiFolderUser, PiMaskHappy, PiNavigationArrow, PiPackage,
    PiFirstAid,
} from "react-icons/pi";
import { useLocation, useRoute } from "wouter";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { txToast } from "@/components/TxToaster";
import { useAdminPerms } from "@/hooks/auth";
import { useBackendApi } from "@/hooks/fetch";
import { useClosePlayerModal, type PlayerModalRefType } from "@/hooks/playerModal";
import { useContentRefresh } from "@/hooks/pages";
import { useCloseAllSheets } from "@/hooks/sheets";
import { useEverfallPermissions, useEverfallRequest } from "@/hooks/everfall";
import type { ApiToastResp, GenericApiErrorResp, GenericApiOkResp } from "@shared/genericApiTypes";
import type { EverfallPlayerScreenshot } from "@shared/everfallApiTypes";
import type { PlayerModalPlayerData } from "@shared/playerApiTypes";
import type { Tone } from "./parts";
import type { PlayerSection } from "./PlayerHeader";

/**
 * Everfall: every action the player window offers, as data, so each header layout renders the same
 * actions with the same permission checks, validation and requests.
 */

export type ActionField = {
    name: string;
    label: string;
    placeholder?: string;
    inputMode?: 'numeric' | 'decimal' | 'text';
    multiline?: boolean;
    optional?: boolean;
};

/** An action that needs input first; `submit` returns an error to show, or null once it ran. */
export type ActionForm = {
    title: string;
    fields: ActionField[];
    flag?: { name: string; label: string };
    suggestions?: string[];
    submitLabel: string;
    destructive?: boolean;
    submit: (values: Record<string, string>, flag: boolean) => string | null;
};

export type PlayerAction = {
    id: string;
    label: string;
    icon: IconType;
    /** Needs the player in game */
    live: boolean;
    /** Why the action cannot run now */
    blocked?: string;
    active?: boolean;
    destructive?: boolean;
    /** Runs at once when there is no form */
    run?: () => void;
    form?: ActionForm;
};

export type ActionGroupId = 'moderation' | 'care' | 'movement' | 'spawn' | 'troll' | 'record';
export type ActionGroup = { id: ActionGroupId; label: string; icon: IconType; tone: Tone; actions: PlayerAction[] };

const coordPattern = /^-?\d+(?:\.\d+)?$/;
const itemPattern = /^\S+$/;
const vehiclePattern = /^[A-Za-z0-9_]{1,64}$/;
// ef_administration shared/vehicle_spawn_options.lua: every field is required once any is sent.
const maxSpawnOptions = {
    fuelLevel: 100, preset: 'max', engine: 4, brakes: 4, transmission: 4, suspension: 4, armor: 4,
    turbo: true, giveKeys: true, warpIntoVehicle: true,
};
// Ranks whose in-game commands cover vehicle repair and cleaning for another player.
const vehicleFixRanks = ['everfall.snrmanagement', 'everfall.god'];
const offline = 'Player is offline';
const unregistered = 'Player is not registered';

type Options = {
    playerRef: PlayerModalRefType;
    player: PlayerModalPlayerData;
    tagSuggestions: string[];
    onOpenSection: (section: PlayerSection) => void;
    refreshModalData: () => void;
};

export function usePlayerActions({ playerRef, player, tagSuggestions, onOpenSection, refreshModalData }: Options) {
    const { hasPerm } = useAdminPerms();
    const { can, has, data: everfallStaff } = useEverfallPermissions();
    const everfallRequest = useEverfallRequest();
    const closeModal = useClosePlayerModal();
    const closeAllSheets = useCloseAllSheets();
    const setLocation = useLocation()[1];
    const [isAlreadyInAdminPage] = useRoute('/admins');
    const refreshContent = useContentRefresh();
    const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);

    const playerMessageApi = useBackendApi<ApiToastResp | GenericApiErrorResp>({ method: 'POST', path: `/player/message` });
    const playerKickApi = useBackendApi<GenericApiOkResp>({ method: 'POST', path: `/player/kick` });
    const playerWarnApi = useBackendApi<GenericApiOkResp>({ method: 'POST', path: `/player/warn` });
    const playerWhitelistApi = useBackendApi<GenericApiOkResp>({ method: 'POST', path: `/player/whitelist` });
    const watchApi = useBackendApi<GenericApiOkResp>({ method: 'POST', path: `/player/watch` });
    const unwatchApi = useBackendApi<GenericApiOkResp>({ method: 'POST', path: `/player/unwatch` });
    const setTagsApi = useBackendApi<GenericApiOkResp>({ method: 'POST', path: `/player/set_tags` });

    const tags = player.tags ?? [];
    const isLive = player.isConnected && player.netid !== undefined && !!player.license;
    const liveBlocked = isLive ? undefined : offline;
    const registeredBlocked = player.isRegistered ? undefined : unregistered;

    function close() {
        closeModal();
        closeAllSheets();
    }
    const closeOnSuccess = (data: GenericApiOkResp) => {
        if ('success' in data) close();
    };
    const refreshOnSuccess = (data: GenericApiOkResp) => {
        if ('success' in data) refreshModalData();
    };

    function sendMessage(message: string) {
        playerMessageApi({
            queryParams: playerRef,
            data: { message },
            genericHandler: { successMsg: 'Direct message sent.' },
            toastLoadingMessage: 'Sending direct message...',
            success: (data) => {
                if ('type' in data && data.type === 'success') close();
            },
        });
    }

    function saveTags(newTags: string[]) {
        setTagsApi({
            queryParams: playerRef,
            data: { tags: newTags },
            toastLoadingMessage: 'Saving tags...',
            genericHandler: { successMsg: 'Tags saved.' },
            success: refreshOnSuccess,
        });
    }

    async function runLive<Data>(operation: string, payload: Record<string, unknown>, loading: string, done: string) {
        if (player.netid === undefined || !player.license) return;
        const toastId = txToast.loading(loading);
        try {
            const data = await everfallRequest<Data>(operation, { serverId: player.netid, license: player.license, ...payload });
            txToast.success(done, { id: toastId });
            return data;
        } catch (error) {
            txToast.error(error instanceof Error ? error.message : String(error), { id: toastId });
        }
    }

    function live(id: string, label: string, icon: IconType, allowed: boolean, rest: Partial<PlayerAction>): PlayerAction | false {
        return allowed && { id, label, icon, live: true, blocked: liveBlocked, ...rest };
    }
    const simple = (operation: string, payload: Record<string, unknown>, loading: string, done: string) =>
        () => { runLive(operation, payload, loading, done); };
    const canFixVehicles = vehicleFixRanks.includes(everfallStaff?.rank ?? '');
    const taken = new Set(tags.map((tag) => tag.toLowerCase()));

    const messageForm: ActionForm = {
        title: `Message ${player.displayName}`,
        fields: [{ name: 'message', label: 'Message', multiline: true }],
        submitLabel: 'Send Message',
        submit: ({ message }) => {
            if (!message.trim()) return 'Type a message.';
            sendMessage(message.trim());
            return null;
        },
    };

    const groups: { id: ActionGroupId; label: string; icon: IconType; tone: Tone; actions: (PlayerAction | false)[] }[] = [
        {
            id: 'moderation', label: 'Moderation', icon: PiGavel, tone: 'danger', actions: [
                hasPerm('players.direct_message') && { id: 'dm', label: 'Direct Message', icon: PiChatCircleText, live: false, form: messageForm },
                hasPerm('players.warn') && {
                    id: 'warn', label: 'Warn', icon: PiWarning, live: false, form: {
                        title: `Warn ${player.displayName}`,
                        fields: [{ name: 'reason', label: 'Reason' }, { name: 'note', label: 'Staff Note', optional: true, multiline: true }],
                        submitLabel: 'Send Warning',
                        submit: ({ reason, note }) => {
                            if (!reason.trim()) return 'Type the reason.';
                            playerWarnApi({
                                queryParams: playerRef,
                                data: { reason: reason.trim(), note: note.trim() || undefined },
                                genericHandler: { successMsg: 'Warning sent.' },
                                toastLoadingMessage: 'Sending warning...',
                                success: closeOnSuccess,
                            });
                            return null;
                        },
                    },
                },
                hasPerm('players.kick') && {
                    id: 'kick', label: 'Kick', icon: PiSignOut, live: true, blocked: player.isConnected ? undefined : offline, destructive: true, form: {
                        title: `Kick ${player.displayName}`,
                        fields: [{ name: 'reason', label: 'Reason', optional: true }, { name: 'note', label: 'Staff Note', optional: true, multiline: true }],
                        submitLabel: 'Kick',
                        destructive: true,
                        submit: ({ reason, note }) => {
                            playerKickApi({
                                queryParams: playerRef,
                                data: { reason: reason.trim(), note: note.trim() || undefined },
                                genericHandler: { successMsg: 'Player kicked.' },
                                toastLoadingMessage: 'Kicking player...',
                                success: closeOnSuccess,
                            });
                            return null;
                        },
                    },
                },
                hasPerm('players.ban') && { id: 'ban', label: 'Ban', icon: PiGavel, live: false, destructive: true, run: () => onOpenSection('ban') },
            ],
        },
        {
            id: 'care', label: 'Care', icon: PiFirstAid, tone: 'success', actions: [
                live('revive', 'Revive', PiHeartbeat, can('PlayerState'), { run: simple('player.revive', {}, 'Reviving...', 'Player revived.') }),
                live('heal', 'Heal', PiFirstAidKit, can('PlayerState'), { run: simple('player.heal', {}, 'Healing...', 'Player healed.') }),
                live('feed', 'Feed', PiBowlFood, can('PlayerState'), { run: simple('player.feed', {}, 'Feeding...', 'Hunger and thirst restored.') }),
                live('stress', 'Relieve Stress', PiFlowerLotus, can('PlayerState'), { run: simple('player.relieveStress', {}, 'Relieving stress...', 'Stress relieved.') }),
                live('effects', 'Clear Effects', PiSparkle, can('PlayerState'), { run: simple('player.clearEffects', {}, 'Clearing effects...', 'Effects cleared.') }),
            ],
        },
        {
            id: 'movement', label: 'Movement', icon: PiNavigationArrow, tone: 'info', actions: [
                live('freeze', 'Freeze', PiSnowflake, can('Teleport'), { run: simple('player.freeze', { frozen: true }, 'Freezing...', 'Player frozen.') }),
                live('unfreeze', 'Unfreeze', PiSun, can('Teleport'), { run: simple('player.freeze', { frozen: false }, 'Unfreezing...', 'Player unfrozen.') }),
                live('teleport', 'Teleport', PiMapPin, has('player.teleport') && can('Teleport'), {
                    form: {
                        title: `Teleport ${player.displayName}`,
                        fields: [
                            { name: 'x', label: 'X', inputMode: 'decimal' },
                            { name: 'y', label: 'Y', inputMode: 'decimal' },
                            { name: 'z', label: 'Z', inputMode: 'decimal' },
                        ],
                        submitLabel: 'Teleport',
                        submit: (values) => {
                            const coords = [values.x, values.y, values.z].map((value) => value.trim());
                            if (!coords.every((value) => coordPattern.test(value))) return 'Type three numbers: X, Y and Z.';
                            const [x, y, z] = coords.map(Number);
                            runLive('player.teleport', { x, y, z }, 'Teleporting...', 'Player teleported.');
                            return null;
                        },
                    },
                }),
                live('bring', 'Bring to Player', PiArrowsInSimple, has('player.bring') && can('Teleport'), {
                    form: {
                        title: `Bring ${player.displayName} to Another Player`,
                        fields: [{ name: 'serverId', label: 'Server ID', inputMode: 'numeric' }],
                        submitLabel: 'Bring',
                        submit: ({ serverId }) => {
                            const toServerId = Number(serverId.trim());
                            if (!Number.isInteger(toServerId) || toServerId < 1) return 'Type a server ID.';
                            if (toServerId === player.netid) return 'Choose another player.';
                            runLive('player.bring', { toServerId }, 'Bringing...', 'Player brought.');
                            return null;
                        },
                    },
                }),
                live('sendBack', 'Send Back', PiArrowUUpLeft, has('player.sendBack') && can('Teleport'), {
                    run: simple('player.sendBack', {}, 'Sending back...', 'Player sent back.'),
                }),
            ],
        },
        {
            id: 'spawn', label: 'Spawn', icon: PiPackage, tone: 'warning', actions: [
                live('giveItem', 'Give Item', PiGift, can('SpawnItemsVehicles'), {
                    form: {
                        title: `Give Item to ${player.displayName}`,
                        fields: [{ name: 'item', label: 'Item' }, { name: 'amount', label: 'Quantity', inputMode: 'numeric', optional: true }],
                        submitLabel: 'Give',
                        submit: ({ item, amount }) => {
                            const name = item.trim();
                            const count = amount.trim() ? Number(amount.trim()) : 1;
                            if (!itemPattern.test(name)) return 'Type the item name.';
                            if (!Number.isInteger(count) || count < 1) return 'Type a whole quantity.';
                            runLive('player.giveItem', { item: name, amount: count }, 'Giving item...', `Gave ${count}x ${name}.`);
                            return null;
                        },
                    },
                }),
                live('spawnVehicle', 'Spawn Vehicle', PiCar, has('player.spawnVehicle') && can('SpawnItemsVehicles'), {
                    form: {
                        title: `Spawn a Vehicle for ${player.displayName}`,
                        fields: [{ name: 'model', label: 'Model' }],
                        flag: { name: 'max', label: 'Full Upgrades' },
                        submitLabel: 'Spawn',
                        submit: ({ model }, max) => {
                            const name = model.trim();
                            if (!vehiclePattern.test(name)) return 'Type the vehicle model.';
                            runLive('player.spawnVehicle', {
                                vehicle: name.toLowerCase(),
                                ...(max ? { spawnOptions: maxSpawnOptions } : {}),
                            }, 'Spawning vehicle...', 'Vehicle spawned.');
                            return null;
                        },
                    },
                }),
                live('repairVehicle', 'Repair Vehicle', PiWrench, has('player.repairVehicle') && canFixVehicles, {
                    run: simple('player.repairVehicle', {}, 'Repairing...', 'Vehicle repaired.'),
                }),
                live('cleanVehicle', 'Clean Vehicle', PiDrop, has('player.cleanVehicle') && canFixVehicles, {
                    run: simple('player.cleanVehicle', {}, 'Cleaning...', 'Vehicle cleaned.'),
                }),
                live('setModel', 'Set Model', PiUserSwitch, can('PlayerState'), {
                    form: {
                        title: `Set Model for ${player.displayName}`,
                        fields: [{ name: 'model', label: 'Ped Model' }],
                        submitLabel: 'Set Model',
                        submit: ({ model }) => {
                            if (!model.trim()) return 'Type the ped model.';
                            runLive('player.setModel', { model: model.trim() }, 'Setting model...', 'Model set.');
                            return null;
                        },
                    },
                }),
            ],
        },
        {
            id: 'troll', label: 'Troll', icon: PiMaskHappy, tone: 'danger', actions: [
                live('drunk', 'Make Drunk', PiBeerBottle, has('player.troll') && can('Troll'), { run: simple('player.troll', { kind: 'drunk' }, 'Sending...', 'Player made drunk.') }),
                live('fire', 'Set on Fire', PiFire, has('player.troll') && can('Troll'), { run: simple('player.troll', { kind: 'setOnFire' }, 'Sending...', 'Player set on fire.') }),
                live('animal', 'Wild Animal', PiPawPrint, has('player.troll') && can('Troll'), { run: simple('player.troll', { kind: 'wildAttack' }, 'Sending...', 'Wild animal sent.') }),
            ],
        },
        {
            id: 'record', label: 'Record', icon: PiFolderUser, tone: 'neutral', actions: [
                live('screenshot', 'Take Screenshot', PiCamera, can('Punishments'), {
                    run: async () => {
                        const data = await runLive<EverfallPlayerScreenshot>('player.screenshot', {}, 'Taking screenshot...', 'Screenshot taken.');
                        if (data) setScreenshotUrl(data.url);
                    },
                }),
                { id: 'notes', label: 'Notes', icon: PiNotePencil, live: false, run: () => onOpenSection('notes') },
                player.watch ? {
                    id: 'watch', label: 'Stop Watching', icon: PiEyeSlash, live: false, active: true, blocked: registeredBlocked,
                    run: () => unwatchApi({
                        queryParams: playerRef,
                        toastLoadingMessage: 'Removing from the watchlist...',
                        genericHandler: { successMsg: 'Removed from the watchlist.' },
                        success: refreshOnSuccess,
                    }),
                } : {
                    id: 'watch', label: 'Watch', icon: PiEye, live: false, blocked: registeredBlocked, form: {
                        title: `Watch ${player.displayName}`,
                        fields: [{ name: 'reason', label: 'Reason' }],
                        submitLabel: 'Watch',
                        submit: ({ reason }) => {
                            if (!reason.trim()) return 'Say why this player is being watched.';
                            watchApi({
                                queryParams: playerRef,
                                data: { reason: reason.trim() },
                                toastLoadingMessage: 'Adding to the watchlist...',
                                genericHandler: { successMsg: 'Added to the watchlist.' },
                                success: refreshOnSuccess,
                            });
                            return null;
                        },
                    },
                },
                {
                    id: 'tag', label: 'Add Tag', icon: PiTag, live: false, blocked: registeredBlocked, form: {
                        title: 'Add Tag',
                        fields: [{ name: 'tag', label: 'Tag' }],
                        suggestions: tagSuggestions.filter((tag) => !taken.has(tag.toLowerCase())).slice(0, 8),
                        submitLabel: 'Add',
                        submit: ({ tag }) => {
                            if (!tag.trim()) return 'Type a tag.';
                            saveTags([...tags, tag.trim()]);
                            return null;
                        },
                    },
                },
                hasPerm('players.whitelist') && {
                    id: 'whitelist',
                    label: player.tsWhitelisted ? 'Remove from Whitelist' : 'Whitelist',
                    icon: PiShieldCheck,
                    live: false,
                    active: !!player.tsWhitelisted,
                    run: () => playerWhitelistApi({
                        queryParams: playerRef,
                        data: { status: !player.tsWhitelisted },
                        toastLoadingMessage: 'Updating whitelist...',
                        genericHandler: { successMsg: 'Whitelist changed.' },
                        success: refreshOnSuccess,
                    }),
                },
                hasPerm('manage.admins') && {
                    id: 'giveAdmin', label: 'Give Admin', icon: PiCrown, live: false, blocked: player.idsOnline.length ? undefined : offline,
                    run: () => {
                        const params = new URLSearchParams({ autofill: 'true', name: player.pureName });
                        for (const id of player.idsOnline) {
                            if (id.startsWith('discord:')) params.set('discord', id);
                            else if (id.startsWith('fivem:')) params.set('citizenfx', id);
                        }
                        setLocation(`/admins?${params.toString()}`);
                        if (isAlreadyInAdminPage) refreshContent();
                        close();
                    },
                },
            ],
        },
    ];

    const visibleGroups: ActionGroup[] = groups
        .map((group) => ({ ...group, actions: group.actions.filter((action): action is PlayerAction => !!action) }))
        .filter((group) => group.actions.length > 0);

    const screenshotDialog = (
        <Dialog open={screenshotUrl !== null} onOpenChange={(open) => !open && setScreenshotUrl(null)}>
            <DialogContent className="max-w-5xl">
                <DialogHeader>
                    <DialogTitle>Screenshot of {player.displayName}</DialogTitle>
                </DialogHeader>
                {screenshotUrl && (
                    <a href={screenshotUrl} target="_blank" rel="noopener noreferrer">
                        <img src={screenshotUrl} alt={`Screenshot of ${player.displayName}`} className="w-full rounded-md border" />
                    </a>
                )}
            </DialogContent>
        </Dialog>
    );

    return { groups: visibleGroups, isLive, messageForm, removeTag: (tag: string) => saveTags(tags.filter((x) => x !== tag)), screenshotDialog };
}
export type PlayerActions = ReturnType<typeof usePlayerActions>;

export function findAction(groups: ActionGroup[], id: string) {
    for (const group of groups) {
        const action = group.actions.find((entry) => entry.id === id);
        if (action) return { group, action };
    }
    return undefined;
}

/** Draft values of one action form, keyed on the form's field names. */
export function useFormDraft(form: ActionForm) {
    const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(form.fields.map((field) => [field.name, ''])));
    const [flag, setFlag] = useState(false);
    const [error, setError] = useState<string | null>(null);
    return {
        values,
        flag,
        error,
        setFlag,
        setValue: (name: string, value: string) => {
            setValues({ ...values, [name]: value });
            setError(null);
        },
        /** Runs the action; true when it ran and the form can close. */
        submit() {
            const problem = form.submit(values, flag);
            setError(problem);
            return problem === null;
        },
    };
}
