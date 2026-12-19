import { useState } from "react";
import { CreditCardIcon } from "lucide-react";
import { txToast } from "@/components/TxToaster";
import { useOpenConfirmDialog, useOpenPromptDialog } from "@/hooks/dialogs";
import { useEverfallAction, useEverfallPermissions, useEverfallQuery, useEverfallRequest } from "@/hooks/everfall";
import { cn } from "@/lib/utils";
import type { EverfallGroup, EverfallGroupList, EverfallGroupMembers, EverfallGroupType, EverfallRemovedJobs } from "@shared/everfallApiTypes";


export const numberFormatter = new Intl.NumberFormat('en-US');

export function errorText(error: unknown) {
    return error instanceof Error ? error.message : String(error);
}

export type GroupMember = EverfallGroupMembers['rows'][number];

/** The group lists and the permissions every Groups direction checks. */
export function useGroupsPage() {
    const { can, has, data: permissions } = useEverfallPermissions();
    const canView = can('ViewGroups');
    const list = useEverfallQuery<EverfallGroupList>(canView ? 'groups.list' : null);
    return {
        list,
        canView,
        permissionsLoaded: !!permissions,
        canManage: can('ManageGroups'),
        canEditCard: can('ManageGroups') && has('groups.jobCard'),
    };
}

/** Lua may send an empty list as {}. */
export function groupsOf(list: EverfallGroupList | undefined, groupType: EverfallGroupType): EverfallGroup[] {
    return list ? Object.values(groupType === 'job' ? list.jobs : list.gangs) : [];
}

/** One page of a group's members and the changes staff make to them. */
export function useGroupMembers(groupType: EverfallGroupType, group: EverfallGroup, page: number, onChanged: () => void) {
    const query = useEverfallQuery<EverfallGroupMembers>('groups.members', { groupType, groupId: group.id, page });
    const everfallRequest = useEverfallRequest();
    const openPromptDialog = useOpenPromptDialog();
    const openConfirmDialog = useOpenConfirmDialog();
    const grades = Object.values(group.grades);
    const rows = query.data ? Object.values(query.data.rows) : [];
    const gradeName = (grade: number) => grades.find((item) => item.grade === grade)?.name ?? `Grade ${grade}`;

    async function change(operation: string, payload: Record<string, unknown>, loading: string, done: string) {
        const toastId = txToast.loading(loading);
        try {
            await everfallRequest(operation, { groupType, groupId: group.id, ...payload });
            txToast.success(done, { id: toastId });
        } catch (error) {
            txToast.error(errorText(error), { id: toastId });
        }
        query.mutate();
        onChanged();
    }

    function setGrade(member: GroupMember, grade: number) {
        change('groups.setMember', { citizenId: member.citizenId, grade }, 'Changing grade...', `${member.fullName} is now ${gradeName(grade)}.`);
    }

    function add() {
        const lowest = grades[0];
        if (!lowest) return;
        openPromptDialog({
            title: `Add Member to ${group.label}`,
            message: `Type the character's citizen ID. They join as ${lowest.name}.`,
            placeholder: 'ABC12345',
            submitLabel: 'Add',
            required: true,
            onSubmit: (input) => {
                const citizenId = input.trim().toUpperCase();
                change('groups.setMember', { citizenId, grade: lowest.grade }, 'Adding member...', `Added ${citizenId}.`);
            },
        });
    }

    function remove(member: GroupMember) {
        openConfirmDialog({
            title: `Remove ${member.fullName}`,
            message: `Remove ${member.fullName} from ${group.label}?`,
            actionLabel: 'Remove',
            confirmBtnVariant: 'destructive',
            onConfirm: () => {
                change('groups.removeMember', { citizenId: member.citizenId }, 'Removing member...', `Removed ${member.fullName}.`);
            },
        });
    }

    return { query, rows, grades, gradeName, setGrade, add, remove, hasMore: !!query.data?.hasMore };
}

