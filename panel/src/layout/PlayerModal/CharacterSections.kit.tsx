import { useId, useState, type ReactNode } from "react";
import { z } from "zod";
import {
    ArrowDownToLineIcon, ArrowLeftRightIcon, ArrowUpFromLineIcon, BanknoteIcon, BrainIcon, BriefcaseIcon, CoinsIcon,
    DropletIcon, FileDownIcon, HeartPulseIcon, LandmarkIcon, ShieldIcon, ShirtIcon, UserRoundCogIcon, UserRoundIcon,
    UsersRoundIcon, UtensilsIcon,
} from "lucide-react";
import type { TileTone } from "@/components/IconTile";
import { useEverfallPermissions, useEverfallQuery } from "@/hooks/everfall";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { PlayerCharacter } from "@shared/playerApiTypes";
import type { EverfallCharacterSection, EverfallCharacterSectionSource } from "@shared/everfallApiTypes";
import {
    actionGate, moneyMax, namePartSchema, reasonSchema, stateLimits, type ActionApi, type MenuKind, type stateKeys,
} from "./CharacterActions";


/*
 * Pieces the Overview and Finances sections share: the launch gates, the reason field, and the
 * readers for condition, identity, money and the finance sources. Payloads stay in CharacterActions.tsx.
 */

//MARK: Launch gates
/** How a section shows the launcher of one kind: hidden without the permission or operation, or blocked by its `when`. */
export type LaunchState = 'ready' | 'blocked' | null;

export function useLaunchGate(character: PlayerCharacter) {
    const { can, has } = useEverfallPermissions();
    return function gate(kind: MenuKind): LaunchState {
        const state = actionGate(kind, character, can, has);
        return state === 'denied' ? null : state === 'allowed' ? 'ready' : 'blocked';
    };
}



//MARK: Reason
/** The reason every character change carries, with the game's 240 character limit. */
export function ReasonField({ value, onChange, rows = 2, className }: {
    value: string;
    onChange: (value: string) => void;
    rows?: number;
    className?: string;
}) {
    const id = useId();
    return (
        <div className={cn('grid gap-1.5', className)}>
            <Label htmlFor={id}>Reason</Label>
            <Textarea id={id} rows={rows} maxLength={240} value={value} onChange={(event) => onChange(event.target.value)} />
        </div>
    );
}

/** The first problem a schema finds in a value, or null when it passes. */
export function problemIn(schema: z.ZodType, value: unknown) {
    const result = schema.safeParse(value);
    return result.success ? null : result.error.issues[0]?.message ?? 'Check the form.';
}

export function reasonProblem(reason: string) {
    return problemIn(reasonSchema, reason);
}


//MARK: Condition
export type StateKey = typeof stateKeys[number];
export type ConditionStat = { key: StateKey; label: string; max: number; icon: ReactNode; tone: TileTone; bar: string; inverted?: boolean };

/** Each condition value the game sets, in stateKeys order. Stress reads the other way: high is bad. */
export const conditionStats: ConditionStat[] = [
    { key: 'health', label: 'Health', max: stateLimits.health, icon: <HeartPulseIcon />, tone: 'success', bar: 'bg-success' },
    { key: 'armor', label: 'Armor', max: stateLimits.armor, icon: <ShieldIcon />, tone: 'neutral', bar: 'bg-muted-foreground' },
    { key: 'hunger', label: 'Hunger', max: stateLimits.hunger, icon: <UtensilsIcon />, tone: 'warning', bar: 'bg-warning' },
    { key: 'thirst', label: 'Thirst', max: stateLimits.thirst, icon: <DropletIcon />, tone: 'info', bar: 'bg-info' },
    { key: 'stress', label: 'Stress', max: stateLimits.stress, icon: <BrainIcon />, tone: 'danger', bar: 'bg-destructive', inverted: true },
];

