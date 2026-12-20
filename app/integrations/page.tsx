import { WorkspaceModulePlaceholder } from "@/components/os/workspace-module-placeholder";

export default function IntegrationsPage() {
  return <WorkspaceModulePlaceholder title={{ en: "Integrations", zh: "集成" }}
    detail={{ en: "Email and creator data providers are not connected to this workspace.", zh: "当前工作台尚未接入邮箱或第三方达人数据源。" }} />;
}
