import { useId, useState } from "react";
import {
    ArrowDownLeftIcon,
    ArrowLeftRightIcon,
    ArrowUpRightIcon,
    Building2Icon,
    CheckIcon,
    FileDownIcon,
    FlameIcon,
    LockIcon,
    MinusIcon,
    PiggyBankIcon,
    SnowflakeIcon,
    UserCogIcon,
    UserIcon,
    UsersIcon,
    WalletIcon,
    EyeIcon,
    EyeOffIcon,
    Undo2Icon,
    UnlockIcon,
    ShieldAlertIcon,
    ShieldCheckIcon,
    UserMinusIcon,
    type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { txToast } from "@/components/TxToaster";
import { useEverfallRequest } from "@/hooks/everfall";
import { cn } from "@/lib/utils";
import {
    NEW_MEMBER_PERMISSIONS,
    actionLabel,
    alertReasons,
    formatDate,
    moneyFormat,
    type Account,
    type Alert,
    type Direction,
    type Hold,
    type Member,
    type MemberPermissions,
    type Transaction,
} from "./banking.types";

/**
 * Everfall: building blocks shared by the Banking design directions. Colour carries one meaning
 * each: green credit, red debit and alerts, amber held funds, blue frozen.
 */
export type Tone = 'neutral' | 'info' | 'warning' | 'destructive' | 'success' | 'accent';

const TILE_TONES: Record<Tone, string> = {
    neutral: 'bg-secondary text-foreground border-border',
    info: 'bg-info-hint text-info-inline border-info/30',
    warning: 'bg-warning-hint text-warning-inline border-warning/30',
    destructive: 'bg-destructive-hint text-destructive-inline border-destructive/30',
    success: 'bg-success-hint text-success-inline border-success/30',
    accent: 'bg-accent/10 text-accent border-accent/30',
};
const TEXT_TONES: Record<Tone, string> = {
    neutral: 'text-foreground',
    info: 'text-info-inline',
    warning: 'text-warning-inline',
    destructive: 'text-destructive-inline',
    success: 'text-success-inline',
    accent: 'text-accent',
};

export function IconTile({ icon: Icon, tone = 'neutral', size = 'md', className }: {
    icon: LucideIcon;
    tone?: Tone;
    size?: 'sm' | 'md' | 'lg';
    className?: string;
}) {
    return (
        <span className={cn(
            'inline-flex shrink-0 items-center justify-center rounded-md border',
            size === 'sm' && 'size-7 [&>svg]:size-3.5',
            size === 'md' && 'size-9 [&>svg]:size-4',
            size === 'lg' && 'size-11 [&>svg]:size-5',
            TILE_TONES[tone],
            className,
        )}>
            <Icon />
        </span>
    );
}

const TYPE_ICONS: Record<Account['type'], LucideIcon> = { personal: UserIcon, shared: UsersIcon, business: Building2Icon };

/** The account's type icon, coloured by the state that matters most: frozen, then closed. */
export function AccountTile({ account, size }: { account: Pick<Account, 'type' | 'isFrozen' | 'status'>; size?: 'sm' | 'md' | 'lg' }) {
    if (account.isFrozen) return <IconTile icon={SnowflakeIcon} tone="info" size={size} />;
    return (
        <IconTile
            icon={TYPE_ICONS[account.type]}
            size={size}
            className={account.status === 'closed' ? 'border-dashed bg-transparent text-muted-foreground' : undefined}
        />
    );
}

export function Money({ amount, direction, tone, className }: {
    amount: number;
    direction?: Direction;
    tone?: Tone;
    className?: string;
}) {
    const resolved = tone ?? (direction === 'credit' ? 'success' : direction === 'debit' ? 'destructive' : 'neutral');
    return (
        <span className={cn('tabular-nums', TEXT_TONES[resolved], className)}>
            {direction === 'credit' ? '+' : direction === 'debit' ? '-' : ''}{moneyFormat.format(amount)}
        </span>
    );
}

export function DirectionIcon({ direction }: { direction?: Direction }) {
    if (direction === 'credit') return <ArrowDownLeftIcon className="size-4 text-success-inline" />;
    if (direction === 'debit') return <ArrowUpRightIcon className="size-4 text-destructive-inline" />;
    return <ArrowLeftRightIcon className="size-4 text-muted-foreground" />;
}

export function StateChip({ tone, icon: Icon, children }: { tone: Tone; icon?: LucideIcon; children: React.ReactNode }) {
    return (
        <span className={cn('inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-xs font-medium', TILE_TONES[tone])}>
            {Icon && <Icon className="size-3" />}
            {children}
        </span>
    );
}

export const PERMISSIONS: { key: keyof MemberPermissions; label: string; short: string; icon: LucideIcon }[] = [
    { key: 'canDeposit', label: 'Deposit', short: 'Deposit', icon: PiggyBankIcon },
    { key: 'canWithdraw', label: 'Withdraw', short: 'Withdraw', icon: WalletIcon },
    { key: 'canTransfer', label: 'Transfer', short: 'Transfer', icon: ArrowLeftRightIcon },
    { key: 'canExport', label: 'Export Statements', short: 'Export', icon: FileDownIcon },
    { key: 'canControlMembers', label: 'Manage Members', short: 'Manage', icon: UserCogIcon },
];

export function PermissionMark({ allowed }: { allowed: boolean }) {
    return allowed
        ? <CheckIcon className="size-4 text-success-inline" aria-label="Allowed" />
        : <MinusIcon className="size-4 text-muted-foreground/50" aria-label="Not allowed" />;
}

/** A labelled figure for record headers and summary strips. */
export function Figure({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
    return (
        <div className={cn('min-w-0', className)}>
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="mt-0.5 text-lg font-semibold leading-tight truncate">{children}</div>
        </div>
    );
}


//MARK: Changes
/** One banking change that needs a reason, as the directions describe it. */
export type BankingChange = {
    title: string;
    operation: string;
    payload: Record<string, unknown>;
    success: string;
    submitLabel: string;
    icon: LucideIcon;
    tone: Tone;
    facts?: { label: string; value: React.ReactNode }[];
    reasonKey?: 'reason' | 'note';
};

/** Runs one banking change with a fresh idempotency key; resolves whether it worked. */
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

function ReasonField({ value, onChange, label = 'Reason' }: { value: string; onChange: (value: string) => void; label?: string }) {
    const id = useId();
    return (
        <div className="flex flex-col gap-1.5">
            <Label htmlFor={id}>{label}</Label>
            <Textarea id={id} rows={3} maxLength={240} value={value} onChange={(event) => onChange(event.target.value)} />
        </div>
    );
}

function DialogTitleRow({ icon, tone, title }: { icon: LucideIcon; tone: Tone; title: string }) {
    return (
        <DialogHeader>
            <div className="flex items-center gap-3 pr-6">
                <IconTile icon={icon} tone={tone} />
                <DialogTitle className="leading-snug">{title}</DialogTitle>
            </div>
        </DialogHeader>
    );
}

function FactList({ facts }: { facts: { label: string; value: React.ReactNode }[] }) {
    return (
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 rounded-md border bg-card px-4 py-3 text-sm">
            {facts.map((fact) => (
                <div key={fact.label} className="contents">
                    <dt className="text-muted-foreground">{fact.label}</dt>
                    <dd className="text-right font-medium">{fact.value}</dd>
                </div>
            ))}
        </dl>
    );
}

export function ChangeDialog({ change, onClose, onDone }: { change: BankingChange; onClose: () => void; onDone: () => void }) {
    const [reason, setReason] = useState('');
    const action = useBankingSubmit();

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (action.pending) return;
        if (!reason.trim()) return action.setError('Enter a reason.');
        const done = await action.submit(change.operation, {
            ...change.payload,
            [change.reasonKey ?? 'reason']: reason.trim(),
        }, change.success);
        if (!done) return;
        onDone();
        onClose();
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-md">
                <form onSubmit={handleSubmit} className="grid gap-4">
                    <DialogTitleRow icon={change.icon} tone={change.tone} title={change.title} />
                    {change.facts && <FactList facts={change.facts} />}
                    <ReasonField value={reason} onChange={setReason} label={change.reasonKey === 'note' ? 'Note' : 'Reason'} />
                    {action.error && <p className="text-sm text-destructive-inline">{action.error}</p>}
                    <DialogFooter>
                        <Button type="button" variant="outline-muted" onClick={onClose}>Cancel</Button>
                        <Button
                            type="submit"
                            variant={change.tone === 'destructive' ? 'destructive' : change.tone === 'info' ? 'info' : change.tone === 'warning' ? 'warning' : 'default'}
                            disabled={action.pending}
                        >
                            {action.pending ? 'Working...' : change.submitLabel}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

type Destination = 'owner' | 'account' | 'discard';
const DESTINATIONS: { value: Destination; label: string; icon: LucideIcon; tone: Tone }[] = [
    { value: 'owner', label: "Owner's Personal Account", icon: UserIcon, tone: 'neutral' },
    { value: 'account', label: 'Another Account', icon: ArrowLeftRightIcon, tone: 'neutral' },
    { value: 'discard', label: 'Remove From the Economy', icon: FlameIcon, tone: 'destructive' },
];

export function CloseAccountDialog({ account, onClose, onDone }: {
    account: Pick<Account, 'id' | 'name' | 'balance' | 'iban' | 'ownerName'>;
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
        if (!done) return;
        onDone();
        onClose();
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-md">
                <form onSubmit={handleSubmit} className="grid gap-4">
                    <DialogTitleRow icon={LockIcon} tone="destructive" title={`Close ${account.name}?`} />
                    <div className="flex items-baseline justify-between rounded-md border bg-card px-4 py-3">
                        <span className="text-sm text-muted-foreground">Remaining Balance</span>
                        <Money amount={account.balance} className="text-xl font-semibold" />
                    </div>
                    <fieldset className="grid gap-1.5">
                        <legend className="mb-1.5 text-sm font-medium">Send Balance To</legend>
                        {DESTINATIONS.map((option) => (
                            <label
                                key={option.value}
                                className={cn(
                                    'flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm transition-colors',
                                    destination === option.value
                                        ? option.tone === 'destructive' ? 'border-destructive/60 bg-destructive-hint/60' : 'border-foreground/40 bg-secondary'
                                        : 'hover:bg-muted',
                                )}
                            >
                                <input
                                    type="radio"
                                    name="destination"
                                    className="sr-only"
                                    checked={destination === option.value}
                                    onChange={() => setDestination(option.value)}
                                />
                                <IconTile icon={option.icon} tone={option.tone} size="sm" />
                                <span className="flex-1 font-medium">{option.label}</span>
                                {option.value === 'owner' && account.ownerName && (
                                    <span className="text-muted-foreground">{account.ownerName}</span>
                                )}
                            </label>
                        ))}
                    </fieldset>
                    {destination === 'account' && (
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor={ibanId}>Destination IBAN</Label>
                            <Input id={ibanId} inputMode="numeric" className="tabular-nums" value={iban} onChange={(event) => setIban(event.target.value)} />
                        </div>
                    )}
                    <ReasonField value={reason} onChange={setReason} />
                    {action.error && <p className="text-sm text-destructive-inline">{action.error}</p>}
                    <DialogFooter>
                        <Button type="button" variant="outline-muted" onClick={onClose}>Cancel</Button>
                        <Button type="submit" variant="destructive" disabled={action.pending}>
                            {action.pending ? 'Working...' : 'Close Account'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function PermissionSwitches({ value, onChange }: { value: MemberPermissions; onChange: (value: MemberPermissions) => void }) {
    return (
        <div className="divide-y rounded-md border bg-card">
            {PERMISSIONS.map(({ key, label, icon: Icon }) => (
                <label key={key} className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm">
                    <Icon className={cn('size-4', value[key] ? 'text-foreground' : 'text-muted-foreground')} />
                    <span className={cn('flex-1', !value[key] && 'text-muted-foreground')}>{label}</span>
                    <Switch checked={value[key]} onCheckedChange={(checked) => onChange({ ...value, [key]: checked })} />
                </label>
            ))}
        </div>
    );
}

export function MemberAccessDialog({ accountId, member, onClose, onDone }: {
    accountId: number;
    member: Member;
    onClose: () => void;
    onDone: () => void;
}) {
    const [permissions, setPermissions] = useState<MemberPermissions>({
        canDeposit: member.canDeposit,
        canWithdraw: member.canWithdraw,
        canTransfer: member.canTransfer,
        canExport: member.canExport,
        canControlMembers: member.canControlMembers,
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
        if (!done) return;
        onDone();
        onClose();
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-md">
                <form onSubmit={handleSubmit} className="grid gap-4">
                    <DialogTitleRow icon={UserCogIcon} tone="accent" title={`Access for ${member.displayName ?? member.identifier}`} />
                    <PermissionSwitches value={permissions} onChange={setPermissions} />
                    <ReasonField value={reason} onChange={setReason} />
                    {action.error && <p className="text-sm text-destructive-inline">{action.error}</p>}
                    <DialogFooter>
                        <Button type="button" variant="outline-muted" onClick={onClose}>Cancel</Button>
                        <Button type="submit" disabled={action.pending}>{action.pending ? 'Working...' : 'Save Access'}</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function AddMemberDialog({ account, onClose, onDone }: {
    account: Pick<Account, 'id' | 'name'>;
    onClose: () => void;
    onDone: () => void;
}) {
    const [citizenid, setCitizenid] = useState('');
    const [permissions, setPermissions] = useState<MemberPermissions>(NEW_MEMBER_PERMISSIONS);
    const [reason, setReason] = useState('');
    const action = useBankingSubmit();
    const citizenId = useId();

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (action.pending) return;
        if (!citizenid.trim()) return action.setError('Enter a citizen ID.');
        if (!reason.trim()) return action.setError('Enter a reason.');
        const done = await action.submit('banking.addMember', {
            accountId: account.id,
            citizenid: citizenid.trim().toUpperCase(),
            permissions,
            reason: reason.trim(),
        }, 'Member added.');
        if (!done) return;
        onDone();
        onClose();
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-md">
                <form onSubmit={handleSubmit} className="grid gap-4">
                    <DialogTitleRow icon={UsersIcon} tone="accent" title={`Add Member to ${account.name}`} />
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor={citizenId}>Citizen ID</Label>
                        <Input id={citizenId} className="uppercase tabular-nums" value={citizenid} onChange={(event) => setCitizenid(event.target.value)} />
                    </div>
                    <PermissionSwitches value={permissions} onChange={setPermissions} />
                    <ReasonField value={reason} onChange={setReason} />
                    {action.error && <p className="text-sm text-destructive-inline">{action.error}</p>}
                    <DialogFooter>
                        <Button type="button" variant="outline-muted" onClick={onClose}>Cancel</Button>
                        <Button type="submit" disabled={action.pending}>{action.pending ? 'Working...' : 'Add Member'}</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}


//MARK: Change builders
export function freezeChange(account: Pick<Account, 'id' | 'name' | 'balance' | 'isFrozen'>): BankingChange {
    return {
        title: `${account.isFrozen ? 'Unfreeze' : 'Freeze'} ${account.name}?`,
        operation: account.isFrozen ? 'banking.unfreezeAccount' : 'banking.freezeAccount',
        payload: { accountId: account.id },
        success: account.isFrozen ? 'Account unfrozen.' : 'Account frozen.',
        submitLabel: account.isFrozen ? 'Unfreeze' : 'Freeze',
        icon: SnowflakeIcon,
        tone: 'info',
        facts: [{ label: 'Balance', value: <Money amount={account.balance} /> }],
    };
}

export function trackChange(account: Pick<Account, 'id' | 'name' | 'iban'>, tracked: boolean): BankingChange {
    return tracked ? {
        title: `Stop Tracking ${account.name}?`,
        operation: 'banking.untrackAccount',
        payload: { accountId: account.id },
        success: 'Account untracked.',
        submitLabel: 'Untrack',
        icon: EyeOffIcon,
        tone: 'neutral',
    } : {
        title: `Track ${account.name}?`,
        operation: 'banking.trackAccount',
        payload: { iban: account.iban },
        success: 'Account tracked.',
        submitLabel: 'Track',
        icon: EyeIcon,
        tone: 'accent',
    };
}

export function reverseChange(transaction: Transaction): BankingChange {
    return {
        title: `Reverse ${actionLabel(transaction.action)}?`,
        operation: 'banking.reverse',
        payload: { transactionId: transaction.id },
        success: 'Transaction reversed.',
        submitLabel: 'Reverse',
        icon: Undo2Icon,
        tone: 'warning',
        facts: [
            { label: 'Amount', value: <Money amount={transaction.amount} direction={transaction.direction} /> },
            { label: 'Account', value: transaction.accountName ?? transaction.accountIban ?? '--' },
            { label: 'Description', value: transaction.description ?? '--' },
            { label: 'Date', value: formatDate(transaction.createdAt) },
        ],
    };
}

export function releaseChange(hold: Hold): BankingChange {
    return {
        title: `Release ${moneyFormat.format(hold.amount)}?`,
        operation: 'banking.releaseHold',
        payload: { holdId: hold.id },
        success: 'Hold released.',
        submitLabel: 'Release',
        icon: UnlockIcon,
        tone: 'warning',
        facts: [
            ...(hold.accountName ? [{ label: 'Account', value: hold.accountName }] : []),
            { label: 'Held For', value: hold.reason },
            { label: 'Since', value: formatDate(hold.createdAt) },
        ],
    };
}

export function alertChange(alert: Alert, resolve: boolean): BankingChange {
    return {
        title: resolve ? 'Resolve Alert?' : 'Acknowledge Alert?',
        operation: resolve ? 'banking.resolveAlert' : 'banking.acknowledgeAlert',
        payload: { alertId: alert.id },
        success: resolve ? 'Alert resolved.' : 'Alert acknowledged.',
        submitLabel: resolve ? 'Resolve' : 'Acknowledge',
        icon: resolve ? ShieldCheckIcon : ShieldAlertIcon,
        tone: resolve ? 'success' : 'destructive',
        reasonKey: 'note',
        facts: [
            { label: 'Account', value: alert.accountName ?? alert.accountIban ?? '--' },
            { label: 'Amount', value: <Money amount={alert.amount} /> },
            { label: 'Reason', value: alertReasons(alert).join(', ') || '--' },
        ],
    };
}

export function removeMemberChange(accountId: number, member: Member): BankingChange {
    return {
        title: `Remove ${member.displayName ?? member.identifier}?`,
        operation: 'banking.removeMember',
        payload: { accountId, memberId: Number(member.id) },
        success: 'Member removed.',
        submitLabel: 'Remove',
        icon: UserMinusIcon,
        tone: 'destructive',
    };
}
