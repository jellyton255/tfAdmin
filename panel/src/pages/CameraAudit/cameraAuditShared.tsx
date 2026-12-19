import { useState } from "react";
import { ApertureIcon, ClapperboardIcon, ImageOffIcon, VideoIcon, type LucideIcon } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useEverfallQuery } from "@/hooks/everfall";
import { cn } from "@/lib/utils";

/**
 * Everfall: shared pieces for the camera audit directions. Shapes follow ef_administration
 * cameraAudit.list and cameraAudit.detail (modules/camera-audit/audit.lua); empty columns are left out.
 */
export type CameraKind = 'freecam' | 'studio' | 'scene_studio';
export type CameraSession = {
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
    basis?: string;
};
export type CameraSnapshot = {
    id: string;
    takenAt: string;
    camera?: string;
    lookingAt?: string;
    ped?: string;
    street?: string;
    distanceFromPed?: number;
    fov?: number;
    lookingAtKind?: string;
    lookingAtPlayer?: string;
    playersInView?: string;
    clock?: string;
    weather?: string;
    screenshotUrl?: string;
    screenshotError?: string;
    missing: boolean;
};
export type CameraDetail = { session: CameraSession; snapshots: CameraSnapshot[] };

export const PAGE_SIZE = 30;

export const KINDS: Record<CameraKind, { label: string; icon: LucideIcon; tile: string; tone: string }> = {
    freecam: { label: 'Free Camera', icon: VideoIcon, tile: 'bg-sky-500/15 text-sky-300', tone: 'text-sky-300' },
    studio: { label: 'Studio', icon: ApertureIcon, tile: 'bg-violet-500/15 text-violet-300', tone: 'text-violet-300' },
    scene_studio: { label: 'Scene Studio', icon: ClapperboardIcon, tile: 'bg-teal-500/15 text-teal-300', tone: 'text-teal-300' },
};

export function KindTile({ kind, className }: { kind: CameraKind; className?: string }) {
    const { icon: Icon, tile } = KINDS[kind];
    return <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-md', tile, className)}><Icon className="size-4" /></span>;
}

/** The session list with its filters and page, as the current page keeps them. */
export function useCameraSessions() {
    const [kind, setKindValue] = useState('all');
    const [search, setSearch] = useState('');
    const [applied, setApplied] = useState('');
    const [page, setPage] = useState(1);
    const list = useEverfallQuery<{ sessions: CameraSession[]; total: number }>('cameraAudit.list', {
        kind,
        ...(applied ? { search: applied } : {}),
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
    });
    return {
        list,
        sessions: list.data?.sessions ?? [],
        total: list.data?.total ?? 0,
        pages: list.data ? Math.max(1, Math.ceil(list.data.total / PAGE_SIZE)) : 1,
        page,
        setPage,
        kind,
        setKind: (value: string) => { setKindValue(value); setPage(1); },
        search,
        setSearch,
        applySearch: () => { setApplied(search.trim()); setPage(1); },
    };
}

export function useCameraDetail(session: string | null) {
    return useEverfallQuery<CameraDetail>(session ? 'cameraAudit.detail' : null, session ? { session } : {});
}

/** How far the camera went from the player's own character: far means it could watch others. */
export function distanceTone(meters: number | undefined) {
    if (meters === undefined) return { text: 'text-muted-foreground', bar: 'bg-muted-foreground/40' };
    if (meters >= 500) return { text: 'text-rose-300', bar: 'bg-rose-400' };
    if (meters >= 150) return { text: 'text-amber-300', bar: 'bg-amber-400' };
    return { text: 'text-emerald-300', bar: 'bg-emerald-400' };
}

