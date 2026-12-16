import { cn } from "@/lib/utils";
import { AvatarFallback, AvatarImage, Avatar as ShadcnAvatar } from "./ui/avatar";


type ServerIconProps = {
    serverName?: string;
    iconFilename?: string;
    className?: string;
    extraClasses?: string;
};

//The Everfall tile stands in when FXServer has no server icon
const fallbackUrl = '/favicon_default.svg';

export function ServerIcon({ serverName, iconFilename, className, extraClasses }: ServerIconProps) {
    let iconUrl = fallbackUrl;
    if (iconFilename && /^icon-([a-f0-9]{16})\.png$/.test(iconFilename)) {
        iconUrl = `/.runtime/${iconFilename}`;
    }
    
    return (
        <ShadcnAvatar className={cn(className, extraClasses)}>
            <AvatarImage
                src={iconUrl}
                alt={serverName}
            />
            <AvatarFallback asChild>
                <img src={fallbackUrl} className="aspect-square rounded-md h-full w-full" />
            </AvatarFallback>
        </ShadcnAvatar>
    );
}

export function ServerGlowIcon(props: Omit<ServerIconProps, 'extraClasses'>) {
    return (
        <div className="relative flex shrink-0">
            <ServerIcon {...props} extraClasses="size-14 xs:size-16 rounded-md z-10" />
            <ServerIcon {...props} extraClasses="size-14 xs:size-16 absolute blur-lg z-0 scale-90" />
        </div>
    );
}
