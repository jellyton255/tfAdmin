const modulename = 'Everfall';
import { z } from 'zod';
import got from '@lib/got';
import consoleFactory from '@lib/console';
import { inferAdminLogCategory } from '@modules/Logger/handlers/adminLogSearch';
import type { AdminLogCategory } from '@shared/adminLogApiTypes';
import type { AuthedAdmin } from '@modules/WebServer/authLogic';
const console = consoleFactory(modulename);

// A screenshot alone can take 15 seconds in game before its upload finishes.
const REQUEST_TIMEOUT_MS = 30_000;
const respSchema = z.union([
    z.object({ ok: z.literal(true), data: z.record(z.string(), z.unknown()) }),
    z.object({ ok: z.literal(false), error: z.string() }),
]);
const errorRespSchema = z.object({ error: z.string() });

export const everfallOperationSchema = z.string().regex(/^[a-z][a-zA-Z]*(\.[a-zA-Z]+)+$/).max(64);
export type EverfallActor = { discordId: string; name: string };
export type EverfallResult = { ok: true; data: Record<string, unknown> } | { ok: false; error: string };


/**
 * Runs one ef_administration operation through the monitor resource (resource/sv_everfall.lua),
 * acting as this admin's Discord account. ef_administration checks their Everfall staff rank.
 */
export async function runEverfallOperation(
    actor: EverfallActor,
    operation: string,
    payload: Record<string, unknown>,
): Promise<EverfallResult> {
    const child = txCore.fxRunner.child;
    if (!child?.isAlive || !child.netEndpoint) {
        return { ok: false, error: 'The game server is not running.' };
    }

    let resp;
    try {
        resp = await got.post(`http://${child.netEndpoint}/monitor/everfall`, {
            json: { txAdminToken: txCore.webServer.luaComToken, actor, operation, payload },
            maxRedirects: 0,
            timeout: { request: REQUEST_TIMEOUT_MS },
            retry: { limit: 0 },
            throwHttpErrors: false,
        }).json<unknown>();
    } catch (error) {
        console.verbose.warn(`${operation} request failed: ${(error as Error).message}`);
        return { ok: false, error: 'The game server did not answer. Check the result in game before retrying.' };
    }

    const parsed = respSchema.safeParse(resp);
    if (parsed.success) return parsed.data;

    const gameError = errorRespSchema.safeParse(resp);
    if (gameError.success && gameError.data.error === 'route not found') {
        return { ok: false, error: 'The game server needs a restart to load Everfall actions.' };
    }
    if (gameError.success) {
        return { ok: false, error: `The game server refused the request: ${gameError.data.error}.` };
    }
    return { ok: false, error: 'The game server returned an invalid response.' };
}



/**
 * Runs one operation as a tfAdmin admin (a panel login or an API key's staff actor), using the
 * Discord account linked to that admin. Changes ef_administration names in `audit` go to the admin log.
 */
export async function runEverfallAsAdmin(
    admin: AuthedAdmin,
    operation: string,
    payload: Record<string, unknown>,
): Promise<EverfallResult> {
    //Staff Log rows come from the admin log only (recordStaffLog)
    if (operation === 'staffLog.record') {
        return { ok: false, error: 'This action cannot be requested from tfAdmin.' };
    }
    const stored = txCore.adminStore.getAdminByName(admin.name);
    const discordId: unknown = stored && stored.providers?.discord?.id;
    if (typeof discordId !== 'string') {
        return { ok: false, error: 'Link a Discord account to your tfAdmin login to use Everfall actions.' };
    }
    const result = await runEverfallOperation({ discordId, name: admin.name }, operation, payload);
    if (result.ok && typeof result.data.audit === 'string') {
        admin.logAction(result.data.audit);
    }
    return result;
}

//Account, admin, settings and API key lines stay in the Audit Log only
const staffLogSkippedCategories = new Set<AdminLogCategory>(['login', 'admins', 'settings', 'api', 'system']);

/**
 * Copies an admin's admin log line into ef_administration's Staff Log, which keeps it or drops it
 * by the admin's Everfall rank. Lines by system authors, scripts and admins without a linked Discord
 * account are skipped, and so is everything while the game server is down.
 */
export function recordStaffLog(author: string, message: string) {
    const discordId: unknown = txCore.adminStore.getAdminByName(author)?.providers?.discord?.id;
    if (typeof discordId !== 'string') return;
    const category = inferAdminLogCategory(author, message);
    if (staffLogSkippedCategories.has(category)) return;
    void runEverfallOperation({ discordId, name: author }, 'staffLog.record', { action: category, message });
}


//Everfall rank actions (ef_administration config/sh_config.lua) that grant tfAdmin's own moderation
//permissions, so the staff rank decides who may warn, kick, ban, message, allowlist and announce,
//exactly as in game. Admins without a linked Discord account keep the permissions set by hand.
const RANK_GRANTS: Record<string, string[]> = {
    Punishments: ['players.warn', 'players.kick', 'players.ban', 'players.direct_message', 'players.whitelist'],
    ManageWhitelist: ['players.whitelist'],
    Announce: ['announcement'],
};
const RANK_GOVERNED = new Set(Object.values(RANK_GRANTS).flat());
const RANK_TTL_MS = 60_000;
const rankActions = new Map<string, { actions: string[]; fetchedAt: number }>();
const rankFetches = new Set<string>();
const staffPermissionsSchema = z.object({ permissions: z.array(z.string()) });

function refreshRankActions(discordId: string, name: string) {
    if (rankFetches.has(discordId)) return;
    rankFetches.add(discordId);
    runEverfallOperation({ discordId, name }, 'staff.permissions', {}).then((result) => {
        //A down or restarting game keeps the last known rank
        if (!result.ok) return;
        const parsed = staffPermissionsSchema.safeParse(result.data);
        if (parsed.success) rankActions.set(discordId, { actions: parsed.data.permissions, fetchedAt: Date.now() });
    }).finally(() => rankFetches.delete(discordId));
}

/**
 * An admin's tfAdmin permissions with the moderation ones taken from their Everfall staff rank.
 * Until the rank is first read from the game, the permissions set by hand apply.
 */
export function everfallPermissions(admin: { name: string; permissions: string[]; providers?: any }): string[] {
    const discordId: unknown = admin.providers?.discord?.id;
    if (typeof discordId !== 'string') return admin.permissions;
    const cached = rankActions.get(discordId);
    if (!cached || Date.now() - cached.fetchedAt > RANK_TTL_MS) refreshRankActions(discordId, admin.name);
    if (!cached) return admin.permissions;
    const granted = cached.actions.flatMap((action) => RANK_GRANTS[action] ?? []);
    return [...new Set([...admin.permissions.filter((perm) => !RANK_GOVERNED.has(perm)), ...granted])];
}
