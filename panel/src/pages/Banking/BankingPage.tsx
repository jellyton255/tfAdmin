import { useState } from "react";
import { EllipsisIcon, EyeIcon, EyeOffIcon, LandmarkIcon, LockIcon, SearchIcon, SnowflakeIcon, Undo2Icon, UserPlusIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEverfallPermissions, useEverfallQuery } from "@/hooks/everfall";
import { cn } from "@/lib/utils";
import AllowlistSection from "@/pages/Allowlist/AllowlistSection";
import { AccountListTab, AlertsTab, AuditTab, EconomyTab, HoldsTab, InvoicesTab, TransactionsTab } from "./bankingTabs";
import {
    AccountTile,
    AddMemberDialog,
    ChangeDialog,
    CloseAccountDialog,
    DirectionIcon,
    Figure,
    MemberAccessDialog,
    Money,
    PERMISSIONS,
    PermissionMark,
    StateChip,
    freezeChange,
    releaseChange,
    removeMemberChange,
    reverseChange,
    trackChange,
    type BankingChange,
} from "./banking.parts";
import {
    PAGE_SIZE,
    actionLabel,
    formatAge,
    formatDate,
    moneyFormat,
    titleCase,
    type Account,
    type AccountDetails,
    type AccountType,
    type Member,
    type Overview,
    type Page,
} from "./banking.types";

/**
 * Direction A, Roster and Record: a narrow account roster on the left and the selected account's
 * full record beside it, so balances, members, holds and activity never push the list away.
 */
const TABS: { key: string; label: string; operation?: string; count?: (overview: Overview['overview']) => number }[] = [
    { key: 'accounts', label: 'Accounts' },
    { key: 'alerts', label: 'Alerts', count: (overview) => overview.openAlerts },
    { key: 'holds', label: 'Holds', count: (overview) => overview.activeHolds },
    { key: 'transactions', label: 'Transactions' },
    { key: 'frozen', label: 'Frozen', operation: 'banking.getFrozenAccounts', count: (overview) => overview.frozenAccounts },
    { key: 'tracked', label: 'Tracked', operation: 'banking.getTrackedAccounts', count: (overview) => overview.trackedAccounts },
    { key: 'invoices', label: 'Invoices', operation: 'banking.getInvoices' },
    { key: 'economy', label: 'Economy', operation: 'banking.getEconomySnapshot' },
    { key: 'audit', label: 'Audit Trail', operation: 'banking.getAuditTrail' },
];
const TYPE_FILTERS: { value: AccountType | 'all'; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'personal', label: 'Personal' },
    { value: 'shared', label: 'Shared' },
    { value: 'business', label: 'Business' },
];