const CLOSE_REASONS = new Map([
    ['closed', 'Closed by the player'],
    ['incapacitated', 'Player incapacitated'],
    ['item_removed', 'Item removed'],
    ['unloaded', 'Character unloaded'],
    ['stopped', 'Resource stopped'],
    ['superseded', 'Replaced by a newer session'],
    ['revoked', 'Access revoked'],
    ['error', 'Error'],
    ['expired', 'Session expired'],
    ['replaced', 'Replaced by a newer session'],
    ['player_dropped', 'Player disconnected'],
    ['resource_stop', 'Resource stopped'],
    ['authorization_revoked', 'Access revoked'],
    ['permission_revoked', 'Access revoked'],
    ['access_changed', 'Access changed'],
    ['scene_not_found', 'Scene removed'],
    ['bucket_changed', 'Routing bucket changed'],
    ['snapshot_unavailable', 'Snapshot unavailable'],
]);
export const formatCloseReason = (reason: string) => CLOSE_REASONS.get(reason) ?? reason;
export const formatBasis = (basis: string) => basis === 'duty' ? 'On Duty' : basis === 'staff' ? 'Staff' : basis;

const WEATHER = new Map([
    ['EXTRASUNNY', 'Extra Sunny'], ['CLEAR', 'Clear'], ['NEUTRAL', 'Neutral'], ['SMOG', 'Smog'], ['FOGGY', 'Foggy'],
    ['OVERCAST', 'Overcast'], ['CLOUDS', 'Clouds'], ['CLEARING', 'Clearing'], ['RAIN', 'Rain'], ['THUNDER', 'Thunder'],
    ['SNOW', 'Snow'], ['BLIZZARD', 'Blizzard'], ['SNOWLIGHT', 'Light Snow'], ['XMAS', 'Christmas Snow'],
]);
export const formatWeather = (weather: string) => WEATHER.get(weather) ?? weather;

/** The player's game clock, such as 9:14 PM. */
export function formatGameClock(clock: string) {
    const time = clock.match(/^(\d{2}):(\d{2})$/);
    if (!time) return clock;
    const hour = Number(time[1]);
    return `${hour % 12 || 12}:${time[2]} ${hour < 12 ? 'AM' : 'PM'}`;
}

export function formatDuration(seconds: number | undefined) {
    if (seconds === undefined) return 'Open';
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    if (minutes < 60) return rest ? `${minutes}m ${rest}s` : `${minutes}m`;
    return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export const formatMeters = (meters: number | undefined) => meters === undefined ? 'None' : `${Math.round(meters).toLocaleString('en-US')} m`;

/** Players the server saw in view, as name and citizen ID without the server number. */
export function viewers(playersInView: string | undefined) {
    return (playersInView ?? '').split(';').map((part) => part.trim()).filter(Boolean)
        .map((part) => part.replace(/, player \d+\)$/, ')'));
}
export const lookingAtPlayer = (value: string | undefined) => value?.replace(/, player \d+\)$/, ')');

const dateTimeFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const timeFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
const shortTimeFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const dayFormat = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
export const formatDateTime = (iso: string) => dateTimeFormat.format(new Date(iso));
export const formatTime = (iso: string) => timeFormat.format(new Date(iso));
export const formatShortTime = (iso: string) => shortTimeFormat.format(new Date(iso));
export const formatDay = (iso: string) => dayFormat.format(new Date(iso));

/** A snapshot's picture, or why there is none. */
export function SnapshotFrame({ snapshot, className, onOpen }: { snapshot: CameraSnapshot; className?: string; onOpen?: () => void }) {
    if (snapshot.screenshotUrl) {
        return (
            <button type="button" onClick={onOpen} className={cn('block overflow-hidden rounded-md border bg-background', className)}>
                <img src={snapshot.screenshotUrl} alt="" className="size-full object-cover" />
            </button>
        );
    }
    const missed = snapshot.missing;
    return (
        <div className={cn(
            'flex flex-col items-center justify-center gap-1 rounded-md border text-xs',
            missed ? 'border-amber-500/30 bg-amber-500/5 text-amber-300' : snapshot.screenshotError ? 'border-rose-500/30 bg-rose-500/5 text-rose-300' : 'bg-background text-muted-foreground',
            className,
        )}>
            <ImageOffIcon className="size-4" />
            {missed ? 'Missed' : snapshot.screenshotError ? 'Failed' : 'Pose Only'}
        </div>
    );
}

