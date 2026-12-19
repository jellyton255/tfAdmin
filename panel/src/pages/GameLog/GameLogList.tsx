import { Fragment, useState, type FormEvent } from "react";
import { ChevronLeftIcon, ChevronRightIcon, ChevronDownIcon, Layers2Icon, Loader2Icon, SearchIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { CATEGORIES, collapseRuns, formatLogDay, formatLogTime, useGameLog, runDetail } from "./gameLogShared";

/**
 * Direction A, Event Table: each line parsed into event, player and detail columns, repeats folded
 * into one row with a count, and a row opens in place to show every raw line it holds.
 */
export default function GameLogList() {
    const log = useGameLog();
    const [open, setOpen] = useState<string | null>(null);
    const runs = collapseRuns(log.entries);

    function handleSearch(event: FormEvent) {
        event.preventDefault();
        log.applySearch(log.search);
    }

    let body: React.ReactNode;
    if (log.page.error) body = <div className="px-4 py-10 text-center text-sm text-destructive-inline">{log.page.error.message}</div>;
    else if (!log.page.data) body = <div className="flex items-center justify-center px-4 py-10 text-sm text-muted-foreground"><Loader2Icon className="mr-2 size-4 animate-spin" />Loading</div>;
    else if (!runs.length) body = <div className="px-4 py-10 text-center text-sm text-muted-foreground">No log lines in the last 7 days match.</div>;
    else body = (
        <table className="w-full table-fixed text-sm">
            <colgroup><col className="w-36" /><col className="w-40" /><col className="w-48" /><col /><col className="w-10" /></colgroup>
            <thead className="sticky top-0 z-10 bg-card text-left text-xs text-muted-foreground">
                <tr className="border-b">
                    <th className="px-4 py-2 font-medium">Time</th>
                    <th className="px-2 py-2 font-medium">Event</th>
                    <th className="px-2 py-2 font-medium">Player</th>
                    <th className="px-2 py-2 font-medium">Detail</th>
                    <th />
                </tr>
            </thead>
            <tbody className="divide-y">
                {runs.map((run, index) => {
                    const { event } = run;
                    const Icon = event.icon;
                    const first = run.entries[0];
                    const last = run.entries.at(-1) ?? first;
                    const isOpen = open === run.key;
                    const newDay = index === 0 || formatLogDay(runs[index - 1].entries[0].at) !== formatLogDay(first.at);
                    return (
                        <Fragment key={run.key}>
                            {newDay && (
                                <tr className="bg-background/60"><td colSpan={5} className="px-4 py-1.5 text-xs font-medium text-muted-foreground">{formatLogDay(first.at)}</td></tr>
                            )}
                            <tr className={cn('cursor-pointer hover:bg-secondary/40', isOpen && 'bg-secondary/40')} onClick={() => setOpen(isOpen ? null : run.key)}>
                                <td className="px-4 py-1.5 text-muted-foreground tabular-nums whitespace-nowrap">
                                    {formatLogTime(first.at)}
                                </td>
                                <td className="px-2 py-1.5">
                                    <span className="flex items-center gap-2">
                                        <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-md', event.tile)}><Icon className="size-3.5" /></span>
                                        <span className={cn('truncate', event.tone)}>{event.label}</span>
                                    </span>
                                </td>
                                <td className="px-2 py-1.5">
                                    {event.player ? (
                                        <button
                                            type="button"
                                            className="max-w-full truncate font-medium hover:text-accent hover:underline"
                                            onClick={(click) => { click.stopPropagation(); log.applySearch(event.player ?? ''); }}
                                        >
                                            {event.player}
                                        </button>
                                    ) : <span className="text-muted-foreground">None</span>}
                                </td>
                                <td className="px-2 py-1.5">
                                    <span className="flex min-w-0 items-center gap-2">
                                        <span className="truncate">{runDetail(run)}</span>
                                        {event.citizenId && <span className="shrink-0 rounded border px-1.5 text-xs text-muted-foreground tabular-nums">{event.citizenId}</span>}
                                        {run.entries.length > 1 && (
                                            <span className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 text-xs text-amber-300 tabular-nums">
                                                <Layers2Icon className="size-3" />{run.entries.length} lines since {formatLogTime(last.at)}
                                            </span>
                                        )}
                                    </span>
                                </td>
                                <td className="pr-3 text-muted-foreground"><ChevronDownIcon className={cn('size-4 transition-transform', isOpen && 'rotate-180')} /></td>
                            </tr>
                            {isOpen && (
                                <tr className="bg-background">
                                    <td colSpan={5} className="px-4 py-2">
                                        <ul className="space-y-0.5 border-l-2 border-border pl-3">
                                            {run.entries.map((entry) => (
                                                <li key={entry.id} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 text-xs">
                                                    <span className="text-muted-foreground tabular-nums">{formatLogTime(entry.at)}</span>
                                                    <span className="font-mono wrap-break-word">{entry.message}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </td>
                                </tr>
                            )}
                        </Fragment>
                    );
                })}
            </tbody>
        </table>
    );

    return (
        <section className="overflow-hidden rounded-lg border bg-card shadow-sm">
            <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
                <div className="flex rounded-md border bg-background p-0.5">
                    {[{ value: 'all', label: 'All', icon: undefined, tone: '' }, ...CATEGORIES].map((option) => {
                        const Icon = option.icon;
                        const active = log.category === option.value;
                        return (
                            <button
                                key={option.value}
                                type="button"
                                onClick={() => log.setCategory(option.value)}
                                className={cn(
                                    'inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-sm transition-colors',
                                    active ? 'bg-secondary text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                                )}
                            >
                                {Icon && <Icon className={cn('size-3.5', active && option.tone)} />}{option.label}
                            </button>
                        );
                    })}
                </div>
                <form className="relative ml-auto flex items-center gap-2" onSubmit={handleSearch}>
                    <SearchIcon className="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" />
                    <Input className="h-8 w-64 pl-8" maxLength={64} placeholder="Search player, character or text" value={log.search} onChange={(event) => log.setSearch(event.target.value)} />
                    {log.applied && (
                        <Button type="button" size="xs" variant="ghost-muted" className="gap-1" onClick={() => log.applySearch('')}><XIcon className="size-3.5" />Clear</Button>
                    )}
                </form>
            </div>
            <div className="max-h-[calc(100vh-19rem)] overflow-y-auto">{body}</div>
            <div className="flex items-center justify-between gap-2 border-t px-4 py-2 text-sm text-muted-foreground">
                <span className="tabular-nums">{log.entries.length} lines in {runs.length} rows, page {log.pageNumber}</span>
                <div className="flex gap-2">
                    <Button size="xs" variant="outline-muted" className="gap-1" disabled={!log.hasNewer} onClick={log.newer}><ChevronLeftIcon className="size-4" />Newer</Button>
                    <Button size="xs" variant="outline-muted" className="gap-1" disabled={!log.hasOlder} onClick={log.older}>Older<ChevronRightIcon className="size-4" /></Button>
                </div>
            </div>
        </section>
    );
}