/** The values staff reach for most: empty, half and full, or calm for stress. */
export function conditionPresets(stat: ConditionStat) {
    return stat.inverted
        ? [{ label: 'Calm', value: 0 }, { label: 'Half', value: Math.round(stat.max / 2) }, { label: 'Max', value: stat.max }]
        : [{ label: 'Empty', value: 0 }, { label: 'Half', value: Math.round(stat.max / 2) }, { label: 'Full', value: stat.max }];
}

/**
 * A bar that staff drag or click to a value. A native range input sits over the drawn bar, so keys,
 * pointer and screen readers all work; a null value draws an unset, hatched track.
 */
export function MeterInput({ stat, value, onChange, size = 'md', className }: {
    stat: ConditionStat;
    value: number | null;
    onChange: (value: number) => void;
    size?: 'md' | 'lg';
    className?: string;
}) {
    const percent = value === null ? 0 : (value / stat.max) * 100;
    return (
        <div className={cn('relative', size === 'lg' ? 'h-4' : 'h-2.5', className)}>
            <div className={cn(
                'absolute inset-0 overflow-hidden rounded-full border bg-background',
                value === null && 'bg-[repeating-linear-gradient(135deg,transparent_0_5px,hsl(var(--muted))_5px_10px)]',
            )}>
                <div className={cn('h-full rounded-full transition-[width]', stat.bar)} style={{ width: `${percent}%` }} />
            </div>
            {[25, 50, 75].map((tick) => (
                <span key={tick} className="pointer-events-none absolute inset-y-0 w-px bg-border" style={{ left: `${tick}%` }} />
            ))}
            <input
                type="range"
                aria-label={stat.label}
                min={0}
                max={stat.max}
                step={1}
                value={value ?? 0}
                onChange={(event) => onChange(Number(event.target.value))}
                className="absolute -inset-y-2 inset-x-0 w-full cursor-pointer opacity-0"
            />
        </div>
    );
}

/** A typed value as a number within the stat's limits, or the reason it is not one. */
export function conditionValue(stat: ConditionStat, text: string): { value: number } | { error: string } {
    const trimmed = text.trim();
    if (!/^\d+$/.test(trimmed)) return { error: `Enter a whole number for ${stat.label.toLowerCase()}.` };
    const value = Number(trimmed);
    return value > stat.max ? { error: `${stat.label} is at most ${stat.max}.` } : { value };
}


//MARK: Live player actions
export type LiveKind = 'revive' | 'clothingMenu' | 'characterMenu';
export type LiveAction = { kind: LiveKind; label: string; verb: string; icon: ReactNode; tone: TileTone; resource: string };

/** The online-only actions, with the resource the game needs running for each (playerActionResources). */
export const liveActions: LiveAction[] = [
    { kind: 'revive', label: 'Revive', verb: 'Revive', icon: <HeartPulseIcon />, tone: 'success', resource: 'ef_medical' },
    { kind: 'clothingMenu', label: 'Give Clothing Menu', verb: 'Open Clothing Menu', icon: <ShirtIcon />, tone: 'info', resource: 'ef_clothing' },
    { kind: 'characterMenu', label: 'Give Character Menu', verb: 'Open Character Menu', icon: <UserRoundCogIcon />, tone: 'warning', resource: 'ef_clothing' },
];


//MARK: Identity
export type IdentityValues = { firstName: string; lastName: string; dateOfBirth: string; gender: string };

export const identitySchema = z.object({
    firstName: namePartSchema,
    lastName: namePartSchema,
    dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a date of birth.'),
    gender: z.enum(['0', '1'], { error: 'Choose a gender.' }),
});

export function identityOf(character: PlayerCharacter): IdentityValues {
    return {
        firstName: character.firstName ?? '',
        lastName: character.lastName ?? '',
        dateOfBirth: character.dateOfBirth ?? '',
        gender: character.gender === null ? '' : String(character.gender),
    };
}

export const genderOptions = [{ value: '0', label: 'Male' }, { value: '1', label: 'Female' }];
export function genderLabel(value: string) {
    return genderOptions.find((option) => option.value === value)?.label ?? 'Not Set';
}

