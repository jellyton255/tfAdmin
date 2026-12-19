import { useState } from "react";
import {
    AlertTriangleIcon, BriefcaseIcon, CreditCardIcon, LayersIcon, Loader2Icon, PlusIcon, SearchIcon, ShieldIcon, Trash2Icon, UsersIcon,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { IconTile } from "@/components/IconTile";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { jobBadgeStyle } from "@/lib/jobColors";
import { cn } from "@/lib/utils";
import type { EverfallGroup, EverfallGroupType } from "@shared/everfallApiTypes";
import {
    CARD_LOGO_MAX, CARD_TITLE_MAX, errorText, groupInitials, groupsOf, JobCardPreview, numberFormatter,
    useGroupMembers, useGroupsPage, useJobCard, useRemovedJobs,
} from "./useGroups";


type Tab = 'members' | 'grades' | 'card';
type PageAccess = ReturnType<typeof useGroupsPage>;

function Loading() {
    return (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
            <Loader2Icon className="mr-2 size-5 animate-spin" /> Loading...
        </div>
    );
}

function TypeSwitch({ value, onChange }: { value: EverfallGroupType; onChange: (value: EverfallGroupType) => void }) {
    return (
        <div className="grid grid-cols-2 gap-1 rounded-md border bg-muted/40 p-1">
            {(['job', 'gang'] as const).map((type) => (
                <button
                    key={type}
                    type="button"
                    aria-pressed={value === type}
                    onClick={() => onChange(type)}
                    className={cn(
                        'flex h-7 items-center justify-center gap-1.5 rounded text-xs font-medium',
                        value === type ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                    )}
                >
                    {type === 'job' ? <BriefcaseIcon className="size-3.5" /> : <ShieldIcon className="size-3.5" />}
                    {type === 'job' ? 'Jobs' : 'Gangs'}
                </button>
            ))}
        </div>
    );
}

function RemovedJobs({ onChanged }: { onChanged: () => void }) {
    const removed = useRemovedJobs(true, onChanged);
    if (!removed.jobs.length) return null;
    return (
        <div className="border-t border-warning/30 bg-warning/5 p-2">
            <div className="flex items-center gap-2 px-1 pb-1.5 text-xs font-semibold text-warning-inline">
                <AlertTriangleIcon className="size-3.5" /> Removed Jobs Still Held
            </div>
            {removed.jobs.map((job) => (
                <div key={job.name} className="flex items-center gap-2 rounded px-1 py-1 text-sm">
                    <span className="grow truncate font-mono text-xs">{job.name}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">{numberFormatter.format(job.members)}</span>
                    <Button size="inline" variant="outline-destructive" onClick={() => removed.cleanUp(job)}>Clean Up</Button>
                </div>
            ))}
        </div>
    );
}

function MembersTab({ groupType, group, canManage, onChanged }: {
    groupType: EverfallGroupType;
    group: EverfallGroup;
    canManage: boolean;
    onChanged: () => void;
}) {
    const [page, setPage] = useState(1);
    const members = useGroupMembers(groupType, group, page, onChanged);
    if (members.query.error) return <p className="p-4 text-sm text-destructive-inline">{errorText(members.query.error)}</p>;
    if (!members.query.data) return <Loading />;
    return (<>
        <div className="min-h-0 grow overflow-y-auto">
            <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-card">
                    <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="px-4 py-2 font-medium">Character</th>
                        <th className="px-4 py-2 font-medium">Citizen ID</th>
                        <th className="px-4 py-2 font-medium">Grade</th>
                        {canManage && <th className="w-10" />}
                    </tr>
                </thead>
                <tbody>
                    {members.rows.map((member) => (
                        <tr key={member.citizenId} className="border-b last:border-b-0 hover:bg-muted/30">
                            <td className="px-4 py-1.5">
                                <span className="flex items-center gap-2 font-medium">
                                    <span className={cn('size-2 shrink-0 rounded-full', member.online ? 'bg-success' : 'bg-muted-foreground/30')} />
                                    {member.fullName}
                                </span>
                            </td>
                            <td className="px-4 py-1.5 font-mono text-xs text-muted-foreground">{member.citizenId}</td>
                            <td className="px-4 py-1">
                                {canManage ? (
                                    <Select value={String(member.grade)} onValueChange={(value) => members.setGrade(member, Number(value))}>
                                        <SelectTrigger className="h-8 w-48"><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            {members.grades.map((grade) => (
                                                <SelectItem key={grade.grade} value={String(grade.grade)}>{grade.name}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                ) : members.gradeName(member.grade)}
                            </td>
                            {canManage && (
                                <td className="pr-2 text-right">
                                    <Button size="icon" variant="ghost-destructive" className="size-8" aria-label={`Remove ${member.fullName}`} onClick={() => members.remove(member)}>
                                        <Trash2Icon className="size-4" />
                                    </Button>
                                </td>
                            )}
                        </tr>
                    ))}
                    {!members.rows.length && (
                        <tr><td colSpan={4} className="py-10 text-center text-muted-foreground">This group has no members.</td></tr>
                    )}
                </tbody>
            </table>
        </div>
        <div className="flex items-center gap-2 border-t px-4 py-2 text-sm">
            {canManage && members.grades.length > 0 && (
                <Button size="sm" variant="secondary" onClick={members.add}><PlusIcon className="mr-1 size-4" /> Add Member</Button>
            )}
            <span className="ml-auto text-muted-foreground">Page {page}</span>
            <Button size="sm" variant="outline-muted" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <Button size="sm" variant="outline-muted" disabled={!members.hasMore} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
    </>);
}

function GradesTab({ group }: { group: EverfallGroup }) {
    const grades = [...Object.values(group.grades)].reverse();
    return (
        <ol className="min-h-0 grow overflow-y-auto p-2">
            {grades.map((grade, index) => (
                <li key={grade.grade} className="flex items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted/30">
                    <span className="w-8 text-right text-xs tabular-nums text-muted-foreground">{grade.grade}</span>
                    <span className="font-medium">{grade.name}</span>
                    {index === 0 && <span className="text-xs text-accent">Top Grade</span>}
                </li>
            ))}
        </ol>
    );
}

function CardTab({ group }: { group: EverfallGroup }) {
    const card = useJobCard(group, true);
    if (card.query.error) return <p className="p-4 text-sm text-destructive-inline">{errorText(card.query.error)}</p>;
    if (!card.query.data) return <Loading />;
    return (
        <div className="grid grow content-start gap-6 p-4 lg:grid-cols-[1fr_20rem]">
            <form
                className="grid content-start gap-4"
                onSubmit={(event) => { event.preventDefault(); card.save(); }}
            >
                <div className="grid gap-1.5">
                    <Label htmlFor="card-title">Title</Label>
                    <Input id="card-title" maxLength={CARD_TITLE_MAX} placeholder={group.label} value={card.title} onChange={(event) => card.setTitle(event.target.value)} />
                </div>
                <div className="grid gap-1.5">
                    <Label htmlFor="card-logo">Logo URL</Label>
                    <Input
                        id="card-logo"
                        maxLength={CARD_LOGO_MAX}
                        placeholder="https://"
                        value={card.logoUrl}
                        className={cn(!card.logoValid && 'border-destructive')}
                        onChange={(event) => card.setLogoUrl(event.target.value)}
                    />
                    {!card.logoValid && <p className="text-xs text-destructive-inline">The logo must be an https:// link.</p>}
                </div>
                <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={!card.dirty || !card.logoValid}>Save Card</Button>
                    <Button type="button" size="sm" variant="outline-muted" disabled={!card.dirty} onClick={card.reset}>Discard</Button>
                </div>
            </form>
            <div className="grid content-start gap-2">
                <span className="text-xs text-muted-foreground">{card.hasTemplate ? 'Preview' : 'No Saved Card'}</span>
                <JobCardPreview group={group} title={card.title} logoUrl={card.logoUrl} />
            </div>
        </div>
    );
}

function GroupProfile({ groupType, group, access, onChanged }: {
    groupType: EverfallGroupType;
    group: EverfallGroup;
    access: PageAccess;
    onChanged: () => void;
}) {
    const [tab, setTab] = useState<Tab>('members');
    const showCard = groupType === 'job' && access.canEditCard;
    const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
        { id: 'members', label: 'Members', icon: <UsersIcon className="size-4" /> },
        { id: 'grades', label: 'Grades', icon: <LayersIcon className="size-4" /> },
        ...(showCard ? [{ id: 'card' as const, label: 'Wallet Card', icon: <CreditCardIcon className="size-4" /> }] : []),
    ];
    const current = tab === 'card' && !showCard ? 'members' : tab;
    return (
        <section className="flex min-h-0 flex-col rounded-lg border bg-card">
            <header className="flex items-center gap-3 border-b px-4 py-3">
                <IconTile tone={groupType === 'job' ? 'info' : 'warning'} style={jobBadgeStyle(group.color ?? null)} size="lg" className="text-sm font-bold">{groupInitials(group.label)}</IconTile>
                <div className="min-w-0 grow">
                    <h2 className="truncate text-lg font-semibold">{group.label}</h2>
                    <div className="font-mono text-xs text-muted-foreground">{group.id}</div>
                </div>
                <dl className="flex gap-6 text-right">
                    <div><dt className="text-xs text-muted-foreground">Members</dt><dd className="text-lg font-semibold tabular-nums">{numberFormatter.format(group.members)}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">Grades</dt><dd className="text-lg font-semibold tabular-nums">{Object.values(group.grades).length}</dd></div>
                </dl>
            </header>
            <nav className="flex gap-5 border-b px-4">
                {tabs.map((entry) => (
                    <button
                        key={entry.id}
                        type="button"
                        aria-pressed={current === entry.id}
                        onClick={() => setTab(entry.id)}
                        className={cn(
                            '-mb-px flex items-center gap-1.5 border-b-2 py-2.5 text-sm',
                            current === entry.id ? 'border-foreground font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
                        )}
                    >
                        {entry.icon}{entry.label}
                    </button>
                ))}
            </nav>
            {current === 'members' && <MembersTab key={group.id} groupType={groupType} group={group} canManage={access.canManage} onChanged={onChanged} />}
            {current === 'grades' && <GradesTab group={group} />}
            {current === 'card' && <CardTab key={group.id} group={group} />}
        </section>
    );
}

/** Jobs and gangs as a list beside the chosen group's Members, Grades and Wallet Card. */
export default function GroupsPage() {
    const access = useGroupsPage();
    const [groupType, setGroupType] = useState<EverfallGroupType>('job');
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const groups = groupsOf(access.list.data, groupType);
    const needle = search.trim().toLowerCase();
    const shown = needle ? groups.filter((group) => group.label.toLowerCase().includes(needle) || group.id.includes(needle)) : groups;
    const selected = groups.find((group) => group.id === selectedId) ?? shown[0];
    const maxMembers = Math.max(1, ...groups.map((group) => group.members));

    return (
        <div className="flex w-full flex-col gap-4 pb-4 [&>header]:mb-0">
            <PageHeader title="Groups" icon={<BriefcaseIcon />} />
            {access.permissionsLoaded && !access.canView ? (
                <Alert variant="destructive" className="mx-2 w-auto md:mx-0">
                    <AlertTitle>No Access</AlertTitle>
                    <AlertDescription>Your Everfall staff rank does not include ViewGroups.</AlertDescription>
                </Alert>
            ) : access.list.error ? (
                <Alert variant="destructive" className="mx-2 w-auto md:mx-0">
                    <AlertTitle>Failed to Load Groups</AlertTitle>
                    <AlertDescription>{errorText(access.list.error)}</AlertDescription>
                </Alert>
            ) : !access.list.data ? <Loading /> : (
                <div className="mx-2 grid h-[calc(100vh-11rem)] min-h-[32rem] gap-4 md:mx-0 lg:grid-cols-[19rem_1fr]">
                    <aside className="flex min-h-0 flex-col rounded-lg border bg-card">
                        <div className="grid gap-2 border-b p-2">
                            <TypeSwitch value={groupType} onChange={(type) => { setGroupType(type); setSelectedId(null); }} />
                            <div className="relative">
                                <SearchIcon className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                                <Input className="h-9 pl-8" placeholder={groupType === 'job' ? 'Search Jobs' : 'Search Gangs'} value={search} onChange={(event) => setSearch(event.target.value)} />
                            </div>
                        </div>
                        <ul className="min-h-0 grow overflow-y-auto p-1">
                            {shown.map((group) => (
                                <li key={group.id}>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedId(group.id)}
                                        className={cn(
                                            'flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left',
                                            group.id === selected?.id ? 'bg-muted' : 'hover:bg-muted/40',
                                        )}
                                    >
                                        <IconTile size="sm" tone={groupType === 'job' ? 'info' : 'warning'} style={jobBadgeStyle(group.color ?? null)} className="text-[0.625rem] font-bold">
                                            {groupInitials(group.label)}
                                        </IconTile>
                                        <span className="min-w-0 grow">
                                            <span className="block truncate text-sm font-medium">{group.label}</span>
                                            <span className="mt-1 block h-1 overflow-hidden rounded-full bg-muted">
                                                <span className="block h-full rounded-full bg-muted-foreground/50" style={{ width: `${Math.max(2, (group.members / maxMembers) * 100)}%` }} />
                                            </span>
                                        </span>
                                        <span className={cn('w-10 text-right text-xs tabular-nums', group.members ? 'text-foreground' : 'text-muted-foreground/60')}>
                                            {numberFormatter.format(group.members)}
                                        </span>
                                    </button>
                                </li>
                            ))}
                            {!shown.length && <li className="py-8 text-center text-sm text-muted-foreground">No matches.</li>}
                        </ul>
                        {groupType === 'job' && access.canManage && <RemovedJobs onChanged={() => access.list.mutate()} />}
                    </aside>
                    {selected ? (
                        <GroupProfile key={`${groupType}:${selected.id}`} groupType={groupType} group={selected} access={access} onChanged={() => access.list.mutate()} />
                    ) : (
                        <div className="rounded-lg border border-dashed" />
                    )}
                </div>
            )}
        </div>
    );
}
