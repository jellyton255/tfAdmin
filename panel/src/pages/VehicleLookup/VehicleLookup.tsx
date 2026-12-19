import { useState, type ReactNode } from "react";
import { CarIcon, Loader2Icon, SearchIcon, SearchXIcon, TriangleAlertIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import VehicleImage from "@/components/VehicleImage";
import { Input } from "@/components/ui/input";
import {
    CopyCitizenId, FlagChip, Meter, Pips, StatusPill, UPGRADE_MAX, UPGRADE_ROWS, moneyFormat, usePlateSearch, useVehicleLookup, vehicleStatus,
    type VehicleDetails,
} from "./VehicleLookup.shared";

/**
 * Direction C, split inspector: a fixed rail holds the search and every plate searched this visit;
 * the right pane inspects the selected one with a status band and upgrade levels as a table.
 */

function RailItem({ plate, selected, onSelect }: { plate: string; selected: boolean; onSelect: () => void }) {
    const result = useVehicleLookup(plate);
    let dot = 'bg-muted-foreground/40';
    let meta: ReactNode = 'Looking up';
    if (result.kind === 'found') {
        dot = vehicleStatus(result.vehicle).dot;
        meta = result.vehicle.label ?? result.vehicle.vehicle;
    } else if (result.kind === 'missing') {
        meta = 'Not found';
    } else if (result.kind === 'failed') {
        dot = 'bg-destructive';
        meta = 'Failed';
    }
    return (
        <button
            type="button"
            onClick={onSelect}
            className={cn(
                'flex w-full items-center gap-3 rounded-md px-3 py-2 text-left',
                selected ? 'bg-secondary' : 'hover:bg-secondary/50',
            )}
        >
            <span className={cn('size-2 shrink-0 rounded-full', dot)} />
            <span className="min-w-0 grow">
                <span className="block truncate font-mono text-sm font-semibold">{plate}</span>
                <span className={cn('block truncate text-xs', result.kind === 'found' ? 'text-muted-foreground' : 'text-muted-foreground/70')}>{meta}</span>
            </span>
        </button>
    );
}

function Band({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="min-w-0 px-4 py-3">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="mt-1">{children}</div>
        </div>
    );
}

function Inspector({ vehicle }: { vehicle: VehicleDetails }) {
    const { upgrades } = vehicle.status;
    return (
        <div className="grid gap-4">
            <div className="flex items-center gap-3">
                <VehicleImage
                    key={vehicle.plate}
                    image={vehicle.image ?? null}
                    fallbacks={vehicle.imageFallbacks ?? []}
                    label={vehicle.label ?? vehicle.vehicle}
                    className="h-14 w-24"
                />
                <div className="min-w-0 grow">
                    <h2 className="font-mono text-xl font-bold tracking-wide">{vehicle.plate}</h2>
                    <p className="truncate text-sm text-muted-foreground">
                        {vehicle.label ? <><span className="font-medium text-foreground">{vehicle.label}</span> · {vehicle.vehicle}</> : vehicle.vehicle}
                    </p>
                </div>
            </div>
            <div className="grid grid-cols-2 divide-x overflow-hidden rounded-lg border bg-background sm:grid-cols-4">
                <Band label="Status"><StatusPill vehicle={vehicle} /></Band>
                <Band label="Owner"><CopyCitizenId citizenId={vehicle.citizenid} /></Band>
                <Band label="Garage"><span className="font-medium">{vehicle.garage ?? 'None'}</span></Band>
                <Band label="Depot Fee">
                    <span className={cn('font-semibold tabular-nums', vehicle.depotprice > 0 && 'text-warning-inline')}>{moneyFormat.format(vehicle.depotprice)}</span>
                </Band>
            </div>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
                <section className="grid content-start gap-4 rounded-lg border bg-card p-4">
                    <h3 className="text-sm font-semibold">Condition</h3>
                    <Meter label="Fuel" percent={vehicle.status.fuel} />
                    <Meter label="Engine" percent={vehicle.status.engine} />
                    <Meter label="Body" percent={vehicle.status.body} />
                </section>
                <section className="overflow-hidden rounded-lg border bg-card">
                    <h3 className="border-b px-4 py-3 text-sm font-semibold">Upgrades</h3>
                    <div className="divide-y">
                        {UPGRADE_ROWS.map(({ key, label }) => (
                            <div key={key} className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
                                <span className="text-muted-foreground">{label}</span>
                                <span className="flex items-center gap-3">
                                    <Pips level={upgrades[key]} />
                                    <span className="w-14 text-right tabular-nums">{upgrades[key] ? `${upgrades[key]} of ${UPGRADE_MAX}` : 'Stock'}</span>
                                </span>
                            </div>
                        ))}
                        <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
                            <span className="text-muted-foreground">Extras</span>
                            <span className="flex gap-2">
                                <FlagChip on={upgrades.turbo}>Turbo</FlagChip>
                                <FlagChip on={upgrades.armor}>Armor</FlagChip>
                            </span>
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
}

function PaneNotice({ icon, tone, title, children }: { icon: ReactNode; tone: string; title: string; children?: ReactNode }) {
    return (
        <div className="flex h-full min-h-72 flex-col items-center justify-center gap-3 text-center">
            <span className={cn('flex size-12 items-center justify-center rounded-lg [&>svg]:size-6', tone)}>{icon}</span>
            <h2 className="font-semibold">{title}</h2>
            {children}
        </div>
    );
}

function Pane({ plate }: { plate: string }) {
    const result = useVehicleLookup(plate);
    if (result.kind === 'found') return <Inspector vehicle={result.vehicle} />;
    if (result.kind === 'missing') {
        return (
            <PaneNotice icon={<SearchXIcon />} tone="bg-warning/15 text-warning-inline" title="No Owned Vehicle">
                <span className="font-mono text-sm text-muted-foreground">{plate}</span>
            </PaneNotice>
        );
    }
    if (result.kind === 'failed') {
        return (
            <PaneNotice icon={<TriangleAlertIcon />} tone="bg-destructive/15 text-destructive-inline" title="Lookup Failed">
                <span className="text-sm text-destructive-inline">{result.message}</span>
            </PaneNotice>
        );
    }
    return <PaneNotice icon={<Loader2Icon className="animate-spin" />} tone="bg-secondary text-muted-foreground" title={`Looking Up ${plate}`} />;
}

export default function VehicleLookup() {
    const [plates, setPlates] = useState<string[]>([]);
    const [selected, setSelected] = useState<string | null>(null);
    const search = usePlateSearch((plate) => {
        setPlates((current) => [plate, ...current.filter((entry) => entry !== plate)]);
        setSelected(plate);
    });

    return (
        <div className="grid min-h-[34rem] overflow-hidden rounded-lg border bg-card md:grid-cols-[16rem_minmax(0,1fr)]">
            <aside className="flex flex-col border-b bg-background/60 md:border-b-0 md:border-r">
                <form onSubmit={search.handleSubmit} className="border-b p-3">
                    <div className="relative">
                        <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            aria-label="Plate"
                            placeholder="Plate"
                            maxLength={16}
                            className="h-9 pl-8 font-mono uppercase placeholder:font-sans placeholder:normal-case"
                            value={search.draft}
                            onChange={(event) => search.setDraft(event.target.value)}
                        />
                    </div>
                </form>
                <div className="grid content-start gap-0.5 p-2">
                    {plates.map((plate) => (
                        <RailItem key={plate} plate={plate} selected={plate === selected} onSelect={() => setSelected(plate)} />
                    ))}
                    {!plates.length && <p className="px-3 py-6 text-center text-sm text-muted-foreground">No lookups yet.</p>}
                </div>
            </aside>
            <main className="min-w-0 p-5">
                {selected ? <Pane key={selected} plate={selected} /> : (
                    <PaneNotice icon={<CarIcon />} tone="bg-secondary text-muted-foreground" title="Look Up a Plate" />
                )}
            </main>
        </div>
    );
}
