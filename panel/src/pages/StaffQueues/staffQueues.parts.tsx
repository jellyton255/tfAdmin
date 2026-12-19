import { useId, useState } from "react";
import { BanIcon, CheckIcon, CopyIcon, FileImageIcon, FilePenIcon, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useEverfallAction, useEverfallQuery } from "@/hooks/everfall";
import { cn } from "@/lib/utils";
import { IconTile, StateChip, type Tone } from "@/pages/Banking/banking.parts";
import {
    APPLICATION_STATUS,
    ARTWORK_POLICY_NOTE,
    COVERAGE_LABELS,
    PAPER_STATUS,
    licenseIcon,
    moneyFormat,
    titleCase,
    type ApprovalPreview,
    type CoverageBand,
    type LicenseApplication,
    type PaperRequest,
    type PaperStatus,
} from "./staffQueues.types";

/** Everfall: building blocks and decision dialogs shared by the Staff Queues design directions. */
export function PaperStatusChip({ status }: { status: PaperStatus }) {
    const { label, tone } = PAPER_STATUS[status];
    return <StateChip tone={tone}>{label}</StateChip>;
}

export function ApplicationStatusChip({ status }: { status: LicenseApplication['status'] }) {
    const { label, tone } = APPLICATION_STATUS[status];
    return <StateChip tone={tone}>{label}</StateChip>;
}

export function LicenseTile({ licenseType, size }: { licenseType: string; size?: 'sm' | 'md' | 'lg' }) {
    return <IconTile icon={licenseIcon(licenseType)} tone={licenseType === 'weapon' ? 'warning' : 'accent'} size={size} />;
}

/** The first page, letterboxed to its own shape inside a square well. */
export function PaperThumb({ request, className }: { request: Pick<PaperRequest, 'thumbnailUrl'>; className?: string }) {
    return (
        <span className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-md border bg-background', className)}>
            {request.thumbnailUrl
                ? <img src={request.thumbnailUrl} alt="" className="max-h-full max-w-full object-contain" />
                : <FileImageIcon className="size-4 text-muted-foreground" />}
        </span>
    );
}

function TitleRow({ icon, tone, title }: { icon: LucideIcon; tone: Tone; title: string }) {
    return (
        <DialogHeader>
            <div className="flex items-center gap-3 pr-6">
                <IconTile icon={icon} tone={tone} />
                <DialogTitle className="leading-snug">{title}</DialogTitle>
            </div>
        </DialogHeader>
    );
}

function NoteField({ value, onChange, label = 'Note for the Requester', maxLength = 1000 }: {
    value: string;
    onChange: (value: string) => void;
    label?: string;
    maxLength?: number;
}) {
    const id = useId();
    return (
        <div className="flex flex-col gap-1.5">
            <Label htmlFor={id}>{label}</Label>
            <Textarea id={id} rows={3} maxLength={maxLength} value={value} onChange={(event) => onChange(event.target.value)} />
        </div>
    );
}


//MARK: Papers
const COVERAGE_BANDS: CoverageBand[] = ['light', 'normal', 'heavy'];

