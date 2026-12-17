import { atom, useSetAtom } from 'jotai';
import { atomEffect } from 'jotai-effect'
import faviconSvg from '/favicon_default.svg?raw';
import { globalStatusAtom } from './status';
import { playerCountAtom } from './playerlist';
import { FxMonitorHealth } from '@shared/enums';


/**
 * This atom is used to change the key of the main page error boundry, which also resets the router 
 * as a side effect. This is used to reset the page that errored as well as resetting the current 
 * page when the user clicks on the active menu link.
 */
export const contentRefreshKeyAtom = atom(0);

//Hook to refresh content
export const useContentRefresh = () => {
    const setContentRefreshKey = useSetAtom(contentRefreshKeyAtom);
    return () => setContentRefreshKey(Math.random());
};

/**
 * This atom describes if the main page is in error state or not.
 * When the page is in error, clicking on any menu link will reset the error boundry and router,
 * therefore also resetting the page that errored.
 */
export const pageErrorStatusAtom = atom(false);



/**
 * Page title management
 */
const envPrefix = { staging: 'Staging · ', dev2: 'Dev2 · ' }[window.txConsts.tfEnv ?? ''] ?? '';
const DEFAULT_TITLE = `${envPrefix}tfAdmin`;

/**
 * The Everfall tile in this server's environment colour, with an optional server status dot.
 */
function makeFavicon(statusColor?: string) {
    const tileColor = { staging: '#c2410c', dev2: '#835699' }[window.txConsts.tfEnv ?? ''] ?? '#2a2b2e';
    const dot = statusColor
        ? `<circle cx="232" cy="232" r="52" fill="${statusColor}" stroke="${tileColor}" stroke-width="20"/></svg>`
        : '</svg>';
    const svg = faviconSvg.replace('fill="#2a2b2e"', `fill="${tileColor}"`).replace('</svg>', dot);
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
const faviconDefault = makeFavicon();
const faviconOnline = makeFavicon('#16a34a');
const faviconPartial = makeFavicon('#d97706');
const faviconOffline = makeFavicon('#dc2626');
const faviconEl = document.getElementById('favicon') as HTMLLinkElement;
const pageTitleAtom = atom(DEFAULT_TITLE);

export const useSetPageTitle = () => {
    const setPageTitle = useSetAtom(pageTitleAtom);
    return (title?: string) => {
        if (title) {
            setPageTitle(title);
        } else {
            // probably logout, pageTitleWatcher is not watching!
            setPageTitle(DEFAULT_TITLE);
            document.title = DEFAULT_TITLE;
            faviconEl.href = faviconDefault;
        }
    };
}

export const pageTitleWatcher: ReturnType<typeof atomEffect> = atomEffect((get, set) => {
    if (!window.txConsts.isWebInterface) return;
    const pageTitle = get(pageTitleAtom);
    const globalStatus = get(globalStatusAtom);
    const playerCount = get(playerCountAtom);

    if (!globalStatus) {
        faviconEl.href = faviconDefault;
        document.title = DEFAULT_TITLE;
    } else {
        if (globalStatus.server.health === FxMonitorHealth.ONLINE) {
            faviconEl.href = faviconOnline;
        } else if (globalStatus.server.health === FxMonitorHealth.PARTIAL) {
            faviconEl.href = faviconPartial;
        } else {
            faviconEl.href = faviconOffline;
        }
        document.title = `${envPrefix}(${playerCount}) ${globalStatus.server.name} · ${pageTitle}`;
    }
});