/** Jobs deleted from the job list that characters still hold, and their cleanup. */
export function useRemovedJobs(enabled: boolean, onChanged: () => void) {
    const query = useEverfallQuery<EverfallRemovedJobs>(enabled ? 'groups.removedJobs' : null);
    const everfallRequest = useEverfallRequest();
    const openConfirmDialog = useOpenConfirmDialog();
    const jobs = query.data ? Object.values(query.data.jobs) : [];

    function cleanUp(job: { name: string; members: number }) {
        openConfirmDialog({
            title: 'Clean Up Removed Job',
            message: `Remove ${job.name} from ${numberFormatter.format(job.members)} ${job.members === 1 ? 'character' : 'characters'}? Anyone with it as their main job goes back to Unemployed.`,
            actionLabel: 'Clean Up',
            confirmBtnVariant: 'destructive',
            onConfirm: async () => {
                const toastId = txToast.loading(`Cleaning up ${job.name}...`);
                try {
                    const result = await everfallRequest<{ cleaned: number; failed: number }>('groups.cleanupRemovedJob', { jobName: job.name });
                    const text = `Cleared ${job.name} from ${numberFormatter.format(result.cleaned)} ${result.cleaned === 1 ? 'character' : 'characters'}.`;
                    if (result.failed) {
                        txToast.warning(`${text} ${numberFormatter.format(result.failed)} could not be changed.`, { id: toastId });
                    } else {
                        txToast.success(text, { id: toastId });
                    }
                } catch (error) {
                    txToast.error(errorText(error), { id: toastId });
                }
                query.mutate();
                onChanged();
            },
        });
    }

    return { jobs, cleanUp };
}


//MARK: Job card
// ef_administration's limits for the card template (modules/groups/sv_groups.lua).
export const CARD_TITLE_MAX = 40;
export const CARD_LOGO_MAX = 256;

/** ef_wallet's job card template; a job without one answers with an empty list. */
type JobCardTemplate = { template?: { title?: string; logoUrl?: string } };

/** The saved card of a job, and a draft of its title and logo. */
export function useJobCard(group: EverfallGroup, enabled: boolean) {
    const query = useEverfallQuery<JobCardTemplate>(enabled ? 'groups.jobCard' : null, { groupId: group.id });
    const saved = query.data && !Array.isArray(query.data) ? query.data.template : undefined;
    const [draft, setDraft] = useState<{ title: string; logoUrl: string } | null>(null);
    const everfallAction = useEverfallAction();
    const title = draft?.title ?? saved?.title ?? '';
    const logoUrl = draft?.logoUrl ?? saved?.logoUrl ?? '';
    // Only a draft is checked; the saved logo is whatever the game accepted.
    const logoValid = draft === null || !logoUrl.trim() || /^https:\/\/\S+$/.test(logoUrl.trim());
    const dirty = draft !== null && (draft.title !== (saved?.title ?? '') || draft.logoUrl !== (saved?.logoUrl ?? ''));

    async function save() {
        const data = await everfallAction('groups.setJobCard', {
            groupId: group.id,
            title: title.trim(),
            logoUrl: logoUrl.trim(),
        }, { loading: 'Saving card...', success: `Saved the ${group.label} card.` });
        if (!data) return false;
        setDraft(null);
        query.mutate();
        return true;
    }

    return {
        query,
        hasTemplate: !!saved,
        title,
        logoUrl,
        logoValid,
        dirty,
        setTitle: (value: string) => setDraft({ title: value, logoUrl }),
        setLogoUrl: (value: string) => setDraft({ title, logoUrl: value }),
        reset: () => setDraft(null),
        save,
    };
}

/** The card as members see it in their wallet: the logo, the title, and the holder line. */
export function JobCardPreview({ group, title, logoUrl, className }: {
    group: EverfallGroup;
    title: string;
    logoUrl: string;
    className?: string;
}) {
    const [failedUrl, setFailedUrl] = useState<string | null>(null);
    const showLogo = !!logoUrl && failedUrl !== logoUrl;
    return (
        <div className={cn('flex aspect-[630/360] w-full max-w-80 flex-col justify-between rounded-xl border bg-secondary/40 p-4 shadow-sm', className)}>
            <div className="flex items-start gap-3">
                {showLogo ? (
                    <img src={logoUrl} alt="" className="size-12 rounded-md object-contain" onError={() => setFailedUrl(logoUrl)} />
                ) : (
                    <span className="flex size-12 items-center justify-center rounded-md border bg-muted/50 text-muted-foreground">
                        <CreditCardIcon className="size-5" />
                    </span>
                )}
                <div className="min-w-0 pt-1">
                    <div className="line-clamp-2 text-sm font-semibold leading-snug">{title.trim() || group.label}</div>
                    <div className="text-xs text-muted-foreground">{group.id}</div>
                </div>
            </div>
            <div className="flex items-end justify-between text-xs text-muted-foreground">
                <span>Holder Name</span>
                <span>Grade</span>
            </div>
        </div>
    );
}

/** Two letters for a group's tile. */
export function groupInitials(label: string) {
    const words = label.replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter((word) => word.length > 2 || /^[A-Z0-9]+$/.test(word));
    const letters = (words.length > 1 ? words.slice(0, 2).map((word) => word[0]) : [label.slice(0, 2)]).join('');
    return letters.toUpperCase();
}
