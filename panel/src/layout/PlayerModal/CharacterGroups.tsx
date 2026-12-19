import { useState } from "react";
import { CheckIcon, PlusIcon, SearchIcon, StarIcon, Trash2Icon } from "lucide-react";
import { cn } from "@/lib/utils";
import GenericSpinner from "@/components/GenericSpinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { EverfallGroup, EverfallGroupType } from "@shared/everfallApiTypes";
import { actionGate, useCharacterAction } from "./CharacterActions";
import {
    ConfirmFooter, dateFormatter, formatDuration, gradeLabel, GroupTile, groupColor, PrimaryTag, ReasonField,
    sendSetGrade, sendUpdateGroup, useGroupCatalog, useMemberships,
    type DirectionProps, type GroupCatalog, type Membership,
} from "./CharacterDirections.shared";


/*
 * Groups: a split view. The list holds the jobs and gangs; the pane shows the chosen
 * one's grade ladder, so a grade change is a click on a rung, and Make Primary and Remove sit on
 * the group they change. Adding picks from the job list first, then a rung.
 */

type Pane =
    | { mode: 'view'; key: string }
    | { mode: 'add' };

export default function CharacterGroups({ character, can, has }: DirectionProps) {
    const catalog = useGroupCatalog(can);
    const { memberships, loading, certifications } = useMemberships(character, catalog);
    const canGrade = actionGate('setGroupGrade', character, can, has) === 'allowed';
    const canUpdate = actionGate('updateGroup', character, can, has) === 'allowed';
    const [pane, setPane] = useState<Pane | null>(null);

    if (loading) return <div className="py-8"><GenericSpinner msg="Loading Groups..." /></div>;
    const selected = pane?.mode === 'view'
        ? memberships.find((entry) => entry.key === pane.key)
        : pane === null ? memberships[0] : undefined;

    return (
        <div className="grid min-h-[26rem] grid-cols-[17rem_1fr]">
            <nav className="flex flex-col border-r bg-background/40 p-2">
                {(['job', 'gang'] as const).map((type) => {
                    const rows = memberships.filter((entry) => entry.type === type);
                    return (
                        <div key={type} className="mb-2">
                            <h4 className="flex items-baseline justify-between px-2 pb-1 pt-1.5 text-xs font-semibold text-muted-foreground">
                                {type === 'job' ? 'Jobs' : 'Gangs'}
                                <span className="tabular-nums">{rows.length}</span>
                            </h4>
                            {!rows.length && <p className="px-2 py-1.5 text-sm text-muted-foreground">None</p>}
                            {rows.map((entry) => (
                                <button
                                    key={entry.key}
                                    type="button"
                                    onClick={() => setPane({ mode: 'view', key: entry.key })}
                                    className={cn(
                                        'flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors',
                                        selected?.key === entry.key ? 'bg-card shadow-sm ring-1 ring-border' : 'hover:bg-muted/40',
                                    )}
                                >
                                    <GroupTile type={entry.type} color={entry.color} size="sm" />
                                    <span className="min-w-0 grow">
                                        <span className="block truncate text-sm font-medium">{entry.label}</span>
                                        <span className="block truncate text-xs text-muted-foreground">{gradeLabel(entry)}</span>
                                    </span>
                                    {entry.primary && <StarIcon className="size-3.5 shrink-0 fill-accent text-accent" />}
                                </button>
                            ))}
                        </div>
                    );
                })}
                {canGrade && (
                    <Button
                        size="sm"
                        variant="outline-muted"
                        className={cn('mt-auto gap-1.5', pane?.mode === 'add' && 'border-foreground text-foreground')}
                        onClick={() => setPane({ mode: 'add' })}
                    >
                        <PlusIcon className="size-4" /> Add Job or Gang
                    </Button>
                )}
            </nav>
            <div className="min-w-0">
                {pane?.mode === 'add' ? (
                    <AddPane
                        key="add"
                        character={character}
                        catalog={catalog}
                        held={memberships}
                        onDone={() => setPane(null)}
                    />
                ) : selected ? (
                    <MembershipPane
                        key={selected.key}
                        character={character}
                        membership={selected}
                        primaryOfType={memberships.find((entry) => entry.type === selected.type && entry.primary)}
                        certifications={certifications.filter((row) => row.department === selected.id)}
                        canGrade={canGrade}
                        canUpdate={canUpdate}
                    />
                ) : (
                    <p className="px-6 py-10 text-center text-sm text-muted-foreground">No jobs or gangs.</p>
                )}
            </div>
        </div>
    );
}

