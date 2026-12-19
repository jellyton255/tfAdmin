import type { ReactNode } from "react";
import {
    CarIcon, DumbbellIcon, FishIcon, FlagIcon, FlaskConicalIcon, GemIcon, LandmarkIcon, ShirtIcon, TruckIcon,
} from "lucide-react";
import type { TileTone } from "@/components/IconTile";
import { useEverfallQuery } from "@/hooks/everfall";
import type { EverfallCharacterSection, EverfallCharacterSectionSource } from "@shared/everfallApiTypes";
import type { PlayerCharacter } from "@shared/playerApiTypes";
import {
    progressionFields, progressionNumber, progressionSource, progressionSources,
    type ProgressionEditField, type ProgressionSource,
} from "./CharacterActions";
import { formatDuration, numberFormatter } from "./CharacterDirections.shared";


/*
 * The Progression section, read once. Each editable source
 * becomes records (one per row) with the fields the dialog would edit; the rest stay read-only.
 */

export type ProgressionRecord = {
    key: string;
    adapterId: ProgressionSource;
    row: Record<string, unknown>;
    /** The row's own name, for sources with several rows. */
    title: string | null;
    fields: ProgressionEditField[];
};

export type EditableSource = {
    adapterId: ProgressionSource;
    label: string;
    records: ProgressionRecord[];
    /** The game refuses edits to this source while the character is online. */
    offlineOnly: boolean;
};

export const sourceMeta: Record<ProgressionSource, { icon: ReactNode; tone: TileTone }> = {
    skills: { icon: <DumbbellIcon />, tone: 'accent' },
    racing: { icon: <FlagIcon />, tone: 'info' },
    boosting: { icon: <CarIcon />, tone: 'danger' },
    fishing: { icon: <FishIcon />, tone: 'info' },
    'fishing-skills': { icon: <FishIcon />, tone: 'info' },
    mining: { icon: <GemIcon />, tone: 'success' },
    trucking: { icon: <TruckIcon />, tone: 'success' },
    prison: { icon: <LandmarkIcon />, tone: 'warning' },
    'drug-progression': { icon: <FlaskConicalIcon />, tone: 'danger' },
};
export const readOnlyIcon = <ShirtIcon />;

/** Readable skill names for ef_skills keys ("LungCapacity" as "Lung Capacity"). */
export function fieldLabel(field: ProgressionEditField) {
    return field.label.replace(/([a-z])([A-Z])/g, '$1 $2');
}

/** A field value as staff read it: durations, jail minutes and plain numbers. */
export function formatField(adapterId: ProgressionSource, key: string, value: number) {
    if (key === 'timeSpentRacing' || key === 'timeSpentFishing') return formatDuration(value);
    if (adapterId === 'prison') return value ? `${numberFormatter.format(value)} min` : 'Free';
    if (adapterId === 'skills') return value.toFixed(1);
    return numberFormatter.format(value);
}

/** The unit an input takes, where the shown value is formatted. */
export function fieldUnit(adapterId: ProgressionSource, key: string) {
    if (key === 'timeSpentRacing' || key === 'timeSpentFishing') return 'Seconds';
    if (adapterId === 'prison') return 'Minutes';
    return null;
}

function rowTitle(adapterId: ProgressionSource, row: Record<string, unknown>) {
    if (adapterId === 'boosting' && typeof row.name === 'string') return row.name;
    if (adapterId === 'drug-progression' && typeof row.type === 'string') return row.type[0].toUpperCase() + row.type.slice(1);
    if (adapterId === 'racing' && typeof row.alias === 'string') return row.alias;
    return null;
}

function rowsOf(source: EverfallCharacterSectionSource) {
    return Array.isArray(source.rows) ? source.rows : [];
}

export function useProgression(character: PlayerCharacter, can: (permission: string) => boolean) {
    const query = useEverfallQuery<EverfallCharacterSection>('character.section', { citizenId: character.citizenId, section: 'progression', page: 1 });
    const editable: EditableSource[] = [];
    const readOnly: EverfallCharacterSectionSource[] = [];
    for (const source of query.data?.adapters ?? []) {
        const adapterId = progressionSource(source.id);
        if (!adapterId) {
            readOnly.push(source);
            continue;
        }
        editable.push({
            adapterId,
            label: progressionSources[adapterId].label,
            offlineOnly: adapterId !== 'trucking',
            records: rowsOf(source).map((row, index) => ({
                key: `${adapterId}:${typeof row.id === 'number' ? row.id : index}`,
                adapterId,
                row,
                title: rowTitle(adapterId, row),
                fields: progressionFields(adapterId, row),
            })),
        });
    }
    return {
        editable,
        readOnly,
        loading: !query.data && !query.error,
        error: query.error,
        canEdit: can('EditCharacterProgression'),
        /** Whether the game would refuse an edit of this source right now. */
        refused: (source: Pick<EditableSource, 'offlineOnly'>) => source.offlineOnly && character.online,
    };
}

/** The figure a source leads with. */
export function headline(source: EditableSource) {
    const record = source.records[0];
    if (!record) return 'No Record';
    const value = (key: string) => record.fields.find((field) => field.key === key)?.value;
    switch (source.adapterId) {
        case 'skills': {
            const top = [...record.fields].sort((a, b) => b.value - a.value)[0];
            return top ? `${fieldLabel(top)} ${top.value.toFixed(0)}` : 'No Skills';
        }
        case 'racing': return `${numberFormatter.format(value('mmr') ?? 0)} MMR`;
        case 'boosting': return `Level ${value('level') ?? 0}`;
        case 'fishing': return `${numberFormatter.format(value('totalFishCaught') ?? 0)} Caught`;
        case 'fishing-skills': return `${numberFormatter.format(value('xp') ?? 0)} XP`;
        case 'mining': return `Level ${value('level') ?? 0}`;
        case 'trucking': return `${numberFormatter.format(value('reputation') ?? 0)} Reputation`;
        case 'prison': return formatField('prison', 'jailtime', value('jailtime') ?? 0);
        case 'drug-progression': return `${source.records.length} ${source.records.length === 1 ? 'Type' : 'Types'}`;
    }
}

/** Inputs for a record, prefilled with the saved values. */
export function initialInputs(record: ProgressionRecord) {
    return Object.fromEntries(record.fields.map((field) => [field.key, String(field.value)]));
}

/** The typed value when it parses, for previews. */
export function typedValue(field: ProgressionEditField, input: string | undefined) {
    return progressionNumber(input ?? '', field);
}

export const refusalText = 'The character must be offline to edit this progression.';