const birthFormatter = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' });
/** A YYYY-MM-DD date of birth as "April 17, 1991". */
export function birthLabel(date: string) {
    return /^\d{4}-\d{2}-\d{2}$/.test(date) ? birthFormatter.format(new Date(`${date}T00:00:00Z`)) : 'Not Set';
}
export function ageOf(date: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const [year, month, day] = date.split('-').map(Number);
    const now = new Date();
    return now.getFullYear() - year - (now.getMonth() + 1 < month || (now.getMonth() + 1 === month && now.getDate() < day) ? 1 : 0);
}

export type IdentityChange = { field: keyof IdentityValues; label: string; before: string; after: string };
const identityFields: { field: keyof IdentityValues; label: string }[] = [
    { field: 'firstName', label: 'First Name' },
    { field: 'lastName', label: 'Last Name' },
    { field: 'dateOfBirth', label: 'Date of Birth' },
    { field: 'gender', label: 'Gender' },
];

/** What the edit changes, as people read it. */
export function identityChanges(before: IdentityValues, after: IdentityValues): IdentityChange[] {
    const shown = (field: keyof IdentityValues, value: string) =>
        field === 'gender' ? genderLabel(value) : field === 'dateOfBirth' ? birthLabel(value) : value.trim() || 'Not Set';
    return identityFields.flatMap(({ field, label }) => before[field].trim() === after[field].trim() ? [] : [{
        field, label, before: shown(field, before[field]), after: shown(field, after[field]),
    }]);
}


//MARK: Money
export type MoneyType = 'cash' | 'bank' | 'cosmo';
export type MoneyAccount = { type: MoneyType; label: string; icon: ReactNode; tone: TileTone; balance: number | null };

/** The three balances Set Money writes. The panel reads no Cosmo balance, so it stays unknown. */
export function moneyAccounts(character: PlayerCharacter): MoneyAccount[] {
    return [
        { type: 'cash', label: 'Cash', icon: <BanknoteIcon />, tone: 'success', balance: character.cash },
        { type: 'bank', label: 'Bank', icon: <LandmarkIcon />, tone: 'info', balance: character.bank },
        { type: 'cosmo', label: 'Cosmo', icon: <CoinsIcon />, tone: 'warning', balance: null },
    ];
}

export type MoneyMode = 'set' | 'add' | 'remove';
export type MoneyPlan = { amount: number; change: number | null } | { error: string } | null;

/**
 * The absolute balance Set Money sends. An adjustment works from the balance the panel last read, so it is
 * only offered where a balance is known; null means nothing is entered yet.
 */
export function moneyPlan(mode: MoneyMode, text: string, balance: number | null): MoneyPlan {
    const digits = text.replace(/[$,\s]/g, '');
    if (!digits) return null;
    if (!/^\d+$/.test(digits)) return { error: 'Enter whole dollars.' };
    const entered = Number(digits);
    if (mode === 'set') {
        return entered > moneyMax ? { error: 'That is above the $1 trillion limit.' } : { amount: entered, change: balance === null ? null : entered - balance };
    }
    if (balance === null) return { error: 'The current balance is unknown, so set an exact amount.' };
    const amount = mode === 'add' ? balance + entered : balance - entered;
    if (amount < 0) return { error: `That leaves ${moneyText(amount)}; the lowest balance is $0.` };
    if (amount > moneyMax) return { error: 'That is above the $1 trillion limit.' };
    return { amount, change: amount - balance };
}

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export function moneyText(value: number | null) {
    return value === null ? 'Unknown' : dollars.format(value);
}
export function signedMoney(value: number) {
    return `${value > 0 ? '+' : value < 0 ? '−' : ''}${dollars.format(Math.abs(value))}`;
}
export function changeTone(value: number | null) {
    return value === null || value === 0 ? 'text-muted-foreground' : value > 0 ? 'text-success-inline' : 'text-destructive-inline';
}

