import { useId, useState } from "react";
import { BanIcon, CheckIcon, CopyIcon, FilePenIcon, InboxIcon, SearchIcon, TriangleAlertIcon, UserIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useEverfallAction, useEverfallPermissions, useEverfallQuery } from "@/hooks/everfall";
import { cn } from "@/lib/utils";
import AllowlistSection from "@/pages/Allowlist/AllowlistSection";
import { StateChip } from "@/pages/Banking/banking.parts";
import { ApplicationBoard, PaperBoard } from "./staffQueuesBoard";
import {
    ApplicationStatusChip,
    ApprovePaperDialog,
    GiveCopiesDialog,
    LicenseTile,
    PaperNoteDialog,
    PaperStatusChip,
    PaperThumb,
} from "./staffQueues.parts";
import {
    PAGE_SIZE,
    dateFormat,
    formatWait,
    moneyFormat,
    sizeLabel,
    titleCase,
    waitTone,
    type LicenseApplication,
    type LicenseApplicationList,
    type PaperDetail,
    type PaperRequest,
    type PaperRequestList,
    type PaperStatus,
} from "./staffQueues.types";

/**
 * Direction A, Proof Desk: each queue is a master/detail desk. The list stays on the left;
 * the selected print request shows its proof, physical spec, quote and history with the
 * decision docked under it, and a license application shows its applicant with an inline decision.
 */
