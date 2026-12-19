import { useState } from "react";
import { useSWRConfig } from "swr";
import { z } from "zod";
import { useEverfallRequest } from "@/hooks/everfall";
import { txToast } from "@/components/TxToaster";
import type { PlayerCharacter } from "@shared/playerApiTypes";
import type { EverfallCharacterActionResult } from "@shared/everfallApiTypes";


/*
 * Staff changes to a character, sent as ef_administration character actions (character.action).
 * The payloads follow the game's preparers in modules/tickets/sv_ticket_character_actions.lua, and
 * the limits mirror the website's character-admin-contracts.ts; the game checks both again.
 */

export type MenuKind =
    | 'setMoney' | 'setGroupGrade' | 'updateGroup' | 'editIdentity'
    | 'giveItem' | 'removeItem' | 'editItemMetadata' | 'voidWalletCard'
    | 'giveVehicle' | 'editVehicle' | 'setVehiclePlate' | 'transferVehicle' | 'bulkVehicles'
    | 'editState' | 'revive' | 'clothingMenu' | 'characterMenu'
    | 'editMetadata' | 'repairSlot' | 'repairAccount' | 'deleteCharacter';


export type MenuEntry = {
    kind: MenuKind;
    label: string;
    permission: string;
    when?: (character: PlayerCharacter) => boolean;
    /** An ef_administration operation the entry needs beyond character.action; older servers lack it. */
    operation?: string;
};

// ef_administration's permission for each kind (permissionByKind in sv_ticket_character_actions.lua).
export const menuGroups: MenuEntry[][] = [
    [
        { kind: 'setMoney', label: 'Set Money', permission: 'EditCharacterMoney' },
        { kind: 'setGroupGrade', label: 'Set Job or Gang Grade', permission: 'EditCharacterGroups' },
        { kind: 'updateGroup', label: 'Remove or Make Primary', permission: 'EditCharacterGroups' },
        { kind: 'editIdentity', label: 'Edit Identity', permission: 'EditCharacterIdentity' },
    ],
    [
        { kind: 'giveItem', label: 'Give Item', permission: 'EditCharacterInventory' },
        { kind: 'removeItem', label: 'Remove Item', permission: 'EditCharacterInventory' },
        { kind: 'editItemMetadata', label: 'Edit Item Metadata', permission: 'EditCharacterInventory', operation: 'character.inventory' },
        {
            kind: 'voidWalletCard',
            label: 'Void Wallet Card',
            permission: 'EditCharacterInventory',
            when: (character) => character.online,
            operation: 'character.voidWalletCard',
        },
    ],
    [
        { kind: 'giveVehicle', label: 'Give Vehicle', permission: 'EditCharacterVehicles' },
        { kind: 'editVehicle', label: 'Edit Vehicle', permission: 'EditCharacterVehicles' },
        { kind: 'setVehiclePlate', label: 'Change Plate', permission: 'EditCharacterVehicles' },
        { kind: 'transferVehicle', label: 'Transfer Vehicle', permission: 'TransferCharacterVehicleOwnership' },
        { kind: 'bulkVehicles', label: 'Move All Vehicles', permission: 'EditCharacterVehicles' },
    ],
    [
        { kind: 'editState', label: 'Edit Condition', permission: 'EditCharacterState' },
        { kind: 'revive', label: 'Revive', permission: 'EditCharacterState', when: (character) => character.online },
        { kind: 'clothingMenu', label: 'Give Clothing Menu', permission: 'EditCharacterState', when: (character) => character.online },
        { kind: 'characterMenu', label: 'Give Character Menu', permission: 'EditCharacterState', when: (character) => character.online },
    ],
    [
        { kind: 'editMetadata', label: 'Edit Raw Metadata', permission: 'EditCharacterRawMetadata' },
        { kind: 'repairSlot', label: 'Change Slot', permission: 'RepairCharacterSlot', when: (character) => !character.online },
        {
            kind: 'repairAccount',
            label: 'Move to Another Account',
            permission: 'RepairCharacterAccount',
            when: (character) => !character.online,
            operation: 'character.repairAccount',
        },
        { kind: 'deleteCharacter', label: 'Delete Character', permission: 'DeleteCharacter' },
    ],
];

/** Whether the menu would offer this action: the same permission, `when` and `operation` gates. */
export function actionGate(kind: MenuKind, character: PlayerCharacter, can: (permission: string) => boolean, has: (operation: string) => boolean) {
    const entry = menuGroups.flat().find((candidate) => candidate.kind === kind);
    if (!entry || !can(entry.permission) || (entry.operation && !has(entry.operation))) return 'denied';
    return !entry.when || entry.when(character) ? 'allowed' : 'unavailable';
}

