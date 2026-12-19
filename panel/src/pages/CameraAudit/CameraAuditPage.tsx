import { CctvIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { useEverfallPermissions } from "@/hooks/everfall";
import AllowlistSection from "@/pages/Allowlist/AllowlistSection";
import CameraSessions from "./CameraSessions";

/** Everfall: free camera and studio sessions with their snapshots (cameraAudit.* in ef_administration). */
export default function CameraAuditPage() {
    const { can, has, isLoading, lacks } = useEverfallPermissions();
    return (
        <div className="flex flex-col w-full gap-4 pb-4 [&>header]:mb-0">
            <PageHeader title="Camera Audit" icon={<CctvIcon />} />
            <div className="flex flex-col gap-4 mx-2 md:mx-0">
                {isLoading || !has('cameraAudit.list') || !can('ReviewCameraAudit') ? (
                    <AllowlistSection
                        title="Camera Sessions"
                        isLoading={isLoading}
                        emptyMessage={!has('cameraAudit.list') ? 'This server does not offer the camera audit yet.' : lacks('Review Camera Audit')}
                    />
                ) : <CameraSessions />}
            </div>
        </div>
    );
}