/** A screenshot at full size. */
export function ScreenshotViewer({ snapshot, onClose }: { snapshot: CameraSnapshot | null; onClose: () => void }) {
    return (
        <Dialog open={snapshot !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent className="max-w-5xl p-3">
                <DialogTitle className="px-1 text-sm">{snapshot ? `${formatTime(snapshot.takenAt)}${snapshot.street ? `, ${snapshot.street}` : ''}` : ''}</DialogTitle>
                {snapshot?.screenshotUrl && <img src={snapshot.screenshotUrl} alt="" className="w-full rounded-md border" />}
            </DialogContent>
        </Dialog>
    );
}

/** The kind filter as a segmented control, every option visible. */
export function KindFilter({ value, onChange }: { value: string; onChange: (value: string) => void }) {
    const options: { value: string; label: string; icon?: LucideIcon; tone?: string }[] = [
        { value: 'all', label: 'All' },
        ...Object.entries(KINDS).map(([kind, meta]) => ({ value: kind, label: meta.label, icon: meta.icon, tone: meta.tone })),
    ];
    return (
        <div className="flex rounded-md border bg-background p-0.5">
            {options.map((option) => {
                const Icon = option.icon;
                const active = value === option.value;
                return (
                    <button
                        key={option.value}
                        type="button"
                        onClick={() => onChange(option.value)}
                        className={cn(
                            'inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-sm whitespace-nowrap transition-colors',
                            active ? 'bg-secondary text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        {Icon && <Icon className={cn('size-3.5', active && option.tone)} />}{option.label}
                    </button>
                );
            })}
        </div>
    );
}

/** What the server recorded with a snapshot, one fact per line. */
export function SnapshotFacts({ snapshot, wide }: { snapshot: CameraSnapshot; wide?: boolean }) {
    if (snapshot.missing) return <p className="text-sm text-amber-300">The game did not answer this snapshot.</p>;
    const people = viewers(snapshot.playersInView);
    const conditions = [snapshot.clock && formatGameClock(snapshot.clock), snapshot.weather && formatWeather(snapshot.weather)].filter(Boolean).join(', ');
    const rows: { label: string; value: React.ReactNode }[] = [
        { label: 'Street', value: snapshot.street ?? 'Unknown' },
        { label: 'From Character', value: <span className={distanceTone(snapshot.distanceFromPed).text}>{formatMeters(snapshot.distanceFromPed)}</span> },
        { label: 'Looking At', value: snapshot.lookingAtPlayer ? <span className="text-accent">{lookingAtPlayer(snapshot.lookingAtPlayer)}</span> : (snapshot.lookingAtKind ? snapshot.lookingAtKind.charAt(0).toUpperCase() + snapshot.lookingAtKind.slice(1) : 'Nothing') },
        { label: 'In View', value: people.length ? <span className="flex flex-col">{people.map((person) => <span key={person}>{person}</span>)}</span> : 'No players' },
        ...(conditions ? [{ label: 'Conditions', value: conditions }] : []),
        ...(snapshot.camera ? [{ label: 'Camera', value: <span className="tabular-nums">{snapshot.camera}</span> }] : []),
        ...(snapshot.screenshotError ? [{ label: 'Screenshot', value: <span className="text-rose-300">{snapshot.screenshotError}</span> }] : []),
    ];
    return (
        <dl className={cn('grid content-start gap-x-3 gap-y-1.5 text-sm', wide ? 'grid-cols-[7rem_minmax(0,1fr)_7rem_minmax(0,1fr)]' : 'grid-cols-[7.5rem_minmax(0,1fr)]')}>
            {rows.map((row) => (<div key={row.label} className="contents"><dt className="text-muted-foreground">{row.label}</dt><dd className="min-w-0 wrap-break-word">{row.value}</dd></div>))}
        </dl>
    );
}
