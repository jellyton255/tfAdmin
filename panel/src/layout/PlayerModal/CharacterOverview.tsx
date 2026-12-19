import { useId, useState, type ReactNode } from "react";
import { ActivityIcon, CircleUserRoundIcon, GamepadIcon, PencilIcon, TriangleAlertIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { IconTile } from "@/components/IconTile";
import { cn } from "@/lib/utils";
import { jobBadgeStyle } from "@/lib/jobColors";
import type { PlayerCharacter } from "@shared/playerApiTypes";
import { useCharacterAction } from "./CharacterActions";
import {
    ageOf, birthLabel, conditionPresets, conditionStats, conditionValue, genderLabel, genderOptions, identityChanges,
    identityOf, identitySchema, liveActions, MeterInput, ReasonField, reasonProblem, useLaunchGate,
    type ConditionStat, type IdentityValues, type LiveAction, type StateKey,
} from "./CharacterSections.kit";
import { Avatar, characterLastSeen, GangBadge, hasGang, Pill } from "./parts";


/*
 * Overview: identity, condition and the live session as three panels on the
 * page. Every action edits the panel that shows its data, in place, and lists what will change above
 * its confirm button.
 */


function PanelTitle({ icon, tone, title, children }: { icon: ReactNode; tone: 'info' | 'success' | 'warning'; title: string; children?: ReactNode }) {
    return (
        <div className="flex min-h-12 items-center gap-2.5 border-b px-4 py-2">
            <IconTile tone={tone} size="sm">{icon}</IconTile>
            <h3 className="grow text-sm font-semibold">{title}</h3>
            {children}
        </div>
    );
}

function Fact({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
    return (
        <div className={cn('min-w-0', className)}>
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="mt-0.5 truncate text-sm font-medium">{children}</div>
        </div>
    );
}

//MARK: Identity
function IdentityPanel({ character, allowed }: { character: PlayerCharacter; allowed: boolean }) {
    const [values, setValues] = useState<IdentityValues | null>(null);
    const [reason, setReason] = useState('');
    const action = useCharacterAction(character.citizenId, () => setValues(null));
    const before = identityOf(character);
    const age = ageOf(character.dateOfBirth ?? '');
    const firstId = useId();
    const lastId = useId();
    const birthId = useId();

    function set(field: keyof IdentityValues) {
        return (value: string) => values && setValues({ ...values, [field]: value });
    }
    function save() {
        if (!values) return;
        const parsed = identitySchema.safeParse(values);
        const problem = parsed.success ? reasonProblem(reason) : parsed.error.issues[0]?.message ?? 'Check the form.';
        if (problem || !parsed.success) return action.setError(problem);
        action.submit({
            kind: 'editIdentity',
            firstName: parsed.data.firstName,
            lastName: parsed.data.lastName,
            dateOfBirth: parsed.data.dateOfBirth,
            gender: Number(parsed.data.gender),
        }, reason.trim());
    }

    const changes = values ? identityChanges(before, values) : [];
    return (
        <section className="rounded-lg border bg-card">
            <PanelTitle icon={<CircleUserRoundIcon />} tone="info" title="Identity">
                {allowed && !values && (
                    <Button size="xs" variant="outline-muted" className="gap-1.5" onClick={() => { setValues(before); setReason(''); action.setError(null); }}>
                        <PencilIcon className="size-3.5" /> Edit Identity
                    </Button>
                )}
            </PanelTitle>
            {!values ? (
                <div className="grid grid-cols-2 gap-x-6 gap-y-3 p-4">
                    <Fact label="First Name">{character.firstName ?? 'Not Set'}</Fact>
                    <Fact label="Last Name">{character.lastName ?? 'Not Set'}</Fact>
                    <Fact label="Date of Birth">
                        {birthLabel(before.dateOfBirth)}
                        {age !== null && <span className="ml-1.5 font-normal text-muted-foreground">Age {age}</span>}
                    </Fact>
                    <Fact label="Gender">{genderLabel(before.gender)}</Fact>
                    <Fact label="Citizen ID"><span className="tabular-nums">{character.citizenId}</span></Fact>
                    <Fact label="Slot">{character.slot ?? 'None'}</Fact>
                </div>
            ) : (
                <form className="grid gap-4 p-4" onSubmit={(event) => { event.preventDefault(); if (!action.pending) save(); }}>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="grid gap-1.5">
                            <Label htmlFor={firstId}>First Name</Label>
                            <Input id={firstId} autoComplete="off" maxLength={30} value={values.firstName} onChange={(event) => set('firstName')(event.target.value)} />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor={lastId}>Last Name</Label>
                            <Input id={lastId} autoComplete="off" maxLength={30} value={values.lastName} onChange={(event) => set('lastName')(event.target.value)} />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor={birthId}>Date of Birth</Label>
                            <Input id={birthId} type="date" value={values.dateOfBirth} onChange={(event) => set('dateOfBirth')(event.target.value)} />
                        </div>
                        <div className="grid gap-1.5">
                            <span className="text-sm font-medium leading-none">Gender</span>
                            <div className="grid h-10 grid-cols-2 rounded-md border bg-background p-0.5">
                                {genderOptions.map((option) => (
                                    <button
                                        key={option.value}
                                        type="button"
                                        aria-pressed={values.gender === option.value}
                                        onClick={() => set('gender')(option.value)}
                                        className={cn(
                                            'rounded-[5px] text-sm transition-colors',
                                            values.gender === option.value ? 'bg-secondary font-medium text-secondary-foreground' : 'text-muted-foreground hover:text-foreground',
                                        )}
                                    >
                                        {option.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                    <div className="rounded-md border bg-muted/30">
                        {changes.length ? changes.map((change) => (
                            <div key={change.field} className="grid grid-cols-[7.5rem_1fr] items-baseline gap-3 border-t px-3 py-2 text-sm first:border-t-0">
                                <span className="text-muted-foreground">{change.label}</span>
                                <span className="min-w-0 truncate">
                                    <span className="text-muted-foreground line-through">{change.before}</span>
                                    <span className="ml-2 font-medium text-info-inline">{change.after}</span>
                                </span>
                            </div>
                        )) : <p className="px-3 py-2 text-sm text-muted-foreground">No changes yet.</p>}
                    </div>
                    <ReasonField value={reason} onChange={setReason} />
                    {action.error && <p className="text-sm text-destructive-inline">{action.error}</p>}
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="ghost-muted" onClick={() => setValues(null)}>Cancel</Button>
                        <Button type="submit" disabled={action.pending || !changes.length}>
                            {action.pending ? 'Saving...' : 'Save Identity'}
                        </Button>
                    </div>
                </form>
            )}
        </section>
    );
}

//MARK: Condition
function ConditionRow({ stat, open, allowed, onOpen, onClose, citizenId }: {
    stat: ConditionStat;
    open: boolean;
    allowed: boolean;
    onOpen: () => void;
    onClose: () => void;
    citizenId: string;
}) {
    const [text, setText] = useState('');
    const [reason, setReason] = useState('');
    const action = useCharacterAction(citizenId, onClose);
    const read = text ? conditionValue(stat, text) : null;
    const value = read && 'value' in read ? read.value : null;

    function submit() {
        const problem = !read ? `Choose a ${stat.label.toLowerCase()} value.` : 'error' in read ? read.error : reasonProblem(reason);
        if (problem || value === null) return action.setError(problem);
        action.submit({ kind: 'editState', key: stat.key, value }, reason.trim());
    }

    return (
        <div className={cn('border-t first:border-t-0', open && 'bg-muted/25')}>
            <div className="grid grid-cols-[1.75rem_5rem_1fr_5.5rem] items-center gap-3 px-4 py-2.5">
                <IconTile tone={stat.tone} size="sm">{stat.icon}</IconTile>
                <span className="text-sm font-medium">{stat.label}</span>
                <MeterInput
                    stat={stat}
                    value={open ? value : null}
                    onChange={(next) => { if (!open) onOpen(); setText(String(next)); }}
                    className={cn(!allowed && 'pointer-events-none')}
                />
                <span className="text-right text-sm tabular-nums">
                    {open && value !== null
                        ? <span className="font-semibold">{value}<span className="font-normal text-muted-foreground"> / {stat.max}</span></span>
                        : allowed
                            ? <Button size="xs" variant="ghost-muted" aria-label={`Set ${stat.label}`} onClick={onOpen}>Set</Button>
                            : <span className="text-muted-foreground">0 to {stat.max}</span>}
                </span>
            </div>
            {open && (
                <form className="grid gap-3 px-4 pb-4 pl-[3.75rem]" onSubmit={(event) => { event.preventDefault(); if (!action.pending) submit(); }}>
                    <div className="flex flex-wrap items-center gap-2">
                        {conditionPresets(stat).map((preset) => (
                            <Button key={preset.label} type="button" size="xs" variant={value === preset.value ? 'secondary' : 'outline-muted'} onClick={() => setText(String(preset.value))}>
                                {preset.label}
                            </Button>
                        ))}
                        <Input
                            aria-label={`${stat.label} Value`}
                            inputMode="numeric"
                            className="ml-auto h-7 w-20 text-right tabular-nums"
                            value={text}
                            onChange={(event) => setText(event.target.value)}
                        />
                    </div>
                    <ReasonField value={reason} onChange={setReason} />
                    {action.error && <p className="text-sm text-destructive-inline">{action.error}</p>}
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="ghost-muted" onClick={onClose}>Cancel</Button>
                        <Button type="submit" disabled={action.pending}>
                            {action.pending ? 'Setting...' : value === null ? `Set ${stat.label}` : `Set ${stat.label} to ${value}`}
                        </Button>
                    </div>
                </form>
            )}
        </div>
    );
}

function ConditionPanel({ character, allowed }: { character: PlayerCharacter; allowed: boolean }) {
    const [open, setOpen] = useState<StateKey | null>(null);
    return (
        <section className="rounded-lg border bg-card">
            <PanelTitle icon={<ActivityIcon />} tone="success" title="Condition" />
            {conditionStats.map((stat) => (
                <ConditionRow
                    key={stat.key}
                    stat={stat}
                    open={open === stat.key}
                    allowed={allowed}
                    onOpen={() => setOpen(stat.key)}
                    onClose={() => setOpen(null)}
                    citizenId={character.citizenId}
                />
            ))}
        </section>
    );
}

//MARK: Live session
function LiveRow({ live, character, state, open, onOpen, onClose }: {
    live: LiveAction;
    character: PlayerCharacter;
    state: 'ready' | 'blocked';
    open: boolean;
    onOpen: () => void;
    onClose: () => void;
}) {
    const [reason, setReason] = useState('');
    const action = useCharacterAction(character.citizenId, onClose);
    function submit() {
        const problem = reasonProblem(reason);
        if (problem) return action.setError(problem);
        action.submit({ kind: live.kind }, reason.trim());
    }
    return (
        <div className={cn('border-t first:border-t-0', open && 'bg-muted/25')}>
            <div className="flex items-center gap-3 px-4 py-2.5">
                <IconTile tone={state === 'ready' ? live.tone : 'neutral'} size="sm">{live.icon}</IconTile>
                <div className="min-w-0 grow">
                    <div className={cn('text-sm font-medium', state === 'blocked' && 'text-muted-foreground')}>{live.label}</div>
                    <div className="text-xs text-muted-foreground">{live.resource}</div>
                </div>
                {state === 'ready'
                    ? !open && <Button size="xs" variant="outline-muted" onClick={onOpen}>{live.label === 'Revive' ? 'Revive' : 'Give'}</Button>
                    : <Pill>Offline</Pill>}
            </div>
            {open && (
                <form className="grid gap-3 px-4 pb-4 pl-14" onSubmit={(event) => { event.preventDefault(); if (!action.pending) submit(); }}>
                    <ReasonField value={reason} onChange={setReason} />
                    {action.error && (
                        <p className="flex items-center gap-1.5 text-sm text-destructive-inline">
                            <TriangleAlertIcon className="size-4 shrink-0" /> {action.error}
                        </p>
                    )}
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="ghost-muted" onClick={onClose}>Cancel</Button>
                        <Button type="submit" variant={live.kind === 'revive' ? 'success' : 'default'} disabled={action.pending}>
                            {action.pending ? 'Sending...' : `${live.verb} for ${character.firstName ?? character.fullName}`}
                        </Button>
                    </div>
                </form>
            )}
        </div>
    );
}

function SessionPanel({ character, gate }: { character: PlayerCharacter; gate: ReturnType<typeof useLaunchGate> }) {
    const [open, setOpen] = useState<LiveAction['kind'] | null>(null);
    const shown = liveActions.flatMap((live) => {
        const state = gate(live.kind);
        return state ? [{ live, state }] : [];
    });
    if (!shown.length) return null;
    return (
        <section className="rounded-lg border bg-card">
            <PanelTitle icon={<GamepadIcon />} tone="warning" title="In Game">
                {character.online ? <Pill tone="success">Online</Pill> : <Pill>Last Seen {characterLastSeen(character)}</Pill>}
            </PanelTitle>
            {shown.map(({ live, state }) => (
                <LiveRow
                    key={live.kind}
                    live={live}
                    character={character}
                    state={state}
                    open={open === live.kind}
                    onOpen={() => setOpen(live.kind)}
                    onClose={() => setOpen(null)}
                />
            ))}
        </section>
    );
}

export default function CharacterOverview({ character }: { character: PlayerCharacter }) {
    const gate = useLaunchGate(character);
    const jobStyle = jobBadgeStyle(character.jobColor);
    return (
        <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
                <Avatar name={character.fullName} online={character.online} className="size-11 text-sm" />
                <div className="min-w-0 grow">
                    <h2 className="truncate text-xl font-bold tracking-tight">{character.fullName}</h2>
                    <div className="flex flex-wrap items-center gap-1.5 text-sm">
                        {character.jobLabel && (
                            <span style={jobStyle} className={cn('inline-flex h-5 items-center gap-1 rounded px-1.5 text-xs font-semibold', !jobStyle && 'bg-muted text-muted-foreground')}>
                                {character.jobLabel}{character.jobGrade && <span className="font-medium opacity-80">{character.jobGrade}</span>}
                            </span>
                        )}
                        {hasGang(character) && <GangBadge character={character} />}
                        <span className="text-muted-foreground">{character.vehicleCount ?? 0} Vehicles</span>
                    </div>
                </div>
            </div>
            <div className="grid items-start gap-3 lg:grid-cols-2">
                <div className="grid gap-3">
                    <IdentityPanel character={character} allowed={gate('editIdentity') === 'ready'} />
                    <SessionPanel character={character} gate={gate} />
                </div>
                {gate('editState') !== null && <ConditionPanel character={character} allowed={gate('editState') === 'ready'} />}
            </div>
        </div>
    );
}
