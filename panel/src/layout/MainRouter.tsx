import { useEffect } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { Route as WouterRoute, Switch } from "wouter";
import { PageErrorFallback } from "@/components/ErrorFallback";
import { useAtomValue, useSetAtom } from "jotai";
import { contentRefreshKeyAtom, pageErrorStatusAtom, useSetPageTitle } from "@/hooks/pages";
import { navigate as setLocation } from 'wouter/use-browser-location';
import { useAdminPerms } from "@/hooks/auth";

import Iframe from "@/pages/Iframe";
import NotFound from "@/pages/NotFound";
import TestingPage from "@/pages/TestingPage/TestingPage";
import LiveConsolePage from "@/pages/LiveConsole/LiveConsolePage";
import PlayersPage from "@/pages/Players/PlayersPage";
import HistoryPage from "@/pages/History/HistoryPage";
import BanTemplatesPage from "@/pages/BanTemplates/BanTemplatesPage";
import SystemLogPage from "@/pages/SystemLogPage";
import AddLegacyBanPage from "@/pages/AddLegacyBanPage";
import DashboardPage from "@/pages/Dashboard/DashboardPage";
import PlayerDropsPage from "@/pages/PlayerDropsPage/PlayerDropsPage";
import SettingsPage from "@/pages/Settings/SettingsPage";
import UnauthorizedPage from "@/pages/UnauthorizedPage";
import DiagnosticsPage from "@/pages/Diagnostics/DiagnosticsPage";
import AdvancedPage from "@/pages/AdvancedPage";
import ApiKeysPage from "@/pages/ApiKeys/ApiKeysPage"; // everfall:api
import AllowlistPage from "@/pages/Allowlist/AllowlistPage";
import InventoriesPage from "@/pages/Inventories/InventoriesPage";
import GroupsPage from "@/pages/Groups/GroupsPage";
import AdminsPage from "@/pages/Admins/AdminsPage";
import MasterActionsPage from "@/pages/MasterActions/MasterActionsPage";
import ResourcesPage from "@/pages/Resources/ResourcesPage";
import ServerLogPage from "@/pages/ServerLog/ServerLogPage";
import ReleaseNotesPage from "@/pages/ReleaseNotes/ReleaseNotesPage";
import AuditLogPage from "@/pages/AuditLog/AuditLogPage";
import StaffActivityPage from "@/pages/StaffActivity/StaffActivityPage";
import WorldPage from "@/pages/World/WorldPage"; //everfall
import BankingPage from "@/pages/Banking/BankingPage"; //everfall
import StaffQueuesPage from "@/pages/StaffQueues/StaffQueuesPage"; //everfall
import StaffLogPage from "@/pages/StaffLog/StaffLogPage"; //everfall
import StaffChatPage from "@/pages/StaffChat/StaffChatPage"; //everfall
import GameLogPage from "@/pages/GameLog/GameLogPage"; //everfall
import CameraAuditPage from "@/pages/CameraAudit/CameraAuditPage"; //everfall
import VehicleLookupPage from "@/pages/VehicleLookup/VehicleLookupPage"; //everfall


export type RouteType = {
    path: string;
    title: string;
    permission?: string;
    Page: React.JSX.Element;
};

