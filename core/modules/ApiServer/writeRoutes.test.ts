/**
 * Tests for the /api/v1 write endpoints (bans, warns, kicks, whitelist, server control) on a real
 * Koa app with a stubbed txCore. The stubs record every database write, admin log line and
 * txAdmin:events:* payload so each test can assert the side effects.
 */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import Koa from 'koa';
import KoaBodyParser from 'koa-bodyparser';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import ApiServer from './index';
import apiV1Router from './router';
import { DuplicateKeyError } from '@modules/Database/dbUtils';
import { ServerPlayer } from '@lib/player/playerClasses';
import { appendNote, editNote, softDeleteNote } from '@lib/notes';
import type { DatabaseActionType, DatabaseBanAppealType, DatabasePlayerType, DatabaseWhitelistApprovalsType, DatabaseWhitelistRequestsType } from '@modules/Database/databaseTypes';

let tmpDir: string;
let server: ReturnType<Koa['listen']>;
let baseUrl: string;
let apiServer: ApiServer;
let rootToken: string;
let kickOnlyToken: string;

const nowSec = () => Math.round(Date.now() / 1000);
const LIC_ON = 'a'.repeat(40); //online
const LIC_OFF = 'b'.repeat(40); //offline, in database
const LIC_NEW = 'f'.repeat(40); //unknown

let players: DatabasePlayerType[];
let actions: DatabaseActionType[];
let approvals: DatabaseWhitelistApprovalsType[];
let requests: DatabaseWhitelistRequestsType[];
let events: { type: string; data: any }[];
let commands: { cmd: string; args: any[]; author: any }[];
let rawCommands: string[];
let adminLog: string[];
let runnerState: { alive: boolean; idle: boolean; restartDelayMs: number; netEndpoint?: string };
let actionSeq = 0;
let keySeq = 0;

const makePlayers = (): DatabasePlayerType[] => [
    {
        license: LIC_ON, ids: [`license:${LIC_ON}`, 'fivem:1001'], hwids: ['hw1'],
        displayName: 'Alice', pureName: 'alice', playTime: 10, tsLastConnection: nowSec(), tsJoined: nowSec() - 10,
    },
    {
        license: LIC_OFF, ids: [`license:${LIC_OFF}`, 'discord:222222222222222222'], hwids: [],
        displayName: 'Bob', pureName: 'bob', playTime: 5, tsLastConnection: nowSec() - 500, tsJoined: nowSec() - 600,
    },
];

const onlinePlayer = () => Object.assign(Object.create(ServerPlayer.prototype), {
    netid: 3,
    displayName: 'Alice',
    pureName: 'alice',
    license: LIC_ON,
    isConnected: true,
    isRegistered: true,
    tsConnected: nowSec() - 60,
    idsOnline: [`license:${LIC_ON}`, 'fivem:1001'],
    hwidsOnline: ['hw1'],
    dbData: players[0],
}) as ServerPlayer;

const matches = <T>(list: T[], filter: object | Function | undefined) => {
    if (!filter) return list;
    if (typeof filter === 'function') return list.filter(filter as any);
    return list.filter((item: any) => Object.entries(filter).every(([k, v]) => item[k] === v));
};

beforeEach(async () => {
    //fresh root key per test so the heavy rate-limit bucket (10/min) never leaks between tests
    rootToken = (await apiServer.keyStore.create({ name: `root${++keySeq}`, permissions: ['all_permissions'] }, 'test')).token;
    players = makePlayers();
    actions = [];
    approvals = [];
    requests = [{ id: 'R0001', license: LIC_OFF, playerDisplayName: 'Bob', playerPureName: 'bob', discordTag: 'bob#1', tsLastAttempt: nowSec() - 5 }];
    events = [];
    commands = [];
    rawCommands = [];
    adminLog = [];
    runnerState = { alive: true, idle: false, restartDelayMs: 500 };
});

beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'txapiwrite-'));
    apiServer = new ApiServer({ keysFilePath: path.join(tmpDir, 'apiKeys.json'), webhooksFilePath: path.join(tmpDir, 'webhooks.json') });
    kickOnlyToken = (await apiServer.keyStore.create({ name: 'kicker', permissions: ['players.kick', 'players.warn', 'players.note'] }, 'test')).token;
    players = makePlayers();

    vi.stubGlobal('txConfig', {
        general: { serverName: 'Everfall Dev2' },
        whitelist: { mode: 'approvedLicense' },
        banlist: { requiredHwidMatches: 1, templates: [] },
        server: { dataPath: '/srv/data' },
    });
    vi.stubGlobal('txManager', { isShuttingDown: false });
    vi.stubGlobal('txCore', {
        apiServer,
        adminStore: {
            getPermissionsList: () => ({ 'all_permissions': 'All' }),
            getAdminsIdentifiers: () => [],
            getAdminsList: () => [],
            getAdminPublicName: (name: string) => `public(${name})`,
            getAdminByName: (name: string) => (name.trim().toLowerCase() === 'juliantx' ? { name: 'JulianTx', providers: { discord: { id: '111111111111111111' } } } : false),
            getAdminByIdentifiers: (ids: string[]) => {
                if (ids.includes('discord:111111111111111111')) return { name: 'JulianTx', master: false, permissions: ['players.ban', 'players.warn', 'players.direct_message'] };
                if (ids.includes('discord:333333333333333333')) return { name: 'Helper', master: false, permissions: ['players.warn'] };
                if (ids.includes('fivem:7')) return { name: 'Owner', master: true, permissions: [] };
                return false;
            },
        },
        cacheStore: { get: () => undefined },
        webServer: { luaComToken: 'lua-token' },
        logger: { admin: { write: (author: string, msg: string) => adminLog.push(`${author}: ${msg}`) } },
        translator: {
            t: (key: string, opts?: any) => `${key}${opts ? ':' + JSON.stringify(opts) : ''}`,
            tDuration: (ms: number) => `${ms / 1000}s`,
        },
        discordBot: {
            sendAnnouncement: vi.fn(async () => { }),
            resolveMemberProfile: vi.fn(async (uid: string) => ({ tag: `user${uid}`, avatar: 'http://a/v.png' })),
        },
        fxRunner: {
            get child() { return { isAlive: runnerState.alive, mutex: 'mtx', netEndpoint: runnerState.netEndpoint }; },
            get isIdle() { return runnerState.idle; },
            get restartSpawnDelay() { return { ms: runnerState.restartDelayMs }; },
            sendEvent: (type: string, data: any) => { events.push({ type, data }); return runnerState.alive; },
            sendCommand: (cmd: string, args: any[], author: any) => { commands.push({ cmd, args, author }); return true; },
            sendRawCommand: (cmd: string) => { rawCommands.push(cmd); return true; },
            restartServer: vi.fn(async () => null),
            killServer: vi.fn(async () => { runnerState.idle = true; return null; }),
            spawnServer: vi.fn(async () => { runnerState.idle = false; return null; }),
        },
        fxPlayerlist: {
            onlineCount: 1,
            licenseCache: [],
            getPlayerList: () => [],
            getOnlinePlayersLicenses: () => new Set([LIC_ON]),
            getOnlinePlayersByLicense: (lic: string) => (lic === LIC_ON && runnerState.alive ? [onlinePlayer()] : []),
            getPlayerById: () => undefined,
            handleDbDataSync: () => { },
        },
        database: {
            isReady: true,
            getDboRef: () => ({ chain: null }),
            players: {
                findOne: (lic: string) => players.find((p) => p.license === lic) ?? null,
                findMany: (filter: any) => matches(players, filter),
                update: (lic: string, data: object) => {
                    const p = players.find((x) => x.license === lic)!;
                    Object.assign(p, data);
                    return p;
                },
            },
            actions: {
                findOne: (id: string) => actions.find((a) => a.id === id) ?? null,
                findMany: (ids: string[]) => actions.filter((a) => ids.some((id) => a.ids.includes(id))),
                registerBan: (ids: string[], author: string, reason: string, expiration: number | false, playerName: string | false, hwids?: string[]) => {
                    const id = `BAN${++actionSeq}`;
                    actions.push({ id, type: 'ban', ids, hwids, author, reason, expiration, playerName, timestamp: nowSec(), revocation: { timestamp: null, author: null } });
                    return id;
                },
                findByExternalRef: (ref: string) => actions.find((a) => a.type === 'ban' && a.externalRef === ref) ?? null,
                importBan: vi.fn((input: { ids: string[]; hwids?: string[]; playerName: string | false; reason: string; author: string; expiration: number | false; externalRef: string }) => {
                    const id = `BAN${++actionSeq}`;
                    actions.push({ id, type: 'ban', ...input, timestamp: nowSec(), revocation: { timestamp: null, author: null } });
                    return id;
                }),
                registerWarn: (ids: string[], author: string, reason: string, playerName: string | false) => {
                    const id = `WARN${++actionSeq}`;
                    actions.push({ id, type: 'warn', ids, author, reason, expiration: false, acked: false, playerName, timestamp: nowSec(), revocation: { timestamp: null, author: null } });
                    return id;
                },
                registerKick: (ids: string[], author: string, reason: string, playerName: string | false) => {
                    const id = `KICK${++actionSeq}`;
                    actions.push({ id, type: 'kick', ids, author, reason, expiration: false, playerName, timestamp: nowSec(), revocation: { timestamp: null, author: null } });
                    return id;
                },
                revoke: (id: string, author: string, allowed: string[] | true, reason?: string) => {
                    const a = actions.find((x) => x.id === id);
                    if (!a) throw new Error('action not found');
                    if (allowed !== true && !allowed.includes(a.type)) throw new Error('not allowed');
                    a.revocation = { timestamp: nowSec(), author, ...(reason ? { reason } : {}) };
                    return a;
                },
                setBanAppeal: (id: string, appeal: DatabaseBanAppealType | undefined) => {
                    const a = actions.find((x) => x.id === id)!;
                    if (a.type !== 'ban') throw new Error('only bans can be appealed');
                    a.appeal = appeal;
                    return a;
                },
                changeBanLength: (id: string, expiration: number | false, author: string, reason: string) => {
                    const a = actions.find((x) => x.id === id)!;
                    if (a.type !== 'ban') throw new Error('only bans have a length');
                    a.lengthChanges = [...(a.lengthChanges ?? []), { ts: nowSec(), author, from: a.expiration, to: expiration, reason }];
                    a.expiration = expiration;
                    return a;
                },
                addNote: (id: string, text: string, author: string) => {
                    const a = actions.find((x) => x.id === id)!;
                    const { history, note } = appendNote(a.notes, text, author, nowSec());
                    a.notes = history;
                    return note;
                },
                editNote: (id: string, noteId: string, text: string) => {
                    const a = actions.find((x) => x.id === id)!;
                    const { history, note } = editNote(a.notes, noteId, text, nowSec());
                    a.notes = history;
                    return note;
                },
                deleteNote: (id: string, noteId: string, author: string) => {
                    const a = actions.find((x) => x.id === id)!;
                    const { history, note } = softDeleteNote(a.notes, noteId, author, nowSec());
                    a.notes = history;
                    return note;
                },
            },
            whitelist: {
                findManyApprovals: (f?: any) => matches(approvals, f),
                findManyRequests: (f?: any) => matches(requests, f),
                registerApproval: (a: DatabaseWhitelistApprovalsType) => {
                    if (approvals.some((x) => x.identifier === a.identifier)) throw new DuplicateKeyError('dupe');
                    approvals.push(a);
                },
                removeManyApprovals: (f: any) => {
                    const removed = matches(approvals, f);
                    approvals = approvals.filter((a) => !removed.includes(a));
                    return removed;
                },
                removeManyRequests: (f: any) => {
                    const removed = matches(requests, f);
                    requests = requests.filter((r) => !removed.includes(r));
                    return removed;
                },
            },
            stats: {},
        },
    });

    const app = new Koa();
    app.use(KoaBodyParser({ jsonLimit: '64kb' }));
    app.use(async (ctx: any, next) => {
        ctx.txVars = { realIP: ctx.ip, isLocalRequest: true, isWebInterface: true, hostType: 'localhost' };
        await next();
    });
    const router = apiV1Router();
    app.use(router.routes()).use(router.allowedMethods());
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
    server?.close();
    await apiServer.handleShutdown();
    vi.unstubAllGlobals();
    fs.rmSync(tmpDir, { recursive: true, force: true });
});

