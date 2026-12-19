import { useId, useState, type ReactNode } from "react";
import { ArrowRightIcon, SnowflakeIcon } from "lucide-react";
import GenericSpinner from "@/components/GenericSpinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { IconTile } from "@/components/IconTile";
import { cn } from "@/lib/utils";
import type { PlayerCharacter } from "@shared/playerApiTypes";
import { useCharacterAction } from "./CharacterActions";
import {
    AccountPermissions, accountType, bankEntryOut, changeTone, invoiceTones, moneyAccounts, moneyPlan, moneyText,
    ReasonField, signedMoney, submitMoney, useFinances, useLaunchGate, useMoneyDraft, whenText, words,
    type FinanceSource, type Finances, type MoneyAccount, type MoneyMode,
} from "./CharacterSections.kit";
import { errorText, Pill } from "./parts";


/*
 * Finances: the three balances Set Money writes sit on top as figures, each
 * with its own Set button that opens an editor under the board. The editor sets an exact amount or adds
 * and removes from the read balance, and shows the resulting balance before it sends. Below, the bank
 * accounts as a compact table and the ledgers behind one row of tabs.
 */

const modes: { mode: MoneyMode; label: string }[] = [
    { mode: 'set', label: 'Set To' },
    { mode: 'add', label: 'Add' },
    { mode: 'remove', label: 'Remove' },
];

