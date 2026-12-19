import { useState } from "react";
import type { PlayerModalRefType } from "@/hooks/playerModal";
import GenericSpinner from "@/components/GenericSpinner";
import type { PlayerCharacter } from "@shared/playerApiTypes";
import { useEverfallPermissions } from "@/hooks/everfall";
import { CharacterAuditView, CharacterSectionView, CharacterViewTabs, type CharacterView } from "./CharacterSections";
import CharacterOverview from "./CharacterOverview";
import CharacterFinances from "./CharacterFinances";
import VehiclesSection from "./VehiclesSection";
import CharacterInventory from "./CharacterInventory";
import CharacterWallet from "./CharacterWallet";
import CharacterGroups from "./CharacterGroups";
import CharacterProgression from "./CharacterProgression";
import CharacterAccount from "./CharacterAccount";
import { EmptyRow, errorText, usePlayerCharacters } from "./parts";


function CharacterRecord({ character, siblings }: { character: PlayerCharacter; siblings: PlayerCharacter[] }) {
    const [view, setView] = useState<CharacterView>('vehicles');
    const { can, has } = useEverfallPermissions();
    const props = { character, siblings, can, has };

    return (
        <div className="flex flex-col gap-3">
            <CharacterOverview character={character} />
            <div className="rounded-lg border bg-card">
                <CharacterViewTabs view={view} onViewChange={setView} can={can} />
                {view === 'vehicles' ? <VehiclesSection character={character} siblings={siblings} />
                    : view === 'inventory' ? <CharacterInventory character={character} />
                    : view === 'finances' ? <CharacterFinances character={character} />
                    : view === 'groups' ? <CharacterGroups {...props} />
                    : view === 'progression' ? <CharacterProgression {...props} />
                    : view === 'wallet' ? <CharacterWallet character={character} />
                    : view === 'account' ? <CharacterAccount {...props} />
                    : view === 'audit' ? <CharacterAuditView citizenId={character.citizenId} />
                    : <CharacterSectionView key={view} citizenId={character.citizenId} section={view} />}
            </div>
        </div>
    );
}

/** One character of the player, picked from the rail or an overview card. */
export default function PlayerCharacterPage({ playerRef, citizenId }: { playerRef: PlayerModalRefType; citizenId: string }) {
    const swr = usePlayerCharacters(playerRef);
    if (swr.error) return <EmptyRow>Error: {errorText(swr.error)}</EmptyRow>;
    if (!swr.data) return <div className="py-10"><GenericSpinner msg="Loading Character..." /></div>;
    if ('error' in swr.data) return <EmptyRow>Error: {swr.data.error}</EmptyRow>;
    if (swr.data.status === 'unavailable') return <EmptyRow>{swr.data.reason}</EmptyRow>;
    const character = swr.data.characters.find((entry) => entry.citizenId === citizenId);
    if (!character) return <EmptyRow>This character no longer exists.</EmptyRow>;
    return <CharacterRecord key={citizenId} character={character} siblings={swr.data.characters} />;
}
