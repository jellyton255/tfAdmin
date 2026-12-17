import { useState, type FormEvent } from "react";
import { CarIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEverfallPermissions, useEverfallQuery } from "@/hooks/everfall";
import AllowlistSection from "@/pages/Allowlist/AllowlistSection";

/** Everfall: an owned vehicle by plate (vehicles.byPlate), as the in-game vehicle lookup shows it. */
type VehicleDetails = {
    plate: string;
    vehicle: string;
    citizenid: string;
    garage?: string;
    depotprice: number;
    deploymentStatus?: string;
    status: {
        fuel?: number;
        engine: number;
        body: number;
        upgrades: { engine: number; transmission: number; suspension: number; brakes: number; turbo: boolean; armor: boolean };
    };
};

const moneyFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

function Row({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
            <span className="text-muted-foreground">{label}</span>
            <span className="font-medium text-right">{children}</span>
        </div>
    );
}

function Lookup() {
    const [plate, setPlate] = useState('');
    const [applied, setApplied] = useState('');
    const vehicle = useEverfallQuery<VehicleDetails>(applied ? 'vehicles.byPlate' : null, { plate: applied });

    function handleSearch(event: FormEvent) {
        event.preventDefault();
        setApplied(plate.trim().toUpperCase());
    }

    const upgrades = vehicle.data?.status.upgrades;
    return (
        <AllowlistSection
            title="Vehicle Lookup"
            error={vehicle.error}
            isLoading={!!applied && !vehicle.data && !vehicle.error}
            emptyMessage={!applied ? 'Search for a plate.' : null}
            controls={(
                <form className="flex gap-2" onSubmit={handleSearch}>
                    <Input className="h-8 w-40 font-mono uppercase" maxLength={16} placeholder="Plate" value={plate} onChange={(event) => setPlate(event.target.value)} />
                    <Button size="sm" type="submit" disabled={!plate.trim()}>Search</Button>
                </form>
            )}
        >
            {vehicle.data && upgrades && (<>
                <Row label="Plate"><span className="font-mono">{vehicle.data.plate}</span></Row>
                <Row label="Model"><span className="font-mono">{vehicle.data.vehicle}</span></Row>
                <Row label="Owner"><span className="font-mono">{vehicle.data.citizenid}</span></Row>
                <Row label="Status">{vehicle.data.deploymentStatus ?? 'Stored'}</Row>
                <Row label="Garage">{vehicle.data.garage ?? '—'}</Row>
                <Row label="Depot Fee">{moneyFormat.format(vehicle.data.depotprice)}</Row>
                <Row label="Fuel">{vehicle.data.status.fuel !== undefined ? `${Math.round(vehicle.data.status.fuel)}%` : '—'}</Row>
                <Row label="Engine and Body">{vehicle.data.status.engine}% · {vehicle.data.status.body}%</Row>
                <Row label="Upgrades">
                    Engine {upgrades.engine} · Transmission {upgrades.transmission} · Suspension {upgrades.suspension} · Brakes {upgrades.brakes}
                    {upgrades.turbo ? ' · Turbo' : ''}{upgrades.armor ? ' · Armor' : ''}
                </Row>
            </>)}
        </AllowlistSection>
    );
}

export default function VehicleLookupPage() {
    const { has, isLoading, data } = useEverfallPermissions();
    return (
        <div className="flex flex-col w-full gap-4 pb-4 [&>header]:mb-0">
            <PageHeader title="Vehicles" icon={<CarIcon />} />
            <div className="flex flex-col gap-4 mx-2 md:mx-0">
                {isLoading || !has('vehicles.byPlate') || !data?.rank ? (
                    <AllowlistSection
                        title="Vehicle Lookup"
                        isLoading={isLoading}
                        emptyMessage={!has('vehicles.byPlate') ? 'This server does not offer vehicle lookup yet.' : 'Only Everfall staff can look up vehicles.'}
                    />
                ) : <Lookup />}
            </div>
        </div>
    );
}
