import { CarIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { useEverfallPermissions } from "@/hooks/everfall";
import AllowlistSection from "@/pages/Allowlist/AllowlistSection";
import VehicleLookup from "./VehicleLookup";

/** Everfall: an owned vehicle by plate (vehicles.byPlate), as the in-game vehicle lookup shows it. */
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
                ) : <VehicleLookup />}
            </div>
        </div>
    );
}