/** Whether the admin may run this action on this character now, by the menu's own gates. */
export function actionAllowed(kind: MenuKind, character: PlayerCharacter, can: (permission: string) => boolean, has: (operation: string) => boolean) {
    return actionGate(kind, character, can, has) === 'allowed';
}


// =============================================
// Validation
// =============================================

export const reasonSchema = z.string().trim()
    .min(4, 'Give a reason of at least 4 characters.')
    .max(240, 'Keep the reason within 240 characters.');

/** A text field that must hold a whole number within the game's limits. */
export function wholeNumber(name: string, min: number, max: number) {
    return z.string().trim().min(1, `Enter the ${name}.`).pipe(
        z.coerce.number<string>()
            .int(`Enter a whole number for ${name}.`)
            .min(min, `The ${name} must be at least ${min.toLocaleString('en-US')}.`)
            .max(max, `The ${name} must be at most ${max.toLocaleString('en-US')}.`)
    );
}

export const moneyMax = 1_000_000_000_000;
export const groupNameSchema = z.string().trim().min(1, 'Enter the job or gang name.').max(50)
    .regex(/^[A-Za-z0-9_-]+$/, 'Use the exact job or gang name.');
export const itemNameSchema = z.string().trim().min(1, 'Enter the item name.').max(64)
    .regex(/^[A-Za-z0-9_.-]+$/, 'Use the exact item name.');
export const namePartSchema = z.string().trim().min(1, 'Enter a name.').max(30, 'Keep names within 30 characters.')
    // eslint-disable-next-line no-control-regex
    .regex(/^[^\u0000-\u001f\u007f]*$/, 'Names cannot contain control characters.');

function pick<T extends string>(options: readonly T[], value: string) {
    return options.find((option) => option === value);
}



// =============================================
// Sending an action
// =============================================

export type CharacterActionPayload = { kind: string } & Record<string, unknown>;

function isCharacterKey(key: unknown, citizenId: string) {
    if (typeof key === 'string') return key.startsWith('/player/character');
    if (typeof key !== 'object' || key === null || !('payload' in key)) return false;
    const payload = key.payload;
    return typeof payload === 'object' && payload !== null && 'citizenId' in payload && payload.citizenId === citizenId;
}

/** Sends one character action, then toasts the game's answer and reloads what it changed. */
export function useCharacterAction(citizenId: string, onDone: () => void) {
    const everfallRequest = useEverfallRequest();
    const { mutate } = useSWRConfig();
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    /** Runs one character operation; character.action answers with its own message, the others with none. */
    async function send(operation: string, payload: Record<string, unknown>, success: string) {
        setPending(true);
        setError(null);
        try {
            const result = await everfallRequest<Partial<EverfallCharacterActionResult>>(operation, { citizenId, ...payload });
            txToast.success(result.message ?? success);
            onDone();
            mutate((key) => isCharacterKey(key, citizenId));
        } catch (requestError) {
            setError(requestError instanceof Error ? requestError.message : String(requestError));
        } finally {
            setPending(false);
        }
    }

    function submit(characterAction: CharacterActionPayload, reason: string) {
        return send('character.action', { reason, characterAction }, 'Done.');
    }

    return { submit, send, pending, error, setError };
}

export type ActionApi = ReturnType<typeof useCharacterAction>;

/** Parses the form, showing the first problem, and sends the action when it is valid. */
export function submitParsed<Schema extends z.ZodType<{ reason: string }>>(
    action: ActionApi,
    schema: Schema,
    values: unknown,
    build: (parsed: z.infer<Schema>) => CharacterActionPayload,
) {
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
        action.setError(parsed.error.issues[0]?.message ?? 'Check the form.');
        return;
    }
    action.submit(build(parsed.data), parsed.data.reason);
}


// =============================================
// Action schemas
// =============================================

export const moneyTypes = ['cash', 'bank', 'cosmo'] as const;


export const setGroupGradeSchema = z.object({
    groupType: z.enum(['job', 'gang']),
    group: groupNameSchema,
    grade: wholeNumber('grade', 0, 100),
    reason: reasonSchema,
});

export const updateGroupSchema = z.object({
    membership: z.string().regex(/^(job|gang):[A-Za-z0-9_-]+$/, 'Choose a job or gang.'),
    operation: z.enum(['remove', 'primary']),
    reason: reasonSchema,
});

/** The updateGroup action for a parsed membership ("job:lspd"). */
export function updateGroupPayload(parsed: z.infer<typeof updateGroupSchema>): CharacterActionPayload {
    const [groupType, group] = parsed.membership.split(':');
    return { kind: 'updateGroup', groupType, group, operation: parsed.operation };
}