const WAIT_TEXT = { neutral: 'text-muted-foreground', warning: 'text-warning-inline', destructive: 'text-destructive-inline' } as const;
const PAPER_FILTERS: { value: PaperStatus | 'all'; label: string }[] = [
    { value: 'pending_review', label: 'To Review' },
    { value: 'changes_requested', label: 'Changes' },
    { value: 'approved', label: 'Approved' },
    { value: 'all', label: 'All' },
];

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
    return (
        <div className="flex items-center gap-1 rounded-md bg-background p-0.5">
            {options.map((option) => (
                <button
                    key={option.value}
                    type="button"
                    onClick={() => onChange(option.value)}
                    className={cn(
                        'flex-1 whitespace-nowrap rounded-sm px-2 py-1 text-xs font-medium transition-colors',
                        value === option.value ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:text-foreground',
                    )}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );
}

function Wait({ at }: { at: number }) {
    const tone = waitTone(at);
    return <span className={cn('text-xs tabular-nums', tone === 'warning' || tone === 'destructive' ? WAIT_TEXT[tone] : WAIT_TEXT.neutral)}>{formatWait(at)}</span>;
}

function Fact({ label, children, warn }: { label: string; children: React.ReactNode; warn?: boolean }) {
    return (
        <div className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className={cn('text-right', warn && 'flex items-center justify-end gap-1 text-warning-inline')}>
                {warn && <TriangleAlertIcon className="size-3.5" />}{children}
            </dd>
        </div>
    );
}


//MARK: Papers
function PaperDesk({ request, onDone }: { request: PaperRequest; onDone: () => void }) {
    const { has } = useEverfallPermissions();
    const detail = useEverfallQuery<PaperDetail>('papers.detail', { requestId: request.id });
    const [page, setPage] = useState(0);
    const [dialog, setDialog] = useState<'approve' | 'changes' | 'reject' | 'copies' | null>(null);
    const data = detail.data?.request;

    if (detail.error || !data) {
        return <AllowlistSection title={request.title} error={detail.error} isLoading={!detail.error} emptyMessage={null} />;
    }
    const spec = data.physicalSpec;
    const shown = data.pages[Math.min(page, data.pages.length - 1)];

    return (
        <section className="flex flex-col overflow-hidden rounded-lg border bg-card">
            {dialog === 'approve' && <ApprovePaperDialog request={request} onClose={() => setDialog(null)} onDone={onDone} />}
            {(dialog === 'changes' || dialog === 'reject') && <PaperNoteDialog request={request} kind={dialog} onClose={() => setDialog(null)} onDone={onDone} />}
            {dialog === 'copies' && <GiveCopiesDialog request={request} onClose={() => setDialog(null)} />}

            <div className="flex flex-wrap items-start gap-3 border-b p-4">
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-lg font-semibold">{data.title}</h2>
                        <PaperStatusChip status={data.status} />
                        {data.revision > 1 && <StateChip tone="neutral">Revision {data.revision}</StateChip>}
                    </div>
                    <div className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                        <span className="text-foreground">{data.requesterName}</span>
                        <span className="tabular-nums">{data.requesterCitizenId}</span>
                        <span>{dateFormat.format(new Date(data.submittedAt * 1000))}</span>
                    </div>
                </div>
                {data.claimedBy && <StateChip tone="warning" icon={UserIcon}>{data.claimedBy.name} Has This Open</StateChip>}
            </div>

            <div className="grid min-h-0 gap-px bg-border md:grid-cols-[minmax(0,1fr)_18rem]">
                <div className="flex flex-col gap-3 bg-background p-4">
                    <div className="flex h-[26rem] items-center justify-center">
                        <img src={shown.url} alt={`Page ${shown.pageNumber}`} className="max-h-full max-w-full rounded-sm shadow-lg" />
                    </div>
                    {data.pages.length > 1 && (
                        <div className="flex justify-center gap-2">
                            {data.pages.map((item, index) => (
                                <button
                                    key={item.pageNumber}
                                    type="button"
                                    onClick={() => setPage(index)}
                                    className={cn('h-14 w-11 overflow-hidden rounded-sm border-2', index === page ? 'border-accent' : 'border-transparent opacity-60 hover:opacity-100')}
                                >
                                    <img src={item.url} alt={`Page ${item.pageNumber}`} className="size-full object-cover" />
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                <div className="flex flex-col gap-4 bg-card p-4 text-sm">
                    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                        <Fact label="Size">{sizeLabel(spec)}</Fact>
                        <Fact label="Stock">{titleCase(spec.stock)}</Fact>
                        <Fact label="Color">{spec.colorMode === 'color' ? 'Full Color' : 'Black and White'}</Fact>
                        <Fact label="Finishing">{spec.finishing === 'none' ? 'None' : titleCase(spec.finishing)}</Fact>
                        <Fact label="Pages">{data.pages.length}{spec.duplex ? ', Two-Sided' : ''}</Fact>
                        {data.quality && (
                            <Fact label="Resolution" warn={data.quality.below300}>{data.quality.minimumPpi} PPI</Fact>
                        )}
                    </dl>
                    <div>
                        <h3 className="mb-1.5 font-medium">Estimate</h3>
                        <dl className="grid grid-cols-[1fr_auto] gap-y-1 rounded-md border bg-background px-3 py-2">
                            {data.estimate.lineItems.map((item) => (
                                <div key={item.code} className="contents">
                                    <dt className="text-muted-foreground">{item.label}</dt>
                                    <dd className="text-right tabular-nums">{moneyFormat.format(item.amount)}</dd>
                                </div>
                            ))}
                            <dt className="mt-1 border-t pt-1 font-medium">{data.copies} Copies</dt>
                            <dd className="mt-1 border-t pt-1 text-right font-semibold tabular-nums">{moneyFormat.format(data.estimate.total)}</dd>
                        </dl>
                    </div>
                    <div>
                        <h3 className="mb-1.5 font-medium">History</h3>
                        <ol className="relative ml-1 border-l">
                            {data.reviewHistory.map((entry) => (
                                <li key={entry.id} className="relative pb-2.5 pl-4 last:pb-0">
                                    <span className={cn(
                                        'absolute -left-[4.5px] top-1.5 size-2 rounded-full',
                                        entry.action === 'changes_requested' ? 'bg-warning' : entry.action === 'rejected' ? 'bg-destructive' : 'bg-muted-foreground',
                                    )} />
                                    <div className="flex justify-between gap-2">
                                        <span>{titleCase(entry.action)}{entry.reviewerName && <span className="text-muted-foreground"> by {entry.reviewerName}</span>}</span>
                                        <span className="shrink-0 text-xs text-muted-foreground">{formatWait(entry.createdAt)}</span>
                                    </div>
                                    {entry.note && <p className="mt-0.5 text-xs text-muted-foreground">{entry.note}</p>}
                                </li>
                            ))}
                        </ol>
                    </div>
                </div>
            </div>

            {(data.status === 'pending_review' || (has('papers.spawnCopies') && (data.status === 'approved' || data.status === 'fulfilled'))) && (
                <div className="flex flex-wrap items-center gap-2 border-t bg-card px-4 py-3">
                    {data.status === 'pending_review' && (<>
                        <Button size="sm" variant="success" onClick={() => setDialog('approve')}><CheckIcon className="mr-1.5 size-4" />Approve</Button>
                        <Button size="sm" variant="outline-warning" onClick={() => setDialog('changes')}><FilePenIcon className="mr-1.5 size-4" />Request Changes</Button>
                        <Button size="sm" variant="outline-destructive" onClick={() => setDialog('reject')}><BanIcon className="mr-1.5 size-4" />Reject</Button>
                    </>)}
                    {has('papers.spawnCopies') && (data.status === 'approved' || data.status === 'fulfilled') && (
                        <Button size="sm" variant="outline-muted" className="ml-auto" onClick={() => setDialog('copies')}><CopyIcon className="mr-1.5 size-4" />Give Copies</Button>
                    )}
                </div>
            )}
        </section>
    );
}

function PaperQueue() {
    const [status, setStatus] = useState<PaperStatus | 'all'>('pending_review');
    const [search, setSearch] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [page, setPage] = useState(1);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const list = useEverfallQuery<PaperRequestList>('papers.list', {
        status, search: searchQuery, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE, sort: 'oldest',
    });
    const requests = list.data?.requests ?? [];
    const selected = requests.find((request) => request.id === selectedId) ?? requests[0];
    const pages = list.data ? Math.max(1, Math.ceil(list.data.total / PAGE_SIZE)) : 1;

    return (
        <div className="grid items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
            <section className="flex flex-col overflow-hidden rounded-lg border bg-card lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)]">
                <div className="flex flex-col gap-2 border-b p-3">
                    <form className="relative" onSubmit={(event) => { event.preventDefault(); setSearchQuery(search.trim()); setPage(1); }}>
                        <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input className="h-9 pl-8" placeholder="Title or requester" value={search} onChange={(event) => setSearch(event.target.value)} />
                    </form>
                    <Segmented value={status} options={PAPER_FILTERS} onChange={(value) => { setStatus(value); setPage(1); setSelectedId(null); }} />
                    <div className="flex justify-between px-0.5 text-xs text-muted-foreground">
                        <span className="tabular-nums">{list.data ? `${list.data.total} Requests` : 'Loading...'}</span>
                        <span>Oldest First</span>
                    </div>
                </div>
                {list.error && <div className="px-4 py-6 text-center text-sm text-destructive-inline">{list.error.message}</div>}
                {list.data && requests.length === 0 && <div className="px-4 py-6 text-center text-sm text-muted-foreground">No paper requests with this status.</div>}
                <div className="min-h-0 flex-1 divide-y overflow-y-auto">
                    {requests.map((request) => {
                        const active = request.id === selected?.id;
                        return (
                            <button
                                key={request.id}
                                type="button"
                                onClick={() => setSelectedId(request.id)}
                                className={cn('relative flex w-full items-center gap-3 px-3 py-2 text-left transition-colors', active ? 'bg-secondary' : 'hover:bg-muted')}
                            >
                                {active && <span className="absolute inset-y-0 left-0 w-0.5 bg-accent" />}
                                <PaperThumb request={request} className="size-11" />
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-medium">{request.title}</span>
                                    <span className="block truncate text-xs text-muted-foreground">{request.requesterName}</span>
                                </span>
                                <span className="shrink-0 text-right">
                                    <Wait at={request.submittedAt} />
                                    <span className="block text-xs text-muted-foreground tabular-nums">{request.copies} Copies</span>
                                </span>
                            </button>
                        );
                    })}
                </div>
                {pages > 1 && (
                    <div className="flex items-center justify-between border-t px-3 py-2 text-xs text-muted-foreground">
                        <span className="tabular-nums">Page {page} of {pages}</span>
                        <div className="flex gap-1">
                            <Button size="xs" variant="outline-muted" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
                            <Button size="xs" variant="outline-muted" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
                        </div>
                    </div>
                )}
            </section>
            {selected && <PaperDesk key={selected.id} request={selected} onDone={() => list.mutate()} />}
        </div>
    );
}


//MARK: License applications
function ApplicationDesk({ application, onDone }: { application: LicenseApplication; onDone: () => void }) {
    const everfallAction = useEverfallAction();
    const [note, setNote] = useState('');
    const noteId = useId();
    const license = titleCase(application.licenseType);

    async function handleReview(approve: boolean) {
        const trimmed = note.trim();
        const data = await everfallAction('applications.review', {
            id: application.id,
            approve,
            ...(trimmed ? { note: trimmed } : {}),
        }, { loading: 'Saving...', success: approve ? 'Application approved.' : 'Application denied.' });
        if (data) onDone();
    }

    return (
        <section className="overflow-hidden rounded-lg border bg-card">
            <div className="flex items-start gap-4 border-b p-4">
                <LicenseTile licenseType={application.licenseType} size="lg" />
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-lg font-semibold">{license} License</h2>
                        <ApplicationStatusChip status={application.status} />
                    </div>
                    <div className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                        <span className="text-foreground">{application.name ?? 'Deleted Character'}</span>
                        <span className="tabular-nums">{application.citizenid}</span>
                    </div>
                </div>
            </div>
            <dl className="grid grid-cols-3 divide-x border-b bg-background [&>div]:px-4 [&>div]:py-3">
                <div><dt className="text-xs text-muted-foreground">Fee Paid</dt><dd className="text-lg font-semibold tabular-nums">{moneyFormat.format(application.fee)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Submitted</dt><dd className="text-sm">{dateFormat.format(new Date(application.createdAt * 1000))}</dd></div>
                <div>
                    <dt className="text-xs text-muted-foreground">{application.status === 'pending' ? 'Waiting' : 'Reviewed'}</dt>
                    <dd className="text-lg font-semibold">
                        {application.status === 'pending' ? <span className={cn('tabular-nums', WAIT_TEXT[waitTone(application.createdAt) === 'destructive' ? 'destructive' : waitTone(application.createdAt) === 'warning' ? 'warning' : 'neutral'])}>{formatWait(application.createdAt)}</span> : application.reviewedAt ? dateFormat.format(new Date(application.reviewedAt * 1000)) : '--'}
                    </dd>
                </div>
            </dl>
            {application.status === 'pending' ? (
                <div className="flex flex-col gap-3 p-4">
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor={noteId}>Note for the Applicant</Label>
                        <Textarea id={noteId} rows={3} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
                    </div>
                    <div className="flex items-center gap-2">
                        <Button size="sm" variant="success" onClick={() => handleReview(true)}><CheckIcon className="mr-1.5 size-4" />Approve</Button>
                        <Button size="sm" variant="outline-destructive" onClick={() => handleReview(false)}><BanIcon className="mr-1.5 size-4" />Deny and Refund {moneyFormat.format(application.fee)}</Button>
                    </div>
                </div>
            ) : (
                <div className="p-4 text-sm">
                    <div className="text-muted-foreground">Reviewed by <span className="text-foreground">{application.reviewer ?? '--'}</span></div>
                    {application.note && <p className="mt-2 rounded-md border bg-background px-3 py-2">{application.note}</p>}
                </div>
            )}
        </section>
    );
}

function ApplicationQueue() {
    const [view, setView] = useState<'pending' | 'reviewed'>('pending');
    const [selectedId, setSelectedId] = useState<number | null>(null);
    const list = useEverfallQuery<LicenseApplicationList>('applications.list', { view });
    const applications = [...(list.data?.applications ?? [])].sort((a, b) => view === 'pending' ? a.createdAt - b.createdAt : (b.reviewedAt ?? 0) - (a.reviewedAt ?? 0));
    const selected = applications.find((application) => application.id === selectedId) ?? applications[0];

    return (
        <div className="grid items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
            <section className="flex flex-col overflow-hidden rounded-lg border bg-card">
                <div className="flex flex-col gap-2 border-b p-3">
                    <Segmented
                        value={view}
                        options={[{ value: 'pending', label: 'To Review' }, { value: 'reviewed', label: 'Reviewed' }]}
                        onChange={(value) => { setView(value); setSelectedId(null); }}
                    />
                    <div className="px-0.5 text-xs text-muted-foreground tabular-nums">{list.data ? `${applications.length} Applications` : 'Loading...'}</div>
                </div>
                {list.error && <div className="px-4 py-6 text-center text-sm text-destructive-inline">{list.error.message}</div>}
                {list.data && applications.length === 0 && (
                    <div className="px-4 py-6 text-center text-sm text-muted-foreground">{view === 'pending' ? 'No applications need review.' : 'No reviewed applications.'}</div>
                )}
                <div className="divide-y">
                    {applications.map((application) => {
                        const active = application.id === selected?.id;
                        return (
                            <button
                                key={application.id}
                                type="button"
                                onClick={() => setSelectedId(application.id)}
                                className={cn('relative flex w-full items-center gap-3 px-3 py-2 text-left transition-colors', active ? 'bg-secondary' : 'hover:bg-muted')}
                            >
                                {active && <span className="absolute inset-y-0 left-0 w-0.5 bg-accent" />}
                                <LicenseTile licenseType={application.licenseType} size="sm" />
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-medium">{application.name ?? application.citizenid}</span>
                                    <span className="block truncate text-xs text-muted-foreground">{titleCase(application.licenseType)}</span>
                                </span>
                                {application.status === 'pending' ? <Wait at={application.createdAt} /> : <ApplicationStatusChip status={application.status} />}
                            </button>
                        );
                    })}
                </div>
            </section>
            {selected && <ApplicationDesk key={selected.id} application={selected} onDone={() => list.mutate()} />}
        </div>
    );
}

/** Paper requests and license applications, as a review desk or a status board. */
export default function StaffQueuesPage() {
    const { can, has, isLoading, lacks } = useEverfallPermissions();
    const canPapers = can('ReviewPapers');
    const canLicenses = has('applications.list') && can('ReviewLicenseApplications');
    const [queue, setQueue] = useState<'papers' | 'licenses'>('papers');
    const [layout, setLayout] = useState<'desk' | 'board'>('desk');
    const papers = useEverfallQuery<PaperRequestList>(canPapers ? 'papers.list' : null, { status: 'pending_review', search: '', limit: 1, offset: 0, sort: 'oldest' });
    const licenses = useEverfallQuery<LicenseApplicationList>(canLicenses ? 'applications.list' : null, { view: 'pending' });
    const active = queue === 'licenses' && canLicenses ? 'licenses' : canPapers ? 'papers' : canLicenses ? 'licenses' : null;

    return (
        <div className="flex w-full flex-col gap-4 pb-4 [&>header]:mb-0">
            <PageHeader title="Staff Queues" icon={<InboxIcon />} />
            <div className="mx-2 flex flex-col gap-4 md:mx-0">
                {isLoading || !active ? (
                    <AllowlistSection title="Staff Queues" isLoading={isLoading} emptyMessage={lacks('Review Papers')} />
                ) : (<>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                    <Tabs value={active} onValueChange={(value) => setQueue(value === 'licenses' ? 'licenses' : 'papers')}>
                        <TabsList>
                            {canPapers && (
                                <TabsTrigger value="papers">
                                    Paper Requests
                                    {!!papers.data?.pendingCount && <span className="ml-1.5 rounded-sm bg-accent/15 px-1 text-xs tabular-nums text-accent">{papers.data.pendingCount}</span>}
                                </TabsTrigger>
                            )}
                            {canLicenses && (
                                <TabsTrigger value="licenses">
                                    License Applications
                                    {!!licenses.data?.applications.length && <span className="ml-1.5 rounded-sm bg-accent/15 px-1 text-xs tabular-nums text-accent">{licenses.data.applications.length}</span>}
                                </TabsTrigger>
                            )}
                        </TabsList>
                    </Tabs>
                    <Segmented value={layout} options={[{ value: 'desk', label: 'Desk' }, { value: 'board', label: 'Board' }]} onChange={setLayout} />
                    </div>
                    {layout === 'board'
                        ? (active === 'papers' ? <PaperBoard /> : <ApplicationBoard />)
                        : (active === 'papers' ? <PaperQueue /> : <ApplicationQueue />)}
                </>)}
            </div>
        </div>
    );
}
