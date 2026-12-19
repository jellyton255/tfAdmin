import { useState } from "react";
import { LogInIcon, LogOutIcon, ShieldIcon, SkullIcon, UserRoundIcon, ZapOffIcon, type LucideIcon } from "lucide-react";
import { useEverfallQuery } from "@/hooks/everfall";

/**
 * Everfall: shared pieces for the game log directions. Lines come from Loki through
 * ef_administration serverLog.list (modules/server-log), 100 to a page, newest first.
 */
export type GameLogEntry = { id: string; at: number; category: string; message: string };
export type GameLogPage = { entries: GameLogEntry[]; before?: string };

export const CATEGORIES = [
    { value: 'joins', label: 'Joins', icon: LogInIcon, tone: 'text-emerald-300', tile: 'bg-emerald-500/15 text-emerald-300' },
    { value: 'characters', label: 'Characters', icon: UserRoundIcon, tone: 'text-sky-300', tile: 'bg-sky-500/15 text-sky-300' },
    { value: 'drops', label: 'Drops', icon: LogOutIcon, tone: 'text-zinc-300', tile: 'bg-zinc-500/20 text-zinc-300' },
    { value: 'deaths', label: 'Deaths', icon: SkullIcon, tone: 'text-rose-300', tile: 'bg-rose-500/15 text-rose-300' },
    { value: 'staff', label: 'Staff', icon: ShieldIcon, tone: 'text-amber-300', tile: 'bg-amber-500/15 text-amber-300' },
] as const;

export type EventKind = 'connected' | 'character' | 'disconnect' | 'crash' | 'death' | 'staff';
export type ParsedEvent = {
    kind: EventKind;
    label: string;
    icon: LucideIcon;
    tone: string;
    tile: string;
    /** The FiveM name the line is about. */
    player?: string;
    /** What happened, without the player's name. */
    detail: string;
    character?: string;
    citizenId?: string;
};

const KINDS: Record<EventKind, Pick<ParsedEvent, 'label' | 'icon' | 'tone' | 'tile'>> = {
    connected: { label: 'Connected', icon: LogInIcon, tone: 'text-emerald-300', tile: 'bg-emerald-500/15 text-emerald-300' },
    character: { label: 'Character', icon: UserRoundIcon, tone: 'text-sky-300', tile: 'bg-sky-500/15 text-sky-300' },
    disconnect: { label: 'Disconnected', icon: LogOutIcon, tone: 'text-zinc-300', tile: 'bg-zinc-500/20 text-zinc-300' },
    crash: { label: 'Crashed', icon: ZapOffIcon, tone: 'text-orange-300', tile: 'bg-orange-500/15 text-orange-300' },
    death: { label: 'Death', icon: SkullIcon, tone: 'text-rose-300', tile: 'bg-rose-500/15 text-rose-300' },
    staff: { label: 'Staff', icon: ShieldIcon, tone: 'text-amber-300', tile: 'bg-amber-500/15 text-amber-300' },
};

function event(kind: EventKind, fields: Omit<ParsedEvent, 'kind' | 'label' | 'icon' | 'tone' | 'tile'>): ParsedEvent {
    return { kind, ...KINDS[kind], ...fields };
}

/** Reads ef_logs' line formats; anything unrecognised keeps its whole text as the detail. */
export function parseEntry(entry: GameLogEntry): ParsedEvent {
    const message = entry.message;
    let match = message.match(/^\[Connected\] (.+?)( \[EF Tag: (\w+)\])?$/);
    if (match) return event('connected', { player: match[1], detail: match[3] ? `EF Tag ${match[3]}` : 'Joined the server' });
    match = message.match(/^\[Character Load\] (.+?) \[(.+?)\] \((\w+)\)$/);
    if (match) return event('character', { player: match[1], character: match[2], citizenId: match[3], detail: `Loaded ${match[2]}` });
    match = message.match(/^\[Crash\] (.+?) \((.+)\)$/);
    if (match) return event('crash', { player: match[1], detail: match[2] });
    match = message.match(/^\[Disconnect\] (.+?) \((.+)\)$/);
    if (match) return event('disconnect', { player: match[1], detail: match[2] });
    if (entry.category === 'deaths') {
        match = message.match(/^(.+?) killed (.+?) with (.+)$/);
        if (match) return event('death', { player: match[2], detail: `Killed by ${match[1]} with ${match[3]}` });
        return event('death', { detail: message });
    }
    if (entry.category === 'staff') {
        // Staff lines lead with the staff name, sometimes followed by a Discord ID.
        match = message.match(/^(\S+)(?: \d{17,20})? (.+)$/);
        if (match) return event('staff', { player: match[1], detail: match[2].charAt(0).toUpperCase() + match[2].slice(1) });
    }
    return event(entry.category === 'staff' ? 'staff' : 'disconnect', { detail: message });
}

/**
 * Consecutive lines that say the same thing, or one staff member's back-to-back actions (noclip
 * toggled thirty times), shown as one row.
 */
export type LogRun = { key: string; entries: GameLogEntry[]; event: ParsedEvent; details: string[] };

export function collapseRuns(entries: GameLogEntry[]) {
    const runs: LogRun[] = [];
    for (const entry of entries) {
        const event = parseEntry(entry);
        const last = runs.at(-1);
        const sameStaff = last && event.kind === 'staff' && last.event.kind === 'staff' && event.player !== undefined && last.event.player === event.player;
        if (last && (last.entries[0].message === entry.message || sameStaff)) {
            last.entries.push(entry);
            if (!last.details.includes(event.detail)) last.details.push(event.detail);
            continue;
        }
        runs.push({ key: entry.id, entries: [entry], event, details: [event.detail] });
    }
    return runs;
}

/** A run's detail: the one thing it says, or its first two kinds of action. */
export function runDetail(run: LogRun) {
    if (run.details.length === 1) return run.details[0];
    const [first, second] = run.details;
    const shown = `${first.replace(/\.$/, '')} and ${second.charAt(0).toLowerCase()}${second.slice(1)}`;
    return run.details.length > 2 ? `${shown} and ${run.details.length - 2} more` : shown;
}

/** The game log query with its filters and page cursors, as the current page keeps them. */
export function useGameLog() {
    const [category, setCategoryValue] = useState('all');
    const [search, setSearch] = useState('');
    const [applied, setApplied] = useState('');
    const [cursors, setCursors] = useState<string[]>([]);
    const before = cursors.at(-1);
    const page = useEverfallQuery<GameLogPage>('serverLog.list', {
        ...(category === 'all' ? {} : { category }),
        ...(applied ? { search: applied } : {}),
        ...(before ? { before } : {}),
    });
    const older = page.data?.before;
    return {
        page,
        entries: page.data?.entries ?? [],
        category,
        setCategory: (value: string) => { setCategoryValue(value); setCursors([]); },
        search,
        setSearch,
        applied,
        applySearch: (value: string) => { setSearch(value); setApplied(value.trim()); setCursors([]); },
        pageNumber: cursors.length + 1,
        hasNewer: cursors.length > 0,
        hasOlder: older !== undefined,
        newer: () => setCursors(cursors.slice(0, -1)),
        older: () => { if (older) setCursors([...cursors, older]); },
    };
}

const timeFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
const shortTimeFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const dayFormat = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const hourFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric' });
export const formatLogTime = (ts: number) => timeFormat.format(new Date(ts));
export const formatLogShortTime = (ts: number) => shortTimeFormat.format(new Date(ts));
export const formatLogDay = (ts: number) => dayFormat.format(new Date(ts));
export const formatLogHour = (ts: number) => hourFormat.format(new Date(ts));
