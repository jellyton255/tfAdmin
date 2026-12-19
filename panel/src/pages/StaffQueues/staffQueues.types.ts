import { CarIcon, CrosshairIcon, FishIcon, HelicopterIcon, IdCardIcon, PlaneIcon, TargetIcon, type LucideIcon } from "lucide-react";
import type { Tone } from "@/pages/Banking/banking.parts";

/**
 * Everfall: staff queue shapes the design directions read: ef_papers through papers.* and
 * ef_cityhall through applications.* (ef_administration paper-requests/types.ts, CityhallApplication).
 */
export type PaperStatus = 'pending_review' | 'changes_requested' | 'approved' | 'rejected' | 'printing' | 'fulfilled' | 'cancelled';
export type CoverageBand = 'light' | 'normal' | 'heavy';

export type PaperRequest = {
    id: string;
    title: string;
    requesterName: string;
    copies: number;
    status: PaperStatus;
    revision: number;
    submittedAt: number;
    thumbnailUrl?: string;
    artworkWidth?: number;
    artworkHeight?: number;
    estimatedTotal: number;
};
export type PaperRequestList = { requests: PaperRequest[]; total: number; pendingCount: number };

export type PaperPrice = {
    coverageBand: CoverageBand;
    total: number;
    copies: number;
    pageCount: number;
    productionSheets: number;
    lineItems: { code: string; label: string; amount: number }[];
};
export type PaperDetail = {
    request: {
        id: string;
        revision: number;
        title: string;
        description: string;
        requesterName: string;
        requesterCitizenId: string;
        copies: number;
        status: PaperStatus;
        submittedAt: number;
        presentation: 'sheet' | 'booklet' | 'ticket';
        physicalSpec: {
            sizePreset: string;
            orientation: 'portrait' | 'landscape';
            widthInches: number;
            heightInches: number;
            stock: string;
            texture: string;
            colorMode: 'black_white' | 'color';
            coverageBand: CoverageBand;
            duplex: boolean;
            finishing: string;
        };
        pages: { pageNumber: number; url: string; width: number; height: number }[];
        quality?: { minimumPpi: number; maximumPpi: number; below300: boolean; pageCount: number };
        claimedBy?: { citizenId: string; name: string };
        estimate: PaperPrice;
        reviewHistory: {
            id: number;
            action: 'submitted' | 'changes_requested' | 'resubmitted' | 'approved' | 'rejected' | 'fulfilled' | 'cancelled';
            note?: string;
            reviewerName?: string;
            createdAt: number;
            revision: number;
        }[];
    };
};
export type ApprovalPreview = { quote: PaperPrice };

export type LicenseApplication = {
    id: number;
    citizenid: string;
    name?: string;
    licenseType: string;
    fee: number;
    status: 'pending' | 'approved' | 'denied';
    createdAt: number;
    reviewedAt?: number;
    reviewer?: string;
    note?: string;
};
export type LicenseApplicationList = { applications: LicenseApplication[] };

export const PAGE_SIZE = 40;
export const PAPER_STATUS: Record<PaperStatus, { label: string; tone: Tone }> = {
    pending_review: { label: 'Needs Review', tone: 'accent' },
    changes_requested: { label: 'Changes Requested', tone: 'warning' },
    approved: { label: 'Approved', tone: 'success' },
    printing: { label: 'Printing', tone: 'info' },
    fulfilled: { label: 'Printed', tone: 'neutral' },
    rejected: { label: 'Rejected', tone: 'destructive' },
    cancelled: { label: 'Cancelled', tone: 'neutral' },
};
export const APPLICATION_STATUS: Record<LicenseApplication['status'], { label: string; tone: Tone }> = {
    pending: { label: 'Needs Review', tone: 'accent' },
    approved: { label: 'Approved', tone: 'success' },
    denied: { label: 'Denied', tone: 'destructive' },
};
export const COVERAGE_LABELS: Record<CoverageBand, string> = {
    light: 'Mostly Blank',
    normal: 'Typical Page',
    heavy: 'Full-Page or Dark',
};
export const LICENSE_ICONS: Record<string, LucideIcon> = {
    driver: CarIcon,
    weapon: CrosshairIcon,
    hunting: TargetIcon,
    fishing: FishIcon,
    helicopter: HelicopterIcon,
    airplane: PlaneIcon,
};
export function licenseIcon(licenseType: string) {
    return LICENSE_ICONS[licenseType] ?? IdCardIcon;
}
/** The print desk's artwork policy, as ef_administration quotes it to a requester. */
export const ARTWORK_POLICY_NOTE = "This artwork does not meet the print desk's quality standard. AI tools are allowed, but low-quality graphics and obvious AI slop are rejected. Submit polished, finished artwork to print.";

export const moneyFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });

export function titleCase(value: string) {
    return value.split('_').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}
export function formatWait(unixSeconds: number) {
    const minutes = Math.max(0, Math.round(Date.now() / 60000 - unixSeconds / 60));
    if (minutes < 60) return `${minutes}m`;
    if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
    return `${Math.floor(minutes / 1440)}d`;
}
/** How urgent a wait is: within four hours, over four, over eight. */
export function waitTone(unixSeconds: number): Tone {
    const hours = (Date.now() / 1000 - unixSeconds) / 3600;
    if (hours >= 8) return 'destructive';
    if (hours >= 4) return 'warning';
    return 'neutral';
}
export function sizeLabel(spec: PaperDetail['request']['physicalSpec']) {
    return `${titleCase(spec.sizePreset.replace(/_\d+x\d+$/, ''))} (${spec.widthInches} x ${spec.heightInches} in)`;
}