type Staged = { kind: 'grade'; grade: number } | { kind: 'primary' } | { kind: 'remove' } | null;

function MembershipPane({ character, membership, primaryOfType, certifications, canGrade, canUpdate }: {
    character: DirectionProps['character'];
    membership: Membership;
    primaryOfType: Membership | undefined;
    certifications: Record<string, unknown>[];
    canGrade: boolean;
    canUpdate: boolean;
}) {
    const [staged, setStaged] = useState<Staged>(null);
    const [reason, setReason] = useState('');
    const [gradeInput, setGradeInput] = useState(String(membership.grade));
    const action = useCharacterAction(character.citizenId, () => { setStaged(null); setReason(''); });
    const typeLabel = membership.type === 'job' ? 'Job' : 'Gang';
    const stagedGrade = staged?.kind === 'grade' ? staged.grade : null;
    const stagedName = stagedGrade === null ? null : membership.grades?.find((entry) => entry.grade === stagedGrade)?.name ?? `Grade ${stagedGrade}`;

    return (
        <div className="flex h-full flex-col">
            <header className="flex items-center gap-3 border-b px-5 py-3.5">
                <GroupTile type={membership.type} color={membership.color} size="lg" />
                <div className="min-w-0 grow">
                    <div className="flex items-center gap-2">
                        <h3 className="truncate text-base font-semibold">{membership.label}</h3>
                        {membership.primary && <PrimaryTag />}
                    </div>
                    <p className="text-sm text-muted-foreground">{typeLabel} {membership.id} at {gradeLabel(membership)}</p>
                </div>
                {canUpdate && !membership.primary && (
                    <Button size="sm" variant="outline-muted" className="gap-1.5" onClick={() => setStaged({ kind: 'primary' })}>
                        <StarIcon className="size-4" /> Make Primary
                    </Button>
                )}
                {canUpdate && (
                    <Button size="sm" variant="ghost-destructive" className="gap-1.5" onClick={() => setStaged({ kind: 'remove' })}>
                        <Trash2Icon className="size-4" /> Remove
                    </Button>
                )}
            </header>

            <div className="grid min-h-0 grow grid-cols-[1fr_15rem]">
                <div className="min-w-0 border-r p-3">
                    <h4 className="px-2 pb-1.5 text-xs font-semibold text-muted-foreground">Grades</h4>
                    {membership.grades ? (
                        <ol className="max-h-80 overflow-y-auto rounded-md border bg-background/40">
                            {[...membership.grades].reverse().map((entry) => {
                                const current = entry.grade === membership.grade;
                                const chosen = entry.grade === stagedGrade;
                                return (
                                    <li key={entry.grade} className="border-t first:border-t-0">
                                        <button
                                            type="button"
                                            disabled={!canGrade || current}
                                            onClick={() => setStaged({ kind: 'grade', grade: entry.grade })}
                                            style={current ? { boxShadow: `inset 3px 0 0 ${membership.color?.color ?? 'currentColor'}` } : undefined}
                                            className={cn(
                                                'flex w-full items-center gap-3 px-3 py-1.5 text-left text-sm transition-colors disabled:cursor-default',
                                                current && 'bg-card font-semibold',
                                                chosen && 'bg-warning/10 text-warning-inline',
                                                !current && !chosen && 'hover:bg-muted/40',
                                            )}
                                        >
                                            <span className="w-6 text-right tabular-nums text-muted-foreground">{entry.grade}</span>
                                            <span className="grow truncate">{entry.name}</span>
                                            {current && <span className="text-xs font-medium text-muted-foreground">Current</span>}
                                            {chosen && <CheckIcon className="size-4" />}
                                        </button>
                                    </li>
                                );
                            })}
                        </ol>
                    ) : (
                        <div className="flex items-center gap-2 px-2">
                            <Input className="w-24" inputMode="numeric" aria-label="Grade" value={gradeInput} onChange={(event) => setGradeInput(event.target.value)} />
                            <Button size="sm" variant="outline-muted" disabled={!canGrade} onClick={() => setStaged({ kind: 'grade', grade: Number(gradeInput) })}>
                                Set Grade
                            </Button>
                        </div>
                    )}
                </div>
                <dl className="space-y-3 p-4 text-sm">
                    <Fact label="Time on Duty" value={membership.totalSeconds === null ? 'None' : formatDuration(membership.totalSeconds)} />
                    <Fact label="Last Clock-Out" value={membership.lastClockout === null ? 'Never' : dateFormatter.format(membership.lastClockout)} />
                    {membership.type === 'job' && (
                        <div>
                            <dt className="text-xs text-muted-foreground">Certifications</dt>
                            <dd className="mt-1 flex flex-wrap gap-1">
                                {certifications.length ? certifications.map((row) => (
                                    <span key={String(row.id)} title={String(row.name)} className="rounded border bg-muted/40 px-1.5 text-xs font-semibold">
                                        {String(row.abbreviation)}
                                    </span>
                                )) : <span className="text-muted-foreground">None</span>}
                            </dd>
                        </div>
                    )}
                </dl>
            </div>

            {staged && (
                <div className={cn('grid gap-3 border-t px-5 py-4', staged.kind === 'remove' ? 'bg-destructive/5' : 'bg-background/40')}>
                    {staged.kind === 'grade' && (
                        <ChangeLine from={gradeLabel(membership)} to={stagedName ?? ''} label="Grade" />
                    )}
                    {staged.kind === 'primary' && (
                        <ChangeLine from={primaryOfType?.label ?? 'None'} to={membership.label} label={`Primary ${typeLabel}`} />
                    )}
                    {staged.kind === 'remove' && (
                        <p className="text-sm">
                            Remove <span className="font-semibold">{character.fullName}</span> from <span className="font-semibold">{membership.label}</span> at {gradeLabel(membership)}
                            {membership.primary && <span className="text-destructive-inline">, their primary {typeLabel.toLowerCase()}</span>}.
                        </p>
                    )}
                    <ReasonField value={reason} onChange={setReason} />
                    <ConfirmFooter
                        action={action}
                        label={staged.kind === 'grade' ? 'Set Grade' : staged.kind === 'primary' ? 'Make Primary' : 'Remove'}
                        tone={staged.kind === 'remove' ? 'destructive' : 'default'}
                        onCancel={() => { setStaged(null); action.setError(null); }}
                        onConfirm={() => staged.kind === 'grade'
                            ? sendSetGrade(action, membership.type, membership.id, staged.grade, reason)
                            : sendUpdateGroup(action, membership, staged.kind, reason)}
                    />
                </div>
            )}
        </div>
    );
}

