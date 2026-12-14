import crypto from 'node:crypto';
import { suite, it, expect, vi, afterEach } from 'vitest';
import CfxProvider from './CitizenFX';

const SESSION_CALLBACK = 'https://panel.example/login/callback';
const STATE_KERN = 'kern-1';
const expectedState = crypto.createHash('SHA1').update(`tx:cfxre:${STATE_KERN}`).digest('hex');
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });

const b64url = (data: string | Buffer) => Buffer.from(data).toString('base64url');
const signIdToken = (claims: Record<string, unknown>) => {
    const head = `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(JSON.stringify(claims))}`;
    return `${head}.${b64url(crypto.sign('sha256', Buffer.from(head), privateKey))}`;
};

const idmsFetch = (idTokenClaims: Record<string, unknown>) => {
    const requests: { url: string; headers: Headers; body: string }[] = [];
    vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input instanceof Request ? input.url : input);
        requests.push({ url, headers: new Headers(init?.headers), body: String(init?.body ?? '') });
        const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
        if (url === 'https://idms.fivem.net/connect/token') {
            return json({ access_token: 'at-1', token_type: 'Bearer', expires_in: 3600, id_token: signIdToken(idTokenClaims) });
        }
        if (url === 'https://idms.fivem.net/connect/userinfo') {
            return json({ sub: 'u1', name: 'Tester', profile: 'https://forum.cfx.re/u/tester', nameid: 'fivem:123', picture: 'https://img.example/a.png' });
        }
        return new Response('not found', { status: 404 });
    });
    return requests;
};

const now = () => Math.floor(Date.now() / 1000);
const goodClaims = () => ({ iss: 'https://idms.fivem.net', aud: 'txadmin_test', sub: 'u1', iat: now(), exp: now() + 3600 });

afterEach(() => {
    vi.unstubAllGlobals();
});

suite('CfxProvider', () => {
    it('builds the IdMS authorization URL', () => {
        const url = new URL(new CfxProvider().getAuthURL(SESSION_CALLBACK, STATE_KERN));
        expect(url.origin + url.pathname).toBe('https://idms.fivem.net/connect/authorize');
        expect(Object.fromEntries(url.searchParams)).toEqual({
            client_id: 'txadmin_test',
            redirect_uri: SESSION_CALLBACK,
            state: expectedState,
            response_type: 'code',
            scope: 'openid identify',
        });
    });

    it('exchanges the code with client_secret_basic and the session redirect URI, then reads the user info', async () => {
        const requests = idmsFetch(goodClaims());
        const provider = new CfxProvider();
        const tokenSet = await provider.processCallback(
            SESSION_CALLBACK,
            STATE_KERN,
            `http://other.origin/login/callback?code=code-1&state=${expectedState}`,
        );
        expect(tokenSet.access_token).toBe('at-1');

        const tokenReq = requests[0];
        expect(tokenReq.headers.get('authorization')).toBe(`Basic ${Buffer.from('txadmin_test:txadmin_test').toString('base64')}`);
        const body = new URLSearchParams(tokenReq.body);
        expect(body.get('grant_type')).toBe('authorization_code');
        expect(body.get('code')).toBe('code-1');
        expect(body.get('redirect_uri')).toBe(SESSION_CALLBACK);

        const userInfo = await provider.getUserInfo(tokenSet.access_token);
        expect(userInfo).toEqual({ name: 'Tester', profile: 'https://forum.cfx.re/u/tester', nameid: 'fivem:123', picture: 'https://img.example/a.png' });
        expect(requests[1].headers.get('authorization')).toBe('Bearer at-1');
    });

    it('rejects a state mismatch with the code the callback route maps to invalid_state', async () => {
        idmsFetch(goodClaims());
        const error = await new CfxProvider()
            .processCallback(SESSION_CALLBACK, STATE_KERN, `${SESSION_CALLBACK}?code=code-1&state=wrong`)
            .catch((e) => e);
        expect(error.code).toBe('OAUTH_INVALID_RESPONSE');
        expect(error.cause.message).toContain('"state"');
    });

    it('accepts clock drift inside two hours and reports larger drift as a timestamp failure', async () => {
        idmsFetch({ ...goodClaims(), iat: now() - 3 * 3600, exp: now() - 3600 });
        await expect(new CfxProvider().processCallback(SESSION_CALLBACK, STATE_KERN, `${SESSION_CALLBACK}?code=c&state=${expectedState}`))
            .resolves.toMatchObject({ access_token: 'at-1' });

        idmsFetch({ ...goodClaims(), iat: now() - 5 * 3600, exp: now() - 3 * 3600 });
        const error = await new CfxProvider()
            .processCallback(SESSION_CALLBACK, STATE_KERN, `${SESSION_CALLBACK}?code=c&state=${expectedState}`)
            .catch((e) => e);
        expect(error.code).toBe('OAUTH_JWT_TIMESTAMP_CHECK_FAILED');
    });
});