//Staff actions must name a txAdmin admin; requests act for the master admin Owner unless told otherwise
const OWNER = { 'X-TxAdmin-Actor-Id': 'fivem:7' };
const NO_ACTOR: Record<string, string> = {};
const call = async (method: string, route: string, body?: unknown, bearer = rootToken, extraHeaders: Record<string, string> = {}) => {
    const resp = await fetch(baseUrl + route, {
        method,
        headers: {
            ...(extraHeaders === NO_ACTOR ? {} : { ...OWNER, ...extraHeaders }),
            Authorization: `Bearer ${bearer}`,
            ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json: any = await resp.json().catch(() => null);
    return { status: resp.status, json };
};
const lastEvent = (type: string) => events.filter((e) => e.type === type).at(-1)?.data;


describe('player moderation', () => {
    it('bans an online player, logs it and sends the kick event', async () => {
        const r = await call('POST', `/api/v1/players/${LIC_ON}/ban`, { reason: 'cheating', duration: '2 days' });
        expect(r.status).toBe(201);
        expect(r.json.data.action).toMatchObject({ type: 'ban', reason: 'cheating', banStatus: 'active', hwids: ['hw1'] });
        expect(r.json.data.action.expiresAt).toBeGreaterThan(Date.now() + 47 * 3600 * 1000);
        expect(r.json.data.eventSent).toBe(true);
        expect(adminLog.some((l) => /^Owner: Banned player "Alice": cheating$/.test(l))).toBe(true);
        const ev = lastEvent('playerBanned');
        expect(ev).toMatchObject({ targetNetId: 3, targetIds: [`license:${LIC_ON}`, 'fivem:1001'], targetHwids: ['hw1'], durationInput: '2 days', durationTranslated: '172800s' });
        expect(ev.kickMessage).toContain('ban_messages.kick_temporary');
        expect(ev.kickMessage).toMatch(/public\(Owner\)/);
    });

    it('bans an offline player permanently without an event when the server is idle', async () => {
        runnerState.idle = true;
        const r = await call('POST', `/api/v1/players/${LIC_OFF}/ban`, { reason: 'alt account', duration: 'permanent' });
        expect(r.status).toBe(201);
        expect(r.json.data.action.banStatus).toBe('permanent');
        expect(r.json.data.eventSent).toBe(false);
        expect(events).toHaveLength(0);
    });

    it('validates ban input and permissions', async () => {
        expect((await call('POST', `/api/v1/players/${LIC_ON}/ban`, { reason: 'x', duration: '3 fortnights' })).status).toBe(400);
        expect((await call('POST', `/api/v1/players/${LIC_ON}/ban`, { reason: 'x' })).status).toBe(400);
        expect((await call('POST', `/api/v1/players/${LIC_NEW}/ban`, { reason: 'x', duration: 'permanent' })).status).toBe(404);
        const denied = await call('POST', `/api/v1/players/${LIC_ON}/ban`, { reason: 'x', duration: 'permanent' }, kickOnlyToken);
        expect(denied.status).toBe(403);
        expect(actions).toHaveLength(0);
    });

    it('warns, kicks and messages', async () => {
        const warn = await call('POST', `/api/v1/players/${LIC_OFF}/warn`, { reason: 'language' }, kickOnlyToken);
        expect(warn.status).toBe(201);
        expect(warn.json.data.action).toMatchObject({ type: 'warn', acked: false, author: 'Owner' });
        expect(lastEvent('playerWarned')).toMatchObject({ targetNetId: null, targetName: 'Bob' });

        const kick = await call('POST', `/api/v1/players/${LIC_ON}/kick`, { reason: 'afk', note: 'third time' }, kickOnlyToken);
        expect(kick.status).toBe(200);
        expect(kick.json.data.ok).toBe(true);
        expect(kick.json.data.action).toMatchObject({ type: 'kick', reason: 'afk', banStatus: null, notes: [{ text: 'third time' }] });
        expect(lastEvent('playerKicked')).toMatchObject({ target: 3, reason: 'afk', author: 'Owner', actionId: kick.json.data.action.id });
        expect(JSON.stringify(lastEvent('playerKicked'))).not.toContain('third time');
        const revokeKick = await call('POST', `/api/v1/actions/${kick.json.data.action.id}/revoke`);
        expect(revokeKick.status).toBe(409);

        const kickNoBody = await call('POST', `/api/v1/players/${LIC_ON}/kick`, undefined, kickOnlyToken);
        expect(kickNoBody.status).toBe(200);
        expect(lastEvent('playerKicked').reason).toBe('kick_messages.unknown_reason');

        const kickOffline = await call('POST', `/api/v1/players/${LIC_OFF}/kick`, { reason: 'x' });
        expect(kickOffline.status).toBe(409);
        expect(kickOffline.json.error.code).toBe('PLAYER_OFFLINE');

        expect((await call('POST', `/api/v1/players/${LIC_ON}/message`, { message: 'hi' }, kickOnlyToken)).status).toBe(403);
    });

    it('returns 503 for kick when the server is offline', async () => {
        runnerState.alive = false;
        const r = await call('POST', `/api/v1/players/${LIC_ON}/kick`, { reason: 'x' });
        expect(r.status).toBe(503);
        expect(r.json.error.code).toBe('SERVER_OFFLINE');
    });

    it('sets whitelist and notes', async () => {
        const wl = await call('PUT', `/api/v1/players/${LIC_OFF}/whitelist`, { whitelisted: true });
        expect(wl.status).toBe(200);
        expect(players[1].tsWhitelisted).toBeTypeOf('number');
        expect(lastEvent('whitelistPlayer')).toMatchObject({ action: 'added', license: LIC_OFF });
        expect(adminLog.some((l) => l.endsWith(`: Added ${LIC_OFF} to the whitelist.`))).toBe(true);

        const noNoteToken = (await apiServer.keyStore.create({ name: 'note-denied', permissions: ['players.kick'] }, 'test')).token;
        const deniedNote = await call('PUT', `/api/v1/players/${LIC_OFF}/note`, { note: 'nope' }, noNoteToken);
        expect(deniedNote.status).toBe(403);
        expect(deniedNote.json.error.details.permission).toBe('players.note');

        const note = await call('PUT', `/api/v1/players/${LIC_OFF}/note`, { note: '  watch this one ' }, kickOnlyToken);
        expect(note.status).toBe(200);
        expect(players[1].noteHistory).toMatchObject([{ text: 'watch this one', author: 'Owner' }]);
    });

    it('appends and deletes notes without losing earlier ones', async () => {
        const first = await call('PUT', `/api/v1/players/${LIC_OFF}/note`, { note: 'first' }, kickOnlyToken);
        expect(first.status).toBe(200);
        const second = await call('POST', `/api/v1/players/${LIC_OFF}/notes`, { note: ' second ' }, kickOnlyToken);
        expect(second.status).toBe(201);
        expect(second.json.data.note).toMatchObject({ text: 'second', author: 'Owner' });
        expect(players[1].noteHistory?.map((n) => n.text)).toEqual(['first', 'second']);

        expect((await call('PUT', `/api/v1/players/${LIC_OFF}/note`, { note: '   ' }, kickOnlyToken)).status).toBe(400);
        expect((await call('DELETE', `/api/v1/players/${LIC_OFF}/notes/NOPE`, undefined, kickOnlyToken)).status).toBe(404);

        const firstId = players[1].noteHistory![0].id;
        const deleted = await call('DELETE', `/api/v1/players/${LIC_OFF}/notes/${firstId}`, undefined, kickOnlyToken);
        expect(deleted.status).toBe(200);
        expect(deleted.json.data.note.text).toBe('first');
        expect(players[1].noteHistory?.map((n) => n.text)).toEqual(['second']);
        expect(adminLog.some((l) => l.endsWith(`: Deleted note ${firstId} from ${LIC_OFF}`))).toBe(true);
    });

    it('watches, unwatches and tags players', async () => {
        const watched = await call('PUT', `/api/v1/players/${LIC_OFF}/watch`, { reason: ' possible alt ' }, kickOnlyToken);
        expect(watched.status).toBe(200);
        expect(watched.json.data.watch).toMatchObject({ reason: 'possible alt', author: 'Owner' });
        expect(players[1].watch).toMatchObject({ reason: 'possible alt', author: 'Owner' });
        expect((await call('PUT', `/api/v1/players/${LIC_OFF}/watch`, { reason: '  ' }, kickOnlyToken)).status).toBe(400);

        const tagged = await call('PUT', `/api/v1/players/${LIC_OFF}/tags`, { tags: [' VIP ', 'vip', 'Donor'] }, kickOnlyToken);
        expect(tagged.status).toBe(200);
        expect(tagged.json.data.tags).toEqual(['VIP', 'Donor']);
        expect(players[1].tags).toEqual(['VIP', 'Donor']);
        expect((await call('PUT', `/api/v1/players/${LIC_OFF}/tags`, { tags: ['x'.repeat(33)] }, kickOnlyToken)).status).toBe(400);

        const found = await call('GET', `/api/v1/players?type=tag&q=vip&filter=isWatched`);
        expect(found.json.data.players.map((p: any) => p.license)).toEqual([LIC_OFF]);
        expect(found.json.data.players[0]).toMatchObject({ tags: ['VIP', 'Donor'], watch: { reason: 'possible alt' } });

        expect((await call('DELETE', `/api/v1/players/${LIC_OFF}/watch`, undefined, kickOnlyToken)).status).toBe(200);
        expect(players[1].watch).toBeUndefined();
        expect((await call('DELETE', `/api/v1/players/${LIC_OFF}/watch`, undefined, kickOnlyToken)).status).toBe(404);
        expect((await call('PUT', `/api/v1/players/${LIC_OFF}/tags`, { tags: [] }, kickOnlyToken)).json.data.tags).toEqual([]);
        expect(players[1].tags).toBeUndefined();
    });
});


describe('actions', () => {
    it('bans raw identifiers and revokes with the per-type permission', async () => {
        const r = await call('POST', '/api/v1/actions/ban-identifiers', {
            identifiers: ['discord:12345678901234567', 'FIVEM:42'], reason: 'ban evasion', duration: '1 week',
        });
        expect(r.status).toBe(201);
        expect(r.json.data.action.ids).toEqual(['discord:12345678901234567', 'fivem:42']);
        expect(r.json.data.action.playerName).toBeNull();
        expect(lastEvent('playerBanned')).toMatchObject({ targetName: 'identifiers', targetIds: ['discord:12345678901234567', 'fivem:42'] });

        const bad = await call('POST', '/api/v1/actions/ban-identifiers', { identifiers: ['nope:1'], reason: 'xxx', duration: '1 day' });
        expect(bad.status).toBe(400);
        expect(bad.json.error.details.invalids).toEqual(['nope:1']);

        const banId = r.json.data.action.id;
        const denied = await call('POST', `/api/v1/actions/${banId}/revoke`, undefined, kickOnlyToken);
        expect(denied.status).toBe(403);
        expect(denied.json.error.details.permission).toBe('players.ban');

        const ok = await call('POST', `/api/v1/actions/${banId.toLowerCase()}/revoke`);
        expect(ok.status).toBe(200);
        expect(ok.json.data.action.revokedBy).toBe('Owner');
        expect(lastEvent('actionRevoked')).toMatchObject({ actionId: banId, actionType: 'ban' });

        expect((await call('POST', `/api/v1/actions/${banId}/revoke`)).status).toBe(409);
        expect((await call('POST', '/api/v1/actions/NOPE/revoke')).status).toBe(404);

        //warns can be revoked by a players.warn key
        const warn = await call('POST', `/api/v1/players/${LIC_OFF}/warn`, { reason: 'x' });
        const revokeWarn = await call('POST', `/api/v1/actions/${warn.json.data.action.id}/revoke`, undefined, kickOnlyToken);
        expect(revokeWarn.status).toBe(200);
    });
});


describe('ban length', () => {
    it('counts the new length from when the ban was issued and keeps each change', async () => {
        const ban = await call('POST', `/api/v1/players/${LIC_OFF}/ban`, { reason: 'rdm', duration: '1 week' });
        const { id, createdAt } = ban.json.data.action;

        const shorter = await call('POST', `/api/v1/actions/${id}/length`, { duration: '3 days', reason: 'appeal accepted' });
        expect(shorter.status).toBe(200);
        expect(shorter.json.data.action.expiresAt).toBe(createdAt + 3 * 86400_000);
        expect(shorter.json.data.action.lengthChanges).toMatchObject([
            { reason: 'appeal accepted', previousExpiresAt: createdAt + 7 * 86400_000, expiresAt: createdAt + 3 * 86400_000 },
        ]);
        const page = apiServer.events.list({ limit: 50, types: ['action.lengthChanged'] });
        expect(page.events.at(-1)?.data).toMatchObject({ actionId: id, reason: 'appeal accepted' });

        const perm = await call('POST', `/api/v1/actions/${id}/length`, { duration: 'permanent', reason: 'ban evasion found' });
        expect(perm.json.data.action.banStatus).toBe('permanent');
        expect(perm.json.data.action.lengthChanges).toHaveLength(2);
    });

    it('needs a reason, and refuses revoked bans and warns', async () => {
        const ban = await call('POST', `/api/v1/players/${LIC_OFF}/ban`, { reason: 'rdm', duration: '1 day' });
        const id = ban.json.data.action.id;
        expect((await call('POST', `/api/v1/actions/${id}/length`, { duration: '2 days', reason: 'x' })).status).toBe(400);
        await call('POST', `/api/v1/actions/${id}/revoke`);
        expect((await call('POST', `/api/v1/actions/${id}/length`, { duration: '2 days', reason: 'appeal' })).status).toBe(409);

        const warn = await call('POST', `/api/v1/players/${LIC_OFF}/warn`, { reason: 'rdm' });
        expect((await call('POST', `/api/v1/actions/${warn.json.data.action.id}/length`, { duration: '2 days', reason: 'appeal' })).status).toBe(409);
    });
});


describe('ban appeal', () => {
    it('records the status with who set it, and clears it', async () => {
        const ban = await call('POST', `/api/v1/players/${LIC_OFF}/ban`, { reason: 'rdm', duration: '1 week' });
        const id = ban.json.data.action.id;
        expect(ban.json.data.action.appeal).toBeNull();

        const open = await call('PUT', `/api/v1/actions/${id}/appeal`, { status: 'open', ticket: 'https://everfallcommunity.com/tickets/812' });
        expect(open.status).toBe(200);
        expect(open.json.data.action.appeal).toMatchObject({ status: 'open', ticket: 'https://everfallcommunity.com/tickets/812' });
        const page = apiServer.events.list({ limit: 50, types: ['action.appealChanged'] });
        expect(page.events.at(-1)?.data).toMatchObject({ actionId: id, status: 'open' });

        const denied = await call('PUT', `/api/v1/actions/${id}/appeal`, { status: 'denied' });
        expect(denied.json.data.action.appeal).toMatchObject({ status: 'denied', ticket: null });
        expect(denied.json.data.action.banStatus).toBe('active');

        const cleared = await call('PUT', `/api/v1/actions/${id}/appeal`, { status: null });
        expect(cleared.json.data.action.appeal).toBeNull();

        const warn = await call('POST', `/api/v1/players/${LIC_OFF}/warn`, { reason: 'rdm' });
        expect((await call('PUT', `/api/v1/actions/${warn.json.data.action.id}/appeal`, { status: 'open' })).status).toBe(409);
        expect((await call('PUT', `/api/v1/actions/${id}/appeal`, { status: 'maybe' })).status).toBe(400);
    });
});


describe('action notes', () => {
    const JULIAN = { 'X-TxAdmin-Actor-Id': 'discord:111111111111111111' };

    it('adds notes with a sanction or later, and publishes action.noteAdded', async () => {
        const ban = await call('POST', `/api/v1/players/${LIC_ON}/ban`, { reason: 'cheating', duration: '1 day', note: 'clip: https://x.test/1' });
        const banId = ban.json.data.action.id;
        expect(ban.json.data.action.notes).toMatchObject([{ text: 'clip: https://x.test/1', editedAt: null }]);
        expect(JSON.stringify(lastEvent('playerBanned'))).not.toContain('x.test');

        const added = await call('POST', `/api/v1/actions/${banId}/notes`, { text: 'appeal denied' });
        expect(added.status).toBe(201);
        const page = apiServer.events.list({ limit: 50, types: ['action.noteAdded'] });
        expect(page.events.at(-1)?.data).toMatchObject({ actionId: banId, note: { text: 'appeal denied' } });

    });

    it('needs players.note or the type scope, and lets only the author edit', async () => {
        const warn = await call('POST', `/api/v1/players/${LIC_OFF}/warn`, { reason: 'rdm' });
        const warnId = warn.json.data.action.id;
        const banOnly = (await apiServer.keyStore.create({ name: `banner${++keySeq}`, permissions: ['players.ban'] }, 'test')).token;
        const denied = await call('POST', `/api/v1/actions/${warnId}/notes`, { text: 'x' }, banOnly);
        expect(denied.status).toBe(403);

        const actorToken = (await apiServer.keyStore.create({ name: `Tickets${++keySeq}`, permissions: ['players.warn'] }, 'test')).token;
        const mine = await call('POST', `/api/v1/actions/${warnId}/notes`, { text: 'mine' }, actorToken, JULIAN);
        expect(mine.json.data.note.author).toBe('JulianTx');
        const noteId = mine.json.data.note.id;

        //another key acting for the same admin owns it too; a different principal does not
        expect((await call('PATCH', `/api/v1/actions/${warnId}/notes/${noteId}`, { text: 'not yours' }, kickOnlyToken)).status).toBe(403);
        const edited = await call('PATCH', `/api/v1/actions/${warnId}/notes/${noteId}`, { text: 'mine, fixed' }, actorToken, JULIAN);
        expect(edited.json.data.note).toMatchObject({ text: 'mine, fixed', editedAt: expect.any(Number) });

        //deleting someone else's note needs manage.admins (the root key has all permissions)
        expect((await call('DELETE', `/api/v1/actions/${warnId}/notes/${noteId}`, undefined, kickOnlyToken)).status).toBe(403);
        expect((await call('DELETE', `/api/v1/actions/${warnId}/notes/${noteId}`)).status).toBe(200);
        const after = await call('GET', `/api/v1/actions/${warnId}`);
        expect(after.json.data.action.notes).toEqual([]);
        expect(actions.find((a) => a.id === warnId)!.notes![0].deleted).toMatchObject({ author: 'Owner' });
        expect((await call('DELETE', `/api/v1/actions/${warnId}/notes/${noteId}`)).status).toBe(404);
    });

    it('stores the revoke reason', async () => {
        const warn = await call('POST', `/api/v1/players/${LIC_OFF}/warn`, { reason: 'x' });
        const r = await call('POST', `/api/v1/actions/${warn.json.data.action.id}/revoke`, { reason: 'appeal accepted' });
        expect(r.json.data.action.revokeReason).toBe('appeal accepted');
    });
});


describe('import-ban', () => {
    const HWID = `2:${'ab'.repeat(32)}`;
    const body = (extra: object = {}) => ({
        externalRef: 'qbx-bans:1167',
        identifiers: ['License:' + 'c'.repeat(40), 'discord:12345678901234567'],
        reason: 'exploit: money spawn',
        author: 'Anticheat',
        ...extra,
    });
    const importMock = () => (globalThis as any).txCore.database.actions.importBan as ReturnType<typeof vi.fn>;
    beforeEach(() => importMock().mockClear());

    it('needs players.ban_import, players.ban alone is not enough', async () => {
        const banOnly = (await apiServer.keyStore.create({ name: `banner${++keySeq}`, permissions: ['players.ban'] }, 'test')).token;
        const r = await call('POST', '/api/v1/actions/import-ban', body(), banOnly);
        expect(r.status).toBe(403);
        expect(r.json.error.details.permission).toBe('players.ban_import');
        expect((await call('POST', '/api/v1/actions/import-ban', body(), kickOnlyToken)).status).toBe(403);
        expect(actions).toHaveLength(0);

        const importer = (await apiServer.keyStore.create({ name: `importer${++keySeq}`, permissions: ['players.ban_import'] }, 'test')).token;
        expect((await call('POST', '/api/v1/actions/import-ban', body(), importer)).status).toBe(201);
    });

    it('creates once, then replays the same action with no second write', async () => {
        const r = await call('POST', '/api/v1/actions/import-ban', body({ hwids: [HWID], playerName: 'Dave' }), rootToken, NO_ACTOR);
        expect(r.status).toBe(201);
        expect(r.json.data).toMatchObject({ created: true, dropped: [], eventSent: false });
        expect(r.json.data.action).toMatchObject({
            type: 'ban', author: 'Anticheat', playerName: 'Dave', externalRef: 'qbx-bans:1167',
            ids: ['license:' + 'c'.repeat(40), 'discord:12345678901234567'], hwids: [HWID],
            banStatus: 'permanent', expiresAt: null,
        });
        expect(adminLog.at(-1)).toMatch(/^api:root\d+: Imported ban qbx-bans:1167 as BAN\d+ \(author Anticheat\): exploit: money spawn$/);

        const logCount = adminLog.length;
        const replay = await call('POST', '/api/v1/actions/import-ban', body({ reason: 'something else' }));
        expect(replay.status).toBe(200);
        expect(replay.json.data).toMatchObject({ created: false, eventSent: false });
        expect(replay.json.data.action.id).toBe(r.json.data.action.id);
        expect(importMock()).toHaveBeenCalledTimes(1);
        expect(actions).toHaveLength(1);
        expect(adminLog).toHaveLength(logCount);
        expect(events).toHaveLength(0);
    });

    it('drops invalid identifiers and hwids, 400 when none is valid', async () => {
        const r = await call('POST', '/api/v1/actions/import-ban', body({
            identifiers: ['nope:1', 'fivem:42', 'FIVEM:42'], hwids: ['bad', HWID],
        }));
        expect(r.status).toBe(201);
        expect(r.json.data.action.ids).toEqual(['fivem:42']);
        expect(r.json.data.action.hwids).toEqual([HWID]);
        expect(r.json.data.dropped).toEqual(['nope:1', 'bad']);

        const bad = await call('POST', '/api/v1/actions/import-ban', body({ externalRef: 'qbx-bans:2', identifiers: ['nope:1'] }));
        expect(bad.status).toBe(400);
        expect(bad.json.error.details.invalids).toEqual(['nope:1']);

        const badRef = await call('POST', '/api/v1/actions/import-ban', body({ externalRef: 'has space' }));
        expect(badRef.status).toBe(400);
        const extraKey = await call('POST', '/api/v1/actions/import-ban', body({ externalRef: 'qbx-bans:3', duration: '1 day' }));
        expect(extraKey.status).toBe(400);
    });

    it('rejects an author that matches a txAdmin admin name', async () => {
        const r = await call('POST', '/api/v1/actions/import-ban', body({ author: ' juliantx ' }));
        expect(r.status).toBe(400);
        expect(r.json.error.code).toBe('VALIDATION_ERROR');
        expect(r.json.error.details.field).toBe('author');
        expect(actions).toHaveLength(0);
    });

    it('stays silent unless notify is true', async () => {
        const quiet = await call('POST', '/api/v1/actions/import-ban', body({ notify: false }));
        expect(quiet.json.data.eventSent).toBe(false);
        expect(events).toHaveLength(0);

        const expiresAt = Date.now() + 72 * 3600 * 1000 - 30_000; //rounded up to whole hours
        const loud = await call('POST', '/api/v1/actions/import-ban', body({ externalRef: 'ac:9', notify: true, expiresAt, playerName: 'Eve' }));
        expect(loud.status).toBe(201);
        expect(loud.json.data.eventSent).toBe(true);
        expect(lastEvent('playerBanned')).toMatchObject({
            author: 'Anticheat', actionId: loud.json.data.action.id, targetName: 'Eve', targetNetId: null,
            expiration: Math.floor(expiresAt / 1000), durationInput: '72 hours',
        });
    });

    it('stores expiresAt in seconds, null or omitted = permanent', async () => {
        const expiresAt = Date.now() + 3600 * 1000 + 999;
        const timed = await call('POST', '/api/v1/actions/import-ban', body({ externalRef: 'x:1', expiresAt }));
        expect(timed.json.data.action).toMatchObject({ banStatus: 'active', expiresAt: Math.floor(expiresAt / 1000) * 1000 });
        expect(actions.at(-1)!.expiration).toBe(Math.floor(expiresAt / 1000));

        const nullExp = await call('POST', '/api/v1/actions/import-ban', body({ externalRef: 'x:2', expiresAt: null, playerName: null }));
        expect(nullExp.json.data.action).toMatchObject({ banStatus: 'permanent', expiresAt: null, playerName: null });
        expect(actions.at(-1)!.expiration).toBe(false);

        expect((await call('POST', '/api/v1/actions/import-ban', body({ externalRef: 'x:3', expiresAt: 0 }))).status).toBe(400);
    });
});


describe('acting for a staff member', () => {
    const JULIAN = { 'X-TxAdmin-Actor-Id': 'DISCORD:111111111111111111' };
    const HELPER = { 'X-TxAdmin-Actor-Id': 'discord:333333333333333333' };

    it('records the linked txAdmin admin on bans, warns and revokes', async () => {
        const actorToken = (await apiServer.keyStore.create({ name: 'Tickets', permissions: ['players.ban', 'players.warn'] }, 'test')).token;

        //a display-name header is ignored; the txAdmin admin name is recorded
        const ban = await call('POST', `/api/v1/players/${LIC_ON}/ban`, { reason: 'cheating', duration: '1 day' }, actorToken, { ...JULIAN, 'X-TxAdmin-Actor': 'Jules' });
        expect(ban.status).toBe(201);
        expect(ban.json.data.action.author).toBe('JulianTx');
        expect(adminLog.at(-1)).toMatch(/^JulianTx: Banned player "Alice": cheating$/);
        expect(lastEvent('playerBanned')).toMatchObject({ author: 'JulianTx' });

        const warn = await call('POST', `/api/v1/players/${LIC_OFF}/warn`, { reason: 'rdm' }, actorToken, HELPER);
        expect(warn.json.data.action.author).toBe('Helper');

        const revoke = await call('POST', `/api/v1/actions/${ban.json.data.action.id}/revoke`, undefined, actorToken, JULIAN);
        expect(revoke.json.data.action.revokedBy).toBe('JulianTx');
    });

    it('limits the request to what both the key and the admin hold', async () => {
        const actorToken = (await apiServer.keyStore.create({ name: 'Panel', permissions: ['all_permissions'] }, 'test')).token;

        const ban = await call('POST', `/api/v1/players/${LIC_ON}/ban`, { reason: 'x', duration: '1 day' }, actorToken, HELPER);
        expect(ban.status).toBe(403);
        expect(ban.json.error.details).toMatchObject({ reason: 'actor_lacks_permission', permission: 'players.ban', actor: 'Helper' });

        //per-route checks (revoke by type) are narrowed too
        const julianBan = await call('POST', `/api/v1/players/${LIC_ON}/ban`, { reason: 'x', duration: '1 day' }, actorToken, JULIAN);
        expect(julianBan.status).toBe(201);
        expect((await call('POST', `/api/v1/actions/${julianBan.json.data.action.id}/revoke`, undefined, actorToken, HELPER)).status).toBe(403);

        expect((await call('POST', `/api/v1/players/${LIC_OFF}/warn`, { reason: 'x' }, actorToken, HELPER)).status).toBe(201);
        //scopes without a backing admin permission are not narrowed
        expect((await call('PUT', `/api/v1/players/${LIC_OFF}/note`, { note: 'hi' }, actorToken, HELPER)).status).toBe(200);
        //master admins keep the key's full scopes
        expect((await call('POST', '/api/v1/server/announce', { message: 'hi' }, actorToken, { 'X-TxAdmin-Actor-Id': 'fivem:7' })).status).toBe(200);
    });

    it('rejects staff actions without an actor, unlinked staff and bad ids', async () => {
        const actorToken = (await apiServer.keyStore.create({ name: 'Bot', permissions: ['players.warn', 'players.note'] }, 'test')).token;
        const warn = (headers: Record<string, string>) => call('POST', `/api/v1/players/${LIC_OFF}/warn`, { reason: 'x' }, actorToken, headers);

        const anonymous = await warn(NO_ACTOR);
        expect(anonymous.status).toBe(403);
        expect(anonymous.json.error.details).toMatchObject({ reason: 'actor_required' });
        expect((await call('POST', `/api/v1/players/${LIC_OFF}/notes`, { text: 'x' }, actorToken, NO_ACTOR)).status).toBe(403);

        const unlinked = await warn({ 'X-TxAdmin-Actor-Id': 'discord:222222222222222222' });
        expect(unlinked.status).toBe(403);
        expect(unlinked.json.error.details).toMatchObject({ reason: 'actor_not_admin', actorId: 'discord:222222222222222222' });

        for (const bad of ['', 'discord:123', 'license:abc', 'discord:1;x', 'Julian']) {
            expect((await warn({ 'X-TxAdmin-Actor-Id': bad })).status, bad).toBe(400);
        }
        expect(actions).toHaveLength(0);
    });
});


describe('everfall actions', () => {
    const JULIAN = { 'X-TxAdmin-Actor-Id': 'discord:111111111111111111' };
    let game: http.Server;
    let gameRequests: any[];
    let gameReply: object;

    beforeAll(async () => {
        game = http.createServer((req, res) => {
            let raw = '';
            req.on('data', (chunk) => { raw += chunk; });
            req.on('end', () => {
                gameRequests.push({ url: req.url, body: JSON.parse(raw) });
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(gameReply));
            });
        });
        game.listen(0, '127.0.0.1');
        await new Promise<void>((resolve) => game.once('listening', resolve));
    });
    afterAll(() => { game.close(); });
    beforeEach(() => {
        gameRequests = [];
        runnerState.netEndpoint = `127.0.0.1:${(game.address() as AddressInfo).port}`;
    });

    it('runs the operation as the staff member and logs its audit line', async () => {
        const token = (await apiServer.keyStore.create({ name: 'Everfall Tickets', permissions: ['everfall'] }, 'test')).token;
        gameReply = { ok: true, data: { done: true, audit: 'Teleported player 4' } };

        const r = await call('POST', '/api/v1/everfall/player.teleport', { target: 4, x: 1, y: 2, z: 3 }, token, JULIAN);
        expect(r.status).toBe(200);
        expect(r.json.data).toMatchObject({ done: true });
        expect(gameRequests[0]).toMatchObject({
            url: '/monitor/everfall',
            body: { txAdminToken: 'lua-token', actor: { discordId: '111111111111111111', name: 'JulianTx' }, operation: 'player.teleport', payload: { target: 4, x: 1, y: 2, z: 3 } },
        });
        expect(adminLog.at(-1)).toBe('JulianTx: Teleported player 4');

        gameReply = { ok: false, error: 'You need the Teleport permission.' };
        const refused = await call('POST', '/api/v1/everfall/player.teleport', {}, token, JULIAN);
        expect(refused.status).toBe(422);
        expect(refused.json.error).toMatchObject({ code: 'GAME_REFUSED', message: 'You need the Teleport permission.' });
    });

    it('sends a direct message as a staff contact ticket, even to an offline player', async () => {
        gameReply = { ok: true, data: { ticketId: 't1', number: 42, url: 'https://everfallcommunity.com/tickets/network/staff?ticket=t1', audit: 'Messaged Bob on ticket #42: hello there' } };

        const dm = await call('POST', `/api/v1/players/${LIC_OFF}/message`, { message: 'hello there' }, undefined, JULIAN);
        expect(dm.status).toBe(200);
        expect(dm.json.data).toEqual({ ok: true, ticket: { number: 42, url: 'https://everfallcommunity.com/tickets/network/staff?ticket=t1' } });
        expect(gameRequests[0].body).toMatchObject({ operation: 'player.message', payload: { discordId: '222222222222222222', playerName: 'Bob', message: 'hello there' } });
        expect(adminLog.at(-1)).toBe('JulianTx: Messaged Bob on ticket #42: hello there');

        //The online fixture player has no Discord identifier
        const noDiscord = await call('POST', `/api/v1/players/${LIC_ON}/message`, { message: 'hello there' }, undefined, JULIAN);
        expect(noDiscord.json.error).toMatchObject({ code: 'GAME_REFUSED', message: 'This player has no linked Discord account.' });
        expect(gameRequests).toHaveLength(1);
    });

    it('needs the scope, a staff actor with Discord, a running server and a valid operation', async () => {
        const token = (await apiServer.keyStore.create({ name: 'Everfall Bot', permissions: ['everfall'] }, 'test')).token;
        const plain = (await apiServer.keyStore.create({ name: 'Everfall Reader', permissions: ['players.warn'] }, 'test')).token;

        expect((await call('POST', '/api/v1/everfall/staff.permissions', {}, token, NO_ACTOR)).json.error.details).toMatchObject({ reason: 'actor_required' });
        expect((await call('POST', '/api/v1/everfall/staff.permissions', {}, plain, JULIAN)).status).toBe(403);
        //Owner has no linked Discord account
        expect((await call('POST', '/api/v1/everfall/staff.permissions', {}, token)).status).toBe(422);
        expect((await call('POST', '/api/v1/everfall/staffLog.record', {}, token, JULIAN)).status).toBe(422);
        expect((await call('POST', '/api/v1/everfall/Bad-Op', {}, token, JULIAN)).status).toBe(400);

        runnerState.alive = false;
        expect((await call('POST', '/api/v1/everfall/staff.permissions', {}, token, JULIAN)).status).toBe(503);
        expect((await call('POST', `/api/v1/players/${LIC_OFF}/message`, { message: 'hello there' }, undefined, JULIAN)).status).toBe(503);
        expect(gameRequests).toHaveLength(0);
    });
});

describe('whitelist', () => {
    it('adds and removes approvals', async () => {
        const add = await call('POST', '/api/v1/whitelist/approvals', { identifier: 'discord:12345678901234567' });
        expect(add.status).toBe(201);
        expect(add.json.data.approval).toMatchObject({ identifier: 'discord:12345678901234567', playerName: 'user12345678901234567' });
        expect(lastEvent('whitelistPreApproval')).toMatchObject({ action: 'added' });

        expect((await call('POST', '/api/v1/whitelist/approvals', { identifier: 'discord:12345678901234567' })).status).toBe(409);
        expect((await call('POST', '/api/v1/whitelist/approvals', { identifier: 'garbage' })).status).toBe(400);
        expect((await call('POST', '/api/v1/whitelist/approvals', { identifier: 'fivem:1' }, kickOnlyToken)).status).toBe(403);

        const del = await call('DELETE', '/api/v1/whitelist/approvals/discord:12345678901234567');
        expect(del.status).toBe(200);
        expect(approvals).toHaveLength(0);
        expect((await call('DELETE', '/api/v1/whitelist/approvals/discord:12345678901234567')).status).toBe(404);
    });

    it('approves, denies and denies all requests', async () => {
        const approve = await call('POST', '/api/v1/whitelist/requests/r0001/approve');
        expect(approve.status).toBe(201);
        expect(approve.json.data.approval).toMatchObject({ identifier: `license:${LIC_OFF}`, playerName: 'bob#1' });
        expect(requests).toHaveLength(0);
        expect(lastEvent('whitelistRequest')).toMatchObject({ action: 'approved', requestId: 'R0001' });
        expect((await call('POST', '/api/v1/whitelist/requests/R0001/approve')).status).toBe(404);

        requests.push({ id: 'R0002', license: LIC_NEW, playerDisplayName: 'Zed', playerPureName: 'zed', tsLastAttempt: nowSec() });
        const deny = await call('POST', '/api/v1/whitelist/requests/R0002/deny');
        expect(deny.status).toBe(200);
        expect(lastEvent('whitelistRequest')).toMatchObject({ action: 'denied', requestId: 'R0002' });

        requests.push(
            { id: 'R0003', license: LIC_NEW, playerDisplayName: 'Old', playerPureName: 'old', tsLastAttempt: nowSec() - 100 },
            { id: 'R0004', license: LIC_NEW, playerDisplayName: 'New', playerPureName: 'new', tsLastAttempt: nowSec() + 100 },
        );
        const all = await call('POST', '/api/v1/whitelist/requests/deny-all', {});
        expect(all.status).toBe(200);
        expect(all.json.data.removed).toBe(1);
        expect(requests.map((r) => r.id)).toEqual(['R0004']);
    });
});


describe('server control and commands', () => {
    it('restarts, stops and starts', async () => {
        const restart = await call('POST', '/api/v1/server/restart', undefined, rootToken, NO_ACTOR);
        expect(restart.status).toBe(200);
        expect(restart.json.data).toMatchObject({ action: 'restart', result: 'restarting' });
        expect(txCore.fxRunner.restartServer).toHaveBeenCalledWith('admin request', expect.stringMatching(/^api:root\d+$/));
        expect(adminLog.some((l) => l.endsWith(': RESTART SERVER'))).toBe(true);

        runnerState.restartDelayMs = 30_000;
        const delayed = await call('POST', '/api/v1/server/restart');
        expect(delayed.json.data.result).toBe('scheduled');

        const stop = await call('POST', '/api/v1/server/stop');
        expect(stop.json.data.result).toBe('stopped');
        expect((await call('POST', '/api/v1/server/stop')).json.data.result).toBe('noop');

        const start = await call('POST', '/api/v1/server/start');
        expect(start.json.data.result).toBe('started');
        expect((await call('POST', '/api/v1/server/start')).json.data.result).toBe('noop');

        expect((await call('POST', '/api/v1/server/reboot')).status).toBe(400);
        expect((await call('POST', '/api/v1/server/restart', undefined, kickOnlyToken)).status).toBe(403);
    });

    it('announces, kicks everyone and runs console commands', async () => {
        const ann = await call('POST', '/api/v1/server/announce', { message: 'restart in 5' });
        expect(ann.status).toBe(200);
        expect(lastEvent('announcement')).toMatchObject({ message: 'restart in 5' });
        expect(txCore.discordBot.sendAnnouncement).toHaveBeenCalled();

        const kick = await call('POST', '/api/v1/server/kick-all', { reason: 'maintenance' });
        expect(kick.status).toBe(200);
        expect(lastEvent('playerKicked')).toMatchObject({ target: -1, reason: 'maintenance' });

        const cmd = await call('POST', '/api/v1/server/command', { command: 'say hello' });
        expect(cmd.status).toBe(200);
        expect(rawCommands).toEqual(['say hello']);
        expect(adminLog.some((l) => l.endsWith(': say hello'))).toBe(true);
        expect((await call('POST', '/api/v1/server/command', { command: 'x' }, kickOnlyToken)).status).toBe(403);

        runnerState.alive = false;
        expect((await call('POST', '/api/v1/server/command', { command: 'x' })).status).toBe(503);
        expect((await call('POST', '/api/v1/server/announce', { message: 'x' })).status).toBe(503);
    });

    it('controls resources and blocks runcode', async () => {
        const r = await call('POST', '/api/v1/resources/ef-core/restart');
        expect(r.status).toBe(200);
        expect(commands.at(-1)).toMatchObject({ cmd: 'restart', args: ['ef-core'] });
        expect(adminLog.some((l) => l.endsWith(': Restarted resource "ef-core"'))).toBe(true);

        expect((await call('POST', '/api/v1/resources/runcode/start')).status).toBe(403);
        expect((await call('POST', '/api/v1/resources/runcode/stop')).status).toBe(200);
        expect((await call('POST', '/api/v1/resources/ef-core/reload')).status).toBe(400);
        expect((await call('POST', '/api/v1/resources/bad%20name/start')).status).toBe(400);

        const refresh = await call('POST', '/api/v1/resources/refresh');
        expect(refresh.status).toBe(200);
        expect(commands.at(-1)).toMatchObject({ cmd: 'refresh', args: [] });
        expect((await call('POST', '/api/v1/resources/refresh', undefined, kickOnlyToken)).status).toBe(403);
    });

    it('applies the heavy rate limit bucket to server control', async () => {
        const { token } = await apiServer.keyStore.create({ name: 'spam', permissions: ['control.server'] }, 'test');
        let limited = null;
        for (let i = 0; i < 15; i++) {
            const r = await call('POST', '/api/v1/server/stop', undefined, token);
            if (r.status === 429) { limited = r; break; }
        }
        expect(limited).not.toBeNull();
    });
});