function Fact({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
        </div>
    );
}

function ChangeLine({ label, from, to }: { label: string; from: string; to: string }) {
    return (
        <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">{label}</span>
            <span className="rounded border bg-muted/40 px-2 py-0.5 text-muted-foreground line-through decoration-muted-foreground/60">{from}</span>
            <span className="text-muted-foreground">to</span>
            <span className="rounded border border-warning/40 bg-warning/10 px-2 py-0.5 font-semibold text-warning-inline">{to}</span>
        </div>
    );
}

function AddPane({ character, catalog, held, onDone }: {
    character: DirectionProps['character'];
    catalog: GroupCatalog;
    held: Membership[];
    onDone: () => void;
}) {
    const [type, setType] = useState<EverfallGroupType>('job');
    const [search, setSearch] = useState('');
    const [group, setGroup] = useState<EverfallGroup | null>(null);
    const [manual, setManual] = useState({ id: '', grade: '0' });
    const [grade, setGrade] = useState(0);
    const [reason, setReason] = useState('');
    const action = useCharacterAction(character.citizenId, onDone);
    const needle = search.trim().toLowerCase();
    const options = catalog.list(type).filter((entry) => !held.some((membership) => membership.key === `${type}:${entry.id}`)
        && (!needle || entry.label.toLowerCase().includes(needle) || entry.id.includes(needle)));

    return (
        <div className="flex h-full flex-col">
            <header className="flex items-center gap-3 border-b px-5 py-3.5">
                <h3 className="grow text-base font-semibold">Add Job or Gang</h3>
                <div className="flex rounded-md border p-0.5">
                    {(['job', 'gang'] as const).map((entry) => (
                        <button
                            key={entry}
                            type="button"
                            aria-pressed={type === entry}
                            onClick={() => { setType(entry); setGroup(null); }}
                            className={cn('rounded px-3 py-1 text-sm', type === entry ? 'bg-muted font-medium' : 'text-muted-foreground hover:text-foreground')}
                        >
                            {entry === 'job' ? 'Job' : 'Gang'}
                        </button>
                    ))}
                </div>
            </header>
            {catalog.ready ? (
                <div className="grid min-h-0 grow grid-cols-[1fr_1fr]">
                    <div className="flex min-w-0 flex-col border-r p-3">
                        <div className="relative mb-2">
                            <SearchIcon className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                            <Input className="pl-8" placeholder="Search" value={search} onChange={(event) => setSearch(event.target.value)} />
                        </div>
                        <ul className="max-h-80 overflow-y-auto rounded-md border bg-background/40">
                            {options.map((entry) => (
                                <li key={entry.id} className="border-t first:border-t-0">
                                    <button
                                        type="button"
                                        onClick={() => { setGroup(entry); setGrade(entry.grades[0]?.grade ?? 0); }}
                                        className={cn('flex w-full items-center gap-2.5 px-3 py-1.5 text-left', group?.id === entry.id ? 'bg-card' : 'hover:bg-muted/40')}
                                    >
                                        <GroupTile type={type} color={groupColor(type, entry.color)} size="sm" />
                                        <span className="min-w-0 grow truncate text-sm">{entry.label}</span>
                                        <span className="text-xs tabular-nums text-muted-foreground">{entry.members}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className="min-w-0 p-3">
                        {group ? (
                            <>
                                <h4 className="px-2 pb-1.5 text-xs font-semibold text-muted-foreground">Starting Grade in {group.label}</h4>
                                <ol className="max-h-80 overflow-y-auto rounded-md border bg-background/40">
                                    {group.grades.map((entry) => (
                                        <li key={entry.grade} className="border-t first:border-t-0">
                                            <button
                                                type="button"
                                                onClick={() => setGrade(entry.grade)}
                                                className={cn('flex w-full items-center gap-3 px-3 py-1.5 text-left text-sm', entry.grade === grade ? 'bg-warning/10 font-medium text-warning-inline' : 'hover:bg-muted/40')}
                                            >
                                                <span className="w-6 text-right tabular-nums text-muted-foreground">{entry.grade}</span>
                                                <span className="grow truncate">{entry.name}</span>
                                                {entry.grade === grade && <CheckIcon className="size-4" />}
                                            </button>
                                        </li>
                                    ))}
                                </ol>
                            </>
                        ) : (
                            <p className="px-2 py-10 text-center text-sm text-muted-foreground">Choose a {type}.</p>
                        )}
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-[1fr_8rem] gap-3 p-5">
                    <Input aria-label="Name" placeholder="police" value={manual.id} onChange={(event) => setManual({ ...manual, id: event.target.value })} />
                    <Input aria-label="Grade" inputMode="numeric" value={manual.grade} onChange={(event) => setManual({ ...manual, grade: event.target.value })} />
                </div>
            )}
            {(group || !catalog.ready) && (
                <div className="grid gap-3 border-t bg-background/40 px-5 py-4">
                    {group && (
                        <p className="text-sm">
                            Add to <span className="font-semibold">{group.label}</span> as{' '}
                            <span className="font-semibold text-warning-inline">{group.grades.find((entry) => entry.grade === grade)?.name}</span>
                        </p>
                    )}
                    <ReasonField value={reason} onChange={setReason} />
                    <ConfirmFooter
                        action={action}
                        label={`Add ${type === 'job' ? 'Job' : 'Gang'}`}
                        onCancel={onDone}
                        onConfirm={() => group
                            ? sendSetGrade(action, type, group.id, grade, reason)
                            : sendSetGrade(action, type, manual.id, manual.grade, reason)}
                    />
                </div>
            )}
        </div>
    );
}
