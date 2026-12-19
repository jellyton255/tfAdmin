import { useState } from "react";
import { CarIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Everfall: a vehicle's JG Vehicle Studio photo. A photo that fails to load gives way to the
 * next fallback, and the car icon shows when none loads.
 */
export default function VehicleImage({ image, fallbacks, label, className }: {
    image: string | null;
    fallbacks: string[];
    label: string;
    className?: string;
}) {
    const sources = image ? [image, ...fallbacks] : fallbacks;
    const [failed, setFailed] = useState(0);
    const source = sources[failed];
    return (
        <span className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-secondary text-muted-foreground', className)}>
            {source ? (
                <img
                    key={source}
                    src={source}
                    alt={label}
                    loading="lazy"
                    className="size-full object-contain"
                    onError={() => setFailed(failed + 1)}
                />
            ) : <CarIcon className="size-1/2" />}
        </span>
    );
}