export const stateLimits = { health: 200, armor: 100, hunger: 100, thirst: 100, stress: 100 } as const;
export const stateKeys = ['health', 'armor', 'hunger', 'thirst', 'stress'] as const;


export const metadataKeySchema = z.string().trim().min(1, 'Enter a key.').max(64, 'Keys are at most 64 characters.')
    .regex(/^[A-Za-z0-9_.-]+$/, 'Keys use letters, numbers, dots, dashes and underscores.');
export const metadataValueSchema = z.string().max(8000, 'That metadata value is too large.').transform((value, context): unknown => {
    try {
        return JSON.parse(value);
    } catch {
        context.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter the value as JSON.' });
        return z.NEVER;
    }
});
export const editMetadataSchema = z.object({ key: metadataKeySchema, value: metadataValueSchema, reason: reasonSchema });


export function repairSlotSchema(character: PlayerCharacter) {
    return z.object({
        slot: wholeNumber('slot', 1, 20).refine((slot) => slot !== character.slot, 'The character is already in that slot.'),
        reason: reasonSchema,
    });
}


export const plateSchema = z.string().trim().toUpperCase()
    .regex(/^[A-Z0-9]{2,8}$/, 'Plates are 2 to 8 letters and digits.');


export function metadataObject(metadata: Record<string, unknown> | unknown[]) {
    return Array.isArray(metadata) ? {} : metadata;
}

export const jsonObjectSchema = z.string().max(12000, 'That metadata is too large.').transform((value, context): Record<string, unknown> => {
    try {
        const parsed: unknown = JSON.parse(value);
        if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) return Object.fromEntries(Object.entries(parsed));
    } catch {
        // Reported below with the same message as a non-object.
    }
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter the metadata as a JSON object.' });
    return z.NEVER;
});


export const repairAccountSchema = z.object({
    userId: wholeNumber('account ID', 1, 2_147_483_647),
    slot: wholeNumber('slot', 1, 20),
    reason: reasonSchema,
});

/** Sends character.repairAccount when the values parse. */
export function submitRepairAccount(action: ActionApi, values: unknown) {
    const parsed = repairAccountSchema.safeParse(values);
    if (!parsed.success) {
        action.setError(parsed.error.issues[0]?.message ?? 'Check the form.');
        return;
    }
    action.send('character.repairAccount', parsed.data, 'Character moved.');
}


export function deleteCharacterSchema(character: PlayerCharacter) {
    return z.object({
        confirmName: z.string().trim().refine((name) => name === character.fullName.trim(), 'Type the character\'s full name exactly.'),
        reason: reasonSchema,
    });
}

/** The deleteCharacter action for parsed confirmation values. */
export function deleteCharacterPayload(character: PlayerCharacter, parsed: { confirmName: string }): CharacterActionPayload {
    return { kind: 'deleteCharacter', confirmCitizenId: character.citizenId, confirmName: parsed.confirmName };
}


// =============================================
// Progression
// =============================================

const wholeMax = 2_147_483_647;
const skillMax = 100.9999;
export type ProgressionField = { label: string; max: number; integer: boolean };

// The editable sources and fields (progressionEditDefinitions in ef_administration sv_characters.lua).
export const progressionSources = {
    skills: { label: 'Skills', rowId: true, fields: {} },
    racing: {
        label: 'Racing', rowId: true, fields: {
            mmr: { label: 'MMR', max: wholeMax, integer: true },
            completed: { label: 'Completed Races', max: wholeMax, integer: true },
            wins: { label: 'Wins', max: wholeMax, integer: true },
            averagePosition: { label: 'Average Position', max: wholeMax, integer: true },
            timeSpentRacing: { label: 'Time Spent Racing', max: wholeMax, integer: true },
        },
    },
    boosting: {
        label: 'Boosting', rowId: true, fields: {
            level: { label: 'Level', max: wholeMax, integer: true },
            hacks: { label: 'Hacks', max: wholeMax, integer: true },
            deliveries: { label: 'Deliveries', max: wholeMax, integer: true },
        },
    },
    fishing: {
        label: 'Fishing', rowId: false, fields: {
            totalFishCaught: { label: 'Total Fish Caught', max: wholeMax, integer: true },
            biggestFishWeight: { label: 'Biggest Fish Weight', max: wholeMax, integer: false },
            totalWeight: { label: 'Total Caught Weight', max: wholeMax, integer: false },
            timeSpentFishing: { label: 'Time Spent Fishing', max: wholeMax, integer: true },
        },
    },
    'fishing-skills': { label: 'Fishing Skills', rowId: false, fields: { xp: { label: 'XP', max: wholeMax, integer: true } } },
    mining: {
        label: 'Mining', rowId: false, fields: {
            level: { label: 'Level', max: wholeMax, integer: true },
            exp: { label: 'Experience', max: wholeMax, integer: true },
            mined: { label: 'Items Mined', max: wholeMax, integer: true },
            smelted: { label: 'Items Smelted', max: wholeMax, integer: true },
            earned: { label: 'Total Earned', max: wholeMax, integer: true },
        },
    },
    trucking: {
        label: 'Trucking', rowId: false, fields: {
            experience: { label: 'XP', max: 4_294_967_295, integer: true },
            reputation: { label: 'Reputation', max: 1000, integer: true },
        },
    },
    prison: { label: 'Prison', rowId: false, fields: { jailtime: { label: 'Jail Time', max: 10_000_000, integer: true } } },
    'drug-progression': { label: 'Drug Progression', rowId: true, fields: { experience: { label: 'Experience', max: wholeMax, integer: true } } },
} satisfies Record<string, { label: string; rowId: boolean; fields: Record<string, ProgressionField> }>;

