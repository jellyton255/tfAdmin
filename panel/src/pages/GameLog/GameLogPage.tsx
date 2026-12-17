import { useState, type FormEvent } from "react";
import { ScrollTextIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useEverfallPermissions, useEverfallQuery } from "@/hooks/everfall";
import { tsToLocaleDateTimeString } from "@/lib/dateTime";
import AllowlistSection from "@/pages/Allowlist/AllowlistSection";

/**
 * Everfall: the in-game Server Log panel, read from Loki through ef_administration
 * (serverLog.list). Shapes follow web/src/features/server-log/server-log-contract.json.
 */
type GameLogEntry = { id: string; at: number; category: string; message: string };
type GameLogPage = { entries: GameLogEntry[]; before?: string };

const CATEGORY_LABELS: Record<string, string> = {
    joins: 'Joins',
    characters: 'Characters',
    drops: 'Drops',
    deaths: 'Deaths',
    staff: 'Staff',
};

function GameLog() {
    const [category, setCategory] = useState('all');
    const [search, setSearch] = useState('');
    const [applied, setApplied] = useState('');
    // Each page's cursor, so Previous returns to the page before.
    const [cursors, setCursors] = useState<string[]>([]);
    const before = cursors.at(-1);
    const page = useEverfallQuery<GameLogPage>('serverLog.list', {
        ...(category === 'all' ? {} : { category }),
        ...(applied ? { search: applied } : {}),
        ...(before ? { before } : {}),
    });
    const entries = page.data?.entries ?? [];

    function handleSearch(event: FormEvent) {
        event.preventDefault();
        setApplied(search.trim());
        setCursors([]);
    }

    return (
        <AllowlistSection
            title="Game Log"
            error={page.error}
            isLoading={!page.data}
            emptyMessage={page.data && !entries.length ? 'No log lines in the last 7 days match.' : null}
            controls={(
                <div className="flex flex-wrap gap-2">
                    <form className="flex gap-2" onSubmit={handleSearch}>
                        <Input className="h-8 w-56" maxLength={64} placeholder="Search" value={search} onChange={(event) => setSearch(event.target.value)} />
                        <Button size="sm" type="submit">Search</Button>
                    </form>
                    <Select value={category} onValueChange={(value) => { setCategory(value); setCursors([]); }}>
                        <SelectTrigger className="w-36 h-8"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all" className="cursor-pointer">All Categories</SelectItem>
                            {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                                <SelectItem key={value} value={value} className="cursor-pointer">{label}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            )}
            footer={(cursors.length > 0 || page.data?.before) && (
                <div className="flex items-center justify-end gap-2 px-4 py-2 border-t">
                    <Button size="sm" variant="outline" disabled={!cursors.length} onClick={() => setCursors(cursors.slice(0, -1))}>Newer</Button>
                    <Button size="sm" variant="outline" disabled={!page.data?.before} onClick={() => page.data?.before && setCursors([...cursors, page.data.before])}>Older</Button>
                </div>
            )}
        >
            {entries.map((entry) => (
                <div key={entry.id} className="grid grid-cols-[10.5rem_6rem_minmax(0,1fr)] max-md:grid-cols-[auto_minmax(0,1fr)] gap-x-4 px-4 py-1.5 text-sm hover:bg-muted/40">
                    <span className="text-muted-foreground tabular-nums whitespace-nowrap">{tsToLocaleDateTimeString(entry.at, 'short', 'medium')}</span>
                    <span className="text-muted-foreground">{CATEGORY_LABELS[entry.category] ?? entry.category}</span>
                    <span className="max-md:col-span-2 font-mono text-xs leading-5 whitespace-pre-wrap wrap-break-word">{entry.message}</span>
                </div>
            ))}
        </AllowlistSection>
    );
}

export default function GameLogPage() {
    const { has, isLoading } = useEverfallPermissions();
    return (
        <div className="flex flex-col w-full gap-4 pb-4 [&>header]:mb-0">
            <PageHeader title="Game Log" icon={<ScrollTextIcon />} />
            <div className="flex flex-col gap-4 mx-2 md:mx-0">
                {isLoading || !has('serverLog.list') ? (
                    <AllowlistSection title="Game Log" isLoading={isLoading} emptyMessage="This server does not offer the game log yet." />
                ) : <GameLog />}
            </div>
        </div>
    );
}
