import { z } from 'zod';
import { sendData } from '@modules/ApiServer/envelope';
import { ApiError } from '@modules/ApiServer/envelope';
import type { ApiKeyCtx } from '@modules/ApiServer/apiKeyAuthMw';
import { everfallOperationSchema, runEverfallAsAdmin } from '@lib/everfall';

export const everfallParamSchema = z.object({ operation: everfallOperationSchema });
export const everfallBodySchema = z.record(z.string(), z.unknown());


/**
 * POST /api/v1/everfall/:operation  (everfall, staff actor)
 * Runs one ef_administration operation as the staff member's linked Discord account. Their Everfall
 * rank decides what they may do. `staff.permissions` lists the operations open to them.
 */
export async function run(ctx: ApiKeyCtx) {
    const { operation } = everfallParamSchema.parse(ctx.params);
    const payload = everfallBodySchema.parse(ctx.request.body ?? {});
    if (!txCore.fxRunner.child?.isAlive) {
        throw new ApiError(503, 'SERVER_OFFLINE', 'The game server is not running.');
    }
    const result = await runEverfallAsAdmin(ctx.admin, operation, payload);
    if (!result.ok) {
        throw new ApiError(422, 'GAME_REFUSED', result.error, { operation });
    }
    return sendData(ctx, result.data);
};
