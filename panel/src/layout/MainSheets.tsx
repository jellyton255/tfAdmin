import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ServerSidebar } from "./ServerSidebar/ServerSidebar";
import { useGlobalMenuSheet, usePlayerlistSheet, useServerSheet } from "@/hooks/sheets";
import { MenuNavLink, NavLink } from "@/components/MainPageLink";
import { BriefcaseIcon, CarIcon, CctvIcon, MessagesSquareIcon, ClipboardCheckIcon, ClipboardListIcon, CloudSunIcon, DoorOpenIcon, InboxIcon, LandmarkIcon, ListIcon, PackageIcon, PieChartIcon, ScrollIcon, ScrollTextIcon, SettingsIcon, ShieldCheckIcon, UserCheckIcon, UserSquare2Icon, UsersIcon, ZapIcon } from 'lucide-react';
import { PlayerlistSidebar } from "./PlayerlistSidebar/PlayerlistSidebar";
import { useAdminPerms } from "@/hooks/auth";
import { EverfallLogo } from "@/components/Logos";


export function GlobalMenuSheet() {
    const { isSheetOpen, setIsSheetOpen } = useGlobalMenuSheet();
    const { hasPerm } = useAdminPerms();

    return (
        <Sheet open={isSheetOpen} onOpenChange={setIsSheetOpen}>
            <SheetContent
                side='left'
                className="p-0 flex flex-col gap-0 w-full xs:w-3/4 select-none"
                onOpenAutoFocus={(e) => e.preventDefault()}
            >
                <ScrollArea className="h-full px-6 [&_svg]:shrink-0">
                    <SheetHeader>
                        <SheetTitle className="py-6">
                            <NavLink href="/">
                                <EverfallLogo className="h-6 w-auto" />
                            </NavLink>
                        </SheetTitle>
                    </SheetHeader>

                    <div className="mb-4">
                        <h2 className="mb-1.5 text-lg font-semibold tracking-tight">
                            Global Menu
                        </h2>
                        <div className="flex flex-wrap flex-row xs:grid grid-cols-2 gap-4">
                            <MenuNavLink href="/players">
                                <UsersIcon className="mr-2 h-4 w-4" />Players
                            </MenuNavLink>
                            <MenuNavLink href="/history">
                                <ScrollIcon className="mr-2 h-4 w-4" />History
                            </MenuNavLink>
                            <MenuNavLink href="/insights/player-drops">
                                <DoorOpenIcon className="mr-2 h-4 w-4" />Player Drops
                            </MenuNavLink>
                            <MenuNavLink href="/allowlist">
                                <ClipboardCheckIcon className="mr-2 h-4 w-4" />Whitelist
                            </MenuNavLink>
                            <MenuNavLink href="/inventories">
                                <PackageIcon className="mr-2 h-4 w-4" />Inventories
                            </MenuNavLink>
                            <MenuNavLink href="/groups">
                                <BriefcaseIcon className="mr-2 h-4 w-4" />Groups
                            </MenuNavLink>
                            <MenuNavLink href="/banking">
                                <LandmarkIcon className="mr-2 h-4 w-4" />Banking
                            </MenuNavLink>
                            <MenuNavLink href="/staff-queues">
                                <InboxIcon className="mr-2 h-4 w-4" />Staff Queues
                            </MenuNavLink>
                            <MenuNavLink href="/staff-log">
                                <ClipboardListIcon className="mr-2 h-4 w-4" />Staff Log
                            </MenuNavLink>
                            <MenuNavLink href="/world">
                                <CloudSunIcon className="mr-2 h-4 w-4" />World
                            </MenuNavLink>
                            <MenuNavLink href="/staff-chat">
                                <MessagesSquareIcon className="mr-2 h-4 w-4" />Staff Chat
                            </MenuNavLink>
                            <MenuNavLink href="/game-log">
                                <ScrollTextIcon className="mr-2 h-4 w-4" />Game Log
                            </MenuNavLink>
                            <MenuNavLink href="/camera-audit">
                                <CctvIcon className="mr-2 h-4 w-4" />Camera Audit
                            </MenuNavLink>
                            <MenuNavLink href="/vehicles">
                                <CarIcon className="mr-2 h-4 w-4" />Vehicles
                            </MenuNavLink>
                            <MenuNavLink href="/admins" disabled={!hasPerm('manage.admins')}>
                                <UserSquare2Icon className="mr-2 h-4 w-4" />Admins
                            </MenuNavLink>
                            <MenuNavLink href="/settings" disabled={!hasPerm('settings.view')}>
                                <SettingsIcon className="mr-2 h-4 w-4" />Settings
                            </MenuNavLink>
                        </div>
                    </div>
                    <div className="mb-4">
                        <h2 className="mb-1.5 text-lg font-semibold tracking-tight">
                            System Menu
                        </h2>
                        <div className="flex flex-wrap flex-row xs:grid grid-cols-2 gap-4">
                            <MenuNavLink href="/system/master-actions">
                                <ZapIcon className="mr-2 h-4 w-4" />Master Actions
                            </MenuNavLink>
                            <MenuNavLink href="/system/diagnostics">
                                <PieChartIcon className="mr-2 h-4 w-4" />Diagnostics
                            </MenuNavLink>
                            <MenuNavLink href="/system/console-log" disabled={!hasPerm('txadmin.log.view')}>
                                <ListIcon className="mr-2 h-4 w-4" />Console Log
                            </MenuNavLink>
                            <MenuNavLink href="/system/action-log" disabled={!hasPerm('txadmin.log.view')}>
                                <ShieldCheckIcon className="mr-2 h-4 w-4" />Audit Log
                            </MenuNavLink>
                            <MenuNavLink href="/system/staff-activity" disabled={!hasPerm('manage.admins')}>
                                <UserCheckIcon className="mr-2 h-4 w-4" />Staff Activity
                            </MenuNavLink>
                            <MenuNavLink href="/system/api-keys" disabled={!hasPerm('manage.admins')}>
                                API Keys
                            </MenuNavLink>
                            <MenuNavLink href="/system/release-notes">
                                <ScrollTextIcon className="mr-2 h-4 w-4" />Release Notes
                            </MenuNavLink>
                        </div>
                    </div>
                </ScrollArea>
            </SheetContent>
        </Sheet>
    );
}

export function ServerSidebarSheet() {
    const { isSheetOpen, setIsSheetOpen } = useServerSheet();
    return (
        <Sheet open={isSheetOpen} onOpenChange={setIsSheetOpen}>
            <SheetContent
                side='left'
                className="w-full xs:w-3/4 p-0"
                onOpenAutoFocus={(e) => e.preventDefault()}
            >
                <ScrollArea className="h-full">
                    <ServerSidebar isSheet />
                </ScrollArea>
            </SheetContent>
        </Sheet>
    );
}

export function PlayersSidebarSheet() {
    const { isSheetOpen, setIsSheetOpen } = usePlayerlistSheet();
    return (
        <Sheet open={isSheetOpen} onOpenChange={setIsSheetOpen}>
            <SheetContent
                side='right'
                className="w-full xs:w-3/4 p-0"
                onOpenAutoFocus={(e) => e.preventDefault()}
            >
                <ScrollArea className="h-full">
                    <PlayerlistSidebar isSheet />
                </ScrollArea>
            </SheetContent>
        </Sheet>
    );
}

export default function MainSheets() {
    return <>
        <GlobalMenuSheet />
        <ServerSidebarSheet />
        <PlayersSidebarSheet />
    </>;
}
