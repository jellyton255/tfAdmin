import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useEverfallRequest } from "@/hooks/everfall";
import { txToast } from "@/components/TxToaster";

/**
 * Everfall: banking changes that need more than a reason: closing an account and changing what a
 * member may do. Payloads follow ef_administration's banking-management validators.
 */
export type BankingMemberPermissions = {
    canDeposit: boolean;
    canWithdraw: boolean;
    canTransfer: boolean;
    canExport: boolean;
    canControlMembers: boolean;
};

const PERMISSION_LABELS: { key: keyof BankingMemberPermissions; label: string }[] = [
    { key: 'canDeposit', label: 'Deposit' },
    { key: 'canWithdraw', label: 'Withdraw' },
    { key: 'canTransfer', label: 'Transfer' },
    { key: 'canExport', label: 'Export Statements' },
    { key: 'canControlMembers', label: 'Manage Members' },
];

type Destination = 'owner' | 'account' | 'discard';

/** Runs one banking change with a fresh idempotency key; returns whether it worked. */
function useBankingSubmit() {
    const everfallRequest = useEverfallRequest();
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    async function submit(operation: string, payload: Record<string, unknown>, success: string) {
        setPending(true);
        setError(null);
        try {
            await everfallRequest(operation, { ...payload, idempotencyKey: crypto.randomUUID() });
            txToast.success(success);
            return true;
        } catch (requestError) {
            setError(requestError instanceof Error ? requestError.message : String(requestError));
            return false;
        } finally {
            setPending(false);
        }
    }
    return { submit, pending, error, setError };
}

function ReasonField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
    const id = useId();
    return (
        <div className="flex flex-col space-y-1.5">
            <Label htmlFor={id}>Reason</Label>
            <Textarea id={id} rows={2} maxLength={240} value={value} onChange={(event) => onChange(event.target.value)} />
        </div>
    );
}

export function CloseAccountDialog({ account, onClose, onDone }: {
    account: { id: number; name: string; balance: number };
    onClose: () => void;
    onDone: () => void;
}) {
    const [destination, setDestination] = useState<Destination>('owner');
    const [iban, setIban] = useState('');
    const [reason, setReason] = useState('');
    const action = useBankingSubmit();
    const ibanId = useId();

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (action.pending) return;
        if (!reason.trim()) return action.setError('Enter a reason.');
        if (destination === 'account' && !/^\d{6}$/.test(iban.trim())) return action.setError('Enter a six-digit IBAN.');
        const balanceDestination = destination === 'account' ? { kind: 'account', iban: iban.trim() } : { kind: destination };
        const done = await action.submit('banking.closeAccount', {
            accountId: account.id,
            balanceDestination,
            reason: reason.trim(),
        }, 'Account closed.');
        if (done) {
            onDone();
            onClose();
        }
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent>
                <form onSubmit={handleSubmit} className="grid gap-4">
                    <DialogHeader>
                        <DialogTitle>Close {account.name}?</DialogTitle>
                    </DialogHeader>
                    <div className="flex flex-col space-y-1.5">
                        <Label>Remaining Balance</Label>
                        <Select value={destination} onValueChange={(value) => {
                            if (value === 'owner' || value === 'account' || value === 'discard') setDestination(value);
                        }}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="owner">Move to the Owner's Personal Account</SelectItem>
                                <SelectItem value="account">Move to Another Account</SelectItem>
                                <SelectItem value="discard">Remove From the Economy</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    {destination === 'account' && (
                        <div className="flex flex-col space-y-1.5">
                            <Label htmlFor={ibanId}>Destination IBAN</Label>
                            <Input id={ibanId} inputMode="numeric" value={iban} onChange={(event) => setIban(event.target.value)} />
                        </div>
                    )}
                    <ReasonField value={reason} onChange={setReason} />
                    {action.error && <p className="text-sm text-destructive-inline">{action.error}</p>}
                    <DialogFooter>
                        <Button type="submit" variant="destructive" disabled={action.pending}>
                            {action.pending ? 'Working...' : 'Close Account'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function MemberAccessDialog({ accountId, member, onClose, onDone }: {
    accountId: number;
    member: { id: string; name: string; permissions?: Partial<BankingMemberPermissions> };
    onClose: () => void;
    onDone: () => void;
}) {
    const [permissions, setPermissions] = useState<BankingMemberPermissions>({
        canDeposit: member.permissions?.canDeposit ?? false,
        canWithdraw: member.permissions?.canWithdraw ?? false,
        canTransfer: member.permissions?.canTransfer ?? false,
        canExport: member.permissions?.canExport ?? false,
        canControlMembers: member.permissions?.canControlMembers ?? false,
    });
    const [reason, setReason] = useState('');
    const action = useBankingSubmit();

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (action.pending) return;
        if (!reason.trim()) return action.setError('Enter a reason.');
        const done = await action.submit('banking.updateAccountMember', {
            accountId,
            memberId: Number(member.id),
            permissions,
            reason: reason.trim(),
        }, 'Member access changed.');
        if (done) {
            onDone();
            onClose();
        }
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent>
                <form onSubmit={handleSubmit} className="grid gap-4">
                    <DialogHeader>
                        <DialogTitle>Change Access for {member.name}</DialogTitle>
                    </DialogHeader>
                    <div className="grid grid-cols-2 gap-3">
                        {PERMISSION_LABELS.map(({ key, label }) => (
                            <label key={key} className="flex items-center gap-2 text-sm cursor-pointer">
                                <Checkbox
                                    checked={permissions[key]}
                                    onCheckedChange={(checked) => setPermissions({ ...permissions, [key]: checked === true })}
                                />
                                {label}
                            </label>
                        ))}
                    </div>
                    <ReasonField value={reason} onChange={setReason} />
                    {action.error && <p className="text-sm text-destructive-inline">{action.error}</p>}
                    <DialogFooter>
                        <Button type="submit" disabled={action.pending}>
                            {action.pending ? 'Working...' : 'Save Access'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
