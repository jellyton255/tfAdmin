import { useState, type FormEvent } from "react";
import { CctvIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useEverfallPermissions, useEverfallQuery } from "@/hooks/everfall";
import AllowlistSection from "@/pages/Allowlist/AllowlistSection";

/**
 * Everfall: free camera and studio sessions players opened, with their snapshots
 * (cameraAudit.* operations). Shapes follow web/src/features/camera-audit/schemas.ts;
 * the server leaves out empty columns.
 */
type CameraKind = 'freecam' | 'studio' | 'scene_studio';
type CameraSession = {
    session: string;
    kind: CameraKind;
    citizenid: string;
    name: string;
    openedAt: string;
    closedAt?: string;
    closeReason?: string;
    durationSeconds?: number;
    snapshots: number;
    screenshots: number;
    missed: number;
    farthestFromPed?: number;
    sceneName?: string;
};
type CameraSnapshot = {
    id: string;
    takenAt: string;
    street?: string;
    distanceFromPed?: number;
    lookingAtKind?: string;
    lookingAtPlayer?: string;
    playersInView?: string;
    screenshotUrl?: string;
    screenshotError?: string;
    missing: boolean;
};

const PAGE_SIZE = 30;
const KIND_LABELS: Record<CameraKind, string> = { freecam: 'Free Camera', studio: 'Studio', scene_studio: 'Scene Studio' };
const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });
const timeFormat = new Intl.DateTimeFormat('en-US', { timeStyle: 'medium' });

