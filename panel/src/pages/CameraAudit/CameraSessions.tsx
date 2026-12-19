import { useState, type FormEvent } from "react";
import { ChevronLeftIcon, ChevronRightIcon, CctvIcon, Loader2Icon, SearchIcon, TriangleAlertIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
    KINDS, KindFilter, KindTile, SnapshotFacts, SnapshotFrame, ScreenshotViewer, distanceTone, formatBasis, formatCloseReason,
    formatDateTime, formatDuration, formatMeters, formatShortTime, formatTime, useCameraDetail, useCameraSessions,
    type CameraSession, type CameraSnapshot,
} from "./cameraAuditShared";

/**
 * Direction A, Split Review: sessions on the left, the chosen session on the right with its facts,
 * one large snapshot and the whole film strip, so staff step through a session without a dialog.
 */
function SessionPane({ session }: { session: CameraSession }) {
    const detail = useCameraDetail(session.session);
    const snapshots = detail.data?.snapshots ?? [];
    const [pickedId, setPickedId] = useState<string | null>(null);
    const [viewing, setViewing] = useState<CameraSnapshot | null>(null);
    const picked = snapshots.find((snapshot) => snapshot.id === pickedId) ?? snapshots.find((snapshot) => snapshot.screenshotUrl) ?? snapshots[0];
    const kind = KINDS[session.kind];
    const stats = [
        { label: 'Length', value: formatDuration(session.durationSeconds), tone: session.durationSeconds === undefined ? 'text-success-inline' : '' },
        { label: 'Snapshots', value: String(session.snapshots), tone: '' },
        { label: 'Screenshots', value: String(session.screenshots), tone: '' },
        { label: 'Missed', value: String(session.missed), tone: session.missed ? 'text-amber-300' : 'text-muted-foreground' },
        { label: 'Farthest', value: formatMeters(session.farthestFromPed), tone: distanceTone(session.farthestFromPed).text },
    ];

    return (
        <div className="flex min-h-0 flex-col">
            <header className="flex flex-wrap items-start gap-3 border-b px-5 py-4">
                <KindTile kind={session.kind} className="size-10" />
                <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-semibold leading-6">{session.name}</h2>
                    <div className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                        <span className="tabular-nums">{session.citizenid}</span>
                        <span className={kind.tone}>{kind.label}{session.sceneName ? `: ${session.sceneName}` : ''}</span>
                        {session.basis && <span>{formatBasis(session.basis)}</span>}
                    </div>
                </div>
                <div className="text-right text-sm">
                    <div className="tabular-nums">{formatDateTime(session.openedAt)}{session.closedAt ? ` to ${formatShortTime(session.closedAt)}` : ''}</div>
                    <div className="text-muted-foreground">{session.closeReason ? formatCloseReason(session.closeReason) : <span className="text-success-inline">Still open</span>}</div>
                </div>
            </header>
            <dl className="grid grid-cols-5 divide-x border-b bg-background/40">
                {stats.map((stat) => (
                    <div key={stat.label} className="px-4 py-2.5">
                        <dt className="text-xs text-muted-foreground">{stat.label}</dt>
                        <dd className={cn('text-base font-semibold tabular-nums', stat.tone)}>{stat.value}</dd>
                    </div>
                ))}
            </dl>
            {detail.error ? <div className="p-8 text-center text-sm text-destructive-inline">{detail.error.message}</div>
                : !detail.data ? <div className="flex items-center justify-center p-8 text-sm text-muted-foreground"><Loader2Icon className="mr-2 size-4 animate-spin" />Loading</div>
                : !picked ? <div className="p-8 text-center text-sm text-muted-foreground">This session has no snapshots.</div>
                : (
                    <div className="min-h-0 flex-1 overflow-y-auto">
                        <div className="grid gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
                            <SnapshotFrame snapshot={picked} className="aspect-video w-full self-start" onOpen={() => setViewing(picked)} />
                            <div className="space-y-3">
                                <div className="text-sm font-semibold tabular-nums">{formatTime(picked.takenAt)}</div>
                                <SnapshotFacts snapshot={picked} />
                            </div>
                        </div>
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2 border-t bg-background/40 p-4">
                            {snapshots.map((snapshot) => (
                                <button
                                    key={snapshot.id}
                                    type="button"
                                    onClick={() => setPickedId(snapshot.id)}
                                    className={cn('rounded-md p-1 text-left transition-colors', snapshot.id === picked.id ? 'bg-secondary ring-1 ring-sky-400' : 'hover:bg-secondary/50')}
                                >
                                    {snapshot.screenshotUrl
                                        ? <img src={snapshot.screenshotUrl} alt="" className="aspect-video w-full rounded border object-cover" />
                                        : <SnapshotFrame snapshot={snapshot} className="aspect-video w-full" />}
                                    <div className="mt-1 flex items-center justify-between text-[11px] tabular-nums">
                                        <span className="text-muted-foreground">{formatTime(snapshot.takenAt)}</span>
                                        {snapshot.distanceFromPed !== undefined && <span className={distanceTone(snapshot.distanceFromPed).text}>{Math.round(snapshot.distanceFromPed)} m</span>}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            <ScreenshotViewer snapshot={viewing} onClose={() => setViewing(null)} />
        </div>
    );
}

export default function CameraSessions() {
    const sessions = useCameraSessions();
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const selected = sessions.sessions.find((session) => session.session === selectedId) ?? sessions.sessions[0];

    function handleSearch(event: FormEvent) {
        event.preventDefault();
        sessions.applySearch();
    }

    let list: React.ReactNode;
    if (sessions.list.error) list = <div className="px-4 py-8 text-center text-sm text-destructive-inline">{sessions.list.error.message}</div>;
    else if (!sessions.list.data) list = <div className="flex items-center justify-center px-4 py-8 text-sm text-muted-foreground"><Loader2Icon className="mr-2 size-4 animate-spin" />Loading</div>;
    else if (!sessions.sessions.length) list = <div className="px-4 py-8 text-center text-sm text-muted-foreground">No camera sessions in the last 30 days match.</div>;
    else list = (
        <ul className="divide-y">
            {sessions.sessions.map((session) => {
                const active = selected?.session === session.session;
                return (
                    <li key={session.session}>
                        <button
                            type="button"
                            data-session={session.session}
                            onClick={() => setSelectedId(session.session)}
                            className={cn('flex w-full items-center gap-3 border-l-2 px-3 py-2.5 text-left transition-colors', active ? 'border-l-sky-400 bg-secondary/70' : 'border-l-transparent hover:bg-secondary/40')}
                        >
                            <KindTile kind={session.kind} />
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                    <span className="truncate font-medium">{session.name}</span>
                                    <span className="text-xs text-muted-foreground tabular-nums">{session.citizenid}</span>
                                </div>
                                <div className="text-xs text-muted-foreground tabular-nums">{formatDateTime(session.openedAt)}</div>
                            </div>
                            <div className="text-right text-xs tabular-nums">
                                <div className={session.durationSeconds === undefined ? 'text-success-inline' : undefined}>{formatDuration(session.durationSeconds)}</div>
                                <div className="flex items-center justify-end gap-1.5">
                                    {session.missed > 0 && <TriangleAlertIcon className="size-3 text-amber-300" />}
                                    <span className={distanceTone(session.farthestFromPed).text}>{formatMeters(session.farthestFromPed)}</span>
                                </div>
                            </div>
                        </button>
                    </li>
                );
            })}
        </ul>
    );

    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
                <KindFilter value={sessions.kind} onChange={sessions.setKind} />
                <form className="relative flex items-center" onSubmit={handleSearch}>
                    <SearchIcon className="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" />
                    <Input className="h-8 w-60 pl-8" maxLength={64} placeholder="Name or citizen ID" value={sessions.search} onChange={(event) => sessions.setSearch(event.target.value)} />
                </form>
            </div>
            {sessions.list.data && !sessions.sessions.length ? (
                <div className="flex flex-col items-center gap-3 rounded-lg border bg-card py-16 text-sm text-muted-foreground shadow-sm">
                    <span className="flex size-10 items-center justify-center rounded-lg border bg-background text-sky-300"><CctvIcon className="size-5" /></span>
                    No camera sessions in the last 30 days match.
                </div>
            ) : (
            <div className="grid h-[calc(100vh-16rem)] min-h-[32rem] overflow-hidden rounded-lg border bg-card shadow-sm lg:grid-cols-[23rem_minmax(0,1fr)]">
                <aside className="flex min-h-0 flex-col border-r bg-background/40">
                    <h2 className="flex items-center gap-2 border-b px-3 py-2.5 text-sm font-semibold">
                        Sessions<span className="font-normal text-muted-foreground tabular-nums">{sessions.total}</span>
                    </h2>
                    <div className="min-h-0 flex-1 overflow-y-auto">{list}</div>
                    {sessions.pages > 1 && (
                        <div className="flex items-center justify-between border-t px-3 py-2 text-sm text-muted-foreground">
                            <span className="tabular-nums">Page {sessions.page} of {sessions.pages}</span>
                            <div className="flex gap-1">
                                <Button size="xs" variant="outline-muted" disabled={sessions.page <= 1} onClick={() => sessions.setPage(sessions.page - 1)} aria-label="Previous Page"><ChevronLeftIcon className="size-4" /></Button>
                                <Button size="xs" variant="outline-muted" disabled={sessions.page >= sessions.pages} onClick={() => sessions.setPage(sessions.page + 1)} aria-label="Next Page"><ChevronRightIcon className="size-4" /></Button>
                            </div>
                        </div>
                    )}
                </aside>
                {selected ? <SessionPane key={selected.session} session={selected} /> : (
                    <div className="m-auto flex flex-col items-center gap-3 text-sm text-muted-foreground">
                        <span className="flex size-10 items-center justify-center rounded-lg border bg-background text-sky-300"><CctvIcon className="size-5" /></span>
                        No session to review.
                    </div>
                )}
            </div>
            )}
        </div>
    );
}
