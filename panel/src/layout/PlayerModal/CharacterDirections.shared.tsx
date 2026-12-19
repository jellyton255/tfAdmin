import { useId, type CSSProperties, type ReactNode } from "react";
import { BriefcaseIcon, LockIcon, SkullIcon } from "lucide-react";
import { useEverfallQuery } from "@/hooks/everfall";
import { cn } from "@/lib/utils";
import { jobBadgeStyle } from "@/lib/jobColors";
import { IconTile } from "@/components/IconTile";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { PlayerCharacter } from "@shared/playerApiTypes";
import type { EverfallCharacterSection, EverfallGroup, EverfallGroupList, EverfallGroupType } from "@shared/everfallApiTypes";
import {
    setGroupGradeSchema,
    submitParsed,
    updateGroupPayload,
    updateGroupSchema,
    type ActionApi,
} from "./CharacterActions";


/*
 * Pieces the Groups, Progression and Account sections share. Each action keeps
 * its own interaction; only the reason field, the confirm footer and the group reads live here.
 */

export type DirectionProps = {
    character: PlayerCharacter;
    /** Every character of the player, for the slot pickers. */
    siblings: PlayerCharacter[];
    can: (permission: string) => boolean;
    has: (operation: string) => boolean;
};

export const numberFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
export const dateFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

/** Seconds as "356h 45m" or "42m". */
export function formatDuration(seconds: number) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return hours ? `${numberFormatter.format(hours)}h ${minutes}m` : `${minutes}m`;
}

export function ReasonField({ value, onChange, max = 240, rows = 2, label = 'Reason' }: {
    value: string;
    onChange: (value: string) => void;
    max?: number;
    rows?: number;
    label?: string;
}) {
    const id = useId();
    return (
        <div className="grid gap-1.5">
            <div className="flex items-baseline justify-between">
                <Label htmlFor={id}>{label}</Label>
                <span className={cn('text-xs tabular-nums text-muted-foreground', value.length > max && 'text-destructive-inline')}>
                    {value.length}/{max}
                </span>
            </div>
            <Textarea id={id} rows={rows} className={cn(rows === 1 && 'min-h-9 py-2')} maxLength={max} value={value} onChange={(event) => onChange(event.target.value)} />
        </div>
    );
}

/** The game's error, then Cancel and the submit button. */
export function ConfirmFooter({ action, label, tone = 'default', disabled, onCancel, onConfirm, className }: {
    action: ActionApi;
    label: string;
    tone?: 'default' | 'destructive' | 'warning';
    disabled?: boolean;
    onCancel?: () => void;
    onConfirm: () => void;
    className?: string;
}) {
    return (
        <div className={cn('flex flex-wrap items-center justify-end gap-2', className)}>
            {action.error && <p className="mr-auto text-sm text-destructive-inline">{action.error}</p>}
            {onCancel && <Button type="button" size="sm" variant="ghost-muted" onClick={onCancel}>Cancel</Button>}
            <Button type="button" size="sm" variant={tone} disabled={disabled || action.pending} onClick={onConfirm}>
                {action.pending ? 'Working...' : label}
            </Button>
        </div>
    );
}

export function OfflineOnly({ className }: { className?: string }) {
    return (
        <span className={cn('inline-flex h-5 shrink-0 items-center gap-1 rounded border border-warning/40 bg-warning/10 px-1.5 text-xs font-semibold text-warning-inline', className)}>
            <LockIcon className="size-3" /> Offline Only
        </span>
    );
}


// =============================================
// Groups
// =============================================

export type Membership = {
    key: string;
    type: EverfallGroupType;
    id: string;
    grade: number;
    label: string;
    gradeName: string | null;
    /** Every grade of the group, or null when the job list cannot be read. */
    grades: EverfallGroup['grades'] | null;
    primary: boolean;
    color: CSSProperties | undefined;
    totalSeconds: number | null;
    lastClockout: number | null;
};

/** The job and gang list, read only when the rank may view groups; without it the ids show as they are. */
export function useGroupCatalog(can: (permission: string) => boolean) {
    const query = useEverfallQuery<EverfallGroupList>(can('ViewGroups') ? 'groups.list' : null);
    function list(type: EverfallGroupType) {
        return (type === 'job' ? query.data?.jobs : query.data?.gangs) ?? [];
    }
    return {
        ready: !!query.data,
        list,
        find: (type: EverfallGroupType, id: string) => list(type).find((group) => group.id === id),
    };
}
export type GroupCatalog = ReturnType<typeof useGroupCatalog>;

