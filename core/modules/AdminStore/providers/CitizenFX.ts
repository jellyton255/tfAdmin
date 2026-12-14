const modulename = 'AdminStore:CfxProvider';
import crypto from 'node:crypto';
import {
    type ClientAuth,
    Configuration,
    authorizationCodeGrant,
    buildAuthorizationUrl,
    clockTolerance,
    fetchUserInfo,
    skipSubjectCheck,
} from 'openid-client';
import consoleFactory from '@lib/console';
import { z } from 'zod';
const console = consoleFactory(modulename);

const userInfoSchema = z.object({
    name: z.string().min(1),
    profile: z.string().min(1),
    nameid: z.string().min(1),
});
export type UserInfoType = z.infer<typeof userInfoSchema> & { picture: string | undefined };

const getOauthState = (stateKern: string) => {
    const stateSeed = `tx:cfxre:${stateKern}`;
    return crypto.createHash('SHA1').update(stateSeed).digest('hex');
};


export default class CfxProvider {
    private client?: Configuration;

    constructor() {
        //NOTE: using static config due to performance concerns
        // const fivemIssuer = await discovery(new URL('https://idms.fivem.net'), 'txadmin_test');
        const fivemIssuer = { 'issuer': 'https://idms.fivem.net', 'jwks_uri': 'https://idms.fivem.net/.well-known/openid-configuration/jwks', 'authorization_endpoint': 'https://idms.fivem.net/connect/authorize', 'token_endpoint': 'https://idms.fivem.net/connect/token', 'userinfo_endpoint': 'https://idms.fivem.net/connect/userinfo', 'end_session_endpoint': 'https://idms.fivem.net/connect/endsession', 'check_session_iframe': 'https://idms.fivem.net/connect/checksession', 'revocation_endpoint': 'https://idms.fivem.net/connect/revocation', 'introspection_endpoint': 'https://idms.fivem.net/connect/introspect', 'device_authorization_endpoint': 'https://idms.fivem.net/connect/deviceauthorization', 'frontchannel_logout_supported': true, 'frontchannel_logout_session_supported': true, 'backchannel_logout_supported': true, 'backchannel_logout_session_supported': true, 'scopes_supported': ['openid', 'email', 'identify', 'offline_access'], 'claims_supported': ['sub', 'email', 'email_verified', 'nameid', 'name', 'picture', 'profile'], 'grant_types_supported': ['authorization_code', 'client_credentials', 'refresh_token', 'implicit', 'urn:ietf:params:oauth:grant-type:device_code'], 'response_types_supported': ['code', 'token', 'id_token', 'id_token token', 'code id_token', 'code token', 'code id_token token'], 'response_modes_supported': ['form_post', 'query', 'fragment'], 'token_endpoint_auth_methods_supported': ['client_secret_basic', 'client_secret_post'], 'subject_types_supported': ['public'], 'id_token_signing_alg_values_supported': ['RS256'], 'code_challenge_methods_supported': ['plain', 'S256'], 'request_parameter_supported': true };

        //openid-client 5 sent client_secret_basic without escaping the '_'; 6's ClientSecretBasic sends %5F
        const clientAuth: ClientAuth = (_as, _client, _body, headers) => {
            headers.set('authorization', `Basic ${Buffer.from('txadmin_test:txadmin_test').toString('base64')}`);
        };
        this.client = new Configuration(
            fivemIssuer,
            'txadmin_test',
            { [clockTolerance]: 2 * 60 * 60 }, //Two hours due to the DST change.
            clientAuth,
        );
        this.client.timeout = 10; //seconds
    }


    /**
     * Returns the Provider Auth URL
     */
    getAuthURL(redirectUri: string, stateKern: string) {
        if (!this.client) throw new Error(`${modulename} is not ready`);

        const url = buildAuthorizationUrl(this.client, {
            redirect_uri: redirectUri,
            state: getOauthState(stateKern),
            response_type: 'code',
            scope: 'openid identify',
        });
        return url.href;
    }


    /**
     * Processes the callback and returns the tokenSet
     */
    async processCallback(sessionCallbackUri: string, sessionStateKern: string, callbackUri: string) {
        if (!this.client) throw new Error(`${modulename} is not ready`);

        //Process the request
        const parsedUri = new URL(callbackUri);
        const callback = parsedUri.searchParams;
        const callbackCode = callback.get('code');
        const callbackState = callback.get('state');
        if (typeof callbackCode !== 'string') throw new Error('code not present');
        if (typeof callbackState !== 'string') throw new Error('state not present');

        //Exchange code for token
        //The redirect_uri sent to the token endpoint is taken from this URL, so keep the session one
        const currentUrl = new URL(sessionCallbackUri);
        currentUrl.search = parsedUri.search;
        const tokenSet = await authorizationCodeGrant(
            this.client,
            currentUrl,
            { expectedState: getOauthState(sessionStateKern) },
        );
        if (typeof tokenSet !== 'object') throw new Error('tokenSet is not an object');
        if (typeof tokenSet.access_token == 'undefined') throw new Error('access_token not present');
        if (typeof tokenSet.expires_in == 'undefined') throw new Error('expires_in not present');
        return tokenSet;
    }


    /**
     * Gets user info via access token
     */
    async getUserInfo(accessToken: string): Promise<UserInfoType> {
        if (!this.client) throw new Error(`${modulename} is not ready`);

        //Perform introspection (openid-client 5 did not check the subject here either)
        const userInfo = await fetchUserInfo(this.client, accessToken, skipSubjectCheck);
        const parsed = userInfoSchema.parse(userInfo);
        let picture: string | undefined;
        if (typeof userInfo.picture == 'string' && userInfo.picture.startsWith('https://')) {
            picture = userInfo.picture;
        }

        return { ...parsed, picture };
    }
};
