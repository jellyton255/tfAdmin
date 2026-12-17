const modulename = 'WebServer:EverfallRequest';
import { z } from 'zod';
import consoleFactory from '@lib/console';
import { AuthedCtx } from '@modules/WebServer/ctxTypes';
import { everfallOperationSchema, runEverfallAsAdmin } from '@lib/everfall';
import type { EverfallResp } from '@shared/everfallApiTypes';
const console = consoleFactory(modulename);

const bodySchema = z.object({
    operation: everfallOperationSchema,
    payload: z.record(z.string(), z.unknown()).default({}),
});


/**
 * Runs one ef_administration operation for the logged-in admin.
 */
export default async function EverfallRequest(ctx: AuthedCtx) {
    const sendTypedResp = (data: EverfallResp) => ctx.send(data);
    const body = bodySchema.safeParse(ctx.request.body);
    if (!body.success) {
        return sendTypedResp({ error: 'Invalid Request' });
    }

    const result = await runEverfallAsAdmin(ctx.admin, body.data.operation, body.data.payload);
    if (!result.ok) {
        console.verbose.warn(`${body.data.operation} refused: ${result.error}`);
    }
    return sendTypedResp(result);
};
