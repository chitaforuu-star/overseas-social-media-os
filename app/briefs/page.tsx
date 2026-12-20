import { WorkspaceModulePlaceholder } from "@/components/os/workspace-module-placeholder";

export default function BriefsPage() {
  return <WorkspaceModulePlaceholder title={{ en: "Brief Studio", zh: "简报工作室" }}
    detail={{ en: "Campaign brief drafting, versions, and exports will appear here once connected.", zh: "接入后可在此起草、管理版本并导出项目合作简报。" }} />;
}
