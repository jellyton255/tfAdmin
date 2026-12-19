import { useId, useState } from "react";
import { BanIcon, CheckIcon, CopyIcon, FilePenIcon, InboxIcon, TriangleAlertIcon, UserIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useEverfallAction, useEverfallPermissions, useEverfallQuery } from "@/hooks/everfall";
import { cn } from "@/lib/utils";
import AllowlistSection from "@/pages/Allowlist/AllowlistSection";
import { StateChip, type Tone } from "@/pages/Banking/banking.parts";
import { ApplicationStatusChip, GiveCopiesDialog, LicenseDecisionDialog, LicenseTile, PaperStatusChip, PaperThumb } from "./staffQueues.parts";
import {
    ARTWORK_POLICY_NOTE,
    COVERAGE_LABELS,
    PAGE_SIZE,
    formatWait,
    moneyFormat,
    sizeLabel,
    titleCase,
    waitTone,
    type CoverageBand,
    type LicenseApplication,
    type LicenseApplicationList,
    type PaperDetail,
    type PaperRequest,
    type PaperRequestList,
    type PaperStatus,
} from "./staffQueues.types";

/**
 * Direction C, Status Board: print requests sit in lanes by stage, so the whole print desk is
 * visible at once, and a request opens in one review dialog with its proof beside the decision.
 * License applications group by license type with decisions on each row.
 */
const LANES: { key: string; label: string; tone: Tone; statuses: PaperStatus[] }[] = [
    { key: 'review', label: 'Needs Review', tone: 'accent', statuses: ['pending_review'] },
    { key: 'changes', label: 'Changes Requested', tone: 'warning', statuses: ['changes_requested'] },
    { key: 'production', label: 'In Production', tone: 'success', statuses: ['approved', 'printing'] },
    { key: 'done', label: 'Printed', tone: 'neutral', statuses: ['fulfilled'] },
];
const DOT: Record<Tone, string> = {
    accent: 'bg-accent',
    warning: 'bg-warning',
    success: 'bg-success',
    neutral: 'bg-muted-foreground',
    destructive: 'bg-destructive',
    info: 'bg-info',
};
const COVERAGE_BANDS: CoverageBand[] = ['light', 'normal', 'heavy'];

function useStatusList(status: PaperStatus) {
    return useEverfallQuery<PaperRequestList>('papers.list', { status, search: '', limit: PAGE_SIZE, offset: 0, sort: 'oldest' });
}

function Wait({ at }: { at: number }) {
    const tone = waitTone(at);
    return (
        <span className={cn('text-xs tabular-nums', tone === 'destructive' ? 'text-destructive-inline' : tone === 'warning' ? 'text-warning-inline' : 'text-muted-foreground')}>
            {formatWait(at)}
        </span>
    );
}