/** Mode, amount and reason of a Set Money draft, kept per account so switching accounts starts clean. */
export function useMoneyDraft(initial: MoneyType = 'bank') {
    const [draft, setDraft] = useState<{ type: MoneyType; mode: MoneyMode; text: string; reason: string }>({ type: initial, mode: 'set', text: '', reason: '' });
    return {
        draft,
        choose: (type: MoneyType) => setDraft({ type, mode: 'set', text: '', reason: draft.reason }),
        setMode: (mode: MoneyMode) => setDraft({ ...draft, mode }),
        setText: (text: string) => setDraft({ ...draft, text }),
        setReason: (reason: string) => setDraft({ ...draft, reason }),
    };
}


//MARK: Finance sources
const flag = z.union([z.boolean(), z.number()]).transform((value) => value === true || value === 1);
const nullableText = z.string().nullable().optional().transform((value) => value ?? null);
const time = z.union([z.number(), z.string()]).transform((value) => typeof value === 'number' ? value : Date.parse(value));

const accountRow = z.object({
    id: z.number(), iban: z.string(), name: z.string(), type: z.string(), business: nullableText,
    balance: z.number(), isFrozen: flag, status: z.string(), isOwner: flag,
    canDeposit: flag, canWithdraw: flag, canTransfer: flag, canExport: flag, canControlMembers: flag, accessSource: nullableText,
});
const cashRow = z.object({
    id: z.number(), amount: z.number(), direction: z.string(), description: nullableText, type: nullableText, subtype: nullableText, createdAt: time,
});
const bankRow = z.object({
    id: z.number(), accountId: z.number(), action: z.string(), amount: z.number(), description: nullableText,
    fromAccount: nullableText, toAccount: nullableText, type: nullableText, createdAt: time,
});
const invoiceRow = z.object({
    id: z.number(), issuedBy: nullableText, status: z.string(), amount: z.number(), description: nullableText,
    recipientAccountId: z.number().nullable().optional(), dueOn: time.nullable().optional(), createdAt: time,
});
const holdRow = z.object({
    id: z.number(), accountId: z.number(), amount: z.number(), reason: nullableText, status: z.string(),
    releaseAt: time.nullable().optional(), createdAt: time,
});
const riskRow = z.object({
    id: z.number(), activity: z.string(), direction: z.string(), amount: z.number(), rollingTotal: z.number().nullable().optional(),
    thresholdAmount: z.number().nullable().optional(), flagged: flag, blocked: flag, holdCreated: flag, createdAt: time,
});

export type BankAccount = z.infer<typeof accountRow>;
export type CashEntry = z.infer<typeof cashRow>;
export type BankEntry = z.infer<typeof bankRow>;
export type Invoice = z.infer<typeof invoiceRow>;
export type FundHold = z.infer<typeof holdRow>;
export type RiskEvent = z.infer<typeof riskRow>;

/** One finance source read into typed rows; rows the game shaped differently are skipped, not guessed. */
export type FinanceSource<Row> = { label: string; available: boolean; error: string | null; count: number; rows: Row[] };

function readSource<Row>(adapters: EverfallCharacterSectionSource[], id: string, schema: z.ZodType<Row>): FinanceSource<Row> {
    const source = adapters.find((adapter) => adapter.id === id);
    // Lua sends an empty table for a source with no rows, which may arrive as {}.
    const rows = source && Array.isArray(source.rows) ? source.rows : [];
    return {
        label: source?.label ?? id,
        available: source?.available ?? false,
        error: source ? source.error ?? null : 'Not served by this server.',
        count: source?.count ?? 0,
        rows: rows.flatMap((row) => {
            const parsed = schema.safeParse(row);
            return parsed.success ? [parsed.data] : [];
        }),
    };
}