function MoneyEditor({ character, account, draft, onClose }: {
    character: PlayerCharacter;
    account: MoneyAccount;
    draft: ReturnType<typeof useMoneyDraft>;
    onClose: () => void;
}) {
    const action = useCharacterAction(character.citizenId, onClose);
    const amountId = useId();
    const { mode, text, reason } = draft.draft;
    const plan = moneyPlan(mode, text, account.balance);
    const known = account.balance !== null;

    return (
        <form
            className="grid gap-4 rounded-lg border bg-card p-4 shadow-sm"
            onSubmit={(event) => { event.preventDefault(); if (!action.pending) submitMoney(action, account.type, plan, reason); }}
        >
            <div className="flex flex-wrap items-end gap-4">
                <div className="grid gap-1.5">
                    <span className="text-sm font-medium leading-none">Change</span>
                    <div className="inline-flex h-10 rounded-md border bg-background p-0.5">
                        {modes.map((entry) => (
                            <button
                                key={entry.mode}
                                type="button"
                                disabled={!known && entry.mode !== 'set'}
                                aria-pressed={mode === entry.mode}
                                onClick={() => draft.setMode(entry.mode)}
                                className={cn(
                                    'rounded-[5px] px-3 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                                    mode === entry.mode ? 'bg-secondary font-medium text-secondary-foreground' : 'text-muted-foreground hover:text-foreground',
                                )}
                            >
                                {entry.label}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="grid w-48 gap-1.5">
                    <Label htmlFor={amountId}>{mode === 'set' ? 'New Balance' : 'Amount'}</Label>
                    <div className="relative">
                        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">$</span>
                        <Input id={amountId} autoFocus inputMode="numeric" autoComplete="off" className="pl-7 text-right tabular-nums" value={text} onChange={(event) => draft.setText(event.target.value)} />
                    </div>
                </div>
                <div className="flex h-10 min-w-0 grow items-center gap-3 rounded-md border bg-muted/30 px-3 text-sm">
                    <span className="text-muted-foreground">{account.label}</span>
                    <span className="tabular-nums">{moneyText(account.balance)}</span>
                    <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground" />
                    <span className="font-semibold tabular-nums">{plan && 'amount' in plan ? moneyText(plan.amount) : '—'}</span>
                    {plan && 'amount' in plan && plan.change !== null && (
                        <span className={cn('ml-auto tabular-nums', changeTone(plan.change))}>{signedMoney(plan.change)}</span>
                    )}
                </div>
            </div>
            {plan && 'error' in plan && <p className="-mt-2 text-sm text-destructive-inline">{plan.error}</p>}
            <div className="flex items-end gap-3">
                <ReasonField value={reason} onChange={draft.setReason} className="grow" />
                <Button type="button" variant="ghost-muted" onClick={onClose}>Cancel</Button>
                <Button type="submit" className="min-w-44" disabled={action.pending || !plan || 'error' in plan}>
                    {action.pending ? 'Setting...' : plan && 'amount' in plan ? `Set ${account.label} to ${moneyText(plan.amount)}` : `Set ${account.label}`}
                </Button>
            </div>
            {action.error && <p className="text-sm text-destructive-inline">{action.error}</p>}
        </form>
    );
}

function BalanceBoard({ character }: { character: PlayerCharacter }) {
    const gate = useLaunchGate(character);
    const draft = useMoneyDraft();
    const [open, setOpen] = useState(false);
    const accounts = moneyAccounts(character);
    const account = accounts.find((entry) => entry.type === draft.draft.type);
    const canSet = gate('setMoney') === 'ready';

    return (
        <div className="grid gap-3">
            <div className="grid grid-cols-3 gap-3">
                {accounts.map((entry) => {
                    const active = open && entry.type === draft.draft.type;
                    return (
                        <div key={entry.type} className={cn('flex items-center gap-3 rounded-lg border bg-card px-4 py-3', active && 'border-foreground/40 bg-secondary/40')}>
                            <IconTile tone={entry.tone}>{entry.icon}</IconTile>
                            <div className="min-w-0 grow">
                                <div className="text-xs text-muted-foreground">{entry.label}</div>
                                <div className={cn('truncate text-xl font-semibold tabular-nums', entry.balance === null ? 'text-muted-foreground' : 'text-success-inline')}>
                                    {entry.balance === null ? 'Not Read' : moneyText(entry.balance)}
                                </div>
                            </div>
                            {canSet && (
                                <Button size="xs" variant={active ? 'secondary' : 'outline-muted'} aria-label={`Set ${entry.label}`} onClick={() => { draft.choose(entry.type); setOpen(true); }}>
                                    Set
                                </Button>
                            )}
                        </div>
                    );
                })}
            </div>
            {open && account && <MoneyEditor key={account.type} character={character} account={account} draft={draft} onClose={() => setOpen(false)} />}
        </div>
    );
}

//MARK: Ledgers
const th = 'whitespace-nowrap px-4 py-2 text-left text-xs font-medium text-muted-foreground';
const td = 'border-t px-4 py-2';

function SourceState({ source, children }: { source: FinanceSource<unknown>; children: ReactNode }) {
    if (!source.available) return <p className="px-4 py-6 text-center text-sm text-muted-foreground">{source.error ?? 'Unavailable on this server.'}</p>;
    if (!source.rows.length) return <p className="px-4 py-6 text-center text-sm text-muted-foreground">None</p>;
    return <div className="overflow-x-auto">{children}</div>;
}

function Amount({ value, out }: { value: number; out: boolean }) {
    return <span className={cn('font-medium tabular-nums', out ? 'text-destructive-inline' : 'text-success-inline')}>{signedMoney(out ? -value : value)}</span>;
}

type LedgerTab = 'cash' | 'bank' | 'invoices' | 'holds' | 'risk';

function Ledgers({ finances, page, setPage }: { finances: Finances; page: number; setPage: (page: number) => void }) {
    const [tab, setTab] = useState<LedgerTab>('bank');
    const accountById = new Map(finances.accounts.rows.map((account) => [account.id, account]));
    const tabs: { tab: LedgerTab; label: string; count: number; alert?: boolean }[] = [
        { tab: 'bank', label: 'Bank', count: finances.bank.count },
        { tab: 'cash', label: 'Cash', count: finances.cash.count },
        { tab: 'invoices', label: 'Invoices', count: finances.invoices.count, alert: finances.invoices.rows.some((row) => row.status === 'overdue') },
        { tab: 'holds', label: 'Holds', count: finances.holds.count, alert: finances.holds.rows.some((row) => row.status === 'active') },
        { tab: 'risk', label: 'Risk', count: finances.risk.count, alert: finances.risk.rows.some((row) => row.flagged) },
    ];

    return (
        <div className="rounded-lg border bg-card">
            <div className="flex items-center gap-5 border-b px-4">
                {tabs.map((entry) => (
                    <button
                        key={entry.tab}
                        type="button"
                        aria-pressed={tab === entry.tab}
                        onClick={() => setTab(entry.tab)}
                        className={cn(
                            '-mb-px flex items-center gap-1.5 border-b-2 py-2.5 text-sm transition-colors',
                            tab === entry.tab ? 'border-foreground font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
                        )}
                    >
                        {entry.label}
                        <span className="tabular-nums text-xs text-muted-foreground">{entry.count.toLocaleString('en-US')}</span>
                        {entry.alert && <span className="size-1.5 rounded-full bg-warning" />}
                    </button>
                ))}
                <div className="ml-auto flex items-center gap-2 text-xs">
                    <Button size="inline" variant="outline-muted" disabled={page === 1} onClick={() => setPage(page - 1)}>Newer</Button>
                    <span className="tabular-nums text-muted-foreground">Page {page}</span>
                    <Button size="inline" variant="outline-muted" disabled={!finances.hasMore} onClick={() => setPage(page + 1)}>Older</Button>
                </div>
            </div>
            {tab === 'bank' && (
                <SourceState source={finances.bank}>
                    <table className="w-full text-sm">
                        <thead><tr><th className={th}>When</th><th className={th}>Description</th><th className={th}>Account</th><th className={`${th} text-right`}>Amount</th></tr></thead>
                        <tbody>
                            {finances.bank.rows.map((row) => {
                                const account = accountById.get(row.accountId);
                                return (
                                    <tr key={row.id} className="hover:bg-muted/30">
                                        <td className={`${td} whitespace-nowrap text-muted-foreground`}>{whenText(row.createdAt)}</td>
                                        <td className={td}>{row.description ?? words(row.action)}</td>
                                        <td className={`${td} text-muted-foreground`}>{account?.name ?? `Account ${row.accountId}`}</td>
                                        <td className={`${td} text-right`}><Amount value={row.amount} out={bankEntryOut(row, account?.iban)} /></td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </SourceState>
            )}
            {tab === 'cash' && (
                <SourceState source={finances.cash}>
                    <table className="w-full text-sm">
                        <thead><tr><th className={th}>When</th><th className={th}>Description</th><th className={th}>Kind</th><th className={`${th} text-right`}>Amount</th></tr></thead>
                        <tbody>
                            {finances.cash.rows.map((row) => (
                                <tr key={row.id} className="hover:bg-muted/30">
                                    <td className={`${td} whitespace-nowrap text-muted-foreground`}>{whenText(row.createdAt)}</td>
                                    <td className={td}>{row.description ?? 'Cash'}</td>
                                    <td className={`${td} text-muted-foreground`}>{row.type ? words(row.type) : '—'}</td>
                                    <td className={`${td} text-right`}><Amount value={row.amount} out={row.direction === 'out'} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </SourceState>
            )}
            {tab === 'invoices' && (
                <SourceState source={finances.invoices}>
                    <table className="w-full text-sm">
                        <thead><tr><th className={th}>Issued</th><th className={th}>From</th><th className={th}>Description</th><th className={th}>Due</th><th className={th}>Status</th><th className={`${th} text-right`}>Amount</th></tr></thead>
                        <tbody>
                            {finances.invoices.rows.map((row) => (
                                <tr key={row.id} className="hover:bg-muted/30">
                                    <td className={`${td} whitespace-nowrap text-muted-foreground`}>{whenText(row.createdAt)}</td>
                                    <td className={td}>{row.issuedBy ?? '—'}</td>
                                    <td className={`${td} text-muted-foreground`}>{row.description ?? '—'}</td>
                                    <td className={`${td} whitespace-nowrap text-muted-foreground`}>{row.dueOn ? whenText(row.dueOn) : '—'}</td>
                                    <td className={td}><Pill tone={invoiceTones[row.status] ?? 'neutral'}>{words(row.status)}</Pill></td>
                                    <td className={`${td} text-right font-medium tabular-nums`}>{moneyText(row.amount)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </SourceState>
            )}
            {tab === 'holds' && (
                <SourceState source={finances.holds}>
                    <table className="w-full text-sm">
                        <thead><tr><th className={th}>Placed</th><th className={th}>Account</th><th className={th}>Reason</th><th className={th}>Releases</th><th className={th}>Status</th><th className={`${th} text-right`}>Amount</th></tr></thead>
                        <tbody>
                            {finances.holds.rows.map((row) => (
                                <tr key={row.id} className="hover:bg-muted/30">
                                    <td className={`${td} whitespace-nowrap text-muted-foreground`}>{whenText(row.createdAt)}</td>
                                    <td className={td}>{accountById.get(row.accountId)?.name ?? `Account ${row.accountId}`}</td>
                                    <td className={`${td} text-muted-foreground`}>{row.reason ?? '—'}</td>
                                    <td className={`${td} whitespace-nowrap text-muted-foreground`}>{row.releaseAt ? whenText(row.releaseAt) : '—'}</td>
                                    <td className={td}><Pill tone={row.status === 'active' ? 'warning' : 'neutral'}>{words(row.status)}</Pill></td>
                                    <td className={`${td} text-right font-medium tabular-nums`}>{moneyText(row.amount)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </SourceState>
            )}
            {tab === 'risk' && (
                <SourceState source={finances.risk}>
                    <table className="w-full text-sm">
                        <thead><tr><th className={th}>When</th><th className={th}>Activity</th><th className={`${th} text-right`}>Amount</th><th className={`${th} text-right`}>Rolling Total</th><th className={th}>Outcome</th></tr></thead>
                        <tbody>
                            {finances.risk.rows.map((row) => (
                                <tr key={row.id} className="hover:bg-muted/30">
                                    <td className={`${td} whitespace-nowrap text-muted-foreground`}>{whenText(row.createdAt)}</td>
                                    <td className={td}>{words(row.activity)}</td>
                                    <td className={`${td} text-right`}><Amount value={row.amount} out={row.direction === 'out'} /></td>
                                    <td className={`${td} text-right tabular-nums text-muted-foreground`}>
                                        {row.rollingTotal != null ? moneyText(row.rollingTotal) : '—'}
                                        {row.thresholdAmount != null && <span> of {moneyText(row.thresholdAmount)}</span>}
                                    </td>
                                    <td className={td}>
                                        <span className="flex gap-1">
                                            {row.blocked && <Pill tone="danger">Blocked</Pill>}
                                            {row.flagged && <Pill tone="warning">Flagged</Pill>}
                                            {row.holdCreated && <Pill tone="info">Hold Placed</Pill>}
                                            {!row.blocked && !row.flagged && <Pill>Clear</Pill>}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </SourceState>
            )}
        </div>
    );
}

export default function CharacterFinances({ character }: { character: PlayerCharacter }) {
    const [page, setPage] = useState(1);
    const finances = useFinances(character.citizenId, page);

    return (
        <div className="grid gap-3 bg-muted/20 p-3">
            <BalanceBoard character={character} />
            {finances.error ? (
                <p className="py-6 text-center text-sm text-destructive-inline">Error: {errorText(finances.error)}</p>
            ) : finances.loading ? (
                <div className="py-6"><GenericSpinner msg="Loading Finances..." /></div>
            ) : <>
                <div className="rounded-lg border bg-card">
                    <div className="flex min-h-11 items-center gap-2 border-b px-4">
                        <h3 className="grow text-sm font-semibold">Bank Accounts</h3>
                        <span className="text-xs tabular-nums text-muted-foreground">{finances.accounts.count}</span>
                    </div>
                    <SourceState source={finances.accounts}>
                        <table className="w-full text-sm">
                            <thead><tr><th className={th}>Account</th><th className={th}>Access</th><th className={th}>Can</th><th className={`${th} text-right`}>Balance</th></tr></thead>
                            <tbody>
                                {finances.accounts.rows.map((account) => {
                                    const type = accountType(account.type);
                                    return (
                                        <tr key={account.id} className="hover:bg-muted/30">
                                            <td className={td}>
                                                <span className="flex items-center gap-2.5">
                                                    <IconTile tone={type.tone} size="sm">{type.icon}</IconTile>
                                                    <span className="min-w-0">
                                                        <span className="flex items-center gap-1.5 font-medium">
                                                            {account.name}
                                                            {account.isFrozen && <Pill tone="info"><SnowflakeIcon className="size-3" /> Frozen</Pill>}
                                                        </span>
                                                        <span className="block text-xs text-muted-foreground">{type.label} {account.iban}</span>
                                                    </span>
                                                </span>
                                            </td>
                                            <td className={`${td} text-muted-foreground`}>{account.isOwner ? 'Owner' : words(account.accessSource ?? 'member')}</td>
                                            <td className={td}><AccountPermissions account={account} /></td>
                                            <td className={`${td} text-right font-semibold tabular-nums`}>{moneyText(account.balance)}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </SourceState>
                </div>
                <Ledgers finances={finances} page={page} setPage={setPage} />
            </>}
        </div>
    );
}
