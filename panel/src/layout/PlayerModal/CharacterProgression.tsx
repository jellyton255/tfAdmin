import { useState } from "react";
import { LockIcon, PencilIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import GenericSpinner from "@/components/GenericSpinner";
import { IconTile } from "@/components/IconTile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { submitProgression, useCharacterAction } from "./CharacterActions";
import { formatValue, keyLabel } from "./CharacterSections";
import { ConfirmFooter, numberFormatter, OfflineOnly, ReasonField, SectionNote, type DirectionProps } from "./CharacterDirections.shared";
import {
    fieldLabel, fieldUnit, formatField, headline, initialInputs, readOnlyIcon, refusalText, sourceMeta, typedValue, useProgression,
    type EditableSource, type ProgressionRecord,
} from "./CharacterProgression.shared";


/*
 * Progression: a rail of sources and one pane for the chosen source. Skills read as
 * meters and the other sources as figures; Edit turns that same pane into inputs that preview the
 * new value beside the old one, with the reason and save under it.
 */

export default function CharacterProgression({ character, can }: DirectionProps) {
    const progression = useProgression(character, can);
    const [selected, setSelected] = useState<string | null>(null);

    if (progression.loading) return <div className="py-8"><GenericSpinner msg="Loading Progression..." /></div>;
    const current = progression.editable.find((source) => source.adapterId === selected) ?? progression.editable[0];
    const readOnly = progression.readOnly.find((source) => source.id === selected);

    return (
        <div className="grid min-h-[28rem] grid-cols-[16rem_1fr]">
            <nav className="flex flex-col gap-0.5 border-r bg-background/40 p-2">
                {progression.editable.map((source) => {
                    const meta = sourceMeta[source.adapterId];
                    const active = !readOnly && current?.adapterId === source.adapterId;
                    return (
                        <button
                            key={source.adapterId}
                            type="button"
                            onClick={() => setSelected(source.adapterId)}
                            className={cn('flex items-center gap-2.5 rounded-md px-2 py-1.5 text-left', active ? 'bg-card shadow-sm ring-1 ring-border' : 'hover:bg-muted/40')}
                        >
                            <IconTile tone={meta.tone} size="sm">{meta.icon}</IconTile>
                            <span className="min-w-0 grow">
                                <span className="block truncate text-sm font-medium">{source.label}</span>
                                <span className="block truncate text-xs text-muted-foreground">{headline(source)}</span>
                            </span>
                            {progression.refused(source) && <LockIcon aria-label="Offline Only" className="size-3.5 shrink-0 text-warning-inline" />}
                        </button>
                    );
                })}
                <h4 className="px-2 pb-1 pt-3 text-xs font-semibold text-muted-foreground">Appearance and Records</h4>
                {progression.readOnly.map((source) => (
                    <button
                        key={source.id}
                        type="button"
                        onClick={() => setSelected(source.id)}
                        className={cn('flex items-center justify-between rounded-md px-2 py-1 text-left text-sm', readOnly?.id === source.id ? 'bg-card ring-1 ring-border' : 'text-muted-foreground hover:bg-muted/40')}
                    >
                        <span className="truncate">{source.label}</span>
                        <span className="tabular-nums">{source.count}</span>
                    </button>
                ))}
            </nav>
            <div className="min-w-0">
                {readOnly ? (
                    <ReadOnlyPane source={readOnly} />
                ) : current ? (
                    <SourcePane
                        key={current.adapterId}
                        character={character}
                        source={current}
                        canEdit={progression.canEdit}
                        refused={progression.refused(current)}
                    />
                ) : (
                    <p className="py-10 text-center text-sm text-muted-foreground">No progression.</p>
                )}
            </div>
        </div>
    );
}

function SourcePane({ character, source, canEdit, refused }: {
    character: DirectionProps['character'];
    source: EditableSource;
    canEdit: boolean;
    refused: boolean;
}) {
    const [recordKey, setRecordKey] = useState(source.records[0]?.key ?? '');
    const record = source.records.find((entry) => entry.key === recordKey) ?? source.records[0];
    const meta = sourceMeta[source.adapterId];
    return (
        <div className="flex h-full flex-col">
            <header className="flex items-center gap-3 border-b px-5 py-3.5">
                <IconTile tone={meta.tone} size="lg">{meta.icon}</IconTile>
                <div className="min-w-0 grow">
                    <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold">{source.label}</h3>
                        {source.offlineOnly && character.online && <OfflineOnly />}
                    </div>
                    <p className="text-sm text-muted-foreground">{headline(source)}</p>
                </div>
            </header>
            {source.records.length > 1 && (
                <div className="flex gap-1 border-b px-5 py-2">
                    {source.records.map((entry) => (
                        <button
                            key={entry.key}
                            type="button"
                            aria-pressed={entry.key === record?.key}
                            onClick={() => setRecordKey(entry.key)}
                            className={cn('rounded-md px-2.5 py-1 text-sm', entry.key === record?.key ? 'bg-muted font-medium' : 'text-muted-foreground hover:text-foreground')}
                        >
                            {entry.title ?? `Record ${entry.key}`}
                        </button>
                    ))}
                </div>
            )}
            {record ? (
                <RecordEditor key={record.key} character={character} record={record} canEdit={canEdit} refused={refused} />
            ) : (
                <p className="py-10 text-center text-sm text-muted-foreground">No {source.label.toLowerCase()} record.</p>
            )}
        </div>
    );
}

function RecordEditor({ character, record, canEdit, refused }: {
    character: DirectionProps['character'];
    record: ProgressionRecord;
    canEdit: boolean;
    refused: boolean;
}) {
    const [editing, setEditing] = useState(false);
    const [inputs, setInputs] = useState(() => initialInputs(record));
    const [reason, setReason] = useState('');
    const action = useCharacterAction(character.citizenId, () => { setEditing(false); setReason(''); });
    const changed = record.fields.filter((field) => inputs[field.key] !== String(field.value));
    const skills = record.adapterId === 'skills';
    const set = (key: string) => (value: string) => setInputs((current) => ({ ...current, [key]: value }));

    return (
        <div className="flex grow flex-col">
            <div className="flex items-center justify-between px-5 pb-1 pt-3">
                <h4 className="text-xs font-semibold text-muted-foreground">{skills ? 'Skill Levels' : 'Figures'}</h4>
                {canEdit && !editing && (
                    <Button size="xs" variant="outline-muted" className="gap-1.5" disabled={refused} onClick={() => setEditing(true)}>
                        <PencilIcon className="size-3.5" /> Edit
                    </Button>
                )}
            </div>
            {refused && <div className="px-5 pb-2"><SectionNote tone="warning">{refusalText}</SectionNote></div>}
            {skills ? (
                <ul className="grid grid-cols-2 gap-x-6 px-5 pb-4">
                    {record.fields.map((field) => {
                        const typed = typedValue(field, inputs[field.key]);
                        const shown = editing && typed !== null ? typed : field.value;
                        const moved = editing && typed !== null && typed !== field.value;
                        return (
                            <li key={field.key} className="grid grid-cols-[8rem_1fr_4.5rem] items-center gap-3 border-b py-1.5">
                                <span className="truncate text-sm">{fieldLabel(field)}</span>
                                <span className="relative h-2 rounded-full bg-muted/60">
                                    <span className="absolute inset-y-0 left-0 rounded-full bg-accent/40" style={{ width: `${Math.min(100, field.value)}%` }} />
                                    <span className={cn('absolute inset-y-0 left-0 rounded-full', moved ? 'bg-warning' : 'bg-accent')} style={{ width: `${Math.min(100, shown)}%` }} />
                                </span>
                                {editing ? (
                                    <Input
                                        aria-label={fieldLabel(field)}
                                        inputMode="decimal"
                                        className={cn('h-7 px-2 text-right tabular-nums', moved && 'border-warning/60 text-warning-inline')}
                                        value={inputs[field.key] ?? ''}
                                        onChange={(event) => set(field.key)(event.target.value)}
                                    />
                                ) : (
                                    <span className="text-right text-sm font-semibold tabular-nums">{field.value.toFixed(1)}</span>
                                )}
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <dl className="grid grid-cols-3 border-t [&>div]:border-b [&>div]:border-r [&>div:nth-child(3n)]:border-r-0">
                    {record.fields.map((field) => {
                        const typed = typedValue(field, inputs[field.key]);
                        const moved = editing && inputs[field.key] !== String(field.value);
                        const unit = fieldUnit(record.adapterId, field.key);
                        return (
                            <div key={field.key} className={cn('bg-card px-5 py-3', moved && 'bg-warning/5')}>
                                <dt className="text-xs text-muted-foreground">{field.label}{editing && unit && ` (${unit})`}</dt>
                                {editing ? (
                                    <>
                                        <Input
                                            aria-label={field.label}
                                            inputMode="decimal"
                                            className={cn('mt-1 h-8 tabular-nums', moved && 'border-warning/60')}
                                            value={inputs[field.key] ?? ''}
                                            onChange={(event) => set(field.key)(event.target.value)}
                                        />
                                        {moved && (
                                            <dd className="mt-1 text-xs tabular-nums text-muted-foreground">
                                                {formatField(record.adapterId, field.key, field.value)} to{' '}
                                                <span className={typed === null ? 'text-destructive-inline' : 'text-warning-inline'}>
                                                    {typed === null ? 'Invalid' : formatField(record.adapterId, field.key, typed)}
                                                </span>
                                            </dd>
                                        )}
                                    </>
                                ) : (
                                    <dd className="mt-0.5 text-lg font-semibold tabular-nums">{formatField(record.adapterId, field.key, field.value)}</dd>
                                )}
                            </div>
                        );
                    })}
                    <Derived record={record} />
                </dl>
            )}
            {editing && (
                <div className="mt-auto grid gap-3 border-t bg-background/40 px-5 py-4">
                    <p className="text-sm">
                        {changed.length ? `${changed.length} ${changed.length === 1 ? 'value' : 'values'} changed` : 'No changes yet'}
                    </p>
                    <ReasonField value={reason} onChange={setReason} max={record.adapterId === 'trucking' ? 100 : 240} />
                    <ConfirmFooter
                        action={action}
                        label="Save Progression"
                        onCancel={() => { setEditing(false); setInputs(initialInputs(record)); action.setError(null); }}
                        onConfirm={() => submitProgression(action, record.adapterId, record.row, inputs, reason)}
                    />
                </div>
            )}
        </div>
    );
}

/** Read-only figures that explain the editable ones. */
function Derived({ record }: { record: ProgressionRecord }) {
    const value = (key: string) => record.row[key];
    const cells: [string, string][] = [];
    if (record.adapterId === 'racing' && typeof value('wins') === 'number' && typeof value('completed') === 'number') {
        const completed = Number(value('completed'));
        cells.push(['Win Rate', completed ? `${Math.round((Number(value('wins')) / completed) * 100)}%` : '—']);
    }
    if (record.adapterId === 'fishing' && typeof value('biggestFishName') === 'string') cells.push(['Biggest Fish', String(value('biggestFishName'))]);
    if (record.adapterId === 'trucking') {
        if (typeof value('cdlClass') === 'string') cells.push(['CDL Class', String(value('cdlClass'))]);
        if (typeof value('completedTrips') === 'number') cells.push(['Trips', `${numberFormatter.format(Number(value('completedTrips')))} done, ${value('failedTrips')} failed`]);
    }
    return cells.map(([label, text]) => (
        <div key={label} className="bg-background/40 px-5 py-3">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 text-lg font-semibold text-muted-foreground">{text}</dd>
        </div>
    ));
}

function ReadOnlyPane({ source }: { source: { label: string; count: number; rows: Record<string, unknown>[] } }) {
    const rows = Array.isArray(source.rows) ? source.rows : [];
    const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))].filter((key) => key !== 'citizenid' && key !== 'identifier');
    return (
        <div>
            <header className="flex items-center gap-3 border-b px-5 py-3.5">
                <IconTile size="lg">{readOnlyIcon}</IconTile>
                <h3 className="grow text-base font-semibold">{source.label} <span className="font-normal tabular-nums text-muted-foreground">{source.count}</span></h3>
            </header>
            {rows.length ? (
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead><tr>{columns.map((key) => <th key={key} className="px-4 py-2 text-left text-xs font-medium text-muted-foreground">{keyLabel(key)}</th>)}</tr></thead>
                        <tbody>
                            {rows.map((row, index) => (
                                <tr key={index}>
                                    {columns.map((key) => <td key={key} className="max-w-56 truncate border-t px-4 py-1.5 tabular-nums">{formatValue(key, row[key])}</td>)}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : <p className="py-10 text-center text-sm text-muted-foreground">None</p>}
        </div>
    );
}