export const allRoutes: RouteType[] = [
    //Global Routes
    {
        path: '/players',
        title: 'Players',
        Page: <PlayersPage />
    },
    {
        path: '/history',
        title: 'History',
        Page: <HistoryPage />
    },
    {
        path: '/insights/player-drops',
        title: 'Player Drops',
        Page: <PlayerDropsPage />
    },
    {
        path: '/allowlist',
        title: 'Whitelist',
        Page: <AllowlistPage />
    },
    {
        path: '/inventories',
        title: 'Inventories',
        Page: <InventoriesPage />
    },
    {
        path: '/groups',
        title: 'Groups',
        Page: <GroupsPage />
    },
    {
        //everfall: ef_administration checks the admin's Everfall rank for each action
        path: '/banking',
        title: 'Banking',
        Page: <BankingPage />
    },
    {
        path: '/staff-queues',
        title: 'Staff Queues',
        Page: <StaffQueuesPage />
    },
    {
        path: '/staff-log',
        title: 'Staff Log',
        Page: <StaffLogPage />
    },
    {
        path: '/world',
        title: 'World',
        Page: <WorldPage />
    },
    {
        path: '/staff-chat',
        title: 'Staff Chat',
        Page: <StaffChatPage />
    },
    {
        path: '/game-log',
        title: 'Game Log',
        Page: <GameLogPage />
    },
    {
        path: '/camera-audit',
        title: 'Camera Audit',
        Page: <CameraAuditPage />
    },
    {
        path: '/vehicles',
        title: 'Vehicles',
        Page: <VehicleLookupPage />
    },
    {
        path: '/admins',
        title: 'Admins',
        permission: 'manage.admins',
        Page: <AdminsPage />
    },
    {
        path: '/settings',
        title: 'Settings',
        permission: 'settings.view',
        Page: <SettingsPage />
    },
    {
        path: '/system/master-actions',
        title: 'Master Actions',
        //NOTE: content is readonly for unauthorized accounts
        Page: <MasterActionsPage />
    },
    {
        path: '/system/diagnostics',
        title: 'Diagnostics',
        Page: <DiagnosticsPage />
    },
    {
        path: '/system/console-log',
        title: 'Console Log',
        permission: 'txadmin.log.view',
        Page: <SystemLogPage pageName="console" />
    },
    {
        path: '/system/action-log',
        title: 'Audit Log',
        permission: 'txadmin.log.view',
        Page: <AuditLogPage />
    },
    {
        path: '/system/staff-activity',
        title: 'Staff Activity',
        permission: 'manage.admins',
        Page: <StaffActivityPage />
    },
    {
        //everfall:api
        path: '/system/api-keys',
        title: 'API Keys',
        permission: 'manage.admins',
        Page: <ApiKeysPage />
    },
    {
        path: '/system/release-notes',
        title: 'Release Notes',
        Page: <ReleaseNotesPage />
    },

    //Server Routes
    {
        path: '/',
        title: 'Dashboard',
        Page: <DashboardPage />
    },
    {
        path: '/server/console',
        title: 'Live Console',
        permission: 'console.view',
        Page: <LiveConsolePage />
    },
    {
        path: '/server/resources',
        title: 'Resources',
        Page: <ResourcesPage />
    },
    {
        path: '/server/server-log',
        title: 'Server Log',
        permission: 'server.log.view',
        Page: <ServerLogPage />
    },
    {
        path: '/server/setup',
        title: 'Server Setup',
        permission: 'master', //FIXME: eithger change to all_permissions or create a new Setup/Deploy permission
        Page: <Iframe legacyUrl="setup" />
    },
    {
        path: '/server/deployer',
        title: 'Server Deployer',
        permission: 'master', //FIXME: eithger change to all_permissions or create a new Setup/Deploy permission
        Page: <Iframe legacyUrl="deployer" />
    },
    {
        path: '/advanced',
        title: 'Advanced',
        permission: 'all_permissions',
        Page: <AdvancedPage />
    },

    //No nav routes
    {
        path: '/settings/ban-templates',
        title: 'Punishment Presets',
        //NOTE: content is readonly for unauthorized accounts
        Page: <BanTemplatesPage />
    },
    {
        path: '/ban-identifiers',
        title: 'Ban Identifiers',
        Page: <AddLegacyBanPage />
    },
    //FIXME: decide on how to organize the url for the player drops page - /server/ prefix?
    //       This will likely be a part of the insights page, eventually
    // {
    //     path: '/player-crashes',
    //     title: 'Player Crashes',
    //     children: <PlayerCrashesPage />
    // },
];


function Route(route: RouteType) {
    const { hasPerm } = useAdminPerms();
    const setPageTitle = useSetPageTitle();
    setPageTitle(route.title);
    const nodeToRender = route.permission && !hasPerm(route.permission)
        ? <UnauthorizedPage pageName={route.title} permission={route.permission} />
        : route.Page;
    return <WouterRoute path={route.path}>{nodeToRender}</WouterRoute>
}


export function MainRouterInner() {
    return (
        <Switch>
            {allRoutes.map((route) => <Route key={route.path} {...route} />)}

            {/* Other Routes - they need to set the title manuually */}
            {import.meta.env.DEV && (
                <WouterRoute path="/test"><TestingPage /></WouterRoute>
            )}
            <WouterRoute component={NotFound} />
        </Switch>
    );
}


export default function MainRouter() {
    const setPageErrorStatus = useSetAtom(pageErrorStatusAtom);
    const contentRefreshKey = useAtomValue(contentRefreshKeyAtom);

    return (
        <ErrorBoundary
            key={contentRefreshKey}
            FallbackComponent={PageErrorFallback}
            onError={() => {
                console.log('Page ErrorBoundary caught an error');
                setPageErrorStatus(true);
            }}
            onReset={() => {
                console.log('Page ErrorBoundary reset');
                setLocation('/');
                setPageErrorStatus(false);
            }}
        >
            <MainRouterInner />
        </ErrorBoundary>
    );
}
