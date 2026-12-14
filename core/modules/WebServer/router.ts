import { txDevEnv } from '@core/globalData';
import Router from '@koa/router';
import KoaRateLimit from 'koa-ratelimit';
import type { Middleware } from 'koa';

import * as routes from '@routes/index';
import { apiAuthMw, hostAuthMw, intercomAuthMw, webAuthMw } from './middlewares/authMws';
import apiV1Router from '@modules/ApiServer/router'; // everfall:api


/**
 * Router factory
 */
export default () => {
    const router = new Router();
    //Untyped context so @koa/router 15 infers the route handler's context instead of koa's default
    const authLimiter: Middleware<any, any> = KoaRateLimit({
        driver: 'memory',
        db: new Map(),
        duration: txConfig.webServer.limiterMinutes * 60 * 1000, // 15 minutes
        errorMessage: JSON.stringify({
            //Duplicated to maintain compatibility with all auth api routes
            error: `Too many attempts. Blocked for ${txConfig.webServer.limiterMinutes} minutes.`,
            errorTitle: 'Too many attempts.',
            errorMessage: `Blocked for ${txConfig.webServer.limiterMinutes} minutes.`,
        }),
        max: txConfig.webServer.limiterAttempts,
        disableHeader: true,
        id: (ctx: any) => ctx.txVars.realIP,
    });

    //Rendered Pages
    router.get('/legacy/adminManager', webAuthMw, routes.adminManager_page);
    router.get('/legacy/setup', webAuthMw, routes.setup_get);
    router.get('/legacy/deployer', webAuthMw, routes.deployer_stepper);

    //Authentication
    router.get('/auth/self', apiAuthMw, routes.auth_self);
    router.post('/auth/password', authLimiter, routes.auth_verifyPassword);
    router.post('/auth/logout', authLimiter, routes.auth_logout);
    router.post('/auth/addMaster/pin', authLimiter, routes.auth_addMasterPin);
    router.post('/auth/addMaster/callback', authLimiter, routes.auth_addMasterCallback);
    router.post('/auth/addMaster/save', authLimiter, routes.auth_addMasterSave);
    router.get('/auth/cfxre/redirect', authLimiter, routes.auth_providerRedirect);
    router.post('/auth/cfxre/callback', authLimiter, routes.auth_providerCallback);
    router.post('/auth/changePassword', apiAuthMw, routes.auth_changePassword);
    router.get('/auth/getIdentifiers', apiAuthMw, routes.auth_getIdentifiers);
    router.post('/auth/changeIdentifiers', apiAuthMw, routes.auth_changeIdentifiers);
    router.post('/auth/passkey/options', routes.auth_passkeyLoginOptions);
    router.post('/auth/passkey/verify', authLimiter, routes.auth_passkeyLoginVerify);
    router.get('/auth/passkeys', apiAuthMw, routes.auth_passkeyList);
    router.post('/auth/passkeys/registerOptions', apiAuthMw, routes.auth_passkeyRegisterOptions);
    router.post('/auth/passkeys/register', apiAuthMw, routes.auth_passkeyRegister);
    router.post('/auth/passkeys/rename', apiAuthMw, routes.auth_passkeyRename);
    router.post('/auth/passkeys/remove', apiAuthMw, routes.auth_passkeyRemove);

    //Admin Manager
    router.get('/adminManager/list', apiAuthMw, routes.adminManager_list);
    router.post('/adminManager/:action', apiAuthMw, routes.adminManager_actions);

    //Settings
    router.post('/setup/:action', apiAuthMw, routes.setup_post);
    router.get('/deployer/status', apiAuthMw, routes.deployer_status);
    router.post('/deployer/recipe/:action', apiAuthMw, routes.deployer_actions);
    router.get('/settings/configs', apiAuthMw, routes.settings_getConfigs);
    router.post('/settings/configs/:card', apiAuthMw, routes.settings_saveConfigs);
    router.get('/settings/banTemplates', apiAuthMw, routes.settings_getBanTemplates);
    router.post('/settings/banTemplates', apiAuthMw, routes.settings_saveBanTemplates);
    router.post('/settings/resetServerDataPath', apiAuthMw, routes.settings_resetServerDataPath);

    //Master Actions
    router.get('/masterActions/backupDatabase', webAuthMw, routes.masterActions_getBackup);
    router.post('/masterActions/:action', apiAuthMw, routes.masterActions_actions);

    //FXServer
    router.post('/fxserver/controls', apiAuthMw, routes.fxserver_controls);
    router.post('/fxserver/commands', apiAuthMw, routes.fxserver_commands);
    router.get('/fxserver/downloadLog', webAuthMw, routes.fxserver_downloadLog);
    router.post('/fxserver/schedule', apiAuthMw, routes.fxserver_schedule);

    //Control routes
    router.post('/intercom/:scope', intercomAuthMw, routes.intercom);

    //Diagnostic routes
    router.get('/diagnostics/getDiagnostics', apiAuthMw, routes.diagnostics_getDiagnostics);
    router.get('/tfadmin/status', apiAuthMw, routes.tfadmin_status);
    router.post('/advanced/run', apiAuthMw, routes.advanced_runCommand);

    //Data routes
    router.get('/serverLog/partial', apiAuthMw, routes.serverLogPartial);
    router.get('/serverLog/search', apiAuthMw, routes.serverLogSearch);
    router.get('/adminLog/search', apiAuthMw, routes.adminLogSearch);
    router.get('/staffActivity', apiAuthMw, routes.staffActivity);
    router.get('/quickSearch', apiAuthMw, routes.quickSearch);
    router.get('/resources/list', apiAuthMw, routes.resources);
    router.get('/systemLog/:scope', apiAuthMw, routes.systemLogs);
    router.get('/perfChartData/:thread', apiAuthMw, routes.perfChart);
    router.get('/playerDropsData', apiAuthMw, routes.playerDrops);

    /*
        FIXME: reorganizar TODAS rotas de logs, incluindo listagem e download
        /logs/:logpage - WEB
        /logs/:log/list - API
        /logs/:log/partial - API
        /logs/:log/download - WEB
    */

    //History routes
    router.get('/history/stats', apiAuthMw, routes.history_stats);
    router.get('/history/search', apiAuthMw, routes.history_search);
    router.get('/history/action', apiAuthMw, routes.history_actionModal);
    router.post('/history/:action', apiAuthMw, routes.history_actions);

    //Player routes
    router.get('/player', apiAuthMw, routes.player_modal);
    router.get('/player/stats', apiAuthMw, routes.player_stats);
    router.get('/player/characters', apiAuthMw, routes.player_characters);
    router.get('/player/characterDetail', apiAuthMw, routes.player_characterDetail);
    router.post('/everfall/request', apiAuthMw, routes.everfall_request); //everfall: ef_administration actions
    router.get('/player/linked', apiAuthMw, routes.player_linked);
    router.get('/player/search', apiAuthMw, routes.player_search);
    router.post('/player/checkJoin', intercomAuthMw, routes.player_checkJoin);
    router.post('/player/:action', apiAuthMw, routes.player_actions);
    router.get('/whitelist/:table', apiAuthMw, routes.whitelist_list);
    router.post('/whitelist/:table/:action', apiAuthMw, routes.whitelist_actions);

    //Host routes
    router.get('/host/status', hostAuthMw, routes.host_status);

    //API Keys management (panel) - everfall:api
    router.get('/apiKeys', apiAuthMw, routes.apiKeys_list);
    router.post('/apiKeys/create', apiAuthMw, routes.apiKeys_create);
    router.post('/apiKeys/updateScopes', apiAuthMw, routes.apiKeys_updateScopes);
    router.post('/apiKeys/revoke', apiAuthMw, routes.apiKeys_revoke);
    router.get('/webhooks', apiAuthMw, routes.webhooks_list);
    router.get('/webhooks/deliveries', apiAuthMw, routes.webhooks_deliveries);
    router.post('/webhooks/create', apiAuthMw, routes.webhooks_create);
    router.post('/webhooks/update', apiAuthMw, routes.webhooks_update);
    router.post('/webhooks/remove', apiAuthMw, routes.webhooks_remove);
    router.post('/webhooks/test', apiAuthMw, routes.webhooks_test);

    //Public API - everfall:api
    const apiRouter = apiV1Router();
    router.use(apiRouter.routes(), apiRouter.allowedMethods());

    //DevDebug routes - no auth
    if (txDevEnv.ENABLED) {
        router.get('/dev/:scope', routes.dev_get);
        router.post('/dev/:scope', routes.dev_post);
    };

    //Insights page mock
    // router.get('/insights', (ctx) => {
    //     return ctx.utils.render('main/insights', { headerTitle: 'Insights' });
    // });

    //Return router
    return router;
};