export type ProgressionSource = keyof typeof progressionSources;
const progressionSourceIds = [
    'skills', 'racing', 'boosting', 'fishing', 'fishing-skills', 'mining', 'trucking', 'prison', 'drug-progression',
] as const satisfies readonly ProgressionSource[];

/** The progression source a section source edits, or undefined when it is read-only. */
export function progressionSource(sourceId: string) {
    return pick(progressionSourceIds, sourceId);
}

export type ProgressionEditField = ProgressionField & { key: string; value: number };

function skillFields(raw: unknown): ProgressionEditField[] {
    let skills: unknown = raw;
    if (typeof raw === 'string') {
        try {
            skills = JSON.parse(raw);
        } catch {
            return [];
        }
    }
    if (typeof skills !== 'object' || skills === null) return [];
    return Object.entries(skills).flatMap(([key, value]) => typeof value === 'number' && Number.isFinite(value)
        ? [{ key, label: key, max: skillMax, integer: false, value }]
        : []);
}

export function progressionFields(adapterId: ProgressionSource, row: Record<string, unknown>): ProgressionEditField[] {
    if (adapterId === 'skills') return skillFields(row.skills);
    const fields: Record<string, ProgressionField> = progressionSources[adapterId].fields;
    return Object.entries(fields).flatMap(([key, field]) => {
        const value = row[key];
        return typeof value === 'number' && Number.isFinite(value) ? [{ key, ...field, value }] : [];
    });
}

export function progressionNumber(input: string, field: ProgressionEditField) {
    const value = input.trim() === '' ? Number.NaN : Number(input);
    if (!Number.isFinite(value) || value < 0 || value > field.max) return null;
    return field.integer && !Number.isInteger(value) ? null : value;
}

/** The fields whose typed value parses and differs from the saved one; inputs are keyed by field key. */
export function progressionChanges(fields: ProgressionEditField[], inputs: Record<string, string>) {
    return fields.flatMap((field) => {
        const value = progressionNumber(inputs[field.key] ?? '', field);
        return value === null || value === field.value ? [] : [[field.key, value] as const];
    });
}

/** Checks a progression edit the way the dialog does, then sends only the changed values. */
export function submitProgression(
    action: ActionApi,
    adapterId: ProgressionSource,
    row: Record<string, unknown>,
    inputs: Record<string, string>,
    reason: string,
) {
    const source = progressionSources[adapterId];
    const fields = progressionFields(adapterId, row);
    const rowId = source.rowId && typeof row.id === 'number' ? row.id : undefined;
    const schema = z.object({
        reason: reasonSchema.max(adapterId === 'trucking' ? 100 : 240, 'Trucking changes need a reason of 100 characters or fewer.'),
    }).passthrough().superRefine((_, context) => {
        for (const field of fields) {
            if (progressionNumber(inputs[field.key] ?? '', field) === null) {
                context.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: `${field.label} must be ${field.integer ? 'a whole number' : 'a number'} from 0 to ${field.max.toLocaleString('en-US')}.`,
                });
            }
        }
        if (!progressionChanges(fields, inputs).length) context.addIssue({ code: z.ZodIssueCode.custom, message: 'Change at least one value.' });
    });
    submitParsed(action, schema, { reason }, () => ({
        kind: 'editProgression',
        adapterId,
        ...(rowId === undefined ? {} : { rowId }),
        values: Object.fromEntries(progressionChanges(fields, inputs)),
    }));
}