function duration(seconds?: number) {
    if (seconds === undefined) return 'Open';
    if (seconds < 60) return `${seconds}s`;
    return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

function SessionDialog({ session, onClose }: { session: CameraSession; onClose: () => void }) {
    const detail = useEverfallQuery<{ snapshots: CameraSnapshot[] }>('cameraAudit.detail', { session: session.session });
    const snapshots = detail.data?.snapshots ?? [];
    return (
        <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{session.name} · {KIND_LABELS[session.kind]}</DialogTitle>
                </DialogHeader>
                <AllowlistSection
                    title="Snapshots"
                    count={detail.data ? String(snapshots.length) : undefined}
                    error={detail.error}
                    isLoading={!detail.data}
                    emptyMessage={detail.data && !snapshots.length ? 'This session has no snapshots.' : null}
                >
                    {snapshots.map((snapshot) => (
                        <div key={snapshot.id} className="flex gap-3 px-4 py-2.5 text-sm">
                            {snapshot.screenshotUrl ? (
                                <a href={snapshot.screenshotUrl} target="_blank" rel="noopener noreferrer" className="shrink-0">
                                    <img src={snapshot.screenshotUrl} alt="" className="h-20 w-36 rounded border object-cover bg-muted" />
                                </a>
                            ) : (
                                <div className="flex h-20 w-36 shrink-0 items-center justify-center rounded border bg-muted text-xs text-muted-foreground">
                                    {snapshot.missing ? 'Missed' : 'No Screenshot'}
                                </div>
                            )}
                            <div className="min-w-0 space-y-0.5">
                                <div className="font-medium tabular-nums">{timeFormat.format(new Date(snapshot.takenAt))}</div>
                                {snapshot.street && <div className="text-muted-foreground">{snapshot.street}</div>}
                                {snapshot.distanceFromPed !== undefined && (
                                    <div className="text-muted-foreground">{Math.round(snapshot.distanceFromPed)}m from their character</div>
                                )}
                                {snapshot.lookingAtPlayer && <div>Looking at {snapshot.lookingAtPlayer}</div>}
                                {snapshot.playersInView && <div className="text-muted-foreground">In view: {snapshot.playersInView}</div>}
                                {snapshot.screenshotError && <div className="text-destructive-inline">{snapshot.screenshotError}</div>}
                            </div>
                        </div>
                    ))}
                </AllowlistSection>
            </DialogContent>
        </Dialog>
    );
}

function Sessions() {
    const [kind, setKind] = useState('all');
    const [search, setSearch] = useState('');
    const [applied, setApplied] = useState('');
    const [page, setPage] = useState(1);
    const [open, setOpen] = useState<CameraSession | null>(null);
    const list = useEverfallQuery<{ sessions: CameraSession[]; total: number }>('cameraAudit.list', {
        kind,
        ...(applied ? { search: applied } : {}),
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
    });
    const sessions = list.data?.sessions ?? [];
    const pages = list.data ? Math.max(1, Math.ceil(list.data.total / PAGE_SIZE)) : 1;

    function handleSearch(event: FormEvent) {
        event.preventDefault();
        setApplied(search.trim());
        setPage(1);
    }

    return (<>
        <AllowlistSection
            title="Camera Sessions"
            count={list.data ? String(list.data.total) : undefined}
            error={list.error}
            isLoading={!list.data}
            emptyMessage={list.data && !sessions.length ? 'No camera sessions in the last 30 days match.' : null}
            controls={(
                <div className="flex flex-wrap gap-2">
                    <form className="flex gap-2" onSubmit={handleSearch}>
                        <Input className="h-8 w-48" maxLength={64} placeholder="Name or citizen ID" value={search} onChange={(event) => setSearch(event.target.value)} />
                        <Button size="sm" type="submit">Search</Button>
                    </form>
                    <Select value={kind} onValueChange={(value) => { setKind(value); setPage(1); }}>
                        <SelectTrigger className="w-40 h-8"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all" className="cursor-pointer">All Cameras</SelectItem>
                            {Object.entries(KIND_LABELS).map(([value, label]) => (
                                <SelectItem key={value} value={value} className="cursor-pointer">{label}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            )}
            footer={pages > 1 && (
                <div className="flex items-center justify-end gap-2 px-4 py-2 border-t text-sm text-muted-foreground">
                    <span className="tabular-nums">Page {page} of {pages}</span>
                    <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
                    <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
                </div>
            )}
        >
            <div className="overflow-x-auto">
                <Table>
                    <TableHeader>
                        <TableRow className="hover:bg-transparent">
                            <TableHead>Player</TableHead>
                            <TableHead>Camera</TableHead>
                            <TableHead className="text-right">Length</TableHead>
                            <TableHead className="text-right">Farthest</TableHead>
                            <TableHead className="text-right">Snapshots</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {sessions.map((session) => (
                            <TableRow key={session.session} className="cursor-pointer" onClick={() => setOpen(session)}>
                                <TableCell>
                                    <div className="font-medium truncate">{session.name}</div>
                                    <div className="text-xs text-muted-foreground truncate">
                                        {session.citizenid} · {dateFormat.format(new Date(session.openedAt))}
                                    </div>
                                </TableCell>
                                <TableCell className="whitespace-nowrap">
                                    {KIND_LABELS[session.kind]}{session.sceneName ? ` · ${session.sceneName}` : ''}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">{duration(session.durationSeconds)}</TableCell>
                                <TableCell className="text-right tabular-nums">
                                    {session.farthestFromPed !== undefined ? `${Math.round(session.farthestFromPed)}m` : '—'}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                    {session.snapshots}{session.missed ? ` (${session.missed} missed)` : ''}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
        </AllowlistSection>
        {open && <SessionDialog session={open} onClose={() => setOpen(null)} />}
    </>);
}

export default function CameraAuditPage() {
    const { can, has, isLoading, lacks } = useEverfallPermissions();
    return (
        <div className="flex flex-col w-full gap-4 pb-4 [&>header]:mb-0">
            <PageHeader title="Camera Audit" icon={<CctvIcon />} />
            <div className="flex flex-col gap-4 mx-2 md:mx-0">
                {isLoading || !has('cameraAudit.list') || !can('ReviewCameraAudit') ? (
                    <AllowlistSection
                        title="Camera Sessions"
                        isLoading={isLoading}
                        emptyMessage={!has('cameraAudit.list') ? 'This server does not offer the camera audit yet.' : lacks('Review Camera Audit')}
                    />
                ) : <Sessions />}
            </div>
        </div>
    );
}
