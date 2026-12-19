import { useState } from "react";
import { BanIcon, WalletIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import GenericSpinner from "@/components/GenericSpinner";
import { IconTile } from "@/components/IconTile";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { PlayerCharacter } from "@shared/playerApiTypes";
import { reasonSchema, useCharacterAction } from "./CharacterActions";
import {
    cardDate, cardKey, cardKindIcon, cardKindLabel, cardStatus, expiryText, ReasonField, useInventoryActions, useWalletCards,
    useWalletNames, voidPayload, WalletUnavailable, type WalletCard,
} from "./CharacterInventory.parts";
import { EmptyRow, Pill, toneText } from "./parts";


/*
 * Wallet: each wallet the character carries as a rack of its cards. A card is
 * voided from its own face, through a confirmation that shows the card being removed.
 */

export default function CharacterWallet({ character }: { character: PlayerCharacter }) {
    const { cards, error } = useWalletCards(character.citizenId);
    const walletName = useWalletNames(character.citizenId);
    const allowed = useInventoryActions(character);
    const [now] = useState(() => Math.floor(Date.now() / 1000));
    const [voiding, setVoiding] = useState<WalletCard | null>(null);

    if (error) return <WalletUnavailable character={character} message={error} />;
    if (!cards) return <div className="py-6"><GenericSpinner msg="Loading Wallet..." /></div>;
    if (!cards.length) return <EmptyRow>No cards in their wallets.</EmptyRow>;

    const wallets = [...new Set(cards.map((card) => card.walletSlot))].map((walletSlot) => ({
        walletSlot,
        cards: cards.filter((card) => card.walletSlot === walletSlot),
    }));

    return (
        <div className="flex flex-col">
            {wallets.map((wallet) => (
                <section key={wallet.walletSlot} className="border-b last:border-b-0">
                    <div className="flex items-center gap-2.5 px-4 pb-2 pt-3">
                        <IconTile tone="info" size="sm"><WalletIcon /></IconTile>
                        <h4 className="text-sm font-semibold">{walletName(wallet.walletSlot)}</h4>
                        <span className="text-sm text-muted-foreground">Slot {wallet.walletSlot}</span>
                        <span className="ml-auto text-sm tabular-nums text-muted-foreground">{wallet.cards.length} Cards</span>
                    </div>
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-2.5 bg-muted/20 px-4 py-3">
                        {wallet.cards.map((card) => (
                            <CardFace key={cardKey(card)} card={card} now={now} onVoid={allowed.voidCard ? () => setVoiding(card) : undefined} />
                        ))}
                    </div>
                </section>
            ))}
            <Dialog open={voiding !== null} onOpenChange={(open) => !open && setVoiding(null)}>
                {voiding && (
                    <DialogContent className="sm:max-w-md">
                        <VoidCardForm character={character} card={voiding} walletName={walletName(voiding.walletSlot)} now={now} onClose={() => setVoiding(null)} />
                    </DialogContent>
                )}
            </Dialog>
        </div>
    );
}

function CardFace({ card, now, onVoid, className }: { card: WalletCard; now: number; onVoid?: () => void; className?: string }) {
    const status = cardStatus(card.status);
    return (
        <div className={cn(
            'flex flex-col gap-2 rounded-lg border bg-card p-3 shadow-sm',
            (card.status === 'expired' || card.status === 'redeemed') && 'bg-card/60',
            className,
        )}>
            <div className="flex items-center gap-2">
                <IconTile tone={status.tone} size="sm">{cardKindIcon(card.kind)}</IconTile>
                <span className="text-xs text-muted-foreground">{cardKindLabel(card.kind)}</span>
                <Pill tone={status.tone} className="ml-auto">{status.label}</Pill>
            </div>
            <div className="flex min-w-0 items-center gap-2.5">
                {card.photoUrl && (
                    <img src={card.photoUrl} alt="" className="h-12 w-10 shrink-0 rounded border object-cover" />
                )}
                <div className="min-w-0">
                    <div className="truncate font-semibold">{card.label}</div>
                    <div className="truncate font-mono text-xs text-muted-foreground">{card.serial ?? `Card Slot ${card.slot}`}</div>
                </div>
            </div>
            <div className="mt-auto flex items-center gap-2 border-t pt-2 text-xs">
                <span className={cn('tabular-nums', card.status === 'expiring' || card.status === 'expired' ? toneText[status.tone] : 'text-muted-foreground')}>
                    {card.status === 'redeemed' ? `Issued ${cardDate(card.issuedAt)}` : expiryText(card, now)}
                </span>
                {onVoid && (
                    <Button size="inline" variant="ghost-destructive" className="ml-auto h-6 gap-1 px-2 tracking-normal" onClick={onVoid}>
                        <BanIcon className="size-3.5" /> Void
                    </Button>
                )}
            </div>
        </div>
    );
}

function VoidCardForm({ character, card, walletName, now, onClose }: {
    character: PlayerCharacter;
    card: WalletCard;
    walletName: string;
    now: number;
    onClose: () => void;
}) {
    const action = useCharacterAction(character.citizenId, onClose);
    const [reason, setReason] = useState('');

    function submit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const parsed = reasonSchema.safeParse(reason);
        if (!parsed.success) return action.setError(parsed.error.issues[0]?.message ?? 'Give a reason.');
        action.send('character.voidWalletCard', voidPayload(card, parsed.data), 'Card voided.');
    }

    return (
        <form onSubmit={submit} className="grid gap-4">
            <DialogHeader>
                <DialogTitle>Void {card.label}?</DialogTitle>
            </DialogHeader>
            <div className="rounded-lg border border-dashed border-destructive/50 bg-destructive/5 p-3">
                <CardFace card={card} now={now} className="shadow-none" />
                <div className="mt-2.5 flex items-center gap-2 text-sm text-destructive-inline">
                    <BanIcon className="size-4 shrink-0" />
                    Removed from {walletName} for good
                </div>
            </div>
            <ReasonField value={reason} onChange={setReason} />
            {action.error && <p className="text-sm text-destructive-inline">{action.error}</p>}
            <DialogFooter className="gap-2">
                <Button type="button" variant="ghost-muted" onClick={onClose}>Cancel</Button>
                <Button type="submit" variant="destructive" disabled={action.pending}>{action.pending ? 'Working...' : 'Void Card'}</Button>
            </DialogFooter>
        </form>
    );
}