export function ApprovePaperDialog({ request, onClose, onDone }: { request: PaperRequest; onClose: () => void; onDone: () => void }) {
    const everfallAction = useEverfallAction();
    const [coverageBand, setCoverageBand] = useState<CoverageBand>('normal');
    const [note, setNote] = useState('');
    const preview = useEverfallQuery<ApprovalPreview>('papers.previewApproval', {
        requestId: request.id,
        expectedRevision: request.revision,
        coverageBand,
    });
    const quote = preview.data?.quote;

    async function handleApprove() {
        onClose();
        const data = await everfallAction('papers.approve', {
            requestId: request.id,
            expectedRevision: request.revision,
            coverageBand,
            note: note.trim(),
        }, { loading: 'Approving...', success: 'Paper request approved.' });
        if (data) onDone();
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-lg">
                <TitleRow icon={CheckIcon} tone="success" title={`Approve ${request.title}?`} />
                <div className="flex items-center gap-3 rounded-md border bg-card p-3">
                    <PaperThumb request={request} className="size-14" />
                    <div className="min-w-0 flex-1 text-sm">
                        <div className="truncate font-medium">{request.requesterName}</div>
                        <div className="text-muted-foreground tabular-nums">{request.copies} Copies</div>
                    </div>
                </div>
                <fieldset className="grid gap-1.5">
                    <legend className="mb-1.5 text-sm font-medium">Ink Coverage</legend>
                    <div className="grid grid-cols-3 gap-1.5">
                        {COVERAGE_BANDS.map((band) => (
                            <label
                                key={band}
                                className={cn(
                                    'cursor-pointer rounded-md border px-3 py-2 text-center text-sm transition-colors',
                                    coverageBand === band ? 'border-foreground/40 bg-secondary font-medium' : 'text-muted-foreground hover:bg-muted',
                                )}
                            >
                                <input type="radio" name="coverage" className="sr-only" checked={coverageBand === band} onChange={() => setCoverageBand(band)} />
                                {COVERAGE_LABELS[band]}
                            </label>
                        ))}
                    </div>
                </fieldset>
                {quote && (
                    <dl className="grid grid-cols-[1fr_auto] gap-y-1 rounded-md border bg-card px-4 py-3 text-sm">
                        {quote.lineItems.map((item) => (
                            <div key={item.code} className="contents">
                                <dt className="text-muted-foreground">{item.label}</dt>
                                <dd className="text-right tabular-nums">{moneyFormat.format(item.amount)}</dd>
                            </div>
                        ))}
                        <dt className="mt-1 border-t pt-1.5 font-medium">Total</dt>
                        <dd className="mt-1 border-t pt-1.5 text-right font-semibold tabular-nums">{moneyFormat.format(quote.total)}</dd>
                    </dl>
                )}
                <NoteField value={note} onChange={setNote} />
                <DialogFooter>
                    <Button variant="outline-muted" onClick={onClose}>Cancel</Button>
                    <Button variant="success" onClick={handleApprove}>Approve</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export function PaperNoteDialog({ request, kind, onClose, onDone }: {
    request: PaperRequest;
    kind: 'changes' | 'reject';
    onClose: () => void;
    onDone: () => void;
}) {
    const everfallAction = useEverfallAction();
    const [note, setNote] = useState('');
    const reject = kind === 'reject';

    async function handleSubmit() {
        if (!note.trim()) return;
        onClose();
        const data = await everfallAction(reject ? 'papers.reject' : 'papers.requestChanges', {
            requestId: request.id,
            expectedRevision: request.revision,
            note: note.trim(),
        }, { loading: 'Saving...', success: reject ? 'Paper request rejected.' : 'Changes requested.' });
        if (data) onDone();
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-md">
                <TitleRow
                    icon={reject ? BanIcon : FilePenIcon}
                    tone={reject ? 'destructive' : 'warning'}
                    title={reject ? `Reject ${request.title}?` : `Request Changes to ${request.title}?`}
                />
                <NoteField value={note} onChange={setNote} />
                {reject && (
                    <Button size="xs" variant="outline-muted" className="justify-self-start" onClick={() => setNote(ARTWORK_POLICY_NOTE)}>
                        Quote the Artwork Policy
                    </Button>
                )}
                <DialogFooter>
                    <Button variant="outline-muted" onClick={onClose}>Cancel</Button>
                    <Button variant={reject ? 'destructive' : 'warning'} disabled={!note.trim()} onClick={handleSubmit}>
                        {reject ? 'Reject' : 'Request Changes'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export function GiveCopiesDialog({ request, onClose }: { request: PaperRequest; onClose: () => void }) {
    const everfallAction = useEverfallAction();
    const [serverId, setServerId] = useState('');
    const [copies, setCopies] = useState('1');
    const serverIdField = useId();
    const copiesField = useId();
    const targetSource = Number(serverId.trim());
    const amount = Number(copies.trim());
    const valid = Number.isInteger(targetSource) && targetSource >= 1 && Number.isInteger(amount) && amount >= 1;

    async function handleSubmit(event: React.FormEvent) {
        event.preventDefault();
        if (!valid) return;
        onClose();
        await everfallAction('papers.spawnCopies', {
            requestId: request.id,
            expectedRevision: request.revision,
            targetSource,
            amount,
        }, { loading: 'Giving copies...', success: 'Copies given.' });
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-sm">
                <form onSubmit={handleSubmit} className="grid gap-4">
                    <TitleRow icon={CopyIcon} tone="accent" title={`Give Copies of ${request.title}`} />
                    <div className="grid grid-cols-[1fr_6rem] gap-3">
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor={serverIdField}>Player Server ID</Label>
                            <Input id={serverIdField} inputMode="numeric" className="tabular-nums" value={serverId} onChange={(event) => setServerId(event.target.value)} />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor={copiesField}>Copies</Label>
                            <Input id={copiesField} inputMode="numeric" className="tabular-nums" value={copies} onChange={(event) => setCopies(event.target.value)} />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline-muted" onClick={onClose}>Cancel</Button>
                        <Button type="submit" disabled={!valid}>Give Copies</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}


//MARK: License applications
export function LicenseDecisionDialog({ application, approve, onClose, onDone }: {
    application: LicenseApplication;
    approve: boolean;
    onClose: () => void;
    onDone: () => void;
}) {
    const everfallAction = useEverfallAction();
    const [note, setNote] = useState('');
    const license = titleCase(application.licenseType);
    const name = application.name ?? application.citizenid;

    async function handleSubmit() {
        onClose();
        const trimmed = note.trim();
        const data = await everfallAction('applications.review', {
            id: application.id,
            approve,
            ...(trimmed ? { note: trimmed } : {}),
        }, { loading: 'Saving...', success: approve ? 'Application approved.' : 'Application denied.' });
        if (data) onDone();
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-md">
                <TitleRow icon={approve ? CheckIcon : BanIcon} tone={approve ? 'success' : 'destructive'} title={`${approve ? 'Approve' : 'Deny'} ${license} License?`} />
                <div className="flex items-center gap-3 rounded-md border bg-card p-3">
                    <LicenseTile licenseType={application.licenseType} />
                    <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{name}</div>
                        <div className="text-sm text-muted-foreground tabular-nums">{application.citizenid}</div>
                    </div>
                    <div className="text-right text-sm">
                        <div className="text-xs text-muted-foreground">{approve ? 'Fee Paid' : 'Fee Refunded'}</div>
                        <div className={cn('font-semibold tabular-nums', !approve && 'text-warning-inline')}>{moneyFormat.format(application.fee)}</div>
                    </div>
                </div>
                <NoteField value={note} onChange={setNote} label="Note for the Applicant" maxLength={500} />
                <DialogFooter>
                    <Button variant="outline-muted" onClick={onClose}>Cancel</Button>
                    <Button variant={approve ? 'success' : 'destructive'} onClick={handleSubmit}>{approve ? 'Approve' : 'Deny'}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