function Roster({ selectedId, onSelect }: { selectedId: number | null; onSelect: (id: number) => void }) {
    const [search, setSearch] = useState('');
    const [query, setQuery] = useState('');
    const [type, setType] = useState<AccountType | 'all'>('all');
    const [page, setPage] = useState(1);
    const accounts = useEverfallQuery<Page<Account>>('banking.searchAccounts', {
        query,
        page,
        pageSize: PAGE_SIZE,
        sortBy: 'balance',
        sortDirection: 'desc',
        ...(type === 'all' ? {} : { accountType: type }),
    });
    const items = accounts.data?.items ?? [];
    const pages = accounts.data ? Math.max(1, Math.ceil(accounts.data.total / PAGE_SIZE)) : 1;
    const activeId = selectedId ?? items[0]?.id ?? null;

    function handleSearch(event: React.FormEvent) {
        event.preventDefault();
        setQuery(search.trim());
        setPage(1);
    }

    return (
        <section className="flex flex-col overflow-hidden rounded-lg border bg-card lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)]">
            <div className="flex flex-col gap-2 border-b p-3">
                <form onSubmit={handleSearch} className="relative">
                    <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        className="h-9 pl-8"
                        placeholder="Name, IBAN or citizen ID"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                    />
                </form>
                <div className="flex items-center gap-1 rounded-md bg-background p-0.5">
                    {TYPE_FILTERS.map((filter) => (
                        <button
                            key={filter.value}
                            type="button"
                            onClick={() => { setType(filter.value); setPage(1); }}
                            className={cn(
                                'flex-1 rounded-sm px-2 py-1 text-xs font-medium transition-colors',
                                type === filter.value ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:text-foreground',
                            )}
                        >
                            {filter.label}
                        </button>
                    ))}
                </div>
                <div className="flex items-center justify-between px-0.5 text-xs text-muted-foreground">
                    <span className="tabular-nums">{accounts.data ? `${accounts.data.total.toLocaleString('en-US')} Accounts` : 'Loading...'}</span>
                    <span>By Balance</span>
                </div>
            </div>
            {accounts.error && <div className="px-4 py-6 text-center text-sm text-destructive-inline">{accounts.error.message}</div>}
            {accounts.data && items.length === 0 && (
                <div className="px-4 py-6 text-center text-sm text-muted-foreground">No accounts match this search.</div>
            )}
            <div className="min-h-0 flex-1 divide-y overflow-y-auto">
                {items.map((account) => {
                    const active = account.id === activeId;
                    return (
                        <button
                            key={account.id}
                            type="button"
                            onClick={() => onSelect(account.id)}
                            className={cn(
                                'relative flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors',
                                active ? 'bg-secondary' : 'hover:bg-muted',
                            )}
                        >
                            {active && <span className="absolute inset-y-0 left-0 w-0.5 bg-accent" />}
                            <AccountTile account={account} size="sm" />
                            <span className="min-w-0 flex-1">
                                <span className={cn('block truncate text-sm font-medium', account.status === 'closed' && 'text-muted-foreground line-through')}>
                                    {account.name}
                                </span>
                                <span className="block truncate text-xs text-muted-foreground">
                                    <span className="tabular-nums">{account.iban}</span>
                                    {account.ownerName && account.ownerName !== account.name && <span className="ml-2">{account.ownerName}</span>}
                                </span>
                            </span>
                            <span className="shrink-0 text-right">
                                <Money amount={account.balance} className="block text-sm font-medium" />
                                {account.heldAmount > 0 && (
                                    <span className="block text-xs text-warning-inline tabular-nums">{moneyFormat.format(account.heldAmount)} Held</span>
                                )}
                            </span>
                        </button>
                    );
                })}
            </div>
            {pages > 1 && (
                <div className="flex items-center justify-between gap-2 border-t px-3 py-2 text-xs text-muted-foreground">
                    <span className="tabular-nums">Page {page} of {pages}</span>
                    <div className="flex gap-1">
                        <Button size="xs" variant="outline-muted" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
                        <Button size="xs" variant="outline-muted" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
                    </div>
                </div>
            )}
        </section>
    );
}

function RecordTabButton({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count: number }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                '-mb-px border-b-2 px-1 pb-2 text-sm font-medium transition-colors',
                active ? 'border-accent text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
        >
            {label}<span className="ml-1.5 tabular-nums text-muted-foreground">{count}</span>
        </button>
    );
}

