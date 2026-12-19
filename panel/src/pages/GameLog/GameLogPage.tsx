import { ScrollTextIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { useEverfallPermissions } from "@/hooks/everfall";
import AllowlistSection from "@/pages/Allowlist/AllowlistSection";
import GameLogList from "./GameLogList";

/** Everfall: the in-game Server Log panel, read from Loki through ef_administration (serverLog.list). */
export default function GameLogPage() {
    const { has, isLoading } = useEverfallPermissions();
    return (
        <div className="flex flex-col w-full gap-4 pb-4 [&>header]:mb-0">
            <PageHeader title="Game Log" icon={<ScrollTextIcon />} />
            <div className="flex flex-col gap-4 mx-2 md:mx-0">
                {isLoading || !has('serverLog.list') ? (
                    <AllowlistSection title="Game Log" isLoading={isLoading} emptyMessage="This server does not offer the game log yet." />
                ) : <GameLogList />}
            </div>
        </div>
    );
}
