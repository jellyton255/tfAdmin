/**
 * Everfall: banking shapes the design directions read, as ef_banking serves them through
 * ef_administration (web/src/features/banking-management/types.ts).
 */
export type AccountType = 'personal' | 'shared' | 'business';
export type Direction = 'credit' | 'debit';
export type Page<T> = { items: T[]; page: number; pageSize: number; total: number };

export type Account = {
    id: number;
    iban: string;
    name: string;
    balance: number;
    type: AccountType;
    business?: string;
    isFrozen: boolean;
    status: 'active' | 'closed';
    updatedAt?: string;
    ownerIdentifier?: string;
    ownerName?: string;
    memberCount: number;
    heldAmount: number;
};
export type Member = {
    id: string;
    identifier: string;
    displayName?: string;
    accessSource: string;
    isOwner?: boolean;
    canDeposit: boolean;
    canWithdraw: boolean;
    canTransfer: boolean;
    canExport: boolean;
    canControlMembers: boolean;
};
export type Transaction = {
    id: string;
    accountId: number;
    accountIban?: string;
    accountName?: string;
    action: string;
    amount: number;
    description?: string;
    direction?: Direction;
    fromAccount?: string;
    toAccount?: string;
    balanceAfter?: number;
    reversedByTransactionId?: string;
    reversesTransactionId?: string;
    createdAt: string;
};
export type Hold = {
    id: string;
    accountId?: number;
    accountIban?: string;
    accountName?: string;
    amount: number;
    reason: string;
    status: string;
    createdAt: string;
};
export type Alert = {
    id: string;
    accountId?: number;
    accountIban?: string;
    accountName?: string;
    activity: string;
    direction: 'incoming' | 'outgoing';
    amount: number;
    thresholdAmount: number;
    alertReasons?: string[];
    blocked: boolean;
    holdCreated: boolean;
    reviewStatus: 'open' | 'acknowledged' | 'resolved';
    createdAt: string;
};
export type AccountDetails = {
    account: Account;
    members: Member[];
    recentTransactions: Transaction[];
    holds: Hold[];
    alertCounts: { open: number; acknowledged: number; resolved: number };
    tracked: boolean;
};
export type Overview = {
    overview: {
        activeAccounts: number;
        frozenAccounts: number;
        trackedAccounts: number;
        openAlerts: number;
        acknowledgedAlerts: number;
        activeHolds: number;
        heldAmount: number;
    };
};
export type MemberPermissions = Pick<Member, 'canDeposit' | 'canWithdraw' | 'canTransfer' | 'canExport' | 'canControlMembers'>;

export const PAGE_SIZE = 25;
export const NEW_MEMBER_PERMISSIONS: MemberPermissions = {
    canDeposit: true,
    canWithdraw: true,
    canTransfer: true,
    canExport: false,
    canControlMembers: false,
};
export const ALERT_REASON_LABELS: Record<string, string> = {
    large_transaction: 'Large Transaction',
    same_user_transfer: 'Same-Owner Transfer',
    transaction_spam: 'Transaction Spam',
};
export const ACTION_LABELS: Record<string, string> = {
    transferin: 'Transfer In',
    transferout: 'Transfer Out',
    deposit: 'Deposit',
    withdraw: 'Withdrawal',
    payment: 'Payment',
    paycheck: 'Paycheck',
};

export const moneyFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export function formatDate(value: string) {
    return new Date(value).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
}
export function formatTime(value: string) {
    return new Date(value).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}
export function formatDay(value: string) {
    return new Date(value).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}
export function formatAge(value: string) {
    const minutes = Math.max(0, Math.round((Date.now() - Date.parse(value)) / 60000));
    if (minutes < 60) return `${minutes}m`;
    if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h`;
    return `${Math.round(minutes / 1440)}d`;
}
export function titleCase(value: string) {
    return value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}
export function actionLabel(action: string) {
    return ACTION_LABELS[action] ?? titleCase(action);
}
export function alertReasons(alert: Alert) {
    return (alert.alertReasons ?? []).map((reason) => ALERT_REASON_LABELS[reason] ?? titleCase(reason));
}