/** The Finances section, one page of every source at a time. */
export function useFinances(citizenId: string, page: number) {
    const query = useEverfallQuery<EverfallCharacterSection>('character.section', { citizenId, section: 'finances', page });
    const adapters = query.data?.adapters ?? [];
    const pageSize = query.data?.pageSize ?? 25;
    return {
        error: query.error,
        loading: !query.data && !query.error,
        pageSize,
        hasMore: adapters.some((source) => source.count > page * pageSize),
        accounts: readSource(adapters, 'bank-accounts', accountRow),
        cash: readSource(adapters, 'cash-history', cashRow),
        bank: readSource(adapters, 'bank-transactions', bankRow),
        invoices: readSource(adapters, 'invoices', invoiceRow),
        holds: readSource(adapters, 'fund-holds', holdRow),
        risk: readSource(adapters, 'risk-events', riskRow),
    };
}
export type Finances = ReturnType<typeof useFinances>;

/** Whether a bank transaction left the account: withdrawals, payments and transfers out. */
export function bankEntryOut(entry: BankEntry, iban: string | undefined) {
    if (entry.action === 'withdraw') return true;
    if (entry.action === 'deposit') return false;
    return iban ? entry.fromAccount === iban : entry.toAccount === null;
}

export const invoiceTones: Record<string, 'success' | 'warning' | 'danger' | 'neutral'> = {
    paid: 'success', unpaid: 'warning', overdue: 'danger', cancelled: 'neutral',
};

const whenFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const dayFormatter = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
export function whenText(ms: number) {
    return whenFormatter.format(ms);
}
export function dayText(ms: number) {
    return dayFormatter.format(ms);
}

/** snake_case or colon keys as Title Case words. */
export function words(value: string) {
    return value.replace(/[_:-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}


//MARK: Account pieces
const accountTypes: Record<string, { label: string; icon: ReactNode; tone: TileTone }> = {
    personal: { label: 'Personal', icon: <UserRoundIcon />, tone: 'info' },
    shared: { label: 'Shared', icon: <UsersRoundIcon />, tone: 'success' },
    business: { label: 'Business', icon: <BriefcaseIcon />, tone: 'warning' },
};
export function accountType(type: string) {
    return accountTypes[type] ?? { label: words(type), icon: <LandmarkIcon />, tone: 'neutral' };
}

const permissionIcons: { key: 'canDeposit' | 'canWithdraw' | 'canTransfer' | 'canExport' | 'canControlMembers'; label: string; icon: ReactNode }[] = [
    { key: 'canDeposit', label: 'Deposit', icon: <ArrowDownToLineIcon /> },
    { key: 'canWithdraw', label: 'Withdraw', icon: <ArrowUpFromLineIcon /> },
    { key: 'canTransfer', label: 'Transfer', icon: <ArrowLeftRightIcon /> },
    { key: 'canExport', label: 'Export', icon: <FileDownIcon /> },
    { key: 'canControlMembers', label: 'Manage Members', icon: <UserRoundCogIcon /> },
];

/** What a member may do on an account, as five icons that are lit when allowed. */
export function AccountPermissions({ account }: { account: BankAccount }) {
    return (
        <span className="inline-flex items-center gap-1">
            {permissionIcons.map((permission) => (
                <span
                    key={permission.key}
                    title={`${permission.label}: ${account[permission.key] ? 'Allowed' : 'Not Allowed'}`}
                    className={cn('[&>svg]:size-3.5', account[permission.key] ? 'text-foreground' : 'text-muted-foreground/35')}
                >
                    {permission.icon}
                </span>
            ))}
        </span>
    );
}

/** Sends Set Money with the absolute amount the plan worked out, or shows why it cannot. */
export function submitMoney(action: ActionApi, type: MoneyType, plan: MoneyPlan, reason: string) {
    if (!plan) return action.setError('Enter an amount.');
    if ('error' in plan) return action.setError(plan.error);
    const problem = reasonProblem(reason);
    if (problem) return action.setError(problem);
    action.submit({ kind: 'setMoney', moneyType: type, amount: plan.amount }, reason.trim());
}