function rowsOf(section: EverfallCharacterSection | undefined, id: string) {
    const source = section?.adapters.find((adapter) => adapter.id === id);
    return source && Array.isArray(source.rows) ? source.rows : [];
}

function str(value: unknown) {
    return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
}
function num(value: unknown) {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function groupColor(type: EverfallGroupType, color: string | undefined | null) {
    return type === 'job' ? jobBadgeStyle(color ?? null) : undefined;
}

/** The character's jobs and gangs with labels, grade names and duty time, plus the section's other sources. */
export function useMemberships(character: PlayerCharacter, catalog: GroupCatalog) {
    const query = useEverfallQuery<EverfallCharacterSection>('character.section', { citizenId: character.citizenId, section: 'groups', page: 1 });
    const totals = rowsOf(query.data, 'job-totals');
    const memberships: Membership[] = rowsOf(query.data, 'group-memberships').flatMap((row) => {
        const type = row.type === 'job' || row.type === 'gang' ? row.type : null;
        const id = str(row.group);
        const grade = num(row.grade);
        if (!type || !id || grade === null) return [];
        const group = catalog.find(type, id);
        const total = type === 'job' ? totals.find((entry) => entry.job === id) : undefined;
        return [{
            key: `${type}:${id}`,
            type,
            id,
            grade,
            label: group?.label ?? id,
            gradeName: group?.grades.find((entry) => entry.grade === grade)?.name ?? null,
            grades: group ? group.grades : null,
            primary: type === 'job' ? character.jobName === id : character.gangName === id,
            color: groupColor(type, group?.color),
            totalSeconds: num(total?.totalSeconds),
            lastClockout: num(total?.lastClockout),
        }];
    });
    memberships.sort((a, b) => a.type.localeCompare(b.type) || Number(b.primary) - Number(a.primary) || a.label.localeCompare(b.label));
    return {
        memberships,
        loading: !query.data && !query.error,
        error: query.error,
        sessions: rowsOf(query.data, 'job-sessions'),
        certifications: rowsOf(query.data, 'employment-certifications'),
    };
}

export function GroupTile({ type, color, size = 'md' }: { type: EverfallGroupType; color: CSSProperties | undefined; size?: 'sm' | 'md' | 'lg' }) {
    return (
        <IconTile size={size} tone={type === 'gang' ? 'danger' : 'neutral'} style={color && { ...color, borderColor: 'transparent' }}>
            {type === 'job' ? <BriefcaseIcon /> : <SkullIcon />}
        </IconTile>
    );
}

export function PrimaryTag() {
    return <span className="inline-flex h-5 items-center rounded bg-accent/15 px-1.5 text-xs font-semibold text-accent">Primary</span>;
}

export function gradeLabel(membership: Pick<Membership, 'grade' | 'gradeName'>) {
    return membership.gradeName ?? `Grade ${membership.grade}`;
}

/** setGroupGrade through the dialog's own schema: adds the group or changes its grade. */
export function sendSetGrade(action: ActionApi, groupType: EverfallGroupType, group: string, grade: number | string, reason: string) {
    submitParsed(action, setGroupGradeSchema, { groupType, group, grade: String(grade), reason }, (parsed) => ({
        kind: 'setGroupGrade', groupType: parsed.groupType, group: parsed.group, grade: parsed.grade,
    }));
}

export function sendUpdateGroup(action: ActionApi, membership: Membership, operation: 'remove' | 'primary', reason: string) {
    submitParsed(action, updateGroupSchema, { membership: membership.key, operation, reason }, updateGroupPayload);
}

export function SectionNote({ tone = 'neutral', icon, children }: { tone?: 'neutral' | 'warning' | 'danger'; icon?: ReactNode; children: ReactNode }) {
    return (
        <div className={cn(
            'flex items-center gap-2 rounded-md border px-3 py-2 text-sm [&>svg]:size-4 [&>svg]:shrink-0',
            tone === 'warning' && 'border-warning/40 bg-warning/10 text-warning-inline',
            tone === 'danger' && 'border-destructive/40 bg-destructive/10 text-destructive-inline',
            tone === 'neutral' && 'bg-muted/40 text-muted-foreground',
        )}>
            {icon}
            <span>{children}</span>
        </div>
    );
}