function ReviewDialog({ request, onClose, onDone }: { request: PaperRequest; onClose: () => void; onDone: () => void }) {
    const { has } = useEverfallPermissions();
    const everfallAction = useEverfallAction();
    const detail = useEverfallQuery<PaperDetail>('papers.detail', { requestId: request.id });
    const [coverageBand, setCoverageBand] = useState<CoverageBand>('normal');
    const [note, setNote] = useState('');
    const [page, setPage] = useState(0);
    const [givingCopies, setGivingCopies] = useState(false);
    const noteId = useId();
    const data = detail.data?.request;

    async function decide(operation: 'papers.approve' | 'papers.requestChanges' | 'papers.reject', success: string) {
        onClose();
        const result = await everfallAction(operation, {
            requestId: request.id,
            expectedRevision: request.revision,
            note: note.trim(),
            ...(operation === 'papers.approve' ? { coverageBand } : {}),
        }, { loading: 'Saving...', success });
        if (result) onDone();
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-4xl gap-0 overflow-hidden p-0">
                {givingCopies && <GiveCopiesDialog request={request} onClose={() => setGivingCopies(false)} />}
                <div className="grid md:grid-cols-[minmax(0,1fr)_22rem]">
                    <div className="flex flex-col items-center justify-center gap-3 border-r bg-background p-6">
                        {data ? (<>
                            <div className="flex h-[28rem] w-full items-center justify-center">
                                <img src={data.pages[page]?.url} alt={`Page ${page + 1}`} className="max-h-full max-w-full rounded-sm shadow-lg" />
                            </div>
                            {data.pages.length > 1 && (
                                <div className="flex gap-2">
                                    {data.pages.map((item, index) => (
                                        <button
                                            key={item.pageNumber}
                                            type="button"
                                            onClick={() => setPage(index)}
                                            className={cn('h-12 w-9 overflow-hidden rounded-sm border-2', index === page ? 'border-accent' : 'border-transparent opacity-60')}
                                        >
                                            <img src={item.url} alt={`Page ${item.pageNumber}`} className="size-full object-cover" />
                                        </button>
                                    ))}
                                </div>
                            )}
                        </>) : (
                            <div className="h-[28rem] content-center text-muted-foreground">{detail.error ? detail.error.message : 'Loading...'}</div>
                        )}
                    </div>
                    <div className="flex flex-col gap-4 p-5 pt-6">
                        <div className="pr-6">
                            <DialogTitle className="leading-snug">{request.title}</DialogTitle>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                                <PaperStatusChip status={request.status} />
                                <span>{request.requesterName}</span>
                                <Wait at={request.submittedAt} />
                            </div>
                        </div>
                        {data?.claimedBy && <StateChip tone="warning" icon={UserIcon}>{data.claimedBy.name} Has This Open</StateChip>}
                        {data && (
                            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                                <dt className="text-muted-foreground">Size</dt><dd className="text-right">{sizeLabel(data.physicalSpec)}</dd>
                                <dt className="text-muted-foreground">Stock</dt><dd className="text-right">{titleCase(data.physicalSpec.stock)}</dd>
                                <dt className="text-muted-foreground">Copies</dt><dd className="text-right tabular-nums">{data.copies}</dd>
                                {data.quality && (<>
                                    <dt className="text-muted-foreground">Resolution</dt>
                                    <dd className={cn('flex items-center justify-end gap-1 tabular-nums', data.quality.below300 && 'text-warning-inline')}>
                                        {data.quality.below300 && <TriangleAlertIcon className="size-3.5" />}{data.quality.minimumPpi} PPI
                                    </dd>
                                </>)}
                                <dt className="text-muted-foreground">Estimate</dt><dd className="text-right font-semibold tabular-nums">{moneyFormat.format(data.estimate.total)}</dd>
                            </dl>
                        )}
                        {request.status === 'pending_review' ? (<>
                            <fieldset>
                                <legend className="mb-1.5 text-sm font-medium">Ink Coverage</legend>
                                <div className="flex gap-1 rounded-md bg-background p-0.5">
                                    {COVERAGE_BANDS.map((band) => (
                                        <button
                                            key={band}
                                            type="button"
                                            onClick={() => setCoverageBand(band)}
                                            className={cn(
                                                'flex-1 whitespace-nowrap rounded-sm px-1.5 py-1 text-xs font-medium',
                                                coverageBand === band ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:text-foreground',
                                            )}
                                        >
                                            {COVERAGE_LABELS[band]}
                                        </button>
                                    ))}
                                </div>
                            </fieldset>
                            <div className="flex flex-col gap-1.5">
                                <div className="flex items-center justify-between">
                                    <Label htmlFor={noteId}>Note for the Requester</Label>
                                    <Button size="inline" variant="ghost-muted" onClick={() => setNote(ARTWORK_POLICY_NOTE)}>Artwork Policy</Button>
                                </div>
                                <Textarea id={noteId} rows={4} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
                            </div>
                            <div className="mt-auto grid grid-cols-2 gap-2">
                                <Button className="col-span-2" variant="success" onClick={() => decide('papers.approve', 'Paper request approved.')}>
                                    <CheckIcon className="mr-1.5 size-4" />Approve
                                </Button>
                                <Button size="sm" variant="outline-warning" className="px-2" disabled={!note.trim()} onClick={() => decide('papers.requestChanges', 'Changes requested.')}>
                                    <FilePenIcon className="mr-1.5 size-4 shrink-0" />Request Changes
                                </Button>
                                <Button size="sm" variant="outline-destructive" disabled={!note.trim()} onClick={() => decide('papers.reject', 'Paper request rejected.')}>
                                    <BanIcon className="mr-1.5 size-4" />Reject
                                </Button>
                            </div>
                        </>) : has('papers.spawnCopies') && (request.status === 'approved' || request.status === 'fulfilled') && (
                            <Button className="mt-auto" variant="outline-muted" onClick={() => setGivingCopies(true)}><CopyIcon className="mr-1.5 size-4" />Give Copies</Button>
                        )}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

/** Papers in lanes by status. */
export function PaperBoard() {
    const pending = useStatusList('pending_review');
    const changes = useStatusList('changes_requested');
    const approved = useStatusList('approved');
    const printing = useStatusList('printing');
    const fulfilled = useStatusList('fulfilled');
    const [open, setOpen] = useState<PaperRequest | null>(null);
    const byStatus: Partial<Record<PaperStatus, typeof pending>> = {
        pending_review: pending, changes_requested: changes, approved, printing, fulfilled,
    };
    const refresh = () => { pending.mutate(); changes.mutate(); approved.mutate(); printing.mutate(); fulfilled.mutate(); };

    return (
        <div className="grid items-start gap-3 md:grid-cols-2 lg:grid-cols-4">
            {open && <ReviewDialog request={open} onClose={() => setOpen(null)} onDone={refresh} />}
            {LANES.map((lane) => {
                const queries = lane.statuses.map((status) => byStatus[status]);
                const requests = queries.flatMap((query) => query?.data?.requests ?? []);
                const total = queries.reduce((sum, query) => sum + (query?.data?.total ?? 0), 0);
                const loading = queries.some((query) => !query?.data && !query?.error);
                return (
                    <section key={lane.key} className="flex flex-col overflow-hidden rounded-lg border bg-card">
                        <div className="flex items-center gap-2 border-b px-3 py-2.5">
                            <span className={cn('size-2 rounded-full', DOT[lane.tone])} />
                            <h2 className="flex-1 text-sm font-semibold">{lane.label}</h2>
                            <span className="text-sm tabular-nums text-muted-foreground">{total}</span>
                        </div>
                        <div className="flex flex-col gap-1 bg-background p-1.5">
                            {loading && <div className="py-4 text-center text-sm text-muted-foreground">Loading...</div>}
                            {!loading && requests.length === 0 && <div className="py-4 text-center text-sm text-muted-foreground">Empty</div>}
                            {requests.map((request) => (
                                <button
                                    key={request.id}
                                    type="button"
                                    onClick={() => setOpen(request)}
                                    className="flex items-center gap-2.5 rounded-md border bg-card px-2 py-1.5 text-left transition-colors hover:border-foreground/30 hover:bg-secondary"
                                >
                                    <PaperThumb request={request} className="size-10" />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-medium">{request.title}</span>
                                        <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                                            <span className="truncate">{request.requesterName}</span>
                                            {lane.key === 'review' ? <Wait at={request.submittedAt} /> : <span className="tabular-nums">{request.copies} Copies</span>}
                                        </span>
                                    </span>
                                    {request.status === 'printing' && <PaperStatusChip status={request.status} />}
                                </button>
                            ))}
                        </div>
                    </section>
                );
            })}
        </div>
    );
}

/** License applications grouped by type. */
export function ApplicationBoard() {
    const [view, setView] = useState<'pending' | 'reviewed'>('pending');
    const [deciding, setDeciding] = useState<{ application: LicenseApplication; approve: boolean } | null>(null);
    const list = useEverfallQuery<LicenseApplicationList>('applications.list', { view });
    const applications = list.data?.applications ?? [];
    const groups = [...new Set(applications.map((application) => application.licenseType))].map((licenseType) => ({
        licenseType,
        applications: applications
            .filter((application) => application.licenseType === licenseType)
            .sort((a, b) => view === 'pending' ? a.createdAt - b.createdAt : (b.reviewedAt ?? 0) - (a.reviewedAt ?? 0)),
    })).sort((a, b) => view === 'pending'
        ? a.applications[0].createdAt - b.applications[0].createdAt
        : (b.applications[0].reviewedAt ?? 0) - (a.applications[0].reviewedAt ?? 0));

    return (
        <div className="flex flex-col gap-3">
            {deciding && (
                <LicenseDecisionDialog application={deciding.application} approve={deciding.approve} onClose={() => setDeciding(null)} onDone={() => list.mutate()} />
            )}
            <div className="flex items-center gap-1 self-start rounded-md border bg-card p-0.5">
                {(['pending', 'reviewed'] as const).map((value) => (
                    <button
                        key={value}
                        type="button"
                        onClick={() => setView(value)}
                        className={cn(
                            'rounded-sm px-3 py-1 text-sm font-medium',
                            view === value ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        {value === 'pending' ? 'Needs Review' : 'Reviewed'}
                    </button>
                ))}
            </div>
            {(list.error || !list.data || applications.length === 0) ? (
                <AllowlistSection
                    title="License Applications"
                    error={list.error}
                    isLoading={!list.data}
                    emptyMessage={view === 'pending' ? 'No applications need review.' : 'No reviewed applications.'}
                />
            ) : (
                <div className="grid items-start gap-3 lg:grid-cols-2">
                    {groups.map((group) => (
                        <section key={group.licenseType} className="overflow-hidden rounded-lg border bg-card">
                            <div className="flex items-center gap-3 border-b px-3 py-2.5">
                                <LicenseTile licenseType={group.licenseType} size="sm" />
                                <h2 className="flex-1 font-semibold">{titleCase(group.licenseType)}</h2>
                                <span className="text-sm tabular-nums text-muted-foreground">{moneyFormat.format(group.applications[0].fee)} Fee</span>
                            </div>
                            <div className="divide-y">
                                {group.applications.map((application) => (
                                    <div key={application.id} className="flex items-center gap-3 px-3 py-2">
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate text-sm font-medium">{application.name ?? <span className="text-muted-foreground">Deleted Character</span>}</div>
                                            <div className="truncate text-xs text-muted-foreground">
                                                <span className="tabular-nums">{application.citizenid}</span>
                                                {application.note && <span className="ml-2" title={application.note}>{application.note}</span>}
                                            </div>
                                        </div>
                                        {application.status === 'pending' ? (<>
                                            <Wait at={application.createdAt} />
                                            <Button size="xs" variant="ghost-success" onClick={() => setDeciding({ application, approve: true })}>Approve</Button>
                                            <Button size="xs" variant="ghost-destructive" onClick={() => setDeciding({ application, approve: false })}>Deny</Button>
                                        </>) : (<>
                                            <span className="text-xs text-muted-foreground">{application.reviewer}</span>
                                            <ApplicationStatusChip status={application.status} />
                                        </>)}
                                    </div>
                                ))}
                            </div>
                        </section>
                    ))}
                </div>
            )}
        </div>
    );
}