function MembersTable({ accountId, members, onEdit, onChange }: {
    accountId: number;
    members: Member[];
    onEdit: (member: Member) => void;
    onChange: (change: BankingChange) => void;
}) {
    const { can, has } = useEverfallPermissions();
    const canManage = can('ManageBankingMembers');
    return (
        <Table>
            <TableHeader>
                <TableRow className="hover:bg-transparent">
                    <TableHead>Member</TableHead>
                    <TableHead>Access</TableHead>
                    {PERMISSIONS.map((permission) => (
                        <TableHead key={permission.key} className="w-16 text-center">{permission.short}</TableHead>
                    ))}
                    <TableHead />
                </TableRow>
            </TableHeader>
            <TableBody>
                {members.map((member) => (
                    <TableRow key={member.id}>
                        <TableCell>
                            <div className="font-medium">{member.displayName ?? '--'}</div>
                            <div className="text-xs text-muted-foreground tabular-nums">{member.identifier}</div>
                        </TableCell>
                        <TableCell>
                            {member.isOwner ? <StateChip tone="accent">Owner</StateChip> : <span className="text-muted-foreground">{titleCase(member.accessSource)}</span>}
                        </TableCell>
                        {PERMISSIONS.map((permission) => (
                            <TableCell key={permission.key}><div className="flex justify-center"><PermissionMark allowed={member[permission.key]} /></div></TableCell>
                        ))}
                        <TableCell className="whitespace-nowrap text-right">
                            {!member.isOwner && canManage && has('banking.updateAccountMember') && (
                                <Button size="xs" variant="ghost-muted" onClick={() => onEdit(member)}>Edit</Button>
                            )}
                            {!member.isOwner && canManage && (
                                <Button size="xs" variant="ghost-destructive" onClick={() => onChange(removeMemberChange(accountId, member))}>Remove</Button>
                            )}
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}

function AccountRecord({ accountId }: { accountId: number }) {
    const { can, has } = useEverfallPermissions();
    const query = useEverfallQuery<AccountDetails>('banking.account', { accountId });
    const [section, setSection] = useState<'activity' | 'members' | 'holds'>('activity');
    const [change, setChange] = useState<BankingChange | null>(null);
    const [dialog, setDialog] = useState<'close' | 'add' | null>(null);
    const [editing, setEditing] = useState<Member | null>(null);
    const refresh = () => query.mutate();
    const details = query.data;

    if (query.error || !details) {
        return <AllowlistSection title="Account" error={query.error} isLoading={!query.error} emptyMessage={null} />;
    }
    const { account } = details;
    const available = account.balance - account.heldAmount;
    const canTrack = can('ManageBankingTracking') && has('banking.trackAccount');
    const canClose = account.status !== 'closed' && can('DeleteBankAccount') && has('banking.closeAccount');

    return (
        <section className="overflow-hidden rounded-lg border bg-card">
            {change && <ChangeDialog change={change} onClose={() => setChange(null)} onDone={refresh} />}
            {dialog === 'close' && <CloseAccountDialog account={account} onClose={() => setDialog(null)} onDone={refresh} />}
            {dialog === 'add' && <AddMemberDialog account={account} onClose={() => setDialog(null)} onDone={refresh} />}
            {editing && <MemberAccessDialog accountId={account.id} member={editing} onClose={() => setEditing(null)} onDone={refresh} />}

            <div className="flex flex-wrap items-start gap-4 p-4">
                <AccountTile account={account} size="lg" />
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-lg font-semibold">{account.name}</h2>
                        {account.isFrozen && <StateChip tone="info" icon={SnowflakeIcon}>Frozen</StateChip>}
                        {details.tracked && <StateChip tone="accent" icon={EyeIcon}>Tracked</StateChip>}
                        {account.status === 'closed' && <StateChip tone="neutral" icon={LockIcon}>Closed</StateChip>}
                    </div>
                    <div className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                        <span>IBAN <span className="tabular-nums text-foreground">{account.iban}</span></span>
                        <span>{titleCase(account.type)}</span>
                        {account.ownerName && <span>Owned by <span className="text-foreground">{account.ownerName}</span></span>}
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    {can('ManageBankingLocks') && account.status !== 'closed' && (
                        <Button size="sm" variant="outline-info" onClick={() => setChange(freezeChange(account))}>
                            <SnowflakeIcon className="mr-1.5 size-4" />{account.isFrozen ? 'Unfreeze' : 'Freeze'}
                        </Button>
                    )}
                    {can('ManageBankingMembers') && account.status !== 'closed' && (
                        <Button size="sm" variant="outline-muted" onClick={() => setDialog('add')}>
                            <UserPlusIcon className="mr-1.5 size-4" />Add Member
                        </Button>
                    )}
                    {(canTrack || canClose) && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button size="sm" variant="outline-muted" className="px-2" aria-label="More Actions">
                                    <EllipsisIcon className="size-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                {canTrack && (
                                    <DropdownMenuItem onSelect={() => setChange(trackChange(account, details.tracked))}>
                                        {details.tracked ? <EyeOffIcon className="mr-2 size-4" /> : <EyeIcon className="mr-2 size-4" />}
                                        {details.tracked ? 'Stop Tracking' : 'Track Account'}
                                    </DropdownMenuItem>
                                )}
                                {canTrack && canClose && <DropdownMenuSeparator />}
                                {canClose && (
                                    <DropdownMenuItem className="text-destructive-inline" onSelect={() => setDialog('close')}>
                                        <LockIcon className="mr-2 size-4" />Close Account
                                    </DropdownMenuItem>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </div>

            <div className="mx-4 grid grid-cols-2 divide-x divide-y rounded-md border bg-background sm:grid-cols-4 sm:divide-y-0 [&>*]:px-4 [&>*]:py-3">
                <Figure label="Balance"><Money amount={account.balance} /></Figure>
                <Figure label="On Hold"><Money amount={account.heldAmount} tone={account.heldAmount > 0 ? 'warning' : 'neutral'} /></Figure>
                <Figure label="Available"><Money amount={available} tone={account.isFrozen ? 'info' : 'neutral'} /></Figure>
                <Figure label="Open Alerts">
                    <span className={cn('tabular-nums', details.alertCounts.open > 0 ? 'text-destructive-inline' : 'text-muted-foreground')}>
                        {details.alertCounts.open}
                    </span>
                </Figure>
            </div>

            <div className="mt-4 flex gap-5 border-b px-4">
                <RecordTabButton active={section === 'activity'} onClick={() => setSection('activity')} label="Activity" count={details.recentTransactions.length} />
                <RecordTabButton active={section === 'members'} onClick={() => setSection('members')} label="Members" count={details.members.length} />
                <RecordTabButton active={section === 'holds'} onClick={() => setSection('holds')} label="Holds" count={details.holds.length} />
            </div>

            {section === 'activity' && (
                details.recentTransactions.length === 0
                    ? <div className="px-4 py-8 text-center text-muted-foreground">This account has no transactions.</div>
                    : (
                        <Table>
                            <TableHeader>
                                <TableRow className="hover:bg-transparent">
                                    <TableHead className="w-40">Date</TableHead>
                                    <TableHead>Description</TableHead>
                                    <TableHead className="text-right">Amount</TableHead>
                                    <TableHead className="text-right">Balance After</TableHead>
                                    <TableHead className="w-24" />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {details.recentTransactions.map((transaction) => (
                                    <TableRow key={transaction.id} className={cn(transaction.reversedByTransactionId && 'opacity-60')}>
                                        <TableCell className="whitespace-nowrap text-muted-foreground">{formatDate(transaction.createdAt)}</TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2.5">
                                                <DirectionIcon direction={transaction.direction} />
                                                <div className="min-w-0">
                                                    <div className={cn('truncate', transaction.reversedByTransactionId && 'line-through')}>{transaction.description ?? '--'}</div>
                                                    <div className="text-xs text-muted-foreground">{actionLabel(transaction.action)}</div>
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-right font-medium"><Money amount={transaction.amount} direction={transaction.direction} /></TableCell>
                                        <TableCell className="text-right text-muted-foreground">
                                            {transaction.balanceAfter === undefined ? '--' : <Money amount={transaction.balanceAfter} tone="neutral" className="text-muted-foreground" />}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {transaction.reversedByTransactionId ? (
                                                <StateChip tone="warning" icon={Undo2Icon}>Reversed</StateChip>
                                            ) : can('ReverseBankingTransaction') && !transaction.reversesTransactionId ? (
                                                <Button size="xs" variant="ghost-muted" onClick={() => setChange(reverseChange(transaction))}>Reverse</Button>
                                            ) : null}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )
            )}
            {section === 'members' && (
                <MembersTable accountId={account.id} members={details.members} onEdit={setEditing} onChange={setChange} />
            )}
            {section === 'holds' && (
                details.holds.length === 0
                    ? <div className="px-4 py-8 text-center text-muted-foreground">No funds are on hold.</div>
                    : (
                        <div className="divide-y">
                            {details.holds.map((hold) => (
                                <div key={hold.id} className="flex items-center gap-4 px-4 py-3">
                                    <Money amount={hold.amount} tone="warning" className="w-28 shrink-0 font-semibold" />
                                    <div className="min-w-0 flex-1">
                                        <div className="truncate">{hold.reason}</div>
                                        <div className="text-xs text-muted-foreground">Held {formatAge(hold.createdAt)} ago</div>
                                    </div>
                                    {can('ManageBankingHolds') && (
                                        <Button size="xs" variant="outline-warning" onClick={() => setChange(releaseChange(hold))}>Release</Button>
                                    )}
                                </div>
                            ))}
                        </div>
                    )
            )}
        </section>
    );
}

export default function BankingPage() {
    const { can, has, isLoading, lacks } = useEverfallPermissions();
    const [tab, setTab] = useState('accounts');
    const [selectedId, setSelectedId] = useState<number | null>(null);
    const overview = useEverfallQuery<Overview>(has('banking.getOverview') ? 'banking.getOverview' : null);
    const accounts = useEverfallQuery<Page<Account>>(tab === 'accounts' && selectedId === null ? 'banking.searchAccounts' : null, {
        query: '', page: 1, pageSize: PAGE_SIZE, sortBy: 'balance', sortDirection: 'desc',
    });
    const recordId = selectedId ?? accounts.data?.items[0]?.id ?? null;

    function openAccount(accountId: number) {
        setSelectedId(accountId);
        setTab('accounts');
    }

    return (
        <div className="flex w-full flex-col gap-4 pb-4 [&>header]:mb-0">
            <PageHeader title="Banking" icon={<LandmarkIcon />} />
            {isLoading || !can('ViewBanking') ? (
                <div className="mx-2 md:mx-0">
                    <AllowlistSection title="Banking" isLoading={isLoading} emptyMessage={lacks('View Banking')} />
                </div>
            ) : (
                <div className="mx-2 flex flex-col gap-4 md:mx-0">
                    <Tabs value={tab} onValueChange={setTab}>
                        <TabsList>
                            {TABS.filter((item) => !item.operation || has(item.operation)).map((item) => {
                                const count = item.count && overview.data ? item.count(overview.data.overview) : 0;
                                return (
                                    <TabsTrigger key={item.key} value={item.key}>
                                        {item.label}
                                        {count > 0 && (
                                            <span className={cn(
                                                'ml-1.5 rounded-sm px-1 text-xs tabular-nums',
                                                item.key === 'alerts' ? 'bg-destructive-hint text-destructive-inline'
                                                    : item.key === 'holds' ? 'bg-warning-hint text-warning-inline'
                                                        : item.key === 'frozen' ? 'bg-info-hint text-info-inline'
                                                            : 'bg-secondary text-muted-foreground',
                                            )}>
                                                {count}
                                            </span>
                                        )}
                                    </TabsTrigger>
                                );
                            })}
                        </TabsList>
                    </Tabs>
                    {tab === 'accounts' && (
                        <div className="grid items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
                            <Roster selectedId={recordId} onSelect={setSelectedId} />
                            {recordId !== null && <AccountRecord key={recordId} accountId={recordId} />}
                        </div>
                    )}
                    {tab === 'alerts' && <AlertsTab />}
                    {tab === 'holds' && <HoldsTab />}
                    {tab === 'transactions' && <TransactionsTab />}
                    {(tab === 'frozen' || tab === 'tracked') && <AccountListTab key={tab} kind={tab} onOpen={openAccount} />}
                    {tab === 'invoices' && <InvoicesTab />}
                    {tab === 'economy' && <EconomyTab />}
                    {tab === 'audit' && <AuditTab />}
                </div>
            )}
        </div>
    );
}
